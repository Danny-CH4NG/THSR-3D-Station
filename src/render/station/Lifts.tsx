import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ELEVATOR, ELEVATORS, LEVEL_Y, Level } from '../../world/layout';
import { frames } from '../../sim/client';
import { LIFT_STRIDE } from '../../sim/protocol';
import { useApp, type LevelFocus } from '../../state/store';
import { box, merge } from '../geom';
import { mats } from '../materials';

/**
 * Elevator cabs and their sliding doors, driven by the simulation: every cab
 * travels the whole shaft between the concourse and the platform, and both the
 * cab doors and the landing doors of the floor it stands at open and close.
 */

const HALF = ELEVATOR.cab / 2;
const CAB_H = 2.4;
const DOOR_H = 2.2;
const LEAF = ELEVATOR.doorWidth / 2;
/** Landing doors sit just inside the glass of the shaft. */
const LANDING_Z = ELEVATOR.shaft / 2 - 0.05;
const FLOORS = [LEVEL_Y[Level.Concourse], LEVEL_Y[Level.Platform]] as const;
const FOCUS_MAX: Record<LevelFocus, number> = { all: 3, ground: 0, concourse: 1, platform: 2 };
/** Above this cab height the cab belongs to the platform level for the cut-away. */
const UPPER_FROM = 12.4 - CAB_H;

/** Cab shell around the origin: floor at y = 0, doors on the +z side. */
function cabParts() {
  const t = 0.035;
  const frame: THREE.BufferGeometry[] = [
    box(-HALF - t, HALF + t, -0.14, 0, -HALF - t, HALF + t),
    box(-HALF - t, HALF + t, CAB_H, CAB_H + 0.16, -HALF - t, HALF + t),
  ];
  for (const x of [-HALF, HALF]) for (const z of [-HALF, HALF]) frame.push(box(x - 0.05, x + 0.05, 0, CAB_H, z - 0.05, z + 0.05));
  // Hoist beam on the roof.
  frame.push(box(-HALF - 0.1, HALF + 0.1, CAB_H + 0.16, CAB_H + 0.3, -0.08, 0.08));

  const steel: THREE.BufferGeometry[] = [
    // Wainscot on the back and both sides.
    box(-HALF, HALF, 0, 0.95, -HALF - t, -HALF),
    box(-HALF - t, -HALF, 0, 0.95, -HALF, HALF),
    box(HALF, HALF + t, 0, 0.95, -HALF, HALF),
    // Front return panels beside the doorway and the header above it.
    box(-HALF, -LEAF, 0, CAB_H, HALF, HALF + t),
    box(LEAF, HALF, 0, CAB_H, HALF, HALF + t),
    box(-LEAF, LEAF, DOOR_H, CAB_H, HALF, HALF + t),
  ];
  const glass: THREE.BufferGeometry[] = [
    box(-HALF, HALF, 0.95, CAB_H, -HALF - 0.02, -HALF),
    box(-HALF - 0.02, -HALF, 0.95, CAB_H, -HALF, HALF),
    box(HALF, HALF + 0.02, 0.95, CAB_H, -HALF, HALF),
  ];
  const rail: THREE.BufferGeometry[] = [
    box(-HALF + 0.05, HALF - 0.05, 0.9, 0.96, -HALF + 0.05, -HALF + 0.11),
    box(-HALF + 0.05, -HALF + 0.11, 0.9, 0.96, -HALF + 0.05, HALF - 0.2),
    box(HALF - 0.11, HALF - 0.05, 0.9, 0.96, -HALF + 0.05, HALF - 0.2),
  ];
  const floor = box(-HALF, HALF, 0, 0.012, -HALF, HALF);
  const light = box(-0.75, 0.75, CAB_H - 0.03, CAB_H - 0.005, -0.75, 0.75);
  const panel = box(HALF - 0.42, HALF - 0.2, 0.95, 1.5, HALF - 0.03, HALF);
  return { frame: merge(frame), steel: merge(steel), glass: merge(glass), rail: merge(rail), floor, light, panel };
}

