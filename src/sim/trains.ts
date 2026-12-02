import { DOORS, STOPPING_TRACKS, TRACKS, TRAIN, TRAIN_STOP_CENTER_X, type Track } from '../world/layout';
import type { Demand } from './demand';
import type { Rng } from './rng';
import { MOTION, approachDistance, approachSpeed, departDistance, departSpeed } from './trainMotion';
import type { ScheduledTrain } from './timetable';
import { TrainState, type TrainLogEntry } from './protocol';

export const DOOR_OPEN_TIME = 3.0;
/** Dwell bounds with doors open (seconds); the planned dwell comes from the timetable. */
export const MIN_DWELL = 45;
/** Extra time a train may wait for passengers still boarding after its planned dwell. */
const DWELL_GRACE = 45;
const CHIME = 3.0;

/**
 * Relative popularity of the 12 cars (car 1 at index 0). Cars 1–3 are
 * non-reserved and busier; car 6 is the business car.
 */
export const CAR_WEIGHTS = [1.35, 1.35, 1.3, 1, 1, 0.45, 1, 1, 1, 1, 0.95, 0.9];

let trainKey = 1;

export class Train {
  readonly key = trainKey++;
  readonly track: Track;
  state = TrainState.Approach;
  x: number;
  speed = 0;
  doorOpen = 0;
  readonly carLoad = new Array<number>(TRAIN.cars).fill(0);
  readonly alightLeft = new Array<number>(DOORS.length).fill(0);
  readonly alightNext = new Array<number>(DOORS.length).fill(0);
  readonly doorBusyUntil = new Array<number>(DOORS.length).fill(0);
  boardingInProgress = 0;
  alighted = 0;
  boarded = 0;
  arrivalLoad = 0;
  dwellStart = 0;
  closingStart = 0;
  departT = Infinity;

  constructor(
    readonly sched: ScheduledTrain,
    readonly stopT: number,
  ) {
    this.track = TRACKS[sched.track];
    this.x = TRAIN_STOP_CENTER_X;
  }

  get dir() {
    return this.track.dir;
  }

  get load() {
    return this.carLoad.reduce((s, v) => s + v, 0);
  }

  get capacity() {
    return TRAIN.cars * TRAIN.capacityPerCar;
  }

  carFull(car: number) {
    return this.carLoad[car] >= TRAIN.hardCapPerCar;
  }

  get stopped() {
    return this.state === TrainState.Opening || this.state === TrainState.Dwell || this.state === TrainState.Closing;
  }
}

/** Hooks the train system needs from the simulation. */
export interface TrainHooks {
  /** Spawns one alighting passenger at the door; returns false if no slot is free. */
  spawnAlighter(train: Train, door: number): boolean;
  /** Starts boarding the next ready passenger; returns true if someone boarded. */
  boardNext(train: Train, door: number): boolean;
  /** Passengers for this train ready at the door / still queueing for it. */
  readyCount(train: Train, door: number): number;
  pendingCount(train: Train, door: number): number;
  /** The train has closed its doors and starts moving. */
  onDepart(train: Train): void;
  onDeparted(entry: TrainLogEntry): void;
}

export class TrainSystem {
  readonly trains: Train[] = [];
  private readonly nextIdx: number[] = TRACKS.map(() => 0);
  private perTrack: ScheduledTrain[][];
  /** Trains still to arrive packed ("mass arrival" event). */
  heavyArrivals = 0;
  private readonly lastTrain: (Train | null)[] = TRACKS.map(() => null);
  private readonly live = new Map<ScheduledTrain, Train>();
  /** Scheduled trains that have already left the station. */
  private readonly gone = new Set<ScheduledTrain>();

  constructor(
    timetable: ScheduledTrain[],
    private readonly demand: Demand,
    private readonly rng: Rng,
    startT: number,
  ) {
    this.perTrack = TRACKS.map((t) => timetable.filter((s) => s.track === t.id));
    // Skip trains that would already have left before the simulation starts.
    this.perTrack.forEach((list, i) => {
      let k = 0;
      while (k < list.length && list[k].expected - MOTION.leadTime < startT) {
        this.gone.add(list[k]);
        k++;
      }
      this.nextIdx[i] = k;
    });
  }

