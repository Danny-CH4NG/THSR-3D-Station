import { ELEVATOR, ELEVATORS, LEVEL_Y, Level, elevatorFront, type Elevator, type P3, type TravelDir } from '../world/layout';
import { Phase, Script, type Agent } from './agent';
import { dist2, type SimContext } from './context';
import { Anim, LIFT_STRIDE } from './protocol';
import type { QueueLine } from './queueLine';

export { LIFT_STRIDE };

const LINE_SPACING = 0.7;
const LINE_SLOTS = 8;
/** People join the line once they are this close to its end. */
const JOIN_DIST = 2.2;
/** Seconds between two people stepping through the doors. */
const STEP_GAP = 0.9;
/** The head of the line boards when standing this close to the first spot. */
const HEAD_READY = 1.6;

type CarState = 'idle' | 'opening' | 'open' | 'closing' | 'moving';

export interface Car {
  e: Elevator;
  /** Height of the cab floor. */
  y: number;
  /** Floor the cab stands at (or travels towards). */
  level: Level;
  /** Door opening, 0 closed .. 1 open. */
  door: number;
  state: CarState;
  /** Seconds left before the doors may close. */
  dwell: number;
  /** Seconds until the next person may step through the doors. */
  stepIn: number;
  /** People on board (including those still walking in). */
  riders: Agent[];
  /** Standing spot of each rider inside the cab (index into CAB_SPOTS). */
  spots: (Agent | null)[];
  /** People walking through the doorway right now. */
  moving: number;
  /** Lines on each floor: 'up' waits on the concourse, 'down' on the platform. */
  waiting: Record<TravelDir, Agent[]>;
  lines: Partial<Record<TravelDir, QueueLine>>;
  trips: number;
}

/** Links a passenger to the elevator they use. */
export class LiftRef {
  queued = false;
  riding = false;
  /** Walking through the doorway right now. */
  stepping = false;
  constructor(
    readonly car: Car,
    readonly dir: TravelDir,
  ) {}
}

/** Standing spots inside the cab, back row first (offsets: across the door, into the cab). */
const CAB_SPOTS: { across: number; depth: number }[] = (() => {
  const out: { across: number; depth: number }[] = [];
  for (const depth of [0.62, 0, -0.62]) for (const across of [-0.62, 0.62, 0]) out.push({ across, depth });
  return out.slice(0, ELEVATOR.capacity);
})();

const levelOf = (dir: TravelDir): Level => (dir === 'up' ? Level.Concourse : Level.Platform);
const targetOf = (dir: TravelDir): Level => (dir === 'up' ? Level.Platform : Level.Concourse);
const dirAt = (level: Level): TravelDir => (level === Level.Concourse ? 'up' : 'down');
const other = (level: Level): Level => (level === Level.Concourse ? Level.Platform : Level.Concourse);

/**
 * Glass elevators between the paid concourse and the platforms. Each cab
 * shuttles between its two floors: it opens, lets people off, takes the
 * people waiting in line on board, closes and travels.
 */
export class ElevatorSystem {
  readonly cars: Car[] = ELEVATORS.map((e) => ({
    e,
    y: LEVEL_Y[Level.Concourse],
    level: Level.Concourse,
    door: 0,
    state: 'idle',
    dwell: 0,
    stepIn: 0,
    riders: [],
    spots: CAB_SPOTS.map(() => null),
    moving: 0,
    waiting: { up: [], down: [] },
    lines: {},
    trips: 0,
  }));

  private carOf(id: string): Car {
    const car = this.cars.find((c) => c.e.id === id);
    if (!car) throw new Error(`Unknown elevator ${id}`);
    return car;
  }

  private line(ctx: SimContext, car: Car, dir: TravelDir): QueueLine {
    let l = car.lines[dir];
    if (!l) {
      // People wait beside the doorway so that those getting off can pass.
      const front = elevatorFront(car.e, levelOf(dir), 1.3);
      l = ctx.queues.build({
        head: { x: front.x + 1.0, y: front.y, z: front.z },
        spacing: LINE_SPACING,
        segments: [{ dir: { x: 0, z: car.e.doorSign }, max: LINE_SLOTS }],
        autoTurns: 1,
        maxTotal: LINE_SLOTS,
      });
      car.lines[dir] = l;
    }
    return l;
  }

