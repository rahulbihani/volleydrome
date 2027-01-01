// Menus and the broadcast readouts drawn over the court.
import { TEAMS, LEVELS, LENGTHS, GAME } from './data.js';
import * as audio from './audio.js';
import { flag } from './flags.js';
const $ = (s) => document.querySelector(s);
export let current = 'loading';
let rows = [], sel = 0, back = null, remembered = {};

export function show(id) { current = id; document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id)); if (!['menu', 'setup', 'options', 'keys', 'pause', 'result', 'cup', 'practice', 'records', 'rewards', 'goals', 'history', 'skills', 'subs', 'terms', 'tactics'].includes(id)) rows = []; }
export function progress(n, stage) { $('#pct').textContent = n + '%'; $('#bar').style.width = n + '%'; if (stage) $('#stage').textContent = stage; }
export function fail(why) { $('#why').textContent = why; show('fail'); }

// A list screen. Each row: { label, note, go() } or { label, note, value(), change(step) }.
export function list(id, title, items, onBack, extra = '', foot = '') {
  const el = $('#' + id); rows = items; back = onBack; sel = Math.min(remembered[id] ?? 0, items.length - 1);
  el.innerHTML = `<h2>${title}</h2>${extra}<div class="list"></div>${foot ? `<p class="foot">${foot}</p>` : ''}`; const box = el.querySelector('.list');
  items.forEach((r, i) => { const b = document.createElement('button'); b.className = 'item' + (r.main ? ' go' : ''); b.innerHTML = `<b>${r.label}</b>${r.note ? `<small>${r.note}</small>` : ''}${r.value ? `<div class="val"><i>‹</i><span></span><i>›</i></div>` : r.shows ? '<div class="val"><span></span></div>' : ''}`;
    b.onmousemove = () => { if (sel !== i) { sel = i; mark(id); } };
    b.onclick = (e) => { sel = i; if (r.value) { const f = e.target.closest('.val i'); r.change(f && f.textContent === '‹' ? -1 : 1); } audio.tick(); mark(id); r.go?.(); };
    box.append(b); r.el = b; });
  mark(id); show(id); el.scrollTop = 0;
}
export const forget = (id) => delete remembered[id]; // open this list at its first row next time
function mark(id) { if (!rows.length) return; remembered[id] = sel; rows.forEach((r, i) => { r.el.classList.toggle('sel', i === sel); const v = r.value || r.shows; if (v) r.el.querySelector('.val span').innerHTML = v(); }); }
export const refresh = () => mark(current);
let waiting = null; export const nextKey = (f) => { waiting = f; };
export function key(e) {
  if (waiting) { const f = waiting; e.preventDefault(); waiting = null; f(e.code); mark(current); return; }
  if (!rows.length) return;
  const n = rows.length, r = rows[sel], c = e.code; let used = true;
  if (c === 'ArrowDown' || c === 'KeyS') sel = (sel + 1) % n; else if (c === 'ArrowUp' || c === 'KeyW') sel = (sel + n - 1) % n;
  else if ((c === 'ArrowLeft' || c === 'KeyA') && r.value) r.change(-1); else if ((c === 'ArrowRight' || c === 'KeyD') && r.value) r.change(1);
  else if (c === 'Enter' || c === 'Space') { if (!e.repeat) { audio.tick(); e.preventDefault(); r.go ? r.go() : r.change(1); if (r.value) mark(current); } return; }
  else if (c === 'Escape') { back?.(); audio.tick(); return; } else used = false;
  if (used) { e.preventDefault(); audio.tick(); mark(current); rows[sel]?.el.scrollIntoView({ block: 'nearest' }); }
}

