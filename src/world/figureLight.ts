import * as THREE from 'three';
import { FIGURE_LIGHT } from '../data/skies';
import { extendMaterial } from './surfaces';

/**
 * Extra light on anything alive, so it stands out from the ground with the sun behind it: sky light catching the
 * edges, and a little fill on the side in shade. Plain shared objects, so one write reaches every figure.
 */
const rim = { value: { x: 0, y: 0, z: 0 } }, fill = { value: { x: 0, y: 0, z: 0 } };

export function setFigureLight(d: { color: number; rim: number; fill: number } | null): void {
  const c = new THREE.Color(d?.color ?? 0);
  for (const [u, k] of [[rim, d?.rim ?? 0], [fill, d?.fill ?? 0]] as const) Object.assign(u.value, { x: c.r * k, y: c.g * k, z: c.b * k });
}

/** Sets how solid a figure is, 0 to 1. Below 1 it dissolves pixel by pixel, so what is inside never shows and nothing needs sorting. */
export function dissolve(m: THREE.Material, solid: number): boolean {
  const u = m.userData.solid as { value: number } | undefined;
  if (u) u.value = solid;
  return !!u;
}

export function figureShade<T extends THREE.Material>(m: T): T {
  const L = FIGURE_LIGHT, solid = { value: 1 };
  m.userData.solid = solid;
  return extendMaterial(m, 'figure', (s) => {
    Object.assign(s.uniforms, { uFigRim: rim, uFigFill: fill, uSolid: solid });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec3 uFigRim, uFigFill; uniform float uSolid;\n#include <common>').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uSolid < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uSolid) discard;').replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  float figE = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${L.power.toFixed(1)});
  float figUp = 0.5 + 0.5 * inverseTransformDirection(normal, viewMatrix).y;
  reflectedLight.indirectDiffuse += uFigRim * figE * mix(${L.below.toFixed(2)}, 1.0, figUp) * (diffuseColor.rgb + ${L.gloss.toFixed(2)}) + uFigFill * diffuseColor.rgb;
}`,
    );
  });
}
