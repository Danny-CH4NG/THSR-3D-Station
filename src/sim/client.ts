/**
 * Main-thread side of the simulation: owns the worker, keeps the two most
 * recent frames for interpolation and pushes metrics into the UI store.
 */
import type { Scenario } from '../config/scenarios';
import { useApp } from '../state/store';
import { MAX_AGENTS, type FrameMessage, type WorkerInMessage, type WorkerOutMessage, type SimEvent, type SimTuning } from './protocol';

export interface FrameBuffer {
  prev: FrameMessage | null;
  curr: FrameMessage | null;
  prevAt: number;
  currAt: number;
  /** For each pool slot: index into `prev` frame arrays, or -1. */
  prevIndexBySlot: Int32Array;
  /** Increments on every new frame. */
  version: number;
}

export const frames: FrameBuffer = {
  prev: null,
  curr: null,
  prevAt: 0,
  currAt: 0,
  prevIndexBySlot: new Int32Array(MAX_AGENTS).fill(-1),
  version: 0,
};

let worker: Worker | null = null;

const send = (msg: WorkerInMessage) => worker?.postMessage(msg);

function onFrame(f: FrameMessage) {
  const now = performance.now();
  frames.prev = frames.curr;
  frames.prevAt = frames.currAt;
  frames.curr = f;
  frames.currAt = now;
  const map = frames.prevIndexBySlot;
  map.fill(-1);
  const p = frames.prev;
  if (p) for (let i = 0; i < p.count; i++) map[p.slots[i]] = i;
  frames.version++;
}

function onMessage(ev: MessageEvent<WorkerOutMessage>) {
  const msg = ev.data;
  const set = useApp.getState().set;
  switch (msg.type) {
    case 'frame':
      onFrame(msg);
      break;
    case 'metrics':
      set({ metrics: msg });
      break;
    case 'heatmap':
      set({ heatmap: msg.grids });
      break;
    case 'ready':
      set({ navMesh: msg.navMesh });
      break;
    case 'progress':
      set({ status: msg.stage, progress: msg.value });
      break;
    case 'error':
      set({ status: 'error', error: msg.message });
      break;
  }
}

export function startSimulation() {
  if (worker) return;
  worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = onMessage;
  worker.onerror = (e) => useApp.getState().set({ status: 'error', error: e.message || '模擬執行緒發生錯誤' });
  const s = useApp.getState();
  send({ type: 'init', scenario: s.scenario, startTime: s.startTime ?? undefined });
  send({ type: 'speed', speed: s.speed });
}

export const simControls = {
  reset(scenario: Scenario['id'], startTime?: number) {
    frames.prev = null;
    frames.curr = null;
    useApp.getState().set({ scenario, startTime: startTime ?? null, status: 'warmup', progress: 0, metrics: null, heatmap: null, selectedId: null });
    send({ type: 'reset', scenario, startTime });
  },
  speed(speed: number) {
    useApp.getState().set({ speed });
    send({ type: 'speed', speed });
  },
  pause(paused: boolean) {
    useApp.getState().set({ paused });
    send({ type: 'pause', paused });
  },
  select(id: number | null) {
    useApp.getState().set({ selectedId: id });
    send({ type: 'select', id });
  },
  /** Live demand / service adjustments (kept across restarts). */
  tune(tuning: Partial<SimTuning>) {
    send({ type: 'tune', tuning });
  },
  /** One-off events: passenger surge into the station, packed arriving trains. */
  event(event: SimEvent) {
    send({ type: 'event', event });
  },
};
