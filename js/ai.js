// Where players stand, and what computer players choose to do.
// Teammates of a human are positioned from here too.
import { heightAt } from './flight.js';
import { LEVELS } from './data.js';
import { side, right, JUMP_LEAD, WALL } from './sim.js';
import { place } from './party.js';
import { SKILLS } from './skills.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FRONT = { OH: 0, MB: 1, OP: 2, S: 2 }, BACK = { OH: 1, MB: 0, OP: 2, S: 2 };

// Left, middle or right (0 to 2) within a player's row, by role.
// Worked out once per rotation, since it is asked for constantly.
function slot(m, p) { return (m.slots ||= m.players.map((o) => findSlot(m, o)))[p.id]; }
function findSlot(m, p) {
  const f = m.isFront(p), key = f ? FRONT : BACK;
  const row = m.team(p.team).filter((o) => m.isFront(o) === f).sort((a, b) => key[m.duty(a)] - key[m.duty(b)] || a.idx - b.idx);
  return row.indexOf(p);
}
// The z a player attacks from.
export const lane = (m, p) => (slot(m, p) - 1) * 3.5 * right(p.team);

const go = (p, depth, across, fast = false) => { p.tx = side(p.team) * depth; p.tz = right(p.team) * across; p.fast = fast; };

export function formation(m) {
  for (const p of m.players) {
    const s = slot(m, p), f = m.isFront(p);
    if (p === m.server) go(p, m.longRun ? 12.3 : 9.55, 2.2);
    else if (p.team === m.serving) f ? go(p, 1.1, (s - 1) * 1.6) : go(p, 6.2, (s - 1) * 3);
    else if (m.duty(p) === 'S') f ? go(p, 1.3, 1.6) : go(p, 4, 3.4);
    else if (f) go(p, s === 0 ? 5.6 : 2.6, (s - 1) * 3.3);
    else go(p, 6.9, s === 0 ? -1.6 : s === 1 ? 1.2 : 3.2);
  }
}

// Computer teams use skills too, more often at higher levels. Two of them only help a person.
const useSkill = (m, t) => {
  if (!m.cfg.skills || m.cfg.human[t] || m.armed[t] || m.rand() > [0.12, 0.25, 0.4][m.cfg.level[t]]) return;
  const l = (SKILLS[m.moment(t)] || []).filter((s) => s.id !== 'slow' && s.id !== 'read' && s.cost <= m.energy[t]); if (l.length) m.arm(t, l[Math.floor(m.rand() * l.length)].id);
};
export const ready = (m) => useSkill(m, m.serving);
export function serve(m) {
  const L = LEVELS[m.cfg.level[m.serving]];
  m.releaseServe(clamp(L.power + m.gauss() * L.serve, 0.3, 1), { x: 0, z: m.rand() < 0.45 ? 0 : m.rand() < 0.5 ? -0.85 : 0.85 });
}

// Called once each time a new touch is planned.
export function decide(m, P) {
  const L = LEVELS[m.cfg.level[P.team]], r = m.rand, sd = side(P.team);
  const q = (mean) => clamp(mean + m.gauss() * L.sd, 0.08, 1);
  P.aim = { x: 0, z: 0 }; P.btn = 'hit';
  if (P.kind === 'pass') {
    P.q = q(L.pass);
    const near = Math.abs(Math.abs(P.land.x) - 9) < 0.35 || Math.abs(Math.abs(P.land.z) - 4.5) < 0.35;
    P.leave = P.out && r() < L.judge * (near ? 0.55 : 1);
  } else if (P.kind === 'set') {
    P.q = q(L.set);
    const good = Math.abs(P.x) < 2.6 && P.y > 1.5, u = r();
    if (good && u < 0.24) P.btn = r() < 0.6 ? 'tip' : 'hit';
    else if (good && u < 0.36) P.aim.x = sd;
    else if (good && u > 0.97) P.btn = 'jump';
    else P.aim.z = u < 0.72 ? -right(P.team) : right(P.team);
  } else {
    P.q = q(L.hit); P.btn = P.kind === 'attack' ? (r() < 0.1 ? 'tip' : 'jump') : 'hit';
    // Look over a few spots and, as often as skill allows, take the one furthest from a defender.
    const spots = Array.from({ length: 4 }, () => ({ x: [-sd, 0, sd][Math.floor(r() * 3)], z: [-1, 0, 1][Math.floor(r() * 3)] }));
    const gap = (a) => Math.min(...m.team(1 - P.team).map((p) => Math.hypot(p.x + sd * (a.x === -sd ? 8.35 : a.x ? 4.2 : 7), p.z - a.z * 3.85)));
    P.aim = r() < L.hit ? spots.sort((a, b) => gap(b) - gap(a))[0] : spots[0];
    if (P.kind === 'attack' && !m.cfg.human[P.team]) P.p.jumpAt = Math.max(m.now, P.t - JUMP_LEAD);
  }
  useSkill(m, P.team); if (P.kind === 'attack') useSkill(m, 1 - P.team);
  // The other side decides once whether, and when, to put up a block.
  P.blockers = null;
  if (P.kind === 'attack' && m.fooled === 1 - P.team) P.blockers = [];
  else if (P.kind === 'attack') {
    const D = LEVELS[m.cfg.level[1 - P.team]], human = m.cfg.human[1 - P.team];
    P.blockers = [2, 3, 4].map((n) => m.at(1 - P.team, n)).sort((a, b) => Math.abs(a.z - P.z) - Math.abs(b.z - P.z)).slice(0, r() < 0.45 ? 2 : 1)
      .map((p) => ({ p, at: r() < 0.35 + D.block * 0.6 || human ? P.t - 0.17 + m.gauss() * (human ? 0.12 : 0.22 - D.block * 0.1) : Infinity }));
  }
}

