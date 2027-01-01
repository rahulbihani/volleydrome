// Everything that happens to the picture after the hall is drawn: the mirror image in the
// court, contact shading, beams of light, glow, motion blur and the final film-like colours.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { court, overlay, light, MIRRORED, OVERLAY } from './surfaces.js';

export const on = { reflection: true, shading: true, fog: true, bloom: true, blur: true }; // each can be switched off to compare
export const LEVELS = { high: { samples: 0, mirror: 0.33, half: 0.5, taps: 8, steps: 8, bloom: 0.5 }, ultra: { samples: 4, mirror: 0.75, half: 0.75, taps: 14, steps: 16, bloom: 0.75 } };
// Colour grades, applied to the finished picture. curve: deeper darks and brighter lights around the middle. rich: colour strength, where
// colours that are already strong change least. dark and bright: a tint for each end. edge: how much the corners fall off.
export const GRADES = {
  off: { curve: 0, rich: 0, gain: 1, dark: [0, 0, 0], bright: [0, 0, 0], edge: 0 },
  tv: { curve: 0.34, rich: 0.06, gain: 0.965, dark: [-0.012, -0.002, 0.018], bright: [0.012, 0.004, -0.014], edge: 0.16 },
  film: { curve: 0.45, rich: -0.24, gain: 0.95, dark: [-0.02, 0.012, 0.03], bright: [0.03, 0.01, -0.03], edge: 0.3 },
  vivid: { curve: 0.28, rich: 0.34, gain: 0.985, dark: [0, 0, 0.008], bright: [0.008, 0.004, 0], edge: 0.08 },
};
export function grade(name) { const g = GRADES[name] || GRADES.off; u.uCurve.value = g.curve; u.uRich.value = g.rich; u.uGain.value = g.gain; u.uDark.value.fromArray(g.dark); u.uBright.value.fromArray(g.bright); u.uEdge.value = g.edge; }
const HALF = THREE.HalfFloatType, size = new THREE.Vector2(), VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const target = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HALF, depthBuffer: false, ...o });
const shader = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const quad = new FullScreenQuad();

let level, main, mirror, half, soft, lit, film, bloom, lastView = new THREE.Matrix4(), fresh = true;
const view2 = new THREE.PerspectiveCamera(), mat = new THREE.Matrix4(), v3 = new THREE.Vector3();

