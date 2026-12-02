/**
 * Trains: 12-car high-speed trainsets in a white / orange livery (generic,
 * no operator marks). Geometry is lofted from a body cross-section; the two
 * end cars get a long tapered nose. Instances are driven by the frame data.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { frames } from '../sim/client';
import { MAX_TRAINS, TRAIN_STRIDE } from '../sim/protocol';
import { TRACKS, TRAIN, doorOffsetOf } from '../world/layout';

const HALF = TRAIN.carLength / 2;
const NOSE = 9.2;

const COL = {
  skirt: new THREE.Color('#70777e'),
  white: new THREE.Color('#f3f4f5'),
  orange: new THREE.Color('#e8731a'),
  black: new THREE.Color('#1b1d20'),
  window: new THREE.Color('#25313b'),
};

interface PP {
  z: number;
  y: number;
  c: THREE.Color;
  /** Marks points in the cab window zone of the nose. */
  top?: boolean;
}

/** Closed cross-section loop (bottom centre → +z side → top → -z side). */
function section(): PP[] {
  const half: PP[] = [
    { z: 0, y: 0.55, c: COL.skirt },
    { z: 1.45, y: 0.55, c: COL.skirt },
    { z: 1.66, y: 0.75, c: COL.skirt },
    { z: 1.69, y: 0.92, c: COL.skirt },
    { z: 1.69, y: 0.92, c: COL.white },
    { z: 1.69, y: 1.68, c: COL.white },
    { z: 1.69, y: 1.68, c: COL.orange },
    { z: 1.69, y: 1.84, c: COL.orange },
    { z: 1.69, y: 1.84, c: COL.black },
    { z: 1.69, y: 1.9, c: COL.black },
    { z: 1.69, y: 1.9, c: COL.white },
    { z: 1.69, y: 2.02, c: COL.white },
    { z: 1.69, y: 2.02, c: COL.window },
    { z: 1.68, y: 2.3, c: COL.window },
    { z: 1.64, y: 2.6, c: COL.window },
    { z: 1.64, y: 2.6, c: COL.white },
    { z: 1.58, y: 2.88, c: COL.white },
    { z: 1.44, y: 3.28, c: COL.white, top: true },
    { z: 1.1, y: 3.55, c: COL.white, top: true },
    { z: 0.55, y: 3.64, c: COL.white, top: true },
    { z: 0, y: 3.65, c: COL.white, top: true },
  ];
  const other = half
    .slice(1, -1)
    .reverse()
    .map((p) => ({ ...p, z: -p.z }));
  // Reversing keeps colour boundaries right: each duplicate pair flips with the walk direction.
  return [...half, ...other, { ...half[0] }];
}

const SECTION = section();

interface Ring {
  x: number;
  pts: { y: number; z: number; c: THREE.Color }[];
}

