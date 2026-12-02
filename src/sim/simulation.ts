import { scenarioById, type Scenario } from '../config/scenarios';
import {
  BANKS,
  DOORS,
  EXITS,
  ELEVATORS,
  GATES,
  LOBBY_NORTH,
  LOBBY_SOUTH,
  Level,
  PORTALS,
  SEATS,
  SHOPS,
  STOPPING_TRACKS,
  TRACKS,
  bankBottomApproach,
  bankById,
  bankTopApproach,
  doorInside,
  edgeZ,
  exitById,
  gateArrayBetween,
  gateArrayById,
  inPaidArea,
  inRect,
  levelOfY,
  type Bank,
  type HallId,
  type P3,
  type TravelDir,
  type StationExit,
} from '../world/layout';
import { Agent, Phase, STAGE_NAME, Script, type Leg } from './agent';
import { BankSystem } from './banks';
import { dist2, type SimContext } from './context';
import { Demand } from './demand';
import { ElevatorSystem, LIFT_STRIDE } from './elevators';
import { GateSystem } from './gates';
import { Navigation, initRecast } from './navigation';
import { QueueLayout } from './queueLine';
import { PlatformSystem, platformLaneVia } from './platform';
import {
  AGENT_CAP,
  AGENT_STRIDE,
  Anim,
  Category,
  GATE_STRIDE,
  MAX_AGENTS,
  MAX_TRAINS,
  TRAIN_STRIDE,
  TrainState,
  type AgentDetail,
  type FrameMessage,
  type HeatmapGrid,
  type MetricsMessage,
  type SimEvent,
  type SimTuning,
  type TrainLogEntry,
} from './protocol';
import { MOTION } from './trainMotion';
import { Rng, hash01 } from './rng';
import { TicketSystem } from './tickets';
import { buildTimetable, type ScheduledTrain } from './timetable';
import { CAR_WEIGHTS, Train, TrainSystem } from './trains';
import { WaitingSystem } from './waiting';

export interface SimOptions {
  scenario: Scenario['id'];
  startTime?: number;
  seed?: number;
  agentCap?: number;
  /**
   * Seconds simulated before `startTime` (call `warmUp()`), so the station is
   * already populated with waiting passengers at the start.
   */
  warmup?: number;
  /** Initial control-panel tuning. */
  tuning?: Partial<SimTuning>;
}

const SERIES_BIN = 300;
const DAY_BINS = (24 * 3600) / SERIES_BIN;
const PLATFORM_BANKS = BANKS.filter((b) => b.upper === Level.Platform);
/** Share of entering passengers who buy a ticket on site. */
const TICKET_SHARE = 0.08;
/** Share of early entrants who stop at a shop before the fare gates. */
const SHOP_SHARE = 0.3;

/** Share of passengers who take the elevator to / from the platform (luggage, strollers, wheelchairs). */
const LIFT_SHARE = 0.05;
/** Centre (along x) of each unpaid hall, used to estimate walking distances. */
const HALL_X: Record<HallId, number> = { C: 0, S: -125 };
/** Passengers aim to arrive this many seconds before their train (range). */
const ARRIVAL_LEAD: [number, number] = [360, 1080];

/** Crowd separation: walkers spread out, people in line hold their place. */
const SEPARATION_WALK = 1.4;
const SEPARATION_QUEUE = 0.25;
const ZERO_V = { x: 0, y: 0, z: 0 };
const HOLD_V = { x: 0, y: 0, z: 0 };

const lerpAngle = (a: number, b: number, f: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * f;
};

interface HeatGrid {
  level: Level;
  x0: number;
  z0: number;
  w: number;
  h: number;
  cell: number;
  counts: Float32Array;
  ema: Float32Array;
}

const makeGrid = (level: Level, x0: number, x1: number, z0: number, z1: number, cell: number): HeatGrid => {
  const w = Math.ceil((x1 - x0) / cell);
  const h = Math.ceil((z1 - z0) / cell);
  return { level, x0, z0, w, h, cell, counts: new Float32Array(w * h), ema: new Float32Array(w * h) };
};

type AgentInit = ConstructorParameters<typeof Agent>[0];
type SpawnResult = 'ok' | 'full' | 'none';

export class Simulation implements SimContext {
  t: number;
  readonly rng: Rng;
  readonly scenario: Scenario;
  readonly demand: Demand;
  timetable: ScheduledTrain[];

  readonly agents: Agent[] = [];
  private readonly byId = new Map<number, Agent>();
  private readonly freeSlots: number[] = [];
  private nextId = 1;
  private backlog = 0;
  /** Pending one-off entry surges (control panel). */
  private readonly surges: { left: number; rate: number; exit: StationExit | null }[] = [];
  private readonly agentCap: number;

  readonly queues: QueueLayout;
  readonly banks = new BankSystem();
  readonly lifts = new ElevatorSystem();
  readonly gates = new GateSystem();
  readonly tickets = new TicketSystem();
  readonly trains: TrainSystem;
  readonly platform: PlatformSystem;
  readonly waiting: WaitingSystem;

