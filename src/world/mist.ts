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
      at.push(p.x + r.spread() * p.w * 0.5, p.y + size * 0.22, p.z + r.spread() * p.d * 0.5, size);
      look.push(p.y, p.alpha * r.range(0.6, 1), r.next() * 100, 0);
    }
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } }]),
    vertexShader: `attribute vec4 aAt; attribute vec4 aLook; uniform float uTime; varying vec2 vP; varying vec3 vL; varying float vNear;
#include <fog_pars_vertex>
void main() {
  float t = uTime * ${f(speed * 0.1)};
  vec3 c = aAt.xyz + vec3(sin(t + aLook.z), 0.0, cos(t * 0.8 + aLook.z * 1.7)) * 2.5;
  // Wide and low; upright so the lower edge can fade by height.
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + vec3(1e-4, 0.0, 0.0));
  vec3 w = c + (right * position.x + vec3(0.0, position.y * 0.36, 0.0)) * aAt.w;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  vP = position.xy; vL = vec3(w.y - aLook.x, aLook.y, aLook.z); vNear = length(mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vP; varying vec3 vL; varying float vNear;
#include <fog_pars_fragment>
void main() {
  float swirl = sin(vP.x * 3.1 + vL.z + uTime * 0.21) * sin(vP.y * 2.3 - vL.z * 1.3 + uTime * 0.17);
  float a = vL.y * pow(max(0.0, 1.0 - dot(vP, vP)), 1.5) * (0.8 + 0.35 * swirl) * smoothstep(0.0, ${f(MIST.fade)}, vL.x) * smoothstep(${f(MIST.near[0])}, ${f(MIST.near[1])}, vNear);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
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
