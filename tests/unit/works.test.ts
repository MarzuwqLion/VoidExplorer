import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SOUNDS } from '../../src/data/sounds';
import { ARRIVE, BEACON, CORE, CRATE, GATE, VAULT } from '../../src/data/works';
import { isWork } from '../../src/scenes/planetWorks';
import type { Fx } from '../../src/world/fx';
import type { BoxPrim } from '../../src/world/level';
import { Kit } from '../../src/world/models/kit';
import { buildModel } from '../../src/world/models/registry';
import { buildShuttle } from '../../src/world/models/shuttle';
import { gateLeaf, vaultDoor, vaultFrame, wheelAt } from '../../src/world/models/works';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';
import { Arrival } from '../../src/world/works/arrival';
import { Beacon } from '../../src/world/works/beacon';
import { Cores, type CoreState } from '../../src/world/works/cores';
import { Crates } from '../../src/world/works/crates';
import { Gates, smooth } from '../../src/world/works/gates';
import { Vault } from '../../src/world/works/vault';

const STEP = 1 / 60;
const bounds = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
const works = (prims: ReturnType<typeof korrLevel>['prims']): BoxPrim[] => prims.filter(isWork) as BoxPrim[];
const heard: string[] = [], hear = (id: string): void => void heard.push(id);
const run = (seconds: number, step: (dt: number) => void): void => {
  for (let t = 0; t < seconds - 1e-9; t += STEP) step(STEP);
};

describe('gates that slide open', () => {
  const all = [...works(korrLevel().prims), ...works(amaraLevel().prims)].filter((p) => p.model === 'gate');
  it('every gate of both planets is drawn by the works and not by the level', () => {
    expect(all.map((p) => p.id).sort()).toEqual(['gate-den', 'gate-main', 'gate-side', 'gate-tunnel']);
  });
  it('two leaves make the same shut gate the level model shows', () => {
    for (const p of all) {
      const w = Math.max(p.w, p.d), d = Math.min(p.w, p.d), k = new Kit();
      gateLeaf(k, w, p.h, d, 1);
      const leaf = bounds(k.build()), whole = bounds(buildModel('gate', { ...p, w, d }));
      expect(leaf.min.x).toBeGreaterThanOrEqual(-0.2);
      expect(leaf.max.x).toBeCloseTo(w / 2, 1);
      expect(whole.max.x).toBeCloseTo(w / 2, 1);
      expect(whole.min.x).toBeCloseTo(-w / 2, 1);
      expect(leaf.max.y).toBeLessThanOrEqual(p.h + 0.05);
    }
  });
  it('a gate unlocks, slides and comes to rest with its leaves cut off inside the posts', () => {
    const gates = new Gates(all), puffs: THREE.Vector3[] = [];
    heard.length = 0;
    for (const p of all) {
      const mesh = gates.group.getObjectByName(p.id!) as THREE.InstancedMesh, planes = (mesh.material as THREE.Material).clippingPlanes!, w = Math.max(p.w, p.d);
      expect(mesh.count).toBe(2);
      expect(planes).toHaveLength(2);
      // The middle of the gateway is on the kept side of both planes, and they stand just inside the posts.
      const mid = new THREE.Vector3(p.x, (p.y ?? 0) + 1, p.z);
      for (const pl of planes) expect(pl.distanceToPoint(mid)).toBeCloseTo(w / 2 + GATE.cut, 3);
      expect(gates.opened(p.id!)).toBe(0);
      gates.open(p.id!, false, hear);
    }
    let last = 0;
    run(GATE.unlock + GATE.time + 0.1, (dt) => {
      gates.update(dt, (at) => puffs.push(at), hear);
      const now = gates.opened(all[0].id!);
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now - last).toBeLessThan(0.03);
      last = now;
    });
    expect(last).toBe(1);
    expect(heard.filter((h) => h === 'gate_unlock')).toHaveLength(all.length);
    expect(heard.filter((h) => h === 'gate_slide')).toHaveLength(all.length);
    expect(heard.filter((h) => h === 'gate_stop')).toHaveLength(all.length);
    expect(puffs.length).toBeGreaterThan(20);
    // At rest a leaf has gone its whole width but for a sliver, so all of it lies beyond the cut.
    for (const p of all) {
      const mesh = gates.group.getObjectByName(p.id!) as THREE.InstancedMesh, m = new THREE.Matrix4(), w = Math.max(p.w, p.d);
      mesh.getMatrixAt(0, m);
      const moved = new THREE.Vector3().setFromMatrixPosition(m).distanceTo(new THREE.Vector3(p.x, p.y ?? 0, p.z));
      expect(moved).toBeCloseTo(w / 2 - GATE.keep, 3);
      expect(moved + GATE.cut).toBeGreaterThan(w / 2);
    }
    gates.dispose();
  });
  it('a gate that is open when the level starts simply stands open, without a sound', () => {
    const gates = new Gates(all);
    heard.length = 0;
    gates.open(all[0].id!, true, hear);
    expect(gates.opened(all[0].id!)).toBe(1);
    expect(heard).toHaveLength(0);
    gates.dispose();
  });
});