  readonly totals = { spawned: 0, tapIn: 0, tapOut: 0, boarded: 0, alighted: 0, exited: 0, rescued: 0, missed: 0 };
  readonly exitStats = new Map<string, { inCount: number; outCount: number }>(EXITS.map((e) => [e.id, { inCount: 0, outCount: 0 }]));
  private readonly series = {
    tapIn: new Array<number>(DAY_BINS).fill(0),
    tapOut: new Array<number>(DAY_BINS).fill(0),
    boarded: new Array<number>(DAY_BINS).fill(0),
    alighted: new Array<number>(DAY_BINS).fill(0),
    inStation: new Array<number>(DAY_BINS).fill(0),
  };
  readonly trainLog: TrainLogEntry[] = [];
  private readonly grids: HeatGrid[] = [
    makeGrid(Level.Ground, -130, 130, -95, 105, 2),
    makeGrid(Level.Concourse, -80, 80, -30, 30, 1),
    makeGrid(Level.Platform, -158, 158, -22, 22, 1),
  ];
  private heatAccum = 0;
  private warmupLeft: number;
  /** First series bin with data (simulation start incl. warm-up). */
  private readonly firstBin: number;
  selectedId: number | null = null;

  static async create(opts: SimOptions): Promise<Simulation> {
    await initRecast();
    const sim = new Simulation(new Navigation(MAX_AGENTS), opts);
    sim.warmUp();
    return sim;
  }

  constructor(
    readonly nav: Navigation,
    opts: SimOptions,
  ) {
    this.scenario = scenarioById(opts.scenario);
    this.warmupLeft = Math.max(0, opts.warmup ?? 0);
    this.t = (opts.startTime ?? this.scenario.defaultStart) - this.warmupLeft;
    this.firstBin = Math.max(0, Math.floor(this.t / SERIES_BIN));
    nav.resetCrowd();
    this.rng = new Rng(opts.seed ?? 20261202);
    this.agentCap = opts.agentCap ?? AGENT_CAP;
    this.demand = new Demand(this.scenario);
    this.demand.tuning = { ...this.demand.tuning, ...opts.tuning };
    this.timetable = buildTimetable(this.demand, this.rng.fork(1));
    this.trains = new TrainSystem(this.timetable, this.demand, this.rng.fork(2), this.t);
    this.platform = new PlatformSystem(
      (track) => this.trains.nextOnTrack(track),
      (track) => {
        const tr = this.trains.stoppedAt(track);
        return tr && (tr.state === TrainState.Opening || tr.state === TrainState.Dwell) ? tr.sched : null;
      },
    );
    this.waiting = new WaitingSystem((a) => this.etaFor(a));
    // Queue lines are laid out in a fixed order so they keep clear of each other.
    this.queues = new QueueLayout(nav);
    this.gates.layout(this);
    this.banks.layout(this);
    this.lifts.layout(this);
    this.tickets.layout(this);
    this.platform.layout(this);
    for (let i = MAX_AGENTS - 1; i >= 0; i--) this.freeSlots.push(i);
  }

  /** Removes every agent from the shared crowd (before discarding this sim). */
  dispose() {
    for (const a of this.agents) if (a.crowd) this.nav.removeAgent(a.crowd);
    this.agents.length = 0;
  }

  /* ------------------------------------------------------------ */
  /* SimContext                                                    */
  /* ------------------------------------------------------------ */

  enterCrowd(a: Agent, at?: P3) {
    if (a.crowd) return;
    const p = this.nav.snapOr(at ?? a.pos, 2.0);
    a.pos = { ...p };
    a.crowd = this.nav.addAgent(p, a.walkSpeed);
    a.lastCheckT = this.t;
    a.lastCheckPos = { ...p };
    a.stuckStrikes = 0;
  }

  leaveCrowd(a: Agent) {
    if (!a.crowd) return;
    this.nav.removeAgent(a.crowd);
    a.crowd = null;
    a.target = null;
    a.hold = null;
    a.via = [];
  }

  walkTo(a: Agent, p: P3) {
    const s = this.nav.snapOr(p, 2.0);
    if (a.hold) {
      a.hold = null;
      a.crowd?.updateParameters({ separationWeight: SEPARATION_WALK });
    }
    a.target = s;
    a.crowd?.requestMoveTarget(a.via[0] ?? s);
  }

  standAt(a: Agent, p: P3) {
    if (!a.crowd) return;
    // People standing in line keep their place instead of drifting apart.
    if (!a.hold) a.crowd.updateParameters({ separationWeight: SEPARATION_QUEUE });
    a.hold = p;
    a.holdState = 0;
    a.target = p;
    a.via = [];
  }