function loft(rings: Ring[], capEnd: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const n = rings[0].pts.length;
  for (const r of rings) {
    for (const p of r.pts) {
      pos.push(r.x, p.y, p.z);
      col.push(p.c.r, p.c.g, p.c.b);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n - 1; k++) {
      const a = rings[0].pts[k];
      const b = rings[0].pts[k + 1];
      if (a.y === b.y && a.z === b.z) continue;
      const i0 = i * n + k;
      const i1 = i * n + k + 1;
      const j0 = (i + 1) * n + k;
      const j1 = (i + 1) * n + k + 1;
      idx.push(i0, j0, i1, i1, j0, j1);
    }
  }
  if (capEnd) {
    // Fan caps at both ends (the inner end is hidden by the gangway anyway).
    for (const [ri, flip] of [
      [0, true],
      [rings.length - 1, false],
    ] as const) {
      const r = rings[ri];
      const centre = pos.length / 3;
      const cy = r.pts.reduce((s, p) => s + p.y, 0) / n;
      pos.push(r.x, cy, 0);
      col.push(COL.white.r, COL.white.g, COL.white.b);
      for (let k = 0; k < n - 1; k++) {
        const a = ri * n + k;
        const b = ri * n + k + 1;
        if (flip) idx.push(centre, a, b);
        else idx.push(centre, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const plainRing = (x: number): Ring => ({ x, pts: SECTION.map((p) => ({ y: p.y, z: p.z, c: p.c })) });

function middleCar() {
  return loft([plainRing(-HALF), plainRing(HALF)], true);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** End car with the nose towards +x. */
function noseCar() {
  const rings: Ring[] = [plainRing(-HALF)];
  const bodyEnd = HALF - NOSE;
  rings.push(plainRing(bodyEnd));
  const steps = 26;
  for (let i = 1; i <= steps; i++) {
    const s = i / steps;
    const x = bodyEnd + NOSE * s;
    const w = 1 - 0.3 * s * s - 0.5 * smooth(0.82, 1, s);
    const bottom = 0.55 + 0.38 * Math.pow(s, 2.4);
    const top = 3.65 - 2.3 * Math.pow(smooth(0.02, 1, s), 0.8) - 0.12 * smooth(0.9, 1, s);
    const cab = s > 0.12 && s < 0.34;
    rings.push({
      x,
      pts: SECTION.map((p) => {
        const f = (p.y - 0.55) / 3.1;
        const c = cab && p.top ? COL.window : p.c;
        return { y: bottom + f * (top - bottom), z: p.z * w, c };
      }),
    });
  }
  return loft(rings, true);
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const CARS = TRAIN.cars;
const tmpM = new THREE.Matrix4();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const ID = new THREE.Quaternion();

export function Trains() {
  const mid = useRef<THREE.InstancedMesh>(null);
  const nose = useRef<THREE.InstancedMesh>(null);
  const bogie = useRef<THREE.InstancedMesh>(null);
  const gangway = useRef<THREE.InstancedMesh>(null);
  const doorPanel = useRef<THREE.InstancedMesh>(null);
  const doorGap = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const tail = useRef<THREE.InstancedMesh>(null);
  const panto = useRef<THREE.InstancedMesh>(null);

  const geo = useMemo(() => ({ mid: middleCar(), nose: noseCar() }), []);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15 }), []);

  useFrame(() => {
    const meshes = [mid.current, nose.current, bogie.current, gangway.current, doorPanel.current, doorGap.current, head.current, tail.current, panto.current];
    if (meshes.some((m) => !m)) return;
    const f = frames.curr;
    const prev = frames.prev;
    const span = Math.max(16, frames.currAt - frames.prevAt);
    const alpha = Math.min(1, Math.max(0, (performance.now() - frames.currAt) / span));
    let nMid = 0;
    let nNose = 0;
    let nBogie = 0;
    let nGang = 0;
    let nDoor = 0;
    let nLamp = 0;
    let nPanto = 0;
    const count = f ? Math.min(f.trainCount, MAX_TRAINS) : 0;
    for (let i = 0; i < count; i++) {
      const o = i * TRAIN_STRIDE;
      const key = f!.trains[o];
      const track = TRACKS[f!.trains[o + 1]];
      let x = f!.trains[o + 2];
      let doorOpen = f!.trains[o + 4];
      if (prev) {
        for (let j = 0; j < prev.trainCount; j++) {
          const po = j * TRAIN_STRIDE;
          if (prev.trains[po] === key) {
            const px = prev.trains[po + 2];
            if (Math.abs(x - px) < 400) x = px + (x - px) * alpha;
            doorOpen = prev.trains[po + 4] + (doorOpen - prev.trains[po + 4]) * alpha;
            break;
          }
        }
      }
      const y = TRAIN.railTopY;
      const z = track.z;
      for (let c = 0; c < CARS; c++) {
        const cx = x + (c - (CARS - 1) / 2) * TRAIN.carPitch;
        tmpP.set(cx, y, z);
        if (c === 0 || c === CARS - 1) {
          tmpM.compose(tmpP, c === 0 ? FLIP : ID, tmpS.set(1, 1, 1));
          nose.current!.setMatrixAt(nNose++, tmpM);
        } else {
          tmpM.compose(tmpP, ID, tmpS.set(1, 1, 1));
          mid.current!.setMatrixAt(nMid++, tmpM);
        }
        for (const bx of [-8.6, 8.6]) {
          tmpM.compose(tmpP.set(cx + bx, y + 0.5, z), ID, tmpS.set(1, 1, 1));
          bogie.current!.setMatrixAt(nBogie++, tmpM);
        }
        if (c < CARS - 1) {
          tmpM.compose(tmpP.set(cx + TRAIN.carPitch / 2, y + 2.0, z), ID, tmpS.set(1, 1, 1));
          gangway.current!.setMatrixAt(nGang++, tmpM);
        }
        if (c === 4 || c === 8) {
          tmpM.compose(tmpP.set(cx + 6, y + 3.65, z), ID, tmpS.set(1, 1, 1));
          panto.current!.setMatrixAt(nPanto++, tmpM);
        }
        // Doors on both sides: the gap scales open, the panel slides towards the car centre.
        const dx = cx + doorOffsetOf(c);
        const slide = Math.sign(-doorOffsetOf(c));
        for (const side of [-1, 1]) {
          const dz = z + side * (TRAIN.width / 2 + 0.012);
          tmpM.compose(tmpP.set(dx, y + 2.17, dz), ID, tmpS.set(Math.max(0.001, doorOpen), 1, 1));
          doorGap.current!.setMatrixAt(nDoor, tmpM);
          tmpM.compose(tmpP.set(dx + slide * doorOpen * (TRAIN.doorWidth + 0.05), y + 2.17, z + side * (TRAIN.width / 2 + 0.03)), ID, tmpS.set(1, 1, 1));
          doorPanel.current!.setMatrixAt(nDoor, tmpM);
          nDoor++;
        }
      }
      // Head / tail lamps at the nose tips (front = direction of travel).
      for (const end of [-1, 1]) {
        const tipX = x + end * (TRAIN.carPitch * (CARS / 2) - 0.2 - (TRAIN.carPitch - TRAIN.carLength) / 2);
        const isFront = end === track.dir;
        const lamps = isFront ? head.current! : tail.current!;
        for (const side of [-1, 1]) {
          tmpM.compose(tmpP.set(tipX - end * 0.7, y + 1.1, z + side * 0.62), ID, tmpS.set(1, 1, 1));
          lamps.setMatrixAt(nLamp, tmpM);
          (isFront ? tail.current! : head.current!).setMatrixAt(nLamp, tmpM.makeScale(0, 0, 0));
          nLamp++;
        }
      }
    }
    mid.current!.count = nMid;
    nose.current!.count = nNose;
    bogie.current!.count = nBogie;
    gangway.current!.count = nGang;
    doorPanel.current!.count = nDoor;
    doorGap.current!.count = nDoor;
    head.current!.count = nLamp;
    tail.current!.count = nLamp;
    panto.current!.count = nPanto;
    for (const m of meshes) m!.instanceMatrix.needsUpdate = true;
  });

  const N = MAX_TRAINS;
  return (
    <group>
      <instancedMesh ref={mid} args={[geo.mid, bodyMat, N * (CARS - 2)]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={nose} args={[geo.nose, bodyMat, N * 2]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={bogie} args={[undefined, undefined, N * CARS * 2]} frustumCulled={false}>
        <boxGeometry args={[3.4, 0.8, 2.5]} />
        <meshStandardMaterial color="#2b2f33" roughness={0.7} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={gangway} args={[undefined, undefined, N * CARS]} frustumCulled={false}>
        <boxGeometry args={[0.5, 2.9, 2.7]} />
        <meshStandardMaterial color="#2d3134" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={panto} args={[undefined, undefined, N * 2]} frustumCulled={false}>
        <boxGeometry args={[1.8, 0.45, 1.6]} />
        <meshStandardMaterial color="#3a3f45" roughness={0.5} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={doorGap} args={[undefined, undefined, N * CARS * 2]} frustumCulled={false}>
        <boxGeometry args={[TRAIN.doorWidth, 1.9, 0.02]} />
        <meshStandardMaterial color="#14181c" emissive="#3b3326" emissiveIntensity={0.5} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={doorPanel} args={[undefined, undefined, N * CARS * 2]} frustumCulled={false}>
        <boxGeometry args={[TRAIN.doorWidth, 1.9, 0.03]} />
        <meshStandardMaterial color="#e3e6e8" roughness={0.35} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, N * 4]} frustumCulled={false}>
        <boxGeometry args={[0.5, 0.16, 0.36]} />
        <meshBasicMaterial color={new THREE.Color('#fff7e0').multiplyScalar(4)} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={tail} args={[undefined, undefined, N * 4]} frustumCulled={false}>
        <boxGeometry args={[0.5, 0.16, 0.36]} />
        <meshBasicMaterial color={new THREE.Color('#ff2a1a').multiplyScalar(3)} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