  /** Lays out the waiting lines up front so that other lines avoid them. */
  layout(ctx: SimContext) {
    for (const car of this.cars) for (const dir of ['up', 'down'] as const) this.line(ctx, car, dir);
  }

  /** Where people gather before joining the line. */
  approach(id: string, dir: TravelDir): P3 {
    return elevatorFront(this.carOf(id).e, levelOf(dir), 2.4);
  }

  /** Number of people waiting for or riding the elevator (used to pick one). */
  load(id: string): number {
    const car = this.carOf(id);
    return car.waiting.up.length + car.waiting.down.length + car.riders.length;
  }

  /**
   * Called while a passenger walks towards an elevator: joins the end of the
   * line once it is in reach. Returns true once the passenger stands in line.
   */
  steer(ctx: SimContext, a: Agent, id: string, dir: TravelDir): boolean {
    let ref = a.ref instanceof LiftRef ? a.ref : null;
    if (!ref) {
      ref = new LiftRef(this.carOf(id), dir);
      a.ref = ref;
    }
    if (ref.queued) return true;
    const car = ref.car;
    const line = this.line(ctx, car, dir);
    const q = car.waiting[dir];
    const next = ctx.queues.spot(line, q.length);
    if (dist2(a.pos, next) < JOIN_DIST) {
      q.push(a);
      ref.queued = true;
      a.phase = Phase.Queue;
      a.faceYaw = Math.atan2(0, -car.e.doorSign);
      ctx.standAt(a, next);
      return true;
    }
    if (!a.target || dist2(a.target, next) > 0.4) ctx.walkTo(a, next);
    return false;
  }

  /** Removes an agent from any line or cab (e.g. when despawned). */
  forget(a: Agent) {
    const ref = a.ref;
    if (!(ref instanceof LiftRef)) return;
    const car = ref.car;
    for (const dir of ['up', 'down'] as const) {
      const i = car.waiting[dir].indexOf(a);
      if (i >= 0) car.waiting[dir].splice(i, 1);
    }
    const r = car.riders.indexOf(a);
    if (r >= 0) car.riders.splice(r, 1);
    const s = car.spots.indexOf(a);
    if (s >= 0) car.spots[s] = null;
    if (ref.stepping) car.moving = Math.max(0, car.moving - 1);
    ref.stepping = false;
  }

  private cabPoint(car: Car, spot: { across: number; depth: number }): P3 {
    // "depth" grows away from the doors.
    return { x: car.e.x + spot.across, y: car.y, z: car.e.z - car.e.doorSign * spot.depth };
  }

  /** Lets one rider walk out of the cab. */
  private alight(ctx: SimContext, car: Car, a: Agent) {
    const ref = a.ref as LiftRef;
    car.riders.splice(car.riders.indexOf(a), 1);
    const s = car.spots.indexOf(a);
    if (s >= 0) car.spots[s] = null;
    ref.riding = false;
    const y = LEVEL_Y[car.level];
    const sill = elevatorFront(car.e, car.level, 0.35);
    const out = elevatorFront(car.e, car.level, 2.3);
    // Leave on the side away from the people waiting to get on.
    out.x -= ctx.rng.range(0.4, 1.4);
    a.phase = Phase.Script;
    a.pos.y = y;
    car.moving++;
    a.script = new Script([
      { to: { x: car.e.x, y, z: sill.z }, speed: 0.85, anim: Anim.Walk },
      { to: out, speed: a.walkSpeed * 0.85, anim: Anim.Walk },
    ]);
    ref.stepping = true;
    a.onScriptDone = () => {
      car.moving = Math.max(0, car.moving - 1);
      ref.stepping = false;
      a.ref = null;
      ctx.completeLeg(a);
    };
  }

