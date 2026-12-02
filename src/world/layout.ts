/**
 * Station layout — the single source of truth for all spatial data.
 *
 * Modelled after the THSR Taichung station (高鐵台中站): an elevated,
 * three-level station. The arrangement follows the public floor plans and
 * photographs summarised in docs/reference/taichung-hsr-brief.md:
 *
 *  - 3F: two island platforms and six tracks (the two centre tracks are
 *    through tracks). Platform 1 (southbound) lies on the east side,
 *    platform 2 (northbound) on the west side.
 *  - 2F: from north to south — north paid area, fare gates, central
 *    (unpaid) hall with the ticket office and exits 1A/1B (east) and 4A/4B
 *    (west), fare gates, south paid area, fare gates, south end hall with
 *    exit 2 (east) and exit 3 (transfer corridor to TRA Xinwuri / MRT).
 *    Side corridors along both outer walls bypass the south paid area.
 *  - 1F: bus terminal under the southern half (exits 5 east / 6 west) and
 *    the taxi / pick-up lobby under the northern half (exit 7).
 *  - Each paid area reaches each platform through a group of
 *    "escalator – elevator – escalator" (with a stair beside each escalator).
 *
 * Exact dimensions are not public: positions and sizes are a plausible
 * reconstruction at the right order of magnitude.
 *
 * Coordinate system: meters, Y up. X runs along the tracks (+x = north,
 * towards Nangang; -x = south, towards Zuoying). Z runs across the station
 * (+z = east side: elevated drop-off road and car parks; -z = west side:
 * station plaza, TRA Xinwuri / MRT to the south-west).
 */

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface P3 {
  x: number;
  y: number;
  z: number;
}

export const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({
  x0: Math.min(x0, x1),
  x1: Math.max(x0, x1),
  z0: Math.min(z0, z1),
  z1: Math.max(z0, z1),
});

export const p3 = (x: number, y: number, z: number): P3 => ({ x, y, z });
export const rectCenter = (r: Rect) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
export const rectSize = (r: Rect) => ({ w: r.x1 - r.x0, d: r.z1 - r.z0 });
export const inRect = (r: Rect, x: number, z: number, pad = 0) =>
  x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;
export const expand = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, x1: r.x1 + d, z0: r.z0 - d, z1: r.z1 + d });
export const footprintRect = (x: number, z: number, w: number, d: number): Rect =>
  rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2);

/* ------------------------------------------------------------------ */
/* Branding (text only — no operator logos or trademarks)              */
/* ------------------------------------------------------------------ */

export const BRAND = {
  stationName: '高鐵台中站',
  stationNameEn: 'Taichung',
  subtitle: '旅客動線數位孿生模擬（模擬數據）',
  accent: '#e8731a',
} as const;

/* ------------------------------------------------------------------ */
/* Levels                                                              */
/* ------------------------------------------------------------------ */

export enum Level {
  Ground = 0,
  Concourse = 1,
  Platform = 2,
}

export const LEVEL_Y: Record<Level, number> = {
  [Level.Ground]: 0,
  [Level.Concourse]: 7,
  [Level.Platform]: 15,
};

export const LEVEL_NAME: Record<Level, string> = {
  [Level.Ground]: '1F 地面層',
  [Level.Concourse]: '2F 大廳層',
  [Level.Platform]: '3F 月台層',
};

export const levelOfY = (y: number): Level => (y < 3.5 ? Level.Ground : y < 11 ? Level.Concourse : Level.Platform);

/** Underside of the platform deck above the concourse. */
export const CONCOURSE_CEILING_Y = 12.4;
/** Underside of the concourse slab above the 1F lobbies. */
export const LOBBY_CEILING_Y = 6.0;

/** Overall building envelope at platform level. */
export const BUILDING = rect(-170, 170, -25, 25);
/**
 * Roof: a thin, shallow-arched metal roof in two halves with an open strip of
 * bare truss over the through tracks. In plan it is spindle-shaped (wider in
 * the middle than at the ends).
 */
export const ROOF = {
  x0: -170,
  x1: 170,
  /** Half width used by the simple (procedural) roof. */
  halfWidth: 31,
  /** Half width at both ends / in the middle of the spindle-shaped plan. */
  halfEnd: 26.5,
  halfMid: 36.5,
  /** Half width of the open strip over the through tracks. */
  gapHalf: 6.5,
  eaveY: 23.4,
  peakY: 27.6,
} as const;

const TAN30 = Math.tan(Math.PI / 6);
/** Flat landing length at each end of an escalator. */
export const ESC_FLAT = 1.2;
/** Distance from the end of a bank to the point where people gather / leave it. */
export const BANK_APPROACH = 1.3;
/** Distance beyond the landing where riders are released into the crowd. */
export const BANK_EXIT = 2.4;

/* ------------------------------------------------------------------ */
/* Concourse (2F)                                                      */
/* ------------------------------------------------------------------ */

export const CONCOURSE_BOX = rect(-140, 110, -25, 25);

/** Unpaid halls. */
export type HallId = 'C' | 'S';
/** Paid areas. */
export type PaidId = 'N' | 'S';
/** Fare gate arrays. */
export type GateArrayId = 'N' | 'C' | 'S';

export const HALLS: Record<HallId, { name: string; r: Rect }> = {
  C: { name: '中央大廳', r: rect(-30, 30, -25, 25) },
  S: { name: '南端大廳', r: rect(-140, -110, -25, 25) },
};

/** z of the fences separating the south paid area from the side corridors. */
export const SIDE_FENCE_Z = 20.5;

export const PAID_AREAS: Record<PaidId, { name: string; r: Rect }> = {
  N: { name: '北付費區', r: rect(30, 110, -25, 25) },
  S: { name: '南付費區', r: rect(-110, -30, -SIDE_FENCE_Z, SIDE_FENCE_Z) },
};

/** Unpaid corridors along the outer walls, linking the central and the south hall. */
export const SIDE_CORRIDORS: Rect[] = [rect(-110, -30, -25, -SIDE_FENCE_Z), rect(-110, -30, SIDE_FENCE_Z, 25)];

export const inPaidArea = (x: number, z: number): boolean => inRect(PAID_AREAS.N.r, x, z) || inRect(PAID_AREAS.S.r, x, z);

export interface GateArray {
  id: GateArrayId;
  name: string;
  x: number;
  /** Direction (along x) from the gate line towards the unpaid side. */
  unpaid: -1 | 1;
  paid: PaidId;
  hall: HallId;
}

export const GATE_ARRAYS: GateArray[] = [
  { id: 'N', name: '北剪票口', x: 30, unpaid: -1, paid: 'N', hall: 'C' },
  { id: 'C', name: '中剪票口', x: -30, unpaid: 1, paid: 'S', hall: 'C' },
  { id: 'S', name: '南剪票口', x: -110, unpaid: -1, paid: 'S', hall: 'S' },
];

