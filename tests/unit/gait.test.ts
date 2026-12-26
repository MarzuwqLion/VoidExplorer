import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { LEG } from '../../src/data/figures';
import { GAIT, PACES, RESTS, SOLE } from '../../src/data/gait';
import { SURF } from '../../src/data/surfaces';
import { PRINT, RUT } from '../../src/data/tracks';
import { commanderPose, idlePose, type CommanderAnim } from '../../src/player/anim';
import { buildRaider } from '../../src/world/models/raider';
import { paceAt, type Footing, type GroundAt } from '../../src/world/models/gait';
import { applyPose, buildHumanoid, type Humanoid } from '../../src/world/models/humanoid';
import { Footprints } from '../../src/world/tracks';
import { March, type Way } from './march';

const armed = { armed: 1 }, aiming = { armed: 1, aim: 1 };
const hill = (rise: number): GroundAt => (_x, z) => -z * rise;
const stairs: GroundAt = (_x, z) => Math.max(0, Math.floor(-z / 0.4)) * 0.17;
const WAYS: Record<string, [Way, GroundAt?]> = {
  walking: [{ ahead: 2 }], jogging: [{ ahead: 4.5, as: armed }], sprinting: [{ ahead: 7, as: armed }],
  'to the right': [{ right: 2.2, as: aiming }], 'to the left': [{ right: -2.2, as: aiming }], backward: [{ ahead: -2.2, as: aiming }], askew: [{ ahead: 1.5, right: 1.5, as: aiming }], 'jogging sideways': [{ right: -4.5, as: armed }], 'jogging backward': [{ ahead: -4.5, as: armed }],
  crouched: [{ ahead: 2.2, as: { armed: 1, crouch: 1 } }], 'in a curve': [{ ahead: 7, spin: 2, as: armed }], 'turning on the spot': [{ spin: 2.5, as: aiming }],
  uphill: [{ ahead: 2 }, hill(0.4)], downhill: [{ ahead: 2 }, hill(-0.4)], 'jogging uphill': [{ ahead: 4.5 }, hill(0.3)],
};
const names = Object.keys(WAYS);
const speedOf = (w: Way): number => Math.hypot(w.ahead ?? 0, w.right ?? 0);
/** From a hip to its ankle (m), as the solver will find it. */
const legs = (f: Footing): number[] => [0, 1].map((i) => {
  const m = i ? 1 : -1, a = f.feet[i];
  return Math.hypot(a.x - f.x - m * LEG.hip * Math.cos(f.yaw), a.y - f.y - LEG.top + LEG.drop, a.z - f.z + m * LEG.hip * Math.sin(f.yaw));
});

