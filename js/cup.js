// Knockout cups, experience and records. No graphics and no storage in here, so it can be tested from Node.
import { TEAMS } from './data.js';
export const CUPS = [
  { name: 'Harbour Cup', note: 'A gentle start', levels: [0, 0, 1] },
  { name: 'National Shield', note: 'Tougher every round', levels: [0, 1, 2] },
  { name: 'Grand Trophy', note: 'The best sides in the hall', levels: [1, 2, 2] },
  // Always the same eight, from Asia and Australia. Open from the start.
  { name: 'Eastern Championship', note: 'India, Japan, Iran and five more', levels: [0, 1, 2], only: ['IND', 'JPN', 'KOR', 'CHN', 'IRI', 'TPE', 'THA', 'AUS'], open: true },
];
export const ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];

const shuffle = (l, rand) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const pairs = (teams) => teams.reduce((l, t, i) => (i % 2 ? l : [...l, { a: t, b: teams[i + 1], score: null }]), []);
const winner = (g) => (g.score[0] > g.score[1] ? g.a : g.b);

// A cup is plain data, so it can be saved half way: rounds[n] lists that round's matches.
// Eight of the teams take part: the player's and seven drawn at random.
export const newCup = (cup, team, teams = 8, rand = Math.random) => {
  const only = CUPS[cup].only, others = shuffle([...Array(teams).keys()].filter((t) => t !== team && (!only || only.includes(TEAMS[t].code))), rand).slice(0, 7);
  return { cup, team, rounds: [pairs(shuffle([team, ...others], rand))], end: null };
};
export function nextMatch(c) {
  if (c.end) return null;
  const round = c.rounds.length - 1, g = c.rounds[round].find((m) => m.a === c.team || m.b === c.team);
  return { round, opp: g.a === c.team ? g.b : g.a, level: CUPS[c.cup].levels[round] };
}
// Enter the player's score in sets. The other matches of the round are decided by chance.
export function record(c, mine, theirs, rand = Math.random) {
  const settle = (g) => { const lose = Math.floor(rand() * 3); g.score = rand() < 0.5 ? [3, lose] : [lose, 3]; };
  for (const g of c.rounds.at(-1)) if (g.a === c.team) g.score = [mine, theirs]; else if (g.b === c.team) g.score = [theirs, mine]; else settle(g);
  const out = mine < theirs;
  while (c.rounds.at(-1).length > 1) { c.rounds.push(pairs(c.rounds.at(-1).map(winner))); if (!out) return c; c.rounds.at(-1).forEach(settle); }
  c.champion = winner(c.rounds.at(-1)[0]); c.end = out ? 'out' : 'won'; return c;
}
const isLive = (l) => l == null || (Array.isArray(l.setsWon) && l.setsWon.length === 2 && l.setsWon.every((n) => n >= 0 && n < 3) && Array.isArray(l.history) && l.history.length === l.setsWon[0] + l.setsWon[1] && Array.isArray(l.stats) && l.stats.length === 2 && (!l.squad || (l.squad.on?.length === 12 && ['fit', 'fresh', 'offFit', 'offFresh'].every((k) => l.squad[k]?.length === 14 && l.squad[k].every(Number.isFinite)))));
export const isCup = (c) => !!c && isLive(c.live) && CUPS[c.cup] !== undefined && c.team >= 0 && c.team < TEAMS.length && Array.isArray(c.rounds) && c.rounds.length > 0 && c.rounds.length < 4 && c.rounds.every((r) => Array.isArray(r) && r.every((g) => g.a >= 0 && g.a < TEAMS.length && g.b >= 0 && g.b < TEAMS.length));

// ───── experience, rewards and records ─────
// Every level from 2 to 10 unlocks one ball or one court.
export const BALLS = [
  { name: 'Classic', level: 1, colors: ['#fdb515', '#2736c9', '#2736c9'] }, { name: 'Ocean', level: 2, colors: ['#f3f6fa', '#1c7fd6', '#123a7a'] }, { name: 'Meadow', level: 4, colors: ['#fbf7e6', '#2f9a3a', '#e08a1c'] },
  { name: 'Midnight', level: 6, colors: ['#f0b429', '#23262d', '#3c414c'] }, { name: 'Berry', level: 8, colors: ['#fdeef3', '#c8245e', '#6a1b4d'] }, { name: 'Champion', level: 10, colors: ['#fff6d6', '#c9960f', '#8f6a10'] },
];
// colors: free zone, back court, front court. band: the border round the court
export const COURTS = [
  { name: 'Stadium floor', level: 1, colors: ['#dccba6', '#e3b67c', '#cc8f50'], band: '#1f4fa0' }, { name: 'Clay', level: 3, colors: ['#6b2d3c', '#dfa055', '#cc8b41'], band: '#8f3f4f' }, { name: 'Forest', level: 5, colors: ['#1f4a33', '#c9955c', '#b57f47'], band: '#2f6b4a' },
  { name: 'Night', level: 7, colors: ['#1a2240', '#4a6fa5', '#3c5d8e'], band: '#27345f' }, { name: 'Royal', level: 9, colors: ['#33204f', '#8a6bb8', '#7757a5'], band: '#4b3172' },
  { name: 'Arena', level: 1, colors: ['#5fa3cf', '#e2853f', '#cd6c2b'], band: '#2a6ba6' },
];
export const REWARDS = [...BALLS.map((b, i) => ({ ...b, kind: 'ball', i })), ...COURTS.map((c, i) => ({ ...c, kind: 'court', i }))].filter((r) => r.level > 1).sort((a, b) => a.level - b.level);

