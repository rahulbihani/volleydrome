// Sculpts the players. Each body part is a blend of soft shapes (muscles, bones, cloth)
// described by distance, turned into a surface once at start-up, then bent by a skeleton.
// Lengths are metres. Arms and legs are described hanging straight down from their joint.
import * as THREE from 'three';
import { noise, fbm } from './noise.js';
import { skin, cloth } from './surfaces.js';
import { HANGING } from './cloth.js';

const { sqrt, abs, min, max, hypot, sin, cos } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const cut = (a, b, k) => -join(-a, b, k);          // a with b taken away
const both = (a, b, k) => -join(-a, -b, k);        // where a and b overlap

// Capsule from a to b that may taper.
const cap = (ax, ay, az, bx, by, bz, r, s = r) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz; return (x, y, z) => { const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l, 0, 1); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r + (s - r) * t); }; };
const egg = (cx, cy, cz, a, b, c) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const k = hypot(x / a, y / b, z / c), g = hypot(x / (a * a), y / (b * b), z / (c * c)); return g < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / g; };
const blend = (k, list) => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = join(d, list[i](x, y, z), k); return d; };

// ───── leg, outer side towards +x ─────
const leg = blend(0.035, [
  cap(0.005, 0.02, 0, 0, -0.4, 0.002, 0.088, 0.053),
  egg(0.012, -0.2, 0.033, 0.06, 0.18, 0.05), egg(0.043, -0.24, 0.008, 0.038, 0.17, 0.046), egg(-0.03, -0.365, 0.026, 0.03, 0.066, 0.031),
  egg(0, -0.22, -0.036, 0.054, 0.17, 0.042), egg(-0.036, -0.1, -0.004, 0.044, 0.12, 0.054),
  cap(0, -0.41, 0.004, 0, -0.5, 0.002, 0.049, 0.043), egg(0, -0.455, 0.038, 0.026, 0.034, 0.019),
  cap(0, -0.5, 0.004, 0, -0.93, -0.006, 0.042, 0.03), egg(-0.017, -0.6, -0.032, 0.037, 0.105, 0.041), egg(0.019, -0.59, -0.029, 0.034, 0.095, 0.036), egg(0.012, -0.63, 0.016, 0.028, 0.13, 0.027),
]);
// Builds: 'm' and 'f' are players, strong and lean. 'n' is everyone else: officials, coaches, camera crews.
const slim = (f, k) => (x, y, z) => f(x / k, y, z / k) * k;
const LEG_OF = {
  n: leg,
  m: blend(0.03, [leg, egg(0.014, -0.2, 0.042, 0.064, 0.17, 0.053), egg(0.05, -0.23, 0.008, 0.044, 0.17, 0.05), egg(-0.032, -0.35, 0.034, 0.034, 0.066, 0.033), egg(0, -0.21, -0.046, 0.058, 0.16, 0.047), egg(-0.02, -0.59, -0.041, 0.041, 0.098, 0.043), egg(0.023, -0.58, -0.037, 0.038, 0.088, 0.039)]),
  f: slim(blend(0.03, [leg, egg(0.012, -0.19, 0.04, 0.064, 0.17, 0.05), egg(0, -0.18, -0.046, 0.06, 0.16, 0.046), egg(-0.018, -0.59, -0.036, 0.038, 0.1, 0.041)]), 0.92),
};
const sock = (leg) => (x, y, z) => both(leg(x, y, z) - 0.006 - 0.0012 * noise(x * 30, y * 55, z * 30), y + 0.7, 0.008);
const pad = (leg) => (x, y, z) => both(both(leg(x, y, z) - 0.008 - 0.007 * step(0.01, 0.045, z), y + 0.38, 0.012), -(y + 0.54), 0.012);
const shoeSoft = blend(0.035, [egg(0, -0.928, -0.03, 0.037, 0.045, 0.05), cap(0, -0.918, 0, 0.004, -0.94, 0.12, 0.041, 0.034), egg(0.007, -0.943, 0.15, 0.046, 0.029, 0.066), cap(0, -0.9, -0.008, 0, -0.862, -0.01, 0.042)]);
const shoe = (x, y, z) => { const sole = both(shoeSoft(x, y + 0.004, z) - 0.006, y + 0.938, 0.006); return both(min(shoeSoft(x, y, z), sole), -(y + 0.967), 0.006); };
const trouser = (x, y, z) => both(leg(x, y * 0.98, z) + 0.008 - 0.028 * step(-0.04, -0.17, y) - 0.007 * noise(x * 9, y * 13, z * 9 + 3) * step(-0.05, -0.3, y), -(y + 0.915), 0.01);

// ───── arm and hand, outer side towards +x, palm towards -x, thumb towards +z ─────
const armSoft = blend(0.028, [
  cap(0, 0.01, 0, 0, -0.29, 0, 0.044, 0.034), egg(0.014, -0.05, 0, 0.046, 0.088, 0.055), egg(-0.003, -0.175, 0.02, 0.031, 0.085, 0.033), egg(0.005, -0.15, -0.022, 0.034, 0.1, 0.032),
  egg(0, -0.31, -0.008, 0.032, 0.036, 0.034), cap(0, -0.32, 0, 0, -0.585, 0, 0.034, 0.02), egg(0.015, -0.385, 0.01, 0.028, 0.085, 0.031), egg(-0.013, -0.395, -0.002, 0.028, 0.09, 0.031), egg(0, -0.59, 0, 0.019, 0.03, 0.027),
]);
const palm = blend(0.014, [-0.031, -0.0105, 0.0105, 0.03].map((z) => cap(0, -0.6, z * 0.45, 0, -0.69, z, 0.0135, 0.0125)));
const FINGERS = [[-0.032, 0.062], [-0.011, 0.08], [0.011, 0.088], [0.032, 0.078]].flatMap(([z, l]) => [cap(0, -0.69, z, -0.006, -0.69 - l * 0.52, z * 1.12, 0.0105, 0.0094), cap(-0.006, -0.69 - l * 0.52, z * 1.12, -0.022, -0.69 - l, z * 1.17, 0.0094, 0.0078)]);
const thumb = blend(0.012, [cap(-0.002, -0.615, 0.018, -0.01, -0.655, 0.05, 0.0165, 0.0135), cap(-0.01, -0.655, 0.05, -0.014, -0.712, 0.064, 0.0125, 0.009)]);
const armOf = (soft) => (x, y, z) => { let d = soft(x, y, z); if (y > -0.54) return d; d = join(d, palm(x, y, z), 0.022); let f = 1; for (const g of FINGERS) f = min(f, g(x, y, z)); return join(join(d, f, 0.007), thumb(x, y, z), 0.014); };

