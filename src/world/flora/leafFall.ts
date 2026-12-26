import * as THREE from 'three';
import { COVER, LEAF_FALL as F, TREE } from '../../data/flora';
import { SURF } from '../../data/surfaces';
import { Rng } from '../../core/rng';
import { MeshBuilder, type Finish } from '../meshBuilder';
import type { PhysicsWorld } from '../physics';
import { surface } from '../surfaces';
import { gustAt, swayTime, WIND_DIR } from '../sway';
import { growAt, type GroundMap } from './groundMap';
import { leafShade } from './leafMaterial';

/** A tree that sheds: where it stands, points among its leaves (in its own space) and their colour. */
export interface Shedding { m: THREE.Matrix4; points: Float32Array; color: THREE.Color; x: number; z: number }

/** Points among a tree's leaves, in the tree's own space, read from one of its meshes. */
export function canopyPoints(g: THREE.BufferGeometry, most = 40): Float32Array {
  const p = g.getAttribute('position'), s = g.getAttribute('aSurf'), all: number[] = [];
  for (let i = 0; i < p.count; i++) if (Math.abs(s.getX(i) - SURF.leaf) < 0.5 && p.getY(i) > TREE.height * 0.45) all.push(i);
  const n = Math.min(most, all.length), out = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const i = all[Math.floor(((k + 0.5) / n) * all.length)];
    out.set([p.getX(i), p.getY(i), p.getZ(i)], k * 3);
  }
  return out;
}

/** What a leaf is doing: on the tree, in the air, lying where it landed, or shrinking away. */
export const LeafState = { Waiting: 0, Falling: 1, Lying: 2, Going: 3 } as const;
export interface Leaf {
  state: number; t: number; age: number; size: number;
  x: number; y: number; z: number;
  /** Which way it slides from side to side, how far, how fast, and where in the swing it is. */
  ax: number; az: number; amp: number; rate: number; phase: number;
  fall: number; yaw: number; spin: number; tumble: number; roll: number; pitch: number;
  /** Speed left from being thrown, and for how long it still counts. */
  vx: number; vy: number; vz: number; fly: number;
  /** Height of what is under it, the slope of that, and when it looks again. */
  land: number; nx: number; ny: number; nz: number; look: number;
  /** How much grass holds it up where it lies, 0 to 1. */
  held: number;
}

const DOWN = { x: 0, y: -1, z: 0 }, UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2, V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** One loose leaf, a unit long with its middle at the origin: pointed at both ends, folded along its rib, curled from stalk to tip. White, to be tinted. */
export function looseLeaf(): THREE.BufferGeometry {
  const b = new MeshBuilder(), f: Finish = { color: 0xffffff, surf: 'leaf' }, S = F.shape, tone = new THREE.Color();
  let last: number[] = [];
  for (let i = 0; i <= S.rows; i++) {
    const t = i / S.rows, w = S.width * 0.5 * Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)) ** 0.75, y = S.curl * (t - 0.45) ** 2;
    // The rib is dark and lies in the fold; the blade lightens toward its edge and its tip.
    const row = [-1, 0, 1].map((e) => b.vertex(V(e * w, y + (e ? w * S.fold : 0), t - 0.5), V(-e * S.fold, 1, 0).normalize(), tone.setScalar(e ? 0.72 + 0.28 * t : 0.46 + 0.2 * t), f));
    if (i)
      for (const k of [0, 1]) {
        b.tri(last[k], row[k], last[k + 1]);
        b.tri(last[k + 1], row[k], row[k + 1]);
      }
    last = row;
  }
  const stalk = [V(-0.014, S.curl * 0.2, -0.5), V(0.014, S.curl * 0.2, -0.5), V(0, S.curl * 0.3 + 0.03, -0.5 - S.stalk)].map((p) => b.vertex(p, UP, tone.setScalar(0.42), f));
  b.tri(stalk[0], stalk[1], stalk[2]);
  return b.build();
}
const dry = new THREE.Color(F.dryColor), pos = new THREE.Vector3(), scale = new THREE.Vector3(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), n = new THREE.Vector3(), c = new THREE.Color();

/**
 * Leaves that come off the trees around the commander, slide down the wind, and lie for a while on whatever they land on:
 * soil, the tops of the grass, a boulder, a roof. A blast throws them and shakes more loose; running through them kicks them up.
 * One draw call.
 */
