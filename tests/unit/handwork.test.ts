import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { HEAL, MAGAZINE, RELOAD, SPENT } from '../../src/data/hands';
import { INJECTOR, SCAN_GHOST, SCAN_POSE, TOUCH } from '../../src/data/scan';
import { HOLD } from '../../src/data/figures';
import type { WeaponId } from '../../src/data/names';
import type { Magazine } from '../../src/world/models/weapons';
import { Scanner } from '../../src/world/scanner';
import { Stunt } from './stunt';

const ARMS: WeaponId[] = ['pistol', 'smg', 'rifle'];
const flat = (): number => 0;
const at = (o: THREE.Object3D, local = new THREE.Vector3()): THREE.Vector3 => o.localToWorld(local.clone());
/** The middle of the left palm in the world. */
const palm = (s: Stunt): THREE.Vector3 => at(s.view.rig.joints.handL, new THREE.Vector3(HOLD.palm[0], -HOLD.palm[1], 0));
const fresh = (s: Stunt): THREE.Mesh => s.view.rig.joints.handL.getObjectByName('fresh') as THREE.Mesh;
const gun = (s: Stunt): THREE.Group => s.view.weapons[s.w.current];
const body = (s: Stunt): THREE.Mesh => gun(s).getObjectByName('gun') as THREE.Mesh;
const parts = (s: Stunt): Magazine => gun(s).userData.magazine as Magazine;
/** The commander with a weapon in hand, standing still. */
function armed(id: WeaponId, hz = 60, speed = 0): Stunt {
  const s = new Stunt(flat, hz, speed);
  s.w.current = id;
  return s.go(1.2);
}
/** Runs a reload of so many seconds, or part of it. each gets the share of it that is showing. */
function reload(s: Stunt, time: number, each?: (share: number) => void, upTo = 1): void {
  s.go(time * upTo, (t) => {
    each?.(s.w.reload);
    s.w.reload = Math.min(1, t / time);
  });
  s.w.reload = 0;
}

describe('hands at work: reloading', () => {
  for (const id of ARMS) {
    it(id + ': the new magazine is in the hand all the way and ends exactly in its well', () => {
      const s = armed(id);
      let inHand = 0, last = Infinity;
      reload(s, 1.8, (r) => {
        const m = fresh(s);
        s.view.root.updateMatrixWorld(true);
        expect(m.visible).toBe(r >= RELOAD.belt[1] && r < RELOAD.home);
        // Drawn once: in the weapon, in the hand, or not at all.
        expect(body(s).geometry).toBe(r >= RELOAD.out && r < RELOAD.home ? parts(s).without : parts(s).all);
        if (!m.visible) return;
        const [z, y] = MAGAZINE[id].hold, mid = new THREE.Vector3(0, y, -z);
        expect(at(m, mid).distanceTo(palm(s))).toBeLessThan(1e-3);
        last = at(m, mid).distanceTo(at(gun(s), mid));
        inHand++;
      });
      expect(inHand).toBeGreaterThan(20);
      // One frame before it clicks in it is almost there, turned as the weapon is.
      expect(last).toBeLessThan(0.03);
      expect(fresh(s).visible).toBe(false);
    });
    it(id + ': the hand goes to the belt for it and is back on the weapon at the end', () => {
      const s = armed(id), hip = (): THREE.Vector3 => at(s.view.rig.joints.pelvis);
      let near = Infinity;
      const held = palm(s).distanceTo(at(gun(s).getObjectByName('fore')!));
      reload(s, 1.8, (r) => {
        if (r > RELOAD.belt[0] && r < RELOAD.belt[1]) near = Math.min(near, palm(s).distanceTo(hip()));
      });
      expect(near).toBeLessThan(0.32);
      s.go(0.5);
      expect(palm(s).distanceTo(at(gun(s).getObjectByName('fore')!))).toBeCloseTo(held, 2);
    });
  }
  it('nothing jumps: the hand moves at a human speed from frame to frame', () => {
    for (const id of ARMS) {
      const s = armed(id), was = palm(s);
      let fastest = 0;
      const step = (): void => {
        const p = palm(s);
        fastest = Math.max(fastest, p.distanceTo(was) * 60);
        was.copy(p);
      };
      reload(s, 1.8, step);
      s.go(0.4, step);
      expect(fastest).toBeLessThan(6.5);
    }
  });
  it('cut short at any moment it leaves nothing behind, and the hand comes back without a jump', () => {
    for (const upTo of [0.1, 0.25, 0.4, 0.55, 0.62, 0.7]) {
      const s = armed('rifle');
      reload(s, 2.2, undefined, upTo);
      const was = palm(s);
      s.go(1 / 60);
      expect(fresh(s).visible).toBe(false);
      expect(body(s).geometry).toBe(parts(s).all);
      expect(palm(s).distanceTo(was)).toBeLessThan(0.14);
      s.go(1);
      expect(palm(s).distanceTo(at(gun(s).getObjectByName('fore')!))).toBeLessThan(0.05);
    }
  });
  it('spent magazines drop, lie flat on the ground, and are gone after a while; never more than a few', () => {
    const s = armed('smg'), world = new THREE.Group();
    world.add(s.view.root);
    const heard: string[] = [];
    for (let i = 0; i < SPENT.most + 2; i++) reload(s, 0.9, () => heard.push(...s.view.heard));
    s.go(1.5, () => heard.push(...s.view.heard));
    const lying = s.view.spent.group.children as THREE.Mesh[];
    expect(lying).toHaveLength(SPENT.most);
    for (const m of lying) {
      const box = new THREE.Box3(), p = new THREE.Vector3(), { start, count } = m.geometry.drawRange;
      m.updateWorldMatrix(true, false);
      for (let i = start; i < start + count; i++) box.expandByPoint(m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, m.geometry.index!.getX(i))));
      expect(box.min.y).toBeGreaterThan(-0.02);
      expect(box.max.y).toBeLessThan(0.07);
    }
    expect(heard.filter((h) => h === 'mag_out')).toHaveLength(SPENT.most + 2);
    expect(heard.filter((h) => h === 'mag_in')).toHaveLength(SPENT.most + 2);
    expect(heard).toContain('mag_drop');
    s.go(SPENT.life);
    expect(s.view.spent.group.children).toHaveLength(0);
  });
});