const ARM_OF = {
  n: armOf(armSoft),
  m: armOf(blend(0.024, [armSoft, egg(0.017, -0.04, 0, 0.053, 0.086, 0.061), egg(-0.005, -0.17, 0.026, 0.037, 0.078, 0.038), egg(0.008, -0.14, -0.029, 0.039, 0.098, 0.037), egg(0.019, -0.38, 0.012, 0.033, 0.085, 0.035), egg(-0.016, -0.39, -0.001, 0.031, 0.085, 0.034)])),
  f: slim(armOf(blend(0.026, [armSoft, egg(0.014, -0.04, 0, 0.048, 0.08, 0.057), egg(-0.004, -0.17, 0.023, 0.033, 0.078, 0.034)])), 0.86),
};

// ───── head, from the top of the neck. The face looks towards +z ─────
const mirror = (f) => (x, y, z) => f(abs(x), y, z);
const skull = blend(0.03, [egg(0, 0.137, -0.014, 0.076, 0.091, 0.097), egg(0, 0.075, 0.026, 0.055, 0.082, 0.066)]);
const jaw = mirror(blend(0.03, [cap(0.045, 0.05, -0.002, 0.018, 0.006, 0.06, 0.021, 0.017), egg(0, 0.001, 0.07, 0.022, 0.017, 0.017)]));
const cheeks = mirror(egg(0.043, 0.084, 0.047, 0.021, 0.016, 0.02)), brow = mirror(cap(0, 0.127, 0.081, 0.042, 0.13, 0.066, 0.012, 0.009));
const nose = mirror(blend(0.012, [cap(0, 0.122, 0.087, 0, 0.083, 0.11, 0.0062, 0.0092), egg(0.0105, 0.078, 0.097, 0.0072, 0.007, 0.011)]));
const lips = mirror(join2(cap(0, 0.0445, 0.0935, 0.022, 0.0405, 0.083, 0.0062, 0.0035), cap(0, 0.0345, 0.0915, 0.019, 0.0375, 0.083, 0.0072, 0.0035)));
function join2(a, b) { return (x, y, z) => min(a(x, y, z), b(x, y, z)); }
const socket = mirror(egg(0.032, 0.11, 0.103, 0.022, 0.0125, 0.0185));
const lid = mirror((x, y, z) => hypot(x - 0.0315, y - 0.1085, z - 0.0745) - 0.0172), slit = mirror((x, y, z) => { const w = 1 - ((x - 0.0315) / 0.0145) ** 2, ey = y - 0.1085 - (x - 0.0315) * 0.06; return max(ey - 0.0046 * w, -ey - 0.0036 * w, 0.07 - z); });
const ear = mirror((x, y, z) => cut(egg(0.079, 0.1, -0.012, 0.011, 0.032, 0.02)(x + (z + 0.012) * 0.3, y, z), egg(0.092, 0.103, -0.006, 0.009, 0.02, 0.011)(x, y, z), 0.006));
const neck = blend(0.03, [cap(0, -0.19, -0.022, 0, 0.03, -0.016, 0.057, 0.05), mirror(cap(0.05, 0.05, -0.02, 0.014, -0.13, 0.032, 0.013)), egg(0, -0.035, 0.036, 0.013, 0.018, 0.013), mirror(cap(0.025, -0.03, -0.03, 0.11, -0.15, -0.03, 0.034))]);
const jawF = mirror(blend(0.03, [cap(0.04, 0.054, -0.002, 0.013, 0.011, 0.06, 0.02, 0.014), egg(0, 0.006, 0.068, 0.016, 0.015, 0.016)])), neckF = slim(neck, 0.86);
const headOf = (jaw, neck, heavy) => (x, y, z) => {
  let d = join(skull(x, y, z), jaw(x, y, z), 0.035); d = join(d, cheeks(x, y, z), 0.03); if (heavy) d = join(d, brow(x, y, z), 0.022); d = cut(d, socket(x, y, z), 0.022);
  d = join(d, nose(x, y, z), 0.012); d = join(d, lips(x, y, z), 0.009); d = cut(join(d, lid(x, y, z), 0.024), slit(x, y, z), 0.0025); d = join(d, ear(x, y, z), 0.008); return join(d, neck(x, y, z), 0.03);
};
const HEAD_OF = { n: headOf(jaw, neck, true), m: headOf(jaw, blend(0.03, [neck, mirror(cap(0.02, -0.02, -0.03, 0.115, -0.14, -0.03, 0.04))]), true), f: headOf(jawF, neckF, false) };
const eyes = mirror((x, y, z) => hypot(x - 0.0315, y - 0.1085, z - 0.0745) - 0.0146);
// Hair is the skull grown outwards, kept behind a hairline, and broken up with noise.
const scalp = (grow, top, rough) => (x, y, z) => {
  const n = fbm(x * 28, y * 14, z * 28), up = step(0.13, 0.22, y), line = 0.172 - step(0.045, -0.03, z) * 0.075 - step(-0.03, -0.09, z) * 0.055 + 0.006 * n; // forehead, sideburn, nape
  return both(skull(x, y, z) - grow - top * up - rough * n * (0.4 + up), line - y - (z > 0.03 ? step(0.05, 0.075, abs(x)) * 0.03 : 0), 0.008);
};
const HAIR = [scalp(0.008, 0.008, 0.004), scalp(0.008, 0.03, 0.013), (x, y, z) => join(scalp(0.008, 0.004, 0.002)(x, y, z), egg(0, 0.225, -0.075, 0.038, 0.034, 0.038)(x, y, z) - 0.004 * fbm(x * 40, y * 40, z * 40), 0.01), null, scalp(0.009, 0.02, 0.009)];
// Women's hair: ponytail, bun, plait, short, and a ponytail with a headband.
const drawn = scalp(0.008, 0.007, 0.003), strandy = (x, y, z) => 0.004 * fbm(x * 40, y * 16, z * 40);
const tail = (x, y, z) => join(join(drawn(x, y, z), egg(0, 0.19, -0.105, 0.026, 0.026, 0.026)(x, y, z), 0.012), blend(0.03, [cap(0, 0.195, -0.118, 0, 0.12, -0.172, 0.021, 0.031), cap(0, 0.12, -0.172, 0, -0.05, -0.178, 0.031, 0.011)])(x, y, z) - strandy(x, y, z), 0.01);
const HAIR_F = [tail, (x, y, z) => join(drawn(x, y, z), egg(0, 0.215, -0.088, 0.041, 0.037, 0.04)(x, y, z) - strandy(x, y, z), 0.01), (x, y, z) => join(drawn(x, y, z), cap(0, 0.12, -0.112, 0, -0.1, -0.135, 0.025, 0.014)(x, y, z) - 0.006 * abs(sin(y * 75 + abs(x) * 40)), 0.012), (x, y, z) => join(scalp(0.016, 0.012, 0.008)(x, y, z), both(egg(0, 0.09, -0.04, 0.092, 0.095, 0.088)(x, y, z) - strandy(x, y, z), z - 0.012 + abs(x) * 0.1, 0.012), 0.012), tail];
const band = (x, y, z) => both(skull(x, y, z) - 0.016, abs(y - 0.166 + z * 0.12) - 0.014, 0.005);