describe('supply crates', () => {
  it('stay shut while locked, open when the commander is near and shut again behind them', () => {
    const crates = new Crates(), far = new THREE.Vector3(30, 0, 0), near = new THREE.Vector3(CRATE.near - 0.5, 0, 0);
    crates.add('a', new THREE.Vector3());
    const lid = crates.group.getObjectByName('lid')!;
    heard.length = 0;
    run(1, (dt) => crates.update(dt, near, hear));
    expect(crates.opened('a')).toBe(0);
    crates.unlock('a');
    expect(crates.unlocked('a')).toBe(true);
    run(1, (dt) => crates.update(dt, far, hear));
    expect(crates.opened('a')).toBe(0);
    run(1.5, (dt) => crates.update(dt, near, hear));
    expect(crates.opened('a')).toBe(1);
    expect(lid.rotation.x).toBeCloseTo(-CRATE.open, 3);
    run(1.5, (dt) => crates.update(dt, far, hear));
    expect(crates.opened('a')).toBe(0);
    expect(lid.rotation.x).toBeCloseTo(0, 5);
    expect(heard).toEqual(['crate_latch', 'crate_latch']);
    crates.dispose();
  });
});

describe('relay cores', () => {
  it('wait dimly, beat once they can be had, and go into the hand that takes them', () => {
    const cores = new Cores(), hand = new THREE.Vector3(0.4, 0.9, 0.3);
    let state: CoreState = 'wait';
    const i = cores.add(new THREE.Vector3(), () => state), view = cores.group.getObjectByName('core1') as THREE.Mesh, shaft = cores.group.children.find((c) => c !== view && (c as THREE.Mesh).isMesh) as THREE.Mesh;
    const shine = (): number => (shaft.material as THREE.ShaderMaterial).uniforms.uShine.value as number;
    run(1.5, (dt) => cores.update(dt, hand));
    expect(shine()).toBeCloseTo(CORE.strength[0], 2);
    state = 'ready';
    let low = 9, high = 0;
    run(3, (dt) => {
      cores.update(dt, hand);
      low = Math.min(low, shine());
      high = Math.max(high, shine());
    });
    expect(high).toBeGreaterThan(CORE.strength[0] * 2);
    expect(high - low).toBeGreaterThan(0.15);
    cores.take(i);
    state = 'gone';
    run(CORE.there * 0.9, (dt) => cores.update(dt, hand));
    expect(cores.shown(i)).toBe(true);
    expect(view.position.distanceTo(hand)).toBeGreaterThan(0.5);
    run(CORE.take + CORE.there * 0.2, (dt) => cores.update(dt, hand));
    expect(cores.shown(i)).toBe(false);
    expect(view.position.distanceTo(hand)).toBeLessThan(0.02);
    run(1, (dt) => cores.update(dt, hand));
    expect(shaft.visible).toBe(false);
    cores.dispose();
  });
  it('one already taken when the level starts is simply not there', () => {
    const cores = new Cores(), i = cores.add(new THREE.Vector3(), () => 'gone');
    cores.update(STEP, new THREE.Vector3());
    expect(cores.shown(i)).toBe(false);
    cores.dispose();
  });
});

