import { heightAt, xAt, zAt } from './flight.js';
import { library } from './motion.js';
import { BALLS, COURTS } from './cup.js';
// The hall: court, net, stands, crowd, lights, ball, markers and cameras.
import * as THREE from 'three';
import { Athlete, POSES } from './athlete.js';
import { bodyGeometry } from './body.js';
import { BOARDS, MIRRORED, OVERLAY, behind, boards as boardMaps, court, glowing, panels, panel } from './surfaces.js';
import { NET, JUMP_LEAD, WALL, STANDS, side } from './sim.js';
import { flag } from './flags.js';
import { Net } from './cloth.js';
import { SPONSORS, GAME, NUMBERS, RESERVES, ROLES, called } from './data.js';
import { VENUES } from './venues.js';
import { skill } from './skills.js';

export let renderer, scene, camera;
const { sin, cos, PI, max, min, abs, hypot } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => max(a, min(b, v));
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
// Physically based values: a thing is either bare metal or it is not, and brushed metal is about this rough.
const METAL = { metalness: 1, roughness: 0.36 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const box = (w, h, d, m, x, y, z, par = where || scene) => { const e = new THREE.Mesh(BOX, m); e.scale.set(w, h, d); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; par.add(e); return e; };
// GPU instancing: things that share a shape and never move are handed over once, as a list of places, sizes and colours,
// and the graphics chip draws the whole list in one go. Plain materials that differ only in colour share a list too.
const surface = (m) => (m.type === 'MeshStandardMaterial' && !m.map && !m.transparent ? [m.type, m.roughness, m.metalness, m.envMapIntensity, m.side, m.fog].join() : m.uuid);
function instance(root, skip = []) {
  root.updateMatrixWorld(true); const lists = new Map(), home = new THREE.Matrix4().copy(root.matrixWorld).invert(), at = new THREE.Matrix4();
  const look = (o) => { if (skip.includes(o)) return; if (o.isMesh && !o.isInstancedMesh && (o.geometry === BOX || o.userData.same)) { const k = [o.geometry.uuid, surface(o.material), o.castShadow, o.receiveShadow, o.layers.mask].join('|'); lists.has(k) ? lists.get(k).push(o) : lists.set(k, [o]); } o.children.forEach(look); };
  look(root);
  for (const own of lists.values()) {
    const [a] = own; if (own.length < 2) continue; const tinted = own.some((o) => o.material !== a.material), m = new THREE.InstancedMesh(a.geometry, tinted ? a.material.clone() : a.material, own.length); if (tinted) m.material.color.set('#ffffff');
    own.forEach((o, i) => { m.setMatrixAt(i, at.multiplyMatrices(home, o.matrixWorld)); if (tinted) m.setColorAt(i, o.material.color); o.removeFromParent(); });
    m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.layers.mask = a.layers.mask; m.computeBoundingSphere(); root.add(m);
  }
}
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

let sun, crowdMat = { time: { value: 0 }, joy: { value: 0 } }, crowds = [], boards = [], bigScreens, ballMesh, trail, trailPts = [], ui3 = {};
export const COL = ['#ffd21f', '#35d0ff'];

// Softer shadow edges: sixteen looks at the shadow picture per pixel, where three.js takes five.
const F = THREE.ShaderChunk, five = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
F.shadowmap_pars_fragment = F.shadowmap_pars_fragment.replace(five, 'shadow = 0.0; for ( int i = 0; i < SOFT; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, SOFT, phi ) * radius, shadowCoord.z ) ); shadow /= float( SOFT );').replace(/^/, '#define SOFT 16\n');

let fx = null, field;
export const effects = () => fx;
export async function init(el, level, home = 0) {
  library(); // act out the motion library now, so the first run in a match does not wait for it
  try { fx = await import('./effects.js'); } catch (e) { console.warn('Effects did not load, so graphics stay on Low.', e); }
  renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.type = THREE.PCFShadowMap;
  field = new THREE.Group(); // everything that turns round when the teams change ends
  scene = new THREE.Scene(); scene.add(field); scene.background = new THREE.Color('#0a0c11'); scene.fog = new THREE.Fog('#0a0c11', 38, 85);
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140);
  lights(); floor(); net(); furniture(); venue(home); ball(); markers(); makeTags(); makeDust(); reflectives(); instance(scene, [hall, field, show3]); quality(level); reflectHall();
}
let reserves = [], coaches = [], seated = [], kitsNow = null, sharp = 1, limit = 2, slowFor = 0, easy = false, tier = 'low', blurring = true, squad = [], show = [], bench = [];
const detail = () => ({ low: 'far', high: 'play', ultra: 'fine' })[tier];
export const motionBlur = (v) => (blurring = v);
// Low has no finishing step, so the browser grades the canvas there instead: simpler, without tints or darker corners.
const LOOKS = { tv: 'contrast(1.04) saturate(1.04) brightness(.98)', film: 'contrast(1.06) saturate(.8) brightness(.96)', vivid: 'contrast(1.03) saturate(1.22) brightness(.99)' };
let look1 = 'off';
export function colourGrade(name = look1) { look1 = name; fx?.grade(name); renderer.domElement.style.filter = easy ? LOOKS[name] || '' : ''; }
export const level = () => tier;
// low: drawn straight to the screen. high and ultra: drawn off-screen and finished by the effects chain.
export function quality(want) {
  tier = fx ? want : 'low'; easy = tier === 'low'; slowFor = 0;
  if (!easy) { try { fx.setup(tier); } catch (e) { console.warn('Effects could not start, so graphics stay on Low.', e); fx.dispose(); tier = 'low'; easy = true; } } else fx?.dispose(); colourGrade();
  limit = tier === 'ultra' ? 2 : 1.4; netMesh.material.opacity = easy ? 0.85 : 1; renderer.shadowMap.enabled = !easy; sun.castShadow = !easy;
  const map = tier === 'ultra' ? 4096 : 2048; if (sun.shadow.mapSize.x !== map) { sun.shadow.mapSize.set(map, map); sun.shadow.map?.dispose(); sun.shadow.map = null; } sun.shadow.radius = map / 2048 * 5;
  if (easy) camera.layers.enable(OVERLAY); else camera.layers.disable(OVERLAY);
  scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  crowds.forEach((c) => (c.count = easy ? Math.floor(c.userData.n / 2) : c.userData.n)); [...squad, ...reserves].forEach((a) => a?.detail(detail())); resize();
}
// High keeps to about 1.45 million dots a picture, however large the window.
export function resize() { const w = innerWidth, h = innerHeight; sharp = easy ? 1 : max(min(1, devicePixelRatio), min(devicePixelRatio, limit, tier === 'high' ? Math.sqrt(1.45e6 / (w * h)) : 2)); renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (!easy) fx.resize(renderer); }
// What the court mirrors: everything on or beside it, but not the crowd.
function reflectives() { scene.children.forEach((o) => { if (o.isLight || (o.isMesh && !o.isInstancedMesh && !o.userData.dull)) o.layers.enable(MIRRORED); }); }

const SKY = 0.2; // a little general fill: most of the soft light now comes from the picture of the hall
function lights() {
  // A box of glowing panels, used only for reflections and soft fill.
  const s = new THREE.Scene(), p = (w, h, d, c, k, x, y, z, side3) => { const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side3 || THREE.FrontSide })); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); };
  p(50, 24, 40, '#39404d', 0.8, 0, 8, 0, THREE.BackSide); p(50, 0.2, 40, '#8a5a3c', 0.5, 0, -3, 0);
  for (const z of [-9, -3, 3, 9]) p(34, 0.2, 1.3, '#fff6ea', 8, 0, 18, z);
  const g = new THREE.PMREMGenerator(renderer); room = g.fromScene(s, 0.03); scene.environment = room.texture; scene.environmentIntensity = 0.75; g.dispose(); goal = brightness(allRound(s, 128));
  scene.add(sky = new THREE.HemisphereLight('#dfe9ff', '#8a5a3a', SKY));
  sun = new THREE.DirectionalLight('#fff4e4', 2.6); sun.position.set(-7, 20, 9); sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 9.5, bottom: -9.5, near: 8, far: 34 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun);
  back = new THREE.DirectionalLight('#cfe0ff', 1.1); back.position.set(9, 14, -12); scene.add(back);
}

// Shiny things reflect the hall they are in: a small all-round picture taken from above the court each time the hall changes.
// The light falling from above is matched to the room of panels, so every arena is lit equally well.
let room, goal = 1, fill = 0.75;
const EYE = new THREE.Vector3(0, 3.2, 0), LAMP = 32; // on screen the lamps are drawn far dimmer than real ones, or they would blot everything out
function allRound(from, size) { const t = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), c = new THREE.CubeCamera(0.3, 120, t); c.position.copy(EYE); c.layers.enableAll(); c.layers.disable(OVERLAY); c.children.forEach((e) => (e.layers.mask = 1)); c.update(renderer, from); return t; }
function brightness(t) { // light falling on a floor from everything above it
  const n = t.width, px = new Uint16Array(n * n * 4); let sum = 0, all = 0;
  { renderer.readRenderTargetPixels(t, 0, 0, n, n, px, 2); for (let i = 0; i < n * n; i++) { const x = ((i % n) + 0.5) / n * 2 - 1, y = (Math.floor(i / n) + 0.5) / n * 2 - 1, w = (1 + x * x + y * y) ** -2, v = (k) => THREE.DataUtils.fromHalfFloat(px[i * 4 + k]); sum += w * (0.21 * v(0) + 0.72 * v(1) + 0.07 * v(2)); all += w; } }
  t.dispose(); return sum / all;
}
function reflectHall() {
  const was = [scene.environment, scene.environmentIntensity, field.visible, show3.visible, sun.intensity, back.intensity, sky.intensity, court.uMirrorOn.value], lit = lampMat.color.clone(), tone = renderer.toneMapping, skyC = sky.color.clone(), backC = back.color.clone();
  field.visible = show3.visible = false; sun.intensity = 2.6; back.intensity = 1.1; sky.intensity = 0.55; sky.color.set('#dfe9ff'); back.color.set('#cfe0ff'); court.uMirrorOn.value = 0; lampMat.color.set(now.lamp).multiplyScalar(LAMP); renderer.toneMapping = THREE.NoToneMapping; scene.environment = null;
  const t = allRound(scene, 128), g = new THREE.PMREMGenerator(renderer), made = g.fromCubemap(t.texture); g.dispose(); fill = 0.62 * min(2.5, max(0.3, goal / brightness(t)));
  [scene.environment, scene.environmentIntensity, field.visible, show3.visible, sun.intensity, back.intensity, sky.intensity, court.uMirrorOn.value] = was; lampMat.color.copy(lit); sky.color.copy(skyC); back.color.copy(backC); renderer.toneMapping = tone;
  room.dispose(); room = made; scene.environment = room.texture; scene.environmentIntensity = fill * lerp(1, 0.08, 1 - dim);
}

