/**
 * Street level around the station: roads, plaza, the 1F lobbies under the
 * building, the bus bays along its west side, taxi stand, surface car parks,
 * the multi-storey car park, trees, street lights, surrounding city blocks
 * and traffic.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  BANKS,
  BUILDINGS,
  BUILDING,
  BUS_CANOPY_COLUMNS,
  BUS_STALLS,
  BUS_TERMINAL,
  CROSSWALKS,
  EAST_DECK,
  EAST_DECK_ROAD,
  EAST_PARKING,
  EAST_ROAD,
  EAST_SIDEWALK,
  FOOTBRIDGES,
  GROUND_DOORS,
  GROUND_PIERS,
  GROUND_WALLS,
  LEVEL_Y,
  LOBBY_CEILING_Y,
  LOBBY_NORTH,
  LOBBY_SOUTH,
  Level,
  P1_GARAGE,
  PARKING_ROWS,
  PLANTERS,
  PORTALS,
  RAIL_CORRIDOR,
  STREET_LIGHTS,
  TAXI_STAND,
  TRA_STATION,
  WEST_DECK,
  WEST_PLAZA,
  WEST_ROAD,
  WEST_SIDEWALK,
  bankFootprint,
  inRect,
  rect,
  type Rect,
} from '../../world/layout';
import { rectSubtract } from '../../world/navSource';
import { Buckets, box, boxUV, column, prng, rectBox, rectPlane, tint } from '../geom';
import { mats } from '../materials';
import { textTexture } from '../textures';
import { EAST_RAMP_LEN } from './Building';
import { ExitSigns, Sign, signSpec } from './Signs';
import { StaticParts, cutSpans, edgeBox, freeEdges, type MatKey } from './StaticParts';
import { MRT_FOOTPRINT, TRA_STREET_W } from './Transfers';

const Y2 = LEVEL_Y[Level.Concourse];
/** Underside of the 2F slab: top of the 1F walls. */
const WALL_TOP = Y2 - 0.7;

/* Extra roads framing the station block (the west one passes the TRA station). */
const OUTER_ROADS: Rect[] = [
  rect(-420, 420, TRA_STATION.z0 - TRA_STREET_W, TRA_STATION.z0),
  rect(-420, 420, 140, 149),
  rect(-276, -262, -420, 420),
  rect(262, 276, -420, 420),
];
const ALL_ROADS = [WEST_ROAD, EAST_ROAD, ...OUTER_ROADS];

/** Plain ground under the building and around the car park (not walkable, service areas). */
const SERVICE_GROUND: Rect[] = [
  rect(BUILDING.x0 - 40, BUILDING.x1 + 40, WEST_SIDEWALK.z1, EAST_SIDEWALK.z0),
  rect(EAST_SIDEWALK.x0, EAST_PARKING.x0, EAST_ROAD.z1, EAST_PARKING.z1),
];

/** Ground covered by the elevated drop-off road and its ramps. */
const DROP_OFF_FOOTPRINT = rect(EAST_DECK_ROAD.x0 - EAST_RAMP_LEN, EAST_DECK_ROAD.x1 + EAST_RAMP_LEN, EAST_DECK_ROAD.z0, EAST_DECK_ROAD.z1);
/** Slip lanes joining the foot of both ramps to the east street. */
const RAMP_APRONS: Rect[] = [-1, 1].map((s) => {
  const foot = (s === 1 ? EAST_DECK_ROAD.x1 : EAST_DECK_ROAD.x0) + s * EAST_RAMP_LEN;
  return rect(Math.min(foot - s * 6, foot + s * 30), Math.max(foot - s * 6, foot + s * 30), EAST_DECK_ROAD.z0, EAST_ROAD.z0);
});
const OUTDOOR_BANKS = BANKS.filter((k) => k.outdoor).map((k) => bankFootprint(k));

/** Nothing is planted on roads, under decks or inside buildings. */
const NO_TREES: Rect[] = [...ALL_ROADS, ...SERVICE_GROUND, TRA_STATION, P1_GARAGE, EAST_PARKING, ...RAIL_CORRIDOR, DROP_OFF_FOOTPRINT, ...RAMP_APRONS, EAST_DECK, WEST_DECK, BUS_TERMINAL, ...FOOTBRIDGES, ...OUTDOOR_BANKS, MRT_FOOTPRINT, ...BUILDINGS.map((bd) => bd.r)];

