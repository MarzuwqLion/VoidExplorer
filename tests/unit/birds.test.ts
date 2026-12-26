import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AMBIENCE, BIRD as B, MESAS, MESA_EDGE, type FlockDef } from '../../src/data/ambience';
import { AMARA_STACKS, STACK } from '../../src/data/lake';
import { birdAt, birdGeometry, Birds } from '../../src/world/birds';
import { edgeBlend, mesaHeight } from '../../src/world/outerLand';
import { amaraLevel } from '../../src/world/planets/amara';

const flocks = AMBIENCE.amara.flocks!, P = B.path;
/** The nearest to and furthest from its flock's middle a bird can be, and the lowest and highest it can fly. */
const bounds = (f: FlockDef) => ({
  near: f.radius * (1 - P.breathe) - f.spread[1] / 2 - P.weave, far: f.radius * (1 + P.breathe) + f.spread[1] / 2 + P.weave,
  low: f.height - f.swoop - f.spread[2] / 2 - P.bob, high: f.height + f.swoop + f.spread[2] / 2 + P.bob,
});

describe('birds', () => {
  it('a bird has a body, a fanned tail and two wings that can fold at the wrist', () => {
    const g = birdGeometry(), p = g.getAttribute('position'), arm = g.getAttribute('aArm'), S = B.shape;
    expect(p.count % 3).toBe(0);
    let left = 0, right = 0, tips = 0, body = 0;
    for (let i = 0; i < p.count; i++) {
      expect(p.getY(i)).toBe(0);
      if (arm.getX(i) === 0) {
        body++;
        expect(arm.getY(i)).toBe(0);
        expect(Math.abs(p.getX(i))).toBeLessThanOrEqual(Math.max(S.body, S.fan) + 1e-6);
        continue;
      }
      // On a wing x only says which side; the shader puts the point where the beat has the wing.
      expect(Math.abs(p.getX(i))).toBe(1);
      if (p.getX(i) < 0) left++;
      else right++;
      if (arm.getY(i) > 0) {
        tips++;
        expect(arm.getX(i)).toBeCloseTo(S.inner, 6);
        expect(arm.getY(i)).toBeCloseTo(S.outer, 6);
        // Swept back.
        expect(p.getZ(i)).toBeGreaterThan(0.2);
      }
    }
    expect(left).toBe(right);
    expect(left).toBe(9);
    expect(tips).toBe(2);
    expect(body).toBe(12);
    // Long narrow wings: several times as wide across as the wing is deep.
    expect((S.inner + S.outer) * 2).toBeGreaterThan(S.chord * 5);
  });

  it('flocks wheel round their middle at the speed of a bird, each bird in its own place', () => {
    for (const f of flocks) {
      const lim = bounds(f), a = new THREE.Vector3(), b = new THREE.Vector3();
      let went = 0;
      for (let i = 0; i < f.count; i++) {
        for (let t = 0; t < 400; t += 0.7) {
          birdAt(f, i, t, a);
          birdAt(f, i, t + 0.1, b);
          const out = Math.hypot(a.x - f.x, a.z - f.z);
          expect(out).toBeGreaterThanOrEqual(lim.near - 1e-6);
          expect(out).toBeLessThanOrEqual(lim.far + 1e-6);
          expect(a.y).toBeGreaterThanOrEqual(lim.low - 1e-6);
          expect(a.y).toBeLessThanOrEqual(lim.high + 1e-6);
          const speed = a.distanceTo(b) / 0.1;
          // Never hanging still and never darting.
          expect(speed).toBeGreaterThan(f.speed * 0.45);
          expect(speed).toBeLessThan(f.speed * 1.9);
          went += speed;
        }
      }
      expect(went / (f.count * Math.ceil(400 / 0.7))).toBeGreaterThan(f.speed * 0.8);
      // No two share a place.
      for (const t of [0, 37, 211]) for (let i = 0; i < f.count; i++) for (let j = i + 1; j < f.count; j++) expect(birdAt(f, i, t, a).distanceTo(birdAt(f, j, t, b))).toBeGreaterThan(0.6);
    }
  });

  it("Amara's flocks keep clear of the rock stacks and of the ground", () => {
    const level = amaraLevel(), reach = (r: number): number => r * STACK.spread[1] * 1.05;
    expect(flocks.length).toBe(3);
    expect(flocks.reduce((n, f) => n + f.count, 0)).toBeLessThanOrEqual(24);
    for (const f of flocks) {
      const lim = bounds(f);
      for (const s of AMARA_STACKS) {
        const apart = Math.hypot(f.x - s.x, f.z - s.z), top = level.water!.y + s.h + STACK.trees.height[1] * 1.15;
        // Either the ring the birds fly in misses the stack altogether, or they pass over it and its trees.
        const misses = apart + reach(s.r) < lim.near || apart - reach(s.r) > lim.far;
        expect(misses || lim.low > top, `flock ${f.seed} and stack ${s.seed}`).toBe(true);
      }
      // Over the map itself they stay well above the ground and the trees.
      for (let a = 0; a < 6.28; a += 0.2)
        for (const r of [lim.near, lim.far]) {
          const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
          if (Math.abs(x) < 110 && Math.abs(z) < 110) expect(lim.low - level.terrain.height(x, z)).toBeGreaterThan(16);
        }
    }
    expect(AMBIENCE.korr.flocks).toBeUndefined();
  });

  it('they are one draw call, face the way they fly and lean into the turn', () => {
    const birds = new Birds(flocks), n = flocks.reduce((sum, f) => sum + f.count, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    expect(birds.mesh.count).toBe(n);
    expect(birds.mesh.geometry.getAttribute('aBird').count).toBe(n);
    const before: THREE.Vector3[] = [];
    birds.update(50);
    for (let k = 0; k < n; k++) {
      birds.mesh.getMatrixAt(k, m);
      before.push(new THREE.Vector3().setFromMatrixPosition(m));
    }
    birds.update(50.2);
    let leaning = 0;
    for (let k = 0; k < n; k++) {
      birds.mesh.getMatrixAt(k, m);
      m.decompose(p, q, s);
      const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(q), went = p.clone().sub(before[k]).normalize();
      expect(nose.dot(went)).toBeGreaterThan(0.93);
      expect(s.x).toBeGreaterThan(0.8);
      expect(s.x).toBeLessThan(1.5);
      // The wing on the inside of the turn is the lower one, and no bird flies on its side.
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      expect(Math.abs(right.y)).toBeLessThanOrEqual(Math.sin(P.bank) + 1e-6);
      if (Math.abs(right.y) > 0.05) leaning++;
    }
    expect(leaning).toBeGreaterThan(n / 2);
    const v = birds.material.vertexShader;
    expect(v).toContain('arm * cos(a1) + aArm.y * cos(a2)');
    expect(v).toContain(`sin(beat - ${B.wing.lag.toFixed(2)})`);
    expect(birds.material.uniforms.uTime).toBeDefined();
    expect(B.wing.held).toBeGreaterThan(0);
  });
});

describe('the land beyond the map', () => {
  it('steps up in tiers: a cliff, a ledge and a second cliff each', () => {
    for (const m of Object.values(MESAS)) {
      const total = m.tiers.reduce((sum, [, h]) => sum + h, 0);
      expect(mesaHeight(0, m)).toBe(0);
      expect(mesaHeight(m.tiers[0][0], m)).toBe(0);
      expect(mesaHeight(1, m)).toBeCloseTo(total, 6);
      let was = 0;
      for (let n = 0; n <= 1; n += 0.001) {
        const h = mesaHeight(n, m);
        expect(h).toBeGreaterThanOrEqual(was - 1e-9);
        was = h;
      }
      for (const [at, h] of m.tiers) {
        const below = mesaHeight(at, m), ledge = mesaHeight(at + (m.cliff + m.bench) / 2, m);
        // The ledge is level, part of the way up.
        expect(ledge - below).toBeCloseTo(h * m.split, 6);
        expect(mesaHeight(at + m.bench - 1e-6, m)).toBeCloseTo(ledge, 3);
        expect(mesaHeight(at + m.bench + m.cliff, m) - below).toBeCloseTo(h, 6);
      }
      expect(m.cliff).toBeLessThan(m.bench);
    }
  });

  it('high ground at the border runs on and breaks off in a cliff; low ground keeps its gentle ramp', () => {
    const E = MESA_EDGE, ramp = (far: number): number => {
      const t = Math.max(0, Math.min(1, (far - E.ramp[0]) / (E.ramp[1] - E.ramp[0])));
      return t * t * (3 - 2 * t);
    };
    for (const n of [0, 0.3, 0.7, 1]) {
      const at = E.out[0] + (E.out[1] - E.out[0]) * n;
      for (let far = 0; far <= 60; far += 0.5) {
        // Ground lower than the land beyond, or hardly higher: as before.
        expect(edgeBlend(10, 30, far, n)).toBeCloseTo(ramp(far), 9);
        expect(edgeBlend(10, 10 - E.drop[0], far, n)).toBeCloseTo(ramp(far), 9);
        const k = edgeBlend(40, 12, far, n);
        if (far <= at - E.cliff / 2) expect(k).toBe(0);
        if (far >= at + E.cliff / 2) expect(k).toBe(1);
        expect(k).toBeGreaterThanOrEqual(edgeBlend(40, 12, Math.max(0, far - 0.5), n));
      }
    }
    expect(E.out[0] - E.cliff / 2).toBeGreaterThan(E.ramp[0]);
    expect(E.out[1] + E.cliff / 2).toBeLessThanOrEqual(E.ramp[1]);
  });

  it("the corners of Amara's map are buttes, not cones", () => {
    const t = amaraLevel().terrain;
    // Walk straight out from the highest corner: the ground holds its height, then falls most of the way within a few metres.
    const corners = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([sx, sz]) => ({ sx, sz, h: t.height(sx * t.max, sz * t.max) })).sort((a, b) => b.h - a.h), c = corners[0];
    const at = (far: number): number => t.outer!(c.sx * (t.max + far * Math.SQRT1_2), c.sz * (t.max + far * Math.SQRT1_2), c.h, far);
    const drop = c.h - at(56);
    expect(drop).toBeGreaterThan(MESA_EDGE.drop[1]);
    expect(c.h - at(MESA_EDGE.out[0] - MESA_EDGE.cliff)).toBeLessThan(1);
    let steepest = 0;
    for (let far = 0; far < 56; far += 1) steepest = Math.max(steepest, at(far) - at(far + 6));
    expect(steepest).toBeGreaterThan(drop * 0.6);
  });
});
