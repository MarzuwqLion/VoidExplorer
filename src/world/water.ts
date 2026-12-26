import * as THREE from 'three';
import { WATER } from '../data/flora';
import { STACK_MIRROR as M, type StackDef } from '../data/lake';
import { SURF } from '../data/surfaces';
import { extendMaterial, SURF_SAMPLE, surfaceTexture } from './surfaces';
import { swayTime } from './sway';
import type { GroundMap } from './flora/groundMap';

export interface WaterDef {
  /** Surface height and the rectangle it covers (m). Ground above the surface hides it. */
  y: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Things that stand in the water and show in it: the stacks, the light on their sunny and shaded sides, the green on top, and the way to the sun. */
export interface WaterMirror {
  stacks: readonly StackDef[];
  lit: THREE.Color;
  shade: THREE.Color;
  top: THREE.Color;
  sun: THREE.Vector3;
}

/** The stacks as the water shader takes them: x, z, the radius of the upright drum that stands for one, and its height with its trees. */
export function mirrorDrums(stacks: readonly StackDef[]): THREE.Vector4[] {
  return Array.from({ length: M.most }, (_, i) => (i < stacks.length ? new THREE.Vector4(stacks[i].x, stacks[i].z, stacks[i].r * M.drum, stacks[i].h + M.crown) : new THREE.Vector4()));
}

/** Flowing water: moving ripples in gusts, sky reflections, clear shallows that deepen in colour, foam along the bank, and what stands in it mirrored. */
export function buildWater(d: WaterDef, map: GroundMap, mirror: WaterMirror | null = null): THREE.Mesh {
  const m = new THREE.MeshStandardMaterial({ color: WATER.deep, roughness: WATER.rough, metalness: 0, transparent: true });
  const shallow = new THREE.Color(WATER.shallow), foam = new THREE.Color(WATER.foam);
  extendMaterial(m, 'water', (s) => {
    Object.assign(s.uniforms, {
      uSurfTex: surfaceTexture, uWindT: swayTime, uGround: { value: map.height }, uMap: { value: new THREE.Vector4(map.min, map.size, 1 / map.n, d.y) },
      uShallow: { value: shallow }, uFoam: { value: foam },
    });
    if (mirror) Object.assign(s.uniforms, { uStack: { value: mirrorDrums(mirror.stacks) }, uStackLit: { value: mirror.lit }, uStackShade: { value: mirror.shade }, uStackTop: { value: mirror.top }, uStackSun: { value: new THREE.Vector2(mirror.sun.x, mirror.sun.z).normalize() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWaterP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWaterP; uniform float uWindT; uniform sampler2D uGround; uniform vec4 uMap; uniform vec3 uShallow; uniform vec3 uFoam;
${SURF_SAMPLE}
vec3 waterG; float waterFoam, waterGust;${mirror ? `
uniform vec4 uStack[${M.most}]; uniform vec3 uStackLit, uStackShade, uStackTop; uniform vec2 uStackSun;` : ''}`)
      .replace('#include <color_fragment>', `
{
  vec2 p = vWaterP.xz, flow = vec2(0.12, 1.0) * uWindT * ${WATER.flow.toFixed(3)};
  vec4 a = surfRead((p + flow) / ${WATER.ripple[0].toFixed(2)}, ${SURF.snow.toFixed(1)}), b = surfRead((p.yx * vec2(1.0, -1.0) - flow.yx * 0.6) / ${WATER.ripple[1].toFixed(2)}, ${SURF.snow.toFixed(1)});
  // Gusts cross the water in patches: ruffled where one passes, glassy between them.
  vec2 gp = p * ${WATER.gust.size.toFixed(4)} + vec2(0.31, 0.17) * uWindT * ${WATER.gust.speed.toFixed(3)};
  waterGust = smoothstep(0.25, 0.85, 0.5 + 0.5 * sin(gp.x * 6.2832 + 1.7 * sin(gp.y * 4.1)) * sin(gp.y * 5.3 - 1.3 * sin(gp.x * 3.3)));
  float far = dot(vViewPosition, vViewPosition);
  waterG = vec3(a.x + b.y, 0.0, a.y - b.x) * ${WATER.height.toFixed(4)} * mix(${WATER.gust.calm.toFixed(2)}, 1.0, waterGust) / (1.0 + far * ${WATER.calm.toFixed(5)});
  // Far off the ripples are too small to see one by one; what is left of a gust is that the water there is dull.
  waterGust *= smoothstep(${(WATER.gust.from[0] ** 2).toFixed(1)}, ${(WATER.gust.from[1] ** 2).toFixed(1)}, far);
  vec2 q = (p - uMap.x) / uMap.y;
  float depth = uMap.w - texture2D(uGround, clamp(q, 0.0, 1.0) * (1.0 - uMap.z) + 0.5 * uMap.z).r;
  float deep = smoothstep(0.0, ${WATER.clear.toFixed(2)}, depth);
  float lap = sin(uWindT * 0.9 + p.y * 0.35) * 0.06;
  waterFoam = (1.0 - smoothstep(0.05, 0.42, depth + lap + a.z * 0.9)) * smoothstep(-0.05, 0.04, depth) + smoothstep(0.2, 0.42, a.z + b.z * 0.8) * 0.22 * (1.0 - deep * 0.5);
  diffuseColor.rgb = mix(mix(uShallow, diffuseColor.rgb, deep), uFoam, clamp(waterFoam, 0.0, 1.0));
  diffuseColor.a = clamp(mix(0.42, 0.94, deep) + waterFoam, 0.0, 1.0) * smoothstep(-0.02, 0.05, depth);
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness + waterGust * ${WATER.gust.dull.toFixed(2)}, 0.8, clamp(waterFoam, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = surfBump(-vViewPosition, normal, waterG, dFdx(vWaterP), dFdy(vWaterP), faceDirection);');
    if (mirror)
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{
  // What stands in the water, mirrored: follow the look off the surface and see whether it meets one of the stacks.
  vec3 vw = normalize(vWaterP - cameraPosition), nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), rw = reflect(vw, nw);
  rw.y = max(rw.y, 0.012);
  float aa = dot(rw.xz, rw.xz), nearest = 1e9, hit = 0.0; vec3 seen = vec3(0.0);
  for (int i = 0; i < ${M.most}; i++) {
    vec4 s = uStack[i]; vec2 o = vWaterP.xz - s.xy;
    float bb = dot(o, rw.xz), disc = bb * bb - aa * (dot(o, o) - s.z * s.z);
    if (s.z <= 0.0 || disc <= 0.0 || aa < 1e-6) continue;
    float t = (-bb - sqrt(disc)) / aa, y = rw.y * t;
    if (t <= 0.0 || t > nearest) continue;
    float m = smoothstep(0.0, ${M.soft.toFixed(2)}, disc / (aa * s.z * s.z)) * (1.0 - smoothstep(s.w * 0.9, s.w * 1.02, y));
    if (m <= 0.0) continue;
    nearest = t; hit = m;
    seen = mix(mix(uStackShade, uStackLit, smoothstep(-0.3, 0.4, dot(normalize(o + rw.xz * t), uStackSun))), uStackTop, smoothstep(s.w * 0.74, s.w * 0.86, y));
  }
  hit *= mix(${M.headOn.toFixed(2)}, ${M.glancing.toFixed(2)}, pow(1.0 - clamp(dot(-vw, nw), 0.0, 1.0), 2.5)) * (1.0 - clamp(waterFoam, 0.0, 1.0));
  outgoingLight = mix(outgoingLight, seen, hit);
  diffuseColor.a = max(diffuseColor.a, hit);
}
#include <opaque_fragment>`);
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.x1 - d.x0, d.z1 - d.z0).rotateX(-Math.PI / 2), m);
  mesh.position.set((d.x0 + d.x1) / 2, d.y, (d.z0 + d.z1) / 2);
  mesh.receiveShadow = true;
  mesh.renderOrder = 60;
  mesh.name = 'water';
  return mesh;
}