const TREE_SPOTS: { x: number; z: number; s: number }[] = (() => {
  const out: { x: number; z: number; s: number }[] = [];
  const r = prng(5);
  for (let x = -126; x <= 126; x += 9) out.push({ x, z: WEST_PLAZA.z0 - 2.5 + r() * 0.6, s: 0.8 + r() * 0.4 });
  for (let x = -126; x <= 126; x += 10) out.push({ x, z: EAST_PARKING.z1 + 2.5, s: 0.8 + r() * 0.4 });
  for (const zc of [-30, 30]) for (let x = 136; x <= 255; x += 10) out.push({ x, z: zc + (r() - 0.5), s: 0.9 }, { x: -x, z: zc, s: 0.9 });
  for (let z = -90; z <= 100; z += 11) out.push({ x: -258, z, s: 1 }, { x: 258, z, s: 1 }, { x: -136, z: z * 0.6, s: 0.9 });
  for (let i = 0; i < 120; i++) {
    const x = (r() - 0.5) * 900;
    const z = r() < 0.5 ? -120 - r() * 300 : 160 + r() * 300;
    out.push({ x, z, s: 0.8 + r() * 0.7 });
  }
  const kept = out.filter((t) => !NO_TREES.some((k) => inRect(k, t.x, t.z, 1.5)));
  // The planters on the plaza always carry a tree.
  for (const p of PLANTERS) kept.push({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, s: 1 });
  return kept;
})();

/** Street lights, except where a deck, canopy or stair stands above the kerb. */
const LIGHTS = (() => {
  const blocked: Rect[] = [WEST_DECK, EAST_DECK, DROP_OFF_FOOTPRINT, ...RAMP_APRONS, BUS_TERMINAL, TRA_STATION, ...OUTDOOR_BANKS, ...RAIL_CORRIDOR, ...FOOTBRIDGES, ...CROSSWALKS];
  const roads = [WEST_ROAD, EAST_ROAD];
  return STREET_LIGHTS.filter((l) => !blocked.some((k) => inRect(k, l.x, l.z, 1.2))).map((l) => {
    // The arm reaches over the nearest street.
    const road = roads.reduce((best, k) => (Math.abs((k.z0 + k.z1) / 2 - l.z) < Math.abs((best.z0 + best.z1) / 2 - l.z) ? k : best));
    return { ...l, toRoad: (road.z0 + road.z1) / 2 > l.z ? 1 : -1 };
  });
})();

// Layer heights are spaced several centimetres apart so distant views keep
// enough depth precision (no z-fighting between grass, roads and paint).
const ROAD_Y = -0.08;
const PAINT_TOP = -0.045;
const GRASS = rectPlane(rect(-4500, 4500, -4500, 4500), -0.25, 7);

/* ------------------------------------------------------------------ */
/* Traffic lanes                                                       */
/* ------------------------------------------------------------------ */

const WEST_OUTER_Z = (OUTER_ROADS[0].z0 + OUTER_ROADS[0].z1) / 2;

/**
 * Moving traffic (the kerbside lanes of both station streets are left to
 * waiting cars, taxis and buses).
 */
const LANES: { z: number; dir: 1 | -1; cars: number }[] = [
  { z: WEST_ROAD.z1 - 4.2, dir: 1, cars: 6 },
  { z: WEST_ROAD.z1 - 7.0, dir: 1, cars: 6 },
  { z: WEST_ROAD.z1 - 9.8, dir: -1, cars: 6 },
  { z: EAST_ROAD.z0 + 3.8, dir: 1, cars: 6 },
  { z: EAST_ROAD.z0 + 7.4, dir: -1, cars: 6 },
  { z: WEST_OUTER_Z - 2.5, dir: 1, cars: 4 },
  { z: WEST_OUTER_Z + 2.5, dir: -1, cars: 4 },
  { z: 142.5, dir: 1, cars: 4 },
  { z: 146.5, dir: -1, cars: 4 },
];
const ROAD_X = 400;
const DOOR_H = 3.0;
/** Underside of the taxi shelter roof: clear of the entrance signs above the lobby doors. */
const TAXI_ROOF_Y = DOOR_H + 0.75;
/** z of the kerbside (standing) lane of both station streets. */
const WEST_KERB_LANE = WEST_ROAD.z1 - 1.4;
const EAST_KERB_LANE = EAST_ROAD.z0 + 1.4;