export const TIERS = [['Easy', 40], ['Medium', 80], ['Hard', 150]];
const most = (me) => Math.max(...Object.values(me.drills));
export const GOALS = [
  { id: 'win', tier: 0, name: 'Win a match', need: 1, have: (me) => me.wins },
  { id: 'kills', tier: 0, name: 'Score 10 kills', need: 10, have: (me) => me.kills },
  { id: 'ace', tier: 0, name: 'Serve an ace', need: 1, have: (me) => me.aces },
  { id: 'drill', tier: 0, name: 'Score 15 in any drill', need: 15, have: most },
  { id: 'perfect', tier: 1, name: 'Hit 50 balls with perfect timing', need: 50, have: (me) => me.perfect },
  { id: 'blocks', tier: 1, name: 'Win 10 points by blocking', need: 10, have: (me) => me.blocks },
  { id: 'club', tier: 1, name: 'Beat a Club team', need: 1, have: (me) => me.beat[1] },
  { id: 'harbour', tier: 1, name: 'Win the Harbour Cup', need: 1, have: (me) => me.cups[0] },
  { id: 'pro', tier: 2, name: 'Beat a Pro team', need: 1, have: (me) => me.beat[2] },
  { id: 'runaway', tier: 2, name: 'Win a set by 13 points or more', need: 1, have: (me) => me.runaway },
  { id: 'drills', tier: 2, name: 'Score 27 in all three drills', need: 3, have: (me) => Object.values(me.drills).filter((n) => n >= 27).length },
  { id: 'grand', tier: 2, name: 'Win the Grand Trophy', need: 1, have: (me) => me.cups[2] },
];
export const fresh = () => ({ xp: 0, played: 0, wins: 0, spike: 0, rally: 0, kills: 0, aces: 0, blocks: 0, perfect: 0, runaway: 0, beat: [0, 0, 0], cups: [0, 0, 0, 0], drills: { serve: 0, spike: 0, dig: 0 }, goals: [], recent: [], ball: 0, court: 0 });
// Fill in anything missing or damaged in saved records.
export function repair(old) {
  const me = fresh(), num = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d); if (!old || typeof old !== 'object') return me;
  for (const k in me) if (typeof me[k] === 'number') me[k] = num(old[k], 0);
  for (const k of ['beat', 'cups']) me[k] = me[k].map((d, i) => num(old[k]?.[i], d)); for (const k in me.drills) me.drills[k] = num(old.drills?.[k], 0);
  if (Array.isArray(old.goals)) me.goals = GOALS.map((g) => g.id).filter((id) => old.goals.includes(id));
  if (Array.isArray(old.recent)) me.recent = old.recent.filter((r) => r && [r.opp, r.lvl, r.a, r.b].every(Number.isInteger) && r.opp >= 0 && r.opp < TEAMS.length && r.lvl >= 0 && r.lvl < 3).slice(0, 5).map(({ opp, lvl, a, b, sets, cup }) => ({ opp, lvl, a, b, sets: !!sets, cup: !!cup }));
  const n = level(me.xp).n; if (!(BALLS[me.ball]?.level <= n)) me.ball = 0; if (!(COURTS[me.court]?.level <= n)) me.court = 0; return me;
}
// Pay out goals that have just been met. Each pays once.
export function claim(me) { const done = GOALS.filter((g) => !me.goals.includes(g.id) && g.have(me) >= g.need); for (const g of done) { me.goals.push(g.id); me.xp += TIERS[g.tier][1]; } return done; }
// Add a finished match to the records.
export function logMatch(me, m, lvl, opp, inCup) {
  const s = m.stats[0], won = m.setsWon[0] > m.setsWon[1], sets = m.cfg.sets > 1, [a, b] = sets ? m.setsWon : m.history[0];
  me.played++; if (won) { me.wins++; me.beat[lvl]++; } me.rally = Math.max(me.rally, m.longest);
  for (const k of ['kills', 'aces', 'blocks', 'perfect']) me[k] += s[k];
  me.runaway += m.history.filter((h) => h[0] - h[1] >= 13).length;
  me.recent = [{ opp, lvl, a, b, sets, cup: !!inCup }, ...me.recent].slice(0, 5);
}
// Each level takes a little more than the last.
export function level(xp) { let n = 1, need = 150; while (xp >= need) { xp -= need; n++; need = 150 + (n - 1) * 60; } return { n, have: xp, need }; }
export function earned(m, lvl, inCup) {
  const s = m.stats[0], points = m.history.reduce((n, h) => n + h[0], 0), won = m.setsWon[0] > m.setsWon[1];
  return Math.round((30 + (won ? 50 : 0) + points * 2 + s.kills * 3 + s.blocks * 5 + s.aces * 5) * [1, 1.3, 1.6][lvl] * (inCup ? 1.5 : 1));
}
export const earnedDrill = (total) => 10 + total;
export const cupOpen = (me, i) => !!CUPS[i].open || i === 0 || me.cups[i - 1] > 0;