  /** Lets the head of the line walk into the cab. */
  private board(ctx: SimContext, car: Car, a: Agent, dir: TravelDir) {
    const ref = a.ref as LiftRef;
    const q = car.waiting[dir];
    q.splice(q.indexOf(a), 1);
    const line = this.line(ctx, car, dir);
    q.forEach((w, k) => {
      if (w.crowd) ctx.standAt(w, ctx.queues.spot(line, k));
    });
    const s = car.spots.indexOf(null);
    car.spots[s] = a;
    car.riders.push(a);
    ref.queued = false;
    ref.riding = true;
    ctx.leaveCrowd(a);
    a.phase = Phase.Script;
    car.moving++;
    const y = LEVEL_Y[car.level];
    const sill = elevatorFront(car.e, car.level, 0.35);
    const spot = this.cabPoint(car, CAB_SPOTS[s]);
    a.script = new Script([
      { to: { x: car.e.x, y, z: sill.z }, speed: a.walkSpeed * 0.8, anim: Anim.Walk },
      { to: { x: spot.x, y, z: spot.z }, speed: 0.8, anim: Anim.Walk },
    ]);
    ref.stepping = true;
    a.onScriptDone = () => {
      car.moving = Math.max(0, car.moving - 1);
      ref.stepping = false;
      a.phase = Phase.Ride;
      a.anim = Anim.Idle;
      a.speed = 0;
      // Turn around to face the doors.
      a.yaw = Math.atan2(0, car.e.doorSign);
    };
  }

  update(ctx: SimContext, dt: number) {
    for (const car of this.cars) {
      const here = dirAt(car.level);
      const there = dirAt(other(car.level));
      switch (car.state) {
        case 'idle':
          if (car.waiting[here].length > 0) car.state = 'opening';
          else if (car.waiting[there].length > 0) {
            car.level = other(car.level);
            car.state = 'moving';
          }
          break;
        case 'opening':
          car.door = Math.min(1, car.door + dt / ELEVATOR.doorSeconds);
          if (car.door >= 1) {
            car.state = 'open';
            car.dwell = ELEVATOR.dwellSeconds;
            car.stepIn = 0;
          }
          break;
        case 'open': {
          car.stepIn -= dt;
          // People who arrived get off first, one after the other.
          const leaving = car.riders.find((a) => a.phase === Phase.Ride && targetOf((a.ref as LiftRef).dir) === car.level);
          if (leaving) {
            if (car.stepIn <= 0) {
              this.alight(ctx, car, leaving);
              car.stepIn = STEP_GAP;
            }
            car.dwell = ELEVATOR.dwellSeconds;
            break;
          }
          const q = car.waiting[here];
          const head = q[0];
          const room = car.riders.length < ELEVATOR.capacity;
          if (head && room && head.crowd && dist2(head.pos, this.line(ctx, car, here).slots[0]) < HEAD_READY) {
            if (car.stepIn <= 0) {
              this.board(ctx, car, head, here);
              car.stepIn = STEP_GAP;
            }
            car.dwell = Math.max(car.dwell, 2.5);
            break;
          }
          if (car.moving > 0) break;
          car.dwell -= dt;
          if (car.dwell <= 0) car.state = 'closing';
          break;
        }
        case 'closing':
          // Someone arriving at the last moment holds the doors.
          if (car.door > 0.4 && car.riders.length < ELEVATOR.capacity && car.waiting[here].length > 0 && car.riders.length === 0) {
            car.state = 'opening';
            break;
          }
          car.door = Math.max(0, car.door - dt / ELEVATOR.doorSeconds);
          if (car.door <= 0) {
            if (car.riders.length > 0 || car.waiting[there].length > 0) {
              car.level = other(car.level);
              car.state = 'moving';
            } else car.state = 'idle';
          }
          break;
        case 'moving': {
          const target = LEVEL_Y[car.level];
          const step = ELEVATOR.speed * dt;
          car.y = Math.abs(target - car.y) <= step ? target : car.y + Math.sign(target - car.y) * step;
          if (car.y === target) {
            car.state = 'opening';
            car.trips++;
          }
          break;
        }
      }
      // Riders travel with the cab.
      for (const a of car.riders) if (a.phase === Phase.Ride) a.pos.y = car.y;
    }
  }

  ridingCount(): number {
    let n = 0;
    for (const c of this.cars) n += c.riders.length;
    return n;
  }
}
