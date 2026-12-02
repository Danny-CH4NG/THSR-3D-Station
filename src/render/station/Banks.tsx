/**
 * Vertical circulation: escalators (animated steps), stairs, balustrades,
 * outdoor canopies, slab-opening railings and the glass elevator shafts.
 * The elevator cabs are rendered elsewhere (driven by the simulation).
 */
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import {
  BANKS,
  ELEVATOR,
  ELEVATORS,
  ESC_FLAT,
  LEVEL_Y,
  Level,
  bankSlabOpening,
  type Bank,
  type BankItem,
  type Elevator,
} from '../../world/layout';
import { Buckets, box } from '../geom';
import { mats } from '../materials';
import { LevelGroup } from '../LevelGroup';
import { StaticParts, edgeBox, freeEdges, type MatKey } from './StaticParts';

type StepKey = 'stepsUp' | 'stepsDown';

/** Maps bank-local (u along travel from the bottom, w across, y) to world. */
function bankFrame(bank: Bank) {
  const m = new THREE.Matrix4();
  if (bank.axis === 'x') {
    // u -> x * sign, w -> z
    m.set(bank.sign, 0, 0, bank.bottomS, 0, 1, 0, 0, 0, 0, 1, bank.perp, 0, 0, 0, 1);
  } else {
    // u -> z * sign, w -> x
    m.set(0, 0, 1, bank.perp, 0, 1, 0, 0, bank.sign, 0, 0, bank.bottomS, 0, 0, 0, 1);
  }
  return m;
}

/** Applies a matrix and keeps triangles front-facing even for mirror transforms. */
function place(g: THREE.BufferGeometry, m: THREE.Matrix4) {
  const n = g.index ? g.toNonIndexed() : g;
  n.applyMatrix4(m);
  if (m.determinant() < 0) {
    for (const key of Object.keys(n.attributes)) {
      const a = n.attributes[key] as THREE.BufferAttribute;
      const s = a.itemSize;
      const arr = a.array as Float32Array;
      for (let t = 0; t < a.count; t += 3) {
        for (let k = 0; k < s; k++) {
          const i1 = (t + 1) * s + k;
          const i2 = (t + 2) * s + k;
          const tmp = arr[i1];
          arr[i1] = arr[i2];
          arr[i2] = tmp;
        }
      }
    }
    n.computeVertexNormals();
  }
  return n;
}

/** Box in bank-local coordinates. */
const lbox = (m: THREE.Matrix4, u0: number, u1: number, y0: number, y1: number, w0: number, w1: number) =>
  place(box(Math.min(u0, u1), Math.max(u0, u1), y0, y1, Math.min(w0, w1), Math.max(w0, w1)), m);

/** Profile of the walking surface: [u, y] points from the bottom flat to the top flat. */
const profile = (bank: Bank, lift = 0): [number, number][] => {
  const y0 = LEVEL_Y[bank.lower];
  const y1 = LEVEL_Y[bank.upper];
  const run = Math.abs(bank.topS - bank.bottomS);
  return [
    [-ESC_FLAT, y0 + lift],
    [0, y0 + lift],
    [run, y1 + lift],
    [run + ESC_FLAT, y1 + lift],
  ];
};

/** Strip following the profile at width [w0, w1] (faces up), UV v in meters / vScale. */
function profileStrip(pts: [number, number][], w0: number, w1: number, vScale: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [u0, y0] = pts[i];
    const [u1, y1] = pts[i + 1];
    const len = Math.hypot(u1 - u0, y1 - y0);
    const v0 = dist / vScale;
    const v1 = (dist + len) / vScale;
    // Two triangles, counter-clockwise seen from above.
    pos.push(u0, y0, w0, u0, y0, w1, u1, y1, w1, u0, y0, w0, u1, y1, w1, u1, y1, w0);
    uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    dist += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Vertical panel following the profile at width w between y+lo and y+hi. */
function profileWall(pts: [number, number][], w: number, lo: number, hi: number, t = 0.03): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [u0, y0] = pts[i];
    const [u1, y1] = pts[i + 1];
    const len = Math.hypot(u1 - u0, y1 - y0);
    const ang = Math.atan2(y1 - y0, u1 - u0);
    const g = new THREE.BoxGeometry(len, hi - lo, t);
    // Shear-free approximation: rotate the panel to the slope.
    g.translate(0, (hi + lo) / 2, 0);
    g.rotateZ(ang);
    g.translate((u0 + u1) / 2, (y0 + y1) / 2, w);
    out.push(g);
  }
  return out;
}

