import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rect } from '../world/layout';

/** Axis-aligned box spanning the given ranges. */
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

/** Box over a floor rectangle between two heights. */
export const rectBox = (r: Rect, y0: number, y1: number, pad = 0) => box(r.x0 - pad, r.x1 + pad, y0, y1, r.z0 - pad, r.z1 + pad);

/** Horizontal plane over a rectangle (facing up), UVs in meters / `uvScale`. */
export const rectPlane = (r: Rect, y: number, uvScale = 1): THREE.BufferGeometry => {
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / uvScale, pos.getZ(i) / uvScale);
  return g;
};

/** Merges geometries (dropping attributes that are not shared by all). */
export const merge = (geoms: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  if (geoms.length === 0) return new THREE.BufferGeometry();
  const withColor = geoms.every((g) => g.attributes.color);
  const cleaned = geoms.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(n.attributes))
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(withColor && key === 'color')) n.deleteAttribute(key);
    if (!n.attributes.uv) {
      n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    }
    return n;
  });
  const m = mergeGeometries(cleaned, false);
  if (!m) throw new Error('merge failed');
  return m;
};

/** Vertical cylinder (column) standing on y0. */
export const column = (x: number, z: number, r: number, y0: number, y1: number, seg = 16) => {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
};

/** Thin vertical panel between two floor points. */
export const panel = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, t = 0.02) => {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = new THREE.BoxGeometry(len, y1 - y0, t);
  g.rotateY(-Math.atan2(z1 - z0, x1 - x0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

/** Box oriented along a segment (rails, beams, handrails). */
export const beam = (a: THREE.Vector3, b: THREE.Vector3, w: number, h: number): THREE.BufferGeometry => {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.BoxGeometry(len, h, w);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
};

/** Deterministic pseudo random generator for decoration placement. */
export const prng = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/** Collects geometries per material key and merges each group once. */
export class Buckets<K extends string = string> {
  private readonly groups = new Map<K, THREE.BufferGeometry[]>();

  add(key: K, ...geoms: THREE.BufferGeometry[]): this {
    let list = this.groups.get(key);
    if (!list) {
      list = [];
      this.groups.set(key, list);
    }
    list.push(...geoms);
    return this;
  }

  build(): { key: K; geometry: THREE.BufferGeometry }[] {
    const out: { key: K; geometry: THREE.BufferGeometry }[] = [];
    for (const [key, list] of this.groups) {
      if (list.length === 0) continue;
      const geometry = merge(list);
      geometry.computeBoundingSphere();
      out.push({ key, geometry });
    }
    return out;
  }
}

/** Box with UVs in world meters (u along the longer horizontal side). */
export const boxUV = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, scale = 1) => {
  const g = box(x0, x1, y0, y1, z0, z1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ny > 0.5) uv.setXY(i, x / scale, z / scale);
    else if (nx > 0.5) uv.setXY(i, z / scale, y / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  return g;
};

/** Paints a constant vertex colour on a geometry (for vertexColors materials). */
export const tint = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation) => {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
};
