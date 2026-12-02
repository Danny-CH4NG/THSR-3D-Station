/**
 * Transfer points around the station: the elevated Taichung MRT Green Line
 * terminus beside TRA Xinwuri in the south-west (with shuttling two-car
 * trains), intercity bus bay numbers along the west side of the building,
 * city bus stops on the east layby, the taxi rank sign, public bike docks
 * and street-level wayfinding. Text-only names, no operator logos.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { frames } from '../../sim/client';
import { BIKE_DOCKS, BUS_BAYS, BUS_TERMINAL, PORTALS, TAXI_STAND, TRA_STATION, rect, rectCenter, type Rect } from '../../world/layout';
import { Buckets, box, column } from '../geom';
import { mats } from '../materials';
import { Sign, signSpec } from './Signs';
import { StaticParts, type MatKey } from './StaticParts';

/* ------------------------------------------------------------------ */
/* MRT Green Line (elevated), terminus beside TRA Xinwuri              */
/* ------------------------------------------------------------------ */

/** Headway and motion of the shuttling Green Line trains (sim seconds). */
const MRT_HEADWAY = 420;
const MRT_RUN = 45;
const MRT_DWELL = 35;
const MRT_REACH = 360;

/** Width of the street between the TRA station and the MRT station (see Ground.tsx). */
export const TRA_STREET_W = 12;
/** The line runs parallel to the HSR, on the far (west) side of the TRA station. */
const MRT_Z = TRA_STATION.z0 - TRA_STREET_W - 10;
const MRT_TRACKS = [MRT_Z - 2, MRT_Z + 2];
const MRT_DECK = 11;
const MRT_STATION = { x0: TRA_STATION.x0 + 4, x1: TRA_STATION.x1 + 15 };
const MRT_STOP_X = (MRT_STATION.x0 + MRT_STATION.x1) / 2;
/** The line arrives from the south and ends just beyond the station. */
const VIADUCT = { x0: MRT_STOP_X - MRT_REACH - 30, x1: MRT_STATION.x1 + 3 };
/** Station box edges: towards the TRA station / away from it. */
const MRT_Z_NEAR = MRT_Z + 7.5;
const MRT_Z_FAR = MRT_Z - 7.5;
/** Ground occupied by the MRT viaduct and station (kept free of trees). */
export const MRT_FOOTPRINT: Rect = rect(VIADUCT.x0, VIADUCT.x1, MRT_Z_FAR - 2, MRT_Z_NEAR + 2);
/** Enclosed link from the TRA station hall to the MRT concourse. */
const MRT_LINK = rect(MRT_STOP_X - 5, MRT_STOP_X + 5, MRT_Z_NEAR + 1, TRA_STATION.z0);