// ───── clothes ─────
const ARM = 0.9, LEG = 0.1, sa = sin(ARM), ca = cos(ARM), sl = sin(LEG), cl = cos(LEG);
const SHOULDER = [0.2, 0.52]; let build = 'n', SX = 0.2; // set while a body is being made
export const SHOULDERS = { n: 0.2, m: 0.209, f: 0.18 };
const HIP = [0.095, -0.06];
const chest = blend(0.07, [egg(0, 0.36, -0.006, 0.158, 0.22, 0.108), mirror(egg(0.068, 0.425, 0.062, 0.08, 0.066, 0.042)), mirror(egg(0.07, 0.44, -0.066, 0.075, 0.11, 0.04)), cap(-0.155, 0.525, -0.01, 0.155, 0.525, -0.01, 0.06), mirror(cap(0.03, 0.592, -0.022, 0.15, 0.545, -0.014, 0.032)), mirror(egg(0.108, 0.33, -0.032, 0.06, 0.16, 0.062)), egg(0, 0.1, 0, 0.138, 0.2, 0.096), egg(0, -0.09, -0.004, 0.168, 0.24, 0.114)]);
const CHEST_OF = {
  n: chest,
  m: blend(0.055, [chest, mirror(egg(0.074, 0.43, 0.07, 0.086, 0.068, 0.046)), mirror(egg(0.118, 0.345, -0.034, 0.064, 0.155, 0.062)), mirror(cap(0.03, 0.602, -0.026, 0.165, 0.548, -0.016, 0.038)), cap(-0.163, 0.525, -0.01, 0.163, 0.525, -0.01, 0.062)]),
  f: blend(0.06, [egg(0, 0.36, -0.006, 0.137, 0.21, 0.098), mirror(egg(0.062, 0.405, 0.062, 0.062, 0.062, 0.046)), mirror(egg(0.064, 0.44, -0.058, 0.066, 0.1, 0.036)), cap(-0.137, 0.525, -0.01, 0.137, 0.525, -0.01, 0.052), mirror(cap(0.03, 0.592, -0.022, 0.13, 0.545, -0.014, 0.028)), mirror(egg(0.088, 0.33, -0.03, 0.05, 0.14, 0.055)), egg(0, 0.12, 0, 0.112, 0.17, 0.084), egg(0, -0.09, -0.004, 0.166, 0.21, 0.115)]),
};
// A shirt without sleeves is cut round the shoulder.
export const HOLE = { m: 0.075, f: 0.064, n: 0.07 };
const hole = Object.fromEntries(Object.entries(HOLE).map(([k, r]) => [k, cap(0, -0.012 - r, 0, 0, -0.5, 0, r)]));
const sleeve = cap(0, 0.01, 0, 0.012, -0.2, 0, 0.062, 0.071);
const shirt = (chest, bare, build, SX) => (x, y, z) => {
  const ax = abs(x) - SX, ay = y - SHOULDER[1], u = ax * ca + ay * sa, v = -ax * sa + ay * ca; // into the arm's own frame
  const body = chest(x, y, z) - 0.012 - (build === 'f' ? 0.017 : 0.013) * step(0.12, -0.05, y);
  let d = both(bare ? cut(body, hole[build](u, v, z), 0.01) : join(body, both(sleeve(u, v, z) + (build === 'f' ? -0.005 : build === 'm' ? -0.005 : 0), -(v + (build === 'f' ? 0.15 : 0.185)), 0.012), 0.05), -(y + 0.135), 0.012);
  d = cut(d, cap(0, 0.61, -0.012, 0, 0.8, 0.02, 0.07)(x, y, z), 0.01);
  // Folds: broad ones pulling across the waist, tighter ones at the armpit and sleeve.
  const slack = 0.35 + step(0.34, 0.05, y) * 0.9 + step(0.12, 0.2, abs(x)) * step(0.3, 0.45, y) * 0.8, ridge = 1 - abs(noise(x * 7 + y * 5, y * 11 - abs(x) * 9, z * 7));
  return d - slack * (build === 'f' ? 0.6 : bare ? 0.8 : 1) * (0.0085 * ridge * ridge - 0.004 + 0.003 * noise(x * 18, y * 24, z * 18));
};
const shorts = (build) => (x, y, z) => {
  if (build === 'f') return shortsF(x, y, z);
  const ax = abs(x) - HIP[0], ay = y - HIP[1], u = ax * cl + ay * sl, v = -ax * sl + ay * cl;
  let d = join(egg(0, -0.02, -0.004, 0.166, 0.13, 0.12)(x, y, z), mirror(egg(0.068, -0.085, -0.058, 0.082, 0.085, 0.07))(x, y, z), 0.05);
  d = join(d, both(cap(0.004, 0, 0, 0.012, -0.3, 0.002, 0.098, 0.115)(u, v, z) - (build === 'm' ? 0.008 : 0), -(v + 0.235), 0.014), 0.045); d = both(d, y - 0.08, 0.02);
  const ridge = 1 - abs(noise(x * 8 + 3, y * 9 + abs(x) * 12, z * 8)); return d - 0.0075 * ridge * ridge * step(0.02, -0.12, y) + 0.002 + 0.01 * step(-0.17, -0.09, y);
};

