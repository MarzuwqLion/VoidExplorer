import * as THREE from 'three';
import { BOULDER as B, ROCK } from '../../data/flora';
import { Rng } from '../../core/rng';
import { noise3 } from './rocks';

type V = THREE.Vector3;
interface Plane {
  n: V;
  h: number;
  /** An inside face of a crack: dark, and never worn bright at its edges. */
  crack?: boolean;
}
interface Face {
  p: Plane;
  /** Corners as indices into the hull's points, counter-clockwise from outside. */
  ring: number[];
}
interface Hull {
  pts: V[];
  faces: Face[];
}
const vec = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** The solid that lies behind every plane. */
export function hullOf(planes: readonly Plane[]): Hull {
  const pts: V[] = [], on: Set<number>[] = [], c = vec(0, 0, 0), t = vec(0, 0, 0);
  for (let i = 0; i < planes.length; i++)
    for (let j = i + 1; j < planes.length; j++)
      for (let k = j + 1; k < planes.length; k++) {
        const a = planes[i], b = planes[j], d = planes[k], det = a.n.dot(c.crossVectors(b.n, d.n));
        if (Math.abs(det) < 1e-5) continue;
        const p = c.clone().multiplyScalar(a.h).addScaledVector(t.crossVectors(d.n, a.n), b.h).addScaledVector(t.crossVectors(a.n, b.n), d.h).divideScalar(det);
        if (planes.some((q) => q.n.dot(p) > q.h + 1e-6)) continue;
        let id = pts.findIndex((q) => q.distanceToSquared(p) < 1e-8);
        if (id < 0) {
          id = pts.push(p) - 1;
          on.push(new Set());
        }
        for (const q of [i, j, k]) on[id].add(q);
      }
  const faces: Face[] = [], u = vec(0, 0, 0), w = vec(0, 0, 0);
  planes.forEach((p, i) => {
    const ring = pts.map((_, k) => k).filter((k) => on[k].has(i));
    if (ring.length < 3) return;
    const mid = ring.reduce((s, k) => s.add(pts[k]), vec(0, 0, 0)).divideScalar(ring.length);
    u.subVectors(pts[ring[0]], mid).normalize();
    w.crossVectors(p.n, u);
    const angle = (k: number): number => Math.atan2(t.subVectors(pts[k], mid).dot(w), t.dot(u));
    faces.push({ p, ring: ring.map((k) => [k, angle(k)] as const).sort((a, b) => a[1] - b[1]).map(([k]) => k) });
  });
  return { pts, faces };
}

/** Collects faces of stone. Every corner keeps the normal of its own face, so faces stay flat and only the worn strip between two of them turns. */
class Stone {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private put(p: V, n: V, k: number): number {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(k, k, k);
    return this.pos.length / 3 - 1;
  }