function buildGround(b: Buckets<MatKey>) {
  // Base terrain & paved areas (top surfaces at y = 0, roads a little lower).
  for (const r of ALL_ROADS) b.add('asphalt', rectPlane(r, ROAD_Y, 9));
  b.add('plaza', rectPlane(WEST_PLAZA, 0, 3));
  b.add('sidewalk', rectPlane(WEST_SIDEWALK, 0.0, 2.5), rectPlane(EAST_SIDEWALK, 0.0, 2.5));
  b.add('asphalt', rectPlane(EAST_PARKING, ROAD_Y, 9));
  // Slip lanes at the foot of the drop-off ramps (outside the sidewalk only).
  for (const a of RAMP_APRONS) for (const r of rectSubtract(a, [EAST_SIDEWALK])) b.add('asphalt', rectPlane(r, ROAD_Y, 9));
  for (const r of SERVICE_GROUND) b.add('concreteDark', rectPlane(r, -0.02, 4));
  b.add('lobbyFloor', rectPlane(LOBBY_SOUTH, 0.03, 1.2), rectPlane(LOBBY_NORTH, 0.03, 1.2));

  // Curbs along the sidewalk edges, interrupted at crosswalks and at the bus bays.
  const bt = BUS_TERMINAL;
  for (const [walk, zc, road] of [
    [WEST_SIDEWALK, WEST_SIDEWALK.z0, WEST_ROAD],
    [EAST_SIDEWALK, EAST_SIDEWALK.z1, EAST_ROAD],
  ] as const) {
    const cuts: [number, number][] = CROSSWALKS.filter((c) => c.z0 === road.z0).map((c) => [c.x0, c.x1]);
    if (Math.abs(bt.z0 - zc) < 0.5 || Math.abs(bt.z1 - zc) < 0.5) cuts.push([bt.x0, bt.x1]);
    for (const [x0, x1] of cutSpans(walk.x0, walk.x1, cuts)) b.add('curb', box(x0, x1, ROAD_Y, 0.08, zc - 0.15, zc + 0.15));
  }
  // Lane markings: edge lines and dashes between the lanes.
  for (const road of [WEST_ROAD, EAST_ROAD, OUTER_ROADS[0], OUTER_ROADS[1]]) {
    const lanes = LANES.map((l) => l.z).filter((z) => z > road.z0 && z < road.z1).sort((p, q) => p - q);
    for (let i = 0; i < lanes.length - 1; i++) {
      const zc = (lanes[i] + lanes[i + 1]) / 2;
      for (let x = road.x0 + 2; x < road.x1 - 4; x += 10) b.add('whitePaint', box(x, x + 4, ROAD_Y - 0.01, PAINT_TOP, zc - 0.08, zc + 0.08));
    }
    b.add('whitePaint', box(road.x0, road.x1, ROAD_Y - 0.01, PAINT_TOP, road.z0 + 0.4, road.z0 + 0.55), box(road.x0, road.x1, ROAD_Y - 0.01, PAINT_TOP, road.z1 - 0.55, road.z1 - 0.4));
  }
  // Zebra crossings (bars parallel to the traffic, spaced across the road).
  for (const c of CROSSWALKS) for (let z = c.z0 + 0.4; z < c.z1 - 0.3; z += 0.9) b.add('whitePaint', box(c.x0 + 0.2, c.x1 - 0.2, ROAD_Y - 0.01, PAINT_TOP, z, z + 0.45));
  // Parking bay lines.
  for (const r of PARKING_ROWS) {
    const zc = (r.z0 + r.z1) / 2;
    b.add('whitePaint', box(r.x0, r.x1, ROAD_Y - 0.01, PAINT_TOP, zc - 0.06, zc + 0.06));
    for (let x = r.x0; x <= r.x1 + 0.01; x += 2.6) b.add('whitePaint', box(x - 0.06, x + 0.06, ROAD_Y - 0.01, PAINT_TOP, r.z0 + 0.3, r.z1 - 0.3));
  }
  // Planters with low walls.
  for (const p of PLANTERS) {
    b.add('curb', box(p.x0, p.x1, 0, 0.5, p.z0, p.z0 + 0.2), box(p.x0, p.x1, 0, 0.5, p.z1 - 0.2, p.z1));
    b.add('curb', box(p.x0, p.x0 + 0.2, 0, 0.5, p.z0, p.z1), box(p.x1 - 0.2, p.x1, 0, 0.5, p.z0, p.z1));
    b.add('planterSoil', box(p.x0 + 0.2, p.x1 - 0.2, 0, 0.42, p.z0 + 0.2, p.z1 - 0.2));
  }

  // Bus terminal along the building: bays cut into the kerb, canopy cantilevered from the facade.
  if (BUS_STALLS.length > 0) {
    const streetSide = (bt.z0 + bt.z1) / 2 < 0 ? -1 : 1;
    const kerb = streetSide === -1 ? bt.z0 : bt.z1;
    const inner = streetSide === -1 ? Math.max(...BUS_STALLS.map((s) => s.z1)) + 0.3 : Math.min(...BUS_STALLS.map((s) => s.z0)) - 0.3;
    b.add('asphalt', rectPlane(rect(bt.x0, bt.x1, kerb, inner), 0.035, 9));
    b.add('yellowLine', box(bt.x0, bt.x1, 0, 0.07, Math.min(inner, inner - streetSide * 0.15), Math.max(inner, inner - streetSide * 0.15)));
    for (const s of BUS_STALLS) b.add('whitePaint', box(s.x0 - 0.45, s.x0 - 0.35, 0.035, 0.045, Math.min(kerb, inner), Math.max(kerb, inner)));
    b.add('roofPanel', box(bt.x0, bt.x1, 5.0, 5.35, bt.z0, bt.z1));
    b.add('roofEdge', box(bt.x0, bt.x1, 4.85, 5.5, kerb - 0.15, kerb + 0.15));
    const n = Math.max(1, Math.round((bt.x1 - bt.x0) / 13));
    for (let i = 0; i <= n; i++) {
      const x = bt.x0 + ((bt.x1 - bt.x0) * i) / n;
      b.add('whiteSteel', box(x - 0.12, x + 0.12, 4.6, 5.0, bt.z0, bt.z1));
    }
    for (const c of BUS_CANOPY_COLUMNS) b.add('whiteSteel', column(c.x, c.z, 0.28, 0, 5.0, 12));
  }
  // Taxi stand shelter: cantilevered from the lobby front between its doors (no posts in the way).
  const ts = TAXI_STAND;
  const front = ts.z0 >= 0 ? EAST_SIDEWALK.z0 : WEST_SIDEWALK.z1;
  const wall: 1 | -1 = ts.z0 >= 0 ? 1 : -1;
  const outer = wall === 1 ? ts.z1 - 0.2 : ts.z0 + 0.2;
  const tz0 = Math.min(front, outer);
  const tz1 = Math.max(front, outer);
  b.add('roofPanel', box(ts.x0, ts.x1, TAXI_ROOF_Y, TAXI_ROOF_Y + 0.15, tz0, tz1));
  b.add('roofEdge', box(ts.x0, ts.x1, TAXI_ROOF_Y - 0.1, TAXI_ROOF_Y + 0.25, outer - 0.08, outer + 0.08));
  for (let x = ts.x0; x <= ts.x1 + 0.01; x += 6) {
    if (GROUND_DOORS.some((d) => d.wall === wall && Math.abs(d.x - x) < d.width / 2 + 0.4)) continue;
    b.add('whiteSteel', box(x - 0.08, x + 0.08, TAXI_ROOF_Y - 0.3, TAXI_ROOF_Y, tz0, tz1));
  }
  // Street lights (poles).
  for (const l of LIGHTS) {
    b.add('greySteel', column(l.x, l.z, 0.09, 0, 9, 8));
    b.add('greySteel', box(l.x - 0.05, l.x + 0.05, 8.85, 8.95, Math.min(l.z, l.z + l.toRoad * 1.6), Math.max(l.z, l.z + l.toRoad * 1.6)));
  }
  // Tree trunks.
  for (const t of TREE_SPOTS) b.add('trunk', column(t.x, t.z, 0.16 * t.s, 0, 2.6 * t.s, 6));
}

