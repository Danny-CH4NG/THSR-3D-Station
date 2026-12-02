import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { frames, simControls } from '../sim/client';
import { AGENT_STRIDE, Anim, MAX_AGENTS } from '../sim/protocol';
import { useApp } from '../state/store';
import { LEVEL_Y, Level } from '../world/layout';

/* ------------------------------------------------------------------ */
/* Body geometry                                                       */
/* ------------------------------------------------------------------ */

/** Part ids (must match the shader). */
const P = { torso: 0, head: 1, lUpper: 2, lFore: 3, rUpper: 4, rFore: 5, lThigh: 6, lShin: 7, rThigh: 8, rShin: 9 } as const;
/** Colour slots. */
const C = { skin: 0, top: 1, bottom: 2, shoes: 3, hair: 4, bag: 5 } as const;

function tagged(g: THREE.BufferGeometry, part: number, slot: number) {
  const n = (g.index ? g.toNonIndexed() : g) as THREE.BufferGeometry;
  const count = n.attributes.position.count;
  n.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(count).fill(part), 1));
  n.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(count).fill(slot), 1));
  n.deleteAttribute('uv');
  return n;
}

const cyl = (r0: number, r1: number, y0: number, y1: number, x = 0, z = 0, seg = 8) => {
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
};
/** Ellipsoid: scaled about its own centre, then moved into place. */
const sph = (r: number, x: number, y: number, z: number, ws = 10, hs = 8, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
};
const bx = (w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};

/**
 * Low-poly passenger (~1.68 m), built around the joint pivots used by the
 * shader: hips y 0.92 (x ±0.09), knees y 0.50, shoulders y 1.41 (x ±0.2),
 * elbows y 1.13. Every primitive is scaled about its own centre before it is
 * positioned, so nothing drifts away from the body.
 */
function buildBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Torso: tapered, flattened front-back, from the hips to the shoulders.
  const torso = new THREE.CylinderGeometry(0.17, 0.15, 0.5, 12);
  torso.scale(1, 1, 0.6);
  torso.translate(0, 1.17, 0);
  parts.push(tagged(torso, P.torso, C.top));
  // Shoulder cap closes the top of the torso.
  parts.push(tagged(sph(0.17, 0, 1.42, 0, 12, 6, 1, 0.32, 0.6), P.torso, C.top));
  // Pelvis / trousers top.
  const pelvis = new THREE.CylinderGeometry(0.15, 0.145, 0.16, 12);
  pelvis.scale(1, 1, 0.62);
  pelvis.translate(0, 0.86, 0);
  parts.push(tagged(pelvis, P.torso, C.bottom));
  // Neck.
  parts.push(tagged(cyl(0.048, 0.05, 1.44, 1.55), P.torso, C.skin));
  // Backpack (collapsed by the shader for most passengers).
  parts.push(tagged(bx(0.26, 0.34, 0.12, 0, 1.18, -0.16), P.torso, C.bag));
  // Head & hair: head centre y 1.64, chin at ~1.53 meets the neck.
  parts.push(tagged(sph(0.1, 0, 1.64, 0.01, 14, 10, 0.92, 1.1, 1), P.head, C.skin));
  const hair = new THREE.SphereGeometry(0.104, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hair.scale(0.95, 1.08, 1.03);
  hair.translate(0, 1.655, -0.006);
  parts.push(tagged(hair, P.head, C.hair));
  // Arms (x > 0 is the left side when facing +z).
  for (const [side, up, fore] of [
    [1, P.lUpper, P.lFore],
    [-1, P.rUpper, P.rFore],
  ] as const) {
    const x = side * 0.205;
    parts.push(tagged(sph(0.055, x, 1.40, 0, 8, 6), up, C.top));
    parts.push(tagged(cyl(0.046, 0.054, 1.13, 1.41, x), up, C.top));
    parts.push(tagged(cyl(0.036, 0.044, 0.9, 1.14, x), fore, C.skin));
    parts.push(tagged(sph(0.042, x, 0.875, 0.005, 8, 6), fore, C.skin));
  }
  // Legs.
  for (const [side, thigh, shin] of [
    [1, P.lThigh, P.lShin],
    [-1, P.rThigh, P.rShin],
  ] as const) {
    const x = side * 0.085;
    parts.push(tagged(cyl(0.056, 0.072, 0.5, 0.92, x), thigh, C.bottom));
    parts.push(tagged(sph(0.056, x, 0.5, 0, 8, 6), shin, C.bottom));
    parts.push(tagged(cyl(0.042, 0.056, 0.08, 0.5, x), shin, C.bottom));
    parts.push(tagged(bx(0.09, 0.07, 0.24, x, 0.035, 0.04), shin, C.shoes));
  }
  const merged = mergeTagged(parts);
  merged.computeVertexNormals();
  return merged;
}

