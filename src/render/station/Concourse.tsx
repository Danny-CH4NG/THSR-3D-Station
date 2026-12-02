/**
 * 2F concourse interior: floors, piers, the three fare gate arrays (animated
 * flaps and indicators), paid-area fences, the island ticket office and
 * ticket machines, shops, staff booths, waiting benches, signage and live
 * departure boards.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  AMENITIES,
  BANKS,
  BENCH_BLOCKS,
  CONCOURSE_BOX,
  CONCOURSE_CEILING_Y,
  CONCOURSE_COLUMNS,
  CONCOURSE_COLUMN_SIZE,
  DOORWAYS,
  EXITS,
  GATE_ARRAYS,
  GATE_CABINET,
  GATES,
  GROUP_X,
  HALLS,
  LEVEL_Y,
  Level,
  PAID_AREAS,
  PAID_FENCES,
  RAIL_CORRIDOR,
  SERVICE_DESKS,
  SHOPS,
  TICKET_OFFICE,
  TICKET_POINTS,
  ISLANDS,
  TRACKS,
  bankSlabOpening,
  gateCabinetZ,
  rect,
  rectCenter,
  type PaidId,
  type Rect,
  type Shop,
  type TicketPoint,
} from '../../world/layout';
import { rectSubtract } from '../../world/navSource';
import { frames } from '../../sim/client';
import { GATE_STRIDE } from '../../sim/protocol';
import { Buckets, box, boxUV, rectBox, rectPlane } from '../geom';
import { DepartureBoard, EXIT_ACCENT, ExitSigns, Sign, dirAccent, signSpec } from './Signs';
import { StaticParts, cutSpans, edgeBox, freeEdges, type EdgeSpan, type MatKey } from './StaticParts';

const Y = LEVEL_Y[Level.Concourse];
const G_OPENINGS = BANKS.filter((k) => k.upper === Level.Concourse && !k.outdoor).map((k) => bankSlabOpening(k));
const PAID_IDS = Object.keys(PAID_AREAS) as PaidId[];
const PAID_RECTS = PAID_IDS.map((id) => PAID_AREAS[id].r);

function buildFloors(b: Buckets<MatKey>) {
  for (const r of rectSubtract(CONCOURSE_BOX, [...G_OPENINGS, ...PAID_RECTS])) b.add('concourseFloor', rectPlane(r, Y, 1.2));
  for (const r of PAID_RECTS) b.add('paidFloor', rectPlane(r, Y, 1.2));
  // Tactile guide strips: inwards from every door, and up to the wide lane of each gate array.
  for (const d of DOORWAYS) {
    const z = d.wall * CONCOURSE_BOX.z1;
    b.add('tactile', rectPlane(rect(d.x - 0.15, d.x + 0.15, z - d.wall * 0.3, z - d.wall * 6), Y + 0.004, 0.3));
  }
  for (const arr of GATE_ARRAYS) {
    const wide = GATES.find((g) => g.array === arr.id && g.wide);
    if (!wide) continue;
    b.add('tactile', rectPlane(rect(arr.x + arr.unpaid * 2.2, arr.x + arr.unpaid * 8, wide.z - 0.15, wide.z + 0.15), Y + 0.004, 0.3));
  }
}

/** Granite-clad piers carrying the track deck. */
function buildColumns(b: Buckets<MatKey>) {
  const h = CONCOURSE_COLUMN_SIZE / 2;
  for (const c of CONCOURSE_COLUMNS) {
    b.add('concreteDark', boxUV(c.x - h, c.x + h, Y, CONCOURSE_CEILING_Y, c.z - h, c.z + h, 2));
    b.add('skirt', box(c.x - h - 0.015, c.x + h + 0.015, Y, Y + 0.9, c.z - h - 0.015, c.z + h + 0.015));
  }
}

/* ------------------------------------------------------------------ */
/* Fare gates                                                          */
/* ------------------------------------------------------------------ */