/** Lamp heads glow at night (separate so they can use the emissive material). */
function buildLamps(b: Buckets<MatKey>) {
  for (const l of LIGHTS) {
    const z = l.z + l.toRoad * 1.6;
    b.add('streetLamp', box(l.x - 0.25, l.x + 0.25, 8.7, 8.85, z - 0.35, z + 0.35));
  }
}

/* ------------------------------------------------------------------ */
/* 1F lobbies under the building                                       */
/* ------------------------------------------------------------------ */

const GROUND_BANKS = BANKS.filter((k) => k.lower === Level.Ground && !k.outdoor);
/** Closed core between the two lobbies. */
const CORE = rect(LOBBY_SOUTH.x1, LOBBY_NORTH.x0, Math.min(LOBBY_SOUTH.z0, LOBBY_NORTH.z0), Math.max(LOBBY_SOUTH.z1, LOBBY_NORTH.z1));
/** z of the street front a lobby door stands in (east +1 / west -1). */
const frontZ = (wall: 1 | -1) => (wall === 1 ? EAST_SIDEWALK.z0 : WEST_SIDEWALK.z1);
const isStreetFront = (z: number) => Math.abs(z - frontZ(1)) < 0.3 || Math.abs(z - frontZ(-1)) < 0.3;

function buildBase(b: Buckets<MatKey>) {
  const glassTop = WALL_TOP - 0.6;
  // Glazed street fronts between the doors.
  for (const w of GROUND_WALLS) {
    const z = (w.z0 + w.z1) / 2;
    b.add('facadeGlass', box(w.x0, w.x1, 0, glassTop, z - 0.02, z + 0.02));
    b.add('roofEdge', box(w.x0, w.x1, glassTop, WALL_TOP, z - 0.2, z + 0.2));
    const n = Math.max(1, Math.round((w.x1 - w.x0) / 3));
    for (let i = 0; i <= n; i++) {
      const x = w.x0 + ((w.x1 - w.x0) * i) / n;
      b.add('greySteel', box(x - 0.06, x + 0.06, 0, glassTop, z - 0.1, z + 0.1));
    }
  }
  // Doors: a header, glazing above and the sliding leaves parked at both sides.
  for (const d of GROUND_DOORS) {
    const z = frontZ(d.wall);
    const x0 = d.x - d.width / 2;
    const x1 = d.x + d.width / 2;
    b.add('greySteel', box(x0, x1, DOOR_H, DOOR_H + 0.5, z - 0.12, z + 0.12));
    b.add('facadeGlass', box(x0, x1, DOOR_H + 0.5, glassTop, z - 0.02, z + 0.02));
    b.add('roofEdge', box(x0, x1, glassTop, WALL_TOP, z - 0.2, z + 0.2));
    b.add('glass', box(x0, x0 + 0.5, 0, DOOR_H, z - 0.03, z + 0.03), box(x1 - 0.5, x1, 0, DOOR_H, z - 0.03, z + 0.03));
  }
  // Solid inner walls, standing just outside the walkable lobbies (open where a bank passes through).
  const banks = GROUND_BANKS.map((k) => bankFootprint(k));
  for (const lobby of [LOBBY_SOUTH, LOBBY_NORTH]) {
    for (const e of freeEdges(lobby, banks)) {
      if (e.axis === 'x' && isStreetFront(e.at)) continue;
      b.add('shopWall', edgeBox(e, 0, WALL_TOP, 0.15, 0.15));
    }
  }
  // Core between the lobbies (the banks from the 2F hall come down through it).
  for (const e of freeEdges(CORE, [LOBBY_SOUTH, LOBBY_NORTH])) b.add('shopWall', edgeBox(e, 0, WALL_TOP, 0.15, -0.15));
}

