import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROCK, ROCK_TOP } from '../../data/flora';
import { GRAIN, SURF, SURFACES } from '../../data/surfaces';
import { Rng, hash2, valueNoise } from '../../core/rng';
import { extendMaterial, surface } from '../surfaces';

/** Smooth 3D-ish noise from three slices. */
export const noise3 = (x: number, y: number, z: number, s: number): number => (valueNoise(x, y, s) + valueNoise(y + 7.3, z, s + 1) + valueNoise(z + 3.1, x, s + 2)) / 3 - 0.5;

/** What settles on rocks: moss, or a cover of snow. */
export interface RockTop {
  color: number;
  cover?: boolean;
}

/** Up close the big rock texture has nothing left to show, so a finer, chipped one is laid over it, as on the cliffs. */
function chipped(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const T = SURFACES.stone;
  return extendMaterial(m, 'chipped', (s) => {
    s.fragmentShader = s.fragmentShader.replace('float surfTone = 1.0 + surfT.x * 2.0;', `{
  float grain = 1.0 - smoothstep(${GRAIN.fade[0].toFixed(1)}, ${GRAIN.fade[1].toFixed(1)}, length(vViewPosition));
  if (grain > 0.01) {
    vec3 q = vSurfP / ${T.size.toFixed(2)}, w = pow(abs(normalize(vSurfN)), vec3(6.0)); w /= w.x + w.y + w.z;
    vec4 a = surfRead(q.zy, ${SURF.stone.toFixed(1)}), b = surfRead(q.xz, ${SURF.stone.toFixed(1)}), c = surfRead(q.xy, ${SURF.stone.toFixed(1)});
    vec3 chip = (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.xy, 0.0) * w.z) * ${(T.bump / T.size).toFixed(4)};
    surfGrad += chip / (1.0 + length(chip) * ${GRAIN.soften.toFixed(1)}) * grain;
    surfT.x += (a.z * w.x + b.z * w.y + c.z * w.z) * ${T.tone.toFixed(2)} * grain;
  }
}
float surfTone = 1.0 + surfT.x * 2.0;`);
  });
}

/** Rock with moss or snow lying wherever a face looks up, broken up by the grain of the stone. */
export function rockMaterial(color: number, top: RockTop | null): THREE.MeshStandardMaterial {
  const m = chipped(surface('rock', { color, space: 'world', vertexColors: true }));
  if (!top) return m;
  const S = SURFACES[top.cover ? 'snow' : 'soil'], T = top.cover ? ROCK_TOP.snow : ROCK_TOP.moss, lay = { value: new THREE.Color(top.color) };
  return extendMaterial(m, top.cover ? 'snowed' : 'mossed', (s) => {
    s.uniforms.uTop = lay;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec3 uTop;\n#include <common>').replace(
      'float roughnessFactor = clamp(roughness + surfT.y,',
      `vec4 topT = surfRead(vSurfP.zx / ${S.size.toFixed(2)}, ${SURF[top.cover ? 'snow' : 'soil'].toFixed(1)});
float topK = smoothstep(${T.from.toFixed(2)}, ${T.to.toFixed(2)}, normalize(vSurfN).y + surfT.x * ${T.grain.toFixed(2)} + topT.z * ${T.fray.toFixed(2)} + surfMacro * ${T.patch.toFixed(2)});
diffuseColor.rgb = mix(diffuseColor.rgb, uTop * (1.0 + topT.z * ${T.tone.toFixed(2)}), topK * ${T.hides.toFixed(2)});
surfGrad = mix(surfGrad, vec3(topT.y, 0.0, topT.x) * ${(S.bump / S.size).toFixed(5)}, topK * ${T.hides.toFixed(2)});
float roughnessFactor = clamp(mix(roughness, ${S.rough.toFixed(2)}, topK) + surfT.y,`,
    );
  });
}

/**
 * A boulder about one unit across, sunk into the ground at y = 0 so its widest part meets the soil: a ball cut by random
 * planes, so it has broad broken faces, with worn rock layers and noise. Vertex colour carries the shade underneath; rockMaterial lays moss or snow on top.
 */
export function rockGeometry(seed: number, detail: number, buried = ROCK.buried): THREE.BufferGeometry {
  const r = new Rng(seed * 977 + 13);
  const planes: { n: THREE.Vector3; h: number }[] = [];
  for (let i = 0; i < ROCK.planes; i++) {
    const n = new THREE.Vector3(r.spread(), r.spread() * 0.8 + 0.12, r.spread()).normalize();
    planes.push({ n, h: 0.34 + r.next() * 0.13 });
  }
  planes.push({ n: new THREE.Vector3(r.spread() * 0.25, 1, r.spread() * 0.25).normalize(), h: 0.36 + r.next() * 0.06 });
  const tilt = new THREE.Vector2(r.spread() * 0.35, r.spread() * 0.35);
  const src = new THREE.IcosahedronGeometry(1, detail);
  src.deleteAttribute('normal');
  src.deleteAttribute('uv');
  const g = mergeVertices(src);
  const pos = g.attributes.position as THREE.BufferAttribute, d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    // Distance to the cut surface along d, blended where planes meet.
    let s = Math.exp(-0.56 / ROCK.blend);
    for (const p of planes) {
      const k = d.dot(p.n);
      if (k > 0.05) s += Math.exp(-p.h / k / ROCK.blend);
    }
    let t = -Math.log(s) * ROCK.blend;
    t += ROCK.noise * (noise3(d.x * 2.3 + seed, d.y * 2.3, d.z * 2.3, seed) * 1.5 + noise3(d.x * 7, d.y * 7 + seed, d.z * 7, seed + 9) * 0.6);
    // Harder and softer beds: soft ones are worn back.
    const bed = (d.y * t + tilt.x * d.x * t + tilt.y * d.z * t) * ROCK.beds * 2 + seed, f = bed - Math.floor(bed);
    t *= 1 - ROCK.bedDepth * (hash2(Math.floor(bed), seed, 3) + (f > 0.8 ? 1 : 0)) * Math.sqrt(Math.max(0, 1 - d.y * d.y));
    pos.setXYZ(i, d.x * t, d.y * t, d.z * t);
  }
  // Fill the same box every time, so the collision shape fits.
  g.computeBoundingBox();
  const b = g.boundingBox!, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, (pos.getX(i) - mid.x) / size.x, ((pos.getY(i) - b.min.y) / size.y - buried) / (1 - buried), (pos.getZ(i) - mid.z) / size.z);
  g.computeVertexNormals();
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), n = noise3(pos.getX(i) * 3.1, y * 3.1, pos.getZ(i) * 3.1, seed + 31);
    const k = (0.5 + 0.5 * Math.min(1, Math.max(0, y / 0.45))) * (0.95 + n * 0.5);
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** The same boulder floating free, centred on the origin. */
export function asteroid(seed: number, detail: number): THREE.BufferGeometry {
  const g = rockGeometry(seed, detail, 0).translate(0, -0.5, 0);
  g.deleteAttribute('color');
  return g;
}
