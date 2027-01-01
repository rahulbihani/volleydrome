// Cloth. A sheet is a set of points with weight, tied to their neighbours by threads that can go slack but hardly stretch.
// Each point keeps its own speed, so cloth lags behind when the body under it starts, swings on when it stops, and settles.
const { sqrt, sin, cos, min, max, exp, PI, hypot } = Math;

export class Sheet {
  // goal: where the points hang at rest. fixed: 1 where the cloth is sewn on. ties: [a, b, how short, how long], as shares of the rest length.
  constructor(goal, fixed, ties) {
    this.n = fixed.length; this.fixed = fixed; this.p = Float64Array.from(goal); this.v = new Float64Array(this.n * 3); this.goal = Float64Array.from(goal); this.old = Float64Array.from(goal); this.q = new Float64Array(this.n * 3);
    this.ties = ties.map(([a, b, lo, hi]) => { const l = hypot(goal[a * 3] - goal[b * 3], goal[a * 3 + 1] - goal[b * 3 + 1], goal[a * 3 + 2] - goal[b * 3 + 2]); return { a, b, lo: l * lo, hi: l * hi }; });
  }
  reset() { this.p.set(this.goal); this.old.set(this.goal); this.v.fill(0); }
  // hold: how firmly the shape is kept. air: drag of still air. damp: friction with the body. size: scale of the wearer.
  // press(q): keeps the points out of whatever is in the way.
  step(dt, { hold, air, damp, size = 1, pull = null }, press) {
    const { p, v, q, goal, old, fixed, ties, n } = this, parts = min(8, Math.ceil(dt / 0.0085)), h = dt / parts, K = hold * hold, fade = 1 / (1 + (air + damp) * h + K * h * h);
    for (let s = 1; s <= parts; s++) {
      const u = s / parts;
      for (let k = 0, i = 0; k < n; k++) for (let c = 0; c < 3; c++, i++) { // stepped so that it stays calm however stiff the cloth is
        const move = goal[i] - old[i], g = old[i] + move * u; q[i] = fixed[k] ? g : p[i] + (v[i] + h * (K * (g - p[i]) + (damp * move) / dt + (pull ? pull[c] : 0))) * fade * h;
      }
      for (let r = 0; r < 3; r++) for (const t of ties) {
        const a = t.a * 3, b = t.b * 3, x = q[b] - q[a], y = q[b + 1] - q[a + 1], z = q[b + 2] - q[a + 2], d = sqrt(x * x + y * y + z * z) || 1e-9, lo = t.lo * size, hi = t.hi * size, off = d > hi ? d - hi : d < lo ? d - lo : 0; if (!off) continue;
        const fa = fixed[t.a], fb = fixed[t.b], sum = 2 - fa - fb; if (!sum) continue; const k = off / d / sum; if (!fa) { q[a] += x * k; q[a + 1] += y * k; q[a + 2] += z * k; } if (!fb) { q[b] -= x * k; q[b + 1] -= y * k; q[b + 2] -= z * k; }
      }
      if (press) press(q, u);
      for (let i = 0; i < n * 3; i++) { v[i] = (q[i] - p[i]) / h; p[i] = q[i]; }
    }
    old.set(goal);
  }
}

// ───── the net ─────
// A mesh sewn to a cord along the top, the bottom and both sides. x is across the court. It sleeps until something hits it.
export class Net {
  constructor(long, high, nz = 41, ny = 7) {
    const goal = [], fixed = [], ties = [], at = (i, j) => j * nz + i; this.nz = nz; this.ny = ny; this.awake = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { goal.push(0, high / 2 - (high * j) / (ny - 1), -long / 2 + (long * i) / (nz - 1)); fixed.push(j === 0 || j === ny - 1 || i === 0 || i === nz - 1 ? 1 : 0); if (i) ties.push([at(i - 1, j), at(i, j), 0, 1.1]); if (j) ties.push([at(i, j - 1), at(i, j), 0, 1.16]); }
    this.sheet = new Sheet(goal, Uint8Array.from(fixed), ties);
  }
  // A ball at speed v meets the net at height y and place z, going towards o (1 or -1). The mesh takes up its speed.
  hit(v, y, z, o) { const s = this.sheet; for (let i = 0; i < s.n; i++) { if (s.fixed[i]) continue; const d = (s.p[i * 3 + 1] - y) ** 2 + (s.p[i * 3 + 2] - z) ** 2; s.v[i * 3] += o * min(v, 22) * 0.6 * exp(-d / 0.09); } this.awake = 1; }
  // ball: { x, y, z, r } in the net's own frame, or null.
  step(dt, ball) {
    const s = this.sheet; if (!this.awake || !(dt > 0)) return false;
    s.step(min(dt, 0.05), { hold: 9, air: 1.6, damp: 0 }, ball && Math.abs(ball.x) < 0.5 ? (q) => { // the mesh lies against the ball and does not pass through it
      const side = Math.sign(ball.x) || 1; for (let i = 0; i < s.n; i++) { if (s.fixed[i]) continue; const d = (q[i * 3 + 1] - ball.y) ** 2 + (q[i * 3 + 2] - ball.z) ** 2, r = ball.r + 0.03; if (d > r * r) continue; const edge = ball.x - side * sqrt(r * r - d); if ((q[i * 3] - edge) * side > 0) q[i * 3] = edge; }
    } : null);
    let most = 0; for (let i = 0; i < s.n * 3; i++) most = max(most, Math.abs(s.v[i]) * 0.1, Math.abs(s.p[i] - s.goal[i])); if (most < 0.003) { this.awake = 0; s.reset(); } return true;
  }
}

