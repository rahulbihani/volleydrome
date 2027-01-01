// Smooth value noise. The same pattern every time for the same input, so nothing flickers.
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const fade = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
export function noise(x, y = 0, z = 0) { // -1 to 1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = fade(x - i), v = fade(y - j), w = fade(z - k);
  const row = (b, c) => mix(hash(i, b, c), hash(i + 1, b, c), u);
  return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w) * 2 - 1;
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.12;
// The same idea on a sheet whose edges join up: px and py are how many cells fit before it repeats.
export function tiled(x, y, px, py, seed = 0) { // 0 to 1
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j), w = (n, p) => ((n % p) + p) % p, at = (a, b) => hash(w(a, px), w(b, py), seed);
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
}
