// Makes the surface maps from noise when the game loads: no image files to download.
// A height drawing becomes a normal map (which way each speck faces), next to a
// roughness map (how shiny) and an occlusion map (how much light reaches the cracks).
import * as THREE from 'three';
import { tiled } from './noise.js';

// ───── what materials share with the effects chain ─────
export const MIRRORED = 1, OVERLAY = 3; // drawing layers: things the court reflects, and markers drawn on top
export const court = { uMirror: { value: null }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } }; // the mirror image
export const overlay = { uDepth: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uHide: { value: 0 } }; // how far away the hall is at each pixel
export const light = { uSolid: { value: 1 } };
// Hides a marker behind whatever stands in front of it.
export function behind(m) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, overlay); s.fragmentShader = 'uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uHide;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (uHide > .5 && texture2D(uDepth, gl_FragCoord.xy / uScreen).r < gl_FragCoord.z - .00004) discard;'); }; m.customProgramCacheKey = () => 'behind'; return m;
}
// Marks a material as giving off light, which is what the bloom looks for.
export function glowing(m) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, light); s.fragmentShader = 'uniform float uSolid;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = uSolid;'); }; m.customProgramCacheKey = () => 'glow'; return m;
}

// ───── the maps ─────
const { abs, min, max, floor, sin, PI } = Math;
const step = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, byte = (v) => max(0, min(255, Math.round(v * 255)));
function texture(data, w, h, wrap = THREE.RepeatWrapping) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = wrap; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// surface(u, v) gives [height in metres, occlusion, roughness, tone]. width and depth are the real size of the sheet in metres.
function bake(w, h, width, depth, surface, wrapV = true) {
  const H = new Float32Array(w * h), orm = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i, s = surface(i / w, j / h); H[k] = s[0]; orm[k * 4] = byte(s[1]); orm[k * 4 + 1] = byte(s[2]); orm[k * 4 + 2] = byte(s[3] ?? 0.5); orm[k * 4 + 3] = 255; }
  const row = (j) => (wrapV ? (j + h) % h : max(0, min(h - 1, j))), at = (i, j) => H[row(j) * w + ((i + w) % w)], sx = w / width / 2, sy = h / depth / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (at(i - 1, j) - at(i + 1, j)) * sx, y = (at(i, j - 1) - at(i, j + 1)) * sy, l = Math.hypot(x, y, 1), k = (j * w + i) * 4; nor[k] = byte(x / l / 2 + 0.5); nor[k + 1] = byte(y / l / 2 + 0.5); nor[k + 2] = byte(1 / l / 2 + 0.5); nor[k + 3] = 255; }
  return { normal: texture(nor, w, h), orm: texture(orm, w, h) };
}
// Normal in red and green, roughness in blue, occlusion in alpha: one read per pixel for the players.
function pack({ normal, orm }) {
  const n = normal.image.data, o = orm.image.data, d = new Uint8Array(n.length); for (let i = 0; i < d.length; i += 4) { d[i] = n[i]; d[i + 1] = n[i + 1]; d[i + 2] = o[i + 1]; d[i + 3] = o[i]; } return texture(d, normal.image.width, normal.image.height);
}

// Court boards: two boards long, sixteen wide, with joints, grain and worn varnish.
export const BOARDS = { width: 3.4, depth: 1.44 };
export const boards = () => bake(1024, 512, BOARDS.width, BOARDS.depth, (u, v) => {
  const r = floor(v * 16), shift = tiled(r + 0.5, 0.5, 16, 1, 3), x = (u * 2 + shift * 2) % 2, b = floor(x), tone = tiled(b + r * 2 + 0.01, 0.01, 32, 1, 7), side = min(v * 16 - r, 1 - (v * 16 - r)) * 0.09, end = min(x - b, 1 - (x - b)) * 1.7;
  const gap = max(step(0.0035, 0.001, side), step(0.0045, 0.0015, end)), edge = step(0.012, 0.0, min(side, end)), grain = tiled(u * 24 + tone * 9, v * 256, 24, 256, 1) * 0.6 + tiled(u * 60, v * 128, 60, 128, 2) * 0.4;
  const cup = (tone - 0.5) * (v * 16 - r - 0.5) * 0.00055, wear = tiled(u * 7, v * 3, 7, 3, 5) * 0.6 + tiled(u * 23, v * 11, 23, 11, 6) * 0.4;
  return [grain * 0.00007 + cup - gap * 0.0011 - edge * 0.00018, 1 - gap * 0.75 - edge * 0.12, 0.3 + wear * 0.34 + grain * 0.06 + gap * 0.3, tone * 0.6 + grain * 0.4];
});

// Ball: a cube blown up into a sphere, three strips on each face, a dimpled skin and deep seams.
// face: 0 left and right, 1 top and bottom, 2 front and back. strip: 0 to 2. seam: metres to the nearest edge.
export function panel(u, v) {
  const s = sin(v * PI), d = [-Math.cos(u * PI * 2) * s, Math.cos(v * PI), sin(u * PI * 2) * s], a = d.map(abs), face = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2, m = a[face], k = 4 / PI;
  const flat = (i) => Math.atan(d[i] / m) * k, across = flat([2, 0, 1][face]), along = flat([1, 2, 0][face]), t = (across + 1) * 1.5, strip = min(2, floor(t)), near = min(t - strip, strip + 1 - t) * (2 / 3);
  return { face, strip, seam: min(near, 1 - abs(along)) * (PI / 4) * 0.115 };
}
export const panels = () => bake(1024, 512, 0.72, 0.36, (u, v) => {
  const { seam: near } = panel(u + 1e-5, max(1e-4, v)), seam = step(0.003, 0.0003, near), dimple = tiled(u * 150, v * 75, 150, 75, 4);
  return [dimple * 0.00022 - seam * 0.0013, 1 - seam * 0.6, 0.42 + dimple * 0.16 + seam * 0.2, 0.5];
}, false);

// Skin, 12 cm across: pores, fine creases and beads of sweat.
export const skin = () => pack(bake(512, 512, 0.12, 0.12, (u, v) => {
  const pore = tiled(u * 96, v * 96, 96, 96, 1), crease = 1 - abs(tiled(u * 30, v * 38, 30, 38, 2) * 2 - 1), soft = tiled(u * 14, v * 14, 14, 14, 3), sweat = step(0.62, 0.85, tiled(u * 9, v * 9, 9, 9, 4)) * step(0.45, 0.7, tiled(u * 44, v * 44, 44, 44, 5));
  return [pore * 0.00011 - crease ** 6 * 0.0001 + soft * 0.0002 + sweat * 0.0002, 0.86 + 0.14 * pore, 0.68 - sweat * 0.34 + (pore - 0.5) * 0.12];
}));
// Kit cloth, 24 cm across: a knitted weave with small wrinkles.
export const cloth = () => pack(bake(512, 512, 0.24, 0.24, (u, v) => {
  const knit = sin(u * PI * 2 * 85) * sin(v * PI * 2 * 85), ridge = 1 - (tiled(u * 3, v * 5, 3, 5, 1) * 2 - 1) ** 2, crumple = 1 - (tiled(u * 9, v * 13, 9, 13, 2) * 2 - 1) ** 2, worn = tiled(u * 7, v * 7, 7, 7, 3);
  return [knit * 0.00016 + ridge * 0.0032 + crumple * 0.0006, 0.8 + 0.1 * knit + 0.1 * ridge, 0.86 - worn * 0.16];
}));
