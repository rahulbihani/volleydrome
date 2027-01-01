// Volleyball players: a sculpted body on a skeleton, posed in code.
import * as THREE from 'three';
import { Mover } from './motion.js';
import { BONES, HOLE, SHOULDERS, bindPose, bodyGeometry, playerMaterial, plainMaterial } from './body.js';
import { MIRRORED } from './surfaces.js';
import { noise } from './noise.js';
import { Legs } from './legs.js';
import { Jolt } from './impulse.js';
import { Outfit } from './cloth.js';
import { BACK, EARLY, Warp, arrive } from './warp.js';
import { fold } from './ik.js';
import { JUMP_LEAD, SERVE_HIT } from './sim.js';
import { fallTime, heightAt, xAt, zAt } from './flight.js';

const { sin, cos, PI, max, min, abs } = Math;
const SKIN = ['#8a5434', '#c48a64', '#dca483', '#54321f', '#a86c45', '#e6b699'], HAIR = ['#15100d', '#1d130d', '#3d2616', '#0f0c0a', '#5e3f22', '#26201d'], IRIS = ['#3a2212', '#4a2f18', '#4c6a78', '#22140c', '#33200f', '#5a7a52'];
const lum = (hex) => { const c = new THREE.Color(hex); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; };
export const ink = (hex) => (lum(hex) > 0.28 ? '#14151a' : '#ffffff');