// ───── readouts ─────
const set = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
export const hud = (on, two) => { $('#hud').classList.toggle('on', on); $('#hud').classList.toggle('two', !!two); };
export function board(m, kits) {
  const hot = [0, 1].map((t) => m.phase === 'over' || m.phase === 'setEnd' ? null : m.pointFor(t)), t = hot[0] ? 0 : hot[1] ? 1 : -1, multi = m.cfg.sets > 1;
  const row = (i) => `<div class="t${m.serving === i ? ' serve' : ''}"><em style="background:${kits[i].body}"></em><span class="n">${flag(kits[i].code)} ${kits[i].code}<small>${kits[i].tag || ''}</small></span><span class="s"></span><span class="w">${multi ? m.setsWon[i] : ''}</span><span class="p">${m.score[i]}</span></div>`;
  const info = t >= 0 && m.phase !== 'point' ? `<div class="info hot">${hot[t] === 'match' ? 'Match' : 'Set'} point, ${kits[t].code}</div>` : `<div class="info">${multi ? `Set ${Math.min(m.setNo, m.cfg.sets)}, first` : 'First'} to ${m.target}, two clear</div>`;
  set($('#board'), row(0) + row(1) + info);
}
let callT; export function call(big, small, color, ms = 2500) { const c = $('#call'); c.style.borderColor = color; c.innerHTML = `<div class="big">${big}</div><p>${small}</p>`; c.classList.add('on'); clearTimeout(callT); callT = setTimeout(() => c.classList.remove('on'), ms); }
// Skill cards: a team's energy, and what it can do right now.
export function skills(t, o) {
  const el = $('#s' + t); el.classList.toggle('on', !!o); if (!o) return;
  set(el, `<div class="en"><b>Energy</b><i><em style="width:${o.energy}%"></em></i><span>${o.energy}</span></div><div class="cards">${o.list.map((s, i) => `<div class="${s.id === o.armed ? 'armed' : s.cost > o.energy ? 'poor' : ''}" style="--c:${s.color}"><kbd>${o.keys[i]}</kbd><b>${s.name}</b><span>${s.id === o.armed ? 'Ready' : s.cost}</span></div>`).join('') || '<p>Skills show here when it is your turn</p>'}</div>`);
}
let boostT; export function boost(name, who, color) { const b = $('#boost'); b.innerHTML = `<div class="big">${name}</div><p>${who}</p>`; b.style.setProperty('--c', color); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(boostT); boostT = setTimeout(() => b.classList.remove('on'), 1100); }
export const skillGuide = (all, names, k) => Object.entries(all).map(([m, l]) => `<h3>${names[m]}</h3>${l.map((s, i) => `<div class="sk" style="--c:${s.color}">${k ? `<kbd>${k[i]}</kbd>` : '<span></span>'}<div><b>${s.name}</b><p>${s.note}</p></div><span>${s.cost}</span></div>`).join('')}`).join('');
export const glossary = (all) => all.map(([name, l]) => `<h3>${name}</h3><dl class="terms">${l.map(([t, what, where]) => `<div><dt>${t}</dt><dd>${what}<small>${where}</small></dd></div>`).join('')}</dl>`).join('');
export const uncall = () => { caption(''); coach(null); $('#boost').classList.remove('on'); $('#call').classList.remove('on'); $('#speed').classList.remove('on'); };
let speedT; export function speed(kmh, who, best, color) { const s = $('#speed'); s.style.borderColor = color; s.innerHTML = `<p>${best ? 'Your fastest spike' : `Spike, ${who}`}</p><div class="big">${Math.round(kmh)} km/h</div>`; s.classList.add('on'); clearTimeout(speedT); speedT = setTimeout(() => s.classList.remove('on'), 2200); }
export const replay = (on) => $('#replay').classList.toggle('on', on);
export function drillBoard(m, name, best, most) { set($('#board'), `<div class="t solo"><em style="background:#7dff6a"></em><span class="n">${name}<small>Ball ${Math.min(m.reps.length + (m.phase === 'point' ? 0 : 1), 10) || 1} of 10</small></span><span class="p">${m.total}</span></div><div class="info">Best ${best} of ${most}</div>`); }
const wordT = []; export function word(t, text, good) { const w = $('#w' + t); w.textContent = text; w.style.color = good ? '#7dff6a' : '#fff'; w.classList.add('on'); clearTimeout(wordT[t]); wordT[t] = setTimeout(() => w.classList.remove('on'), 420); }
export function meter(on, power, ask) { $('#meter').classList.toggle('on', on); $('#meter').classList.remove('grow'); if (on) { $('#meter .fill').style.width = power * 100 + '%'; $('#meter .needle').style.left = power * 100 + '%'; set($('#meter p'), power ? `Let go in the yellow band. <b>${Math.round(power * 100)}%</b>` : ask); } }
// Power gathered by a button held down for a touch. The serve has its own needle and band.
export function charge(g) { const m = $('#meter'); m.classList.toggle('on', !!g); m.classList.toggle('grow', !!g); if (!g) return; m.classList.toggle('full', g.full); $('#meter .fill').style.width = g.k * 100 + '%'; set($('#meter p'), g.text); }
export const hints = (t, html) => set($('#h' + t), html);
export function lesson(o) { const l = $('#lesson'); l.classList.toggle('on', !!o); if (o) set(l, `<b>${o[0]}</b><p>${o[1]}</p>${o[2] ?? '<small class="kb">Enter: skip the lessons</small><button class="tc" id="skip">Skip the lessons</button>'}`); }