// Women's shorts are short and close-fitting, as in most national teams.
function shortsF(x, y, z) {
  const ax = abs(x) - HIP[0], ay = y - HIP[1], u = ax * cl + ay * sl, v = -ax * sl + ay * cl;
  let d = join(egg(0, -0.02, -0.004, 0.166, 0.13, 0.115)(x, y, z), mirror(egg(0.066, -0.085, -0.054, 0.08, 0.085, 0.07))(x, y, z), 0.05);
  d = join(d, both(LEG_OF.f(u, v, z) - 0.007, -(v + 0.15), 0.008), 0.03); return both(d, y - 0.08, 0.02) - 0.0018 * noise(x * 14, y * 14, z * 14) + 0.015 * step(-0.12, -0.075, y); // tucked in under the shirt
}

// ───── distance field to triangles (surface nets) ─────
function net(f, [x0, y0, z0, x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, B = 4, val = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  // Blocks that are clearly empty or clearly solid are filled without looking closer.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(x0 + (i + 1.5) * h, y0 + (j + 1.5) * h, z0 + (k + 1.5) * h), far = abs(c) > h * 7 + 0.02;
    for (let c3 = k; c3 < min(k + B, nz); c3++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) val[at(a, b, c3)] = far ? c : f(x0 + a * h, y0 + b * h, z0 + c3 * h);
  }
  const id = new Int32Array(val.length).fill(-1), pos = [], nor = [], idx = [], e = h * 0.35;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2, v0 = val[at(i + a, j + b, k + d)];
      for (let ax = 0; ax < 3; ax++) { if ((c >> ax) & 1) continue; const v1 = val[at(i + a + (ax === 0), j + b + (ax === 1), k + d + (ax === 2))]; if (v0 < 0 === v1 < 0) continue; const t = v0 / (v0 - v1); sx += a + (ax === 0 ? t : 0); sy += b + (ax === 1 ? t : 0); sz += d + (ax === 2 ? t : 0); n++; } }
    if (!n) continue;
    let x = x0 + (i + sx / n) * h, y = y0 + (j + sy / n) * h, z = z0 + (k + sz / n) * h; const slope = () => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
    let g = slope(); const d = clamp(f(x, y, z) / max(g[3], 0.5), -h * 0.5, h * 0.5); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; g = slope();
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  return { pos, nor, idx };
}

// ───── skeleton ─────
// Every bending joint has a helper bone that turns half as far. Skin over the joint follows
// the helper, so elbows, knees and shoulders keep their volume when they fold.
export const BONES = ['pelvis', 'spine', 'head', ...['R', 'L'].flatMap((s) => ['arm', 'armHalf', 'fore', 'foreHalf', 'hand', 'thigh', 'thighHalf', 'shin', 'shinHalf', 'foot'].map((n) => n + s))];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const bindPose = { arm: ARM, leg: LEG };
// Weight along a joint: 0 is all parent, 1 is all child.
const share = (t, parent, half, child) => { t = clamp(t, 0, 1); return t < 0.5 ? [[parent, 1 - 2 * t], [half, 2 * t]] : [[half, 2 - 2 * t], [child, 2 * t - 1]]; };
const armW = (s) => (x, y) => y > -0.2 ? share((0.05 - y) / 0.13, B.spine, B['armHalf' + s], B['arm' + s]) : y > -0.45 ? share((-0.255 - y) / 0.11, B['arm' + s], B['foreHalf' + s], B['fore' + s]) : [[B['fore' + s], 1 - step(-0.565, -0.615, y)], [B['hand' + s], step(-0.565, -0.615, y)]];
const legW = (s) => (x, y) => y > -0.25 ? share((0.05 - y) / 0.17, B.pelvis, B['thighHalf' + s], B['thigh' + s]) : y > -0.75 ? share((-0.385 - y) / 0.15, B['thigh' + s], B['shinHalf' + s], B['shin' + s]) : [[B['shin' + s], 1 - step(-0.875, -0.925, y)], [B['foot' + s], step(-0.875, -0.925, y)]];
const shirtW = (x, y, z) => {
  const s = x < 0 ? 'R' : 'L', ax = abs(x) - SX, ay = y - SHOULDER[1], u = ax * ca + ay * sa, v = -ax * sa + ay * ca, near = step(0.21, 0.05, hypot(u, z)) * step(0.05, 0.21, abs(x));
  const t = clamp((0.085 - v) / 0.2, 0, 1) * near, w = share(t, B.spine, B['armHalf' + s], B['arm' + s]), low = step(0.1, -0.06, y); return low ? [[B.pelvis, low], [B.spine, 1 - low]] : w;
};
const shortsW = (x, y) => { const s = x < 0 ? 'R' : 'L', t = clamp((-0.01 - y) / 0.17, 0, 1) * step(-0.02, 0.05, abs(x)); return share(t, B.pelvis, B['thighHalf' + s], B['thigh' + s]); };

