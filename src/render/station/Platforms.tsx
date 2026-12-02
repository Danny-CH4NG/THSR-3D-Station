/**
 * 3F platform level: island platforms with edge markings, door position
 * plates and queue lines, equipment cores, lighting girders, signage and
 * boards. Bank openings and elevator shafts are left open in the slabs.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import {
  BANKS,
  DOORS,
  EDGE_ZONE,
  ELEVATORS,
  ESC_FLAT,
  ISLANDS,
  LEVEL_Y,
  Level,
  PLATFORM_CORES,
  PLATFORM_X0,
  PLATFORM_X1,
  STOPPING_TRACKS,
  bankSlabOpening,
  doorQueueSlot,
  doorSlotCount,
  edgeZ,
  rect,
} from '../../world/layout';
import { rectSubtract } from '../../world/navSource';
import { Buckets, box, boxUV, rectPlane } from '../geom';
import { FONT_STACK, type TextSpec } from '../textures';
import { roofY } from './Building';
import { DepartureBoard, EXIT_ACCENT, Sign, dirAccent, signSpec } from './Signs';
import { StaticParts, edgeBox, freeEdges, type MatKey } from './StaticParts';

const Y = LEVEL_Y[Level.Platform];
const DECK_TOP = 13.4;
const P_BANKS = BANKS.filter((k) => k.upper === Level.Platform);
const P_OPENINGS = P_BANKS.map((k) => bankSlabOpening(k));
const SHAFTS = ELEVATORS.map((e) => e.shaft);
/** Underside of the service girder above each platform centre line. */
const GIRDER_Y = 19.25;

function buildIslands(b: Buckets<MatKey>) {
  for (const isl of ISLANDS) {
    const r = rect(PLATFORM_X0, PLATFORM_X1, isl.z0, isl.z1);
    for (const p of rectSubtract(r, [...P_OPENINGS, ...SHAFTS])) {
      b.add('concrete', box(p.x0, p.x1, DECK_TOP, Y - 0.02, p.z0, p.z1));
      b.add('platformFloor', rectPlane(p, Y, 1.0));
    }
    // Edge coping (white) and tactile warning strip on both long edges.
    for (const side of [-1, 1] as const) {
      const e = side === -1 ? isl.z0 : isl.z1;
      const inward = -side;
      const z = (a: number, c: number) => [e + inward * a, e + inward * c].sort((p, q) => p - q) as [number, number];
      const [c0, c1] = z(0, 0.3);
      b.add('edgeWhite', box(PLATFORM_X0, PLATFORM_X1, Y - 0.02, Y + 0.006, c0, c1));
      const [t0, t1] = z(EDGE_ZONE - 0.32, EDGE_ZONE);
      b.add('tactile', rectPlane({ x0: PLATFORM_X0, x1: PLATFORM_X1, z0: t0, z1: t1 }, Y + 0.005, 0.3));
      // Overhanging nose of the platform edge.
      b.add('edgeWhite', box(PLATFORM_X0, PLATFORM_X1, Y - 0.25, Y - 0.02, Math.min(e, e + side * 0.05), Math.max(e, e + side * 0.05)));
    }
    // End railings.
    for (const x of [PLATFORM_X0, PLATFORM_X1]) {
      b.add('glassRail', box(x - 0.02, x + 0.02, Y, Y + 1.2, isl.z0 + 0.4, isl.z1 - 0.4));
      b.add('handrail', box(x - 0.04, x + 0.04, Y + 1.2, Y + 1.26, isl.z0 + 0.4, isl.z1 - 0.4));
    }
  }
  // Queue lines at every door (two lines per door).
  for (const t of STOPPING_TRACKS) {
    for (const d of DOORS) {
      for (const line of [0, 1] as const) {
        const n = doorSlotCount(t, d, line);
        if (n === 0) continue;
        const a = doorQueueSlot(t, d, line, 0);
        const c = doorQueueSlot(t, d, line, n - 1);
        const z0 = Math.min(a.z, c.z) - 0.3;
        const z1 = Math.max(a.z, c.z) + 0.3;
        for (const dx of [-0.32, 0.32]) b.add('yellowLine', box(a.x + dx - 0.035, a.x + dx + 0.035, Y, Y + 0.006, z0, z1));
      }
    }
  }
}