export const gateArrayById = (id: GateArrayId): GateArray => GATE_ARRAYS.find((g) => g.id === id)!;

/** Gate array used between an unpaid hall and a paid area. */
export const gateArrayBetween = (hall: HallId, paid: PaidId): GateArrayId => (paid === 'N' ? 'N' : hall === 'S' ? 'S' : 'C');

/* ------------------------------------------------------------------ */
/* Platforms, tracks, trains (3F)                                      */
/* ------------------------------------------------------------------ */

export interface Island {
  id: number;
  z0: number;
  z1: number;
  center: number;
  /** Direction served: -1 southbound (to Zuoying), +1 northbound (to Nangang). */
  dir: 1 | -1;
  name: string;
}

export const PLATFORM_X0 = -158;
export const PLATFORM_X1 = 158;
/** Distance kept free behind the platform edge (yellow safety zone). */
export const EDGE_ZONE = 0.9;

export const ISLANDS: Island[] = [
  { id: 0, z0: 10.3, z1: 21.3, center: 15.8, dir: -1, name: '第1月台（南下）' },
  { id: 1, z0: -21.3, z1: -10.3, center: -15.8, dir: 1, name: '第2月台（北上）' },
];

export interface Track {
  id: number;
  /** Track number shown on site. */
  label: string;
  /** Platform name (1A/1B/2A/2B) or null for passing tracks. */
  platform: string | null;
  island: number | null;
  z: number;
  /** Direction of travel along x (+1 northbound, -1 southbound). */
  dir: 1 | -1;
  /** Side of the island the track lies on (-1 lower z, +1 higher z). */
  side: 1 | -1;
  stops: boolean;
  name: string;
  color: string;
}

/** Tracks from east to west: 1A, 1B, two through tracks, 2A, 2B. */
export const TRACKS: Track[] = [
  { id: 0, label: '1', platform: '1A', island: 0, z: 23.0, dir: -1, side: 1, stops: true, name: '南下 往左營', color: '#f08a24' },
  { id: 1, label: '2', platform: '1B', island: 0, z: 8.6, dir: -1, side: -1, stops: true, name: '南下 往左營', color: '#f08a24' },
  { id: 2, label: '3', platform: null, island: null, z: 2.5, dir: -1, side: -1, stops: false, name: '通過線', color: '#888' },
  { id: 3, label: '4', platform: null, island: null, z: -2.5, dir: 1, side: 1, stops: false, name: '通過線', color: '#888' },
  { id: 4, label: '5', platform: '2A', island: 1, z: -8.6, dir: 1, side: 1, stops: true, name: '北上 往南港', color: '#3c8ce7' },
  { id: 5, label: '6', platform: '2B', island: 1, z: -23.0, dir: 1, side: -1, stops: true, name: '北上 往南港', color: '#3c8ce7' },
];

export const STOPPING_TRACKS = TRACKS.filter((t) => t.stops);
export const tracksForDir = (dir: 1 | -1) => STOPPING_TRACKS.filter((t) => t.dir === dir);
export const DIR_NAME: Record<-1 | 1, string> = { [-1]: '南下（往左營）', [1]: '北上（往南港）' };

export const TRAIN = {
  cars: 12,
  carPitch: 25.3,
  carLength: 25.0,
  width: 3.38,
  height: 3.65,
  /** Door center relative to the car center (doors sit near the south end). */
  doorOffset: -10.6,
  doorWidth: 1.0,
  /** Nominal capacity per car (seats + some standing in non-reserved cars). */
  capacityPerCar: 110,
  hardCapPerCar: 135,
  floorY: LEVEL_Y[Level.Platform],
  railTopY: LEVEL_Y[Level.Platform] - 1.25,
} as const;

export const TRAIN_LENGTH = TRAIN.cars * TRAIN.carPitch;
export const TRAIN_STOP_CENTER_X = 0;
/** Viaduct rendered this far from the station center. */
export const VIADUCT_EXTENT = 2200;

/** Car 1 is at the south (Zuoying) end, car 12 at the north end. */
export const carCenterX = (car: number) => TRAIN_STOP_CENTER_X + (car - (TRAIN.cars - 1) / 2) * TRAIN.carPitch;

export interface DoorSpot {
  index: number;
  /** Car index 0..11 (car number = index + 1). */
  car: number;
  x: number;
}

/**
 * One boarding door per car. The end cars have their door at the inner end
 * (behind the long nose), so car 1 uses the mirrored offset.
 */
export const DOORS: DoorSpot[] = Array.from({ length: TRAIN.cars }, (_, car) => ({
  index: car,
  car,
  x: carCenterX(car) + (car === 0 ? -TRAIN.doorOffset : TRAIN.doorOffset),
}));

/** Door offset from the car centre for a given car index. */
export const doorOffsetOf = (car: number) => (car === 0 ? -TRAIN.doorOffset : TRAIN.doorOffset);

export const islandOf = (track: Track): Island => {
  if (track.island === null) throw new Error(`Track ${track.label} has no platform`);
  return ISLANDS[track.island];
};

/** z of the island edge facing a track. */
export const edgeZ = (track: Track): number => {
  const isl = islandOf(track);
  return track.side === -1 ? isl.z0 : isl.z1;
};

/**
 * Door queue lines run perpendicular to the platform edge. They start behind
 * a free walking lane (edge zone + ~1.4 m) so people can pass along the edge.
 */
export const DOOR_QUEUE = {
  lineOffset: 0.75,
  /** Distance of the first queue slot from the platform edge. */
  firstInset: 2.5,
  spacing: 0.6,
  maxSlots: 4,
} as const;

/** z of the free walking lane between the yellow line and the queue heads. */
export const edgeLaneZ = (track: Track): number => edgeZ(track) - track.side * 1.6;

export const doorQueueSlot = (track: Track, door: DoorSpot, line: 0 | 1, k: number): P3 => ({
  x: door.x + (line === 0 ? -DOOR_QUEUE.lineOffset : DOOR_QUEUE.lineOffset),
  y: LEVEL_Y[Level.Platform],
  z: edgeZ(track) - track.side * (DOOR_QUEUE.firstInset + DOOR_QUEUE.spacing * k),
});

/** Point on the platform right in front of the doorway. */
export const doorThreshold = (track: Track, door: DoorSpot): P3 => ({
  x: door.x,
  y: LEVEL_Y[Level.Platform],
  z: edgeZ(track) - track.side * 0.7,
});

/** Point inside the car, past the doorway (not on the navmesh). */
export const doorInside = (track: Track, door: DoorSpot): P3 => ({
  x: door.x,
  y: LEVEL_Y[Level.Platform],
  z: track.z,
});