describe('the beacon being lit', () => {
  const make = (): { b: Beacon; cores: Cores } => {
    const cores = new Cores();
    return { b: new Beacon(new THREE.Vector3(1, 2, 3), 12, cores.material, cores.geometry), cores };
  };
  it('takes its cores one by one, then charges, then fires', () => {
    const { b, cores } = make(), order: [string, number][] = [];
    let t = 0, rings = 0;
    expect(BEACON.each * 2 + 1 / (BEACON.seat * 0.4)).toBeLessThan(BEACON.rise);
    expect(BEACON.rise + BEACON.run).toBeLessThanOrEqual(BEACON.fire + 0.01);
    b.light(false);
    run(BEACON.fire + BEACON.shoot + 0.5, (dt) => {
      t += dt;
      const before = b.cored;
      b.update(dt, (id) => void order.push([id, t]), () => rings++);
      expect(b.cored - before).toBeLessThanOrEqual(1);
      if (Math.abs(t - BEACON.fire) > 0.03) expect(b.lit).toBe(t > BEACON.fire);
    });
    expect(b.cored).toBe(3);
    expect(order.map((o) => o[0])).toEqual(['core_seat', 'core_seat', 'core_seat', 'beacon_charge', 'beacon_fire']);
    expect(rings).toBe(1);
    const beam = b.group.getObjectByName('beam')!;
    expect(beam.scale.y).toBe(1);
    expect(beam.position.y).toBeGreaterThan(12);
    b.dispose();
    cores.dispose();
  });
  it('a beacon lit when the level starts stands lit at once, in silence', () => {
    const { b, cores } = make();
    heard.length = 0;
    b.light(true);
    b.update(STEP, hear, () => heard.push('ring'));
    expect(b.lit).toBe(true);
    expect(b.cored).toBe(3);
    expect(heard).toHaveLength(0);
    b.dispose();
    cores.dispose();
  });
});

describe('the sample vault', () => {
  const prim = works(korrLevel().prims).find((p) => p.model === 'vault')!;
  it('its door covers the opening and hangs on the hinge', () => {
    const frame = new Kit(), door = new Kit();
    vaultFrame(frame, prim.w, prim.h, prim.d);
    vaultDoor(door, prim.h);
    const f = bounds(frame.build()), d = bounds(door.build());
    expect(VAULT.plug).toBeGreaterThan(VAULT.hole);
    expect(VAULT.hole * 2).toBeLessThan(Math.min(prim.w, prim.h));
    // In the hinge's space the door reaches from the hinge to past the far side of the opening.
    expect(d.max.x).toBeGreaterThanOrEqual(-0.01);
    expect(d.min.x).toBeCloseTo(-VAULT.hinge[0] - VAULT.plug, 1);
    expect(wheelAt(prim.h)[0]).toBe(-VAULT.hinge[0]);
    expect(f.max.x - f.min.x).toBeCloseTo(prim.w, 0);
    expect(f.max.y).toBeLessThanOrEqual(prim.h + 0.05);
  });
  it('the wheel turns before the door moves, and the samples are handed over once', () => {
    const v = new Vault(prim);
    let given = 0, reaches = 0, t = 0, reachedAt = 0;
    heard.length = 0;
    v.open(() => given++, hear);
    v.open(() => given++, hear);
    run(VAULT.spin * 0.95, (dt) => {
      if (v.update(dt, hear)) reaches++;
    });
    expect(v.opened).toBe(0);
    expect(given).toBe(0);
    run(VAULT.take + 2, (dt) => {
      t += dt;
      if (v.update(dt, hear)) {
        reaches++;
        reachedAt = t + VAULT.spin * 0.95;
      }
    });
    expect(v.opened).toBe(1);
    expect(reaches).toBe(1);
    expect(reachedAt).toBeCloseTo(VAULT.take - VAULT.before, 1);
    // The door is well out of the way before the hand goes in.
    expect(smooth((VAULT.take - VAULT.before - VAULT.spin) / VAULT.swing)).toBeGreaterThan(0.85);
    expect(given).toBe(1);
    expect(v.emptied).toBe(true);
    expect(heard).toEqual(['vault_wheel', 'vault_swing']);
    v.finish();
    expect(given).toBe(1);
    v.dispose();
  });
  it('leaving while it opens still hands the samples over', () => {
    const v = new Vault(prim);
    let given = 0;
    v.open(() => given++, hear);
    run(0.5, (dt) => void v.update(dt, hear));
    expect(given).toBe(0);
    v.finish();
    expect(given).toBe(1);
    expect(v.emptied).toBe(true);
    v.dispose();
  });
});

