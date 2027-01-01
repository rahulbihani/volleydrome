// Keyboard and gamepad. Keys are read by position, so they work on any keyboard layout, and can be changed.
export const ACTIONS = [
  ['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'],
  ['hit', 'Pass, set, serve'], ['jump', 'Spike, block'], ['tip', 'Tip, quick set, underhand'],
  ['s1', 'Skill 1'], ['s2', 'Skill 2'], ['s3', 'Skill 3'],
  ['to0', 'Set to left hitter'], ['to1', 'Set to middle'], ['to2', 'Set to right hitter'], ['to3', 'Set to back row'],
  ['swap', 'Change blocker'], ['leave', 'Let the ball go'], ['time', 'Time-out'],
];
const keys = (...l) => Object.fromEntries(ACTIONS.map(([a], i) => [a, l[i]]));
export const DEFAULTS = [
  keys('KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyQ', 'KeyE', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyX', 'KeyZ', 'KeyT'),
  keys('ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyK', 'KeyL', 'Semicolon', 'KeyU', 'KeyI', 'KeyO', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'KeyM', 'KeyN', 'KeyY'),
];
// Kept for the game itself.
export const FIXED = ['Escape', 'Enter', 'Space', 'Tab', 'KeyC', 'KeyV', 'KeyP', 'Minus', 'Equal', 'Comma', 'Period'];
export let binds = DEFAULTS.map((b) => ({ ...b }));
// Saved keys are only used if they are complete, allowed and all different.
export function loadKeys(old) {
  // Actions added since the keys were saved start on their usual key.
  if (Array.isArray(old)) old = old.slice(0, 2).map((b, i) => (b && typeof b === 'object' ? { time: DEFAULTS[i].time, ...b } : b));
  const all = Array.isArray(old) ? old.slice(0, 2).flatMap((b) => ACTIONS.map(([a]) => b?.[a])) : [];
  const ok = all.length === ACTIONS.length * 2 && new Set(all).size === all.length && all.every((c) => typeof c === 'string' && /^\w+$/.test(c) && !FIXED.includes(c));
  binds = (ok ? old.slice(0, 2) : DEFAULTS).map((b) => Object.fromEntries(ACTIONS.map(([a]) => [a, b[a]]))); return binds;
}
// Give an action a new key. If the key was taken, the two trade places.
export function rebind(player, act, code) {
  if (FIXED.includes(code) || !/^\w+$/.test(code)) return false;
  for (const b of binds) for (const a in b) if (b[a] === code) b[a] = binds[player][act];
  binds[player][act] = code; return true;
}
const NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: ';', Quote: "'", Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Backquote: '`' };
export const keyName = (code) => NAMES[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$2 $1');
export const label = (player, act) => keyName(binds[player][act]);

const MOVES = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, held = new Set();
const stick = { x: 0, z: 0 }; // the on-screen stick, player 1 only
export const setStick = (x, z) => { stick.x = x; stick.z = z; };
export const clearKeys = () => { held.clear(); setStick(0, 0); };

// on: { active(), two(), press(team, act), release(team, act), key(event) }
export function listen(on) {
  addEventListener('keydown', (e) => {
    if (e.metaKey || (e.ctrlKey && !e.code.startsWith('Control')) || (e.altKey && !e.code.startsWith('Alt'))) return;
    if (!on.active()) { on.key(e); return; }
    const a = action(e.code, on.two()); if (a || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat && a) return; held.add(e.code);
    if (a && !MOVES[a[1]]) on.press(...a); else if (!a) on.key(e);
  });
  addEventListener('keyup', (e) => { if (!held.delete(e.code) || !on.active()) return; const a = action(e.code, on.two()); if (a && !MOVES[a[1]]) on.release(...a); });
  addEventListener('blur', clearKeys);
}
// Playing alone, both sets of keys work.
function action(code, two) {
  for (const p of [0, 1]) for (const a in binds[p]) if (binds[p][a] === code) return [two ? p : 0, a];
  if (code === 'Space' && !two) return [0, 'smart'];
}
// Held direction in court terms.
export function direction(player, two, endOn) {
  let x = 0, z = 0;
  for (const b of two ? [binds[player]] : binds) for (const m in MOVES) if (held.has(b[m])) { x += MOVES[m][0]; z += MOVES[m][1]; }
  if (player === 0) { x += stick.x; z += stick.z; }
  x = Math.sign(x); z = Math.sign(z);
  return endOn ? { x: -z, z: x } : { x, z };
}

// ───── gamepads ─────
// Each button is passed on as the key it stands for, so pads follow the same rules as the keyboard.
const PAD = { 0: 'hit', 2: 'jump', 1: 'tip', 3: 'leave', 4: 's1', 5: 's2', 7: 's3', 6: 'swap', 14: 'to0', 12: 'to1', 15: 'to2', 13: 'to3' }, SYSTEM = { 9: 'Escape', 8: 'KeyC', 11: 'KeyV' };
const MENU = { 0: 'Enter', 1: 'Escape', 9: 'Enter', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }, down = new Map();
const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
export function pads(playing) {
  const live = new Set(); let n = 0;
  for (const g of navigator.getGamepads?.() || []) {
    if (!g || !g.connected || n > 1) continue; const p = n++, on = (id, code) => { if (!code) return; const k = `${p}:${id}`; live.add(k); if (!down.has(k)) { down.set(k, code); send('keydown', code); } };
    g.buttons.forEach((b, i) => { if (b.pressed) on(i, playing ? SYSTEM[i] || binds[p][PAD[i]] : MENU[i]); });
    const [x = 0, y = 0] = g.axes, dir = (yes, m, menu) => yes && on(m, playing ? binds[p][m] : menu);
    dir(x < -0.45, 'left', 'ArrowLeft'); dir(x > 0.45, 'right', 'ArrowRight'); dir(y < -0.45, 'up', 'ArrowUp'); dir(y > 0.45, 'down', 'ArrowDown');
  }
  for (const [k, code] of down) if (!live.has(k)) { down.delete(k); send('keyup', code); }
}
