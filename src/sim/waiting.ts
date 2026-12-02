import { LEVEL_Y, Level, SEATS, WAITING_STAND_ZONES, type P3, type PaidId } from '../world/layout';
import { Phase, Script, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import { Anim } from './protocol';

/** Paid area a passenger on the concourse is in (the two are not connected). */
const paidOf = (a: Agent): PaidId => (a.pos.x > 0 ? 'N' : 'S');

/** A standing spot beside the benches of the paid area (watching the departure boards). */
const standSpot = (ctx: SimContext, a: Agent): P3 | null => {
  const zones = WAITING_STAND_ZONES[paidOf(a)];
  return ctx.nav.randomInRect(zones[ctx.rng.int(0, zones.length - 1)], LEVEL_Y[Level.Concourse], ctx.rng);
};

class WaitRef {
  seated = false;
  standing: P3 | null = null;
  nextCheck = 0;
  /** Next time a standing waiter may stroll to another spot. */
  nextWander = 0;
  constructor(
    public seat: number,
    /** Leave for the platform when the train is this many seconds away. */
    readonly leaveLead: number,
  ) {}
}

/**
 * Paid-area waiting hall: passengers sit (if a seat is free) or stand until
 * their train is a few minutes away, then head for the platform.
 */
export class WaitingSystem {
  readonly seatUser: (Agent | null)[] = SEATS.map(() => null);
  readonly waiters = new Set<Agent>();

  constructor(private readonly etaOf: (a: Agent) => number) {}

  join(ctx: SimContext, a: Agent) {
    const leaveLead = ctx.rng.range(300, 600);
    if (this.etaOf(a) <= leaveLead) {
      ctx.completeLeg(a);
      return;
    }
    let seat = -1;
    if (ctx.rng.chance(0.7)) {
      let bestCost = Infinity;
      const paid = paidOf(a);
      for (let i = 0; i < SEATS.length; i++) {
        if (this.seatUser[i] || SEATS[i].paid !== paid) continue;
        const cost = dist2(a.pos, SEATS[i].access) + ctx.rng.range(0, 12);
        if (cost < bestCost) {
          bestCost = cost;
          seat = i;
        }
      }
    }
    // Without a seat, most passengers simply go up and wait on the platform.
    if (seat < 0 && ctx.rng.chance(0.6)) {
      ctx.completeLeg(a);
      return;
    }
    const ref = new WaitRef(seat, leaveLead);
    ref.nextCheck = ctx.t + 1;
    a.ref = ref;
    a.phase = Phase.Queue;
    this.waiters.add(a);
    if (seat >= 0) {
      this.seatUser[seat] = a;
      ctx.walkTo(a, SEATS[seat].access);
    } else {
      const spot = standSpot(ctx, a) ?? a.pos;
      ref.nextWander = ctx.t + ctx.rng.range(60, 200);
      this.standAt(ctx, a, ref, spot);
    }
  }

  private standAt(ctx: SimContext, a: Agent, ref: WaitRef, spot: P3) {
    ref.standing = spot;
    // Mostly face the hall (away from the wall).
    a.faceYaw = Math.atan2(ctx.rng.range(-0.6, 0.6), -Math.sign(spot.z) || 1);
    ctx.walkTo(a, spot);
  }

  forget(a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof WaitRef)) return;
    if (ref.seat >= 0 && this.seatUser[ref.seat] === a) this.seatUser[ref.seat] = null;
    this.waiters.delete(a);
  }

  private leave(ctx: SimContext, a: Agent, ref: WaitRef) {
    const done = () => {
      this.forget(a);
      a.ref = null;
      ctx.completeLeg(a);
    };
    if (ref.seated) {
      const seat = SEATS[ref.seat];
      a.phase = Phase.Script;
      a.script = new Script([{ to: seat.access, speed: 0.7, anim: Anim.Walk }]);
      a.onScriptDone = done;
    } else done();
  }

  update(ctx: SimContext) {
    for (const a of this.waiters) {
      const ref = a.ref as WaitRef;
      if (a.phase === Phase.Script) continue;
      if (ref.seated) {
        a.anim = Anim.Sit;
        a.speed = 0;
        a.yaw = SEATS[ref.seat].yaw;
      } else if (ref.seat >= 0 && a.crowd && dist2(a.pos, SEATS[ref.seat].access) < 0.5) {
        // Sit down.
        const seat = SEATS[ref.seat];
        ctx.leaveCrowd(a);
        a.phase = Phase.Script;
        a.script = new Script([{ to: { x: seat.x, y: seat.access.y, z: seat.z }, speed: 0.6, anim: Anim.Walk }]);
        a.onScriptDone = () => {
          ref.seated = true;
          a.phase = Phase.Service;
          a.yaw = seat.yaw;
          a.anim = Anim.Sit;
        };
        continue;
      }
      if (ctx.t < ref.nextCheck) continue;
      ref.nextCheck = ctx.t + 1 + ctx.rng.range(0, 0.5);
      if (this.etaOf(a) <= ref.leaveLead) {
        this.leave(ctx, a, ref);
        continue;
      }
      // Standing waiters don't freeze for 15 minutes: they stroll, check the
      // boards, or take a seat that has come free.
      if (ref.seat < 0 && a.crowd && ctx.t >= ref.nextWander) {
        ref.nextWander = ctx.t + ctx.rng.range(70, 220);
        const paid = paidOf(a);
        const free = this.seatUser.findIndex((u, i) => u === null && SEATS[i].paid === paid);
        if (free >= 0 && ctx.rng.chance(0.5)) {
          ref.seat = free;
          this.seatUser[free] = a;
          ctx.walkTo(a, SEATS[free].access);
        } else if (ctx.rng.chance(0.6)) {
          const spot = standSpot(ctx, a);
          if (spot) this.standAt(ctx, a, ref, spot);
        }
      }
    }
  }

  /** A standing waiter blocked by the crowd simply stays where they are. */
  settle(ctx: SimContext, a: Agent): boolean {
    const ref = a.ref;
    if (!(ref instanceof WaitRef) || ref.seat >= 0 || !a.crowd) return false;
    ref.standing = { ...a.pos };
    ctx.walkTo(a, a.pos);
    return true;
  }

  seatedCount(): number {
    let n = 0;
    for (const a of this.waiters) if ((a.ref as WaitRef).seated) n++;
    return n;
  }

  get size() {
    return this.waiters.size;
  }
}
