import { tracksForDir } from '../world/layout';
import { Demand } from './demand';
import type { Rng } from './rng';

export interface ScheduledTrain {
  /** Train number, e.g. "634". Northbound numbers are even, southbound odd. */
  number: string;
  /** Service type shown on displays. */
  kind: string;
  dir: 1 | -1;
  track: number;
  /** Planned arrival (sim seconds). */
  planned: number;
  /** Expected arrival including a random perturbation. */
  expected: number;
  /** Planned dwell with doors open (seconds). */
  dwell: number;
  /** Cross-platform connection partner (local waits for the express). */
  connects?: string;
  /** Service starts here: arrives empty from the depot and boards early. */
  originates?: boolean;
}

const KIND_EXPRESS = '直達';
const KIND_SEMI = '停靠 6 站';
const KIND_LOCAL = '各站停靠';
const KIND_ORIGIN = '本站始發';

/** Share of slots (06:00-21:00) served by a train that starts at this station. */
const ORIGIN_SHARE = 0.2;

/** Same-track clearance after a departure before the next train can stop. */
const TRACK_CLEARANCE = 150;

export interface TimetableRange {
  from: number;
  to: number;
  /** Next train numbers per direction (updated in place). */
  numbers: { 1: number; [-1]: number };
}

/**
 * Builds the timetable between `from` and `to`. Each direction alternates its
 * two platform tracks. Part of the services are timed cross-platform
 * connections, as at Taichung: a local train arrives first and waits on one
 * track while an express calls at the other track of the same island, so both
 * tracks of an island are regularly occupied at the same time.
 */
export function buildTimetable(demand: Demand, rng: Rng, range?: TimetableRange): ScheduledTrain[] {
  const s = demand.scenario;
  const out: ScheduledTrain[] = [];
  const numbers = range?.numbers ?? { 1: 602, [-1]: 603 };
  for (const dir of [1, -1] as const) {
    const tracks = tracksForDir(dir).map((t) => t.id);
    const first = dir === 1 ? s.firstNorth : s.firstSouth;
    let t = range ? Math.max(range.from, first) : first;
    const end = range ? Math.min(range.to, s.lastTrain) : s.lastTrain;
    let side = 0;
    /** Time each track is free again (last expected departure + clearance). */
    const freeAt = new Map<number, number>();
    const delay = () => Math.max(-20, Math.min(180, rng.normal(20, 40)));
    const place = (track: number, planned: number, dwell: number, kind: string, connects?: string, originates?: boolean) => {
      // A starting train comes out of the depot on time; it can only wait for the track.
      const expected = Math.max(planned + (originates ? 0 : delay()), freeAt.get(track) ?? -Infinity);
      freeAt.set(track, expected + dwell + TRACK_CLEARANCE);
      const train: ScheduledTrain = { number: String(numbers[dir]), kind, dir, track, planned, expected, dwell, connects, originates };
      numbers[dir] += 2;
      out.push(train);
      return train;
    };
    while (t <= end) {
      const h = demand.headway(t);
      const hour = (t / 3600) % 24;
      const pairShare = hour >= 6.5 && hour < 22 ? demand.tuning.pairShare : 0;
      const originShare = hour >= 6 && hour < 21 ? ORIGIN_SHARE : 0;
      if (rng.chance(originShare)) {
        // Starting service: pulls in empty 9-14 min before departure, doors open for boarding.
        const dwell = rng.range(540, 840);
        place(tracks[side % 2], t + 90 - dwell, dwell, KIND_ORIGIN, undefined, true);
        side++;
        t += h;
      } else if (rng.chance(pairShare)) {
        // Timed connection: local on one track, express ~90 s later on the other.
        const a = tracks[side % 2];
        const b = tracks[(side + 1) % 2];
        const local = place(a, t, rng.range(210, 270), KIND_LOCAL);
        const express = place(b, t + rng.range(70, 110), rng.range(60, 80), KIND_EXPRESS, local.number);
        local.connects = express.number;
        side += 2;
        t += h * 1.5;
      } else {
        const kind = rng.chance(0.55) ? KIND_SEMI : rng.chance(0.5) ? KIND_LOCAL : KIND_EXPRESS;
        place(tracks[side % 2], t, rng.range(100, 160), kind);
        side++;
        t += h;
      }
    }
  }
  return out.sort((a, b) => a.expected - b.expected);
}

/** First scheduled train of a direction arriving at or after `t`. */
export function nextTrainFor(timetable: ScheduledTrain[], dir: 1 | -1, t: number): ScheduledTrain | null {
  for (const tr of timetable) if (tr.dir === dir && tr.expected >= t) return tr;
  return null;
}
