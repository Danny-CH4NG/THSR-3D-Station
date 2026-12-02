import * as THREE from 'three';
import {
  asphaltTexture,
  grassTexture,
  paverTexture,
  stepTexture,
  tactileTexture,
  tileTexture,
  windowLightTexture,
  windowTexture,
} from './textures';

let made: ReturnType<typeof build> | null = null;

const repeat = (t: THREE.Texture) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

function build() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  return {
    concourseFloor: std({ map: repeat(tileTexture('#d3d6d8', '#b8bcbf', 2, 8)), roughness: 0.32, metalness: 0.02 }),
    platformFloor: std({ map: repeat(tileTexture('#bfc3c4', '#a5a9ab', 2, 10)), roughness: 0.6 }),
    lobbyFloor: std({ map: repeat(tileTexture('#c8c4bc', '#a9a59e', 2, 10)), roughness: 0.45 }),
    plaza: std({ map: repeat(paverTexture('#b9ab98', '#8e8476')), roughness: 0.85 }),
    sidewalk: std({ map: repeat(paverTexture('#a9a9a6', '#86888a')), roughness: 0.85 }),
    asphalt: std({ map: repeat(asphaltTexture()), roughness: 0.92 }),
    grass: std({ map: repeat(grassTexture()), roughness: 1 }),
    tactile: std({ map: repeat(tactileTexture()), roughness: 0.7 }),
    edgeWhite: std({ color: '#f2f2ee', roughness: 0.5 }),
    concrete: std({ color: '#b5b3ad', roughness: 0.9 }),
    concreteDark: std({ color: '#8e8c87', roughness: 0.95 }),
    slabUnder: std({ color: '#e7e8e8', roughness: 0.8 }),
    whiteSteel: std({ color: '#f3f4f5', roughness: 0.38, metalness: 0.25 }),
    greySteel: std({ color: '#8c939a', roughness: 0.4, metalness: 0.6 }),
    darkMetal: std({ color: '#30353b', roughness: 0.5, metalness: 0.5 }),
    rubber: std({ color: '#15171a', roughness: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#bcd6e0',
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    facadeGlass: new THREE.MeshPhysicalMaterial({
      color: '#9fc0cf',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    roofPanel: std({ color: '#eef0f1', roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }),
    roofGlass: new THREE.MeshPhysicalMaterial({
      color: '#d9e8ee',
      roughness: 0.15,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    steps: std({ map: repeat(stepTexture()), roughness: 0.5, metalness: 0.4 }),
    stairTread: std({ color: '#9a9d9f', roughness: 0.7 }),
    gateBody: std({ color: '#d7dbdf', roughness: 0.35, metalness: 0.3 }),
    gateTop: std({ color: '#2b3036', roughness: 0.25, metalness: 0.2 }),
    gateFlap: std({ color: '#d2232a', roughness: 0.4, transparent: true, opacity: 0.88 }),
    machine: std({ color: '#e5e8eb', roughness: 0.35, metalness: 0.2 }),
    screen: std({ color: '#0d2433', emissive: '#2f7fb0', emissiveIntensity: 0.9, roughness: 0.2 }),
    wood: std({ color: '#b98b5e', roughness: 0.6 }),
    benchFrame: std({ color: '#6d747b', roughness: 0.4, metalness: 0.6 }),
    shopWall: std({ color: '#f0ede6', roughness: 0.7 }),
    lightPanel: std({ color: '#ffffff', emissive: '#fff6e8', emissiveIntensity: 1.6, roughness: 0.5 }),
    rail: std({ color: '#9da3a8', roughness: 0.3, metalness: 0.9 }),
    trackSlab: std({ color: '#8d8b86', roughness: 0.95 }),
    sleeper: std({ color: '#6c6a66', roughness: 0.95 }),
    yellowLine: std({ color: '#f2c318', roughness: 0.6 }),
    whitePaint: std({ color: '#f4f4f0', roughness: 0.7 }),
    orange: std({ color: '#e8731a', roughness: 0.5 }),
    streetLamp: std({ color: '#fff4d6', emissive: '#ffd9a0', emissiveIntensity: 0.3, roughness: 0.4 }),
    /** Surrounding buildings: window texture tinted by vertex colours, windows glow at night. */
    windowsLit: std({
      map: repeat(windowTexture(0.08)),
      emissiveMap: repeat(windowLightTexture()),
      emissive: '#ffd9a6',
      emissiveIntensity: 0,
      vertexColors: true,
      roughness: 0.75,
    }),
    roofEdge: std({ color: '#e9ecee', roughness: 0.45, metalness: 0.3 }),
    ceiling: std({ color: '#dfe2e4', roughness: 0.85, side: THREE.DoubleSide }),
    glassRail: new THREE.MeshPhysicalMaterial({
      color: '#cfe3ea',
      roughness: 0.05,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    handrail: std({ color: '#1b1e22', roughness: 0.35 }),
    skirt: std({ color: '#b8bec4', roughness: 0.3, metalness: 0.8 }),
    combPlate: std({ color: '#c9a227', roughness: 0.4, metalness: 0.7 }),
    waitFloor: std({ map: repeat(tileTexture('#cbbfa9', '#ada08a', 2, 6)), roughness: 0.4, metalness: 0.02 }),
    locker: std({ color: '#5b7fa6', roughness: 0.45, metalness: 0.35 }),
    taxi: std({ color: '#f2c318', roughness: 0.35, metalness: 0.3 }),
    mrt: std({ color: '#e9edf0', roughness: 0.3, metalness: 0.35 }),
    mrtStripe: std({ color: '#4caf50', roughness: 0.4 }),
    paidFloor: std({ map: repeat(tileTexture('#d8d3c8', '#bab4a8', 2, 8)), roughness: 0.3, metalness: 0.02 }),
    bus: std({ color: '#f1f2f2', roughness: 0.35, metalness: 0.2 }),
    tyre: std({ color: '#1a1a1a', roughness: 0.9 }),
    trunk: std({ color: '#5b4632', roughness: 1 }),
    foliage: std({ color: '#4f7a3a', roughness: 0.95 }),
    planterSoil: std({ color: '#5d6e3e', roughness: 1 }),
    curb: std({ color: '#c9c7c0', roughness: 0.85 }),
  };
}

export type Materials = ReturnType<typeof build>;

/** Shared materials (created lazily once, after a DOM is available). */
export const mats = (): Materials => (made ??= build());

/** Small material cache for one-off colours. */
const colorCache = new Map<string, THREE.MeshStandardMaterial>();
export const colorMat = (color: string, roughness = 0.6, metalness = 0) => {
  const key = `${color}:${roughness}:${metalness}`;
  let m = colorCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    colorCache.set(key, m);
  }
  return m;
};
