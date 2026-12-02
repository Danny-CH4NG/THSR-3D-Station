/**
 * Crowd density overlay (persons / m², moving average from the simulation),
 * drawn as a translucent single-hue ramp just above each floor.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useApp } from '../state/store';
import { LEVEL_Y, type Level } from '../world/layout';
import { useLevelVisible } from './LevelGroup';

/** Density at which the ramp saturates (persons / m², LOS-E region). */
export const HEAT_MAX = 1.5;

/**
 * Classic density heatmap ramp (blue → cyan → green → yellow → red), as
 * requested for the demo; opacity also rises with density so sparse areas
 * stay mostly transparent.
 */
export const HEAT_RAMP = ['#2b4cff', '#00b7ff', '#00d17a', '#b5e61d', '#ffd400', '#ff8a00', '#e8170c'];
const RAMP = HEAT_RAMP.map((c) => new THREE.Color(c));

export const heatColor = (v: number, out = new THREE.Color()) => {
  const k = Math.min(1, Math.max(0, v / HEAT_MAX)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(k));
  return out.copy(RAMP[i]).lerp(RAMP[i + 1], k - i);
};

/** Binomial 5-tap blur, applied separably, so the per-cell counts read as a field. */
const KERNEL = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];

export function smoothField(src: ArrayLike<number>, w: number, h: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        acc += src[z * w + xx] * KERNEL[k + 2];
      }
      tmp[z * w + x] = acc;
    }
  }
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const zz = Math.min(h - 1, Math.max(0, z + k));
        acc += tmp[zz * w + x] * KERNEL[k + 2];
      }
      out[z * w + x] = acc;
    }
  }
  return out;
}

function HeatLayer({ index }: { index: number }) {
  const grid = useApp((s) => s.heatmap?.[index]);
  const visible = useLevelVisible(grid?.level ?? 0);
  const tex = useMemo(() => {
    if (!grid) return null;
    const t = new THREE.DataTexture(new Uint8Array(grid.w * grid.h * 4), grid.w, grid.h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
    // Allocate once per grid size.
  }, [grid?.w, grid?.h]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!grid || !tex) return;
    const px = tex.image.data as Uint8Array;
    const field = smoothField(grid.data, grid.w, grid.h);
    const c = new THREE.Color();
    for (let i = 0; i < field.length; i++) {
      const v = field[i];
      heatColor(v, c);
      const o = i * 4;
      px[o] = Math.round(c.r * 255);
      px[o + 1] = Math.round(c.g * 255);
      px[o + 2] = Math.round(c.b * 255);
      const k = Math.min(1, v / HEAT_MAX);
      px[o + 3] = v < 0.04 ? 0 : Math.round((0.35 + 0.5 * Math.sqrt(k)) * 255);
    }
    tex.needsUpdate = true;
  }, [grid, tex]);

  if (!grid || !tex) return null;
  const w = grid.w * grid.cell;
  const h = grid.h * grid.cell;
  return (
    <mesh visible={visible} position={[grid.x0 + w / 2, LEVEL_Y[grid.level as Level] + 0.08, grid.z0 + h / 2]} rotation-x={Math.PI / 2} renderOrder={5}>
      <planeGeometry args={[w, h]} />
      {/* Rotated +90° so texture row 0 (grid z0) lands on the low-z edge; seen from above via DoubleSide. */}
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-4} />
    </mesh>
  );
}

export function Heatmap() {
  const n = useApp((s) => s.heatmap?.length ?? 0);
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <HeatLayer key={i} index={i} />
      ))}
    </group>
  );
}
