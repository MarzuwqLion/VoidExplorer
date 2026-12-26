import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { SURF } from '../../src/data/surfaces';
import { buildHumanoid } from '../../src/world/models/humanoid';

/** A dressed figure as it is sculpted, and what is seen first on a line toward a point of it. */
function figure(who: keyof typeof LOOKS, far: boolean) {
  const h = buildHumanoid(LOOKS[who]);
  h.setFar(far);
  const g = h.mesh.geometry, bones = h.mesh.skeleton.bones, mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const joint = (name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(h.mesh.skeleton.boneInverses[bones.findIndex((b) => b.name === name)].clone().invert());
  const seen = (to: THREE.Vector3, from: THREE.Vector3): number => {
    ray.set(to.clone().addScaledVector(from, 0.6), from.clone().negate());
    return Math.round(g.attributes.aSurf.getX(ray.intersectObject(mesh)[0].face!.a));
  };
  return { joint, seen };
}

describe('scarf and mantle', () => {
  it.each([false, true])('below the top of a scarf no neck shows, from any side; it hangs lower at the throat (far: %s)', (far) => {
    const { joint, seen } = figure('kwan', far), neck = joint('neck'), tops: number[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), column = Array.from({ length: 27 }, (_, j) => seen(neck.clone().add(new THREE.Vector3(0, 0.09 - j * 0.005, 0)), d)), top = column.indexOf(SURF.cloth);
      expect(column.slice(top).filter((s) => s !== SURF.cloth), `${i}`).toEqual([]);
      tops.push(0.09 - top * 0.005);
    }
    // Straight on, the way the figure faces, against the back.
    expect(tops[18]).toBeGreaterThan(-0.005);
    expect(tops[18]).toBeLessThan(0.03);
    expect(tops[0]).toBeGreaterThan(0.06);
  });
  it.each([false, true])('a mantle covers the plates of one shoulder from every side (far: %s)', (far) => {
    const { joint, seen } = figure('rusher', far), arm = joint('upperArmR').add(new THREE.Vector3(0.01, 0.03, 0)), other = joint('upperArmL').add(new THREE.Vector3(-0.01, 0.03, 0));
    const covered = (at: THREE.Vector3, m: number): number => {
      let n = 0;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
        const a = (i / 8 - 0.5) * 2.4, e = 0.2 + j * 0.28;
        if (seen(at, new THREE.Vector3(m * Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))) === SURF.cloth) n++;
      }
      return n / 36;
    };
    expect(covered(arm, 1)).toBe(1);
    expect(covered(other, -1)).toBeLessThan(0.2);
  });
});