/* ------------------------------------------------------------------ */
/* Stair / escalator banks                                             */
/* ------------------------------------------------------------------ */

export type BankItemKind = 'stair' | 'escalator';
export type TravelDir = 'up' | 'down';

export interface BankItem {
  kind: BankItemKind;
  dir: TravelDir | 'both';
  /** Offset of the item centerline from the bank centerline (perpendicular axis). */
  offset: number;
  /** Walkable width (stair) or step width (escalator). */
  width: number;
}

export interface Bank {
  id: string;
  label: string;
  lower: Level;
  upper: Level;
  /** Axis along which the bank climbs. */
  axis: 'x' | 'z';
  /** Direction along `axis` when travelling upwards. */
  sign: 1 | -1;
  /** Bank centerline coordinate on the perpendicular axis. */
  perp: number;
  /** Axis coordinate where the slope leaves the lower floor. */
  bottomS: number;
  /** Axis coordinate where the slope reaches the upper floor. */
  topS: number;
  items: BankItem[];
  /** Total width (perpendicular). */
  width: number;
  /** Covered by a building (indoor) or outdoor with its own canopy. */
  outdoor: boolean;
  /** Paid area served (platform banks only). */
  paid?: PaidId;
  /** Island served (platform banks only). */
  island?: number;
}

/**
 * Item arrangement seen by someone climbing: up escalator on the right,
 * stair in the middle, down escalator on the left — so upward and downward
 * flows stay on separate sides at both landings ("keep right").
 */
const standardItems = (rightSign: 1 | -1, stairWidth = 1.5): BankItem[] => [
  { kind: 'escalator', dir: 'up', offset: rightSign * (stairWidth / 2 + 1.0), width: 1.0 },
  { kind: 'stair', dir: 'both', offset: 0, width: stairWidth },
  { kind: 'escalator', dir: 'down', offset: -rightSign * (stairWidth / 2 + 0.85), width: 1.0 },
];

/**
 * Platform banks carry one escalator with a wide stair beside it. The
 * escalator lies on the right-hand side of the people riding it.
 */
const platformItems = (rightSign: 1 | -1, escalator: TravelDir): BankItem[] => {
  const side = escalator === 'up' ? rightSign : -rightSign;
  return [
    { kind: 'escalator', dir: escalator, offset: side * 1.4, width: 1.0 },
    { kind: 'stair', dir: 'both', offset: -side * 0.8, width: 2.4 },
  ];
};

/** Perpendicular sign of the climber's right-hand side (+x travel has +z on the right). */
export const bankRightSign = (axis: 'x' | 'z', sign: 1 | -1): 1 | -1 => (axis === 'x' ? sign : ((-sign) as 1 | -1));

/** Outer (plaza side) edge of the 2F west deck, which bridges the west road. */
export const WEST_DECK_EDGE_Z = -51.5;

interface BankSpec {
  id: string;
  label: string;
  lower: Level;
  upper: Level;
  axis: 'x' | 'z';
  sign: 1 | -1;
  perp: number;
  bottomS: number;
  outdoor?: boolean;
  items?: BankItem[];
  width?: number;
  paid?: PaidId;
  island?: number;
}

const makeBank = (s: BankSpec): Bank => {
  const run = (LEVEL_Y[s.upper] - LEVEL_Y[s.lower]) / TAN30;
  return {
    id: s.id,
    label: s.label,
    lower: s.lower,
    upper: s.upper,
    axis: s.axis,
    sign: s.sign,
    perp: s.perp,
    bottomS: s.bottomS,
    topS: s.bottomS + s.sign * run,
    items: s.items ?? standardItems(bankRightSign(s.axis, s.sign)),
    width: s.width ?? 5.2,
    outdoor: s.outdoor ?? false,
    paid: s.paid,
    island: s.island,
  };
};

/** Centre (along x) of the "escalator – elevator – escalator" group of each paid area. */
export const GROUP_X: Record<PaidId, number> = { N: 70, S: -70 };
/** Distance from the group centre to the foot of each escalator. */
const GROUP_FOOT = 8;

/**
 * Platform banks: per island and paid area a pair of banks rising away from
 * the elevator in opposite directions. The bank rising away from the central
 * hall carries the up escalator, the other one the down escalator.
 */
const platformBanks = (): Bank[] => {
  const out: Bank[] = [];
  for (const isl of ISLANDS) {
    for (const paid of ['N', 'S'] as const) {
      const gx = GROUP_X[paid];
      const outward: 1 | -1 = paid === 'N' ? 1 : -1;
      for (const escalator of ['up', 'down'] as const) {
        const sign = (escalator === 'up' ? outward : -outward) as 1 | -1;
        out.push(
          makeBank({
            id: `P${isl.id + 1}${paid}${escalator === 'up' ? 'U' : 'D'}`,
            label: `第${isl.id + 1}月台 ${paid === 'N' ? '北' : '南'}側${escalator === 'up' ? '上行' : '下行'}電扶梯`,
            lower: Level.Concourse,
            upper: Level.Platform,
            axis: 'x',
            sign,
            perp: isl.center,
            bottomS: gx + sign * GROUP_FOOT,
            items: platformItems(bankRightSign('x', sign), escalator),
            width: 4.6,
            paid,
            island: isl.id,
          }),
        );
      }
    }
  }
  return out;
};

export const BANKS: Bank[] = [
  ...platformBanks(),
  // Grand stair from the west plaza deck (exits 4A / 4B) down to the station plaza.
  makeBank({
    id: 'W4',
    label: '出口4 站前廣場大階梯',
    lower: Level.Ground,
    upper: Level.Concourse,
    axis: 'z',
    sign: 1,
    perp: 0,
    // The top landing meets the outer edge of the 2F plaza deck (WEST_DECK).
    bottomS: WEST_DECK_EDGE_Z - ESC_FLAT - (LEVEL_Y[Level.Concourse] - LEVEL_Y[Level.Ground]) / TAN30,
    outdoor: true,
    items: standardItems(bankRightSign('z', 1), 3.0),
    width: 7.0,
  }),
  // Central hall (east side) down to the 1F lobbies.
  makeBank({ id: 'G5', label: '往1F 客運轉運站', lower: Level.Ground, upper: Level.Concourse, axis: 'x', sign: 1, perp: 20, bottomS: -18.12 }),
  makeBank({ id: 'G7', label: '往1F 計程車/接送', lower: Level.Ground, upper: Level.Concourse, axis: 'x', sign: -1, perp: 20, bottomS: 18.12 }),
];

export const bankById = (id: string): Bank => {
  const b = BANKS.find((k) => k.id === id);
  if (!b) throw new Error(`Unknown bank ${id}`);
  return b;
};

