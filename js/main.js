// Boot, screens, the running match and everything that ties them together.
import * as ui from './ui.js';
import * as audio from './audio.js';
import { listen, direction, clearKeys, pads, loadKeys, rebind, label, ACTIONS, DEFAULTS } from './input.js';
import * as touch from './touch.js';
import { SKILLS, MOMENTS, skill } from './skills.js';
import { TIPS, TEAMS, pair, called, ROLES, NUMBERS, RESERVES, LEVELS, LENGTHS, CAMERAS } from './data.js';
import { Match, DT } from './sim.js';
import { CUPS, ROUNDS, BALLS, COURTS, REWARDS, GOALS, TIERS, newCup, nextMatch, record, isCup, repair, fresh, claim, logMatch, level, earned, earnedDrill, cupOpen } from './cup.js';
import { Drill, DRILLS, BEST } from './drills.js';
import { Recorder } from './replay.js';
import { Booth, Coach } from './booth.js';
import * as voice from './voice.js';
import { callFor, OFFENCES, DEFENCES, GLOSSARY } from './terms.js';
import { VENUES } from './venues.js';

let A; // the 3D side, loaded once the engine has arrived
const SPEEDS = [['Relaxed', 0.72], ['Normal', 0.86], ['Fast', 1]];
const GRADES = { tv: 'Broadcast', vivid: 'Vivid', film: 'Film', off: 'Off' };
const saved = { team: 0, opp: 1, length: 0, level: 0, assist: true, speed: 0, graphics: 'high', blur: true, grade: 'tv', graded: 2, guide: true, sound: true, taught: false, me: null, cup: null, drillLevel: 0, skills: true, tags: true, talk: 2, coach: true, intro: true, rules: 0, cam: { id: 'tv' }, tall: 'end', keys: null, women: false, runup: true, venue: 0, look: 0, offence: [0, 0], defence: [0, 0] };
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
if (phone) saved.graphics = 'low'; // the usual level on a phone, until one is chosen
try { const old = JSON.parse(localStorage.getItem('rally-point') || '{}'); if (old.low) old.graphics ??= 'low'; delete old.low; delete old.music; if (old.graded !== 2 && old.grade === 'vivid') delete old.grade; old.graded = 2; /* Vivid was the default for a while */ Object.assign(saved, old); if (!['low', 'high', 'ultra'].includes(saved.graphics)) saved.graphics = 'high'; if (!GRADES[saved.grade]) saved.grade = 'vivid'; } catch { /* storage blocked: play without saving */ }
if (saved.rules !== 1) { saved.rules = 1; saved.length = 0; } // matches follow the official rules now, so everyone starts on the official length
for (const [k, n] of [['offence', OFFENCES.length], ['defence', DEFENCES.length]]) saved[k] = [0, 1].map((t) => (Number.isInteger(saved[k]?.[t]) && saved[k][t] >= 0 && saved[k][t] < n ? saved[k][t] : 0));
if (!(saved.venue >= 0 && saved.venue < VENUES.length)) saved.venue = 0;
saved.me = repair(saved.me); if (saved.look !== 1) { saved.look = 1; saved.me.ball = saved.me.court = 0; } // the new ball and the stadium's own floor are shown once to everyone
if (!isCup(saved.cup)) saved.cup = null; const me = saved.me; saved.keys = loadKeys(saved.keys); if (!CAMERAS.some((c) => c.id === saved.cam?.id)) saved.cam = { id: 'tv' }; if (!CAMERAS.some((c) => c.id === saved.tall)) saved.tall = 'end'; claim(me); // older saves are paid for goals already met
// Both kits, with men or women in them. A few Polish surnames change with the wearer.
const teams = (a, b) => { const l = pair(a, b); if (saved.women) for (const k of l) { k.female = true; for (const n of ['names', 'bench']) k[n] = k[n].map((x) => x.replace(/ski$/, 'ska')); } return l; };
const save = () => { try { localStorage.setItem('rally-point', JSON.stringify(saved)); } catch { /* as above */ } };
const wrap = (v, n) => ((v % n) + n) % n;

let match, kits, humans = [false, false], two = false, mode = 'load', view = 'orbit', acc = 0, last = 0, taught = null, lesson = null;
let tie = null, drill = null, lab = false, clip = null, lvl = 0, topSpike = false; // cup match, practice, replay
const tape = new Recorder();
let booth = null, coaches = [], faces = [null, null], show = null; // commentary, the head coaches and their pictures, and the introductions before a match

