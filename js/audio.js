// Every sound is made here from noise and tones shaped like the real thing: landings, hands, ball, net, whistle, voices and crowd.
// There are no recordings and no music.
let base = 0, ctx, out, crowd, noiseBuf, muted = false, hall, voices = 1;

export function start() {
  if (ctx) { settle(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; const squash = ctx.createDynamicsCompressor(); out.connect(squash).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // the crowd: two bands of noise, slowly drifting
  crowd = ctx.createGain(); crowd.gain.value = base; const mellow = ctx.createBiquadFilter(); mellow.type = 'lowpass'; mellow.frequency.value = 900; crowd.connect(mellow).connect(out);
  // The hall's echo: a second and a half of fading noise, duller as it fades.
  const room = ctx.createConvolver(), tail = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate), wet = ctx.createGain(); wet.gain.value = 0.5;
  for (let ch = 0; ch < 2; ch++) { const a = tail.getChannelData(ch); let low = 0; for (let i = 0; i < a.length; i++) { const u = i / a.length, k = 0.55 - 0.45 * u; low += ((Math.random() * 2 - 1) - low) * k; a[i] = low * Math.pow(1 - u, 3.2); } }
  room.buffer = tail; hall = ctx.createGain(); hall.connect(room).connect(wet).connect(out);
  for (const [f, q, g] of [[480, 0.7, 1], [1150, 0.9, 0.5]]) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), v = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; l.frequency.value = 0.17 + g * 0.2; lg.gain.value = g * 0.25; l.connect(lg).connect(v.gain); s.connect(b).connect(v).connect(crowd); s.start(0, g); l.start(); }
}
export const mute = (m) => { muted = m; if (out) out.gain.value = m ? 0 : 0.8; };
// Silent for as long as any reason to be: the game is paused, or its window is not the one in use.
const reasons = new Set(), settle = () => { if (ctx) reasons.size ? ctx.suspend() : ctx.resume(); };
export const hush = (h, why = 'paused') => { h ? reasons.add(why) : reasons.delete(why); settle(); };
export const state = () => (ctx ? ctx.state : 'none'); // for testing
function noise(t, len, freq, q, vol, type = 'bandpass', echo = 0) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(out); if (echo) { const e = ctx.createGain(); e.gain.value = echo; g.connect(e).connect(hall); } s.start(t, Math.random() * 2, len + 0.05); }
function tone(t, len, f0, f1, vol, type = 'sine') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02); }
let bounced = 0; // a ball coming to rest touches the floor many times a second: sound only the clear bounces
const on = (f) => (...a) => { if (ctx && ctx.state === 'running') f(ctx.currentTime, ...a); };
// One sound for each touch: whatever else happens in the same instant, such as a skill, stays quiet.
let touched = 0;
const single = (f) => on((t, ...a) => { if (t - touched < 0.16) return; touched = t; f(t, ...a); });
// Hands on leather. A spike is a sharp crack that rings round the hall, a dig a dull slap off the arms, a set only fingertips.
export const spike = single((t, q = 0.7) => { noise(t, 0.022, 2600, 0.6, 0.34 + q * 0.3, 'bandpass', 0.9); noise(t, 0.07, 900, 0.8, 0.3 + q * 0.2, 'bandpass', 0.6); tone(t, 0.13, 240, 82, 0.34 + q * 0.18); });
export const serve = single((t, q = 0.6) => { noise(t, 0.02, 2000, 0.6, 0.26 + q * 0.12, 'bandpass', 0.7); noise(t, 0.06, 760, 0.8, 0.26, 'bandpass', 0.5); tone(t, 0.12, 210, 80, 0.32); });
export const dig = single((t, hard = 0.3) => { noise(t, 0.035, 1050 + hard * 400, 0.7, 0.14 + hard * 0.2, 'bandpass', 0.35); noise(t, 0.07, 420, 0.8, 0.16 + hard * 0.14); tone(t, 0.11, 185, 88, 0.2 + hard * 0.16); });
export const tap = single((t) => { noise(t, 0.018, 1900, 1.1, 0.075); noise(t + 0.012, 0.03, 900, 0.9, 0.07); tone(t, 0.06, 270, 180, 0.07); });
// Two pairs of hands a moment apart, then the tape shaking.
export const block = single((t) => { noise(t, 0.03, 1700, 0.6, 0.4, 'bandpass', 0.8); noise(t + 0.022, 0.05, 700, 0.8, 0.3, 'bandpass', 0.5); tone(t, 0.14, 200, 70, 0.42); rustle(t + 0.03, 0.1); });
// Ball on sprung boards: a hollow boom with a slap on top.
export const bounce = on((t, v = 0.5) => { if (t - bounced < 0.12 || t - touched < 0.16) return; bounced = t; tone(t, 0.17, 150, 62, 0.16 + v * 0.28); noise(t, 0.03, 1300, 0.7, 0.05 + v * 0.16, 'bandpass', 0.5 * v); noise(t, 0.06, 380, 0.7, 0.05 + v * 0.1); });
export const board = on((t, v = 0.5) => { if (t - bounced < 0.12 || t - touched < 0.16) return; bounced = t; noise(t, 0.05, 520, 2.5, 0.12 + v * 0.2, 'bandpass', 0.4); tone(t, 0.1, 118, 74, 0.12 + v * 0.14); });
const rustle = (t, vol) => { noise(t, 0.2, 2600, 0.6, vol * 0.5); noise(t + 0.05, 0.22, 1500, 0.7, vol * 0.55); };
export const swish = single((t) => rustle(t, 0.13));
// Landing from a jump is a low double thud. Running makes no sound.
let stepped = 0;
export const land = on((t, v = 4) => { if (t - stepped < 0.18 || t - touched < 0.12) return; stepped = t; const k = Math.min(1, v / 5); for (const [d, q] of [[0, 1], [0.028, 0.6]]) { tone(t + d, 0.1, 96, 50, 0.1 * k * q); noise(t + d, 0.05, 300, 0.7, 0.08 * k * q); } });
// Voices: a buzzing throat through the resonances of a mouth. Kept low, under the ball.
const MOUTH = { a: [[730, 1], [1150, 0.5], [2500, 0.18]], o: [[480, 1], [880, 0.45], [2400, 0.1]], e: [[520, 1], [1800, 0.45], [2500, 0.25]], u: [[330, 1], [760, 0.3], [2300, 0.06]] };
function shout(t, len, f0, f1, mouth, vol, breath = 0.3) {
  const g = ctx.createGain(), e = ctx.createGain(), srcs = [ctx.createOscillator(), ctx.createBufferSource()], mixer = [1, breath].map((v) => { const m = ctx.createGain(); m.gain.value = v; return m; });
  srcs[0].type = 'sawtooth'; srcs[0].frequency.setValueAtTime(f0, t); srcs[0].frequency.linearRampToValueAtTime(f0 * 1.12, t + len * 0.25); srcs[0].frequency.linearRampToValueAtTime(f1, t + len); srcs[1].buffer = noiseBuf; srcs[1].loop = true; srcs.forEach((s, i) => s.connect(mixer[i]));
  for (const [f, v] of MOUTH[mouth]) { const b = ctx.createBiquadFilter(), m = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f * (0.94 + Math.random() * 0.12); b.Q.value = 7; m.gain.value = v; for (const x of mixer) x.connect(b); b.connect(m).connect(g); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.05, len * 0.3)); g.gain.setTargetAtTime(0.0001, t + len * 0.55, len * 0.16); e.gain.value = 0.5; g.connect(out); g.connect(e).connect(hall); for (const s of srcs) { s.start(t); s.stop(t + len + 0.1); }
}
let called = 0;
const calm = (t, gap) => { if (t - called < gap) return false; called = t; return true; };
export const effort = on((t, v = 0.5) => { if (calm(t, 0.5)) shout(t, 0.13 + v * 0.05, 165 + Math.random() * 50, 120, 'a', 0.2 + v * 0.12, 0.8); });          // a grunt with a hard hit or a dive
export const mine = on((t) => { if (calm(t, 1.4)) { const f = 190 + Math.random() * 60; shout(t, 0.24, f, f * 0.86, Math.random() < 0.5 ? 'a' : 'e', 0.24); } }); // calling for the ball
// The referee's whistle: two notes, clean and short, with no rattle. Softer than a real one.
let blown = -9;
export const whistle = on((t, long = 0.4) => {
  if (t - blown < 0.7) return; blown = t; // one referee, one whistle
  const len = 0.14 + long * 0.5, g = ctx.createGain(), e = ctx.createGain(), soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3200; e.gain.value = 0.7;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.034, t + 0.015); g.gain.setValueAtTime(0.034, t + len - 0.04); g.gain.linearRampToValueAtTime(0.0001, t + len);
  const m = ctx.createGain(); m.gain.value = 1; for (const f of [2090, 2612]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.03); o.connect(m); o.start(t); o.stop(t + len); }
  m.connect(g).connect(soft).connect(out); soft.connect(e).connect(hall);
});
// ───── the crowd ─────
// It lowers itself a little while the commentator talks.
// There is a crowd only while a match is being played: menus, line-ups and results are silent.
let playing = false; const REST = 0.055;
export const arena = (on) => { if (on === playing) return; playing = on; base = on ? REST * voices : 0; if (ctx) { crowd.gain.cancelScheduledValues(ctx.currentTime); crowd.gain.setTargetAtTime(base, ctx.currentTime, on ? 0.6 : 0.05); } };
export const duck = (v) => { voices = v ? 0.55 : 1; if (ctx) { base = playing ? REST * voices : 0; crowd.gain.setTargetAtTime(base, ctx.currentTime, 0.2); } };
export const roar = on((t, v = 0.5) => { if (!playing) return; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime((0.07 + v * 0.3) * voices, t, 0.22); crowd.gain.setTargetAtTime(base, t + 0.9 + v, 1.2); });
// Back to a quiet murmur at once, so nothing hangs over the end of a point.
export const calmDown = on((t) => { crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(base, t, 0.08); });
// A long, falling "ooh" for a near miss or a great save.
let gasped = 0;
export const gasp = on((t, v = 0.6) => { if (t - gasped < 2.5) return; gasped = t; for (let i = 0; i < 6; i++) { const f = 150 + i * 32 + Math.random() * 18; shout(t + Math.random() * 0.1, 0.6 + Math.random() * 0.25, f, f * 0.78, i % 2 ? 'o' : 'u', 0.09 * v * voices, 0.7); } });
export const tick = on((t) => tone(t, 0.06, 520, 440, 0.045));
export const perfect = on((t) => tone(t, 0.4, 783.99, 783.9, 0.04)); // rings with the hit itself, never before it
export const chime = on((t) => t - touched > 0.16 && tone(t, 0.5, 783.99, 783.9, 0.05));
export const power = single((t) => { [392, 523.25, 659.25].forEach((f, i) => tone(t + i * 0.07, 0.6, f, f * 0.999, 0.07)); });
export const nope = on((t) => tone(t, 0.22, 220, 174, 0.09));
