import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { HOLD, STANCES, TALK_HAND, type StanceId } from '../../src/data/figures';
import { applyPose, buildHumanoid, type Humanoid } from '../../src/world/models/humanoid';
import { takeStance } from '../../src/world/models/stance';
import { idlePose } from '../../src/player/anim';

/** Palm centre and wrist of a hand in chest space. */
function hand(h: Humanoid, m: 1 | -1): { palm: THREE.Vector3; wrist: THREE.Vector3 } {
  h.body.scale.setScalar(1);
  h.root.updateMatrixWorld(true);
  const j = h.joints[m > 0 ? 'handR' : 'handL'], inv = h.joints.chest.matrixWorld.clone().invert();
  return { palm: new THREE.Vector3(-m * HOLD.palm[0], -HOLD.palm[1], 0).applyMatrix4(j.matrixWorld).applyMatrix4(inv), wrist: new THREE.Vector3().applyMatrix4(j.matrixWorld).applyMatrix4(inv) };
}
const people = Object.entries(LOOKS).filter(([, l]) => l.stance);

describe('stances', () => {
  it('everyone on the crew and in the settlement who stands has one, and neighbours differ', () => {
    expect(people.length).toBeGreaterThanOrEqual(6);
    expect(new Set(people.map(([, l]) => l.stance)).size).toBeGreaterThanOrEqual(4);
  });
  for (const [id, look] of people)
    it(id + ': hands reach where the stance puts them, and the talking hand stays clear of the other arm', () => {
      const h = buildHumanoid(look), s = STANCES[look.stance as StanceId], w = look.build;
      for (const t of [0, 1.7, 4.1]) {
        applyPose(h, idlePose(t, 2, 0));
        takeStance(h, look.stance!, w, t, 0);
        for (const [m, r] of [[1, s.R], [-1, s.L]] as const) if (r) expect(hand(h, m).palm.distanceTo(new THREE.Vector3(r.at[0] * w, r.at[1], r.at[2]))).toBeLessThan(0.03);
        applyPose(h, idlePose(t, 2, 1));
        takeStance(h, look.stance!, w, t, 1);
        const R = hand(h, 1), L = hand(h, -1);
        expect(R.palm.z).toBeLessThan(-0.2);
        for (const a of [R.palm, R.wrist]) for (const b of [L.palm, L.wrist]) expect(a.distanceTo(b)).toBeGreaterThan(0.09);
      }
      expect(TALK_HAND.sway.every((v) => v < 0.08)).toBe(true);
    });
});