const u = {
  tColor: { value: null }, tDepth: { value: null }, tHalf: { value: null }, tBloom: { value: null }, uInv: { value: new THREE.Matrix4() }, uNow: { value: new THREE.Matrix4() }, uBefore: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
  uSize: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 140 }, uTime: { value: 0 }, uShade: { value: 1 }, uFog: { value: 1 }, uGlow: { value: 1 }, uBlur: { value: 0 }, uBall: { value: new THREE.Vector4() }, uBallSize: { value: 0 }, uAspect: { value: 1 }, uAxis: { value: new THREE.Vector2() }, toneMappingExposure: { value: 1 },
  uCurve: { value: 0 }, uRich: { value: 0 }, uGain: { value: 1 }, uEdge: { value: 0 }, uDark: { value: new THREE.Vector3() }, uBright: { value: new THREE.Vector3() },
};
const COMMON = `
varying vec2 vUv; uniform sampler2D tDepth; uniform float uNear, uFar;
float linear(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
// Contact shading in red, light beams in green, distance in blue. Drawn small, then softened.
const gather = shader(COMMON + `
uniform mat4 uInv, uProjInv, uProj; uniform vec3 uEye; uniform vec2 uSize; uniform float uTime, uShade, uFog;
vec3 viewAt(vec2 uv){ vec4 p = uProjInv * vec4(uv * 2. - 1., texture2D(tDepth, uv).r * 2. - 1., 1.); return p.xyz / p.w; }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
void main(){
  float raw = texture2D(tDepth, vUv).r; vec3 P = viewAt(vUv); float z = -P.z, jitter = ign(gl_FragCoord.xy), ao = 1., beam = 0.;
  if (uShade > 0. && raw < 1. && z < 45.) {
    vec2 e = 1. / uSize; vec3 r = viewAt(vUv + vec2(e.x, 0.)), l = viewAt(vUv - vec2(e.x, 0.)), t = viewAt(vUv + vec2(0., e.y)), b = viewAt(vUv - vec2(0., e.y));
    vec3 dx = abs(r.z - P.z) < abs(l.z - P.z) ? r - P : P - l, dy = abs(t.z - P.z) < abs(b.z - P.z) ? t - P : P - b, N = normalize(cross(dx, dy));
    float reach = .42, spread = reach * uProj[1][1] * .5 / z, sum = 0.;
    for (int i = 0; i < TAPS; i++) {
      float f = (float(i) + .5) / float(TAPS), a = (float(i) * 2.39996 + jitter * 6.2832); vec2 o = vec2(cos(a), sin(a)) * sqrt(f) * spread; o.x *= uSize.y / uSize.x;
      vec3 d = viewAt(vUv + o) - P; float len = dot(d, d); sum += max(0., dot(N, d) - .012 - z * .0012) / (len + .006) * max(0., 1. - len / (reach * reach));
    }
    ao = clamp(1. - sum * .62 / float(TAPS) , 0., 1.);
    ao = mix(ao, 1., smoothstep(28., 45., z));
  }
  if (uFog > 0.) {
    vec4 w = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 dir = normalize(w.xyz / w.w - uEye); vec4 q = uInv * vec4(vUv * 2. - 1., raw * 2. - 1., 1.); float far = min(length(q.xyz / q.w - uEye), 55.);
    float stepSize = far / float(STEPS), at = stepSize * jitter;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = uEye + dir * (at + stepSize * float(i)); float down = 14.2 - p.y; if (down < 0. || p.y < 0.) continue;
      vec2 cell = vec2(mod(p.x + 3., 6.) - 3., mod(p.z + 3.5, 7.) - 3.5); float inside = step(abs(p.x), 21.) * step(abs(p.z), 10.5), wide = .55 + down * .17, r = length(cell * vec2(.72, 1.)) / wide;
      float smoke = .45 + 1.1 * n2(p.xz * .32 + vec2(uTime * .07, p.y * .4 - uTime * .05));
      beam += (inside * exp(-r * r * 2.2) * exp(-down * .13) + .012) * smoke * stepSize;
    }
    beam *= .0075;
  }
  gl_FragColor = vec4(ao, beam, z, 1.);
}`, u, { TAPS: 8, STEPS: 8 });
const soften = shader(COMMON + `
uniform sampler2D tHalf; uniform vec2 uAxis;
void main(){ vec3 c = texture2D(tHalf, vUv).rgb; vec2 s = vec2(0.); float ws = 0., wb = 0.;
  for (int i = -3; i <= 3; i++) { vec3 q = texture2D(tHalf, vUv + uAxis * float(i)).rgb; float g = exp(-float(i * i) * .12), w = g * exp(-abs(q.b - c.b) * 5. / (1. + c.b * .12)); s.r += q.r * w; ws += w; s.g += q.g * g; wb += g; }
  gl_FragColor = vec4(s.r / ws, s.g / wb, c.b, 1.); }`, u);
// Only surfaces that give off light glow. They mark themselves by clearing the picture's alpha.
const pick = shader('varying vec2 vUv; uniform sampler2D tColor; void main(){ vec4 c = texture2D(tColor, vUv); gl_FragColor = vec4(clamp(c.rgb - .22, vec3(0.), vec3(4.)) * (1. - clamp(c.a, 0., 1.)), 1.); }', u);
const finish = shader(COMMON + `
uniform sampler2D tColor, tHalf, tBloom; uniform mat4 uInv, uBefore; uniform vec2 uSize; uniform vec4 uBall; uniform float uShade, uFog, uGlow, uBlur, uBallSize, uAspect, uCurve, uRich, uGain, uEdge; uniform vec3 uDark, uBright;
#include <tonemapping_pars_fragment>
vec3 graded(vec3 c){
  vec2 k = (vUv - .5) * vec2(min(uAspect, 1.8), 1.); c *= uGain * (1. - uEdge * smoothstep(.45, 1.05, length(k)));
  float l = dot(c, vec3(.2126, .7152, .0722)), strong = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = mix(vec3(l), c, 1. + uRich * (uRich > 0. ? 1. - .75 * strong : 1.));
  c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), uCurve);
  return c + uDark * (1. - l) * (1. - l) + uBright * l * l;
}
void main(){
  float raw = texture2D(tDepth, vUv).r, z = linear(raw);
  // contact shading and beams, read from the small picture without smearing over edges
  vec2 hs = vec2(textureSize(tHalf, 0)), g = vUv * hs - .5, f = fract(g); vec2 base = (floor(g) + .5) / hs; float ao = 0., fog = 0., ws = 0.;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec3 q = texture2D(tHalf, base + vec2(i, j) / hs).rgb; float b = (i == 0 ? 1. - f.x : f.x) * (j == 0 ? 1. - f.y : f.y) + .001, w = b / (.02 + abs(q.b - z)); ao += q.r * w; ws += w; fog += q.g * b; }
  ao = mix(1., ao / ws, uShade);
  // motion blur: how far this spot moved on screen since the last picture
  vec2 v = vec2(0.);
  if (uBlur > 0.) {
    vec4 w = uInv * vec4(vUv * 2. - 1., raw * 2. - 1., 1.), p = uBefore * (w / w.w); v = (vUv - (p.xy / p.w * .5 + .5)) * uBlur; float l = length(v); v *= min(1., .02 / max(l, 1e-5));
    if (uBallSize > 0.) { vec2 k = vec2(uAspect, 1.), a = (vUv - uBall.xy) * k, b = -uBall.zw * k; float t = clamp(dot(a, b) / max(dot(b, b), 1e-8), 0., 1.), d = length(a - b * t); if (d < uBallSize * 1.15) v = uBall.zw * .9; }
  }
  vec4 here = texture2D(tColor, vUv); vec3 c = here.rgb;
  if (dot(v, v) > 4e-7) { float n = ign(gl_FragCoord.xy) - .5; c = vec3(0.); for (int i = 0; i < 8; i++) c += texture2D(tColor, vUv + v * ((float(i) + .5 + n) / 8. - .5)).rgb; c /= 8.; }
  c *= mix(vec3(1.), mix(vec3(.05, .035, .045), vec3(1.), ao), here.a);
  c += vec3(1., .95, .86) * fog * uFog + texture2D(tBloom, vUv).rgb * uGlow;
  gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.)); gl_FragColor.rgb = graded(gl_FragColor.rgb); // film colours, once, after every light has been added
}`, u);
// Smooth edges for the High level: three.js's own one-pass filter. Ultra draws every edge four times instead.
const smooth = new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false, toneMapped: false });

export function setup(name) {
  dispose(); level = LEVELS[name]; fresh = true;
  build(4, 4);
  mirror = target({ depthBuffer: true, samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); half = target(); soft = target(); lit = target(); film = target({ type: THREE.UnsignedByteType }); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.55, 0);
  gather.defines.TAPS = level.taps; gather.defines.STEPS = level.steps; gather.needsUpdate = true;
  court.uMirror.value = mirror.texture;
}
// The picture and its distances must always be the same size, so both are made afresh together.
function build(w, h) {
  if (main) { main.depthTexture.dispose(); main.dispose(); }
  main = new THREE.WebGLRenderTarget(w, h, { type: HALF, samples: level.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  u.tColor.value = main.texture; u.tDepth.value = overlay.uDepth.value = main.depthTexture;
}
export function dispose() { if (!level) return; for (const t of [main, mirror, half, soft, lit, film]) { t.depthTexture?.dispose(); t.dispose(); } main = null; bloom.dispose(); level = null; court.uMirrorOn.value = 0; overlay.uHide.value = 0; }
export function resize(renderer) {
  if (!level) return; renderer.getDrawingBufferSize(size); const { x: w, y: h } = size, s = (t, k) => t.setSize(max2(w * k), max2(h * k));
  if (main.width !== w || main.height !== h) build(w, h); s(film, 1); smooth.uniforms.resolution.value.set(1 / w, 1 / h); s(mirror, level.mirror); s(half, level.half); s(soft, level.half); s(lit, level.bloom); bloom.setSize(max2(w * level.bloom), max2(h * level.bloom)); u.uSize.value.set(w, h); overlay.uScreen.value.set(w, h); u.uAspect.value = w / h; fresh = true;
}
const max2 = (v) => Math.max(2, Math.round(v));
const draw = (renderer, material, to) => { quad.material = material; renderer.setRenderTarget(to); quad.render(renderer); };

// ball: { x, y, z, vx, vy, vz, show }. blur is the share of a frame the shutter stays open.
export function render(renderer, scene, camera, ball, time, real, blur) {
  const back = scene.background, shadows = renderer.shadowMap; camera.updateMatrixWorld();
  // 1. The mirror image: the same scene from below the floor.
  court.uMirrorOn.value = on.reflection ? 1 : 0;
  if (on.reflection) {
    view2.fov = camera.fov; view2.aspect = camera.aspect; view2.near = camera.near; view2.far = 60; view2.updateProjectionMatrix(); view2.position.copy(camera.position); view2.position.y *= -1;
    camera.getWorldDirection(v3); v3.y *= -1; view2.up.set(0, 1, 0); view2.lookAt(v3.add(view2.position)); view2.updateMatrixWorld(); view2.layers.set(MIRRORED);
    court.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(view2.projectionMatrix).multiply(view2.matrixWorldInverse);
    scene.background = null; light.uSolid.value = 1; renderer.setClearColor(0, 0); renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, view2); scene.background = back; // shadows are drawn here too, from the same simple bodies
  }
  // 2. The hall itself, in full brightness range.
  light.uSolid.value = 0; const drawn = shadows.autoUpdate; shadows.autoUpdate = !on.reflection; renderer.setRenderTarget(main); renderer.render(scene, camera); shadows.autoUpdate = drawn; light.uSolid.value = 1;
  // 3. Contact shading and light beams.
  u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse); mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uNow.value.copy(mat); u.uInv.value.copy(mat).invert(); u.uEye.value.copy(camera.position); u.uNear.value = camera.near; u.uFar.value = camera.far; u.uTime.value = time;
  u.uShade.value = on.shading ? 1 : 0; u.uFog.value = on.fog ? 1 : 0;
  draw(renderer, gather, half); u.uAxis.value.set(1 / half.width, 0); u.tHalf.value = half.texture; draw(renderer, soften, soft); u.uAxis.value.set(0, 1 / half.height); u.tHalf.value = soft.texture; draw(renderer, soften, half); u.tHalf.value = half.texture;
  // 4. Glow, from things that give off light.
  u.uGlow.value = on.bloom ? 0.17 : 0; if (on.bloom) { draw(renderer, pick, lit); bloom.render(renderer, null, lit, 0, false); } u.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
  // 5. Motion blur, film colours, screen.
  const jump = lastView.equals(mat) ? 0 : 1; u.uBefore.value.copy(fresh ? mat : lastView); lastView.copy(mat); fresh = false; const open = on.blur && blur && real > 0 ? Math.min(1, 1 / 60 / real) * 0.5 : 0; u.uBlur.value = open * jump || (open ? 1e-4 : 0);
  u.uBallSize.value = 0;
  if (open && ball.show) { const s = 0.011, a = v3.set(ball.x, ball.y, ball.z).applyMatrix4(mat), ax = a.x, ay = a.y, w = v3.set(ball.x - ball.vx * s, ball.y - ball.vy * s, ball.z - ball.vz * s).applyMatrix4(mat); u.uBall.value.set(ax / 2 + 0.5, ay / 2 + 0.5, (ax - w.x) / 2, (ay - w.y) / 2); u.uBallSize.value = (0.115 * camera.projectionMatrix.elements[5]) / 2 / camera.position.distanceTo(w.set(ball.x, ball.y, ball.z)); }
  u.toneMappingExposure.value = renderer.toneMappingExposure;
  if (level.samples) draw(renderer, finish, null); else { draw(renderer, finish, film); smooth.uniforms.tDiffuse.value = film.texture; draw(renderer, smooth, null); }
  // 6. Rings and labels, in their exact colours.
  overlay.uHide.value = 1; scene.background = null; const auto = shadows.autoUpdate, clear = renderer.autoClear, layers = camera.layers.mask; shadows.autoUpdate = false; renderer.autoClear = false; camera.layers.set(OVERLAY); renderer.clearDepth(); renderer.render(scene, camera);
  camera.layers.mask = layers; renderer.autoClear = clear; shadows.autoUpdate = auto; scene.background = back;
}
export const cut = () => { fresh = true; }; // the camera jumped: no blur across the cut
