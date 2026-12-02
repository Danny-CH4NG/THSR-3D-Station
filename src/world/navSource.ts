import { LEVEL_Y, walkRegions, type Rect, type WalkRegion } from './layout';

const EPS = 1e-6;

const overlaps = (a: Rect, b: Rect) =>
  a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;

/**
 * Subtracts axis-aligned holes from a base rectangle.
 * Sweeps along x: every hole edge splits the base into strips, and inside each
 * strip the covered z-intervals are removed. Adjacent strips with identical
 * remaining intervals are merged to keep the triangle count low.
 */
export function rectSubtract(base: Rect, holes: Rect[]): Rect[] {
  const relevant = holes.filter((h) => overlaps(base, h));
  if (relevant.length === 0) return [base];

  const xs = new Set<number>([base.x0, base.x1]);
  for (const h of relevant) {
    if (h.x0 > base.x0 && h.x0 < base.x1) xs.add(h.x0);
    if (h.x1 > base.x0 && h.x1 < base.x1) xs.add(h.x1);
  }
  const cuts = [...xs].sort((a, b) => a - b);

  type Strip = { x0: number; x1: number; spans: [number, number][] };
  const strips: Strip[] = [];

  for (let i = 0; i < cuts.length - 1; i++) {
    const x0 = cuts[i];
    const x1 = cuts[i + 1];
    if (x1 - x0 < EPS) continue;
    const mid = (x0 + x1) / 2;
    const covering = relevant
      .filter((h) => h.x0 < mid && h.x1 > mid)
      .map((h) => [Math.max(h.z0, base.z0), Math.min(h.z1, base.z1)] as [number, number])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);

    const spans: [number, number][] = [];
    let z = base.z0;
    for (const [a, b] of covering) {
      if (a > z + EPS) spans.push([z, a]);
      z = Math.max(z, b);
    }
    if (base.z1 > z + EPS) spans.push([z, base.z1]);

    const prev = strips[strips.length - 1];
    const same =
      prev &&
      Math.abs(prev.x1 - x0) < EPS &&
      prev.spans.length === spans.length &&
      prev.spans.every((s, k) => Math.abs(s[0] - spans[k][0]) < EPS && Math.abs(s[1] - spans[k][1]) < EPS);
    if (same) prev.x1 = x1;
    else strips.push({ x0, x1, spans });
  }

  const out: Rect[] = [];
  for (const s of strips) {
    for (const [z0, z1] of s.spans) out.push({ x0: s.x0, x1: s.x1, z0, z1 });
  }
  return out;
}

/** Walkable rectangles of a region after removing all holes. */
export function regionRects(region: WalkRegion): Rect[] {
  return region.base.flatMap((b) => rectSubtract(b, region.holes));
}

export interface NavSourceMesh {
  positions: Float32Array;
  indices: Uint32Array;
  rects: { level: number; rect: Rect }[];
}

/**
 * Builds flat floor triangles for every walkable rectangle on every level.
 * Winding is chosen so that (v1 - v0) x (v2 - v0) points up (+y), which is
 * what Recast uses to classify walkable triangles.
 */
export function buildNavSource(regions: WalkRegion[] = walkRegions()): NavSourceMesh {
  const pos: number[] = [];
  const idx: number[] = [];
  const rects: { level: number; rect: Rect }[] = [];

  for (const region of regions) {
    const y = LEVEL_Y[region.level];
    for (const r of regionRects(region)) {
      rects.push({ level: region.level, rect: r });
      const base = pos.length / 3;
      pos.push(r.x0, y, r.z0, r.x0, y, r.z1, r.x1, y, r.z1, r.x1, y, r.z0);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), rects };
}