  /**
   * Moves queueing agents straight towards their standing spots. This avoids
   * a path query for every person each time a line shuffles forward.
   */
  private steerHolds() {
    for (const a of this.agents) {
      const h = a.hold;
      if (!h || !a.crowd) continue;
      const dx = h.x - a.pos.x;
      const dz = h.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.2) {
        // Too far for a straight shuffle (e.g. moving up around a bend): walk there.
        if (a.holdState !== 2) {
          a.holdState = 2;
          a.crowd.requestMoveTarget(h);
        }
      } else if (d < 0.05) {
        if (a.holdState !== 1) {
          a.holdState = 1;
          a.crowd.requestMoveVelocity(ZERO_V);
        }
      } else {
        a.holdState = 0;
        const sp = Math.min(a.walkSpeed, 0.2 + d * 2.4);
        HOLD_V.x = (dx / d) * sp;
        HOLD_V.z = (dz / d) * sp;
        a.crowd.requestMoveVelocity(HOLD_V);
      }
    }
  }

  walkVia(a: Agent, via: P3[], p: P3) {
    a.via = via.map((q) => this.nav.snapOr(q, 1.5));
    this.walkTo(a, p);
  }

  /** Current crowd goal: next waypoint or the final target. */
  private goalOf(a: Agent): P3 | null {
    return a.via[0] ?? a.target;
  }

  completeLeg(a: Agent) {
    const done = a.leg;
    if (done?.kind === 'gate') {
      a.category = a.journey === 'enter' ? Category.EnteringPaid : Category.ExitingOutside;
      const bin = this.bin();
      if (done.dir === 'in') {
        this.totals.tapIn++;
        this.series.tapIn[bin]++;
      } else {
        this.totals.tapOut++;
        this.series.tapOut[bin]++;
      }
    }
    a.legIdx++;
    a.phase = Phase.Walk;
    a.faceYaw = null;
    a.ref = null;
    a.via = [];
    this.enterCrowd(a);
    this.startLeg(a);
  }

  despawn(a: Agent, reason: 'boarded' | 'exited') {
    this.forgetFacilities(a);
    this.leaveCrowd(a);
    const i = a.idx;
    const last = this.agents.pop()!;
    if (last !== a) {
      this.agents[i] = last;
      last.idx = i;
    }
    a.idx = -1;
    this.byId.delete(a.id);
    this.freeSlots.push(a.slot);
    if (reason === 'boarded') {
      this.totals.boarded++;
      this.series.boarded[this.bin()]++;
    } else {
      this.totals.exited++;
      const st = this.exitStats.get(a.exitId);
      if (st && a.journey === 'exit') st.outCount++;
    }
  }

  /* ------------------------------------------------------------ */
  /* Live controls                                                 */
  /* ------------------------------------------------------------ */

  setTuning(patch: Partial<SimTuning>) {
    const before = this.demand.tuning;
    const next = { ...before, ...patch };
    this.demand.tuning = next;
    if (next.trainsPerHour !== before.trainsPerHour || next.pairShare !== before.pairShare) this.retimeFuture();
  }

  /** Rebuilds the timetable after the trains already announced (≈ next 3 min). */
  private retimeFuture() {
    const cutoff = this.t + MOTION.leadTime + 90;
    // Continue numbering after the trains that are kept (those up to the cutoff).
    const maxNo = (dir: 1 | -1) =>
      Math.max(dir === 1 ? 600 : 601, ...this.timetable.filter((s) => s.dir === dir && s.expected <= cutoff).map((s) => Number(s.number)));
    const fresh = buildTimetable(this.demand, this.rng.fork(Math.floor(this.t)), {
      from: cutoff,
      to: 24 * 3600,
      numbers: { 1: maxNo(1) + 2, [-1]: maxNo(-1) + 2 },
    }).filter((f) => f.expected > cutoff);
    const removed = this.trains.retime(cutoff, fresh);
    this.timetable = [...this.timetable.filter((s) => !removed.has(s)), ...fresh].sort((p, q) => p.expected - q.expected);
    for (const a of [...this.agents]) {
      if (a.journey !== 'enter' || !a.train || !removed.has(a.train)) continue;
      const next = this.pickTrain(a.train.dir, 60);
      if (!next) continue;
      a.train = next;
      a.track = next.track;
      if (a.leg?.kind === 'board') this.platform.reassign(this, a);
    }
  }

  triggerEvent(e: SimEvent) {
    if (e.kind === 'surgeIn') {
      const minutes = Math.max(1, e.minutes);
      this.surges.push({ left: e.count, rate: e.count / (minutes * 60), exit: e.exitId ? exitById(e.exitId) : null });
    } else {
      this.trains.heavyArrivals += e.trains;
    }
  }

  get tuning(): SimTuning {
    return this.demand.tuning;
  }

  /* ------------------------------------------------------------ */
  /* Journeys                                                      */
  /* ------------------------------------------------------------ */

  private bin() {
    return Math.min(DAY_BINS - 1, Math.max(0, Math.floor(this.t / SERIES_BIN)));
  }

  private etaFor(a: Agent): number {
    return a.train ? this.trains.etaOf(a.train, this.t) : 0;
  }

  private forgetFacilities(a: Agent) {
    this.banks.forget(a);
    this.lifts.forget(a);
    this.gates.forget(a);
    this.tickets.forget(a);
    this.waiting.forget(a);
    this.platform.forget(a);
  }

  private startLeg(a: Agent) {
    const leg = a.leg;
    if (!leg) {
      this.despawn(a, 'exited');
      return;
    }
    switch (leg.kind) {
      case 'bank': {
        a.phase = Phase.Walk;
        a.until = 0;
        const dest = this.banks.approach(leg.bankId, leg.dir);
        const onPlatform = levelOfY(a.pos.y) === Level.Platform && TRACKS[a.track].stops;
        this.walkVia(a, onPlatform ? platformLaneVia(a.pos, dest.x, a.track) : [], dest);
        break;
      }
      case 'lift': {
        a.phase = Phase.Walk;
        a.until = 0;
        const dest = this.lifts.approach(leg.elevatorId, leg.dir);
        const onPlatform = levelOfY(a.pos.y) === Level.Platform && TRACKS[a.track].stops;
        this.walkVia(a, onPlatform ? platformLaneVia(a.pos, dest.x, a.track) : [], dest);
        break;
      }
      case 'ticket':
        this.tickets.join(this, a, leg.hall);
        break;
      case 'shop': {
        const shops = SHOPS.filter((sh) => sh.hall === leg.hall);
        const sh = shops.length ? this.rng.pick(shops) : null;
        if (!sh) {
          this.completeLeg(a);
          break;
        }
        a.phase = Phase.Walk;
        a.until = 0;
        const front = { x: this.rng.range(sh.front.x0, sh.front.x1), y: a.pos.y, z: this.rng.range(sh.front.z0, sh.front.z1) };
        a.faceYaw = Math.atan2((sh.r.x0 + sh.r.x1) / 2 - front.x, (sh.r.z0 + sh.r.z1) / 2 - front.z);
        this.walkTo(a, front);
        break;
      }
      case 'gate':
        this.gates.join(this, a, leg.array, leg.dir);
        break;
      case 'wait':
        a.category = Category.Waiting;
        this.waiting.join(this, a);
        break;
      case 'board':
        a.category = Category.Waiting;
        this.platform.join(this, a, leg.door);
        break;
      case 'portal':
        a.phase = Phase.Walk;
        this.walkTo(a, PORTALS[leg.portal].p);
        break;
    }
  }

  private pickExit(weights?: readonly number[]): StationExit {
    const w = weights ?? EXITS.map((e) => e.weight);
    return EXITS[this.rng.weightedIndex(w)];
  }

  /** Point where people of an exit enter / leave the street network. */
  private exitAnchor(exit: StationExit): P3 {
    return exit.bankId ? bankBottomApproach(bankById(exit.bankId)) : exit.door;
  }

  private pickPortal(exit: StationExit): number {
    const anchor = this.exitAnchor(exit);
    const idx: number[] = [];
    const w: number[] = [];
    PORTALS.forEach((p, i) => {
      if (!exit.portals.includes(p.tag)) return;
      idx.push(i);
      w.push(1 / (1 + dist2(p.p, anchor) / 30));
    });
    return idx[this.rng.weightedIndex(w)];
  }

  /** First train of a direction arriving at least `minLead` seconds from now. */
  private pickTrain(dir: 1 | -1, minLead: number, exclude?: ScheduledTrain): ScheduledTrain | null {
    const from = this.t + minLead;
    for (const s of this.timetable) {
      if (s.dir !== dir || s === exclude || s.expected < from) continue;
      if (this.trains.hasLeft(s)) continue;
      return s;
    }
    return null;
  }

  /**
   * Stair / escalator bank of an island for a passenger using the car door at
   * `doorX` and the unpaid hall `hall`: close to the door, preferably with an
   * escalator in the travel direction, and not too far from the hall.
   */
  private platformBankFor(island: number, doorX: number, hall: HallId, dir: TravelDir, hallWeight: number): Bank {
    let best = PLATFORM_BANKS[0];
    let bestCost = Infinity;
    for (const b of PLATFORM_BANKS) {
      if (b.island !== island) continue;
      const gate = gateArrayById(gateArrayBetween(hall, b.paid!));
      let cost = Math.abs(bankTopApproach(b).x - doorX) + this.rng.range(0, 12);
      if (!b.items.some((it) => it.kind === 'escalator' && it.dir === dir)) cost += 14;
      cost += hallWeight * (Math.abs(bankBottomApproach(b).x - gate.x) + Math.abs(gate.x - HALL_X[hall]));
      if (cost < bestCost) {
        bestCost = cost;
        best = b;
      }
    }
    return best;
  }

  /** Elevator between a paid area and an island. */
  private liftFor(island: number, paid: 'N' | 'S'): string {
    return ELEVATORS.find((e) => e.island === island && e.paid === paid)!.id;
  }

  private allocAgent(init: Omit<AgentInit, 'id' | 'slot' | 't' | 'walkSpeed' | 'walker' | 'appearance'>): Agent | null {
    const slot = this.freeSlots.pop();
    if (slot === undefined) return null;
    const id = this.nextId++;
    const a = new Agent({
      ...init,
      id,
      slot,
      t: this.t,
      walkSpeed: Math.min(1.7, Math.max(0.8, this.rng.normal(1.28, 0.17))),
      walker: this.rng.chance(0.12),
      appearance: hash01(id, 3),
    });
    a.idx = this.agents.length;
    this.agents.push(a);
    this.byId.set(id, a);
    return a;
  }

  private spawnEntrant(surge: boolean, forcedExit?: StationExit | null): SpawnResult {
    if (this.freeSlots.length === 0) return 'full';
    const exit = forcedExit ?? this.pickExit(surge ? this.scenario.surge?.exitWeights : undefined);
    const dir: 1 | -1 = this.rng.chance(this.demand.northShare(this.t)) ? 1 : -1;
    const sched = this.pickTrain(dir, this.rng.range(ARRIVAL_LEAD[0], ARRIVAL_LEAD[1])) ?? this.pickTrain(dir, 240);
    if (!sched) return 'none';
    const car = this.rng.weightedIndex(CAR_WEIGHTS);
    const island = TRACKS[sched.track].island!;
    const pbank = this.platformBankFor(island, DOORS[car].x, exit.hall, 'up', 0.15);
    const paid = pbank.paid!;

    const legs: Leg[] = [];
    if (exit.bankId) legs.push({ kind: 'bank', bankId: exit.bankId, dir: 'up' });
    if (this.rng.chance(TICKET_SHARE)) legs.push({ kind: 'ticket', hall: exit.hall });
    if (sched.expected - this.t > 840 && this.rng.chance(SHOP_SHARE)) legs.push({ kind: 'shop', hall: exit.hall });
    legs.push({ kind: 'gate', array: gateArrayBetween(exit.hall, paid), dir: 'in' });
    legs.push({ kind: 'wait' });
    legs.push(this.rng.chance(LIFT_SHARE) ? { kind: 'lift', elevatorId: this.liftFor(island, paid), dir: 'up' } : { kind: 'bank', bankId: pbank.id, dir: 'up' });
    legs.push({ kind: 'board', door: car });

    const portal = this.pickPortal(exit);
    const pos = this.nav.randomAround(PORTALS[portal].p, 1.5, this.rng);
    const a = this.allocAgent({ journey: 'enter', legs, pos, track: sched.track, exitId: exit.id, train: sched, car });
    if (!a) return 'full';
    a.category = Category.EnteringOutside;
    this.totals.spawned++;
    this.exitStats.get(exit.id)!.inCount++;
    this.enterCrowd(a);
    this.startLeg(a);
    return 'ok';
  }

  /** Called by the train system for every alighting passenger. */
  private spawnAlighter(train: Train, door: number): boolean {
    const exit = this.pickExit();
    const track = train.track;
    const d = DOORS[door];
    const bank = this.platformBankFor(track.island!, d.x, exit.hall, 'down', 0.4);
    const paid = bank.paid!;
    const legs: Leg[] = [
      this.rng.chance(LIFT_SHARE) ? { kind: 'lift', elevatorId: this.liftFor(track.island!, paid), dir: 'down' } : { kind: 'bank', bankId: bank.id, dir: 'down' },
      { kind: 'gate', array: gateArrayBetween(exit.hall, paid), dir: 'out' },
    ];
    if (exit.bankId) legs.push({ kind: 'bank', bankId: exit.bankId, dir: 'down' });
    legs.push({ kind: 'portal', portal: this.pickPortal(exit) });

    const inside = doorInside(track, d);
    const edge = edgeZ(track);
    const jitter = this.rng.range(-0.3, 0.3);
    const a = this.allocAgent({
      journey: 'exit',
      legs,
      pos: { x: inside.x + jitter, y: inside.y, z: inside.z - track.side * 1.0 },
      track: track.id,
      exitId: exit.id,
      train: train.sched,
      car: d.car,
    });
    if (!a) return false;
    a.category = Category.ExitingPaid;
    a.phase = Phase.Script;
    a.yaw = Math.atan2(0, -track.side);
    a.script = new Script([
      { to: { x: d.x + jitter * 0.6, y: inside.y, z: edge - track.side * 0.35 }, speed: 0.9, anim: Anim.Walk },
      { to: { x: d.x + jitter * 1.6, y: inside.y, z: edge - track.side * 1.8 }, speed: a.walkSpeed * 0.9, anim: Anim.Walk },
    ]);
    a.onScriptDone = () => {
      a.phase = Phase.Walk;
      this.enterCrowd(a);
      this.startLeg(a);
    };
    this.totals.alighted++;
    this.series.alighted[this.bin()]++;
    return true;
  }

  private boardNext(train: Train, door: number): boolean {
    const a = this.platform.takeHead(this, train.sched, door);
    if (!a) return false;
    const track = train.track;
    const d = DOORS[door];
    const edge = edgeZ(track);
    this.leaveCrowd(a);
    a.phase = Phase.Script;
    train.boardingInProgress++;
    const jitter = this.rng.range(-0.2, 0.2);
    a.script = new Script([
      { to: { x: d.x + jitter, y: a.pos.y, z: edge - track.side * 0.35 }, speed: a.walkSpeed * 0.85, anim: Anim.Walk },
      { to: { x: d.x + this.rng.range(-0.6, 0.6), y: a.pos.y, z: edge + track.side * 1.1 }, speed: 0.9, anim: Anim.Walk },
    ]);
    a.onScriptDone = () => {
      train.boardingInProgress = Math.max(0, train.boardingInProgress - 1);
      this.despawn(a, 'boarded');
    };
    return true;
  }

  /** Passengers who missed `train` are moved to the next train of the same direction. */
  private onTrainDepart(train: Train) {
    const missed = this.agents.filter((a) => a.journey === 'enter' && a.train === train.sched && a.phase !== Phase.Script);
    for (const a of missed) {
      this.totals.missed++;
      const next = this.pickTrain(train.dir, 0, train.sched);
      if (!next) {
        // No more trains today: the passenger gives up and leaves the system.
        this.despawn(a, 'exited');
        continue;
      }
      a.train = next;
      a.track = next.track;
      if (a.leg?.kind === 'board') this.platform.reassign(this, a);
    }
  }

  /* ------------------------------------------------------------ */
  /* Stepping                                                      */
  /* ------------------------------------------------------------ */

  /** Advances the simulation by one fixed step of `dt` seconds. */
  step(dt: number) {
    this.t += dt;
    this.spawn(dt);

    this.trains.update(this.t, {
      spawnAlighter: (tr, d) => this.spawnAlighter(tr, d),
      boardNext: (tr, d) => this.boardNext(tr, d),
      readyCount: (tr, d) => this.platform.readyCount(tr.sched, d),
      pendingCount: (tr, d) => this.platform.pendingCount(tr.sched, d),
      onDepart: (tr) => this.onTrainDepart(tr),
      onDeparted: (e) => {
        this.trainLog.push(e);
        if (this.trainLog.length > 40) this.trainLog.shift();
      },
    });
    this.banks.update(this, dt);
    this.lifts.update(this, dt);
    this.gates.update(this, dt);
    this.tickets.update(this);
    this.waiting.update(this);
    this.platform.update(this);

    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (a) this.updateAgent(a, dt);
    }

    this.steerHolds();
    this.nav.crowd.update(dt);
    this.syncCrowd(dt);

    const bin = this.bin();
    this.series.inStation[bin] = Math.max(this.series.inStation[bin], this.inStationCount());

    this.heatAccum += dt;
    if (this.heatAccum >= 0.5) {
      this.updateHeat(this.heatAccum);
      this.heatAccum = 0;
    }
  }

  private spawn(dt: number) {
    // Control-panel surges: their own stream, limited by the agent cap.
    for (let i = this.surges.length - 1; i >= 0; i--) {
      const sg = this.surges[i];
      let k = Math.min(sg.left, this.rng.poisson(sg.rate * dt));
      while (k > 0 && this.agents.length < this.agentCap) {
        if (this.spawnEntrant(false, sg.exit) !== 'ok') break;
        sg.left--;
        k--;
      }
      if (sg.left <= 0) this.surges.splice(i, 1);
    }
    const base = this.demand.baseEntryRate(this.t);
    const surge = this.demand.surgeEntryRate(this.t);
    let n = this.rng.poisson((base + surge) * dt);
    const pSurge = base + surge > 0 ? surge / (base + surge) : 0;
    n += this.backlog;
    this.backlog = 0;
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      if (this.agents.length >= this.agentCap || spawned >= 6) {
        this.backlog += n - i;
        break;
      }
      const r = this.spawnEntrant(this.rng.chance(pSurge));
      if (r === 'ok') spawned++;
      else if (r === 'full') {
        this.backlog += n - i;
        break;
      }
    }
  }

  private updateAgent(a: Agent, dt: number) {
    if (a.phase === Phase.Script) {
      if (a.script && a.script.update(a, dt)) {
        a.script = null;
        const cb = a.onScriptDone;
        a.onScriptDone = null;
        cb?.();
      }
      return;
    }
    if (a.phase === Phase.Queue || a.phase === Phase.Service) a.waited += dt;
    if (a.phase === Phase.Ride || !a.crowd) return;

    const leg = a.leg;
    if (!leg) return;

    if (a.via.length > 0 && dist2(a.pos, a.via[0]) < 1.3) {
      a.via.shift();
      a.crowd.requestMoveTarget(this.goalOf(a)!);
    }

    if (leg.kind === 'bank' && a.phase === Phase.Walk) {
      // Look for the end of a lane line a few times per second.
      if (this.t >= a.until) {
        a.until = this.t + 0.35;
        this.banks.steer(this, a, leg.bankId, leg.dir);
      }
    } else if (leg.kind === 'lift' && a.phase === Phase.Walk) {
      if (this.t >= a.until) {
        a.until = this.t + 0.35;
        this.lifts.steer(this, a, leg.elevatorId, leg.dir);
      }
    } else if (leg.kind === 'shop') {
      const goal = this.goalOf(a);
      if (a.phase === Phase.Walk && goal && dist2(a.pos, goal) < 2.2) {
        a.phase = Phase.Queue;
        a.until = this.t + this.rng.range(90, 300);
      } else if (a.phase === Phase.Queue && (this.t >= a.until || this.etaFor(a) < 600)) {
        this.completeLeg(a);
        return;
      }
    } else if (leg.kind === 'portal') {
      if (dist2(a.pos, PORTALS[leg.portal].p) < 1.6) {
        this.despawn(a, 'exited');
        return;
      }
    }

    this.checkStuck(a);
  }

  /** Re-issues targets for agents that stopped making progress. */
  private checkStuck(a: Agent) {
    if (this.t - a.lastCheckT < 6) return;
    const moved = dist2(a.pos, a.lastCheckPos);
    a.lastCheckT = this.t;
    a.lastCheckPos = { ...a.pos };
    const goal = this.goalOf(a);
    if (!goal || a.phase === Phase.Service) return;
    const far = dist2(a.pos, goal);
    const threshold = a.phase === Phase.Queue && a.via.length === 0 ? 3.5 : 1.5;
    if (moved < 0.4 && far > threshold) {
      a.stuckStrikes++;
      if (a.stuckStrikes >= 2 && a.phase === Phase.Queue && (this.waiting.settle(this, a) || this.platform.settle(this, a))) {
        a.stuckStrikes = 0;
        return;
      }
      if (a.stuckStrikes >= 4 && a.crowd) {
        const p = this.nav.randomAround(goal, 1.0, this.rng);
        a.crowd.teleport(p);
        a.pos = { ...p };
        if (a.via.length > 0) a.via.shift();
        a.crowd.requestMoveTarget(this.goalOf(a)!);
        a.stuckStrikes = 0;
        this.totals.rescued++;
      } else a.crowd?.requestMoveTarget(goal);
    } else a.stuckStrikes = 0;
  }

  private syncCrowd(dt: number) {
    for (const a of this.agents) {
      if (!a.crowd) continue;
      const p = a.crowd.position();
      const v = a.crowd.velocity();
      a.pos.x = p.x;
      a.pos.y = p.y;
      a.pos.z = p.z;
      const sp = Math.hypot(v.x, v.z);
      a.speed = sp;
      if (sp > 0.12) {
        a.yaw = lerpAngle(a.yaw, Math.atan2(v.x, v.z), Math.min(1, dt * 9));
        a.anim = Anim.Walk;
        a.animPhase += (sp * dt) / a.stride;
      } else {
        a.anim = a.phase === Phase.Service ? Anim.Tap : Anim.Idle;
        if (a.faceYaw !== null) a.yaw = lerpAngle(a.yaw, a.faceYaw, Math.min(1, dt * 3));
      }
    }
  }

  /** Runs the pending warm-up period (coarser steps; heat & series still accumulate). */
  warmUp(dt = 0.2) {
    this.warmUpChunk(Infinity, dt);
  }

  /** Runs at most `seconds` of the pending warm-up; returns the seconds still left. */
  warmUpChunk(seconds: number, dt = 0.2): number {
    const s = Math.min(seconds, this.warmupLeft);
    if (s > 0) this.advance(s, dt);
    this.warmupLeft -= s;
    return this.warmupLeft;
  }

  get warmupRemaining() {
    return this.warmupLeft;
  }

  /** Advances by `seconds` of simulated time using fixed steps of `dt`. */
  advance(seconds: number, dt: number) {
    let left = seconds;
    while (left > 1e-9) {
      const h = Math.min(dt, left);
      this.step(h);
      left -= h;
    }
  }

  /* ------------------------------------------------------------ */
  /* Observation                                                   */
  /* ------------------------------------------------------------ */

  /** Passengers inside the station building (lobbies, concourse, platforms). */
  inStationCount(): number {
    let n = 0;
    for (const a of this.agents) {
      const lv = levelOfY(a.pos.y);
      if (lv !== Level.Ground || inRect(LOBBY_SOUTH, a.pos.x, a.pos.z) || inRect(LOBBY_NORTH, a.pos.x, a.pos.z)) n++;
    }
    return n;
  }

  /** Invariant: spawned + alighted == exited + boarded + active. */
  conservationGap(): number {
    const { spawned, alighted, exited, boarded } = this.totals;
    return spawned + alighted - exited - boarded - this.agents.length;
  }

  private updateHeat(dt: number) {
    for (const g of this.grids) g.counts.fill(0);
    for (const a of this.agents) {
      const g = this.grids[levelOfY(a.pos.y)];
      const cx = Math.floor((a.pos.x - g.x0) / g.cell);
      const cz = Math.floor((a.pos.z - g.z0) / g.cell);
      if (cx < 0 || cz < 0 || cx >= g.w || cz >= g.h) continue;
      g.counts[cz * g.w + cx] += 1 / (g.cell * g.cell);
    }
    const k = 1 - Math.exp(-dt / 6);
    for (const g of this.grids) {
      for (let i = 0; i < g.ema.length; i++) g.ema[i] += (g.counts[i] - g.ema[i]) * k;
    }
  }

  heatmap(): HeatmapGrid[] {
    return this.grids.map((g) => {
      let max = 0;
      for (const v of g.ema) if (v > max) max = v;
      return { level: g.level, x0: g.x0, z0: g.z0, w: g.w, h: g.h, cell: g.cell, data: g.ema.slice(), max };
    });
  }

  frame(): FrameMessage {
    const n = this.agents.length;
    const slots = new Int32Array(n);
    const ids = new Int32Array(n);
    const agents = new Float32Array(n * AGENT_STRIDE);
    for (let i = 0; i < n; i++) {
      const a = this.agents[i];
      const o = i * AGENT_STRIDE;
      slots[i] = a.slot;
      ids[i] = a.id;
      agents[o] = a.pos.x;
      agents[o + 1] = a.pos.y;
      agents[o + 2] = a.pos.z;
      agents[o + 3] = a.yaw;
      agents[o + 4] = a.anim;
      agents[o + 5] = a.animPhase;
      agents[o + 6] = a.appearance;
      agents[o + 7] = a.category * 8 + a.track;
    }
    const trains = new Float32Array(MAX_TRAINS * TRAIN_STRIDE);
    const list = this.trains.trains.slice(0, MAX_TRAINS);
    list.forEach((tr, i) => {
      const o = i * TRAIN_STRIDE;
      trains[o] = tr.key;
      trains[o + 1] = tr.track.id;
      trains[o + 2] = tr.x;
      trains[o + 3] = tr.speed;
      trains[o + 4] = tr.doorOpen;
      trains[o + 5] = tr.state;
      for (let c = 0; c < tr.carLoad.length; c++) trains[o + 6 + c] = tr.carLoad[c];
    });
    const gates = new Float32Array(GATES.length * GATE_STRIDE);
    this.gates.gates.forEach((gs, i) => {
      gates[i * GATE_STRIDE] = gs.flap;
      gates[i * GATE_STRIDE + 1] = gs.indicator;
    });
    const lifts = new Float32Array(ELEVATORS.length * LIFT_STRIDE);
    this.lifts.cars.forEach((car, i) => {
      lifts[i * LIFT_STRIDE] = car.y;
      lifts[i * LIFT_STRIDE + 1] = car.door;
    });
    return { type: 'frame', t: this.t, count: n, slots, ids, agents, trainCount: list.length, trains, gates, lifts };
  }

  private zones() {
    const z = { ground: 0, unpaid: 0, paid: 0, waiting: 0, platform: 0, vertical: 0 };
    for (const a of this.agents) {
      if (a.phase === Phase.Ride) {
        z.vertical++;
        continue;
      }
      const lv = levelOfY(a.pos.y);
      if (lv === Level.Ground) z.ground++;
      else if (lv === Level.Platform) z.platform++;
      else if (a.leg?.kind === 'wait') z.waiting++;
      else if (inPaidArea(a.pos.x, a.pos.z)) z.paid++;
      else z.unpaid++;
    }
    return z;
  }

  private agentDetail(): AgentDetail | null {
    if (this.selectedId === null) return null;
    const a = this.byId.get(this.selectedId);
    if (!a) return null;
    return {
      id: a.id,
      journey: a.journey,
      stage: STAGE_NAME(a),
      track: a.track,
      train: a.train?.number ?? '',
      car: a.car + 1,
      exitId: a.exitId,
      elapsed: this.t - a.spawnTime,
      waited: a.waited,
      x: a.pos.x,
      y: a.pos.y,
      z: a.pos.z,
    };
  }

  metrics(extra: { speed: number; paused: boolean; stepMs: number; achievedSpeed: number }): MetricsMessage {
    const bin = this.bin();
    const from = Math.min(bin, Math.max(this.firstBin, bin - 23));
    const sl = (arr: number[]) => arr.slice(from, bin + 1);
    const upcoming: MetricsMessage['upcoming'] = [];
    for (const track of STOPPING_TRACKS) {
      for (const tr of this.trains.trains) {
        if (tr.track.id === track.id && tr.state === TrainState.Approach) {
          upcoming.push({ track: track.id, dir: tr.dir, number: tr.sched.number, kind: tr.sched.kind, eta: tr.stopT - this.t });
        }
      }
      for (const s of this.trains.upcoming(track.id, 2)) {
        upcoming.push({ track: track.id, dir: s.dir, number: s.number, kind: s.kind, eta: s.expected - this.t });
      }
    }
    upcoming.sort((p, q) => p.eta - q.eta);
    return {
      type: 'metrics',
      t: this.t,
      scenario: this.scenario.id,
      ...extra,
      active: this.agents.length,
      backlog: this.backlog,
      zones: this.zones(),
      waitingByTrack: TRACKS.map((t) => this.platform.waitingCount(t.id)),
      waitingArea: { seated: this.waiting.seatedCount(), standing: this.waiting.size - this.waiting.seatedCount(), seats: SEATS.length },
      totals: { ...this.totals },
      gates: this.gates.gates.map((gs) => ({
        id: gs.gate.id,
        mode: gs.gate.mode,
        inCount: gs.countIn,
        outCount: gs.countOut,
        queue: this.gates.queueLength(gs),
      })),
      exits: EXITS.map((e) => ({ id: e.id, ...this.exitStats.get(e.id)! })),
      trains: this.trains.trains.map((tr) => ({
        key: tr.key,
        number: tr.sched.number,
        kind: tr.sched.kind,
        dir: tr.dir,
        track: tr.track.id,
        state: tr.state,
        eta: tr.stopT - this.t,
        load: tr.load,
        capacity: tr.capacity,
        carLoads: [...tr.carLoad],
        alighted: tr.alighted,
        boarded: tr.boarded,
      })),
      upcoming: upcoming.slice(0, 8),
      series: {
        binSize: SERIES_BIN,
        start: from * SERIES_BIN,
        tapIn: sl(this.series.tapIn),
        tapOut: sl(this.series.tapOut),
        boarded: sl(this.series.boarded),
        alighted: sl(this.series.alighted),
        inStation: sl(this.series.inStation),
      },
      trainLog: this.trainLog.slice(-12),
      selected: this.agentDetail(),
      rates: {
        entryPerHour: Math.round(this.demand.entryRate(this.t) * 3600),
        exitPerHour: Math.round(this.demand.exitRate(this.t) * 3600),
        headway: this.demand.headway(this.t),
      },
      tuning: { ...this.demand.tuning },
      pending: { surgeIn: this.surges.reduce((n, sg) => n + sg.left, 0), heavyTrains: this.trains.heavyArrivals },
    };
  }

  agentById(id: number): Agent | undefined {
    return this.byId.get(id);
  }

  exitOf(a: Agent): StationExit {
    return exitById(a.exitId);
  }
}