// ───── matches ─────
function demo() { voice.stop(); audio.duck(false); booth = null; coaches = []; endIntro(true); // computer teams play behind the menus
  kits = teams(saved.team, saved.opp); humans = [false, false]; two = false; tie = drill = clip = null; lab = false; match = new Match({ seed: (Math.random() * 1e9) | 0, sets: 5, level: [2, 2] });
  A.showcase(null); A.dress(kits); mode = 'demo'; view = 'orbit'; ui.hud(false); ui.lesson(null); ui.uncall();
}
const plays = (t) => ({ offence: OFFENCES[saved.offence[t]].id, defence: DEFENCES[saved.defence[t]].id });
function play(o = {}) {
  voice.stop(); audio.duck(false); endIntro(true);
  two = !!o.two; const lessons = !!o.lessons; tie = o.cup ? nextMatch(saved.cup) : null; drill = o.drill || null; lab = !!o.lab; clip = null; topSpike = false; lvl = lessons ? 0 : tie ? tie.level : drill || lab ? saved.drillLevel : saved.level;
  kits = teams(tie ? saved.cup.team : saved.team, tie ? tie.opp : saved.opp); kits[0].tag = two ? 'Player 1' : 'You'; kits[1].tag = two ? 'Player 2' : LEVELS[lvl].name;
  humans = [true, two];
  const cfg = { seed: (Math.random() * 1e9) | 0, sets: lessons || lab ? 1 : tie ? 5 : LENGTHS[saved.length].sets, official: !lessons && !lab && !drill, from: tie && saved.cup.live, human: humans, level: [1, lvl], assist: lessons || saved.assist, skills: lab || (saved.skills && !lessons && !drill), endless: lab ? 0 : -1, runup: saved.runup, tactics: !lessons && !lab && !drill ? humans.map((h, t) => (h ? plays(t) : {})) : null, first: lessons || lab ? 0 : Math.random() < 0.5 ? 0 : 1 };
  match = drill ? new Drill(drill, cfg) : new Match(cfg); tape.clear();
  taught = lessons ? {} : null; lesson = null; drillHelp(); acc = 0; clearKeys(); touch.letGo();
  A.showcase(null); A.dress(kits); A.clearTrail(); mode = 'play'; view = camera().id; ui.uncall(); ui.show('none'); ui.hud(true, two); document.body.classList.toggle('drill', !!drill); document.body.classList.toggle('coached', !!drill || lessons); document.activeElement?.blur(); audio.hush(false); listenOnly();
  const real = match.cfg.official; booth = real ? new Booth(kits) : null; coaches = real ? humans.map((h, t) => (h ? new Coach(t) : null)) : []; faces = [null, null]; planned = null;
  if (real) opening(!o.again && saved.intro && !match.setsWon.some(Boolean));
}
// ───── before the match: the light show, then both line-ups ─────
const POSTS = { S: 'Setter', OH: 'Outside hitter', MB: 'Middle blocker', OP: 'Opposite' }, STEPS = [5.5, 8, 8];
function opening(full) {
  const pics = [[], []], subs = [0, 1].map((t) => match.team(t).map((p) => p.sub)); faces = [null, null];
  if (!full) { if (saved.coach) paint(A.portraits(subs, pics, [0, 1].filter((t) => humans[t]), false)); faces = pics.map((l) => l[7] || null); return; }
  show = { step: -1, pics, work: A.portraits(subs, pics), event: tie ? CUPS[saved.cup.cup].name : 'International match', round: tie && ROUNDS[tie.round] }; mode = 'intro'; view = 'intro'; ui.hud(false); A.houseLights(false, true); nextIntro();
}
// Draws pictures until there is enough of them. A computer that cannot draw them plays on without.
function paint(work, enough = () => false) { try { while (!enough() && !work.next().done); } catch (e) { console.warn('No pictures of the players.', e); } }
function nextIntro() {
  const s = show, i = ++s.step; if (i === 1 || i === 2) paint(s.work, () => s.pics[i - 1].filter(Boolean).length > 7); if (i > 2) return endIntro(); s.t = 0; const o = { event: s.event, next: i < 2 ? 'Next' : 'Play' };
  if (i === 0) ui.intro({ ...o, versus: true, title: s.round || 'Tonight', venue: `${VENUES[saved.venue].name}, ${VENUES[saved.venue].city}`, kits });
  else {
    const t = i - 1, k = kits[t], P = s.pics[t], team = match.team(t);
    ui.intro({ ...o, title: 'Starting players', kit: k, coach: { name: k.coach, pic: P[7] }, libero: { role: 'Libero', num: NUMBERS[t][6], name: k.names[6], pic: P[6], kit: { ...k, body: k.libero, ink: '#14151a' } },
      six: team.map((p, n) => ({ role: POSTS[p.role], num: (p.sub ? RESERVES : NUMBERS)[t][n], name: p.sub ? k.bench[n] : k.names[n], pic: P[n] })), bench: team.map((p, n) => ({ role: POSTS[p.role], num: (p.sub ? NUMBERS : RESERVES)[t][n], name: p.sub ? k.names[n] : k.bench[n] })) });
  }
  announce({ text: booth.intro(i, { venue: VENUES[saved.venue].name, round: s.round }), pri: 2 }, false);
}
function endIntro(quiet) {
  if (!show) return; if (!quiet) { const { pics, work } = show; paint(work, () => pics[0][7] && pics[1][7]); faces = pics.map((l) => l[7] || null); } show = null; ui.intro(null); A.houseLights(true, quiet); if (quiet) return;
  voice.stop(); audio.duck(false); mode = 'play'; view = camera().id; last = 0; acc = 0; clearKeys(); touch.letGo(); ui.hud(true, two); audio.whistle(0.3);
}
// Say it, show it, or neither, as chosen in Settings.
function announce(l, shown = true) {
  if (!l || !saved.talk) return; const spoken = saved.talk === 2 && voice.say(l.text, l.pri, audio.duck);
  if (shown && (spoken || l.pri > 0 || (saved.talk === 1 && !ui.captioned()))) ui.caption(l.text, 1800 + l.text.length * 45);
}
function advise(t, breakTime, asked) {
  const c = coaches[t]; if (!c || !(saved.coach || asked)) return false;
  const a = c.advise(match, { kits, break: breakTime, skills: match.cfg.skills, guide: saved.guide, touch: touch.active && !two, keys: Object.fromEntries(ACTIONS.map(([k]) => k).map((k) => [k, label(two ? t : 0, k)])) }); if (!a) return false;
  ui.coach({ name: kits[t].coach, kind: a.kind, color: kits[t].body, pic: faces[t], text: a.text + (a.sub !== undefined ? (touch.active ? ' Tap Substitute.' : ' Press B.') : '') }, breakTime ? 9000 : 6500); return true;
}
// ───── substitutions ─────
function openSubs(t = 0, from = null) {
  if (!match.cfg.official) return; if (mode === 'play') halt();
  const back = from || goOn, bar = (v) => `<span class="fitbar"><i style="display:block;width:${Math.round(v)}%!important;background:${v > 55 ? '#3fbf2f' : v > 25 ? '#d9a800' : '#ff5a4b'}"></i></span>`;
  const again = () => openSubs(t, back), rowOf = (p) => {
    const w = match.who(p), k = kits[t], on = called(kits, p), off = p.sub ? k.names[p.idx] : k.bench[p.idx], can = match.canSub(p.id), queued = match.wants.includes(p.id);
    const why = p.libero ? 'The libero is on for this middle blocker' : match.swaps[p.id] > 1 ? 'Already off and back on in this set' : !match.subsLeft[t] ? 'No substitutions left in this set' : 'Not possible just now';
    return { label: `${p.libero ? (p.sub ? k.bench : k.names)[p.idx] : on}${queued ? ` → ${off}` : ''}`, note: queued ? 'Changes before the next serve. Choose again to cancel' : can ? `${POSTS[p.role]}. Bring on ${off}, energy ${Math.round(match.offFit[w])}` : why, shows: () => (p.libero ? '' : `${bar(match.fit[w])}${Math.round(match.fit[w])}`), go: () => { if (match.substitute(p.id)) again(); else audio.nope(); } };
  };
  ui.list('subs', 'Substitutions', [...(two ? [{ label: 'Team', value: () => `Player ${t + 1}`, change: () => { t = 1 - t; setTimeout(again); } }] : []), ...match.team(t).map(rowOf), { label: back === goOn ? 'Back to the match' : 'Back', main: true, go: back }], back,
    `<p class="sum">${match.subsLeft[t] - match.wants.filter((i) => match.players[i].team === t).length} of 6 left in this set. Tired players run slower.</p>`, 'Each player may go off once and come back once in a set, for the same reserve.');
}
const halt = () => { mode = 'paused'; clearKeys(); touch.letGo(); hushAll(true, 'paused'); match.charge = null; match.holding = [false, false]; match.grip = [null, null]; ui.charge(null); };
const goOn = () => { mode = 'play'; ui.show('none'); last = 0; hushAll(false, 'paused'); clearKeys(); document.activeElement?.blur(); };
const hushAll = (h, why) => { audio.hush(h, why); voice.hush(h, why); };
const drillHelp = () => ui.lesson(drill ? [DRILLS[drill].name, touch.active ? DRILLS[drill].touch : DRILLS[drill].help.replace(/<kbd>(\w)<\/kbd>/g, (_, c) => `<kbd>${label(0, { F: 'hit', G: 'jump' }[c])}</kbd>`), ''] : null);
const leave = () => { demo(); menu(); };

