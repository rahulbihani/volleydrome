// The match itself: ball flight, touches, rules, rotation and scoring.
// No graphics in here, so whole matches can be played and checked from Node.
//
// Axes: x runs along the court (net at x = 0, team 0 on x < 0), z runs across it
// (positive towards the main camera), y is up. Metres and seconds.
import { LEVELS, NUMBERS, RESERVES, ROLES } from './data.js';
import * as ai from './ai.js';
import { PARTIES, PARTY_TIME } from './party.js';
import * as air from './flight.js';
import * as push from './impulse.js';
import { SKILLS, FULL, START, skill } from './skills.js';

export const HX = 9, HZ = 4.5, NET = 2.43, R = 0.105, G = air.G, DT = 1 / 120;
export const JUMP_LEAD = 0.32; // a spiker leaves the floor this long before contact
const READ = 0.1; // seconds saved by reading the hitter's arm before the ball is struck
// Holding a button: shorter than TAP is a tap, and FILL seconds more make full power.
const JUMPSPIN = 5, SPIKESPIN = [1.5, 3.5]; // topspin, in turns per second
const TAP = 0.18, FILL = 0.7, HELD = 0.6, HIGHER = { pass: 2.2, set: 1.5, over: 1.8 }, HARDER = 0.15, WILDER = 1.3;
const GRIP = 16, SLIDE = 9, LEAP = 0.5; // m/s²: a shoe on a sports floor, and a body sliding after a dive. LEAP: share of the running speed kept through a take-off
const JUMP_V = 3.83, STAND_REACH = 2.36;
export const SERVE_HIT = 0.5;

// The hall around the court: advertising boards, a walkway, then the stands. The free zone inside the boards is the
// size asked for at international matches: 5 m beside the court and 6.5 m behind it.
export const WALL = { x: 15.6, z: 9.6, h: 0.98 }, STANDS = { x: 18.4, z: 12.4, first: 1, rise: 0.46, run: 0.82 };
// Serving. A run-up starts RUN_FROM metres back, takes RUN seconds more, leaves the floor behind the line and meets the ball at about LAUNCH.
// The hand meets the ball a little lower than the flight begins, which is drawn away in the first moments.
const RUN = 0.75, RUN_FROM = 12.2, TAKE_OFF = 9.3, LAUNCH = 8.8, DROP = 0.36, HIGH_DROP = 0.2;
const WALK = { x: 17.9, z: 11.9, bench: 10.9 }; // how far out a player can get. The benches are on the far side.
const SOLID = [[0, 5.35, 0.36], [0, -5.35, 0.36], [0, -6.35, 0.8], [-10.4, -5.4, 0.45], [10.4, 5.4, 0.45]]; // posts, referee's stand, line judges: x, z, radius
const within = (x, z) => Math.abs(x) < WALL.x && Math.abs(z) < WALL.z;
const SERVE_LIMIT = 8, WHISTLE = 0.35, BREAK = 30, SUBS = 6, WEARY = 45; // seconds: to serve after the whistle, and for a time-out

export const side = (team) => (team === 0 ? -1 : 1);       // sign of x on a team's own half
export const right = (team) => (team === 0 ? 1 : -1);      // sign of z on a team's right hand
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Heights at which each kind of touch may be made, first choice first.
const LADDER = {
  pass: [['pass', 0.85], ['pass', 0.4]],
  set: [['set', 2.15], ['set', 0.85], ['set', 0.4]],
  attack: [['attack', 3.05], ['over', 2.1], ['over', 0.85], ['over', 0.4]],
};
const HANDS = 1.95, PANCAKE = 0.15; // official matches also have the overhand pass, for slow high balls, and the hand flat on the floor
const JOUST_LEAD = 0.3;
const blank = () => ({ kills: 0, aces: 0, blocks: 0, errors: 0, spikes: 0, digs: 0, perfect: 0, skills: 0, attacks: 0, assists: 0, attackErrors: 0, serviceErrors: 0, receptionErrors: 0, dug: 0, attackKills: 0 });
const REACH = { pass: 0.8, set: 0.75, attack: 0.75, over: 0.8 };

