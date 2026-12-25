import { addShadowIndex } from './shadowMesh';
import * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import { CREASE } from '../../data/figures';
import { SURF, SURFACES } from '../../data/surfaces';
import { boneWeights, evaluate, nearby, type Field, type Vec3 } from './sdf';
import { sculptMesh, type SculptMesh } from './mesher';
import { patch, sheet, type PatchShape, type Piece } from './patch';
export type { Finish };

/** Face controls per vertex: how much a point follows the eyelids, the brows and the jaw. */
export type FaceWeights = [lid: number, brow: number, jaw: number];

const white = new THREE.Color(1, 1, 1);

/** How deep a triangle must lie inside something else to be dropped (m). */
const BURIED = 0.0015;
/** A mesh without the triangles that lie wholly inside a field, nor the vertices only they used. */
function exposed(m: SculptMesh, under: Field): SculptMesh {
  const n = m.pos.length / 3, deep = new Uint8Array(n), to = new Int32Array(n).fill(-1), pos: number[] = [], nor: number[] = [], shut: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) deep[i] = evaluate(under, m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) < -BURIED ? 1 : 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    if (deep[m.idx[t]] && deep[m.idx[t + 1]] && deep[m.idx[t + 2]]) continue;
    for (let e = 0; e < 3; e++) {
      const i = m.idx[t + e];
      if (to[i] < 0) {
        to[i] = shut.length;
        pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
        nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
        shut.push(m.shut[i]);
      }
      idx.push(to[i]);
    }
  }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), shut: Float32Array.from(shut), idx: Uint32Array.from(idx) };
}

