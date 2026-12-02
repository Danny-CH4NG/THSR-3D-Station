/**
 * Data contract between the simulation (Web Worker) and the renderer / UI.
 * Frames are sent as compact typed arrays and transferred without copying.
 */
import type { Scenario } from '../config/scenarios';

export const MAX_AGENTS = 2600;
/** Concurrent agent cap for newly entering passengers. */
export const AGENT_CAP = 2400;

/** Live simulation adjustments from the control panel. */
export interface SimTuning {
  /** Multiplier on the scenario's entering passengers. */
  entryScale: number;
  /** Multiplier on passengers alighting from trains. */
  alightScale: number;
  /** Trains per hour per direction; null keeps the scenario timetable. */
  trainsPerHour: number | null;
  /** Share of services run as timed local/express connections. */
  pairShare: number;
}

/** One-off events triggered from the control panel. */
export type SimEvent =
  | { kind: 'surgeIn'; count: number; minutes: number; exitId: string | null }
  | { kind: 'surgeArrive'; trains: number };

export enum Anim {
  Idle = 0,
  Walk = 1,
  StairUp = 2,
  StairDown = 3,
  Ride = 4,
  Tap = 5,
  Sit = 6,
}

/** Visual category of a passenger (used by the "data colouring" mode). */
export enum Category {
  EnteringOutside = 0,
  EnteringPaid = 1,
  Waiting = 2,
  ExitingPaid = 3,
  ExitingOutside = 4,
}

/**
 * Per-agent floats in a frame:
 * x, y, z, yaw, anim, animPhase, appearance(0..1), category*8+track
 */
export const AGENT_STRIDE = 8;

/**
 * Per-train floats in a frame:
 * key, track, centerX, speed, doorOpen(0..1), state, load0..load11
 */
export const TRAIN_STRIDE = 18;
export const MAX_TRAINS = 8;

/** Per-gate floats: flap open (0..1), indicator (0 idle, 1 ok, 2 error). */
export const GATE_STRIDE = 2;
/** Per-elevator floats in a frame: cab floor height, door opening (0..1). */
export const LIFT_STRIDE = 2;

export enum TrainState {
  Approach = 0,
  Opening = 1,
  Dwell = 2,
  Closing = 3,
  Departing = 4,
}

export const TRAIN_STATE_NAME: Record<TrainState, string> = {
  [TrainState.Approach]: '進站中',
  [TrainState.Opening]: '開門',
  [TrainState.Dwell]: '上下客',
  [TrainState.Closing]: '關門',
  [TrainState.Departing]: '離站',
};

export interface FrameMessage {
  type: 'frame';
  t: number;
  count: number;
  /** Stable pool slot per agent (for interpolation). */
  slots: Int32Array;
  /** Unique agent ids (slot reuse detection & picking). */
  ids: Int32Array;
  agents: Float32Array;
  trainCount: number;
  trains: Float32Array;
  gates: Float32Array;
  /** Per elevator: cab floor height, door opening (0..1). */
  lifts: Float32Array;
}

export interface GateStat {
  id: string;
  mode: string;
  inCount: number;
  outCount: number;
  queue: number;
}

export interface ExitStat {
  id: string;
  inCount: number;
  outCount: number;
}

export interface TrainInfo {
  key: number;
  number: string;
  kind: string;
  dir: 1 | -1;
  track: number;
  state: TrainState | -1;
  /** Seconds until stop (negative when stopped / departed). */
  eta: number;
  load: number;
  capacity: number;
  carLoads: number[];
  alighted: number;
  boarded: number;
}

export interface TrainLogEntry {
  number: string;
  dir: 1 | -1;
  track: number;
  arrival: number;
  departure: number;
  alighted: number;
  boarded: number;
  departLoad: number;
  capacity: number;
}

export interface Series {
  binSize: number;
  start: number;
  tapIn: number[];
  tapOut: number[];
  boarded: number[];
  alighted: number[];
  inStation: number[];
}

export interface AgentDetail {
  id: number;
  journey: 'enter' | 'exit';
  stage: string;
  track: number;
  /** Assigned train number (entering passengers) or arrival train. */
  train: string;
  car: number;
  exitId: string;
  elapsed: number;
  waited: number;
  x: number;
  y: number;
  z: number;
}

export interface HeatmapGrid {
  level: number;
  x0: number;
  z0: number;
  w: number;
  h: number;
  cell: number;
  data: Float32Array;
  max: number;
}

export interface MetricsMessage {
  type: 'metrics';
  t: number;
  scenario: Scenario['id'];
  speed: number;
  paused: boolean;
  /** Real milliseconds spent per simulation step (moving average). */
  stepMs: number;
  /** Achieved sim seconds per real second. */
  achievedSpeed: number;
  active: number;
  backlog: number;
  zones: { ground: number; unpaid: number; paid: number; waiting: number; platform: number; vertical: number };
  /** Passengers waiting on the platform, indexed by track id. */
  waitingByTrack: number[];
  waitingArea: { seated: number; standing: number; seats: number };
  totals: {
    spawned: number;
    tapIn: number;
    tapOut: number;
    boarded: number;
    alighted: number;
    exited: number;
    rescued: number;
    missed: number;
  };
  gates: GateStat[];
  exits: ExitStat[];
  trains: TrainInfo[];
  upcoming: { track: number; dir: 1 | -1; number: string; kind: string; eta: number }[];
  series: Series;
  trainLog: TrainLogEntry[];
  selected: AgentDetail | null;
  rates: { entryPerHour: number; exitPerHour: number; headway: number };
  tuning: SimTuning;
  /** Pending one-off events: entrants still to arrive, heavy trains still to come. */
  pending: { surgeIn: number; heavyTrains: number };
}

export interface HeatmapMessage {
  type: 'heatmap';
  grids: HeatmapGrid[];
}

export interface ReadyMessage {
  type: 'ready';
  navMesh: { positions: Float32Array; indices: Uint32Array };
  buildMs: number;
}

export interface ErrorMessage {
  type: 'error';
  message: string;
}

/** Start-up progress (navmesh build, warm-up) in 0..1. */
export interface ProgressMessage {
  type: 'progress';
  stage: 'navmesh' | 'warmup' | 'running';
  value: number;
}

export type WorkerOutMessage = FrameMessage | MetricsMessage | HeatmapMessage | ReadyMessage | ErrorMessage | ProgressMessage;

export type WorkerInMessage =
  | { type: 'init'; scenario: Scenario['id']; startTime?: number; seed?: number }
  | { type: 'reset'; scenario: Scenario['id']; startTime?: number; seed?: number }
  | { type: 'speed'; speed: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'select'; id: number | null }
  | { type: 'tune'; tuning: Partial<SimTuning> }
  | { type: 'event'; event: SimEvent };
