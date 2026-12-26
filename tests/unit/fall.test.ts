import { afterEach, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { POINTS, THUDS, TIES } from '../../src/data/fall';
import { LOOKS } from '../../src/data/characters';
import { HOLD } from '../../src/data/figures';
import { buildEnemyVisual, type EnemyVisualState } from '../../src/world/models/enemyModels';
import { applyPose, buildHumanoid, type Humanoid } from '../../src/world/models/humanoid';
import { Limp, blowFrom, type Landed } from '../../src/world/models/limp';
import { clearance } from '../../src/world/models/pose';
import { IDS, type Solid } from '../../src/world/models/ragdoll';
import { buildWeapon } from '../../src/world/models/weapons';
import { MELEE } from '../../src/data/tuning';
import { Stunt } from './stunt';

type Ground = (x: number, z: number) => number;
const DT = 1 / 60, DIRS = [0, 45, 90, 135, 180, 225, 270, 315];
const flat: Ground = () => 0, slope: Ground = (_x, z) => -z * 0.35, steps: Ground = (_x, z) => Math.floor(-z / 0.5) * 0.12;
const GROUNDS: Record<string, Ground> = { 'flat ground': flat, 'a slope': slope, steps };
const on = (g: Ground, wall?: Solid['wall']): Solid => ({ ground: (x, _y, z) => g(x, z), wall });
const from = (deg: number, at: THREE.Vector3Like = { x: 0, y: 0, z: 0 }): THREE.Vector3 => new THREE.Vector3(at.x - Math.sin(THREE.MathUtils.degToRad(deg)) * 5, 1, at.z - Math.cos(THREE.MathUtils.degToRad(deg)) * 5);

/** Someone standing with a rifle, hit from this side this hard, and let go of. */
function shot(deg: number, strength: number, solid?: Solid, vel = { x: 0, y: 0, z: 0 }): { h: Humanoid; limp: Limp; gun: THREE.Object3D } {
  const h = buildHumanoid(LOOKS.rifleman), gun = buildWeapon('raiderRifle');
  h.gunMount.add(gun);
  applyPose(h, { upperArmL: [0.6, 0, -0.2], lowerArmL: [0.8, 0, 0], upperArmR: [0.5, 0, 0.2], lowerArmR: [1, 0, 0], upperLegL: [0.1, 0, -0.04], upperLegR: [-0.05, 0, 0.04], lowerLegL: [-0.15, 0, 0], lowerLegR: [-0.1, 0, 0] });
  return { h, gun, limp: new Limp(h, vel, blowFrom(from(deg), h.root.position, strength), solid, (deg * 0.0137 + strength * 0.31) % 1, gun) };
}
/** Chance as it has it: this, all the time. */
const chance = (n: number): void => void vi.spyOn(Math, 'random').mockReturnValue(n);
afterEach(() => vi.restoreAllMocks());
const point = (l: Limp, id: keyof typeof POINTS): THREE.Vector3 => l.doll.at[IDS.indexOf(id)];

/** How far a knee bends the wrong way, as the sine of the angle: the shin ahead of the thigh as the hips see it. */
function bentForward(l: Limp, L: 'L' | 'R'): number {
  const knee = point(l, `knee${L}`), thigh = knee.clone().sub(point(l, `hip${L}`)).normalize(), shin = point(l, `ankle${L}`).clone().sub(knee).normalize();
  return thigh.cross(shin).dot(l.doll.hips.x);
}

describe('a body that falls', () => {
  it.each(Object.keys(GROUNDS).flatMap((g) => DIRS.map((d) => [g, d] as const)))('on %s, hit from %i degrees: not into the ground, in one piece, and lies still', (name, deg) => {
    const g = GROUNDS[name];
    for (const strength of [0.1, 1]) {
      const { h, limp } = shot(deg, strength, on(g)), say = (t: number): string => `strength ${strength} at ${t.toFixed(2)} s`, tie = ([a, b]: (typeof TIES)[number]): number => point(limp, a).distanceTo(point(limp, b)), lengths = TIES.map(tie);
      let moved = 0, forward = 0, last = point(limp, 'waist').clone(), landed = 0;
      for (let t = DT; t < 3.4; t += DT) {
        limp.update(DT);
        if (limp.landed) landed++;
        // A foot or a knee may catch on the edge of a step for a moment.
        if (t > 0.1) expect(clearance(h, g), say(t)).toBeGreaterThan(name === 'steps' ? -0.17 : name === 'a slope' ? -0.06 : -0.04);
        for (const L of ['L', 'R'] as const) forward = Math.max(forward, bentForward(limp, L));
        if (point(limp, 'waist').distanceTo(last) > 0.003) moved = t;
        last = point(limp, 'waist').clone();
      }
      TIES.forEach((pair, i) => expect(tie(pair) / lengths[i], pair.join(' to ')).toBeCloseTo(1, 1));
      const high = (id: keyof typeof POINTS): number => point(limp, id).y - g(point(limp, id).x, point(limp, id).z);
      expect(forward, 'no knee bends forward').toBeLessThan(0.8);
      expect(Math.max(bentForward(limp, 'L'), bentForward(limp, 'R')), 'nor stays bent forward').toBeLessThan(0.45);
      expect(moved, 'comes to rest').toBeLessThan(3);
      expect(landed, 'lands once').toBe(1);
      expect(Math.min(high('hipL'), high('hipR'), high('waist')), 'hips down').toBeLessThan(0.3);
      expect(high('head'), 'head down').toBeLessThan(0.5);
    }
  });
  it('goes where the hit throws it, further the harder, and never twice the same way', () => {
    const ends = DIRS.map((deg) => {
      const { limp } = shot(deg, 1, on(flat)), start = limp.doll.mid.clone();
      for (let t = 0; t < 3; t += DT) limp.update(DT);
      const way = limp.doll.mid.clone().sub(start).setY(0), push = from(deg).negate().setY(0).normalize();
      expect(way.dot(push), `${deg} degrees`).toBeGreaterThan(0.35);
      return limp.doll.at.map((p) => p.clone());
    });
    for (let i = 0; i < ends.length; i++) for (let j = 0; j < i; j++) expect(Math.max(...ends[i].map((p, n) => p.distanceTo(ends[j][n])))).toBeGreaterThan(0.4);
  });
  it('is carried on by its run and stopped by a wall', () => {
    const wall: Solid['wall'] = (a, b) => (b.z < -1.2 && a.z >= -1.2 ? { point: a.clone().lerp(b, (a.z + 1.2) / (a.z - b.z)), normal: new THREE.Vector3(0, 0, 1) } : null);
    const run = { x: 0, y: 0, z: -4.5 }, free = shot(180, 0.3, on(flat), run).limp, stopped = shot(180, 0.3, on(flat, wall), run).limp;
    for (let t = 0; t < 3; t += DT) {
      free.update(DT);
      stopped.update(DT);
      for (const p of stopped.doll.at) expect(p.z).toBeGreaterThan(-1.25);
    }
    expect(free.doll.mid.z).toBeLessThan(-1.8);
  });
  it('drops its weapon, which ends up lying flat beside it', () => {
    for (const deg of DIRS) {
      const { gun, h, limp } = shot(deg, 0.6, on(flat));
      for (let t = 0; t < 3; t += DT) limp.update(DT);
      h.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gun, true), size = box.getSize(new THREE.Vector3());
      expect(box.min.y, `${deg} degrees`).toBeGreaterThan(-0.05);
      expect(size.y, `${deg} degrees: lies flat`).toBeLessThan(0.2);
      expect(Math.hypot(size.x, size.z)).toBeGreaterThan(0.6);
      const mid = box.getCenter(new THREE.Vector3());
      expect(Math.hypot(mid.x - point(limp, 'waist').x, mid.z - point(limp, 'waist').z)).toBeLessThan(2);
    }
  });
});

