import {
  DOORS,
  DOOR_QUEUE,
  LEVEL_Y,
  Level,
  TRACKS,
  doorQueueSlot,
  doorSlotCount,
  doorThreshold,
  edgeLaneZ,
  edgeZ,
  type P3,
} from '../world/layout';
import { Phase, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import type { ScheduledTrain } from './timetable';

/** Extra places per line once it bends along the platform. */
const BEND_SLOTS = 10;

export class DoorQueue {
  readonly lines: [Agent[], Agent[]] = [[], []];
  /** Standing spots of the two lines, front first. */
  readonly paths: [P3[], P3[]];
  nextLine: 0 | 1 = 0;
  constructor(
    readonly track: number,
    readonly door: number,
  ) {
    const straight = (line: 0 | 1) =>
      Array.from({ length: doorSlotCount(TRACKS[track], DOORS[door], line) }, (_, k) => doorQueueSlot(TRACKS[track], DOORS[door], line, k));
    this.paths = [straight(0), straight(1)];
  }

  /**
   * Long lines bend along the platform behind the marked spots (the two
   * lines of a door turn away from each other), like real boarding queues.
   */
  layout(ctx: SimContext) {
    const t = TRACKS[this.track];
    for (const line of [0, 1] as const) {
      const n = this.paths[line].length;
      if (n === 0) continue;
      const built = ctx.queues.build({
        head: this.paths[line][0],
        spacing: DOOR_QUEUE.spacing,
        segments: [
          { dir: { x: 0, z: -t.side }, max: n },
          { dir: { x: line === 0 ? -1 : 1, z: 0 }, max: BEND_SLOTS },
        ],
        maxTotal: n + BEND_SLOTS,
      });
      // Keep the marked spots exactly on the floor lines; append the bend.
      if (built.slots.length > n) this.paths[line] = [...this.paths[line], ...built.slots.slice(n)];
    }
  }

  get size() {
    return this.lines[0].length + this.lines[1].length;
  }
}

class PlatformRef {
  dq: DoorQueue | null = null;
  nextTry = 0;
  /** Overflow passenger heading straight for the door of the standing train. */
  rush = false;
  constructor(
    public track: number,
    readonly door: number,
  ) {}
}

const HEAD_READY_DIST = 3.2;

/**
 * Waypoints that keep longer walks on the platform inside the free lane
 * along the edge, instead of cutting through the queue lines.
 */
export const platformLaneVia = (from: P3, toX: number, track: number): P3[] => {
  const t = TRACKS[track];
  if (!t.stops || Math.abs(toX - from.x) < 6) return [];
  const s = Math.sign(toX - from.x);
  const z = edgeLaneZ(t);
  return [
    { x: from.x + s * 2, y: from.y, z },
    { x: toX - s * 1.5, y: from.y, z },
  ];
};

/**
 * Passengers waiting on the island platforms. Each car door has two marked
 * queue lines; passengers for a later train (or when the lines are full) wait
 * loosely nearby and move into a line once their train is next on the track.
 */
export class PlatformSystem {
  readonly doors: DoorQueue[][] = TRACKS.map((t) => (t.stops ? DOORS.map((d) => new DoorQueue(t.id, d.index)) : []));
  readonly overflow: Agent[][] = TRACKS.map(() => []);

  constructor(
    /** The train currently due (or standing) at a track. */
    private readonly nextOnTrack: (track: number) => ScheduledTrain | null,
    /** The train standing with open doors at a track, if any. */
    private readonly boardingAt: (track: number) => ScheduledTrain | null,
  ) {}

  private faceTrack(a: Agent, track: number) {
    a.faceYaw = Math.atan2(0, TRACKS[track].side);
  }

  private isDue(a: Agent, track: number) {
    return a.train !== null && this.nextOnTrack(track) === a.train;
  }

  private tryLine(ctx: SimContext, a: Agent, ref: PlatformRef, maxDist: number): boolean {
    const track = ref.track;
    const px = DOORS[ref.door].x;
    const order = DOORS.map((d) => d.index).sort((i, j) => Math.abs(DOORS[i].x - px) - Math.abs(DOORS[j].x - px));
    for (const di of order) {
      if (Math.abs(DOORS[di].x - px) > maxDist) break;
      const dq = this.doors[track][di];
      const free0 = dq.paths[0].length - dq.lines[0].length;
      const free1 = dq.paths[1].length - dq.lines[1].length;
      if (free0 <= 0 && free1 <= 0) continue;
      const line: 0 | 1 = free0 > free1 ? 0 : free1 > free0 ? 1 : ctx.rng.chance(0.5) ? 0 : 1;
      dq.lines[line].push(a);
      ref.dq = dq;
      a.phase = Phase.Queue;
      this.faceTrack(a, track);
      const slot = dq.paths[line][dq.lines[line].length - 1];
      ctx.walkVia(a, platformLaneVia(a.pos, slot.x, track), slot);
      return true;
    }
    return false;
  }

  private overflowSpot(ctx: SimContext, track: number, door: number): P3 {
    const t = TRACKS[track];
    const d = DOORS[door];
    const edge = edgeZ(t);
    const centre = {
      x: d.x + ctx.rng.pick([-1, 1]) * ctx.rng.range(3, 9),
      y: LEVEL_Y[Level.Platform],
      z: edge - t.side * ctx.rng.range(2.4, 4.6),
    };
    return ctx.nav.randomAround(centre, 1.2, ctx.rng);
  }

  join(ctx: SimContext, a: Agent, door: number) {
    const track = a.train?.track ?? a.track;
    const ref = new PlatformRef(track, door);
    a.ref = ref;
    if (this.isDue(a, track) && this.tryLine(ctx, a, ref, 30)) return;
    this.overflow[track].push(a);
    ref.nextTry = ctx.t + 2;
    a.phase = Phase.Queue;
    this.faceTrack(a, track);
    const spot = this.overflowSpot(ctx, track, door);
    ctx.walkVia(a, platformLaneVia(a.pos, spot.x, track), spot);
  }

  forget(a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof PlatformRef)) return;
    if (ref.dq) {
      for (const line of ref.dq.lines) {
        const i = line.indexOf(a);
        if (i >= 0) line.splice(i, 1);
      }
      ref.dq = null;
    } else {
      const list = this.overflow[ref.track];
      const i = list.indexOf(a);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /** A loosely waiting (overflow) passenger blocked by the crowd stays put. */
  settle(ctx: SimContext, a: Agent): boolean {
    const ref = a.ref;
    if (!(ref instanceof PlatformRef) || ref.dq !== null || ref.rush || !a.crowd || a.via.length > 0) return false;
    ctx.walkTo(a, a.pos);
    return true;
  }

  /** Moves a waiting passenger to another train (after missing one). */
  reassign(ctx: SimContext, a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof PlatformRef)) return;
    const door = ref.door;
    const dq = ref.dq;
    const line = dq ? (dq.lines[0].includes(a) ? 0 : 1) : null;
    this.forget(a);
    if (dq && line !== null) this.shift(ctx, dq, line);
    this.join(ctx, a, door);
  }

  private shift(ctx: SimContext, dq: DoorQueue, line: 0 | 1) {
    dq.lines[line].forEach((ag, k) => {
      if (ag.crowd) ctx.standAt(ag, dq.paths[line][k]);
    });
  }

  /** Lays out the door lines (after the escalator lines, which they avoid). */
  layout(ctx: SimContext) {
    for (const list of this.doors) for (const dq of list) dq.layout(ctx);
  }

  private headReady(head: Agent | undefined, sched: ScheduledTrain, track: number, door: number) {
    return !!head && !!head.crowd && head.train === sched && dist2(head.pos, doorThreshold(TRACKS[track], DOORS[door])) < HEAD_READY_DIST;
  }

  private rusherReady(a: Agent, sched: ScheduledTrain, door: number) {
    const ref = a.ref as PlatformRef;
    return ref.rush && ref.door === door && a.train === sched && !!a.crowd && dist2(a.pos, doorThreshold(TRACKS[sched.track], DOORS[door])) < 2.2;
  }

  /** Number of passengers ready to board `sched` at a door right now. */
  readyCount(sched: ScheduledTrain, door: number): number {
    const dq = this.doors[sched.track][door];
    let n = 0;
    for (const line of dq.lines) if (this.headReady(line[0], sched, sched.track, door)) n++;
    for (const a of this.overflow[sched.track]) if (this.rusherReady(a, sched, door)) n++;
    return n;
  }

  /** Whether anyone still queues (or walks towards the door) for this train. */
  pendingCount(sched: ScheduledTrain, door: number): number {
    const dq = this.doors[sched.track][door];
    let n = 0;
    for (const line of dq.lines) for (const a of line) if (a.train === sched) n++;
    for (const a of this.overflow[sched.track]) if (a.train === sched && (a.ref as PlatformRef).door === door) n++;
    return n;
  }

  /** Takes the next passenger to board at a door (alternating lines). */
  takeHead(ctx: SimContext, sched: ScheduledTrain, door: number): Agent | null {
    const track = sched.track;
    const dq = this.doors[track][door];
    for (let attempt = 0; attempt < 2; attempt++) {
      const line = dq.nextLine;
      dq.nextLine = line === 0 ? 1 : 0;
      const head = dq.lines[line][0];
      if (this.headReady(head, sched, track, door)) {
        dq.lines[line].shift();
        this.shift(ctx, dq, line);
        head!.ref = null;
        return head!;
      }
    }
    // Lines empty or not ready: let a passenger who rushed to the door step in.
    const list = this.overflow[track];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!this.rusherReady(a, sched, door)) continue;
      list.splice(i, 1);
      a.ref = null;
      return a;
    }
    return null;
  }

  update(ctx: SimContext) {
    // Overflow passengers move into lines once their train is due and space frees up.
    for (let track = 0; track < this.overflow.length; track++) {
      const list = this.overflow[track];
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i];
        const ref = a.ref as PlatformRef;
        if (ctx.t < ref.nextTry || !a.crowd || ref.rush) continue;
        ref.nextTry = ctx.t + 1.5 + ctx.rng.range(0, 1);
        if (!this.isDue(a, track)) continue;
        list.splice(i, 1);
        if (this.tryLine(ctx, a, ref, 40)) continue;
        list.splice(i, 0, a);
        // The train is in: crowd around the door instead of waiting for a line slot.
        if (this.boardingAt(track) === a.train) {
          ref.rush = true;
          const th = doorThreshold(TRACKS[track], DOORS[ref.door]);
          const t = TRACKS[track];
          const spot = { x: th.x + ctx.rng.range(-1.4, 1.4), y: th.y, z: th.z - t.side * ctx.rng.range(0.9, 1.6) };
          ctx.walkVia(a, platformLaneVia(a.pos, spot.x, track), spot);
        }
      }
    }
  }

  waitingCount(track: number): number {
    let n = this.overflow[track].length;
    for (const dq of this.doors[track]) n += dq.size;
    return n;
  }
}

export const DOOR_SLOTS_MAX = DOOR_QUEUE.maxSlots;
