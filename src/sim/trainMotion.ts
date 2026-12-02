/**
 * Analytic train kinematics around the station stop.
 * Trains enter the platform at cruising speed and brake to a stop with the
 * train center at x = 0; on departure they accelerate up to line speed.
 */
export const MOTION = {
  /** Speed when braking starts (m/s, 90 km/h). */
  approachSpeed: 25,
  brakeDecel: 0.75,
  accel: 0.55,
  /** Speed reached on the station throat (m/s, ~160 km/h). */
  lineSpeed: 45,
  /** Seconds before the stop when the train becomes part of the scene. */
  leadTime: 75,
  /** Seconds after departure when the train leaves the scene. */
  tailTime: 70,
} as const;

const BRAKE_T = MOTION.approachSpeed / MOTION.brakeDecel;
const BRAKE_D = 0.5 * MOTION.brakeDecel * BRAKE_T * BRAKE_T;
const ACC_T = MOTION.lineSpeed / MOTION.accel;
const ACC_D = 0.5 * MOTION.accel * ACC_T * ACC_T;

/** Distance still to travel before stopping, given time until stop (s >= 0). */
export const approachDistance = (timeToStop: number): number => {
  const t = Math.max(0, timeToStop);
  if (t <= BRAKE_T) return 0.5 * MOTION.brakeDecel * t * t;
  return BRAKE_D + MOTION.approachSpeed * (t - BRAKE_T);
};

export const approachSpeed = (timeToStop: number): number => {
  const t = Math.max(0, timeToStop);
  return t <= BRAKE_T ? MOTION.brakeDecel * t : MOTION.approachSpeed;
};

/** Distance travelled since departure (s >= 0). */
export const departDistance = (timeSinceDeparture: number): number => {
  const t = Math.max(0, timeSinceDeparture);
  if (t <= ACC_T) return 0.5 * MOTION.accel * t * t;
  return ACC_D + MOTION.lineSpeed * (t - ACC_T);
};

export const departSpeed = (timeSinceDeparture: number): number => {
  const t = Math.max(0, timeSinceDeparture);
  return t <= ACC_T ? MOTION.accel * t : MOTION.lineSpeed;
};
