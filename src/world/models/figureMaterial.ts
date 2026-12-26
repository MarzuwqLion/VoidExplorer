import * as THREE from 'three';
import { FACE } from '../../data/tuning';
import { COMBED, FIGURE } from '../../data/figures';
import { GAZE, LIPS } from '../../data/speech';
import type { Lips } from '../speech';
import type { FaceWeights } from '../sculpt/figure';
import { PLATE } from '../../data/surfaces';
import { RIM } from '../sculpt/patch';
import { figureShade } from '../figureLight';
import { extendMaterial, surface } from '../surfaces';

/** Parts glowing harder than this are warning lamps. */
const LAMP_GLOW = 4.5;

/** Hair thinning out at its edge (glow below 0): width of a strand (m), how far it waves, how steeply it falls as it runs back over the temples, how quickly it narrows to its point, and the radius of the head it runs down behind the ears (m). */
const STRAND = { width: 0.0009, wave: 0.0016, fall: 0.75, taper: 3.2, round: 0.085 };
/** Glow of hair that is clipped short, less how much of the scalp shows through it (0 to 1); and the width and length of one such hair (m). */
export const STUBBLE = -2;
const CLIPPED = { width: 0.00055, length: 0.0034 };

/** Live face controls. aFace marks what a vertex belongs to: x above 0 is an eyelid, GUMS is inside the mouth, EYEBALL turns with the gaze. */
export interface Face {
  /** x blink 0..1, y brow lift (m), z jaw opening 0..1. */
  state: THREE.Vector3;
  /** x lip width -1..1, y smile -1..1. */
  lips: THREE.Vector2;
  /** Where the eyes point, off straight ahead (rad): x to the side, y up. */
  gaze: THREE.Vector2;
}
export const GUMS = -0.3, EYEBALL = -1;
/** Face data for glass, which has no grain at all. */
export const GLASS: FaceWeights = [COMBED, 0, 0];

