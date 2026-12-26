import * as THREE from 'three';
import { GRAIN_X, MACRO, SKIN, SURF, SURFACES, WEAR, type SurfId } from '../data/surfaces';
import type { Quality } from '../data/quality';
import { extendMaterial } from './extendMaterial';
import { litByLamps } from './lampLight';
import { BUMP_RANGE, bakeSurfaces } from './surfaceBake';

/** The shared texture array. One uniform object, so every material sees it as soon as it is baked. */
export const surfaceTexture: { value: THREE.Texture | null } = { value: null };
let baked: { rt: THREE.WebGLArrayRenderTarget; size: number } | null = null;

let wanted = 0, work: Promise<void> = Promise.resolve();

/**
 * Make the surface textures for a quality level. Resolves once they are in use. Until then materials keep the textures
 * they had, so a change of quality in the middle of play shows no gap. Asked again before it is done, the newest size wins.
 */
export function initSurfaces(r: THREE.WebGLRenderer, q: Quality, onStep?: (done: number, of: number) => void): Promise<void> {
  const size = q.textureSize;
  if (wanted === size) return work;
  wanted = size;
  work = work.then(async () => {
    if (wanted !== size || baked?.size === size) return;
    const rt = await bakeSurfaces(r, size, q.anisotropy, onStep);
    baked?.rt.dispose();
    baked = { rt, size };
    surfaceTexture.value = rt.texture;
  }).catch((e: unknown) => {
    // Surfaces then draw flat, which is better than no game; the next change of quality tries again.
    wanted = 0;
    console.error('Surface textures could not be made', e);
  });
  return work;
}

export { extendMaterial };

/**
 * How texture space follows the object.
 * box: instanced or scaled unit boxes, measured in metres along each side, with worn edges and grime at the base.
 * world: anything fixed in the level that is not a box (rocks, terrain-like shapes).
 * local: anything that moves; texture sticks to the model.
 * uv: the mesh says for itself where the texture goes, in metres.
 */
export type SurfSpace = 'box' | 'world' | 'local' | 'uv';

