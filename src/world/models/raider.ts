import { applyPose, buildHumanoid, type Pose } from './humanoid';
import { legs } from '../../player/anim';
import { buildWeapon, type GunId } from './weapons';
import { GunHold } from './hold';
import { LOOKS } from '../../data/characters';
import { damp, ease, fader } from './creature';
import type { EnemyVisual, EnemyVisualState } from './enemyModels';

type V3 = [number, number, number];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const TAU = Math.PI * 2;
type RaiderType = 'rifleman' | 'rusher' | 'marksman';
const GUNS: Record<RaiderType, GunId> = { rifleman: 'raiderRifle', rusher: 'scatter', marksman: 'longGun' };
/** Mask lamp brightness: idle, and added at full telegraph. */
const LAMP = { idle: 0.45, warn: 2.6 };

/** Human raiders: one skinned body, a scrap weapon held in both hands, and a mask lamp that flares before a shot. */
export function buildRaider(type: RaiderType): EnemyVisual {
  const h = buildHumanoid(LOOKS[type]);
  const rusher = type === 'rusher', gunId = GUNS[type];
  const gun = buildWeapon(gunId);
  h.gunMount.add(gun);
  const tip = gun.getObjectByName('muzzle')!;
  const hold = new GunHold(h);
  const seed = Math.random() * 10;
  let tw = 0, aim = 0, t = 0;
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    tw = damp(tw, s.state === 'telegraph' ? 1 : 0, 10, dt);
    const crouch = Math.max(s.crouch, type === 'marksman' ? tw * 0.45 : 0);
    const phase = (s.dist / (s.speed > 3 ? 1.9 : 1.3)) * TAU;
    const amp = Math.min(0.9, s.speed * 0.14) * (1 - crouch * 0.45);
    const breathe = Math.sin(t * 1.7 + seed) * 0.025 * (1 - tw);
    const p: Pose = { ...legs(phase, amp, crouch), lift: -0.4 * crouch + Math.abs(Math.sin(phase)) * Math.min(0.05, s.speed * 0.008) };
    let rec = 0;
    if (s.state === 'attack') {
      if (type === 'rifleman') rec = Math.max(0, 1 - ((s.stateT * 8) % 1) * 4);
      else if (rusher) rec = Math.max(0, 1 - ((s.stateT * 1.5) % 1) * 3) * 1.6;
      else rec = Math.max(0, 1 - s.stateT * 4) * 1.5;
    }
    const shout = rusher ? tw : 0;
    const busy = s.state === 'attack' || s.state === 'telegraph' || s.state === 'cover' || s.state === 'recover';
    aim = damp(aim, busy ? 1 : 0, 9, dt);
    p.torso = [0.04 + breathe, 0, 0];
    p.chest = [s.aimPitch * 0.7 + rec * 0.06 + s.flinch * 0.35 + shout * 0.15, 0, 0];
    p.neck = [s.aimPitch * 0.3 + s.flinch * 0.2 + shout * 0.55, 0, 0];
    p.upperArmL = [0.6, 0, -0.2 - shout * 0.5];
    p.lowerArmL = [0.8 + shout * 0.6, 0, 0];
    if (type === 'marksman' && tw > 0.01) {
      p.upperLegR![0] -= 0.5 * tw;
      p.lowerLegR![0] -= 0.6 * tw;
    }
    if (s.state === 'stagger' || s.state === 'stunned') {
      const w = s.state === 'stagger' ? 1 : 0.6;
      const sw = Math.sin(t * (s.state === 'stagger' ? 6 : 2.5));
      p.pitch = 0.1 * w;
      p.pivot = 0;
      p.roll = sw * 0.12 * w;
      p.torso = [0.25 * w, sw * 0.3 * w, 0];
      p.upperArmL = [0.5 + Math.sin(t * 7) * 0.4 * w, 0, -0.9 * w];
      p.lowerArmL = [0.4, 0, 0];
      p.upperLegL![0] -= 0.35 * w;
      p.upperLegR![0] += 0.3 * w;
      if (s.state === 'stunned') p.neck = [-0.4, 0, 0];
    }
    if (s.state === 'dead') {
      const f = ease(s.deadT / 0.6);
      p.pitch = (p.pitch ?? 0) * (1 - f) + 1.45 * f;
      p.pivot = 0;
      p.lift = (p.lift ?? 0) * (1 - f) + 0.12 * f;
      p.roll = 0.2 * f;
      p.upperArmL = mix3(p.upperArmL, [0.3, 0, -0.9], f);
      p.upperLegL = mix3(p.upperLegL!, [0.2, 0, -0.1], f);
      p.upperLegR = mix3(p.upperLegR!, [0.5, 0, 0.1], f);
      p.lowerLegR = mix3(p.lowerLegR!, [-0.6, 0, 0], f);
    }
    applyPose(h, p);
    const dazed = s.state === 'stagger' || s.state === 'stunned' ? 1 : 0, dead = s.state === 'dead' ? ease(s.deadT / 0.5) : 0;
    hold.update(dt, gun, gunId, { aim: s.state === 'dead' ? 0 : aim, recoil: rec, brandish: shout, lowered: Math.max(dazed, dead), sprint: rusher && !busy ? Math.min(1, s.speed / 5) : 0, free: Math.max(shout, dazed, dead) });
    h.pulse.value = LAMP.idle + s.glow * LAMP.warn;
  }
  return { root: h.root, update, setOpacity: fader(h.root), setFar: h.setFar, muzzle: (out) => tip.getWorldPosition(out) };
}