/** One material for a whole character. Each figure owns its copy, so fades and hit flashes stay its own. shadow draws the shadow of a face that moves, or its shut mouth would throw one on its open mouth. */
export function figureMaterial(pivots: { eye: THREE.Vector3; jaw: THREE.Vector3; mouth: THREE.Vector3 } | null): { material: THREE.MeshStandardMaterial; shadow?: THREE.MeshDepthMaterial; face: Face | null; pulse: { value: number } } {
  const material = figureShade(surface('fabric', { space: 'local', perVertex: true, vertexColors: true }));
  // Strands of hair are finer than a pixel; let them cover part of one.
  material.alphaToCoverage = true;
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
  bool back = vSurfP.z > 0.0, side = !back && abs(normalize(vSurfN).x) > 0.62, stubble = vSurfA.w < ${(STUBBLE / 2).toFixed(1)};
  float bare = stubble ? ${STUBBLE.toFixed(1)} - vSurfA.w : -vSurfA.w, wide = stubble ? ${CLIPPED.width.toFixed(5)} : ${STRAND.width.toFixed(5)};
  float run = side ? vSurfP.z : vSurfP.y, at = side ? vSurfP.y + vSurfP.z * ${STRAND.fall.toFixed(2)} : back ? atan(vSurfP.x, vSurfP.z) * ${STRAND.round.toFixed(3)} : vSurfP.x;
  at = (at + (sin(run * 190.0) + sin(run * 83.0 + vSurfP.y * 140.0)) * ${STRAND.wave.toFixed(5)} * (back ? 0.2 : 0.5)) / wide;
  // Measured on the surface itself, as the strands change direction from one part of the head to the next.
  float px = length(fwidth(vSurfP)) * 0.8 / wide, one = fract(sin(floor(at) * 12.9898) * 43758.5453), cover;
  if (stubble) {
    // Every hair is short, and starts at a place of its own.
    float part = run / ${CLIPPED.length.toFixed(4)} + one * 7.0, end = abs(fract(part) - 0.5) * 2.0;
    one = fract(sin(floor(part) * 78.233 + floor(at) * 12.9898) * 43758.5453);
    cover = saturate((0.8 - max(abs(fract(at) - 0.5) * 2.0, end)) / max(px * 2.0, 0.1) + 0.5) * step(bare, one);
    cover = mix(cover, 1.0 - bare, smoothstep(0.35, 1.0, px));
  } else {
    float left = one - bare, thin = 1.0 - bare;
    cover = left < 0.0 ? 0.0 : saturate((left * ${STRAND.taper.toFixed(1)} - abs(fract(at) - 0.5) * 2.0) / max(px * 2.0, 0.02) + 0.5);
    // What all strands together cover, for when they are too fine to tell apart.
    cover = mix(cover, thin < ${(1 / STRAND.taper).toFixed(4)} ? thin * thin * ${(STRAND.taper / 2).toFixed(2)} : thin - ${(0.5 / STRAND.taper).toFixed(4)}, smoothstep(0.5, 1.4, px));
  }
  cover = mix(1.0, cover, smoothstep(0.0, 0.15, bare));
  // Coverage comes in a few steps; noise hides them.
  cover += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.24 * step(cover, 0.97);
  if (cover < 0.03) discard;
  diffuseColor.a *= cover;
}
#include <color_fragment>`,
      );
  });
  extendMaterial(material, 'plate', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying float vRim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = min(aFace.z, 0.0);')
      // Some parts say for themselves where their grain lies: strands run along each lock, whichever way it is combed, and ribs round each joint. Eyes have no pores.
      .replace('vSurfP = position;\n  vSurfN = normal;', `vSurfP = position;\n  vSurfN = normal;\n  if (aFace.x > ${(COMBED / 2).toFixed(1)}) { vSurfP = vec3(aFace.x - ${COMBED.toFixed(1)}, aFace.y, 0.0); vSurfN = vec3(0.0, 0.0, 1.0); }\n  else if (aFace.x < -0.6) vSurfP = vec3(0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'varying float vRim;\n#include <common>')
      .replace(
        'diffuseColor.rgb *= max(surfTone, 0.05);',
        `diffuseColor.rgb *= max(surfTone, 0.05);
// Hard plates: how far in from the rim this is (m). Paint is chipped off along the rim, and a line is cut just inside it.
bool rimmed = vRim < -0.5, rimLined = rimmed && vRim > ${((RIM.lined + RIM.bare) / 2).toFixed(1)};
float rimIn = (rimLined ? ${RIM.lined.toFixed(1)} : ${RIM.bare.toFixed(1)}) - vRim, rimPx = max(fwidth(vRim), 1e-5);
if (rimmed) {
  float chip = smoothstep(0.0, 0.6, 1.0 - rimIn / (${PLATE.worn.toFixed(4)} * max(0.1, 1.0 + surfT.x * ${PLATE.ragged.toFixed(1)})));
  vec3 bared = diffuseColor.rgb * 1.7 + 0.07;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(bared, vec3(0.3, 0.59, 0.11))), bared, ${PLATE.tint.toFixed(2)}), chip * ${PLATE.pale.toFixed(2)});
  surfT.y -= chip * ${PLATE.shine.toFixed(2)};
  if (rimLined) diffuseColor.rgb *= 1.0 - ${PLATE.dark.toFixed(2)} * saturate((${(PLATE.width / 2).toFixed(5)} - abs(rimIn - ${PLATE.line.toFixed(4)})) / rimPx + 0.5) * min(1.0, ${PLATE.width.toFixed(4)} / rimPx);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
