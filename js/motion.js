// Motion matching. When the game loads, a stand-in player acts out hundreds of short runs: starts, sidesteps, backpedals, stops
// and turns. Every moment is kept with what the feet are doing and where the body goes in the next half second. In a match each
// moving player looks for the moment that best fits their own feet, speed and path, and carries on from there. A stop in the
// library was planned from its first step, so the last step lands where the player stops.
// The movements are the game's own, not recordings of a person. No graphics here, so it runs in Node.
import { THIGH, SHIN } from './ik.js';

const { sin, cos, PI, max, min, abs, hypot, atan2, sqrt, round } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), angle = (a) => atan2(sin(a), cos(a));
const FPS = 30, STEP = 1 / 120, GRIP = 16, TOP = 5;
export const AHEAD = [0.15, 0.3, 0.5]; // seconds
const NAMES = ['lh', 'rh', 'lk', 'rk', 'hip', 'lift', 'wide', 'lean', 'twist', 'lx', 'rx', 'lz', 'rz', 'le', 're']; // the joints a stride moves
export const pace = (v) => 5.2 + v * 0.95; // how fast the legs cycle, in radians a second

// One step of a player heading for a spot, by the same rules as in a match.
function chase(p, tx, tz, top, dt) {
  const dx = tx - p.x, dz = tz - p.z, d = hypot(dx, dz) || 1e-9, want = min(top, d * 7, sqrt(1.5 * GRIP * d)), ax = (dx / d) * want - p.vx, az = (dz / d) * want - p.vz, a = hypot(ax, az), k = a > 0 ? min(1, dt * 8, (GRIP * dt) / a) : 0;
  p.vx += ax * k; p.vz += az * k; p.x += p.vx * dt; p.z += p.vz * dt;
}
// The stride itself. go: the way of travel seen from the chest. low: how far the hips sink, for braking, pushing off and turning.
function stride(v, go, phase, low, brake) {
  const s = sin(phase), c = cos(phase), a = min(1, v / 5), step = min(0.75, v / (0.88 * pace(v))), f = abs(go) > PI / 2 ? -1 : 1; if (f < 0) go -= Math.sign(go) * PI;
  const hip = clamp(go, -1.2, 1.2), sink = 0.2 * low, reach = 0.1 * brake * f;
  return { lean: 0.12 + 0.2 * a * f - 0.12 * brake * f, hip, twist: s * 0.18 * a - hip * 0.85, lh: -0.18 - s * step * f - sink - reach, rh: -0.18 + s * step * f - sink - reach, lk: 0.35 + max(0, c) * 1.35 * a + sink * 1.7, rk: 0.35 + max(0, -c) * 1.35 * a + sink * 1.7,
    lx: s * 0.8 * a - 0.15, rx: -s * 0.8 * a - 0.15, lz: 0.14 + 0.16 * brake, rz: 0.14 + 0.16 * brake, le: -1.35, re: -1.35, lift: abs(s) * 0.045 * a * (1 - low), wide: 0.03 + 0.07 * low };
}
// Where each ankle is under the hips, right then left: sideways, forwards, up.
export function ankles(p) {
  const S = sin(p.hip || 0), C = cos(p.hip || 0), out = [];
  for (const [s, h, n] of [[-1, p.rh || 0, p.rk || 0], [1, p.lh || 0, p.lk || 0]]) { const y = THIGH * cos(h) + SHIN * cos(h + n), z = -THIGH * sin(h) - SHIN * sin(h + n), x = s * (0.095 + y * (p.wide || 0)); out.push(x * C + z * S, z * C - x * S, -y); }
  return out;
}