  /** wear is the width of the worn edges: 0 leaves them sharp. With `lit` they get a light line down the middle. */
  add(h: Hull, r: Rng, wear: number, lit: boolean): void {
    const inner = new Map<string, number>(), key = (f: number, v: number): string => f + ':' + v, tone = h.faces.map((f) => (f.p.crack ? B.crackShade : 1 + r.spread() * B.tone));
    const worn = h.pts.map(() => wear * r.range(0.5, 1.5));
    h.faces.forEach((f, i) => {
      const mid = f.ring.reduce((s, k) => s.add(h.pts[k]), vec(0, 0, 0)).divideScalar(f.ring.length);
      const ids = f.ring.map((k) => {
        const p = h.pts[k], d = p.distanceTo(mid), q = p.clone().lerp(mid, Math.min(0.42, worn[k] / Math.max(d, 1e-4))), id = this.put(q, f.p.n, tone[i]);
        inner.set(key(i, k), id);
        return id;
      });
      for (let k = 1; k + 1 < ids.length; k++) this.idx.push(ids[0], ids[k], ids[k + 1]);
    });
    if (!wear) return;
    // The strip along each edge, between the two faces that meet there.
    const edges = new Map<string, [number, number, number]>(), at = (id: number): V => vec(this.pos[id * 3], this.pos[id * 3 + 1], this.pos[id * 3 + 2]), ridge = new Map<string, number>(), seam = (u: number, v: number, end: number): string => Math.min(u, v) + ':' + Math.max(u, v) + ':' + end;
    const line = (a: number, b: number, v: number, w: number, dark: boolean, n: V): number => {
      const m = at(a).add(at(b)).multiplyScalar(0.5).lerp(h.pts[v], B.round);
      const id = this.put(m, n, dark ? B.crackShade : B.edge * r.range(0.94, 1.06));
      ridge.set(seam(v, w, v), id);
      return id;
    };
    h.faces.forEach((f, i) =>
      f.ring.forEach((a, k) => {
        const b = f.ring[(k + 1) % f.ring.length], other = edges.get(b + ':' + a);
        if (!other) {
          edges.set(a + ':' + b, [i, a, b]);
          return;
        }
        const g = other[0], a0 = inner.get(key(i, a))!, b0 = inner.get(key(i, b))!, a1 = inner.get(key(g, a))!, b1 = inner.get(key(g, b))!;
        if (!lit) {
          this.idx.push(a0, a1, b0, b0, a1, b1);
          return;
        }
        const n = f.p.n.clone().add(h.faces[g].p.n).normalize(), dark = !!f.p.crack || !!h.faces[g].p.crack, am = line(a0, a1, a, b, dark, n), bm = line(b0, b1, b, a, dark, n);
        this.idx.push(a0, am, b0, b0, am, bm, am, a1, bm, bm, a1, b1);
      }),
    );
    // What is left at each corner is a small many-sided hole. Walk round it from face to face, counter-clockwise.
    const leaving = new Map<string, number>();
    h.faces.forEach((f, i) => f.ring.forEach((v, k) => leaving.set(v + ':' + f.ring[(k + 1) % f.ring.length], i)));
    h.pts.forEach((p, v) => {
      const first = h.faces.findIndex((f) => f.ring.includes(v)), rim: number[] = [], n = vec(0, 0, 0);
      if (first < 0) return;
      let i = first, crack = false;
      do {
        const f = h.faces[i], from = f.ring[(f.ring.indexOf(v) + f.ring.length - 1) % f.ring.length], mid = ridge.get(seam(v, from, v));
        rim.push(inner.get(key(i, v))!);
        if (mid !== undefined) rim.push(mid);
        n.add(f.p.n);
        crack ||= !!f.p.crack;
        i = leaving.get(v + ':' + from)!;
      } while (i !== first);
      const c = rim.reduce((m, id) => m.add(at(id)), vec(0, 0, 0)).divideScalar(rim.length), tip = this.put(c.lerp(p, B.round * 0.6), n.normalize(), crack ? B.crackShade : lit ? B.edge : 1);
      rim.forEach((id, k) => this.idx.push(tip, id, rim[(k + 1) % rim.length]));
    });
  }
}

/**
 * Split long edges until none is over `span`, then push every point about by noise that depends only on where it is: faces
 * warp and edges turn ragged, but nothing tears, because points that share a place move together.
 */
