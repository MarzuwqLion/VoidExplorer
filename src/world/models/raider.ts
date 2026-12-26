import * as THREE from 'three';
import { applyPose, buildHumanoid, type Pose } from './humanoid';
import { carry, huddle, sight } from '../../player/anim';
import { CARRY } from '../../data/gait';
import { Gait } from './gait';
import { buildWeapon, type GunId } from './weapons';
import { GunHold } from './hold';
import { Limp } from './limp';
import { LOOKS } from '../../data/characters';
import { FALL } from '../../data/fall';
import { FIGURE } from '../../data/figures';
import { damp, fader } from './creature';
import type { EnemyVisual, EnemyVisualState } from './enemyModels';

type V3 = [number, number, number];
type RaiderType = 'rifleman' | 'rusher' | 'marksman';
const GUNS: Record<RaiderType, GunId> = { rifleman: 'raiderRifle', rusher: 'scatter', marksman: 'longGun' };
/** Mask lamp brightness: idle, added at full telegraph, and how fast it dies with its owner (1/s). */
const LAMP = { idle: 0.45, warn: 2.6, out: 3 };

/** How far a hit tips the shoulders back and sideways and turns them (rad). */
const FLINCH = [0.38, 0.3, 0.35];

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
  const vel = new THREE.Vector3(), last = new THREE.Vector3(Infinity, 0, 0);
  let tw = 0, aim = 0, t = 0, limp: Limp | null = null;
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    if (s.state === 'dead') {
      // From here on their own weight has them, and the lamp goes out.
      limp ??= new Limp(h, vel, s.blow ?? null, s.solid, (seed * 7.7) % 1, gun);
      limp.update(dt);
      h.pulse.value = damp(h.pulse.value, 0, LAMP.out, dt);
      return;
    }
    if (dt > 1e-5) vel.subVectors(h.root.position, last).divideScalar(dt).clampLength(0, FALL.fastest);
    last.copy(h.root.position);
    tw = damp(tw, s.state === 'telegraph' ? 1 : 0, 10, dt);
    const crouch = Math.max(s.crouch, type === 'marksman' ? tw * 0.45 : 0);
    const breathe = Math.sin(t * 1.7 + seed) * 0.025 * (1 - tw);
    const step = gait.update(dt, h.root.position, h.root.rotation.y, { armed: 1, aim, crouch }, s.ground);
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
    p.chest[0] += rec * 0.06 + shout * 0.15 - low * 0.4;
    // A hit knocks the shoulders away from where it came from.
    if (s.flinch > 0) {
      const from = s.hitFrom ? Math.atan2(h.root.position.x - s.hitFrom.x, h.root.position.z - s.hitFrom.z) - h.root.rotation.y : 0, [back, tip, twist] = FLINCH, across = Math.sin(from);
      p.chest[0] += s.flinch * back * Math.cos(from);
      p.chest[1] -= s.flinch * twist * (Math.abs(across) > 0.3 ? across : seed % 2 < 1 ? 0.6 : -0.6);
      p.chest[2] -= s.flinch * tip * across;
    }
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
    applyPose(h, p);
    const dazed = s.state === 'stagger' || s.state === 'stunned' ? 1 : 0;
    hold.update(dt, gun, gunId, { aim, pitch: s.aimPitch * CARRY.sight[2] * aim, level: low * CARRY.level, recoil: rec, brandish: shout, lowered: dazed, sprint: rusher && !busy ? Math.min(1, s.speed / 5) : 0, free: Math.max(shout, dazed) });
    h.pulse.value = LAMP.idle + s.glow * LAMP.warn;
  }
  return { root: h.root, update, setOpacity: fader(h.root), setFar: h.setFar, muzzle: (out) => tip.getWorldPosition(out), landed: () => limp?.landed ?? null };
}