function mergeTagged(parts: THREE.BufferGeometry[]) {
  let total = 0;
  for (const p of parts) total += p.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const part = new Float32Array(total);
  const slot = new Float32Array(total);
  let o = 0;
  for (const p of parts) {
    const n = p.attributes.position.count;
    pos.set(p.attributes.position.array as Float32Array, o * 3);
    part.set(p.attributes.aPart.array as Float32Array, o);
    slot.set(p.attributes.aSlot.array as Float32Array, o);
    o += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
  return g;
}

const BAG_COLORS = ['#1d1f24', '#3a5a8c', '#a3262a', '#c9c9c9', '#2f6b4f', '#d0a23a', '#6b4b8a', '#e07a2e'];
/** Linear-space RGB, as stored in instanceColor. */
const BAG_RGB = BAG_COLORS.map((h) => new THREE.Color(h).toArray() as [number, number, number]);

function buildSuitcase(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.36, 0.52, 0.22);
  g.translate(0, 0.3, 0);
  const handle = new THREE.BoxGeometry(0.03, 0.42, 0.03);
  handle.translate(0, 0.76, -0.06);
  const wheels = new THREE.BoxGeometry(0.3, 0.05, 0.18);
  wheels.translate(0, 0.03, 0);
  const all = [g, handle, wheels].map((q) => q.toNonIndexed());
  const out = mergeTagged(all.map((q) => tagged(q, 0, 0)));
  out.deleteAttribute('aPart');
  out.deleteAttribute('aSlot');
  out.computeVertexNormals();
  return out;
}

/* ------------------------------------------------------------------ */
/* Shader                                                              */
/* ------------------------------------------------------------------ */

