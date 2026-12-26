import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { active } from '../../core/quality';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import { shade } from './shapes';

type V3 = [number, number, number];

/** Cloth between u and v from -1 to 1, seen from both sides. through is how brightly sun shows on its underside. */
export function drape(k: Kit, f: Finish, nx: number, nz: number, at: (u: number, v: number) => V3, through = 0.1): void {
  const g = new THREE.PlaneGeometry(2, 2, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const under = g.clone(), n = under.attributes.normal as THREE.BufferAttribute, q = under.attributes.position as THREE.BufferAttribute;
  under.setIndex(Array.from(under.index!.array).reverse());
  for (let i = 0; i < n.count; i++) {
    q.setXYZ(i, q.getX(i) - n.getX(i) * 0.012, q.getY(i) - n.getY(i) * 0.012, q.getZ(i) - n.getZ(i) * 0.012);
    n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  k.at(g, f, 0, 0, 0).at(under, { ...f, color: shade(f.color, 0.8), glow: through }, 0, 0, 0);
}

/** Something soft and full, such as a sack or a cushion, lying on (x, y, z). */
export function pillow(k: Kit, f: Finish, x: number, y: number, z: number, w: number, h: number, d: number, rot: V3 = [0, 0, 0]): void {
  const low = active.q.id === 'low', g = new THREE.SphereGeometry(1, low ? 8 : 14, low ? 5 : 8), p = g.attributes.position as THREE.BufferAttribute, out = (v: number, e: number, s: number): number => (Math.sign(v) * Math.abs(v) ** e * s) / 2;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, out(p.getX(i), 0.5, w), out(p.getY(i), 0.85, h), out(p.getZ(i), 0.5, d));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  k.at(m, f, x, y + h / 2, z, ...rot);
}