/** Service girder above each platform centre line, hung from the roof, carrying the lamps. */
function buildLighting(b: Buckets<MatKey>) {
  for (const isl of ISLANDS) {
    const zc = isl.center;
    b.add('darkMetal', box(PLATFORM_X0, PLATFORM_X1, GIRDER_Y, GIRDER_Y + 0.4, zc - 0.22, zc + 0.22));
    for (let x = PLATFORM_X0 + 6; x < PLATFORM_X1; x += 12) {
      const y = GIRDER_Y - 0.05;
      b.add('lightPanel', box(x - 2.5, x + 2.5, y - 0.06, y, zc - 3.2, zc - 2.9), box(x - 2.5, x + 2.5, y - 0.06, y, zc + 2.9, zc + 3.2));
      b.add('darkMetal', box(x - 0.04, x + 0.04, y, y + 0.1, zc - 3.2, zc + 3.2));
      b.add('whiteSteel', box(x - 0.05, x + 0.05, GIRDER_Y + 0.4, roofY(zc, x) - 0.3, zc - 0.05, zc + 0.05));
    }
  }
}

/** Tile-clad equipment cores on the platform centre lines, and guard rails around the elevator enclosures. */
function buildCores(b: Buckets<MatKey>) {
  const top = GIRDER_Y - 0.05;
  for (const r of PLATFORM_CORES) {
    const zc = (r.z0 + r.z1) / 2;
    b.add('concreteDark', boxUV(r.x0, r.x1, Y, top, r.z0, r.z1, 1.5));
    b.add('gateTop', box(r.x0 - 0.03, r.x1 + 0.03, top - 0.3, top, r.z0 - 0.03, r.z1 + 0.03));
    // Stainless double doors on both end faces.
    for (const x of [r.x0, r.x1]) b.add('skirt', box(x - 0.03, x + 0.03, Y, Y + 2.1, zc - 0.8, zc + 0.8));
  }
  for (const e of ELEVATORS) {
    for (const edge of freeEdges(e.shaft, [])) {
      // The door side stays open.
      if (edge.axis === 'x' && edge.out === e.doorSign) continue;
      b.add('handrail', edgeBox(edge, Y + 0.86, Y + 0.92, 0.03, 0.14));
      b.add('greySteel', edgeBox(edge, Y, Y + 0.12, 0.02, 0.14));
      for (const s of [edge.s0, edge.s1]) b.add('greySteel', edgeBox({ ...edge, s0: s - 0.03, s1: s + 0.03 }, Y, Y + 0.9, 0.03, 0.14));
    }
  }
}

/* ------------------------------------------------------------------ */
/* Door position plates (one atlas texture, one draw call)             */
/* ------------------------------------------------------------------ */