describe('the shuttle coming in', () => {
  const fx = (): { fx: Fx; puffs: number; thumps: number } => {
    const o = { puffs: 0, thumps: 0, fx: null as unknown as Fx };
    o.fx = { smoke: { emit: () => o.puffs++ }, thump: () => o.thumps++ } as unknown as Fx;
    return o;
  };
  const pad = new THREE.Vector3(75, 3, -96);
  it('comes down a steady path from behind and above, hovers, and only then sets down', () => {
    const craft = buildShuttle(), a = new Arrival(craft, pad, Math.PI), f = fx();
    let last = craft.position.clone(), t = 0, landedAt = 0;
    expect(a.height).toBeCloseTo(ARRIVE.high, 0);
    expect(craft.position.distanceTo(pad)).toBeGreaterThan(ARRIVE.back);
    heard.length = 0;
    run(ARRIVE.time + ARRIVE.settle + ARRIVE.ramp + 0.5, (dt) => {
      t += dt;
      if (a.update(dt, false, f.fx, 0xffffff, hear, () => heard.push('nag'))) landedAt = t;
      // Never faster than a craft could fly, never climbing by more than its bob, never under the ground.
      expect(craft.position.distanceTo(last)).toBeLessThan(40 * dt + 0.01);
      expect(craft.position.y - last.y).toBeLessThan(0.01);
      expect(a.height).toBeGreaterThanOrEqual(-1e-6);
      if (t < ARRIVE.time) expect(a.height).toBeGreaterThan(ARRIVE.hover - 0.2);
      last = craft.position.clone();
    });
    expect(landedAt).toBeCloseTo(ARRIVE.time + ARRIVE.settle, 1);
    expect(a.done).toBe(true);
    expect(craft.position.distanceTo(pad)).toBeLessThan(1e-6);
    expect(craft.rotation.x).toBeCloseTo(0, 6);
    expect(f.thumps).toBe(1);
    expect(f.puffs).toBeGreaterThan(40);
    expect(heard).toEqual(['shuttle_thrust']);
    expect(a.pool.visible).toBe(false);
    a.dispose();
  });
  it('waits in the hover while someone stands on the pad, says so once, and lands when they leave', () => {
    const craft = buildShuttle(), a = new Arrival(craft, pad, Math.PI), f = fx();
    let nags = 0;
    expect(a.under({ x: pad.x, y: 0, z: pad.z })).toBe(true);
    expect(a.under({ x: pad.x + ARRIVE.clear[0] - 0.1, y: 0, z: pad.z - ARRIVE.clear[1] + 0.1 })).toBe(true);
    expect(a.under({ x: pad.x + ARRIVE.clear[0] + 0.1, y: 0, z: pad.z })).toBe(false);
    expect(a.under({ x: pad.x, y: 0, z: pad.z + ARRIVE.clear[1] + 0.1 })).toBe(false);
    run(ARRIVE.time + ARRIVE.nag + 6, (dt) => void a.update(dt, true, f.fx, 0, hear, () => nags++));
    expect(a.landed).toBe(false);
    expect(a.height).toBeGreaterThan(ARRIVE.hover - 0.2);
    expect(nags).toBe(1);
    expect(a.pool.visible).toBe(true);
    run(ARRIVE.settle + ARRIVE.ramp + 0.2, (dt) => void a.update(dt, false, f.fx, 0, hear, () => nags++));
    expect(a.done).toBe(true);
    expect(nags).toBe(1);
    a.dispose();
  });
  it('the strip it needs is no bigger than the craft, so the way aboard stays outside it', () => {
    const size = new THREE.Box3().setFromObject(buildShuttle()).getSize(new THREE.Vector3());
    expect(ARRIVE.clear[0]).toBeLessThan(size.x / 2 + 1.2);
    expect(ARRIVE.clear[1]).toBeLessThan(size.z / 2 + 1.5);
    expect(ARRIVE.clear[0]).toBeGreaterThan(1.5);
  });
});

describe('sounds of the works', () => {
  it('every sound they make exists', () => {
    for (const id of ['gate_unlock', 'gate_slide', 'gate_stop', 'crate_latch', 'core_seat', 'beacon_charge', 'beacon_fire', 'vault_wheel', 'vault_swing', 'shuttle_thrust']) expect(SOUNDS).toHaveProperty(id);
  });
});