// ───── shirts and shorts ─────
// A shirt hangs from the chest as two rings of ten points, and each leg of a pair of shorts as a ring of six. The graphics chip bends
// the drawn cloth to follow them. Places are on the standing body, in metres, for a player of average size.
export const RING = 10, LEG_RING = 6, HANG = RING * 2 + LEG_RING * 2, FLAT = 0.72, TOP = 1.3, MID = 1.11, HEM = 0.915, SHORT_TOP = 0.89, SHORT_HEM = 0.741;
const PULL = [0, 0, 0], N = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0], F = [0, 0, 0], D = [0, 0, 0], W = [0, 0, 0, 0], KNEE = [0.141, 0.503];
export class Outfit {
  // loose: 1 for wide shorts, 0 for close-fitting ones, which do not swing.
  constructor(loose = 1) {
    const goal = [], out = [], fixed = [], ties = [], bone = []; this.off = new Float32Array(HANG * 3);
    const ring = (y, a, b, cx, n, B, sewn) => { const from = fixed.length; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI, s = sin(t), c = cos(t), l = hypot(s / a, c / b); goal.push(cx + a * s, y, b * c); out.push(s / a / l, 0, c / b / l); fixed.push(sewn ? 1 : 0); bone.push(B); if (!sewn) ties.push([from + i, from + ((i + 1) % n), 0.7, 1.12]); } return from; };
    const sew = (a, b, n) => { for (let i = 0; i < n; i++) ties.push([a + i, b + i, 0.55, 1.03]); };
    this.mid = ring(MID, 0.158, 0.114, 0, RING, 0, false); this.hem = ring(HEM, 0.185, 0.133, 0, RING, 1, false); this.legs = ring(SHORT_HEM, 0.112, 0.112, -0.117, LEG_RING, 2, !loose); ring(SHORT_HEM, 0.112, 0.112, 0.117, LEG_RING, 3, !loose);
    const chest = ring(TOP, 0.16, 0.115, 0, RING, 0, true), top = ring(SHORT_TOP, 0.105, 0.105, -0.1, LEG_RING, 2, true); ring(SHORT_TOP, 0.105, 0.105, 0.1, LEG_RING, 3, true); sew(chest, this.mid, RING); sew(this.mid, this.hem, RING); sew(top, this.legs, LEG_RING * 2);
    this.rest = goal; this.out = out; this.bone = bone; this.sheet = new Sheet(goal, Uint8Array.from(fixed), ties); this.fresh = true;
    // How far the front and sides of the shirt hang from each thigh, so a lifted knee pushes the cloth ahead of it.
    this.gap = Array.from({ length: RING }, (_, i) => [-1, 1].map((s) => min(0.115, axis(goal, (this.hem + i) * 3, [0.095 * s, 0.96, 0], [KNEE[0] * s, KNEE[1], 0], W)[3])));
  }
  reset() { this.fresh = true; this.off.fill(0); }
  // m: how the chest, the hips and the two thighs have moved from the standing body, as four 4 x 4 matrices (columns first).
  step(dt, m, size) {
    const S = this.sheet, { rest, bone, out, off } = this, g = S.goal, turn = (e, x, y, z, to, i, w) => { to[i] = e[0] * x + e[4] * y + e[8] * z + e[12] * w; to[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] * w; to[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] * w; };
    for (let i = 0; i < S.n; i++) turn(m[bone[i]], rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], g, i * 3, 1);
    let far = 0; for (let i = 0; i < 3; i++) far = max(far, Math.abs(g[i] - S.old[i])); if (this.fresh || !(far <= 0.9)) { S.reset(); this.fresh = false; off.fill(0); return; } // a new place, not a movement
    if (!(dt > 0)) return;
    const e = m[1], k = 1 / (size * size); PULL[0] = (9.8 * e[4]) / size; PULL[1] = 9.8 * (e[5] / size - 1); PULL[2] = (9.8 * e[6]) / size; // gravity, less the share already in the shape of a standing body
    S.step(min(dt, 0.05), { hold: 19, air: 4.5, damp: 5.5, size, pull: PULL }, (q, u) => {
      for (const b of [2, 3]) {
        const s = b === 2 ? -1 : 1; turn(m[b], 0.095 * s, 0.96, 0, A, 0, 1); turn(m[b], KNEE[0] * s, KNEE[1], 0, B, 0, 1); turn(m[b], 0, 0, 1 / size, F, 0, 0);
        for (let i = 0; i < RING; i++) {
          const j = (this.hem + i) * 3, r = this.gap[i][b - 2] * size; axis(q, j, A, B, W);
          // The front of the shirt lies on top of the thigh, never deeper than where it hangs on a standing player.
          if (out[j + 2] > 0.3) { const up = W[0] * F[0] + W[1] * F[1] + W[2] * F[2], top = min(0.115, rest[j + 2]) * size - up; if (top > 0 && W[3] * W[3] - up * up < 0.0132 * size * size) for (let c = 0; c < 3; c++) q[j + c] += F[c] * top; }
          else if (W[3] < r && W[3] > 1e-6) for // everywhere else the cloth goes the shortest way out
            (let c = 0; c < 3; c++) q[j + c] += W[c] * (r / W[3] - 1);
        }
      }
      for (let i = 0; i < HANG; i++) {
        if (S.fixed[i]) continue; const j = i * 3; turn(m[bone[i]], out[j] / size, out[j + 1] / size, out[j + 2] / size, N, 0, 0); for (let c = 0; c < 3; c++) D[c] = q[j + c] - (S.old[j + c] + (g[j + c] - S.old[j + c]) * u);
        const inn = D[0] * N[0] + D[1] * N[1] + D[2] * N[2] + 0.006 * size, most = (i < this.hem ? 0.035 : i < this.legs ? 0.085 : 0.05) * size; if (inn < 0) for (let c = 0; c < 3; c++) D[c] -= N[c] * inn; // never into the body
        const l = sqrt(D[0] * D[0] + D[1] * D[1] + D[2] * D[2]), w = l > most ? most / l : 1; for (let c = 0; c < 3; c++) q[j + c] = S.old[j + c] + (g[j + c] - S.old[j + c]) * u + D[c] * w;
      }
    });
    // How far each point has swung, turned back into the frame of the standing body, for the drawing.
    for (let i = 0; i < HANG; i++) { const j = i * 3, f = m[bone[i]], x = S.p[j] - g[j], y = S.p[j + 1] - g[j + 1], z = S.p[j + 2] - g[j + 2]; off[j] = (f[0] * x + f[1] * y + f[2] * z) * k; off[j + 1] = (f[4] * x + f[5] * y + f[6] * z) * k; off[j + 2] = (f[8] * x + f[9] * y + f[10] * z) * k; }
  }
}
// From the nearest place on the line a-b to point j of p: the way, and how far.
function axis(p, j, a, b, to) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = max(0, min(1, ((p[j] - a[0]) * x + (p[j + 1] - a[1]) * y + (p[j + 2] - a[2]) * z) / (x * x + y * y + z * z))); to[0] = p[j] - a[0] - x * t; to[1] = p[j + 1] - a[1] - y * t; to[2] = p[j + 2] - a[2] - z * t; to[3] = sqrt(to[0] * to[0] + to[1] * to[1] + to[2] * to[2]); return to; }

