import type { P3 } from '../world/layout';
import type { Navigation } from './navigation';

export interface Dir2 {
  x: number;
  z: number;
}

/** One straight run of a queue line. */
export interface QueueSegment {
  dir: Dir2;
  /** Maximum number of slots along this run. */
  max: number;
}

export interface QueueLineSpec {
  /** Position of the first person in line. */
  head: P3;
  spacing: number;
  segments: QueueSegment[];
  /**
   * When a run is cut short by a wall or another line, continue sideways
   * (first free perpendicular direction) up to this many extra times.
   */
  autoTurns?: number;
  /** Total slot limit across all runs. */
  maxTotal?: number;
}

/**
 * A single-file queue: an ordered list of standing spots. People take the
 * spot matching their place in line and shuffle forward as the line moves.
 */
export interface QueueLine {
  slots: P3[];
  /** Direction in which the line keeps growing past its last marked spot. */
  tailDir: Dir2;
  /** Spots of the loose crowd behind the marked line (filled on demand). */
  loose?: P3[];
  /** Flood-fill state used to find more room for the loose crowd. */
  flood?: { open: { i: number; j: number; cost: number; p: P3 }[]; seen: Set<number> };
}

const CELL = 1;
const FLOOD_STEPS: [number, number][] = [
  [1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 0],
  [-1, 1],
  [-1, -1],
];
/** Grid step of the loose crowd behind a full line. */
const LOOSE_STEP = 0.62;
const LOOSE_REACH = 60;
/** Minimum distance between spots of different lines. */
const CLEARANCE = 0.5;

/**
 * Lays out single-file queue lines on the walkable area. Every spot is
 * checked against the navmesh and against the spots of lines laid out
 * earlier, so lines never run through walls, furniture or each other.
 */
export class QueueLayout {
  private readonly cells = new Map<number, P3[]>();

  constructor(private readonly nav: Navigation) {}

  private key(x: number, z: number, level: number) {
    return (Math.floor(x / CELL) + 512) * 4096 + (Math.floor(z / CELL) + 512) + level * 16777216;
  }

  private occupied(p: P3): boolean {
    const level = Math.round(p.y);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.cells.get(this.key(p.x + dx * CELL, p.z + dz * CELL, level));
        if (!list) continue;
        for (const q of list) if (Math.hypot(q.x - p.x, q.z - p.z) < CLEARANCE) return true;
      }
    }
    return false;
  }

  private register(p: P3) {
    const k = this.key(p.x, p.z, Math.round(p.y));
    const list = this.cells.get(k);
    if (list) list.push(p);
    else this.cells.set(k, [p]);
  }

  /** A spot is usable when it lies on the navmesh and clear of other lines. */
  private usable(p: P3): P3 | null {
    const s = this.nav.snap(p, 0.3);
    if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 0.12 || Math.abs(s.y - p.y) > 0.5) return null;
    return this.occupied(s) ? null : s;
  }

  /** Checks that `count` spots starting after `from` along `dir` are free. */
  private runFree(from: P3, dir: Dir2, spacing: number, count: number): boolean {
    for (let i = 1; i <= count; i++) {
      if (!this.usable({ x: from.x + dir.x * spacing * i, y: from.y, z: from.z + dir.z * spacing * i })) return false;
    }
    return true;
  }

  build(spec: QueueLineSpec): QueueLine {
    const maxTotal = spec.maxTotal ?? 80;
    const slots: P3[] = [];
    // The head spot always exists (it is where the facility serves people).
    let cur = this.nav.snapOr(spec.head, 1.0);
    slots.push(cur);
    let tailDir = spec.segments[0].dir;
    let turnsLeft = spec.autoTurns ?? 0;
    const pending: QueueSegment[] = spec.segments.map((s, i) => ({ dir: s.dir, max: i === 0 ? s.max - 1 : s.max }));

    while (pending.length > 0 && slots.length < maxTotal) {
      const seg = pending.shift()!;
      tailDir = seg.dir;
      let placed = 0;
      while (placed < seg.max && slots.length < maxTotal) {
        const next = this.usable({ x: cur.x + seg.dir.x * spec.spacing, y: cur.y, z: cur.z + seg.dir.z * spec.spacing });
        if (!next) break;
        slots.push(next);
        cur = next;
        placed++;
      }
      const cutShort = placed < seg.max;
      if (cutShort && pending.length === 0 && turnsLeft > 0 && slots.length >= 3) {
        // Blocked: bend the line sideways where there is room for a few more people.
        const options: Dir2[] = [
          { x: -seg.dir.z, z: seg.dir.x },
          { x: seg.dir.z, z: -seg.dir.x },
        ];
        const turn = options.find((d) => this.runFree(cur, d, spec.spacing, 4));
        if (turn) {
          turnsLeft--;
          pending.push({ dir: turn, max: maxTotal });
        }
      }
    }
    for (const s of slots) this.register(s);
    return { slots, tailDir };
  }

  /**
   * Standing spot for place `k` in line. Beyond the marked spots people bunch
   * up loosely behind the tail (a crowd rather than a file).
   */
  spot(line: QueueLine, k: number): P3 {
    if (k < line.slots.length) return line.slots[k];
    const over = k - line.slots.length;
    const loose = (line.loose ??= []);
    while (loose.length <= over && this.grow(line)) {
      /* keep finding room */
    }
    return loose[Math.min(over, loose.length - 1)] ?? line.slots[line.slots.length - 1];
  }

  /**
   * Finds the next free standing spot near the tail of a full line: a
   * best-first flood over the walkable floor (spots behind the tail first)
   * that skips spots taken by other lines. Returns false when no room is left.
   */
  private grow(line: QueueLine): boolean {
    const tail = line.slots[line.slots.length - 1];
    const u = line.tailDir;
    const flood = (line.flood ??= { open: [{ i: 0, j: 0, cost: 0, p: tail }], seen: new Set([128]) });
    const loose = (line.loose ??= []);
    while (flood.open.length > 0) {
      let best = 0;
      for (let k = 1; k < flood.open.length; k++) if (flood.open[k].cost < flood.open[best].cost) best = k;
      const cur = flood.open.splice(best, 1)[0];
      for (const [di, dj] of FLOOD_STEPS) {
        const i = cur.i + di;
        const j = cur.j + dj;
        if (Math.abs(i) > LOOSE_REACH || Math.abs(j) > LOOSE_REACH) continue;
        const key = (i + 64) * 256 + (j + 128);
        if (flood.seen.has(key)) continue;
        flood.seen.add(key);
        const p = { x: tail.x + (u.x * i - u.z * j) * LOOSE_STEP, y: tail.y, z: tail.z + (u.z * i + u.x * j) * LOOSE_STEP };
        const s = this.nav.snap(p, 0.3);
        if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 0.12 || Math.abs(s.y - p.y) > 0.5) continue;
        // Standing beside the line (ahead of its tail) is the last resort.
        flood.open.push({ i, j, cost: cur.cost + Math.hypot(di, dj) + (di < 0 ? 2.5 : 0), p: s });
      }
      if ((cur.i !== 0 || cur.j !== 0) && !this.occupied(cur.p)) {
        this.register(cur.p);
        loose.push(cur.p);
        return true;
      }
    }
    return false;
  }
}