function buildGateCabinets(b: Buckets<MatKey>) {
  const half = GATE_CABINET.length / 2;
  const hw = GATE_CABINET.width / 2;
  for (const arr of GATE_ARRAYS) {
    const x = arr.x;
    for (const z of gateCabinetZ(arr.id)) {
      b.add('gateBody', box(x - half, x + half, Y, Y + GATE_CABINET.height - 0.05, z - hw, z + hw));
      b.add('gateTop', box(x - half - 0.02, x + half + 0.02, Y + GATE_CABINET.height - 0.05, Y + GATE_CABINET.height, z - hw - 0.01, z + hw + 0.01));
      b.add('rubber', box(x - half, x + half, Y, Y + 0.08, z - hw - 0.005, z + hw + 0.005));
      // Yellow pictogram panels on both end faces.
      for (const s of [-1, 1]) b.add('yellowLine', box(x + s * half - 0.012, x + s * half + 0.012, Y + 0.4, Y + 0.85, z - hw + 0.03, z + hw - 0.03));
    }
  }
}

const FENCE_H = 1.1;

function buildFences(b: Buckets<MatKey>) {
  for (const f of PAID_FENCES) {
    const alongZ = f.z1 - f.z0 > f.x1 - f.x0;
    const at = alongZ ? (f.x0 + f.x1) / 2 : (f.z0 + f.z1) / 2;
    const [s0, s1] = alongZ ? [f.z0, f.z1] : [f.x0, f.x1];
    // The staff booths stand in the fence line.
    const cuts = SERVICE_DESKS.filter((d) => (alongZ ? d.x0 < at && d.x1 > at : d.z0 < at && d.z1 > at)).map((d): [number, number] => (alongZ ? [d.z0, d.z1] : [d.x0, d.x1]));
    for (const [a0, a1] of cutSpans(s0, s1, cuts)) {
      const e: EdgeSpan = { axis: alongZ ? 'z' : 'x', at, s0: a0, s1: a1, out: 1 };
      b.add('glassRail', edgeBox(e, Y + 0.1, Y + FENCE_H, 0.02));
      b.add('handrail', edgeBox(e, Y + FENCE_H, Y + FENCE_H + 0.06, 0.04));
      const n = Math.max(1, Math.round((a1 - a0) / 1.6));
      for (let i = 0; i <= n; i++) {
        const s = a0 + ((a1 - a0) * i) / n;
        b.add('greySteel', alongZ ? box(at - 0.04, at + 0.04, Y, Y + FENCE_H + 0.06, s - 0.04, s + 0.04) : box(s - 0.04, s + 0.04, Y, Y + FENCE_H + 0.06, at - 0.04, at + 0.04));
      }
    }
  }
}

const gateMatrix = new THREE.Matrix4();
const gatePos = new THREE.Vector3();
const gateQuat = new THREE.Quaternion();
const gateScale = new THREE.Vector3();

