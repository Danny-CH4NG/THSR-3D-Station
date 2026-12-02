/** Simulation time is expressed in seconds since midnight. */

export const HOUR = 3600;
export const MINUTE = 60;

export const hm = (h: number, m = 0, s = 0) => h * HOUR + m * MINUTE + s;

const pad = (n: number) => String(n).padStart(2, '0');

export const formatClock = (t: number, withSeconds = true): string => {
  const total = Math.max(0, Math.floor(t));
  const h = Math.floor(total / HOUR) % 24;
  const m = Math.floor((total % HOUR) / MINUTE);
  const s = total % MINUTE;
  return withSeconds ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}`;
};

export const formatDuration = (sec: number): string => {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m} 分` : `${m} 分 ${r} 秒`;
};

/** Smooth interpolation of a 24-entry hourly table (values at hour midpoints). */
export const hourlyInterp = (table: readonly number[], t: number): number => {
  const h = t / HOUR - 0.5;
  const i0 = Math.floor(h);
  const f = h - i0;
  const a = table[((i0 % 24) + 24) % 24];
  const b = table[(((i0 + 1) % 24) + 24) % 24];
  return a + (b - a) * f;
};

/** Smoothstep window: 1 inside [a, b], easing over `ramp` seconds at both ends. */
export const window01 = (t: number, a: number, b: number, ramp: number): number => {
  if (t <= a - ramp || t >= b + ramp) return 0;
  if (t >= a && t <= b) return 1;
  const x = t < a ? (t - (a - ramp)) / ramp : ((b + ramp) - t) / ramp;
  return x * x * (3 - 2 * x);
};
