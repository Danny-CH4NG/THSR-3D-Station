import type { P3 } from '../world/layout';
import type { Agent } from './agent';
import type { Navigation } from './navigation';
import type { QueueLayout } from './queueLine';
import type { Rng } from './rng';

/** What facility subsystems may ask of the simulation. */
export interface SimContext {
  readonly t: number;
  readonly rng: Rng;
  readonly nav: Navigation;
  /** Lays out single-file queue lines (shared so lines avoid each other). */
  readonly queues: QueueLayout;
  /** Adds the agent to the walking crowd (at its position or `at`). */
  enterCrowd(a: Agent, at?: P3): void;
  /** Removes the agent from the crowd (for scripted movement). */
  leaveCrowd(a: Agent): void;
  /** Sets a crowd walking target (keeps pending waypoints). */
  walkTo(a: Agent, p: P3): void;
  /**
   * Steers a queueing agent straight to a nearby standing spot (no path
   * planning), e.g. shuffling one place forward in a line.
   */
  standAt(a: Agent, p: P3): void;
  /** Sets a walking target reached through intermediate waypoints. */
  walkVia(a: Agent, via: P3[], p: P3): void;
  /** Marks the current leg as done and starts the next one. */
  completeLeg(a: Agent): void;
  despawn(a: Agent, reason: 'boarded' | 'exited'): void;
}

export const dist2 = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.z - b.z);
