import * as THREE from 'three';
import { hash2, valueNoise } from '../../../core/rng';
import type { Finish } from '../../sculpt/figure';
import { evaluate, gradient, type Vec3 } from '../../sculpt/sdf';
import { horn, legBones, legReach, type BoneDef, type SculptJob } from './beast';

const LEN: [number, number] = [0.36, 0.4];
export const SPITTER_RIG = { len: LEN, splay: 0.5, bend: 0.8, h: legReach(LEN, 0.5, 0.8) + 0.05 };
export const SPITTER_LEGS = ['0L', '0R', '1L', '1R'] as const;

export function spitterBones(): BoneDef[] {
  return [
    ['body', null, 0, SPITTER_RIG.h, 0], ['neck', 'body', 0, 0.13, -0.56], ['jaw', 'neck', 0, -0.045, -0.06], ['tail', 'body', 0, -0.02, 0.62],
    ...SPITTER_LEGS.flatMap((id) => legBones(id, 'body', (id[1] === 'L' ? -1 : 1) * 0.36, -0.05, id[0] === '0' ? -0.38 : 0.4, LEN)),
  ];
}

const HIDE = new THREE.Color(0x6e6044), DARK = new THREE.Color(0x2c2619), BELLY = new THREE.Color(0xb09a6c), MOSS = new THREE.Color(0x66703a), GLOW = new THREE.Color(0xffa028);
const PLATE: Finish = { color: 0xd8ccac, surf: 'hide', rough: 0.55 }, CLAW: Finish = { color: 0x201c17, surf: 'leather', rough: 0.35 }, GUM: Finish = { color: 0x6e2c22, surf: 'skin', rough: 0.25 };