function roughen(s: Stone, span: number, seed: number): void {
  const len = (a: number, b: number): number => Math.hypot(s.pos[a * 3] - s.pos[b * 3], s.pos[a * 3 + 1] - s.pos[b * 3 + 1], s.pos[a * 3 + 2] - s.pos[b * 3 + 2]);
  for (let pass = 0; pass < 5; pass++) {
    const mids = new Map<string, number>(), out: number[] = [];
    const mid = (a: number, b: number): number => {
      if (len(a, b) <= span) return -1;
      const k = Math.min(a, b) + ':' + Math.max(a, b), had = mids.get(k);
      if (had !== undefined) return had;
      for (const list of [s.pos, s.nor, s.col]) for (let j = 0; j < 3; j++) list.push((list[a * 3 + j] + list[b * 3 + j]) / 2);
      const id = s.pos.length / 3 - 1;
      mids.set(k, id);
      return id;
    };
    for (let i = 0; i < s.idx.length; i += 3) {
      const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]], m = [mid(t[0], t[1]), mid(t[1], t[2]), mid(t[2], t[0])], n = m.filter((x) => x >= 0).length;
      if (n === 0) out.push(...t);
      else if (n === 3) out.push(t[0], m[0], m[2], m[0], t[1], m[1], m[2], m[1], t[2], m[0], m[1], m[2]);
      else {
        // Turn the triangle so that the first edge is split, and with two split edges the second is too.
        const k = n === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3, [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], p = m[k], q = m[(k + 1) % 3];
        if (n === 1) out.push(a, p, c, p, b, c);
        else out.push(p, b, q, a, p, q, a, q, c);
      }
    }
    s.idx = out;
    if (!mids.size) break;
  }
  const [F, f] = B.rough;
  for (let i = 0; i < s.pos.length; i += 3) {
    const [x, y, z] = [s.pos[i], s.pos[i + 1], s.pos[i + 2]];
    for (let j = 0; j < 3; j++) s.pos[i + j] += noise3(x * F.scale + j * 9.1, y * F.scale, z * F.scale + j * 4.7, seed + j * 5) * F.push + noise3(x * f.scale, y * f.scale + j * 6.3, z * f.scale, seed + 40 + j * 5) * f.push;
    // Edges are worn bright in places, not in lines.
    const n = noise3(x * 3.7, y * 3.7, z * 3.7, seed + 77) * 2;
    for (let j = 0; j < 3; j++) s.col[i + j] = s.col[i + j] > B.edge * 0.9 ? 1 + (s.col[i + j] - 1) * Math.min(1, Math.max(0.1, 0.75 + n * 1.6)) : s.col[i + j] * (1 + n * 0.12);
  }
}

/** Sides, top and bottom of a block of about one unit, with a few corners knocked off. */
function block(r: Rng, sides: number, at: V, size: V, lean: number, chips = B.chips): Plane[] {
  const out: Plane[] = [], a0 = r.next() * Math.PI * 2, put = (n: V, h: number): void => {
    // Planes of a unit block, moved and stretched to where the block belongs.
    const m = vec(n.x / size.x, n.y / size.y, n.z / size.z), l = m.length();
    m.divideScalar(l);
    out.push({ n: m, h: h / l + m.dot(at) });
  };
  for (let i = 0; i < sides; i++) {
    const a = a0 + ((i + r.range(-0.4, 0.4)) / sides) * Math.PI * 2;
    // A sloping side is widest at one end, and never reaches past the block there.
    const s = r.range(B.slope[0], B.slope[1]) * lean, n = vec(Math.cos(a), s, Math.sin(a)), l = n.length();
    put(n.divideScalar(l), (0.5 * r.range(B.reach[0], B.reach[1]) - Math.abs(s) / 2) / l);
  }
  put(vec(r.spread() * B.top * lean, 1, r.spread() * B.top * lean).normalize(), 0.5);
  put(vec(0, -1, 0), 0.5);
  for (let i = 0; i < chips; i++) {
    const a = r.next() * Math.PI * 2, n = vec(Math.cos(a), r.range(0.15, 1.2), Math.sin(a)).normalize();
    // How far the block reaches that way, less a bite out of it.
    put(n, (Math.hypot(n.x, n.z) + Math.abs(n.y)) * 0.5 * r.range(B.bite[0], B.bite[1]));
  }
  return out;
}

/**
 * Broken stone filling a box one unit wide and tall, sunk so that the share `buried` of it lies below y = 0. Three kinds
 * by seed: a block split by a crack, a stack of slabs, and a block with smaller ones against it. level 0 is the finest.
 */