// ───── the library ─────
// 6 numbers for the feet, 6 for how they move, 2 for speed, 2 for each look ahead.
const SIZE = 14 + AHEAD.length * 2, WEIGHT = [...Array(6).fill(0.8), ...Array(6).fill(0.55), 1.3, 1.3, 0.8, 0.8, 1, 1, 1.2, 1.2];
let lib = null;
// marks: [time from which, x, z]. foot: which foot leads.
function act(clips, marks, foot) {
  const p = { x: 0, z: 0, vx: 0, vz: 0 }, path = []; let yaw = 0, t = 0, still = 0, n = 0;
  while (t < 3 && still < 0.12) {
    while (marks[n + 1] && t >= marks[n + 1][0]) n++; chase(p, marks[n][1], marks[n][2], TOP, STEP); const v = hypot(p.vx, p.vz), to = v > 2.6 ? atan2(p.vx, p.vz) : 0, d = angle(to - yaw); yaw += clamp(d * min(1, STEP * 11), -STEP * 10, STEP * 10);
    path.push({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, v, yaw, t }); t += STEP; still = v < 0.5 && t > 0.2 && n === marks.length - 1 ? still + STEP : 0;
  }
  // Plan the steps. Each stretch is stretched or squeezed a little so that a turn pushes off the outside foot, and a stop ends with both feet down.
  const last = path.length - 1, end = path.findLastIndex((q) => q.v > 0.8), stops = marks.slice(1).map((m) => round(m[0] / STEP)).filter((i) => i > 5 && i < end - 5).concat(max(end, 1)); let from = 0, phase = PI / 2 + foot * PI;
  stops.forEach((to, i) => {
    let sum = 0; for (let j = from; j < to; j++) sum += pace(path[j].v) * STEP; let goal;
    if (i < stops.length - 1) { const a = path[to], b = marks[i + 1], left = (b[1] - a.x) * a.vz - (b[2] - a.z) * a.vx > 0; goal = left ? 0 : PI; const near = phase + sum; goal += round((near - goal) / (2 * PI)) * 2 * PI; } else goal = PI / 2 + max(round((phase + sum - PI / 2) / PI), round((phase - PI / 2) / PI) + 1) * PI;
    const k = clamp((goal - phase) / (sum || 1), 0.7, 1.4); for (let j = from; j < to; j++) { path[j].phase = phase; phase += pace(path[j].v) * STEP * k; } from = to;
  });
  for (let j = from; j <= last; j++) path[j].phase = phase;
  const every = round(1 / FPS / STEP), frames = [];
  for (let i = 0; i <= last; i += every) {
    // How hard the player is braking or changing pace just now, and in the next tenth of a second: bodies get ready early.
    const q = path[i], a = path[max(0, i - 6)], b = path[min(last, i + 12)], dt = b.t - a.t || 1, v = max(q.v, 0.01), ax = (b.vx - a.vx) / dt, az = (b.vz - a.vz) / dt, along = (ax * q.vx + az * q.vz) / v, across = abs(ax * q.vz - az * q.vx) / v;
    const brake = clamp(-along / 13, 0, 1), low = clamp(max(brake, across / 13, along / 24), 0, 1); frames.push({ q, i, v, go: angle(atan2(q.vx, q.vz) - q.yaw), pose: stride(q.v, angle(atan2(q.vx, q.vz) - q.yaw), q.phase, low, brake) });
  }
  frames.forEach((f, n) => {
    const { q, i } = f, S = sin(q.yaw), C = cos(q.yaw), local = (x, z) => [x * C - z * S, x * S + z * C], feet = ankles(f.pose), nx = frames[min(n + 1, frames.length - 1)], pv = frames[max(n - 1, 0)], A = ankles(nx.pose), B = ankles(pv.pose), span = max(1, frames.indexOf(nx) - frames.indexOf(pv)) / FPS;
    f.x = [...feet, ...A.map((a, k) => (a - B[k]) / span), ...local(q.vx, q.vz)]; for (const s of AHEAD) { const w = path[min(last, i + round(s / STEP))]; f.x.push(...local(w.x - q.x, w.z - q.z)); }
    f.end = n >= frames.length - 3;
  });
  clips.push(frames);
}
export function library() {
  if (lib) return lib; const clips = [];
  for (let d = 0; d < 8; d++) for (const foot of [0, 1]) {
    const a = (d * PI) / 4, X = sin(a), Z = cos(a); for (const far of [0.5, 1, 1.7, 2.8, 4.5, 7]) act(clips, [[0, X * far, Z * far]], foot);
    for (const [at, away] of [[0.22, 1.5], [0.5, 3]]) for (const turn of [-3, -2, -1, 1, 2, 3, 4]) { const b = a + (turn * PI) / 4, p = { x: 0, z: 0, vx: 0, vz: 0 }; for (let t = 0; t < at; t += STEP) chase(p, X * 9, Z * 9, TOP, STEP); act(clips, [[0, X * 9, Z * 9], [at, p.x + sin(b) * away, p.z + cos(b) * away]], foot); }
  }
  const all = [], where = []; clips.forEach((c, i) => c.forEach((f, n) => { if (!f.end && f.v > 0.4) { all.push(f); where.push([i, n]); } }));
  // Each number is measured against how much it varies, so metres and metres a second can be compared.
  const scale = WEIGHT.map((w, k) => { let m = 0, s = 0; for (const f of all) m += f.x[k]; m /= all.length; for (const f of all) s += (f.x[k] - m) ** 2; return w / (sqrt(s / all.length) || 1); });
  const table = new Float32Array(all.length * SIZE); all.forEach((f, i) => f.x.forEach((v, k) => { table[i * SIZE + k] = v * scale[k]; }));
  return (lib = { clips, table, where, scale, count: all.length });
}
const query = new Float32Array(SIZE);
function cost(i, table) { let c = 0; for (let k = 0, o = i * SIZE; k < SIZE; k++) { const d = table[o + k] - query[k]; c += d * d; } return c; }
export function search(x) {
  const { table, count, scale } = library(); for (let k = 0; k < SIZE; k++) query[k] = x[k] * scale[k]; let best = 0, low = Infinity;
  for (let i = 0, o = 0; i < count; i++, o += SIZE) { let c = 0; for (let k = SIZE - 1; k >= 0 && c < low; k--) { const d = table[o + k] - query[k]; c += d * d; } if (c < low) { low = c; best = i; } } return { best, low };
}

