/**
 * Primary structure: 1F columns and piers, the 2F concourse slab and curtain
 * wall, the outside decks (west plaza deck, east kerb walkway with the
 * elevated drop-off road, footbridges to the car park), the transfer corridor
 * with its moving walkways, the track deck, viaduct and roof.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import {
  BANKS,
  BRAND,
  BUILDING,
  CONCOURSE_BOX,
  CONCOURSE_CEILING_Y,
  DOORWAYS,
  EAST_CROSSWALK_X,
  EAST_DECK,
  EAST_DECK_ROAD,
  EAST_ROAD,
  EAST_SIDEWALK,
  ELEVATORS,
  FACADE_WALLS,
  FOOTBRIDGES,
  GROUND_PIERS,
  LEVEL_Y,
  Level,
  MOVING_WALKS,
  P1_GARAGE,
  RAIL_CORRIDOR,
  ROOF,
  TRACKS,
  TRAIN,
  TRA_STATION,
  VIADUCT_EXTENT,
  WEST_DECK,
  WEST_ROAD,
  bankFootprint,
  bankSlabOpening,
  inRect,
  rect,
  type Rect,
} from '../../world/layout';
import { rectSubtract } from '../../world/navSource';
import { useApp } from '../../state/store';
import { Buckets, beam, box, boxUV, column, rectBox, rectPlane } from '../geom';
import { textTexture } from '../textures';
import { LevelGroup, useLevelVisible } from '../LevelGroup';
import { StaticParts, edgeBox, freeEdges, type EdgeSpan, type MatKey } from './StaticParts';

const Y2 = LEVEL_Y[Level.Concourse];
const SLAB_2F_BOTTOM = Y2 - 0.7;
const DECK_TOP = 13.4;
const RAIL_Y = TRAIN.railTopY;
/** Track deck: the building envelope plus the parapets. */
const DECK = rect(BUILDING.x0, BUILDING.x1, BUILDING.z0 - 0.5, BUILDING.z1 + 0.5);
const PARAPET_Z = DECK.z1 - 0.2;
const PARAPET_TOP = DECK_TOP + 1.3;

/* ------------------------------------------------------------------ */
/* Roof profile                                                        */
/* ------------------------------------------------------------------ */

const ROOF_XC = (ROOF.x0 + ROOF.x1) / 2;
const ROOF_XH = (ROOF.x1 - ROOF.x0) / 2;

/** Half width of the spindle-shaped roof plan at x. */
export const roofHalf = (x: number) => {
  const k = Math.min(1, Math.abs(x - ROOF_XC) / ROOF_XH);
  return ROOF.halfEnd + (ROOF.halfMid - ROOF.halfEnd) * (1 - k * k);
};

/** Roof profile: height of the roof underside above (x, z); x defaults to the middle of the station. */
export const roofY = (z: number, x = ROOF_XC) => {
  const k = Math.min(1, Math.abs(z) / roofHalf(x));
  return ROOF.peakY - (ROOF.peakY - ROOF.eaveY) * k * k;
};

/* ------------------------------------------------------------------ */
/* Ground-level structure (always visible)                             */
/* ------------------------------------------------------------------ */

function buildSubstructure(b: Buckets<MatKey>) {
  // Main piers of the station frame: up to the 2F slab below the concourse, up to the track deck beyond its ends.
  for (const p of GROUND_PIERS) {
    if (p.kind !== 'station') continue;
    const h = p.size / 2;
    const top = p.x >= CONCOURSE_BOX.x0 && p.x <= CONCOURSE_BOX.x1 ? SLAB_2F_BOTTOM : CONCOURSE_CEILING_Y;
    b.add('concrete', boxUV(p.x - h, p.x + h, 0, top, p.z - h, p.z + h, 3));
  }
  // Viaduct outside the station (piers, girder, parapets).
  for (const s of [-1, 1]) {
    const xa = s === 1 ? BUILDING.x1 : BUILDING.x0;
    const xb = s * VIADUCT_EXTENT;
    const x0 = Math.min(xa, xb);
    const x1 = Math.max(xa, xb);
    b.add('concrete', boxUV(x0, x1, 11.6, DECK_TOP, DECK.z0, DECK.z1, 6));
    b.add('concreteDark', box(x0, x1, DECK_TOP, DECK_TOP + 1.1, DECK.z0, DECK.z0 + 0.4), box(x0, x1, DECK_TOP, DECK_TOP + 1.1, DECK.z1 - 0.4, DECK.z1));
    for (let d = 25; Math.abs(xa) + d <= VIADUCT_EXTENT; d += 35) {
      const px = xa + s * d;
      for (const z of [-14, 0, 14]) b.add('concrete', boxUV(px - 1.1, px + 1.1, 0, 11.6, z - 1.1, z + 1.1, 3));
      b.add('concrete', boxUV(px - 1.3, px + 1.3, 10.4, 11.6, -18, 18, 3));
    }
    // Tracks on the open viaduct.
    for (const t of TRACKS) addTrack(b, t.z, x0, x1, false);
  }
}

