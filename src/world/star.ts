import * as THREE from 'three';
import { STAR_LOOK } from '../data/planets';
import { NOISE_GLSL } from './skyShader';

/** Seconds that stars and planets animate by. Scenes in space advance it. */
export const spaceTime = { value: 0 };

/** Quads face the camera around the star's centre, so it stays round even far from the middle of the view. */
const VERT = `
varying vec2 vQ; uniform float uSize;
void main() { vQ = position.xy * uSize; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }`;
const DISC = `
varying vec2 vQ; uniform float uTime, uR, uGain; uniform vec3 uHot, uCool;
${NOISE_GLSL}
void main() {
  vec2 q = vQ / uR; float r2 = dot(q, q), a = 1.0 - smoothstep(1.0 - fwidth(r2) * 1.5, 1.0, r2);
  if (a <= 0.0) discard;
  float z = sqrt(max(1.0 - r2, 0.0)), t = uTime * 0.03; vec3 n = vec3(q.x * cos(t) + z * sin(t), q.y, z * cos(t) - q.x * sin(t));
  float cells = fbm3(n * 9.0 + uTime * 0.04, 5), flow = fbm3(n * 2.6 + cells * 0.8 - uTime * 0.015, 4), spot = smoothstep(0.36, 0.28, fbm3(n * 3.0 + 20.0, 4));
  float limb = pow(z, 0.55), k = clamp(limb * 0.95 + (flow - 0.5) * 0.7 + (cells - 0.5) * 0.4, 0.0, 1.0);
  vec3 c = mix(uCool, uHot, k) * (0.4 + 0.8 * limb) * (1.0 - 0.45 * spot);
  gl_FragColor = vec4(c * uGain, a);
}`;
const CORONA = `
varying vec2 vQ; uniform float uTime, uR, uSize, uGlow; uniform vec3 uHot, uCool;
${NOISE_GLSL}
void main() {
  float r = length(vQ) / uR, edge = uSize / uR; vec2 d = normalize(vQ + 1e-6);
  if (r > edge) discard;
  float rays = fbm3(vec3(d * 3.4, r * 0.35 - uTime * 0.02), 5), fine = vnoise(vec3(d * 14.0, uTime * 0.03));
  float near = exp(-max(r - 1.0, 0.0) * 5.0) * 0.9, far = exp(-max(r - 1.0, 0.0) * 1.15) * (0.12 + 0.75 * smoothstep(0.35, 0.8, rays) * (0.7 + 0.3 * fine));
  vec3 c = uHot * near + mix(uCool, uHot, 0.35) * far;
  c *= uGlow * smoothstep(0.96, 1.02, r) * smoothstep(edge, edge * 0.55, r);
  // Only as solid as it is bright, or it would be a dark square over a page.
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
}`;

/** A star: a churning disc that dims toward its edge, and a corona of drifting rays. `gain` is how bright, for pages that cannot bloom. */
export function makeStar(radius: number, gain = STAR_LOOK.gain): THREE.Group {
  const g = new THREE.Group(), S = STAR_LOOK, hot = { value: new THREE.Color(S.hot) }, cool = { value: new THREE.Color(S.cool) }, quad = new THREE.PlaneGeometry(2, 2);
  const make = (size: number, fragmentShader: string, o: THREE.ShaderMaterialParameters): THREE.Mesh => {
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { uTime: spaceTime, uR: { value: radius }, uSize: { value: size }, uGain: { value: gain }, uGlow: { value: gain / S.gain }, uHot: hot, uCool: cool }, vertexShader: VERT, fragmentShader, ...o }));
    m.frustumCulled = false;
    g.add(m);
    return m;
  };
  make(radius * 1.02, DISC, { alphaToCoverage: true }).name = 'disc';
  make(radius * S.corona, CORONA, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true }).name = 'corona';
  return g;
}
