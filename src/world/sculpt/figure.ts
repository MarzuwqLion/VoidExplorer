import { addShadowIndex } from './shadowMesh';
import * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import { valueNoise } from '../../core/rng';
import { COMBED, CREASE, GRIME } from '../../data/figures';
import { SURF, SURFACES } from '../../data/surfaces';
import { boneWeights, evaluate, gradient, nearby, type Field, type Vec3 } from './sdf';
import { prune, sculptMesh, type Box, type MeshOptions } from './mesher';
import { hides, tailor } from './tailor';
import { patch, sheet, shoot, type PatchShape, type Piece } from './patch';
import { decal, type Stroke } from './decal';
import { Shields } from './shield';
export type { Finish };

/** Face controls per vertex: how much a point follows the eyelids, the brows and the jaw. */
export type FaceWeights = [lid: number, brow: number, jaw: number];

export interface SculptOptions extends MeshOptions {
  rigid?: string;
  soft?: number;
  /** Bone in whose frame the other options work. Boxes need one that is not turned while sculpting, such as the head. */
  frame?: string;
  under?: Field | readonly Field[];
  /** Leave out what hard plates laid before it hide. */
  shielded?: boolean;
  /** Where in the figure the layer cannot be seen, for reasons other than `under`. */
  hidden?: (x: number, y: number, z: number) => boolean;
  paint?: (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3, fin: Finish) => number | void;
  face?: (p: THREE.Vector3) => FaceWeights;
  settle?: (p: THREE.Vector3, n: THREE.Vector3, w: FaceWeights) => void;
}
/** One hair: root and tip as seen from the front (x, y), its greatest width (m) and how light it is. */
export interface Hair { root: readonly [number, number]; tip: readonly [number, number]; wide: number; tone: number }