function addTrack(b: Buckets<MatKey>, z: number, x0: number, x1: number, detailed: boolean) {
  b.add('trackSlab', box(x0, x1, DECK_TOP, RAIL_Y - 0.2, z - 1.3, z + 1.3));
  const g = 1.435 / 2 + 0.035;
  for (const s of [-1, 1]) {
    b.add('rail', box(x0, x1, RAIL_Y - 0.17, RAIL_Y, z + s * g - 0.035, z + s * g + 0.035));
  }
  if (detailed) {
    for (let x = x0 + 0.3; x < x1; x += 0.65) b.add('sleeper', box(x - 0.12, x + 0.12, RAIL_Y - 0.2, RAIL_Y - 0.14, z - 1.2, z + 1.2));
  }
}

/* ------------------------------------------------------------------ */
/* 2F concourse shell                                                  */
/* ------------------------------------------------------------------ */

const G_OPENINGS = BANKS.filter((k) => k.upper === Level.Concourse && !k.outdoor).map((k) => bankSlabOpening(k));
const P_OPENINGS = BANKS.filter((k) => k.upper === Level.Platform).map((k) => bankSlabOpening(k));
const SHAFTS = ELEVATORS.map((e) => e.shaft);
/** Outdoor banks landing on a 2F deck (they leave a gap in its railing). */
const DECK_BANKS = BANKS.filter((k) => k.upper === Level.Concourse && k.outdoor).map((k) => bankFootprint(k));
/** The footbridges cross the drop-off road at grade; only the part beyond it is a bridge. */
const BRIDGES: Rect[] = FOOTBRIDGES.map((f) => rect(f.x0, f.x1, Math.max(f.z0, EAST_DECK_ROAD.z1), f.z1));
/** Length (along x) of the ramps at both ends of the elevated drop-off road. */
export const EAST_RAMP_LEN = 70;
/** Columns of the 2F decks (obstacles on the ground, so they come from the layout). */
const DECK_PIERS = GROUND_PIERS.filter((p) => p.kind === 'deck');
/** Piers under the ramps of the drop-off road: on the kerb line, just off the sidewalk. */
const RAMP_PIER_Z = EAST_SIDEWALK.z1 + 0.6;
const ROAD_TOP = Y2 - 0.12;
const DOOR_H = 3.0;
const CORRIDOR_H = 3.8;

const overlaps = (a: Rect, c: Rect) => a.x0 < c.x1 && a.x1 > c.x0 && a.z0 < c.z1 && a.z1 > c.z0;

/** Glass balustrade with a handrail along an edge span. */
function addRail(b: Buckets<MatKey>, e: EdgeSpan, y: number, h = 1.1) {
  b.add('glassRail', edgeBox(e, y, y + h, 0.02, -0.06));
  b.add('handrail', edgeBox(e, y + h, y + h + 0.06, 0.04, -0.06));
}

/** Curtain wall along an edge span: glass, mullions and transoms. */
function addGlassWall(b: Buckets<MatKey>, e: EdgeSpan, y0: number, y1: number, pitch: number, transoms: number[]) {
  b.add('facadeGlass', edgeBox(e, y0, y1, 0.02));
  const n = Math.max(1, Math.round((e.s1 - e.s0) / pitch));
  for (let i = 0; i <= n; i++) {
    const s = e.s0 + ((e.s1 - e.s0) * i) / n;
    b.add('greySteel', e.axis === 'x' ? box(s - 0.06, s + 0.06, y0, y1, e.at - 0.12, e.at + 0.12) : box(e.at - 0.12, e.at + 0.12, y0, y1, s - 0.06, s + 0.06));
  }
  for (const t of transoms) b.add('greySteel', edgeBox(e, y0 + t, y0 + t + 0.1, 0.09));
}