interface LiftRefs {
  cab: THREE.Group | null;
  cabDoors: (THREE.Mesh | null)[];
  /** [floor][leaf] */
  landing: (THREE.Mesh | null)[][];
  floors: (THREE.Group | null)[];
}

export function Lifts() {
  const m = mats();
  const parts = useMemo(cabParts, []);
  const cabLeaf = useMemo(() => box(-LEAF / 2, LEAF / 2, 0, DOOR_H, -0.02, 0.02), []);
  const landingLeaf = useMemo(() => box(-LEAF / 2, LEAF / 2, 0, DOOR_H, -0.025, 0.025), []);
  const refs = useRef<LiftRefs[]>(
    ELEVATORS.map(() => ({ cab: null, cabDoors: [null, null], landing: [[null, null], [null, null]], floors: [null, null] })),
  );

  useFrame(() => {
    const f = frames.curr;
    if (!f || f.lifts.length < ELEVATORS.length * LIFT_STRIDE) return;
    const prev = frames.prev;
    const span = Math.max(16, frames.currAt - frames.prevAt);
    const alpha = Math.min(1, Math.max(0, (performance.now() - frames.currAt) / span));
    const maxLevel = FOCUS_MAX[useApp.getState().levelFocus];

    refs.current.forEach((r, i) => {
      const o = i * LIFT_STRIDE;
      let y = f.lifts[o];
      let door = f.lifts[o + 1];
      if (prev && prev.lifts.length === f.lifts.length) {
        y = prev.lifts[o] + (y - prev.lifts[o]) * alpha;
        door = prev.lifts[o + 1] + (door - prev.lifts[o + 1]) * alpha;
      }
      const slide = LEAF * 0.96 * door;
      if (r.cab) {
        r.cab.position.y = y;
        r.cab.visible = maxLevel >= (y > UPPER_FROM ? 2 : 1);
      }
      r.cabDoors.forEach((d, k) => d && (d.position.x = (k === 0 ? -1 : 1) * (LEAF / 2 + slide)));
      FLOORS.forEach((fy, k) => {
        const here = Math.abs(y - fy) < 0.06 ? slide : 0;
        r.landing[k].forEach((d, j) => d && (d.position.x = (j === 0 ? -1 : 1) * (LEAF / 2 + here)));
        const g = r.floors[k];
        if (g) g.visible = maxLevel >= k + 1;
      });
    });
  });

  return (
    <group>
      {ELEVATORS.map((e, i) => (
        <group key={e.id} position={[e.x, 0, e.z]} rotation-y={e.doorSign > 0 ? 0 : Math.PI}>
          <group ref={(g) => void (refs.current[i].cab = g)} position-y={FLOORS[0]}>
            <mesh geometry={parts.frame} material={m.greySteel} castShadow />
            <mesh geometry={parts.steel} material={m.skirt} />
            <mesh geometry={parts.glass} material={m.glassRail} />
            <mesh geometry={parts.rail} material={m.handrail} />
            <mesh geometry={parts.floor} material={m.gateTop} />
            <mesh geometry={parts.light} material={m.lightPanel} />
            <mesh geometry={parts.panel} material={m.screen} />
            {[0, 1].map((k) => (
              <mesh
                key={k}
                ref={(d) => void (refs.current[i].cabDoors[k] = d)}
                geometry={cabLeaf}
                material={m.skirt}
                position={[(k === 0 ? -1 : 1) * (LEAF / 2), 0, HALF + 0.06]}
              />
            ))}
          </group>
          {FLOORS.map((fy, k) => (
            <group key={k} ref={(g) => void (refs.current[i].floors[k] = g)} position-y={fy}>
              {[0, 1].map((j) => (
                <mesh
                  key={j}
                  ref={(d) => void (refs.current[i].landing[k][j] = d)}
                  geometry={landingLeaf}
                  material={m.skirt}
                  position={[(j === 0 ? -1 : 1) * (LEAF / 2), 0, LANDING_Z]}
                />
              ))}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
