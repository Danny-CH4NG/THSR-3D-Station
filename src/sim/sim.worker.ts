/// <reference lib="webworker" />
/**
 * Simulation worker: owns the Recast navmesh / Detour crowd and the passenger
 * simulation, advances it in real time (scaled by `speed`) and streams frames,
 * metrics and heatmaps to the main thread.
 */
import { Navigation, initRecast } from './navigation';
import { MAX_AGENTS, type SimTuning, type WorkerInMessage, type WorkerOutMessage } from './protocol';
import { Simulation } from './simulation';
import type { Scenario } from '../config/scenarios';

declare const self: DedicatedWorkerGlobalScope;

/** Simulated minutes run before the view starts, so the station is already busy. */
const WARMUP_SECONDS = 20 * 60;
const FRAME_INTERVAL_MS = 33;
const METRICS_INTERVAL_MS = 500;
const HEATMAP_INTERVAL_MS = 2000;
/** Max compute time per tick so the worker stays responsive. */
const TICK_BUDGET_MS = 24;

let nav: Navigation | null = null;
let sim: Simulation | null = null;
let speed = 8;
let paused = false;
let runId = 0;
/** Control-panel tuning, kept across restarts. */
let tuning: Partial<SimTuning> = {};

let lastTick = 0;
let carry = 0;
let stepMsEma = 1;
let achievedEma = 0;
let lastMetrics = 0;
let lastHeat = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const post = (msg: WorkerOutMessage, transfer: Transferable[] = []) => self.postMessage(msg, transfer);

const stepSize = () => (speed > 15 ? 0.2 : 0.1);

function sendFrame() {
  if (!sim) return;
  const f = sim.frame();
  post(f, [f.slots.buffer, f.ids.buffer, f.agents.buffer, f.trains.buffer, f.gates.buffer, f.lifts.buffer]);
}

function sendMetrics() {
  if (!sim) return;
  post(sim.metrics({ speed, paused, stepMs: stepMsEma, achievedSpeed: paused ? 0 : achievedEma }));
}

function sendHeatmap() {
  if (!sim) return;
  const grids = sim.heatmap();
  post({ type: 'heatmap', grids }, grids.map((g) => g.data.buffer));
}

function tick() {
  timer = null;
  if (!sim) return;
  const now = performance.now();
  const realDt = Math.min(0.25, (now - lastTick) / 1000);
  lastTick = now;

  if (!paused) {
    const dt = stepSize();
    carry = Math.min(carry + realDt * speed, dt * 40);
    const t0 = performance.now();
    let steps = 0;
    while (carry >= dt && performance.now() - t0 < TICK_BUDGET_MS) {
      sim.step(dt);
      carry -= dt;
      steps++;
    }
    // Drop what could not be computed in time (the achieved speed shows it).
    if (performance.now() - t0 >= TICK_BUDGET_MS) carry = Math.min(carry, dt);
    if (steps > 0) {
      const per = (performance.now() - t0) / steps;
      stepMsEma += (per - stepMsEma) * 0.1;
    }
    const achieved = realDt > 0 ? (steps * dt) / realDt : 0;
    achievedEma += (achieved - achievedEma) * 0.08;
  }

  sendFrame();
  if (now - lastMetrics >= METRICS_INTERVAL_MS) {
    lastMetrics = now;
    sendMetrics();
  }
  if (now - lastHeat >= HEATMAP_INTERVAL_MS) {
    lastHeat = now;
    sendHeatmap();
  }
  const spent = performance.now() - now;
  timer = setTimeout(tick, Math.max(0, FRAME_INTERVAL_MS - spent));
}

const yieldLoop = () => new Promise<void>((r) => setTimeout(r, 0));

async function start(scenario: Scenario['id'], startTime: number | undefined, seed: number | undefined) {
  const id = ++runId;
  if (timer) clearTimeout(timer);
  timer = null;
  if (!nav) {
    post({ type: 'progress', stage: 'navmesh', value: 0 });
    await initRecast();
    nav = new Navigation(MAX_AGENTS);
    post({ type: 'ready', navMesh: nav.debugGeometry(), buildMs: nav.buildMs });
  }
  sim?.dispose();
  sim = null;
  const next = new Simulation(nav, { scenario, startTime, seed, warmup: WARMUP_SECONDS, tuning });
  while (next.warmupRemaining > 0) {
    next.warmUpChunk(30, 0.25);
    post({ type: 'progress', stage: 'warmup', value: 1 - next.warmupRemaining / WARMUP_SECONDS });
    await yieldLoop();
    if (id !== runId) {
      next.dispose();
      return;
    }
  }
  sim = next;
  carry = 0;
  achievedEma = 0;
  lastTick = performance.now();
  lastMetrics = 0;
  lastHeat = 0;
  post({ type: 'progress', stage: 'running', value: 1 });
  tick();
}

self.onmessage = (ev: MessageEvent<WorkerInMessage>) => {
  const msg = ev.data;
  try {
    switch (msg.type) {
      case 'init':
      case 'reset':
        void start(msg.scenario, msg.startTime, msg.seed).catch((e: unknown) =>
          post({ type: 'error', message: e instanceof Error ? e.message : String(e) }),
        );
        break;
      case 'speed':
        speed = Math.max(0.25, Math.min(120, msg.speed));
        sendMetrics();
        break;
      case 'pause':
        paused = msg.paused;
        lastTick = performance.now();
        sendMetrics();
        break;
      case 'select':
        if (sim) sim.selectedId = msg.id;
        sendMetrics();
        break;
      case 'tune':
        tuning = { ...tuning, ...msg.tuning };
        sim?.setTuning(msg.tuning);
        sendMetrics();
        break;
      case 'event':
        sim?.triggerEvent(msg.event);
        sendMetrics();
        break;
    }
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