function plateAtlas() {
  const cell = 128;
  const c = document.createElement('canvas');
  c.width = cell * 12;
  c.height = cell * 2;
  const ctx = c.getContext('2d')!;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 12; i++) {
      const x = i * cell;
      const y = row * cell;
      ctx.fillStyle = row === 0 ? '#f08a24' : '#3c8ce7';
      ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 64px ${FONT_STACK}`;
      ctx.fillText(String(i + 1), x + cell / 2, y + cell * 0.45);
      ctx.font = `600 24px ${FONT_STACK}`;
      ctx.fillText('車', x + cell / 2, y + cell * 0.82);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function DoorPlates() {
  const { geometry, material } = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const size = 0.75;
    for (const t of STOPPING_TRACKS) {
      const e = edgeZ(t);
      const z = e - t.side * (EDGE_ZONE + 0.6);
      const row = t.dir === -1 ? 0 : 1;
      for (const d of DOORS) {
        const x0 = d.x - size / 2;
        const x1 = d.x + size / 2;
        const z0 = z - size / 2;
        const z1 = z + size / 2;
        const u0 = d.car / 12;
        const u1 = (d.car + 1) / 12;
        // Image "up" points away from the track (readable from the platform).
        const v0 = 1 - (row + 1) / 2;
        const v1 = 1 - row / 2;
        const far = t.side === -1 ? z1 : z0;
        const near = t.side === -1 ? z0 : z1;
        const xl = t.side === -1 ? x1 : x0;
        const xr = t.side === -1 ? x0 : x1;
        const yy = Y + 0.007;
        // Triangles wound counter-clockwise from above.
        const quad = [
          [xl, near, u0, v0],
          [xr, near, u1, v0],
          [xr, far, u1, v1],
          [xl, far, u0, v1],
        ];
        const tri = (a: number[], b2: number[], c: number[]) => {
          for (const p of [a, b2, c]) {
            pos.push(p[0], yy, p[1]);
            uv.push(p[2], p[3]);
          }
        };
        const up = t.side === -1;
        if (up) {
          tri(quad[0], quad[2], quad[1]);
          tri(quad[0], quad[3], quad[2]);
        } else {
          tri(quad[0], quad[1], quad[2]);
          tri(quad[0], quad[2], quad[3]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: plateAtlas(), roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    return { geometry: g, material: mat };
  }, []);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/* ------------------------------------------------------------------ */
/* Signs & boards                                                      */
/* ------------------------------------------------------------------ */

/** Sign positions along each platform face, clear of the cores, banks and elevators. */
const TRACK_SIGN_X = [-140, -30, 30, 140];
const BOARD_X = [-36, 36];
const BOARD_W = 3.8;
const BOARD_ROWS = 3;
/** Board centre height: its lower edge keeps 2.35 m of headroom (canvas is 1024 px wide, 120 + 78 px per row high). */
const BOARD_Y = Y + 2.35 + (BOARD_W * (120 + BOARD_ROWS * 78)) / 1024 / 2;

interface PlatformSign {
  key: string;
  pos: [number, number, number];
  rot: number;
  width: number;
  spec: TextSpec;
  /** Hung from the service girder and read from one side only. */
  hang?: boolean;
}

function PlatformSigns() {
  const signs = useMemo(() => {
    const out: PlatformSign[] = [];
    for (const t of STOPPING_TRACKS) {
      // Over the outer half of the platform, so the centre line stays clear for the boards.
      const z = edgeZ(t) - t.side * 2.1;
      for (const x of TRACK_SIGN_X) {
        out.push({
          key: `${t.id}:${x}`,
          pos: [x, 18.2, z],
          rot: Math.PI / 2,
          width: 3.4,
          spec: signSpec(`${t.platform}  ${t.dir === 1 ? '北上' : '南下'}`, t.dir === 1 ? '往 台中以北・南港 Northbound' : '往 台中以南・左營 Southbound', dirAccent(t.dir)),
        });
      }
    }
    // Way out: above the top landing of every bank, facing the platform.
    const exit = signSpec('出口  Exit', '往 2F 大廳・轉乘  To Concourse', EXIT_ACCENT);
    for (const k of P_BANKS) {
      out.push({ key: `exit${k.id}`, pos: [k.topS + k.sign * (ESC_FLAT + 0.3), Y + 2.6, k.perp], rot: (k.sign * Math.PI) / 2, width: 3.2, spec: exit, hang: true });
    }
    return out;
  }, []);
  return (
    <group>
      {signs.map((s) => (
        <Sign key={s.key} position={s.pos} rotationY={s.rot} width={s.width} spec={s.spec} hangTo={s.hang ? GIRDER_Y : undefined} doubleSided={!s.hang} />
      ))}
      {ISLANDS.map((isl) => {
        const tracks = STOPPING_TRACKS.filter((t) => t.island === isl.id);
        const faces = tracks.map((t) => t.platform).join(' / ');
        return BOARD_X.map((x) => (
          <DepartureBoard
            key={`${isl.id}:${x}`}
            position={[x, BOARD_Y, isl.center]}
            rotationY={x < 0 ? Math.PI / 2 : -Math.PI / 2}
            width={BOARD_W}
            rows={BOARD_ROWS}
            tracks={tracks.map((t) => t.id)}
            title={`${faces} ${isl.dir === 1 ? '北上 往南港' : '南下 往左營'}`}
            hangTo={GIRDER_Y}
          />
        ));
      })}
    </group>
  );
}

/** Platform slabs, edges, tactile strips, queue lines, lighting girders, equipment cores. */
export function PlatformsStatic() {
  return (
    <group>
      <StaticParts build={buildIslands} />
      <StaticParts build={buildLighting} noCast={['lightPanel', 'whiteSteel']} />
      <StaticParts build={buildCores} />
    </group>
  );
}

/** Door position plates (car numbers), platform signs and departure boards. */
export function PlatformsDynamic() {
  return (
    <group>
      <DoorPlates />
      <PlatformSigns />
    </group>
  );
}

export function Platforms() {
  return (
    <group>
      <PlatformsStatic />
      <PlatformsDynamic />
    </group>
  );
}
