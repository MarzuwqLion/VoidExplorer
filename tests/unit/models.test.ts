import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildEnemyVisual } from '../../src/world/models/enemyModels';
import { optimizeModel } from '../../src/world/models/optimize';
import { applyPose, buildHumanoid, type Humanoid } from '../../src/world/models/humanoid';
import { buildWeapon } from '../../src/world/models/weapons';
import { GunHold } from '../../src/world/models/hold';
import { HOLD } from '../../src/data/figures';
import { animateFace } from '../../src/world/models/figureMaterial';
import { LOOKS } from '../../src/data/characters';
import { FACE } from '../../src/data/tuning';

/** Distinct vertex colours across every vertex-coloured mesh of a model. */
function vertexColours(root: THREE.Object3D): Set<string> {
  const out = new Set<string>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const c = m.isMesh ? (m.geometry.attributes.color as THREE.BufferAttribute | undefined) : undefined;
    if (!c) return;
    for (let i = 0; i < c.count; i++) out.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join(','));
  });
  return out;
}

describe('model optimisation', () => {
  it('keeps raider suit colours when a model is optimised twice', () => {
    const v = buildEnemyVisual('rifleman');
    const before = vertexColours(v.root);
    optimizeModel(v.root);
    const after = vertexColours(v.root);
    expect(before.size).toBeGreaterThan(2);
    expect(after).toEqual(before);
    // Rust-orange armour survives, not flattened to white.
    const armor = new THREE.Color(0xb0562a);
    const key = [armor.r, armor.g, armor.b].map((x) => x.toFixed(3)).join(',');
    expect(after.has(key)).toBe(true);
    expect(after.has('1.000,1.000,1.000')).toBe(false);
  });
});

describe('character rigs', () => {
  const meshes = (root: THREE.Object3D) => {
    const out: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
    });
    return out;
  };
  for (const [name, look] of Object.entries(LOOKS)) {
    it(name + ': jointed, finite, smooth-shaded and cheap to draw', () => {
      const h = buildHumanoid(look);
      expect(Object.keys(h.joints).length).toBeGreaterThanOrEqual(15);
      const list = meshes(h.root);
      // One skinned body and nothing else.
      expect(list.length, name + ' draw calls').toBe(1);
      let tris = 0;
      for (const m of list) {
        const p = m.geometry.attributes.position.array as ArrayLike<number>;
        const n = m.geometry.attributes.normal.array as ArrayLike<number>;
        expect(Array.prototype.every.call(p, Number.isFinite), name + ' positions').toBe(true);
        expect(Array.prototype.every.call(n, Number.isFinite), name + ' normals').toBe(true);
        tris += (m.geometry.index?.count ?? p.length / 3) / 3;
      }
      expect(tris, name + ' triangles').toBeLessThan(48000);
      expect(list.some((m) => (m.material as THREE.MeshStandardMaterial).flatShading === false)).toBe(true);
      // Feet on the floor.
      const box = new THREE.Box3().setFromObject(h.root);
      expect(Math.abs(box.min.y)).toBeLessThan(0.02);
      // Lids, brows and jaw follow the face controls; a sealed helmet has none.
      const w = h.mesh.geometry.attributes.aFace as THREE.BufferAttribute;
      const moved = [0, 1, 2].map((k) => Array.from({ length: w.count }, (_, i) => w.getComponent(i, k)).some((v) => v > 0.5));
      if (look.helmet) expect(h.face).toBeNull();
      else expect(moved).toEqual([true, true, true]);
    });
  }
  it('distant figures use a mesh under a third of the size on the same skeleton', () => {
    const h = buildHumanoid(LOOKS.rifleman);
    const near = h.mesh.geometry.index!.count;
    h.setFar(true);
    expect(h.mesh.geometry.index!.count).toBeLessThan(near / 3);
    h.setFar(false);
    expect(h.mesh.geometry.index!.count).toBe(near);
  });
  it('both hands stay on the weapon in every stance', () => {
    const palm = (h: Humanoid, side: 1 | -1): THREE.Vector3 => {
      const j = h.joints[side > 0 ? 'handR' : 'handL'];
      return j.localToWorld(new THREE.Vector3(-side * HOLD.palm[0], -HOLD.palm[1], 0));
    };
    for (const id of ['pistol', 'smg', 'rifle', 'raiderRifle', 'scatter', 'longGun'] as const)
      for (const s of [{ aim: 0 }, { aim: 1 }, { aim: 0, sprint: 1 }]) {
        const h = buildHumanoid({ ...LOOKS.kade, helmet: true }), gun = buildWeapon(id), hold = new GunHold(h);
        h.gunMount.add(gun);
        for (let i = 0; i < 60; i++) {
          applyPose(h, {});
          hold.update(1 / 30, gun, id, s);
        }
        h.root.updateMatrixWorld(true);
        const at = (n: string) => gun.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
        expect(palm(h, 1).distanceTo(at('grip')), id + JSON.stringify(s) + ' right').toBeLessThan(0.01);
        expect(palm(h, -1).distanceTo(at('fore')), id + JSON.stringify(s) + ' left').toBeLessThan(0.03);
        // Aimed weapons point straight ahead.
        if (s.aim) {
          const d = at('muzzle').sub(at('grip')).setY(0).normalize();
          expect(d.z).toBeLessThan(-0.99);
        }
      }
  });
  it('faces blink shut briefly and reopen', () => {
    const h = buildHumanoid(LOOKS.zhao);
    const closed: number[] = [];
    for (let t = 0; t < 10; t += 0.01) {
      animateFace(h.face, t, 2, 0);
      closed.push(h.face!.state.x);
    }
    expect(Math.max(...closed)).toBeGreaterThan(0.9);
    expect(closed.filter((s) => s === 0).length / closed.length).toBeGreaterThan(0.9);
    expect(FACE.blinkTime).toBeLessThan(0.3);
  });
});
