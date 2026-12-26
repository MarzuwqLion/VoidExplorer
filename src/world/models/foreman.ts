import * as THREE from 'three';
import { LOOKS } from '../../data/characters';
import { buildBeast } from './beasts/beast';
import { FOREMAN_BONES, FOREMAN_RIG, sculptForeman } from './beasts/foremanShape';
import { THUDS, TOPPLE } from '../../data/fall';
import { damp, ease, fader } from './creature';
import { Skid } from './skid';
import { applyPose, buildHumanoid } from './humanoid';
import type { EnemyVisual, EnemyVisualState } from './enemyModels';

const TAU = Math.PI * 2;

/** Industrial exo-rig boss, 2.8 m: a raider strapped into an open cage, rotary cannon (right), loader claw (left), shoulder heat sinks. */
export function buildForeman(): EnemyVisual {
  const rig = buildBeast('foreman', FOREMAN_BONES, () => undefined, sculptForeman, { y: 1.5, r: 2.2 });
  const { root, bones: b, pulse } = rig;
  const pilot = buildHumanoid(LOOKS.rusher), tip = new THREE.Object3D();
  pilot.root.position.set(FOREMAN_RIG.seat[0], FOREMAN_RIG.seat[1] - 0.9, FOREMAN_RIG.seat[2]);
  b.torso.add(pilot.root);
  tip.position.z = -1.4;
  b.elR.add(tip);
  let t = 0;
  let tw = 0;
  let spin = 0;
  const c = { lean: 0, roll: 0, drop: 0, look: 0 };
  type K = keyof typeof c;
  const skid = new Skid(root, THUDS.foreman, 1), R = FOREMAN_RIG, ahead = new THREE.Vector3(), from = new THREE.Vector3();
  /** Room in front to fall into. */
  let room = true;
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    if (s.state !== 'dead') {
      skid.watch(dt);
      ahead.set(0, 0, -TOPPLE.room).applyAxisAngle(root.up, root.rotation.y).add(from.copy(root.position).setY(root.position.y + 1.2));
      if (s.stateT < dt * 2) room = true;
    } else {
      if (s.deadT <= dt) room = !s.solid?.wall?.(from, ahead);
      skid.go(dt, s);
    }
    tw = damp(tw, s.state === 'telegraph' ? 1 : 0, s.state === 'attack' ? 18 : 5, dt);
    const spinT = s.state === 'telegraph' ? Math.min(28, 4 + s.stateT * 22) : s.state === 'attack' ? 32 : 0;
    spin = damp(spin, spinT, 3, dt);
    b.barrels.rotation.z += spin * dt;
    const ph = (s.dist / 1.8) * TAU;
    const amp = Math.min(1, s.speed / 2) * 0.42;
    const w = amp / 0.42;
    const g = { lean: 0, roll: 0, drop: 0, look: s.aimPitch * 0.5 };
    if (s.state === 'recover') g.lean = -0.1;
    else if (s.state === 'stagger') Object.assign(g, { lean: 0.08, roll: Math.sin(t * 4) * 0.12 });
    else if (s.state === 'stunned') Object.assign(g, { lean: -0.28, drop: 0.5, roll: Math.sin(t * 1.8) * 0.08, look: -0.5 });
    for (const k of Object.keys(c) as K[]) c[k] = damp(c[k], g[k], 6, dt);
    // Dead, it drops to its knees, and after a moment goes over onto its face.
    const D = TOPPLE, td = s.state === 'dead' ? s.deadT : 0, part = ([a, b]: readonly [number, number]): number => Math.min(1, Math.max(0, (td - a) / (b - a)));
    const f = part(D.knees) ** 1.7, live = 1 - ease(td / D.knees[1]), jolt = (at: number): number => (td > at ? Math.exp(-(td - at) * 9) * Math.sin(Math.min(1, (td - at) / D.jolt) * Math.PI) : 0);
    const f2 = ease((td - D.over[0]) / (D.over[1] - D.over[0])), over = room ? D.to * part(D.over) ** D.haste - jolt(D.over[1]) * D.bounce : 0, slump = room ? 0 : f2;
    const jit = Math.sin(t * 70) * 0.015 * (s.state === 'attack' ? spin / 32 : 0), idle = Math.sin(t * 2.3) * 0.006 * live;
    (['L', 'R'] as const).forEach((side, i) => {
      const off = i === 0 ? 0 : Math.PI;
      let hip = Math.sin(ph + off) * amp;
      let knee = -Math.max(0, -Math.cos(ph + off)) * amp * 1.6 - 0.06;
      if (i === 0) {
        hip += tw * 1.1;
        knee -= tw * 1.4;
      }
      hip *= live;
      knee = knee * live - D.shin * f + over;
      b['hip' + side].rotation.x = hip;
      b['knee' + side].rotation.x = knee;
      b['ankle' + side].rotation.x = -(hip + knee) * live + D.foot * f;
    });
    // Its toes stay where they are as the knees come down in front of them, and it goes over about its knees.
    const lever = R.hip - 0.05 - R.thigh, high = lever + (D.knee - lever) * f;
    b.body.rotation.x = -over;
    b.body.position.set(0, high - lever * Math.cos(over) - Math.abs(Math.sin(ph)) * 0.07 * w * live, lever * Math.sin(over) - (room ? R.shin * Math.sin(D.shin * f) : 0)).add(skid.off);
    b.pelvis.rotation.set(0, Math.sin(ph) * 0.08 * w * live, 0);
    const roll = Math.sin(ph) * 0.05 * w - tw * 0.08 + c.roll;
    b.torso.rotation.set((c.lean + s.flinch * 0.12 + idle) * live - D.slump * slump - (f * (1 - f2) + jolt(D.knees[1])) * D.nod + jit, -Math.sin(ph) * 0.08 * w * live, roll * live + D.tip * f2);
    // The arms hang, then fly up as it goes down: the claw ahead, the cannon along its side.
    const thrown = room ? f2 : 0, hang = -f * 0.4 * (1 - thrown);
    b.shR.rotation.x = s.aimPitch * live - c.drop + hang + D.cannon[0] * thrown;
    b.elR.rotation.x = D.cannon[1] * thrown;
    b.shL.rotation.x = 0.1 + Math.sin(t * 0.8) * 0.03 + Math.sin(ph) * 0.14 * w - c.drop + hang + D.claw[0] * thrown;
    b.elL.rotation.x = Math.sin(t * 0.8 + 1) * 0.04 * live + D.claw[1] * thrown;
    b.elR.position.z = jit * 2;
    const open = f > 0 ? 0.4 : 0.14 + 0.1 * Math.sin(t * 1.3) + tw * 0.3;
    b.pinU.rotation.x = open;
    b.pinD.rotation.x = -open;
    b.claw.rotation.z = Math.sin(t * 0.5) * 0.25 * live;
    b.lidL.rotation.z = s.weakOpen * 1.9;
    b.lidR.rotation.z = -s.weakOpen * 1.9;
    pulse.set((0.35 + s.glow * 1.3 + Math.max(0, Math.sin(t * 4)) * 0.25) * live, s.weakOpen * (0.9 + 0.15 * Math.sin(t * 9)));
    // The pilot works the sticks, braces against the recoil and slumps when the rig dies.
    const pull = Math.sin(t * 2.1) * 0.06 + c.drop * 0.3;
    applyPose(pilot, {
      torso: [-0.05 + c.lean * 0.5 - f2 * 0.5, 0, 0], chest: [0.05 + jit * 2 - f2 * 0.35, 0, 0], neck: [c.look - f2 * 0.6, Math.sin(t * 0.9) * 0.12 * live, 0],
      upperArmL: [0.75 + pull - f2 * 0.4, 0, -0.32], lowerArmL: [0.95 - f2 * 0.6, 0, 0.3], upperArmR: [0.75 - pull - f2 * 0.4, 0, 0.32], lowerArmR: [0.95 - f2 * 0.6, 0, -0.3],
      upperLegL: [1.35, 0, -0.12], upperLegR: [1.35, 0, 0.12], lowerLegL: [-1.45, 0, 0], lowerLegR: [-1.45, 0, 0],
    });
    pilot.pulse.value = 0.5 + s.glow * 2;
  }
  const setFar = (far: boolean): void => {
    rig.setFar(far);
    pilot.setFar(far);
  };
  return { root, update, setOpacity: fader(root), setFar, muzzle: (out) => tip.getWorldPosition(out), landed: () => skid.landed };
}