/** Flaps (two per lane) and indicator lights, driven by the frame data. */
function GateDynamics() {
  const flaps = useRef<THREE.InstancedMesh>(null);
  const lights = useRef<THREE.InstancedMesh>(null);
  const n = GATES.length;
  const colorIdle = useMemo(() => new THREE.Color('#2f6b3a'), []);
  const colorNo = useMemo(() => new THREE.Color('#6b2020'), []);
  const colorOk = useMemo(() => new THREE.Color('#38ff6a').multiplyScalar(2.5), []);
  const colorErr = useMemo(() => new THREE.Color('#ff3030').multiplyScalar(2.5), []);
  const tmpC = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const l = lights.current!;
    GATES.forEach((g, i) => {
      // Light on the unpaid end (entry allowed?) and the paid end (exit allowed?).
      for (const end of [0, 1]) {
        const unpaid = end === 0;
        const x = g.x + (unpaid ? g.side : -g.side) * (GATE_CABINET.length / 2 - 0.1);
        gatePos.set(x, Y + GATE_CABINET.height + 0.015, g.z + g.width / 2 + GATE_CABINET.width / 2);
        gateMatrix.compose(gatePos, gateQuat.identity(), gateScale.set(1, 1, 1));
        l.setMatrixAt(i * 2 + end, gateMatrix);
        const allowed = g.mode === 'both' || (unpaid ? g.mode === 'in' : g.mode === 'out');
        l.setColorAt(i * 2 + end, allowed ? colorIdle : colorNo);
      }
    });
    l.instanceMatrix.needsUpdate = true;
    if (l.instanceColor) l.instanceColor.needsUpdate = true;
  }, [colorIdle, colorNo]);

  useFrame(() => {
    const f = flaps.current;
    const l = lights.current;
    if (!f || !l) return;
    const data = frames.curr?.gates;
    GATES.forEach((g, i) => {
      const open = data ? data[i * GATE_STRIDE] : 0;
      const ind = data ? data[i * GATE_STRIDE + 1] : 0;
      const reach = g.width / 2 - 0.015;
      const len = Math.max(0.04, reach * (1 - open));
      for (const s of [-1, 1]) {
        // Each flap grows from its cabinet towards the lane centre.
        const edge = g.z + s * (g.width / 2);
        gatePos.set(g.x, Y + 0.78, edge - s * (len / 2));
        gateMatrix.compose(gatePos, gateQuat.identity(), gateScale.set(1, 1, len));
        f.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), gateMatrix);
      }
      for (const end of [0, 1]) {
        const unpaid = end === 0;
        const allowed = g.mode === 'both' || (unpaid ? g.mode === 'in' : g.mode === 'out');
        let c = allowed ? colorIdle : colorNo;
        if (ind === 1 && allowed) c = colorOk;
        if (ind === 2) c = colorErr;
        l.setColorAt(i * 2 + end, tmpC.copy(c));
      }
    });
    f.instanceMatrix.needsUpdate = true;
    if (l.instanceColor) l.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={flaps} args={[undefined, undefined, n * 2]} frustumCulled={false} castShadow>
        <boxGeometry args={[0.03, 0.42, 1]} />
        <meshStandardMaterial color="#c9252b" roughness={0.35} transparent opacity={0.85} />
      </instancedMesh>
      <instancedMesh ref={lights} args={[undefined, undefined, n * 2]} frustumCulled={false}>
        <boxGeometry args={[0.16, 0.02, 0.12]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ticketing, shops, booths, benches                                   */
/* ------------------------------------------------------------------ */

/** Height of the island ticket office (it stays below the departure board hanging above it). */
const OFFICE_H = 2.35;

/**
 * Box builder for a ticket point: `a` runs along its front (relative to the
 * device), `d` is the depth behind the front face (the side customers face).
 */
function ticketFrame(t: TicketPoint) {
  const f = t.foot;
  const q = t.queueDir;
  const facesZ = Math.abs(q.z) >= Math.abs(q.x);
  const dir = (facesZ ? q.z : q.x) > 0 ? 1 : -1;
  const front = facesZ ? (dir === 1 ? f.z1 : f.z0) : dir === 1 ? f.x1 : f.x0;
  const half = (facesZ ? f.x1 - f.x0 : f.z1 - f.z0) / 2;
  const depth = facesZ ? f.z1 - f.z0 : f.x1 - f.x0;
  const lb = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number) => {
    const c0 = front - dir * d0;
    const c1 = front - dir * d1;
    return facesZ ? box(t.x + a0, t.x + a1, y0, y1, Math.min(c0, c1), Math.max(c0, c1)) : box(Math.min(c0, c1), Math.max(c0, c1), y0, y1, t.z + a0, t.z + a1);
  };
  return { half, depth, lb };
}

