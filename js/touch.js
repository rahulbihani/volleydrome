// On-screen controls: a stick, one big button that does the right thing for the moment, and small buttons beside it.
import { setStick } from './input.js';
const $ = (s) => document.querySelector(s);
let on = null, fingers = new Map(), bag = []; // fingers: pointer id → what it is doing
export let active = false; // was a finger the last thing used?

// Stick position to a direction: eight ways, with a still middle. r is how far the knob can travel.
export function stickAxes(dx, dy, r) {
  const far = Math.hypot(dx, dy); if (far < r * 0.3) return { x: 0, z: 0 };
  const way = (v) => (Math.abs(v) / far > 0.383 ? Math.sign(v) : 0); return { x: way(dx), z: way(dy) };
}
export function use(yes) { if (active === yes) return; active = yes; document.body.classList.toggle('touch', yes); if (!yes) letGo(); on?.changed(yes); }
// Forget every finger, letting go of nothing in the match itself.
export function letGo() { for (const f of fingers.values()) f.el.classList.remove('down'); fingers.clear(); knob(0, 0); setStick(0, 0); }
function knob(x, y) { const k = $('#stick i'); if (k) k.style.transform = `translate(${x}px, ${y}px)`; }

// on: { press(act), release(act), changed(yes), start() } for player 1
export function listen(handlers) {
  on = handlers; const stick = $('#stick'), pad = $('#pad'), cards = $('#s0'); bag = [...pad.querySelectorAll('button')];
  use(matchMedia('(pointer: coarse)').matches);
  // Whatever was used last decides what is shown. Runs first, so the first touch already counts.
  // Lifting a finger from a control also makes a click, which would land on any list the control has just opened.
  let stray = false; addEventListener('pointerdown', (e) => { stray = !!e.target.closest?.('#pad'); if (e.pointerType === 'touch') use(true); }, true);
  addEventListener('click', (e) => { if (stray && e.detail) { stray = false; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener('keydown', () => use(false), true);
  const steer = (e) => { const b = stick.getBoundingClientRect(), r = b.width * 0.32; let x = e.clientX - b.x - b.width / 2, y = e.clientY - b.y - b.height / 2; const a = stickAxes(x, y, r), far = Math.hypot(x, y); if (far > r) { x *= r / far; y *= r / far; } knob(x, y); setStick(a.x, a.z); };
  const grab = (el, e, f) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add('down'); fingers.set(e.pointerId, { el, ...f }); };
  const drop = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (![...fingers.values()].some((o) => o.el === f.el)) f.el.classList.remove('down');
    if (f.stick) { knob(0, 0); setStick(0, 0); } else on.release(f.act);
  };
  stick.addEventListener('pointerdown', (e) => { if ([...fingers.values()].some((f) => f.stick)) return; grab(stick, e, { stick: true }); steer(e); });
  stick.addEventListener('pointermove', (e) => { if (fingers.get(e.pointerId)?.stick) steer(e); });
  for (const b of bag) b.addEventListener('pointerdown', (e) => { const act = b._act; if (!act) return; grab(b, e, { act }); on.press(act); });
  // The cards are redrawn as energy changes, so the box around them listens.
  cards.addEventListener('pointerdown', (e) => { const c = e.target.closest('.cards div'); if (!c || !active) return; e.preventDefault(); on.press('s' + ([...c.parentNode.children].indexOf(c) + 1)); });
  for (const el of [stick, ...bag]) for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, drop);
  for (const el of [stick, pad, cards]) el.addEventListener('contextmenu', (e) => e.preventDefault());
}
// What the buttons say now. main: words for the big button, or null to dim it. small: [{ act, text, on }]. picks: four hitters, or [].
export function show(main, small, picks) {
  const put = (b, m) => { const act = m?.act ?? null, text = m?.text ?? ''; if (b._act !== act) { b._act = act; b.classList.toggle('off', !act); } if (b._t !== text) { b._t = text; b.textContent = text; } b.classList.toggle('lit', !!m?.on); };
  const [big, a, c, ...row] = bag; put(big, { act: 'smart', text: main ?? 'Wait' }); big.classList.toggle('dim', main === null); put(a, small[0]); put(c, small[1]); row.forEach((b, i) => put(b, picks[i]));
}
