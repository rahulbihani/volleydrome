// The commentary box and the head coaches: what they say, and when. Words only, so it can be tested from Node.
// How it is spoken and shown is in js/voice.js and js/ui.js.
import { BOOK } from './tips.js';
import { called } from './data.js';
import { right } from './sim.js';
import { callFor } from './terms.js';

const NUM = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five'];
const say = (n) => NUM[n] ?? String(n);

// ───── commentary ─────
const LINES = {
  ace: ['Ace! {p} with a brilliant serve.', 'Nobody gets near it! An ace for {p}.', 'Straight down! {p} serves an ace.'],
  kill: ['{p} puts it away!', 'What a hit from {p}!', 'Hammered down by {p}.', '{p} finds the floor.', 'No answer to that one from {p}.', '{p} with the kill. {T} on top at the net.'],
  line: ['{p} goes down the line!', 'A perfect line shot from {p}.'], alley: ['{p} finds the power alley!', 'Right across the court from {p}. No chance.'],
  quick: ['Too quick for the block! {p} finishes it.', 'A lovely quick set, and {p} does the rest.'], pipe: ['From the back row! {p}!', '{p} attacks from behind the line, and it counts.'],
  offspeed: ['All touch from {p}. The off-speed hit works.', '{p} takes the pace off and fools everyone.'], free: ['Only a free ball, and it drops! Point to {T}.'],
  roof: ['Roofed! {p} sends it straight back down.', 'What a roof from {p}!'], joust: ['{p} wins the joust!', 'A joust at the net, and {p} is stronger.'],
  service: ['A service error from {L}. Point to {T}.', 'The serve is out. {L} give that one away.'], foot: ['Foot fault! The server stepped on the line.'], attack: ['An attack error from {L}. Point to {T}.', '{L} go for too much, and it is out.', 'That is an attack error. {T} will take it.'],
  split: ['Husband and wife! They both left it, and it is an ace for {p}.', 'Right between the two receivers. Ace, {p}!'], shank: ['A reception error, and {p} has an ace.', '{p} is too strong for the passer. Ace!'],
  assist: ['Lovely set from {s}.', '{s} with the assist.'], side: ['Side out, {T}.', '{T} get the side out they needed.'],
  pancake: ['A pancake! {p} got a hand under it!', 'Flat on the floor, and {p} keeps it alive!'], freeball: ['Free ball!', 'Free ball for {T}. A chance here.'], six: ['Ouch! A six pack. Straight off the blocker.', 'Right in the face! That is a six pack.'], scramble: ['They both go up for it!'],
  yellow: ['A yellow card for {T}. That is a warning for delay.'], red: ['A red card for {T}! That costs them a point.'],
  hands: ['A wipe! {p} uses the block. Point to {T}.', 'Off the block and out. Clever from {p}.', '{p} uses the hands. Point to {T}.'],
  tip: ['A dink from {p}, and it drops!', 'Oh, that is cheeky! {p} drops it in.', 'A soft touch from {p}, and nobody there.'],
  block: ['Blocked! {p} shuts the door.', 'What a block from {p}!', 'Stuffed! {p} reads it perfectly.', 'A stuff block from {p}!'],
  out: ['That one is out. Point to {T}.', 'Just too long, and {T} take the point.', 'It drifts out. {L} will be annoyed with that.'],
  net: ['Into the net from {L}. A free point.', 'The serve hits the net. {T} will take that.'],
  down: ['It drops! Nobody could keep it up. Point to {T}.', '{L} cannot control it. Point to {T}.', 'Too much for the {L} defence.'],
  slow: ['Too slow to serve! The point goes to {T}.'],
  fault: ['The whistle goes. A fault by {L}.', 'The referee has seen something. Point to {T}.'],
  long: ['What a rally! {n} touches in that one.', 'Incredible defence from both teams there. {n} touches.'],
  run: ['That is {n} in a row for {T}.', '{T} are flying. {n} straight points.'],
  setPoint: ['Set point, {T}.'], matchPoint: ['Match point, {T}! This could be it.'],
  level: ['We are level at {a} all.', '{a} all. Nothing between them.'], lead: ['{T} lead, {a} {b}.', 'It is {a} {b} to {T}.'],
  timeout: ['Time-out, {T}. They need to regroup.', '{T} call a time-out. {c} wants a word.'],
  sub: ['A change for {T}. {p} comes on.', 'Fresh legs for {T}: here is {p}.'], back: ['{p} returns to the court for {T}.'],
  set: ['{T} take the set, {a} {b}!', 'And that is the set! {a} {b} to {T}.'], match: ['It is all over! {T} win the match!', '{T} have done it! What a performance.'],
  serve: ['{p} to serve.', '{p} goes back to serve for {T}.'], dig: ['Great dig!', 'Kept alive!', 'Brilliant save from {p}!'], swing: ['{p}!', 'Here is {p}!'], touch: ['Touched by the block!', 'Off the block, and still alive.', 'The block slows it down.', 'A hand on it at the net!'],
  welcome: ['Welcome to the {v}. It is {A} against {B}.', 'Good evening from the {v}, where {A} take on {B}.'], round: ['Welcome to the {v} for the {r}. {A} against {B}.'], team: ['Here is the team for {T}, coached by {c}.', 'The starting six for {T}. {c} is the head coach.'],
};
export class Booth {
  // rand is its own, never the match's, so talking cannot change a match.
  constructor(kits, rand = Math.random) { this.kits = kits; this.rand = rand; this.last = {}; this.tipped = false; this.quiet = 0; }
  // A line of this kind, never the same one twice running.
  line(kind, v = {}) {
    const all = LINES[kind]; let i = Math.floor(this.rand() * all.length); if (all.length > 1 && i === this.last[kind]) i = (i + 1) % all.length; this.last[kind] = i;
    return all[i].replace(/\{(\w)\}/g, (_, k) => v[k] ?? '').replace(/^./, (c) => c.toUpperCase());
  }
  // What to say about something that just happened: { text, pri } or null. A higher pri may talk over a lower one.
  on(e, m) {
    const K = this.kits, name = (p) => called(K, p), T = K[e.team]?.name, L = K[1 - e.team]?.name;
    if (e.type === 'tip') { this.tipped = e.p; return null; }
    if (e.type === 'spike') { this.tipped = false; return this.rand() < 0.4 ? { text: this.line('swing', { p: name(e.p) }), pri: 0 } : null; }
    if (e.type === 'pass' && e.pancake) return { text: this.line('pancake', { p: name(e.p) }), pri: 1 };
    if (e.type === 'over') return m.phase === 'rally' && this.rand() < 0.4 ? { text: this.line('freeball', { T: K[1 - e.p.team].name }), pri: 0 } : null;
    if (e.type === 'smash') return { text: this.line('six'), pri: 1 };
    if (e.type === 'joustOn') return this.rand() < 0.5 ? { text: this.line('scramble'), pri: 0 } : null;
    if (e.type === 'card') return { text: this.line(e.red ? 'red' : 'yellow', { T }), pri: 3 };
    if (e.type === 'pass') return e.speed > 14 && e.q > 0.5 && this.rand() < 0.5 ? { text: this.line('dig', { p: name(e.p) }), pri: 0 } : null;
    if (e.type === 'block') return e.stuff || this.rand() < 0.5 ? null : { text: this.line('touch'), pri: 0 };
    if (e.type === 'ready') { this.tipped = false; return m.score[0] + m.score[1] && this.rand() < 0.22 ? { text: this.line('serve', { p: name(m.server), T: K[m.serving].name }), pri: 0 } : null; }
    if (e.type === 'timeout') return { text: this.line('timeout', { T, c: K[e.team].coach }), pri: 2 };
    if (e.type === 'sub') return { text: this.line(e.p.sub ? 'sub' : 'back', { T, p: name(e.p) }), pri: 1 };
    if (e.type === 'setEnd') return { text: this.line('set', { T, a: say(Math.max(...e.score)), b: say(Math.min(...e.score)) }), pri: 3 };
    if (e.type === 'matchEnd') return { text: this.line('match', { T }), pri: 3 };
    if (e.type !== 'point') return null;
    const r = e.reason, p = e.p && e.kind ? name(e.p) : '', kind = r === 'Ace' ? 'ace' : r === 'Block' ? 'block' : r === 'Off the hands' ? 'hands' : r === 'Kill' ? (this.tipped === e.p ? 'tip' : 'kill') : r === 'Out' ? 'out' : r === 'Serve into the net' ? 'net' : r === 'Ball down' ? 'down' : r === 'Too slow to serve' ? 'slow' : 'fault';
    // The more exact word for it, where there is one.
    const [term] = callFor(e), exact = r === 'Red card' ? null : r === 'Foot fault' ? 'foot' : kind === 'ace' ? (e.split ? 'split' : e.touched ? 'shank' : null) : r === 'Serve into the net' || r === 'Too slow to serve' ? null : { Roof: 'roof', 'Joust won': 'joust', Wipe: 'hands', Dink: 'tip', 'Off-speed hit': 'offspeed', 'Free ball drops': 'free', 'Line shot': 'line', 'Power alley': 'alley', 'Quick attack': 'quick', 'Back row attack': 'pipe', 'Service error': 'service', 'Attack error': 'attack' }[term];
    if (r === 'Red card') return null;
    let text = this.line(exact || kind, { p, T, L }); if (e.by && this.rand() < 0.3) text += ' ' + this.line('assist', { s: name(e.by) }); if (m.setOver) return { text, pri: 1 };
    // Then at most one thing about the state of the match, and not after every point.
    const [a, b] = [m.score[e.team], m.score[1 - e.team]], hot = [e.team, 1 - e.team].map((t) => [t, m.pointFor(t)]).find((x) => x[1]); this.quiet++;
    const more = hot ? this.line(hot[1] === 'match' ? 'matchPoint' : 'setPoint', { T: K[hot[0]].name }) : e.rally > 11 ? this.line('long', { n: say(e.rally) }) : m.run[e.team] >= 4 ? this.line('run', { n: say(m.run[e.team]), T }) : e.sideOut && m.run[e.team] === 1 && this.rand() < 0.25 ? this.line('side', { T }) : this.quiet > 2 ? (a === b ? this.line('level', { a: say(a) }) : a > b ? this.line('lead', { T, a: say(a), b: say(b) }) : null) : null;
    if (more) { this.quiet = 0; text += ' ' + more; } return { text, pri: 2 };
  }
  intro(step, o) { const [A, B] = this.kits; return step === 0 ? this.line(o.round ? 'round' : 'welcome', { v: o.venue, r: o.round?.toLowerCase(), A: A.name, B: B.name }) : this.line('team', { T: this.kits[step - 1].name, c: this.kits[step - 1].coach }); }
}

