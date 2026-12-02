import type { CrowdAgent } from 'recast-navigation';
import type { GateArrayId, HallId, P3, TravelDir } from '../world/layout';
import { Anim, Category } from './protocol';
import type { ScheduledTrain } from './timetable';

export type Leg =
  | { kind: 'bank'; bankId: string; dir: TravelDir }
  | { kind: 'lift'; elevatorId: string; dir: TravelDir }
  | { kind: 'ticket'; hall: HallId }
  | { kind: 'shop'; hall: HallId }
  | { kind: 'gate'; array: GateArrayId; dir: 'in' | 'out' }
  | { kind: 'wait' }
  | { kind: 'board'; door: number }
  | { kind: 'portal'; portal: number };

export enum Phase {
  /** Walking with the crowd towards a facility. */
  Walk,
  /** Standing in a queue / waiting area (still in the crowd). */
  Queue,
  /** Using a facility while standing (ticket machine). */
  Service,
  /** Moved by a script (gate passage, boarding, alighting). */
  Script,
  /** Riding a stair / escalator lane. */
  Ride,
}

export interface ScriptStep {
  to: P3;
  speed: number;
  anim: Anim;
  /** Seconds to wait after reaching `to`. */
  dwell?: number;
  dwellAnim?: Anim;
  /** Optional marker recorded when the step is reached. */
  tag?: string;
}

/** Moves an agent along a sequence of points with per-segment speed. */
export class Script {
  private i = 0;
  private dwellLeft = -1;
  readonly tags = new Set<string>();

  constructor(private readonly steps: ScriptStep[]) {}

  get finished() {
    return this.i >= this.steps.length;
  }

  /** Advances the agent; returns true when the script has completed. */
  update(a: Agent, dt: number): boolean {
    let remaining = dt;
    while (remaining > 0 && this.i < this.steps.length) {
      const step = this.steps[this.i];
      if (this.dwellLeft > 0) {
        const used = Math.min(this.dwellLeft, remaining);
        this.dwellLeft -= used;
        remaining -= used;
        a.anim = step.dwellAnim ?? Anim.Idle;
        a.speed = 0;
        if (this.dwellLeft <= 0) {
          this.dwellLeft = -1;
          this.i++;
        }
        continue;
      }
      const dx = step.to.x - a.pos.x;
      const dy = step.to.y - a.pos.y;
      const dz = step.to.z - a.pos.z;
      const d = Math.hypot(dx, dy, dz);
      const move = step.speed * remaining;
      a.anim = step.anim;
      a.speed = step.speed;
      if (Math.hypot(dx, dz) > 1e-3) a.yaw = Math.atan2(dx, dz);
      if (move >= d) {
        a.pos.x = step.to.x;
        a.pos.y = step.to.y;
        a.pos.z = step.to.z;
        a.animPhase += d / a.stride;
        remaining -= d / Math.max(step.speed, 1e-3);
        if (step.tag) this.tags.add(step.tag);
        if (step.dwell && step.dwell > 0) this.dwellLeft = step.dwell;
        else this.i++;
      } else {
        const f = move / d;
        a.pos.x += dx * f;
        a.pos.y += dy * f;
        a.pos.z += dz * f;
        a.animPhase += move / a.stride;
        remaining = 0;
      }
    }
    return this.finished;
  }
}

export class Agent {
  readonly id: number;
  slot: number;
  readonly journey: 'enter' | 'exit';
  readonly legs: Leg[];
  legIdx = 0;
  phase = Phase.Walk;

  pos: P3;
  yaw = 0;
  speed = 0;
  /** Preferred walking speed (m/s). */
  readonly walkSpeed: number;
  /** Stride length (m) used to derive the walk cycle phase. */
  readonly stride: number;
  /** Walks on escalators instead of standing. */
  readonly walker: boolean;
  readonly appearance: number;

  anim = Anim.Idle;
  animPhase = 0;
  category = Category.EnteringOutside;

