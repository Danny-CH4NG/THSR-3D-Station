import { describe, expect, it } from 'vitest';
import { SCENARIOS, scenarioById } from '../../src/config/scenarios';
import { Demand } from '../../src/sim/demand';
import { Rng } from '../../src/sim/rng';
import { buildTimetable } from '../../src/sim/timetable';
import { MOTION, approachDistance, approachSpeed, departDistance } from '../../src/sim/trainMotion';
import { hm, hourlyInterp } from '../../src/sim/time';
import { DOORS, GATES, PLATFORM_X0, PLATFORM_X1, STOPPING_TRACKS, TRACKS, TRAIN } from '../../src/world/layout';

describe('rng', () => {
  it('is deterministic for the same seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('poisson sample mean approximates the rate', () => {
    const r = new Rng(1);
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) sum += r.poisson(3.2);
    expect(sum / n).toBeGreaterThan(3.1);
    expect(sum / n).toBeLessThan(3.3);
  });
});

describe('train motion', () => {
  it('is continuous and stops exactly at the stop point', () => {
    expect(approachDistance(0)).toBe(0);
    expect(approachSpeed(0)).toBe(0);
    const brakeT = MOTION.approachSpeed / MOTION.brakeDecel;
    expect(approachDistance(brakeT - 1e-6)).toBeCloseTo(approachDistance(brakeT + 1e-6), 3);
    expect(approachSpeed(brakeT + 5)).toBe(MOTION.approachSpeed);
  });

  it('starts far enough away to be hidden in the tunnel', () => {
    expect(approachDistance(MOTION.leadTime)).toBeGreaterThan(300);
    expect(departDistance(MOTION.tailTime)).toBeGreaterThan(300);
  });
});

describe('time helpers', () => {
  it('interpolates hourly tables at hour midpoints', () => {
    const table = new Array(24).fill(0).map((_, i) => i * 10);
    expect(hourlyInterp(table, hm(5, 30))).toBeCloseTo(50, 6);
    expect(hourlyInterp(table, hm(6, 0))).toBeCloseTo(55, 6);
  });
});

describe('demand & timetable', () => {
  it('peak demand exceeds off-peak demand on weekdays', () => {
    const d = new Demand(scenarioById('weekday'));
    expect(d.entryRate(hm(8, 30))).toBeGreaterThan(d.entryRate(hm(14, 0)) * 1.4);
    expect(d.entryRate(hm(3, 0))).toBe(0);
  });

  it('event scenario adds a surge around 21:00', () => {
    const d = new Demand(scenarioById('event'));
    expect(d.surgeEntryRate(hm(21, 0))).toBeGreaterThan(1);
    expect(d.surgeEntryRate(hm(18, 0))).toBe(0);
  });

  it('builds a timetable with sane headways for every scenario', () => {
    for (const s of SCENARIOS) {
      const d = new Demand(s);
      const tt = buildTimetable(d, new Rng(5));
      for (const dir of [1, -1] as const) {
        const list = tt.filter((x) => x.dir === dir);
        expect(list.length).toBeGreaterThan(70);
        expect(list.every((x) => TRACKS[x.track].stops && TRACKS[x.track].dir === dir)).toBe(true);
      }
      for (const track of STOPPING_TRACKS) {
        const list = tt.filter((x) => x.track === track.id);
        for (let i = 1; i < list.length; i++) {
          // The next train may only stop once the previous one has left.
          expect(list[i].expected).toBeGreaterThanOrEqual(list[i - 1].expected + list[i - 1].dwell);
        }
      }
    }
  });

  it('regularly has several trains standing in the station during the day', () => {
    const d = new Demand(scenarioById('weekday'));
    const tt = buildTimetable(d, new Rng(11));
    let multi = 0;
    let any = 0;
    let samples = 0;
    for (let t = hm(7, 0); t < hm(21, 0); t += 15) {
      const n = tt.filter((x) => t >= x.expected && t < x.expected + x.dwell).length;
      samples++;
      if (n > 0) any++;
      if (n > 1) multi++;
    }
    expect(any / samples).toBeGreaterThan(0.45);
    expect(multi / samples).toBeGreaterThan(0.12);
    expect(tt.some((x) => x.originates)).toBe(true);
  });
});

describe('layout', () => {
  it('has one boarding door per car, all within the platform', () => {
    expect(DOORS.length).toBe(TRAIN.cars);
    for (const d of DOORS) {
      expect(d.x).toBeGreaterThan(PLATFORM_X0 + 2);
      expect(d.x).toBeLessThan(PLATFORM_X1 - 2);
    }
  });

  it('has two stopping tracks per direction', () => {
    expect(STOPPING_TRACKS.filter((t) => t.dir === 1).length).toBe(2);
    expect(STOPPING_TRACKS.filter((t) => t.dir === -1).length).toBe(2);
  });

  it('has entry and exit capable gates in every gate array', () => {
    for (const array of ['N', 'C', 'S']) {
      const g = GATES.filter((x) => x.array === array);
      expect(g.length).toBeGreaterThanOrEqual(8);
      expect(g.some((x) => x.mode !== 'out')).toBe(true);
      expect(g.some((x) => x.mode !== 'in')).toBe(true);
    }
  });
});