/* ------------------------------------------------------------------ */
/* Multi-storey car park P1                                            */
/* ------------------------------------------------------------------ */

/** Storey height: the second deck is level with the 2F footbridges. */
const GARAGE_STOREY = Y2 / 2;
const GARAGE_DECKS = 4;
const GARAGE_TOP = GARAGE_STOREY * GARAGE_DECKS;
/** Back-to-back parking rows on the roof deck. */
const GARAGE_ROWS: Rect[] = (() => {
  const g = P1_GARAGE;
  const out: Rect[] = [];
  for (let zc = g.z0 + 8; zc + 6 <= g.z1; zc += 16) out.push(rect(g.x0 + 9, g.x1 - 9, zc - 5.5, zc + 5.5));
  return out;
})();

function buildGarage(b: Buckets<MatKey>) {
  const g = P1_GARAGE;
  b.add('concreteDark', rectPlane(g, 0.02, 4));
  for (let level = 1; level <= GARAGE_DECKS; level++) {
    const y = level * GARAGE_STOREY;
    b.add('concrete', rectBox(g, y - 0.4, y));
    // Parapet band, open where a footbridge lands on this deck.
    const landings = Math.abs(y - Y2) < 0.1 ? FOOTBRIDGES : [];
    for (const e of freeEdges(g, landings)) b.add('slabUnder', edgeBox(e, y - 0.5, y + 1.1, 0.1, -0.1));
  }
  // Columns on a regular grid.
  const nx = Math.max(1, Math.round((g.x1 - g.x0) / 14));
  const nz = Math.max(1, Math.round((g.z1 - g.z0) / 16));
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const x = g.x0 + 0.4 + ((g.x1 - g.x0 - 0.8) * i) / nx;
      const z = g.z0 + 0.4 + ((g.z1 - g.z0 - 0.8) * j) / nz;
      b.add('concrete', box(x - 0.35, x + 0.35, 0, GARAGE_TOP - 0.4, z - 0.35, z + 0.35));
    }
  }
  // Stair and lift towers at both ends.
  for (const x of [g.x0, g.x1 - 7]) b.add('shopWall', box(x, x + 7, 0, GARAGE_TOP + 3.2, g.z1 - 6, g.z1));
  // Bay lines on the roof deck.
  for (const r of GARAGE_ROWS) {
    const zc = (r.z0 + r.z1) / 2;
    b.add('whitePaint', box(r.x0, r.x1, GARAGE_TOP, GARAGE_TOP + 0.02, zc - 0.06, zc + 0.06));
    for (let x = r.x0; x <= r.x1 + 0.01; x += 2.6) b.add('whitePaint', box(x - 0.06, x + 0.06, GARAGE_TOP, GARAGE_TOP + 0.02, r.z0 + 0.3, r.z1 - 0.3));
  }
}

/* ------------------------------------------------------------------ */
/* City blocks                                                         */
/* ------------------------------------------------------------------ */