// Which look each piece gets in the shader.
export const PART = { skin: 0, head: 1, shirt: 2, shorts: 3, sock: 4, shoe: 5, pad: 6, hair: 7, eye: 8, band: 9, trouser: 10, arm: 11 };
// Where to move a piece from its own frame to the standing body, and what shades it.
const HEAD = [0, 1.75, 0], SPINE = [0, 1.05, 0], PELVIS = [0, 1.02, 0];
const headW = (x, y) => { const t = step(-0.075, 0.035, y); return [[B.spine, 1 - t], [B.head, t]]; };
const GRADES = { // cell size of each piece, in metres
  close: { limb: 0.012, hand: 0.006, head: 0.0037, cloth: 0.012, shoe: 0.009 },
  fine: { limb: 0.0165, hand: 0.0088, head: 0.0105, cloth: 0.0185, shoe: 0.0135 },
  play: { limb: 0.021, hand: 0.0112, head: 0.0125, cloth: 0.024, shoe: 0.0175 },
  far: { limb: 0.03, hand: 0.018, head: 0.019, cloth: 0.034, shoe: 0.026 },
};
const pieces = new Map(), bodies = new Map();
const once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
const dim = (a, b, v) => 0.35 + 0.65 * step(a, b, v); // soft shadow where cloth meets skin

// who: { hair, official, female, bare }
function bodyGeometry(grade, { hair = 0, official = false, female = false, bare = false }) {
  const kind = official ? 'n' : female ? 'f' : 'm';
  return once(bodies, [grade, hair, kind, bare].join(), () => {
    build = kind; SX = SHOULDERS[build]; const arm = ARM_OF[build], leg = LEG_OF[build], head = HEAD_OF[build], hairs = female && !official ? HAIR_F : HAIR;
    const g = GRADES[grade], out = { pos: [], nor: [], loc: [], part: [], ao: [], si: [], sw: [], idx: [] };
    const add = (name, part, f, box, h, weights, place, shade = () => 1) => {
      const m = once(pieces, grade + kind + name, () => net(f, box, h));
      for (const s of place.limb ? [-1, 1] : [1]) {
        const base = out.pos.length / 3, W = place.limb ? weights(s < 0 ? 'R' : 'L') : weights, [px, py] = place.limb || [0, 0], [ox, oy, oz] = place.at, c = cos(place.tilt || 0), t = sin(place.tilt || 0);
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2], a = m.nor[i], b = m.nor[i + 1];
          out.pos.push((x * c - y * t + px) * s + ox, x * t + y * c + py + oy, z + oz); out.nor.push((a * c - b * t) * s, a * t + b * c, m.nor[i + 2]);
          out.loc.push(x, y, z); out.part.push(part); out.ao.push(shade(x, y, z, a, b));
          const w = W(x, y, z).filter((q) => q[1] > 0.001); for (let q = 0; q < 4; q++) { out.si.push(w[q] ? w[q][0] : 0); out.sw.push(w[q] ? w[q][1] : 0); }
        }
        for (let i = 0; i < m.idx.length; i += 3) s < 0 ? out.idx.push(m.idx[i] + base, m.idx[i + 2] + base, m.idx[i + 1] + base) : out.idx.push(m.idx[i] + base, m.idx[i + 1] + base, m.idx[i + 2] + base);
      }
    };
    const LEGS = { limb: HIP, at: PELVIS, tilt: LEG }, ARMS = { limb: [SX, SHOULDER[1]], at: SPINE, tilt: ARM };
    if (bare) add('armBare', PART.arm, arm, [-0.09, -0.6, -0.09, 0.09, 0.075, 0.09], g.limb, armW, ARMS, (x, y) => dim(0.05, -0.03, y)); else add('arm', PART.arm, arm, [-0.09, -0.6, -0.09, 0.09, build === 'f' ? -0.09 : -0.125, 0.09], g.limb, armW, ARMS, (x, y) => (build === 'f' ? dim(-0.115, -0.2, y) : dim(-0.15, -0.235, y)));
    add('hand', PART.skin, arm, [-0.05, -0.8, -0.055, 0.04, -0.57, 0.09], g.hand, armW, ARMS);
    if (official) add('trouser', PART.trouser, trouser, [-0.13, -0.94, -0.13, 0.13, 0.03, 0.13], g.cloth, legW, LEGS);
    else {
      add('leg', PART.skin, leg, [-0.13, -0.76, -0.13, 0.13, build === 'f' ? -0.05 : -0.12, 0.13], g.limb, legW, LEGS, (x, y) => (build === 'f' ? dim(-0.13, -0.19, y) : dim(-0.18, -0.3, y)));
      add('pad', PART.pad, pad(leg), [-0.1, -0.58, -0.1, 0.1, -0.33, 0.1], g.limb * 0.8, legW, LEGS); add('sock', PART.sock, sock(leg), [-0.08, -0.93, -0.09, 0.08, -0.67, 0.08], g.limb * 0.8, legW, LEGS);
    }
    add('shoe', PART.shoe, shoe, [-0.075, -1, -0.1, 0.08, -0.79, 0.24], g.shoe, legW, LEGS, (x, y) => dim(-0.985, -0.94, y));
    add('shorts', PART.shorts, shorts(build), [-0.28, -0.33, -0.18, 0.28, 0.1, 0.17], g.cloth, shortsW, { at: PELVIS }, (x, y, z, a, b) => (b < -0.6 ? 0.3 : 1) * dim(0.01, -0.09, y) * (0.55 + 0.45 * step(0, 0.05, abs(x) + (y > -0.1 ? 0.05 : 0))));
    add(bare ? 'vest' : 'shirt', PART.shirt, shirt(CHEST_OF[build], bare, build, SX), [-0.44, -0.17, -0.21, 0.44, 0.69, 0.2], g.cloth, shirtW, { at: SPINE }, (x, y, z, a, b) => (b < -0.75 ? 0.35 : 1) * (0.75 + 0.25 * step(0.02, 0.1, hypot(abs(x) - 0.19, y - 0.41))));
    add('head', PART.head, head, [-0.12, -0.17, -0.13, 0.12, 0.25, 0.14], g.head, headW, { at: HEAD }, (x, y, z) => (y < 0 ? 0.45 + 0.55 * step(0.03, -0.045, y) + (z < 0 ? 0.3 : 0) : 1) * dim(-0.16, -0.12, y));
    add('eyes', PART.eye, eyes, [-0.052, 0.09, 0.055, 0.052, 0.128, 0.096], g.head * 0.7, headW, { at: HEAD }, (x, y) => 0.55 + 0.45 * step(0.118, 0.109, y));
    if (hairs[hair]) add('hair' + (hairs === HAIR_F && hair === 4 ? 0 : hair), PART.hair, hairs[hair], [-0.115, hairs === HAIR_F ? -0.13 : 0.02, hairs === HAIR_F ? -0.225 : -0.15, 0.115, 0.3, 0.12], g.head, hairs === HAIR_F ? () => [[B.head, 1]] : headW, { at: HEAD }, (x, y) => dim(0.02, 0.12, y));
    if (hair === 4) add('band', PART.band, band, [-0.11, 0.13, -0.13, 0.11, 0.21, 0.12], g.head, headW, { at: HEAD });
    const geo = new THREE.BufferGeometry(), attr = (n, d, k) => geo.setAttribute(n, new THREE.Float32BufferAttribute(d, k));
    attr('position', out.pos, 3); attr('normal', out.nor, 3); attr('aLoc', out.loc, 3); attr('aPart', out.part, 1); attr('aAo', out.ao, 1); attr('skinWeight', out.sw, 4); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.si, 4)); geo.setIndex(out.idx);
    geo.userData.shared = true; return geo;
  });
}
export { bodyGeometry };

