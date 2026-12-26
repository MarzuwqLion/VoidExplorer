import { applyPose, buildHumanoid, type Pose } from './humanoid';
import { carry, huddle, sight } from '../../player/anim';
import { CARRY } from '../../data/gait';
import { Gait } from './gait';
import { buildWeapon, type GunId } from './weapons';
import { GunHold } from './hold';
import { LOOKS } from '../../data/characters';
import { FIGURE } from '../../data/figures';
import { damp, ease, fader } from './creature';
import type { EnemyVisual, EnemyVisualState } from './enemyModels';

type V3 = [number, number, number];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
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
  const gait = new Gait((LOOKS[type].height ?? FIGURE.height) / FIGURE.height, LOOKS[type].build, seed);
  let tw = 0, aim = 0, t = 0;
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    tw = damp(tw, s.state === 'telegraph' ? 1 : 0, 10, dt);
    const crouch = Math.max(s.crouch, type === 'marksman' ? tw * 0.45 : 0);
    const breathe = Math.sin(t * 1.7 + seed) * 0.025 * (1 - tw);
    const dying = s.state === 'dead' ? ease(s.deadT / 0.6) : 0, step = dying ? gait.out : gait.update(dt, h.root.position, h.root.rotation.y, { armed: 1, aim, crouch }, s.ground);
    const p = carry(step) as Pose & Record<'torso' | 'chest' | 'neck', V3>;
    let rec = 0;
    if (s.state === 'attack') {
      if (type === 'rifleman') rec = Math.max(0, 1 - ((s.stateT * 8) % 1) * 4);
      else if (rusher) rec = Math.max(0, 1 - ((s.stateT * 1.5) % 1) * 3) * 1.6;
      else rec = Math.max(0, 1 - s.stateT * 4) * 1.5;
    }
    const shout = rusher ? tw : 0;
    const busy = s.state === 'attack' || s.state === 'telegraph' || s.state === 'cover' || s.state === 'recover';
    aim = damp(aim, busy ? 1 : 0, 9, dt);
    const low = huddle(crouch, step, aim);
    p.torso[0] += breathe - low * 0.6;
    p.chest[0] += rec * 0.06 + s.flinch * 0.35 + shout * 0.15 - low * 0.4;
    p.neck[0] += s.flinch * 0.2 + shout * 0.55 + low * 0.75;
    sight(p, step, aim, s.aimPitch);
    p.upperArmL = [0.6, 0, -0.2 - shout * 0.5];
    p.lowerArmL = [0.8 + shout * 0.6, 0, 0];
    if (s.state === 'stagger' || s.state === 'stunned') {
      const w = s.state === 'stagger' ? 1 : 0.6;
      const sw = Math.sin(t * (s.state === 'stagger' ? 6 : 2.5));
      p.pitch = 0.1 * w;
      p.pivot = 0;
      p.roll = sw * 0.12 * w;
      p.torso[0] += 0.25 * w;
      p.torso[1] += sw * 0.3 * w;
      p.upperArmL = [0.5 + Math.sin(t * 7) * 0.4 * w, 0, -0.9 * w];
      p.lowerArmL = [0.4, 0, 0];
      if (s.state === 'stunned') p.neck = [-0.4, 0, 0];
    }
    if (s.state === 'dead') {
      const f = dying;
      p.feet = { at: step.feet, k: 1 - f };
      p.pitch = (p.pitch ?? 0) * (1 - f) + 1.45 * f;
      p.pivot = 0;
      p.lift = (p.lift ?? 0) * (1 - f) + 0.12 * f;
      p.roll = 0.2 * f;
      p.upperArmL = mix3(p.upperArmL, [0.3, 0, -0.9], f);
      p.upperLegL = [0.2 * f, 0, -0.1 * f];
      p.upperLegR = [0.5 * f, 0, 0.1 * f];
      p.lowerLegR = [-0.6 * f, 0, 0];
    }
    applyPose(h, p);
    const dazed = s.state === 'stagger' || s.state === 'stunned' ? 1 : 0, dead = s.state === 'dead' ? ease(s.deadT / 0.5) : 0;
    hold.update(dt, gun, gunId, { aim: s.state === 'dead' ? 0 : aim, pitch: s.aimPitch * CARRY.sight[2] * aim, level: low * CARRY.level, recoil: rec, brandish: shout, lowered: Math.max(dazed, dead), sprint: rusher && !busy ? Math.min(1, s.speed / 5) : 0, free: Math.max(shout, dazed, dead) });
    h.pulse.value = LAMP.idle + s.glow * LAMP.warn;
  }
  return { root: h.root, update, setOpacity: fader(h.root), setFar: h.setFar, muzzle: (out) => tip.getWorldPosition(out) };
}

