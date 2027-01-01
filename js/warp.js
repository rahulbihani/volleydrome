// Motion warping. The match decides where a player stands; the ball decides where the drawn body has to be at the touch.
// The difference is spread over the whole approach, so the body arrives there on time instead of being pulled there at the last moment.
export const EARLY = 0.6, BACK = 0.75; // seconds before a touch that the shift may begin, and seconds after it to be back in place
const SOFT = 8, SHARP = 70; // how gently a shift that is no longer wanted fades, and the hardest push allowed, in m/s²

export class Warp {
  constructor() { this.reset(); }
  reset() { this.x = this.z = this.vx = this.vz = 0; }
  // Be shifted by (x, z) in `left` seconds, and be at rest there. This is the path with the gentlest push from any start.
  to(x, z, left, dt) {
    const T = Math.max(left, dt, 1 / 60); let ax = (6 * (x - this.x)) / (T * T) - (4 * this.vx) / T, az = (6 * (z - this.z)) / (T * T) - (4 * this.vz) / T;
    const a = Math.hypot(ax, az), k = a > SHARP ? SHARP / a : 1; this.push(ax * k, az * k, dt);
  }
  fade(dt) { this.push(-SOFT * SOFT * this.x - 2 * SOFT * this.vx, -SOFT * SOFT * this.z - 2 * SOFT * this.vz, dt); }
  push(ax, az, dt) { this.x += this.vx * dt + 0.5 * ax * dt * dt; this.z += this.vz * dt + 0.5 * az * dt * dt; this.vx += ax * dt; this.vz += az * dt; }
}

// Where the match will have a player in `left` seconds: on along the jump, or running for the spot and stopping there.
export function arrive(p, left, spot, out = {}) {
  if (p.y > 0) { out.x = p.x + p.vx * left; out.z = p.z + p.vz * left; return out; }
  const to = spot || { x: p.tx, z: p.tz }, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
  const run = spot ? d : Math.min(d, Math.min(Math.hypot(p.vx, p.vz) * left + 8 * left * left, 5 * left)), k = d > 0 ? run / d : 0;
  out.x = p.x + dx * k; out.z = p.z + dz * k; return out;
}
