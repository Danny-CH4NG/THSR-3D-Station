import {
  GATES,
  GATE_APPROACH,
  GATE_CABINET,
  GATE_QUEUE_SPACING,
  LEVEL_Y,
  Level,
  gatePaidPoint,
  gateUnpaidPoint,
  type Gate,
  type GateArrayId,
  type P3,
} from '../world/layout';
import { Phase, Script, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import { Anim } from './protocol';
import type { QueueLine } from './queueLine';

type Dir = 'in' | 'out';

/** Longest marked single-file line behind a gate lane. */
const LINE_SLOTS = 44;
/**
 * A two-way (wide) lane has a line on both ends. Each line stands slightly to
 * the side of the lane axis, so people coming through pass beside it.
 */
const TWO_WAY_SHIFT = 0.36;

export class GateState {
  readonly queues: Record<Dir, Agent[]> = { in: [], out: [] };
  /** People walking towards the end of the line (not in it yet), in the order they will join. */
  readonly incoming: Record<Dir, Agent[]> = { in: [], out: [] };
  /** Next time the people on their way are put in order of arrival. */
  readonly sortAt: Record<Dir, number> = { in: 0, out: 0 };
  readonly lines: Partial<Record<Dir, QueueLine>> = {};
  busy: Agent | null = null;
  busyScript: Script | null = null;
  /** 0 closed .. 1 open (visual). */
  flap = 0;
  /** 0 idle, 1 accepted, 2 rejected. */
  indicator = 0;
  indicatorUntil = 0;
  errorUntil = 0;
  countIn = 0;
  countOut = 0;
  lastServed: Dir = 'out';

  constructor(readonly gate: Gate) {}

  accepts(dir: Dir) {
    return this.gate.mode === 'both' || this.gate.mode === dir;
  }
}

export class GateRef {
  /** Time the passenger became head of the queue (or -1). */
  headSince = -1;
  /** Standing in the line (false while still walking to its end). */
  queued = false;
  nextCheck = 0;
  switches = 0;
  constructor(
    public gate: GateState,
    readonly dir: Dir,
  ) {}
}

/** Average seconds a gate needs per passenger (used for lane choice). */
const SERVICE_S = 2.2;
/** Head of queue counts as ready within this distance of the front slot... */
const READY_D2 = 0.8;
/** ...or after standing this long near it (the crowd may keep them off the exact spot). */
const READY_LOOSE_D2 = 4.0;
const READY_LOOSE_S = 2.5;
/** People join the line once they are this close to its end. */
const JOIN_DIST = 2.2;

/** Sideways shift of a queue line / exit path at a two-way lane. */
const lateral = (g: Gate, dir: Dir): number => (g.mode === 'both' ? (dir === 'in' ? g.side : -g.side) * TWO_WAY_SHIFT : 0);

const headPoint = (g: Gate, dir: Dir): P3 => {
  const p = dir === 'in' ? gateUnpaidPoint(g) : gatePaidPoint(g);
  return { x: p.x, y: p.y, z: p.z + lateral(g, dir) };
};

export class GateSystem {
  readonly gates = GATES.map((g) => new GateState(g));
  private readonly approaching: Agent[] = [];

  private line(ctx: SimContext, gs: GateState, dir: Dir): QueueLine {
    let l = gs.lines[dir];
    if (!l) {
      const g = gs.gate;
      l = ctx.queues.build({
        head: headPoint(g, dir),
        spacing: GATE_QUEUE_SPACING,
        // Unpaid lines run back into the end hall, paid ones into the waiting hall.
        segments: [{ dir: { x: dir === 'in' ? g.side : -g.side, z: 0 }, max: LINE_SLOTS }],
      });
      gs.lines[dir] = l;
    }
    return l;
  }

  /** Lays out every line up front so that later lines (escalators, ...) avoid them. */
  layout(ctx: SimContext) {
    for (const gs of this.gates) for (const dir of ['in', 'out'] as const) if (gs.accepts(dir)) this.line(ctx, gs, dir);
  }

  private slot(ctx: SimContext, gs: GateState, dir: Dir, k: number): P3 {
    return ctx.queues.spot(this.line(ctx, gs, dir), k);
  }

  /** End of the line: the spot a newcomer would take. */
  private tail(ctx: SimContext, gs: GateState, dir: Dir): P3 {
    const l = this.line(ctx, gs, dir);
    return l.slots[Math.min(gs.queues[dir].length, l.slots.length - 1)];
  }

  /** Expected seconds until `a` gets through lane `gs` (walk + people ahead). */
  private cost(ctx: SimContext, a: Agent, gs: GateState, dir: Dir): number {
    const other = dir === 'in' ? 'out' : 'in';
    const ahead = gs.queues[dir].length + gs.incoming[dir].length + (gs.busy ? 1 : 0) + (gs.gate.mode === 'both' ? gs.queues[other].length : 0);
    return ahead * SERVICE_S + dist2(a.pos, this.tail(ctx, gs, dir)) / a.walkSpeed + (gs.gate.wide ? 3 : 0);
  }

  private pick(ctx: SimContext, a: Agent, array: GateArrayId, dir: Dir, noise: number): GateState {
    let best: GateState | null = null;
    let bestCost = Infinity;
    for (const gs of this.gates) {
      if (gs.gate.array !== array || !gs.accepts(dir)) continue;
      // People pick the quickest lane they can see, not simply the nearest one.
      const cost = this.cost(ctx, a, gs, dir) + (noise > 0 ? ctx.rng.range(0, noise) : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = gs;
      }
    }
    if (!best) throw new Error('No gate available');
    return best;
  }

  /** Selects a gate lane and walks to the end of its line. */
  join(ctx: SimContext, a: Agent, array: GateArrayId, dir: Dir) {
    const best = this.pick(ctx, a, array, dir, 2.5);
    this.head(ctx, a, new GateRef(best, dir));
  }

  private head(ctx: SimContext, a: Agent, ref: GateRef) {
    a.ref = ref;
    ref.queued = false;
    ref.headSince = -1;
    const coming = ref.gate.incoming[ref.dir];
    coming.push(a);
    a.phase = Phase.Walk;
    a.faceYaw = null;
    if (!this.approaching.includes(a)) this.approaching.push(a);
    // Everyone on the way aims for their own place behind the line.
    ctx.walkTo(a, this.slot(ctx, ref.gate, ref.dir, ref.gate.queues[ref.dir].length + coming.length - 1));
  }

  private dropIncoming(a: Agent, ref: GateRef) {
    const coming = ref.gate.incoming[ref.dir];
    const i = coming.indexOf(a);
    if (i >= 0) coming.splice(i, 1);
  }

  private enqueue(ctx: SimContext, a: Agent, ref: GateRef) {
    const gs = ref.gate;
    this.dropIncoming(a, ref);
    const q = gs.queues[ref.dir];
    q.push(a);
    ref.queued = true;
    a.phase = Phase.Queue;
    a.faceYaw = Math.atan2(ref.dir === 'in' ? -gs.gate.side : gs.gate.side, 0);
    ctx.standAt(a, this.slot(ctx, gs, ref.dir, q.length - 1));
  }

  forget(a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof GateRef)) return;
    if (ref.queued) {
      const q = ref.gate.queues[ref.dir];
      const i = q.indexOf(a);
      if (i >= 0) q.splice(i, 1);
    } else {
      this.dropIncoming(a, ref);
      const i = this.approaching.indexOf(a);
      if (i >= 0) this.approaching.splice(i, 1);
    }
  }

  private shift(ctx: SimContext, gs: GateState, dir: Dir) {
    gs.queues[dir].forEach((ag, k) => {
      if (ag.phase === Phase.Queue && ag.crowd) ctx.standAt(ag, this.slot(ctx, gs, dir, k));
    });
  }

  private start(ctx: SimContext, gs: GateState, dir: Dir) {
    const a = gs.queues[dir].shift()!;
    gs.lastServed = dir;
    this.shift(ctx, gs, dir);
    ctx.leaveCrowd(a);
    a.phase = Phase.Script;

    const g = gs.gate;
    const y = LEVEL_Y[Level.Concourse];
    // Direction of travel along x: "in" moves from unpaid to paid side.
    const travel = dir === 'in' ? -g.side : g.side;
    const mouth = GATE_CABINET.length / 2 + 0.1;
    const error = ctx.rng.chance(0.03);
    const tap = error ? ctx.rng.range(3, 5.5) : ctx.rng.range(0.35, 1.0);
    if (error) gs.errorUntil = ctx.t + tap;
    // Leave beside the line waiting on the far end of a two-way lane.
    const outZ = g.z - lateral(g, dir === 'in' ? 'out' : 'in') + (g.mode === 'both' ? 0 : ctx.rng.range(-0.12, 0.12));

    const script = new Script([
      { to: { x: g.x - travel * mouth, y, z: g.z }, speed: a.walkSpeed * 0.8, anim: Anim.Walk },
      { to: { x: g.x - travel * 0.75, y, z: g.z }, speed: 0.9, anim: Anim.Walk, dwell: tap, dwellAnim: Anim.Tap, tag: 'tap' },
      { to: { x: g.x + travel * 0.55, y, z: g.z }, speed: 1.0, anim: Anim.Walk, tag: 'passed' },
      { to: { x: g.x + travel * mouth, y, z: g.z }, speed: 1.0, anim: Anim.Walk },
      { to: { x: g.x + travel * (GATE_APPROACH + 0.3), y, z: outZ }, speed: a.walkSpeed, anim: Anim.Walk },
    ]);
    a.script = script;
    gs.busy = a;
    gs.busyScript = script;
    a.onScriptDone = () => {
      a.ref = null;
      ctx.completeLeg(a);
    };
  }

  private nextJockey = 0;

  /** People at the back of a long line move to a clearly shorter one nearby. */
  private jockey(ctx: SimContext) {
    if (ctx.t < this.nextJockey) return;
    this.nextJockey = ctx.t + 2;
    for (const gs of this.gates) {
      for (const dir of ['in', 'out'] as const) {
        const q = gs.queues[dir];
        const k = q.length - 1;
        if (k < 4) continue;
        const a = q[k];
        const ref = a.ref;
        if (a.phase !== Phase.Queue || !a.crowd || !(ref instanceof GateRef) || ref.switches >= 2) continue;
        let best: GateState | null = null;
        let bestLen = k - 3;
        for (const other of this.gates) {
          if (other === gs || other.gate.array !== gs.gate.array || !other.accepts(dir)) continue;
          const len = other.queues[dir].length + other.incoming[dir].length + (other.busy ? 1 : 0);
          if (len < bestLen && Math.abs(other.gate.z - gs.gate.z) < 4) {
            best = other;
            bestLen = len;
          }
        }
        if (!best) continue;
        q.pop();
        const next = new GateRef(best, dir);
        next.switches = ref.switches + 1;
        this.head(ctx, a, next);
      }
    }
  }

  /** People walking to a line join it when they reach its end. */
  private admitArrivals(ctx: SimContext) {
    for (let i = this.approaching.length - 1; i >= 0; i--) {
      const a = this.approaching[i];
      const ref = a.ref;
      if (!(ref instanceof GateRef) || ref.queued || !a.crowd) {
        this.approaching.splice(i, 1);
        continue;
      }
      if (ctx.t < ref.nextCheck) continue;
      ref.nextCheck = ctx.t + 0.4;
      let gs = ref.gate;
      let coming = gs.incoming[ref.dir];
      const queued = gs.queues[ref.dir].length;
      const next = this.slot(ctx, gs, ref.dir, queued);
      if (ctx.t >= gs.sortAt[ref.dir]) {
        // Whoever is closest to the back of the line takes the next place.
        gs.sortAt[ref.dir] = ctx.t + 0.5;
        coming.sort((p, q) => dist2(p.pos, next) - dist2(q.pos, next));
      }
      let rank = Math.max(0, coming.indexOf(a));
      const d = dist2(a.pos, next);
      if (rank === 0 && d < JOIN_DIST) {
        this.approaching.splice(i, 1);
        this.enqueue(ctx, a, ref);
        continue;
      }
      // Coming closer, people see the lines and may change their mind once.
      if (d < 9 && ref.switches < 1) {
        coming.splice(rank, 1);
        const better = this.pick(ctx, a, gs.gate.array, ref.dir, 0);
        if (better !== gs && this.cost(ctx, a, better, ref.dir) + 3 < this.cost(ctx, a, gs, ref.dir)) {
          ref.gate = better;
          ref.switches++;
          gs = better;
          coming = gs.incoming[ref.dir];
          rank = coming.length;
        }
        coming.splice(rank, 0, a);
      }
      const own = this.slot(ctx, gs, ref.dir, gs.queues[ref.dir].length + rank);
      if (!a.target || dist2(a.target, own) > Math.max(0.4, dist2(a.pos, own) * 0.2)) ctx.walkTo(a, own);
    }
  }

  update(ctx: SimContext, dt: number) {
    this.admitArrivals(ctx);
    this.jockey(ctx);
    for (const gs of this.gates) {
      // Visual state.
      const tapped = gs.busyScript?.tags.has('tap') ?? false;
      const passed = gs.busyScript?.tags.has('passed') ?? false;
      const open = gs.busy && tapped && !passed && ctx.t >= gs.errorUntil;
      gs.flap += ((open ? 1 : 0) - gs.flap) * Math.min(1, dt * 8);
      if (gs.busy && ctx.t < gs.errorUntil) {
        gs.indicator = 2;
        gs.indicatorUntil = ctx.t + 0.3;
      } else if (open) {
        gs.indicator = 1;
        gs.indicatorUntil = ctx.t + 0.6;
      } else if (ctx.t > gs.indicatorUntil) {
        gs.indicator = 0;
      }

      if (gs.busy) {
        if (passed || !gs.busyScript || gs.busyScript.finished) {
          if (gs.lastServed === 'out') gs.countOut++;
          else gs.countIn++;
          gs.busy = null;
          gs.busyScript = null;
        } else continue;
      }

      // Pick the next passenger whose head-of-queue is ready.
      const ready = (dir: Dir) => {
        const head = gs.queues[dir][0];
        if (!head || head.phase !== Phase.Queue) return false;
        const ref = head.ref as GateRef;
        const d2 = dist2(head.pos, this.slot(ctx, gs, dir, 0));
        if (d2 < READY_D2) return true;
        if (d2 > READY_LOOSE_D2) {
          ref.headSince = -1;
          return false;
        }
        if (ref.headSince < 0) ref.headSince = ctx.t;
        return ctx.t - ref.headSince > READY_LOOSE_S;
      };
      const rIn = gs.accepts('in') && ready('in');
      const rOut = gs.accepts('out') && ready('out');
      if (rIn && rOut) this.start(ctx, gs, gs.lastServed === 'in' ? 'out' : 'in');
      else if (rIn) this.start(ctx, gs, 'in');
      else if (rOut) this.start(ctx, gs, 'out');
    }
  }

  queueLength(gs: GateState) {
    return gs.queues.in.length + gs.queues.out.length;
  }
}