export const bankPoint = (bank: Bank, s: number, offset: number, y: number): P3 =>
  bank.axis === 'x' ? { x: s, y, z: bank.perp + offset } : { x: bank.perp + offset, y, z: s };

/** Gathering point at the lower end of a bank. */
export const bankBottomApproach = (bank: Bank, offset = 0): P3 =>
  bankPoint(bank, bank.bottomS - bank.sign * (ESC_FLAT + BANK_APPROACH), offset, LEVEL_Y[bank.lower]);

/** Gathering point at the upper end of a bank. */
export const bankTopApproach = (bank: Bank, offset = 0): P3 =>
  bankPoint(bank, bank.topS + bank.sign * (ESC_FLAT + BANK_APPROACH), offset, LEVEL_Y[bank.upper]);

/** Release point for riders arriving at the upper level. */
export const bankTopExit = (bank: Bank, offset = 0): P3 =>
  bankPoint(bank, bank.topS + bank.sign * (ESC_FLAT + BANK_EXIT), offset, LEVEL_Y[bank.upper]);

/** Release point for riders arriving at the lower level. */
export const bankBottomExit = (bank: Bank, offset = 0): P3 =>
  bankPoint(bank, bank.bottomS - bank.sign * (ESC_FLAT + BANK_EXIT), offset, LEVEL_Y[bank.lower]);

/** Approach point on the given level. */
export const bankApproachAt = (bank: Bank, level: Level, offset = 0): P3 =>
  level === bank.lower ? bankBottomApproach(bank, offset) : bankTopApproach(bank, offset);

/** Travel direction when starting from `level`. */
export const bankDirFrom = (bank: Bank, level: Level): TravelDir => (level === bank.lower ? 'up' : 'down');

const bankRect = (bank: Bank, s0: number, s1: number, halfWidth: number): Rect =>
  bank.axis === 'x'
    ? rect(s0, s1, bank.perp - halfWidth, bank.perp + halfWidth)
    : rect(bank.perp - halfWidth, bank.perp + halfWidth, s0, s1);

/** Footprint of the bank structure from bottom flat to top flat. */
export const bankFootprint = (bank: Bank, extraTop = 0, extraBottom = 0): Rect =>
  bankRect(
    bank,
    bank.bottomS - bank.sign * (ESC_FLAT + extraBottom),
    bank.topS + bank.sign * (ESC_FLAT + extraTop),
    bank.width / 2,
  );

/** Opening in the slab of the upper level (head clearance + top landing). */
export const bankSlabOpening = (bank: Bank): Rect =>
  bankRect(bank, bank.bottomS + bank.sign * 5.5, bank.topS + bank.sign * ESC_FLAT, bank.width / 2 + 0.1);

/* ------------------------------------------------------------------ */
/* Elevators (2F paid area <-> 3F platform)                            */
/* ------------------------------------------------------------------ */

export interface Elevator {
  id: string;
  label: string;
  island: number;
  paid: PaidId;
  x: number;
  z: number;
  shaft: Rect;
  /** Direction (along z) in which the doors open on both floors. */
  doorSign: 1 | -1;
}

export const ELEVATOR = {
  /** Outer size of the glass shaft. */
  shaft: 2.7,
  /** Inner size of the cab. */
  cab: 2.1,
  doorWidth: 1.1,
  capacity: 8,
  /** Travel speed (m/s). */
  speed: 1.0,
  doorSeconds: 2.2,
  dwellSeconds: 5,
} as const;

export const ELEVATORS: Elevator[] = ISLANDS.flatMap((isl) =>
  (['N', 'S'] as const).map((paid) => {
    const x = GROUP_X[paid];
    const half = ELEVATOR.shaft / 2;
    return {
      id: `E${isl.id + 1}${paid}`,
      label: `第${isl.id + 1}月台 ${paid === 'N' ? '北' : '南'}側電梯`,
      island: isl.id,
      paid,
      x,
      z: isl.center,
      shaft: rect(x - half, x + half, isl.center - half, isl.center + half),
      // Doors face the centre line of the station.
      doorSign: (isl.center > 0 ? -1 : 1) as 1 | -1,
    };
  }),
);

export const elevatorById = (id: string): Elevator => {
  const e = ELEVATORS.find((k) => k.id === id);
  if (!e) throw new Error(`Unknown elevator ${id}`);
  return e;
};

/** Point in front of the elevator doors, `d` metres from the shaft. */
export const elevatorFront = (e: Elevator, level: Level, d: number): P3 =>
  p3(e.x, LEVEL_Y[level], e.z + e.doorSign * (ELEVATOR.shaft / 2 + d));

/* ------------------------------------------------------------------ */
/* Fare gates                                                          */
/* ------------------------------------------------------------------ */

export type GateMode = 'in' | 'out' | 'both';

export interface Gate {
  id: string;
  index: number;
  array: GateArrayId;
  /** Direction (along x) from the gate towards the unpaid side. */
  side: -1 | 1;
  x: number;
  z: number;
  width: number;
  mode: GateMode;
  wide: boolean;
}

export const GATE_CABINET = { width: 0.28, length: 1.9, height: 1.05 } as const;
export const GATE_APPROACH = 1.7;
export const GATE_QUEUE_SPACING = 0.65;
export const GATE_QUEUE_SLOTS = 8;

const GATE_LANES: { mode: GateMode; width: number }[] = [
  { mode: 'in', width: 0.6 },
  { mode: 'in', width: 0.6 },
  { mode: 'in', width: 0.6 },
  { mode: 'in', width: 0.6 },
  { mode: 'both', width: 0.95 },
  { mode: 'out', width: 0.6 },
  { mode: 'out', width: 0.6 },
  { mode: 'out', width: 0.6 },
  { mode: 'out', width: 0.6 },
];

const gateArrayWidth = GATE_LANES.reduce((s, l) => s + l.width, 0) + (GATE_LANES.length + 1) * GATE_CABINET.width;
export const GATE_ARRAY_HALF = gateArrayWidth / 2;

export const GATES: Gate[] = (() => {
  const out: Gate[] = [];
  for (const arr of GATE_ARRAYS) {
    let z = -GATE_ARRAY_HALF + GATE_CABINET.width;
    for (let i = 0; i < GATE_LANES.length; i++) {
      // Entry lanes lie on the right-hand side of people walking in.
      const l = arr.unpaid === -1 ? GATE_LANES[i] : GATE_LANES[GATE_LANES.length - 1 - i];
      out.push({
        id: `${arr.id}${i + 1}`,
        index: out.length,
        array: arr.id,
        side: arr.unpaid,
        x: arr.x,
        z: z + l.width / 2,
        width: l.width,
        mode: l.mode,
        wide: l.width > 0.8,
      });
      z += l.width + GATE_CABINET.width;
    }
  }
  return out;
})();

