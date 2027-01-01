// The sums behind inverse kinematics: given where a hand or foot must be, how far do the joints bend? Lengths in metres.
const { sin, cos, max, min, hypot, acos } = Math;
export const THIGH = 0.46, SHIN = 0.45, REACH = THIGH + SHIN - 0.004;
// From the ankle: down to the sole, forward to the ball of the foot. The highest a heel rolls.
const SOLE = 0.057, BALL = 0.12, ROLL = 1.05;

// Angle of the lower limb that makes two bones exactly d long together.
export const fold = (d, a, b) => acos(max(-1, min(1, (d * d - a * a - b * b) / (2 * a * b))));
// Height of the ankle, and how far it is behind the ball of the foot, with the heel rolled up by t.
export const ankleUp = (t) => SOLE * cos(t) + BALL * sin(t), ankleBack = (t) => BALL * cos(t) - SOLE * sin(t);
// The least heel roll that lets a leg reach, or -1 if none does. h: hip height, along: ball of the foot ahead of the hip, side: across.
export function heel(h, along, side, least = 0) {
  const len = (t) => hypot(h - ankleUp(t), along - ankleBack(t), side);
  if (len(least) <= REACH) return least; let lo = least, hi = max(least, ROLL); if (len(hi) > REACH) return -1;
  for (let i = 0; i < 9; i++) { const t = (lo + hi) / 2; if (len(t) > REACH) lo = t; else hi = t; } return hi;
}