// ───── one moving player ─────
export class Mover {
  constructor() { this.off = {}; this.reset(); }
  reset() { this.clip = null; this.at = 0; this.wait = 0; this.idle = 9; for (const n of NAMES) this.off[n] = 0; }
  // What the library is asked: the feet as they are now, the speed, and the way ahead.
  ask(p, was, pl, yaw, dt) {
    const S = sin(yaw), C = cos(yaw), out = ankles(p), old = was || out; const x = [...out]; for (let k = 0; k < 6; k++) x.push(was ? clamp((out[k] - old[k]) / dt, -9, 9) : 0);
    x.push(pl.vx * C - pl.vz * S, pl.vx * S + pl.vz * C); const g = { x: pl.x, z: pl.z, vx: pl.vx, vz: pl.vz }, top = max(TOP, hypot(pl.vx, pl.vz)); let t = 0;
    for (const s of AHEAD) { while (t < s - 1e-6) { if (pl.tx === undefined) { g.x += g.vx / 60; g.z += g.vz / 60; } else chase(g, pl.tx, pl.tz, top, 1 / 60); t += 1 / 60; } x.push((g.x - pl.x) * C - (g.z - pl.z) * S, (g.x - pl.x) * S + (g.z - pl.z) * C); } return x;
  }
  // p: the joints as drawn last time. go: the way of travel seen from the chest.
  move(p, pl, yaw, size, dt) {
    const L = library(), v = hypot(pl.vx, pl.vz), go = angle(atan2(pl.vx, pl.vz) - yaw), feet = ankles(p);
    if (dt > 0) {
      if (this.idle > 0.12) this.reset(); this.idle = 0; this.wait -= dt; const c = this.clip && L.clips[this.clip[0]];
      if (!c || this.wait <= 0 || this.at >= c.length - 2) {
        const x = this.ask(p, this.feet, pl, yaw, this.gap || dt), { best, low } = search(x), [i, n] = L.where[best]; let stay = Infinity;
        if (c && this.at < c.length - 2) { const f = c[round(this.at)].x; stay = 0; for (let k = 0; k < SIZE; k++) stay += (f[k] * L.scale[k] - query[k]) ** 2; }
        // Change only for something clearly better, and never to the moment already playing.
        if (low < stay * 0.7 - 0.05 && !(c && this.clip[0] === i && abs(n - this.at) < 4)) { const old = c && this.read(v, go, size); this.clip = [i]; this.at = n; const now = this.read(v, go, size); for (const j of NAMES) this.off[j] = (old ? old[j] + this.off[j] : p[j] ?? now[j]) - now[j]; this.switched = (this.switched || 0) + 1; }
        this.wait = 0.1;
      } else this.at += dt * FPS * this.rate(v);
    }
    this.feet = feet; this.gap = dt; const o = this.read(v, go, size), fade = dt > 0 ? Math.exp(-dt * 14) : 1; for (const n of NAMES) { this.off[n] *= fade; o[n] += this.off[n]; } return o;
  }
  frame() { const c = library().clips[this.clip[0]], i = min(c.length - 1, Math.floor(this.at)); return [c[i], c[min(c.length - 1, i + 1)], min(1, this.at - i)]; }
  rate(v) { return clamp(pace(v) / pace(this.frame()[0].v), 0.8, 1.25); }
  // The moment being played, fitted to this player: strides as long as the speed needs, hips turned the way they are really going.
  read(v, go, size) {
    const [a, b, k] = this.frame(), o = { step: true }, was = max(0.6, a.v + (b.v - a.v) * k); for (const n of NAMES) o[n] = a.pose[n] + (b.pose[n] - a.pose[n]) * k;
    const mid = (o.lh + o.rh) / 2, longer = clamp(v / was / this.rate(v) / size, 0.6, 1.5); o.lh = mid + (o.lh - mid) * longer; o.rh = mid + (o.rh - mid) * longer;
    const back = (g) => abs(g) > PI / 2, turn = (g) => clamp(back(g) ? g - Math.sign(g) * PI : g, -1.2, 1.2); if (back(go) === back(a.go)) { const more = clamp(turn(go) - turn(a.go), -0.6, 0.6); o.hip += more; o.twist -= more * 0.85; }
    const c = cos(a.q.phase + (b.q.phase - a.q.phase) * k); o.stance = [c > 0, c <= 0]; return o;
  }
  rest(dt) { this.idle += dt || 0; this.feet = null; }
}
