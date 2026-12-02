/**
 * Dumps the station layout (src/world/layout.ts) as JSON for the Blender
 * build script, so that the Blender model and the simulation share one
 * source of truth.
 *
 *   node --experimental-transform-types tools/blender/export-layout.mts
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../../src/world/layout.ts';

const here = dirname(fileURLToPath(import.meta.url));

// Every plain-data export goes out as is (functions are skipped).
const data: Record<string, unknown> = {};
for (const [key, value] of Object.entries(L)) {
  if (typeof value === 'function') continue;
  data[key] = value;
}

// Derived geometry the build script needs.
data.BANK_GEOMETRY = L.BANKS.map((b) => ({
  id: b.id,
  footprint: L.bankFootprint(b),
  slabOpening: L.bankSlabOpening(b),
  bottomApproach: L.bankBottomApproach(b),
  topApproach: L.bankTopApproach(b),
}));
data.GATE_CABINETS = L.GATE_ARRAYS.map((g) => ({ array: g.id, x: g.x, unpaid: g.unpaid, z: L.gateCabinetZ(g.id) }));
data.TRACK_EDGES = L.STOPPING_TRACKS.map((t) => ({ id: t.id, edgeZ: L.edgeZ(t), side: t.side }));
data.DOOR_LINES = L.STOPPING_TRACKS.flatMap((t) =>
  L.DOORS.map((d) => ({ track: t.id, x: d.x, z0: L.doorQueueSlot(t, d, 0, 0).z, z1: L.doorQueueSlot(t, d, 0, L.DOOR_QUEUE.maxSlots - 1).z })),
);
data.PLATFORM_HOLES = L.platformHoles();

const out = join(here, 'layout.json');
writeFileSync(out, JSON.stringify(data, null, 1));
console.log(`wrote ${out} (${Object.keys(data).length} keys)`);
