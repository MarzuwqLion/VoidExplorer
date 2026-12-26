import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOD, PROP_PATCH, ROCK, TREE } from '../data/flora';
import { LEVEL_GLOW, type SurfId } from '../data/surfaces';
import { active } from '../core/quality';
import { hash2 } from '../core/rng';
import type { BoxPrim, CylPrim, Prim, RockPrim, TreePrim } from './level';
import { quatYawPitch } from './level';
import { surface, type SurfSpace } from './surfaces';
import { LodField, type LodItem } from './flora/lodField';
import { floraMaterial } from './flora/leafMaterial';
import { lanternGeometry, treeGeometry } from './flora/plants';
import { canopyPoints, type Shedding } from './flora/leafFall';
import { boulderGeometry } from './flora/boulder';
import { rockMaterial, type RockTop } from './flora/rocks';
import { buildModel, buildStairs, kitMaterial } from './models/registry';

const UP = new THREE.Vector3(0, 1, 0);
function key(p: { color: number; emissive?: number; mat?: string }): string {
  return p.color + ':' + (p.emissive ?? 0) + ':' + (p.mat ?? '');
}
/** Which generated surface a level material uses. */
const SURF_OF: Record<string, SurfId> = { metal: 'panel', concrete: 'concrete', rock: 'rock', organic: 'bark', fabric: 'fabric', ground: 'soil' };

/** Lit material for a level piece. Boxes get plating, worn edges and grime in their own space. */
export function levelMaterial(p: { color: number; emissive?: number; mat?: string }, space: SurfSpace): THREE.Material {
  if (p.mat === 'glass') return new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.3, emissive: p.emissive ?? 0 });
  if (p.emissive) return new THREE.MeshStandardMaterial({ color: p.color, emissive: p.emissive, emissiveIntensity: LEVEL_GLOW, roughness: 0.6 });
  return surface(SURF_OF[p.mat ?? 'concrete'] ?? 'concrete', { color: p.color, space });
}

function instanced(geo: THREE.BufferGeometry, m: THREE.Material, mats: THREE.Matrix4[], shadow = true): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, m, mats.length);
  mats.forEach((mm, i) => im.setMatrixAt(i, mm));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = shadow;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  return im;
}
function solid(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function group<T>(list: T[], k: (t: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const t of list) {
    const id = k(t);
    if (!m.has(id)) m.set(id, []);
    m.get(id)!.push(t);
  }
  return [...m.values()];
}
const place = (x: number, y: number, z: number, rot: number, sx = 1, sy = 1, sz = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, rot), new THREE.Vector3(sx, sy, sz));

/** Small non-solid boxes with this model are drawn as glowing lantern plants of the same height. */
const PLANT = 'lantern';

export interface LevelView {
  group: THREE.Group;
  /** Named pieces that missions hide or animate. */
  byId: Map<string, THREE.Object3D>;
  /** Everything whose detail depends on the camera. More may be added. */
  fields: LodField[];
  /** Trees in leaf, for the leaves that fall from them. */
  shedding: Shedding[];
  /** Choose detail for the current camera. Call once per frame. */
  update(cam: THREE.PerspectiveCamera): void;
}

type Ground = (x: number, z: number) => number;