/** z of every cabinet of a gate array. */
export const gateCabinetZ = (array: GateArrayId): number[] => {
  const lanes = GATES.filter((g) => g.array === array).sort((a, b) => a.z - b.z);
  const out: number[] = [-GATE_ARRAY_HALF + GATE_CABINET.width / 2];
  for (const lane of lanes) out.push(lane.z + lane.width / 2 + GATE_CABINET.width / 2);
  return out;
};

export const gateUnpaidPoint = (g: Gate, k = 0): P3 =>
  p3(g.x + g.side * (GATE_APPROACH + GATE_QUEUE_SPACING * k), LEVEL_Y[Level.Concourse], g.z);

export const gatePaidPoint = (g: Gate, k = 0): P3 =>
  p3(g.x - g.side * (GATE_APPROACH + GATE_QUEUE_SPACING * k), LEVEL_Y[Level.Concourse], g.z);

/** Fence segments between paid and unpaid areas. */
export const PAID_FENCES: Rect[] = (() => {
  const out: Rect[] = [];
  for (const arr of GATE_ARRAYS) {
    const zMax = arr.paid === 'N' ? CONCOURSE_BOX.z1 : SIDE_FENCE_Z;
    out.push(rect(arr.x - 0.06, arr.x + 0.06, GATE_ARRAY_HALF, zMax));
    out.push(rect(arr.x - 0.06, arr.x + 0.06, -zMax, -GATE_ARRAY_HALF));
  }
  const s = PAID_AREAS.S.r;
  out.push(rect(s.x0, s.x1, SIDE_FENCE_Z - 0.06, SIDE_FENCE_Z + 0.06));
  out.push(rect(s.x0, s.x1, -SIDE_FENCE_Z - 0.06, -SIDE_FENCE_Z + 0.06));
  return out;
})();

/* ------------------------------------------------------------------ */
/* Exits & outer walls of the concourse                                */
/* ------------------------------------------------------------------ */

export interface Doorway {
  id: string;
  /** Centre of the opening along the wall. */
  x: number;
  /** Wall the door is in: east (+z) or west (-z). */
  wall: 1 | -1;
  width: number;
}

export const DOORWAYS: Doorway[] = [
  { id: '1A', x: 24.5, wall: 1, width: 5 },
  { id: '1B', x: -24.5, wall: 1, width: 5 },
  { id: '2', x: -125, wall: 1, width: 5 },
  { id: '3', x: -131, wall: -1, width: 6 },
  { id: '4A', x: 15, wall: -1, width: 5 },
  { id: '4B', x: -15, wall: -1, width: 5 },
];

/** Solid stretches of the east / west outer walls of the concourse (between the doors). */
export const FACADE_WALLS: Rect[] = (() => {
  const out: Rect[] = [];
  for (const wall of [1, -1] as const) {
    const z = wall * CONCOURSE_BOX.z1;
    let x = CONCOURSE_BOX.x0;
    const doors = DOORWAYS.filter((d) => d.wall === wall).sort((a, b) => a.x - b.x);
    for (const d of doors) {
      out.push(rect(x, d.x - d.width / 2, z - 0.15, z + 0.15));
      x = d.x + d.width / 2;
    }
    out.push(rect(x, CONCOURSE_BOX.x1, z - 0.15, z + 0.15));
  }
  return out;
})();

/* ------------------------------------------------------------------ */
/* Ticketing (machines & counters)                                     */
/* ------------------------------------------------------------------ */

export interface TicketPoint {
  id: string;
  kind: 'machine' | 'counter';
  hall: HallId;
  /** Device / counter position. */
  x: number;
  z: number;
  foot: Rect;
  /** Where the customer stands. */
  use: P3;
  /** Direction in which the queue extends from `use`. */
  queueDir: { x: number; z: number };
  /** Yaw the customer faces. */
  faceYaw: number;
}

/** Island ticket office in the middle of the central hall (windows on both long sides). */
export const TICKET_OFFICE = rect(-8.5, 8.5, -2.3, 2.3);

export const TICKET_POINTS: TicketPoint[] = (() => {
  const out: TicketPoint[] = [];
  const y = LEVEL_Y[Level.Concourse];
  // Ticket windows on the east and west faces of the island office.
  for (const face of [1, -1] as const) {
    [-6, -2, 2, 6].forEach((x, i) => {
      out.push({
        id: `C${face === 1 ? 'E' : 'W'}${i + 1}`,
        kind: 'counter',
        hall: 'C',
        x,
        z: face * 1.9,
        foot: rect(x - 1.4, x + 1.4, face * 1.5, face * 2.3),
        use: p3(x, y, face * 3.2),
        queueDir: { x: 0, z: face },
        faceYaw: Math.atan2(0, -face),
      });
    });
  }
  // Ticket machines on the west wall of the central hall, between exits 4A and 4B.
  [-5, -3, -1, 1, 3, 5].forEach((x, i) => {
    out.push({
      id: `CM${i + 1}`,
      kind: 'machine',
      hall: 'C',
      x,
      z: -24.3,
      foot: rect(x - 0.4, x + 0.4, -24.85, -23.85),
      use: p3(x, y, -23.1),
      queueDir: { x: 0, z: 1 },
      faceYaw: Math.PI,
    });
  });
  // Ticket machines on the end wall of the south hall.
  [14, 16, 18].forEach((z, i) => {
    out.push({
      id: `SM${i + 1}`,
      kind: 'machine',
      hall: 'S',
      x: -139.3,
      z,
      foot: rect(-139.85, -138.85, z - 0.4, z + 0.4),
      use: p3(-138.1, y, z),
      queueDir: { x: 1, z: 0 },
      faceYaw: -Math.PI / 2,
    });
  });
  return out;
})();

/* ------------------------------------------------------------------ */
/* Concourse furniture                                                 */
/* ------------------------------------------------------------------ */

/** Glass staff booths beside each gate array. */
export const SERVICE_DESKS: Rect[] = GATE_ARRAYS.map((g) => rect(g.x - 1.6, g.x + 1.6, GATE_ARRAY_HALF + 0.9, GATE_ARRAY_HALF + 3.9));

export interface Shop {
  r: Rect;
  name: string;
  /** Unpaid hall the shop serves, or null for kiosks inside a paid area. */
  hall: HallId | null;
  /** Strip in front of the shop where customers stand. */
  front: Rect;
}

