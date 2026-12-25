import * as THREE from 'three';
import { LEAF_LIGHT as L, WIND } from '../../data/flora';
import { extendMaterial, surface } from '../surfaces';
import { swayTime } from '../sway';
import { SURF } from '../../data/surfaces';

const f = (n: number): string => n.toFixed(4);

/** Wind at a world position: a slow lean that travels across the land in gusts, plus a quick flutter. */
export const WIND_GLSL = `
uniform float uWindT;
vec3 windAt(vec2 p, float phase) {
  float g = sin(dot(p, vec2(${f(WIND.gust)}, ${f(WIND.gust * 0.7)})) * 6.2832 - uWindT * ${f(WIND.speed)});
  g = 0.55 + 0.45 * g * sin(p.y * ${f(WIND.gust * 2.3)} + uWindT * 0.31);
  float q = sin(uWindT * 5.1 + phase * 6.2832 + p.x * 1.7) * ${f(WIND.flutter)};
  return vec3(${f(WIND.lean)} * (g + q * 0.35), -0.12 * g, ${f(WIND.lean * 0.55)} * (g - q * 0.5));
}`;

/** Sunlight that comes through thin leaves. Uses the sun term left over from the light loop, so it respects shadows. */
export const THROUGH_GLSL = `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunL = directionalLights[0].direction;
  float thru = saturate(-dot(normal, sunL)) * ${f(L.through)} + pow(saturate(-dot(sunL, normalize(vViewPosition))), ${f(L.power)}) * ${f(L.toward)};
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb) * thru * LEAF_MASK;
}
#endif`;

/** Shading for foliage: leaves keep the canopy's normal on both sides and let the sun through. */
export function leafShade<T extends THREE.Material>(m: T): T {
  return extendMaterial(m, 'leaf', (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nfloat leafK = step(abs(vSurfA.x - ${SURF.leaf}.0), 0.5);\nnormal = mix(normal, normalize(vNormal), leafK);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + THROUGH_GLSL.replace('LEAF_MASK', 'leafK'));
  });
}

/** Material for trees and plants: mixes bark, leaves and glowing bulbs in one mesh, and sways in the wind. */
export function floraMaterial(sway: number): THREE.MeshStandardMaterial {
  const m = leafShade(surface('leaf', { perVertex: true, vertexColors: true, side: THREE.DoubleSide }));
  m.shadowSide = THREE.DoubleSide;
  return extendMaterial(m, 'flora', (s) => {
    s.uniforms.uWindT = swayTime;
    s.uniforms.uSway = { value: sway };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uSway;\n' + WIND_GLSL).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
vec3 swayAt = instanceMatrix[3].xyz; float swayK = 1.0 / max(length(instanceMatrix[0].xyz), 1e-3);
#else
vec3 swayAt = modelMatrix[3].xyz; float swayK = 1.0;
#endif
vec3 swayW = windAt(swayAt.xz + position.xz * 0.4, fract(position.x * 0.7 + position.y + position.z * 1.3)) * aSway * uSway * swayK;
#ifdef USE_INSTANCING
swayW = swayW * mat3(instanceMatrix) * swayK;
#endif
transformed += swayW;`,
    );
  });
}