/** City blocks: window texture tinted per building with vertex colours. */
function useCityGeometry() {
  return useMemo(() => {
    const geoms: THREE.BufferGeometry[] = [];
    const c = new THREE.Color();
    for (const bd of BUILDINGS) {
      const g = boxUV(bd.r.x0, bd.r.x1, 0, bd.h, bd.r.z0, bd.r.z1, 1);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const nrm = g.attributes.normal as THREE.BufferAttribute;
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, 0.005, 0.995);
        else {
          const horiz = Math.abs(nrm.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
          uv.setXY(i, horiz / 32, pos.getY(i) / 28);
        }
      }
      c.setHSL(bd.hue, 0.12, 0.62 + (bd.hue % 0.2));
      geoms.push(tint(g, c));
    }
    const merged = mergeColored(geoms);
    return merged;
  }, []);
}

function mergeColored(list: THREE.BufferGeometry[]) {
  // Buckets.merge keeps colour attributes when every geometry has them.
  const b = new Buckets<'x'>();
  b.add('x', ...list);
  return b.build()[0].geometry;
}

function CityBlocks() {
  const geometry = useCityGeometry();
  return <mesh geometry={geometry} material={mats().windowsLit} castShadow receiveShadow matrixAutoUpdate={false} />;
}

/** Name boards on the named city blocks (the TRA station), on the faces towards the HSR station. */
function BlockNames() {
  const sign = useMemo(() => textTexture({ lines: ['臺鐵新烏日站', 'TRA Xinwuri'], bg: '#24313d', fg: '#ffffff', width: 1024, height: 320 }), []);
  const w = 18;
  const h = w / sign.aspect;
  return (
    <group>
      {BUILDINGS.filter((bd) => bd.name).map((bd) => {
        const cx = (bd.r.x0 + bd.r.x1) / 2;
        const cz = (bd.r.z0 + bd.r.z1) / 2;
        // The HSR station lies around the origin: use the two faces looking that way.
        const fx = cx < 0 ? bd.r.x1 + 0.05 : bd.r.x0 - 0.05;
        const fz = cz < 0 ? bd.r.z1 + 0.05 : bd.r.z0 - 0.05;
        return (
          <group key={bd.name}>
            <mesh position={[fx, bd.h - 3.5, cz]} rotation-y={cx < 0 ? Math.PI / 2 : -Math.PI / 2}>
              <planeGeometry args={[w, h]} />
              <meshBasicMaterial map={sign.texture} toneMapped={false} />
            </mesh>
            <mesh position={[cx, bd.h - 3.5, fz]} rotation-y={cz < 0 ? 0 : Math.PI}>
              <planeGeometry args={[w, h]} />
              <meshBasicMaterial map={sign.texture} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Instanced props: trees, parked cars, buses, moving traffic          */
/* ------------------------------------------------------------------ */

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function Trees() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const r = prng(9);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.85 + r() * 0.3;
      pos.setXYZ(i, pos.getX(i) * k * 2.3, pos.getY(i) * k * 2.0 + 3.9, pos.getZ(i) * k * 2.3);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => {
    const mesh = ref.current!;
    const c = new THREE.Color();
    const r = prng(3);
    TREE_SPOTS.forEach((t, i) => {
      tmpQ.setFromAxisAngle(UP, r() * Math.PI * 2);
      tmpS.setScalar(t.s);
      tmpP.set(t.x, 0, t.z);
      mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
      mesh.setColorAt(i, c.setHSL(0.24 + r() * 0.08, 0.38 + r() * 0.15, 0.27 + r() * 0.1));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, TREE_SPOTS.length]} castShadow receiveShadow>
      <meshStandardMaterial roughness={0.95} flatShading />
    </instancedMesh>
  );
}

interface CarSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: THREE.Color;
}

const CAR_COLORS = ['#f2f2f2', '#1c1d20', '#8f959c', '#b8bcc2', '#5d1f22', '#1f3554', '#e3e5e6', '#3b3f45', '#7a6a52'];
const TAXI_COLOR = '#f2c318';

/** Cars that never move: car parks, the taxi rank, kerbside pick-up and drop-off. */
const PARKED: CarSpot[] = (() => {
  const out: CarSpot[] = [];
  const r = prng(21);
  const any = () => new THREE.Color(CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]);
  const rows = (list: Rect[], y: number, fill: number) => {
    for (const row of list) {
      const zc = (row.z0 + row.z1) / 2;
      for (let x = row.x0 + 1.3; x < row.x1 - 1; x += 2.6) {
        for (const side of [-1, 1]) {
          if (r() < fill) out.push({ x, y, z: zc + side * 2.75, yaw: side > 0 ? 0 : Math.PI, color: any() });
        }
      }
    }
  };
  rows(PARKING_ROWS, 0, 0.78);
  rows(GARAGE_ROWS, GARAGE_TOP, 0.5);
  // A kerbside spot must stay clear of the crosswalks, outdoor stairs and deck columns.
  const kerbFree = (x: number, z: number) => ![...CROSSWALKS, ...OUTDOOR_BANKS].some((k) => inRect(k, x, z, 3)) && !GROUND_PIERS.some((k) => Math.abs(k.x - x) < 3 && Math.abs(k.z - z) < 1.6);
  // Taxi queue in the kerbside lane beside the taxi stand.
  const ts = TAXI_STAND;
  for (let x = ts.x0 + 2.5; x < ts.x1; x += 5.2) if (kerbFree(x, EAST_KERB_LANE)) out.push({ x, y: 0, z: EAST_KERB_LANE, yaw: Math.PI / 2, color: new THREE.Color(TAXI_COLOR) });
  // Pick-up cars at the kerb next to the pick-up points.
  for (const p of PORTALS) {
    if (p.tag !== 'pickup') continue;
    const x = p.p.x + (inRect(ts, p.p.x + 6, (ts.z0 + ts.z1) / 2, 8) ? -6 : 6);
    if (kerbFree(x, EAST_KERB_LANE)) out.push({ x, y: 0, z: EAST_KERB_LANE, yaw: Math.PI / 2, color: any() });
  }
  // Waiting cars along the west street, clear of the bus bays.
  for (let x = WEST_SIDEWALK.x0 + 12; x < WEST_SIDEWALK.x1; x += 34) {
    if (x > BUS_TERMINAL.x0 - 6 && x < BUS_TERMINAL.x1 + 6) continue;
    if (kerbFree(x, WEST_KERB_LANE)) out.push({ x, y: 0, z: WEST_KERB_LANE, yaw: -Math.PI / 2, color: any() });
  }
  // Drop-off cars at the kerb of the elevated 2F road.
  const dropLane = EAST_DECK_ROAD.z0 + 1.2;
  for (const p of PORTALS) {
    if (p.tag !== 'drop' || FOOTBRIDGES.some((f) => p.p.x > f.x0 - 3 && p.p.x < f.x1 + 3)) continue;
    out.push({ x: p.p.x, y: Y2 - 0.12, z: dropLane, yaw: Math.PI / 2, color: any() });
  }
  return out;
})();

/** Simple car body (4.5 m long along local z). */
function carGeometries() {
  const body = new THREE.BoxGeometry(1.8, 0.72, 4.45);
  body.translate(0, 0.62, 0);
  const cabin = new THREE.BoxGeometry(1.6, 0.58, 2.4);
  cabin.translate(0, 1.27, -0.2);
  const wheels = new THREE.CylinderGeometry(0.33, 0.33, 1.84, 12);
  wheels.rotateZ(Math.PI / 2);
  const w1 = wheels.clone().translate(0, 0.33, 1.45);
  const w2 = wheels.clone().translate(0, 0.33, -1.45);
  const tyres = new Buckets<'t'>().add('t', w1, w2).build()[0].geometry;
  return { body, cabin, tyres };
}

/** Body, cabin and tyres as three instanced meshes sharing the instance matrices. */
function useCarMeshes() {
  const body = useRef<THREE.InstancedMesh>(null);
  const cabin = useRef<THREE.InstancedMesh>(null);
  const tyres = useRef<THREE.InstancedMesh>(null);
  const g = useMemo(() => carGeometries(), []);
  const render = (count: number) => (
    <group>
      <instancedMesh ref={body} args={[g.body, undefined, count]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.3} metalness={0.5} />
      </instancedMesh>
      <instancedMesh ref={cabin} args={[g.cabin, undefined, count]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#20262d" roughness={0.1} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={tyres} args={[g.tyres, mats().tyre, count]} frustumCulled={false} />
    </group>
  );
  return { body, cabin, tyres, render };
}

function ParkedCars() {
  const { body, cabin, tyres, render } = useCarMeshes();
  useEffect(() => {
    const meshes = [body.current!, cabin.current!, tyres.current!];
    PARKED.forEach((c, i) => {
      tmpQ.setFromAxisAngle(UP, c.yaw);
      tmpM.compose(tmpP.set(c.x, c.y, c.z), tmpQ, tmpS.setScalar(1));
      for (const m of meshes) m.setMatrixAt(i, tmpM);
      body.current!.setColorAt(i, c.color);
    });
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    if (body.current!.instanceColor) body.current!.instanceColor.needsUpdate = true;
  }, [body, cabin, tyres]);
  return render(PARKED.length);
}

interface Mover {
  lane: number;
  x: number;
  speed: number;
  dir: 1 | -1;
  color: THREE.Color;
}

function MovingCars() {
  const { body, cabin, tyres, render } = useCarMeshes();
  const movers = useMemo<Mover[]>(() => {
    const r = prng(44);
    const out: Mover[] = [];
    LANES.forEach((l, lane) => {
      for (let i = 0; i < l.cars; i++)
        out.push({
          lane,
          x: -ROAD_X + ((i + r() * 0.6) / l.cars) * ROAD_X * 2,
          speed: 9 + r() * 5,
          dir: l.dir,
          color: new THREE.Color(CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]),
        });
    });
    return out;
  }, []);

  useEffect(() => {
    movers.forEach((mv, k) => body.current!.setColorAt(k, mv.color));
    for (const m of [body.current!, cabin.current!, tyres.current!]) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (body.current!.instanceColor) body.current!.instanceColor.needsUpdate = true;
  }, [movers, body, cabin, tyres]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const meshes = [body.current, cabin.current, tyres.current];
    if (!meshes[0]) return;
    movers.forEach((mv, k) => {
      mv.x += mv.dir * mv.speed * dt;
      if (mv.x > ROAD_X) mv.x -= ROAD_X * 2;
      if (mv.x < -ROAD_X) mv.x += ROAD_X * 2;
      tmpQ.setFromAxisAngle(UP, mv.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      tmpM.compose(tmpP.set(mv.x, 0, LANES[mv.lane].z), tmpQ, tmpS.setScalar(1));
      for (const m of meshes) m!.setMatrixAt(k, tmpM);
    });
    for (const m of meshes) m!.instanceMatrix.needsUpdate = true;
  });

  return render(movers.length);
}

/** Intercity buses standing at the bays. */
function buildBuses(b: Buckets<MatKey>) {
  for (const s of BUS_STALLS) {
    const zc = (s.z0 + s.z1) / 2;
    b.add('bus', box(s.x0 + 0.1, s.x1 - 0.1, 0.45, 3.35, zc - 1.25, zc + 1.25));
    b.add('gateTop', box(s.x0 + 0.6, s.x1 - 0.3, 1.55, 2.75, zc - 1.27, zc + 1.27), box(s.x1 - 0.12, s.x1 - 0.05, 0.9, 2.8, zc - 1.1, zc + 1.1));
    b.add('orange', box(s.x0 + 0.1, s.x1 - 0.1, 1.2, 1.38, zc - 1.27, zc + 1.27));
    for (const x of [s.x0 + 2.2, s.x1 - 2.6]) {
      const w = new THREE.CylinderGeometry(0.5, 0.5, 2.3, 14);
      w.rotateX(Math.PI / 2);
      w.translate(x, 0.5, zc);
      b.add('tyre', w);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Signs at street level                                               */
/* ------------------------------------------------------------------ */

function GroundSigns() {
  const bankSigns = useMemo(
    () =>
      GROUND_BANKS.map((k) => ({
        key: k.id,
        pos: [k.bottomS - k.sign * 1.0, 3.5, k.perp] as [number, number, number],
        rot: (-k.sign * Math.PI) / 2,
        spec: signSpec('往 2F 車站大廳', 'To Concourse · Tickets · Platforms', '#e8731a'),
      })),
    [],
  );
  return (
    <group>
      <ExitSigns floor="1F" hangTo={LOBBY_CEILING_Y} />
      {bankSigns.map((s) => (
        <Sign key={s.key} position={s.pos} rotationY={s.rot} width={4.6} spec={s.spec} hangTo={LOBBY_CEILING_Y} doubleSided={false} />
      ))}
    </group>
  );
}

/** Terrain, streets, lobbies, car parks, city blocks, trees, parked vehicles. */
export function GroundStatic() {
  return (
    <group>
      <mesh geometry={GRASS} receiveShadow material={mats().grass} />
      <StaticParts build={buildGround} noCast={['asphalt', 'plaza', 'sidewalk', 'whitePaint', 'concreteDark', 'lobbyFloor']} />
      <StaticParts build={buildLamps} cast={false} />
      <StaticParts build={buildBase} />
      <StaticParts build={buildGarage} noCast={['whitePaint']} />
      <CityBlocks />
      <Trees />
      <GroundVehicles />
    </group>
  );
}

/** Parked cars, taxis and buses: shared by both station models. */
export function GroundVehicles() {
  return (
    <group>
      <StaticParts build={buildBuses} />
      <ParkedCars />
    </group>
  );
}

/** Moving traffic and the text at street level (exit signs, name boards). */
export function GroundDynamic() {
  return (
    <group>
      <MovingCars />
      <BlockNames />
      <GroundSigns />
    </group>
  );
}

export function Ground() {
  return (
    <group>
      <GroundStatic />
      <GroundDynamic />
    </group>
  );
}
