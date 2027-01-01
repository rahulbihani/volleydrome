// How a volleyball flies: gravity, air drag, and the Magnus effect, which is how spin bends the path. The match, the computer players and the drawing
// all ask here where the ball will be, so they always agree.
// Drag grows with speed. Over one flight it is taken as a share of the speed lost per second, k, set from how fast that
// flight is, which keeps exact formulas. Spin adds to or takes from the pull downwards, g, and gives a sideways pull, az.
import { FLOOR, hit } from './impulse.js';
export const G = 9.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// A 270 g ball 21 cm across. Its drag coefficient falls from about 0.47 to 0.2 as it passes 10 to 16 m/s.
export const drag = (v) => clamp(v * (0.036 - 0.0206 * clamp((v - 10) / 6, 0, 1)), 0.03, 0.6);
// The Magnus effect: a spinning ball drags air round with it and is pushed square to both its spin and its path. The push is half the
// air's density x the ball's face x lift x speed squared, over its weight, and lift is about the speed of the skin over the speed of
// the ball. That leaves turns per second x speed x this number. Past a lift of 0.35, more spin adds nothing.
export const MAGNUS = ((0.5 * 1.2 * Math.PI * 0.105 ** 2) / 0.27) * 0.105 * 2 * Math.PI;
export const magnus = (turns, v) => Math.sign(turns) * Math.min(MAGNUS * Math.abs(turns) * v, 0.027 * v * v);
// After t seconds: how far one metre per second has carried, and how far one metre per second squared has pulled.
export const carry = (k, t) => -Math.expm1(-k * t) / k;
export const pull = (k, t) => (t - carry(k, t)) / k;

export const heightAt = (b, t) => b.y + b.vy * carry(b.k, t) - b.g * pull(b.k, t);
export const xAt = (b, t) => b.x + b.vx * carry(b.k, t);
export const zAt = (b, t) => b.z + b.vz * carry(b.k, t) + b.az * pull(b.k, t);
// Seconds until the ball is above the net, or -1.
export function netTime(b) { if (!b.vx) return -1; const u = 1 + (b.k * b.x) / b.vx; return u > 0 ? -Math.log(u) / b.k : -1; }
// Seconds until the ball falls through a height, or -1 if it never does.
export function fallTime(b, h) {
  const top = b.vy > 0 ? Math.log(1 + (b.vy * b.k) / b.g) / b.k : 0, room = heightAt(b, top) - h; if (room < 0) return -1;
  let t = top + Math.sqrt((2 * room) / b.g); if (room < 1e-9) return t;
  for (let i = 0; i < 6; i++) { const v = b.vy * Math.exp(-b.k * t) - b.g * carry(b.k, t); if (v > -1e-6) break; t -= (heightAt(b, t) - h) / v; }
  return t;
}
// Send the ball so that it is at a place, at height h, after t seconds. dip: extra pull downwards. side: pull towards +z.
export function drive(b, tx, tz, t, h, dip = 0, side = 0) {
  b.k = drag(Math.hypot(tx - b.x, tz - b.z, h - b.y) / t); b.g = G + dip; b.az = side; const a = carry(b.k, t);
  b.vx = (tx - b.x) / a; b.vz = (tz - b.z - side * pull(b.k, t)) / a; b.vy = (h - b.y + b.g * pull(b.k, t)) / a;
}
// The same, with the pull worked out from the spin, in turns per second. top: topspin. side: sidespin that bends the ball towards +z.
export function strike(b, tx, tz, t, h, top = 0, side = 0) {
  const v = Math.hypot(tx - b.x, tz - b.z) / t; drive(b, tx, tz, t, h, magnus(top, v), magnus(side, Math.abs(tx - b.x) / t)); spin(b, top, -side * Math.sign(b.vx));
}
// After a bounce the spin is new, and so is the push.
export function bend(b) { const v = Math.hypot(b.vx, b.vz), w = 2 * Math.PI; b.g = G + (v > 0.01 ? magnus((b.wx * b.vz - b.wz * b.vx) / v / w, v) : 0); b.az = magnus((-b.wy * Math.sign(b.vx)) / w, Math.abs(b.vx)); }
// Send the ball up to a highest point, to come down through height h at a place. top: topspin, so below 0 is backspin, which holds it up.
export function launch(b, tx, tz, apex, h, top = 0) {
  const rise = apex - b.y, t0 = (Math.sqrt(2 * G * rise) + Math.sqrt(2 * G * (apex - h))) / G, g = G + magnus(top, Math.hypot(tx - b.x, tz - b.z) / t0); b.g = g; b.az = 0;
  b.k = drag(Math.hypot((tx - b.x) / t0, (tz - b.z) / t0, 0.55 * Math.sqrt(2 * G * rise)));
  b.vy = Math.sqrt(2 * g * rise); for (let i = 0; i < 5; i++) b.vy -= (b.vy / b.k - (g / b.k ** 2) * Math.log(1 + (b.vy * b.k) / g) - rise) * ((g + b.k * b.vy) / b.vy);
  const a = carry(b.k, fallTime(b, h)); b.vx = (tx - b.x) / a; b.vz = (tz - b.z) / a; spin(b, top);
}
export function fly(b, dt) {
  const e = Math.exp(-b.k * dt), a = carry(b.k, dt), c = pull(b.k, dt);
  b.x += b.vx * a; b.y += b.vy * a - b.g * c; b.z += b.vz * a + b.az * c;
  b.vx *= e; b.vy = b.vy * e - b.g * a; b.vz = b.vz * e + b.az * a;
}
// The floor: the ball comes back at 0.72 of the speed, and rubs. Rubbing trades speed for spin until the ball rolls
// instead of sliding.
export const bounce = (b, r) => hit(b, 0, 1, 0, r, ...FLOOR);
export function roll(b, r, dt) { const v = Math.hypot(b.vx, b.vz), n = v > 0 ? Math.max(0, v - 0.4 * dt) / v : 0; b.vx *= n; b.vz *= n; b.wx = b.vz / r; b.wy *= 1 - dt; b.wz = -b.vx / r; }
// Spin in turns per second. Forward: over the top the way the ball is going. Backward is below 0.
export function spin(b, forward, side = 0) { const v = Math.hypot(b.vx, b.vz) || 1, w = forward * 2 * Math.PI; b.wx = (b.vz / v) * w; b.wz = (-b.vx / v) * w; b.wy = side * 2 * Math.PI; }