function buildConcourseShell(b: Buckets<MatKey>) {
  const top = CONCOURSE_CEILING_Y;
  const box2 = CONCOURSE_BOX;
  // Slab with openings for the banks down to the 1F lobbies, and its edge fascia.
  for (const r of rectSubtract(box2, G_OPENINGS)) b.add('slabUnder', rectBox(r, SLAB_2F_BOTTOM, Y2 - 0.01));
  for (const e of freeEdges(box2, [])) b.add('roofEdge', edgeBox(e, SLAB_2F_BOTTOM - 0.1, Y2, 0.13, 0.15));

  // Curtain wall on the long sides (solid stretches between the doors).
  for (const w of FACADE_WALLS) {
    const z = (w.z0 + w.z1) / 2;
    addGlassWall(b, { axis: 'x', at: z, s0: w.x0, s1: w.x1, out: z > 0 ? 1 : -1 }, Y2, top, 3, [1.35, 2.7, 4.05]);
  }
  // End walls.
  for (const e of freeEdges(box2, []).filter((k) => k.axis === 'z')) addGlassWall(b, e, Y2, top, 3, [1.35, 2.7, 4.05]);
  // Doorways: granite piers on both sides and a glazed header above the doors.
  for (const d of DOORWAYS) {
    const z = d.wall * box2.z1;
    const x0 = d.x - d.width / 2;
    const x1 = d.x + d.width / 2;
    b.add('concreteDark', boxUV(x0 - 0.7, x0, Y2, top, z - 0.35, z + 0.35, 2), boxUV(x1, x1 + 0.7, Y2, top, z - 0.35, z + 0.35, 2));
    b.add('greySteel', box(x0, x1, Y2 + DOOR_H, Y2 + DOOR_H + 0.5, z - 0.12, z + 0.12));
    b.add('facadeGlass', box(x0, x1, Y2 + DOOR_H + 0.5, top, z - 0.02, z + 0.02));
    // Sliding door leaves parked at both sides of the opening.
    b.add('glass', box(x0, x0 + 0.5, Y2, Y2 + DOOR_H, z - 0.03, z + 0.03), box(x1 - 0.5, x1, Y2, Y2 + DOOR_H, z - 0.03, z + 0.03));
  }

  buildWestDeck(b);
  buildEastDeck(b);
  buildFootbridges(b);
  buildCorridor(b);
}

/** 2F plaza deck in front of the west exits. */
function buildWestDeck(b: Buckets<MatKey>) {
  const d = WEST_DECK;
  b.add('slabUnder', rectBox(d, SLAB_2F_BOTTOM, Y2 - 0.01));
  b.add('plaza', rectPlane(d, Y2, 3));
  for (const e of freeEdges(d, [CONCOURSE_BOX, ...DECK_BANKS])) {
    addRail(b, e, Y2);
    b.add('roofEdge', edgeBox(e, SLAB_2F_BOTTOM - 0.1, Y2 + 0.12, 0.1, 0.1));
  }
  // Deck columns (the deck bridges the street below) with a cross beam per row.
  const piers = DECK_PIERS.filter((k) => inRect(d, k.x, k.z, 1));
  for (const p of piers) b.add('concrete', column(p.x, p.z, p.size / 2, 0, SLAB_2F_BOTTOM - 0.5, 14));
  for (const z of new Set(piers.map((k) => k.z))) b.add('concrete', box(d.x0 + 0.3, d.x1 - 0.3, SLAB_2F_BOTTOM - 0.5, SLAB_2F_BOTTOM, z - 0.35, z + 0.35));
}

