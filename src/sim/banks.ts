import {
  BANKS,
  ESC_FLAT,
  LEVEL_Y,
  bankBottomApproach,
  bankBottomExit,
  bankPoint,
  bankTopApproach,
  bankTopExit,
  type Bank,
  type BankItem,
  type P3,
  type TravelDir,
} from '../world/layout';
import { Phase, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import { Anim } from './protocol';
import type { QueueLine } from './queueLine';

/** Belt speed of escalators along the incline (m/s). */
export const ESCALATOR_SPEED = 0.62;
const APPROACH = 1.3;
/** Spacing of people standing in line for a lane. */
const LINE_SPACING = 0.62;
const LINE_SLOTS = 56;
/** People join a line once they are this close to its end. */
const JOIN_DIST = 2.2;
/** The head of the line steps on when standing this close to the first spot. */
const HEAD_READY = 0.9;
const HEAD_LOOSE = 2.6;
const HEAD_LOOSE_S = 2.5;

interface Rider {
  a: Agent;
  pts: P3[];
  cum: number[];
  total: number;
  /** Path length of the lead-in segment before the lane starts. */
  lead: number;
  /** Progress along `pts`. */
  q: number;
  speeds: number[];
  anims: Anim[];
}

export interface Lane {
  id: string;
  bank: Bank;
  item: BankItem;
  kind: BankItem['kind'];
  /** Perpendicular offset from the bank centerline. */
  offset: number;
  /** Fixed travel direction, or null for a flexible stair lane. */
  fixedDir: TravelDir | null;
  dirNow: TravelDir | null;
  /** Escalator lane reserved for people walking up/down the escalator. */
  walkLane: boolean;
  gap: number;
  riders: Rider[];
}

/**
 * One line of people for an escalator or a stair in one direction. People
 * queue in single file and split over the lanes when they reach the front.
 */
export interface Feed {
  id: string;
  bank: Bank;
  item: BankItem;
  dir: TravelDir;
  lanes: Lane[];
  /** Perpendicular offset of the line from the bank centerline. */
  offset: number;
  /** Single-file line, in order of arrival. */
  waiting: Agent[];
  /** People walking to the end of the line, in the order they will join. */
  incoming: Agent[];
  /** Next time the people on their way are put in order of arrival. */
  sortAt: number;
  line: QueueLine | null;
}

/** Links a passenger to the line they picked. */
export class BankRef {
  queued = false;
  headSince = -1;
  constructor(
    readonly feed: Feed,
    readonly dir: TravelDir,
  ) {}
}

/** Path of a lane from its start to its end in the given travel direction. */
const lanePath = (lane: Lane, dir: TravelDir): P3[] => {
  const b = lane.bank;
  const yl = LEVEL_Y[b.lower];
  const yu = LEVEL_Y[b.upper];
  const flat = lane.kind === 'escalator' ? ESC_FLAT : 0.25;
  const up = [
    bankPoint(b, b.bottomS - b.sign * flat, lane.offset, yl),
    bankPoint(b, b.bottomS, lane.offset, yl),
    bankPoint(b, b.topS, lane.offset, yu),
    bankPoint(b, b.topS + b.sign * flat, lane.offset, yu),
  ];
  return dir === 'up' ? up : up.reverse();
};

/** Point where people stand waiting to enter the lane. */
const feedHead = (feed: Feed): P3 =>
  feed.dir === 'up' ? bankBottomApproach(feed.bank, feed.offset) : bankTopApproach(feed.bank, feed.offset);

const laneExitPoint = (lane: Lane, dir: TravelDir): P3 => {
  const b = lane.bank;
  return dir === 'up' ? bankTopExit(b, lane.offset) : bankBottomExit(b, lane.offset);
};

const laneProgress = (r: Rider) => r.q - r.lead;

export class BankSystem {
  readonly lanes: Lane[] = [];
  readonly feeds: Feed[] = [];
  private readonly byBank = new Map<string, Lane[]>();
  private readonly feedsByBank = new Map<string, Feed[]>();

  constructor() {
    for (const bank of BANKS) {
      const list: Lane[] = [];
      bank.items.forEach((item, ii) => {
        if (item.kind === 'stair') {
          // Keep right: the up lane is on the right-hand side when climbing.
          // Right-hand side for travel along +x is +z; along +z it is -x.
          const upRight = bank.axis === 'x' ? bank.sign : -bank.sign;
          const subs: { off: number; dir: TravelDir | null }[] =
            item.width >= 2.2
              ? [
                  { off: upRight * 0.62, dir: 'up' },
                  { off: 0, dir: null },
                  { off: -upRight * 0.62, dir: 'down' },
                ]
              : [
                  { off: upRight * 0.36, dir: 'up' },
                  { off: -upRight * 0.36, dir: 'down' },
                ];
          subs.forEach((s, si) =>
            list.push({
              id: `${bank.id}-${ii}-${si}`,
              bank,
              item,
              kind: 'stair',
              offset: item.offset + s.off,
              fixedDir: s.dir,
              dirNow: s.dir,
              walkLane: false,
              gap: 0.85,
              riders: [],
            }),
          );
        } else {
          const dir = item.dir as TravelDir;
          // Stand on the right, walk on the left (relative to travel direction).
          const travelSign = dir === 'up' ? bank.sign : -bank.sign;
          // Right-hand side for travel along +x is +z; along +z it is -x.
          const rightSign = bank.axis === 'x' ? travelSign : -travelSign;
          for (const walkLane of [false, true]) {
            list.push({
              id: `${bank.id}-${ii}-${walkLane ? 'w' : 's'}`,
              bank,
              item,
              kind: 'escalator',
              offset: item.offset + (walkLane ? -1 : 1) * rightSign * 0.26,
              fixedDir: dir,
              dirNow: dir,
              walkLane,
              gap: walkLane ? 1.2 : 0.8,
              riders: [],
            });
          }
        }
      });
      this.byBank.set(bank.id, list);
      this.lanes.push(...list);

      const feeds: Feed[] = [];
      bank.items.forEach((item, ii) => {
        for (const dir of ['up', 'down'] as const) {
          const lanes = list.filter((l) => l.item === item && (!l.fixedDir || l.fixedDir === dir));
          const fixed = lanes.filter((l) => l.fixedDir === dir);
          if (fixed.length === 0) continue;
          // The line forms in front of the lanes reserved for its direction.
          const offset = fixed.reduce((sum, l) => sum + l.offset, 0) / fixed.length;
          feeds.push({ id: `${bank.id}-${ii}-${dir}`, bank, item, dir, lanes, offset, waiting: [], incoming: [], sortAt: 0, line: null });
        }
      });
      this.feedsByBank.set(bank.id, feeds);
      this.feeds.push(...feeds);
    }
  }

  feedsOf(bankId: string, dir: TravelDir): Feed[] {
    return (this.feedsByBank.get(bankId) ?? []).filter((f) => f.dir === dir);
  }

  lanesOf(bankId: string): Lane[] {
    return this.byBank.get(bankId) ?? [];
  }

  /** Gathering point in front of the bank for the given direction. */
  approach(bankId: string, dir: TravelDir): P3 {
    const lanes = this.lanesOf(bankId);
    const b = lanes[0].bank;
    return dir === 'up' ? bankBottomApproach(b, 0) : bankTopApproach(b, 0);
  }

  private line(ctx: SimContext, feed: Feed): QueueLine {
    if (!feed.line) {
      const b = feed.bank;
      // The line runs straight back from the landing, away from the bank.
      const away = feed.dir === 'up' ? -b.sign : b.sign;
      feed.line = ctx.queues.build({
        head: feedHead(feed),
        spacing: LINE_SPACING,
        segments: [{ dir: b.axis === 'x' ? { x: away, z: 0 } : { x: 0, z: away }, max: LINE_SLOTS }],
        autoTurns: 2,
        maxTotal: LINE_SLOTS,
      });
    }
    return feed.line;
  }

  /** Lays out every line up front so that other lines avoid them. */
  layout(ctx: SimContext) {
    for (const feed of this.feeds) this.line(ctx, feed);
  }

  /** End of the line: the spot a newcomer would take. */
  private tail(ctx: SimContext, feed: Feed): P3 {
    const l = this.line(ctx, feed);
    return l.slots[Math.min(feed.waiting.length, l.slots.length - 1)];
  }

  /** Seconds until someone joining the line now would step onto a lane. */
  private cost(ctx: SimContext, a: Agent, feed: Feed): number {
    let rate = 0;
    for (const l of feed.lanes) rate += ((l.kind === 'escalator' ? ESCALATOR_SPEED : 0.6) / l.gap) * (l.fixedDir ? 1 : 0.5);
    const backlog = feed.waiting.length + feed.incoming.length;
    let cost = backlog / rate + dist2(a.pos, this.tail(ctx, feed)) / a.walkSpeed;
    if (feed.item.kind === 'escalator') cost -= feed.dir === 'up' ? 9 : 4;
    return cost;
  }

  /**
   * Called while a passenger walks towards a bank: picks a line once the
   * lines are in sight, then joins the end of it.
   * Returns true once the passenger stands in a line.
   */
  steer(ctx: SimContext, a: Agent, bankId: string, dir: TravelDir): boolean {
    let ref = a.ref instanceof BankRef ? a.ref : null;
    if (!ref) {
      const feeds = this.feedsOf(bankId, dir);
      const near = dist2(a.pos, this.approach(bankId, dir)) < 10 || feeds.some((f) => dist2(a.pos, this.tail(ctx, f)) < 5);
      if (!near) return false;
      let best = feeds[0];
      let bestCost = Infinity;
      for (const f of feeds) {
        const cost = this.cost(ctx, a, f) + ctx.rng.range(0, 4);
        if (cost < bestCost) {
          bestCost = cost;
          best = f;
        }
      }
      best.incoming.push(a);
      ref = new BankRef(best, dir);
      a.ref = ref;
      a.via = [];
    }
    const feed = ref.feed;
    const line = this.line(ctx, feed);
    const queued = feed.waiting.length;
    const next = ctx.queues.spot(line, queued);
    if (ctx.t >= feed.sortAt) {
      // Whoever is closest to the back of the line takes the next place.
      feed.sortAt = ctx.t + 0.5;
      feed.incoming.sort((p, q) => dist2(p.pos, next) - dist2(q.pos, next));
    }
    const rank = Math.max(0, feed.incoming.indexOf(a));
    if (rank === 0 && dist2(a.pos, next) < JOIN_DIST) {
      feed.incoming.shift();
      feed.waiting.push(a);
      ref.queued = true;
      a.phase = Phase.Queue;
      const b = feed.bank;
      const fwd = dir === 'up' ? b.sign : -b.sign;
      a.faceYaw = b.axis === 'x' ? Math.atan2(fwd, 0) : Math.atan2(0, fwd);
      ctx.standAt(a, ctx.queues.spot(line, feed.waiting.length - 1));
      return true;
    }
    // Everyone on the way aims for their own place behind the line.
    const own = ctx.queues.spot(line, queued + rank);
    if (!a.target || dist2(a.target, own) > Math.max(0.4, dist2(a.pos, own) * 0.2)) ctx.walkTo(a, own);
    return false;
  }

  /** Removes an agent from any line (e.g. when despawned). */
  forget(a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof BankRef)) return;
    const list = ref.queued ? ref.feed.waiting : ref.feed.incoming;
    const i = list.indexOf(a);
    if (i >= 0) list.splice(i, 1);
  }

  private canAdmit(lane: Lane): boolean {
    for (const r of lane.riders) if (laneProgress(r) < lane.gap) return false;
    return true;
  }

  /** Lane the head of the line can step onto right now, if any. */
  private freeLane(feed: Feed, a: Agent): Lane | null {
    // With a long line both sides of an escalator fill up with standing riders.
    const busy = feed.waiting.length > 6;
    let best: Lane | null = null;
    let bestScore = -Infinity;
    for (const l of feed.lanes) {
      if (!l.fixedDir && l.dirNow !== null && l.dirNow !== feed.dir) continue;
      if (!this.canAdmit(l)) continue;
      let score = l.fixedDir ? 1 : 0;
      if (l.kind === 'escalator') {
        if (l.walkLane && !a.walker && !busy) continue;
        if (l.walkLane === a.walker) score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        best = l;
      }
    }
    return best;
  }

  private admit(ctx: SimContext, feed: Feed, lane: Lane, a: Agent) {
    const dir = feed.dir;
    feed.waiting.splice(feed.waiting.indexOf(a), 1);
    // Everyone behind moves up one place.
    const line = this.line(ctx, feed);
    feed.waiting.forEach((w, k) => {
      if (w.crowd) ctx.standAt(w, ctx.queues.spot(line, k));
    });
    if (!lane.fixedDir) lane.dirNow = dir;
    ctx.leaveCrowd(a);
    a.phase = Phase.Ride;

    const path = lanePath(lane, dir);
    const exit = laneExitPoint(lane, dir);
    const pts: P3[] = [{ ...a.pos }, ...path, exit];
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      cum.push(cum[i - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
    }
    const climb = dir === 'up' ? Anim.StairUp : Anim.StairDown;
    let speeds: number[];
    let anims: Anim[];
    if (lane.kind === 'escalator') {
      const walking = lane.walkLane && a.walker;
      const belt = ESCALATOR_SPEED + (walking ? 0.55 * a.walkSpeed : 0);
      const ride = walking ? climb : Anim.Ride;
      speeds = [a.walkSpeed * 0.9, belt, belt, belt, a.walkSpeed];
      anims = [Anim.Walk, walking ? Anim.Walk : Anim.Ride, ride, walking ? Anim.Walk : Anim.Ride, Anim.Walk];
    } else {
      const stair = a.walkSpeed * (dir === 'up' ? 0.46 : 0.56);
      speeds = [a.walkSpeed * 0.9, a.walkSpeed * 0.8, stair, a.walkSpeed * 0.8, a.walkSpeed];
      anims = [Anim.Walk, Anim.Walk, climb, Anim.Walk, Anim.Walk];
    }
    lane.riders.push({ a, pts, cum, total: cum[cum.length - 1], lead: cum[1], q: 0, speeds, anims });
  }

  update(ctx: SimContext, dt: number) {
    // Admission: the head of each line steps on when a lane has room.
    for (const feed of this.feeds) {
      for (let n = 0; n < feed.lanes.length && feed.waiting.length > 0; n++) {
        const head = feed.waiting[0];
        const ref = head.ref as BankRef;
        const d = dist2(head.pos, this.line(ctx, feed).slots[0]);
        let ready = d < HEAD_READY;
        if (!ready && d < HEAD_LOOSE) {
          // The crowd may keep them off the exact spot: let them go after a moment.
          if (ref.headSince < 0) ref.headSince = ctx.t;
          ready = ctx.t - ref.headSince > HEAD_LOOSE_S;
        } else if (!ready) ref.headSince = -1;
        if (!ready || !head.crowd) break;
        const lane = this.freeLane(feed, head);
        if (!lane) break;
        this.admit(ctx, feed, lane, head);
      }
    }

    for (const lane of this.lanes) {
      if (lane.riders.length === 0) {
        if (!lane.fixedDir) lane.dirNow = null;
        continue;
      }

      // Move riders front to back, keeping the minimum gap.
      lane.riders.sort((p, q) => laneProgress(q) - laneProgress(p));
      let leader: Rider | null = null;
      const finished: Rider[] = [];
      for (const r of lane.riders) {
        let seg = 0;
        while (seg < r.cum.length - 2 && r.q >= r.cum[seg + 1]) seg++;
        let q = r.q + r.speeds[seg] * dt;
        if (leader) {
          const limit = laneProgress(leader) - lane.gap + r.lead;
          if (q > limit) q = Math.max(r.q, limit);
        }
        const moved = q - r.q;
        r.q = Math.min(q, r.total);
        while (seg < r.cum.length - 2 && r.q >= r.cum[seg + 1]) seg++;
        const p0 = r.pts[seg];
        const p1 = r.pts[seg + 1];
        const len = r.cum[seg + 1] - r.cum[seg];
        const f = len > 1e-6 ? (r.q - r.cum[seg]) / len : 1;
        r.a.pos.x = p0.x + (p1.x - p0.x) * f;
        r.a.pos.y = p0.y + (p1.y - p0.y) * f;
        r.a.pos.z = p0.z + (p1.z - p0.z) * f;
        const hx = p1.x - p0.x;
        const hz = p1.z - p0.z;
        if (Math.abs(hx) + Math.abs(hz) > 1e-4) r.a.yaw = Math.atan2(hx, hz);
        const anim = r.anims[seg];
        r.a.anim = moved > 1e-4 || anim === Anim.Ride ? anim : Anim.Idle;
        r.a.speed = moved / dt;
        // Standing riders do not cycle their legs.
        if (anim !== Anim.Ride) r.a.animPhase += moved / r.a.stride;
        if (r.q >= r.total - 1e-6) finished.push(r);
        leader = r;
      }
      for (const r of finished) {
        lane.riders.splice(lane.riders.indexOf(r), 1);
        r.a.ref = null;
        ctx.completeLeg(r.a);
      }
    }
  }

  /** Number of agents currently riding any lane. */
  ridingCount(): number {
    let n = 0;
    for (const l of this.lanes) n += l.riders.length;
    return n;
  }
}

export const APPROACH_RADIUS = APPROACH;