/** Collects sculpted layers and hard parts into one skinned mesh with one material. */
export class FigureBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private face: number[] = [];
  private bi: number[] = [];
  private bw: number[] = [];
  private idx: number[] = [];
  constructor(
    private bones: THREE.Matrix4[],
    private names: Map<string, number>,
  ) {}

  private push(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, f: Finish, bi: number[], bw: number[], face?: FaceWeights): void {
    const s = SURFACES[f.surf];
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    this.surf.push(SURF[f.surf], f.rough ?? s.rough, f.metal ?? s.metal, f.glow ?? 0);
    this.face.push(...(face ?? [0, 0, 0]));
    this.bi.push(...bi);
    this.bw.push(...bw);
  }

  /**
   * Add a sculpted layer. rigid pins every vertex to one bone (armour); otherwise weights come from the solids nearby.
   * paint can tint a vertex and return its glow (below 0: hair thinning out, see figureMaterial), and face can hand it to the
   * face controls; both get the point in the frame of `frame`, and paint also where it is in the figure. Triangles buried
   * inside `under` are left out.
   */
  sculpt(f: Field, cell: number, fin: Finish, o: { rigid?: string; soft?: number; frame?: string; under?: Field; paint?: (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3) => number | void; face?: (p: THREE.Vector3) => FaceWeights } = {}): this {
    const m = o.under ? exposed(sculptMesh(f, cell), o.under) : sculptMesh(f, cell);
    const base = this.pos.length / 3;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), c = new THREE.Color();
    const inv = o.frame ? this.bones[this.names.get(o.frame)!].clone().invert() : null;
    const rigid = o.rigid === undefined ? -1 : this.names.get(o.rigid)!;
    const deep = fin.surf === 'skin' ? CREASE.skin : CREASE.other;
    for (let i = 0; i < m.pos.length; i += 3) {
      p.fromArray(m.pos, i);
      n.fromArray(m.nor, i);
      c.set(fin.color);
      if (inv) q.copy(p).applyMatrix4(inv);
      const glow = o.paint?.(inv ? q : p, n, c, p);
      const shut = m.shut[i / 3];
      c.setRGB(c.r * (1 + (deep[0] - 1) * shut), c.g * (1 + (deep[1] - 1) * shut), c.b * (1 + (deep[2] - 1) * shut));
      const [bi, bw] = rigid >= 0 ? [[rigid, 0, 0, 0], [1, 0, 0, 0]] : boneWeights(f, p.x, p.y, p.z, o.soft ?? 0.022);
      this.push(p, n, c, typeof glow === 'number' ? { ...fin, glow } : fin, bi, bw, o.face?.(inv ? q : p));
    }
    for (const i of m.idx) this.idx.push(base + i);
    return this;
  }

  private piece(p: Piece, fin: Finish, weigh: (v: THREE.Vector3) => [number[], number[]], face?: FaceWeights): this {
    const base = this.pos.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(fin.color);
    for (let i = 0; i < p.pos.length; i += 3) this.push(v.fromArray(p.pos, i), n.fromArray(p.nor, i), c, fin, ...weigh(v), face);
    for (const i of p.idx) this.idx.push(base + i);
    return this;
  }
  private pinned(bone: string): () => [number[], number[]] {
    const w: [number[], number[]] = [[this.names.get(bone)!, 0, 0, 0], [1, 0, 0, 0]];
    return () => w;
  }

  /**
   * Fit a plate or strap to a field. map returns a ray in the bone's frame. soft spreads the weights over nearby bones
   * so straps and belts bend with the body; without it the piece is rigid.
   */
  fit(field: Field, bone: string, map: (u: number, v: number) => { o: Vec3; d: Vec3 }, shape: PatchShape, fin: Finish, o: { soft?: number; reach?: number; max?: number; face?: FaceWeights } = {}): this {
    const m = this.bones[this.names.get(bone)!], rot = new THREE.Matrix3().setFromMatrix4(m);
    const mid = map(0, 0), c = new THREE.Vector3(...mid.o).applyMatrix4(m);
    const near = nearby(field, c.x, c.y, c.z, o.reach ?? 0.32);
    const p = patch(near, (u, v) => {
      const r = map(u, v);
      return { o: new THREE.Vector3(...r.o).applyMatrix4(m), d: new THREE.Vector3(...r.d).applyMatrix3(rot) };
    }, shape, o.max);
    return this.piece(p, fin, o.soft ? (v) => boneWeights(near, v.x, v.y, v.z, o.soft!) : this.pinned(bone), o.face);
  }

  /** Add a thick sheet of cloth given in a bone's frame. weigh can hand points to other bones. */
  cloth(bone: string, fn: (u: number, v: number) => Vec3, nu: number, nv: number, thick: number, fin: Finish, o: { loop?: boolean; field?: Field; soft?: number } = {}): this {
    const m = this.bones[this.names.get(bone)!];
    const p = sheet((u, v) => new THREE.Vector3(...fn(u, v)).applyMatrix4(m), nu, nv, thick, o.loop);
    return this.piece(p, fin, o.field ? (v) => boneWeights(o.field!, v.x, v.y, v.z, o.soft ?? 0.05) : this.pinned(bone));
  }

  /** Add an ordinary geometry fixed to a bone. A geometry with vertex colours keeps them. */
  part(geo: THREE.BufferGeometry, bone: string, at: Vec3, fin: Finish, rot: Vec3 = [0, 0, 0], face?: FaceWeights | ((p: THREE.Vector3) => FaceWeights)): this {
    const b = this.names.get(bone)!;
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    const w = new THREE.Matrix4().multiplyMatrices(this.bones[b], local), nm = new THREE.Matrix3().getNormalMatrix(w);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const gp = geo.attributes.position, gn = geo.attributes.normal, gc = geo.attributes.color as THREE.BufferAttribute | undefined;
    const base = this.pos.length / 3;
    const p = new THREE.Vector3(), l = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < gp.count; i++) {
      l.fromBufferAttribute(gp, i).applyMatrix4(local);
      p.fromBufferAttribute(gp, i).applyMatrix4(w);
      n.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize();
      c.set(fin.color).multiply(gc ? new THREE.Color(gc.getX(i), gc.getY(i), gc.getZ(i)) : white);
      this.push(p, n, c, fin, [b, 0, 0, 0], [1, 0, 0, 0], typeof face === 'function' ? face(l) : face);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < gp.count; i++) this.idx.push(base + i);
    geo.dispose();
    return this;
  }

  /** Add a finished kit mesh (it carries its own colours and surfaces), fixed to a bone and given in that bone's frame. */
  merge(geo: THREE.BufferGeometry, bone: string): this {
    const b = this.names.get(bone)!, a = geo.attributes, base = this.pos.length / 3, p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(this.bones[b]);
    for (let i = 0; i < a.position.count; i++) {
      p.fromBufferAttribute(a.position as THREE.BufferAttribute, i).applyMatrix4(this.bones[b]);
      this.pos.push(p.x, p.y, p.z);
      p.fromBufferAttribute(a.normal as THREE.BufferAttribute, i).applyMatrix3(nm).normalize();
      this.nor.push(p.x, p.y, p.z);
      for (let k = 0; k < 3; k++) this.col.push(a.color.getComponent(i, k));
      for (let k = 0; k < 4; k++) this.surf.push(a.aSurf.getComponent(i, k));
      this.face.push(0, 0, 0);
      this.bi.push(b, 0, 0, 0);
      this.bw.push(1, 0, 0, 0);
    }
    for (let i = 0; i < geo.index!.count; i++) this.idx.push(base + geo.index!.getX(i));
    geo.dispose();
    return this;
  }

  /** skinned = false leaves out the bone and face data, for rigid props. */
  build(skinned = true): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const f32 = (a: number[], n: number) => new THREE.BufferAttribute(Float32Array.from(a), n);
    g.setAttribute('position', f32(this.pos, 3));
    g.setAttribute('normal', f32(this.nor, 3));
    g.setAttribute('color', f32(this.col, 3));
    g.setAttribute('aSurf', f32(this.surf, 4));
    if (skinned) {
      g.setAttribute('aFace', f32(this.face, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(this.bi), 4));
      g.setAttribute('skinWeight', f32(this.bw, 4));
    }
    g.setIndex(new THREE.BufferAttribute(this.pos.length / 3 > 65535 ? Uint32Array.from(this.idx) : Uint16Array.from(this.idx), 1));
    addShadowIndex(g);
    g.computeBoundingSphere();
    return g;
  }
}