/** East side: kerb walkway, elevated drop-off road on piers, ramps at both ends. */
function buildEastDeck(b: Buckets<MatKey>) {
  const d = EAST_DECK;
  const road = EAST_DECK_ROAD;
  b.add('slabUnder', rectBox(d, SLAB_2F_BOTTOM, Y2 - 0.01));
  b.add('sidewalk', rectPlane(d, Y2, 2.5));
  for (const e of freeEdges(d, [CONCOURSE_BOX, road])) addRail(b, e, Y2);
  // Yellow kerb line where the walkway meets the road.
  for (const e of freeEdges(road, [...BRIDGES]).filter((k) => k.axis === 'x' && k.out === -1)) {
    const x0 = Math.max(e.s0, d.x0);
    const x1 = Math.min(e.s1, d.x1);
    if (x1 > x0) b.add('yellowLine', box(x0, x1, ROAD_TOP, Y2 + 0.004, e.at - 0.15, e.at));
  }

  // Road slab and surface.
  b.add('concrete', rectBox(road, SLAB_2F_BOTTOM - 0.2, ROAD_TOP - 0.01));
  b.add('asphalt', rectPlane(road, ROAD_TOP, 9));
  const zc = (road.z0 + road.z1) / 2;
  for (let x = road.x0 + 2; x < road.x1 - 4; x += 10) b.add('whitePaint', box(x, x + 4, ROAD_TOP, ROAD_TOP + 0.02, zc - 0.07, zc + 0.07));
  // Zebra crossings where the footbridges meet the walkway.
  for (const f of FOOTBRIDGES) {
    for (let z = road.z0 + 0.4; z < road.z1 - 0.3; z += 0.9) b.add('whitePaint', box(f.x0 + 0.2, f.x1 - 0.2, ROAD_TOP, ROAD_TOP + 0.02, z, z + 0.45));
  }
  // Parapets along the road edges that have no walkway or bridge.
  for (const e of freeEdges(road, [d, ...BRIDGES]).filter((k) => k.axis === 'x')) {
    b.add('concrete', edgeBox(e, ROAD_TOP, ROAD_TOP + 0.95, 0.12, -0.12));
  }
  // Columns under the road, with a crosshead per pair.
  for (const p of DECK_PIERS.filter((k) => inRect(road, k.x, k.z, 1))) {
    b.add('concrete', column(p.x, p.z, p.size / 2, 0, ROAD_TOP - 1.2, 14));
    b.add('concrete', box(p.x - 0.55, p.x + 0.55, ROAD_TOP - 1.2, ROAD_TOP - 0.3, road.z0 + 0.3, road.z1 - 0.3));
  }
  // The ramps stand on single piers on the kerb line, clear of the sidewalk and the crosswalks.
  const pier = (x: number, deckY: number) => {
    b.add('concrete', column(x, RAMP_PIER_Z, 0.4, 0, deckY - 1.2, 14));
    b.add('concrete', box(x - 0.55, x + 0.55, deckY - 1.2, deckY - 0.3, road.z0 + 0.3, road.z1 - 0.3));
  };

  // Ramps down to street level at both ends.
  const w = road.z1 - road.z0;
  for (const s of [-1, 1] as const) {
    const xTop = s === 1 ? road.x1 : road.x0;
    const xBottom = xTop + s * EAST_RAMP_LEN;
    const at = (x: number, dy: number, z: number) => new THREE.Vector3(x, ROAD_TOP * (1 - Math.abs(x - xTop) / EAST_RAMP_LEN) + dy, z);
    const [xa, xb] = s === 1 ? [xTop, xBottom] : [xBottom, xTop];
    b.add('concrete', beam(at(xa, -0.36, zc), at(xb, -0.36, zc), w, 0.6));
    b.add('asphalt', beam(at(xa, -0.03, zc), at(xb, -0.03, zc), w - 0.5, 0.06));
    for (const z of [road.z0 + 0.12, road.z1 - 0.12]) b.add('concrete', beam(at(xa, 0.45, z), at(xb, 0.45, z), 0.24, 0.95));
    for (let dist = 14; dist < EAST_RAMP_LEN; dist += 14) {
      const x = xTop + s * dist;
      const y = at(x, 0, zc).y;
      if (y > 2.4 && !EAST_CROSSWALK_X.some((k) => Math.abs(k - x) < 3.5)) pier(x, y);
    }
  }
}

