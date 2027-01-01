// Team celebrations. After every second point a team scores, all six do one of these together,
// a different one each time. Here is where each player goes. The moves themselves are in js/athlete.js.
import { side } from './sim.js';

export const PARTIES = ['Huddle', 'High fives', 'Aeroplanes', 'Chest bumps', 'Conga line', 'Bow to the crowd', 'Knee slide', 'Team dance'];
export const PARTY_TIME = 3.2; // seconds
const { sin, cos, PI } = Math;

// i: 0 to 5 within the team. el: seconds since the point. Gives a place, and which way to face there.
export function place(id, team, i, el) {
  const s = side(team), c = s * 4.6, a = (i / 6) * PI * 2, pair = i >> 1, first = i % 2 ? 1 : -1;
  if (id === 0) return { x: c + cos(a) * 0.72, z: sin(a) * 0.72, at: [c, 0] };
  if (id === 1 || id === 3) { const z = (pair - 1) * 2.1, gap = id === 1 ? 0.46 : 0.34; return { x: c + first * gap, z, at: [c, z] }; }
  if (id === 2) { const r = 2.1 + (i % 2) * 0.9, b = a + el * 1.25; return { x: c + cos(b) * r, z: sin(b) * r }; }
  if (id === 4) { const b = -i * 0.46 + el * 0.95; return { x: c + cos(b) * 2.1, z: sin(b) * 2.1 }; }
  if (id === 5) return { x: c + (i - 2.5) * 0.85, z: 3.1, at: [c + (i - 2.5) * 0.85, 30] };
  if (id === 6) return { x: s * (el < 0.9 ? 3.1 : 2.6), z: (i - 2.5) * 1.15, at: [0, (i - 2.5) * 1.15] };
  return { x: c + (pair - 1) * 1.3, z: first * 0.8, at: [c + (pair - 1) * 1.3, 30] };
}