const white = new THREE.Color(1, 1, 1);
/** How softly the skin is shared between bones, if nothing else is asked for (m). */
const SOFT = 0.022;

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
  private readonly shields = new Shields();
  constructor(
    private bones: THREE.Matrix4[],
    private names: Map<string, number>,
  ) {}

  /** How many corners of triangles there are so far. */
  get corners(): number {
    return this.idx.length;
  }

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
   * paint can tint a vertex, change its finish and return its glow (below 0: hair thinning out, see figureMaterial), and face can hand it to the
   * face controls; both get the point in the frame of `frame`, and paint also where it is in the figure. settle moves a point
   * from where it was sculpted to where it rests, before it is painted. Triangles buried inside `under`, or `hidden`, are left out.
   */
  sculpt(f: Field, cell: number, fin: Finish, o: SculptOptions = {}): this {
    const home = o.frame ? this.bones[this.names.get(o.frame)!] : null, [hx, hy, hz] = home ? home.elements.slice(12, 15) : [0, 0, 0];
    const move = (b: Box): Box => [b[0] + hx, b[1] + hy, b[2] + hz, b[3] + hx, b[4] + hy, b[5] + hz];
    const full = f.over?.hem ? tailor(f, cell) : sculptMesh(f, cell, { box: o.box && move(o.box), holes: o.holes?.map(move), rims: o.rims, fine: o.fine && ((x, y, z) => o.fine!(x - hx, y - hy, z - hz)) });
    const covers = ([o.under ?? []].flat() as Field[]).map(hides);
    if (o.hidden) covers.push(o.hidden);
    if (o.shielded) covers.push(this.shields.over(f.over?.field ?? f, f, o.soft ?? SOFT));
    const m = covers.length ? prune(full, (x, y, z) => covers.some((c) => c(x, y, z))) : full;
    const base = this.pos.length / 3;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), c = new THREE.Color();
    const inv = home ? home.clone().invert() : null, rest = new THREE.Vector3();
    const rigid = o.rigid === undefined ? -1 : this.names.get(o.rigid)!;
    const deep = fin.surf === 'skin' ? CREASE.skin : CREASE.other;
    for (let i = 0; i < m.pos.length; i += 3) {
      p.fromArray(m.pos, i);
      n.fromArray(m.nor, i);
      c.set(fin.color);
      if (inv) q.copy(p).applyMatrix4(inv);
      const w = o.face?.(inv ? q : p);
      rest.copy(p);
      if (o.settle && home && w) {
        o.settle(q, n, w);
        rest.copy(q).applyMatrix4(home);
      }
      const own = { ...fin }, glow = o.paint?.(inv ? q : p, n, c, p, own);
      const shut = m.shut[i / 3];
      c.setRGB(c.r * (1 + (deep[0] - 1) * shut), c.g * (1 + (deep[1] - 1) * shut), c.b * (1 + (deep[2] - 1) * shut));
      const [bi, bw] = rigid >= 0 ? [[rigid, 0, 0, 0], [1, 0, 0, 0]] : boneWeights(f, p.x, p.y, p.z, o.soft ?? SOFT);
      this.push(rest, n, c, typeof glow === 'number' ? { ...own, glow } : own, bi, bw, w);
    }
    for (const i of m.idx) this.idx.push(base + i);
    return this;
  }

  private piece(p: Piece, fin: Finish, weigh: (v: THREE.Vector3) => [number[], number[]], face?: FaceWeights): this {
    const base = this.pos.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(fin.color), lit = c.clone();
    for (let i = 0; i < p.pos.length; i += 3) this.push(v.fromArray(p.pos, i), n.fromArray(p.nor, i), p.tone ? lit.copy(c).multiplyScalar(p.tone[i / 3]) : c, fin, ...weigh(v), p.rim ? [0, 0, p.rim[i / 3]] : face);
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
    this.shields.add(p, o.soft ? -1 : this.names.get(bone)!);
    return this.piece(p, fin, o.soft ? (v) => boneWeights(near, v.x, v.y, v.z, o.soft!) : this.pinned(bone), o.face);
  }

  /** Paint marks on a field, or on plates that stand `height` off it: strokes in the unit square of a map as `fit` takes it. */
  paint(field: Field, bone: string, map: (u: number, v: number) => { o: Vec3; d: Vec3 }, strokes: readonly Stroke[], height: number, fin: Finish): this {
    const m = this.bones[this.names.get(bone)!], rot = new THREE.Matrix3().setFromMatrix4(m);
    return this.piece(decal(field, (u, v) => {
      const r = map(u, v);
      return { o: new THREE.Vector3(...r.o).applyMatrix4(m), d: new THREE.Vector3(...r.d).applyMatrix3(rot).normalize() };
    }, strokes, height), fin, this.pinned(bone));
  }

  /** How far a point of a bone's frame lies outside a field (m). */
  gap(field: Field, bone: string, p: Vec3): number {
    const v = new THREE.Vector3(...p).applyMatrix4(this.bones[this.names.get(bone)!]);
    return evaluate(field, v.x, v.y, v.z);
  }

  /** Where a ray given in a bone's frame first comes within `level` of a field, in that frame. */
  probe(field: Field, bone: string, o: Vec3, d: Vec3, level = 0): THREE.Vector3 {
    const m = this.bones[this.names.get(bone)!];
    return shoot(field, new THREE.Vector3(...o).applyMatrix4(m), new THREE.Vector3(...d).transformDirection(m), level, 0.5).applyMatrix4(m.clone().invert());
  }

  /** Lay hairs on a field, seen from the front of a bone that is not turned while sculpting: thin blades, pointed at both ends, that lie flat at the root and lift at the tip. */
  hairs(field: Field, bone: string, list: Hair[], lift: readonly [root: number, tip: number], fin: Finish, face?: FaceWeights): this {
    const m = this.bones[this.names.get(bone)!], pin = this.pinned(bone)(), d = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), g = new Float64Array(3), base = new THREE.Color(fin.color);
    for (const h of list) {
      const dx = h.tip[0] - h.root[0], dy = h.tip[1] - h.root[1], l = Math.hypot(dx, dy) || 1, wx = ((-dy / l) * h.wide) / 2, wy = ((dx / l) * h.wide) / 2, first = this.pos.length / 3;
      const mx = h.root[0] + dx * 0.36, my = h.root[1] + dy * 0.36, half = lift[0] + (lift[1] - lift[0]) * 0.36;
      for (const [x, y, up] of [[mx + wx, my + wy, half], [mx - wx, my - wy, half], [h.tip[0], h.tip[1], lift[1]], [h.root[0], h.root[1], lift[0]]]) {
        const p = shoot(field, new THREE.Vector3(x, y, -0.2).applyMatrix4(m), d, up, 0.3);
        gradient(field, p.x, p.y, p.z, 0.002, g);
        this.push(p, n.set(g[0], g[1], g[2]), base.clone().multiplyScalar(h.tone), fin, ...pin, face);
      }
      // Seen from the front, whichever way the hair leans.
      if (h.wide > 0) this.idx.push(first, first + 2, first + 1, first, first + 1, first + 3);
    }
    return this;
  }

  /** Add a thick sheet of cloth given in a bone's frame. weigh can hand points to other bones. */
  cloth(bone: string, fn: (u: number, v: number) => Vec3, nu: number, nv: number, thick: number, fin: Finish, o: { loop?: boolean; field?: Field; soft?: number } = {}): this {
    const m = this.bones[this.names.get(bone)!];
    const p = sheet((u, v) => new THREE.Vector3(...fn(u, v)).applyMatrix4(m), nu, nv, thick, o.loop);
    return this.piece(p, fin, o.field ? (v) => boneWeights(o.field!, v.x, v.y, v.z, o.soft ?? 0.05) : this.pinned(bone));
  }

  /** Add an ordinary geometry fixed to a bone, bending with a field as a sculpted layer does, or shared with a second bone (share: how much of a point in the frame of the first goes with that). A geometry with vertex colours keeps them; one with `comb` says where each point lies across and along its grain (m); on hair also how far the lock thins out there (0 to 1). With `jaw` as well it is a beard: how far each point goes with the jaw (above 0). */
  part(geo: THREE.BufferGeometry, bone: string, at: Vec3, fin: Finish, rot: Vec3 = [0, 0, 0], face?: FaceWeights | ((p: THREE.Vector3) => FaceWeights), bend?: { field: Field; soft: number } | { bone: string; share: (p: THREE.Vector3) => number }): this {
    const b = this.names.get(bone)!;
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    const w = new THREE.Matrix4().multiplyMatrices(this.bones[b], local), nm = new THREE.Matrix3().getNormalMatrix(w);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const gp = geo.attributes.position, gn = geo.attributes.normal, gc = geo.attributes.color as THREE.BufferAttribute | undefined, hair = geo.attributes.comb as THREE.BufferAttribute | undefined, jaw = geo.attributes.jaw as THREE.BufferAttribute | undefined;
    const base = this.pos.length / 3, other = bend && 'bone' in bend ? this.names.get(bend.bone)! : 0;
    const weigh = (): [number[], number[]] => {
      if (bend && 'field' in bend) return boneWeights(bend.field, p.x, p.y, p.z, bend.soft);
      const k = bend ? bend.share(l) : 0;
      return [[b, other, 0, 0], [1 - k, k, 0, 0]];
    };
    const p = new THREE.Vector3(), l = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < gp.count; i++) {
      l.fromBufferAttribute(gp, i).applyMatrix4(local);
      p.fromBufferAttribute(gp, i).applyMatrix4(w);
      n.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize();
      c.set(fin.color).multiply(gc ? new THREE.Color(gc.getX(i), gc.getY(i), gc.getZ(i)) : white);
      if (hair) this.push(p, n, c, { ...fin, glow: -hair.getZ(i) }, ...weigh(), [COMBED + hair.getX(i), hair.getY(i), jaw ? jaw.getX(i) : 0]);
      else this.push(p, n, c, fin, ...weigh(), typeof face === 'function' ? face(l) : face);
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

  /** Work dirt into everything added so far, in blotches that grow heavier toward the feet. amount 0 to 1. Lamps, hair and eyes stay clean. */
  soil(amount: number): this {
    const dirt = new THREE.Color(GRIME.color), c = new THREE.Color();
    for (let i = 0; i < this.pos.length; i += 3) {
      const s = (i / 3) * 4, layer = this.surf[s];
      if (this.surf[s + 3] || layer === SURF.hair || layer === SURF.coil || this.face[i] < 0) continue;
      const [x, y, z] = this.pos.slice(i, i + 3), at = (k: number): number => valueNoise((x + z * 0.7) * GRIME.size[k], (y + z * 0.45) * GRIME.size[k], 61 + k);
      const spot = 0.62 * at(0) + 0.38 * at(1) - 0.5 + (amount - 0.5) * 0.4 + GRIME.low * Math.max(0, 1 - y / 0.95);
      const k = amount * Math.min(1, Math.max(0, spot * GRIME.edge)) * (layer === SURF.skin ? GRIME.skin : layer === SURF.cloth || layer === SURF.leather || layer === SURF.fabric ? GRIME.cloth : GRIME.hard);
      c.fromArray(this.col, i).lerp(dirt, k).toArray(this.col, i);
    }
    return this;
  }

  /** Hand part of what hangs on one bone to another: how much, for a point in the frame of the first. */
  share(from: string, to: string, much: (p: THREE.Vector3) => number): this {
    const a = this.names.get(from)!, b = this.names.get(to)!, inv = this.bones[a].clone().invert(), p = new THREE.Vector3();
    for (let i = 0; i < this.bi.length; i += 4) {
      const n = this.bi.slice(i, i + 4).findIndex((v, j) => v === a && this.bw[i + j] > 0);
      if (n < 0) continue;
      const k = much(p.fromArray(this.pos, (i / 4) * 3).applyMatrix4(inv));
      if (k <= 0) continue;
      // The place of the smallest share, which is empty except where four bones meet.
      const w = this.bw[i + n], o = [0, 1, 2, 3].filter((j) => j !== n).reduce((m, j) => (this.bw[i + j] < this.bw[i + m] ? j : m), n ? 0 : 1);
      if (k >= 1) this.bi[i + n] = b;
      else if (this.bw[i + o] < 0.01) {
        this.bi[i + o] = b;
        this.bw[i + o] = w * k;
        this.bw[i + n] = w * (1 - k);
      }
    }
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
    addShadowIndex(g, new Set(['handL', 'handR', 'lowerArmL', 'lowerArmR'].flatMap((n) => this.names.get(n) ?? [])));
    g.computeBoundingSphere();
    return g;
  }
}