function buildTicketing(b: Buckets<MatKey>) {
  const counters: Rect[] = [];
  for (const t of TICKET_POINTS) {
    const { half, depth, lb } = ticketFrame(t);
    if (t.kind === 'machine') {
      b.add('machine', lb(-half, half, Y, Y + 1.75, 0.25, depth));
      b.add('screen', lb(-half + 0.1, half - 0.1, Y + 1.05, Y + 1.5, 0.2, 0.27));
      b.add('orange', lb(-half, half, Y + 1.75, Y + 1.85, 0.25, depth));
      b.add('gateTop', lb(-half + 0.15, half - 0.15, Y + 0.8, Y + 0.95, 0.12, 0.32));
    } else {
      // Ticket window: perforated metal desk, dark stone top, glass screen and a backlit header.
      counters.push(t.foot);
      b.add('machine', lb(-half + 0.05, half - 0.05, Y, Y + 1.05, 0, depth));
      b.add('gateTop', lb(-half, half, Y + 1.05, Y + 1.09, -0.06, depth));
      b.add('glass', lb(-half + 0.05, half - 0.05, Y + 1.09, Y + OFFICE_H - 0.32, 0.1, 0.14));
      b.add('greySteel', lb(-half, -half + 0.06, Y + 1.09, Y + OFFICE_H, 0.06, 0.18), lb(half - 0.06, half, Y + 1.09, Y + OFFICE_H, 0.06, 0.18));
      b.add('screen', lb(-0.25, 0.25, Y + 1.15, Y + 1.45, 0.3, 0.34));
      b.add('screen', lb(-half + 0.1, half - 0.1, Y + OFFICE_H - 0.3, Y + OFFICE_H - 0.04, 0.04, 0.12));
    }
  }
  // Island office: the back office between the window rows, under one flat roof.
  for (const r of rectSubtract(TICKET_OFFICE, counters)) b.add('shopWall', rectBox(r, Y, Y + OFFICE_H));
  b.add('gateTop', rectBox(TICKET_OFFICE, Y + OFFICE_H, Y + OFFICE_H + 0.08, 0.15));
}

/** Box builder for a block with one open front: `a` along the front, `d` depth behind it. */
function frontFrame(r: Rect, axis: 'x' | 'z', dir: 1 | -1) {
  const [a0, a1] = axis === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
  const front = axis === 'z' ? (dir === 1 ? r.z1 : r.z0) : dir === 1 ? r.x1 : r.x0;
  const depth = axis === 'z' ? r.z1 - r.z0 : r.x1 - r.x0;
  const lb = (p0: number, p1: number, y0: number, y1: number, d0: number, d1: number) => {
    const c0 = front - dir * d0;
    const c1 = front - dir * d1;
    return axis === 'z' ? box(p0, p1, y0, y1, Math.min(c0, c1), Math.max(c0, c1)) : box(Math.min(c0, c1), Math.max(c0, c1), y0, y1, p0, p1);
  };
  /** World position of a point `a` along the front, `out` metres in front of it. */
  const point = (a: number, y: number, out: number): [number, number, number] => (axis === 'z' ? [a, y, front + dir * out] : [front + dir * out, y, a]);
  /** Yaw of a sign facing out of the front. */
  const yaw = axis === 'z' ? (dir === 1 ? 0 : Math.PI) : (dir * Math.PI) / 2;
  return { a0, a1, depth, lb, point, yaw };
}

/** The storefront faces the strip where its customers stand. */
function shopFrame(s: Shop) {
  const c = rectCenter(s.front);
  if (c.z > s.r.z1 || c.z < s.r.z0) return frontFrame(s.r, 'z', c.z > s.r.z1 ? 1 : -1);
  return frontFrame(s.r, 'x', c.x > s.r.x1 ? 1 : -1);
}

