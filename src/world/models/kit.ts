import * as THREE from 'three';
import { MeshBuilder, type Finish } from '../meshBuilder';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { active } from '../../core/quality';
import { shade } from './shapes';

type V3 = [number, number, number];
const segs = (n: number): number => Math.max(6, Math.round(n * active.q.round));

/** Box with one bevel per edge: round enough for buildings at a third of the triangles used on characters. */
function rbox(w: number, h: number, d: number, r = 0.02): THREE.BufferGeometry {
  const lim = Math.min(w, h, d) / 2 - 0.0005, b = Math.min(r, lim);
  return b < active.q.bevel ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, b);
}

/** Building blocks for machines and buildings: everything has softened edges and sits in one mesh. */
export class Kit extends MeshBuilder {
  /** Rounded box centred at (x, y, z). */
  box(f: Finish, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.03, rot: V3 = [0, 0, 0]): this {
    return this.at(rbox(w, h, d, r), f, x, y, z, ...rot);
  }
  /** Cylinder with a bevelled rim; axis along y before rotation. */
  cyl(f: Finish, x: number, y: number, z: number, r: number, h: number, o: { top?: number; seg?: number; rot?: V3; bevel?: number } = {}): this {
    const t = o.top ?? r, b = Math.min(o.bevel ?? 0.02, r * 0.4, h * 0.3), s = segs(o.seg ?? 20);
    // Rims too fine to see at this quality level stay sharp.
    const pts = b < active.q.bevel / 2 ? [[0, -h / 2], [r, -h / 2], [t, h / 2], [0, h / 2]] : [[0, -h / 2], [Math.max(0.001, r - b), -h / 2], [r, -h / 2 + b], [t, h / 2 - b], [Math.max(0.001, t - b), h / 2], [0, h / 2]];
    return this.at(facetLathe(pts, s), f, x, y, z, ...(o.rot ?? [0, 0, 0]));
  }
  ball(f: Finish, x: number, y: number, z: number, r: number, s: V3 = [1, 1, 1]): this {
    return this.at(new THREE.SphereGeometry(r, segs(16), segs(12)).scale(...s), f, x, y, z);
  }
  /** Pipe or cable through points. */
  pipe(f: Finish, pts: V3[], r: number, o: { sides?: number; smooth?: boolean } = {}): this {
    const v = pts.map((p) => new THREE.Vector3(...p));
    const line = o.smooth === false || v.length < 3 ? v : new THREE.CatmullRomCurve3(v, false, 'centripetal').getPoints(Math.round(v.length * 5 * active.q.round));
    return this.tube(line, line.map(() => r), Math.max(4, Math.round((o.sides ?? 8) * active.q.round)), f);
  }
  /** Solid from an outline in the z-y plane, running along x. */
  prism(f: Finish, outline: [number, number][], length: number, o: { x?: number; bevel?: number } = {}): this {
    const s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), b = o.bevel ?? 0.05;
    const g = new THREE.ExtrudeGeometry(s, { depth: length - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, steps: 1 });
    // Extrusion runs along z; turn it so length lies on x and the outline's first axis on z.
    g.translate(0, 0, -(length - b * 2) / 2).rotateY(-Math.PI / 2).scale(1, 1, 1);
    return this.at(g, f, o.x ?? 0, 0, 0);
  }
  /** Louvred vent facing +z before rotation. */
  vent(f: Finish, x: number, y: number, z: number, w: number, h: number, yaw = 0, slats = 5): this {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    const put = (g: THREE.BufferGeometry, fin: Finish, px: number, py: number, pz: number, rx = 0): void => void this.add(g, fin, m.clone().multiply(new THREE.Matrix4().makeRotationX(rx).setPosition(px, py, pz)));
    put(rbox(w, h, 0.05, 0.015), f, 0, 0, 0);
    put(new THREE.BoxGeometry(w * 0.86, h * 0.8, 0.012), { color: 0x0c0e10, surf: 'metal' }, 0, 0, 0.022);
    for (let i = 0; i < slats; i++) put(rbox(w * 0.86, (h * 0.5) / slats, 0.02, 0.004), { ...f, color: shade(f.color, 0.8) }, 0, h * 0.8 * ((i + 0.5) / slats - 0.5), 0.034, -0.55);
    return this;
  }
  /** Row of bolts along x. */
  bolts(f: Finish, x0: number, x1: number, y: number, z: number, n: number, r = 0.025, yaw = 0): this {
    if (r < active.q.bevel / 2) return this;
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / Math.max(1, n - 1), c = Math.cos(yaw), s = Math.sin(yaw);
      this.at(new THREE.CylinderGeometry(r, r * 1.15, r, 6), f, x * c + z * s, y, z * c - x * s, Math.PI / 2, yaw, 0);
    }
    return this;
  }
}

/** Lathe with a hard edge at every corner of its outline. */
export function facetLathe(pts: number[][], seg: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, b = pos.length / 3;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(c * r0, y0, s * r0, c * r1, y1, s * r1);
      nor.push(c * nr, ny, s * nr, c * nr, ny, s * nr);
    }
    for (let k = 0; k < seg; k++) {
      const a = b + k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