export interface SurfOpts {
  color?: number;
  rough?: number;
  metal?: number;
  emissive?: number;
  emissiveIntensity?: number;
  space?: SurfSpace;
  /** Multiplies the repeat size. */
  scale?: number;
  bump?: number;
  tone?: number;
  vertexColors?: boolean;
  /** Read the surface from a vertex attribute aSurf (layer, roughness, metalness, glow), so one mesh can mix materials. */
  perVertex?: boolean;
  flat?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

const PARS_VERT = `
varying vec3 vSurfP; varying vec3 vSurfN;
#ifdef SURF_BOX
varying vec3 vSurfHalf; varying vec3 vSurfC;
#endif
#ifdef SURF_ATTR
attribute vec4 aSurf; varying vec4 vSurfA;
#endif
`;
const MAIN_VERT = `
#include <project_vertex>
#ifdef SURF_ATTR
vSurfA = aSurf;
#endif
#if defined( SURF_BOX )
  #ifdef USE_INSTANCING
  mat4 surfM = modelMatrix * instanceMatrix;
  #else
  mat4 surfM = modelMatrix;
  #endif
  vec3 surfS = vec3(length(surfM[0].xyz), length(surfM[1].xyz), length(surfM[2].xyz));
  vec3 surfC = vec3(position.x, position.y - 0.5, position.z);
  vSurfHalf = surfS * 0.5;
  vSurfC = surfC * surfS;
  vSurfP = vSurfC + fract(surfM[3].xyz * 0.37) * 7.0;
  vSurfN = normal;
#elif defined( SURF_WORLD )
  vec4 surfW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  surfW = instanceMatrix * surfW;
  #endif
  vSurfP = (modelMatrix * surfW).xyz;
  vSurfN = inverseTransformDirection(transformedNormal, viewMatrix);
#elif defined( SURF_UV )
  vSurfP = vec3(uv, 0.0);
  vSurfN = vec3(0.0, 0.0, 1.0);
#else
  vSurfP = position;
  vSurfN = normal;
#endif
`;
export const SURF_SAMPLE = `
precision highp sampler2DArray;
uniform sampler2DArray uSurfTex;
vec4 surfRead(vec2 uv, float layer) { vec4 t = texture(uSurfTex, vec3(uv, layer)); return vec4((t.xy - 0.5) * 2.0 * ${BUMP_RANGE.toFixed(1)}, t.zw - 0.5); }
/** Bump a normal from a height gradient given in the same space as the position whose screen derivatives are passed. */
vec3 surfBump(vec3 viewPos, vec3 n, vec3 grad, vec3 px, vec3 py, float face) {
  vec3 sx = dFdx(viewPos), sy = dFdy(viewPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 g = sign(det) * (dot(grad, px) * r1 + dot(grad, py) * r2);
  vec3 b = abs(det) * n - g;
  return dot(b, b) > 1e-20 ? normalize(b) : n;
}
`;
const PARS_FRAG = `
varying vec3 vSurfP; varying vec3 vSurfN;
#ifdef SURF_BOX
varying vec3 vSurfHalf; varying vec3 vSurfC;
#endif
#ifdef SURF_ATTR
varying vec4 vSurfA;
uniform vec4 uSurfTable[${Object.keys(SURF).length}];
#endif
uniform vec4 uSurf; uniform float uSurfLayer;
#ifdef SURF_BOX
uniform vec4 uWear;
#endif
${SURF_SAMPLE}
vec3 surfGrad; vec4 surfT;
void surfEval() {
  float layer = uSurfLayer; vec4 k = uSurf;
  #ifdef SURF_ATTR
  layer = floor(vSurfA.x + 0.5); k = uSurfTable[int(layer)];
  #endif
  vec3 p = vSurfP / k.x, w = abs(normalize(vSurfN));
  #ifdef SURF_BOX
  vec3 m = step(w.yzx, w) * step(w.zxy, w);
  vec4 t = m.x > 0.5 ? surfRead(p.zy, layer) : m.y > 0.5 ? surfRead(p.xz, layer) : surfRead(p.xy, layer);
  surfGrad = m.x > 0.5 ? vec3(0.0, t.y, t.x) : m.y > 0.5 ? vec3(t.x, 0.0, t.y) : vec3(t.xy, 0.0);
  surfT = vec4(t.zw, 0.0, 0.0);
  #elif defined( SURF_UV )
  vec4 t = surfRead(p.xy, layer);
  surfGrad = vec3(t.xy, 0.0);
  surfT = vec4(t.zw, 0.0, 0.0);
  #else
  w = pow(w, vec3(6.0)); w /= w.x + w.y + w.z;
  #ifdef SURF_ATTR
  bool lying = vSurfA.x - layer > ${(GRAIN_X / 2).toFixed(3)};
  #else
  const bool lying = false;
  #endif
  vec4 a = surfRead(p.zy, layer), b = surfRead(lying ? p.zx : p.xz, layer), c = surfRead(lying ? p.yx : p.xy, layer);
  if (lying) { b.xy = b.yx; c.xy = c.yx; }
  surfGrad = vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.xy, 0.0) * w.z;
  surfT = vec4(a.zw * w.x + b.zw * w.y + c.zw * w.z, 0.0, 0.0);
  #endif
  surfGrad *= k.y / k.x;
  surfT.x *= k.z; surfT.y *= k.w;
}
`;
const COLOR_FRAG = `
#include <color_fragment>
surfEval();
float surfTone = 1.0 + surfT.x * 2.0;
#ifndef SURF_ATTR
float surfMacro = surfRead((vSurfP.xz + vSurfP.y * 0.7) / uSurf.x * ${MACRO.scale.toFixed(3)} + 0.31, 1.0).z;
surfTone *= 1.0 + surfMacro * ${MACRO.strength.toFixed(2)};
#endif
diffuseColor.rgb *= max(surfTone, 0.05);
#ifdef SURF_BOX
// Worn edges: distance to the nearest edge of the box, roughened by the texture. Then grime climbing from the base.
vec3 surfE = vSurfHalf - abs(vSurfC);
float surfEdge = surfE.x + surfE.y + surfE.z - max(surfE.x, max(surfE.y, surfE.z)) - min(surfE.x, min(surfE.y, surfE.z));
float surfWear = (1.0 - smoothstep(0.0, uWear.x * (0.5 + surfMacro + surfT.x * 1.5), surfEdge)) * step(uWear.x * 3.0, min(vSurfHalf.x, min(vSurfHalf.y, vSurfHalf.z)) * 2.0) * uWear.y;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.06, clamp(surfWear, 0.0, 1.0));
diffuseColor.rgb *= 1.0 - uWear.w * (1.0 - smoothstep(0.0, uWear.z * (0.6 + surfMacro * 1.6), vSurfC.y + vSurfHalf.y)) * step(0.5, 1.0 - abs(vSurfN.y));
#endif
`;

/** Light that sinks into skin comes back warm, most of all in shade and at grazing angles. */
const SKIN_FRAG = `
if (abs(vSurfA.x - ${SURF.skin}.0) < 0.5 && vSurfA.y > 0.3) {
  float sssE = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  float sssK = mix(${SKIN.least.toFixed(2)}, 1.0, smoothstep(${SKIN.pale[0].toFixed(2)}, ${SKIN.pale[1].toFixed(2)}, diffuseColor.r));
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), mix(vec3(${SKIN.shade.join(', ')}), vec3(${SKIN.edge.join(', ')}), sssE * sssE), sssK);
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(${SKIN.lit.join(', ')}), sssK);
}`;
const wear = { value: new THREE.Vector4(WEAR.edge, WEAR.strength, WEAR.grimeHeight, WEAR.grime) };
const table = (Object.keys(SURF) as SurfId[]).map((id) => {
  const s = SURFACES[id];
  return new THREE.Vector4(s.size, s.bump, s.tone, s.gloss);
});

/** A lit material with generated surface detail. */
export function surface(id: SurfId, o: SurfOpts = {}): THREE.MeshStandardMaterial {
  const s = SURFACES[id];
  const m = new THREE.MeshStandardMaterial({
    color: o.color ?? 0xffffff,
    roughness: o.rough ?? s.rough,
    metalness: o.metal ?? s.metal,
    emissive: o.emissive ?? 0,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    vertexColors: o.vertexColors ?? false,
    flatShading: o.flat ?? false,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  const space = o.space ?? 'local';
  const defs = '#define SURF_' + space.toUpperCase() + '\n' + (o.perVertex ? '#define SURF_ATTR\n' : '');
  const uSurf = { value: new THREE.Vector4(s.size * (o.scale ?? 1), s.bump * (o.bump ?? 1), s.tone * (o.tone ?? 1), s.gloss) };
  return litByLamps(extendMaterial(m, 'surf:' + space + (o.perVertex ? ':v' : ''), (sh) => {
    Object.assign(sh.uniforms, { uSurfTex: surfaceTexture, uSurf, uSurfLayer: { value: SURF[id] }, uSurfTable: { value: o.scale ? table.map((t) => new THREE.Vector4(t.x * o.scale!, t.y * o.scale!, t.z, t.w)) : table }, uWear: wear });
    sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS_VERT).replace('#include <project_vertex>', MAIN_VERT);
    sh.fragmentShader =
      defs +
      sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PARS_FRAG)
        .replace('#include <color_fragment>', COLOR_FRAG)
        .replace('#include <roughnessmap_fragment>', o.perVertex ? 'float roughnessFactor = clamp(vSurfA.y + surfT.y, 0.04, 1.0);' : 'float roughnessFactor = clamp(roughness + surfT.y, 0.04, 1.0);')
        .replace('#include <metalnessmap_fragment>', o.perVertex ? 'float metalnessFactor = vSurfA.z;' : 'float metalnessFactor = metalness;')
        .replace('#include <emissivemap_fragment>', o.perVertex ? 'totalEmissiveRadiance += diffuseColor.rgb * vSurfA.w;' : '#include <emissivemap_fragment>')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (o.perVertex ? SKIN_FRAG : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = surfBump(-vViewPosition, normal, surfGrad, dFdx(vSurfP), dFdy(vSurfP), faceDirection);');
  }));
}