export class LeafFall {
  readonly mesh: THREE.InstancedMesh;
  readonly leaves: Leaf[];
  private r = new Rng(4127);
  private near: Shedding[] = [];
  private last = swayTime.value;
  private sorted = -1;
  private at = new THREE.Vector3(Infinity, 0, 0);

  constructor(private trees: Shedding[], private physics: PhysicsWorld, private map: GroundMap, count: number) {
    this.mesh = new THREE.InstancedMesh(looseLeaf(), leafShade(surface('leaf', { perVertex: true, vertexColors: true, side: THREE.DoubleSide })), count);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'leaf-fall';
    // The first leaves come loose over a whole round of falling and lying, so that they do not fall in waves.
    this.leaves = Array.from({ length: count }, () => ({ state: LeafState.Waiting, t: this.r.range(0, F.round), age: 0, size: 0, x: 0, y: 0, z: 0, ax: 1, az: 0, amp: 0, rate: 1, phase: 0, fall: 1, yaw: 0, spin: 0, tumble: 0, roll: 0, pitch: 0, vx: 0, vy: 0, vz: 0, fly: 0, land: -Infinity, nx: 0, ny: 1, nz: 0, look: 0, held: 0 }));
    m4.makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, m4);
  }

  /** How many leaves are in the air or lying. */
  get shown(): number {
    return this.leaves.reduce((s, l) => s + (l.state === LeafState.Waiting ? 0 : 1), 0);
  }

  private loose(l: Leaf, i: number, from: Shedding[]): void {
    const r = this.r, t = from[Math.floor(r.next() * from.length) % from.length], k = Math.floor(r.next() * (t.points.length / 3)) * 3;
    pos.set(t.points[k], t.points[k + 1], t.points[k + 2]).applyMatrix4(t.m);
    const a = r.range(0, TAU);
    Object.assign(l, {
      state: LeafState.Falling, age: 0, size: r.range(...F.size), x: pos.x + r.range(-0.2, 0.2), y: pos.y - 0.15, z: pos.z + r.range(-0.2, 0.2),
      ax: Math.cos(a), az: Math.sin(a), amp: r.range(...F.swing), rate: r.range(...F.rate) * TAU, phase: r.range(0, TAU), fall: r.range(...F.fall),
      yaw: a, spin: r.range(-1.2, 1.2), tumble: r.chance(F.tumble) ? r.range(...F.tumbleRate) * TAU * (r.chance(0.5) ? 1 : -1) : 0, roll: 0, pitch: 0,
      vx: 0, vy: 0, vz: 0, fly: 0, land: -Infinity, look: r.range(0, F.probe),
    });
    // Some have dried on the branch.
    this.mesh.setColorAt(i, c.copy(t.color).offsetHSL(r.range(-F.hue, F.hue), 0, 0).lerp(dry, r.next() ** 2 * F.dry).multiplyScalar(r.range(...F.tint)));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private throw(l: Leaf, vx: number, vy: number, vz: number, seconds: number): void {
    Object.assign(l, { state: LeafState.Falling, vx, vy, vz, fly: seconds, land: -Infinity, look: 0.12, age: Math.max(l.age, 1) });
    if (!l.tumble) l.tumble = this.r.range(...F.tumbleRate) * TAU;
  }

  /** A blast at this point: leaves near it fly off, and the trees around it drop some more. */
  stir(x: number, y: number, z: number): void {
    const R = F.shakeWithin, from = this.trees.filter((t) => Math.hypot(t.x - x, t.z - z) < R);
    let shaken = from.length ? F.shake : 0;
    this.leaves.forEach((l, i) => {
      if (l.state === LeafState.Waiting) {
        if (shaken-- > 0) this.loose(l, i, from);
        return;
      }
      const dx = l.x - x, dy = l.y - y + 0.6, dz = l.z - z, d = Math.hypot(dx, dy, dz);
      if (d < R * 0.6) this.throw(l, (dx / d) * F.stir * (1 - d / R), (dy / d) * F.stir * (1 - d / R) + 1, (dz / d) * F.stir * (1 - d / R), F.stirTime);
    });
  }

  /** Move every leaf on by the time the wind clock has gone on since the last call. feet: where the commander stands. */
  update(feet: THREE.Vector3): void {
    const now = swayTime.value, dt = Math.min(0.1, now - this.last), r = this.r, speed = dt > 0 ? Math.hypot(feet.x - this.at.x, feet.z - this.at.z) / dt : 0;
    this.last = now;
    if (dt <= 0) return;
    this.at.copy(feet);
    if (Math.floor(now) !== this.sorted) {
      this.sorted = Math.floor(now);
      this.near = this.trees.filter((t) => Math.hypot(t.x - feet.x, t.z - feet.z) < F.reach);
    }
    const allowed = this.near.length * F.perTree, grass = COVER.amara.grass.size[1] * F.onGrass;
    this.leaves.forEach((l, i) => {
      let k = 1;
      if (l.state === LeafState.Waiting) {
        if ((l.t -= dt) > 0) return;
        if (i < allowed) this.loose(l, i, this.near);
        else l.t = r.range(1, 3);
        return;
      }
      if (l.state === LeafState.Falling) {
        l.age += dt;
        l.phase += l.rate * dt;
        const gust = gustAt(l.x, l.z, now) * F.drift, swing = Math.cos(l.phase), slide = l.amp * l.rate * swing;
        if (l.fly > 0) {
          l.fly -= dt;
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          l.z += l.vz * dt;
          const keep = Math.exp(-2.4 * dt);
          l.vx *= keep;
          l.vz *= keep;
          l.vy = l.vy * keep - 3 * dt;
        }
        l.x += (WIND_DIR.x * gust + l.ax * slide) * dt;
        l.z += (WIND_DIR.z * gust + l.az * slide) * dt;
        // Slowest where a swing turns, quickest through its middle.
        l.y -= l.fall * (0.45 + 0.55 * Math.abs(swing)) * dt;
        l.yaw += l.spin * dt;
        if (l.tumble) l.roll += l.tumble * dt;
        else [l.roll, l.pitch] = [0.95 * Math.sin(l.phase), 0.35 * swing];
        if ((l.look -= dt) <= 0) {
          l.look = F.probe;
          // A leaf that has drifted into the shape that stands for a trunk falls on to the foot of it.
          const hit = this.physics.ray({ x: l.x, y: l.y + 0.4, z: l.z }, DOWN, 0.9 + l.fall * F.probe * 2, false);
          if (hit) {
            const soil = hit.tag?.kind === 'terrain';
            l.held = soil ? growAt(this.map, l.x, l.z) : 0;
            l.land = hit.point.y + 0.012 + l.held * grass * r.range(0.5, 1);
            [l.nx, l.ny, l.nz] = soil ? [hit.normal.x, hit.normal.y, hit.normal.z] : [0, 1, 0];
          } else l.land = -Infinity;
        }
        // Flat on soil or stone, askew where grass holds it up.
        if (l.y <= l.land && l.vy <= 0.2) Object.assign(l, { state: LeafState.Lying, y: l.land, t: r.range(...F.rest), roll: r.range(-1, 1) * (0.15 + F.askew * l.held), pitch: r.range(-1, 1) * (0.12 + F.askew * l.held), fly: 0 });
        else if (l.y < feet.y - 40 || Math.hypot(l.x - feet.x, l.z - feet.z) > F.reach * 1.7) Object.assign(l, { state: LeafState.Waiting, t: r.range(0, 2) });
        k = Math.min(1, l.age / 0.5);
      } else if (l.state === LeafState.Lying) {
        if ((l.t -= dt) <= 0) Object.assign(l, { state: LeafState.Going, t: F.fade });
        // Running through leaves sends them up.
        else if (speed > F.kickSpeed && Math.hypot(l.x - feet.x, l.z - feet.z) < F.kick && Math.abs(l.y - feet.y) < 0.8) this.throw(l, (l.x - feet.x) * 2.5 + r.range(-0.6, 0.6), r.range(0.9, 1.7), (l.z - feet.z) * 2.5 + r.range(-0.6, 0.6), 0.45);
      } else if ((l.t -= dt) <= 0) Object.assign(l, { state: LeafState.Waiting, t: r.range(0, F.wait) });
      else k = l.t / F.fade;
      if (l.state === LeafState.Waiting) k = 0;
      q.setFromEuler(e.set(l.pitch, l.yaw, l.roll, 'YXZ'));
      if (l.state !== LeafState.Falling) q.premultiply(qa.setFromUnitVectors(UP, n.set(l.nx, l.ny, l.nz)));
      this.mesh.setMatrixAt(i, m4.compose(pos.set(l.x, l.y, l.z), q, scale.setScalar(l.size * k)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
