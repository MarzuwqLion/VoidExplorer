import * as THREE from 'three';
import { SURF, SURFACES, TERRAIN_BLEND, type SurfId } from '../data/surfaces';
import { SURF_SAMPLE, extendMaterial, surfaceTexture } from './surfaces';

/**
 * Ground material: three surfaces blended by the vertex attribute aMix, with the third (rock) also projected onto
 * steep faces. Where two meet, the taller texture wins, so gravel pokes through snow instead of fading into it.
 */
export function terrainMaterial(layers: [SurfId, SurfId, SurfId]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const pack = layers.map((id) => new THREE.Vector4(SURFACES[id].size, SURFACES[id].bump, SURFACES[id].tone, SURF[id]));
  const rough = new THREE.Vector3(...layers.map((id) => SURFACES[id].rough));
  return extendMaterial(m, 'terrain', (s) => {
    Object.assign(s.uniforms, { uSurfTex: surfaceTexture, uLay: { value: pack }, uLayRough: { value: rough } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix; varying vec3 vMix; varying vec3 vGp; varying vec3 vGn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMix = aMix; vGp = (modelMatrix * vec4(transformed, 1.0)).xyz; vGn = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMix; varying vec3 vGp; varying vec3 vGn;
uniform vec4 uLay[3]; uniform vec3 uLayRough;
${SURF_SAMPLE}
vec3 gGrad; float gRough;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vGn);
  vec4 a = surfRead(vGp.xz / uLay[0].x, uLay[0].w), b = surfRead(vGp.zx / uLay[1].x, uLay[1].w);
  // Rock follows whichever way the face points; the top is only needed on gentle ground.
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  vec4 rx = surfRead(vGp.zy / uLay[2].x, uLay[2].w), ry = surfRead(vGp.xz / uLay[2].x, uLay[2].w), rz = surfRead(vGp.xy / uLay[2].x, uLay[2].w);
  vec3 rg = vec3(0.0, rx.y, rx.x) * w.x + vec3(ry.x, 0.0, ry.y) * w.y + vec3(rz.xy, 0.0) * w.z;
  vec2 rt = rx.zw * w.x + ry.zw * w.y + rz.zw * w.z;
  vec3 k = vMix + vec3(a.z, b.z, rt.x) * ${TERRAIN_BLEND.contrast.toFixed(2)} * step(0.02, vMix);
  k = max(k - (max(k.x, max(k.y, k.z)) - ${TERRAIN_BLEND.depth.toFixed(2)}), 0.0); k /= k.x + k.y + k.z;
  float far = surfRead(vGp.xz * ${TERRAIN_BLEND.macro.toFixed(4)}, ${SURF.soil.toFixed(1)}).z;
  float fade = 1.0 / (1.0 + dot(vViewPosition, vViewPosition) * ${TERRAIN_BLEND.bumpFade.toFixed(5)});
  gGrad = (vec3(a.x, 0.0, a.y) * uLay[0].y / uLay[0].x * k.x + vec3(b.y, 0.0, b.x) * uLay[1].y / uLay[1].x * k.y + rg * uLay[2].y / uLay[2].x * k.z) * fade;
  float tone = a.z * uLay[0].z * k.x + b.z * uLay[1].z * k.y + rt.x * uLay[2].z * k.z;
  diffuseColor.rgb *= max((1.0 + tone * 2.0) * (1.0 + far * ${TERRAIN_BLEND.macroStrength.toFixed(2)} * (1.0 - 0.6 * k.y)), 0.05);
  gRough = dot(uLayRough, k) + (a.w * k.x + b.w * k.y + rt.y * k.z) * 0.35;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = surfBump(-vViewPosition, normal, gGrad, dFdx(vGp), dFdy(vGp), faceDirection);');
  });
}