describe('beasts and the exo-rig', () => {
  const idle: EnemyVisualState = { state: 'move', stateT: 1, speed: 0, dist: 0, flinch: 0, glow: 0, crouch: 0, aimPitch: 0, weakOpen: 0, deadT: 0 };
  const parts = (root: THREE.Object3D, each: (bone: string, p: THREE.Vector3) => void): void => {
    const v = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh, si = m.isSkinnedMesh && m.visible ? m.geometry.attributes.skinIndex : null;
      if (si) for (let i = 0; i < si.count; i += 7) each(m.skeleton.bones[si.getX(i)].name, m.localToWorld(m.getVertexPosition(i, v)));
    });
  };
  it.each((['stalker', 'alpha', 'spitter', 'foreman'] as const).flatMap((who) => [-1, 1].map((side) => [who, side] as const)))('%s pushed to side %i: lies on the ground and not in it', (who, side) => {
    const foe = buildEnemyVisual(who), big = { stalker: 1, alpha: 2.85, spitter: 1.4, foreman: 2.4 }[who], heard: Landed[] = [];
    for (let i = 0; i < 20; i++) foe.update(DT, idle);
    let tall = 0;
    parts(foe.root, (_b, p) => (tall = Math.max(tall, p.y)));
    for (let t = DT; t < 2.6; t += DT) {
      foe.update(DT, { ...idle, state: 'dead', deadT: t, blow: { push: { x: side * 3, y: 0, z: 0.5 } }, solid: on(flat) });
      const l = foe.landed?.();
      if (l) heard.push(l);
    }
    let low = 0, high = 0;
    parts(foe.root, (_b, p) => {
      low = Math.min(low, p.y);
      high = Math.max(high, p.y);
    });
    expect(low).toBeGreaterThan(-0.09 * big);
    expect(high, 'lower than it stood').toBeLessThan(tall * 0.95);
    expect(heard.map((l) => l.speed)).toEqual(THUDS[who].map(([, speed]) => speed));
  });
  it('a hunter skids on after its last leap, but not through a wall', () => {
    const end = (wall?: Solid['wall']): number => {
      const foe = buildEnemyVisual('stalker');
      let z = 0;
      for (let i = 0; i < 30; i++) {
        foe.root.position.z = z -= 7 * DT;
        foe.update(DT, { ...idle, speed: 7 });
      }
      for (let t = DT; t < 2; t += DT) foe.update(DT, { ...idle, state: 'dead', deadT: t, blow: null, solid: on(flat, wall) });
      foe.root.updateMatrixWorld(true);
      return foe.root.getObjectByName('body')!.getWorldPosition(new THREE.Vector3()).z - z;
    };
    expect(end()).toBeLessThan(-2);
    const at = -3.5 - 1.2;
    expect(end((a, b) => (b.z < at && a.z >= at ? { point: a.clone().setZ(at), normal: new THREE.Vector3(0, 0, 1) } : null))).toBeGreaterThan(-1.2);
  });
});

