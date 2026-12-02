import { hm } from '../sim/time';

/**
 * Demand & service scenarios for the Taichung HSR station demo.
 * Daily volumes are in the order of the published figures (≈ 38k entries and
 * 38k exits per day); hourly shapes and headways are synthetic.
 */
export interface EventSurge {
  start: number;
  end: number;
  extraEntriesPerHour: number;
  /** Exit weights override (same order as EXITS) for surge passengers. */
  exitWeights: number[];
  label: string;
}

export interface HeadwayBand {
  from: number;
  to: number;
  /** Seconds between trains in the same direction. */
  headway: number;
}

export interface Scenario {
  id: 'weekday' | 'weekend' | 'event';
  name: string;
  description: string;
  entriesPerHour: number[];
  exitsPerHour: number[];
  /** Share of entering passengers travelling northbound (to Nangang), by hour. */
  northShare: number[];
  /** Occupancy of arriving trains [southbound, northbound], by hour. */
  loadFactor: { south: number[]; north: number[] };
  headways: HeadwayBand[];
  /** First northbound / southbound departures. */
  firstNorth: number;
  firstSouth: number;
  lastTrain: number;
  defaultStart: number;
  surge?: EventSurge;
}

const WEEKDAY_IN = [0, 0, 0, 0, 0, 0, 600, 2400, 3200, 2600, 2100, 1900, 1900, 1900, 2000, 2200, 2500, 3000, 3100, 2500, 1800, 1200, 600, 150];
const WEEKDAY_OUT = [0, 0, 0, 0, 0, 0, 150, 1500, 2600, 2500, 2200, 2000, 2000, 2000, 2100, 2300, 2600, 3000, 3200, 2800, 2300, 1700, 1000, 350];
const WEEKEND_IN = [0, 0, 0, 0, 0, 0, 500, 1500, 2600, 3200, 3300, 3000, 2800, 2800, 3000, 3300, 3600, 3500, 3200, 2700, 2000, 1400, 700, 200];
const WEEKEND_OUT = [0, 0, 0, 0, 0, 0, 120, 900, 2000, 3000, 3400, 3300, 3000, 2900, 2900, 3100, 3300, 3400, 3300, 3000, 2600, 2000, 1200, 400];

const WEEKDAY_NORTH = [0.5, 0.5, 0.5, 0.5, 0.5, 0.55, 0.62, 0.64, 0.62, 0.56, 0.52, 0.5, 0.5, 0.5, 0.48, 0.46, 0.45, 0.45, 0.46, 0.48, 0.5, 0.5, 0.5, 0.5];
const FLAT = new Array(24).fill(0.5);

const LOAD_SOUTH = [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.45, 0.55, 0.6, 0.55, 0.5, 0.5, 0.52, 0.52, 0.55, 0.6, 0.66, 0.72, 0.72, 0.65, 0.55, 0.45, 0.35, 0.3];
const LOAD_NORTH = [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.6, 0.75, 0.75, 0.62, 0.52, 0.5, 0.5, 0.5, 0.5, 0.52, 0.55, 0.58, 0.58, 0.55, 0.5, 0.42, 0.35, 0.3];

const WEEKDAY_HEADWAYS: HeadwayBand[] = [
  { from: hm(6, 0), to: hm(7, 0), headway: 900 },
  { from: hm(7, 0), to: hm(9, 30), headway: 540 },
  { from: hm(9, 30), to: hm(16, 30), headway: 720 },
  { from: hm(16, 30), to: hm(20, 0), headway: 540 },
  { from: hm(20, 0), to: hm(24, 0), headway: 900 },
];

const WEEKEND_HEADWAYS: HeadwayBand[] = [
  { from: hm(6, 0), to: hm(9, 0), headway: 720 },
  { from: hm(9, 0), to: hm(21, 0), headway: 540 },
  { from: hm(21, 0), to: hm(24, 0), headway: 900 },
];

export const SCENARIOS: Scenario[] = [
  {
    id: 'weekday',
    name: '平日',
    description: '通勤尖峰（早上北上、傍晚南下），尖峰每方向每小時約 7–8 班，含直達／各站車同月台轉乘',
    entriesPerHour: WEEKDAY_IN,
    exitsPerHour: WEEKDAY_OUT,
    northShare: WEEKDAY_NORTH,
    loadFactor: { south: LOAD_SOUTH, north: LOAD_NORTH },
    headways: WEEKDAY_HEADWAYS,
    firstNorth: hm(6, 5),
    firstSouth: hm(6, 25),
    lastTrain: hm(23, 10),
    defaultStart: hm(7, 50),
  },
  {
    id: 'weekend',
    name: '假日',
    description: '休閒旅運為主，白天人潮持續，每方向約 9 分鐘一班',
    entriesPerHour: WEEKEND_IN,
    exitsPerHour: WEEKEND_OUT,
    northShare: FLAT,
    loadFactor: { south: LOAD_SOUTH.map((v) => Math.min(0.85, v + 0.08)), north: LOAD_SOUTH.map((v) => Math.min(0.85, v + 0.08)) },
    headways: WEEKEND_HEADWAYS,
    firstNorth: hm(6, 5),
    firstSouth: hm(6, 25),
    lastTrain: hm(23, 10),
    defaultStart: hm(16, 40),
  },
  {
    id: 'event',
    name: '會展散場',
    description: '20:45 起鄰近會展中心活動散場，大量旅客由出口 3、4 湧入並加開班次',
    entriesPerHour: WEEKDAY_IN,
    exitsPerHour: WEEKDAY_OUT,
    northShare: WEEKDAY_NORTH,
    loadFactor: { south: LOAD_SOUTH, north: LOAD_NORTH },
    headways: [
      ...WEEKDAY_HEADWAYS.filter((b) => b.to <= hm(20, 0)),
      { from: hm(20, 0), to: hm(22, 30), headway: 420 },
      { from: hm(22, 30), to: hm(24, 0), headway: 900 },
    ],
    firstNorth: hm(6, 5),
    firstSouth: hm(6, 25),
    lastTrain: hm(23, 10),
    defaultStart: hm(20, 40),
    surge: {
      start: hm(20, 45),
      end: hm(21, 30),
      extraEntriesPerHour: 5000,
      // Exits order (EXITS): 1A, 1B, 2, 3, 4A, 4B, 5, 6, 7
      exitWeights: [0.03, 0.02, 0.03, 0.4, 0.22, 0.22, 0.02, 0.03, 0.03],
      label: '會展中心散場',
    },
  },
];

export const scenarioById = (id: Scenario['id']): Scenario => {
  const s = SCENARIOS.find((k) => k.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
};