function buildShops(b: Buckets<MatKey>) {
  const h = 3.4;
  for (const s of SHOPS) {
    const { a0, a1, depth, lb } = shopFrame(s);
    // Back & side walls, ceiling box, storefront glass with a door gap.
    b.add('shopWall', lb(a0, a1, Y, Y + h, depth - 0.15, depth));
    b.add('shopWall', lb(a0, a0 + 0.15, Y, Y + h, 0, depth), lb(a1 - 0.15, a1, Y, Y + h, 0, depth));
    b.add('shopWall', lb(a0, a1, Y + h, Y + h + 0.15, 0, depth));
    const mid = (a0 + a1) / 2;
    b.add('glass', lb(a0 + 0.15, mid - 0.9, Y, Y + h - 0.6, -0.02, 0.02), lb(mid + 0.9, a1 - 0.15, Y, Y + h - 0.6, -0.02, 0.02));
    b.add('gateTop', lb(a0, a1, Y + h - 0.6, Y + h, -0.08, 0.08));
    // Shelves and a counter inside.
    if (depth > 3.6) for (let a = a0 + 1.2; a < a1 - 1.2; a += 2.2) b.add('machine', lb(a - 0.45, a + 0.45, Y, Y + 1.6, depth - 2.95, depth - 2.25));
    b.add('wood', lb(a0 + 0.4, Math.min(a0 + 2.4, a1 - 0.4), Y, Y + 1.0, 1.0, 1.8));
    b.add('lightPanel', lb(a0 + 0.5, a1 - 0.5, Y + h - 0.02, Y + h, 0.5, depth - 0.5));
  }
}

/** Glass staff booths beside the gate arrays. */
function buildBooths(b: Buckets<MatKey>) {
  for (const d of SERVICE_DESKS) {
    b.add('gateBody', rectBox(d, Y, Y + 1.0));
    b.add('gateTop', rectBox(d, Y + 1.0, Y + 1.04, 0.04));
    for (const e of freeEdges(d, [])) b.add('glass', edgeBox(e, Y + 1.04, Y + 2.3, 0.02, -0.05));
    for (const x of [d.x0, d.x1]) for (const z of [d.z0, d.z1]) b.add('greySteel', box(x - 0.05, x + 0.05, Y, Y + 2.3, z - 0.05, z + 0.05));
    b.add('whiteSteel', rectBox(d, Y + 2.3, Y + 2.45, 0.1));
  }
}

/** Restroom / nursing room / locker blocks: walls, two doorways and a locker bank. */
function buildAmenities(b: Buckets<MatKey>) {
  const h = 3.0;
  for (const { r, side } of AMENITIES) {
    // `side` is the direction the entrance faces; the block lies behind it.
    const { a0, a1, depth, lb } = frontFrame(r, 'x', side);
    b.add('shopWall', lb(a0, a1, Y, Y + h, depth - 0.15, depth));
    b.add('shopWall', lb(a0, a0 + 0.15, Y, Y + h, 0, depth), lb(a1 - 0.15, a1, Y, Y + h, 0, depth));
    b.add('shopWall', lb(a0, a1, Y + h, Y + h + 0.15, 0, depth));
    const doors = [a0 + 0.7, a1 - 1.9];
    const l0 = doors[0] + 1.6;
    const l1 = doors[1] - 0.4;
    // Front wall with two door openings (dark recesses); the lockers sit in a recess between them.
    b.add('shopWall', lb(a0, doors[0], Y, Y + h, 0, 0.15), lb(doors[0] + 1.2, l0, Y, Y + h, 0, 0.15), lb(l1, doors[1], Y, Y + h, 0, 0.15), lb(doors[1] + 1.2, a1, Y, Y + h, 0, 0.15));
    for (const a of doors) {
      b.add('gateTop', lb(a, a + 1.2, Y, Y + 2.2, 0.4, 0.45));
      b.add('shopWall', lb(a, a + 1.2, Y + 2.2, Y + h, 0, 0.15));
    }
    b.add('shopWall', lb(l0, l1, Y, Y + h, 0.55, 0.7), lb(l0, l1, Y + 2.3, Y + h, 0, 0.15));
    for (let row = 0; row < 4; row++) {
      for (let a = l0 + 0.05; a < l1 - 0.45; a += 0.48) {
        b.add('locker', lb(a + 0.02, a + 0.46, Y + 0.1 + row * 0.52, Y + 0.58 + row * 0.52, 0.05, 0.55));
      }
    }
    b.add('gateTop', lb(a0, a1, Y + h - 0.5, Y + h, -0.25, 0));
  }
}

