import * as THREE from 'three';
import { buildHumanoid, applyPose, type Humanoid } from '../world/models/humanoid';
import { Speech } from '../world/speech';
import { animateFace } from '../world/models/figureMaterial';
import { buildWeapon } from '../world/models/weapons';
import { dissolve, ripple } from '../world/figureLight';
import { SHIELD_LOOK } from '../data/fx';
import { Gait, type GroundAt } from '../world/models/gait';
import { GunHold, type HoldState } from '../world/models/hold';
import { clearance } from '../world/models/pose';
import type { Landed } from '../world/models/limp';
import type { Solid } from '../world/models/ragdoll';
import { commanderPose, huddle, type CommanderAnim } from './anim';
import { LOOKS } from '../data/characters';
import type { PlayerController, PlayerState } from './controller';
import { leap, rolling, strikeAt } from './moves';
import { Tumble } from './tumble';
import type { WeaponId } from '../data/names';
import { FIGURE, STOW } from '../data/figures';
import { CARRY, GAIT } from '../data/gait';
import { ROLL, SLIP } from '../data/moves';
import { CAMERA_FADE, FEEL, MELEE, SIM } from '../data/tuning';

export interface WeaponPose {
  current: WeaponId;
  reload: number;
  swap: number;
  recoil: number;
  harvest: number;
  hit: number;
  aimPitch: number;
}

const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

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
  private seen = 1;
  private turn = 0;
  private hold: GunHold;
  /** The way they face, and how far the body still is from it after a sudden change (rad). */
  private yaw = 0;
  private slip = 0;
  /** Off their feet. */
  readonly tumble: Tumble;
  /** Where and how hard the body met the ground in the last update, thrown down or going over in a roll. */
  landed: Landed | null = null;
  private rolled = 0;
  solid: Solid | undefined;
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
    this.tumble = new Tumble(this.rig);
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
      g.scale.setScalar(1);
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
    const pos = new THREE.Vector3().lerpVectors(p.prev, p.pos, alpha), moved = pos.distanceTo(this.root.position);
    this.root.position.copy(pos);
    const df = wrap(p.facing - p.prevFacing), yaw = p.prevFacing + df * alpha, jump = wrap(yaw - this.yaw);
    // Taking aim or diving aside changes the way they face at once. The body comes round after it.
    this.slip = moved > GAIT.jump ? 0 : (this.slip - (Math.abs(jump) > SLIP.snap ? jump : 0)) * Math.exp(-dt * SLIP.rate);
    this.yaw = yaw;
    this.root.rotation.y = yaw + this.slip;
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
    this.gait.landed.length = 0;
    this.landed = null;
    const down = this.tumble.fall(dt, p, this.solid, this.held && this.weapons[this.held]);
    if (down) this.gait.lose();
    else this.carry(dt, Math.max(0, p.stateT - (1 - alpha) / SIM.hz), p, w);
    if (down && p.state !== 'dead') this.grasp(dt, { aim: 0, tuck: this.tumble.hug, prone: this.tumble.prone, floor: this.ground });
    this.landed ??= this.tumble.landed;
    animateFace(this.rig.face, this.t, 0.5, this.speech.update(dt), LOOKS.kade.mood);
    if (this.shieldT > 0) {
      this.shieldT = Math.max(0, this.shieldT - dt);
      this.materials((m) => ripple(m, this.shieldAt, this.shieldT / SHIELD_LOOK.time));
    }
    // Dissolve when the camera is pushed up against the commander, before it can see inside the helmet.
    const [gone, whole] = CAMERA_FADE, seen = Math.min(1, Math.max(0, (headDist - gone) / (whole - gone)));
    if (seen !== this.seen) {
      this.seen = seen;
      this.materials((m) => dissolve(m, seen));
    }
  }
  /** On their feet, or on the way there. t: seconds in the controller's state. */
  private carry(dt: number, t: number, p: PlayerController, w: WeaponPose | null): void {
    const share = (state: PlayerState, time: number): number => (p.state === state ? Math.min(1, t / time) : 0);
    const roll = share('roll', FEEL.rollTime), over = rolling(roll), melee = share('melee', MELEE.time);
    if (roll > 0.5) this.crouch = Math.max(this.crouch, ROLL.low);
    const crouch = Math.max(this.crouch, this.tumble.rise(p, t));
    if (this.tumble.rearm()) this.stow(this.held);
    const step = this.gait.update(dt, this.root.position, this.root.rotation.y, { armed: this.armed ? 1 : 0, aim: this.aim, crouch, air: this.airT > GAIT.airborne }, this.ground);
    // No steps while the body goes over.
    if (over > 0.5) this.gait.landed.length = 0;
    if (this.rolled < ROLL.touch && roll >= ROLL.touch) this.landed = { at: this.root.position.clone(), speed: ROLL.dust[1] };
    this.rolled = roll;
    const a: CommanderAnim = {
      t: this.t,
      step,
      armed: this.armed,
      crouch,
      aim: this.aim,
      aimPitch: w?.aimPitch ?? 0,
      sprint: this.sprint * (1 - over),
      roll,
      reload: w?.reload ?? 0,
      swap: w?.swap ?? 0,
      melee,
      hit: w?.hit ?? 0,
      harvest: w?.harvest ?? 0,
      recoil: w?.recoil ?? 0,
      heavy: false,
      turn: this.turn,
    };
    applyPose(this.rig, commanderPose(a));
    if (over > 0) {
      const low = clearance(this.rig, this.ground);
      this.rig.body.position.y += Math.max(-low, (leap(roll) - low) * over);
    }
    this.tumble.gather(this.ground);
    const { back, hit } = strikeAt(melee);
    this.grasp(dt, {
      aim: Math.max(this.aim, melee > 0 ? 0.4 : 0),
      level: huddle(crouch, step, a.aim) * CARRY.level * (1 - over),
      pitch: a.aimPitch * (Math.PI / 180) * CARRY.sight[2] * this.aim,
      sprint: a.sprint,
      lowered: Math.sin(a.swap * Math.PI),
      recoil: a.recoil,
      free: Math.max(Math.sin(a.reload * Math.PI), Math.min(1, a.harvest * 4)),
      tilt: Math.sin(a.reload * Math.PI),
      tuck: Math.max(over, this.tumble.hug),
      prone: this.tumble.prone,
      floor: over > 0 || this.tumble.hug > 0 ? this.ground : undefined,
      wound: melee > 0 ? back : 0,
      struck: hit,
    });
  }
  /** Both hands on the weapon in hand, if there is one. */
  private grasp(dt: number, s: HoldState): void {
    if (this.held) this.hold.update(dt, this.weapons[this.held], this.held, s);
  }
  private materials(f: (m: THREE.Material) => void): void {
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) f(m);
    });
  }
}
