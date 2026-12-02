import type { Scenario } from '../config/scenarios';
import type { SimTuning } from './protocol';
import { HOUR, hourlyInterp, window01 } from './time';

export const DEFAULT_TUNING: SimTuning = { entryScale: 1, alightScale: 1, trainsPerHour: null, pairShare: 0.45 };

/**
 * Time-of-day demand model. Rates are passengers per second and drive
 * non-homogeneous Poisson processes.
 */
export class Demand {
  /** Live adjustments from the control panel. */
  tuning: SimTuning = { ...DEFAULT_TUNING };

  constructor(readonly scenario: Scenario) {}

  /** Station open for passengers (entries stop a little before the last train). */
  private serviceMask(t: number): number {
    const s = this.scenario;
    return window01(t, Math.min(s.firstNorth, s.firstSouth) - 600, s.lastTrain - 900, 600);
  }

  baseEntryRate(t: number): number {
    return ((hourlyInterp(this.scenario.entriesPerHour, t) * this.tuning.entryScale) / HOUR) * this.serviceMask(t);
  }

  surgeEntryRate(t: number): number {
    const surge = this.scenario.surge;
    if (!surge) return 0;
    return ((surge.extraEntriesPerHour * this.tuning.entryScale) / HOUR) * window01(t, surge.start, surge.end, 240);
  }

  entryRate(t: number): number {
    return this.baseEntryRate(t) + this.surgeEntryRate(t);
  }

  /** Passengers arriving by train and leaving the station (per second, both directions). */
  exitRate(t: number): number {
    return (hourlyInterp(this.scenario.exitsPerHour, t) * this.tuning.alightScale) / HOUR;
  }

  /** Share of entering passengers travelling northbound. */
  northShare(t: number): number {
    return hourlyInterp(this.scenario.northShare, t);
  }

  /**
   * Share of alighting passengers arriving on trains of the given direction.
   * Northbound trains bring people from the south and vice versa; the split
   * mirrors the boarding pattern of the opposite peak.
   */
  alightShare(dir: 1 | -1, t: number): number {
    const north = 1 - this.northShare(t) + 0.0;
    return dir === 1 ? north : 1 - north;
  }

  loadFactor(dir: 1 | -1, t: number): number {
    const lf = this.scenario.loadFactor;
    return hourlyInterp(dir === 1 ? lf.north : lf.south, t);
  }

  /** Seconds between trains in one direction. */
  headway(t: number): number {
    if (this.tuning.trainsPerHour) return 3600 / this.tuning.trainsPerHour;
    const bands = this.scenario.headways;
    for (const b of bands) if (t >= b.from && t < b.to) return b.headway;
    return bands[bands.length - 1].headway;
  }
}