/** Footbridges from the drop-off road to the multi-storey car park. */
function buildFootbridges(b: Buckets<MatKey>) {
  for (const f of BRIDGES) {
    b.add('slabUnder', rectBox(f, SLAB_2F_BOTTOM + 0.2, Y2 - 0.01));
    b.add('concourseFloor', rectPlane(f, Y2, 1.2));
    for (const e of freeEdges(f, [EAST_DECK_ROAD, P1_GARAGE])) addRail(b, e, Y2, 1.3);
    // Pier just beyond the street, with a pair of outward-leaning masts and stays.
    const zEnd = Math.min(f.z1, P1_GARAGE.z0);
    const zm = Math.min(Math.max(EAST_ROAD.z1 + 1.2, f.z0 + 1), zEnd - 1);
    const xc = (f.x0 + f.x1) / 2;
    b.add('concrete', column(xc, zm, 0.5, 0, SLAB_2F_BOTTOM + 0.2, 14));
    for (const s of [-1, 1]) {
      const edge = s === 1 ? f.x1 : f.x0;
      const foot = new THREE.Vector3(edge + s * 0.2, Y2 - 0.3, zm);
      const tip = new THREE.Vector3(edge + s * 1.8, Y2 + 9, zm);
      b.add('whiteSteel', beam(foot, tip, 0.32, 0.32));
      for (const z of [f.z0 + 1.5, zEnd - 1.5]) b.add('whiteSteel', beam(tip, new THREE.Vector3(edge, Y2 + 1.3, z), 0.07, 0.07));
    }
  }
}

/** Enclosed, glazed transfer corridor on piers, with its moving walkways. */
function buildCorridor(b: Buckets<MatKey>) {
  const roads = [WEST_ROAD, EAST_ROAD];
  RAIL_CORRIDOR.forEach((r, i) => {
    b.add('slabUnder', rectBox(r, SLAB_2F_BOTTOM, Y2 - 0.01));
    b.add('concourseFloor', rectPlane(r, Y2, 1.2));
    const others = RAIL_CORRIDOR.filter((_, k) => k !== i);
    for (const e of freeEdges(r, [CONCOURSE_BOX, TRA_STATION, ...others])) {
      addGlassWall(b, e, Y2, Y2 + CORRIDOR_H, 4, [1.1, 2.4]);
      b.add('roofEdge', edgeBox(e, SLAB_2F_BOTTOM - 0.1, Y2 + 0.1, 0.1, 0.1));
    }
    // Piers under the centre line, clear of the streets.
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const len = alongX ? r.x1 - r.x0 : r.z1 - r.z0;
    const n = Math.max(1, Math.round(len / 12));
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) / n;
      const x = alongX ? r.x0 + len * s : (r.x0 + r.x1) / 2;
      const z = alongX ? (r.z0 + r.z1) / 2 : r.z0 + len * s;
      if (roads.some((road) => inRect(road, x, z, 1))) continue;
      b.add('whiteSteel', column(x, z, 0.4, 0, SLAB_2F_BOTTOM, 14));
      b.add('whiteSteel', alongX ? box(x - 0.3, x + 0.3, SLAB_2F_BOTTOM - 0.5, SLAB_2F_BOTTOM, r.z0 + 0.4, r.z1 - 0.4) : box(r.x0 + 0.4, r.x1 - 0.4, SLAB_2F_BOTTOM - 0.5, SLAB_2F_BOTTOM, z - 0.3, z + 0.3));
    }
  });
  // Moving walkways: flush belts with low skirts and comb plates (people walk across them).
  for (const w of MOVING_WALKS) {
    const alongX = w.x1 - w.x0 >= w.z1 - w.z0;
    /** Box given along / across coordinates of the walkway. */
    const wb = (a0: number, a1: number, y0: number, y1: number, c0: number, c1: number) => (alongX ? box(a0, a1, y0, y1, c0, c1) : box(c0, c1, y0, y1, a0, a1));
    const [a0, a1] = alongX ? [w.x0, w.x1] : [w.z0, w.z1];
    const [c0, c1] = alongX ? [w.z0, w.z1] : [w.x0, w.x1];
    b.add('darkMetal', wb(a0 + 0.4, a1 - 0.4, Y2, Y2 + 0.015, c0 + 0.15, c1 - 0.15));
    b.add('combPlate', wb(a0, a0 + 0.4, Y2, Y2 + 0.02, c0 + 0.15, c1 - 0.15), wb(a1 - 0.4, a1, Y2, Y2 + 0.02, c0 + 0.15, c1 - 0.15));
    b.add('skirt', wb(a0, a1, Y2, Y2 + 0.12, c0, c0 + 0.15), wb(a0, a1, Y2, Y2 + 0.12, c1 - 0.15, c1));
    for (let a = a0 + 2; a < a1 - 1; a += 4) b.add('yellowLine', wb(a, a + 0.08, Y2 + 0.015, Y2 + 0.018, c0 + 0.15, c1 - 0.15));
  }
}