function buildBenches(b: Buckets<MatKey>) {
  // Waiting-zone floor finish under the seating blocks of each paid area.
  for (const id of PAID_IDS) {
    const blocks = BENCH_BLOCKS.filter((k) => k.paid === id).map((k) => k.r);
    if (blocks.length === 0) continue;
    const zone = rect(Math.min(...blocks.map((r) => r.x0)) - 1.6, Math.max(...blocks.map((r) => r.x1)) + 1.6, Math.min(...blocks.map((r) => r.z0)) - 1.6, Math.max(...blocks.map((r) => r.z1)) + 1.6);
    b.add('waitFloor', rectPlane(zone, Y + 0.005, 1.2));
  }
  for (const { r } of BENCH_BLOCKS) {
    const cz = (r.z0 + r.z1) / 2;
    b.add('benchFrame', box(r.x0, r.x1, Y + 0.38, Y + 0.95, cz - 0.04, cz + 0.04));
    const seats = Math.round((r.x1 - r.x0) / 0.75);
    for (const face of [-1, 1]) {
      for (let i = 0; i < seats; i++) {
        const x0 = r.x0 + i * 0.75 + 0.03;
        b.add('wood', box(x0, x0 + 0.69, Y + 0.4, Y + 0.46, cz + face * 0.06, cz + face * 0.52));
        b.add('wood', box(x0, x0 + 0.69, Y + 0.5, Y + 0.92, cz + face * 0.05, cz + face * 0.09));
      }
    }
    for (const x of [r.x0 + 0.1, (r.x0 + r.x1) / 2, r.x1 - 0.1]) b.add('benchFrame', box(x - 0.04, x + 0.04, Y, Y + 0.4, cz - 0.5, cz + 0.5));
  }
}

/* ------------------------------------------------------------------ */
/* Signage                                                             */
/* ------------------------------------------------------------------ */

const SIGN_Y = Y + 3.4;
const HANG = CONCOURSE_CEILING_Y;
/**
 * Departure boards hang below the concourse ceiling: a 5-row board is about
 * half as tall as it is wide, so keep its top edge under the slab above.
 */
const BOARD_W_M = 5.0;
const BOARD_Y = CONCOURSE_CEILING_Y - 0.35 - (BOARD_W_M * (120 + 5 * 78)) / 1024 / 2;

type Vec3 = [number, number, number];

interface SignDef {
  key: string;
  pos: Vec3;
  rot: number;
  width: number;
  main: string;
  sub?: string;
  accent?: string;
  hang?: boolean;
  doubleSided?: boolean;
}