// ───── screens ─────
function menu() {
  if (mode !== 'demo') demo(); view = 'orbit'; A.showcase(null);
  ui.list('menu', 'Volleydrome', [
    { label: 'Quick match', note: 'You against the computer', go: () => setup(false) },
    { label: 'Cups', note: 'Win three rounds, lift the trophy', go: cups },
    { label: 'Two players', note: touch.active ? 'Needs a keyboard to share' : 'A friend on the same keyboard', go: () => setup(true) },
    { label: 'Practice', note: 'Lessons, and drills for serving, spiking and defending', go: practice },
    { label: 'Records', note: `Level ${level(me.xp).n}. Rewards, goals and match history`, go: records },
    { label: 'Skills', note: '15 special moves, and how to use them', go: () => skillGuide(menu) },
    { label: 'Volleyball terms', note: 'What the words mean, and where to meet them', go: terms },
    { label: 'Controls', note: touch.active ? 'What each button does' : 'See and change the keys', go: () => keys(menu) },
    { label: 'Settings', go: () => options(menu) },
  ], title);
}
function terms() { ui.list('terms', 'Volleyball terms', [{ label: 'Back', go: menu }], menu, ui.glossary(GLOSSARY)); }
// How your team plays. Changes wait for the end of the rally.
function tactics(from, pvp) {
  const rows = (t) => [['Offence', 'offence', OFFENCES], ['Defence', 'defence', DEFENCES]].map(([label, k, all]) => ({ label: pvp ? `Player ${t + 1}: ${label.toLowerCase()}` : label, value: () => `${all[saved[k][t]].name}<small>${all[saved[k][t]].note}</small>`, change: (d = 1) => { saved[k][t] = wrap(saved[k][t] + d, all.length); if (match?.cfg.official && humans[t] && mode !== 'demo') match.tactics(t, plays(t)); save(); } }));
  ui.list('tactics', 'Team tactics', [...rows(0), ...(pvp ? rows(1) : []), { label: 'Back', go: from }], from, '', 'Changes start with the next serve.');
}
function title() { ui.show('title'); }
function practice() {
  if (mode !== 'demo') demo(); view = 'orbit'; A.showcase(null);
  ui.list('practice', 'Practice', [
    { label: 'Lessons', note: 'Learn every skill in a real match', go: () => play({ lessons: true }) },
    ...Object.entries(DRILLS).map(([k, d]) => ({ label: d.name, note: `${d.note}. Best ${me.drills[k]} of ${BEST}`, go: () => play({ drill: k }) })),
    { label: 'Skill practice', note: 'A match with endless energy. It does not count', go: () => play({ lab: true }) },
    { label: 'Opponent in practice', value: () => LEVELS[saved.drillLevel].name, change: (d) => { saved.drillLevel = wrap(saved.drillLevel + d, 3); save(); } },
    { label: 'Back', go: menu },
  ], menu);
}
function cups() {
  if (mode !== 'demo') demo(); view = 'orbit'; A.showcase(null); const c = saved.cup;
  document.querySelector('#cup').classList.toggle('wide', !!c);
  if (c) { // one is under way, or has just ended
    const n = nextMatch(c), quit = () => { saved.cup = null; save(); cups(); }; ui.forget('cup');
    return ui.list('cup', CUPS[c.cup].name, n
      ? [{ label: `${c.live ? 'Carry on with' : 'Play'} the ${ROUNDS[n.round].toLowerCase()}`, note: `Against ${ui.teamName(n.opp)}, ${LEVELS[n.level].name}. ${c.live ? `Sets so far ${c.live.setsWon.join('–')}` : 'Best of 5 sets'}.`, main: true, go: () => play({ cup: true }) }, { label: 'Main menu', note: 'The cup is saved', go: menu }, { label: 'Give up this cup', go: quit }]
      : [{ label: 'New cup', main: true, go: quit }, { label: 'Main menu', go: menu }], menu, (c.end ? `<p class="sum">${c.end === 'won' ? `${ui.trophy(c.cup, true)}You won the ${CUPS[c.cup].name}.` : `Knocked out. ${ui.teamName(c.champion)} won it.`}</p>` : '') + ui.bracket(c, ROUNDS));
  }
  const look = () => { save(); }, team = () => ui.flagged(saved.team);
  ui.list('cup', 'Cups', [
    { label: 'Your team', value: team, change: (d) => { do saved.team = wrap(saved.team + d, TEAMS.length); while (saved.team === saved.opp); look(); } },
    ...CUPS.map((u, i) => cupOpen(me, i) ? { label: u.name, note: `${u.note}. ${me.cups[i] ? `Won ${me.cups[i]} ${me.cups[i] > 1 ? 'times' : 'time'}` : 'Not won yet'}`, go: () => { saved.cup = newCup(i, saved.team, TEAMS.length); save(); cups(); } } : { label: `${u.name} (locked)`, note: `Win the ${CUPS[i - 1].name} to enter`, go: () => {} }),
    { label: 'Back', go: menu },
  ], menu, `<p class="sum">Eight countries, three rounds, best of five sets as at international finals. Lose once and you are out. Your place is saved after every set.</p>`);
}
const nextReward = () => REWARDS.find((r) => r.level > level(me.xp).n), dressUp = () => { A.ballStyle(me.ball); A.courtStyle(me.court); };
function records() {
  if (mode !== 'demo') demo(); view = 'orbit'; A.showcase(null); if (claim(me).length) save(); const l = level(me.xp), goal = GOALS.find((g) => !me.goals.includes(g.id));
  ui.list('records', 'Records', [
    { label: 'Ball and court', note: `Choose from ${REWARDS.filter((r) => r.level <= l.n).length + 2} unlocked, or look at what is coming`, go: rewards },
    { label: 'Goals', note: `${me.goals.length} of ${GOALS.length} done. ${goal ? `Try this: ${goal.name.toLowerCase()}` : 'All of them!'}`, go: goals },
    { label: 'Match history', note: me.played ? `${me.wins} won of ${me.played}, and your best numbers` : 'No matches yet', go: history },
    { label: 'Back', go: menu },
  ], menu, `${ui.levelBar(l, nextReward())}${ui.track(REWARDS, l.n)}<p class="foot" style="margin:0 0 16px">Matches, drills and goals earn experience. Every level up to 10 unlocks a ball or a court.</p><div class="cups">${CUPS.map((c, i) => `<div>${ui.trophy(i, me.cups[i])}<span>${c.name}<br>${me.cups[i] ? `Won ${me.cups[i]}` : 'Not won'}</span></div>`).join('')}</div>`);
}
function rewards() {
  view = 'ball'; const n = level(me.xp).n, at = { ball: me.ball, court: me.court };
  // Locked ones can be looked at, but only unlocked ones are kept.
  const row = (label, key, all, wear) => ({ label, value: () => all[at[key]].level <= n ? all[at[key]].name : `${all[at[key]].name}: level ${all[at[key]].level}`, change: (d) => { at[key] = wrap(at[key] + d, all.length); wear(at[key]); if (all[at[key]].level <= n) { me[key] = at[key]; save(); } } });
  const done = () => { dressUp(); records(); };
  ui.list('rewards', 'Ball and court', [row('Ball', 'ball', BALLS, A.ballStyle), row('Court', 'court', COURTS, A.courtStyle), { label: 'Back', go: done }], done, `<p class="sum">You are level ${n}.</p>`, 'Left and right to look through them. One with a level beside it is still locked. You keep the last unlocked one you chose.');
}
function goals() { ui.list('goals', 'Goals', [{ label: 'Back', go: records }], records, ui.goalList(GOALS, TIERS, me)); }
function history() {
  const best = (v, unit) => (v ? `${Math.round(v)} ${unit}` : '–');
  ui.list('history', 'Match history', [{ label: 'Back', go: records }, { label: 'Erase my records', note: 'Start again from level 1', go: erase }], records,
    ui.recent(me.recent) + ui.facts([['Matches won', `${me.wins} of ${me.played}`], ['Kills', me.kills], ['Fastest spike', best(me.spike, 'km/h')], ['Blocks', me.blocks], ['Longest rally', best(me.rally, 'touches')], ['Aces', me.aces], ['Serving drill', `${me.drills.serve} of ${BEST}`], ['Perfect timing', me.perfect], ['Spiking drill', `${me.drills.spike} of ${BEST}`], ['Defending drill', `${me.drills.dig} of ${BEST}`]]));
}
function erase() {
  ui.forget('history'); const keep = () => { ui.forget('history'); history(); };
  ui.list('history', 'Erase it all?', [{ label: 'Keep my records', go: keep }, { label: 'Erase them', note: 'This cannot be undone', go: () => { Object.assign(me, fresh()); save(); dressUp(); records(); } }], keep, `<p class="sum">Your level, rewards, goals, trophies and match history will go. Settings and a cup under way stay.</p>`);
}
// What a match or drill just earned, in words, with the bar to the next level.
function gained(xp, more = '') {
  const was = level(me.xp).n; me.xp += xp; const done = claim(me), l = level(me.xp), won = REWARDS.filter((r) => r.level > was && r.level <= l.n);
  return `<p class="sum">+${xp} experience.${more}</p>${done.length ? `<ul class="did">${done.map((g) => `<li>${g.name}<span>+${TIERS[g.tier][1]}</span></li>`).join('')}</ul>` : ''}${won.length ? `<p class="sum">You unlocked the ${won.map((r) => `${r.name} ${r.kind}`).join(' and ')}! ${won.length > 1 ? 'Choose them' : 'Choose it'} in Records.</p>` : ''}${ui.levelBar(l, nextReward())}`;
}
function setup(pvp) {
  view = 'show'; const look = () => { kits = teams(saved.team, saved.opp); view = 'show'; A.showcase(kits); save(); }; look();
  const pick = (k, o) => (d) => { do saved[k] = wrap(saved[k] + d, TEAMS.length); while (saved[k] === saved[o]); look(); }, name = (k) => () => `${ui.flagged(saved[k])}`;
  const turn = (k, n) => (d) => { saved[k] = wrap(saved[k] + d, n); save(); };
  ui.list('setup', pvp ? 'Two players' : 'Quick match', [
    { label: pvp ? 'Player 1' : 'Your team', note: 'Every team plays the same. Only the look changes.', value: name('team'), change: pick('team', 'opp') },
    { label: pvp ? 'Player 2' : 'Opponent', value: name('opp'), change: pick('opp', 'team') },
    { label: 'Length', note: 'Official: sets to 25, the fifth to 15, always two points clear.', value: () => LENGTHS[saved.length].name, change: turn('length', 3) },
    ...(pvp ? [] : [{ label: 'Opponent level', value: () => LEVELS[saved.level].name, change: turn('level', 3) }]),
    { label: 'Special skills', note: 'Both sides earn energy and spend it on special moves.', value: () => (saved.skills ? 'On' : 'Off'), change: () => { saved.skills = !saved.skills; save(); } },
    venueRow(() => { A.showcase(null); view = 'hall'; }), peopleRow(look),
    { label: 'Team tactics', note: 'Who sets, and where your middle back player stands.', go: () => tactics(() => setup(pvp), pvp) },
    assistRow(), speedRow(turn),
    { label: 'Start match', main: true, go: () => play({ two: pvp }) },
    ...(touch.active ? [{ label: 'Back', go: menu }] : []),
  ], menu, '', touch.active ? '' : '<kbd>Esc</kbd> goes back');
}
const assistRow = () => ({ label: 'Helping hand', note: 'On: players run to the ball for you. Off: you run. Point roughly at the ring and your player takes the last steps, with more time to press.', value: () => (saved.assist ? 'On' : 'Off'), change: () => { saved.assist = !saved.assist; if (match && mode !== 'demo' && !taught) match.cfg.assist = saved.assist; save(); } });
// Shown on the match screen and in Settings.
const venueRow = (after) => ({ label: 'Stadium', note: 'Ten well-known arenas, and one made up for this game.', value: () => { const v = VENUES[saved.venue]; return `${v.code ? ui.flagOf(v.code) : ''}${v.name}<small>${v.city}</small>`; }, change: (d = 1) => { saved.venue = wrap(saved.venue + d, VENUES.length); A.venue(saved.venue); if (match) A.bigScreen(kits, match.score); A.courtStyle(me.court); save(); after?.(); } });
const peopleRow = (after) => ({ label: 'Players', note: 'Men or women, for both teams. Play is the same.', value: () => (saved.women ? 'Women' : 'Men'), change: () => { saved.women = !saved.women; save(); after(); } });
const runRow = () => ({ label: 'Jump serve', note: 'With a run-up, or from standing. With a jump serve ready you can also switch before you serve.', value: () => (saved.runup ? 'Run-up' : 'Standing'), change: () => { saved.runup = !saved.runup; if (match) for (const t of [0, 1]) if (humans[t]) match.runup[t] = saved.runup; save(); } });
const speedRow = (turn) => ({ label: 'Game speed', value: () => SPEEDS[saved.speed][0], change: turn('speed', 3) });
function options(from) {
  const turn = (k, n) => (d) => { saved[k] = wrap(saved[k] + d, n); save(); };
  ui.list('options', 'Settings', [
    { label: 'Sound', value: () => (saved.sound ? 'On' : 'Off'), change: () => { saved.sound = !saved.sound; audio.mute(!saved.sound); voice.hush(!saved.sound, 'sound'); save(); } },
    peopleRow(() => { if (!match || mode === 'demo' || !kits) return; const tags = kits.map((k) => k.tag); kits = tie ? teams(saved.cup.team, tie.opp) : teams(saved.team, saved.opp); kits.forEach((k, i) => (k.tag = tags[i])); if (booth) booth.kits = kits; A.dress(kits); A.bigScreen(kits, match.score); }),
    venueRow(), assistRow(), runRow(),
    { label: 'Commentary', note: voice.found() ? 'A voice already on this device, and the words on screen.' : 'No English voice found on this device, so only the words show.', value: () => ['Off', 'Text only', 'Voice and text'][saved.talk], change: (d = 1) => { saved.talk = wrap(saved.talk + d, 3); voice.turn(saved.talk === 2); if (!saved.talk) { audio.duck(false); ui.caption(''); } save(); } },
    { label: 'Landing guide', note: 'A dotted line and a marked spot show where the ball is going when it is yours to play.', value: () => (saved.guide ? 'On' : 'Off'), change: () => { saved.guide = !saved.guide; A.guide(saved.guide); save(); } },
    { label: 'Coach tips', note: 'Your head coach gives advice between rallies and in time-outs.', value: () => (saved.coach ? 'On' : 'Off'), change: () => { saved.coach = !saved.coach; if (!saved.coach) ui.coach(null); save(); } },
    { label: 'Match introduction', note: 'The light show and both line-ups before a match.', value: () => (saved.intro ? 'On' : 'Off'), change: () => { saved.intro = !saved.intro; save(); } },
    { label: 'Names and energy', note: 'Shown above every player during a match.', value: () => (saved.tags ? 'On' : 'Off'), change: () => { saved.tags = !saved.tags; A.nameTags(saved.tags); save(); } },
    { label: 'Graphics', note: 'High suits most computers. Low has no effects. Ultra needs a strong graphics card.', value: () => ({ low: 'Low', high: 'High', ultra: 'Ultra' })[saved.graphics], change: (d = 1) => { const all = ['low', 'high', 'ultra']; saved.graphics = all[wrap(all.indexOf(saved.graphics) + d, 3)]; A.quality(saved.graphics); save(); } },
    { label: 'Motion blur', note: 'Softens fast camera moves and the ball. Off on Low.', value: () => (saved.blur ? 'On' : 'Off'), change: () => { saved.blur = !saved.blur; A.motionBlur(saved.blur); save(); } },
    { label: 'Colours', note: 'Vivid is strong and bright. Broadcast has more depth, like a match on TV. Film is calmer.', value: () => GRADES[saved.grade], change: (d = 1) => { const all = Object.keys(GRADES); saved.grade = all[wrap(all.indexOf(saved.grade) + d, all.length)]; A.colourGrade(saved.grade); save(); } },
    { label: 'Camera', note: touch.active ? 'In a match, drag across the hall to turn it.' : 'In a match: C changes it, drag to turn it, scroll to zoom, V puts it back.', value: () => camera().name, change: (d = 1) => nextCamera(d) },
    ...(touch.active ? [{ label: 'Straighten the camera', note: 'Undo any turning', go: straighten }] : []),
    speedRow(turn), { label: 'Back', go: from },
  ], from);
}
function keys(from, p = 0) {
  if (touch.active) return ui.list('keys', 'Controls', [{ label: 'Back', go: from }], from, ui.touchGuide);
  const k = (c) => `<kbd>${c}</kbd>`; let asking = null;
  ui.list('keys', 'Controls', [
    { label: 'Keys for', value: () => `Player ${p + 1}`, change: () => { p = 1 - p; } },
    ...ACTIONS.map(([a, name]) => ({ label: name, shows: () => (asking === a ? 'Press a key' : k(label(p, a))), go: () => { asking = a; ui.refresh(); ui.nextKey((code) => { asking = null; if (code !== 'Escape' && !rebind(p, a, code)) audio.nope(); saved.keys = loadKeys(binds()); save(); }); } })),
    { label: 'Put all keys back', note: 'For both players', go: () => { saved.keys = loadKeys(DEFAULTS); save(); ui.refresh(); } },
    { label: 'Back', go: from },
  ], from, `<p class="foot" style="margin:-8px 0 14px">Press as the white ring closes onto the coloured one. The direction you hold is where the ball goes. Choose a row to change its key.</p>`,
  `Always: ${k('Space')} does the right thing for the moment when you play alone, ${k('C')} changes the camera, ${k('V')} resets it, ${k('-')} ${k('=')} zoom, ${k(',')} ${k('.')} turn, ${k('P')} replays a point, ${k('Esc')} pauses. Gamepads: stick to move, A pass, X spike or block, B tip, LB RB RT skills, D-pad hitter, LT change blocker, Y let it go.`);
}
const binds = () => saved.keys;
function skillGuide(from) {
  ui.list('skills', 'Skills', [{ label: 'Try them with endless energy', main: true, go: () => play({ lab: true }) }, { label: 'Back', go: from }], from,
    `<p class="sum">Touches and points fill your energy bar. The three cards change with the moment. ${touch.active ? 'Tap a card' : "Press a card's key"} to get it ready, then play the ball as usual. The number is its cost.</p>${ui.skillGuide(SKILLS, MOMENTS, touch.active ? null : ['s1', 's2', 's3'].map((a) => label(0, a)))}`);
}
// ───── camera ─────
// Held upright, a phone has its own camera: from behind your team the whole court fits.
const tall = () => touch.active && !two && innerHeight > innerWidth;
const camera = () => { const c = CAMERAS.find((x) => x.id === (tall() ? saved.tall : saved.cam.id)); return two && c.solo ? CAMERAS[0] : c; };
function nextCamera(d = 1) { const l = CAMERAS.filter((c) => !(two && c.solo)), c = l[wrap(l.indexOf(camera()) + d, l.length)]; if (tall()) { saved.tall = c.id; saved.cam = { id: saved.cam.id }; } else saved.cam = { id: c.id }; A.unturn(); if (mode === 'play' || mode === 'paused') view = c.id; save(); return c; }
function straighten() { A.unturn(); saved.cam = { id: saved.cam.id }; save(); }
const reframe = () => { if (mode === 'play' || mode === 'paused') view = camera().id; };
let camT; function turnCamera(yaw, pitch, zoom) { Object.assign(saved.cam, A.turn(yaw, pitch, zoom)); clearTimeout(camT); camT = setTimeout(save, 400); }
{
  const el = document.querySelector('#view'); let drag = null;
  el.addEventListener('pointerdown', (e) => { if (mode === 'replay' && e.pointerType === 'touch') return endReplay(); if (mode !== 'play' || drag || (e.pointerType === 'touch' && e.clientY > innerHeight * 0.55)) return; /* low down is a thumb missing a button */ drag = [e.clientX, e.clientY, e.pointerId]; el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!drag || drag[2] !== e.pointerId || mode !== 'play') return; turnCamera((drag[0] - e.clientX) * 0.004, (e.clientY - drag[1]) * 0.003); drag = [e.clientX, e.clientY, e.pointerId]; });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => { if (drag?.[2] === e.pointerId) drag = null; });
  el.addEventListener('wheel', (e) => { if (mode !== 'play') return; e.preventDefault(); turnCamera(0, 0, Math.exp(Math.sign(e.deltaY) * Math.min(60, Math.abs(e.deltaY)) * 0.0015)); }, { passive: false });
}
function pause(back) {
  if (mode !== 'play') return; if (back !== true) ui.forget('pause'); halt();
  const resume = goOn;
  ui.list('pause', 'Paused', [{ label: 'Resume', main: true, go: resume }, ...(match.cfg.official ? [{ label: 'Substitutions', note: `${match.subsLeft[0]} left in this set`, go: () => openSubs(0, () => again()) }, { label: 'Team tactics', note: two ? '' : `${OFFENCES[saved.offence[0]].name}, ${DEFENCES[saved.defence[0]].name.toLowerCase()}`, go: () => tactics(again, two) }] : []), ...(coaches[0] ? [{ label: 'Ask the coach', note: 'A new tip each time.', go: () => advise(0, true, true) }] : []), { label: 'Controls', go: () => keys(again) }, { label: 'Settings', go: () => options(again) }, ...(tie ? [] : [{ label: drill ? 'Restart drill' : 'Restart match', go: () => play({ two, lessons: !!taught, drill, lab, again: true }) }]), { label: 'Quit to menu', note: tie ? 'You can carry on later from the last finished set' : '', go: () => { hushAll(false, 'paused'); leave(); } }], resume);
  function again() { mode = 'play'; pause(true); }
}
function result() {
  ui.forget('result'); mode = 'result'; view = 'orbit'; ui.hud(false); const w = match.setsWon[0] > match.setsWon[1] ? 0 : 1, lessons = !!taught;
  if (lessons) { saved.taught = true; save(); }
  let extra = '';
  if (!two && !lab) { // experience, records and the cup
    logMatch(me, match, lvl, tie ? tie.opp : saved.opp, !!tie);
    if (tie) { saved.cup.live = null; record(saved.cup, ...match.setsWon); if (saved.cup.end === 'won') me.cups[saved.cup.cup]++; }
    extra = gained(earned(match, lvl, !!tie), topSpike ? ` New fastest spike, ${Math.round(me.spike)} km/h.` : ''); save();
    if (tie) { const c = saved.cup, won = c.end === 'won'; return ui.list('result', won ? 'Champions' : w ? 'Knocked out' : 'You are through', [{ label: c.end ? 'See the draw' : 'Next round', main: true, go: cups }, { label: 'Main menu', go: leave }], leave, `${won ? ui.trophy(c.cup, true) : ''}<p class="sum">${ROUNDS[tie.round]}: ${kits[w].name} beat ${kits[1 - w].name}</p>${ui.resultTable(match, kits)}${extra}`); }
  }
  ui.list('result', two ? `Player ${w + 1} wins` : w ? 'Defeat' : 'Victory', [{ label: 'Play again', main: true, go: () => play({ two, lab, again: true }) }, ...(two || lab ? [] : [{ label: 'Change teams or level', go: () => { mode = 'result'; demo(); setup(false); } }]), { label: 'Main menu', go: leave }], leave, `<p class="sum">${kits[w].name} beat ${kits[1 - w].name}</p>${ui.resultTable(match, kits)}${extra}`);
}
function drillResult() {
  ui.forget('result'); mode = 'result'; view = 'orbit'; ui.hud(false); ui.lesson(null); const d = drill, n = match.total, best = n > me.drills[d], v = match.speeds; if (best) me.drills[d] = n; const extra = gained(earnedDrill(n)); save();
  const count = (p) => match.reps.filter((r) => r === p).length;
  const facts = d === 'dig' ? [['Perfect, 3 points', count(3)], ['Good, 2 points', count(2)], ['Kept up, 1 point', count(1)], ['Missed', count(0)]] : [['On target, 3 points', count(3)], ['In court, 1 point', count(1)], ['Missed', count(0)]];
  if (v.length) facts.push(['Fastest spike', `${Math.round(Math.max(...v))} km/h`], ['Average spike', `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)} km/h`]);
  ui.list('result', `${n} of ${BEST}`, [{ label: 'Try again', main: true, go: () => play({ drill: d }) }, { label: 'Other drills', go: practice }, { label: 'Main menu', go: leave }], practice, `<p class="sum">${best ? 'New best' : `Best ${me.drills[d]}`} in the ${DRILLS[d].name.toLowerCase()} drill</p>${ui.factTable(facts)}${extra}`);
}