export const SHOPS: Shop[] = [
  { r: rect(-29.4, -20.5, -24.8, -19.5), name: '便利商店', hall: 'C', front: rect(-28.6, -21.3, -18.4, -17.8) },
  { r: rect(20.5, 29.4, -24.8, -19.5), name: '伴手禮', hall: 'C', front: rect(21.3, 28.6, -18.4, -17.8) },
  { r: rect(-139.8, -134, -12, 10), name: '美食街', hall: 'S', front: rect(-132.9, -132.3, -11, 9) },
  { r: rect(-121, -113, -24.8, -20), name: '咖啡', hall: 'S', front: rect(-120.2, -113.8, -18.9, -18.3) },
  { r: rect(100, 109.8, -24.8, -19), name: '便當', hall: null, front: rect(101, 109, -17.9, -17.3) },
  { r: rect(-60, -52, -3, 3), name: '便當', hall: null, front: rect(-59, -53, 3.7, 4.3) },
];

/** Restrooms (with nursing room) and coin lockers. `side` is the direction (along x) of the entrance. */
export const AMENITIES: { r: Rect; side: -1 | 1 }[] = [
  { r: rect(103, 109.8, 10, 24.8), side: -1 },
  { r: rect(-139.8, -134, -24.8, -15), side: 1 },
];

export const CONCOURSE_COLUMN_SIZE = 1.4;
/** Granite-clad piers carrying the track deck (two rows). */
export const CONCOURSE_COLUMNS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  // Every 20 m, clear of the three gate lines.
  for (let x = -120; x <= 100; x += 20) out.push({ x, z: 8 }, { x, z: -8 });
  return out;
})();

/** Waiting-area benches inside the paid areas. */
export interface Seat {
  x: number;
  z: number;
  /** Yaw while seated. */
  yaw: number;
  /** Where the passenger steps in front of the seat. */
  access: P3;
  paid: PaidId;
}

/**
 * Back-to-back bench blocks in the paid waiting areas (two seat rows each, so
 * there are no narrow alleys behind the seat backs).
 */
export const BENCH_BLOCKS: { r: Rect; paid: PaidId }[] = (() => {
  const out: { r: Rect; paid: PaidId }[] = [];
  const add = (xs: number[], paid: PaidId) => {
    for (const z of [-4.2, 0, 4.2]) for (const x of xs) out.push({ r: rect(x - 2.25, x + 2.25, z - 0.6, z + 0.6), paid });
  };
  add([48, 56, 64, 76, 84, 92, 100], 'N');
  add([-92, -84, -76, -68, -48], 'S');
  return out;
})();

export const BENCHES: Rect[] = BENCH_BLOCKS.map((b) => b.r);

export const SEATS: Seat[] = (() => {
  const out: Seat[] = [];
  const y = LEVEL_Y[Level.Concourse];
  for (const { r: b, paid } of BENCH_BLOCKS) {
    const cz = (b.z0 + b.z1) / 2;
    for (const face of [-1, 1] as const) {
      for (let i = 0; i < 6; i++) {
        const x = b.x0 + 0.375 + i * 0.75;
        out.push({ x, z: cz + face * 0.33, yaw: Math.atan2(0, face), access: p3(x, y, cz + face * 1.15), paid });
      }
    }
  }
  return out;
})();

/** Places where people wait standing inside each paid area. */
export const WAITING_STAND_ZONES: Record<PaidId, Rect[]> = {
  N: [rect(40, 100, 9.2, 11.8), rect(40, 100, -11.8, -9.2)],
  S: [rect(-104, -40, 9.2, 11.8), rect(-104, -40, -11.8, -9.2)],
};

/* ------------------------------------------------------------------ */
/* Platform furniture                                                  */
/* ------------------------------------------------------------------ */

/** No free-standing roof columns on the platforms (the roof spans from the outer walls). */
export const PLATFORM_COLUMNS: { x: number; z: number }[] = [];
export const PLATFORM_COLUMN_SIZE = 0.8;

/** Brick-clad equipment cores on the platform centre line. */
export const PLATFORM_CORES: Rect[] = ISLANDS.flatMap((isl) =>
  [-128, 0, 128].map((x) => rect(x - 1.5, x + 1.5, isl.center - 1.5, isl.center + 1.5)),
);

/** No enclosed waiting rooms on the platforms. */
export const PLATFORM_WAITING_ROOMS: Rect[] = [];

/* ------------------------------------------------------------------ */
/* Ground level (1F), decks & exits                                    */
/* ------------------------------------------------------------------ */

/** 1F bus terminal hall under the southern half of the station (exits 5 / 6). */
export const LOBBY_SOUTH = rect(-80, -17, -24, 24);
/** 1F lobby under the northern half (exit 7: taxi, pick-up, car parks). */
export const LOBBY_NORTH = rect(17, 80, 2, 24);

export const WEST_SIDEWALK = rect(-130, 130, -36, -24);
export const WEST_ROAD = rect(-260, 260, -50, -36);
export const WEST_PLAZA = rect(-130, 130, -95, -50);
export const EAST_SIDEWALK = rect(-130, 130, 24, 36);
export const EAST_ROAD = rect(-260, 260, 36, 46);
/** Surface car parks (P2–P4) north-east of the station. */
export const EAST_PARKING = rect(50, 130, 46, 105);
/** Multi-storey car park P1, linked to the 2F deck by two footbridges. */
export const P1_GARAGE = rect(-95, 45, 52, 100);

export const WEST_CROSSWALK_X = [-100, -20, 40, 100];
export const EAST_CROSSWALK_X = [70, 110];
export const CROSSWALKS: Rect[] = [
  ...WEST_CROSSWALK_X.map((x) => rect(x - 2.5, x + 2.5, WEST_ROAD.z0, WEST_ROAD.z1)),
  ...EAST_CROSSWALK_X.map((x) => rect(x - 2.5, x + 2.5, EAST_ROAD.z0, EAST_ROAD.z1)),
];

/** Intercity bus bays along the west side of the bus terminal hall. */
export const BUS_TERMINAL = rect(-86, -34, -36, -24);
export const BUS_BAYS: { x: number; z: number }[] = [-78, -66, -54, -42].map((x) => ({ x, z: -33.6 }));
/** Parked intercity buses at the bays (obstacles, bus axis along x). */
export const BUS_STALLS: Rect[] = BUS_BAYS.map((b) => rect(b.x - 5.6, b.x + 5.6, b.z - 1.4, b.z + 1.4));
export const BUS_CANOPY_COLUMNS: { x: number; z: number }[] = [];
export const TAXI_STAND = rect(40, 76, 26, 30);

/** Back-to-back parking bays on the surface lots (cars are obstacles). */
export const PARKING_ROWS: Rect[] = (() => {
  const out: Rect[] = [];
  for (const zc of [56, 75, 94]) out.push(rect(54, 87, zc - 5.5, zc + 5.5), rect(93, 126, zc - 5.5, zc + 5.5));
  return out;
})();

