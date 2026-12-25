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

export function figureShade<T extends THREE.Material>(m: T): T {
  const L = FIGURE_LIGHT;
  return extendMaterial(m, 'figure', (s) => {
    Object.assign(s.uniforms, { uFigRim: rim, uFigFill: fill });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec3 uFigRim, uFigFill;\n#include <common>').replace(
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