// ───── skin, cloth and hair, all drawn from noise ─────
const HEADV = 'attribute vec3 aLoc; attribute float aPart; attribute float aAo; varying vec3 vLoc; varying vec3 vRest; varying float vPart; varying float vAo;\n' + HANGING;
// Cloth is moved before the skeleton bends the body.
const hung = (v, folds) => (folds ? v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = hungNormal(position, objectNormal, aPart);') : v).replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += hang(position, aPart);');
export const NOISE = `
float ramp(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); } // like smoothstep, but may run downhill on any GPU
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.3 + 3.) * .15; }
// Reads a normal, roughness and occlusion map from whichever side the surface faces most, so no stretching and no seams to cut.
vec4 mapped(sampler2D t, vec3 L, float size, out vec2 dx, out vec2 dy){ vec3 X = dFdx(L), Y = dFdy(L), a = abs(cross(X, Y)); vec2 uv; if (a.x > a.y && a.x > a.z) { uv = L.zy; dx = X.zy; dy = Y.zy; } else if (a.y > a.z) { uv = L.xz; dx = X.xz; dy = Y.xz; } else { uv = L.xy; dx = X.xy; dy = Y.xy; } return textureGrad(t, uv / size, dx / size, dy / size); }
vec3 leaned(vec3 pos, vec3 N, vec2 n, vec2 dx, vec2 dy){ vec3 q0 = dFdx(pos), q1 = dFdy(pos), a = cross(q1, N), b = cross(N, q0), T = a * dx.x + b * dy.x, B = a * dx.y + b * dy.y; float d = max(dot(T, T), dot(B, B)), s = d == 0. ? 0. : inversesqrt(d); return normalize(T * n.x * s + B * n.y * s + N * sqrt(max(0., 1. - dot(n, n)))); }
vec3 bumped(vec3 pos, vec3 N, float h, float side){ vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1) * side; return normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }
`;
// 1 on an arm that wears a sleeve. uSleeve: 1 right arm, 2 left arm, 3 both.
const SLEEVED = '(L.y < -.2 && L.y > -.54 && (uSleeve > 2.5 || (uSleeve > .5 && (uSleeve > 1.5) == (vRest.x > 0.))) ? 1. : 0.)';
const PAINT = `
  vec3 L = vLoc, Q = vRest + uSeed; int part = int(vPart + .5); float worn2 = 0.; if (part == 11) { part = 0; worn2 = ${SLEEVED}; } float px = length(fwidth(vLoc)), fine = 1. - ramp(.0008, .004, px), mid = 1. - ramp(.004, .02, px), near = 1. - ramp(.004, .007, px); // near: close enough to see skin detail
  vec3 col = vec3(.5); float rough = .7, bump = 0., glow = 0., crack = 1.; vec2 lean = vec2(0.), ldx = vec2(0.), ldy = vec2(0.);
  if (part < 2) {
    vec4 map = vec4(.5, .5, .64, .93); if (near > 0.) { map = mix(map, mapped(uSkinMap, L, .12, ldx, ldy), near); lean = (map.rg * 2. - 1.) * 1.3; } crack = map.a; float blotch = near > 0. ? mix(.5, fbm(Q * 13.), near) : .5;
    col = uSkin * (.86 + .28 * blotch); vec3 flush = uSkin * vec3(1.04, .82, .77); float red = .25 * vn(Q * 6.); rough = map.b; glow = 1.;
    if (part == 1) {
      float ax = abs(L.x), ey = L.y - .1085; red += .5 * ramp(.03, .0, length(vec2(ax - .042, (L.y - .075) * 1.2))) + .55 * ramp(.02, .004, length(L.xy - vec2(0., .082))) + .6 * ramp(.07, .08, ax);
      col = mix(col, flush, clamp(red, 0., .75));
      float face = step(.03, L.z), lipH = .0112 * sqrt(max(0., 1. - ax * ax / .00065)), lip = face * ramp(lipH + .0012, lipH - .0014, abs(L.y - .0393)) * step(ax, .0255); col = mix(col, uSkin * vec3(.92, .52, .5), lip * .72); rough = mix(rough, .4, lip);
      col *= 1. - .7 * face * ramp(.026, .021, ax) * ramp(.0021, .0006, abs(L.y - .0393 + ax * ax * 3.));
      float arch = .1315 + .004 * sin(clamp((ax - .012) / .04, 0., 1.) * 3.14) - max(0., ax - .036) * .28, strands = vn(vec3(L.x * 900. + L.y * 500., L.y * 260., 3.));
      col = mix(col, uHair, face * ramp(.0052, .003, abs(L.y - arch)) * ramp(.012, .017, ax) * ramp(.054, .047, ax) * (.6 + .4 * strands));
      col *= 1. - .55 * face * ramp(.0045, .0015, abs(length(vec2((ax - .0315) * .62, ey)) - .0094)) * step(-.003, ey) * ramp(.02, .012, abs(ax - .0315));
      float beard = uBeard * ramp(.066, .035, L.y + max(0., .03 - L.z) * -.6) * ramp(-.03, -.005, L.y) * ramp(-.03, .01, L.z) * (1. - lip); col = mix(col, uHair * .8 + uSkin * .12, beard * (.45 + .55 * mix(.6, step(.42, vn(Q * 1300.)), fine)));
      if (uBald > .5) col = mix(col, uHair * .5 + uSkin * .5, .55 * ramp(.16, .185, L.y + ramp(.04, -.05, L.z) * .09) * (.7 + .3 * vn(Q * 1100.)));
    } else if (worn2 > .5) { float hem = step(-.225, L.y) + step(L.y, -.515); col = mix(uSleeveC, uTrim, hem) * (.86 + .2 * (near > 0. ? vn(Q * 60.) : .5)); rough = .82; glow = 0.; lean = vec2(0.); bump = sin(L.y * 900.) * .0002 * fine; }
    else col = mix(col, flush, clamp(red + .45 * ramp(.06, .0, abs(L.y + .31)) * step(-.5, L.y), 0., .6));
  } else if (part == 2 || part == 3 || part == 10) {
    vec4 map = mapped(uClothMap, L, .24, ldx, ldy); lean = map.rg * 2. - 1.; crack = map.a; float worn = (.86 - map.b) / .16;
    col = part == 2 ? uShirt : part == 3 ? uShorts : uShorts; rough = map.b;
    if (part == 2) {
      float panel = ramp(.122, .127, abs(L.x) + max(0., L.y - .36) * -.4) * step(L.y, .4) * step(abs(L.z), .062); col = mix(col, uTrim, panel);
      vec3 K = L - vec3(0., .61, -.012); K.y = min(K.y, 0.); float collar = ramp(.094, .09, length(K)) * step(.45, L.y); col = mix(col, uTrim, collar); vec2 A = vec2(abs(L.x) - uFit.x, L.y - .52); float cuff = -A.x * .7833 + A.y * .6216; if (uFit.z > .5) { float across = A.x * .6216 + A.y * .7833; vec3 H = vec3(across, cuff > -.012 - uFit.y ? cuff + .012 + uFit.y : 0., L.z); col = mix(col, uTrim, ramp(uFit.y + .012, uFit.y + .009, length(H)) * step(.1, abs(L.x))); } else col = mix(col, uTrim, ramp(uFit.y, uFit.y - .003, cuff) * step(.14, abs(L.x)));
      vec2 uv = vec2((L.z > 0. ? L.x : -L.x) / uFit.w + .5, (L.y - .1) / .46); if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 n = texture2D(uNumber, vec2(uv.x * .5 + (L.z > 0. ? 0. : .5), uv.y)); col = mix(col, n.rgb, n.a * .96); }
      float damp = ramp(.5, .75, near > 0. ? fbm(Q * 8. + 2.) : vn(Q * 8. + 2.)) * ramp(.2, .45, L.y); col *= 1. - .16 * damp; rough -= .12 * damp;
    } else if (part == 3) { float stripe = ramp(.128, .134, abs(L.x) + (L.y + .06) * .35) * step(abs(L.z), .03); col = mix(col, uTrim, stripe * .9); }
    col *= .9 + .16 * worn;
  } else if (part == 4) { float rib = sin(atan(L.x, L.z) * 46.); col = uSock * (.88 + .16 * (near > 0. ? vn(Q * 40.) : .5)); col = mix(col, uTrim, step(abs(L.y + .725), .009)); bump = rib * .0004 * fine; rough = .9; }
  else if (part == 5) { float sole = step(L.y, -.94), mesh = (fine > 0. ? vn(L * 420.) : .5); col = mix(uShoe * (.84 + .2 * mesh), vec3(.82), sole * .9); float swipe = ramp(.006, .003, abs(L.y + .925 - (L.z - .03) * .28)) * ramp(-.03, .0, L.z) * ramp(.1, .08, L.z); col = mix(col, uTrim, swipe * (1. - sole)); col = mix(col, vec3(.55, .42, .26), step(L.y, -.96)); float lace = step(.02, L.z) * step(L.z, .1) * step(abs(L.x - .003), .02) * step(-.925, L.y) * step(.5, fract(L.z * 75.)); col = mix(col, vec3(.9), lace * fine); rough = mix(.7, .45, sole); bump = mesh * .0003 * fine * (1. - sole); }
  else if (part == 6) { col = vec3(.022, .023, .027) * (.8 + .5 * (near > 0. ? vn(Q * 160.) : .5)); rough = .88; bump = fine > 0. ? (vn(Q * 300.) * .0003 + .001 * sin(L.y * 420.) * step(.02, L.z)) * fine : 0.; }
  else if (part == 7) { float strand = mid > 0. ? vn(vec3(atan(L.x, L.z + .02) * 95., L.y * 26. + vn(Q * 30.) * 3., length(L.xz) * 260.)) : .5, clump = near > 0. ? fbm(Q * vec3(60., 22., 60.)) : .5; col = uHair * (.5 + .75 * strand * mid + .5 * clump); rough = .5 + .25 * strand; bump = strand * .0016 * mid + clump * .003 * mid; }
  else if (part == 8) { float r = length(vec2(abs(L.x) - .0315, L.y - .1085)); col = vec3(.6, .57, .54); col = mix(col, uIris * (.6 + .8 * vn(vec3(atan(L.y - .1085, abs(L.x) - .0315) * 9., r * 300., 1.))), ramp(.0068, .0062, r)); col = mix(col, vec3(.004), ramp(.0031, .0026, r)); col *= 1. - .6 * ramp(.0005, 0., abs(r - .0066)); rough = .08; }
  else { col = uTrim * (.85 + .2 * vn(Q * 300.)); rough = .9; }
  float lift = part == 1 ? exp(-dot(vec2(abs(L.x) - .031, (L.y - .1) * 1.15), vec2(abs(L.x) - .031, (L.y - .1) * 1.15)) * 2600.) * step(0., L.z) : 0.; // roof lamps leave eye sockets too dark
  diffuseColor.rgb = clamp(col, .012, .86) * mix(mix(1., vAo, .85), 1.12, lift * .8) * mix(.55, 1., crack); // nothing real is pure black or pure white
  // How much each surface mirrors head-on: skin 2.8%, hair 4.6%, a wet eye 2.5%, cloth and rubber 4%. Cloth also catches light along its edges.
  float mirror = part < 2 && worn2 < .5 ? .028 : part == 7 ? .046 : part == 8 ? .025 : .04, fuzz = part == 2 || part == 3 || part == 10 || part == 4 || part == 9 || worn2 > .5 ? 1. : 0.;
`;
let sheets;
export function playerMaterial(u) {
  sheets ??= { uSkinMap: { value: skin() }, uClothMap: { value: cloth() } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }); // both sides, so a deep crease shows cloth and not a gap
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, sheets);
    s.vertexShader = HEADV + hung(s.vertexShader, true).replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLoc = aLoc; vRest = position; vPart = aPart; vAo = aAo;');
    s.fragmentShader = ('uniform vec3 uSkin, uHair, uShirt, uTrim, uShorts, uSock, uShoe, uIris; uniform vec3 uSleeveC; uniform vec4 uFit; uniform float uSeed, uBeard, uBald, uSleeve; uniform sampler2D uNumber, uSkinMap, uClothMap; varying vec3 vLoc; varying vec3 vRest; varying float vPart; varying float vAo;\n' + s.fragmentShader)
      .replace('void main() {', NOISE + 'void main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (bump != 0.) normal = bumped(-vViewPosition, normal, bump, faceDirection); else if (dot(lean, lean) > 0.) normal = leaned(-vViewPosition, normal, lean, ldx, ldy);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor = vec3(mirror); material.specularColorBlended = vec3(mirror);')
      // Light that enters skin comes out again warmer, most of all at the edges. It is a share of the light that arrives, so skin is dark when the hall is.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float rim = 1. - abs(dot(geometryViewDir, normal)); rim *= rim * rim; vec3 all = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; reflectedLight.indirectDiffuse += all * (glow * vec3(.17, .08, .05) * (1. + 1.5 * rim) + fuzz * .45 * rim); }`);
  };
  m.customProgramCacheKey = () => 'player'; return m;
}