function beamAlong(pts: [number, number][], w: number, h: number, size: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [u0, y0] = pts[i];
    const [u1, y1] = pts[i + 1];
    const len = Math.hypot(u1 - u0, y1 - y0);
    const ang = Math.atan2(y1 - y0, u1 - u0);
    const g = new THREE.BoxGeometry(len + size, size, size);
    g.rotateZ(ang);
    g.translate((u0 + u1) / 2, (y0 + y1) / 2 + h, w);
    out.push(g);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Static structure                                                    */
/* ------------------------------------------------------------------ */

/** Escalator truss: skirts, glass balustrades, handrails and comb plates (the moving steps are separate). */
function addEscalatorBody(b: Buckets<MatKey>, bank: Bank, item: BankItem, m: THREE.Matrix4) {
  const w0 = item.offset - item.width / 2;
  const w1 = item.offset + item.width / 2;
  const pts = profile(bank, 0.03);
  for (const side of [-1, 1]) {
    const w = item.offset + side * (item.width / 2 + 0.1);
    for (const g of profileWall(pts, w, 0.0, 0.16, 0.08)) b.add('skirt', place(g, m));
    for (const g of profileWall(pts, w + side * 0.05, 0.16, 0.95, 0.02)) b.add('glassRail', place(g, m));
    for (const g of beamAlong(pts, w + side * 0.05, 1.0, 0.09)) b.add('handrail', place(g, m));
  }
  const [, yb] = pts[0];
  const [ut, yt] = pts[pts.length - 1];
  b.add('combPlate', lbox(m, -ESC_FLAT - 0.35, -ESC_FLAT, yb - 0.03, yb + 0.005, w0, w1));
  b.add('combPlate', lbox(m, ut, ut + 0.35, yt - 0.03, yt + 0.005, w0, w1));
}

/** Moving step band of an escalator. */
function escalatorSteps(bank: Bank, item: BankItem, m: THREE.Matrix4): THREE.BufferGeometry {
  const w0 = item.offset - item.width / 2;
  const w1 = item.offset + item.width / 2;
  return place(profileStrip(profile(bank, 0.03), w0, w1, 0.4), m);
}

function addStair(b: Buckets<MatKey>, bank: Bank, item: BankItem, m: THREE.Matrix4) {
  const y0 = LEVEL_Y[bank.lower];
  const y1 = LEVEL_Y[bank.upper];
  const run = Math.abs(bank.topS - bank.bottomS);
  const n = Math.round((y1 - y0) / 0.165);
  const tread = run / n;
  const rise = (y1 - y0) / n;
  const w0 = item.offset - item.width / 2;
  const w1 = item.offset + item.width / 2;
  for (let i = 0; i < n; i++) {
    const top = y0 + rise * (i + 1);
    b.add('stairTread', lbox(m, i * tread, (i + 1) * tread, top - 0.32, top, w0, w1));
    b.add('yellowLine', lbox(m, (i + 1) * tread - 0.05, (i + 1) * tread, top, top + 0.004, w0, w1));
  }
  b.add('stairTread', lbox(m, -ESC_FLAT, 0, y0, y0 + 0.02, w0, w1), lbox(m, run, run + ESC_FLAT, y1 - 0.32, y1 + 0.01, w0, w1));
  // Centre handrail (keeps up / down flows apart).
  for (const g of beamAlong(profile(bank, 0), item.offset, 0.9, 0.06)) b.add('handrail', place(g, m));
}

/** Side profile (u, y) extruded across the bank width. */
function extrudeAcross(bank: Bank, pts: [number, number][]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pts.forEach(([u, y], i) => (i === 0 ? shape.moveTo(u, y) : shape.lineTo(u, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: bank.width, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, -bank.width / 2);
  return g;
}

/** Headroom below which an outdoor bank is built as a solid base. */
const OUTDOOR_SOLID_H = 1.9;

function addStructure(b: Buckets<MatKey>, bank: Bank, m: THREE.Matrix4) {
  const y0 = LEVEL_Y[bank.lower];
  const y1 = LEVEL_Y[bank.upper];
  const run = Math.abs(bank.topS - bank.bottomS);
  const hw = bank.width / 2;
  const end = run + ESC_FLAT;
  if (!bank.outdoor) {
    // Solid cladded wedge under the slope.
    const wedge: [number, number][] = [[0, y0], [run, y1 - 0.06], [end, y1 - 0.06], [end, y0]];
    b.add('shopWall', place(extrudeAcross(bank, wedge), m));
  } else {
    // Outdoor banks may bridge a street: a solid base under the low end and
    // a stair slab over the rest, so the ground below stays clear.
    const slope = (y1 - y0) / run;
    const us = Math.min(run, OUTDOOR_SOLID_H / slope);
    const ys = y0 + us * slope;
    const base: [number, number][] = [[0, y0], [us, ys - 0.06], [us, y0]];
    b.add('concrete', place(extrudeAcross(bank, base), m));
    if (us < run) {
      const slab: [number, number][] = [[us, ys - 0.06], [run, y1 - 0.06], [end, y1 - 0.06], [end, y1 - 0.6], [run, y1 - 0.6], [us, ys - 0.6]];
      b.add('concrete', place(extrudeAcross(bank, slab), m));
    }
  }
  // Outer balustrade caps.
  for (const side of [-1, 1]) {
    for (const g of profileWall(profile(bank, 0), side * (hw - 0.05), 0, 1.05, 0.1)) b.add('whiteSteel', place(g, m));
  }
  if (bank.outdoor) {
    // Canopy above the outdoor bank, on posts rising from both balustrades.
    const roofPts = profile(bank, 3.3);
    for (const g of beamAlong(roofPts, 0, 0, 0.2)) {
      g.scale(1, 1, (bank.width + 1.0) / 0.2);
      b.add('roofPanel', place(g, m));
    }
    for (let u = 0; u <= end; u += 4.5) {
      const yp = y0 + Math.min(1, Math.max(0, u / run)) * (y1 - y0);
      for (const side of [-1, 1]) b.add('whiteSteel', lbox(m, u - 0.08, u + 0.08, yp, yp + 3.3, side * (hw - 0.05) - 0.08, side * (hw - 0.05) + 0.08));
    }
  }
}

/** Railings around a slab opening, leaving the landing end open. */
function addOpeningRail(b: Buckets<MatKey>, bank: Bank) {
  const o = bankSlabOpening(bank);
  const y = LEVEL_Y[bank.upper];
  const rail = (x0: number, x1: number, z0: number, z1: number) => {
    b.add('glassRail', box(x0, x1, y, y + 1.1, z0, z1));
    const g = box(x0 - 0.03, x1 + 0.03, y + 1.1, y + 1.16, z0 - 0.03, z1 + 0.03);
    b.add('handrail', g);
  };
  if (bank.axis === 'x') {
    rail(o.x0, o.x1, o.z0 - 0.02, o.z0 + 0.02);
    rail(o.x0, o.x1, o.z1 - 0.02, o.z1 + 0.02);
    const far = bank.sign === 1 ? o.x0 : o.x1;
    rail(far - 0.02, far + 0.02, o.z0, o.z1);
  } else {
    rail(o.x0 - 0.02, o.x0 + 0.02, o.z0, o.z1);
    rail(o.x1 - 0.02, o.x1 + 0.02, o.z0, o.z1);
    const far = bank.sign === 1 ? o.z0 : o.z1;
    rail(o.x0, o.x1, far - 0.02, far + 0.02);
  }
}

const isPlatformBank = (b: Bank) => b.upper === Level.Platform;
const isStreetBank = (b: Bank) => b.lower === Level.Ground;

function addBanks(b: Buckets<MatKey>, filter: (b: Bank) => boolean) {
  for (const bank of BANKS.filter(filter)) {
    const m = bankFrame(bank);
    addStructure(b, bank, m);
    for (const item of bank.items) {
      if (item.kind === 'escalator') addEscalatorBody(b, bank, item, m);
      else addStair(b, bank, item, m);
    }
  }
}

const buildStreetBanks = (b: Buckets<MatKey>) => addBanks(b, isStreetBank);
const buildPlatformBanks = (b: Buckets<MatKey>) => addBanks(b, isPlatformBank);
/** Railings around the openings in the 2F slab (banks down to the 1F lobbies). */
const buildConcourseRails = (b: Buckets<MatKey>) => {
  for (const bank of BANKS) if (bank.upper === Level.Concourse && !bank.outdoor) addOpeningRail(b, bank);
};
/** Railings around the openings in the platform slab. */
const buildPlatformRails = (b: Buckets<MatKey>) => {
  for (const bank of BANKS) if (isPlatformBank(bank)) addOpeningRail(b, bank);
};

/* ------------------------------------------------------------------ */
/* Elevator shafts (static glass enclosure and frame only)             */
/* ------------------------------------------------------------------ */

const SHAFT_DOOR_H = 2.2;
/** Height of the glass enclosure above the platform floor. */
const SHAFT_HEAD = 2.9;

/** One storey of a shaft from y0 to y1, with a door opening at `doorY` (floor height). */
function addShaft(b: Buckets<MatKey>, e: Elevator, y0: number, y1: number, doorY: number, cap: boolean) {
  const s = e.shaft;
  const dw = ELEVATOR.doorWidth / 2;
  for (const edge of freeEdges(s, [])) {
    const isDoor = edge.axis === 'x' && edge.out === e.doorSign;
    if (!isDoor) {
      b.add('glass', edgeBox(edge, y0, y1, 0.02, -0.04));
      continue;
    }
    const z = edge.at - edge.out * 0.04;
    const top = doorY + SHAFT_DOOR_H;
    b.add('glass', box(s.x0, e.x - dw, y0, y1, z - 0.02, z + 0.02), box(e.x + dw, s.x1, y0, y1, z - 0.02, z + 0.02));
    if (y1 > top) b.add('glass', box(e.x - dw, e.x + dw, top, y1, z - 0.02, z + 0.02));
    if (doorY > y0) b.add('glass', box(e.x - dw, e.x + dw, y0, doorY, z - 0.02, z + 0.02));
    // Door portal: jambs and header (the door leaves belong to the cab renderer).
    for (const x of [e.x - dw - 0.06, e.x + dw + 0.06]) b.add('greySteel', box(x - 0.06, x + 0.06, doorY, top + 0.12, z - 0.09, z + 0.09));
    b.add('greySteel', box(e.x - dw - 0.12, e.x + dw + 0.12, top, top + 0.12, z - 0.09, z + 0.09));
  }
  // Corner posts and ring beams.
  for (const x of [s.x0, s.x1]) for (const z of [s.z0, s.z1]) b.add('greySteel', box(x - 0.07, x + 0.07, y0, y1, z - 0.07, z + 0.07));
  for (const edge of freeEdges(s, [])) b.add('greySteel', edgeBox(edge, y0, y0 + 0.1, 0.07));
  if (cap) b.add('greySteel', box(s.x0 - 0.07, s.x1 + 0.07, y1, y1 + 0.3, s.z0 - 0.07, s.z1 + 0.07));
}

/** Shafts through the concourse, up to the platform floor. */
function buildShaftsLower(b: Buckets<MatKey>) {
  for (const e of ELEVATORS) addShaft(b, e, LEVEL_Y[Level.Concourse], LEVEL_Y[Level.Platform], LEVEL_Y[Level.Concourse], false);
}

/** Glass enclosures standing on the platforms. */
function buildShaftsUpper(b: Buckets<MatKey>) {
  const y = LEVEL_Y[Level.Platform];
  for (const e of ELEVATORS) addShaft(b, e, y, y + SHAFT_HEAD, y, true);
}

/* ------------------------------------------------------------------ */
/* Animated escalator steps                                            */
/* ------------------------------------------------------------------ */

function useStepMaterials() {
  return useMemo(() => {
    const base = mats().steps;
    const mk = () => {
      const m = base.clone();
      const t = base.map!.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      m.map = t;
      return m;
    };
    return { stepsUp: mk(), stepsDown: mk() };
  }, []);
}

/** Step bands of the escalators of the selected banks, one mesh per travel direction. */
function stepParts(filter: (b: Bank) => boolean) {
  const b = new Buckets<StepKey>();
  for (const bank of BANKS.filter(filter)) {
    const m = bankFrame(bank);
    for (const item of bank.items) {
      if (item.kind === 'escalator') b.add(item.dir === 'up' ? 'stepsUp' : 'stepsDown', escalatorSteps(bank, item, m));
    }
  }
  return b.build();
}

/** Bank structures, stairs, escalator trusses, opening railings and elevator shafts. */
export function BanksStatic() {
  return (
    <group>
      <StaticParts build={buildStreetBanks} />
      <LevelGroup level={1}>
        <StaticParts build={buildConcourseRails} />
        <StaticParts build={buildPlatformBanks} />
        <StaticParts build={buildShaftsLower} />
      </LevelGroup>
      <LevelGroup level={2}>
        <StaticParts build={buildPlatformRails} />
        <StaticParts build={buildShaftsUpper} />
      </LevelGroup>
    </group>
  );
}

/** Moving escalator steps. */
export function BanksDynamic() {
  const steps = useStepMaterials();
  const street = useMemo(() => stepParts(isStreetBank), []);
  const platform = useMemo(() => stepParts(isPlatformBank), []);

  useFrame((_, delta) => {
    // 0.5 m/s step speed, texture repeats every 0.4 m along the slope.
    const d = (Math.min(delta, 0.1) * 0.5) / 0.4;
    steps.stepsUp.map!.offset.y -= d;
    steps.stepsDown.map!.offset.y += d;
  });

  const render = (list: { key: StepKey; geometry: THREE.BufferGeometry }[]) =>
    list.map(({ key, geometry }) => <mesh key={key} geometry={geometry} material={steps[key]} castShadow receiveShadow />);

  return (
    <group>
      {render(street)}
      <LevelGroup level={1}>{render(platform)}</LevelGroup>
    </group>
  );
}

export function Banks() {
  return (
    <group>
      <BanksStatic />
      <BanksDynamic />
    </group>
  );
}

