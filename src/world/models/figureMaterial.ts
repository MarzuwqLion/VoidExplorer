import * as THREE from 'three';
import { FACE } from '../../data/tuning';
import { FIGURE } from '../../data/figures';
import { figureShade } from '../figureLight';
import { extendMaterial, surface } from '../surfaces';

/** Parts glowing harder than this are warning lamps. */
const LAMP_GLOW = 4.5;

/** Hair thinning out at its edge (glow below 0): width of a strand (m), and how far it waves. */
const STRAND = { width: 0.0011, wave: 0.0009 };

/** Live face controls: x blink 0..1, y brow lift (m), z jaw opening 0..1. */
export interface Face {
  state: THREE.Vector3;
}

/** One material for a whole character. Each figure owns its copy, so fades and hit flashes stay its own. */
export function figureMaterial(pivots: { eye: THREE.Vector3; jaw: THREE.Vector3 } | null): { material: THREE.MeshStandardMaterial; face: Face | null; pulse: { value: number } } {
  const material = figureShade(surface('fabric', { space: 'local', perVertex: true, vertexColors: true }));
  // Warning lamps (glow above LAMP_GLOW) follow the pulse; everything else glows steadily.
  const pulse = { value: 1 };
  extendMaterial(material, 'pulse', (s) => {
    s.uniforms.uPulse = pulse;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'uniform float uPulse;\n#include <common>')
      .replace('* vSurfA.w;', `* max(vSurfA.w, 0.0) * (vSurfA.w > ${LAMP_GLOW.toFixed(1)} ? uPulse : 1.0);`)
      .replace(
        '#include <color_fragment>',
        `// Strands run back from the hairline, each ending somewhere else. Too far off to tell apart, they become a plain edge.
if (vSurfA.w < 0.0) {
  float side = smoothstep(0.45, 0.8, abs(normalize(vSurfN).x)), run = mix(vSurfP.y, vSurfP.z, side);
  float at = (mix(vSurfP.x, vSurfP.y, side) + sin(run * 190.0) * ${STRAND.wave.toFixed(5)}) / ${STRAND.width.toFixed(5)}, end = fract(sin(floor(at) * 12.9898) * 43758.5453);
  if (mix(end, 0.5, smoothstep(0.5, 1.4, fwidth(at))) < -vSurfA.w) discard;
}
#include <color_fragment>`,
      );
  });
  if (!pivots) return { material, face: null, pulse };
  const face: Face = { state: new THREE.Vector3() };
  const uniforms = { uFace: { value: face.state }, uEye: { value: pivots.eye }, uJaw: { value: pivots.jaw } };
  extendMaterial(material, 'face', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aFace; uniform vec3 uFace, uEye, uJaw;
vec3 faceTurn(vec3 p, vec3 c, float a) { float s = sin(a), k = cos(a); vec2 q = p.yz - c.yz; return vec3(p.x, c.y + q.x * k - q.y * s, c.z + q.x * s + q.y * k); }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
if (aFace.x > 0.0) transformed = faceTurn(transformed, uEye, -uFace.x * aFace.x * ${FIGURE.blinkAngle.toFixed(3)});
transformed.y += uFace.y * aFace.y;
if (aFace.z > 0.0) transformed = faceTurn(transformed, uJaw, -uFace.z * aFace.z * ${FIGURE.jawAngle.toFixed(3)});`,
      );
  });
  return { material, face, pulse };
}

/** Blinks, brow movement and speech. seed keeps characters out of step. */
export function animateFace(face: Face | null, t: number, seed: number, talking: number): void {
  if (!face) return;
  const period = FACE.blinkEvery + ((seed * 7.31) % 1) * FACE.blinkJitter;
  const ph = (t + seed * 1.93) % period;
  const blink = ph < FACE.blinkTime ? Math.sin((ph / FACE.blinkTime) * Math.PI) : 0;
  // Speech: overlapping syllable rhythms with short rests, never a steady flap.
  const talk = Math.max(0, Math.sin(t * 11.3 + seed) * 0.6 + Math.sin(t * 17.9 + seed * 2.1) * 0.4) * (0.55 + 0.45 * Math.sin(t * 2.1 + seed * 0.7));
  face.state.set(blink, talking * Math.max(0, Math.sin(t * 2.7 + seed)) * FACE.browLift, talking * talk);
}