export const PLANTERS: Rect[] = (() => {
  const out: Rect[] = [];
  for (const x of [-70, -40, 40, 70, 100]) out.push(rect(x - 2, x + 2, -88, -84), rect(x - 2, x + 2, -64, -60));
  return out;
})();

/** Public bike docks on the station plaza (obstacles). */
export const BIKE_DOCKS: Rect[] = [rect(-34, -16, -57.2, -55.6)];

/**
 * 2F plaza deck in front of exits 4A / 4B. It bridges the west road; the grand
 * stair at its outer edge leads down to the station plaza.
 */
export const WEST_DECK = rect(-32, 32, WEST_DECK_EDGE_Z, -25);
/** 2F kerb-side walkway of the elevated drop-off road (exits 1A / 1B / 2). */
export const EAST_DECK = rect(-135, 60, 25, 29.5);
/** Elevated drop-off road in front of the east facade (render only). */
export const EAST_DECK_ROAD = rect(-150, 80, 29.5, 37.5);
/** Footbridges from the drop-off deck to car park P1 (cable-stayed in reality). */
export const FOOTBRIDGES: Rect[] = [rect(18, 22, 29.5, 55.5), rect(-72, -68, 29.5, 55.5)];

/** Doors in the long walls of the 1F lobbies (wall: east +1 / west -1). */
export const GROUND_DOORS: { x: number; wall: 1 | -1; width: number }[] = [
  ...[-70, -50, -30].flatMap((x) => [
    { x, wall: -1 as const, width: 6 },
    { x, wall: 1 as const, width: 6 },
  ]),
  ...[35, 50, 65].map((x) => ({ x, wall: 1 as const, width: 6 })),
];

/** Glazed outer walls of the 1F lobbies between their doors (obstacles). */
export const GROUND_WALLS: Rect[] = (() => {
  const out: Rect[] = [];
  const spans: { x0: number; x1: number; wall: 1 | -1 }[] = [
    { x0: LOBBY_SOUTH.x0, x1: LOBBY_SOUTH.x1, wall: -1 },
    { x0: LOBBY_SOUTH.x0, x1: LOBBY_SOUTH.x1, wall: 1 },
    { x0: LOBBY_NORTH.x0, x1: LOBBY_NORTH.x1, wall: 1 },
  ];
  for (const s of spans) {
    const z = s.wall * 24;
    let x = s.x0;
    const doors = GROUND_DOORS.filter((d) => d.wall === s.wall && d.x > s.x0 && d.x < s.x1).sort((a, b) => a.x - b.x);
    for (const d of doors) {
      out.push(rect(x, d.x - d.width / 2, z - 0.15, z + 0.15));
      x = d.x + d.width / 2;
    }
    out.push(rect(x, s.x1, z - 0.15, z + 0.15));
  }
  return out;
})();

/** Piers and deck columns standing on the ground (obstacles). */
export const GROUND_PIERS: { x: number; z: number; size: number; kind: 'station' | 'deck' }[] = (() => {
  const out: { x: number; z: number; size: number; kind: 'station' | 'deck' }[] = [];
  // Main piers of the station frame, below the concourse columns.
  for (let x = -160; x <= 160; x += 20) for (const z of [-8, 8]) out.push({ x, z, size: 1.6, kind: 'station' });
  // Columns of the west plaza deck, on both kerbs of the west road.
  for (const x of [-30, -10, 10, 30]) for (const z of [-35.3, -50.9]) out.push({ x, z, size: 0.9, kind: 'deck' });
  // Columns of the elevated drop-off road along the east side.
  for (let x = EAST_DECK_ROAD.x0; x <= EAST_DECK_ROAD.x1; x += 15)
    for (const z of [30.7, 35.3]) out.push({ x, z, size: 0.9, kind: 'deck' });
  return out;
})();

/** Elevated decks outside the 2F exits (walkable). */
export const EXIT_DECKS: Rect[] = [WEST_DECK, EAST_DECK, ...FOOTBRIDGES];

/**
 * Transfer corridor (2F) from exit 3 to TRA Xinwuri station and the MRT:
 * west out of the south hall, then south along two moving walkways.
 */
export const RAIL_CORRIDOR: Rect[] = [rect(-135, -127, -78, -25), rect(-215, -135, -78, -70)];
/** Longest straight stretch of the corridor (kept for labels). */
export const RAIL_BRIDGE = RAIL_CORRIDOR[1];
/** Moving walkways inside the corridor (render only; people walk on them). */
export const MOVING_WALKS: Rect[] = [rect(-200, -148, -76.7, -75.3), rect(-200, -148, -72.7, -71.3)];
/** TRA Xinwuri station hall at the end of the corridor. */
export const TRA_STATION = rect(-262, -215, -100, -58);

export type PortalTag = 'plaza' | 'bus' | 'layby' | 'parking' | 'pickup' | 'taxi' | 'rail' | 'drop' | 'p1';

export interface Portal {
  p: P3;
  tag: PortalTag;
}

export const PORTALS: Portal[] = (() => {
  const out: Portal[] = [];
  const y2 = LEVEL_Y[Level.Concourse];
  const g = (x: number, z: number, tag: PortalTag, y = 0) => out.push({ p: p3(x, y, z), tag });
  for (const x of [-120, -60, 0, 60, 120]) g(x, -92, 'plaza');
  g(-127, -70, 'plaza');
  g(127, -70, 'plaza');
  for (const b of BUS_BAYS) g(b.x + 3, -30.8, 'bus');
  for (const x of [-70, -40]) g(x, 34.8, 'layby');
  for (const x of [32, 84]) g(x, 34.8, 'pickup');
  g(48, 28, 'taxi');
  g(62, 28, 'taxi');
  for (const z of [65.5, 84.5, 103]) for (const x of [60, 90, 120]) g(x, z, 'parking');
  // 2F: kerb of the elevated drop-off road and the P1 footbridges.
  for (const x of [-40, -8, 8, 40]) g(x, 28.6, 'drop', y2);
  for (const f of FOOTBRIDGES) g((f.x0 + f.x1) / 2, 54.4, 'p1', y2);
  g(-212.5, -74, 'rail', y2);
  return out;
})();

export interface StationExit {
  id: string;
  label: string;
  /** Unpaid hall the exit opens from. */
  hall: HallId;
  /** Bank used between concourse and street, or null for exits on the 2F level. */
  bankId: string | null;
  portals: PortalTag[];
  weight: number;
  floor: '1F' | '2F';
  /** Position of the exit door (for signs and labels). */
  door: P3;
}

const door2F = (id: string): P3 => {
  const d = DOORWAYS.find((k) => k.id === id)!;
  return p3(d.x, LEVEL_Y[Level.Concourse], d.wall * CONCOURSE_BOX.z1);
};

