import { beforeAll, describe, expect, it } from 'vitest';
import { Simulation } from '../../src/sim/simulation';
import { Navigation, initRecast } from '../../src/sim/navigation';
import { MAX_AGENTS } from '../../src/sim/protocol';
import { hm } from '../../src/sim/time';

describe('simulation (headless)', () => {
  let nav: Navigation;

  beforeAll(async () => {
    await initRecast();
    nav = new Navigation(MAX_AGENTS);
  });

  it('runs a morning peak, moves passengers through every stage and conserves them', () => {
    const sim = new Simulation(nav, { scenario: 'weekday', startTime: hm(7, 45), seed: 11, warmup: 900 });
    const t0 = performance.now();
    sim.warmUp();
    const duration = 15 * 60;
    sim.advance(duration, 0.1);
    const ms = performance.now() - t0;
    const tot = sim.totals;

    console.log(
      `15 sim-min in ${(ms / 1000).toFixed(1)} s | active ${sim.agents.length} | spawned ${tot.spawned} tapIn ${tot.tapIn} boarded ${tot.boarded} | alighted ${tot.alighted} tapOut ${tot.tapOut} exited ${tot.exited} | rescued ${tot.rescued} missed ${tot.missed} | waiting ${sim.waiting.size} (seated ${sim.waiting.seatedCount()}) | trains logged ${sim.trainLog.length}`,
    );

    expect(sim.conservationGap()).toBe(0);
    expect(tot.spawned).toBeGreaterThan(500);
    expect(tot.tapIn).toBeGreaterThan(300);
    expect(tot.boarded).toBeGreaterThan(300);
    expect(tot.alighted).toBeGreaterThan(300);
    expect(tot.tapOut).toBeGreaterThan(150);
    expect(tot.exited).toBeGreaterThan(50);
    expect(sim.waiting.size).toBeGreaterThan(50);
    expect(sim.trainLog.length).toBeGreaterThanOrEqual(4);
    // Stuck rescues should be rare relative to the number of journeys.
    expect(tot.rescued).toBeLessThan((tot.spawned + tot.alighted) * 0.05);
    sim.dispose();
  });

  it('is deterministic for the same seed', () => {
    const run = () => {
      const sim = new Simulation(nav, { scenario: 'weekday', startTime: hm(17, 40), seed: 3 });
      sim.advance(120, 0.1);
      const res = { ...sim.totals, active: sim.agents.length };
      sim.dispose();
      return res;
    };
    expect(run()).toEqual(run());
  });
});
