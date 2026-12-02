import { TICKET_POINTS, type HallId, type P3, type TicketPoint } from '../world/layout';
import { Phase, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import { Anim } from './protocol';
import type { QueueLine } from './queueLine';

const QUEUE_SPACING = 0.75;
const LINE_SLOTS = 14;

export class TicketState {
  readonly queue: Agent[] = [];
  line: QueueLine | null = null;
  user: Agent | null = null;
  uses = 0;
  constructor(readonly point: TicketPoint) {}
}

/** Ticket machines and ticket office counters in the unpaid end halls. */
export class TicketSystem {
  readonly points = TICKET_POINTS.map((tp) => new TicketState(tp));

  private line(ctx: SimContext, ts: TicketState): QueueLine {
    if (!ts.line) {
      const tp = ts.point;
      // Slot 0 is the customer being served; the line forms behind them.
      ts.line = ctx.queues.build({ head: tp.use, spacing: QUEUE_SPACING, segments: [{ dir: tp.queueDir, max: LINE_SLOTS }], autoTurns: 1, maxTotal: LINE_SLOTS });
    }
    return ts.line;
  }

  layout(ctx: SimContext) {
    for (const ts of this.points) this.line(ctx, ts);
  }

  /** Standing spot for place k in the queue (k = 0 is served next). */
  private slot(ctx: SimContext, ts: TicketState, k: number): P3 {
    return ctx.queues.spot(this.line(ctx, ts), k + (ts.user ? 1 : 0));
  }

  private shift(ctx: SimContext, ts: TicketState) {
    ts.queue.forEach((ag, k) => {
      if (ag.crowd) ctx.standAt(ag, this.slot(ctx, ts, k));
    });
  }

  join(ctx: SimContext, a: Agent, hall: HallId) {
    // Roughly a third of buyers go to a staffed counter.
    const wantCounter = ctx.rng.chance(0.3);
    let best: TicketState | null = null;
    let bestCost = Infinity;
    for (const ts of this.points) {
      if (ts.point.hall !== hall) continue;
      const service = ts.point.kind === 'counter' ? 60 : 30;
      let cost = (ts.queue.length + (ts.user ? 1 : 0)) * service + dist2(a.pos, ts.point.use) / a.walkSpeed + ctx.rng.range(0, 8);
      if ((ts.point.kind === 'counter') !== wantCounter) cost += 120;
      if (cost < bestCost) {
        bestCost = cost;
        best = ts;
      }
    }
    if (!best) throw new Error('No ticket point');
    best.queue.push(a);
    a.ref = best;
    a.phase = Phase.Queue;
    a.faceYaw = best.point.faceYaw;
    ctx.walkTo(a, this.slot(ctx, best, best.queue.length - 1));
  }

  forget(a: Agent) {
    const ts = a.ref as TicketState | null;
    if (!(ts instanceof TicketState)) return;
    const i = ts.queue.indexOf(a);
    if (i >= 0) ts.queue.splice(i, 1);
    if (ts.user === a) ts.user = null;
  }

  update(ctx: SimContext) {
    for (const ts of this.points) {
      if (ts.user) {
        const u = ts.user;
        if (ctx.t >= u.until) {
          ts.user = null;
          ts.uses++;
          u.ref = null;
          u.faceYaw = null;
          ctx.completeLeg(u);
          this.shift(ctx, ts);
        } else {
          u.anim = Anim.Tap;
        }
        continue;
      }
      const head = ts.queue[0];
      if (head && head.crowd && dist2(head.pos, ts.point.use) < 1.0) {
        ts.queue.shift();
        ts.user = head;
        head.phase = Phase.Service;
        head.until = ctx.t + (ts.point.kind === 'counter' ? ctx.rng.range(35, 110) : ctx.rng.range(18, 50));
        this.shift(ctx, ts);
      }
    }
  }

  queueLength(hall?: HallId): number {
    let n = 0;
    for (const ts of this.points) if (hall === undefined || ts.point.hall === hall) n += ts.queue.length + (ts.user ? 1 : 0);
    return n;
  }
}