/** Build every primitive. top is what settles on rocks: moss, snow or nothing. ground lets rocks and trees on a slope reach down to the soil. */
export function buildLevelView(prims: Prim[], top: RockTop | null = null, ground: Ground | null = null): LevelView {
  const out = new THREE.Group(), byId = new Map<string, THREE.Object3D>(), fields: LodField[] = [], shedding: Shedding[] = [];
  const of = <K extends Prim['kind']>(kind: K) => prims.filter((p) => p.kind === kind && p.draw !== false) as Extract<Prim, { kind: K }>[];
  const add = (o: THREE.Object3D, id?: string): void => {
    out.add(o);
    if (id) byId.set(id, o);
  };
  const field = (f: LodField): void => {
    fields.push(f);
    out.add(f.group);
  };

  const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const boxes = of('box'), plain = boxes.filter((p) => !p.model);
  const at = (p: BoxPrim): THREE.Matrix4 => place(p.x, p.y ?? 0, p.z, p.rotY ?? 0, p.w, p.h, p.d);
  for (const p of plain.filter((b) => b.id)) {
    // Named boxes are separate meshes so they can be hidden or animated.
    const mesh = new THREE.Mesh(unitBox, levelMaterial(p, 'box'));
    mesh.applyMatrix4(at(p));
    mesh.castShadow = !p.noShadow;
    mesh.receiveShadow = true;
    add(mesh, p.id);
  }
  for (const l of group(plain.filter((b) => !b.id), (p) => key(p) + (p.noShadow ? ':ns' : ''))) add(instanced(unitBox, levelMaterial(l[0], 'box'), l.map(at), !l[0].noShadow));

  // Detailed models: repeated ones are instanced, one-offs are joined into a mesh per patch of ground.
  const models = boxes.filter((p) => p.model && p.model !== PLANT), glowing = boxes.filter((p) => p.model === PLANT);
  const kit = kitMaterial(), single = new Map<string, THREE.BufferGeometry[]>();
  const join = (x: number, z: number, g: THREE.BufferGeometry): void => {
    const id = Math.floor(x / PROP_PATCH) + ':' + Math.floor(z / PROP_PATCH);
    if (!single.has(id)) single.set(id, []);
    single.get(id)!.push(g);
  };
  for (const l of group(models, (p) => [p.model, p.w.toFixed(2), p.h.toFixed(2), p.d.toFixed(2), p.color, p.id ?? ''].join())) {
    const g = buildModel(l[0].model!, l[0]), m = l.map((p) => place(p.x, p.y ?? 0, p.z, p.rotY ?? 0));
    // Wood keeps its own space, so that its grain turns with it.
    if (l[0].id || l.length > 2 || l[0].model === 'log') add(instanced(g, kit, m), l[0].id);
    else l.forEach((p, i) => join(p.x, p.z, g.clone().applyMatrix4(m[i])));
  }
  for (const p of of('cyl')) {
    if (!p.model) continue;
    const g = buildModel(p.model, { w: p.r * 2, h: p.h, d: p.r * 2, color: p.color }).translate(p.x, p.y ?? 0, p.z);
    if (!p.id) join(p.x, p.z, g);
    else add(solid(g, kit), p.id);
  }
  for (const p of of('cyl')) if (!p.model) add(cylinder(p, top), p.id);
  for (const p of of('ramp')) {
    const dx = p.x1 - p.x0, dz = p.z1 - p.z0, dy = p.y1 - p.y0;
    const len = Math.hypot(dx, dz);
    const th = p.thickness ?? 0.4;
    const yaw = Math.atan2(-dx, -dz), q = quatYawPitch(yaw, Math.atan2(dy, len));
    if (p.model) {
      const g = p.model === 'stairs' ? buildStairs(p.width, len, dy).applyMatrix4(place(p.x0, p.y0, p.z0, yaw)) : buildModel(p.model, { w: p.width, h: th, d: Math.hypot(len, dy), color: p.color });
      if (p.model !== 'stairs') g.translate(0, -th, 0).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).translate((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2);
      join((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, g);
      continue;
    }
    const mesh = new THREE.Mesh(unitBox, levelMaterial(p, 'box'));
    mesh.scale.set(p.width, th, Math.hypot(len, dy));
    mesh.quaternion.set(q.x, q.y, q.z, q.w);
    mesh.position.set((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2 - th / 2, (p.z0 + p.z1) / 2).sub(new THREE.Vector3(0, th / 2, 0).applyQuaternion(mesh.quaternion));
    mesh.castShadow = mesh.receiveShadow = true;
    add(mesh);
  }
  for (const l of single.values()) add(solid(mergeGeometries(l), kit));
  if (of('rock').length) rocks(of('rock'), top, ground).forEach(field);
  if (of('tree').length || glowing.length) {
    const mat = floraMaterial(1);
    trees(of('tree'), mat, ground, shedding).forEach(field);
    lanterns(glowing, mat).forEach(field);
  }
  return { group: out, byId, fields, shedding, update: (cam) => fields.forEach((f) => f.update(cam)) };
}

/** Rock pillars are cut like boulders; everything else is a plain drum. */
function cylinder(p: CylPrim, top: RockTop | null): THREE.Mesh {
  if (p.mat === 'rock') {
    const g = boulderGeometry(Math.round(hash2(Math.round(p.x), Math.round(p.z), 5) * 30) * 3 + 1, rockDetail()[0], ROCK.pillarBuried), m = new THREE.Mesh(g, rockMaterial(p.color, top));
    m.scale.set(p.r * 2.3, p.h * 1.08, p.r * 2.3);
    m.position.set(p.x, p.y ?? 0, p.z);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(p.rTop ?? p.r, p.r, p.h, p.seg && p.seg < 9 ? p.seg : 28), levelMaterial(p, 'world'));
  mesh.position.set(p.x, (p.y ?? 0) + p.h / 2, p.z);
  mesh.castShadow = !p.noShadow;
  mesh.receiveShadow = true;
  return mesh;
}

const level = () => LOD[active.q.id];
const rockDetail = (): readonly (0 | 1 | 2)[] => (active.q.id === 'low' ? [1, 2, 2] : [0, 1, 2]);
/** How far the soil drops away from height y within a and b metres of a spot, looking in n directions (m). */
function dropAround(ground: Ground | null, x: number, y: number, z: number, a: number, b: number, n: number): number {
  let drop = 0;
  if (ground) for (let i = 0; i < n; i++) drop = Math.max(drop, y - ground(x + Math.cos((i / n) * Math.PI * 2) * a, z + Math.sin((i / n) * Math.PI * 2) * b));
  return drop;
}

/** Where a rock lies: none stands bolt upright, but those people take cover behind keep close to the box they collide as. */
function tipped(p: RockPrim, drop: number): THREE.Matrix4 {
  const a = hash2(Math.round(p.x * 11), Math.round(p.z * 11), 61) * Math.PI * 2, by = ROCK.lean[p.cover ? 0 : p.solid === false ? 2 : 1] * (0.35 + 0.65 * hash2(Math.round(p.x * 11), Math.round(p.z * 11), 62));
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), by).multiply(new THREE.Quaternion().setFromAxisAngle(UP, p.rotY ?? 0));
  return new THREE.Matrix4().compose(new THREE.Vector3(p.x, (p.y ?? 0) - 0.05 - drop, p.z), q, new THREE.Vector3(p.w * 1.04, p.h * 1.1 + drop, p.d * 1.04));
}