// ───── the light show before a match ─────
// The hall goes dark blue, beams sweep up from behind the boards, the lines glow and phones twinkle in the stands.
// Plain see-through shapes, so it looks the same on every graphics level.
let sky, back, show3, dim = 1, dimTo = 1, lampMat;
export const houseLights = (on, now) => { dimTo = on ? 1 : 0; if (now) dim = dimTo; };
function lightShow(seats) {
  show3 = new THREE.Group(); show3.visible = false; scene.add(show3); show3.beams = [];
  const fade = canvas(8, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(0.35, '#16203c'); g.addColorStop(1, '#cfe0ff'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const add = (o) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...o }), cone = new THREE.CylinderGeometry(0.85, 0.05, 15, 20, 1, true); cone.translate(0, 7.5, 0);
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(cone, add({ map: fade, side: THREE.DoubleSide, opacity: 0.4 })); m.position.set(-13.5 + i * 3, 1, -10.4); m.userData.dull = true; show3.add(m); show3.beams.push(m); }
  const line = add({ color: '#9fd8c8', opacity: 0.8 }); for (const [w, d, x, z] of [[18, 0.07, 0, -4.46], [18, 0.07, 0, 4.46], [0.07, 9, -8.96, 0], [0.07, 9, 8.96, 0], [0.07, 9, -3, 0], [0.07, 9, 3, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), line); m.rotation.x = -PI / 2; m.position.set(x, 0.012, z); show3.add(m); }
  const pos = [], ph = []; seats.forEach((s, i) => { if (i % 23) return; pos.push(s.p[0], s.p[1] + 0.95, s.p[2]); ph.push(Math.random() * 6.28); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1));
  show3.phones = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 } }, vertexShader: 'attribute float ph; uniform float uT; varying float vA; void main() { vA = smoothstep(.1, .9, sin(uT * 1.7 + ph * 5.)); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = max(2., 90. / -p.z); }', fragmentShader: 'uniform float uK; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.8, .9, 1.) * max(0., 1. - d) * vA * uK, 1.); }' })); show3.phones.frustumCulled = false; show3.add(show3.phones);
}
function drawShow(time, real) {
  if (dim !== dimTo) dim = dimTo > dim ? min(dimTo, dim + real * 0.9) : max(dimTo, dim - real * 0.9); else if (dim === 1 && !show3.visible) return;
  const d = 1 - dim; show3.visible = d > 0.01; sun.intensity = 2.6 * lerp(1, 0.05, d); back.intensity = lerp(1.1, 0.35, d); sky.intensity = lerp(SKY, 0.5, d); sky.color.set('#dfe9ff').lerp(tint.set('#2a48ff'), d); back.color.set('#cfe0ff').lerp(tint, d); scene.environmentIntensity = fill * lerp(1, 0.08, d); lampMat.color.set(now.lamp).multiplyScalar(lerp(4, 0.12, d)); roofMat?.color.setScalar(lerp(0.55, 0.05, d));
  show3.beams.forEach((m, i) => { m.rotation.z = sin(time * 0.7 + i * 0.9) * 0.42; m.rotation.x = 0.12 + sin(time * 0.5 + i * 1.7) * 0.22; m.material.opacity = 0.45 * d; }); show3.phones.material.uniforms.uT.value = time; show3.phones.material.uniforms.uK.value = d;
}
const tint = new THREE.Color();

const W = STANDS.x * 2, D = STANDS.z * 2;
const courtSkin = (n) => canvas(Math.round(W * 60), Math.round(D * 60), (c, w, h) => {
    const S = 60; // pixels per metre
    const X = (m) => (m + W / 2) * S, Z = (m) => (m + D / 2) * S, area = (color, x, z) => { c.fillStyle = color; c.fillRect(X(-x), Z(-z), 2 * x * S, 2 * z * S); };
    const own = n === 0 && now.floor, { colors: [around, back, front], band } = own ? { colors: now.floor, band: now.band } : COURTS[n];
    area('#1d3a78', W / 2, D / 2); area('#16305f', WALL.x + 0.12, WALL.z + 0.12); // blue carpet outside the boards
    area(around, WALL.x, WALL.z); area(band, 11.2, 6.6); area(back, 9, 4.5); area(front, 3, 4.5);
    c.fillStyle = '#fff'; const L = 0.05 * S, line = (x, z, lw, lh) => c.fillRect(X(x), Z(z), lw, lh); // lines 5 cm wide, inside the court
    line(-9, -4.5, 18 * S, L); line(-9, 4.45, 18 * S, L); for (const x of [-9, 8.95, -3, 2.95, -0.025]) line(x, -4.5, L, 9 * S);
    for (const x of [-3, 2.95]) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) line(x, s > 0 ? 4.7 + i * 0.35 : -4.85 - i * 0.35, L, 0.15 * S); // the attack line carries on in dashes
    for (const x of [-9.35, 9.2]) for (const z of [-4.5, 4.45]) line(x, z, 0.15 * S, L); // edges of the service zone
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = parseInt(band.slice(1, 3), 16) * 0.3 + parseInt(band.slice(3, 5), 16) * 0.59 + parseInt(band.slice(5, 7), 16) * 0.11 > 165 ? 'rgba(20,24,40,.88)' : 'rgba(255,255,255,.92)'; c.font = `900 ${1.05 * S}px Anybody, "Arial Black", sans-serif`;
    c.fillText(GAME, X(0), Z(5.72)); c.fillText(GAME, X(0), Z(-5.6)); c.font = `800 ${0.8 * S}px Anybody, sans-serif`;
    for (const s of [-1, 1]) { c.save(); c.translate(X(10.2 * s), Z(0)); c.rotate((-s * PI) / 2); c.fillText(SPONSORS[s > 0 ? 0 : 4], 0, 0); c.restore(); }
    // an invented emblem in the middle, as at finals: a ball in a ring
    c.save(); c.translate(X(0), Z(0)); c.globalAlpha = 0.5; c.strokeStyle = band; c.lineWidth = 0.1 * S; c.beginPath(); c.arc(0, 0, 1.55 * S, 0, 7); c.stroke(); for (let i = 0; i < 3; i++) { c.rotate((PI * 2) / 3); c.beginPath(); c.arc(1.1 * S, 0, 1.35 * S, 2.2, 4.1); c.stroke(); } c.restore();
  });
export function courtStyle(n) { const old = woodMat.map; woodMat.map = courtSkin(n); woodMat.map.anisotropy = old.anisotropy; old.dispose(); }
function floor() {
  const tex = courtSkin(0);
  // Varnished boards: noise-made normal, roughness and occlusion maps under a clear coat, with the mirror image on top.
  const maps = boardMaps(); for (const t of [maps.normal, maps.orm]) { t.repeat.set(W / BOARDS.width, D / BOARDS.depth); t.anisotropy = 16; }
  const wood = (woodMat = new THREE.MeshPhysicalMaterial({ map: tex, normalMap: maps.normal, roughnessMap: maps.orm, aoMap: maps.orm, roughness: 1, envMapIntensity: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.22 }));
  wood.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, court);
    s.vertexShader = 'varying vec2 vSpot; varying vec4 vMirror; uniform mat4 uMirrorMatrix;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSpot = position.xy; vMirror = uMirrorMatrix * modelMatrix * vec4(position, 1.);');
    s.fragmentShader = 'varying vec2 vSpot; varying vec4 vMirror; uniform sampler2D uMirror; uniform float uMirrorOn;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n  vec3 board = texture2D(roughnessMap, vRoughnessMapUv).rgb; float carpet = max(step(${WALL.x + 0.12}, abs(vSpot.x)), step(${WALL.z + 0.12}, abs(vSpot.y))); diffuseColor.rgb *= mix((.86 + .26 * board.b) * mix(.5, 1., board.r), 1., carpet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .95, carpet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal, normalize(vNormal), carpet));')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.clearcoat *= 1. - carpet;')
      .replace('#include <opaque_fragment>', `if (uMirrorOn > .5) {
    vec2 at = vMirror.xy / vMirror.w + (normal - normalize(vNormal)).xy * .05; float facing = clamp(dot(normalize(vViewPosition), normal), 0., 1.), shine = .16 + .6 * pow(1. - facing, 3.), worn = roughnessFactor;
    vec4 image = textureLod(uMirror, at, 1. + worn * 3.) * .6 + textureLod(uMirror, at, 2.5 + worn * 3.) * .4; outgoingLight = mix(outgoingLight, image.rgb / max(image.a, .001), image.a * shine * (1.15 - worn) * (1. - carpet));
  }
#include <opaque_fragment>`);
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), wood); m.userData.dull = true; m.rotation.x = -PI / 2; m.receiveShadow = true; scene.add(m);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), std('#15181f', { roughness: 0.9 })); out.rotation.x = -PI / 2; out.position.y = -0.03; out.userData.dull = true; scene.add(out);
}

let netMesh, woodMat;
function net() {
  const mesh = canvas(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = 'rgba(12,13,16,.95)'; c.lineWidth = 9; c.strokeRect(0, 0, 64, 64); }, true); mesh.repeat.set(95, 9);
  const geo = new THREE.PlaneGeometry(9.5, 0.93, 40, 6); geo.rotateY(PI / 2);
  netMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, opacity: 0.85, depthWrite: false, roughness: 0.95 })); netMesh.position.set(0, NET - 0.535, 0); scene.add(netMesh);
  const tape = std('#f7f7f5', { roughness: 0.6 }); box(0.03, 0.075, 9.5, tape, 0, NET - 0.037, 0); box(0.02, 0.05, 9.5, tape, 0, NET - 1, 0);
  const pad = new THREE.MeshPhysicalMaterial({ color: '#ffd21f', roughness: 0.6, clearcoat: 0.7, clearcoatRoughness: 0.18 }), steel = std('#c4c7ca', METAL);
  const pole = new THREE.CylinderGeometry(0.055, 0.055, 2.55, 16), wrap = new THREE.CylinderGeometry(0.17, 0.17, 1.9, 40);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(pole, steel); post.position.set(0, 1.275, 5.35 * s); post.castShadow = post.userData.same = true; scene.add(post);
    const p = new THREE.Mesh(wrap, pad); p.position.set(0, 0.95, 5.35 * s); p.castShadow = p.userData.same = true; scene.add(p);
    for (const y of [NET - 0.04, NET - 1]) box(0.012, 0.012, 0.6, steel, 0, y, 5.05 * s);
    for (let i = 0; i < 9; i++) box(0.022, 0.2, 0.022, i % 2 ? tape : std('#d3202e'), 0, NET - 0.9 + i * 0.2, 4.54 * s);
  }
}
// The net is a sheet of cloth. It gives where the ball hits it, and the wave runs out to the cords and dies away.
const mesh3 = new Net(9.5, 0.93), inNet = { x: 0, y: 0, z: 0, r: 0.105 }; export const shakeNet = (v, y = NET - 0.4, z = 0, o = 1) => mesh3.hit(v, y - (NET - 0.535), z * turnedRound, o * turnedRound); // the net stays put when the teams change ends
// A ball flattens against whatever it hits, more the harder it hits.
let flat = 0; const flatN = new THREE.Vector3(); export const dent = (v, x, y, z) => { flat = min(0.2, v * 0.011); flatN.set(x, y, z); };

