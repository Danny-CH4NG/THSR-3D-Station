import { useMemo } from 'react';
import type * as THREE from 'three';
import type { Rect } from '../../world/layout';
import { Buckets, box } from '../geom';
import { mats, type Materials } from '../materials';

export type MatKey = keyof Materials;

export interface StaticPartsProps {
  /** Fills the buckets once (geometry keyed by shared material name). */
  build: (b: Buckets<MatKey>) => void;
  cast?: boolean;
  receive?: boolean;
  /** Material keys that never cast shadows (glass, large overhead shells). */
  noCast?: MatKey[];
}

/** Static merged geometry, one draw call per material. */
export function StaticParts({ build, cast = true, receive = true, noCast = [] }: StaticPartsProps) {
  // `build` is a module-level function in every caller, so it never changes.
  const parts = useMemo(() => {
    const b = new Buckets<MatKey>();
    build(b);
    return b.build();
  }, [build]);
  const m = mats();
  return (
    <group>
      {parts.map(({ key, geometry }) => {
        const material = m[key] as THREE.Material;
        const transparent = material.transparent;
        return (
          <mesh
            key={key}
            geometry={geometry}
            material={material}
            castShadow={cast && !transparent && !noCast.includes(key)}
            receiveShadow={receive && !transparent}
            matrixAutoUpdate={false}
          />
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Shared layout helpers for the procedural builders                   */
/* ------------------------------------------------------------------ */

/** Removes the `cuts` intervals from [s0, s1] and returns what is left. */
export function cutSpans(s0: number, s1: number, cuts: readonly (readonly [number, number])[], min = 0.05): [number, number][] {
  const sorted = cuts.filter(([a, c]) => c > s0 && a < s1).sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let s = s0;
  for (const [a, c] of sorted) {
    if (a - s > min) out.push([s, a]);
    s = Math.max(s, c);
  }
  if (s1 - s > min) out.push([s, s1]);
  return out;
}

/** A straight stretch of a rectangle edge. */
export interface EdgeSpan {
  /** Axis the edge runs along. */
  axis: 'x' | 'z';
  /** Fixed coordinate on the other axis. */
  at: number;
  s0: number;
  s1: number;
  /** Direction (on the other axis) pointing away from the rectangle. */
  out: 1 | -1;
}

/**
 * Edges of a rectangle minus the stretches where one of the `attached`
 * rectangles adjoins or crosses it (door openings, connecting decks, stairs).
 */
export function freeEdges(r: Rect, attached: readonly Rect[], tol = 0.3): EdgeSpan[] {
  const edges: EdgeSpan[] = [
    { axis: 'x', at: r.z0, s0: r.x0, s1: r.x1, out: -1 },
    { axis: 'x', at: r.z1, s0: r.x0, s1: r.x1, out: 1 },
    { axis: 'z', at: r.x0, s0: r.z0, s1: r.z1, out: -1 },
    { axis: 'z', at: r.x1, s0: r.z0, s1: r.z1, out: 1 },
  ];
  const out: EdgeSpan[] = [];
  for (const e of edges) {
    const cuts: [number, number][] = [];
    for (const a of attached) {
      const lo = e.axis === 'x' ? a.z0 : a.x0;
      const hi = e.axis === 'x' ? a.z1 : a.x1;
      if (lo > e.at + tol || hi < e.at - tol) continue;
      cuts.push(e.axis === 'x' ? [a.x0, a.x1] : [a.z0, a.z1]);
    }
    for (const [s0, s1] of cutSpans(e.s0, e.s1, cuts)) out.push({ ...e, s0, s1 });
  }
  return out;
}

/** Box standing on an edge span: `t` is its half thickness across the edge. */
export const edgeBox = (e: EdgeSpan, y0: number, y1: number, t: number, shift = 0): THREE.BufferGeometry => {
  const c = e.at + e.out * shift;
  return e.axis === 'x' ? box(e.s0, e.s1, y0, y1, c - t, c + t) : box(c - t, c + t, y0, y1, e.s0, e.s1);
};
