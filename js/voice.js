// Speaks the commentary with a voice already on the computer or phone. Nothing is downloaded.
let on = false, blocked = new Set(), voice = null, now = 0, timer = 0;
const synth = globalThis.speechSynthesis;
export const possible = () => !!synth && !!globalThis.SpeechSynthesisUtterance;
export const found = () => !!voice; // an English voice that lives on this device
// English, and one that runs on the device itself, so no words are sent anywhere.
function choose() {
  const all = (synth.getVoices() || []).filter((v) => /^en/i.test(v.lang) && v.localService !== false), rank = (v) => (/natural|enhanced|premium/i.test(v.name) ? 4 : 0) + (/daniel|rishi|arthur|oliver|samantha|karen|moira/i.test(v.name) ? 3 : 0) + (/en.(GB|IN)/i.test(v.lang) ? 1 : 0) - (/albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i.test(v.name) ? 9 : 0);
  voice = all.sort((a, b) => rank(b) - rank(a))[0] || null;
}
export function turn(v) { on = v && possible(); if (!on) stop(); }
export const stop = () => { now = 0; clearTimeout(timer); if (possible() && (synth.speaking || synth.pending)) synth.cancel(); };
// Silent for as long as there is any reason to be: sound off, game paused, another window in use.
export const hush = (h, why) => { if (h) { blocked.add(why); stop(); } else blocked.delete(why); };
// Phones only allow speech that first starts from a tap or key press.
export function unlock() { if (!possible()) return; choose(); if ('onvoiceschanged' in synth) synth.onvoiceschanged = choose; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch { /* captions still show */ } }
// Lines are never queued: a stale one is worse than none. A more important one cuts in.
export function say(text, pri = 1, busy = () => {}) {
  if (!on || blocked.size || !voice) return false;
  if (synth.speaking && now >= Math.max(1, pri)) return false;
  if (synth.speaking) synth.cancel(); now = Math.max(1, pri);
  const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = pri > 1 ? 1.12 : 1.05; u.pitch = pri > 1 ? 1.08 : 1; u.volume = 1;
  const done = () => { clearTimeout(timer); if (say.last === u) { now = 0; busy(false); } }; say.last = u; u.onend = u.onerror = done; clearTimeout(timer); timer = setTimeout(done, 9000); busy(true); synth.speak(u); return true;
}
export const state = () => ({ on, blocked: [...blocked], voice: voice?.name ?? null, speaking: !!synth?.speaking }); // for testing
