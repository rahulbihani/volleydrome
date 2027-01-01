// Impulses: what happens in the instant two things collide. The push is worked out from the ball's weight, speed and spin, the
// angle it comes in at, how springy the surface is and how much it rubs. Whatever the ball gains, the other side loses.
export const MASS = 0.27; // kg
const HOLLOW = 2 / 3; // a volleyball is a hollow shell, which decides how readily it spins

// (nx, ny, nz): straight out of the surface. spring: share of the speed given back. rub: grip.
// other: { mass, vx, vy, vz } for something that can move. Returns the push on the ball in newton seconds, or null if they are parting.
export function hit(b, nx, ny, nz, r, spring, rub, other = null) {
  const M = other ? 1 / other.mass : 0, ox = other?.vx || 0, oy = other?.vy || 0, oz = other?.vz || 0;
  // How the skin of the ball moves against the surface: its flight plus its spin.
  const ux = b.vx - ox - r * (b.wy * nz - b.wz * ny), uy = b.vy - oy - r * (b.wz * nx - b.wx * nz), uz = b.vz - oz - r * (b.wx * ny - b.wy * nx), into = ux * nx + uy * ny + uz * nz;
  if (into >= 0) return null; const J = (-(1 + spring) * into) / (1 / MASS + M);
  // Rubbing trades speed for spin, as far as the grip allows, and no further than rolling.
  const tx = ux - into * nx, ty = uy - into * ny, tz = uz - into * nz, slip = Math.hypot(tx, ty, tz), k = slip > 1e-6 ? Math.min(rub * J, slip / ((1 + 1 / HOLLOW) / MASS + M)) / slip : 0;
  const jx = J * nx - k * tx, jy = J * ny - k * ty, jz = J * nz - k * tz, I = HOLLOW * MASS * r;
  b.vx += jx / MASS; b.vy += jy / MASS; b.vz += jz / MASS;
  b.wx -= (ny * jz - nz * jy) / I; b.wy -= (nz * jx - nx * jz) / I; b.wz -= (nx * jy - ny * jx) / I;
  return { x: jx, y: jy, z: jz, size: Math.hypot(jx, jy, jz) };
}
// Springiness and grip of what a ball can meet. Below 0 the surface gives way: a net tape bends and lets the ball push past.
export const FLOOR = [0.72, 0.5], BOARD = [0.45, 0.4], BODY = [0.4, 0.3], NETTING = [0.1, 0.6], TAPE = [-0.45, 0.5], PERSON = 75;

// A body part jolted by a push swings back like a sprung weight. x and z are how far it has been knocked, in radians.
export class Jolt {
  constructor() { this.reset(); }
  reset() { this.x = this.z = this.vx = this.vz = 0; }
  push(x, z) { this.vx += x; this.vz += z; }
  ease(dt, w = 11, most = 0.2) {
    const e = Math.exp(-w * dt); for (const [a, v] of [['x', 'vx'], ['z', 'vz']]) { const j = this[v] + w * this[a], to = (this[a] + j * dt) * e; this[v] = (this[v] - w * j * dt) * e; this[a] = Math.max(-most, Math.min(most, to)); }
  }
}