export class Match {
  constructor(cfg = {}) {
    this.cfg = { seed: 1, sets: 1, human: [false, false], level: [1, 1], assist: true, first: 0, ...cfg };
    let s = this.cfg.seed >>> 0;
    this.rand = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.now = 0; this.events = [];
    this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, az: 0, k: 0.2, g: G, wx: 0, wy: 0, wz: 0, drop: 0, held: true }; // drop: how much lower the ball is drawn than it is, just after a high hit
    this.score = [0, 0]; this.setsWon = [0, 0]; this.history = [];
    this.input = [{ x: 0, z: 0 }, { x: 0, z: 0 }]; this.holding = [false, false]; this.grip = [null, null];
    this.players = [];
    for (let t = 0; t < 2; t++) for (let i = 0; i < 6; i++) {
      this.players.push({ id: t * 6 + i, team: t, idx: i, role: ROLES[i], num: NUMBERS[t][i], x: side(t) * 5, z: 0, y: 0, vx: 0, vz: 0, vy: 0, tx: 0, tz: 0, anim: 'ready', animT: -9, under: false, swing: null, reactAt: 0, jumpAt: 0, blockAt: -9, libero: false, sub: false, vault: null, hit: null, strikeAt: -9 });
    }
    this.fit = Array(14).fill(100); // energy of whoever holds each place: six and a libero per team
    this.fresh = Array(14).fill(100); // how far that energy can recover. It wears down over an official match, which is what the bench is for
    // Everyone has one reserve for their own position. p.sub: the reserve is on court. The arrays hold the one who is off.
    this.offFit = Array(14).fill(100); this.offFresh = Array(14).fill(100); this.subsLeft = [SUBS, SUBS]; this.swaps = Array(12).fill(0); this.wants = [];
    this.ends = 0; this.turned = false; this.timeouts = [2, 2]; this.run = [0, 0]; this.asked = null; this.party = null; this.parties = [0, 4];
    this.rot = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]]; // rot[team][position - 1] = player index
    this.stats = [blank(), blank()];
    this.offence = ['5-1', '5-1']; this.defence = ['back', 'back']; this.wanted = [{}, {}]; this.dinked = [0, 0]; this.asks = [0, 0]; this.joust = null; this.shot = null; this.setBy = null;
    this.owed = null;
    for (const t of [0, 1]) this.tactics(t, this.cfg.tactics?.[t] || {});
    this.longest = 0; this.points = [];
    this.runup = [this.cfg.runup !== false, this.cfg.runup !== false]; this.energy = [START, START]; this.armed = [null, null]; this.clearSkills(); this.dropPlans();
    this.serving = this.firstServe = this.cfg.first;
    // Pick up a cup match between sets.
    if (this.cfg.from) { const f = this.cfg.from; this.setsWon = [...f.setsWon]; this.history = f.history.map((h) => [...h]); this.stats = f.stats.map((s) => ({ ...blank(), ...s })); /* cups saved by older versions lack some counts */ this.longest = f.longest; this.ends = f.ends; this.firstServe = f.firstServe; if (f.squad) { f.squad.on.forEach((v, i) => { const p = this.players[i]; p.sub = !!v; if (v) p.num = RESERVES[p.team][p.idx]; }); for (const k of ['fit', 'fresh', 'offFit', 'offFresh']) this[k] = [...f.squad[k]]; } this.newSet(); }
    else this.startServe(true);
  }

  // ───── helpers ─────
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand() * 0.9999)) * Math.cos(6.2832 * this.rand()); }
  team(t) { return this.players.slice(t * 6, t * 6 + 6); }
  position(p) { return this.rot[p.team].indexOf(p.idx) + 1; }
  // Who sets. With two setters, S and OP stand opposite each other, so one is always in front and one behind.
  duty(p) {
    if (p.role !== 'S' && p.role !== 'OP') return p.role; const o = this.offence[p.team]; if (o === '5-1') return p.role;
    return this.isFront(p) === (o === '4-2') ? 'S' : 'OP';
  }
  // How a team plays: offence '5-1', '6-2' or '4-2', defence 'back' or 'up'. During a rally it waits for the next serve.
  tactics(t, o) { Object.assign(this.wanted[t], o); if (this.phase !== 'rally') this.adopt(); }
  adopt() { this.wanted.forEach((w, t) => { if (w.offence) this.offence[t] = w.offence; if (w.defence) this.defence[t] = w.defence; }); this.wanted = [{}, {}]; this.slots = null; }
  isFront(p) { const n = this.position(p); return n >= 2 && n <= 4; }
  at(team, pos) { return this.players[team * 6 + this.rot[team][pos - 1]]; }
  get server() { return this.at(this.serving, 1); }
  // Sets go to 25. Only the deciding set goes to 15.
  get deciding() { return this.cfg.sets > 1 && this.setNo === this.cfg.sets; }
  get target() { return this.deciding ? 15 : 25; }
  get setNo() { return this.setsWon[0] + this.setsWon[1] + 1; }
  // Would the next point win the set, or the match, for this team?
  pointFor(t) {
    const a = this.score[t] + 1, b = this.score[1 - t];
    if (a < this.target || a - b < 2) return null;
    return this.setsWon[t] + 1 > this.cfg.sets / 2 ? 'match' : 'set';
  }
  // Seconds left to serve, for a person.
  get clock() { return this.cfg.official && this.phase === 'serve' && !this.toss && this.cfg.human[this.serving] ? Math.max(0, SERVE_LIMIT + WHISTLE - (this.now - this.phaseT)) : null; }
  who(p) { return p.team * 7 + (p.libero ? 6 : p.idx); }
  rest(n) { this.fit = this.fit.map((v, i) => Math.min(this.fresh[i], v + n)); }
  // Below a third of their energy a player in an official match is up to a tenth slower. Both sides alike.
  drag(p) { return this.cfg.official ? 1 - 0.1 * clamp((33 - this.fit[this.who(p)]) / 33, 0, 1) : 1; }

  // ───── substitutions: official matches only, while the ball is dead ─────
  // Six a set. A player may go off once and come back once, and only for the same reserve.
  canSub(i) { const p = this.players[i], t = p.team; return !!this.cfg.official && !p.libero && this.swaps[i] < 2 && (this.wants.includes(i) || this.subsLeft[t] > this.wants.filter((w) => this.players[w].team === t).length) && ['serve', 'rally', 'point', 'timeout'].includes(this.phase) && !this.setOver; }
  // Asked for just after a point, it happens before the next serve. Asking again takes it back.
  substitute(i) {
    if (!this.canSub(i)) return false;
    if (this.phase === 'point' || this.phase === 'rally' || (this.phase === 'serve' && this.toss)) { this.wants = this.wants.includes(i) ? this.wants.filter((w) => w !== i) : [...this.wants, i]; return true; }
    const p = this.players[i], t = p.team; this.swaps[i]++; this.subsLeft[t]--; p.sub = !p.sub; p.num = (p.sub ? RESERVES : NUMBERS)[t][p.idx];
    for (const [a, b] of [['fit', 'offFit'], ['fresh', 'offFresh']]) { const w = this.who(p); [this[a][w], this[b][w]] = [this[b][w], this[a][w]]; }
    // They run on from beside the bench.
    p.x = side(t) * 2; p.z = (this.ends ? 1 : -1) * 6.4; p.vx = p.vz = 0; p.vault = null; if (p === this.server) this.charge = null; this.play(p, 'ready');
    this.emit('sub', { team: t, p }); return true;
  }
  // The computer brings on fresh legs, one at a time.
  coachSubs(t) {
    const tired = this.team(t).filter((p) => !p.sub && this.canSub(p.id) && this.swaps[p.id] === 0 && this.fresh[this.who(p)] < WEARY && this.offFit[this.who(p)] > 80).sort((a, b) => this.fresh[this.who(a)] - this.fresh[this.who(b)])[0];
    if (tired) this.substitute(tired.id);
  }
  play(p, anim) { p.anim = anim; p.animT = this.now; }

  // ───── special skills (only with cfg.skills) and the extra choices a human can make ─────
  // Which kind of skill a team could use right now.
  moment(t) {
    if (this.phase === 'serve') return t === this.serving && !this.toss ? 'serve' : null;
    const P = this.plan; if (this.phase !== 'rally' || !P) return null;
    if (P.team === t) return P.kind === 'over' ? 'pass' : P.kind;
    return P.kind === 'set' || P.kind === 'attack' ? 'block' : null;
  }
  gain(t, n) { if (this.cfg.skills) this.energy[t] = Math.min(FULL, this.energy[t] + n); }
  pay(t, id, p) { this.energy[t] = this.cfg.endless === t ? FULL : this.energy[t] - skill(id).cost; this.stats[t].skills++; this.emit('skill', { team: t, id, p }); }
  // Get a skill ready for the coming touch. Asking again puts it away. It is only paid for when it happens.
  arm(t, id) {
    if (!this.cfg.skills || !SKILLS[this.moment(t)]?.some((s) => s.id === id)) return false;
    if (this.armed[t] === id) { this.armed[t] = null; return true; }
    if (this.energy[t] < skill(id).cost) { this.emit('tired', { team: t, id }); return false; }
    if (id === 'feet') { if (this.now < this.rush[t]) return false; this.rush[t] = this.now + 3; this.pay(t, id, this.controlled(t)); return true; }
    if (id === 'read') { if (this.reading[t]) return false; this.reading[t] = true; this.pay(t, id, this.controlled(t)); return true; }
    this.armed[t] = id; this.emit('armed', { team: t, id }); return true;
  }
  take(t, id, p) { if (this.armed[t] !== id || this.energy[t] < skill(id).cost) return false; this.armed[t] = null; this.pay(t, id, p); return true; }
  clearSkills() { this.armed = [null, null]; this.reading = [false, false]; this.rush = [0, 0]; this.fooled = null; this.slowed = false; this.golden = null; this.plainBall(); }
  plainBall() { const b = this.ball; b.az = 0; b.g = G; b.trick = null; }
  dropPlans() { this.choice = [null, null]; this.letGo = [false, false]; this.picked = [null, null]; }
  // Choose the hitter outright: 0 left, 1 middle, 2 right, 3 back row.
  choose(t, i) { const P = this.plan; if (this.longChoice(t) && i < 2) { this.runup[t] = i === 0; return true; } if (this.phase !== 'rally' || !P || P.team !== t || P.kind === 'attack' || P.kind === 'over') return false; this.choice[t] = this.choice[t] === i ? null : i; return true; }
  // While a person has a jump serve ready, the first two choices are a run-up or standing.
  longChoice(t) { return this.phase === 'serve' && !this.toss && this.serving === t && this.armed[t] === 'jump'; }
  aim(t) { const c = this.choice[t], P = this.plan; if (c === null || !P || P.team !== t || P.kind !== 'set') return this.input[t]; return c === 3 ? { x: side(t), z: 0 } : { x: 0, z: (c - 1) * right(t) }; }
  // Take over the next front player along as blocker.
  swap(t) {
    if (this.phase !== 'rally' || (this.plan && this.plan.team === t)) return false;
    const row = [2, 3, 4].map((n) => this.at(t, n)).sort((a, b) => a.z - b.z), now = this.blocker(t); if (now.y > 0) return false;
    this.picked[t] = row[(row.indexOf(now) + 1) % 3]; return true;
  }
  // Leave a ball that came over the net, hoping it lands out.
  leave(t) { const P = this.plan; if (this.phase !== 'rally' || !P || P.team !== t || P.kind !== 'pass') return false; this.letGo[t] = !this.letGo[t]; return true; }

  // Time until the ball falls through height h, or -1 if it never gets that high.
  fallTime(h) { return air.fallTime(this.ball, h); }
  // Where the ball comes down if nobody touches it.
  landing() {
    const b = this.ball, t = this.fallTime(R), n = air.netTime(b);
    if (n > 0 && n < t && air.heightAt(b, n) < NET + R) return { t: n, x: 0, z: this.zAt(n), net: true };
    return { t, x: air.xAt(b, t), z: this.zAt(t), net: false };
  }
  zAt(t) { return air.zAt(this.ball, t); }
  static inCourt(x, z) { return Math.abs(x) <= HX + R && Math.abs(z) <= HZ + R; }

  launch(tx, tz, apex, h = R) {
    const b = this.ball; apex = Math.max(apex, b.y + 0.05, h + 0.05);
    air.launch(b, tx, tz, apex, h, -0.7); // fingers and forearms send it off with a little backspin
  }
  // Turns per second. top: topspin, which makes the ball dip. bend: sidespin, which bends it towards +z.
  drive(tx, tz, t, h = R, top = 1, bend = 0) { air.strike(this.ball, tx, tz, t, h, top, bend); }

  // ───── serving ─────
  startServe(fresh) {
    this.phase = 'serve'; this.phaseT = this.now; this.plan = null; this.hitter = null; this.charge = null; this.toss = null;
    this.touches = [0, 0]; this.lastPlayer = null; this.lastTeam = this.serving; this.credit = null; this.rally = 0; this.serveBall = true;
    this.lastBlocker = [null, null]; this.clearSkills(); this.dropPlans(); this.adopt(); this.joust = null; this.shot = null; this.setBy = null; this.serveTouched = false; this.wiped = false; this.wantUnder = false;
    this.party = null; this.liberos(); this.ball.drop = 0; this.readied = false;
    for (const p of this.players) { p.swing = null; p.jumpAt = 0; if (fresh) p.vault = null; if (!p.vault) { p.vy = 0; p.y = 0; } p.goal = null; if (p.anim !== 'ready') this.play(p, 'ready'); }
    ai.formation(this);
    if (fresh) for (const p of this.players) { p.x = p.tx; p.z = p.tz; }
    this.ball.held = true;
    this.emit('ready', { team: this.serving });
  }
  // The libero plays for a middle blocker in the back row, and never serves.
  liberos() {
    for (const p of this.players) if (p.role === 'MB') { p.libero = !this.isFront(p) && !(this.position(p) === 1 && this.serving === p.team); p.num = p.libero ? NUMBERS[p.team][6] : (p.sub ? RESERVES : NUMBERS)[p.team][p.idx]; }
  }
  // Two time-outs a set for each team, asked for while the ball is dead.
  timeout(t) {
    if (!this.cfg.official) return false;
    if (this.timeouts[t] < 1) { this.delay(t); return false; }
    if (this.phase === 'point' && !this.setOver) { this.asked = t; return true; }
    if (this.phase !== 'serve' || this.toss) return false;
    this.timeouts[t]--; this.asked = null; this.phase = 'timeout'; this.phaseT = this.now; this.charge = null; this.holding = [false, false]; this.rest(18);
    for (const p of this.players) { const a = (p.idx / 6) * 6.28; p.goal = { x: side(p.team) * 5.5 + Math.cos(a) * 0.85, z: (this.ends ? 1 : -1) * 7.4 + Math.sin(a) * 0.7 }; }
    this.emit('timeout', { team: t }); return true;
  }
  // Asking for a time-out with none left: refused, then a warning, then a point to the other team.
  delay(t) {
    if (!['serve', 'point'].includes(this.phase) || this.toss || this.setOver) return; const n = ++this.asks[t]; if (n < 2) return;
    if (n === 2) this.emit('card', { team: t, red: false }); else this.owed = t; // the point is given once the teams are ready to serve
  }
  penalty() { const t = this.owed; this.owed = null; this.emit('card', { team: t, red: true }); this.award(1 - t, 'Red card'); }
  get breakLeft() { return this.phase === 'timeout' ? Math.max(0, BREAK - (this.now - this.phaseT)) : 0; }
  resume() { if (this.phase === 'timeout') this.startServe(); }
  // Teams change ends. Nothing moves in here: the hall is drawn turned round.
  changeEnds() { this.ends = 1 - this.ends; this.emit('ends', { mid: this.score[0] + this.score[1] > 0 }); }
  snapshot() { return { setsWon: [...this.setsWon], history: this.history.map((h) => [...h]), stats: this.stats.map((s) => ({ ...s })), longest: this.longest, ends: this.ends, firstServe: this.firstServe, squad: { on: this.players.map((p) => p.sub), fit: [...this.fit], fresh: [...this.fresh], offFit: [...this.offFit], offFresh: [...this.offFresh] } }; }
  newSet() {
    this.score = [0, 0]; this.timeouts = [2, 2]; this.run = [0, 0]; this.turned = false; this.asked = null; this.asks = [0, 0]; this.dinked = [0, 0]; this.subsLeft = [SUBS, SUBS]; this.swaps.fill(0); this.wants = [];
    this.fresh = this.fresh.map((v) => Math.min(100, v + 10)); this.offFresh = this.offFresh.map((v) => Math.min(100, v + 35)); this.offFit = [...this.offFresh]; this.rest(35);
    // Serve and ends alternate, except in the deciding set, where a new toss settles both.
    if (this.deciding) { this.firstServe = this.rand() < 0.5 ? 0 : 1; this.emit('toss2', { team: this.firstServe }); if (this.rand() < 0.5) this.changeEnds(); } else { this.firstServe = 1 - this.firstServe; this.changeEnds(); }
    this.serving = this.firstServe; this.rot = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]]; this.slots = null; this.startServe(true);
  }
  settled() { return this.players.every((p) => !p.vault && Math.hypot(p.tx - p.x, p.tz - p.z) < 0.6); } // the referee waits for both teams
  behindLine() { return Math.abs(this.server.x) > HX + 0.12; }
  power() { if (!this.charge) return 0; const u = (this.now - this.charge) / 1.15, k = u % 1; return Math.floor(u) % 2 ? 1 - k : k; }
  // under: hit from below the waist. Safe and slow.
  releaseServe(power, aim, under = false) {
    if (this.phase !== 'serve' || this.toss) return; this.wantUnder = false; if (under) this.armed[this.serving] = null;
    const p = this.server, from = Math.abs(p.x), high = this.armed[this.serving] === 'jump', T = SERVE_HIT + (high && this.runs(p) ? RUN * clamp((from - 9.6) / (RUN_FROM - 9.6), 0, 1) : 0);
    this.toss = { t: this.now + T, T, power, aim: { ...aim }, high, run: T > SERVE_HIT + 0.15 && { from, z: p.z }, under }; this.charge = null; p.under = under;
    // Charging in too hard carries the server over the line. Such a serve would fly out anyway.
    this.toss.foot = !!this.cfg.official && !!this.toss.run && power > 0.95; p.strikeAt = this.toss.t;
    if (high) p.jumpAt = this.toss.t - JUMP_LEAD;
    this.play(this.server, 'serve'); this.emit('toss');
  }
  // A jump serve starts with a run-up or from standing. A person chooses; computer teams have some of each.
  runs(p) { return this.cfg.human[p.team] ? this.runup[p.team] : p.idx % 2 === 0; }
  get longRun() { return this.phase === 'serve' && !this.toss && this.armed[this.serving] === 'jump' && this.runs(this.server); }
  hitServe() {
    const p = this.server, o = -side(p.team), b = this.ball, { power, aim, under } = this.toss;
    if (this.toss.foot) { this.toss = null; this.armed[p.team] = null; b.held = false; this.fault(p.team, 'Foot fault', p); return; }
    b.held = false; b.x = p.x + o * 0.35; b.y = this.toss.high ? 3.3 : 2.75; b.z = p.z;
    b.drop = this.toss.high ? HIGH_DROP : DROP; this.mark(p, 'serve');
    const depth = 2 + power * 7.6 + this.gauss() * 0.18;
    const z = clamp((aim.z ? aim.z * 3.4 : this.gauss() * 1.1) + this.gauss() * 0.3, -5.2, 5.2);
    const T = power < 0.25 ? 0.8 : lerp(1.75, 1, power);
    const float = this.armed[p.team] === 'float', bend = clamp(z * 0.1, -0.35, 0.35); this.drive(o * depth, z, T, R, float ? 0 : 1.2, float ? 0 : bend); // a serve swings out towards the side it is aimed at
    if (under) { b.y = 1.02; b.drop = 0; this.mark(p, 'serve'); this.launch(o * (6.2 + this.gauss() * 0.3), clamp(z, -3.9, 3.9), 4.7); }
    else if (this.take(p.team, 'jump', p)) { b.trick = 'jump'; if (power >= 0.25) for (let t = T * 0.66 * Math.abs(o * depth - b.x) / (depth + LAUNCH - 0.75); t < T; t *= 1.02) { this.drive(o * depth, z, t, R, JUMPSPIN, bend); if (this.overNet() > NET + R + 0.08) break; } }
    else if (this.take(p.team, 'float', p)) b.trick = 'float';
    else if (this.take(p.team, 'drop', p)) { b.trick = 'drop'; this.launch(o * 2.3, clamp(z, -3.8, 3.8), 5.3); }
    this.toss = null; this.phase = 'rally'; this.phaseT = this.now; this.touches = [0, 0]; this.lastTeam = p.team; this.lastPlayer = null;
    this.credit = { team: p.team, kind: 'ace', p }; this.serveBall = true;
    this.emit('serve', { p, power }); this.replan();
  }

  // Height at which the ball will pass over the net.
  overNet() { const b = this.ball; return air.heightAt(b, air.netTime(b)); }

  // ───── who plays the ball next ─────
  replan(level = 0) {
    const b = this.ball, L = this.landing(), was = this.plan; this.plan = null;
    if (this.phase !== 'rally') return;
    // A ball on its way into the net can still be played before it gets there.
    const team = (L.net ? b.x : L.x) < 0 ? 0 : 1, sd = side(team), crossing = b.x * sd < 0;
    const n = crossing ? 0 : this.touches[team];
    if (this.serveBall && team === this.lastTeam) return;
    if (n > 2) return;
    let ladder = LADDER[['pass', 'set', 'attack'][n]];
    if (this.cfg.official) {
      if (this.meetAtNet(team)) return;
      if (n === 0) { const soft = !this.serveBall && !b.trick && crossing && Math.hypot(b.vx, b.vz) < 6.5 && b.y + Math.max(0, b.vy) ** 2 / (2 * G) > 3; ladder = [...(soft ? [['pass', HANDS]] : []), ...ladder, ['pass', PANCAKE]]; }
    }
    for (; level < ladder.length; level++) {
      const [kind0, h] = ladder[level], t = this.fallTime(h);
      if (t < 0.03 || (L.net && t > L.t)) continue;
      const x = air.xAt(b, t), z = this.zAt(t);
      if (x * sd < 0.12) continue;
      let kind = kind0;
      const p = this.pick(team, kind, x, z, t);
      if (!p) return;
      if (kind === 'attack' && Math.abs(x) < 3 && !this.isFront(p)) continue; // would be a back-row fault
      const out = !L.net && this.lastTeam !== team && !Match.inCourt(L.x, L.z);
      this.plan = { team, kind, p, x, y: h, z, t: this.now + t, made: this.now, level, last: kind === 'pass' ? h < 1 : level >= ladder.length - 2, out, land: L, spot: { x: x + sd * (kind === 'pass' || kind === 'over' ? 0.38 : kind === 'attack' ? 0.4 : 0.12), z } };
      if (!(was && was.p === p)) p.onIt = this.now;
      const sure = was && was.p === p && was.team === team && this.now >= p.reactAt && Math.hypot(was.x - x, was.z - z) < 0.8; // already running to this ball: no need to stop and think again
      if ((crossing || n === 0) && !sure) p.reactAt = this.now - READ + (this.cfg.human[team] ? 0.13 : LEVELS[this.cfg.level[team]].react) * (0.7 + this.rand() * 0.6) + (b.trick === 'roll' ? 0.6 : 0);
      ai.decide(this, this.plan);
      return;
    }
  }
  pick(team, kind, x, z, t) {
    const c = this.team(team).filter((p) => p !== this.lastPlayer && p.y < 0.4 && !(kind === 'attack' && p.libero)); // a libero may not hit a ball above the net
    const d = (p) => Math.hypot(p.x - x, p.z - z);
    if (kind === 'set') { const s = c.find((p) => this.duty(p) === 'S'); if (s && d(s) / 5.6 < t + 0.05) return s; }
    if (kind === 'attack' && this.hitter && c.includes(this.hitter) && d(this.hitter) < 4.5) return this.hitter;
    const pool = kind === 'attack' && Math.abs(x) < 3 ? c.filter((p) => this.isFront(p)) : c;
    return pool.sort((a, b2) => d(a) + (this.duty(a) === 'S' && kind === 'pass' ? 0.9 : 0) - d(b2) - (this.duty(b2) === 'S' && kind === 'pass' ? 0.9 : 0))[0];
  }
  // A loose ball drifting low over the tape: if both teams have someone near, they go up for it together.
  meetAtNet(team) {
    const b = this.ball, n = air.netTime(b); this.joust = null; if (this.serveBall || n < 0.36 || !this.shot || this.shot.type !== 'loose' || this.lastTeam === team) return false;
    const y = air.heightAt(b, n), z = this.zAt(n); if (y < NET + R || y > 3.35 || Math.abs(z) > 4) return false;
    const who = [0, 1].map((t) => this.team(t).filter((p) => this.isFront(p) && p.y <= 0 && Math.hypot(Math.abs(p.x) - 0.5, p.z - z) < (n - JOUST_LEAD) * 5 + 0.25).sort((a, c) => Math.abs(a.z - z) - Math.abs(c.z - z))[0]);
    if (!who[0] || !who[1]) return false;
    this.joust = { t: this.now + n, z, who, q: who.map((p, t) => (this.cfg.human[t] ? 0.3 : clamp(LEVELS[this.cfg.level[t]].hit + this.gauss() * 0.2, 0.1, 1))), pressed: [false, false] };
    this.lastBlocker = [...who]; for (const p of who) { p.reactAt = 0; p.swing = null; } this.grip = [null, null]; this.emit('joustOn', {}); return true;
  }
  // Both hands on the ball. The better timed push wins it. An even one squirts up for anybody.
  push() {
    const J = this.joust, b = this.ball, up = J.who.map((p) => p.y > 0.12 && Math.abs(p.z - J.z) < 0.8); this.joust = null; if (!up[0] && !up[1]) return false;
    const s = J.q.map((q, t) => (up[t] ? q + this.rand() * 0.5 : -1)), w = s[0] > s[1] ? 0 : 1, even = up[0] && up[1] && Math.abs(s[0] - s[1]) < 0.1, p = J.who[w], o = -side(w);
    b.x = o * 0.14; b.z = J.z; J.who.forEach((q, t) => { if (up[t]) this.mark(q, 'block'); }); this.cross(1 - w); this.lastTeam = w; this.rally++; this.plainBall(); this.serveBall = false;
    this.shot = { type: 'joust', team: w, p }; this.credit = { team: w, kind: 'joust', p };
    if (even) this.launch(o * (2.5 + this.rand() * 2), clamp(J.z + this.gauss(), -4, 4), 4.4); else this.drive(o * (1.6 + this.rand() * 2.6), clamp(J.z + this.gauss() * 0.8, -4.2, 4.2), 0.42 + this.rand() * 0.12);
    this.emit('joust', { team: w, p, even }); this.shot.type = 'joust'; this.replan(); return true;
  }
  // The player each side's human is steering right now.
  controlled(team) {
    if (this.phase === 'serve') return this.serving === team ? this.server : null;
    if (this.phase !== 'rally') return null;
    const P = this.plan;
    if (P && P.team === team) return P.p;
    return this.blocker(team);
  }
  blocker(team) {
    if (this.joust) return this.joust.who[team];
    const held = this.lastBlocker[team], chosen = this.picked[team];
    if (chosen && this.isFront(chosen)) return (this.lastBlocker[team] = chosen);
    if (held && held.y > 0) return held;
    const P = this.plan, z = P && P.team !== team ? (P.kind === 'attack' ? P.z : P.kind === 'set' ? 0 : this.ball.z * 0.3) : 0;
    const near = [2, 3, 4].map((n) => this.at(team, n)).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
    // Keep the same blocker unless another is clearly better placed, so control does not flicker.
    return (this.lastBlocker[team] = held && this.isFront(held) && Math.abs(held.z - z) < Math.abs(near.z - z) + 0.9 ? held : near);
  }

  // ───── human buttons: 'hit', 'jump', 'tip' ─────
  // hold: the button may be kept down. A quick tap plays the ball as ever. Kept down longer, the touch gathers power, and
  // letting go is what gets timed. Never let go, and the ball is still played, well but not perfectly.
  press(team, btn, hold = false) {
    if (this.phase === 'serve') { if (team === this.serving) { if (btn !== 'tip') this.holding[team] = true; else if (this.cfg.official && !this.toss) this.wantUnder = true; } return; }
    if (this.phase !== 'rally') return;
    if (this.joust) {
      const J = this.joust, err = this.now + JOUST_LEAD - J.t; if (J.pressed[team] || err < -0.55) return; J.pressed[team] = true;
      const a = Math.abs(err), q = a < 0.055 ? 1 : clamp(1 - (a - 0.055) / 0.42, 0.12, 0.97); J.q[team] = q; if (q === 1) this.stats[team].perfect++;
      this.emit('timing', { team, kind: 'joust', p: J.who[team], label: q === 1 ? 'Perfect' : q > 0.68 ? 'Good' : err < 0 ? 'Early' : 'Late', q }); return;
    }
    let P = this.plan;
    const mine = P && P.team === team, ballOver = this.ball.x * side(team) < 0;
    if (btn === 'jump' && ballOver && (!mine || this.now - P.made < 0.3) && !(P && P.team !== team && P.kind !== 'attack')) { this.block(this.blocker(team)); return; }
    if (!mine) { if (hold && btn === 'hit') this.grip[team] = { btn, t: this.now }; return; } // ready before the ball is even theirs
    if (P.p.swing) return;
    if (P.kind === 'attack' && btn === 'hit') { this.replan(1); P = this.plan; if (!P) return; }
    const err = this.now + (P.kind === 'attack' ? JUMP_LEAD : 0) - P.t; if (hold) this.grip[team] = { btn, t: this.now };
    if (this.letGo[team]) this.letGo[team] = false;
    if (err < -0.55) return; // far too early to mean anything
    const q = this.timing(P, err); P.p.swing = { btn, q };
    if (P.kind === 'attack') { if (err > 0) P.t = this.now + JUMP_LEAD * 0.8; P.p.jumpAt = Math.max(this.now, P.t - JUMP_LEAD); }
    // An early press may turn out to be a hold, so what it was worth is said once that is known.
    if (hold && err < -0.1) this.grip[team].wait = err; else this.judge(P, q, err);
  }
  // Steering a player yourself leaves less attention for the timing, so without the helping hand there is more room.
  timing(P, err) {
    const easy = this.cfg.human[P.team] && !this.cfg.assist, a = Math.abs(err), w = easy ? 0.085 : 0.055, q = a < w ? 1 : clamp(1 - (a - w) / (easy ? 0.6 : 0.42), 0.12, 0.97);
    return P.kind === 'attack' && this.golden === P.team ? Math.min(1, q + 0.3) : q;
  }
  judge(P, q, err, held = false) {
    if (q === 1) this.stats[P.team].perfect++;
    this.emit('timing', { team: P.team, kind: P.kind, p: P.p, label: q === 1 ? 'Perfect' : q > 0.68 ? 'Good' : held ? 'Held' : err < 0 ? 'Early' : 'Late', q });
  }
  // How much power a held button has gathered, 0 to 1. Nothing for a tap.
  grown(team) { const g = this.grip[team]; return g ? clamp((this.now - g.t - TAP) / FILL, 0, 1) : 0; }
  // What the power will do to the touch now being held, for the bar. Null when there is nothing to show.
  promise(team) {
    const g = this.grip[team], P = this.plan; if (!g || this.phase !== 'rally' || this.now - g.t < TAP) return null; const k = this.grown(team);
    if (!P || P.team !== team) return { k, what: 'ready' };
    if (P.kind === 'set' && g.btn === 'tip') return null; // a quick set stays low
    if (P.kind === 'attack' && g.btn !== 'tip') return { k, what: 'speed', kmh: 22 * 0.97 * (1 + HARDER * k) * 3.6 };
    const top = P.kind === 'pass' ? 4.9 + HIGHER.pass * k : P.kind === 'set' && g.btn !== 'jump' ? 4.6 + HIGHER.set * k : P.kind === 'over' ? 4.5 + HIGHER.over * k : null; if (top === null) return { k, what: 'deep' };
    const to = P.kind === 'pass' ? 2.15 : P.kind === 'set' ? 3.05 : R; return { k, what: 'height', top, air: Math.sqrt((2 * (top - Math.min(P.y, top))) / G) + Math.sqrt((2 * (top - to)) / G) };
  }
  // Keeps a held button working from ball to ball, until it is let go or used.
  grips() {
    const P = this.plan; if (!P || this.joust) return; const g = this.grip[P.team], p = P.p; if (!g || p.swing || this.letGo[P.team] || P.out) return;
    const err = this.now + (P.kind === 'attack' ? JUMP_LEAD : 0) - P.t; if (err < -0.5 || this.now - g.t < TAP) return;
    p.swing = { btn: g.btn, q: HELD }; if (P.kind === 'attack') p.jumpAt = Math.max(this.now, P.t - JUMP_LEAD);
  }
  // Letting go of a held touch.
  loose(team) {
    const g = this.grip[team], P = this.plan; this.grip[team] = null; if (!g || this.phase !== 'rally' || !P || P.team !== team || this.joust) return; const p = P.p, held = this.now - g.t;
    if (held < TAP) { if (p.swing && g.wait !== undefined) this.judge(P, p.swing.q, g.wait); return; }
    if (g.btn === 'tip' && P.kind === 'set') { if (p.swing) this.judge(P, p.swing.q, g.wait ?? 0); return; } // power means nothing here, so the press counts
    const err = this.now + (P.kind === 'attack' ? JUMP_LEAD : 0) - P.t; if (!p.swing) return;
    if (err < -0.55) { p.swing = null; p.jumpAt = 0; return; }
    const q = Math.max(err < 0 ? 0 : HELD, this.timing(P, err)); p.swing.q = q; p.swing.k = clamp((held - TAP) / FILL, 0, 1); this.judge(P, q, err);
  }
  release(team, btn) { this.holding[team] = false; if (this.grip[team] && (!btn || btn === this.grip[team].btn)) this.loose(team); if (this.phase === 'serve' && this.serving === team && this.charge) this.releaseServe(this.power(), this.input[team]); }


  // The last step turns running speed into height, so only part of it carries on through the air.
  jump(p, anim) { if (p.y > 0) return; p.vx *= LEAP; p.vz *= LEAP; p.vy = JUMP_V; p.y = 0.001; this.fit[this.who(p)] = Math.max(0, this.fit[this.who(p)] - 1.6); this.play(p, anim); this.emit('jump', { p }); }
  land(p, v) { p.landT = this.now; p.landV = v; this.emit('land', { p, v }); } // feet touch down: only for show, play is not affected
  block(p) {
    if (!p || p.y > 0 || !this.isFront(p) || Math.abs(p.x) > 1.7 || this.fooled === p.team) return;
    p.wall = this.take(p.team, 'wall', p);
    for (const o of this.take(p.team, 'triple', p) ? [2, 3, 4].map((n) => this.at(p.team, n)) : [p]) {
      if (o.y > 0) continue;
      if (o !== p) { o.wall = false; if (Math.abs(o.x) > 1.7) continue; o.vz = clamp((p.z + Math.sign(o.z - p.z || 1) * 0.65 - o.z) * 3, -3, 3); }
      o.blockAt = this.now; this.jump(o, 'block');
    }
  }

  // Remembers where and when a player met the ball, so the drawing can put their hands there. Only for show.
  mark(p, kind) { const b = this.ball; p.hit = { t: this.now, kind, x: b.x, y: b.y - b.drop, z: b.z }; }

  // ───── touches and faults ─────
  // Counts a touch. Returns false when the touch itself is a fault.
  touch(p) {
    const t = p.team;
    if (this.lastPlayer === p) { this.fault(t, 'Double touch', p); return false; }
    if (this.touches[t] >= 3) { this.fault(t, 'Four touches', p); return false; }
    this.touches[t]++; this.lastPlayer = p; this.lastTeam = t; this.rally++; if (this.serveBall) this.serveTouched = true; this.serveBall = false; this.wiped = false;
    return true;
  }
  fault(team, reason, p) { this.award(1 - team, reason, p); }

  contact(p, P, sw, dive) {
    const b = this.ball, t = p.team, sd = side(t), speed = Math.hypot(b.vx, b.vy, b.vz);
    const from = this.shot, g1 = this.grip[t];
    if (g1 && this.cfg.human[t]) { // still held as the ball arrives
      const tap = this.now - g1.t < TAP || (P.kind === 'set' && g1.btn === 'tip'), q1 = tap ? sw.q : Math.max(HELD, sw.q); sw = { ...sw, q: q1, k: tap ? 0 : this.grown(t) }; this.grip[t] = null; if (!tap || g1.wait !== undefined) this.judge(P, q1, tap ? g1.wait ?? 0 : 0, !tap);
    }
    if (!this.touch(p)) return; const k = sw.k || 0;
    const aim = this.cfg.human[t] ? this.aim(t) : sw.aim || { x: 0, z: 0 };
    let q = sw.q * (dive ? 0.6 : 1); const trick = b.trick;
    this.mark(p, P.kind === 'attack' ? (sw.btn === 'tip' || this.armed[t] === 'roll' ? 'tip' : 'spike') : dive ? (P.y < 0.3 ? 'pancake' : 'dive') : P.y > 1.5 && !(P.kind === 'set' && p.libero && Math.abs(b.x) < 3) ? 'set' : 'pass');
    if (P.kind !== 'attack') this.slowed = false;
    this.gain(t, 1 + 2.5 * sw.q); this.plainBall(); this.letGo[t] = false;
    p.swing = null; const g = (s) => this.gauss() * s;
    if (P.kind === 'pass') {
      // Fast balls are harder to control, whoever is digging.
      let heat = clamp((speed - 10) / 8, 0, 1);
      if (this.take(t, 'arms', p)) { heat = 0; q = 1; } else if (trick === 'float' || trick === 'curve') q *= 0.62; else if (trick === 'roll') q *= 0.3;
      q *= 1 - 0.5 * heat;
      const s = lerp(2.3 + 4.4 * heat, 0.22, q);
      this.launch(sd * clamp(1.25 + Math.abs(g(s * 0.7)) * (this.rand() < 0.2 ? -1 : 1), -2, 8), right(t) * 0.7 + g(s), lerp(3.7, 4.9, q) - heat * (1 - q) * 2.6 + g(0.2) + HIGHER.pass * k, 2.15);
      this.play(p, dive ? 'dive' : P.y > 1.5 ? 'set' : 'pass'); this.stats[t].digs++; const dug = from?.type === 'spike' && from.team !== t; if (dug) this.stats[t].dug++;
      this.shot = { type: 'loose', team: t, p }; this.setBy = p; this.emit('pass', { p, q, dive, speed, dug, pancake: dive && P.y < 0.3, hands: P.y > 1.5 });
    } else if (P.kind === 'set') {
      if (P.y < 1.5) q *= 0.75;
      this.golden = null; if (sw.btn !== 'jump') { if (this.take(t, 'golden', p)) { q = 1; this.golden = t; } else if (this.take(t, 'decoy', p)) this.fooled = 1 - t; else if (this.take(t, 'slow', p)) this.slowed = true; }
      if (sw.btn === 'jump') { this.emit('tip', { p }); this.play(p, 'set'); this.credit = { team: t, kind: 'kill', p }; this.launch(-sd * (2.6 + 3.4 * k + g(0.4)), clamp(aim.z * 3 + g(0.6), -4, 4), 3.5 + 0.5 * k); this.stats[t].attacks++; this.shot = { type: 'tip', team: t, p, by: from?.team === t ? from.p : null }; }
      else { this.shot = { type: 'loose', team: t, p, quick: sw.btn === 'tip' }; this.setBall(p, q, sw, aim, P.y < 1.5 || (p.libero && Math.abs(b.x) < 3)); // in the front zone a libero sets with the forearms, so the hitter may still spike
      }
    } else if (P.kind === 'attack') {
      if (Math.abs(b.x) < 3 && !this.isFront(p)) { this.play(p, 'spike'); this.fault(t, 'Back-row attack', p); return; }
      this.credit = { team: t, kind: 'kill', p }; this.slowed = false; const by = from?.team === t && from.p !== p ? from.p : null, quick = !!from?.quick; this.stats[t].attacks++;
      this.shot = { type: 'tip', team: t, p, by, quick, back: !this.isFront(p) };
      if (this.take(t, 'roll', p)) {
        // Of the spots on the side aimed at, take the one furthest from any defender.
        const spots = [3, 4.5, 6, 7.8].flatMap((x) => (aim.z ? [2, 3.6].map((z) => z * aim.z) : [-3.4, -1.2, 1.2, 3.4]).map((z) => ({ x: -sd * x, z }))), room = (s) => Math.min(...this.team(1 - t).map((o) => Math.hypot(o.x - s.x, o.z - s.z) - (o.y > 0 ? -0.5 : 0)));
        const to = spots.reduce((a, s) => (room(s) > room(a) ? s : a)); this.launch(to.x + g(0.25), to.z + g(0.25), b.y + 0.45);
        b.trick = 'roll'; this.shot.type = 'roll'; this.play(p, 'tip'); this.emit('tip', { p });
      } else if (sw.btn === 'tip') {
        this.launch(-sd * (2.9 + (aim.x * -sd > 0 ? 2 : 0) + 3 * k + g(0.4)), clamp(aim.z * 3.2 + b.z * 0.3 + g(0.5), -4.7, 4.7), b.y + 0.45);
        this.play(p, 'tip'); this.emit('tip', { p });
      } else this.spike(p, q, aim, k);
    } else {
      if (this.take(t, 'arms', p)) q = 1;
      const s = lerp(1.8, 0.4, q); this.credit = { team: t, kind: 'kill', p }; this.shot = { type: 'over', team: t, p, by: from?.team === t ? from.p : null };
      this.launch(-sd * (6.4 + (aim.x * -sd > 0 ? 1.4 : aim.x ? -2.4 : 0) + g(s)), clamp(aim.z * 3 + g(s), -5.5, 5.5), 4.3 + this.rand() * 0.5 + HIGHER.over * k);
      this.play(p, P.y > 1.5 ? 'set' : dive ? 'dive' : 'pass'); this.emit('over', { p, q });
    }
    this.armed[t] = null; this.choice[t] = null;
    this.replan();
  }
  // Direction picks the hitter: left, middle or right front, or the back row.
  setBall(p, q, sw, aim, low) {
    const t = p.team, sd = side(t), s = lerp(1.05, 0.08, q);
    let slot = aim.z ? aim.z * 3.5 : 0.2 * right(t), deep = aim.x * sd > 0 && !aim.z, apex = aim.z ? 5.1 : 4.6;
    const others = this.team(t).filter((o) => o !== p && !o.libero), near = (l) => l.sort((a, b) => Math.abs(ai.lane(this, a) - slot) - Math.abs(ai.lane(this, b) - slot))[0];
    let h = near(others.filter((o) => this.isFront(o) && this.duty(o) !== 'S'));
    if (!deep && (!h || Math.abs(ai.lane(this, h) - slot) > 2.6)) deep = true;
    if (deep) { h = near(others.filter((o) => !this.isFront(o) && this.duty(o) !== 'S')) || h; apex = 4.9; }
    else if (sw.btn === 'tip' && !low) apex = 3.75;
    this.hitter = h; if (sw.btn !== 'tip') apex += HIGHER.set * (sw.k || 0);
    this.launch(sd * clamp((deep ? 3.7 : 0.95) + g0(this, s * 0.45), 0.3, 6), slot + g0(this, s), apex + g0(this, 0.1), 3.05);
    this.play(p, low ? 'pass' : 'set'); this.emit('set', { p, q });
  }
  spike(p, q, aim, k = 0) {
    const b = this.ball, t = p.team, o = -side(t), s = lerp(1.7, 0.22, q) + WILDER * k; // the harder it is hit, the harder it is to place
    const lv = this.cfg.human[t] ? 0.97 : LEVELS[this.cfg.level[t]].speed;
    const tx = o * (aim.x * o > 0 ? 8.35 : aim.x ? 4.2 : 7) + this.gauss() * s;
    const tz = clamp((aim.z ? aim.z * 3.85 : b.z * -0.25 + this.gauss() * 0.9) + this.gauss() * s, -6, 6);
    const thunder = this.take(t, 'thunder', p), curve = !thunder && this.take(t, 'curve', p); if (thunder) { b.drop = 3.35 - b.y; b.y = 3.35; }
    const v = lerp(11, 22, q) * lv * (thunder ? 1.35 : 1 + HARDER * k); let T = Math.hypot(tx - b.x, tz - b.z, b.y) / v;
    const bend = curve ? 0 : clamp((tz - b.z) * 0.1, -0.5, 0.5), over = () => { this.drive(tx, tz, T, R, SPIKESPIN[0] + SPIKESPIN[1] * q, bend); return this.overNet(); };
    // A clean hit is lifted just enough to clear the tape. A mistimed one is not.
    for (let i = 0; i < 40 && over() < NET + R + 0.07 && q > 0.3; i++) T *= 1.04;
    if (thunder) b.trick = 'thunder';
    // Same landing spot, but the ball swings out and back on its way there.
    if (curve) { b.trick = 'curve'; b.az = Math.sign(b.z || 1) * 26; b.vz -= (b.az * air.pull(b.k, T)) / air.carry(b.k, T); b.wy = clamp(-b.az / (0.008 * b.vx), -60, 60); }
    // Down the nearest sideline, or across to the far corner. All hitters are right-handed, so the left front is the strong side.
    const wide = Math.abs(b.z) > 1.8 && Math.abs(tz) > 2, way = wide ? (Math.sign(tz) === Math.sign(b.z) ? 'line' : Math.abs(tx) > 6 ? 'alley' : null) : null; Object.assign(this.shot ||= { team: t, p }, { type: 'spike', way, strong: Math.abs(b.z) > 1.8 ? b.z * right(t) < 0 : null });
    this.stats[t].spikes++; this.play(p, 'spike');
    this.emit('spike', { p, q, way, speed: Math.hypot(b.vx, b.vy, b.vz) });
  }

  award(team, reason, p, kind) {
    if (this.phase !== 'rally' && this.phase !== 'serve') return;
    const s = this.shot, loser = 1 - team, S = this.stats, attack = s && ['spike', 'tip', 'roll'].includes(s.type), sideOut = team !== this.serving;
    // Who gets the credit, and whose mistake it was.
    const fault = this.phase === 'serve' || (this.serveBall && loser === this.serving) ? (reason === 'Red card' ? null : 'serve') : attack && s.team === loser && (kind === 'blocks' || !kind) ? 'attack' : null;
    if (fault === 'serve') S[loser].serviceErrors++; else if (fault === 'attack') S[loser].attackErrors++; if (reason === 'Ace') S[loser].receptionErrors++;
    const by = kind === 'kills' && s?.team === team ? s.by : null; if (by) S[team].assists++; if (kind === 'kills' && attack && s.team === team) S[team].attackKills++;
    if (kind === 'kills' && attack && s.team === team) this.dinked[loser] = clamp(this.dinked[loser] + (s.type === 'spike' ? -1 : 1), -2, 3);
    if (this.cfg.official && !this.cfg.human[loser]) { if (this.dinked[loser] > 1) this.wanted[loser].defence = 'up'; else if (this.dinked[loser] < 0) this.wanted[loser].defence = 'back'; } // a computer team moves its middle back player in when it keeps losing dinks
    const near = reason === 'Ace' && !this.serveTouched ? this.team(loser).map((p) => Math.hypot(p.x - this.ball.x, p.z - this.ball.z)).filter((d) => d < 2.6).length > 1 : false;
    const touched = reason === 'Ace' ? this.serveTouched : this.touches[loser] > 0;
    this.score[team]++; this.points.push(team); this.longest = Math.max(this.longest, this.rally);
    this.gain(team, kind ? 9 : 5); this.gain(1 - team, 7);
    if (kind) this.stats[team][kind]++; else this.stats[1 - team].errors++;
    this.phase = 'point'; this.phaseT = this.now; this.plan = null; this.winner = team; this.ball.held = false;
    for (const q of this.players) { q.swing = null; q.jumpAt = 0; q.cheer = q.team === team; }
    const a = this.score[team], b = this.score[1 - team];
    this.setOver = a >= this.target && a - b >= 2; this.run[team]++; this.run[1 - team] = 0;
    // Every second point of a team brings the next celebration.
    this.party = a % 2 === 0 ? { team, id: this.parties[team]++ % PARTIES.length } : null;
    this.emit('point', { team, reason, p, kind, rally: this.rally, shot: s, by, fault, sideOut, touched, split: near, wipe: this.wiped && kind === 'kills' });
  }
  nextRally() {
    const t = this.winner;
    if (this.setOver) {
      this.history.push([...this.score]); this.setsWon[t]++; this.setOver = false;
      if (this.setsWon[t] > this.cfg.sets / 2) { this.phase = 'over'; this.emit('matchEnd', { team: t }); return; }
      this.phase = 'setEnd'; this.phaseT = this.now; this.emit('setEnd', { team: t, score: this.history.at(-1) }); return;
    }
    if (t !== this.serving) { this.rotate(t); this.serving = t; }
    // In the deciding set the teams change ends once, when one of them reaches 8.
    const turn = this.deciding && !this.turned && Math.max(...this.score) === 8; if (turn) { this.turned = true; this.changeEnds(); }
    this.startServe(turn); const wants = this.wants; this.wants = []; for (const i of wants) if (!this.substitute(i)) this.wants.push(i); // such as a middle blocker the libero has just replaced
    for (const t of [0, 1]) if (this.cfg.official && !this.cfg.human[t]) this.coachSubs(t);
    // A computer team stops the game when it is losing point after point.
    const c = 1 - t; if (this.asked !== null) this.timeout(this.asked); else if (this.cfg.official && !this.cfg.human[c] && this.run[t] >= 5 && this.run[t] % 5 === 0 && this.score[t] < this.target - 1) this.timeout(c);
  }
  // Clockwise: the player in position 2 moves to 1 and serves.
  rotate(t) { this.rot[t].push(this.rot[t].shift()); this.slots = null; this.emit('rotate', { team: t }); }

  // ───── ball meets net, block and floor ─────
  crossNet(px, py, pz) {
    const b = this.ball, from = px < 0 ? 0 : 1, to = 1 - from, k = px / (px - b.x);
    if (this.joust) { if (this.push()) return; this.cross(to); this.replan(); return; }
    const y = py + (b.y - py) * k, z = pz + (b.z - pz) * k;
    if (y < NET + R && y > 1.3 && Math.abs(z) < HZ + 0.25) {
      const o = from === 0 ? 1 : -1, v = Math.hypot(b.vx, b.vz);
      const h = (y - NET) / R, at = { v, y, z, o };
      if (h > 0.25) { // over the middle of the tape: the ball is turned upwards by the angle it hits at, and drops on the other side
        this.plainBall(); b.y = Math.max(y, NET + R); b.z = z; push.hit(b, -o * Math.sqrt(1 - h * h), h, 0, R, ...push.TAPE); b.x = o * 0.02; b.vx = o * Math.max(0.9, b.vx * o); air.bend(b); this.emit('net', { ...at, tape: true }); this.cross(to); this.replan(); return;
      }
      if (this.serveBall) { b.x = -o * 0.13; this.plainBall(); this.netting(o); this.emit('net', at); this.fault(this.lastTeam, 'Serve into the net', this.server); return; }
      this.plainBall(); b.x = -o * 0.13; b.y = y; b.z = z; this.netting(o);
      this.emit('net', at); this.replan(); return;
    }
    if (y <= 1.3 || Math.abs(z) > HZ) { this.fault(this.lastTeam, y <= 1.3 ? 'Under the net' : 'Outside the antenna'); return; }
    const bl = this.team(to).filter((p) => p.y > 0.2 && this.now - p.blockAt < 0.75 && this.isFront(p) && Math.abs(p.x) < 1.7 && Math.abs(p.z - z) < (b.trick === 'curve' ? 0.12 : p.wall ? 0.72 : 0.38) && y < STAND_REACH + p.y + (p.wall ? 0.35 : 0.1)).sort((a, c) => Math.abs(a.z - z) - Math.abs(c.z - z))[0];
    if (bl && !this.serveBall && b.trick === 'thunder') this.emit('smash', { p: bl });
    else if (bl && !this.serveBall) { this.blocked(bl, from, to, y, z); return; }
    this.cross(to);
  }
  // The mesh gives, catches the ball and lets it drop.
  netting(o) { const b = this.ball; push.hit(b, -o, 0, 0, R, ...push.NETTING); b.vy = Math.min(b.vy * 0.5, 0.6); b.vz *= 0.5; b.wx *= 0.5; b.wz *= 0.5; air.bend(b); }
  cross(to) { this.touches[to] = 0; this.touches[1 - to] = 0; this.lastPlayer = null; this.hitter = null; this.fooled = null; this.golden = null; this.slowed = false; this.reading = [false, false];
    // The receiving side may already have something ready for this very ball.
    const ready = SKILLS.pass.some((s) => s.id === this.armed[to]) ? this.armed[to] : null, leaving = this.letGo[to];
    this.armed = [null, null]; this.armed[to] = ready; this.dropPlans(); this.letGo[to] = leaving; }
  blocked(p, from, to, y, z) {
    const b = this.ball, q = (1 - Math.abs(p.z - z) / 0.9) * clamp(p.y / 0.62, 0.3, 1), r = this.rand(), s = side(from);
    // A block does not count as one of the three touches, and the blocker may play the ball again.
    b.x = 0; this.cross(to); this.lastTeam = to; this.rally++; this.plainBall(); b.y = y; b.z = z; this.mark(p, 'block'); this.gain(to, 4);
    if (r < (p.wall ? 0.75 : 0.06 + 0.24 * q)) {
      b.x = s * 0.14; this.drive(s * (1 + this.rand() * 2.4), clamp(z + this.gauss() * 0.9, -4.3, 4.3), 0.27 + this.rand() * 0.12);
      this.credit = { team: to, kind: 'block', p }; this.emit('block', { p, stuff: true });
    } else if (r < 0.6 + 0.2 * q) {
      b.x = -s * 0.14; this.launch(-s * (3 + this.rand() * 3), clamp(z + this.gauss() * 1.4, -4.6, 4.6), 3.9 + this.rand()); this.emit('block', { p });
    } else {
      b.x = -s * 0.14; // off the hands and wide: some fly off hard, the rest hang long enough to be chased
      if (this.cfg.official && this.rand() < 0.4) this.drive(-s * (2.5 + this.rand() * 4), Math.sign(z || 1) * (6.4 + this.rand() * 2), 0.5 + this.rand() * 0.15);
      else this.launch(-s * (3 + this.rand() * 6), Math.sign(z || 1) * (5.6 + this.rand() * 2.5), 3.6 + this.rand() * 0.8);
      this.wiped = true; this.emit('block', { p, tool: true });
    }
    this.replan();
  }
  // The ball landed, or touched something, outside the court.
  outBall() {
    const c = this.credit, team = 1 - this.lastTeam;
    if (c && c.team === team) this.award(team, { ace: 'Ace', kill: 'Off the hands', block: 'Block', joust: 'Joust' }[c.kind], c.p, { ace: 'aces', kill: 'kills', block: 'blocks', joust: 'blocks' }[c.kind]);
    else this.award(team, 'Out');
  }
  // Boards are solid. A ball that touches them is out, and bounces back.
  hitBoards(px, pz) {
    const b = this.ball; if (b.y > WALL.h + R) return;
    for (const [k, was, along, wall, end] of [['z', pz, b.x, WALL.z, WALL.x], ['x', px, b.z, WALL.x, WALL.z]]) {
      if (Math.abs(along) > end || (Math.abs(was) < wall) === (Math.abs(b[k]) < wall)) continue;
      b[k] = Math.sign(was) * (wall + (Math.abs(was) < wall ? -0.02 : 0.02)); this.plainBall(); const v = Math.abs(b['v' + k]), n = -Math.sign(b['v' + k]); push.hit(b, k === 'x' ? n : 0, 0, k === 'z' ? n : 0, R, ...push.BOARD); air.bend(b);
      if (v > 1) this.emit('board', { v, nx: k === 'x' ? n : 0, nz: k === 'z' ? n : 0 }); if (this.phase === 'rally') this.outBall(); return;
    }
  }
  // Height of the floor, or of the row of seats, under a spot.
  static ground(x, z) { const d = Math.max((Math.abs(z) - STANDS.z) / STANDS.run, (Math.abs(x) - STANDS.x) / STANDS.run); return d < 0 ? 0 : d < 9 ? STANDS.first + Math.floor(d) * STANDS.rise : 7; }
  // Once play has stopped the ball bounces off people instead of passing through them.
  bump() {
    const b = this.ball;
    for (const p of this.players) {
      const x = b.x - p.x, z = b.z - p.z, d = Math.hypot(x, z); if (d > 0.36 || d < 1e-4 || b.y > p.y + 1.85 || b.y < p.y - 0.1) continue;
      const nx = x / d, nz = z / d; b.x = p.x + nx * 0.36; b.z = p.z + nz * 0.36; const j = push.hit(b, nx, 0, nz, R, ...push.BODY, { mass: push.PERSON, vx: p.vx, vz: p.vz }); if (j) { air.bend(b); if (j.size > 0.3) p.knock = { t: this.now, x: j.x, y: j.y, z: j.z }; }
    }
  }
  floor(up = 0) {
    const b = this.ball, inside = Match.inCourt(b.x, b.z);
    this.emit('floor', { x: b.x, z: b.z, inside, v: Math.hypot(b.vx, b.vy, b.vz) });
    if (this.phase === 'rally') {
      const c = this.credit;
      if (inside) {
        const team = b.x < 0 ? 1 : 0;
        if (c && c.team === team) this.award(team, { ace: 'Ace', kill: 'Kill', block: 'Block', joust: 'Joust' }[c.kind], c.p, { ace: 'aces', kill: 'kills', block: 'blocks', joust: 'blocks' }[c.kind]);
        else this.award(team, 'Ball down');
      } else this.outBall();
    }
    this.plainBall(); b.y = up + R; air.bounce(b, R); air.bend(b); if (b.vy < 0.35) b.vy = 0;
  }

  // ───── one fixed step ─────
  step(dt = DT) {
    this.now += dt; const b = this.ball, el = this.now - this.phaseT, vx = b.vx, vy = b.vy, vz = b.vz;
    if (this.phase === 'serve') {
      const p = this.server, o = -side(p.team);
      if (this.toss) {
        if (this.now >= this.toss.t) this.hitServe();
        else {
          const S = this.toss, u = 1 - (S.t - this.now) / S.T; b.z = p.z; if (S.under) { b.y = 1.12 + 0.5 * G * S.T * S.T * u * (1 - u) - 0.1 * u; b.drop = 0; } else b.y = 1.25 + (S.high ? 2.05 : 1.5) * u + (0.5 * G * S.T * S.T - (S.high ? HIGH_DROP : DROP)) * u * (1 - u); if (!S.under) b.drop = (S.high ? HIGH_DROP : DROP) * u * u;
          b.x = S.run ? lerp(-o * S.run.from + o * 0.35, -o * LAUNCH + o * 0.35, u) : p.x + o * 0.35; // with a run-up the ball is thrown to where the server will be
        }
      } else {
        b.x = p.x + o * 0.34; b.y = 1.12; b.z = p.z + right(p.team) * -0.12; b.vx = b.vy = b.vz = 0;
        if (!this.cfg.human[this.serving]) { if (el > 1.7 && ((this.behindLine() && this.settled()) || el > 5)) { if (!this.readied) { this.readied = true; ai.ready(this); } if (!this.longRun || Math.abs(p.x) > RUN_FROM - 0.4 || el > 6) ai.serve(this); } }
        // Holding the key early counts too: the meter starts as soon as play is ready.
        else if (this.wantUnder && el > WHISTLE && this.behindLine()) this.releaseServe(0.6, this.input[this.serving], true); // asked for early: goes once the server is in place
        else if (this.holding[this.serving] && !this.charge && el > WHISTLE && this.behindLine()) this.charge = this.now;
        // Eight seconds after the whistle the serve is lost.
        else if (this.clock === 0) this.fault(this.serving, 'Too slow to serve', p);
        else if (this.cfg.official ? false : this.charge ? this.now - this.charge > 8 : el > 12) this.releaseServe(this.charge ? this.power() : 0.7, this.input[this.serving]);
      }
    } else if (this.phase === 'point' && el > (this.party ? PARTY_TIME : 2.3)) { this.nextRally(); }
    else if (this.phase === 'setEnd' && el > 5) {
      this.newSet();
    } else if (this.phase === 'timeout' && el > BREAK) this.startServe();
    if (this.owed != null && this.phase === 'serve' && !this.toss) this.penalty();
    if (this.phase === 'rally') { this.grips(); this.playBall(); } else this.grip = [null, null];
    if (this.joust) for (const [t, p] of this.joust.who.entries()) if (p.y <= 0 && this.now >= this.joust.t - JOUST_LEAD && this.now < this.joust.t && (this.joust.q[t] > 0) && Math.abs(p.x) < 1.5) this.jump(p, 'block');
    if (b.drop && !this.toss) b.drop = b.drop < 0.003 ? 0 : b.drop * Math.exp(-7 * dt);
    if (!b.held) {
      const px = b.x, py = b.y, pz = b.z;
      const rest = b.vy === 0 && this.phase !== 'rally' && b.y <= Match.ground(b.x, b.z) + R + 0.002; // lying on the floor: it rolls to a stop
      if (rest) { air.roll(b, R, dt); b.x += b.vx * dt; b.z += b.vz * dt; } else air.fly(b, dt);
      if (px && Math.sign(px) !== Math.sign(b.x) && b.x) { if (this.phase === 'rally') this.crossNet(px, py, pz); else if (py < NET) { const o = Math.sign(b.x); b.x = px; this.netting(o); } }
      this.hitBoards(px, pz); if (this.phase !== 'rally' && this.phase !== 'serve') this.bump();
      const up = Match.ground(b.x, b.z); if (!rest && b.y < up + R && (b.vy < 0 || up)) { if (py < up + R - 0.2) { b.x = px; b.z = pz; b.vx *= -0.3; b.vz *= -0.3; if (this.phase === 'rally') this.outBall(); } else this.floor(up); }
    }
    // Whoever touched the ball just now felt as much push as the ball did.
    for (const p of this.players) if (p.hit && p.hit.t === this.now) p.knock = { t: this.now, x: (b.vx - vx) * push.MASS, y: (b.vy - vy) * push.MASS, z: (b.vz - vz) * push.MASS };
    this.think(dt); this.move(dt);
  }
  think(dt) { ai.think(this, dt); }
  // Nobody walks through the boards, the posts or the officials. To get past the boards a player jumps over them.
  solid(p, ox, oz) {
    const X = Math.abs(p.x), Z = Math.abs(p.z); if (X < 9.9 && Z < 4.9) return; // on court, where there is nothing to walk into
    const e = this.ends ? -1 : 1, inside = within(ox, oz);
    for (const [k, o, end] of [['z', ox, WALL.x], ['x', oz, WALL.z]]) {
      const was = k === 'z' ? oz : ox, goal = k === 'z' ? p.tz : p.tx, wall = WALL[k], s = Math.sign(was) || 1, inn = Math.abs(was) < wall; if (Math.abs(o) >= end) continue;
      if (inn !== goal * s < wall && Math.abs(Math.abs(was) - wall) < 0.7 && (inside || !inn)) {
        p.vault = { k, from: was, to: s * (wall + (inn ? 0.7 : -0.7)), t: this.now, T: 0.5 }; p[k] = was; this.play(p, 'vault'); this.emit('vault', { p }); return;
      }
      if (inn) p[k] = clamp(p[k], -wall + 0.36, wall - 0.36); else p[k] = s * Math.max(wall + 0.36, p[k] * s);
    }
    p.x = clamp(p.x, -WALK.x, WALK.x); p.z = e * clamp(p.z * e, -WALK.bench, WALK.z);
    for (const [x, z, r] of SOLID) { const dx = p.x - x, dz = p.z - z * e, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { p.x = x + (dx / d) * r; p.z = z * e + (dz / d) * r; } }
  }
  playBall() {
    const P = this.plan; if (!P || this.now < P.t - DT / 2) return;
    const p = P.p, b = this.ball, human = this.cfg.human[P.team];
    let sw = p.swing;
    if (human && this.letGo[P.team]) { this.plan = null; return; }
    if (!human) sw = P.leave ? null : { q: P.q, btn: P.btn, aim: P.aim };
    else if (!sw) {
      // Allow a slightly late press, for as long as the ball is still off the floor.
      if (this.now < P.t + (P.last ? 0.07 : 0.1) && b.y > 0.3) return;
      if (P.last && !P.out) sw = { q: 0.32, btn: 'hit' }; // standing at the ball, a forgotten press still keeps it up, badly
    }
    let extra = 0;
    const d = Math.hypot(P.spot.x - p.x, P.spot.z - p.z), hot = P.kind === 'pass' ? clamp((Math.hypot(b.vx, b.vy) - 10) / 8, 0, 1) : 0, reach = REACH[P.kind] - 0.4 * hot, over = within(p.x, p.z) !== within(P.spot.x, P.spot.z); // boards in between: no diving through them
    const far = reach + 0.95 - 0.65 * hot;
    if (sw && !over && P.kind !== 'attack' && P.y < 1.5 && d >= reach && d < far + 1.7 && this.take(P.team, 'dive', p)) { extra = 1.7; sw = { ...sw, q: Math.max(sw.q, 0.9) }; }
    if (sw && d < reach) this.contact(p, P, sw, P.y < 0.3);
    else if (sw && !over && P.kind !== 'attack' && P.y < 1.5 && d < Math.min(far + extra, reach + 0.15 + 5 * (this.now - (p.onIt ?? 0)))) { // nobody can dive further than the time they had allows
      this.contact(p, P, sw, true); if (p.anim === 'dive') { const near = extra ? 0.8 : 0.6, v = Math.sqrt(2 * SLIDE * near * d) / (d || 1); p.vx = (P.spot.x - p.x) * v; p.vz = (P.spot.z - p.z) * v; } } // the dive carries on and slides to a stop
    else { p.swing = null; p.jumpAt = 0; this.replan(P.level + 1); }
  }
  move(dt) {
    for (const p of this.players) {
      const w = this.who(p), v = Math.hypot(p.vx, p.vz); if (this.cfg.official && this.phase === 'rally') this.fresh[w] = Math.max(20, this.fresh[w] - v * 0.04 * dt);
      this.fit[w] = clamp(this.fit[w] + (this.phase === 'rally' ? -v * 0.5 : 2) * dt, 0, this.fresh[w]);
      if (p.vault) { // over the boards, legs tucked
        const j = p.vault, u = Math.min(1, (this.now - j.t) / j.T); p[j.k] = lerp(j.from, j.to, u); p.y = 0.86 * Math.sin(Math.PI * u); const o = j.k === 'z' ? 'x' : 'z'; p[o] += p['v' + o] * dt;
        if (u === 1) { p.vault = null; p.y = 0; this.land(p, 4.5); } continue;
      }
      if (p.jumpAt && this.now >= p.jumpAt) { p.jumpAt = 0; this.jump(p, p.swing && p.swing.btn === 'tip' ? 'tip' : 'spike'); const P = this.plan, t = P && P.p === p ? P.t - this.now : 0; if (t > 0.1) { const x = (P.spot.x - p.x) / t, z = (P.spot.z - p.z) / t, k = Math.min(1, 3 / (Math.hypot(x, z) || 1)); p.vx = x * k; p.vz = z * k; } } // aimed at the ball: once in the air nobody can steer
      if (this.toss?.run && p === this.server && p.y <= 0) { // the run-up: slow, then quick, taking off behind the line
        const S = this.toss, T = S.T - JUMP_LEAD, u = clamp(1 - (S.t - JUMP_LEAD - this.now) / T, 0, 1), x = side(p.team) * lerp(S.run.from, S.foot ? HX - 0.25 : TAKE_OFF, u ** 1.5); p.vx = (x - p.x) / dt; p.vz = 0; p.x = x; continue;
      }
      if (p.y > 0) { p.y += p.vy * dt - 0.5 * G * dt * dt; p.vy -= G * dt; if (p.y <= 0) { this.land(p, -p.vy); p.y = 0; p.vy = 0; } p.x += p.vx * dt; p.z += p.vz * dt; if (p.x * side(p.team) < 0.45) p.x = side(p.team) * 0.45; continue; }
      const down = p.anim === 'dive' && this.now - p.animT < 0.8;
      let dx = p.tx - p.x, dz = p.tz - p.z; const d = Math.hypot(dx, dz), slow = this.phase === 'rally' || !within(p.x, p.z) || this.phase === 'serve' ? 1 : this.party ? 0.8 : 0.55;
      const free = this.phase === 'rally' && this.cfg.human[p.team] && !this.cfg.assist && this.plan?.p === p ? 1.12 : 1; // a little quicker when you do the running
      const want = down || this.now < p.reactAt ? 0 : Math.min((p.fast ? 6.2 : 5) * free * slow * this.drag(p) * (this.now < this.rush[p.team] ? 1.4 : 1), d * 7, Math.sqrt(1.5 * GRIP * d), this.plan?.p === p && this.plan.kind === 'attack' && this.plan.t - this.now < JUMP_LEAD + 0.16 ? 3 : 99); // slows down in time to stop on the spot
      if (d > 1e-4) { dx /= d; dz /= d; }
      // Shoes can only push so hard against the floor, so speeding up, stopping and turning all take time.
      const ax = dx * want - p.vx, az = dz * want - p.vz, a = Math.hypot(ax, az), most = (down ? SLIDE : GRIP) * dt, k = a > 0 ? Math.min(1, down ? 1 : dt * 8, most / a) : 0;
      p.vx += ax * k; p.vz += az * k; const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; this.solid(p, ox, oz);
      if (p.x * side(p.team) < 0.45) p.x = side(p.team) * 0.45;
    }
  }
}
const g0 = (m, s) => m.gauss() * s;