// What the commentator says, and the coach's advice.
let capT; export function caption(text, ms = 4200) { const c = $('#say'); clearTimeout(capT); c.classList.toggle('on', !!text); if (text) { c.textContent = text; capT = setTimeout(() => c.classList.remove('on'), ms); } }
export const captioned = () => $('#say').classList.contains('on');
let coachT; export function coach(o, ms = 6500) { const c = $('#coach'); clearTimeout(coachT); c.classList.toggle('on', !!o); if (!o) return; c.style.borderColor = o.color; c.innerHTML = `${o.pic ? `<img src="${o.pic}" alt="">` : ''}<div><small>Coach ${o.name}${o.kind ? `: ${o.kind}` : ''}</small><p>${o.text}</p></div>`; coachT = setTimeout(() => c.classList.remove('on'), ms); }
// ───── before the match ─────
const shirt = (n, k) => `<svg class="shirt" viewBox="0 0 34 28" aria-hidden="true"><path fill="${k.body}" stroke="${k.trim}" d="M11 2l-9 5 3 7 4-2v14h16V12l4 2 3-7-9-5q-6 4-12 0z"/><text x="17" y="19.500" fill="${k.ink}">${n}</text></svg>`;
const slab = (k) => `<div class="slab">${flag(k.code)}<b class="big" style="background:${k.body};color:${k.ink}">${k.name}</b></div>`;
export function intro(o) {
  const el = $('#intro'); el.classList.toggle('on', !!o); if (!o) { el.innerHTML = ''; return; }
  const head = `<div class="ihead"><span>${o.event}</span><b class="big">${o.title}</b></div>`, next = `<button class="inext"><span class="kb"><kbd>Enter</kbd> ${o.next}</span><span class="tc">Tap: ${o.next.toLowerCase()}</span></button>`;
  if (o.versus) { const [a, b] = o.kits; el.className = 'on versus'; el.innerHTML = `${head}<div class="bar"><p>${o.venue}</p><div>${slab(a)}<span>v</span>${slab(b)}</div></div>${next}`; return; }
  const k = o.kit, card = (p) => `<figure>${p.pic ? `<img src="${p.pic}" alt="">` : ''}<figcaption><span><i>${p.role}</i>${shirt(p.num, p.kit || k)}</span><b>${p.name}</b></figcaption></figure>`;
  el.className = 'on squad'; el.style.setProperty('--k', k.body); el.innerHTML = `${head}${slab(k)}<div class="six"><div class="lead"><figure class="boss">${o.coach.pic ? `<img src="${o.coach.pic}" alt="">` : ''}<figcaption><span><i>Head coach</i></span><b>${o.coach.name}</b></figcaption></figure>${card(o.libero)}</div><div class="cards6">${o.six.map(card).join('')}</div><div class="res"><h3>On the bench</h3>${o.bench.map((p) => `<p><i>${p.role}</i>${shirt(p.num, k)}<b>${p.name}</b></p>`).join('')}</div></div>${next}`;
}