// ───── replay ─────
function startReplay() {
  const c = !drill && tape.clip(match); if (!c) return;
  voice.stop(); audio.duck(false); clip = c; mode = 'replay'; clearKeys(); touch.letGo(); ui.lesson(null); ui.replay(true); document.body.classList.add('replaying'); A.clearTrail();
}
function endReplay() { clip = null; ui.replay(false); document.body.classList.remove('replaying'); A.clearTrail(); acc = 0; mode = 'play'; }

// ───── lessons ─────
const LESSONS = {
  serve: () => ['Serve', `Hold <kbd>${label(0, 'hit')}</kbd> and let go in the yellow band. Hold <kbd>${label(0, 'up')}</kbd> or <kbd>${label(0, 'down')}</kbd> as well to aim.`],
  pass: () => ['Pass', `Your player is running to the ball. Press <kbd>${label(0, 'hit')}</kbd> as the white ring closes onto the yellow one. Or hold it to pass higher, and let go as the ring closes.`],
  set: () => ['Set', `Press <kbd>${label(0, 'hit')}</kbd> again as the ring closes. Hold <kbd>${label(0, 'up')}</kbd> or <kbd>${label(0, 'down')}</kbd> to choose which hitter gets it.`],
  attack: () => ['Spike', `Press <kbd>${label(0, 'jump')}</kbd> as the ring closes to jump and hit. Hold it first for a harder spike. The yellow diamond shows where it will go: steer it with <kbd>${label(0, 'up')}</kbd> <kbd>${label(0, 'left')}</kbd> <kbd>${label(0, 'down')}</kbd> <kbd>${label(0, 'right')}</kbd>.`],
  block: () => ['Block', `They are about to spike. Slide along the net with <kbd>${label(0, 'up')}</kbd> and <kbd>${label(0, 'down')}</kbd>, and press <kbd>${label(0, 'jump')}</kbd> to jump just as they hit.`],
};
const TOUCH_LESSONS = {
  serve: ['Serve', 'Hold the yellow Serve button and let go in the yellow band. Push the stick to aim.'],
  pass: ['Pass', 'Your player is running to the ball. Tap Pass as the white ring closes onto the yellow one. Or hold it to pass higher.'],
  set: ['Set', 'Tap Set as the ring closes. The four buttons above choose which hitter gets it.'],
  attack: ['Spike', 'Tap Spike as the ring closes, or hold it first for more power. The yellow diamond shows where it will go: steer it with the stick.'],
  block: ['Block', 'They are about to spike. Slide along the net with the stick, and tap Block just as they hit.'],
};
const skipLessons = () => { taught = null; saved.taught = true; save(); ui.lesson(null); };
function moment() { // which skill is needed right now, for a side played by a human
  const P = match.plan; if (match.phase === 'serve') return match.serving === 0 && !match.toss ? 'serve' : null;
  if (match.phase !== 'rally' || !P) return null;
  return P.team === 0 ? (P.out ? null : P.kind === 'over' ? null : P.kind) : P.kind === 'attack' ? 'block' : null;
}
function teach() {
  if (!taught) return; const now = moment(); lesson = now && !taught[now] ? now : null; ui.lesson(lesson ? touch.active ? TOUCH_LESSONS[lesson] : LESSONS[lesson]() : null);
}
function learnt(k) { if (taught && LESSONS[k]) { taught[k] = true; if (Object.keys(LESSONS).every((n) => taught[n]) && !saved.taught) { saved.taught = true; save(); ui.call('Lessons done', 'The match is yours now', '#ffd21f', 2600); } } }

