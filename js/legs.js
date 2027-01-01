// Inverse kinematics for the legs. A foot that is on the floor stays on that spot while the body moves over it: the hip and
// knee are solved to reach it, the heel rolls up when the leg runs out, and then the foot lifts and steps to its next place.
import * as THREE from 'three';
import { THIGH, SHIN, REACH, fold, ankleUp, ankleBack, heel } from './ik.js';

const { sin, cos, PI, max, min, abs, hypot, atan2 } = Math;
// A standing player steps once a foot is this far, in metres or radians, from where the pose wants it.
const FAR = 0.15, TWISTED = 0.55, STEP = 0.2, RISE = 0.07, SWING = 0.09;
// Foot locking. WAIT: the share of a step in which a foot only rises, before it may travel. THERE: by here it is over its spot and only comes down. AIM: from here on the landing spot is fixed.
// PUSH: the heel roll, in radians, at which a running foot leaves the floor, just before the leg runs out.
const WAIT = 0.18, THERE = 0.88, AIM = 0.55, PUSH = 0.9;
// The fastest a lifted foot may travel along the floor, and up or down, in metres a second. FALL: seconds a running foot takes to come down onto its spot.
const FAST = 12.5, DROP = 6, FALL = 0.05;
const angle = (a) => atan2(sin(a), cos(a)), ease = (u) => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), hip = new THREE.Vector3(), ankle = new THREE.Vector3(), to = new THREE.Vector3(), now = new THREE.Vector3();
const world = new THREE.Matrix4(), inv = new THREE.Matrix4(), turnW = new THREE.Quaternion(), turn = new THREE.Quaternion(), foot = new THREE.Quaternion(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();

export class Legs {
  constructor(body) { this.body = body; this.reset(); }
  reset() { this.at = null; this.feet = [0, 1].map(() => ({ down: false, x: 0, z: 0, yaw: 0, roll: 0, ox: 0, oz: 0, oy: 0, u: 1, dur: STEP, hold: 0, fresh: true })); }
  // floor: false in the air or in a dive, when the pose alone decides. stance: while running, which feet the stride puts down.
  solve(p, floor, stance, dt) {
    const { root, body, pelvis, legs, yaw, size: s } = this.body, own = [[p.rh, p.rk], [p.lh, p.lk]];
    root.updateMatrix(); body.updateMatrix(); pelvis.updateMatrix(); world.multiplyMatrices(root.matrix, body.matrix).multiply(pelvis.matrix); world.decompose(pos, turnW, scl); inv.copy(world).invert();
    const vx = this.at && dt > 0 ? (pos.x - this.at.x) / dt : 0, vz = this.at && dt > 0 ? (pos.z - this.at.z) / dt : 0; this.at = { x: pos.x, z: pos.z };
    // Where the pose alone puts each foot: the ball of it on the floor, which way it points and how far its heel is up.
    const want = legs.map((o, i) => {
      ankle.set(0, -SHIN, 0).applyQuaternion(o.k.quaternion); ankle.y -= THIGH; ankle.applyQuaternion(o.t.quaternion).add(o.t.position).applyMatrix4(world);
      const y = yaw + p.hip, t = max(0, min(1.3, p.toe + max(0, own[i][0] + own[i][1] - 0.6))), b = ankleBack(t) * s; return { x: ankle.x + sin(y) * b, z: ankle.z + cos(y) * b, y: ankle.y, yaw: y, t };
    });
    this.feet.forEach((f, i) => {
      const w = want[i], o = legs[i], other = this.feet[1 - i]; hip.copy(o.t.position).applyMatrix4(world);
      const reach = (x, z, y, least) => { const dx = x - hip.x, dz = z - hip.z; return heel(hip.y / s, (dx * sin(y) + dz * cos(y)) / s, (dx * cos(y) - dz * sin(y)) / s, least); };
      const lift = (dur) => { f.down = false; f.spent = !!stance?.[i]; f.ox = f.x - w.x; f.oz = f.z - w.z; f.oy = angle(f.yaw - w.yaw); f.px = f.x; f.pz = f.z; f.lx = f.x; f.lz = f.z; f.ly = ankleUp(f.roll) * s; f.u = 0; f.dur = dur; f.spot = null; f.due = false; };
      const land = (x, z, y) => { f.down = true; f.x = x; f.z = z; f.yaw = y; f.fresh = false; };
      if (f.fresh || !floor) { if (f.down) lift(0.12); if (f.fresh) { f.ox = f.oz = f.oy = 0; f.px = f.lx = w.x; f.pz = f.lz = w.z; f.ly = w.y; } }
      if (!stance?.[i]) f.spent = false; // a stride puts each foot down once
      if (f.down) {
        const off = hypot(f.x - w.x, f.z - w.z) / s, t = reach(f.x, f.z, f.yaw, w.t);
        if (stance ? !stance[i] || t < 0 || t > PUSH : t < 0 || off > 0.42 || ((off > FAR || abs(angle(f.yaw - w.yaw)) > TWISTED) && other.down)) lift(stance ? 0.28 : STEP);
      } else f.u = min(1, f.u + dt / f.dur);
      // Where a lifted foot is. On the floor it leaves from the exact spot it was locked to and goes nowhere until it has risen.
      const left = 1 - ease(f.u), gone = ease((f.u - WAIT) / (THERE - WAIT)); const due = stance && stance[i] && !f.spent && f.u > 0.7; let fx = f.x, fz = f.z;
      if (!f.down) {
        if (due && floor) { if (!f.due) f.spot = { x: w.x + vx * FALL, z: w.z + vz * FALL }; } else if (stance || !floor) f.spot = null; else if (f.u > AIM) f.spot ??= { x: w.x, z: w.z }; f.due = due; const at = f.spot || w;
        if (floor) {
          fx = f.px + (at.x - f.px) * gone; fz = f.pz + (at.z - f.pz) * gone; if (due) { const k = min(1, dt / max(dt, (f.ly - ankleUp(f.roll) * s - 0.05) / DROP)); fx = f.lx + (at.x - f.lx) * k; fz = f.lz + (at.z - f.lz) * k; } const dx = fx - f.lx, dz = fz - f.lz, d = hypot(dx, dz), most = FAST * dt; if (d > most) { fx = f.lx + (dx / d) * most; fz = f.lz + (dz / d) * most; }
          f.ox = left > 0.05 ? (fx - w.x) / left : 0; f.oz = left > 0.05 ? (fz - w.z) / left : 0; }
        else { fx = w.x + f.ox * left; fz = w.z + f.oz * left; const far = 1 - gone; f.px = far > 0.05 ? (fx - w.x * gone) / far : w.x; f.pz = far > 0.05 ? (fz - w.z * gone) / far : w.z; }
        f.lx = fx; f.lz = fz;
      }
      if (!f.down && floor) {
        const x = fx, z = fz, y = w.yaw + f.oy * left;
        if (f.ly - ankleUp(f.roll) * s < 0.03 && (stance ? stance[i] && !f.spent && f.u > 0.8 : f.u >= 1) && reach(x, z, y, w.t) >= 0) land(x, z, y);
      }
      const k = f.down ? 0 : left, x = f.down ? f.x : fx, z = f.down ? f.z : fz, y = f.down ? f.yaw : w.yaw + f.oy * k;
      f.hold += max(-dt * 9, min(dt * 20, (floor && (f.down || !stance || f.u > 0.35) ? 1 : 0) - f.hold)); // how firmly the sole is flat on the floor
      if (!floor && f.hold <= 0 && k <= 0) return;
      const roll = f.down ? reach(x, z, y, w.t) : w.t; f.roll += (max(w.t, roll) - f.roll) * (f.down ? 1 : min(1, dt * 14));
      if (!f.down && roll >= 0) { f.x = x; f.z = z; f.yaw = y; }
      const up = ankleUp(f.roll) * s, step = !floor ? 0 : (stance ? (due ? 0 : sin(PI * min(f.u, 0.75) ** 0.6) * SWING) : sin(PI * f.u ** 0.7) * RISE) * s, back = ankleBack(f.roll) * s;
      let air = floor ? max(up, stance && !due ? w.y : 0) + step : w.y; if (floor && !f.down) air = max(up, max(f.ly - (due ? max(1.5, (f.ly - up) / FALL) : DROP) * dt, min(f.ly + DROP * dt, air))); f.ly = f.down ? up : air; const h = f.down ? up : air;
      to.set(x - sin(y) * back, h, z - cos(y) * back); this.bend(o, to);
      // The shoe: level with the floor while it is down, as the pose has it in the air.
      if (f.hold > 0) { foot.setFromAxisAngle(Y, y).multiply(q.setFromAxisAngle(X, f.roll)); turn.copy(turnW).multiply(o.t.quaternion).multiply(o.k.quaternion).invert().multiply(foot); o.f.quaternion.slerp(turn, f.hold); }
    });
  }
  // Two bones, one target: the knee folds until hip to ankle is the right length, then the whole leg swings onto the target.
  bend(o, target) {
    to.copy(target).applyMatrix4(inv).sub(o.t.position); const d = max(0.2, min(REACH, to.length())), n = fold(d, THIGH, SHIN);
    now.set(0, -THIGH - SHIN * cos(n), -SHIN * sin(n)).normalize().applyQuaternion(o.t.quaternion); q.setFromUnitVectors(now, to.normalize()); o.t.quaternion.premultiply(q); o.k.rotation.set(n, 0, 0);
  }
}