const DEFORM_GLSL = /* glsl */ `
attribute float aPart;
attribute float aSlot;
attribute vec4 aState;
uniform float uTime;
uniform float uMode;
uniform vec3 uCat[5];
varying vec3 vCol;
varying float vSel;

const float HPI = 3.14159265;

vec3 rotAbout(vec3 p, vec3 pivot, float a) {
  float c = cos(a), s = sin(a);
  vec3 d = p - pivot;
  // Rotation about the x axis: +y turns towards +z for positive a.
  return pivot + vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z);
}
vec3 rotDir(vec3 d, float a) {
  float c = cos(a), s = sin(a);
  return vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z);
}
float h1(float x) { return fract(sin(x * 91.3458) * 47453.5453); }

vec3 pick4(float r, vec3 a, vec3 b, vec3 c, vec3 d) {
  return r < 0.25 ? a : r < 0.5 ? b : r < 0.75 ? c : d;
}

vec3 topColor(float r) {
  float i = floor(r * 12.0);
  if (i < 1.0) return vec3(0.92, 0.92, 0.9);
  if (i < 2.0) return vec3(0.08, 0.08, 0.09);
  if (i < 3.0) return vec3(0.12, 0.17, 0.32);
  if (i < 4.0) return vec3(0.45, 0.47, 0.5);
  if (i < 5.0) return vec3(0.62, 0.13, 0.12);
  if (i < 6.0) return vec3(0.76, 0.68, 0.55);
  if (i < 7.0) return vec3(0.33, 0.39, 0.24);
  if (i < 8.0) return vec3(0.45, 0.62, 0.8);
  if (i < 9.0) return vec3(0.38, 0.1, 0.16);
  if (i < 10.0) return vec3(0.86, 0.6, 0.66);
  if (i < 11.0) return vec3(0.85, 0.72, 0.25);
  return vec3(0.13, 0.42, 0.44);
}

void deform(inout vec3 p, inout vec3 n) {
  float anim = aState.x;
  float ph = aState.y;
  float app = aState.z;
  bool suitcase = h1(app * 7.31) < 0.32;
  float s = sin(HPI * ph);
  float idle = sin(uTime * 1.3 + app * 40.0);

  float hipL = 0.0, hipR = 0.0, kneeL = 0.05, kneeR = 0.05;
  float shL = 0.04, shR = 0.04, elL = 0.12, elR = 0.12;
  float lean = 0.0, drop = 0.0, bob = 0.0, back = 0.0;

  if (anim < 0.5) {
    // Idle: subtle weight shift.
    lean = 0.01 * idle;
    shL = 0.04 + 0.02 * idle; shR = 0.04 - 0.02 * idle;
  } else if (anim < 1.5) {
    hipL = 0.42 * s; hipR = -hipL;
    kneeL = 0.08 + 0.55 * max(0.0, sin(HPI * ph + 1.1));
    kneeR = 0.08 + 0.55 * max(0.0, -sin(HPI * ph + 1.1));
    shL = -0.34 * s; shR = 0.34 * s;
    elL = 0.25; elR = 0.25;
    bob = 0.028 * (1.0 - abs(s));
    lean = 0.05;
  } else if (anim < 2.5) {
    hipL = 0.35 + 0.38 * s; hipR = 0.35 - 0.38 * s;
    kneeL = 0.45 + 0.4 * max(0.0, s); kneeR = 0.45 + 0.4 * max(0.0, -s);
    shL = -0.25 * s; shR = 0.25 * s; elL = 0.3; elR = 0.3;
    lean = 0.14;
  } else if (anim < 3.5) {
    hipL = 0.15 + 0.25 * s; hipR = 0.15 - 0.25 * s;
    kneeL = 0.3 + 0.35 * max(0.0, -s); kneeR = 0.3 + 0.35 * max(0.0, s);
    shL = -0.2 * s; shR = 0.2 * s; elL = 0.25; elR = 0.25;
    lean = -0.03;
  } else if (anim < 4.5) {
    // Standing on an escalator, right hand on the handrail.
    shR = 0.35; elR = 0.45; lean = 0.01 * idle;
  } else if (anim < 5.5) {
    // Tapping a card / using a machine.
    shR = 0.95; elR = 0.55;
  } else {
    // Seated.
    hipL = 1.45; hipR = 1.4; kneeL = 1.45; kneeR = 1.5;
    shL = 0.45; shR = 0.5; elL = 0.95; elR = 0.9;
    drop = 0.44; back = -0.06; lean = -0.06;
  }
  if (suitcase && anim > 0.5 && anim < 3.5) { shR = -0.18; elR = 0.12; }

  vec3 hipC = vec3(0.0, 0.92, 0.0);
  float part = aPart;
  if (part > 5.5) {
    // Legs.
    bool left = part < 7.5;
    vec3 hip = vec3(left ? 0.085 : -0.085, 0.92, 0.0);
    vec3 knee = vec3(hip.x, 0.5, 0.0);
    float hipA = left ? hipL : hipR;
    float kneeA = left ? kneeL : kneeR;
    bool shin = part == 7.0 || part == 9.0;
    if (shin) { p = rotAbout(p, knee, kneeA); n = rotDir(n, kneeA); }
    p = rotAbout(p, hip, -hipA); n = rotDir(n, -hipA);
  } else {
    if (part > 1.5) {
      bool left = part < 3.5;
      vec3 sh = vec3(left ? 0.205 : -0.205, 1.41, 0.0);
      vec3 el = vec3(sh.x, 1.13, 0.0);
      float shA = left ? shL : shR;
      float elA = left ? elL : elR;
      bool fore = part == 3.0 || part == 5.0;
      if (fore) { p = rotAbout(p, el, -elA); n = rotDir(n, -elA); }
      p = rotAbout(p, sh, -shA); n = rotDir(n, -shA);
    }
    if (aSlot > 4.5 && h1(app * 3.71) > 0.3) {
      // No backpack: collapse it into the torso.
      p = vec3(0.0, 1.18, -0.02);
    }
    p = rotAbout(p, hipC, lean); n = rotDir(n, lean);
  }
  p.y += bob - drop;
  p.z += back;

  // Colours.
  float sel = step(7.5, aState.w);
  float cat = aState.w - 8.0 * sel;
  vec3 skin = pick4(h1(app * 1.7), vec3(0.93, 0.78, 0.66), vec3(0.85, 0.66, 0.52), vec3(0.72, 0.54, 0.4), vec3(0.98, 0.84, 0.74));
  vec3 hair = pick4(h1(app * 2.3), vec3(0.04, 0.035, 0.03), vec3(0.17, 0.11, 0.07), vec3(0.35, 0.24, 0.15), vec3(0.6, 0.6, 0.6));
  vec3 top = topColor(h1(app * 5.1));
  vec3 bottom = pick4(h1(app * 6.7), vec3(0.14, 0.2, 0.33), vec3(0.06, 0.06, 0.07), vec3(0.62, 0.55, 0.42), vec3(0.38, 0.4, 0.43));
  vec3 shoes = pick4(h1(app * 8.9), vec3(0.95, 0.95, 0.95), vec3(0.08, 0.08, 0.08), vec3(0.35, 0.22, 0.14), vec3(0.5, 0.5, 0.55));
  vec3 bag = pick4(h1(app * 9.7), vec3(0.1, 0.1, 0.12), vec3(0.18, 0.25, 0.4), vec3(0.45, 0.2, 0.15), vec3(0.3, 0.32, 0.3));
  if (uMode > 0.5) {
    int ci = int(cat + 0.5);
    vec3 cc = uCat[0];
    if (ci == 1) cc = uCat[1]; else if (ci == 2) cc = uCat[2]; else if (ci == 3) cc = uCat[3]; else if (ci == 4) cc = uCat[4];
    top = cc; bottom = cc * 0.7; bag = cc * 0.5;
  }
  float sl = aSlot;
  vCol = sl < 0.5 ? skin : sl < 1.5 ? top : sl < 2.5 ? bottom : sl < 3.5 ? shoes : sl < 4.5 ? hair : bag;
  vSel = sel;
}
`;