const person = (kit, look, pose, x, z, ry, y = 0, num = '', grade = 'far', who = {}) => { const a = new Athlete(kit, num, look, num === '', grade, who); a.root.position.set(x, y, z); a.root.rotation.y = ry; a.apply({ ...pose }, 1); a.p = {}; a.apply({ ...pose }, 1); scene.add(a.root); return a; };
function furniture() {
  const ref = { body: '#f3f4f6', shorts: '#16181d', trim: '#16181d', shoe: '#16181d' }, steel = std('#dfe1e3', METAL), pad = std('#ffd21f');
  // first referee, up on the stand
  box(0.9, 0.08, 0.8, steel, 0, 1.1, -6.35); for (const x of [-0.4, 0.4]) for (const z of [-6.7, -6]) box(0.05, 1.1, 0.05, steel, x, 0.55, z); box(0.95, 0.95, 0.09, pad, 0, 0.55, -5.93);
  person(ref, 1, POSES.stand, 0, -6.35, 0, 1.14);
  person(ref, 5, POSES.stand, -10.4, -5.4, PI / 2.6); person(ref, 2, POSES.stand, 10.4, 5.4, -PI / 1.6);
  // Outside the boards, against the stands: team benches, the scorers' table and camera crews.
  const seat = std('#2a2f3a'), cloth = std('#16305f', { roughness: 0.9 }), dark = std('#15171c', { roughness: 0.5 });
  for (const s of [-1, 1]) { box(6.4, 0.1, 0.45, seat, 7.2 * s, 0.44, -11.55); box(6.4, 0.4, 0.05, seat, 7.2 * s, 0.75, -11.76); }
  box(4.6, 0.75, 0.6, cloth, 0, 0.375, -11.25); for (const x of [-1.5, 0, 1.5]) { box(0.42, 0.28, 0.03, dark, x, 0.9, -11.2); person({ ...ref, body: '#26324a' }, 3 + x * 2, POSES.sit, x, -11.75, 0); }
  for (const [x, z] of [[-17, -10.9], [17, -10.9], [17, 10.9]]) {
    const ry = Math.atan2(-x, -z), dx = sin(ry), dz = cos(ry); for (let i = 0; i < 3; i++) { const a = ry + (i * PI * 2) / 3, leg = box(0.035, 1.5, 0.035, dark, x + dx * 0.55 + sin(a) * 0.22, 0.72, z + dz * 0.55 + cos(a) * 0.22); leg.rotation.set(-cos(a) * 0.28, 0, sin(a) * 0.28); }
    box(0.24, 0.3, 0.62, dark, x + dx * 0.55, 1.58, z + dz * 0.55).rotation.y = ry; person({ body: '#1b1d23', shorts: '#1b1d23', trim: '#3a3f4a', shoe: '#101114' }, 4, { ...POSES.stand, lx: -1.2, rx: -1.2, le: -0.7, re: -0.7 }, x - dx * 0.1, z - dz * 0.1, ry);
  }
  // Advertising screens on all four sides, leaning back a little. The same moving strip runs round the bowl.
  strip = canvas(4096, 128, () => {}, true); drawStrip();
  const led = (len, h, y, x, z, ry, solid) => {
    const t = strip.clone(); t.repeat.x = (len / 34) * (0.92 / h); const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), glowing(new THREE.MeshBasicMaterial({ map: t, color: solid ? '#cfd3da' : '#e6e6e6' }))); m.position.set(0, y, 0); if (solid) m.rotation.x = -0.1; m.layers.enable(MIRRORED); g.add(m); boards.push(t);
    if (solid) { const b = box(len, WALL.h, 0.14, dark, 0, WALL.h / 2, -0.13, g); b.layers.enable(MIRRORED); }
  };
  for (const s of [-1, 1]) { led(WALL.x * 2, 0.92, 0.5, 0, s * WALL.z, s > 0 ? PI : 0, true); led(WALL.z * 2, 0.92, 0.5, s * WALL.x, 0, (-s * PI) / 2, true); const q = LOWER * STANDS.run - 0.25; led((STANDS.x + q) * 2, 0.7, RIBBON, 0, s * (STANDS.z + q), s > 0 ? PI : 0); led((STANDS.z + q) * 2, 0.7, RIBBON, s * (STANDS.x + q), 0, (-s * PI) / 2); }
}
// Invented sponsors between the two countries' names and flags, on dark blue.
let strip, stripFor = 0;
function drawStrip(kits) {
  const c = strip.image.getContext('2d'), w = 4096, h = 128, job = ++stripFor, items = [GAME, SPONSORS[0], 0, SPONSORS[1], SPONSORS[2], 1, SPONSORS[3], GAME, SPONSORS[4], 0, SPONSORS[5], 1], cw = w / items.length;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  items.forEach((t, i) => {
    const k = kits && typeof t === 'number' ? kits[t] : null, x = i * cw; c.fillStyle = k ? k.body : i % 4 === 1 ? '#e8ecf2' : i % 3 ? '#0d1c40' : '#16357a'; c.fillRect(x, 0, cw, h); c.fillStyle = k ? k.ink : i % 4 === 1 ? '#0d1c40' : '#fff'; c.font = '800 52px Anybody, sans-serif';
    c.fillText(k ? k.name : typeof t === 'number' ? GAME : t, x + cw / 2 + (k ? 52 : 0), h / 2 + 4, cw - (k ? 150 : 40));
    if (k) { const img = new Image(); img.onload = () => { if (job !== stripFor) return; c.drawImage(img, x + 16, 34, 90, 60); fresh(); }; img.src = 'data:image/svg+xml,' + encodeURIComponent(flag(k.code).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="120"')); }
  });
  const fresh = () => { strip.needsUpdate = true; boards.forEach((t) => (t.needsUpdate = true)); }; fresh();
}

function join(list) {
  const pos = [], nor = [], idx = [];
  for (const g of list) { const n = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) idx.push(i + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// The bowl: a lower tier all the way round the walkway, a ring of light, an upper tier, and the roof.
let now = VENUES[0], UPPER = now.upper;
const LOWER = 9, TOP = STANDS.first + LOWER * STANDS.rise, RIBBON = TOP + 0.75, HIGH = TOP + 1.5, STEEP = 0.62;
// How high the seats are at a distance out from the edge of the walkway.
const seatsAt = (d) => { if (d < 0) return 0; const r = Math.floor(d / STANDS.run); return r < LOWER ? STANDS.first + r * STANDS.rise : HIGH + min(UPPER, r - LOWER) * STEEP; };
export const seatHeight = (x, z) => seatsAt(max(abs(x) - STANDS.x, abs(z) - STANDS.z));
// Everything here is taken down and built again when another arena is chosen.
let hall = null, where = null, hallNo = -1;
export function venue(n) {
  if (n === hallNo) return; const first = hallNo < 0; hallNo = n; now = VENUES[n]; UPPER = now.upper;
  if (hall) { hall.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== BOX) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); hall.removeFromParent(); show3.removeFromParent(); show3.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
  hall = where = new THREE.Group(); scene.add(hall); crowds.length = 0; stands(); where = null; instance(hall);
  if (!first) { crowds.forEach((c) => (c.count = easy ? Math.floor(c.userData.n / 2) : c.userData.n)); if (kitsNow) { dressCrowd(kitsNow); bigScreen(kitsNow, [0, 0]); } reflectHall(); }
}
// Roofs, as one curved sheet with its ribs drawn on. All are looked at from below.
function roof() {
  const V = now, N = V.ribs, top = HIGH + UPPER * STEEP; if (V.roof === 'truss') return;
  const round = V.roof === 'dome' || V.roof === 'saucer', map = canvas(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8a8a8a'); c.fillStyle = V.tone; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'multiply'; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; c.strokeStyle = V.line;
    for (let i = 0; i <= N; i++) { c.globalAlpha = 0.75; c.lineWidth = V.ribs > 50 ? 4 : 6; c.beginPath(); c.moveTo((i / N) * w, 0); c.lineTo((i / N) * w, h); c.stroke(); if (V.roof === 'dome' || V.roof === 'pyramid') { c.globalAlpha = 0.3; c.lineWidth = 2.5; c.beginPath(); for (let k = 0; k < 10; k++) { c.moveTo((i / N) * w, (k / 10) * h); c.lineTo(((i + (k % 2 ? 1 : -1)) / N) * w, ((k + 1) / 10) * h); } c.stroke(); } }
    c.globalAlpha = 0.5; c.lineWidth = 5; for (let k = 0; k <= 7; k++) { c.beginPath(); c.moveTo(0, (k / 7) * h); c.lineTo(w, (k / 7) * h); c.stroke(); }
  });
  let geo; if (round) { const R = 46, rise = V.roof === 'dome' ? 15 : 6, l = []; for (let i = 0; i <= 16; i++) { const u = i / 16; l.push(new THREE.Vector2(2.4 + (R - 2.4) * u, top + 1 + rise * (V.roof === 'dome' ? Math.sqrt(1 - u * u * 0.98) : 1 - u))); } geo = new THREE.LatheGeometry(l, 64); }
  else if (V.roof === 'pyramid') { geo = new THREE.ConeGeometry(50, 27, 4, 1, true); geo.rotateY(PI / 4); geo.translate(0, top + 13.5, 0); }
  else { geo = new THREE.PlaneGeometry(76, 60, 30, 1); geo.rotateX(PI / 2); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 16.6 + (V.roof === 'dip' ? (p.getX(i) / 30) ** 2 * 5 : 1.5)); }
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false, color: '#8c8c8c' })); m.userData.dull = true; hall.add(m); roofMat = m.material;
  if (round) { const o = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.5, 40), glowing(new THREE.MeshBasicMaterial({ color: new THREE.Color(V.lamp).multiplyScalar(1.6), fog: false }))); o.position.y = top + 1 + (V.roof === 'dome' ? 15 : 6); o.userData.dull = true; hall.add(o); }
}
let roofMat = null;
function stands() {
  roofMat = null; roof();
  const navy = std('#152a57', { roughness: 0.85 }), wall = std('#0f1420', { roughness: 0.95 }), rail = std('#c4c7ca', METAL), black = std('#0b0c10', { roughness: 0.8 }), o = new THREE.Object3D(), c = new THREE.Color(), steps = [], seats = [], TUNNEL = 12.2;
  for (const [half, off, ry] of [[STANDS.x, STANDS.z, 0], [STANDS.x, STANDS.z, PI], [STANDS.z, STANDS.x, PI / 2], [STANDS.z, STANDS.x, -PI / 2]]) {
    const g = new THREE.Object3D(); g.rotation.y = ry; g.position.set(-sin(ry) * off, 0, -cos(ry) * off); g.updateMatrixWorld(); const at = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z)), long = half === STANDS.x, tunnel = (x, r) => r < 4 && (long ? abs(abs(x) - TUNNEL) < 1.6 : abs(x) < 1.6);
    const slab = (len, h, d, y, z, tone) => { steps.push([at(0, y, z), len, h, d, ry, tone]); };
    for (let r = 0; r < LOWER + UPPER; r++) {
      const up = r >= LOWER, y = seatsAt(r * STANDS.run + 0.01), len = (half + r * STANDS.run) * 2, rise = up ? STEEP : STANDS.rise; slab(len + STANDS.run * 2, rise + 0.1, STANDS.run, y - rise / 2, -(r + 0.5) * STANDS.run, now.seats[up ? 1 : 0]);
      for (let i = 0, n = Math.floor(len / 0.56); i < n; i++) { const x = (i - n / 2 + 0.5) * 0.56; if (abs(((x + 100) % 8.4) - 4.2) < 0.5 || tunnel(x, r) || Math.random() > now.full) continue; seats.push({ p: at(x + (Math.random() - 0.5) * 0.1, y, -r * STANDS.run - 0.45).toArray(), ry, r }); }
    }
    slab(half * 2, STANDS.first, 0.2, STANDS.first / 2, 0.02, '#132a5c'); slab((half + LOWER * STANDS.run) * 2, HIGH - TOP + 0.3, 0.3, (TOP + HIGH) / 2 - 0.1, -LOWER * STANDS.run - 0.1, now.wall); slab((half + (LOWER + UPPER) * STANDS.run) * 2, 7, 0.4, HIGH + UPPER * STEEP + 2, -(LOWER + UPPER) * STANDS.run - 0.3, now.wall);
    const add = (w, h, d, m, x, y, z) => { const e = box(w, h, d, m, ...at(x, y, z).toArray()); e.rotation.y = ry; e.castShadow = false; e.userData.dull = true; return e; };
    add(half * 2, 0.05, 0.05, rail, 0, 1.75, 0.02); add(half * 2, 0.05, 0.05, rail, 0, 1.4, 0.02); add((half + LOWER * STANDS.run) * 2, 0.05, 0.05, rail, 0, HIGH + 0.75, -LOWER * STANDS.run - 0.05);
    for (const x of long ? [-TUNNEL, TUNNEL] : [0]) { add(3, 2.5, 3.3, black, x, 1.25, -1.6); add(3.5, 0.85, 3.5, navy, x, 2.9, -1.6); const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), glowing(new THREE.MeshBasicMaterial({ map: canvas(512, 96, (q, w, h) => { q.fillStyle = now.band || '#16357a'; q.fillRect(0, 0, w, h); q.fillStyle = 'rgba(0,0,0,.35)'; q.fillRect(0, 0, w, h); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '800 58px Anybody, sans-serif'; q.font = '800 44px Anybody, sans-serif'; q.fillText(now.name, w / 2, h / 2 + 3, w - 24); }) }))); sign.position.copy(at(x, 2.9, 0.17)); sign.rotation.y = ry; sign.userData.dull = true; hall.add(sign); }
  }
  const slabs = new THREE.InstancedMesh(BOX, wall.clone(), steps.length); slabs.material.color.set('#ffffff'); steps.forEach(([p, w, h, d, ry, tone], i) => { o.position.copy(p); o.rotation.set(0, ry, 0); o.scale.set(w, h, d); o.updateMatrix(); slabs.setMatrixAt(i, o.matrix); slabs.setColorAt(i, c.set(tone)); }); slabs.frustumCulled = false; slabs.receiveShadow = false; hall.add(slabs);
  seats.sort(() => Math.random() - 0.5);
  // Spectators sway on their own, and jump when something happens. Fans near the front hold up cards.
  const alive = (m, card) => { m.onBeforeCompile = (s) => { s.uniforms.uT = crowdMat.time; s.uniforms.uJ = crowdMat.joy; s.vertexShader = 'uniform float uT, uJ;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1 + instanceMatrix[3].y * 5.7;
    transformed.y += abs(sin(uT * (5.0 + fract(ph) * 3.0) + ph)) * uJ * 0.28 + sin(uT * 1.3 + ph) * 0.012${card ? ' - .5 * (1. - smoothstep(.04, .35, uJ * (.6 + fract(ph * 1.7))))' : ''};`); }; if (card) m.customProgramCacheKey = () => 'card'; return m; };
  const torso = new THREE.CapsuleGeometry(0.2, 0.36, 2, 8); torso.scale(1, 1, 0.72); torso.translate(0, 0.42, 0);
  const head = new THREE.SphereGeometry(0.115, 8, 6); head.scale(0.9, 1.12, 1); head.translate(0, 0.95, 0.02);
  const arm = new THREE.CapsuleGeometry(0.055, 0.4, 1, 5); arm.rotateX(-0.9); arm.translate(0.22, 0.5, 0.14);
  const body = join([torso, arm, arm.clone().translate(-0.44, 0, 0)]), skin = ['#8d5a3b', '#c98d62', '#e3b18c', '#5f3a26', '#f0c5a3'];
  // Further back, where nobody can tell, people are much simpler.
  const plain = join([new THREE.CylinderGeometry(0.21, 0.17, 0.5, 7, 1).translate(0, 0.55, 0), new THREE.CylinderGeometry(0.08, 0.21, 0.09, 7, 1).translate(0, 0.845, 0), new THREE.BoxGeometry(0.36, 0.2, 0.42).translate(0, 0.24, 0.16)]); plain.scale(1, 1, 0.8); const dot = new THREE.SphereGeometry(0.125, 5, 4); dot.translate(0, 0.95, 0.02);
  crowds.shirts = []; crowds.cards = []; const cloth = alive(std('#ffffff', { roughness: 0.9, envMapIntensity: 0.4 })), face = alive(std('#ffffff', { roughness: 0.8, envMapIntensity: 0.4 })), paper = alive(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide }), true);
  const sheet = new THREE.PlaneGeometry(0.46, 0.34); sheet.rotateX(-0.25); sheet.translate(0, 1.32, 0.22);
  const batch = (own, geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, own.length); own.forEach((s, i) => { o.position.set(...s.p); o.rotation.set(0, s.ry, 0); o.scale.setScalar(0.92 + (i % 9) * 0.02); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(skin[(i * 7) % 5])); }); m.userData.n = own.length; m.userData.seats = own; m.computeBoundingSphere(); hall.add(m); crowds.push(m); list?.push(m); };
  // One batch per side and tier, so the stands behind the camera cost nothing.
  for (const ry of new Set(seats.map((s) => s.ry))) {
    const own = seats.filter((s) => s.ry === ry), near = own.filter((s) => s.r < 3), far = own.filter((s) => s.r >= 3 && s.r < LOWER), top = own.filter((s) => s.r >= LOWER);
    batch(near, body, cloth, crowds.shirts); batch(near, head, face); for (const l of [far, top]) { batch(l, plain, cloth, crowds.shirts); batch(l, dot, face); }
    batch(own.filter((s, i) => s.r < LOWER && i % 5 < 2), sheet, paper, crowds.cards);
  }
  lightShow(seats);
  const plate = canvas(1536, 192, (q, w, h) => { q.clearRect(0, 0, w, h); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '900 120px Anybody, "Arial Black", sans-serif'; q.fillText(now.name, w / 2, h / 2 + 6, w - 40); });
  for (const [x, z, ry] of [[0, -1, 0], [0, 1, PI], [-1, 0, PI / 2], [1, 0, -PI / 2]]) { const off = (LOWER + UPPER) * STANDS.run - 0.05, m = new THREE.Mesh(new THREE.PlaneGeometry(17, 2.1), new THREE.MeshBasicMaterial({ map: plate, transparent: true, fog: false, color: '#dfe3ea' })); m.position.set(x * (STANDS.x + off), HIGH + UPPER * STEEP + 2.9, z * (STANDS.z + off)); m.rotation.y = ry; m.userData.dull = true; hall.add(m); }
  if (now.code) { const cloth = canvas(360, 240, () => {}), img = new Image(), at = hallNo; img.onload = () => { if (at !== hallNo) return; cloth.image.getContext('2d').drawImage(img, 0, 0, 360, 240); cloth.needsUpdate = true; }; img.src = 'data:image/svg+xml,' + encodeURIComponent(flag(now.code).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"')); for (const [x, z] of [[-13, -9], [13, -9], [-13, 9], [13, 9]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), new THREE.MeshStandardMaterial({ map: cloth, side: THREE.DoubleSide, roughness: 0.9, emissive: '#ffffff', emissiveMap: cloth, emissiveIntensity: 0.25 })); m.position.set(x, 11.9, z); m.userData.dull = true; hall.add(m); } }
  // The roof: black trusses, rows of lamps, spotlights, and a four-sided scoreboard over the net.
  const glow = lampMat = glowing(new THREE.MeshBasicMaterial({ color: new THREE.Color(now.lamp).multiplyScalar(4), fog: false })), bars = [], bar = (x, y, z, w, h, d, rx = 0, rz = 0) => bars.push([x, y, z, w, h, d, rx, rz]);
  for (const z of [-7, 0, 7]) for (let x = -18; x <= 18; x += 6) { const l = box(3.2, 0.12, 0.7, glow, x, 14.3, z); l.castShadow = false; l.userData.dull = true; }
  if (now.roof === 'truss' || now.roof === 'flat') for (const z of [-14, -7, 0, 7, 14]) { for (const y of [14.6, 15.8]) for (const k of [-0.45, 0.45]) bar(0, y, z + k, 56, 0.1, 0.1); for (let x = -27; x < 27; x += 1.8) for (const k of [-0.45, 0.45]) bar(x + 0.9, 15.2, z + k, 0.06, 2.12, 0.06, 0, (x / 1.8) % 2 ? 0.96 : -0.96); }
  for (let x = -24; x <= 24; x += now.roof === 'truss' ? 12 : 24) { bar(x, 15.8, 0, 0.12, 0.12, 40); bar(x, 14.6, 0, 0.12, 0.12, 40); }
  const lattice = new THREE.InstancedMesh(BOX, std(now.roof === 'truss' ? now.tone : '#1a1d25', { roughness: 0.55 }), bars.length); bars.forEach(([x, y, z, w, h, d, rx, rz], i) => { o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.scale.set(w, h, d); o.updateMatrix(); lattice.setMatrixAt(i, o.matrix); }); lattice.frustumCulled = false; hall.add(lattice);
  const spots = []; for (const z of [-14, 14]) for (let x = -24; x <= 24; x += 3) spots.push([x, 14.3, z]); for (const x of [-24, 24]) for (let z = -11; z <= 11; z += 3.6) spots.push([x, 14.3, z]);
  const lamp = new THREE.CylinderGeometry(0.2, 0.26, 0.16, 12), lamps = new THREE.InstancedMesh(lamp, glow, spots.length); spots.forEach((p, i) => { o.position.set(...p); o.rotation.set(p[2] > 0 ? 0.6 : -0.6, 0, 0); o.scale.setScalar(1); o.updateMatrix(); lamps.setMatrixAt(i, o.matrix); }); lamps.frustumCulled = false; hall.add(lamps);
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 256; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; bigScreens = { cv, t };
  const screen = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowing(new THREE.MeshBasicMaterial({ map: t, fog: false }))); m.position.set(x, y, z); m.rotation.y = ry; m.userData.dull = true; hall.add(m); };
  const cube = box(5.7, 2.5, 3.9, black, 0, 11.7, 0); cube.castShadow = false; cube.userData.dull = true; for (const s of [-1, 1]) { screen(5.4, 1.8, 0, 11.8, s * 1.97, s > 0 ? 0 : PI); screen(3.7, 1.8, s * 2.87, 11.8, 0, (s * PI) / 2); }
  for (const s of [-1, 1]) { screen(8, 2.7, s * 21, 9.6, -17, -s * 0.8); screen(8, 2.7, s * 21, 9.6, 17, PI + s * 0.8); }
}
export function dressCrowd(kits) {
  drawStrip(kits);
  const c = new THREE.Color(), plain = ['#d9dde4', '#333945', '#5b6270', '#a5abb6', '#20242d', '#7b4d3a', '#46607a', '#b8434a', '#2c4a7c', '#c9b28c', '#16181d', '#e9e6df'];
  for (const m of crowds.shirts) { m.userData.seats.forEach((s, i) => { const home = Math.random() < 0.5 - s.p[0] * 0.03; m.setColorAt(i, c.set(Math.random() < 0.34 ? kits[home ? 0 : 1].body : plain[(Math.random() * plain.length) | 0]).multiplyScalar(0.62 + Math.random() * 0.3)); }); m.instanceColor.needsUpdate = true; }
  for (const m of crowds.cards) { m.userData.seats.forEach((s, i) => { const k = kits[Math.random() < 0.5 - s.p[0] * 0.04 ? 0 : 1]; m.setColorAt(i, c.set(i % 2 ? k.body : k.trim)); }); m.instanceColor.needsUpdate = true; }
}
export function bigScreen(kits, score) {
  const { cv, t } = bigScreens, c = cv.getContext('2d'); c.fillStyle = '#0b0d12'; c.fillRect(0, 0, 768, 256); c.textAlign = 'center'; c.textBaseline = 'middle';
  kits.forEach((k, i) => { const x = i ? 384 : 0; c.fillStyle = k.body; c.fillRect(x, 0, 384, 74); c.fillStyle = k.ink; c.font = '800 50px Anybody, sans-serif'; c.fillText(k.code, x + 192, 40); c.fillStyle = '#fff'; c.font = '900 150px Anybody, sans-serif'; c.fillText(score[i], x + 192, 172); }); t.needsUpdate = true;
}

// Eighteen panels: six groups of three strips, each group turned against its neighbours, with the game's name across two of them.
const ballSkin = (n) => canvas(1536, 768, (c, w, h) => {
  const rgb = BALLS[n].colors.map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16))), img = c.createImageData(w, h), d = img.data;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const p = panel((i + 0.5) / w, (j + 0.5) / h), mid = p.strip === 1, q = rgb[p.face === 2 ? (mid ? 1 : 0) : mid ? 0 : p.face ? 1 : 2], dark = p.seam < 0.0011 ? 0.45 : 1; d[k] = q[0] * dark; d[k + 1] = q[1] * dark; d[k + 2] = q[2] * dark; d[k + 3] = 255; }
  c.putImageData(img, 0, 0); c.fillStyle = BALLS[n].ink || '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${h * 0.085}px Anybody, "Arial Black", sans-serif`; for (const u of [0.25, 0.75]) c.fillText(GAME.toUpperCase(), u * w, h / 2 + 3, w * 0.215);
});
export function ballStyle(n) { const m = ballMesh.material; m.map.dispose(); m.map = ballSkin(n); }
function ball() {
  const t = ballSkin(0);
  const maps = panels(); maps.normal.wrapT = maps.orm.wrapT = THREE.ClampToEdgeWrapping;
  ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 64, 48), new THREE.MeshPhysicalMaterial({ map: t, normalMap: maps.normal, roughnessMap: maps.orm, aoMap: maps.orm, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.3 })); ballMesh.castShadow = true; ballMesh.layers.enable(MIRRORED); field.add(ballMesh);
  trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.16, depthWrite: false }), 22); trail.frustumCulled = false; trail.count = 0; field.add(trail);
}