// Front and back lettering, side by side on one see-through sheet.
function lettering(kit, num, name = '') {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 736; const c = cv.getContext('2d'); if (num !== '') {
    c.fillStyle = ink(kit.body); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 58px Anybody, Arial, sans-serif'; c.fillText(kit.code, 256, 170); c.font = '900 215px Anybody, "Arial Black", sans-serif'; c.fillText(num, 256, 330);
    c.font = '900 330px Anybody, "Arial Black", sans-serif'; c.fillText(num, 768, name ? 390 : 350);
    if (name) { let size = 104; do c.font = `800 ${size -= 4}px Anybody, "Arial Black", sans-serif`; while (c.measureText(name).width > 440 && size > 48); c.fillText(name, 768, 158, 460); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const NONE = new THREE.Quaternion(), HUNG = ['spine', 'pelvis', 'thighR', 'thighL'].map((n) => BONES.indexOf(n)), MOVED = HUNG.map(() => new THREE.Matrix4()), MOVED_E = MOVED.map((m) => m.elements);
// How far a body is squashed (above 0) or stretched (below 0), from the time and speed of its landing.
// Down fast, back up a touch past normal, then exactly 0 again.
export const SQUASH = 0.075, SETTLE = 0.3;
export function squash(age, v) {
  if (!(age >= 0 && age < SETTLE)) return 0; const u = age / SETTLE, size = SQUASH * min(1, v / 4.5);
  return size * (u < 0.2 ? sin((u / 0.2) * PI * 0.5) : cos((u - 0.2) / 0.8 * PI * 1.5) * (1 - (u - 0.2) / 0.8));
}

// What each role wears and how tall it is, compared with the average player.
const TALL = { MB: 1.045, OP: 1.025, OH: 1, S: 0.968, L: 0.92 };
const BARE = { MB: true, OP: true };                       // no sleeves: the two who hit and block the most
const SLEEVES = { S: [0, 0], OH: [3, 1], MB: [0, 0], OP: [1, 1], L: [3, 3] }; // arm sleeves, for each of the two in a role: 1 right, 2 left, 3 both
export const build = ({ role, second = false, female = false }, look = 0) => ({ size: (TALL[role] ?? 0.985) * (female ? 0.945 : 1) + (((look * 7) % 6) - 2.5) * 0.004, bare: !!BARE[role], sleeves: SLEEVES[role]?.[second ? 1 : 0] ?? 0 });

// ───── reaching for the ball ─────
// For each kind of touch: how far from the elbow the ball is met, how the hands sit round it, how far in front the body
// stays, and how long before and after the touch the body and the arms move with it, in seconds.
const TOUCH = {
  pass: { len: 0.21, up: -0.128, fwd: -0.075, gap: 0.045, room: 9, two: true, body: [0.36, 0.05, 0.42], arms: [0.24, 0.04, 0.2] },
  dive: { len: 0.27, up: -0.12, fwd: -0.06, gap: 0.05, room: 9, two: true, body: [0.34, 0.02, 0.75], arms: [0.24, 0.04, 0.3] },
  set: { len: 0.4, up: -0.035, fwd: -0.05, gap: 0.112, room: 0.2, two: true, body: [0.36, 0.05, 0.42], arms: [0.24, 0.04, 0.2] },
  block: { len: 0.4, up: 0.01, fwd: -0.118, gap: 0.1, room: 0.32, two: true, body: [0.12, 0.01, 0.4], arms: [0.12, 0.01, 0.16] },
  spike: { len: 0.39, up: 0.045, fwd: -0.118, gap: 0, room: 0.24, body: [0.26, 0.03, 0.36], arms: [0.085, 0.004, 0.09] },
};
TOUCH.pancake = { ...TOUCH.dive, len: 0.4, up: -0.085, fwd: 0, gap: 0, two: false }; TOUCH.under = { ...TOUCH.spike, len: 0.36, up: -0.05, fwd: -0.1, room: 0.3, body: [0.3, 0.03, 0.36] };
TOUCH.tip = { ...TOUCH.spike, arms: [0.16, 0.02, 0.2] }; TOUCH.serve = { ...TOUCH.spike, body: [0.3, 0.03, 0.36] };
// Where the shoulders are at each touch, from the feet: right, up and forward, for a body of average size.
const HELD = { pass: [0, 1.3, 0.28], set: [0, 1.52, -0.07], spike: [-0.18, 1.52, -0.03], tip: [-0.18, 1.54, -0.02], block: [0, 1.62, 0.02], serve: [-0.16, 1.67, 0.05], under: [-0.16, 1.4, 0.2], dive: [0, 0.48, 1.4] };
const ROCK = 0.45, SLACK = 0.07, UPPER = 0.31, V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4();
const ease = (v) => { v = max(0, min(1, v)); return v * v * (3 - 2 * v); };

export class Athlete {
  // grade: 'play' on court, 'far' for the bench and officials, 'close' for the team screen.
  constructor(kit, num, look = 0, official = false, grade = 'play', who = {}) {
    const female = !!who.female && !official, { size, bare, sleeves } = build({ ...who, female }, look), shape = official ? 'n' : female ? 'f' : 'm', SX = (this.sx = SHOULDERS[shape]);
    const root = (this.root = new THREE.Group()), body = (this.body = new THREE.Group()), bones = {}; root.add(body);
    const bone = (name, par, x, y, z = 0) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); par.add(b); return (bones[name] = b); };
    this.pelvis = bone('pelvis', body, 0, 1.02); this.spine = bone('spine', this.pelvis, 0, 0.03); this.head = bone('head', this.spine, 0, 0.7);
    this.arms = [-1, 1].map((s) => { const n = s < 0 ? 'R' : 'L', a = bone('arm' + n, this.spine, SX * s, 0.52), f = bone('fore' + n, a, 0, -0.31), w = bone('hand' + n, f, 0, -0.28); return { a, f, w, half: [[bone('armHalf' + n, this.spine, SX * s, 0.52), a], [bone('foreHalf' + n, a, 0, -0.31), f]] }; });
    this.legs = [-1, 1].map((s) => { const n = s < 0 ? 'R' : 'L', t = bone('thigh' + n, this.pelvis, 0.095 * s, -0.06), k = bone('shin' + n, t, 0, -0.46), f = bone('foot' + n, k, 0, -0.45); return { t, k, f, half: [[bone('thighHalf' + n, this.pelvis, 0.095 * s, -0.06), t], [bone('shinHalf' + n, t, 0, -0.46), k]] }; });
    const col = (c) => ({ value: new THREE.Color(c) }), hair = look % 5, P = kit.people, tone = P ? P.tones[look % P.tones.length] : look % 6;
    this.body3 = { hair, official, female, bare: bare && !official }; this.number = lettering(kit, num, who.name);
    const looks = { uSkin: col(SKIN[tone]), uHair: col(kit.hair || HAIR[P?.dark ? [0, 1, 3][look % 3] : tone === 0 || tone === 3 ? 0 : (look * 5 + 1) % 6]), uIris: col(IRIS[P?.dark ? 0 : tone]), uShirt: col(kit.body), uTrim: col(kit.trim), uShorts: col(kit.shorts), uSock: col(kit.sock || '#eef0f2'), uShoe: col(kit.shoe || '#23262d'), uSeed: { value: look * 3.7 }, uBeard: { value: female ? 0 : [0.15, 0.75, 0.3, 0.9, 0, 0.5, 0.1][look % 7] }, uBald: { value: hair === 3 && !female ? 1 : 0 }, uSleeve: { value: official ? 0 : sleeves }, uSleeveC: col(lum(kit.body) > 0.5 ? '#1c1f27' : '#eceef2'), uFit: { value: new THREE.Vector4(SX, this.body3.bare ? HOLE[shape] : female ? -0.133 : -0.168, this.body3.bare ? 1 : 0, female ? 0.285 : 0.32) }, uNumber: { value: this.number }, uHang: { value: (this.outfit = new Outfit(female ? 0 : 1)).off } }; this.material = playerMaterial(looks); this.plain = plainMaterial(looks);
    const mesh = (this.mesh = new THREE.SkinnedMesh(bodyGeometry(grade, this.body3), this.material)); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
    const twin = (this.twin = new THREE.SkinnedMesh(bodyGeometry('far', this.body3), this.plain)); twin.castShadow = true; twin.layers.set(MIRRORED); root.add(twin);
    mesh.boundingSphere = twin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
    // The body was sculpted with arms and legs held slightly away. Bind the bones in that stance.
    this.arms.forEach((o, i) => { o.a.rotation.z = o.half[0][0].rotation.z = (i ? 1 : -1) * bindPose.arm; }); this.legs.forEach((o, i) => { o.t.rotation.z = o.half[0][0].rotation.z = (i ? 1 : -1) * bindPose.leg; });
    root.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(BONES.map((n) => bones[n])); mesh.bind(this.skeleton, new THREE.Matrix4()); twin.bind(this.skeleton, new THREE.Matrix4());
    this.size = size; root.scale.setScalar(size); this.reach = { kind: 'pass', y: 1, c: new THREE.Vector3(), body: 0, arms: 0 };
    this.steps = new Legs(this); this.mover = new Mover(); this.warp = new Warp(); this.fix = [0, 0]; this.going = {}; this.jolt = new Jolt(); this.arm = new Jolt(); this.p = {}; this.speed = {}; this.tilt = [0, 0]; this.was = null; this.phase = look; this.yaw = 0; this.seed = look * 1.7; this.apply({ ...POSES.stand }, 1);
  }
  detail(grade) { this.mesh.geometry = bodyGeometry(grade, this.body3); }
  // Ease every joint towards a pose. k is the share of the gap closed this frame.
  // With dt, k is how fast the pose is wanted, and each joint behaves like a limb with weight: it gathers speed, slows down
  // again, and carries a moving arm or leg through when the pose changes. The heavier the part, the slower it can go.
  // reach: the ball a player is about to touch, or has just touched. The body moves up to it and the arms bend to meet it.
  apply(q, k, reach, dt) {
    const legs = q.step ? 60 : 0, p = this.p; if (dt > 0) for (const n in DEF) {
      const to = q[n] ?? DEF[n], w = legs && LEGS.has(n) ? legs : min(k * 1.7, n === 'pitch' && this.hurry ? 32 : FASTEST[n] ?? 60), d = (p[n] ?? to) - to, j = (this.speed[n] || 0) + w * d, e = Math.exp(-w * dt); p[n] = to + (d + j * dt) * e; this.speed[n] = (j - w * (d + j * dt)) * e;
    } else if (dt === undefined) for (const n in DEF) p[n] = (p[n] ?? q[n] ?? DEF[n]) + ((q[n] ?? DEF[n]) - (p[n] ?? 0)) * (p[n] === undefined ? 0 : k);
    // Sink the hips by however much the straighter leg has folded, so a foot is always planted.
    const drop = (h, n) => 0.46 * cos(h) + 0.45 * cos(h + n), leg = max(drop(p.lh, p.lk), drop(p.rh, p.rk));
    this.pelvis.position.y = leg + 0.115; this.pelvis.rotation.set(p.pitch * 0.2, p.hip, 0);
    const J = this.jolt, A = this.arm; this.spine.rotation.set(p.lean + (J?.x || 0), p.twist, p.side + (J?.z || 0)); this.head.rotation.set(p.look - p.lean * 0.6 - (J?.x || 0) * 0.5, p.turn - p.twist * 0.6, 0);
    const arm = (o, s, x, z, e, w, i) => { o.a.rotation.set(x, 0, s * z); o.f.rotation.set(e, 0, -s * i); o.w.rotation.x = w; };
    arm(this.arms[0], -1, p.rx + (A?.x || 0), p.rz, p.re, p.rw, p.rin); arm(this.arms[1], 1, p.lx + (A?.x || 0), p.lz, p.le, p.lw, p.lin);
    const leg2 = (o, s, h, n) => { o.t.rotation.set(h, 0, s * p.wide); o.k.rotation.x = n; o.f.rotation.set(max(-0.6, -h - n) + p.toe, 0, -s * p.wide); };
    leg2(this.legs[0], -1, p.rh, p.rk); leg2(this.legs[1], 1, p.lh, p.lk);
    // Raising an arm lifts the shoulder with it.
    this.arms.forEach((o, i) => { const up = max(0, -(i ? p.lx : p.rx) - 1.1) * 0.03; o.a.position.y = o.half[0][0].position.y = 0.52 + up; o.a.position.x = o.half[0][0].position.x = (i ? 1 : -1) * (this.sx - up * 0.45); const palm = (i ? 1 : -1) * -(i ? p.lp : p.rp) * 0.5; o.f.rotation.y = palm; o.w.rotation.y = palm; });
    this.body.rotation.x = p.pitch + this.tilt[0]; this.body.rotation.z = this.tilt[1]; this.body.position.y = p.lift;
    if (reach && (reach.body > 0 || reach.arms > 0)) this.meet(reach); else if (reach) this.settle(0);
    if (reach && dt > 0) { const stance = q.step && q.stance; this.steps.solve(p, this.grounded && this.up < 0.05 && p.lift < 0.075 && p.pitch < 0.25, stance, dt); }
    for (const o of [...this.arms, ...this.legs]) for (const [h, j] of o.half) h.quaternion.copy(NONE).slerp(j.quaternion, 0.5);
  }
  // Stand where the ball can be reached, then bend both joints of each arm so the hands are on it.
  // The place comes from the pose itself, so it holds for any height, crouch or jump.
  meet(r) {
    const T = r.flat ? TOUCH.pancake : TOUCH[r.kind], s = this.size, sinY = sin(this.yaw), cosY = cos(this.yaw), root = this.root.position;
    this.body.updateMatrix(); this.pelvis.updateMatrix(); this.spine.updateMatrix(); M1.multiplyMatrices(this.body.matrix, this.pelvis.matrix).multiply(this.spine.matrix);
    const C = V1.copy(r.c); C.x += sinY * T.fwd; C.z += cosY * T.fwd; C.y += T.up;
    if (r.body > 0) {
      const S = V2.copy(this.arms[0].a.position); if (T.two) S.add(this.arms[1].a.position).multiplyScalar(0.5); S.applyMatrix4(M1).multiplyScalar(s);
      const dy = C.y - root.y - S.y, lift = max(-0.3, min(0.42, Math.sign(dy) * max(0, abs(dy) - (UPPER + T.len) * s * 0.985 * 0.985)));
      // The warp has brought the body here already. What is left is a last small correction, which then fades.
      if (r.last > 0) {
        // Arms take up small differences by bending. Only what is beyond their reach moves the body.
        this.stand(r, r.c, S, root.y, this.yaw, V3); const x = V3.x - root.x, z = V3.z - root.z, d = Math.hypot(x, z), free = r.kind === 'pass' ? 0.02 : SLACK, w = d > free ? (r.last * (d - free)) / d : 0; root.x += x * w; root.z += z * w; this.fix[0] += x * w; this.fix[1] += z * w;
        if (r.side && root.x * r.side < 0.3) root.x = r.side * 0.3; // never through the net
      }
      this.settle(lift * r.body);
    } else this.settle(0);
    if (!(r.arms > 0)) return;
    // From the hall into the frame of the chest, where the arms hang.
    M2.makeRotationY(this.yaw).scale(V2.set(s, s, s)).setPosition(root).multiply(M1).invert();
    this.arms.forEach((o, i) => {
      if (i && !T.two) return; const e = i ? 1 : -1, to = V2.set(C.x + cosY * e * T.gap, C.y, C.z - sinY * e * T.gap).applyMatrix4(M2).sub(o.a.position), a = UPPER, b = T.len, d = max(0.12, min(a + b - 0.004, to.length()));
      const bend = -fold(d, a, b); // elbow angle that makes the arm exactly this long
      const now = V3.set(0, -a - b * cos(bend), -b * sin(bend)).normalize().applyQuaternion(o.a.quaternion); Q1.setFromUnitVectors(now, to.normalize()).multiply(o.a.quaternion);
      o.a.quaternion.slerp(Q1, r.arms); o.f.rotation.set(o.f.rotation.x + (bend - o.f.rotation.x) * r.arms, o.f.rotation.y, o.f.rotation.z * (1 - r.arms)); if (r.kind !== 'set') o.w.rotation.x *= 1 - r.arms;
    });
  }
  // The place to stand so that the shoulders S, turned by yaw with the feet at height y, are an arm's length from the ball c.
  stand(r, c, S, y, yaw, out) {
    const T = r.flat ? TOUCH.pancake : TOUCH[r.kind], sy = sin(yaw), cy = cos(yaw), L = (UPPER + T.len) * this.size * 0.985, dy = c.y + T.up - y - S.y, ahead = min(T.room, Math.sqrt(max(0.0025, L * L - dy * dy))) + S.z - T.fwd;
    return out.set(c.x - sy * ahead - cy * S.x, y, c.z - cy * ahead + sy * S.x);
  }
  // Shift the body a little every frame so that it is in the right place when the ball arrives, and back where the match has it soon after.
  shift(pl, m, yaw, dt) {
    const r = this.reach, W = this.warp, g = this.going, root = this.root.position, P = m.plan; if (!(dt > 0)) return;
    if (g.kind && r.since > g.left) {
      const S = V2.fromArray(HELD[g.kind]).multiplyScalar(this.size), run = P?.kind === 'attack' && P.p === pl && pl.y <= 0 ? P.spot : null, at = arrive(pl, g.left, run, V1), kind = r.kind; r.kind = g.kind;
      const y = pl.y > 0 ? max(0, pl.y + pl.vy * g.left - 4.905 * g.left * g.left) : run ? g.c.y - (UPPER + TOUCH[g.kind].len) * this.size - S.y : 0; this.stand(r, g.c, S, y, yaw, V3); r.kind = kind;
      let x = V3.x - at.x, z = V3.z - at.z; const d = Math.hypot(x, z), most = g.kind === 'dive' ? 1.9 : g.kind === 'block' ? 0.45 : 0.95; if (d > most) { x *= most / d; z *= most / d; }
      if (r.side && (at.x + x) * r.side < 0.3) x = r.side * 0.3 - at.x; W.to(x, z, g.left, dt);
    } else if (r.since < BACK - 0.1 || this.fix[0] || this.fix[1]) { W.x += this.fix[0]; W.z += this.fix[1]; this.fix = [0, 0]; if (r.since < 0.15) { const f = Math.exp(-dt * 25); W.vx *= f; W.vz *= f; } W.to(0, 0, max(0.3, BACK - r.since), dt); } else W.fade(dt);
    root.x += W.x + this.fix[0]; root.z += W.z + this.fix[1]; if (r.side && pl.x * r.side > 0.3 && root.x * r.side < 0.3) root.x = r.side * 0.3;
  }
  // The drawn body never moves faster than a person could, however suddenly its place changes.
  settle(lift) {
    const root = this.root.position, was = this.at, dt = this.dt; this.up = (this.up || 0) + max(-dt * 4, min(dt * 5, lift - (this.up || 0)));
    if (was) { const x = root.x - was.x, z = root.z - was.z, d = Math.hypot(x, z), most = dt * (this.reach.kind === 'dive' ? 9 : 8); if (d > most && d < 2.6) { root.x = was.x + (x / d) * most; root.z = was.z + (z / d) * most; } }
    this.at ??= {}; this.at.x = root.x; this.at.z = root.z; root.y = max(0, root.y + this.up);
  }
  // Which ball to reach for, and how much. left: seconds until the touch. since: seconds after it.
  aimFor(pl, m, dt) {
    const r = this.reach, b = m.ball, H = pl.hit, since = H ? m.now - H.t : 99, P = m.plan, low = b.drop || 0; let kind = null, left = 9; r.side = pl.team ? 1 : -1; r.left = 9; r.last = 0; r.since = since; const g = this.going; g.kind = null; g.left = 0; g.c ??= new THREE.Vector3(); r.flat = H?.kind === 'pancake' && since < 1; if (r.flat) this.diving = true;
    // A dive is decided once, before the touch, and seen through. Only a ball further off than an arm's stretch can still turn a pass into one.
    if (H && H.t !== this.lastHit && since < 0.1) { this.lastHit = H.t; if (Math.hypot(H.x - this.root.position.x, H.z - this.root.position.z) > 1.05) this.diving = true; }
    if (since > 0.95 && !(P && P.p === pl)) this.diving = false;
    if (since >= 0 && since < 0.8 && TOUCH[H.kind]) {
      const as = H.kind === 'dive' || H.kind === 'pass' || r.flat ? (this.diving ? 'dive' : 'pass') : H.kind === 'serve' && pl.under ? 'under' : H.kind, T = TOUCH[as]; r.kind = as; r.c.set(H.x, H.y, H.z); if (H.kind === 'set') r.c.y += min(since, 0.12) * 1.6; r.y = H.y;
      const body = 1 - ease(since / T.body[2]), arms = 1 - ease((since - 0.03) / T.arms[2]); r.body = body; r.arms = arms; return r;
    }
    const ahead = (t) => r.c.set(xAt(b, t), heightAt(b, t) - low, zAt(b, t));
    if (pl.strikeAt > m.now && m.phase === 'serve') { kind = pl.under ? 'under' : 'serve'; left = pl.strikeAt - m.now; r.c.set(b.x, b.y - low, b.z); }
    else if (P && P.p === pl && m.phase === 'rally' && !P.leave && !m.letGo?.[pl.team] && !(P.out && m.cfg?.human?.[pl.team] && !pl.swing)) {
      left = P.t - m.now; kind = P.kind === 'attack' ? (pl.anim === 'tip' ? 'tip' : 'spike') : P.y > 1.5 ? 'set' : 'pass';
      if (P.kind === 'attack' && pl.y <= 0) { if (left < EARLY) { g.kind = kind; g.left = left; g.c.set(xAt(b, left), heightAt(b, left) - low, zAt(b, left)); } kind = null; }
      else {
        ahead(max(0, left)); const x = P.spot?.x ?? P.x, z = P.spot?.z ?? P.z, d = Math.hypot(x - pl.x, z - pl.z) - max(0, left) * 5; // how far short of the ball the run will end
        if (since > 0.95 && left > 0.4) this.diving = false; if (kind !== 'pass') this.diving = false; else if ((d > 0.72 || P.y < 0.3) && d < 1.7 && left < 0.34) this.diving = true;
        if (kind === 'pass' && this.diving) { kind = 'dive'; r.flat = P.y < 0.3; }
        else if (kind === 'pass' && d >= 1.7 && d < 3 && left < 0.3) { // too far for this height: the ball will be met lower down, so go for that one now
          const t = fallTime(b, 0.45); ahead(t); left = t;
          if (t > 0 && t < 0.38) { this.diving = true; kind = 'dive'; } else kind = null;
        } else if (d > 0.72) kind = null; if (left < -0.12) kind = null;
      }
    } else if (pl.anim === 'block' && pl.y > 0.1 && m.phase === 'rally' && b.vx * r.side > 3 && b.x * r.side < 0) { left = -b.x / b.vx; ahead(left); if (left < 0.3 && abs(r.c.z - pl.z) < 0.6 && r.c.y > 2.3 && r.c.y < 3.4) kind = 'block'; }
    else if (pl.anim === 'block' && pl.y > 0.05 && m.phase === 'rally' && since > 0.5) { g.kind = 'block'; g.left = 0.2; g.c.set(0, 2.7, pl.z); } // no ball yet: get the hands to the net
    const T = kind && TOUCH[kind]; let body = 0, arms = 0;
    if (T) { { const lead = T.two && kind !== 'block' ? 0.11 : 0.05; r.last = left < lead ? 1 - max(0, left) / lead : 0; } if (left > 0 && left < EARLY && !(kind === 'serve' && pl.y <= 0 && Math.hypot(pl.vx, pl.vz) > 0.5)) { g.kind = kind; g.left = left; g.c.copy(r.c); if (kind === 'under') g.c.y = 1.02; if (kind === 'serve') { const o = pl.y > 0 ? left : 0; g.c.set(pl.x + pl.vx * o - r.side * 0.35, m.toss?.high ? 2.98 : 2.43, pl.z + pl.vz * o); } } r.kind = kind; r.left = left; r.y = r.c.y; body = ease((T.body[0] - left) / (T.body[0] - T.body[1])); arms = ease((T.arms[0] - left) / (T.arms[0] - T.arms[1])); }
    // Never quicker than a person could move, unless the ball is already there.
    const quick = left < 0.05 ? 24 : 9; r.body += max(-dt * 5, min(dt * quick, body - r.body)); r.arms += max(-dt * 8, min(dt * quick * 2, arms - r.arms)); return r;
  }
  dispose() { this.number.dispose(); this.material.dispose(); this.plain.dispose(); this.skeleton.dispose(); }

  // Choose and play the pose for a player's state in the match.
  update(pl, m, dt) {
    this.ran = null;
    const r = this.aimFor(pl, m, dt), anim = pl.anim === 'dive' || pl.anim === 'pass' ? (this.diving && r.since < 1 ? 'dive' : 'pass') : pl.anim, age = m.now - pl.animT, v = Math.hypot(pl.vx, pl.vz), b = m.ball, P = m.plan, mine = P && P.p === pl, left = mine ? P.t - m.now : 9;
    const net = pl.team === 0 ? 1 : -1, low = max(0, min(1, (0.88 - r.y) / 0.45)), hitNow = r.since >= 0 && r.since < 0.8, dig = (a) => mixed(a, POSES.dig, low); let q, k = 11, faceNet = false;
    const hit = { serve: 0.95, pass: 0.4, set: 0.38, spike: 0.85, tip: 0.8, block: 0.75, dive: 0.95, vault: 0.52 }[anim] || 0;
    if (age < hit) {
      k = 24; faceNet = ['spike', 'tip', 'block', 'serve'].includes(pl.anim);
      if (pl.anim === 'serve') q = this.serving(pl, m, hitNow, v, dt);
      else if (pl.anim === 'spike' || pl.anim === 'tip') { const tip = pl.anim === 'tip'; q = hitNow ? (r.since < (tip ? 0.16 : 0.07) ? (tip ? POSES.tip : POSES.strike2) : pl.y > 0.03 ? POSES.follow2 : POSES.land) : pl.y <= 0.03 && age > 0.1 ? POSES.land : r.left < (tip ? 0.14 : 0.075) ? (tip ? POSES.tip : POSES.strike2) : POSES.cock2; k = q === POSES.cock2 ? 13 : hitNow && r.since > 0.07 ? 16 : 34; }
      else if (pl.anim === 'block') { q = pl.y > 0.05 ? POSES.block : POSES.land; k = 14; }
      else if (anim === 'dive') { q = age < 0.62 ? (r.flat ? POSES.save : POSES.dive) : POSES.ready; k = age < 0.62 ? 20 : 8; }
      else { q = POSES[anim]; if (anim === 'pass' && age < 0.3) { q = mixed(dig(POSES.prePass), POSES.pass, age / 0.3); } k = 16; }
    } else if (m.party && pl.cheer && m.phase === 'point' && m.now - m.phaseT > 0.35) { q = this.celebrate(m.party.id, m.now - m.phaseT, v, pl, dt); k = 12;
    } else if ((m.phase === 'timeout' || m.phase === 'point') && v > 0.7) q = this.run(v, pl, dt); else if (m.phase === 'timeout') q = { ...POSES.hips, lean: 0.12 };
    else if (m.phase === 'point' || m.phase === 'setEnd' || m.phase === 'over') {
      const t = m.now * 9 + this.seed; q = pl.cheer ? { ...POSES.cheer, lift: max(0, sin(t)) * 0.16, re: -0.5 + sin(t) * 0.4, le: -0.5 + sin(t + 1) * 0.4 } : POSES.down; k = 7;
      if (m.now - m.phaseT < 0.35) q = POSES.ready;
    } else if ((m.phase === 'serve' && m.server === pl) || m.feeder === pl) { q = POSES.hold; faceNet = true; k = 8; }
    else if (r.kind === 'dive' && r.body > 0 && r.left < 0.3) { q = r.flat ? POSES.save : POSES.dive; k = 14; }
    else if (v > 0.7 && !(r.left < 0.17 && P?.kind !== 'attack')) q = this.run(v, pl, dt);
    // A press shows at once: the player drops into the touch and the arms come together, however early it was.
    else if (mine && pl.swing && P.kind !== 'attack') { q = P.y > 1.5 ? POSES.preSet : dig(POSES.prePass); q = { ...q, lh: q.lh - 0.22, lk: q.lk + 0.32, rh: q.rh - 0.1, rk: q.rk + 0.26, lean: q.lean + 0.08 }; k = 22; }
    else if (mine && left < 0.4) { q = P.kind !== 'attack' && P.y > 1.5 ? POSES.preSet : dig(POSES.prePass); if (r.left < 0.17) k = 20; }
    else if (!P || P.team === pl.team || Math.abs(pl.x) > 2) q = { ...POSES.ready, lift: 0, lean: POSES.ready.lean + sin(m.now * 2.4 + this.seed) * 0.03 };
    else q = POSES.netReady;
    if (mine && (left < 0.32 || pl.swing) && v > 0.7 && P.kind !== 'attack') { const w = P.kind !== 'attack' && P.y > 1.5 ? POSES.preSet : dig(POSES.prePass); if (q !== POSES.dive && q !== POSES.save) q = { ...q, lx: w.lx, rx: w.rx, lz: w.lz, rz: w.rz, le: w.le, re: w.re, lean: w.lean }; k = 18; }
    // Whatever the arms are doing, a moving player steps. Legs take over from the pose as the speed goes up.
    if (pl.y <= 0 && v > 0.8 && !q.step && q !== POSES.dive && q !== POSES.save && pl.anim !== 'vault' && anim !== 'dive') { const g = this.run(v, pl, dt), w = min(1, (v - 0.8) / 1.2), o = { ...q, step: true, stance: g.stance }; for (const n of ['lh', 'rh', 'lk', 'rk', 'hip', 'lift', 'wide', 'toe']) o[n] = (q[n] ?? DEF[n]) + ((g[n] ?? DEF[n]) - (q[n] ?? DEF[n])) * w; o.twist = (q.twist ?? 0) - o.hip * 0.85; q = o; }
    // The last step before a spike: knees bend and both arms swing back, ready to throw the body upwards.
    if (mine && P.kind === 'attack' && pl.y <= 0 && age > hit && left < JUMP_LEAD + 0.16 && left > JUMP_LEAD - 0.06) { q = POSES.load; k = 15; }
    this.hurry = r.kind === 'dive' && (this.hurry || (r.left < 0.16 || r.since < 0.05) && this.p.pitch < 0.6); // a dive decided at the last instant is thrown, not fallen into
    const landed = m.now - (pl.landT ?? -9); if (landed >= 0 && landed < 0.14 && v < 1.5 && pl.y <= 0 && anim !== 'dive') { q = POSES.land; k = 26; } // knees take the landing
    let yaw = faceNet || pl.y > 0 ? (net * PI) / 2 : Math.atan2(b.x - pl.x, b.z - pl.z);
    if (!faceNet && pl.y <= 0) { if (mine && left < 0.45 && P.kind !== 'pass') yaw = (net * PI) / 2; else if (v > 2.6 && age > hit) yaw = Math.atan2(pl.vx, pl.vz); else if (Math.hypot(b.x - pl.x, b.z - pl.z) < 0.8) yaw = (net * PI) / 2; }
    if (pl.anim === 'vault' && age < hit) yaw = Math.atan2(pl.vx, pl.vz);
    else if (m.phase === 'point' && pl.face && v < 1.2) yaw = Math.atan2(pl.face[0] - pl.x, pl.face[1] - pl.z);
    // Platforms point back at where the ball came from, and stay there while it leaves. Dives go straight at it.
    if (r.kind === 'dive' && (r.body > 0.02 || anim === 'dive' && age < 0.7)) { if (r.left < 0.5) this.dove = Math.atan2(r.c.x - pl.x, r.c.z - pl.z); yaw = this.dove ?? yaw; }
    else if (r.kind === 'pass' && hitNow && r.since < 0.4) yaw = this.plat ?? yaw; else if (r.kind === 'pass' && mine && r.left < 0.5) { if (Math.hypot(b.vx, b.vz) > 2) yaw = Math.atan2(-b.vx, -b.vz); this.plat = yaw; }
    let d = yaw - this.yaw; d = Math.atan2(sin(d), cos(d)); const turn = dt * (pl.y > 0 ? 6 : 10); this.yaw += max(-turn, min(turn, d * min(1, dt * 11))); // nobody spins round in an instant
    if (!(Math.abs(m.now - this.clock) < 0.3)) { this.at = null; this.up = 0; this.warp.reset(); this.fix = [0, 0]; this.jolt.reset(); this.arm.reset(); this.outfit.reset(); this.felt = pl.knock?.t; this.steps.reset(); this.mover.reset(); } this.clock = m.now; // a replay or a new match: no gliding across
    if (!this.ran) this.mover.rest(dt);
    this.grounded = pl.y <= 0 && pl.anim !== 'vault' && !(r.kind === 'dive' && (r.body > 0.02 || anim === 'dive' && age < 0.7)); this.weight(pl, dt); this.dt = dt; this.root.position.set(pl.x, pl.y, pl.z); this.shift(pl, m, r.left > 0.15 ? yaw : this.yaw, dt); this.root.rotation.y = this.yaw;
    // Wider as it gets shorter, from the feet up. Longer while rising. Only the drawing changes, never the reach.
    const s = pl.y > 0 ? (pl.anim === 'vault' ? 0 : -0.045 * max(0, min(1, pl.vy / 3)) * min(1, pl.y / 0.08)) : squash(landed, pl.landV ?? 0); this.body.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
    // The ball pushes back: a hard one rocks the chest and knocks the arms, which swing back into place.
    if (dt > 0) { this.jolt.ease(dt); this.arm.ease(dt, 14, 0.35); } // before the push, so the hands are still on the ball in the frame of the touch
    const K = pl.knock; if (K && K.t !== this.felt && m.now >= K.t && m.now - K.t < 0.1) { this.felt = K.t; const S = sin(this.yaw), C = cos(this.yaw), on = -(K.x * S + K.z * C), across = -(K.x * C - K.z * S); this.jolt.push(on * ROCK, -across * ROCK); const a = (this.p.rx + this.p.lx) / 2; this.arm.push(-(on * cos(a) + K.y * sin(a)) * ROCK * 2.2, 0); } // turned about the shoulder
    const look = Math.atan2(b.y - 1.8 - pl.y, max(1, Math.hypot(b.x - pl.x, b.z - pl.z)));
    // Nobody stands perfectly still: slow drifting noise for weight shifts and loose arms, plus breathing.
    const t = m.now, n = (i, f) => noise(t * f, this.seed + i * 7.3), calm = q === POSES.hold ? 0.12 : age < hit ? 0.25 : v > 0.7 ? 0.6 : 1, w = (name, i, f, size) => (q[name] ?? DEF[name]) + n(i, f) * size * calm;
    this.apply({ ...q, look: (q.look ?? max(-0.9, min(0.5, -look))) + n(1, 0.7) * 0.05, turn: w('turn', 2, 0.6, 0.12), lean: w('lean', 3, 0.5, 0.05) + sin(t * 2.1 + this.seed) * 0.012 * calm, side: w('side', 4, 0.45, 0.06), twist: w('twist', 5, 0.5, 0.08),
      lx: w('lx', 6, 0.9, 0.12), rx: w('rx', 7, 0.9, 0.12), lz: w('lz', 8, 0.8, 0.05), rz: w('rz', 9, 0.8, 0.05), le: w('le', 10, 1, 0.14), re: w('re', 11, 1, 0.14), lw: w('lw', 12, 1.2, 0.18), rw: w('rw', 13, 1.2, 0.18), lk: w('lk', 14, 0.6, 0.08), rk: w('rk', 15, 0.6, 0.08) }, k, r, dt);
    this.drape(dt);
  }
  // Shirt and shorts swing with the body.
  drape(dt) {
    for (const b of [this.spine, this.legs[0].t, this.legs[1].t]) b.updateWorldMatrix(true, false);
    HUNG.forEach((i, n) => MOVED[n].multiplyMatrices(this.skeleton.bones[i].matrixWorld, this.skeleton.boneInverses[i])); this.outfit.step(dt, MOVED_E, this.size);
  }
  // From the toss to the follow-through. A jump serve may start with a run-up.
  serving(pl, m, hit, v, dt) {
    const left = pl.strikeAt - m.now, air = pl.y > 0.02;
    if (pl.under) return hit ? POSES.underHit : left < 0.1 ? POSES.underHit : POSES.underBack;
    if (hit) return this.reach.since < 0.08 ? (air ? POSES.strike2 : POSES.strike) : air ? POSES.follow2 : POSES.follow;
    if (v > 1.2 && !air && left > 0.34) { const q = this.run(min(v, 4.2), pl, dt); return left > 0.8 ? { ...q, lx: -2.2, le: -0.1, lz: 0 } : { ...q, lx: 0.7, rx: 0.7, le: -0.2, re: -0.2, lean: 0.35 }; } // arms swing back for the jump
    if (left < 0.075) return air ? POSES.strike2 : POSES.strike;
    return air || (pl.jumpAt && left < 0.4) ? (air ? POSES.cock2 : POSES.load) : left > SERVE_HIT * 0.45 ? POSES.toss : POSES.cock;
  }
  // One frame of a team celebration: see js/party.js for the names and where everyone stands.
  celebrate(id, el, v, pl, dt) {
    const go = v > 0.9 ? this.run(v, pl, dt) : null, beat = el * 9, s = sin(beat), up = Math.abs(sin(beat * 0.62)), jump = { ...crouch(0.1 + (1 - up) * 0.35, 0.2 + (1 - up) * 0.6), lift: up * 0.24, toe: up * 0.45 };
    if (id === 0) return go || { ...jump, lift: up * 0.16, lean: 0.38, look: 0.25, lx: -1.25, rx: -1.25, lz: 0.75, rz: 0.75, le: -0.25, re: -0.25 };
    if (id === 1) { const clap = max(0, s); return go || { ...crouch(0.1, 0.2), lift: clap * 0.1, rx: -2.2 - clap * 0.45, rz: 0.05, re: -0.9 + clap * 0.8, lx: -2.2 - clap * 0.45, lz: 0.05, le: -0.9 + clap * 0.8 }; }
    if (id === 2) return { ...(go || POSES.stand), lx: 0, rx: 0, lz: 1.5, rz: 1.5, le: -0.05, re: -0.05, side: sin(el * 2.6 + this.seed) * 0.22 - 0.12 };
    if (id === 3) return go || { ...jump, lift: up * 0.32, lean: -0.22, lx: 0.5, rx: 0.5, lz: 0.95, rz: 0.95, le: -0.4, re: -0.4 };
    if (id === 4) return { ...(go || this.run(1.6, pl, dt)), lean: 0.1, lx: -1.4, rx: -1.4, lz: 0.02, rz: 0.02, le: -0.1, re: -0.1, side: s * 0.14, hip: s * 0.3 };
    if (id === 5) { const b = max(0, sin((el - 0.7) * 2.6)); return go || { ...crouch(0.05, 0.1), lean: 0.1 + b * 0.8, look: b * 0.2, rx: -1.3 * b, rz: 0.1, re: -1.5 * b - 0.2, rin: b * 0.9, lx: 0.3, lz: 0.5 + b * 0.5 }; }
    if (id === 6) return el < 0.9 && go ? go : { lh: 0.12, rh: 0.12, lk: 1.72, rk: 1.72, wide: 0.24, lean: -0.3, look: -0.35, lx: -2.1 - s * 0.12, rx: -2.1 + s * 0.12, lz: 0.85, rz: 0.85, le: -0.1, re: -0.1, toe: 0.5 };
    return go || { ...crouch(0.22 + 0.14 * s, 0.4 + 0.28 * s), lh: -0.22 - 0.3 * max(0, s), rh: -0.22 - 0.3 * max(0, -s), lk: 0.4 + 0.6 * max(0, s), rk: 0.4 + 0.6 * max(0, -s), hip: s * 0.35, twist: -s * 0.35, lx: -1.4 - s * 1.1, rx: -1.4 + s * 1.1, lz: 0.3, rz: 0.3, le: -1.1, re: -1.1 };
  }
  // Lean into a start, back against a stop, and sideways round a turn, as anyone must to stay on their feet.
  weight(pl, dt) {
    if (!(dt > 0)) return; const o = this.was ??= { x: pl.vx, z: pl.vz }, ok = pl.y <= 0 && pl.anim !== 'dive' && pl.anim !== 'vault', ax = ok ? (pl.vx - o.x) / dt : 0, az = ok ? (pl.vz - o.z) / dt : 0, S = sin(this.yaw), C = cos(this.yaw), k = min(1, dt * 9); o.x = pl.vx; o.z = pl.vz;
    const lean = (a) => max(-0.24, min(0.24, a * 0.02)); this.tilt[0] += (lean(ax * S + az * C) - this.tilt[0]) * k; this.tilt[1] += (-lean(ax * C - az * S) - this.tilt[1]) * k;
  }
  // A moving player's stride comes from the motion library: the moment that best fits these feet, this speed and the way ahead.
  // Dancing on the spot has no path to match, so it keeps the plain stride.
  run(v, pl, dt) {
    const real = Math.hypot(pl.vx, pl.vz); if (real < 0.5 || abs(real - v) > 1.5) return this.stride(v, pl, dt);
    if (!this.ran) this.ran = this.mover.move(this.p, pl, this.yaw, this.size, dt); return { ...this.ran };
  }
  // Steps come faster and longer with speed, in the one proportion that keeps the foot on the floor from sliding.
  // Hips turn towards the way the player is going while the chest stays on the ball.
  stride(v, pl, dt) {
    const rate = 5.2 + v * 0.95; this.phase += dt * rate; const s = sin(this.phase), c = cos(this.phase), a = min(1, v / 5), step = min(0.75, v / (0.88 * this.size * rate));
    let go = Math.atan2(pl.vx, pl.vz) - this.yaw; go = Math.atan2(sin(go), cos(go)); const f = abs(go) > PI / 2 ? -1 : 1; if (f < 0) go -= Math.sign(go) * PI; const hip = max(-1.2, min(1.2, go));
    return { step: true, stance: [c > 0, c <= 0], lean: 0.12 + 0.2 * a * f, hip, twist: s * 0.18 * a - hip * 0.85, lh: -0.18 - s * step * f, rh: -0.18 + s * step * f, lk: 0.35 + max(0, c) * 1.35 * a, rk: 0.35 + max(0, -c) * 1.35 * a,
      lx: s * 0.8 * a - 0.15, rx: -s * 0.8 * a - 0.15, lz: 0.14, rz: 0.14, le: -1.35, re: -1.35, lift: Math.abs(s) * 0.045 * a, wide: 0.03 };
  }
}

// Joint angles in radians. l and r are left and right; h hip, k knee, x and z shoulder, e elbow, w wrist, in forearm turned inwards.
const DEF = { lean: 0, twist: 0, side: 0, look: 0, turn: 0, hip: 0, pitch: 0, lift: 0, wide: 0.05, toe: 0, lh: 0, rh: 0, lk: 0, rk: 0, lx: 0, rx: 0, lz: 0.1, rz: 0.1, le: -0.15, re: -0.15, lw: 0, rw: 0, lin: 0, rin: 0, lp: 0, rp: 0 }; // p: palm turned to face forwards
// The quickest each part can answer. Arms are light, legs heavier, and a whole body falls only as fast as it can fall.
const FASTEST = { pitch: 11, lift: 16, lean: 22, twist: 26, side: 16, hip: 16, turn: 14, look: 18, wide: 20, lh: 30, rh: 30, lk: 34, rk: 34 };
const LEGS = new Set(['lh', 'rh', 'lk', 'rk']); // while running these follow the stride exactly
const mixed = (a, b, t) => { if (t <= 0) return a; const o = {}; for (const n in DEF) o[n] = (a[n] ?? DEF[n]) + ((b[n] ?? DEF[n]) - (a[n] ?? DEF[n])) * min(1, t); return o; };
const crouch = (h, k) => ({ lh: -h, rh: -h, lk: k, rk: k });
export const POSES = {
  stand: { ...crouch(0.05, 0.1), lx: 0.05, rx: 0.05, lz: 0.12, rz: 0.12, le: -0.25, re: -0.25 },
  hips: { ...crouch(0.05, 0.1), lx: 0.3, rx: 0.3, lz: 0.85, rz: 0.85, le: -0.35, re: -0.35, lin: 1.75, rin: 1.75 },
  ready: { ...crouch(0.75, 1.2), wide: 0.2, lean: 0.5, lx: -0.85, rx: -0.85, lz: 0.16, rz: 0.16, le: -0.75, re: -0.75 },
  netReady: { ...crouch(0.3, 0.55), wide: 0.12, lean: 0.08, lx: -1.5, rx: -1.5, lz: 0.2, rz: 0.2, le: -1.35, re: -1.35 },
  prePass: { ...crouch(0.95, 1.5), wide: 0.18, lean: 0.5, lx: -1.15, rx: -1.15, lz: -0.3, rz: -0.3, le: 0, re: 0, lw: 0.35, rw: 0.35 },
  pass: { ...crouch(0.45, 0.75), wide: 0.16, lean: 0.25, lx: -1.5, rx: -1.5, lz: -0.31, rz: -0.31, le: 0, re: 0, lw: 0.35, rw: 0.35 },
  dig: { lh: -1.5, lk: 1.62, rh: 0.02, rk: 1.52, wide: 0.24, lean: 0.85, look: -0.3, lx: -1.0, rx: -1.0, lz: -0.3, rz: -0.3, le: 0, re: 0, lw: 0.35, rw: 0.35, toe: 0.3 },
  load: { ...crouch(0.85, 1.35), wide: 0.12, lean: 0.55, lx: 0.9, rx: 0.9, lz: 0.2, rz: 0.2, le: -0.15, re: -0.15 },
  preSet: { lh: -0.75, lk: 0.95, rh: 0.1, rk: 0.85, wide: 0.1, lean: -0.05, lx: -2.05, rx: -2.05, lz: 0.3, rz: 0.3, le: -1.05, re: -1.05, lw: -0.4, rw: -0.4 },
  set: { lh: -0.42, lk: 0.42, rh: 0.3, rk: 0.22, lean: -0.08, lx: -2.75, rx: -2.75, lz: 0.08, rz: 0.08, le: -0.2, re: -0.2, lw: 0.2, rw: 0.2, toe: 0.35, lift: 0.05 },
  cock2: { lean: -0.32, twist: -0.55, lh: 0.25, rh: 0.35, lk: 1.1, rk: 1.35, lx: -2.7, lz: 0.15, le: -0.15, rx: -2.15, rz: 0.75, re: -2, rw: -0.3, rp: 0.8, toe: 0.5 },
  strike2: { lean: 0.12, twist: 0.35, lh: -0.25, rh: -0.1, lk: 0.6, rk: 0.7, lx: -0.9, lz: 0.2, le: -1.3, rx: -2.95, rz: 0.02, re: -0.05, rw: 0.2, rp: 1.5, toe: 0.5 },
  follow2: { lean: 0.5, twist: 0.6, lh: -0.55, rh: -0.4, lk: 0.7, rk: 0.6, lx: 0.2, lz: 0.4, le: -1, rx: -0.75, rz: -0.25, re: -0.2, rp: 1, toe: 0.45 },
  tip: { lean: 0.04, twist: 0.2, lh: -0.22, rh: 0.12, lk: 0.4, rk: 0.5, lx: 0.3, lz: 0.28, le: -0.4, rx: -2.85, rz: 0.03, re: -0.3, rw: 0.2, rp: 1.5, toe: 0.5 },
  block: { lean: 0.03, lh: -0.12, rh: -0.12, lk: 0.25, rk: 0.25, lx: -2.92, rx: -2.92, lz: 0.1, rz: 0.1, le: -0.02, re: -0.02, lw: 0.12, rw: 0.12, lp: 1.5, rp: 1.5, toe: 0.5 },
  land: { ...crouch(0.7, 1.15), wide: 0.12, lean: 0.4, lx: -0.6, rx: -0.6, lz: 0.4, rz: 0.4, le: -0.8, re: -0.8 },
  save: { pitch: 1.14, lift: 0.05, lean: -0.14, twist: 0.22, look: -0.9, lh: 0.32, rh: -0.3, lk: 0.95, rk: 0.75, lx: -1.55, rx: -2.75, lz: 0.45, rz: -0.05, le: -0.3, re: 0, toe: 0.7 }, // one hand to the ball, the other on the floor, a leg kicked up
  dive: { pitch: 1.18, lift: 0.04, lean: -0.1, look: -0.9, lh: 0.28, rh: -0.25, lk: 0.8, rk: 0.7, lx: -2.6, rx: -2.75, lz: -0.05, rz: -0.12, le: 0, re: 0, toe: 0.7 },
  hold: { ...crouch(0.12, 0.2), rh: 0.12, wide: 0.08, lean: 0.1, lx: -0.75, lz: -0.18, le: -0.75, rx: -0.75, rz: -0.18, re: -0.75 },
  toss: { ...crouch(0.2, 0.3), rh: 0.25, lean: -0.05, twist: -0.25, lx: -2.2, lz: 0, le: -0.1, rx: -0.9, rz: 0.6, re: -1.2 },
  cock: { lh: -0.3, lk: 0.3, rh: 0.35, rk: 0.3, lean: -0.2, twist: -0.5, lx: -2.6, le: -0.1, rx: -2.1, rz: 0.75, re: -1.9 },
  strike: { lh: -0.35, lk: 0.25, rh: 0.4, rk: 0.35, lean: 0.12, twist: 0.3, lx: -0.8, lz: 0.2, le: -1.2, rx: -2.9, rz: 0.02, re: -0.05, rw: 0.2, rp: 1.5, toe: 0.55, lift: 0.06 },
  underBack: { lh: -0.45, lk: 0.45, rh: 0.3, rk: 0.35, lean: 0.3, twist: -0.3, lx: -0.85, lz: -0.1, le: -0.5, rx: 1.0, rz: 0.12, re: -0.05 },
  underHit: { lh: -0.5, lk: 0.55, rh: 0.35, rk: 0.6, lean: 0.35, twist: 0.2, lx: -0.5, lz: 0.2, le: -0.6, rx: -0.75, rz: -0.05, re: -0.05, toe: 0.2 },
  follow: { lh: -0.5, lk: 0.5, rh: 0.3, rk: 0.7, lean: 0.35, twist: 0.4, lx: 0.2, le: -0.9, rx: -1, rz: -0.15, re: -0.25 },
  vault: { lean: 0.35, lh: -1.65, lk: 1.25, rh: -1.15, rk: 1.95, wide: 0.12, lx: 0.35, rx: -1.2, lz: 0.9, rz: 0.7, le: -0.4, re: -0.5 },
  cheer: { ...crouch(0.15, 0.3), wide: 0.12, lean: -0.1, lx: -2.6, rx: -2.6, lz: 0.35, rz: 0.35, look: -0.3 },
  down: { ...crouch(0.08, 0.15), lean: 0.18, look: 0.5, lx: 0.25, rx: 0.25, lz: 0.85, rz: 0.85, le: -0.35, re: -0.35, lin: 1.75, rin: 1.75 },
  sit: { lh: -1.5, rh: -1.5, lk: 1.5, rk: 1.5, wide: 0.12, lean: 0.25, lx: -0.6, rx: -0.6, lz: 0.05, rz: 0.05, le: -0.9, re: -0.9 },
};