export function boulderGeometry(seed: number, level: 0 | 1 | 2, buried = ROCK.buried): THREE.BufferGeometry {
  const r = new Rng(seed * 1223 + 5), blocks: Plane[][] = [], kind = seed % 3;
  if (kind === 0) {
    // A leaning crack: the same block twice, each keeping one side of it.
    const p = block(r, 7, vec(0, 0, 0), vec(1, 1, 1), 1), a = r.next() * Math.PI, n = vec(Math.cos(a), r.spread() * 0.35, Math.sin(a)).normalize(), h = r.spread() * 0.12, g = B.crack / 2;
    blocks.push([...p, { n, h: h - g, crack: true }], [...p.map((q) => ({ ...q, h: q.h * (q.n.y > 0.8 ? 0.86 : 0.97) })), { n: n.clone().negate(), h: -h - g, crack: true }]);
  } else if (kind === 1) {
    // Beds of one rock, each weathered back a little further than the one below, so they climb in steps.
    const base = r.int(0, 999), beds = r.int(B.beds[0], B.beds[1]), thick = Array.from({ length: beds }, () => r.range(0.6, 1.5)), all = thick.reduce((x, y) => x + y, 0), lean = vec(r.spread(), 0, r.spread()).multiplyScalar(0.12);
    let y = -0.5, w = 1;
    thick.forEach((t, i) => {
      const h = t / all;
      // The same outline each time. Only the top one has its corners knocked off: a bite lower down would leave the bed above hanging.
      blocks.push(block(new Rng(base), 7, lean.clone().multiplyScalar(i / beds).setY(y + h / 2), vec(w, h * 1.03, w), i === beds - 1 ? 0.8 : B.bedLean, i === beds - 1 ? B.chips : 0));
      y += h;
      w *= 1 - r.range(0.02, 0.15);
    });
  } else {
    blocks.push(block(r, 6, vec(0, 0, 0), vec(0.92, 1, 0.92), 1));
    for (let i = 0; i < 3; i++) {
      const a = r.next() * Math.PI * 2, s = r.range(0.34, 0.56);
      blocks.push(block(r, 5, vec(Math.cos(a) * 0.36, -0.5 + s * r.range(0.62, 0.95), Math.sin(a) * 0.36), vec(s, s * 1.5, s), 1.4));
    }
  }
  const stone = new Stone(), box = new THREE.Box3(), hulls = blocks.map(hullOf);
  hulls.forEach((h, i) => {
    stone.add(h, new Rng(seed * 31 + i), level === 2 ? 0 : B.wear, level === 0);
    for (const p of h.pts) box.expandByPoint(p);
  });
  if (level < 2) roughen(stone, B.span[level], seed);
  const g = new THREE.BufferGeometry(), pos = new THREE.Float32BufferAttribute(stone.pos, 3), nor = (): THREE.BufferAttribute => g.attributes.normal as THREE.BufferAttribute, col = stone.col;
  g.setAttribute('position', pos);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(stone.nor, 3));
  g.setIndex(stone.idx);
  // Faces meet only through worn strips, which are too thin to pull their normals round.
  if (level < 2) g.computeVertexNormals();
  // Fill the same box every time, so the collision shape fits. The uncut solid decides, so meshes do not shift as they swap.
  const size = box.getSize(vec(0, 0, 0)), mid = box.getCenter(vec(0, 0, 0)), n = vec(0, 0, 0), up = 1 / (1 - buried);
  for (let i = 0; i < pos.count; i++) {
    const y = ((pos.getY(i) - box.min.y) / size.y - buried) * up;
    pos.setXYZ(i, (pos.getX(i) - mid.x) / size.x, y, (pos.getZ(i) - mid.z) / size.z);
    n.set(nor().getX(i) * size.x, (nor().getY(i) * size.y) / up, nor().getZ(i) * size.z).normalize();
    nor().setXYZ(i, n.x, n.y, n.z);
    // Shade gathers where the stone meets the ground.
    const k = B.foot + (1 - B.foot) * Math.min(1, Math.max(0, y / 0.4));
    for (let j = 0; j < 3; j++) col[i * 3 + j] *= k;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