  /** Track used (target track for entering, arrival track for exiting). */
  track: number;
  exitId: string;
  /** Train the passenger intends to board (entering) or arrived with (exiting). */
  train: ScheduledTrain | null;
  /** Car index 0..11. */
  car: number;

  crowd: CrowdAgent | null = null;
  /** Final walking target. */
  target: P3 | null = null;
  /** Intermediate waypoints visited before `target`. */
  via: P3[] = [];
  /** Standing spot the agent is steered to directly (queues). */
  hold: P3 | null = null;
  /** 0 moving to the spot, 1 standing on it, 2 walking a longer way to it. */
  holdState = 0;
  /** Yaw to face while standing still (queues). */
  faceYaw: number | null = null;
  script: Script | null = null;
  /** Called once when `script` finishes. */
  onScriptDone: (() => void) | null = null;
  /** Index in the simulation's active agent list. */
  idx = -1;
  /** Generic timer for services / waits. */
  until = 0;

  readonly spawnTime: number;
  /** Accumulated time spent queueing / waiting. */
  waited = 0;
  /** Stuck detection bookkeeping. */
  lastCheckT = 0;
  lastCheckPos: P3;
  stuckStrikes = 0;

  /** Facility-specific scratch data (queue membership etc.). */
  ref: unknown = null;

  constructor(init: {
    id: number;
    slot: number;
    journey: 'enter' | 'exit';
    legs: Leg[];
    pos: P3;
    walkSpeed: number;
    walker: boolean;
    appearance: number;
    track: number;
    exitId: string;
    train: ScheduledTrain | null;
    car: number;
    t: number;
  }) {
    this.id = init.id;
    this.slot = init.slot;
    this.journey = init.journey;
    this.legs = init.legs;
    this.pos = { ...init.pos };
    this.walkSpeed = init.walkSpeed;
    this.stride = 0.62 + (init.walkSpeed - 1.3) * 0.25;
    this.walker = init.walker;
    this.appearance = init.appearance;
    this.track = init.track;
    this.exitId = init.exitId;
    this.train = init.train;
    this.car = init.car;
    this.spawnTime = init.t;
    this.lastCheckT = init.t;
    this.lastCheckPos = { ...init.pos };
  }

  get leg(): Leg | undefined {
    return this.legs[this.legIdx];
  }
}

export const STAGE_NAME = (a: Agent): string => {
  const leg = a.leg;
  if (!leg) return '離開';
  switch (leg.kind) {
    case 'bank': {
      const verb = leg.dir === 'up' ? '上樓' : '下樓';
      if (a.phase === Phase.Ride) return `搭乘電扶梯/樓梯${verb}中`;
      if (a.phase === Phase.Queue) return `等候${verb}`;
      if (leg.bankId.startsWith('P')) return a.journey === 'enter' ? '前往月台' : '前往大廳';
      return a.journey === 'enter' ? '前往 2F 大廳' : '前往出口';
    }
    case 'lift': {
      const verb = leg.dir === "up" ? "上樓" : "下樓";
      if (a.phase === Phase.Ride) return `搭乘電梯${verb}中`;
      if (a.phase === Phase.Script) return "進出電梯";
      return a.phase === Phase.Queue ? `等候電梯${verb}` : "前往電梯";
    }
    case 'ticket':
      return a.phase === Phase.Service ? '購票中' : a.phase === Phase.Queue ? '排隊購票' : '前往售票處';
    case 'shop':
      return a.phase === Phase.Queue ? '商店購物中' : '前往商店';
    case 'gate':
      if (a.phase === Phase.Script) return leg.dir === 'in' ? '刷卡進站' : '刷卡出站';
      return a.phase === Phase.Queue ? '閘門排隊' : leg.dir === 'in' ? '前往進站閘門' : '前往出站閘門';
    case 'wait':
      if (a.phase === Phase.Service) return '候車區座位休息';
      return a.phase === Phase.Script ? '入座/起身' : '候車區等候';
    case 'board':
      if (a.phase === Phase.Script) return '上車中';
      return a.phase === Phase.Queue ? '月台排隊候車' : '前往車廂候車位置';
    case 'portal':
      return '離站步行中';
  }
};
