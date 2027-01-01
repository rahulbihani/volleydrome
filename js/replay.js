// Remembers the last few seconds of play and shows them again slowly.
const KEEP = 7;
const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz'], mix = (a, b, k) => a + (b - a) * k;

export class Recorder {
  constructor() { this.frames = []; }
  clear() { this.frames.length = 0; }
  add(m) {
    const F = this.frames, P = m.plan, b = m.ball; if (F.length && F.at(-1).now >= m.now) return;
    F.push({ now: m.now, phase: m.phase, phaseT: m.phaseT, server: m.server.id, party: m.party, ends: m.ends, ball: { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, az: b.az, k: b.k, g: b.g, wx: b.wx, wy: b.wy, wz: b.wz, drop: b.drop, held: b.held, trick: b.trick }, plan: P && { p: P.p.id, team: P.team, kind: P.kind, t: P.t, x: P.x, y: P.y, z: P.z, spot: P.spot, leave: P.leave }, players: m.players.map(({ sub, num, x, y, z, vx, vy, vz, anim, animT, cheer, libero, face, landT, landV, hit, knock, tx, tz, strikeAt, jumpAt, under }) => ({ sub, num, x, y, z, vx, vy, vz, anim, animT, cheer, libero, face, landT, landV, hit, knock, tx, tz, strikeAt, jumpAt, under })) });
    while (F[0].now < m.now - KEEP) F.shift();
  }
  // From a while before the point was decided until just after it.
  clip(m, before = 3, after = 0.8) { const at = m.phaseT, l = this.frames.filter((f) => f.now >= at - before && f.now <= at + after); return l.length > 20 ? new Clip(l, m) : null; }
}
export class Clip {
  constructor(frames, m) {
    this.frames = frames; this.i = 0; this.done = false;
    // Looks enough like a match for the arena to draw it.
    this.m = { now: frames[0].now, ball: {}, players: m.players.map(({ id, team, idx, role, num }) => ({ id, team, idx, role, num })), input: m.input, plan: null }; this.fill(0);
  }
  step(dt) {
    const F = this.frames, now = this.m.now + dt; while (this.i < F.length - 2 && F[this.i + 1].now <= now) this.i++;
    this.m.now = Math.min(now, F.at(-1).now); this.done = now >= F.at(-1).now; this.fill(Math.min(1, (this.m.now - F[this.i].now) / (F[this.i + 1].now - F[this.i].now)));
  }
  fill(k) {
    const a = this.frames[this.i], b = this.frames[this.i + 1], m = this.m, blend = (o, p, q) => { for (const f of FIELDS) o[f] = mix(p[f], q[f], k); };
    blend(m.ball, a.ball, b.ball); m.ball.held = a.ball.held; for (const f of ['az', 'k', 'g', 'wx', 'wy', 'wz']) m.ball[f] = a.ball[f]; m.ball.drop = mix(a.ball.drop, b.ball.drop, k); m.ball.trick = a.ball.trick; m.phase = a.phase; m.phaseT = a.phaseT; m.server = m.players[a.server];
    m.players.forEach((p, i) => { const u = a.players[i]; blend(p, u, b.players[i]); p.anim = u.anim; p.animT = u.animT; p.cheer = u.cheer; p.libero = u.libero; p.sub = u.sub; p.num = u.num; p.face = u.face; p.landT = u.landT; p.landV = u.landV; p.hit = u.hit; p.knock = u.knock; p.tx = u.tx; p.tz = u.tz; p.strikeAt = u.strikeAt; p.under = u.under; p.jumpAt = u.jumpAt; }); m.party = a.party; m.ends = a.ends; m.plan = a.plan && { ...a.plan, p: m.players[a.plan.p] };
  }
}