describe('hands at work: changing weapons', () => {
  it('each goes to its place on the body and the next comes from its own, with no jump where they change over', () => {
    for (const [from, to] of [['rifle', 'pistol'], ['pistol', 'smg'], ['smg', 'rifle'], ['rifle', 'smg']] as const) {
      const s = armed(from), time = 0.35, spot = { [from]: at(s.view.weapons[from]), [to]: at(s.view.weapons[to]) };
      let biggest = 0;
      s.go(time + 0.1, (t) => {
        s.w.swap = t < time ? t / time : 0;
        if (t >= time / 2) s.w.current = to;
        s.view.root.updateMatrixWorld(true);
        for (const id of [from, to]) {
          const p = at(s.view.weapons[id]);
          biggest = Math.max(biggest, p.distanceTo(spot[id]));
          spot[id] = p;
        }
      });
      expect(biggest, from + ' to ' + to).toBeLessThan(0.24);
      expect(palm(s).distanceTo(at(gun(s).getObjectByName('fore')!))).toBeLessThan(0.12);
    }
  });
});

describe('hands at work: medkit, scanner and things to use', () => {
  it('the injector is taken from the belt and pressed to the chest', () => {
    const s = armed('rifle'), tool = (): THREE.Object3D => s.view.rig.joints.handL.getObjectByName('injector')!, heard: number[] = [];
    let port = Infinity;
    s.go(1.6, (t) => {
      s.w.heal = t < 1.5 ? t : -1;
      if (s.view.heard.includes('medkit')) heard.push(t);
      if (t > HEAL.on + 0.05 && t < HEAL.off) port = Math.min(port, at(tool()).distanceTo(at(s.view.rig.joints.chest, new THREE.Vector3(0.05, 0.2, -0.1))));
      if (t > INJECTOR.from + 0.05 && t < INJECTOR.to - 0.05) expect(tool().visible).toBe(true);
    });
    expect(port).toBeLessThan(0.12);
    expect(heard).toHaveLength(1);
    expect(tool().visible).toBe(false);
  });
  it('scanning holds the arm out to the resource, opens the display, and puts both away again', () => {
    const s = armed('rifle'), node = new THREE.Vector3(-0.4, 0.5, -1.8), wrist = s.view.wrist;
    expect(wrist.mesh.visible).toBe(false);
    s.go(0.8, (t) => (s.w.scan = { at: node, done: t, color: 0xff00ff }));
    expect(wrist.mesh.visible).toBe(true);
    const shoulder = at(s.view.rig.joints.upperArmL), hand = palm(s), to = node.clone().sub(shoulder).normalize();
    expect(hand.clone().sub(shoulder).normalize().dot(to)).toBeGreaterThan(0.93);
    expect(hand.distanceTo(shoulder)).toBeGreaterThan(SCAN_POSE.reach * 0.85);
    s.w.scan = null;
    s.go(1);
    expect(wrist.mesh.visible).toBe(false);
    expect(palm(s).distanceTo(at(gun(s).getObjectByName('fore')!))).toBeLessThan(0.05);
  });
  it('a hand goes out to what is used, lower things make them stoop, and then it is back', () => {
    const s = armed('smg'), low = new THREE.Vector3(0, 0.3, -0.9), before = palm(s), head = at(s.view.rig.joints.head).y;
    s.view.use(low);
    s.go((TOUCH.there + TOUCH.leave) / 2);
    expect(palm(s).distanceTo(low)).toBeLessThan(before.distanceTo(low) - 0.15);
    expect(at(s.view.rig.joints.head).y).toBeLessThan(head - 0.08);
    expect(s.view.busyWith).not.toBeNull();
    s.go(1.2);
    expect(s.view.busyWith).toBeNull();
    expect(at(s.view.rig.joints.head).y).toBeCloseTo(head, 1);
  });
  it('at rest the hands add nothing to draw', () => {
    const s = armed('rifle');
    let seen = 0;
    s.view.rig.joints.handL.traverseVisible((o) => (o as THREE.Mesh).isMesh && seen++);
    s.view.rig.joints.lowerArmL.traverseVisible((o) => (o as THREE.Mesh).isMesh && seen++);
    expect(seen).toBe(0);
    expect(s.view.spent.group.children).toHaveLength(0);
  });
  it('the scanning light shows only while there is something to scan, and what was taken breaks up', () => {
    const c = new Scanner(), view = new THREE.Group(), from = new THREE.Vector3(0, 1.3, 0), target = { view, at: new THREE.Vector3(0, 0, -2), color: 0xc48cff };
    view.add(new THREE.Mesh(new THREE.BoxGeometry()));
    const shown = (): number => c.group.children.filter((o) => o.visible).length, run = (time: number): void => {
      for (let i = 0; i < time * 60; i++) c.update(1 / 60, from);
    };
    run(0.1);
    expect(shown()).toBe(0);
    c.scan(target, 0.6);
    run(0.3);
    expect(shown()).toBe(3);
    c.finish(target);
    run(SCAN_GHOST.gone * 0.5);
    expect(shown()).toBeGreaterThan(1);
    c.scan(null);
    run(2);
    expect(shown()).toBe(0);
    c.dispose();
  });
});
