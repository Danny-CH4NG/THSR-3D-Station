import { Component, useEffect, useMemo, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useApp, type LevelFocus, type RoofMode } from '../../state/store';
import { mats } from '../materials';
import { SlabShadowProxies } from './Building';

/**
 * The station as modelled in Blender (tools/blender/build_station.py).
 *
 * The GLB has one root node per cut-away group; the level focus and the roof
 * mode show or hide whole groups. Everything that moves or carries text
 * (trains, people, escalator steps, gates, signs, vehicles) stays in the app.
 */

export const STATION_GLB = `${import.meta.env.BASE_URL}models/station/station.glb`;

const FOCUS_MAX: Record<LevelFocus, number> = { all: 3, ground: 0, concourse: 1, platform: 2 };

/** Root node name -> is it shown for this cut-away level and roof mode. */
function groupVisible(name: string, maxLevel: number, roof: RoofMode) {
  if (name.startsWith('L3_roofSkin')) return maxLevel >= 3 && roof === 'full';
  if (name.startsWith('L3_')) return maxLevel >= 3 && roof !== 'off';
  if (name.startsWith('L2_')) return maxLevel >= 2;
  if (name.startsWith('L1_')) return maxLevel >= 1;
  return true;
}

const GLASS = /^Glass(Green|Clear|Roof)$/;
/** Thin layers laid on other surfaces: pulled towards the camera to stop z-fighting. */
const DECAL = /^(Mark|Tactile|PavingDark|StairNosing)/;
/** Flat ground and self-lit parts never need to cast shadows. */
const NO_CAST = /^(Grass|Asphalt|Paving|Mark|Tactile|Kerb|Glass|LightPanel|StreetLamp|Screen|ShopGlow|ClockFace|GraniteFloor|PlatformTile)/;

/**
 * Downward-facing interior surfaces get no direct light in this renderer, so
 * they carry a share of their own colour as bounce light from the lit floors.
 */
const BOUNCE: Record<string, number> = { CeilingPanel: 0.5, SlabUnder: 0.3, CeilingDark: 0.25 };

interface Lit {
  panels: THREE.MeshStandardMaterial[];
  lamps: THREE.MeshStandardMaterial[];
  windows: THREE.MeshStandardMaterial[];
}

function prepare(scene: THREE.Object3D, anisotropy: number): Lit {
  const lit: Lit = { panels: [], lamps: [], windows: [] };
  const seen = new Set<THREE.Material>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const name = mat.name;
    const glass = GLASS.test(name);
    const frame = mesh.parent?.name.startsWith('L3_roofFrame') ?? false;
    mesh.castShadow = !glass && !NO_CAST.test(name) && !(frame && name === 'SteelWhite');
    mesh.receiveShadow = !glass;
    mesh.matrixAutoUpdate = false;
    if (seen.has(mat)) return;
    seen.add(mat);
    if (glass) {
      mat.transparent = true;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
    }
    if (DECAL.test(name)) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -4;
    }
    const bounce = BOUNCE[name];
    if (bounce) {
      mat.emissive = mat.map ? new THREE.Color('#ffffff') : mat.color.clone();
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = bounce;
    }
    for (const map of [mat.map, mat.normalMap, mat.emissiveMap]) if (map) map.anisotropy = anisotropy;
    if (name === 'LightPanel' || name === 'ShopGlow') lit.panels.push(mat);
    else if (name === 'StreetLamp') lit.lamps.push(mat);
    else if (name.startsWith('City') && mat.emissiveMap) lit.windows.push(mat);
  });
  return lit;
}

function Model() {
  const { scene } = useGLTF(STATION_GLB);
  const gl = useThree((s) => s.gl);
  const levelFocus = useApp((s) => s.levelFocus);
  const roofMode = useApp((s) => s.roofMode);
  const lit = useMemo(() => prepare(scene, Math.min(8, gl.capabilities.getMaxAnisotropy())), [scene, gl]);

  useEffect(() => {
    const maxLevel = FOCUS_MAX[levelFocus];
    for (const root of scene.children) root.visible = groupVisible(root.name, maxLevel, roofMode);
  }, [scene, levelFocus, roofMode]);

  // Lamps and lit windows follow the same day / night values as the procedural materials.
  useFrame(() => {
    const m = mats();
    for (const p of lit.panels) p.emissiveIntensity = m.lightPanel.emissiveIntensity * 0.75;
    for (const p of lit.lamps) p.emissiveIntensity = m.streetLamp.emissiveIntensity;
    for (const p of lit.windows) p.emissiveIntensity = m.windowsLit.emissiveIntensity;
  });

  return <primitive object={scene} />;
}

/** Falls back to the procedural station when the model file cannot be loaded. */
class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Station model failed to load, using the procedural station instead.', error);
    useApp.getState().set({ stationModel: 'procedural' });
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function BlenderStation() {
  return (
    <ModelBoundary>
      <Model />
      <SlabShadowProxies />
    </ModelBoundary>
  );
}