// The same shape for the graphics chip: how far the cloth at a place p on the standing body has swung.
export const HANGING = `
uniform vec3 uHang[${HANG}];
vec3 ringAt(int from, int n, float turn){ float a = fract(turn + 1.) * float(n), f = fract(a); int i = int(a); f = f * f * (3. - 2. * f); return mix(uHang[from + i % n], uHang[from + (i + 1) % n], f); }
vec3 hang(vec3 p, float part){
  if (part > 1.5 && part < 2.5) { float t = ${TOP.toFixed(3)} - p.y; if (t <= 0.) return vec3(0.); float a = atan(p.x * ${FLAT}, p.z) / 6.2831853, u = min(1., t / ${(TOP - MID).toFixed(3)});
    return mix(ringAt(0, ${RING}, a) * u * u * (3. - 2. * u), ringAt(${RING}, ${RING}, a), clamp((${MID.toFixed(3)} - p.y) / ${(MID - HEM).toFixed(3)}, 0., 1.)); }
  if (part > 2.5 && part < 3.5) { float t = clamp((${SHORT_TOP} - p.y) / ${(SHORT_TOP - SHORT_HEM).toFixed(3)}, 0., 1.); if (t <= 0.) return vec3(0.); float s = p.x < 0. ? -1. : 1.;
    return ringAt(p.x < 0. ? ${RING * 2} : ${RING * 2 + LEG_RING}, ${LEG_RING}, atan(p.x - .117 * s, p.z) / 6.2831853) * t * t * smoothstep(0., .03, abs(p.x)); }
  return vec3(0.); }
// The surface leans with the cloth, so folds catch the light.
vec3 hungNormal(vec3 p, vec3 n, float part){ if (part < 1.5 || part > 3.5) return n; vec3 a = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))), b = cross(n, a), o = hang(p, part); const float e = .012;
  vec3 A = a * e + hang(p + a * e, part) - o, B = b * e + hang(p + b * e, part) - o, c = cross(A, B); return dot(c, c) > 0. ? normalize(c) * sign(dot(c, n) + 1e-6) : n; }
`;