// ───── floor markers ─────
const ringGeo = (r, w) => { const g = new THREE.RingGeometry(r - w, r, 56); g.rotateX(-PI / 2); return g; };
const flatMat = (c, o = 1) => behind(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
function label(text, color, bg) {
  const t = canvas(256, 128, (c) => { if (bg) { c.fillStyle = bg; c.fillRect(28, 14, 200, 100); } c.fillStyle = color; c.font = '900 76px Anybody, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 69); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false })); s.scale.set(0.9, 0.45, 1); s.renderOrder = 5; s.layers.set(OVERLAY); return s;
}
function markers() {
  const add = (m, y) => { m.position.y = y; m.visible = false; m.renderOrder = 3; m.layers.set(OVERLAY); field.add(m); return m; };
  ui3.sets = COL.map((c, i) => ({
    core: add(new THREE.Mesh(ringGeo(0.5, 0.09), flatMat(c)), 0.02), close: add(new THREE.Mesh(ringGeo(1, 0.055), flatMat('#ffffff')), 0.024),
    feet: add(new THREE.Mesh(ringGeo(0.42, 0.05), flatMat(c, 0.95)), 0.018), tag: add(label('P' + (i + 1), '#0b0d12', c), 2.4),
    aim: add(new THREE.Mesh((() => { const g = new THREE.RingGeometry(0.42, 0.55, 4); g.rotateX(-PI / 2); return g; })(), flatMat(c, 0.95)), 0.022), aim2: add(new THREE.Mesh((() => { const g = new THREE.CircleGeometry(0.16, 4); g.rotateX(-PI / 2); return g; })(), flatMat(c, 0.95)), 0.022),
  }));
  ui3.read = add(new THREE.Mesh(ringGeo(0.75, 0.14), flatMat('#ff4b4b')), 0.021); ui3.flares = [0, 1, 2].map(() => ({ m: add(new THREE.Mesh(ringGeo(1, 0.16), flatMat('#ffffff')), 0.026), t: 9 }));
  ui3.zone = add(new THREE.Mesh(ringGeo(1, 0.07), flatMat('#7dff6a', 0.95)), 0.015); ui3.fill = add(new THREE.Mesh((() => { const g = new THREE.CircleGeometry(1, 56); g.rotateX(-PI / 2); return g; })(), flatMat('#7dff6a', 0.2)), 0.014);
  // The landing guide: dots along the way the ball will go, a filled spot where it is to be played, and a mark straight below it.
  ui3.spot = COL.map((c) => add(new THREE.Mesh((() => { const g = new THREE.CircleGeometry(0.42, 40); g.rotateX(-PI / 2); return g; })(), flatMat(c, 0.58)), 0.017));
  ui3.under = add(new THREE.Mesh((() => { const g = new THREE.CircleGeometry(0.15, 24); g.rotateX(-PI / 2); return g; })(), flatMat('#0b0d12', 0.5)), 0.019);
  ui3.path = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), flatMat('#ffffff', 0.85), DOTS); ui3.path.frustumCulled = false; ui3.path.count = 0; ui3.path.renderOrder = 4; ui3.path.layers.set(OVERLAY); field.add(ui3.path);
  ui3.land = add(new THREE.Mesh(ringGeo(0.2, 0.05), flatMat('#ffffff', 0.7)), 0.016); ui3.out = add(label('OUT', '#fff', '#d3202e'), 0.6);
}
// Where a human's held direction would send the ball.
function aimAt(m, t) {
  const i = m.aim(t), o = -side(t);
  if (m.phase === 'serve' && m.serving === t && m.charge) return [o * (2 + m.power() * 7.6), i.z * 3.4];
  const P = m.plan; if (!P || P.team !== t) return null;
  if (P.kind === 'attack') return [o * (i.x * o > 0 ? 8.35 : i.x ? 4.2 : 7), i.z ? i.z * 3.85 : P.z * -0.25];
  if (P.kind === 'over') return [o * (6.4 + (i.x * o > 0 ? 1.4 : i.x ? -2.4 : 0)), i.z * 3];
  if (P.kind === 'set') return i.z ? [-o * 0.95, i.z * 3.5] : i.x * o < 0 ? [-o * 3.7, 0.2] : [-o * 0.95, 0];
  return null;
}
const DOTS = 40; let guiding = true;
export const guide = (v) => (guiding = v);
function drawGuide(m, humans) {
  const P = m.plan, b = m.ball, mine = guiding && m.phase === 'rally' && P && humans[P.team], left = mine ? P.t - m.now : 0; let n = 0;
  ui3.spot.forEach((s, t) => { s.visible = !!mine && P.team === t; if (s.visible) { s.position.set(P.x, 0.017, P.z); s.material.color.set(P.out ? '#ff4b4b' : COL[t]); } });
  ui3.under.visible = guiding && m.phase === 'rally' && (humans[0] || humans[1]); if (ui3.under.visible) ui3.under.position.set(b.x, 0.019, b.z);
  // The dots stand still on the path and go out one by one as the ball passes them.
  if (left > 0.05) { const gap = max(0.05, left / DOTS); for (let s = left; s > 0.06 && n < DOTS; s -= gap) { const u = 1 - n / DOTS; tmp.position.set(xAt(b, s), max(0.05, heightAt(b, s)), zAt(b, s)); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(0.65 + 0.5 * u); tmp.updateMatrix(); ui3.path.setMatrixAt(n++, tmp.matrix); } }
  ui3.path.count = n; if (n) { ui3.path.instanceMatrix.needsUpdate = true; ui3.path.material.color.set(P.out ? '#ff8a8a' : '#ffffff'); }
}
function drawMarkers(m, humans, two) {
  drawGuide(m, humans);
  for (const o of [ui3.zone, ui3.fill]) { o.visible = !!m.zone; if (m.zone) { o.position.set(m.zone.x, o.position.y, m.zone.z); o.scale.set(m.zone.r, 1, m.zone.r); } }
  let shown = false;
  for (let t = 0; t < 2; t++) {
    const u = ui3.sets[t], on = humans[t] && m.phase !== 'over', p = on ? m.controlled(t) : null, P = m.plan, mine = on && P && P.team === t;
    for (const k in u) u[k].visible = false; if (!on) continue;
    if (p) { u.feet.visible = true; u.feet.position.set(p.x, 0.018, p.z); u.tag.visible = two; u.tag.position.set(p.x, p.y + (tagged ? 2.95 : 2.35), p.z); }
    if (mine) {
      const lead = P.kind === 'attack' ? JUMP_LEAD : 0, left = P.t - lead - m.now, done = P.p.swing && !m.grip?.[t]; shown = true;
      u.core.visible = true; u.core.position.set(P.x, 0.02, P.z); u.core.material.color.set(P.out ? '#ff4b4b' : COL[t]);
      if (!done && left < 1.3 && left > -0.15) { const s = 0.5 + max(0, left) * 1.7; u.close.visible = true; u.close.position.set(P.x, 0.024, P.z); u.close.scale.set(s, 1, s); u.close.material.color.set(abs(left) < 0.09 ? '#7dff6a' : '#ffffff'); }
    }
    if (on && m.joust) { // the ring closes at the net, where the two of them will meet the ball
      const J = m.joust, left = J.t - 0.3 - m.now; u.core.visible = true; u.core.position.set(side(t) * 0.35, 0.02, J.z); u.core.material.color.set(COL[t]);
      if (!J.pressed[t] && left < 1.3 && left > -0.15) { const s = 0.5 + max(0, left) * 1.7; u.close.visible = true; u.close.position.set(side(t) * 0.35, 0.024, J.z); u.close.scale.set(s, 1, s); u.close.material.color.set(abs(left) < 0.09 ? '#7dff6a' : '#ffffff'); }
    }
    const a = aimAt(m, t); if (a) for (const k of ['aim', 'aim2']) { u[k].visible = true; u[k].position.set(a[0], 0.022, a[1]); u[k].rotation.y = m.now * 1.5; }
  }
  // Read the play: where the other side's spike will come down.
  const F = m.plan, seen = m.reading && F && F.kind === 'attack' && m.reading[1 - F.team] && humans[1 - F.team], o = seen ? -side(F.team) : 0, i = seen && (humans[F.team] ? m.input[F.team] : F.aim || { x: 0, z: 0 });
  ui3.read.visible = !!seen; if (seen) { ui3.read.position.set(o * (i.x * o > 0 ? 8.35 : i.x ? 4.2 : 7), 0.021, i.z ? i.z * 3.85 : F.z * -0.25); ui3.read.scale.setScalar(1 + sin(m.now * 14) * 0.12); }
  const P = m.plan, L = P && P.land; ui3.land.visible = !!L && m.phase === 'rally' && (humans[0] || humans[1]); if (L) ui3.land.position.set(L.x, 0.016, L.z);
  ui3.out.visible = !!(shown && P.out); if (L) ui3.out.position.set(L.x, 0.55, L.z);
}

// ───── the teams on court ─────
// Each of the 26 people has a fixed look, the same on court, on the bench and in their picture.
const lookOf = (t, i, sub) => (sub ? t * 5 + i * 9 + 4 : t * 7 + i * 11), COACH_LOOK = [8, 11], numberOf = (t, i, sub) => (sub ? RESERVES : NUMBERS)[t][i];
const coachKit = (k) => ({ ...k, body: '#1b2233', trim: k.body, shorts: '#15181f', shoe: '#101114', hair: '#8b8d92' }), liberoKit = (k) => ({ ...k, body: k.libero, trim: k.body });
// Who someone is, which decides how tall they are, what they wear and the name on their back. 6 is the libero.
const whoIs = (t, i, sub) => { const k = kitsNow[t]; return { role: i > 5 ? 'L' : ROLES[i], second: i > 3, name: (sub ? k.bench : k.names)[i], female: k.female }; };
function runner(t, i, sub) { const a = new Athlete(kitsNow[t], numberOf(t, i, sub), lookOf(t, i, sub), false, detail(), whoIs(t, i, sub)); field.add(a.root); return a; }
const sitter = (n, sub) => { const t = n / 6 | 0, i = n % 6; return quiet(person(kitsNow[t], lookOf(t, i, sub), POSES.sit, side(t) * turnedRound * (5 + i * 1.04), -11.6, 0, 0, numberOf(t, i, sub), 'far', whoIs(t, i, sub))); };
const quiet = (a) => { a.twin.visible = false; return a; }; // too far off for the court to mirror
// Head and shoulders, as small pictures, for both teams: [starters, libero, coach] each. One picture a turn, coaches first,
// so they can be made while something else is on screen.
export function* portraits(subs, out, teams = [0, 1], all = true) {
  const s = new THREE.Scene(), w = 200, h = 224, pic = document.createElement('canvas'), c = pic.getContext('2d'), eye = new THREE.PerspectiveCamera(19, w / h, 0.1, 10); pic.width = w; pic.height = h;
  s.environment = scene.environment; s.environmentIntensity = 0.73 * fill; s.add(new THREE.HemisphereLight('#ffffff', '#5a6a90', 0.9)); const key = new THREE.DirectionalLight('#fff3e2', 2.4), rim = new THREE.DirectionalLight('#bcd0ff', 1.4); key.position.set(-1.5, 2.6, 3); rim.position.set(2, 2.5, -1.5); s.add(key, rim);
  const shotOf = (t, slot, kit, num, look, official, who) => {
    const a = new Athlete(kit, num, look, official, tier === 'low' ? 'play' : detail(), who), up = 1.62 * a.size, tone = renderer.toneMapping, clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, pr = renderer.getPixelRatio();
    s.background = new THREE.Color(kitsNow[t].body).lerp(new THREE.Color('#0b1430'), 0.72); a.p = {}; a.apply({ ...POSES.stand, look: 0.02 }, 1); a.root.rotation.y = 0.12 * (look % 2 ? 1 : -1); s.add(a.root); eye.position.set(0, up, 2.35); eye.lookAt(0, up, 0); s.updateMatrixWorld(true);
    try {
      renderer.setRenderTarget(null); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.autoClear = true; renderer.shadowMap.autoUpdate = false; renderer.setScissorTest(true); renderer.setScissor(0, 0, w, h); renderer.setViewport(0, 0, w, h);
      renderer.render(s, eye); c.drawImage(renderer.domElement, 0, renderer.domElement.height - h * pr, w * pr, h * pr, 0, 0, w, h); out[t][slot] = pic.toDataURL('image/jpeg', 0.88);
    } finally { renderer.toneMapping = tone; renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows; renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); s.remove(a.root); a.dispose(); }
  };
  for (const t of teams) { shotOf(t, 7, coachKit(kitsNow[t]), '', COACH_LOOK[t], true); yield; }
  if (all) for (const t of teams) { for (let i = 0; i < 6; i++) { shotOf(t, i, kitsNow[t], numberOf(t, i, subs[t][i]), lookOf(t, i, subs[t][i]), false, whoIs(t, i, subs[t][i])); yield; } shotOf(t, 6, liberoKit(kitsNow[t]), NUMBERS[t][6], t * 5 + 3, false, whoIs(t, 6)); yield; }
}
export function dress(kits) {
  for (const a of [...squad, ...bench, ...reserves, ...coaches]) if (a) { a.root.removeFromParent(); a.dispose(); }
  kitsNow = kits; reserves = Array(12).fill(null); seated = Array(12).fill(false);
  squad = []; for (let t = 0; t < 2; t++) for (let i = 0; i < 6; i++) { squad.push(runner(t, i, false)); }
  // One libero a team, in a shirt of another colour.
  kits.forEach((k, t) => { const a = new Athlete(liberoKit(k), NUMBERS[t][6], t * 5 + 3, false, detail(), whoIs(t, 6)); field.add(a.root); squad.push(a); });
  tags.forEach((g) => { g.was = -1; });
  bench = []; for (let n = 0; n < 12; n++) bench.push(sitter(n, true));
  coaches = kits.map((k, t) => quiet(person(coachKit(k), COACH_LOOK[t], POSES.hips, side(t) * 3.3, -10.5, 0))); turnedRound = 1; field.rotation.y = 0;
  dressCrowd(kits); bigScreen(kits, [0, 0]);
}
// Sculpt the two detailed bodies for the team screen ahead of time, so opening it never stalls.
export const warm = (female) => [[2, false], [3, true]].forEach(([hair, bare]) => bodyGeometry('close', { hair, female, bare }));
export function showcase(kits) {
  for (const a of show) { scene.remove(a.root); a.dispose(); } show = [];
  if (!kits) { squad.forEach((a) => (a.root.visible = true)); ballMesh.visible = true; return; }
  [...squad, ...reserves].forEach((a) => a && (a.root.visible = false)); ballMesh.visible = trail.visible = false;
  show = kits.map((k, t) => person(k, t * 6 + 7, t ? POSES.hips : POSES.stand, t ? 5.1 : 3.2, 0, t ? -0.25 : 0.25, 0, NUMBERS[t][t + 1], 'close', { role: ROLES[t + 1], name: k.names[t + 1], female: k.female }));
}