/** Groups of ticket machines that stand side by side (same hall, same facing). */
function machineGroups() {
  const groups = new Map<string, TicketPoint[]>();
  for (const t of TICKET_POINTS) {
    if (t.kind !== 'machine') continue;
    const key = `${t.hall}:${t.queueDir.x}:${t.queueDir.z}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.entries()];
}

function concourseSigns(): SignDef[] {
  const out: SignDef[] = [];
  const office = rectCenter(TICKET_OFFICE);

  // Gate arrays: "to platforms" towards the unpaid hall, exits towards the paid area.
  for (const arr of GATE_ARRAYS) {
    const exits = EXITS.filter((e) => e.hall === arr.hall).map((e) => e.id).join(' · ');
    out.push({ key: `gin${arr.id}`, pos: [arr.x + arr.unpaid * 4.5, SIGN_Y, 0], rot: (arr.unpaid * Math.PI) / 2, width: 8, main: `${arr.name}  進站`, sub: `Ticket Gates · ${PAID_AREAS[arr.paid].name}`, accent: '#e8731a', hang: true, doubleSided: false });
    out.push({ key: `gout${arr.id}`, pos: [arr.x - arr.unpaid * 5, SIGN_Y, 0], rot: (-arr.unpaid * Math.PI) / 2, width: 7, main: `出口 ${exits}`, sub: `Exit · ${HALLS[arr.hall].name}`, accent: EXIT_ACCENT, hang: true, doubleSided: false });
  }

  // Platform banks: one sign above the foot of each bank, facing the people approaching it.
  for (const k of BANKS) {
    if (k.upper !== Level.Platform || k.island === undefined) continue;
    const isl = ISLANDS[k.island];
    const faces = TRACKS.filter((t) => t.island === isl.id).map((t) => t.platform).join(' · ');
    out.push({
      key: `p${k.id}`,
      pos: [k.bottomS - k.sign * 1.0, SIGN_Y, k.perp],
      rot: (-k.sign * Math.PI) / 2,
      width: 4.2,
      main: `${faces} ${isl.dir === 1 ? '北上月台' : '南下月台'}`,
      sub: isl.dir === 1 ? '往 台北・南港  Northbound' : '往 嘉義・左營  Southbound',
      accent: dirAccent(isl.dir),
      hang: true,
    });
  }

  // Banks down to the 1F lobbies.
  for (const k of BANKS) {
    if (k.upper !== Level.Concourse || k.outdoor) continue;
    out.push({ key: `g${k.id}`, pos: [k.topS + k.sign * 3.2, SIGN_Y, k.perp], rot: (k.sign * Math.PI) / 2, width: 4.6, main: k.label, sub: EXITS.filter((e) => e.bankId === k.id).map((e) => `出口 ${e.id}`).join(' · '), accent: EXIT_ACCENT, hang: true, doubleSided: false });
  }

  // Ticket office (both end walls) and ticket machine rows.
  for (const s of [-1, 1]) {
    const x = s === 1 ? TICKET_OFFICE.x1 : TICKET_OFFICE.x0;
    out.push({ key: `office${s}`, pos: [x + s * 0.06, Y + 1.75, office.z], rot: (s * Math.PI) / 2, width: Math.min(3.6, TICKET_OFFICE.z1 - TICKET_OFFICE.z0 - 0.6), main: '售票處', sub: 'Tickets', accent: '#e8731a', doubleSided: false });
  }
  for (const [key, list] of machineGroups()) {
    const q = list[0].queueDir;
    const cx = list.reduce((s, t) => s + t.x, 0) / list.length;
    const cz = list.reduce((s, t) => s + t.z, 0) / list.length;
    const span = Math.max(...list.map((t) => (q.x === 0 ? t.x : t.z))) - Math.min(...list.map((t) => (q.x === 0 ? t.x : t.z)));
    out.push({ key: `tm${key}`, pos: [cx, Y + 2.45, cz], rot: Math.atan2(q.x, q.z), width: Math.min(5, span + 1.2), main: '自動售票機', sub: 'Ticket Machines', accent: '#e8731a', doubleSided: false });
  }

  // Transfer corridor, restrooms, waiting areas, staff booths.
  const corridorDoor = DOORWAYS.find((d) => RAIL_CORRIDOR.some((r) => r.x0 <= d.x && r.x1 >= d.x && (d.wall === 1 ? r.z0 : r.z1) === d.wall * CONCOURSE_BOX.z1));
  if (corridorDoor) {
    out.push({ key: 'transfer', pos: [corridorDoor.x, SIGN_Y, corridorDoor.wall * (CONCOURSE_BOX.z1 - 4.5)], rot: corridorDoor.wall === 1 ? Math.PI : 0, width: Math.min(5, corridorDoor.width), main: '轉乘 臺鐵・捷運', sub: 'TRA Xinwuri · Metro', accent: '#3fb950', hang: true });
  }
  AMENITIES.forEach(({ r, side }, i) => {
    const f = frontFrame(r, 'x', side);
    out.push({ key: `am${i}`, pos: f.point((f.a0 + f.a1) / 2, Y + 2.75, 0.3), rot: f.yaw, width: 5.2, main: '化妝室・哺集乳室・置物櫃', sub: 'Restrooms · Nursing Room · Lockers', accent: '#58a6ff', doubleSided: false });
  });
  for (const id of PAID_IDS) {
    // Beyond the escalator group, on the side away from the central hall.
    const r = PAID_AREAS[id].r;
    out.push({ key: `wait${id}`, pos: [GROUP_X[id] + (r.x0 + r.x1 >= 0 ? 14 : -14), SIGN_Y, 0], rot: Math.PI / 2, width: 5, main: `${PAID_AREAS[id].name} 候車區`, sub: 'Waiting Area', accent: '#3fb950', hang: true });
  }
  SERVICE_DESKS.forEach((d, i) => {
    out.push({ key: `desk${i}`, pos: [(d.x0 + d.x1) / 2, Y + 2.8, (d.z0 + d.z1) / 2], rot: Math.PI / 2, width: 2.8, main: '服務台', sub: 'Information', accent: '#58a6ff' });
  });
  return out;
}

function ConcourseSigns() {
  const signs = useMemo(
    () => concourseSigns().map((s) => ({ ...s, spec: signSpec(s.main, s.sub, s.accent) })),
    [],
  );
  const shopSigns = useMemo(
    () =>
      SHOPS.map((s, i) => {
        const f = shopFrame(s);
        return {
          key: `shop${i}`,
          pos: f.point((f.a0 + f.a1) / 2, Y + 3.1, 0.1),
          rot: f.yaw,
          width: Math.min(5, f.a1 - f.a0 - 1),
          spec: { lines: [s.name], bg: '#3a2a1c', fg: '#ffe7c2', width: 768, height: 160 },
        };
      }),
    [],
  );
  const office = rectCenter(TICKET_OFFICE);
  return (
    <group>
      <ExitSigns floor="2F" hangTo={HANG} />
      {signs.map((s) => (
        <Sign key={s.key} position={s.pos} rotationY={s.rot} width={s.width} spec={s.spec} hangTo={s.hang ? HANG : undefined} doubleSided={s.doubleSided ?? true} />
      ))}
      {shopSigns.map((s) => (
        <Sign key={s.key} position={s.pos} rotationY={s.rot} width={s.width} spec={s.spec} doubleSided={false} />
      ))}
      {/* Central hall: one board over the ticket office, read from the east and west doors. */}
      <DepartureBoard position={[office.x, BOARD_Y, office.z]} rotationY={0} width={BOARD_W_M} rows={5} hangTo={HANG} />
      {/* One board in each paid area, at the escalator / elevator group, read along the hall. */}
      {PAID_IDS.map((id) => (
        <DepartureBoard key={id} position={[GROUP_X[id], BOARD_Y, 0]} rotationY={Math.PI / 2} width={BOARD_W_M} rows={5} hangTo={HANG} title={`${PAID_AREAS[id].name} 列車資訊`} />
      ))}
    </group>
  );
}

/** Floors, piers, gate cabinets, fences, ticketing, shops, booths, benches, amenity blocks. */
export function ConcourseStatic() {
  return (
    <group>
      <StaticParts build={buildFloors} cast={false} />
      <StaticParts build={buildColumns} />
      <StaticParts build={buildGateCabinets} />
      <StaticParts build={buildFences} />
      <StaticParts build={buildTicketing} />
      <StaticParts build={buildShops} />
      <StaticParts build={buildBooths} />
      <StaticParts build={buildBenches} />
      <StaticParts build={buildAmenities} />
    </group>
  );
}

/** Gate flaps and indicator lights, departure boards and every text sign. */
export function ConcourseDynamic() {
  return (
    <group>
      <GateDynamics />
      <ConcourseSigns />
    </group>
  );
}

export function Concourse() {
  return (
    <group>
      <ConcourseStatic />
      <ConcourseDynamic />
    </group>
  );
}