describe('feet hold the ground', () => {
  it.each(names.flatMap((n) => [30, 60, 144].map((hz) => [n, hz] as const)))('%s at %i frames a second', (name, hz) => {
    const [w, ground] = WAYS[name], m = new March(ground, 1, 1, hz).go(1.5, w), high = (p: THREE.Vector3): number => p.y - (ground?.(p.x, p.z, 0) ?? 0);
    let hips = NaN, fast = 0, low = 0, still = 0, long = 0, carried = 0;
    const n = 3 * hz, was: ({ at: THREE.Vector3; ball: boolean } | null)[] = [null, null], held = [0, 0];
    m.go(3, w, (f) => {
      const on = [0, 1].map((i) => {
        const [heel, ball, tip] = m.sole(i);
        low = Math.min(low, high(heel), high(ball), high(tip));
        // A sole that touches the ground does so at the heel or at the ball, and that point stays where it is.
        const down = m.gait.standing(i), b = high(ball) < high(heel) - 1e-6 || high(ball) < 0.0015, at = b ? ball : heel, old = was[i];
        if (!down) was[i] = null;
        else {
          held[i]++;
          expect(high(at), `${name}: foot ${i} at ${m.t.toFixed(2)} s`).toBeLessThan(0.004);
          if (old && old.ball === b) still = Math.max(still, Math.hypot(at.x - old.at.x, at.z - old.at.z));
          was[i] = { at, ball: b };
        }
        return down;
      });
      if (on.some(Boolean)) carried++;
      legs(f).forEach((l, i) => (long = Math.max(long, on[i] ? l : 0)));
      const y = f.y + m.at.y;
      if (!Number.isNaN(hips)) fast = Math.max(fast, Math.abs(y - hips) * hz);
      hips = y;
    });
    expect(still).toBeLessThan(0.002);
    expect(low).toBeGreaterThan(-0.012);
    // The leg is long enough, give or take what one never sees.
    expect(long).toBeLessThan((LEG.thigh + LEG.shin) * 1.015);
    // Hips go up and down but never jump.
    expect(fast).toBeLessThan(ground ? 2.4 : 1.2);
    expect(Math.min(...held)).toBeGreaterThan(n * 0.2);
    // Walking there is always a foot on the ground. Running both leave it in between.
    if (speedOf(w) < 2.5) expect(carried).toBe(n);
    else expect(carried / n).toBeLessThan(0.85);
  });
  it('left and right take turns, at the pace the speed asks for', () => {
    for (const name of names) {
      const [w, ground] = WAYS[name], m = new March(ground).go(5, w), sides = m.landed.map((l) => l.side);
      for (let i = 1; i < sides.length; i++) expect(sides[i], name).toBe(-sides[i - 1]);
      const v = speedOf(w), plain = (2 * v * 5) / paceAt(v).stride;
      if (['walking', 'jogging', 'sprinting'].includes(name)) expect(Math.abs(sides.length - plain), name).toBeLessThan(2.5);
      expect(sides.length, name).toBeGreaterThan(v ? plain * 0.8 : 8);
    }
  });
  it('up and down stairs each foot stands on a step, and the body takes them smoothly', () => {
    for (const way of [2, -2]) {
      const m = new March(way > 0 ? stairs : (x, z, y) => 3.4 - stairs(x, z, y)!).go(0.6, { ahead: 2 });
      let y0 = NaN, fast = 0;
      m.go(3, { ahead: 2 }, (f) => {
        const y = f.y + m.at.y;
        if (!Number.isNaN(y0)) fast = Math.max(fast, Math.abs(y - y0) * 60);
        y0 = y;
        for (const i of [0, 1]) {
          if (!m.gait.standing(i)) continue;
          const [heel, ball] = m.sole(i), under = Math.max(m.ground!(heel.x, heel.z, 0)!, m.ground!(ball.x, ball.z, 0)!);
          expect(Math.abs(Math.min(heel.y, ball.y) - under)).toBeLessThan(0.01);
        }
      });
      // One step at once would be more than 10 m/s.
      expect(fast).toBeLessThan(4.5);
    }
  });
  it('whoever stops steps into a proper stance and then stands still', () => {
    for (const [as, rest] of [[{}, RESTS.easy], [armed, RESTS.ready], [aiming, RESTS.aim], [{ armed: 1, crouch: 1 }, RESTS.kneel]] as const) for (const ahead of [2, 4.5, 7, -2]) for (const when of [1, 1.13, 1.27, 1.4]) {
      const m = new March().go(when, { ahead, as }).go(1.6, { as }), n = m.landed.length, f = m.go(1, { as }).gait.out;
      expect(m.landed.length).toBe(n);
      rest.forEach(([out, forward, turn], i) => {
        const side = i ? 1 : -1, off = Math.hypot(f.feet[i].x - side * out, f.feet[i].z + forward);
        // A heel that is raised takes its ankle forward with it.
        expect(off, `${i} after ${ahead} m/s`).toBeLessThan(GAIT.near[0] + (rest === RESTS.kneel ? 0.1 : 0.01));
        expect(Math.abs(f.feet[i].yaw + side * turn)).toBeLessThan(GAIT.near[1] + 0.02);
      });
    }
  });
  it('turning on the spot takes steps, and the feet never get left behind', () => {
    const m = new March().go(0.5, { as: aiming });
    expect(m.landed.length).toBe(0);
    let twist = 0;
    m.go(2, { spin: 2.5, as: aiming }, (f) => f.feet.forEach((a, i) => (twist = Math.max(twist, Math.abs(a.yaw + (i ? 1 : -1) * RESTS.aim[i][2])))));
    expect(m.landed.length).toBeGreaterThanOrEqual(5);
    expect(twist).toBeLessThan(1.15);
    // A small turn takes none: the hips go halfway along with the shoulders.
    const s = new March().go(0.5).go(0.2, { spin: 2 }).go(1);
    expect(s.landed.length).toBe(0);
    expect(s.gait.out.yaw).toBeLessThan(-0.1);
  });
  it('hips turn toward the way of travel, and one walks backward rather than twist', () => {
    const yaw = (w: Way): number => new March().go(2, w).gait.out.yaw;
    expect(yaw({ right: 3 })).toBeLessThan(-0.6);
    expect(yaw({ right: -3 })).toBeGreaterThan(0.6);
    for (const w of [{ ahead: 3 }, { ahead: -3 }]) expect(Math.abs(yaw(w))).toBeLessThan(0.25);
    // With a long gun up the left side stays in front.
    expect(yaw({ right: -3, as: aiming })).toBeLessThan(GAIT.hipsAim + 0.2);
  });
  it('the body leans into a start and back from a stop', () => {
    const m = new March().go(0.5), lean = (w: Way): number => {
      let most = 0;
      m.go(0.3, w, (f) => (most = Math.abs(f.lean) > Math.abs(most) ? f.lean : most));
      return most;
    };
    expect(lean({ ahead: 5 })).toBeGreaterThan(0.12);
    m.go(1.5, { ahead: 5 });
    expect(m.gait.out.lean).toBeGreaterThan(0.1);
    let back = 9;
    m.go(0.5, {}, (f) => (back = Math.min(back, f.lean)));
    expect(back).toBeLessThan(-0.05);
    const side = new March().go(0.5);
    side.go(0.15, { right: 5 });
    expect(side.gait.out.side).toBeGreaterThan(0.05);
  });
  it('feet hang in the air, and the knees give on landing', () => {
    const m = new March().go(0.5, { ahead: 3 });
    for (let i = 0; i < 30; i++) {
      m.at.y = 1 - (i / 30) ** 2;
      m.gait.update(1 / 60, m.at, 0, { air: true });
    }
    m.gait.out.feet.forEach((f) => expect(f.y - SOLE.ankle).toBeGreaterThan(0.05));
    m.at.y = 0;
    const before = m.gait.out.y;
    m.go(0.05);
    expect(m.gait.out.y).toBeLessThan(before - 0.05);
    m.go(1.5);
    expect(m.gait.out.y).toBeGreaterThan(-0.05);
    for (const i of [0, 1]) expect(m.gait.standing(i)).toBe(true);
  });
  it('a leap to another place starts afresh there instead of dragging the feet along', () => {
    const m = new March().go(1, { ahead: 4 });
    m.at.set(40, 0, -12);
    const f = m.step();
    expect(m.gait.landed.length).toBe(0);
    f.feet.forEach((a) => expect(Math.hypot(a.x, a.z)).toBeLessThan(0.2));
    expect(f.y).toBeGreaterThan(-0.06);
  });
  it('bigger people take longer steps, and paces run on smoothly from one to the next', () => {
    const steps = (scale: number): number => new March(undefined, scale).go(6, { ahead: 2 }).landed.length;
    expect(steps(1.12)).toBeLessThan(steps(0.9));
    for (let v = 0; v < 8; v += 0.05) for (const k of ['stride', 'ground', 'sink', 'lift'] as const) expect(Math.abs(paceAt(v + 0.05)[k] - paceAt(v)[k])).toBeLessThan(0.05);
    expect(paceAt(99)).toEqual(PACES[PACES.length - 1]);
  });
});

