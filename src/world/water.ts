import * as THREE from 'three';
import { WATER } from '../data/flora';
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

/** Flowing water: moving ripples, sky reflections, clear shallows that deepen in colour, and foam along the bank. */
export function buildWater(d: WaterDef, map: GroundMap): THREE.Mesh {
  const m = new THREE.MeshStandardMaterial({ color: WATER.deep, roughness: WATER.rough, metalness: 0, transparent: true });
  const shallow = new THREE.Color(WATER.shallow), foam = new THREE.Color(WATER.foam);
  extendMaterial(m, 'water', (s) => {
    Object.assign(s.uniforms, {
      uSurfTex: surfaceTexture, uWindT: swayTime, uGround: { value: map.height }, uMap: { value: new THREE.Vector4(map.min, map.size, 1 / map.n, d.y) },
      uShallow: { value: shallow }, uFoam: { value: foam },
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWaterP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWaterP; uniform float uWindT; uniform sampler2D uGround; uniform vec4 uMap; uniform vec3 uShallow; uniform vec3 uFoam;
${SURF_SAMPLE}
vec3 waterG; float waterFoam;`)
      .replace('#include <color_fragment>', `
{
  vec2 p = vWaterP.xz, flow = vec2(0.12, 1.0) * uWindT * ${WATER.flow.toFixed(3)};
  vec4 a = surfRead((p + flow) / ${WATER.ripple[0].toFixed(2)}, ${SURF.snow.toFixed(1)}), b = surfRead((p.yx * vec2(1.0, -1.0) - flow.yx * 0.6) / ${WATER.ripple[1].toFixed(2)}, ${SURF.snow.toFixed(1)});
  waterG = vec3(a.x + b.y, 0.0, a.y - b.x) * ${WATER.height.toFixed(4)} / (1.0 + dot(vViewPosition, vViewPosition) * ${WATER.calm.toFixed(5)});
  vec2 q = (p - uMap.x) / uMap.y;
  float depth = uMap.w - texture2D(uGround, clamp(q, 0.0, 1.0) * (1.0 - uMap.z) + 0.5 * uMap.z).r;
  float deep = smoothstep(0.0, ${WATER.clear.toFixed(2)}, depth);
  float lap = sin(uWindT * 0.9 + p.y * 0.35) * 0.06;
  waterFoam = (1.0 - smoothstep(0.05, 0.42, depth + lap + a.z * 0.9)) * smoothstep(-0.05, 0.04, depth) + smoothstep(0.2, 0.42, a.z + b.z * 0.8) * 0.22 * (1.0 - deep * 0.5);
  diffuseColor.rgb = mix(mix(uShallow, diffuseColor.rgb, deep), uFoam, clamp(waterFoam, 0.0, 1.0));
  diffuseColor.a = clamp(mix(0.42, 0.94, deep) + waterFoam, 0.0, 1.0) * smoothstep(-0.02, 0.05, depth);
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.8, clamp(waterFoam, 0.0, 1.0));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = surfBump(-vViewPosition, normal, waterG, dFdx(vWaterP), dFdy(vWaterP), faceDirection);');
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.x1 - d.x0, d.z1 - d.z0).rotateX(-Math.PI / 2), m);
  mesh.position.set((d.x0 + d.x1) / 2, d.y, (d.z0 + d.z1) / 2);
  mesh.receiveShadow = true;
  mesh.renderOrder = 60;
  mesh.name = 'water';
  return mesh;
}
