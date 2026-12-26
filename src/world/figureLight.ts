import * as THREE from 'three';
import { FIGURE_LIGHT, FOE_LIGHT } from '../data/skies';
import { SHIELD_LOOK } from '../data/fx';
import { extendMaterial } from './surfaces';

/** 0 in the middle of a hexagon to 1 along its border, for hexagons one unit across. */
export const HEX_GLSL = `float hexEdge(vec2 p) { vec2 s = vec2(1.0, 1.7320508), a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5, g = abs(dot(a, a) < dot(b, b) ? a : b); return smoothstep(0.38, 0.49, max(dot(g, s * 0.5), g.x)); }`;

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

/** Marks a figure as an enemy (1) or not (0): its outline takes on a warm glow, stronger with distance. */
export function hostile(m: THREE.Material, k: number): void {
  const u = m.userData.foe as { value: number } | undefined;
  if (u) u.value = k;
}

/** Sends a ripple of light over a figure from a point in the world, the shield's unless it has a colour of its own. k runs from 1 as it starts to 0. */
export function ripple(m: THREE.Material, at: THREE.Vector3, k: number, color: number = SHIELD_LOOK.color, glow: number = SHIELD_LOOK.glow): void {
  const u = m.userData.ripple as { at: { value: THREE.Vector4 }; color: { value: THREE.Color } } | undefined;
  if (!u) return;
  u.at.value.set(at.x, at.y, at.z, k);
  u.color.value.set(color).multiplyScalar(glow);
}

export function figureShade<T extends THREE.Material>(m: T): T {
  const L = FIGURE_LIGHT, F = FOE_LIGHT, W = SHIELD_LOOK, solid = { value: 1 }, foe = { value: 0 }, foeColor = { value: new THREE.Color(F.color).multiplyScalar(F.strength) };
  m.userData.solid = solid;
  const rip = { value: new THREE.Vector4(0, 0, 0, 0) }, ripColor = { value: new THREE.Color(W.color).multiplyScalar(W.glow) };
  m.userData.foe = foe;
  m.userData.ripple = { at: rip, color: ripColor };
  return extendMaterial(m, 'figure', (s) => {
    Object.assign(s.uniforms, { uFigRim: rim, uFigFill: fill, uSolid: solid, uFoe: foe, uFoeColor: foeColor, uRipple: rip, uRippleColor: ripColor });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec3 uFigRim, uFigFill, uFoeColor, uRippleColor; uniform vec4 uRipple; uniform float uSolid, uFoe;\n' + HEX_GLSL + '\n#include <common>').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uSolid < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uSolid) discard;').replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  // The edge of the form, not of every fold and rib on it.
  float figF = 1.0 - saturate(dot(normalize(mix(nonPerturbedNormal, normal, ${L.detail.toFixed(2)})), normalize(vViewPosition))), figE = pow(figF, ${L.power.toFixed(1)});
  float figUp = 0.5 + 0.5 * inverseTransformDirection(normal, viewMatrix).y;
  reflectedLight.indirectDiffuse += uFigRim * figE * mix(${L.below.toFixed(2)}, 1.0, figUp) * (diffuseColor.rgb + ${L.gloss.toFixed(2)}) + uFigFill * diffuseColor.rgb;
  if (uFoe > 0.0) reflectedLight.indirectDiffuse += uFoe * uFoeColor * pow(figF, ${F.power.toFixed(1)}) * mix(${F.near.toFixed(2)}, 1.0, smoothstep(${F.from.toFixed(1)}, ${F.to.toFixed(1)}, vViewPosition.z));
  if (uRipple.w > 0.0) {
    vec3 ripV = -vViewPosition - (viewMatrix * vec4(uRipple.xyz, 1.0)).xyz;
    float ripD = length(ripV), ripR = (1.0 - uRipple.w) * ${W.run.toFixed(2)}, ripW = exp(-pow((ripD - ripR) / ${W.wave.toFixed(2)}, 2.0));
    reflectedLight.indirectDiffuse += uRippleColor * uRipple.w * (ripW * (0.12 + hexEdge(ripV.xy / ${W.hex.toFixed(3)})) + 0.5 * figF * figF * smoothstep(ripR + 0.1, ripR - 0.2, ripD));
  }
}`,
    );
  });
}