describe("the commander's big moves", () => {
  const WAYS = { forward: [0, 0, -1], back: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0] } as const;
  const low = (s: Stunt): number => clearance(s.view.rig, s.ground);
  it.each(Object.keys(WAYS).flatMap((w) => [30, 60, 144].map((hz) => [w as keyof typeof WAYS, hz] as const)))('a roll %s at %i frames a second stays on the ground and turns right over', (way, hz) => {
    for (const g of [flat, slope]) {
      const s = new Stunt(g, hz, 3).go(1), up = new THREE.Vector3();
      let least = 1, highest = 0, before = s.view.root.getWorldPosition(new THREE.Vector3()).y;
      s.become('roll', new THREE.Vector3(...WAYS[way])).go(0.9, (t) => {
        expect(low(s), `${way} at ${t.toFixed(2)} s`).toBeGreaterThan(-0.05);
        if (t > 0.12 && t < 0.4) expect(low(s), `${way} at ${t.toFixed(2)} s`).toBeLessThan(0.12);
        least = Math.min(least, up.setFromMatrixColumn(s.view.rig.joints.chest.matrixWorld, 1).normalize().y);
        const head = s.view.rig.joints.head.getWorldPosition(up).y - s.view.root.position.y;
        // The head never jumps.
        expect(Math.abs(head - before) * hz, `${way} at ${t.toFixed(2)} s`).toBeLessThan(t <= 1 / hz + 1e-6 ? 1e9 : 20);
        before = head;
        highest = Math.max(highest, head);
      });
      expect(least, 'upside down on the way').toBeLessThan(-0.8);
      expect(highest).toBeLessThan(1.8);
    }
  });
  it.each(DIRS.flatMap((d) => [0.05, 0.35, 0.65, 0.95].map((n) => [d, n] as const)))('knocked down from %i degrees (chance %f): falls, keeps hold of the weapon and is up again in time', (deg, n) => {
    chance(n);
    const s = new Stunt(flat).go(0.5), { p, view } = s, chest = (): number => view.rig.joints.chest.getWorldPosition(new THREE.Vector3()).y;
    p.blow = blowFrom(from(deg, p.pos), p.pos, 1);
    p.vel.set(p.blow.push.x, 0, p.blow.push.z);
    const tall = chest(), hand = new THREE.Vector3(), gun = new THREE.Vector3();
    let down = tall, was = chest();
    s.become('knockdown').go(1.45, (t) => {
      expect(low(s), `at ${t.toFixed(2)} s`).toBeGreaterThan(-0.05);
      expect(Math.abs(chest() - was) * s.hz, `at ${t.toFixed(2)} s`).toBeLessThan(9);
      was = chest();
      down = Math.min(down, chest());
      view.rig.joints.handR.getWorldPosition(hand);
      view.weapons.rifle.getWorldPosition(gun);
      expect(hand.distanceTo(gun), `hand on the weapon at ${t.toFixed(2)} s`).toBeLessThan(0.25);
    });
    expect(down, 'on the ground').toBeLessThan(0.5);
    expect(chest(), 'standing again').toBeGreaterThan(tall - 0.06);
    expect(Math.hypot(view.rig.body.position.x, view.rig.body.position.z), 'where the controller is').toBeLessThan(0.2);
  });
  it('dies, lets go of the weapon, and has it in hand again after a revival', () => {
    chance(0.3);
    const s = new Stunt(flat).go(0.5), { view, p } = s;
    p.blow = blowFrom(from(20), p.pos, 0.6);
    s.become('dead').go(3);
    expect(view.weapons.rifle.parent).toBe(view.rig.root);
    expect(low(s)).toBeGreaterThan(-0.03);
    s.become('move');
    p.pos.set(30, 0, 30);
    s.go(DT);
    expect(view.weapons.rifle.parent).toBe(view.rig.gunMount);
    expect(view.weapons.rifle.scale.x).toBe(1);
    s.go(0.5);
    expect(view.rig.joints.head.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(1.45);
  });
  it('strikes butt first, with both hands on the weapon', () => {
    const s = new Stunt(flat, 120).go(0.5), { rig, weapons } = s.view, at = new THREE.Vector3(), of = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(at).clone();
    const butt = (): number => weapons.rifle.localToWorld(at.set(0, 0, HOLD.stock.rifle)).z, before = butt(), hold = of(rig.joints.handL).distanceTo(of(weapons.rifle.getObjectByName('fore')!));
    let ahead = 0;
    s.become('melee').go(MELEE.time, () => {
      ahead = Math.min(ahead, butt() - of(weapons.rifle).z);
      expect(of(rig.joints.handR).distanceTo(of(weapons.rifle.getObjectByName('grip')!))).toBeLessThan(0.12);
      expect(of(rig.joints.handL).distanceTo(of(weapons.rifle.getObjectByName('fore')!))).toBeLessThan(hold + 0.06);
    });
    expect(ahead, 'the butt in front of the grip').toBeLessThan(-0.15);
    s.go(0.6);
    expect(butt(), 'and back').toBeCloseTo(before, 1);
  });
});
