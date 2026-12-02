import { create } from 'zustand';
import type { Scenario } from '../config/scenarios';
import type { HeatmapGrid, MetricsMessage } from '../sim/protocol';

export type RunStatus = 'booting' | 'navmesh' | 'warmup' | 'running' | 'error';
export type ColorMode = 'natural' | 'category';
/** Which levels are shown; upper structure is cut away above the focus level. */
export type LevelFocus = 'all' | 'ground' | 'concourse' | 'platform';
export type CameraPreset = 'overview' | 'concourse' | 'platform' | 'street' | 'gates' | 'follow';
/** Roof display: full shell, structural frame only, or hidden. */
export type RoofMode = 'full' | 'frame' | 'off';

/** Station geometry: the Blender-built model or the original procedural one. */
export type StationModel = 'blender' | 'procedural';

/** `?model=procedural` starts with the procedural station (also used by tests). */
const initialStationModel = (): StationModel => {
  if (typeof window === 'undefined') return 'blender';
  return new URLSearchParams(window.location.search).get('model') === 'procedural' ? 'procedural' : 'blender';
};

export interface AppState {
  status: RunStatus;
  progress: number;
  error: string | null;
  metrics: MetricsMessage | null;
  heatmap: HeatmapGrid[] | null;
  navMesh: { positions: Float32Array; indices: Uint32Array } | null;

  scenario: Scenario['id'];
  startTime: number | null;
  speed: number;
  paused: boolean;
  selectedId: number | null;

  colorMode: ColorMode;
  showHeatmap: boolean;
  showNavmesh: boolean;
  showLabels: boolean;
  levelFocus: LevelFocus;
  cameraPreset: CameraPreset;
  /** Increments to re-trigger the same camera preset. */
  cameraNonce: number;
  quality: 'high' | 'balanced';
  roofMode: RoofMode;
  stationModel: StationModel;
  /** Sun follows the simulated clock (day / night lighting). */
  timeOfDayLighting: boolean;
  panelsOpen: boolean;
  /** Shaders compiled and first frame rendered. */
  sceneReady: boolean;

  set: (patch: Partial<AppState>) => void;
  goCamera: (preset: CameraPreset) => void;
}

export const useApp = create<AppState>((set) => ({
  status: 'booting',
  progress: 0,
  error: null,
  metrics: null,
  heatmap: null,
  navMesh: null,

  scenario: 'weekday',
  startTime: null,
  speed: 8,
  paused: false,
  selectedId: null,

  colorMode: 'natural',
  showHeatmap: false,
  showNavmesh: false,
  showLabels: true,
  levelFocus: 'all',
  cameraPreset: 'overview',
  cameraNonce: 0,
  quality: 'high',
  roofMode: 'frame',
  stationModel: initialStationModel(),
  timeOfDayLighting: true,
  panelsOpen: true,
  sceneReady: false,

  set: (patch) => set(patch),
  goCamera: (preset) => set((s) => ({ cameraPreset: preset, cameraNonce: s.cameraNonce + 1 })),
}));
