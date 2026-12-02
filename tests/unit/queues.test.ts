import { beforeAll, describe, expect, it } from 'vitest';
import { Phase } from '../../src/sim/agent';
import { Navigation, initRecast } from '../../src/sim/navigation';
import { Anim, MAX_AGENTS } from '../../src/sim/protocol';
import { Simulation } from '../../src/sim/simulation';
import { hm } from '../../src/sim/time';

/** Pairs of passengers standing closer than `limit` metres (same floor). */
function closePairs(sim: Simulation, limit: number, tally?: Map<string, number>): number {
  const cells = new Map<string, number[]>();
  sim.agents.forEach((a, i) => {
    if (a.anim === Anim.Sit) return;
    const key = `${Math.floor(a.pos.x)}:${Math.floor(a.pos.z)}:${Math.round(a.pos.y / 2)}`;
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  });
  let pairs = 0;
  sim.agents.forEach((a, i) => {
    if (a.anim === Anim.Sit) return;
    const cx = Math.floor(a.pos.x);
    const cz = Math.floor(a.pos.z);
    const cy = Math.round(a.pos.y / 2);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const j of cells.get(`${cx + dx}:${cz + dz}:${cy}`) ?? []) {
          if (j <= i) continue;
          const b = sim.agents[j];
          if (Math.abs(b.pos.y - a.pos.y) > 0.6) continue;
          if (Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < limit) {
            pairs++;
            if (tally) {
              const tag = (p: typeof a) => `${p.leg?.kind ?? 'none'}:${Phase[p.phase]}`;
              const key = [tag(a), tag(b)].sort().join(' + ');
              tally.set(key, (tally.get(key) ?? 0) + 1);
              const where = (p: typeof a) => (p.leg && "bankId" in p.leg ? `${p.leg.bankId}/${p.leg.dir}/${p.ref ? (p.hold ? "hold" : "ref") : "far"}` : p.leg?.kind ?? "none");
              const loc = `@ ${where(a)} ${where(b)} (${Math.round(a.pos.x / 2) * 2},${Math.round(a.pos.z / 2) * 2},${Math.round(a.pos.y)})`;
              tally.set(loc, (tally.get(loc) ?? 0) + 1);
            }
          }
        }
      }
    }
  });
  return pairs;
}

describe('queues and personal space', () => {
  let nav: Navigation;

  beforeAll(async () => {
    await initRecast();
    nav = new Navigation(MAX_AGENTS);
  });

  it('lays out long single-file lines at gates, escalators and train doors', () => {
    const sim = new Simulation(nav, { scenario: 'weekday', startTime: hm(8, 0), seed: 5 });
    const gateLines = sim.gates.gates.flatMap((g) => Object.values(g.lines).map((l) => l!.slots.length));
    expect(Math.min(...gateLines)).toBeGreaterThanOrEqual(18);
    const escalator = sim.banks.feeds.filter((f) => f.item.kind === 'escalator').map((f) => f.line!.slots.length);
    expect(Math.min(...escalator)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...escalator)).toBeGreaterThanOrEqual(25);
    const doorLines = sim.platform.doors.flat().flatMap((dq) => dq.paths.map((p) => p.length));
    expect(Math.max(...doorLines)).toBeGreaterThanOrEqual(10);
    console.log(
      `gate lines ${Math.min(...gateLines)}–${Math.max(...gateLines)} | escalator lines ${Math.min(...escalator)}–${Math.max(...escalator)} | door lines ${Math.min(...doorLines)}–${Math.max(...doorLines)}`,
    );
    sim.dispose();
  });

  it('keeps people apart and in arrival order during a heavy inflow and heavy arrivals', () => {
    const sim = new Simulation(nav, { scenario: 'weekday', startTime: hm(8, 0), seed: 9, warmup: 600 });
    sim.warmUp();
    sim.triggerEvent({ kind: 'surgeIn', count: 900, minutes: 4, exitId: null });
    sim.triggerEvent({ kind: 'surgeArrive', trains: 3 });

    let samples = 0;
    let people = 0;
    let overlapping = 0;
    let touching = 0;
    let peakGateQueue = 0;
    let peakLaneQueue = 0;
    let orderChecks = 0;
    let orderViolations = 0;
    const tally = new Map<string, number>();
    for (let step = 0; step < 12 * 60; step++) {
      sim.advance(1, 0.1);
      if (step % 3 !== 0) continue;
      samples++;
      people += sim.agents.length;
      overlapping += closePairs(sim, 0.25, tally);
      touching += closePairs(sim, 0.4);
      for (const g of sim.gates.gates) {
        for (const dir of ['in', 'out'] as const) {
          const q = g.queues[dir];
          peakGateQueue = Math.max(peakGateQueue, q.length);
          const line = g.lines[dir];
          if (!line) continue;
          // People in line stand in order: further back means further from the gate.
          for (let k = 1; k < Math.min(q.length, line.slots.length); k++) {
            const a = q[k - 1];
            const b = q[k];
            if (a.phase !== Phase.Queue || b.phase !== Phase.Queue || a.speed > 0.2 || b.speed > 0.2) continue;
            orderChecks++;
            if (Math.abs(b.pos.x - g.gate.x) + 0.3 < Math.abs(a.pos.x - g.gate.x)) orderViolations++;
          }
        }
      }
      for (const f of sim.banks.feeds) peakLaneQueue = Math.max(peakLaneQueue, f.waiting.length);
    }
    const tot = sim.totals;
    console.log(
      `avg people ${(people / samples).toFixed(0)} | pairs <0.25 m per sample ${(overlapping / samples).toFixed(2)} | pairs <0.4 m per sample ${(touching / samples).toFixed(2)} | peak gate line ${peakGateQueue} | peak lane line ${peakLaneQueue} | order ${orderViolations}/${orderChecks} | tapIn ${tot.tapIn} tapOut ${tot.tapOut} boarded ${tot.boarded} rescued ${tot.rescued}`,
    );

    const worst = [...tally.entries()].sort((p, q) => q[1] - p[1]).slice(0, 30);
    console.log(`closest pairs by stage: ${worst.map(([k, v]) => `${k} ×${v}`).join(' | ') || 'none'}`);

    expect(sim.conservationGap()).toBe(0);
    expect(tot.tapIn).toBeGreaterThan(600);
    expect(peakGateQueue).toBeGreaterThanOrEqual(8);
    // Bodies overlapping (centres closer than 25 cm) must be a rare exception.
    expect(overlapping / people).toBeLessThan(0.01);
    expect(orderViolations).toBeLessThan(orderChecks * 0.03 + 1);
    expect(tot.rescued).toBeLessThan((tot.spawned + tot.alighted) * 0.05);
    sim.dispose();
  });
});
