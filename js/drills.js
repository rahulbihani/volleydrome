// Practice: ten balls at one skill. Built on the match, so the ball and the timing are exactly the same.
import { Match, HX } from './sim.js';
import * as ai from './ai.js';

export const DRILLS = {
  serve: { name: 'Serving', note: 'Land it in the marked circle', help: 'Hold <kbd>F</kbd> and let go. Further along the bar goes deeper. Hold a direction to serve left or right.', touch: 'Hold the Serve button and let go. Further along the bar goes deeper. Push the stick to serve left or right.' },
  spike: { name: 'Spiking', note: 'Hit the circle, and see your speed', help: 'Press <kbd>G</kbd> as the ring closes. Hold a direction to steer the ball into the circle.', touch: 'Tap Spike as the ring closes. Hold the stick to steer the ball into the circle.' },
  dig: { name: 'Defending', note: 'Dig real spikes from the other side', help: 'Press <kbd>F</kbd> as the ring closes on the spike. Better timing scores more.', touch: 'Tap Pass as the ring closes on the spike. Better timing scores more.' },
};
export const BALLS_EACH = 10, BEST = BALLS_EACH * 3;

export class Drill extends Match {
  constructor(kind, cfg = {}) {
    super({ ...cfg, human: [true, false], first: 0, sets: 1 });
    this.kind = kind; this.solo = kind !== 'dig'; this.reps = []; this.speeds = []; this.events = []; this.next();
  }
  get total() { return this.reps.reduce((a, b) => a + b, 0); }
  pick3(l) { return l[Math.floor(this.rand() * l.length)]; }

  next() {
    if (this.kind === 'serve') {
      this.serving = 0; this.startServe(); this.zone = { x: this.pick3([5.4, 6.6, 7.8]), z: this.pick3([-3.1, 0, 3.1]), r: 1.4 }; return;
    }
    // Someone holds the ball for a moment, then feeds it to a hitter.
    const t = this.kind === 'dig' ? 1 : 0; this.startServe(); this.phase = 'feed'; this.feeder = this.at(t, 1); this.dug = null; this.live = false;
    this.lined = this.at(t, this.pick3([2, 3, 4])); this.zone = this.kind === 'spike' ? { x: this.pick3([4.6, 7, 7.9]), z: this.pick3([-3.3, 0, 3.3]), r: 1.6 } : null;
  }
  feed() {
    const p = this.feeder, t = p.team, z = ai.lane(this, this.lined);
    this.phase = 'rally'; this.phaseT = this.now; this.feeder = null; this.touches = t ? [0, 2] : [2, 0]; this.lastTeam = t; this.lastPlayer = p; this.serveBall = false; this.hitter = this.lined;
    this.ball.held = false; this.launch((t ? 1 : -1) * 0.95, z, 4.9, 3.05); this.play(p, 'pass'); this.emit('set', { p, q: 1 }); this.replan();
  }
  think(dt) {
    if (this.phase !== 'feed') return super.think(dt);
    ai.formation(this); const f = this.feeder, s = f.team ? 1 : -1;
    f.tx = s * 1.3; f.tz = 0.7; this.lined.tx = s * 3.6; this.lined.tz = ai.lane(this, this.lined);
  }
  step(dt) {
    super.step(dt); const el = this.now - this.phaseT, f = this.feeder;
    if (this.phase === 'feed') { const b = this.ball, s = f.team ? -1 : 1; b.x = f.x + s * 0.34; b.y = 1.12; b.z = f.z; if (el > 1.5) this.feed(); }
    else if (this.phase === 'rally' && this.dug && this.now > this.dug.at) this.score3(this.dug.pts, this.dug.label);
    else if (this.phase === 'point' && el > 1.3) this.nextRally();
  }
  // Nobody on the far side plays the ball back.
  replan(l) {
    super.replan(l); const P = this.plan;
    // Their hitter always swings, and well enough to give the defence something to do.
    if (P && this.kind === 'dig' && P.team === 1 && P.kind === 'attack') { P.btn = 'jump'; P.q = [0.6, 0.72, 0.88][this.cfg.level[1]] + this.rand() * 0.1; P.blockers = []; }
    if (this.plan && (this.dug || (this.plan.team === 1 && this.kind !== 'dig'))) this.plan = null;
  }
  controlled(t) { return this.phase === 'serve' ? super.controlled(t) : this.phase === 'rally' && this.plan?.team === t ? this.plan.p : null; }
  block() {}
  contact(p, P, sw, dive) {
    if (this.kind === 'spike' && P.kind === 'attack') this.live = true;
    if (this.kind === 'dig' && p.team === 0) { const q = sw.q * (dive ? 0.8 : 1), pts = q > 0.9 ? 3 : q > 0.6 ? 2 : 1; this.dug = { pts, label: ['', 'Kept up', 'Good dig', 'Perfect dig'][pts], at: this.now + 1 }; }
    super.contact(p, P, sw, dive);
  }
  spike(p, q, aim) { super.spike(p, q, aim); if (p.team === 0) this.speeds.push(this.events.at(-1).speed * 3.6); }
  // Every way a rally can end comes through here.
  award(team, reason) {
    if (this.phase !== 'rally' && this.phase !== 'serve') return;
    if (this.kind === 'dig') {
      if (this.dug) return this.score3(this.dug.pts, this.dug.label);
      if (team === 0) return this.score3(null, 'No ball'); // their mistake: the ball is fed again
      return this.score3(0, 'Missed');
    }
    const b = this.ball, inside = team === 0 && b.x > 0.1 && b.x <= HX + 0.105 && Match.inCourt(b.x, b.z) && (this.kind === 'serve' || this.live);
    const hit = inside && Math.hypot(b.x - this.zone.x, b.z - this.zone.z) < this.zone.r;
    this.score3(hit ? 3 : inside ? 1 : 0, hit ? 'On target' : inside ? 'In court' : this.kind === 'spike' && !this.live ? 'Missed' : reason === 'Ball down' ? 'Not over' : reason);
  }
  score3(pts, label) {
    if (pts !== null) this.reps.push(pts);
    this.phase = 'point'; this.phaseT = this.now; this.plan = null; this.ball.held = false;
    for (const q of this.players) { q.swing = null; q.jumpAt = 0; q.cheer = q.team === 0 && pts > 1; }
    this.emit('rep', { pts, label });
  }
  nextRally() { if (this.reps.length >= BALLS_EACH) { this.phase = 'over'; this.emit('drillEnd'); } else this.next(); }
}