const cam = { p: new THREE.Vector3(-20, 8, 20), l: new THREE.Vector3(0, 2, 0), f: 34, kick: 0 };
export const kick = (v) => (cam.kick = min(0.35, v));
// A name and an energy bar over every player.
const tags = []; let tagged = true;
export const nameTags = (v) => (tagged = v);
function makeTags() {
  for (let i = 0; i < 14; i++) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false })); sprite.layers.set(OVERLAY); sprite.renderOrder = 4; sprite.visible = false; field.add(sprite); tags.push({ sprite, cv, t, was: -1 });
  }
}
function drawTags(m, view) {
  const on = tagged && m.fit && m.phase !== 'over' && !['orbit', 'ball', 'show', 'replay', 'intro', 'hall'].includes(view); for (const g of tags) g.sprite.visible = false; if (!on) return;
  for (const p of m.players) {
    if (m.solo && p.team) continue; const n = m.who(p), g = tags[n], v = Math.round(m.fit[n] / 4) * 4, s = g.sprite, now = v + (p.sub ? 1000 : 0);
    if (g.was !== now) { // redrawn only when the bar moves
      g.was = now; g.name = called(kitsNow, p); const c = g.cv.getContext('2d'); c.clearRect(0, 0, 256, 72); c.font = '700 38px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 8; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,10,16,.85)'; c.strokeText(g.name, 128, 24, 244); c.fillStyle = '#fff'; c.fillText(g.name, 128, 24, 244);
      c.fillStyle = 'rgba(8,10,16,.85)'; c.fillRect(48, 48, 160, 18); c.fillStyle = v > 55 ? '#7dff6a' : v > 25 ? '#ffd21f' : '#ff5a4b'; c.fillRect(51, 51, 1.54 * v, 12); g.t.needsUpdate = true;
    }
    const far = clamp(want.set(p.x, p.y + 2.3, p.z).applyMatrix4(field.matrixWorld).distanceTo(camera.position) / 17, 0.42, 1.5); s.visible = true; s.position.set(p.x, p.y + 2.12 + far * 0.2, p.z); s.scale.set(1.5 * far, 0.42 * far, 1);
  }
}
// Dust kicked up by landings: a few soft, pale puffs that spread along the floor and fade. One draw for all of them.
const PUFFS = 48, puffs = [], stamped = new Map(); let dust, nextPuff = 0;
function makeDust() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3)); g.setAttribute('look', new THREE.BufferAttribute(new Float32Array(PUFFS * 2), 2));
  dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uHeight: { value: 1 } },
    vertexShader: 'attribute vec2 look; uniform float uHeight; varying float vA; void main() { vA = look.y; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = look.x * uHeight * projectionMatrix[1][1] * .5 / -p.z; }',
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.5, 1.42, 1.3), vA * pow(max(0., 1. - d), 1.6)); if (gl_FragColor.a < .004) discard;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  const size = new THREE.Vector4(); dust.onBeforeRender = (r) => { dust.material.uniforms.uHeight.value = r.getCurrentViewport(size).w; dust.material.uniformsNeedUpdate = true; };
  dust.frustumCulled = false; dust.visible = false; dust.renderOrder = 2; field.add(dust); for (let i = 0; i < PUFFS; i++) puffs.push({ t: 9 });
}
function drawDust(m, dt, hide) {
  for (const p of m.players) { // a new landing time means someone has just come down, in play or in a replay
    if (stamped.get(p.id) === p.landT) continue; stamped.set(p.id, p.landT); const age = m.now - p.landT; if (!(age >= 0 && age < 0.15)) continue;
    const n = p.landV > 3 ? 7 : 4, turn = Math.random() * 6.28; for (let i = 0; i < n; i++) { const a = turn + (i / n) * 6.28, v = 0.7 + Math.random() * 0.7; Object.assign(puffs[nextPuff++ % PUFFS], { t: 0, life: 0.38 + Math.random() * 0.16, x: p.x + cos(a) * 0.16, z: p.z + sin(a) * 0.16, vx: cos(a) * v, vz: sin(a) * v, size: 0.26 + Math.random() * 0.14 }); }
  }
  const at = dust.geometry.attributes.position, as = dust.geometry.attributes.look; let live = 0;
  puffs.forEach((q, i) => { q.t += dt; const u = q.t / q.life; if (!(u < 1)) { as.setXY(i, 0, 0); return; } live++; const go = (1 - Math.exp(-q.t * 5)) / 5; at.setXYZ(i, q.x + q.vx * go, 0.05 + u * 0.09, q.z + q.vz * go); as.setXY(i, q.size * (0.7 + u * 1.1), 0.62 * (1 - u) * min(1, u * 8)); });
  dust.visible = live > 0 && !hide; if (live) at.needsUpdate = as.needsUpdate = true;
}
export const dustCount = () => puffs.filter((q) => q.t < q.life).length; // for testing
export let joy = 0; export const cheer = (v) => (joy = max(joy, v));
const inBall = new THREE.Quaternion(), spin = new THREE.Vector3(), tmp = new THREE.Object3D(), want = new THREE.Vector3(), look = new THREE.Vector3();