float rimOff = rimIn - ${PLATE.line.toFixed(4)};
if (rimLined && abs(rimOff) < ${(PLATE.width / 2).toFixed(5)}) normal = surfBump(-vViewPosition, normal, vec3(sign(rimOff) * ${((PLATE.deep * 2) / PLATE.width).toFixed(3)} * smoothstep(1.0, 0.4, rimPx / ${PLATE.width.toFixed(4)}), 0.0, 0.0), vec3(-dFdx(vRim), 0.0, 0.0), vec3(-dFdy(vRim), 0.0, 0.0), faceDirection);`,
      );
  });
  if (!pivots) return { material, face: null, pulse };
  const face: Face = { state: new THREE.Vector3(), lips: new THREE.Vector2(), gaze: new THREE.Vector2() };
  const uniforms = { uFace: { value: face.state }, uEye: { value: pivots.eye }, uJaw: { value: pivots.jaw }, uMouth: { value: pivots.mouth }, uLips: { value: face.lips }, uGaze: { value: face.gaze } };
  const shadow = new THREE.MeshDepthMaterial();
  material.addEventListener('dispose', () => shadow.dispose());
  for (const m of [material, shadow]) extendMaterial<THREE.Material>(m, 'face', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${m === shadow ? 'attribute vec3 aFace; ' : ''}uniform vec3 uFace, uEye, uJaw, uMouth; uniform vec2 uLips, uGaze;
vec3 faceTurn(vec3 p, vec3 c, float a) { float s = sin(a), k = cos(a); vec2 q = p.yz - c.yz; return vec3(p.x, c.y + q.x * k - q.y * s, c.z + q.x * s + q.y * k); }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
if (aFace.x > ${(COMBED / 2).toFixed(1)} && aFace.z <= 0.0) { /* Hair of the head keeps its place; a beard goes with the lips and the jaw. */ }
else if (aFace.x < -0.6) {
  vec3 c = vec3(sign(transformed.x) * uEye.x, uEye.yz), q = transformed - c;
  float s = sin(uGaze.x), k = cos(uGaze.x);
  transformed = faceTurn(c + vec3(q.x * k + q.z * s, q.y, q.z * k - q.x * s), c, uGaze.y);
} else if (aFace.x > -0.1) {
  // Lips and the skin around them: spread or pursed, corners up or down.
  vec3 q = (transformed - uMouth) * vec3(${LIPS.reach.map((v) => v.toFixed(1)).join(', ')});
  float m = exp(-dot(q, q)), corner = smoothstep(0.006, 0.026, abs(transformed.x - uMouth.x));
  transformed.x += (transformed.x - uMouth.x) * uLips.x * ${LIPS.wide.toFixed(2)} * m;
  transformed.z += min(uLips.x, 0.0) * ${LIPS.push.toFixed(4)} * m;
  transformed.y += uLips.y * ${LIPS.smile.toFixed(4)} * corner * exp(-dot(q.yz, q.yz) * 0.6 - q.x * q.x * 0.25);
}
if (aFace.x > 0.0 && aFace.x < ${(COMBED / 2).toFixed(1)}) transformed = faceTurn(transformed, uEye, -uFace.x * aFace.x * ${FIGURE.blinkAngle.toFixed(3)});
if (aFace.x < ${(COMBED / 2).toFixed(1)}) transformed.y += uFace.y * aFace.y;
if (aFace.z > 0.0) transformed = faceTurn(transformed, uJaw, -uFace.z * aFace.z * ${FIGURE.jawAngle.toFixed(3)});`,
      );
  });
  return { material, shadow, face, pulse };
}

/** Blinks, darting eyes, brows and speech. seed keeps characters out of step; mood is the resting smile, -1 to 1. */
export function animateFace(face: Face | null, t: number, seed: number, lips: Lips | null = null, mood = 0): void {
  if (!face) return;
  const period = FACE.blinkEvery + ((seed * 7.31) % 1) * FACE.blinkJitter;
  const ph = (t + seed * 1.93) % period;
  const blink = ph < FACE.blinkTime ? Math.sin((ph / FACE.blinkTime) * Math.PI) : 0;
  face.state.set(blink, (lips?.brow ?? 0) * FACE.browLift, lips?.open ?? 0);
  // Lips stretched by a smile purse less.
  face.lips.set((lips?.wide ?? 0) * (1 - 0.3 * Math.max(0, mood)) + Math.max(0, mood) * 0.35, mood);
  // Eyes hold a point, then jump to the next.
  const beat = GAZE.every[0] + (GAZE.every[1] - GAZE.every[0]) * ((seed * 3.77) % 1), i = Math.floor((t + seed) / beat), r = (n: number): number => {
    const v = Math.sin((i + n) * 78.233 + seed * 12.9898) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  const go = Math.min(1, ((t + seed) / beat - i) * beat * GAZE.speed);
  // Every other point is straight ahead, at whoever they face.
  const hold = (n: number, k: number): number => ((i + n) % 2 ? r(n * 2 + k) : 0);
  face.gaze.set((hold(-1, 0) * (1 - go) + hold(0, 0) * go) * GAZE.side, (hold(-1, 1) * (1 - go) + hold(0, 1) * go) * GAZE.up);
}
