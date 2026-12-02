import {
  Crowd,
  NavMeshQuery,
  getNavMeshPositionsAndIndices,
  init,
  type CrowdAgent,
  type NavMesh,
} from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';
import type { P3 } from '../world/layout';
import { buildNavSource } from '../world/navSource';
import type { Rng } from './rng';

export const AGENT_RADIUS = 0.26;
/**
 * Detour sizes its neighbour grid from this radius; a small value keeps the
 * neighbour lists of people in a dense crowd complete (they are capped).
 */
const MAX_AGENT_RADIUS = 0.3;
const CELL = 0.15;
const CELL_H = 0.1;

let initPromise: Promise<void> | null = null;

/** Loads the Recast/Detour WebAssembly module once. */
export const initRecast = (): Promise<void> => (initPromise ??= init());

/**
 * Wraps the Recast navmesh + Detour crowd used for free walking.
 * Vertical movement (stairs / escalators) and gates are scripted elsewhere,
 * so every level is a set of disconnected flat islands here.
 */
export class Navigation {
  readonly navMesh: NavMesh;
  readonly query: NavMeshQuery;
  crowd: Crowd;
  readonly buildMs: number;
  private readonly maxAgents: number;

  constructor(maxAgents: number) {
    const t0 = performance.now();
    const src = buildNavSource();
    const result = generateSoloNavMesh(src.positions, src.indices, {
      cs: CELL,
      ch: CELL_H,
      walkableSlopeAngle: 35,
      walkableHeight: Math.ceil(2.0 / CELL_H),
      walkableClimb: Math.floor(0.3 / CELL_H),
      walkableRadius: Math.ceil(0.3 / CELL),
      maxEdgeLen: Math.round(10 / CELL),
      maxSimplificationError: 1.1,
      minRegionArea: 16,
      mergeRegionArea: 40,
      maxVertsPerPoly: 6,
      detailSampleDist: 6,
      detailSampleMaxError: 1,
    });
    if (!result.success) throw new Error(`Navmesh generation failed: ${result.error}`);
    this.navMesh = result.navMesh;
    this.query = new NavMeshQuery(this.navMesh);
    this.maxAgents = maxAgents;
    this.crowd = new Crowd(this.navMesh, { maxAgents, maxAgentRadius: MAX_AGENT_RADIUS });
    this.buildMs = performance.now() - t0;
  }

  /**
   * Replaces the crowd with a fresh one. Detour's path queue keeps internal
   * round-robin state, so reusing a crowd across runs breaks determinism.
   */
  resetCrowd() {
    this.crowd.destroy();
    this.crowd = new Crowd(this.navMesh, { maxAgents: this.maxAgents, maxAgentRadius: MAX_AGENT_RADIUS });
  }

  /** Closest point on the navmesh, or null if nothing is near. */
  snap(p: P3, maxDist = 1.5): P3 | null {
    const r = this.query.findClosestPoint(p, { halfExtents: { x: maxDist, y: 0.8, z: maxDist } });
    if (!r.success || !r.polyRef) return null;
    return { x: r.point.x, y: r.point.y, z: r.point.z };
  }

  /** Snaps a point; falls back to the input if nothing is found. */
  snapOr(p: P3, maxDist = 1.5): P3 {
    return this.snap(p, maxDist) ?? p;
  }

  /**
   * Seeded random walkable point within `radius` of `p` (Detour's own random
   * query uses an internal unseeded generator, which breaks determinism).
   */
  randomAround(p: P3, radius: number, rng: Rng): P3 {
    for (let i = 0; i < 8; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const r = radius * Math.sqrt(rng.next());
      const s = this.snap({ x: p.x + Math.cos(ang) * r, y: p.y, z: p.z + Math.sin(ang) * r }, 0.4);
      if (s) return s;
    }
    return this.snapOr(p, 2.0);
  }

  /** Seeded random walkable point inside a rectangle on the given floor height. */
  randomInRect(r: { x0: number; x1: number; z0: number; z1: number }, y: number, rng: Rng): P3 | null {
    for (let i = 0; i < 10; i++) {
      const s = this.snap({ x: rng.range(r.x0, r.x1), y, z: rng.range(r.z0, r.z1) }, 0.3);
      if (s) return s;
    }
    return null;
  }

  addAgent(p: P3, maxSpeed: number): CrowdAgent {
    return this.crowd.addAgent(p, {
      radius: AGENT_RADIUS,
      height: 1.7,
      maxAcceleration: 5,
      maxSpeed,
      collisionQueryRange: 1.3,
      pathOptimizationRange: 12,
      separationWeight: 1.4,
      // anticipate turns | obstacle avoidance | separation | optimize vis | optimize topo
      updateFlags: 1 | 2 | 4 | 8 | 16,
      obstacleAvoidanceType: 0,
      queryFilterType: 0,
    });
  }

  removeAgent(agent: CrowdAgent) {
    this.crowd.removeAgent(agent);
  }

  debugGeometry(): { positions: Float32Array; indices: Uint32Array } {
    const [positions, indices] = getNavMeshPositionsAndIndices(this.navMesh);
    return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  }

  destroy() {
    this.crowd.destroy();
    this.query.destroy();
    this.navMesh.destroy();
  }
}
