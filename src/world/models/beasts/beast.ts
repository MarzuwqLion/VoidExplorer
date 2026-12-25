import * as THREE from 'three';
import { castLight } from '../../sculpt/shadowMesh';
import { active } from '../../../core/quality';
import { BEAST } from '../../../data/figures';
import { FigureBuilder } from '../../sculpt/figure';
import { Sculptor } from '../../sculpt/sdf';
import { figureShade } from '../../figureLight';
import { extendMaterial, surface } from '../../surfaces';

/** name, parent (null hangs from the root), and offset from the parent in the rest pose. */
export type BoneDef = readonly [name: string, parent: string | null, x: number, y: number, z: number];
export interface SculptJob {
  b: FigureBuilder;
  make: (k: number) => Sculptor;
  /** Mesh cell multiplier. */
  cell: number;
  /** Distant model: skip small pieces. */
  far: boolean;
}
export interface Beast {
  root: THREE.Group;
  bones: Record<string, THREE.Bone>;
  mesh: THREE.SkinnedMesh;
  /** Glow multipliers: x for markings and lamps, y for weak spots (finishes with glow above BEAST.weakGlow). */
  pulse: THREE.Vector2;
  setFar(far: boolean): void;
}

const cache = new Map<string, THREE.BufferGeometry>();

/** One material per beast, so fades, hit flashes and glows stay its own. */
function beastMaterial(pulse: THREE.Vector2, scale = 1): THREE.MeshStandardMaterial {
  const m = figureShade(surface('hide', { space: 'local', perVertex: true, vertexColors: true, scale })), w = BEAST.weakGlow.toFixed(1);
  return extendMaterial(m, 'beast', (s) => {
    s.uniforms.uPulse = { value: pulse };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'uniform vec2 uPulse;\n#include <common>')
      .replace('* vSurfA.w;', `* (vSurfA.w > ${w} ? (vSurfA.w - ${w}) * uPulse.y : vSurfA.w * uPulse.x);`);
  });
}

/**
 * A sculpted skin over a skeleton that is not human. rest poses the bones before sculpting (legs apart, jaw shut); the
 * same pose is the bind pose. Geometry is made once per key, detail level and quality.
 */
export function buildBeast(key: string, defs: readonly BoneDef[], rest: (b: Record<string, THREE.Bone>) => void, sculpt: (j: SculptJob) => void, bounds: { y: number; r: number; scale?: number }): Beast {
  const root = new THREE.Group(), bones: Record<string, THREE.Bone> = {}, names = new Map<string, number>(), list: THREE.Bone[] = [];
  for (const [name, parent, x, y, z] of defs) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    (parent ? bones[parent] : root).add(b);
    bones[name] = b;
    names.set(name, list.length);
    list.push(b);
  }
  rest(bones);
  root.updateMatrixWorld(true);
  const bind = list.map((b) => b.matrixWorld.clone());
  const geometry = (far: boolean): THREE.BufferGeometry => {
    const cell = far ? BEAST.farCell : active.q.meshCell, id = key + ':' + cell;
    let g = cache.get(id);
    if (!g) {
      const b = new FigureBuilder(bind, names);
      sculpt({ b, make: (k) => new Sculptor(bind, names, k), cell, far });
      g = b.build();
      g.userData.shared = true;
      cache.set(id, g);
    }
    return g;
  };
  const near = geometry(false), pulse = new THREE.Vector2(1, 0);
  const mesh = new THREE.SkinnedMesh(near, beastMaterial(pulse, bounds.scale));
  mesh.name = 'beast';
  mesh.castShadow = mesh.receiveShadow = true;
  castLight(mesh);
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(list, bind.map((m) => m.clone().invert())), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, bounds.y, 0), bounds.r);
  return { root, bones, mesh, pulse, setFar: (far) => void (mesh.geometry = far ? geometry(true) : near) };
}

/** Curved tapering horn, claw or tooth: grows along +y from the origin and leans toward -z by bend (share of its length). */
export function horn(len: number, r: number, bend = 0, o: { seg?: number; sides?: number; flat?: number } = {}): THREE.BufferGeometry {
  const n = o.seg ?? 5, m = o.sides ?? 7, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = r * Math.pow(1 - t, 0.8), y = len * t, z = -bend * len * t * t;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      pos.push(Math.cos(a) * w * (o.flat ?? 1), y, z + Math.sin(a) * w);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const a = i * m + k, b = i * m + ((k + 1) % m);
    idx.push(a, a + m, b, b, a + m, b + m);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A two-segment leg: swing (fore and aft about X) > hip (splay about Z) > knee. */
export interface Leg {
  swing: THREE.Object3D;
  hip: THREE.Object3D;
  knee: THREE.Object3D;
  side: number;
  splay: number;
  bend: number;
  /** Body drop (m) per unit of lift, for keeping feet planted while crouching. */
  drop: number;
}
export const legReach = (len: readonly [number, number], splay: number, bend: number): number => len[0] * Math.cos(splay) + len[1] * Math.cos(splay - bend);
/** Bones of one leg, hung from parent. */
export const legBones = (id: string, parent: string, x: number, y: number, z: number, len: readonly [number, number]): BoneDef[] => [['swing' + id, parent, x, y, z], ['hip' + id, 'swing' + id, 0, 0, 0], ['knee' + id, 'hip' + id, 0, -len[0], 0]];
export function makeLeg(b: Record<string, THREE.Bone>, id: string, side: number, len: readonly [number, number], splay: number, bend: number): Leg {
  const drop = legReach(len, splay, bend) - legReach(len, splay + BEAST.liftSplay, bend + BEAST.liftKnee);
  return { swing: b['swing' + id], hip: b['hip' + id], knee: b['knee' + id], side, splay, bend, drop };
}
export function poseLeg(l: Leg, swing: number, lift: number, splay = 0, knee = 0): void {
  l.swing.rotation.x = swing;
  l.hip.rotation.z = l.side * (l.splay + splay + lift * BEAST.liftSplay);
  l.knee.rotation.z = -l.side * (l.bend + knee + lift * BEAST.liftKnee);
}