export const EXITS: StationExit[] = [
  { id: '1A', label: '出口1A 臨停接送/第一停車場', hall: 'C', bankId: null, portals: ['drop', 'p1'], weight: 0.11, floor: '2F', door: door2F('1A') },
  { id: '1B', label: '出口1B 臨停接送/第一停車場', hall: 'C', bankId: null, portals: ['drop', 'p1'], weight: 0.09, floor: '2F', door: door2F('1B') },
  { id: '2', label: '出口2 第一停車場（南）', hall: 'S', bankId: null, portals: ['p1'], weight: 0.05, floor: '2F', door: door2F('2') },
  { id: '3', label: '出口3 臺鐵新烏日站/台中捷運 轉乘', hall: 'S', bankId: null, portals: ['rail'], weight: 0.3, floor: '2F', door: door2F('3') },
  { id: '4A', label: '出口4A 站前廣場', hall: 'C', bankId: 'W4', portals: ['plaza'], weight: 0.07, floor: '2F', door: door2F('4A') },
  { id: '4B', label: '出口4B 站前廣場', hall: 'C', bankId: 'W4', portals: ['plaza'], weight: 0.06, floor: '2F', door: door2F('4B') },
  { id: '5', label: '出口5 公車站（東側）', hall: 'C', bankId: 'G5', portals: ['layby'], weight: 0.07, floor: '1F', door: p3(-50, 0, 24) },
  { id: '6', label: '出口6 客運轉運站（西側）', hall: 'C', bankId: 'G5', portals: ['bus'], weight: 0.11, floor: '1F', door: p3(-50, 0, -24) },
  { id: '7', label: '出口7 計程車/接送/停車場', hall: 'C', bankId: 'G7', portals: ['taxi', 'pickup', 'parking'], weight: 0.14, floor: '1F', door: p3(50, 0, 24) },
];

export const exitById = (id: string): StationExit => {
  const e = EXITS.find((k) => k.id === id);
  if (!e) throw new Error(`Unknown exit ${id}`);
  return e;
};

/** Surrounding buildings (render only). */
export const BUILDINGS: { r: Rect; h: number; hue: number; name?: string }[] = (() => {
  const out: { r: Rect; h: number; hue: number; name?: string }[] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  // TRA Xinwuri station block at the end of the transfer corridor.
  out.push({ r: TRA_STATION, h: 16, hue: 0.55, name: '臺鐵新烏日站' });
  for (const side of [-1, 1] as const) {
    let x = -320;
    while (x < 320) {
      const w = 30 + rnd() * 40;
      const z0 = side === 1 ? 150 : -114;
      const d = 20 + rnd() * 30;
      // Low-rise blocks on the plaza side keep the default overview unobstructed.
      const h = side === 1 ? 10 + rnd() * 45 : 6 + rnd() * 14;
      if (!(side === -1 && x < -195)) {
        out.push({ r: rect(x + 3, x + w - 3, z0, z0 + side * d), h, hue: rnd() });
      }
      x += w;
    }
  }
  return out;
})();

export const STREET_LIGHTS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  for (let x = -240; x <= 240; x += 30) out.push({ x, z: -36.6 }, { x, z: -49.4 }, { x: x + 15, z: 36.6 }, { x: x + 15, z: 45.4 });
  return out;
})();

/* ------------------------------------------------------------------ */
/* Walkable regions (navmesh source)                                   */
/* ------------------------------------------------------------------ */

export interface WalkRegion {
  level: Level;
  base: Rect[];
  holes: Rect[];
}

const banksUpTo = (level: Level) => BANKS.filter((b) => b.upper === level);
const banksFrom = (level: Level) => BANKS.filter((b) => b.lower === level);

/** Platform-level obstacles (also used to validate queue slots). */
export const platformHoles = (): Rect[] => [
  ...banksUpTo(Level.Platform).map((b) => bankSlabOpening(b)),
  ...ELEVATORS.map((e) => e.shaft),
  ...PLATFORM_CORES,
];

export const walkRegions = (): WalkRegion[] => {
  const gateHalfLen = GATE_CABINET.length / 2;

  const ground: WalkRegion = {
    level: Level.Ground,
    base: [LOBBY_SOUTH, LOBBY_NORTH, WEST_SIDEWALK, WEST_PLAZA, EAST_SIDEWALK, EAST_PARKING, ...CROSSWALKS],
    holes: [
      ...banksFrom(Level.Ground).map((b) => bankFootprint(b)),
      ...PARKING_ROWS,
      ...PLANTERS,
      ...BIKE_DOCKS,
      ...BUS_STALLS,
      ...GROUND_WALLS,
      ...GROUND_PIERS.map((p) => footprintRect(p.x, p.z, p.size, p.size)),
    ],
  };

  const concourse: WalkRegion = {
    level: Level.Concourse,
    base: [CONCOURSE_BOX, ...EXIT_DECKS, ...RAIL_CORRIDOR],
    holes: [
      ...banksFrom(Level.Concourse).map((b) => bankFootprint(b)),
      ...banksUpTo(Level.Concourse)
        .filter((b) => !b.outdoor)
        .map((b) => bankSlabOpening(b)),
      ...GATE_ARRAYS.map((g) => rect(g.x - gateHalfLen, g.x + gateHalfLen, -GATE_ARRAY_HALF, GATE_ARRAY_HALF)),
      ...PAID_FENCES.map((f) => expand(f, 0.2)),
      ...FACADE_WALLS,
      TICKET_OFFICE,
      ...TICKET_POINTS.map((t) => t.foot),
      ...SERVICE_DESKS,
      ...SHOPS.map((s) => s.r),
      ...AMENITIES.map((a) => a.r),
      ...CONCOURSE_COLUMNS.map((c) => footprintRect(c.x, c.z, CONCOURSE_COLUMN_SIZE, CONCOURSE_COLUMN_SIZE)),
      ...ELEVATORS.map((e) => e.shaft),
      ...BENCHES,
    ],
  };

  const platform: WalkRegion = {
    level: Level.Platform,
    base: ISLANDS.map((isl) => rect(PLATFORM_X0, PLATFORM_X1, isl.z0 + EDGE_ZONE, isl.z1 - EDGE_ZONE)),
    holes: platformHoles(),
  };

  return [ground, concourse, platform];
};

/** Number of usable queue slots for a door line (stops before obstacles). */
export const doorSlotCount = (track: Track, door: DoorSpot, line: 0 | 1): number => {
  const holes = platformHoles().map((h) => expand(h, 0.5));
  let k = 0;
  while (k < DOOR_QUEUE.maxSlots) {
    const p = doorQueueSlot(track, door, line, k);
    if (holes.some((h) => inRect(h, p.x, p.z))) break;
    k++;
  }
  return k;
};