function buildMrt(b: Buckets<MatKey>) {
  // Viaduct deck, parapets and piers.
  b.add('concrete', box(VIADUCT.x0, VIADUCT.x1, MRT_DECK - 1.6, MRT_DECK, MRT_Z - 4.5, MRT_Z + 4.5));
  b.add('slabUnder', box(VIADUCT.x0, VIADUCT.x1, MRT_DECK, MRT_DECK + 1.1, MRT_Z - 4.5, MRT_Z - 4.2), box(VIADUCT.x0, VIADUCT.x1, MRT_DECK, MRT_DECK + 1.1, MRT_Z + 4.2, MRT_Z + 4.5));
  // Buffer stop wall at the end of the line.
  b.add('concreteDark', box(VIADUCT.x1 - 0.5, VIADUCT.x1, MRT_DECK, MRT_DECK + 1.6, MRT_Z - 4.5, MRT_Z + 4.5));
  for (let x = MRT_STATION.x0 - 27; x > VIADUCT.x0; x -= 30) {
    b.add('concrete', column(x, MRT_Z, 1.1, 0, MRT_DECK - 1.6, 14));
    b.add('concrete', box(x - 1.2, x + 1.2, MRT_DECK - 2.6, MRT_DECK - 1.6, MRT_Z - 3.5, MRT_Z + 3.5));
  }
  for (const z of MRT_TRACKS) {
    b.add('trackSlab', box(VIADUCT.x0, VIADUCT.x1 - 0.5, MRT_DECK, MRT_DECK + 0.25, z - 1.3, z + 1.3));
    b.add('rail', box(VIADUCT.x0, VIADUCT.x1 - 0.5, MRT_DECK + 0.25, MRT_DECK + 0.4, z - 0.76, z - 0.7), box(VIADUCT.x0, VIADUCT.x1 - 0.5, MRT_DECK + 0.25, MRT_DECK + 0.4, z + 0.7, z + 0.76));
  }
  // Station: side platforms, concourse box below, roof, glass sides.
  const { x0, x1 } = MRT_STATION;
  const zN = MRT_Z_NEAR;
  const zS = MRT_Z_FAR;
  b.add('concrete', box(x0, x1, MRT_DECK - 7, MRT_DECK - 1.6, zS - 1, zN + 1));
  b.add('facadeGlass', box(x0, x1, MRT_DECK - 6.5, MRT_DECK - 2, zS - 1.05, zS - 0.95), box(x0, x1, MRT_DECK - 6.5, MRT_DECK - 2, zN + 0.95, zN + 1.05));
  for (const x of [x0 + 4, (x0 + x1) / 2, x1 - 4]) for (const z of [zS, zN]) b.add('concrete', column(x, z, 0.9, 0, MRT_DECK - 7, 12));
  for (const [za, zb] of [
    [zS, MRT_TRACKS[0] - 1.5],
    [MRT_TRACKS[1] + 1.5, zN],
  ]) {
    b.add('platformFloor', box(x0 + 2, x1 - 2, MRT_DECK - 0.4, MRT_DECK + 1.1, za, zb));
    const south = za < MRT_Z;
    b.add('yellowLine', box(x0 + 2, x1 - 2, MRT_DECK + 1.1, MRT_DECK + 1.12, south ? zb - 0.6 : za + 0.3, south ? zb - 0.3 : za + 0.6));
    // Half-height platform screen doors.
    const edge = south ? zb - 0.1 : za + 0.1;
    b.add('glassRail', box(x0 + 6, x1 - 6, MRT_DECK + 1.1, MRT_DECK + 2.6, edge - 0.04, edge + 0.04));
  }
  b.add('roofPanel', box(x0, x1, MRT_DECK + 7.2, MRT_DECK + 7.6, zS - 1.5, zN + 1.5));
  b.add('roofEdge', box(x0, x1, MRT_DECK + 6.8, MRT_DECK + 7.8, zS - 1.7, zS - 1.5), box(x0, x1, MRT_DECK + 6.8, MRT_DECK + 7.8, zN + 1.5, zN + 1.7));
  for (let x = x0 + 2; x <= x1 - 2; x += 10) for (const z of [zS + 0.4, zN - 0.4]) b.add('whiteSteel', column(x, z, 0.18, MRT_DECK + 1.1, MRT_DECK + 7.2, 10));
  // Link bridge over the street from the TRA station hall to the MRT concourse.
  const l = MRT_LINK;
  b.add('slabUnder', box(l.x0, l.x1, MRT_DECK - 6, MRT_DECK - 5.5, l.z0, l.z1));
  b.add('facadeGlass', box(l.x0, l.x0 + 0.05, MRT_DECK - 5.5, MRT_DECK - 2, l.z0, l.z1), box(l.x1 - 0.05, l.x1, MRT_DECK - 5.5, MRT_DECK - 2, l.z0, l.z1));
  b.add('roofPanel', box(l.x0, l.x1, MRT_DECK - 2, MRT_DECK - 1.7, l.z0, l.z1));
}