/** Roofs over the outside parts of the 2F level (hidden with the platform level, so the interiors stay visible). */
function buildConcourseCovers(b: Buckets<MatKey>) {
  for (const r of RAIL_CORRIDOR) {
    b.add('roofPanel', rectBox(r, Y2 + CORRIDOR_H, Y2 + CORRIDOR_H + 0.3, 0.4));
  }
  // Flat steel-and-glass canopies over the doors that open onto a deck.
  for (const d of DOORWAYS) {
    const z = d.wall * CONCOURSE_BOX.z1;
    if (RAIL_CORRIDOR.some((r) => inRect(r, d.x, z + d.wall))) continue;
    const deck = [WEST_DECK, EAST_DECK].find((k) => inRect(k, d.x, z + d.wall));
    const depth = Math.min(5, deck ? deck.z1 - deck.z0 - 0.3 : 3);
    const x0 = d.x - d.width / 2 - 1.2;
    const x1 = d.x + d.width / 2 + 1.2;
    const za = z + d.wall * 0.2;
    const zb = z + d.wall * depth;
    const y = Y2 + DOOR_H + 0.7;
    b.add('roofGlass', box(x0, x1, y + 0.2, y + 0.24, Math.min(za, zb), Math.max(za, zb)));
    for (const x of [x0, d.x, x1]) b.add('whiteSteel', box(x - 0.08, x + 0.08, y, y + 0.2, Math.min(za, zb), Math.max(za, zb)));
    b.add('whiteSteel', box(x0, x1, y, y + 0.2, zb - d.wall * 0.08 - 0.08, zb - d.wall * 0.08 + 0.08));
  }
}

/** Light strips on the concourse ceiling. */
function buildConcourseLights(b: Buckets<MatKey>) {
  const y = CONCOURSE_CEILING_Y - 0.02;
  const voids = [...P_OPENINGS, ...SHAFTS];
  for (let z = -21; z <= 21; z += 6) {
    for (let x = CONCOURSE_BOX.x0 + 4; x + 9 < CONCOURSE_BOX.x1; x += 13) {
      const r = rect(x, x + 9, z - 0.25, z + 0.25);
      if (voids.some((v) => overlaps(v, r))) continue;
      b.add('lightPanel', rectBox(r, y - 0.04, y));
    }
  }
}

/* ------------------------------------------------------------------ */
/* Track deck & platform-level envelope                                */
/* ------------------------------------------------------------------ */

function buildDeck(b: Buckets<MatKey>) {
  for (const r of rectSubtract(DECK, [...P_OPENINGS, ...SHAFTS])) b.add('slabUnder', rectBox(r, CONCOURSE_CEILING_Y, DECK_TOP));
  for (const t of TRACKS) addTrack(b, t.z, DECK.x0, DECK.x1, t.stops);
  // Parapet band along the long sides; the platform level above it is open.
  for (const s of [-1, 1]) {
    const z = s * PARAPET_Z;
    b.add('concrete', box(DECK.x0, DECK.x1, DECK_TOP, PARAPET_TOP, z - 0.2, z + 0.2));
    b.add('roofEdge', box(DECK.x0, DECK.x1, CONCOURSE_CEILING_Y - 0.4, PARAPET_TOP, z + s * 0.2, z + s * 0.35));
  }
  // Screen walls between the platform tracks and the through tracks.
  const through = TRACKS.filter((t) => !t.stops);
  for (const t of through) {
    const inner = TRACKS.filter((k) => k.stops && Math.sign(k.z) === Math.sign(t.z)).sort((p, q) => Math.abs(p.z) - Math.abs(q.z))[0];
    if (!inner) continue;
    const z = (t.z + inner.z) / 2;
    b.add('concreteDark', box(DECK.x0, DECK.x1, DECK_TOP, DECK_TOP + 1.5, z - 0.1, z + 0.1));
    b.add('facadeGlass', box(DECK.x0, DECK.x1, DECK_TOP + 1.5, DECK_TOP + 3.3, z - 0.02, z + 0.02));
    b.add('greySteel', box(DECK.x0, DECK.x1, DECK_TOP + 3.3, DECK_TOP + 3.42, z - 0.08, z + 0.08));
  }
}