// ───── what happened, in sound and words ─────
const sweet = [false, false]; // a perfectly timed press, waiting for its touch
function react(e) {
  const quiet = mode === 'demo' || mode === 'result';
  if (e.type === 'ready' || e.type === 'point') sweet.fill(false);
  else if (['pass', 'set', 'spike', 'tip', 'over', 'joust'].includes(e.type)) { const t = e.type === 'joust' ? e.team : e.p.team; if (sweet[t] && !quiet) audio.perfect(); sweet[t] = false; }
  if (mode === 'play') { for (const c of coaches) c?.on(e, match); if (booth) announce(booth.on(e, match)); }
  if (e.type === 'floor') { A.dent(e.v, 0, 1, 0); if (!quiet && e.v > 2.5) audio.bounce(Math.min(1, e.v / 18)); if (e.v > 13) A.kick(0.16); }
  else if (e.type === 'net') { A.shakeNet(e.v, e.y, e.z, e.o); if (!quiet) audio.swish(); }
  else if (e.type === 'spike') { if (!quiet && humans[e.p.team]) { const v = e.speed * 3.6, best = !two && !lab && v > me.spike; if (best) { me.spike = v; topSpike = true; save(); } ui.speed(v, kits[e.p.team].code, best, kits[e.p.team].body); } A.kick(0.1 + e.q * 0.12); A.cheer(0.25); if (!quiet) { audio.spike(e.q); audio.effort(e.q); audio.roar(0.25); } }
  else if (e.type === 'block') { A.kick(0.15); A.shakeNet(7); if (!quiet) audio.block(); }
  else if (e.type === 'point') {
    const joy = e.kind ? 1 : 0.6; A.cheer(joy); if (quiet) return;
    audio.whistle(0.45); audio.calmDown(); /* the ball and the whistle, then quiet */ if (mode === 'play') { const p = e.kind && e.p, [big, more] = callFor(e), who = p ? `${called(kits, p)}${e.by ? `, set by ${called(kits, e.by)}` : ''}` : ''; ui.call(big, [more, who, `${e.sideOut ? 'Side out' : 'Point'} to ${kits[e.team].name}`].filter(Boolean).join('. '), kits[e.team].body); A.bigScreen(kits, match.score); }
  } else if (e.type === 'board') { A.dent(e.v, e.nx || 0, 0, e.nz || 0); if (!quiet) audio.board(Math.min(1, e.v / 14)); }
  else if (quiet) return;
  else if (e.type === 'pass') { audio.dig(Math.min(1, e.speed / 24)); if (e.dive) audio.effort(0.7); if (humans[e.p.team] && e.pancake) ui.word(e.p.team, 'Pancake!', true); if (e.speed > 15 && e.q > 0.45) { audio.roar(0.45); audio.gasp(0.6); } } else if (e.type === 'serve') { audio.serve(e.power); ui.coach(null); } else if (e.type === 'set' || e.type === 'tip' || e.type === 'over') audio.tap();
  else if (e.type === 'skill') { const s = skill(e.id); ui.boost(s.name, two ? `Player ${e.team + 1}` : e.team ? kits[1].name : 'You', s.color); audio.power(); if (e.p) A.flare(s.color, e.p); A.cheer(0.35); if (e.id === 'thunder') A.kick(0.3); }
  else if (e.type === 'tired') { if (humans[e.team]) { ui.word(e.team, 'Not enough energy'); audio.nope(); } }
  else if (e.type === 'joustOn') { for (const t of [0, 1]) if (humans[t]) ui.word(t, 'Joust!'); }
  else if (e.type === 'joust') { A.shakeNet(8); A.kick(0.14); audio.block(); if (!e.even) A.cheer(0.3); }
  else if (e.type === 'card') { audio.whistle(0.5); audio.gasp(0.5); ui.call(e.red ? 'Red card' : 'Yellow card', e.red ? `${kits[e.team].name}, for delay. ${kits[1 - e.team].name} get a point` : `A warning to ${kits[e.team].name} for delay. The next one costs a point`, e.red ? '#e5262b' : '#ffd21f', 3400); }
  else if (e.type === 'smash') { A.kick(0.3); A.shakeNet(9); audio.spike(1); }
  else if (e.type === 'jump') { if (taught && e.p.team === 0 && e.p === match.controlled(0) && e.p.anim === 'block') learnt('block'); }
  else if (e.type === 'land') audio.land(e.v);
  else if (e.type === 'ready') { audio.whistle(0.18); A.clearTrail(); if (mode === 'play') advise(0) || (two && advise(1)); }
  else if (e.type === 'timing') { ui.word(e.team, e.label, e.q === 1); sweet[e.team] = e.q === 1; if (e.team === 0 && e.q > 0.4) learnt(e.kind); }
  else if (e.type === 'timeout') { audio.whistle(0.5); setTimeout(() => { if (match.phase === 'timeout' && mode === 'play') advise(humans[e.team] ? e.team : 0, true); }, 3300); ui.call('Time-out', `${kits[e.team].name}. ${match.timeouts[e.team]} left in this set`, kits[e.team].body, 3200); }
  else if (e.type === 'sub') { audio.whistle(0.3); ui.call('Substitution', `${called(kits, e.p)} on, ${(e.p.sub ? kits[e.team].names : kits[e.team].bench)[e.p.idx]} off. ${kits[e.team].name}`, kits[e.team].body, 2600); }
  else if (e.type === 'toss2') ui.call('Deciding set', `To 15. ${kits[e.team].name} won the toss and serve`, kits[e.team].body, 3600);
  else if (e.type === 'ends') { A.clearTrail(); if (!match.deciding || e.mid) ui.call('Change of ends', humans[1] ? 'The teams swap sides' : `You now play from the ${match.ends ? 'right' : 'left'}`, '#ffffff', 3200); }
  else if (e.type === 'setEnd') { if (tie) { saved.cup.live = match.snapshot(); save(); } audio.whistle(0.45); audio.calmDown(); if (mode === 'play') { if (!advise(0, true) && two) advise(1, true); coaches.forEach((c) => c?.reset()); } ui.call(`Set to ${kits[e.team].code}`, `${e.score[0]} to ${e.score[1]}`, kits[e.team].body, 4200); }
  else if (e.type === 'matchEnd') { audio.whistle(0.45); audio.arena(false); result(); }
  else if (e.type === 'rep') { ui.call(e.label, e.pts === null ? 'Does not count. Here comes another' : e.pts ? `+${e.pts} ${e.pts > 1 ? 'points' : 'point'}` : 'No points', e.pts ? '#7dff6a' : '#a9afba', 1400); if (e.pts > 1) { audio.chime(); A.cheer(0.5); } }
  else if (e.type === 'drillEnd') { audio.whistle(0.8); drillResult(); }
}

