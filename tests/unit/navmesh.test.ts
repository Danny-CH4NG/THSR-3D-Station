import { beforeAll, describe, expect, it } from 'vitest';
import {
  BANKS,
  DOORS,
  EXITS,
  GATES,
  GATE_QUEUE_SLOTS,
  PORTALS,
  SEATS,
  STOPPING_TRACKS,
  TICKET_POINTS,
  bankBottomApproach,
  bankBottomExit,
  bankTopApproach,
  bankTopExit,
  doorQueueSlot,
  doorSlotCount,
  gatePaidPoint,
  gateUnpaidPoint,
  walkRegions,
  type P3,
} from '../../src/world/layout';
import { regionRects, rectSubtract } from '../../src/world/navSource';
import { Navigation, initRecast } from '../../src/sim/navigation';

const dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('rectSubtract', () => {
  it('returns the base when no hole overlaps', () => {
    const base = { x0: 0, x1: 10, z0: 0, z1: 10 };
    expect(rectSubtract(base, [{ x0: 20, x1: 30, z0: 0, z1: 1 }])).toEqual([base]);
  });

  it('removes exactly the hole area', () => {
    const base = { x0: 0, x1: 10, z0: 0, z1: 10 };
    const parts = rectSubtract(base, [{ x0: 2, x1: 4, z0: 3, z1: 6 }]);
    const area = parts.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
    expect(area).toBeCloseTo(100 - 6, 6);
  });

  it('every walk region keeps a positive area', () => {
    for (const region of walkRegions()) {
      const area = regionRects(region).reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
      expect(area).toBeGreaterThan(500);
    }
  });
});

describe('navmesh', () => {
  let nav: Navigation;

  beforeAll(async () => {
    await initRecast();
    nav = new Navigation(64);
  });

  const check = (label: string, p: P3, tolerance = 0.35) => {
    const s = nav.snap(p, 1.0);
    expect(s, `${label} should be on the navmesh`).not.toBeNull();
    expect(dist(s!, p), `${label} snap distance`).toBeLessThan(tolerance);
  };

  it('builds in reasonable time', () => {
    expect(nav.buildMs).toBeLessThan(20_000);
  });

  it('bank approach points are walkable', () => {
    for (const b of BANKS) {
      for (const item of b.items) {
        check(`${b.id} bottom ${item.offset}`, bankBottomApproach(b, item.offset));
        check(`${b.id} top ${item.offset}`, bankTopApproach(b, item.offset));
        check(`${b.id} bottom exit ${item.offset}`, bankBottomExit(b, item.offset));
        check(`${b.id} top exit ${item.offset}`, bankTopExit(b, item.offset));
      }
    }
  });

  it('gate queue slots are walkable', () => {
    for (const g of GATES) {
      for (let k = 0; k < GATE_QUEUE_SLOTS; k++) {
        check(`gate ${g.id} unpaid ${k}`, gateUnpaidPoint(g, k));
        check(`gate ${g.id} paid ${k}`, gatePaidPoint(g, k));
      }
    }
  });

  it('ticket points, seats and portals are walkable', () => {
    for (const tp of TICKET_POINTS) check(`ticket ${tp.id}`, tp.use);
    for (const [i, s] of SEATS.entries()) check(`seat ${i} access`, s.access);
    for (const [i, p] of PORTALS.entries()) check(`portal ${i} (${p.tag})`, p.p);
  });

  it('platform door queue slots are walkable and every door has some', () => {
    for (const t of STOPPING_TRACKS) {
      for (const d of DOORS) {
        const n0 = doorSlotCount(t, d, 0);
        const n1 = doorSlotCount(t, d, 1);
        expect(n0 + n1, `door ${t.id}/${d.index} slot count`).toBeGreaterThanOrEqual(2);
        for (let k = 0; k < n0; k++) check(`door ${t.id}/${d.index} L${k}`, doorQueueSlot(t, d, 0, k));
        for (let k = 0; k < n1; k++) check(`door ${t.id}/${d.index} R${k}`, doorQueueSlot(t, d, 1, k));
      }
    }
  });

  it('every exit is reachable from each of its street portals', () => {
    for (const exit of EXITS) {
      const target = exit.bankId
        ? bankBottomApproach(BANKS.find((b) => b.id === exit.bankId)!)
        : gateUnpaidPoint(GATES.find((g) => g.array === exit.hall)!);
      for (const p of PORTALS.filter((q) => exit.portals.includes(q.tag))) {
        const from = nav.snap(p.p)!;
        const path = nav.query.computePath(from, nav.snap(target)!, { maxPathPolys: 2048 });
        const last = path.path[path.path.length - 1];
        expect(path.success && dist(last, target) < 0.6, `exit ${exit.id}: portal ${p.tag} at ${p.p.x},${p.p.z}`).toBe(true);
      }
    }
  });

  it('paid and unpaid concourse areas are disconnected', () => {
    for (const array of ['N', 'C', 'S'] as const) {
      const gate = GATES.find((g) => g.array === array)!;
      const unpaid = nav.snap(gateUnpaidPoint(gate))!;
      const paid = nav.snap(gatePaidPoint(gate))!;
      const path = nav.query.computePath(unpaid, paid);
      const last = path.path[path.path.length - 1];
      const reaches = path.success && path.path.length > 0 && dist(last, paid) < 0.5;
      expect(reaches, `gate array ${array}`).toBe(false);
    }
  });

  it('links the central hall and the south hall through the side corridors', () => {
    const central = nav.snap(gateUnpaidPoint(GATES.find((g) => g.array === 'C')!))!;
    const south = nav.snap(gateUnpaidPoint(GATES.find((g) => g.array === 'S')!))!;
    const path = nav.query.computePath(central, south, { maxPathPolys: 2048 });
    const last = path.path[path.path.length - 1];
    expect(path.success && dist(last, south) < 0.6).toBe(true);
  });
});