/* ------------------------------------------------------------------ */
/* Roof                                                                */
/* ------------------------------------------------------------------ */

const ROOF_NX = 34;
const ROOF_NZ = 8;
const roofX = (i: number) => ROOF.x0 + ((ROOF.x1 - ROOF.x0) * i) / ROOF_NX;

/**
 * One half of the roof (side = ±1): a shallow shell between the open strip
 * over the through tracks and the curved eave of the spindle-shaped plan.
 */
function roofShell(side: 1 | -1, thickness: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const cols = ROOF_NZ + 1;
  for (const layer of [0, 1]) {
    for (let i = 0; i <= ROOF_NX; i++) {
      const x = roofX(i);
      const hw = roofHalf(x);
      for (let j = 0; j <= ROOF_NZ; j++) {
        const z = side * (ROOF.gapHalf + ((hw - ROOF.gapHalf) * j) / ROOF_NZ);
        pos.push(x, roofY(z, x) + layer * thickness, z);
        uv.push(x / 4, z / 4);
      }
    }
  }
  const upper = (ROOF_NX + 1) * cols;
  for (let i = 0; i < ROOF_NX; i++) {
    for (let j = 0; j < ROOF_NZ; j++) {
      const a = i * cols + j;
      const c = a + cols;
      const d = a + 1;
      const e = c + 1;
      // The underside faces down, the top faces up (winding depends on the side).
      if (side === 1) idx.push(a, c, d, c, e, d, upper + a, upper + d, upper + c, upper + c, upper + d, upper + e);
      else idx.push(a, d, c, c, d, e, upper + a, upper + c, upper + d, upper + c, upper + e, upper + d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Fascia along the curved eaves. */
function addEaves(b: Buckets<MatKey>, h: number) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < ROOF_NX; i++) {
      const xa = roofX(i);
      const xb = roofX(i + 1);
      const y = ROOF.eaveY - 0.6 + h / 2;
      b.add('roofEdge', beam(new THREE.Vector3(xa, y, s * roofHalf(xa)), new THREE.Vector3(xb, y, s * roofHalf(xb)), 0.4, h));
    }
  }
}

function buildRoofShell(b: Buckets<MatKey>) {
  b.add('roofPanel', roofShell(1, 0.35), roofShell(-1, 0.35));
  addEaves(b, 1.05);
}

function buildRoofFrame(b: Buckets<MatKey>) {
  const v = (x: number, z: number, dy: number) => new THREE.Vector3(x, roofY(z, x) + dy, z);
  // Arched trusses across the full width (bare over the through tracks).
  for (let i = 0; i <= ROOF_NX; i++) {
    const x = roofX(i);
    const hw = roofHalf(x);
    for (let k = 0; k < 20; k++) b.add('whiteSteel', beam(v(x, -hw + (2 * hw * k) / 20, -0.35), v(x, -hw + (2 * hw * (k + 1)) / 20, -0.35), 0.35, 0.7));
  }
  // Purlins following the spindle plan, and bracing in the open centre strip.
  for (let i = 0; i < ROOF_NX; i++) {
    const xa = roofX(i);
    const xb = roofX(i + 1);
    for (const s of [-1, 1]) {
      for (let j = 0; j <= 6; j++) {
        const za = s * (ROOF.gapHalf + ((roofHalf(xa) - ROOF.gapHalf) * j) / 6);
        const zb = s * (ROOF.gapHalf + ((roofHalf(xb) - ROOF.gapHalf) * j) / 6);
        b.add('whiteSteel', beam(v(xa, za, -0.15), v(xb, zb, -0.15), 0.2, 0.24));
      }
      b.add('whiteSteel', beam(v(xa, -s * ROOF.gapHalf, -0.3), v(xb, s * ROOF.gapHalf, -0.3), 0.14, 0.14));
    }
    b.add('whiteSteel', beam(v(xa, 0, -0.15), v(xb, 0, -0.15), 0.2, 0.24));
  }
  // V-struts from corbels on the parapets, and posts beside the through tracks.
  const postZ = ROOF.gapHalf - 0.9;
  for (let i = 1; i < ROOF_NX; i += 2) {
    const x = roofX(i);
    for (const s of [-1, 1]) {
      const z = s * PARAPET_Z;
      b.add('concrete', box(x - 0.6, x + 0.6, PARAPET_TOP - 0.6, PARAPET_TOP + 0.25, z - 0.45, z + 0.45));
      for (const dx of [-5, 5]) {
        const zt = s * Math.min(roofHalf(x + dx) - 1.5, PARAPET_Z + 4);
        b.add('whiteSteel', beam(new THREE.Vector3(x, PARAPET_TOP + 0.2, z), v(x + dx, zt, -0.5), 0.28, 0.28));
      }
      b.add('whiteSteel', column(x, s * postZ, 0.16, DECK_TOP, roofY(postZ, x) - 0.4, 10));
    }
  }
  addEaves(b, 0.8);
}

/* ------------------------------------------------------------------ */
/* Station name (text only)                                            */
/* ------------------------------------------------------------------ */

function StationName() {
  const sign = useMemo(
    () =>
      textTexture({
        lines: [BRAND.stationName, BRAND.stationNameEn],
        bg: '#f3f4f5',
        fg: '#1d2733',
        accent: BRAND.accent,
        width: 1600,
        height: 360,
        subScale: 0.45,
      }),
    [],
  );
  // Fits the parapet band above the 2F curtain wall, over the central hall.
  const h = PARAPET_TOP - CONCOURSE_CEILING_Y;
  const w = h * sign.aspect;
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, (PARAPET_TOP + CONCOURSE_CEILING_Y) / 2, s * (PARAPET_Z + 0.38)]} rotation-y={s === 1 ? 0 : Math.PI}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial map={sign.texture} roughness={0.5} emissive="#ffffff" emissiveMap={sign.texture} emissiveIntensity={0.25} />
        </mesh>
      ))}
    </group>
  );
}