const still: Omit<CommanderAnim, 'step'> = { t: 0, armed: true, crouch: 0, aim: 0, aimPitch: 0, sprint: 0, roll: 0, reload: 0, swap: 0, melee: 0, hit: 0, knock: 0, dead: 0, harvest: 0, recoil: 0, heavy: false };
/** Lowest point of each boot of a posed figure (m). */
function boots(h: Humanoid): number[] {
  const g = h.mesh.geometry, bi = g.attributes.skinIndex, s = g.attributes.aSurf, v = new THREE.Vector3(), low = [9, 9];
  h.root.updateMatrixWorld(true);
  for (let i = 0; i < bi.count; i++) {
    const b = h.mesh.skeleton.bones[bi.getX(i)].name, side = /^(foot|toe)L/.test(b) ? 0 : /^(foot|toe)R/.test(b) ? 1 : -1;
    if (side < 0 || Math.round(s.getX(i)) === SURF.cloth) continue;
    low[side] = Math.min(low[side], h.mesh.getVertexPosition(i, v).applyMatrix4(h.mesh.matrixWorld).y);
  }
  return low;
}

describe('the figures themselves', () => {
  it.each(['kade', 'brandt', 'zhao', 'rusher'] as const)('%s stands and walks with the soles on the floor', (id) => {
    const look = LOOKS[id], k = (look.height ?? 1.8) / 1.8, h = buildHumanoid(look), m = new March(undefined, k, look.build);
    const pose = (as: Way['as']): void => {
      h.root.position.copy(m.at);
      h.root.rotation.y = m.yaw;
      applyPose(h, commanderPose({ ...still, t: m.t, step: m.gait.out, aim: as?.aim ?? 0, crouch: as?.crouch ?? 0 }));
    };
    for (const as of [{}, armed, aiming, { armed: 1, crouch: 1 }]) {
      m.go(1.5, { as });
      pose(as);
      boots(h).forEach((y) => expect(Math.abs(y), `${id} ${JSON.stringify(as)}`).toBeLessThan(0.01));
    }
    for (const ahead of [2, 4.5, 7]) {
      m.go(1, { ahead, as: armed });
      for (let i = 0; i < 12; i++) {
        m.go(0.05, { ahead, as: armed });
        pose(armed);
        const low = boots(h);
        expect(Math.min(...low), `${id} at ${ahead} m/s`).toBeGreaterThan(-0.015);
        for (const s of [0, 1]) if (m.gait.standing(s)) expect(low[s]).toBeLessThan(0.012);
      }
      m.go(1);
    }
  });
  it('ankles are where the feet ask for them', () => {
    const h = buildHumanoid({ ...LOOKS.kade, helmet: true }), m = new March().go(1, { ahead: 4.5, as: armed }), at = new THREE.Vector3();
    m.go(1, { ahead: 4.5, as: armed }, (f) => {
      applyPose(h, commanderPose({ ...still, step: f }));
      h.root.updateMatrixWorld(true);
      (['footL', 'footR'] as const).forEach((j, i) => {
        h.joints[j].getWorldPosition(at);
        expect(Math.hypot(at.x - f.feet[i].x, at.y - f.feet[i].y, at.z - f.feet[i].z)).toBeLessThan(0.012);
      });
    });
  });
  it('a knee that is down rests on the floor, whoever kneels', () => {
    for (const id of ['kade', 'rifleman', 'marksman'] as const) {
      const look = LOOKS[id], h = buildHumanoid(look), m = new March(undefined, (look.height ?? 1.8) / 1.8, look.build).go(1.5, { as: { armed: 1, crouch: 1 } }), v = new THREE.Vector3(), g = h.mesh.geometry, shin = h.mesh.skeleton.bones.findIndex((b) => b.name === 'lowerLegR');
      applyPose(h, commanderPose({ ...still, crouch: 1, step: m.gait.out }));
      h.root.updateMatrixWorld(true);
      let low = 9;
      for (let i = 0; i < g.attributes.position.count; i++) if (g.attributes.skinIndex.getX(i) === shin && g.attributes.skinWeight.getX(i) > 0.6) low = Math.min(low, h.mesh.getVertexPosition(i, v).applyMatrix4(h.mesh.matrixWorld).y);
      expect(low, id).toBeGreaterThan(-0.035);
      expect(low, id).toBeLessThan(0.03);
    }
  });
  it('crew stand on both feet with their weight on one leg, then the other', () => {
    const m = new March();
    const lean: number[] = [];
    m.go(16, {}, (f) => lean.push(idlePose(m.t, 1, 0, false, f).x!));
    expect(Math.max(...lean)).toBeGreaterThan(0.02);
    expect(Math.min(...lean)).toBeLessThan(-0.02);
    expect(m.landed.length).toBe(0);
  });
  it('raiders walk on the same feet', () => {
    const v = buildRaider('rifleman'), at = new THREE.Vector3();
    let x = 0;
    const foot: Record<string, number[]> = { footL: [], footR: [] };
    for (let i = 0; i < 240; i++) {
      x += 3 / 60;
      v.root.position.z = -x;
      v.update(1 / 60, { state: 'move', stateT: 1, speed: 3, dist: x, flinch: 0, glow: 0, crouch: 0, aimPitch: 0, weakOpen: 0, deadT: 0 });
      v.root.updateMatrixWorld(true);
      if (i > 60) for (const n of Object.keys(foot)) foot[n].push(v.root.getObjectByName(n)!.getWorldPosition(at).z);
    }
    for (const n of Object.keys(foot)) {
      // Standing on the ground for a good part of every stride, moving on fast in between.
      const d = foot[n].slice(1).map((z, i) => Math.abs(z - foot[n][i])), still = d.filter((s) => s < 0.004).length / d.length;
      expect(still, n).toBeGreaterThan(0.2);
      expect(Math.max(...d), n).toBeGreaterThan(0.08);
    }
  });
  it('prints lie where the boots came down', () => {
    const f = new Footprints(() => 0, () => 1, 40), m = new March(), mat = new THREE.Matrix4(), at = new THREE.Vector3(), under: THREE.Vector3[] = [];
    for (let i = 0; i < 240; i++) {
      m.step({ ahead: 3, spin: 0.4, as: armed });
      for (const l of m.gait.landed) {
        f.press(l);
        const [heel, , tip] = m.sole(l.side < 0 ? 0 : 1);
        under.push(heel.add(tip).multiplyScalar(0.5));
      }
    }
    expect(f.mesh.count).toBe(m.landed.length);
    expect(f.mesh.count).toBeGreaterThan(8);
    under.forEach((u, i) => {
      f.mesh.getMatrixAt(i, mat);
      at.setFromMatrixPosition(mat);
      expect(at.y).toBeCloseTo(RUT.lift);
      expect(Math.hypot(at.x - u.x, at.z - u.z)).toBeLessThan(0.02);
    });
    expect(PRINT.ahead).toBeCloseTo((SOLE.tip - SOLE.heel) / 2, 2);
  });
});
