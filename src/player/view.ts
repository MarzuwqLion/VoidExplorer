import * as THREE from 'three';
import { buildHumanoid, applyPose, type Humanoid } from '../world/models/humanoid';
import { Speech } from '../world/speech';
import { animateFace } from '../world/models/figureMaterial';
import { buildWeapon } from '../world/models/weapons';
import { dissolve, ripple } from '../world/figureLight';
import { SHIELD_LOOK } from '../data/fx';
import { Gait, type GroundAt } from '../world/models/gait';
import { GunHold } from '../world/models/hold';
import { commanderPose, huddle, type CommanderAnim } from './anim';
import { LOOKS } from '../data/characters';
import type { PlayerController } from './controller';
import type { WeaponId } from '../data/names';
import { FIGURE, STOW } from '../data/figures';
import { CARRY, GAIT } from '../data/gait';
import { CAMERA_FADE, FEEL, SURVIVAL, MELEE, SIM } from '../data/tuning';

export interface WeaponPose {
  current: WeaponId;
  reload: number;
  swap: number;
  recoil: number;
  harvest: number;
  hit: number;
  aimPitch: number;
}

/** Visual commander: rig, held and stowed weapons, animation. */
export class CommanderView {
  readonly rig: Humanoid;
  readonly weapons: Record<WeaponId, THREE.Group>;
  readonly root: THREE.Group;
  readonly speech = new Speech();
  private t = 0;
  private aim = 0;
  private sprint = 0;
  private crouch = 0;
  private solid = 1;
  private turn = 0;
  private hold: GunHold;
  /** Feet: what they stand on and when they land. */
  readonly gait = new Gait((LOOKS.kade.height ?? FIGURE.height) / FIGURE.height, LOOKS.kade.build);
  ground: GroundAt | undefined;
  private airT = 0;
  private shieldT = 0;
  private shieldAt = new THREE.Vector3();

  constructor(
    private armed: boolean,
    helmet: boolean,
  ) {
    this.rig = buildHumanoid({ ...LOOKS.kade, helmet });
    this.root = this.rig.root;
    this.hold = new GunHold(this.rig);
    this.weapons = { pistol: buildWeapon('pistol'), smg: buildWeapon('smg'), rifle: buildWeapon('rifle') };
    this.stow(armed ? 'rifle' : null);
  }

  /** Put the held weapon in the gun mount and the rest on back and thigh. */
  stow(held: WeaponId | null): void {
    const w = this.weapons;
    for (const id of ['pistol', 'smg', 'rifle'] as const) {
      const g = w[id];
      (id === held ? this.rig.gunMount : id === 'pistol' ? this.rig.thighMount : this.rig.backMount).add(g);
      g.position.set(...(id === held ? ([0, 0, 0] as const) : STOW[id].at));
      g.rotation.set(...(id === held ? ([0, 0, 0] as const) : STOW[id].rot));
      g.visible = this.armed || id === 'pistol';
    }
  }
  private held: WeaponId | null = null;

  /** A shot stopped by the shield: ripples run over the armour from where it landed. */
  shieldHit(at: THREE.Vector3): void {
    this.shieldT = SHIELD_LOOK.time;
    this.shieldAt.copy(at);
  }

  muzzleWorld(out = new THREE.Vector3()): THREE.Vector3 {
    const w = this.held ? this.weapons[this.held] : null;
    const m = w?.getObjectByName('muzzle');
    if (m) return m.getWorldPosition(out);
    return this.rig.gunMount.getWorldPosition(out);
  }

  update(dt: number, alpha: number, p: PlayerController, w: WeaponPose | null, headDist: number): void {
    this.t += dt;
    const pos = new THREE.Vector3().lerpVectors(p.prev, p.pos, alpha);
    this.root.position.copy(pos);
    let df = p.facing - p.prevFacing;
    while (df > Math.PI) df -= Math.PI * 2;
    while (df < -Math.PI) df += Math.PI * 2;
    this.root.rotation.y = p.prevFacing + df * alpha;
    this.turn += (df * SIM.hz - this.turn) * Math.min(1, dt * 8);
    const k = Math.min(1, dt * 12);
    this.aim += ((p.aiming ? 1 : 0) - this.aim) * k;
    this.sprint += ((p.sprinting ? 1 : 0) - this.sprint) * k;
    const crouchTarget = p.crouched ? 1 - p.popUp : 0;
    this.crouch += (crouchTarget - this.crouch) * Math.min(1, dt * 14);
    if (w && this.armed && w.current !== this.held) {
      this.held = w.current;
      this.stow(w.current);
    } else if (!this.armed && this.held) {
      this.held = null;
      this.stow(null);
    }
    this.airT = p.grounded ? 0 : this.airT + dt;
    const a: CommanderAnim = {
      t: this.t,
      step: p.state === 'move' || p.state === 'melee' ? this.gait.update(dt, pos, this.root.rotation.y, { armed: this.armed ? 1 : 0, aim: this.aim, crouch: this.crouch, air: this.airT > GAIT.airborne }, this.ground) : this.gait.out,
      armed: this.armed,
      crouch: this.crouch,
      aim: this.aim,
      aimPitch: w?.aimPitch ?? 0,
      sprint: this.sprint,
      roll: p.state === 'roll' ? Math.min(1, p.stateT / FEEL.rollTime) : 0,
      reload: w?.reload ?? 0,
      swap: w?.swap ?? 0,
      melee: p.state === 'melee' ? Math.min(1, p.stateT / MELEE.time) : 0,
      hit: w?.hit ?? 0,
      knock: p.state === 'knockdown' ? Math.min(1, p.stateT / 0.25) : p.state === 'getup' ? 1 - p.stateT / SURVIVAL.getupTime : 0,
      dead: p.state === 'dead' ? Math.min(1, p.stateT / 0.6) : 0,
      harvest: w?.harvest ?? 0,
      recoil: w?.recoil ?? 0,
      heavy: false,
      turn: this.turn,
    };
    applyPose(this.rig, commanderPose(a));
    if (this.held && a.roll === 0 && a.knock === 0 && a.dead === 0)
      this.hold.update(dt, this.weapons[this.held], this.held, {
        aim: Math.max(this.aim, a.melee > 0 ? 0.4 : 0),
        level: huddle(a.crouch, a.step, a.aim) * CARRY.level,
        pitch: a.aimPitch * (Math.PI / 180) * CARRY.sight[2] * this.aim,
        sprint: this.sprint,
        lowered: Math.sin(a.swap * Math.PI),
        recoil: a.recoil,
        free: Math.max(Math.sin(a.reload * Math.PI), Math.min(1, a.harvest * 4)),
        tilt: Math.sin(a.reload * Math.PI),
      });
    animateFace(this.rig.face, this.t, 0.5, this.speech.update(dt), LOOKS.kade.mood);
    if (this.shieldT > 0) {
      this.shieldT = Math.max(0, this.shieldT - dt);
      this.materials((m) => ripple(m, this.shieldAt, this.shieldT / SHIELD_LOOK.time));
    }
    // Dissolve when the camera is pushed up against the commander, before it can see inside the helmet.
    const [gone, whole] = CAMERA_FADE, solid = Math.min(1, Math.max(0, (headDist - gone) / (whole - gone)));
    if (solid !== this.solid) {
      this.solid = solid;
      this.materials((m) => dissolve(m, solid));
    }
  }
  private materials(f: (m: THREE.Material) => void): void {
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) f(m);
    });
  }
}