export const flagOf = flag;
export const teamName = (i) => TEAMS[i].name, flagged = (i) => `${flag(TEAMS[i].code)} ${TEAMS[i].name}`;
export function resultTable(m, kits) {
  const s = m.stats, line = (l, a, b) => `<tr><td>${l}</td><td>${a}</td><td>${b}</td></tr>`;
  return `<table><tr><th></th><th>${kits[0].code}</th><th>${kits[1].code}</th></tr>${m.history.map((h, i) => line(m.cfg.sets > 1 ? `Set ${i + 1}` : 'Final score', ...h)).join('')}${[['Kills', 'kills'], ['Assists', 'assists'], ['Blocks', 'blocks'], ['Aces', 'aces'], ['Digs', 'dug']].map(([l, k]) => line(l, s[0][k], s[1][k])).join('')}${line('Hitting percentage', ...s.map((o) => (o.attacks ? `${Math.round((o.attackKills / o.attacks) * 100)}%` : '–')))}${[['Attack errors', 'attackErrors'], ['Service errors', 'serviceErrors'], ['Reception errors', 'receptionErrors']].map(([l, k]) => line(l, s[0][k], s[1][k])).join('')}</table><p class="foot" style="margin:0 0 12px">Longest rally: ${m.longest} touches</p>`;
}
const CUP_COLOR = ['#c98a5a', '#c9d1dc', '#ffd21f', '#5fd0c0'];
export const trophy = (i, won) => `<svg class="cup" viewBox="0 0 40 48" role="img" aria-label="${won ? 'Won' : 'Not won yet'}"><path fill="${won ? CUP_COLOR[i] : 'none'}" stroke="${won ? CUP_COLOR[i] : '#6b7280'}" stroke-width="2" d="M10 4h20v13a10 10 0 0 1-20 0zM18 27h4v9h-4zM11 37h18v7H11z"/><path fill="none" stroke="${won ? CUP_COLOR[i] : '#6b7280'}" stroke-width="2.5" d="M10 8H4c0 8 3 11 8 12M30 8h6c0 8-3 11-8 12"/></svg>`;
// The road to the final: a tree on wide screens, a plain list on narrow ones.
export function bracket(c, rounds) {
  const R = c.rounds, side3 = (g, n) => { if (!g) return '<div class="chip empty"></div>'; const t = n ? g.b : g.a, lost = g.score && g.score[n] < g.score[1 - n]; return `<div class="chip${t === c.team ? ' me' : ''}${lost ? ' lost' : ''}">${flag(TEAMS[t].code)}<b>${TEAMS[t].code}</b><i>${g.score ? g.score[n] : ''}</i></div>`; };
  const pairOf = (r, i) => `<div class="tie">${side3(R[r]?.[i], 0)}${side3(R[r]?.[i], 1)}</div>`, column = (r, l, cls = '') => `<div class="col ${cls}">${l.map((i) => pairOf(r, i)).join('')}</div>`, f = R[2]?.[0];
  return `<div class="tree"><div class="heads">${[rounds[0], rounds[1], rounds[2], rounds[1], rounds[0]].map((n, i) => `<span class="${(i > 2 ? 4 - i : i) === R.length - 1 && !c.end ? 'now' : ''}">${n}</span>`).join('')}</div><div class="branches">${column(0, [0, 1])}${column(1, [0])}<div class="col last">${trophy(c.cup, c.end === 'won')}${side3(f, 0)}${side3(f, 1)}</div>${column(1, [1], 'r')}${column(0, [2, 3], 'r')}</div></div><table class="draw">${c.rounds.map((r, i) => `<tr><th colspan="3">${rounds[i]}</th></tr>${r.map((g) => { const s = (t, n) => `<td class="${t === c.team ? 'me' : ''}${g.score && g.score[n] < g.score[1 - n] ? ' lost' : ''}">${flagged(t)}</td>`; return `<tr>${s(g.a, 0)}<td>${g.score ? g.score.join('–') : 'v'}</td>${s(g.b, 1)}</tr>`; }).join('')}`).join('')}</table>`;
}
const ballIcon = ([a, b, c]) => `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="${b}"/><path fill="${a}" d="M12.5 2.5h7L18.6 7h-5.2zM4.6 8h22.8l1.6 5H3zM3 19h26l-1.6 5H4.6zM13.4 25h5.2l.9 4.5h-7z"/><path fill="${c}" d="M2.6 13.4h26.8v5.2H2.6z" opacity=".55"/><circle cx="16" cy="16" r="14" fill="none" stroke="rgba(0,0,0,.35)"/></svg>`;
const courtIcon = ([a, b, c]) => `<svg viewBox="0 0 32 32"><path fill="${a}" d="M1 5h30v22H1z"/><path fill="${b}" d="M5 9h22v14H5z"/><path fill="${c}" d="M12 9h8v14h-8z"/><path fill="none" stroke="#fff" d="M5 9h22v14H5zM16 9v14"/></svg>`;
const icon = (r) => (r.kind === 'ball' ? ballIcon : courtIcon)(r.colors);
// Rewards in level order, the ones still to come dimmed and the next one marked.
export const track = (rewards, n) => { const next = rewards.find((r) => r.level > n); return `<ol class="track">${rewards.map((r) => `<li class="${r.level <= n ? 'got' : r === next ? 'next' : ''}">${icon(r)}<b>${r.name}</b><span>${r.level <= n ? 'Yours' : `Level ${r.level}`}</span></li>`).join('')}</ol>`; };
export const levelBar = (l, next) => `<div class="lvl"><div class="big"><small>Level</small>${l.n}</div><div><div class="xp"><i style="width:${(l.have / l.need) * 100}%"></i></div><p>${l.need - l.have} experience to level ${l.n + 1}</p>${next ? `<p class="nxt">${icon(next)}<span>Next reward: <b>${next.name} ${next.kind}</b>${next.level > l.n + 1 ? ` at level ${next.level}` : ''}</span></p>` : '<p>Every reward unlocked</p>'}</div></div>`;
export const goalList = (goals, tiers, me) => tiers.map(([name, pay], t) => `<h3>${name}<span>+${pay} experience each</span></h3>${goals.filter((g) => g.tier === t).map((g) => { const done = me.goals.includes(g.id), have = Math.min(g.have(me), g.need); return `<div class="goal${done ? ' done' : ''}"><b>${g.name}</b><i><em style="width:${done ? 100 : (have / g.need) * 100}%"></em></i><span>${done ? 'Done' : `${have} of ${g.need}`}</span></div>`; }).join('')}`).join('');
export const recent = (l) => l.length ? `<table class="recent">${l.map((r) => `<tr><td class="${r.a > r.b ? 'won' : ''}">${r.a > r.b ? 'Won' : 'Lost'}</td><td>${r.a}–${r.b}${r.sets ? ' sets' : ''}</td><td>${flagged(r.opp)}</td><td>${LEVELS[r.lvl].name}${r.cup ? ', cup' : ''}</td></tr>`).join('')}</table>` : '<p class="foot" style="margin:0 0 18px">Your last five matches will show up here.</p>';
export const facts = (l) => `<dl class="facts">${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
export const factTable = (l) => `<table>${l.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
export { TEAMS, LEVELS, LENGTHS, GAME };
export const touchGuide = `<dl class="tguide">${[['Stick, left thumb', 'Moves your player, aims serves and spikes, slides a blocker along the net.'], ['Yellow button, right thumb', 'Does what the moment needs: Serve, Pass, Set, Spike or Block. Hold it to serve, tap it for the rest.'], ['Small buttons beside it', 'Extra choices, such as Tip, Quick set, Let it go, Change blocker, Replay and Time-out.'], ['Left, Middle, Right, Back row', 'Which hitter gets the set.'], ['Skill cards', 'Tap one to get it ready, then play the ball as usual.'], ['Drag across the hall', 'Turns the camera. Settings has a way to straighten it.']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="foot" style="margin:0 0 14px">Tap as the white ring closes onto the coloured one. The way you push the stick is where the ball goes.</p>`;