const CAR_LEN = 22;
const CAR_GAP = 0.8;

function mrtTrainGeometry() {
  const b = new Buckets<'mrt' | 'mrtStripe' | 'gateTop' | 'darkMetal'>();
  for (const c of [-1, 1]) {
    const cx = c * (CAR_LEN + CAR_GAP) * 0.5;
    const x0 = cx - CAR_LEN / 2;
    const x1 = cx + CAR_LEN / 2;
    b.add('mrt', box(x0, x1, 0.9, 3.7, -1.45, 1.45));
    b.add('mrtStripe', box(x0, x1, 1.1, 1.4, -1.47, 1.47), box(x0, x1, 3.35, 3.5, -1.47, 1.47));
    b.add('gateTop', box(x0 + 0.8, x1 - 0.8, 2.0, 3.1, -1.48, 1.48));
    b.add('darkMetal', box(x0 + 1.5, x1 - 1.5, 0.25, 0.9, -1.2, 1.2));
    // Cab windows at the outer ends.
    const end = c === -1 ? x0 : x1;
    b.add('gateTop', box(Math.min(end, end + c * 0.05), Math.max(end, end + c * 0.05), 2.0, 3.2, -1.2, 1.2));
  }
  return b.build();
}

/** Terminus: a train runs in from the south, dwells, and leaves the way it came. */
function trainX(t: number, offset: number): number | null {
  const tc = (((t + offset) % MRT_HEADWAY) + MRT_HEADWAY) % MRT_HEADWAY;
  if (tc < MRT_RUN) {
    const u = 1 - tc / MRT_RUN;
    return MRT_STOP_X - MRT_REACH * u * u;
  }
  if (tc < MRT_RUN + MRT_DWELL) return MRT_STOP_X;
  if (tc < 2 * MRT_RUN + MRT_DWELL) {
    const u = (tc - MRT_RUN - MRT_DWELL) / MRT_RUN;
    return MRT_STOP_X - MRT_REACH * u * u;
  }
  return null;
}