/** Squat artillery beast: barrel body on pillar legs, overlapping back plates, a wide mouth over a throat sac. */
export function sculptSpitter(j: SculptJob): void {
  const m = j.make(0.1);
  m.ell('body', [0, 0.02, 0.04], [0.4, 0.33, 0.56]).ell('body', [0, 0.17, -0.12], [0.33, 0.29, 0.4], { k: 0.12 }).ell('body', [0, -0.1, -0.02], [0.35, 0.24, 0.5], { k: 0.12 });
  m.ell('body', [0, 0.0, 0.42], [0.27, 0.25, 0.26], { k: 0.12 }).cone('body', [0, 0.02, 0.54], [0, -0.01, 0.64], 0.15, 0.1).cone('tail', [0, 0, 0], [0, -0.1, 0.3], 0.095, 0.03, { k: 0.05 });
  m.cone('body', [0, 0.1, -0.36], [0, 0.12, -0.56], 0.24, 0.19).ell('neck', [0, 0.05, -0.14], [0.2, 0.135, 0.2], { k: 0.08 });
  // Snout with heavy cheeks and brow ridges.
  m.ell('neck', [0, 0.04, -0.3], [0.17, 0.085, 0.16], { k: 0.06 });
  for (const x of [-1, 1]) m.ell('neck', [x * 0.12, 0.1, -0.22], [0.06, 0.05, 0.1], { k: 0.04 }).ell('neck', [x * 0.055, 0.075, -0.42], [0.035, 0.03, 0.035], { k: 0.03 });
  for (const id of SPITTER_LEGS) {
    m.ell('hip' + id, [0, -0.08, 0], [0.13, 0.21, 0.165], { k: 0.09 }).cone('hip' + id, [0, 0, 0], [0, -LEN[0], 0], 0.12, 0.092, { k: 0.06 });
    m.cone('knee' + id, [0, 0, 0], [0, -LEN[1] + 0.07, 0], 0.094, 0.08, { k: 0.04 }).ell('knee' + id, [0, -LEN[1] + 0.035, -0.03], [0.115, 0.055, 0.135], { k: 0.05 });
  }
  j.b.sculpt({ solids: m.solids }, 0.0295 * j.cell, { color: 0xffffff, surf: 'hide', rough: 0.68 }, {
    soft: 0.05,
    frame: 'body',
    paint: (q, n, out) => {
      const g = valueNoise(q.x * 5 + 11, q.z * 5 + q.y * 4, 9), f = valueNoise(q.x * 17, q.z * 17 + q.y * 13, 4);
      out.copy(HIDE).lerp(DARK, THREE.MathUtils.clamp((g - 0.45) * 1.8 + (f - 0.5) * 0.5, 0, 0.8)).lerp(MOSS, THREE.MathUtils.clamp(n.y * 1.2 - 0.3 + (f - 0.5), 0, 0.6));
      out.lerp(BELLY, THREE.MathUtils.clamp(-n.y * 1.2 - 0.2, 0, 0.75) * (q.y > -0.5 ? 1 : 0));
      // Warm freckles down the flanks and cheeks.
      const cy = Math.floor(q.y * 8.5), cz = Math.floor(q.z * 8.5), side = q.x > 0 ? 3 : 8, r = 0.16 + 0.2 * hash2(cy, cz, side + 1);
      const d = Math.hypot(q.y * 8.5 - cy - 0.5 - (hash2(cy, cz, side) - 0.5) * 0.4, q.z * 8.5 - cz - 0.5 - (hash2(cz, cy, side) - 0.5) * 0.4);
      const spot = THREE.MathUtils.smoothstep(r - d, -0.1, 0.12) * (hash2(cy, cz, side + 5) > 0.5 ? 1 : 0) * THREE.MathUtils.smoothstep(Math.abs(n.x), 0.4, 0.75) * (q.y > -0.3 && Math.abs(q.z) < 0.6 ? 1 : 0);
      out.lerp(GLOW, spot * 0.9);
      return spot * 0.7;
    },
  });
  const body = { solids: m.solids.filter((s) => s.bone === 0) }, at = (x: number, y: number, z: number): [number, number, number] => [x, y + SPITTER_RIG.h, z], neck = { solids: m.solids.filter((s) => s.bone === 1) };
  // Back plates: bone scutes in staggered rows, each tucked under the one in front and lifted at its trailing edge.
  const plates = j.make(0), ridge = j.make(0), eu = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), out = new Float64Array(3);
  for (let i = 0; i < 7; i++) {
    const z = 0.56 - i * 0.155, n = i % 2 ? 4 : 5, size = 1 - Math.abs(i - 3) * 0.05;
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * 0.46, edge = Math.abs(a) / 0.92, dir = [Math.sin(a), Math.cos(a)];
      // March in from outside to the hide.
      let r = 1;
      for (let s = 0; s < 40; s++) r -= evaluate(body, ...at(dir[0] * r, dir[1] * r, z)) * 0.8;
      const p = at(dir[0] * (r + 0.004), dir[1] * (r + 0.004), z);
      gradient(body, ...p, 0.01, out);
      qa.setFromUnitVectors(up, new THREE.Vector3(out[0], out[1], out[2])).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, 0)));
      eu.setFromQuaternion(qa);
      const rot: Vec3 = [eu.x, eu.y, eu.z], w = 0.118 * size * (1 - edge * 0.22), c: Vec3 = [p[0], p[1] - SPITTER_RIG.h, p[2]];
      plates.ell('body', c, [w, 0.034, 0.125 * size], { k: 0, rot });
      const l = new THREE.Vector3(0, 0.022, 0.02).applyQuaternion(qa);
      ridge.ell('body', [c[0] + l.x, c[1] + l.y, c[2] + l.z], [0.016, 0.022, 0.095 * size], { k: 0, rot });
    }
  }
  j.b.sculpt({ solids: [...plates.solids, ...ridge.solids.map((s) => ({ ...s, k: 0.03 }))] }, 0.0235 * j.cell, PLATE, {
    rigid: 'body',
    frame: 'body',
    paint: (q, n, c) => {
      const g = valueNoise(q.x * 14, q.z * 14 + q.y * 9, 31);
      c.multiplyScalar(0.62 + 0.4 * THREE.MathUtils.clamp(n.y + 0.35, 0, 1) + (g - 0.5) * 0.3);
    },
  });
  // Brow shield.
  j.b.fit(neck, 'neck', (u, t) => ({ o: [u * 0.19, 0.6, -0.17 + t * 0.15], d: [0, -1, 0] }), { nu: j.far ? 5 : 12, nv: j.far ? 3 : 8, height: 0.02, round: 0.6, bevel: 0.012, relief: (u, t) => 0.03 * (t * 0.5 + 0.5) + 0.02 * Math.exp(-u * u * 20) }, PLATE, { reach: 0.7 });
  // Lower jaw, mouth lining, tusks and four small eyes.
  const jaw = j.make(0.03).ell('jaw', [0, -0.012, -0.2], [0.15, 0.042, 0.17]).ell('jaw', [0, -0.005, -0.04], [0.165, 0.05, 0.1]);
  j.b.sculpt({ solids: jaw.solids }, 0.02 * j.cell, { color: 0x5a4c34, surf: 'hide', rough: 0.6 }, { rigid: 'jaw' });
  j.b.sculpt({ solids: j.make(0.02).ell('jaw', [0, 0.022, -0.17], [0.125, 0.022, 0.16]).solids }, 0.022 * j.cell, GUM, { rigid: 'jaw' });
  for (const x of [-1, 1]) {
    j.b.part(horn(0.15, 0.026, 0.5), 'jaw', [x * 0.135, 0.0, -0.22], PLATE, [-0.35, 0, -x * 0.35]);
    if (!j.far) for (let i = 0; i < 4; i++) j.b.part(horn(0.045, 0.01, 0.2, { seg: 3, sides: 5 }), 'jaw', [x * (0.1 - i * 0.024), 0.014, -0.3 - i * 0.016], PLATE);
    for (const [ex, ey, ez, r] of [[0.158, 0.105, -0.285, 0.024], [0.118, 0.118, -0.355, 0.018]] as const) {
      j.b.part(new THREE.SphereGeometry(r * 1.35, 10, 8), 'neck', [x * ex * 0.97, ey, ez + 0.006], CLAW);
      j.b.part(new THREE.SphereGeometry(r, 10, 8), 'neck', [x * ex, ey, ez - 0.008], { color: 0xffb030, surf: 'skin', rough: 0.15, glow: 2.4 });
    }
  }
  for (const id of SPITTER_LEGS) for (const a of j.far ? [0] : [-0.55, 0, 0.55]) j.b.part(horn(0.1, 0.028, 0.35, { seg: 3 }), 'knee' + id, [Math.sin(a) * -0.09, -LEN[1] + 0.035, -0.03 - Math.cos(a) * 0.1], CLAW, [-1.75, a, 0]);
}

/** Throat sac: a veined bladder that shines through its skin. Kept apart so it can swell. */
export function sacGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.2, 44, 30), p = g.attributes.position, col: number[] = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], n = valueNoise(x * 34 + 5, y * 34 + z * 21, 3), vein = 1 - Math.abs(n * 2 - 1);
    const k = 1 + (n - 0.5) * 0.09 + (y < 0 ? 0.06 : -0.05);
    p.setXYZ(i, x * k * 0.98, y * k * 0.86, z * k * 1.02);
    c.setHex(0xffb63c).lerp(new THREE.Color(0xc2381a), THREE.MathUtils.smoothstep(vein, 0.78, 0.98) * 0.9);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