// ───── input ─────
const smart = (t) => { const P = match.plan; if (match.joust) return 'jump'; return match.phase !== 'serve' && (P && P.team === t ? P.kind === 'attack' : true) ? 'jump' : 'hit'; };
const controls = {
  active: () => mode === 'play', two: () => two,
  press: (t, b) => {
    if (/^s\d$/.test(b)) { const l = SKILLS[match.moment(t)]; if (l) { if (match.arm(t, l[b[1] - 1].id)) audio.tick(); } }
    else if (/^to\d$/.test(b)) { if (match.choose(t, +b[2])) audio.tick(); }
    else if (b === 'swap') { if (match.swap(t)) audio.tick(); }
    else if (b === 'time') { if (match.timeout(t)) { audio.tick(); if (match.phase === 'point') ui.word(t, 'Time-out next'); } else if (match.cfg.official) ui.word(t, match.timeouts[t] ? 'Only between rallies' : 'No time-outs left'); }
    else if (b === 'leave') { if (match.leave(t)) { audio.tick(); ui.word(t, match.letGo[t] ? 'Leave it' : 'Playing it'); } }
    else match.press(t, b === 'smart' ? smart(t) : b, true);
  },
  release: (t, b) => { if (!['hit', 'jump', 'tip', 'smart'].includes(b)) return; const served = match.phase === 'serve' && match.charge && match.serving === t; match.release(t, b === 'smart' ? undefined : b); if (served && t === 0) learnt('serve'); },
  key: (e) => {
    if (mode === 'intro') { if (!e.repeat && ['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); e.code === 'Escape' ? endIntro() : nextIntro(); } return; }
    if (mode === 'play') { if (e.code === 'Escape') pause(); else if (match.phase === 'timeout' && e.code === 'Enter') match.resume(); else if (e.code === 'KeyC') { if (!e.repeat) flip(); } else if (e.code === 'KeyB') { if (!e.repeat) openSubs(two && match.serving === 1 && match.phase === 'serve' ? 1 : 0); } else if (e.code === 'KeyV') { straighten(); }
      else if (e.code === 'Minus' || e.code === 'Equal') turnCamera(0, 0, e.code === 'Minus' ? 1.06 : 0.94); else if (e.code === 'Comma' || e.code === 'Period') turnCamera(e.code === 'Comma' ? -0.06 : 0.06, 0); else if (e.code === 'KeyP' && match.phase === 'point') startReplay(); else if (e.code === 'Enter' && taught) skipLessons(); }
    else if (mode === 'replay') { if (!e.repeat && ['KeyP', 'Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); endReplay(); } }
    else if (ui.current === 'title') { if (e.target.closest?.('a')) return; if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); begin(); } } else ui.key(e);
  },
};
listen(controls);
touch.listen({
  press: (a) => { if (mode !== 'play') return; if (a === 'replay') startReplay(); else if (a === 'resume') match.resume(); else if (a === 'subs') openSubs(0); else controls.press(0, a); },
  release: (a) => { if (mode === 'play') controls.release(0, a); },
  changed: () => { reframe(); if (drill && mode === 'play') drillHelp(); },
});
document.querySelector('#lesson').addEventListener('click', (e) => { if (e.target.id === 'skip') skipLessons(); });
function flip() { if (mode === 'play') ui.boost(nextCamera().name, 'Camera', '#ffffff'); }
document.querySelector('#intro').addEventListener('click', () => { if (mode === 'intro') nextIntro(); });
function begin() { voice.unlock(); voice.turn(saved.talk === 2); voice.hush(!saved.sound, 'sound'); audio.start(); audio.mute(!saved.sound); if (saved.taught) menu(); else play({ lessons: true }); }
if (window.self !== window.top) document.querySelector('#guide').remove(); // inside another page's frame the guide has nowhere to open
document.querySelector('#title').onclick = (e) => { if (e.target.closest('a')) return; if (touch.active || e.target.closest('#start')) begin(); }; 
// Phones send no click while another finger is down, so a finger lifting off these two counts by itself.
for (const [id, go] of [['#bpause', pause], ['#bcam', flip]]) {
  const b = document.querySelector(id); let done = 0;
  b.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') { done = e.timeStamp; go(); } });
  b.addEventListener('click', (e) => { b.blur(); if (e.timeStamp - done > 700 || !done) go(); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// Only the window being played makes sound, so a second open copy of the game stays silent.
const listenOnly = () => hushAll(document.hidden || !document.hasFocus(), 'away');
for (const e of ['focus', 'blur', 'pointerdown', 'keydown']) addEventListener(e, () => setTimeout(listenOnly)); document.addEventListener('visibilitychange', listenOnly);

const endOn = () => view === 'end' || view === 'chase';
function cards(t) {
  if (!match.cfg.skills || !humans[t]) return null; const l = SKILLS[match.moment(t)] || [];
  return { energy: Math.round(match.cfg.endless === t ? 100 : match.energy[t]), armed: match.armed[t], list: l, keys: ['s1', 's2', 's3'].map((a) => label(two ? t : 0, a)) };
}
// What can be done right now. Both the key hints and the on-screen buttons are made from this.
// { act, key, text }: main is the touch of the moment, pick a choice of hitter; no act means it is only for reading.
const HITTERS = ['left', 'middle', 'right', 'back row'];
function moves(t) {
  const n = t && two ? 1 : 0, L = (a) => label(n, a), across = (endOn() ? ['left', 'right'] : ['up', 'down']).map(L).join(' '), aim = drill === 'spike' ? ['up', 'left', 'down', 'right'].map(L).join(' ') : across, P = match.plan;
  const can = (act, text, more) => ({ act, key: L(act), text, ...more }), main = (act, text, name) => can(act, text, { main: name || text }), subs = match.cfg.official && t === 0 ? [{ act: 'subs', key: 'B', text: 'Substitute' }] : [], rest = [...(match.cfg.official && match.timeouts[t] ? [can('time', `Time-out (${match.timeouts[t]})`)] : []), ...subs];
  if (match.phase === 'timeout') return t === 0 ? [{ text: `Time-out: ${Math.ceil(match.breakLeft)} s` }, { act: 'resume', key: 'Enter', text: 'Play on' }, ...subs] : [];
  if (match.phase === 'serve') return match.serving === t ? [main('hit', 'Hold to serve', match.clock !== null && match.clock < 6 ? `Serve: ${Math.ceil(match.clock)}` : 'Serve'), { key: across, text: 'Aim' }, ...(match.cfg.official && !match.toss ? [can('tip', 'Underhand')] : []), ...(match.longChoice(t) ? [{ pick: match.runup[t] ? 0 : 1, names: ['Run-up', 'Standing'], key: [0, 1].map((i) => L('to' + i)).join(' '), text: match.runup[t] ? 'Run-up' : 'Standing' }] : []), ...(match.clock !== null && match.clock < 6 ? [{ clock: true, text: `${Math.ceil(match.clock)} s to serve` }] : rest)] : rest;
  if (match.phase === 'point' && !drill) return [...(t === 0 ? [{ act: 'replay', key: 'P', text: 'Replay' }] : []), ...rest];
  if (match.phase !== 'rally' || !match.controlled(t)) return [];
  if (match.joust) return [main('jump', 'Joust', 'Push')];
  if (!P || P.team !== t) return [main('jump', 'Block'), { key: across, text: 'Slide' }, can('swap', 'Change blocker')];
  if (P.out) return [{ text: 'Going out. Let it drop.' }];
  if (P.kind === 'pass') return match.letGo[t] ? [{ text: 'Leaving it.' }, can('leave', 'Play it')] : [main('hit', 'Pass. Hold: higher', 'Pass'), can('leave', 'Let it go')];
  if (P.kind === 'set') return [main('hit', 'Set. Hold: higher', 'Set'), can('tip', 'Quick set'), { pick: match.choice[t], key: [0, 1, 2, 3].map((i) => L('to' + i)).join(' '), text: `Hitter${match.choice[t] === null ? '' : `: ${HITTERS[match.choice[t]]}`}` }];
  if (P.kind === 'attack') return [main('jump', 'Spike. Hold: harder', 'Spike'), can('tip', 'Tip'), { key: aim, text: 'Aim' }];
  return [main('hit', 'Send it over')];
}
const hints = (t) => moves(t).map((m) => `<span>${m.key ? `<kbd>${m.key}</kbd> ` : ''}${m.text}</span>`).join('');
function buttons() {
  const l = moves(0), pick = l.find((m) => 'pick' in m);
  touch.show(l.find((m) => m.main)?.main ?? null, l.filter((m) => m.act && !m.main), pick ? (pick.names || ['Left', 'Middle', 'Right', 'Back row']).map((text, i) => ({ act: 'to' + i, text, on: pick.pick === i })) : []);
  return l.filter((m) => !m.act && !m.key && !m.clock).map((m) => `<span>${m.text}</span>`).join('');
}
// The bar for a held button: how high, how long in the air, or how fast.
function gathering() {
  for (const t of [0, 1]) {
    const g = humans[t] && match.promise(t); if (!g) continue;
    const text = g.what === 'height' ? `<b>Up to ${g.top.toFixed(1)} m high</b>, about ${g.air.toFixed(1)} s in the air` : g.what === 'speed' ? `<b>Up to ${Math.round(g.kmh)} km/h</b>` : g.what === 'deep' ? '<b>Longer</b>' : '<b>Ready</b>';
    return { k: g.k, text: `${two ? `Player ${t + 1}: ` : ''}${text}`, full: g.k === 1 };
  }
  return null;
}
const serveAsk = (s) => { if (!touch.active || two) return `Hold <kbd>${label(s && two ? 1 : 0, 'hit')}</kbd> to serve`; if (match.longChoice(0)) return '<i class="gone">&nbsp;</i>'; const c = match.clock; return `Hold the Serve button${c !== null && c < 6 ? `: ${Math.ceil(c)} s` : ''}`; };

// ───── calling for the ball ─────
let planned = null;
function calls() {
  const P = match.plan;
  if (P !== planned) { if (P && P.kind === 'pass' && P.t - match.now > 0.75 && planned?.kind !== 'pass') audio.mine(); planned = P; }
}

// ───── the loop ─────
function tick(t) {
  requestAnimationFrame(tick); pads(mode === 'play'); const real = Math.min(0.1, last ? (t - last) / 1000 : 0); last = t; let dt = 0;
  if (mode === 'play' || mode === 'demo' || mode === 'result') {
    if (mode === 'play') { for (const p of [0, 1]) if (humans[p]) { const d = direction(p, two, endOn()), s = match.ends && !endOn() ? -1 : 1; match.input[p] = { x: d.x * s, z: d.z * s }; } teach(); }
    const rate = (mode === 'play' ? SPEEDS[saved.speed][1] : 0.9) * (match.slowed ? 0.5 : 1) * (lesson && lesson !== 'serve' ? 0.62 : 1);
    acc += real * rate; const m = match;
    while (acc >= DT && match === m) { m.step(DT); acc -= DT; dt += DT; if (m.events.length) { const ev = m.events.splice(0); for (const e of ev) if (match === m) react(e); } }
    if (match.phase === 'over' && mode === 'demo') demo();
  }
  if (mode === 'intro') { let once = false; paint(show.work, () => once || ((once = true), false)); show.t += real; if (show.t > STEPS[show.step] && document.hasFocus()) nextIntro(); }
  audio.arena((mode === 'play' && match.phase !== 'over') || mode === 'replay'); if (mode === 'play') calls();
  if (mode === 'replay') { const d = real * 0.5; clip.step(d); A.pace(real); A.frame(clip.m, d, real, 'replay', [false, false], false); if (clip.done) endReplay(); return; }
  if (mode === 'play') { tape.add(match); drill ? ui.drillBoard(match, DRILLS[drill].name, me.drills[drill], BEST) : ui.board(match, kits); for (const p of [0, 1]) { ui.hints(p, !humans[p] ? '' : touch.active && !two ? buttons() : hints(p)); ui.skills(p, cards(p)); } const s = match.serving, c = match.phase === 'serve' && humans[s] && !match.toss; c ? ui.meter(true, match.power(), serveAsk(s)) : ui.charge(gathering()); }
  A.pace(real); A.frame(match, dt, real, view, mode === 'play' || mode === 'paused' ? humans : [false, false], two);
}

async function boot() {
  document.querySelector('#tip').textContent = TIPS[(Math.random() * TIPS.length) | 0]; ui.progress(8);
  try { await Promise.race([import('three'), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 25000))]); } catch { return ui.fail('The 3D engine did not download. Check your internet connection and reload the page.'); }
  ui.progress(45, 'Setting out the court');
  try { await Promise.race([Promise.all(['900 40px Anybody', '700 20px Barlow'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]); } catch { /* fall back to system fonts */ }
  try { A = await import('./arena.js'); ui.progress(65, 'Filling the stands'); await new Promise((r) => setTimeout(r, 30)); await A.init(document.querySelector('#view'), saved.graphics, saved.venue); A.guide(saved.guide); A.motionBlur(saved.blur); A.colourGrade(saved.grade); A.nameTags(saved.tags); dressUp(); A.unturn(saved.cam); }
  catch (e) { console.error(e); return ui.fail('Your browser could not start 3D graphics. Try turning on hardware acceleration, or use a recent version of Chrome, Edge, Firefox or Safari.'); }
  ui.progress(80, 'Warming up the players'); await new Promise((r) => setTimeout(r, 30)); A.warm(saved.women); ui.progress(92, 'Warming up'); await new Promise((r) => setTimeout(r, 30));
  demo(); addEventListener('resize', () => { A.resize(); reframe(); }); A.frame(match, 0, 0, 'orbit', humans, false); ui.progress(100); title(); requestAnimationFrame(tick);
  window.rally = { get match() { return match; }, get mode() { return mode; }, get sound() { return audio.state(); }, get voice() { return voice.state(); }, get lesson() { return lesson; }, get info() { return A.renderer.info; }, get sharpness() { return A.sharpness(); }, get level() { return A.level(); }, get dust() { return A.dustCount(); }, get effects() { return A.effects()?.on; } }; // for testing from the console
}
boot();