export function think(m, dt) {
  if (m.phase === 'serve') return formation(m);
  if (m.phase !== 'rally') {
    const J = m.phase === 'point' ? m.party : null, el = m.now - m.phaseT;
    for (const p of m.players) {
      const g = J && J.team === p.team && el > 0.35 ? place(J.id, p.team, p.idx, el) : p.goal; p.face = g?.at || null;
      // Anyone still behind the boards comes back over them.
      p.tx = g ? g.x : clamp(p.x, -WALL.x + 1.2, WALL.x - 1.2); p.tz = g ? g.z : clamp(p.z, -WALL.z + 1.2, WALL.z - 1.2);
    }
    return;
  }
  const P = m.plan, b = m.ball; rally(m, P, b);
  if (m.joust) for (const p of m.joust.who) { p.tx = side(p.team) * 0.5; p.tz = clamp(m.joust.z, -4.2, 4.2); p.fast = true; }
}
function rally(m, P, b) {
  for (let t = 0; t < 2; t++) {
    const human = m.cfg.human[t], mine = P ? P.team === t : b.x * side(t) > 0, ctl = human ? m.controlled(t) : null;
    for (const p of m.team(t)) {
      const s = slot(m, p), f = m.isFront(p);
      if (mine) {
        const n = P ? P.kind : 'set';
        if (P && p === P.p) { chase(m, P, p, human); continue; }
        if (m.duty(p) === 'S' && n === 'pass') go(p, 1.2, 0.8, true);
        else if (p === m.hitter) go(p, f ? 3.4 : 6, (s - 1) * 3.6);
        else if (f) go(p, n === 'attack' ? 2.8 : 3.4, (s - 1) * (s === 1 ? 0 : 3.6));
        else go(p, n === 'pass' ? 6.2 : 5.2, (s - 1) * 2.7);
        dodge(m, p);
      } else {
        const z = (P && P.kind === 'attack' ? P.z : 0) * right(t);
        if (f) {
          if (P && P.kind === 'attack') {
            const i = P.blockers.findIndex((k) => k.p === p);
            if (i < 0) go(p, 3, (s - 1) * 3);
            else {
              const lead = P.blockers[0].p;
              const off = i ? Math.sign(p.z - lead.z || 1) * 0.62 * right(t) : 0;
              go(p, 0.62, clamp(z + off, -4, 4), true);
              if (p !== ctl && m.now >= P.blockers[i].at) { P.blockers[i].at = Infinity; m.block(p); }
            }
          } else go(p, 0.75, (s - 1) * 2.3);
        } else if (m.defence[t] === 'up') go(p, s === 1 ? 3.9 : 7, s === 1 ? z * 0.45 : (s - 1) * 2.7 + z * 0.15); // the middle back player follows the block, the other two share the deep court
        else go(p, s === 1 ? 7.6 : 5.9, (s - 1) * 3.1 + z * 0.15);
        if (p === ctl) steer(m, p, t);
      }
    }
  }
}

// Step out of the way of a ball that is meant for someone else, or is being left.
function dodge(m, p) {
  const b = m.ball, v = b.vx * b.vx + b.vz * b.vz; if (v < 1) return;
  const t = ((p.x - b.x) * b.vx + (p.z - b.z) * b.vz) / v; if (t < 0 || t > 0.8) return;
  const y = heightAt(b, t); if (y > 2 || y < 0) return;
  const x = p.x - b.x - b.vx * t, z = p.z - b.z - b.vz * t, d = Math.hypot(x, z); if (d > 0.5) return;
  const l = Math.sqrt(v), s = Math.sign(x * -b.vz + z * b.vx) || 1; p.tx = p.x + (-b.vz / l) * s * 1; p.tz = p.z + (b.vx / l) * s * 1; p.fast = true;
}
const NEAR = { pass: 1.5, set: 1.7, attack: 3.2, over: 1.7 };
function chase(m, P, p, human) {
  const left = P.t - m.now, d = Math.hypot(P.spot.x - p.x, P.spot.z - p.z), i = m.input[P.team];
  p.fast = true;
  // Without the helping hand you run to the ball yourself. Pointing roughly the right way is enough: the player runs straight
  // at the spot, and takes the last steps alone, which leaves the stick free for aiming.
  if (human && !m.cfg.assist && d > NEAR[P.kind] && p.near !== P.made) {
    const l = Math.hypot(i.x, i.z); if (!l) { p.tx = p.x; p.tz = p.z; return; }
    if (i.x * (P.spot.x - p.x) + i.z * (P.spot.z - p.z) < 0.35 * l * d) { p.tx = p.x + (i.x / l) * 2; p.tz = p.z + (i.z / l) * 2; return; }
  } else if (human && !m.cfg.assist) p.near = P.made; // close once is close enough for this ball
  if (P.leave || (human && m.letGo[P.team])) { p.tx = p.x; p.tz = p.z; dodge(m, p); return; }
  // Hitters wait, then run up so that they arrive as the ball does.
  if (P.kind === 'attack' && left > d / 5.4 + 0.42) { p.tx = side(P.team) * (Math.abs(P.spot.x) + 2.4); p.tz = P.spot.z; return; }
  p.tx = P.spot.x; p.tz = P.spot.z;
}
// A human's blocker slides along the net. Left alone, it drifts towards the ball.
function steer(m, p, t) {
  const i = m.input[t];
  p.tx = side(t) * 0.62;
  if (i.z) { p.tz = clamp(p.z + i.z * 1.5, -4.2, 4.2); p.fast = true; }
  else p.fast = false;
}