const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/**
 * Invisible shadow casters for slabs that the level cut-away hides, so the
 * interiors below keep their shade.
 */
function ShadowProxy({ level, y0, y1 }: { level: number; y0: number; y1: number }) {
  const visible = !useLevelVisible(level);
  const r = level === 1 ? CONCOURSE_BOX : DECK;
  return (
    <mesh visible={visible} castShadow material={proxyMat} position={[(r.x0 + r.x1) / 2, (y0 + y1) / 2, (r.z0 + r.z1) / 2]}>
      <boxGeometry args={[r.x1 - r.x0, y1 - y0, r.z1 - r.z0]} />
    </mesh>
  );
}

/** Shadow casters standing in for the floor slabs while the level cut-away hides them. */
export function SlabShadowProxies() {
  return (
    <>
      <ShadowProxy level={1} y0={SLAB_2F_BOTTOM} y1={Y2 - 0.05} />
      <ShadowProxy level={2} y0={CONCOURSE_CEILING_Y} y1={DECK_TOP} />
    </>
  );
}

/** Structure, envelope, decks and roof (replaced by the alternative station model). */
export function BuildingStatic() {
  const roofMode = useApp((s) => s.roofMode);
  return (
    <group>
      <StaticParts build={buildSubstructure} />
      <SlabShadowProxies />
      <LevelGroup level={1}>
        <StaticParts build={buildConcourseShell} />
      </LevelGroup>
      <LevelGroup level={2}>
        <StaticParts build={buildConcourseCovers} noCast={['roofPanel']} />
        <StaticParts build={buildConcourseLights} cast={false} receive={false} />
        <StaticParts build={buildDeck} />
      </LevelGroup>
      <LevelGroup level={3}>
        {roofMode === 'full' && <StaticParts build={buildRoofShell} noCast={['roofPanel']} />}
        {roofMode !== 'off' && <StaticParts build={buildRoofFrame} noCast={['whiteSteel']} />}
      </LevelGroup>
    </group>
  );
}

/** Text carried by the building itself. */
export function BuildingDynamic() {
  return (
    <LevelGroup level={2}>
      <StationName />
    </LevelGroup>
  );
}

export function Building() {
  return (
    <group>
      <BuildingStatic />
      <BuildingDynamic />
    </group>
  );
}