// ───── the ball as it is drawn ─────
// The match moves the ball on in the same instant it is hit, so the picture would only ever show it already gone. The first
// picture after a touch therefore shows the ball exactly on the hands, together with the sound, and it then catches up with
// its true place within these times, in seconds. Fingers hold it a little longer than a slap. Only the drawing: play is not affected.
const STAY = { spike: 0.055, serve: 0.055, tip: 0.07, block: 0.05, pass: 0.07, dive: 0.07, pancake: 0.06, set: 0.09 }, seen = { x: 0, y: 0, z: 0, press: 0 };
let lastHit = null, shownAt = 0;
function seenBall(m) {
  const b = m.ball; seen.x = b.x; seen.y = b.y - (b.drop || 0); seen.z = b.z; seen.press = 0;
  let H = null; for (const p of m.players) if (p.hit && p.hit.t <= m.now + 1e-6 && m.now - p.hit.t < 0.25 && (!H || p.hit.t >= H.t)) H = p.hit;
  if (!H) { lastHit = null; return seen; } if (H !== lastHit) { lastHit = H; shownAt = m.now; }
  const u = (m.now - shownAt) / (STAY[H.kind] || 0.06); if (u >= 1 || b.held) return seen;
  const k = max(0, u) ** 1.5; seen.x = H.x + (seen.x - H.x) * k; seen.y = H.y + (seen.y - H.y) * k; seen.z = H.z + (seen.z - H.z) * k; seen.press = 1 - max(0, u); return seen;
}
export const drawnBall = () => ballMesh.position; // for testing

