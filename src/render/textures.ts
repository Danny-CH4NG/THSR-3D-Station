/**
 * Procedural canvas textures (floors, pavers, signage text). Text uses the
 * system CJK fonts, so nothing is downloaded at runtime.
 */
import * as THREE from 'three';
import { prng } from './geom';

export const FONT_STACK = '"Microsoft JhengHei", "Noto Sans TC", "PingFang TC", "Heiti TC", "Noto Sans CJK TC", sans-serif';

const cache = new Map<string, THREE.Texture>();

const canvasTexture = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture => {
  const hit = cache.get(key);
  if (hit) return hit as THREE.CanvasTexture;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
};

const noise = (ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) => {
  const img = ctx.getImageData(0, 0, w, h);
  const r = prng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
};

/** Square floor tiles: one texture repeat = `tiles` tiles. */
export const tileTexture = (base: string, grout: string, tiles = 2, variation = 10) =>
  canvasTexture(`tile:${base}:${grout}:${tiles}:${variation}`, 512, 512, (ctx) => {
    const s = 512 / tiles;
    const r = prng(7);
    for (let i = 0; i < tiles; i++)
      for (let j = 0; j < tiles; j++) {
        const c = new THREE.Color(base);
        c.offsetHSL(0, 0, (r() - 0.5) * (variation / 255));
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(i * s, j * s, s, s);
      }
    noise(ctx, 512, 512, 8, 3);
    ctx.strokeStyle = grout;
    ctx.lineWidth = 3;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, 512);
      ctx.moveTo(0, i * s);
      ctx.lineTo(512, i * s);
      ctx.stroke();
    }
  });

/** Rectangular pavers in a running bond pattern. */
export const paverTexture = (base: string, joint: string) =>
  canvasTexture(`paver:${base}:${joint}`, 512, 512, (ctx) => {
    const r = prng(11);
    const bw = 128;
    const bh = 64;
    for (let row = 0; row < 512 / bh; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let x = -bw; x < 512 + bw; x += bw) {
        const c = new THREE.Color(base);
        c.offsetHSL(0, (r() - 0.5) * 0.04, (r() - 0.5) * 0.08);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x + off, row * bh, bw, bh);
      }
    }
    noise(ctx, 512, 512, 10, 5);
    ctx.strokeStyle = joint;
    ctx.lineWidth = 2;
    for (let row = 0; row <= 512 / bh; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * bh);
      ctx.lineTo(512, row * bh);
      ctx.stroke();
      const off = row % 2 ? bw / 2 : 0;
      for (let x = off; x < 512; x += bw) {
        ctx.beginPath();
        ctx.moveTo(x, row * bh);
        ctx.lineTo(x, row * bh + bh);
        ctx.stroke();
      }
    }
  });

export const asphaltTexture = () =>
  canvasTexture('asphalt', 512, 512, (ctx) => {
    ctx.fillStyle = '#4a4d52';
    ctx.fillRect(0, 0, 512, 512);
    noise(ctx, 512, 512, 26, 9);
  });

export const grassTexture = () =>
  canvasTexture('grass', 256, 256, (ctx) => {
    ctx.fillStyle = '#6f8f4e';
    ctx.fillRect(0, 0, 256, 256);
    noise(ctx, 256, 256, 30, 13);
  });

/** Tactile paving strip (yellow with dots). */
export const tactileTexture = () =>
  canvasTexture('tactile', 128, 128, (ctx) => {
    ctx.fillStyle = '#e8c21a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#c9a50c';
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.arc(16 + i * 32, 16 + j * 32, 7, 0, Math.PI * 2);
        ctx.fill();
      }
  });

/** Escalator step treads (grooves along travel). */
export const stepTexture = () =>
  canvasTexture('steps', 128, 128, (ctx) => {
    ctx.fillStyle = '#7d8288';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#5b5f64';
    for (let x = 0; x < 128; x += 8) ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = '#e6c21d';
    ctx.fillRect(0, 0, 128, 6);
  });

/** Facade of a surrounding building: rows of windows. */
export const windowTexture = (hue: number) =>
  canvasTexture(`win:${hue.toFixed(2)}`, 256, 256, (ctx) => {
    const wall = new THREE.Color().setHSL(hue, 0.08, 0.72);
    ctx.fillStyle = `#${wall.getHexString()}`;
    ctx.fillRect(0, 0, 256, 256);
    const r = prng(Math.floor(hue * 1000) + 1);
    for (let y = 0; y < 256; y += 32)
      for (let x = 0; x < 256; x += 32) {
        const lit = r() < 0.25;
        ctx.fillStyle = lit ? '#cfd8df' : '#55636f';
        ctx.fillRect(x + 5, y + 7, 22, 17);
      }
  });

/** Emissive mask matching `windowTexture`: some windows lit at night. */
export const windowLightTexture = () =>
  canvasTexture('winlight', 256, 256, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 256, 256);
    const r = prng(77);
    for (let y = 0; y < 256; y += 32)
      for (let x = 0; x < 256; x += 32) {
        if (r() < 0.45) {
          ctx.fillStyle = r() < 0.7 ? '#ffe3b0' : '#cfe4ff';
          ctx.fillRect(x + 5, y + 7, 22, 17);
        }
      }
  });

export interface TextSpec {
  lines: string[];
  bg?: string;
  fg?: string;
  /** Font size in px of the first line; following lines use `subScale`. */
  size?: number;
  subScale?: number;
  weight?: number;
  width?: number;
  height?: number;
  align?: CanvasTextAlign;
  pad?: number;
  accent?: string;
}

/** Signage texture. Returns texture and aspect ratio (w/h). */
export const textTexture = (spec: TextSpec): { texture: THREE.CanvasTexture; aspect: number } => {
  const width = spec.width ?? 1024;
  const height = spec.height ?? 256;
  const key = `text:${JSON.stringify(spec)}`;
  const texture = canvasTexture(
    key,
    width,
    height,
    (ctx) => {
      ctx.fillStyle = spec.bg ?? '#1d2733';
      ctx.fillRect(0, 0, width, height);
      if (spec.accent) {
        ctx.fillStyle = spec.accent;
        ctx.fillRect(0, 0, Math.round(height * 0.08), height);
      }
      const size = spec.size ?? Math.round(height * 0.42);
      const sub = spec.subScale ?? 0.55;
      const pad = spec.pad ?? height * 0.12;
      const sizes = spec.lines.map((_, i) => (i === 0 ? size : size * sub));
      const total = sizes.reduce((s, v) => s + v * 1.18, 0);
      let y = (height - total) / 2;
      ctx.fillStyle = spec.fg ?? '#ffffff';
      ctx.textBaseline = 'top';
      ctx.textAlign = spec.align ?? 'center';
      const x = ctx.textAlign === 'left' ? pad + (spec.accent ? height * 0.1 : 0) : ctx.textAlign === 'right' ? width - pad : width / 2;
      spec.lines.forEach((line, i) => {
        ctx.font = `${i === 0 ? (spec.weight ?? 700) : 500} ${sizes[i]}px ${FONT_STACK}`;
        ctx.fillText(line, x, y, width - pad * 2);
        y += sizes[i] * 1.18;
      });
    },
    false,
  );
  return { texture, aspect: width / height };
};

/** Writable canvas texture for dynamic boards (departure displays). */
export const dynamicCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { canvas, ctx: canvas.getContext('2d')!, texture };
};