// A plain-coloured version for the mirror image and the shadow, where fine detail cannot be seen.
const FLAT = `
  int part = int(vPart + .5); vec3 L = vLoc, col = part == 11 ? (${SLEEVED} > .5 ? uSleeveC : uSkin) : part < 2 ? uSkin : part == 2 ? uShirt : part == 3 || part == 10 ? uShorts : part == 4 ? uSock : part == 5 ? uShoe : part == 6 ? vec3(.022) : part == 7 ? uHair : part == 8 ? vec3(.1) : uTrim;
  if (part == 2 && abs(L.x) > .124 + max(0., L.y - .36) * .4 && L.y < .4 && abs(L.z) < .062) col = uTrim;
  diffuseColor.rgb = col * vAo;`;
export function plainMaterial(u) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = HEADV + hung(s.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLoc = aLoc; vPart = aPart; vAo = aAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRest = position;');
    s.fragmentShader = 'uniform vec3 uSkin, uHair, uShirt, uTrim, uShorts, uSock, uShoe, uSleeveC; uniform float uSleeve; varying vec3 vLoc; varying vec3 vRest; varying float vPart; varying float vAo;\n' + s.fragmentShader.replace('#include <color_fragment>', FLAT);
  };
  m.customProgramCacheKey = () => 'plain'; return m;
}