function MrtTrains() {
  const parts = useMemo(() => mrtTrainGeometry(), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = frames.curr?.t ?? 0;
    MRT_TRACKS.forEach((z, i) => {
      const g = refs.current[i];
      if (!g) return;
      const x = trainX(t, i * 190);
      g.visible = x !== null;
      if (x !== null) g.position.set(x, MRT_DECK + 0.25, z);
    });
  });
  return (
    <group>
      {MRT_TRACKS.map((z, i) => (
        <group
          key={z}
          ref={(g) => {
            refs.current[i] = g;
          }}
        >
          {parts.map((p) => (
            <mesh key={p.key} geometry={p.geometry} material={mats()[p.key]} castShadow />
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Street level: bus stops, bike docks                                 */
/* ------------------------------------------------------------------ */

/** City bus stops: shelters at the kerb where the layby passengers wait. */
const CITY_BUS_STOPS = PORTALS.filter((p) => p.tag === 'layby').map((p) => ({ x: p.p.x, z: p.p.z, kerb: p.p.z >= 0 ? 1 : -1 }));

function buildStreet(b: Buckets<MatKey>) {
  for (const s of CITY_BUS_STOPS) {
    // Open shelters (roof on kerb-side posts), so the sidewalk behind stays clear.
    b.add('roofPanel', box(s.x - 3, s.x + 3, 2.6, 2.75, s.z - 0.9, s.z + 0.9));
    for (const dx of [-2.7, 2.7]) b.add('greySteel', column(s.x + dx, s.z + s.kerb * 0.75, 0.06, 0, 2.6, 8));
    b.add('darkMetal', box(s.x + 3.3, s.x + 3.45, 0, 2.5, s.z + s.kerb * 0.75 - 0.2, s.z + s.kerb * 0.75 + 0.2));
  }
  for (const d of BIKE_DOCKS) {
    const zc = (d.z0 + d.z1) / 2;
    b.add('darkMetal', box(d.x0, d.x1, 0, 0.12, zc - 0.15, zc + 0.15));
    for (let x = d.x0 + 0.4; x < d.x1 - 0.2; x += 0.75) {
      b.add('greySteel', box(x - 0.05, x + 0.05, 0.12, 0.95, zc - 0.08, zc + 0.08));
      // Docked bikes (frame and wheels as thin boxes).
      b.add('orange', box(x - 0.03, x + 0.03, 0.35, 0.85, d.z0 + 0.05, d.z1 - 0.05));
      b.add('rubber', box(x - 0.025, x + 0.025, 0.05, 0.65, d.z0, d.z0 + 0.6), box(x - 0.025, x + 0.025, 0.05, 0.65, d.z1 - 0.6, d.z1));
    }
    b.add('orange', box(d.x1 + 0.3, d.x1 + 0.9, 0, 1.7, zc - 0.3, zc + 0.3));
  }
}

/** MRT viaduct and station, bus stop shelters, bike docks. */
export function TransfersStatic() {
  return (
    <group>
      <StaticParts build={buildMrt} noCast={['trackSlab', 'rail']} />
      <StaticParts build={buildStreet} />
    </group>
  );
}

/** Shuttling MRT trains and all transfer signs. */
export function TransfersDynamic() {
  const bt = BUS_TERMINAL;
  const ts = TAXI_STAND;
  const btc = rectCenter(bt);
  const signs = useMemo(
    () => ({
      mrt: signSpec('台中捷運 高鐵臺中站 G17', 'Taichung Metro Green Line · HSR Taichung Station', '#4caf50'),
      bays: BUS_BAYS.map((_, i) => signSpec(`客運 ${i + 1} 月台`, `Intercity Bus Bay ${i + 1}`, '#e8731a')),
      terminal: signSpec('客運轉運站', 'Intercity Bus Terminal', '#e8731a'),
      cityBus: signSpec('市區公車', 'City Bus', '#58a6ff'),
      taxi: signSpec('計程車招呼站', 'Taxi', '#f2c318'),
      bikes: signSpec('公共自行車', 'Public Bikes', '#e8731a'),
    }),
    [],
  );
  // The terminal opens towards the street on the side away from the building.
  const street = btc.z >= 0 ? 1 : -1;
  return (
    <group>
      <MrtTrains />
      <Sign position={[MRT_STOP_X, MRT_DECK + 5.5, MRT_Z_NEAR + 1.8]} rotationY={0} width={12} spec={signs.mrt} doubleSided={false} />
      {BUS_BAYS.map((bay, i) => (
        <Sign key={bay.x} position={[bay.x, 3.9, bay.z + (btc.z >= bay.z ? 2.4 : -2.4)]} rotationY={0} width={3.2} spec={signs.bays[i]} hangTo={5.0} />
      ))}
      <Sign position={[btc.x, 6.0, (street === 1 ? bt.z1 : bt.z0) + street * 0.25]} rotationY={street === 1 ? 0 : Math.PI} width={9} spec={signs.terminal} doubleSided={false} />
      {CITY_BUS_STOPS.map((s) => (
        <Sign key={s.x} position={[s.x, 3.05, s.z]} rotationY={0} width={2.4} spec={signs.cityBus} />
      ))}
      <Sign position={[(ts.x0 + ts.x1) / 2, 4.75, ts.z1 - 0.2]} rotationY={0} width={6} spec={signs.taxi} />
      {BIKE_DOCKS.map((bike, i) => (
        <Sign key={i} position={[(bike.x0 + bike.x1) / 2, 2.2, bike.z1 + 0.6]} rotationY={0} width={3} spec={signs.bikes} />
      ))}
    </group>
  );
}

export function Transfers() {
  return (
    <group>
      <TransfersStatic />
      <TransfersDynamic />
    </group>
  );
}
