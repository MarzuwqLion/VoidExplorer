import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROCK } from '../../data/flora';
import { Rng, hash2, valueNoise } from '../../core/rng';

/** Smooth 3D-ish noise from three slices. */
const noise3 = (x: number, y: number, z: number, s: number): number => (valueNoise(x, y, s) + valueNoise(y + 7.3, z, s + 1) + valueNoise(z + 3.1, x, s + 2)) / 3 - 0.5;

/** What settles on rocks. A stain tints the rock (moss); a cover hides it (snow). */
export interface RockTop {
  color: number;
  cover?: boolean;
}

/**
 * A boulder about one unit across, sunk into the ground at y = 0 so its widest part meets the soil: a ball cut by random
 * planes, so it has broad broken faces, with worn rock layers and noise. Vertex colour carries moss or snow on top and shade underneath, relative to the rock.
 */
export function rockGeometry(seed: number, detail: number, top: RockTop | null, buried = ROCK.buried, base = 0xffffff): THREE.BufferGeometry {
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
  const nor = g.attributes.normal as THREE.BufferAttribute, col = new Float32Array(pos.count * 3);
  const lay = top && new THREE.Color(top.color), under = new THREE.Color(base);
  // Vertex colour multiplies the rock's own, so a cover has to cancel it.
  if (lay && top.cover) lay.setRGB(lay.r / under.r, lay.g / under.g, lay.b / under.b);
  const from = top?.cover ? ROCK.snowFrom : ROCK.mossFrom;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), n = noise3(pos.getX(i) * 3.1, y * 3.1, pos.getZ(i) * 3.1, seed + 31);
    const k = (0.5 + 0.5 * Math.min(1, Math.max(0, y / 0.45))) * (0.95 + n * 0.5);
    const c = new THREE.Color(k, k, k);
    if (lay) {
      const m = Math.min(1, Math.max(0, (nor.getY(i) + n * 1.1 - from) / 0.2)), shade = top!.cover ? 0.85 + 0.15 * k : k;
      c.lerp(new THREE.Color(lay.r * shade, lay.g * shade, lay.b * shade), m);
    }
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** The same boulder floating free, centred on the origin. */
export function asteroid(seed: number, detail: number): THREE.BufferGeometry {
  const g = rockGeometry(seed, detail, null, 0).translate(0, -0.5, 0);
  g.deleteAttribute('color');
  return g;
}