export function frame(m, dt, real, view, humans, two) {
  const e = m.ends ? -1 : 1; if (turnedRound !== e) { turnedRound = e; field.rotation.y = e < 0 ? PI : 0; cam.view = null; bench.forEach((a, i) => (a.root.position.x = side(i / 6 | 0) * e * (5 + (i % 6) * 1.04))); coaches.forEach((a, i) => (a.root.position.x = side(i) * e * 3.3)); }
  const b = m.ball, time = performance.now() / 1000, peek = view === 'ball'; // the ball close up, for the rewards screen
  drawShow(time, real);
  coaches.forEach((a, t) => { // up on their feet: hands on hips, clapping a point, or waving the team in
    const won = m.phase === 'point' && m.winner === t, s = sin(time * 1.3 + t * 2), clap = abs(sin(time * 9)); a.apply({ ...(won ? { ...POSES.stand, lx: -1.15, rx: -1.15, lz: 0.02 + clap * 0.12, rz: 0.02 + clap * 0.12, le: -0.9, re: -0.9, lin: 0.5, rin: 0.5 } : m.phase === 'timeout' ? { ...POSES.stand, rx: -1.3 + s * 0.3, re: -0.7, rz: 0.2 } : POSES.hips), lean: 0.05 + s * 0.03, turn: clamp(b.x * e * 0.06 - side(t) * e * 0.2, -0.7, 0.7) }, min(1, real * 7)); });
  if (!show.length) {
    if (kitsNow && m.fit) for (let i = 0; i < 12; i++) if (!!m.players[i].sub !== seated[i]) { // a substitution: the two change places
      seated[i] = !seated[i]; const old = bench[i]; old.root.removeFromParent(); old.dispose(); bench[i] = sitter(i, !seated[i]);
    }
    for (let i = 0; i < 12; i++) { const p = m.players[i], r = (p.sub && (reserves[i] ||= runner(i / 6 | 0, i % 6, true))) || reserves[i]; if (!r) continue; r.root.visible = !!p.sub && !peek && !(m.solo && i > 5) && !p.libero; if (p.sub) r.update(p, m, dt); }
    squad.forEach((a, i) => { const p = i < 12 ? m.players[i] : m.players.find((o) => o.libero && o.team === i - 12); a.root.visible = !peek && !(m.solo && (i < 12 ? i > 5 : i === 13)) && !!p && (i > 11 || (!p.libero && !p.sub)); if (p && (i > 11 || !p.sub)) a.update(p, m, dt); });
    drawTags(m, view); drawDust(m, dt, peek);
    const at = seenBall(m); ballMesh.position.set(at.x, at.y, at.z); if (b.trick === 'float') { ballMesh.position.z += sin(m.now * 21) * 0.07; ballMesh.position.y += cos(m.now * 17) * 0.05; }
    const trick = b.trick && skill(b.trick); trail.material.color.set(trick ? trick.color : '#fff3c4'); trail.material.opacity = trick ? 0.34 : 0.16;
    for (const f of ui3.flares) { f.t += real * 1.7; f.m.visible = f.t < 1 && !peek; if (f.m.visible) { const s = 0.4 + f.t * 1.9; f.m.scale.set(s, 1, s); f.m.material.opacity = 1 - f.t; } }
    const v = hypot(b.vx, b.vy, b.vz); const w = hypot(b.wx, b.wy, b.wz); if (w > 0.01 && !b.held) ballMesh.rotateOnWorldAxis(spin.set(b.wx, b.wy, b.wz).divideScalar(w), dt * w);
    // Leather gives a little against the hands. Flattened the way the ball leaves, and round again in a few hundredths of a second.
    if (at.press > 0 && v > 1) { spin.set(b.vx, b.vy, b.vz).divideScalar(v).applyQuaternion(inBall.copy(ballMesh.quaternion).invert()); const g = at.press * min(0.16, 0.05 + v * 0.005); ballMesh.scale.set(1 + g * (0.4 - 1.4 * spin.x ** 2), 1 + g * (0.4 - 1.4 * spin.y ** 2), 1 + g * (0.4 - 1.4 * spin.z ** 2)); } else if (flat > 0.004) { spin.copy(flatN).applyQuaternion(inBall.copy(ballMesh.quaternion).invert()); const g = flat; flat *= Math.exp(-dt * 38); ballMesh.scale.set(1 + g * (0.4 - 1.4 * spin.x ** 2), 1 + g * (0.4 - 1.4 * spin.y ** 2), 1 + g * (0.4 - 1.4 * spin.z ** 2)); } else ballMesh.scale.setScalar(1);
    if (v > (trick ? 4 : 12.5) && m.phase === 'rally') trailPts.unshift([at.x, at.y, at.z]); else trailPts.pop(); trailPts.length = min(trailPts.length, 22);
    if (peek) { ballMesh.position.set(...PEEK); ballMesh.rotation.set(0.35, time * 0.7, 0.2); trailPts.length = 0; }
    trail.visible = !peek; trail.count = trailPts.length; trailPts.forEach((p, i) => { tmp.position.set(...p); tmp.scale.setScalar(1.1 * (1 - i / 24)); tmp.updateMatrix(); trail.setMatrixAt(i, tmp.matrix); }); trail.instanceMatrix.needsUpdate = true;
    drawMarkers(m, humans, two);
  } else { dust.visible = false; for (const g of tags) g.sprite.visible = false; for (const s of ui3.sets) for (const k in s) s[k].visible = false; ui3.land.visible = ui3.out.visible = ui3.zone.visible = ui3.fill.visible = ui3.read.visible = false; show.forEach((a, i) => { const s = sin(time * 1.6 + i); a.apply({ ...(i ? POSES.hips : POSES.stand), lean: s * 0.02, look: 0.02 + s * 0.02 }, 1); }); }
  if (m && !show.length) { inNet.x = m.ball.x * turnedRound; inNet.y = m.ball.y - (NET - 0.535); inNet.z = m.ball.z * turnedRound; }
  if (mesh3.step(dt, show.length ? null : inNet)) { const a = netMesh.geometry.attributes.position; a.array.set(mesh3.sheet.p); a.needsUpdate = true; netMesh.geometry.computeVertexNormals(); }
  crowdMat.time.value = time; crowdMat.joy.value = joy; joy = max(0.03, joy - real * 0.38);
  boards.forEach((t) => (t.offset.x = (time * 0.012) % 1));

  // cameras. The hall stays put; b below is where the ball is in the hall.
  let f = 34; const wide = clamp(1.55 / camera.aspect, 1, 2.6);
  if (view === 'orbit') { const a = time * 0.05; want.set(sin(a) * 19, 6.2 + sin(a * 1.7) * 1.4, cos(a) * 14.5); look.set(0, 1.6, 0); f = 40; }
  else if (view === 'hall') { const a = time * 0.09; want.set(sin(a) * 15, 5.2, cos(a) * 9.5); look.set(-sin(a) * 9, 7, -cos(a) * 9); f = 66; }
  else if (view === 'intro') { const a = sin(time * 0.12) * 0.3; want.set(sin(a) * 22, 9.2, cos(a) * 21 + (wide - 1) * 5); look.set(0, 2.6, -2); f = 44; }
  else if (view === 'ball') { const cover = 680 / innerWidth, z = 1, o = cover < 0.85 ? cover * camera.aspect * 0.376 : 0; /* centred in the space beside the panel */ want.set(PEEK[0] - o, PEEK[1] + 0.75 * z, PEEK[2] + 1.6 * z); look.set(PEEK[0] - o, PEEK[1] + 0.02, PEEK[2]); f = 24; }
  else if (view === 'show') { want.set(3.3, 1.55, 5.9 * max(1, 1.25 / camera.aspect)); look.set(camera.aspect > 1 ? 2.9 : 4.1, 1.12, 0); f = 32; }
  else if (view === 'replay') { const s = (b.x * e) < 0 ? -1 : 1; want.set(clamp((b.x * e) * 0.5, -4, 4) + s * 1.6, 2.5, 9.4 + (wide - 1) * 4); look.set((b.x * e) * 0.85, clamp(b.y * 0.75, 1.1, 2.6), (b.z * e) * 0.4); f = 40; }
  else if (view === 'high') { const x = clamp((b.x * e), -8, 8); want.set(x * 0.15, 15.5 + (wide - 1) * 5, 9.5 + (wide - 1) * 2); look.set(x * 0.2, 0, 0.2); f = 40; }
  else if (view === 'low') { const x = clamp((b.x * e), -9, 9); want.set(x * 0.55, 2.1, 11.6 + (wide - 1) * 3); look.set(x * 0.75, 1.7 + clamp(b.y - 3, 0, 3) * 0.25, 0); f = 46; }
  else if (view === 'net') { const x = clamp((b.x * e), -9, 9); want.set(x * 0.1, 5.2, 8.8 + (wide - 1) * 3); look.set(x * 0.55, 1.1, -0.6); f = 54; }
  else if (view === 'chase') { const p = m.controlled(0) || (m.phase === 'serve' ? m.at(0, 6) : null); if (p) chased.set(p.x, 0, p.z); want.set(max(-15.5, chased.x - 5.4 * lerp(1, wide, 0.3)), 3.5, chased.z * 0.85); look.set(chased.x + 5, 1.5, lerp(chased.z * 0.6, b.z, 0.35)); f = 46; }
  else if (view === 'end') { want.set(-17.6 * lerp(1, wide, 0.35), 6.1, clamp(b.z * 0.25, -1.5, 1.5)); look.set(0.5, 1.2, clamp(b.z * 0.3, -1.5, 1.5)); f = 38; }
  else { const x = clamp((b.x * e), -8, 8), serve = m.phase === 'serve'; want.set(x * (serve ? 0.32 : 0.2), 7.3 + (wide - 1) * 2, 17.4 + (wide - 1) * 1.5); look.set(x * (serve ? 0.36 : 0.26), 1.15, -0.4); f = 38; if (m.kind === 'serve') { want.set(0, 8.6 + (wide - 1) * 2, 19.6 + (wide - 1) * 1.5); look.set(0.3, 0.9, -0.4); } if (m.plan && m.plan.kind === 'attack' && m.plan.t - m.now < 0.7) f = 34.5; }
  if (camera.aspect < 0.75 && document.body.classList.contains('touch') && (view === 'chase' || view === 'end')) look.y += (view === 'end' ? 1 : 0.35) * (document.body.classList.contains('coached') ? 2.4 : -3.6); // upright: the court clear of the buttons, or of the instructions above it
  if (e < 0 && (view === 'chase' || view === 'end')) { want.x *= -1; want.z *= -1; look.x *= -1; look.z *= -1; } // these two follow the team
  // Narrow windows get a taller lens, so the whole court still fits across.
  const free = ['tv', 'high', 'low', 'net', 'end', 'chase'].includes(view);
  if (free) f = clamp((Math.atan(Math.tan((f * PI) / 360) * max(1, 1.5 / camera.aspect)) * 360) / PI, f, 66);
  const k = view === 'show' || peek || cam.view !== view ? 1 : 1 - Math.exp(-real * 3.2); cam.view = view;
  cam.p.lerp(want, k); cam.l.lerp(look, k); cam.f = lerp(cam.f, f, min(1, real * 3)); cam.kick *= Math.exp(-real * 9);
  camera.position.copy(cam.p);
  if (free && (turned.yaw || turned.pitch || turned.zoom !== 1)) { // the player's own turn, tilt and zoom
    want.copy(cam.p).sub(cam.l); const far = want.length() * turned.zoom, a = Math.atan2(want.x, want.z) + turned.yaw, up = clamp(Math.asin(want.y / want.length()) + turned.pitch, 0.04, 1.45);
    camera.position.set(cam.l.x + sin(a) * cos(up) * far, max(0.6, cam.l.y + sin(up) * far), cam.l.z + cos(a) * cos(up) * far);
  }
  camera.position.y += sin(time * 70) * cam.kick * 0.25; camera.lookAt(cam.l);
  camera.position.y = max(camera.position.y, seatHeight(camera.position.x, camera.position.z) + (seatHeight(camera.position.x, camera.position.z) ? 1.75 : 0)); camera.lookAt(cam.l);
  if (abs(camera.fov - cam.f) > 0.01) { camera.fov = cam.f; camera.updateProjectionMatrix(); }
  if (easy) return renderer.render(scene, camera);
  if (k === 1) fx.cut();
  shot.x = b.x * e; shot.y = b.y; shot.z = b.z * e; const film = view === 'replay' ? 0.5 : 1; shot.vx = b.vx * film * e; shot.vy = b.vy * film; shot.vz = b.vz * film * e; shot.show = !show.length && !peek && m.phase === 'rally' && dt > 0 && hypot(b.vx, b.vy, b.vz) > 7;
  fx.render(renderer, scene, camera, shot, time, real, blurring);
}
// Turn, tilt and zoom on top of any match camera. Kept within limits so the controls still point the right way.
const turned = { yaw: 0, pitch: 0, zoom: 1 }, chased = new THREE.Vector3(-6, 0, 0);
export function turn(yaw, pitch, zoom = 1) { turned.yaw = clamp(turned.yaw + yaw, -0.7, 0.7); turned.pitch = clamp(turned.pitch + pitch, -0.6, 0.8); turned.zoom = clamp(turned.zoom * zoom, 0.45, 1.2); return { ...turned }; }
export function unturn(to) { Object.assign(turned, { yaw: 0, pitch: 0, zoom: 1 }); if (to) turn(+to.yaw || 0, +to.pitch || 0, +to.zoom || 1); }
export function flare(color, p) { const f = ui3.flares.reduce((a, c) => (c.t > a.t ? c : a)); f.t = 0; f.m.position.set(p.x, 0.026, p.z); f.m.material.color.set(color); }
let turnedRound = 1; const shot = {}, PEEK = [-1.2, 1.15, 1.2];
// Trade sharpness for smoothness: after two slow seconds, draw a little less finely.
export function pace(real) {
  if (easy || sharp <= 1 || !real || !document.hasFocus()) return; slowFor = real > 1 / 50 ? slowFor + min(real, 0.05) : max(0, slowFor - real * 2);
  if (slowFor > 2) { slowFor = 0; limit = max(1, sharp - 0.2); resize(); }
}
export const sharpness = () => sharp;
export const wood = () => woodMat;
export const clearTrail = () => { trailPts.length = 0; stamped.clear(); for (const q of puffs) q.t = 9; };