  /**
   * Replaces every not-yet-visible train arriving after `cutoff` with the
   * given ones (live timetable change). Returns the removed trains.
   */
  retime(cutoff: number, fresh: ScheduledTrain[]): Set<ScheduledTrain> {
    const removed = new Set<ScheduledTrain>();
    this.perTrack = this.perTrack.map((list, track) => {
      const k = this.nextIdx[track];
      const keep: ScheduledTrain[] = [];
      for (let i = k; i < list.length; i++) {
        if (list[i].expected <= cutoff) keep.push(list[i]);
        else removed.add(list[i]);
      }
      const add = fresh.filter((f) => f.track === track && f.expected > cutoff);
      const next = [...keep, ...add].sort((a, b) => a.expected - b.expected);
      this.nextIdx[track] = 0;
      return next;
    });
    return removed;
  }

  /** Upcoming scheduled (not yet visible) trains on a track. */
  upcoming(track: number, count: number): ScheduledTrain[] {
    const list = this.perTrack[track];
    return list.slice(this.nextIdx[track], this.nextIdx[track] + count);
  }

  /** Train due next at a track: the one standing / approaching, else the next scheduled. */
  nextOnTrack(track: number): ScheduledTrain | null {
    for (const tr of this.trains) if (tr.track.id === track && tr.state !== TrainState.Departing) return tr.sched;
    return this.perTrack[track][this.nextIdx[track]] ?? null;
  }

  liveOf(sched: ScheduledTrain): Train | undefined {
    return this.live.get(sched);
  }

  hasLeft(sched: ScheduledTrain): boolean {
    return this.gone.has(sched);
  }

  /**
   * Seconds until the train stops at the platform: 0 while standing,
   * negative once it has left.
   */
  etaOf(sched: ScheduledTrain, t: number): number {
    if (this.gone.has(sched)) return -1;
    const tr = this.live.get(sched);
    if (!tr) return Math.max(sched.expected - t, 0);
    if (tr.state === TrainState.Approach) return tr.stopT - t;
    return tr.state === TrainState.Departing ? -1 : 0;
  }

  private arrive(train: Train, t: number) {
    const dir = train.dir;
    const headway = this.demand.headway(t);
    const cap = train.capacity;
    const heavy = this.heavyArrivals > 0;
    if (heavy) this.heavyArrivals--;
    const lf = heavy ? this.rng.range(0.88, 0.98) : Math.min(0.98, this.demand.loadFactor(dir, t) * this.rng.range(0.85, 1.15));
    // A starting service arrives empty from the depot.
    const through = train.sched.originates ? 0 : Math.round(cap * lf);
    // A connecting pair shares the passengers of 1.5 headways.
    const share = train.sched.connects ? 0.75 : 1;
    const meanAlight = this.demand.exitRate(t) * this.demand.alightShare(dir, t) * headway * share;
    const alight = train.sched.originates ? 0 : heavy ? Math.round(through * this.rng.range(0.55, 0.75)) : Math.min(through, this.rng.poisson(meanAlight));

    // Distribute alighting passengers over cars (multinomial).
    for (let i = 0; i < alight; i++) train.alightLeft[this.rng.weightedIndex(CAR_WEIGHTS)]++;
    const rest = through - alight;
    const wsum = CAR_WEIGHTS.reduce((s, w) => s + w, 0);
    for (let c = 0; c < TRAIN.cars; c++) {
      const base = Math.round(((rest * CAR_WEIGHTS[c]) / wsum) * this.rng.range(0.8, 1.2));
      train.carLoad[c] = Math.min(TRAIN.hardCapPerCar, train.alightLeft[c] + base);
    }
    train.arrivalLoad = train.load;
    for (let i = 0; i < DOORS.length; i++) train.alightNext[i] = t + DOOR_OPEN_TIME + this.rng.range(0, 1.2);
  }

