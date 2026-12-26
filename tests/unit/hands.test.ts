import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { GRASPS, HAND, STANCES, type GraspId } from '../../src/data/figures';
import { SURF } from '../../src/data/surfaces';
import { handSkin } from '../../src/world/models/hand';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { evaluate } from '../../src/world/sculpt/sdf';

const grasps = Object.keys(GRASPS) as GraspId[];
/** Points along the middle of a digit from one knot to the next. */
const spread = (d: [THREE.Vector3, number][], from: number): [THREE.Vector3, number][] =>
  Array.from({ length: (6 - from) * 4 + 1 }, (_, i) => {
    const u = from + i / 4, k = Math.min(5, Math.floor(u)), t = u - k;
    return [d[k][0].clone().lerp(d[k + 1][0], t), d[k][1] + (d[k + 1][1] - d[k][1]) * t];
  });

describe('hands', () => {
  it.each(grasps)('%s: one closed skin, open only at the arm', (id) => {
    for (const fine of [true, false]) {
      const { pos, idx } = handSkin(GRASPS[id], 1, fine), sides = new Map<string, number>();
      for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = idx[t + e], b = idx[t + ((e + 1) % 3)];
        sides.set(`${Math.min(a, b)},${Math.max(a, b)}`, (sides.get(`${Math.min(a, b)},${Math.max(a, b)}`) ?? 0) + (a < b ? 1 : -1));
      }
      const open = [...sides].filter(([, n]) => n).flatMap(([k]) => k.split(',').map(Number));
      expect(open.length).toBe(40);
      for (const v of open) expect(pos[v].y).toBeGreaterThan(0.03);
    }
  });
  it.each(grasps)('%s: faces outward everywhere, on the form it was built from', (id) => {
    const { pos, idx, form } = handSkin(GRASPS[id], 1, true), n = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3();
    let wrong = 0, off = 0, all = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [p, q, r] = [pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]];
      n.crossVectors(a.subVectors(q, p), c.subVectors(r, p));
      const size = n.length();
      c.copy(p).add(q).add(r).divideScalar(3);
      all += size;
      if (Math.abs(evaluate(form, c.x, c.y, c.z)) > 0.0035) off += size;
      if (size < 1e-7) continue;
      n.divideScalar(size);
      if (evaluate(form, c.x + n.x * 0.004, c.y + n.y * 0.004, c.z + n.z * 0.004) < evaluate(form, c.x - n.x * 0.004, c.y - n.y * 0.004, c.z - n.z * 0.004)) wrong += size;
    }
    // By area. Only slivers folded away inside bent joints may turn.
    expect(wrong / all).toBeLessThan(0.01);
    expect(off / all).toBeLessThan(0.01);
  });
  it.each(grasps)('%s: no finger runs into another', (id) => {
    const lines = handSkin(GRASPS[id], 1, false).digits.map((d) => spread(d, 1.5));
    lines.forEach((d, i) => lines.slice(i + 1).forEach((e, j) => {
      for (const [p, r] of d) for (const [q, s] of e) expect(p.distanceTo(q), `${i} and ${i + 1 + j}`).toBeGreaterThan((r + s) * 0.8);
    }));
  });
  it('are as long as a hand should be, and close further from a loose hand to a fist', () => {
    const reach = (id: GraspId): number => Math.max(...handSkin(GRASPS[id], 1, false).pos.map((p) => p.length()));
    expect(reach('tray')).toBeGreaterThan(0.165);
    expect(reach('tray')).toBeLessThan(0.2);
    expect(reach('rest')).toBeLessThan(reach('tray'));
    expect(reach('hook')).toBeLessThan(reach('rest') * 0.85);
  });
  it('every stance says what both hands do', () => {
    expect(Object.keys(HAND.of).sort()).toEqual([...Object.keys(STANCES), 'none'].sort());
    for (const { L, R } of Object.values(HAND.of)) expect([L, R].every((g) => GRASPS[g])).toBe(true);
  });
  it('bare hands have ten nails, paler than the skin; gloves have none', () => {
    /** Vertices of the surface nails are made of, near the ends of the arms. */
    const nails = (id: keyof typeof LOOKS): number[] => {
      const { aSurf, skinIndex, color } = buildHumanoid(LOOKS[id]).mesh.geometry.attributes, h = buildHumanoid(LOOKS[id]), hands = ['handL', 'handR'].map((n) => h.mesh.skeleton.bones.findIndex((b) => b.name === n || b === h.joints[n as 'handL']));
      const out: number[] = [];
      for (let i = 0; i < aSurf.count; i++) if (hands.includes(skinIndex.getX(i)) && Math.round(aSurf.getX(i)) === SURF.paint && Math.abs(aSurf.getY(i) - 0.3) < 0.01) out.push(color.getX(i));
      return out;
    };
    const bare = nails('boateng');
    expect(bare.length).toBeGreaterThan(200);
    expect(bare.length % 10).toBe(0);
    expect(Math.min(...bare)).toBeGreaterThan(new THREE.Color(LOOKS.boateng.skin).r);
    expect(nails('park').length).toBe(0);
  });
});