// ───── the head coach ─────
// Watches one team and says the most useful thing it can, in words that fit the controls in use.
const KINDS = { slow: 'Serving', net: 'Serving', long: 'Serving', stuffed: 'Attack', tips: 'Defence', deep: 'Tactics', early: 'Timing', late: 'Timing', same: 'Attack', aces: 'Passing', time: 'Team', energy: 'Skills', close: 'Mindset', save: 'Mindset', ahead: 'Mindset', kills: 'Attack' };
const AGO = 9; // points before the same advice may come again
// How the controls are named in a tip: keys on a keyboard, buttons on a phone.
const wording = (o) => { const k = o.keys || {}, cap = (s) => s[0].toUpperCase() + s.slice(1); return { do: (b, name) => cap(o.touch ? `tap ${name}` : `press ${k[b]}`), hold: (b, name) => cap(o.touch ? `hold ${name}` : `hold ${k[b]}`), pick: (i) => cap(o.touch ? `tap ${['Left', 'Middle', 'Right', 'Back row'][i]}` : `press ${k['to' + i]}`), hitters: () => (o.touch ? 'tap Left, Middle, Right or Back row' : [0, 1, 2, 3].map((i) => k['to' + i]).join(', ')) }; };
export class Coach {
  constructor(team, rand = Math.random) { this.t = team; this.rand = rand; this.given = {}; this.told = new Set(); this.kills = {}; this.n = 0; this.since = 0; this.reset(); }
  reset() { this.c = { long: 0, net: 0, tips: 0, left: 0, middle: 0, right: 0, stuffed: 0, early: 0, late: 0, same: 0, aces: 0, slow: 0, kills: 0 }; this.way = null; this.tip = false; }
  on(e, m) {
    const c = this.c, t = this.t;
    if (e.type === 'timing' && e.team === t) { if (e.label === 'Early') c.early++; else if (e.label === 'Late') c.late++; }
    else if (e.type === 'tip') this.tip = e.p.team !== t;
    else if (e.type === 'spike') { this.tip = false; if (e.p.team === t) { const z = Math.sign(Math.round(m.input[t].z)); c.same = z === this.way ? c.same + 1 : 1; this.way = z; } }
    else if (e.type === 'serve') this.server = e.p;
    else if (e.type === 'block' && e.stuff && e.p.team !== t) c.stuffed++;
    else if (e.type === 'floor' && e.inside && m.phase !== 'point') this.spot = e;
    else if (e.type === 'point') {
      this.n++; this.since++; if (e.kind === 'kills' && e.p) { const at = m.who(e.p); this.kills[at] = (this.kills[at] || 0) + 1; this.names = { ...this.names, [at]: e.p }; }
      if (e.team !== t) {
        if (e.reason === 'Serve into the net') c.net++; else if (e.reason === 'Out' && e.rally === 0) c.long++; else if (e.reason === 'Too slow to serve') c.slow++; else if (e.reason === 'Ace') c.aces++;
        else if (e.reason === 'Kill') { if (this.tip) c.tips++; else { const z = (m.ball.z * right(t)); c[z < -1.5 ? 'left' : z > 1.5 ? 'right' : 'middle']++; } }
      } else if (e.kind === 'kills') c.kills++;
    }
  }
  // Every piece of advice that fits just now, most useful first. o: { touch, keys: { hit, jump, tip, leave, time }, skills }
  ideas(m, o = {}) {
    const c = this.c, t = this.t, k = o.keys || {}, l = [], add = (id, w, text, extra) => l.push({ id, w, text, kind: KINDS[id] || (id.startsWith('zone') ? 'Defence' : 'Team'), ...extra }), press = (b, name) => (o.touch ? `tap ${name}` : `press ${k[b]}`);
    const tired = m.cfg.official ? m.team(t).filter((p) => !p.sub && m.canSub(p.id) && m.fresh[m.who(p)] < 45).sort((a, b) => m.fresh[m.who(a)] - m.fresh[m.who(b)])[0] : null;
    if (tired) add('sub' + tired.id, 9, `${called(o.kits, tired)} is worn out. Bring on ${o.kits[t].bench[tired.idx]}.`, { sub: tired.id });
    if (c.slow) add('slow', 8, 'Do not wait too long. You have eight seconds to serve.');
    if (c.net > 1) add('net', 7, 'Too many serves in the net. Hold it a little longer, up to the yellow band.');
    if (c.long > 1) add('long', 7, 'Our serves are flying long. Let go earlier, inside the yellow band.');
    if (c.stuffed > 1) add('stuffed', 7.5, `Their block is waiting for you. Tip over it: ${press('tip', 'Tip')} instead of Spike.`);
    const up = m.defence?.[t] === 'up';
    if (c.tips > 1) add('tips', 6, up || !m.cfg.official ? 'They keep dinking short. Be ready low behind the block.' : 'They keep dinking short. Pause, open Team tactics and switch to middle-up.');
    if (up && c.middle > 2) add('deep', 7, 'They are hitting the gap behind our middle player. Pause, open Team tactics and go back to middle-back.');
    const zone = ['left', 'middle', 'right'].sort((a, b) => c[b] - c[a])[0]; if (c[zone] > 2) add('zone' + zone, 6, `They keep finding the floor on our ${zone === 'middle' ? 'middle' : zone + ' side'}. Slide the block that way.`);
    if (c.early > 3 && c.early > c.late * 1.5) add('early', 6.5, 'You are rushing it. Wait until the white ring touches the coloured one.');
    if (c.late > 3 && c.late > c.early * 1.5) add('late', 6.5, 'A touch late. Start as the rings meet, not after.');
    if (c.same > 3) add('same', 5, 'They can read your spikes. Aim at the other side this time.');
    if (c.aces > 1) add('aces', 5.5, 'Watch the serve all the way in. The ring shows you where it lands.');
    if (m.run[1 - t] >= 4 && m.timeouts[t] && m.cfg.official) add('time', 8, `They have the momentum. ${o.touch ? 'Tap Time-out' : `Press ${k.time}`} between rallies and break it up.`);
    if (o.skills && m.energy[t] > 80) add('energy', 4, `Your energy bar is nearly full. ${o.touch ? 'Tap a skill card' : 'Use a skill'} before the next big ball.`);
    if (m.pointFor(t)) add('close', 3, 'One more. Play it safe on the serve and trust the block.'); else if (m.pointFor(1 - t)) add('save', 3.5, 'Stay calm. One ball at a time, first pass high.');
    if (m.score[t] - m.score[1 - t] > 5) add('ahead', 2, 'Good lead. Keep the serve in and make them play.'); if (c.kills > 4) add('kills', 2, 'The attack is working. Keep changing where you set it.');
    // Who is scoring, on both sides.
    if (o.kits) for (const mine of [true, false]) { const [at, n] = Object.entries(this.kills).filter(([w]) => (m.team(t).some((p) => m.who(p) === +w)) === mine && m.players.some((p) => m.who(p) === +w)).sort((a, b) => b[1] - a[1])[0] || []; if (n > 2) { const p = m.players.find((q) => m.who(q) === +at); add((mine ? 'star' : 'danger') + at, mine ? 2.5 : 4.5, mine ? `${called(o.kits, p)} has ${n} kills. Keep feeding that arm, but show them something else now and then.` : `Watch ${called(o.kits, p)}. That is ${n} kills already. Get the block in front early.`, { kind: mine ? 'Attack' : 'Scouting' }); } }
    // Then a tip from the book: any that has not been told yet.
    const say = wording(o), about = { ...o, team: t }; let fits = BOOK.filter(([, , , when]) => !when || when(m, about)); if (fits.every(([id]) => this.told.has(id))) for (const [id] of fits) this.told.delete(id);
    for (const [id, kind, text] of fits) if (!this.told.has(id)) add(id, 1 + this.rand() * 0.9, text(say), { kind, book: true });
    return l.filter((i) => !(i.id in this.given) || this.n - this.given[i.id] >= AGO).sort((a, b) => b.w - a.w);
  }
  // At a break in play there is always advice. Between rallies only now and then: sooner when it matters.
  advise(m, o = {}) {
    const best = this.ideas(m, o)[0]; if (!best) return null;
    if (!o.break && !(this.since >= 3 || (best.w >= 7 && this.since >= 2))) return null; if (best.book) this.told.add(best.id);
    this.given[best.id] = this.n; this.since = 0; for (const k of { net: ['net'], long: ['long'], stuffed: ['stuffed'], tips: ['tips'], early: ['early', 'late'], late: ['early', 'late'], same: ['same'], aces: ['aces'], slow: ['slow'] }[best.id] || (best.id.startsWith('zone') ? ['left', 'middle', 'right'] : [])) this.c[k] = 0;
    return best;
  }
}