  update(t: number, hooks: TrainHooks) {
    // Activate trains that are about to appear on the viaduct.
    for (const track of STOPPING_TRACKS) {
      const list = this.perTrack[track.id];
      const k = this.nextIdx[track.id];
      if (k >= list.length) continue;
      const sched = list[k];
      if (t < sched.expected - MOTION.leadTime) continue;
      const prev = this.lastTrain[track.id];
      if (prev && (prev.state !== TrainState.Departing || t - prev.departT < 10)) continue;
      const stopT = Math.max(sched.expected, t + MOTION.leadTime);
      const train = new Train(sched, stopT);
      train.x = TRAIN_STOP_CENTER_X - track.dir * approachDistance(stopT - t);
      this.trains.push(train);
      this.live.set(sched, train);
      this.lastTrain[track.id] = train;
      this.nextIdx[track.id] = k + 1;
    }

    for (let i = this.trains.length - 1; i >= 0; i--) {
      const train = this.trains[i];
      const dir = train.dir;
      switch (train.state) {
        case TrainState.Approach: {
          const tt = train.stopT - t;
          train.x = TRAIN_STOP_CENTER_X - dir * approachDistance(tt);
          train.speed = approachSpeed(tt);
          if (tt <= 0) {
            train.x = TRAIN_STOP_CENTER_X;
            train.speed = 0;
            train.state = TrainState.Opening;
            this.arrive(train, t);
          }
          break;
        }
        case TrainState.Opening: {
          train.doorOpen = Math.min(1, (t - train.stopT) / DOOR_OPEN_TIME);
          if (train.doorOpen >= 1) {
            train.state = TrainState.Dwell;
            train.dwellStart = t;
          }
          break;
        }
        case TrainState.Dwell: {
          let allDone = true;
          for (const door of DOORS) {
            const d = door.index;
            if (train.alightLeft[d] > 0) {
              allDone = false;
              if (t >= train.alightNext[d] && hooks.spawnAlighter(train, d)) {
                train.alightLeft[d]--;
                train.carLoad[door.car] = Math.max(0, train.carLoad[door.car] - 1);
                train.alighted++;
                // People with luggage step off one by one.
                train.alightNext[d] = t + this.rng.range(0.9, 1.5);
              }
              continue;
            }
            const canBoard = t >= train.alightNext[d] + 0.8 && !train.carFull(door.car);
            if (!canBoard) continue;
            if (t >= train.doorBusyUntil[d] && hooks.boardNext(train, d)) {
              train.carLoad[door.car]++;
              train.boarded++;
              train.doorBusyUntil[d] = t + this.rng.range(1.0, 1.6);
            }
            if (hooks.readyCount(train, d) > 0) allDone = false;
            // Wait a little for passengers still lining up at this door.
            else if (hooks.pendingCount(train, d) > 0 && t - train.dwellStart < train.sched.dwell + DWELL_GRACE * 0.7) allDone = false;
          }
          const elapsed = t - train.dwellStart;
          const planned = Math.max(MIN_DWELL, train.sched.dwell);
          if (elapsed >= planned + DWELL_GRACE || (elapsed >= planned && allDone)) {
            train.state = TrainState.Closing;
            train.closingStart = t;
          }
          break;
        }
        case TrainState.Closing: {
          const c = t - train.closingStart - CHIME;
          train.doorOpen = c <= 0 ? 1 : Math.max(0, 1 - c / DOOR_OPEN_TIME);
          if (train.doorOpen <= 0 && train.boardingInProgress === 0 && c > DOOR_OPEN_TIME + 1.5) {
            train.state = TrainState.Departing;
            train.departT = t;
            this.gone.add(train.sched);
            hooks.onDepart(train);
          }
          break;
        }
        case TrainState.Departing: {
          const ts = t - train.departT;
          train.x = TRAIN_STOP_CENTER_X + dir * departDistance(ts);
          train.speed = departSpeed(ts);
          if (ts >= MOTION.tailTime) {
            hooks.onDeparted({
              number: train.sched.number,
              dir,
              track: train.track.id,
              arrival: train.stopT,
              departure: train.departT,
              alighted: train.alighted,
              boarded: train.boarded,
              departLoad: train.load,
              capacity: train.capacity,
            });
            this.live.delete(train.sched);
            this.trains.splice(i, 1);
          }
          break;
        }
      }
    }
  }

  stoppedAt(track: number): Train | null {
    return this.trains.find((tr) => tr.track.id === track && tr.stopped) ?? null;
  }
}
