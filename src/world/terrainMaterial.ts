import * as THREE from 'three';
import { FACING, GRAIN, JOINTS, SETTLED, STRATA, SURF, SURFACES, TERRAIN_BLEND, type BedLook, type SurfId } from '../data/surfaces';
import { COVER, SCAR } from '../data/flora';
import { scarSpots } from './flora/scars';
import { litByLamps } from './lampLight';
import { SURF_SAMPLE, extendMaterial, surfaceTexture } from './surfaces';

/**
 * Ground material: three surfaces blended by the vertex attribute aMix, with the third (rock) also projected onto
 * steep faces. Where two meet, the taller texture wins, so gravel pokes through snow instead of fading into it.
 */
const vec = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

export function terrainMaterial(layers: [SurfId, SurfId, SurfId], grassRange = 0, snow?: number, border?: { rock: THREE.Color; soil: THREE.Color }, beds?: BedLook): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const pack = layers.map((id) => new THREE.Vector4(SURFACES[id].size, SURFACES[id].bump, SURFACES[id].tone, SURF[id]));
  const rough = new THREE.Vector3(...layers.map((id) => SURFACES[id].rough));
  const from = beds?.from ?? STRATA.from, to = beds?.to ?? STRATA.to, tint = (i: number): string => `vec3(${beds!.tints[i].map((v) => v.toFixed(3)).join(', ')})`;
  return litByLamps(extendMaterial(m, 'terrain' + (snow === undefined ? '' : ':snow') + (beds ? ':beds' : ''), (s) => {
    Object.assign(s.uniforms, { uScar: scarSpots, uSurfTex: surfaceTexture, uLay: { value: pack }, uLayRough: { value: rough }, uGrassTo: { value: grassRange }, uSnow: { value: new THREE.Color(snow ?? 0) }, uBorder: { value: border ? new THREE.Vector3(border.rock.r - border.soil.r, border.rock.g - border.soil.g, border.rock.b - border.soil.b) : new THREE.Vector3() } });
    if (snow !== undefined) s.fragmentShader = '#define SETTLED_SNOW\n' + s.fragmentShader;
    if (beds) s.fragmentShader = '#define PAINTED_BEDS\n' + s.fragmentShader;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix; attribute float aSteep; varying vec3 vMix; varying float vSteep; varying vec3 vGp; varying vec3 vGn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMix = aMix; vSteep = aSteep; vGp = (modelMatrix * vec4(transformed, 1.0)).xyz; vGn = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMix; varying float vSteep; varying vec3 vGp; varying vec3 vGn;
uniform vec4 uLay[3]; uniform vec3 uLayRough; uniform float uGrassTo; uniform vec3 uSnow; uniform vec3 uBorder; uniform vec4 uScar[${SCAR.max}];
${SURF_SAMPLE}
vec3 gGrad; float gRough;
// What lies on the worn edge above some beds, snow or growth: the share of beds left bare, and how far it frays.
float bedTop(float y, float bare, float fray) {
  float b = floor(y), f = y - b, h = fract(sin(b * 91.7) * 43758.5), edge = 0.62 + 0.24 * h;
  return step(bare, fract(h * 7.3)) * smoothstep(edge + fray, edge + 0.06 + fray, f) * (1.0 - smoothstep(0.84 + fray, 0.97 + fray, f));
}
float bedSnow(float y) { return bedTop(y, ${SETTLED.beds.toFixed(2)}, 0.0); }
#ifdef PAINTED_BEDS
// Formations: runs of beds of one colour, some a single bed thick and some several.
float formationOf(float bed) { return floor(bed * ${(1 / (beds?.formation ?? 1)).toFixed(4)} + ${(beds?.uneven ?? 0).toFixed(2)} * sin(bed * 1.3)); }
vec3 formationTint(float f) {
  float h = fract(sin(f * 12.7 + 4.1) * 43758.5);
  return h < ${(beds?.shares[0] ?? 0).toFixed(3)} ? ${beds ? tint(0) : 'vec3(1.0)'} : h < ${((beds?.shares[0] ?? 0) + (beds?.shares[1] ?? 0)).toFixed(3)} ? ${beds ? tint(1) : 'vec3(1.0)'} : h < ${((beds?.shares[0] ?? 0) + (beds?.shares[1] ?? 0) + (beds?.shares[2] ?? 0)).toFixed(3)} ? ${beds ? tint(2) : 'vec3(1.0)'} : ${beds ? tint(3) : 'vec3(1.0)'};
}
float formationHard(float f) { return step(0.45, fract(sin(f * 12.7 + 4.1) * 43758.5 * 3.3)); }
#endif
vec3 gBedTint; float gGrowth;
// Blocks along a wall between upright cracks, for one pair of beds: x = tone, y = lean of the face along the wall.
vec2 joints(float u, float y, float near) {
  float row = floor(y / ${JOINTS.beds.toFixed(1)}), h = fract(sin(row * 57.3 + 3.1) * 43758.5), size = mix(${JOINTS.block[0].toFixed(2)}, ${JOINTS.block[1].toFixed(2)}, h);
  float q = u / size + h * 31.0, id = floor(q), f = fract(q), e = min(f, 1.0 - f) * size, k = fract(sin(id * 12.99 + row * 78.2) * 43758.5), line = floor(q + 0.5);
  float there = step(${JOINTS.skip.toFixed(2)}, fract(sin(line * 39.35 + row * 11.1) * 43758.5)), w = ${JOINTS.width.toFixed(3)} * (0.6 + k);
  float crack = (1.0 - smoothstep(w * 0.3, w + fwidth(u) * 1.5, e)) * there * near;
  return vec2((k - 0.5) * ${JOINTS.tone.toFixed(2)} - crack * ${JOINTS.dark.toFixed(2)}, (k - 0.5) * 2.0 * ${JOINTS.lean.toFixed(2)} + (f > 0.5 ? 1.0 : -1.0) * crack * 0.5);
}
// Layered beds: x = tone of the bed, y = slope of its worn edge.
vec2 strata(float y) {
  float b = floor(y), f = y - b, h = fract(sin(b * 91.7) * 43758.5), n = fract(sin((b + 1.0) * 91.7) * 43758.5);
  float edge = 0.62 + 0.24 * h, k = smoothstep(edge, 1.0, f);
  return vec2(mix(h, n, k) - 0.5 - 0.55 * smoothstep(edge - 0.1, edge, f) * (1.0 - smoothstep(edge, edge + 0.12, f)), (n - h) * k * (1.0 - k) * 4.0 - 0.5 * (1.0 - k) * smoothstep(edge - 0.14, edge, f));
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vGn);
  // The face itself. At the foot of a wall smoothed corners still say "wall" over ground that is almost flat, and textures
  // read from the side would smear along it. Far land has faces 10 m wide, where the smooth normal looks better.
  vec3 face = normalize(cross(dFdx(vGp), dFdy(vGp))); face *= sign(dot(face, n) + 1e-5);
  face = normalize(mix(face, n, smoothstep(${FACING.smooth[0].toFixed(1)}, ${FACING.smooth[1].toFixed(1)}, length(vViewPosition))));
  vec4 a = surfRead(vGp.xz / uLay[0].x, uLay[0].w), b = surfRead(vGp.zx / uLay[1].x, uLay[1].w);
  // Rock follows whichever way the face points; the top is only needed on gentle ground.
  vec3 w = pow(abs(mix(n, face, ${FACING.share.toFixed(2)})), vec3(5.0)); w /= w.x + w.y + w.z;
  vec4 rx = surfRead(vGp.zy / uLay[2].x, uLay[2].w), ry = surfRead(vGp.xz / uLay[2].x, uLay[2].w), rz = surfRead(vGp.xy / uLay[2].x, uLay[2].w);
  vec3 rg = vec3(0.0, rx.y, rx.x) * w.x + vec3(ry.x, 0.0, ry.y) * w.y + vec3(rz.xy, 0.0) * w.z;
  vec2 rt = rx.zw * w.x + ry.zw * w.y + rz.zw * w.z;
  vec3 mx = vMix;
  float far = surfRead(vGp.xz * ${TERRAIN_BLEND.macro.toFixed(4)}, ${SURF.soil.toFixed(1)}).z;
#ifdef SETTLED_SNOW
  // Judge steepness by the face itself: blending between corners would run snow up the cliffs in spikes. Far land has faces
  // 10 m wide, where the smooth normal looks better.
  float lies = smoothstep(${SETTLED.face[0].toFixed(2)}, ${SETTLED.face[1].toFixed(2)}, mix(abs(normalize(cross(dFdx(vGp), dFdy(vGp))).y), n.y, smoothstep(${SETTLED.smooth[0].toFixed(1)}, ${SETTLED.smooth[1].toFixed(1)}, length(vViewPosition))) + (b.z + rt.x) * ${SETTLED.fray.toFixed(2)});
  // One gentle square among steep ones would show as a white tile, and level snow would end at a wall in a ruled line.
  lies *= smoothstep(${SETTLED.foot[0].toFixed(2)}, ${SETTLED.foot[1].toFixed(2)}, vSteep * (1.0 + max(b.z + rt.x + far, 0.0) * ${SETTLED.torn.toFixed(2)}));
  mx = vec3(mx.x, mx.y * lies, mx.z + mx.y * (1.0 - lies));
#endif
  vec3 k = mx + vec3(a.z, b.z, rt.x) * ${TERRAIN_BLEND.contrast.toFixed(2)} * step(0.02, mx);
  k = max(k - (max(k.x, max(k.y, k.z)) - ${TERRAIN_BLEND.depth.toFixed(2)}), 0.0); k /= k.x + k.y + k.z;
  // Colour runs evenly between corners; shift it by as much as the texture shows more rock, or less, than that.
  diffuseColor.rgb = max(diffuseColor.rgb + uBorder * (k.z - mx.z) * mx.x / max(mx.x + mx.y, 0.001), 0.02);
  float fade = 1.0 / (1.0 + dot(vViewPosition, vViewPosition) * ${TERRAIN_BLEND.bumpFade.toFixed(5)});
  gGrad = (vec3(a.x, 0.0, a.y) * uLay[0].y / uLay[0].x * k.x + vec3(b.y, 0.0, b.x) * uLay[1].y / uLay[1].x * k.y + rg * uLay[2].y / uLay[2].x * k.z) * fade;
  float tone = a.z * uLay[0].z * k.x + b.z * uLay[1].z * k.y + rt.x * uLay[2].z * k.z;
  // Up close the big rock texture turns to smears, so a finer one takes over.
  float grain = k.z * (1.0 - smoothstep(${GRAIN.fade[0].toFixed(1)}, ${GRAIN.fade[1].toFixed(1)}, length(vViewPosition)));
  if (grain > 0.01) {
    vec3 q = vGp / ${SURFACES.stone.size.toFixed(2)};
    vec4 fx = surfRead(q.zy, ${SURF.stone.toFixed(1)}), fy = surfRead(q.xz, ${SURF.stone.toFixed(1)}), fz = surfRead(q.xy, ${SURF.stone.toFixed(1)});
    vec3 chip = (vec3(0.0, fx.y, fx.x) * w.x + vec3(fy.x, 0.0, fy.y) * w.y + vec3(fz.xy, 0.0) * w.z) * ${(SURFACES.stone.bump / SURFACES.stone.size).toFixed(4)};
    // Creases steeper than this would catch a low sun as bright specks.
    gGrad += chip / (1.0 + length(chip) * ${GRAIN.soften.toFixed(1)}) * grain;
    tone += (fx.z * w.x + fy.z * w.y + fz.z * w.z) * ${SURFACES.stone.tone.toFixed(2)} * grain;
  }
  float steep = smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, 1.0 - n.y) * smoothstep(${FACING.beds[0].toFixed(2)}, ${FACING.beds[1].toFixed(2)}, 1.0 - face.y) * k.z;
  gBedTint = vec3(1.0); gGrowth = 0.0;
  if (steep > 0.0) {
    vec4 bend = surfRead(vec2(vGp.x + vGp.z, vGp.z - vGp.x) / ${STRATA.warpSize.toFixed(1)}, ${SURF.snow.toFixed(1)});
    vec2 a1 = strata((vGp.y + bend.z * ${STRATA.warp.toFixed(2)} + rt.x * ${STRATA.rough.toFixed(2)}) / ${STRATA.bed.toFixed(2)}), a2 = strata((vGp.y + bend.z * ${STRATA.warp.toFixed(2)} + rt.x * ${STRATA.rough.toFixed(2)}) / ${(STRATA.bed * 0.27).toFixed(3)} + 7.0);
    tone += (a1.x + a2.x * 0.45) * ${STRATA.tone.toFixed(2)} * steep;
    gGrad.y += (a1.y + a2.y * 0.4) * ${STRATA.ledge.toFixed(2)} * steep * fade;
    // Upright cracks, read along whichever way the wall runs, and stains where water comes down it.
    float jy = (vGp.y + bend.z * ${STRATA.warp.toFixed(2)}) / ${STRATA.bed.toFixed(2)}, bent = (rt.x * 0.6 + bend.w) * ${JOINTS.wander.toFixed(2)}, side = w.x + w.z + 1e-4, jn = smoothstep(90.0, 30.0, length(vViewPosition));
    vec2 jx = joints(vGp.z + bent, jy, jn) * w.x / side, jz = joints(vGp.x + bent + 40.0, jy, jn) * w.z / side;
    float wet = surfRead(vec2(vGp.z, vGp.y * ${(JOINTS.stain[0] / JOINTS.stain[1]).toFixed(3)}) / ${JOINTS.stain[0].toFixed(1)}, ${SURF.soil.toFixed(1)}).z * w.x / side + surfRead(vec2(vGp.x, vGp.y * ${(JOINTS.stain[0] / JOINTS.stain[1]).toFixed(3)}) / ${JOINTS.stain[0].toFixed(1)}, ${SURF.soil.toFixed(1)}).z * w.z / side;
    tone += (jx.x + jz.x - smoothstep(0.02, 0.2, wet + far * 0.4) * ${JOINTS.stainDark.toFixed(2)}) * steep;
    gGrad += vec3(jz.y, 0.0, jx.y) * steep * fade;
#ifdef PAINTED_BEDS
    {
      // A formation changes colour at the lip of a bed, where the bed above begins.
      float py = jy + rt.x * ${(STRATA.rough / STRATA.bed).toFixed(3)}, pb = floor(py), pf = py - pb, lip = 0.62 + 0.24 * fract(sin(pb * 91.7) * 43758.5);
      float fa = formationOf(pb), fb = formationOf(pb + 1.0), up = smoothstep(lip - 0.02, lip + 0.03 + fwidth(py) * 1.5, pf);
      vec3 paint = mix(formationTint(fa), formationTint(fb), up);
      // A hard formation stands out over the one below it and shades the rock under its lip.
      paint *= 1.0 - ${(beds?.shade ?? 0).toFixed(2)} * step(0.5, fb - fa) * formationHard(fb) * smoothstep(lip - ${(beds?.under ?? 0).toFixed(2)}, lip, pf) * (1.0 - up);
      gBedTint = mix(vec3(1.0), paint, steep);
      float runs = surfRead(vec2((vGp.x + vGp.z) / ${(beds?.growth.run ?? 1).toFixed(1)}, pb * 0.37), ${SURF.soil.toFixed(1)}).z;
      gGrowth = bedTop(py, ${(1 - (beds?.growth.beds ?? 0)).toFixed(2)}, (a.z - 0.1) * ${((beds?.growth.rag ?? 0) * 0.2).toFixed(3)}) * steep * smoothstep(0.0, 0.14, runs + far * 0.5) * ${(beds?.growth.cover ?? 0).toFixed(2)};
    }
#endif
  }
  diffuseColor.rgb *= max((1.0 + tone * 2.0) * (1.0 + far * ${TERRAIN_BLEND.macroStrength.toFixed(2)} * (1.0 - 0.6 * k.y)), 0.05);
#ifdef PAINTED_BEDS
  diffuseColor.rgb = mix(diffuseColor.rgb * gBedTint, ${beds ? vec(beds.growth.color) : 'vec3(0.0)'} * (1.0 + a.z * uLay[0].z * 2.0), gGrowth);
#endif
#ifdef SETTLED_SNOW
  {
    float rag = b.z * ${SETTLED.rag.toFixed(2)} * fade + far * ${SETTLED.patch.toFixed(2)};
    float lie = smoothstep(${SETTLED.from.toFixed(2)}, ${SETTLED.to.toFixed(2)}, n.y + rag + rt.x * 0.25) * step(0.02, k.z) * lies;
    vec4 bend = surfRead(vec2(vGp.x + vGp.z, vGp.z - vGp.x) / ${STRATA.warpSize.toFixed(1)}, ${SURF.snow.toFixed(1)});
    float by = (vGp.y + bend.z * ${STRATA.warp.toFixed(2)} + rt.x * ${STRATA.rough.toFixed(2)}) / ${STRATA.bed.toFixed(2)};
    float cover = max(max(lie, k.y), bedSnow(by) * steep * smoothstep(0.02, 0.16, surfRead(vec2((vGp.x + vGp.z) / ${SETTLED.run.toFixed(1)}, floor(by) * 0.37), ${SURF.soil.toFixed(1)}).z + far * 0.5 + b.z * 0.5) * ${SETTLED.dust.toFixed(2)});
    diffuseColor.rgb = mix(diffuseColor.rgb, uSnow * (1.0 + b.z * uLay[1].z * 2.0) * (1.0 - vec3(0.26, 0.16, 0.06) * ${SETTLED.ice.toFixed(2)} * clamp(0.5 + far * 2.0, 0.0, 1.0)), cover);
    gGrad = mix(gGrad, vec3(b.y, 0.0, b.x) * uLay[1].y / uLay[1].x * fade, max(cover - k.y, 0.0) * 0.8);
  }
#endif
  // Soil sits in shade between the blades, out to where the grass thins away.
  if (uGrassTo > 0.0) diffuseColor.rgb *= mix(1.0, ${COVER.under.toFixed(2)}, smoothstep(0.35, 0.8, vMix.x) * smoothstep(${STRATA.to.toFixed(2)}, ${(STRATA.from * 0.5).toFixed(2)}, 1.0 - n.y) * (1.0 - smoothstep(0.45, 1.15, length(vViewPosition) / uGrassTo)));
  // Marks eaten or burnt into the ground: soot in the middle of a burn, scorched earth round it. They go as the grass comes back.
  for (int i = 0; i < ${SCAR.max}; i++) {
    vec4 sc = uScar[i]; float burnt = step(sc.z, 0.0);
    float sk = min(1.0, sc.w * 2.5) * (1.0 - smoothstep(mix(0.6, 0.15, burnt), 1.0, length(vGp.xz - sc.xy) / abs(sc.z) + (a.z + b.z) * 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(${vec(SCAR.acid.ground)}, mix(${vec(SCAR.burn.singe)} * 0.5, ${vec(SCAR.burn.ground)}, smoothstep(0.25, 0.8, sk)), burnt), sk * mix(0.7, 0.95, burnt));
  }
  gRough = dot(uLayRough, k) + (a.w * k.x + b.w * k.y + rt.y * k.z) * 0.35;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = surfBump(-vViewPosition, normal, gGrad, dFdx(vGp), dFdy(vGp), faceDirection);');
  }));
}