function rocks(list: RockPrim[], top: RockTop | null, ground: Ground | null): LodField[] {
  const drop = (p: RockPrim): number => Math.min(ROCK.reach, dropAround(ground, p.x, p.y ?? 0, p.z, p.w * 0.45, p.d * 0.45, 4));
  return group(list, (p) => p.color + ':' + (p.seed % (ROCK.variants / 2))).map((l) => {
    const p0 = l[0], seed = (p0.seed % (ROCK.variants / 2)) + (p0.color % 7) * 10 + 1;
    const items = l.map((p): LodItem => ({ m: tipped(p, drop(p)), r: Math.hypot(p.w, p.h, p.d) / 2, y: p.h / 2, tint: new THREE.Color().setScalar(0.88 + 0.26 * hash2(Math.round(p.x * 7), Math.round(p.z * 7), 3)) }));
    return new LodField(rockDetail().map((d) => boulderGeometry(seed, d)), rockMaterial(p0.color, top), items, level().rock, level().view);
  });
}

/** How deep a tree is set so that its roots meet the soil on the low side too (m). */
export function treeSink(p: TreePrim, ground: Ground | null): number {
  const s = p.h / TREE.height, foot = TREE.foot * s;
  return Math.min(TREE.reach, Math.max(0, dropAround(ground, p.x, p.y ?? 0, p.z, foot, foot, 16) + (TREE.sure - TREE.buried) * s));
}

function trees(list: TreePrim[], mat: THREE.Material, ground: Ground | null, shedding: Shedding[]): LodField[] {
  const variant = (p: TreePrim): number => Math.floor(hash2(Math.round(p.x * 3), Math.round(p.z * 3), 21) * 2);
  return group(list, (p) => [p.style, p.color, p.canopy, variant(p)].join()).map((l) => {
    const p0 = l[0], look = { seed: p0.seed + variant(p0) * 13 + (p0.canopy % 11), bark: p0.color, canopy: p0.style === 'dead' ? null : p0.canopy };
    const items = l.map((p): LodItem => {
      const s = p.h / TREE.height, r = hash2(Math.round(p.x * 5), Math.round(p.z * 5), 8);
      return { m: place(p.x, (p.y ?? 0) - treeSink(p, ground), p.z, r * Math.PI * 2, s, s * (0.94 + r * 0.12), s), r: p.h * 0.62, y: p.h * 0.55, tint: new THREE.Color().setHSL(0.08 * r, 0.16 * r, 0.9 + 0.1 * r) };
    });
    const meshes = [0, 1, 2].map((d) => treeGeometry(look, d));
    if (look.canopy !== null) {
      const points = canopyPoints(meshes[2]), leaf = new THREE.Color(look.canopy);
      l.forEach((p, i) => shedding.push({ m: items[i].m, points, color: leaf.clone().multiply(items[i].tint!), x: p.x, z: p.z }));
    }
    return new LodField(meshes, mat, items, level().tree, level().view);
  });
}

function lanterns(list: BoxPrim[], mat: THREE.Material): LodField[] {
  const variant = (p: BoxPrim): number => Math.floor(hash2(Math.round(p.x * 9), Math.round(p.z * 9), 4) * 3);
  return group(list, (p) => p.color + ':' + variant(p)).map((l) => {
    const items = l.map((p): LodItem => ({ m: place(p.x, (p.y ?? 0) - 0.03, p.z, p.rotY ?? 0, p.h * 1.35, p.h * 1.35, p.h * 1.35), r: p.h * 1.4, y: p.h / 2 }));
    return new LodField([lanternGeometry(variant(l[0]), l[0].color)], mat, items, [], level().plant[0]);
  });
}
