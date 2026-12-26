import * as THREE from 'three';
import { MIST, type MistPatch } from '../data/ambience';
import { active } from '../core/quality';
import { Rng } from '../core/rng';

const f = (n: number): string => n.toFixed(3);

/** Low mist: big soft puffs that face the camera, drift, and melt into the ground instead of cutting across it. One draw call. */
export function buildMist(patches: MistPatch[], color: number, speed: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const r = new Rng(4471), at: number[] = [], look: number[] = [];
  for (const p of patches)
    for (let n = (p.w * p.d) / MIST.area * active.q.density; n > 0; n--) {
      const size = r.range(...MIST.size);
      at.push(p.x + r.spread() * p.w * 0.5, p.y + size * MIST.lift, p.z + r.spread() * p.d * 0.5, size);
      look.push(p.y, p.alpha * r.range(0.6, 1), r.next() * 100, 0);
    }
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
  const shade = new THREE.Color(color).multiplyScalar(MIST.shade).multiply(new THREE.Color(...MIST.shadeTint));
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uShade: { value: shade } }]),
    vertexShader: `attribute vec4 aAt; attribute vec4 aLook; uniform float uTime; varying vec2 vP; varying vec3 vL; varying float vNear; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  float t = uTime * ${f(speed * 0.1)};
  vec3 c = aAt.xyz + vec3(sin(t + aLook.z), 0.0, cos(t * 0.8 + aLook.z * 1.7)) * 2.5;
  // Wide and low. Seen level, a puff stands upright so its lower edge can fade by height; seen from above it lies down, so that
  // it is a pool on the ground and not a thin bar.
  vec3 to = normalize(c - cameraPosition);
  vec3 along = normalize(vec3(to.x, 0.0, to.z) + vec3(1e-4, 0.0, 0.0));
  vec3 right = vec3(-along.z, 0.0, along.x);
  vec3 tall = vec3(0.0, ${f(MIST.squat)}, 0.0) + along * ${f(MIST.pool)} * smoothstep(${f(MIST.poolFrom[0])}, ${f(MIST.poolFrom[1])}, abs(to.y));
  vec3 w = c + (right * position.x + tall * position.y) * aAt.w;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  vP = position.xy; vL = vec3(w.y - aLook.x, aLook.y, aLook.z); vNear = length(mvPosition.xyz); vW = w;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform vec3 uColor, uShade; uniform float uTime; varying vec2 vP; varying vec3 vL; varying float vNear; varying vec3 vW;
#include <fog_pars_fragment>
float mistHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mistNoise(vec2 p) {
  vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mistHash(i), mistHash(i + vec2(1.0, 0.0)), u.x), mix(mistHash(i + vec2(0.0, 1.0)), mistHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  // Wisps drift through the puff, so it is ragged and never the same shape twice.
  vec2 q = vec2(vW.x * 0.8 + vW.z * 0.6, vW.y * 2.4) * ${f(MIST.wispScale)} + vec2(uTime * ${f(speed * 0.1 * MIST.wispDrift)} + vL.z, vL.z * 1.7);
  float wisp = smoothstep(0.28, 0.78, mistNoise(q) * 0.62 + mistNoise(q * 2.3 + 7.1) * 0.38);
  float a = vL.y * pow(max(0.0, 1.0 - dot(vP, vP)), 1.5) * mix(1.0, wisp * 1.7, ${f(MIST.wisp)}) * smoothstep(0.0, ${f(MIST.fade)}, vL.x) * smoothstep(${f(MIST.near[0])}, ${f(MIST.near[1])}, vNear);
  if (a < 0.003) discard;
  // Mist is bright where the sun comes through it toward the eye and dull elsewhere.
  float toSun = pow(max(dot(normalize((vec4(vFogView, 0.0) * viewMatrix).xyz), hazeSunDir), 0.0), ${f(MIST.sunPower)});
  gl_FragColor = vec4(mix(uShade, uColor, ${f(MIST.lit)} + ${f(1 - MIST.lit)} * toSun), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 61;
  return mesh;
}