/** Category colours for the data view (entering outside / entering paid / waiting / exiting paid / exiting outside). */
export const CATEGORY_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
export const CATEGORY_LABELS = ['進站中（付費區外）', '進站中（付費區內）', '候車中', '出站中（付費區內）', '出站中（付費區外）'];

function makeMaterial(uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DEFORM_GLSL}`)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = vec3(normal);\nvec3 dPos = vec3(position);\ndeform(dPos, objectNormal);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif',
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = dPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCol;\nvarying float vSel;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( mix(vCol, vec3(1.0, 0.92, 0.3), vSel * 0.55), opacity );');
  };
  return m;
}

function makeDepthMaterial(uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DEFORM_GLSL}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);\nvec3 dN = vec3(0.0, 1.0, 0.0);\ndeform(transformed, dN);');
  };
  return m;
}

/* ------------------------------------------------------------------ */
/* Shared per-frame agent iteration                                    */
/* ------------------------------------------------------------------ */

const FLOORS = [LEVEL_Y[Level.Ground], LEVEL_Y[Level.Concourse], LEVEL_Y[Level.Platform]];
const snapFloor = (y: number) => {
  for (const f of FLOORS) if (Math.abs(y - f) < 0.3) return f;
  return y;
};
const hash = (x: number) => {
  const s = Math.sin(x * 91.3458) * 47453.5453;
  return s - Math.floor(s);
};

/** Live position of the selected passenger (for the follow camera / marker). */
export const selectedPos = new THREE.Vector3();
export const selectedState = { visible: false };

const lerpAngle = (a: number, b: number, f: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * f;
};

interface AgentView {
  /** Index in the current frame. */
  i: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  anim: number;
  app: number;
  cat: number;
  sel: boolean;
}

const view: AgentView = { i: 0, x: 0, y: 0, z: 0, yaw: 0, phase: 0, anim: 0, app: 0, cat: 0, sel: false };

/** Visits every visible passenger with positions interpolated between sim frames. */
function visitAgents(maxFloor: number, cb: (v: AgentView) => void) {
  const f = frames.curr;
  selectedState.visible = false;
  if (!f) return;
  const prev = frames.prev;
  const span = Math.max(16, frames.currAt - frames.prevAt);
  const alpha = Math.min(1, Math.max(0, (performance.now() - frames.currAt) / span));
  const selected = useApp.getState().selectedId;
  const a = f.agents;
  for (let i = 0; i < f.count; i++) {
    const o = i * AGENT_STRIDE;
    let x = a[o];
    let y = a[o + 1];
    let z = a[o + 2];
    let yaw = a[o + 3];
    let phase = a[o + 5];
    const pi = prev ? frames.prevIndexBySlot[f.slots[i]] : -1;
    if (prev && pi >= 0 && prev.ids[pi] === f.ids[i]) {
      const po = pi * AGENT_STRIDE;
      const dx = x - prev.agents[po];
      const dz = z - prev.agents[po + 2];
      if (dx * dx + dz * dz < 25) {
        x = prev.agents[po] + dx * alpha;
        y = prev.agents[po + 1] + (y - prev.agents[po + 1]) * alpha;
        z = prev.agents[po + 2] + dz * alpha;
        yaw = lerpAngle(prev.agents[po + 3], yaw, alpha);
        phase = prev.agents[po + 5] + (phase - prev.agents[po + 5]) * alpha;
      }
    }
    if (y > maxFloor) continue;
    view.i = i;
    view.x = x;
    view.y = snapFloor(y);
    view.z = z;
    view.yaw = yaw;
    view.phase = phase;
    view.anim = a[o + 4];
    view.app = a[o + 6];
    view.cat = Math.floor(a[o + 7] / 8);
    view.sel = selected !== null && f.ids[i] === selected;
    if (view.sel) {
      selectedPos.set(view.x, view.y, view.z);
      selectedState.visible = true;
    }
    cb(view);
  }
}

/** Writes a yaw-only transform with uniform scale into a matrix array. */
function writeYaw(m: Float32Array, n: number, v: AgentView, scale: number) {
  const c = Math.cos(v.yaw);
  const s = Math.sin(v.yaw);
  const mo = n * 16;
  m[mo] = c * scale;
  m[mo + 1] = 0;
  m[mo + 2] = -s * scale;
  m[mo + 3] = 0;
  m[mo + 4] = 0;
  m[mo + 5] = scale;
  m[mo + 6] = 0;
  m[mo + 7] = 0;
  m[mo + 8] = s * scale;
  m[mo + 9] = 0;
  m[mo + 10] = c * scale;
  m[mo + 11] = 0;
  m[mo + 12] = v.x;
  m[mo + 13] = v.y;
  m[mo + 14] = v.z;
  m[mo + 15] = 1;
}

const hasSuitcase = (app: number) => hash(app * 7.31) < 0.32;

/** Rolling suitcase beside / behind its passenger (tilted while pulled). */
function writeSuitcase(bm: Float32Array, bc: Float32Array | undefined, nb: number, v: AgentView, handX: number) {
  const c = Math.cos(v.yaw);
  const s = Math.sin(v.yaw);
  const seated = v.anim === Anim.Sit;
  const lz = seated ? 0.5 : -0.24;
  const bo = nb * 16;
  const tilt = seated || v.anim === Anim.Idle || v.anim === Anim.Ride || v.anim === Anim.Tap ? 0 : 0.35;
  const ct = Math.cos(tilt);
  const stl = Math.sin(tilt);
  bm[bo] = c;
  bm[bo + 1] = 0;
  bm[bo + 2] = -s;
  bm[bo + 3] = 0;
  bm[bo + 4] = s * stl;
  bm[bo + 5] = ct;
  bm[bo + 6] = c * stl;
  bm[bo + 7] = 0;
  bm[bo + 8] = s * ct;
  bm[bo + 9] = -stl;
  bm[bo + 10] = c * ct;
  bm[bo + 11] = 0;
  bm[bo + 12] = v.x + c * handX + s * lz;
  bm[bo + 13] = v.y;
  bm[bo + 14] = v.z - s * handX + c * lz;
  bm[bo + 15] = 1;
  if (bc) {
    const rgb = BAG_RGB[Math.floor(hash(v.app * 3.17) * BAG_RGB.length) % BAG_RGB.length];
    bc[nb * 3] = rgb[0];
    bc[nb * 3 + 1] = rgb[1];
    bc[nb * 3 + 2] = rgb[2];
  }
}

function useCommonUniforms() {
  const colorMode = useApp((s) => s.colorMode);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMode: { value: 0 },
      uCat: { value: CATEGORY_COLORS.map((c) => new THREE.Color(c)) },
    }),
    [],
  );
  useEffect(() => {
    uniforms.uMode.value = colorMode === 'category' ? 1 : 0;
  }, [colorMode, uniforms]);
  return uniforms;
}

const useMaxFloor = () => {
  const levelFocus = useApp((s) => s.levelFocus);
  return levelFocus === 'ground' ? 3.5 : levelFocus === 'concourse' ? 11 : Infinity;
};

function SelectionMarker() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const marker = ref.current;
    if (!marker) return;
    marker.visible = selectedState.visible;
    if (selectedState.visible) {
      marker.position.set(selectedPos.x, selectedPos.y + 0.04, selectedPos.z);
      marker.rotation.z = state.clock.elapsedTime * 1.5;
    }
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[0.42, 0.55, 32, 1, 0, Math.PI * 1.6]} />
      <meshBasicMaterial color="#ffd43b" toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function prepareBags(bags: THREE.InstancedMesh) {
  bags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.Color(BAG_COLORS[0]);
  for (let i = 0; i < MAX_AGENTS; i++) bags.setColorAt(i, c);
  bags.instanceColor?.setUsage(THREE.DynamicDrawUsage);
}

function flushBags(bags: THREE.InstancedMesh, nb: number) {
  bags.count = nb;
  bags.instanceMatrix.needsUpdate = true;
  if (bags.instanceColor) bags.instanceColor.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* Passenger crowd (procedural low-poly bodies, one instanced draw)     */
/* ------------------------------------------------------------------ */

export function People() {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const bagRef = useRef<THREE.InstancedMesh>(null);
  const uniforms = useCommonUniforms();
  const maxFloor = useMaxFloor();
  const body = useMemo(() => buildBody(), []);
  const suitcase = useMemo(() => buildSuitcase(), []);
  const material = useMemo(() => makeMaterial(uniforms), [uniforms]);
  const depthMaterial = useMemo(() => makeDepthMaterial(uniforms), [uniforms]);
  const bagMaterial = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.15 }), []);
  const stateAttr = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(MAX_AGENTS * 4), 4), []);

  useEffect(() => {
    body.setAttribute('aState', stateAttr);
    stateAttr.setUsage(THREE.DynamicDrawUsage);
  }, [body, stateAttr]);

  useEffect(() => {
    const mesh = bodyRef.current;
    if (mesh) {
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 5000);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    if (bagRef.current) prepareBags(bagRef.current);
  }, []);

  useFrame((state) => {
    const mesh = bodyRef.current;
    const bags = bagRef.current;
    if (!mesh || !bags) return;
    uniforms.uTime.value = state.clock.elapsedTime;
    const m = mesh.instanceMatrix.array as Float32Array;
    const bm = bags.instanceMatrix.array as Float32Array;
    const bc = bags.instanceColor?.array as Float32Array | undefined;
    const st = stateAttr.array as Float32Array;
    let n = 0;
    let nb = 0;
    visitAgents(maxFloor, (v) => {
      writeYaw(m, n, v, 0.93 + hash(v.app * 4.3) * 0.13);
      st[n * 4] = v.anim;
      st[n * 4 + 1] = v.phase;
      st[n * 4 + 2] = v.app;
      st[n * 4 + 3] = v.cat + (v.sel ? 8 : 0);
      if (hasSuitcase(v.app)) writeSuitcase(bm, bc, nb++, v, -0.3);
      n++;
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    stateAttr.needsUpdate = true;
    stateAttr.clearUpdateRanges();
    stateAttr.addUpdateRange(0, n * 4);
    flushBags(bags, nb);
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const f = frames.curr;
    if (!f || e.instanceId === undefined) return;
    // Instances are written in frame order, skipping hidden ones: map back by position.
    const m = bodyRef.current!.instanceMatrix.array as Float32Array;
    const ix = m[e.instanceId * 16 + 12];
    const iz = m[e.instanceId * 16 + 14];
    let best = -1;
    let bestD = 0.5;
    for (let i = 0; i < f.count; i++) {
      const o = i * AGENT_STRIDE;
      const d = Math.hypot(f.agents[o] - ix, f.agents[o + 2] - iz);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) simControls.select(f.ids[best]);
  };

  return (
    <group>
      <instancedMesh
        ref={bodyRef}
        args={[body, material, MAX_AGENTS]}
        frustumCulled={false}
        castShadow
        receiveShadow
        customDepthMaterial={depthMaterial}
        onClick={onClick}
      />
      <instancedMesh ref={bagRef} args={[suitcase, bagMaterial, MAX_AGENTS]} frustumCulled={false} castShadow />
      <SelectionMarker />
    </group>
  );
}
