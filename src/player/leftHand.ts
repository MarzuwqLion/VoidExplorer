import * as THREE from 'three';
import { DRAW, HEAL, LEFT, MAGAZINE, RELOAD, SPOTS } from '../data/hands';
import { HOLD } from '../data/figures';
import { SCAN_POSE, TOUCH } from '../data/scan';
import type { WeaponId } from '../data/names';
import { handAt, reach, type HandGoal } from '../world/models/hold';
import type { Humanoid } from '../world/models/humanoid';
import type { Magazine } from '../world/models/weapons';

const { clamp, smoothstep } = THREE.MathUtils;
const v3 = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const ONE = v3(1, 1, 1), euler = new THREE.Euler(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
/** The hand around a magazine in a weapon, thumb up: palm to the right, wrist behind and a little below. */
const ROUND = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(v3(1, 0, 0), v3(0, -0.259, 0.966), v3(0, -0.966, -0.259)));
/** From the wrist to the middle of the left palm. */
const PALM = v3(HOLD.palm[0], -HOLD.palm[1], 0);

/** What there is to do for the left hand while the right one has the weapon. */
export interface Work {
  weapon: WeaponId;
  gun: THREE.Object3D;
  /** Progress of a reload, 0 to 1. */
  reload: number;
  /** How far the weapon is on its way to or from its place on the body, 0 to 1. */
  away: number;
  /** Seconds since a medkit was used, below 0 if none is. */
  heal: number;
  /** Hugging the weapon in a roll or on the ground, 0 to 1: nothing else gets done. */
  hug: number;
  /** Held out to something in the world. */
  out: Reaching | null;
}
/** The hand held out to a point in the world, k (0 to 1) of the way, to scan it or to take or press it. */
export interface Reaching {
  at: THREE.Vector3;
  k: number;
  how: 'scan' | 'touch';
}

/** A goal some of the way (0 to 1) from one to another. bulge: how far the way there swings out (m). */
function between(a: HandGoal, b: HandGoal, k: number, bulge = 0): HandGoal {
  const s = k * k * (3 - 2 * k), out = Math.sin(s * Math.PI) * bulge;
  return { at: v3().lerpVectors(a.at, b.at, s).add(v3(-0.8 * out, 0, -0.6 * out)), turn: a.turn.clone().slerp(b.turn, s), elbow: v3().lerpVectors(a.elbow, b.elbow, s) };
}
const turned = ([x, y, z]: readonly [number, number, number]): THREE.Quaternion => new THREE.Quaternion().setFromEuler(euler.set(x, y, z));
const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);

/** The left hand held out to a point in the world, in chest space: fingers toward it, palm down. */
export function pointAt(rig: Humanoid, at: THREE.Vector3, how: Reaching['how']): HandGoal {
  const { chest, shoulderL, upperArmL } = rig.joints;
  chest.updateWorldMatrix(true, false);
  const shoulder = upperArmL.position.clone().applyQuaternion(shoulderL.quaternion).add(shoulderL.position), to = chest.worldToLocal(at.clone()).sub(shoulder), far = to.length();
  // The arm does not go back past the shoulder, nor far across the chest.
  to.divideScalar(far || 1);
  to.z = Math.min(to.z, -0.3);
  to.x = clamp(to.x, -0.75, 0.45);
  to.normalize();
  const y = to.clone().negate(), x = v3(0, -1, 0).addScaledVector(to, to.y).normalize(), turn = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x, y, v3().crossVectors(x, y)));
  const [length, e] = how === 'scan' ? [SCAN_POSE.reach, SCAN_POSE.elbow] : [Math.min(TOUCH.reach, far), TOUCH.elbow];
  return { at: shoulder.addScaledVector(to, length), turn, elbow: v3(...e) };
}

/** Holds the left hand out from wherever it hangs, with nothing in the other one. */
export function holdOut(rig: Humanoid, out: Reaching): void {
  const g = between(handAt(rig, -1), pointAt(rig, out.at, out.how), out.k);
  reach(rig, -1, g.at, g.turn, [g.elbow.x, g.elbow.y, g.elbow.z]);
}

/** The commander's left hand: it holds the weapon up front, and leaves it to fetch a magazine from the belt and push it home, to use a medkit, to scan and to reach for things. */
export class LeftHand {
  /** The fresh magazine on its way from the belt to the weapon. */
  readonly fresh = new THREE.Mesh();
  /** Things that happened in the last update: the spent magazine came out, the new one went in. */
  readonly did: ('out' | 'home')[] = [];
  private was = 0;
  private up = 0;
  private last: HandGoal | null = null;
  private readonly lag = { at: v3(), turn: new THREE.Quaternion() };

  constructor(private rig: Humanoid) {
    this.fresh.name = 'fresh';
    this.fresh.visible = false;
    this.fresh.matrixAutoUpdate = false;
    rig.joints.handL.add(this.fresh);
  }

  /** How far the weapon is up for a reload, 0 to 1, and how much the push that seats the magazine lifts it (m). r: progress of the reload. */
  raise(dt: number, r: number): { up: number; kick: number } {
    const want = r > 0 ? smoothstep(r, ...RELOAD.up) * (1 - smoothstep(r, ...RELOAD.down)) : 0, t = (r - RELOAD.home) / 0.1;
    this.up = Math.max(want, this.up - dt * RELOAD.drop);
    return { up: this.up, kick: t > 0 && t < 1 ? Math.sin(t * Math.PI) * (1 - t) * RELOAD.kick * 1.6 : 0 };
  }

  /** Works out what the hand does in this frame. Returns where to put it, for holdWeapon, or nothing while it just holds the weapon. */
  update(dt: number, w: Work): ((gun: THREE.Matrix4, hold: HandGoal) => HandGoal) | undefined {
    const mag = w.gun.userData.magazine as Magazine | undefined, body = w.gun.getObjectByName('gun') as THREE.Mesh | undefined, r = w.reload;
    this.did.length = 0;
    if (r > 0 && this.was < RELOAD.out && r >= RELOAD.out) this.did.push('out');
    if (r > 0 && this.was < RELOAD.home && r >= RELOAD.home) this.did.push('home');
    this.was = r;
    if (mag && body) {
      body.geometry = r >= RELOAD.out && r < RELOAD.home ? mag.without : mag.all;
      this.fresh.visible = r >= RELOAD.belt[1] && r < RELOAD.home;
      if (this.fresh.visible && this.fresh.geometry !== mag.alone) {
        this.fresh.geometry = mag.alone;
        this.fresh.material = body.material;
        // The magazine keeps the place in the hand that it has when the hand has just pushed it home.
        const [z, y] = MAGAZINE[w.weapon].hold;
        this.fresh.matrix.compose(v3(0, y, -z).sub(PALM.clone().applyQuaternion(ROUND)), ROUND, ONE).invert();
      }
    }
    const idle = r <= 0 && w.away <= 0 && w.heal < 0 && !w.out;
    // It goes on until the hand has caught up with where it belongs.
    if (idle && !this.last) return undefined;
    return (gun, hold) => {
      const g = this.settle(dt, this.goal(w, gun, hold));
      if (idle && this.lag.at.lengthSq() < 1e-6) this.last = null;
      return g;
    };
  }

  private goal(w: Work, gun: THREE.Matrix4, hold: HandGoal): HandGoal {
    let g = hold;
    if (w.reload > 0) g = this.reloading(w, gun, hold);
    else if (w.away > 0) g = between(hold, { at: v3(...DRAW.wait.at), turn: turned(DRAW.wait.rot), elbow: v3(...HOLD.elbowL) }, smoothstep(w.away, 0, 0.6));
    else if (w.heal >= 0) g = this.healing(w.heal, hold);
    else if (w.out) g = between(hold, pointAt(this.rig, w.out.at, w.out.how), w.out.k);
    return w.hug > 0 ? between(g, hold, w.hug) : g;
  }

  private reloading({ weapon, reload: r }: Work, gun: THREE.Matrix4, hold: HandGoal): HandGoal {
    const R = RELOAD, { hold: [z, y], below } = MAGAZINE[weapon], turn = q.setFromRotationMatrix(gun).clone().multiply(ROUND), elbow = v3(-0.7, -1, 0.25);
    const round = (down: number): HandGoal => ({ at: v3(0, y - down, -z).applyMatrix4(gun), turn, elbow });
    if (r < R.off) return hold;
    if (r < R.belt[0]) return between(hold, this.spot('belt'), span(r, R.off, R.belt[0]), LEFT.bulge);
    if (r < R.belt[1]) return this.spot('belt');
    if (r < R.under) return between(this.spot('belt'), round(below), span(r, R.belt[1], R.under), LEFT.bulge);
    // The push home gets faster until it stops dead.
    if (r < R.home) return round(below * (1 - span(r, R.under, R.home) ** 1.7));
    if (r < R.loose) return round(0);
    return between(round(0), hold, span(r, R.loose, R.back), LEFT.bulge * 0.6);
  }

  private healing(t: number, hold: HandGoal): HandGoal {
    if (t < HEAL.belt) return between(hold, this.spot('belt'), t / HEAL.belt, LEFT.bulge);
    if (t < HEAL.on) return between(this.spot('belt'), this.spot('port'), span(t, HEAL.belt, HEAL.on), LEFT.bulge);
    if (t < HEAL.off) return this.spot('port');
    return between(this.spot('port'), hold, span(t, HEAL.off, HEAL.back), LEFT.bulge);
  }

  /** A place on the body, in chest space. */
  private spot(id: keyof typeof SPOTS): HandGoal {
    const { bone, at, rot, elbow } = SPOTS[id], g = { at: v3(...at), turn: turned(rot), elbow: v3(...elbow) };
    if (bone === 'chest') return g;
    // From the hips, up through the waist.
    for (const j of [this.rig.joints.torso, this.rig.joints.chest]) {
      q.copy(j.quaternion).invert();
      g.at.sub(j.position).applyQuaternion(q);
      g.turn.premultiply(q);
    }
    return g;
  }

  /** When plans change at once, as when a roll cuts a reload short, the hand catches up from where it was. */
  private settle(dt: number, g: HandGoal): HandGoal {
    const { lag, last } = this;
    if (dt > 0) {
      const left = Math.exp(-dt * LEFT.settle);
      lag.at.multiplyScalar(left);
      lag.turn.slerp(q.identity(), 1 - left);
      if (last && last.at.distanceTo(v3().addVectors(g.at, lag.at)) > LEFT.sudden * dt + 0.02) {
        lag.at.subVectors(last.at, g.at);
        lag.turn.copy(last.turn).multiply(q.copy(g.turn).invert());
      }
      if (lag.at.lengthSq() < 1e-6) lag.at.set(0, 0, 0);
    }
    const out = { at: v3().addVectors(g.at, lag.at), turn: lag.turn.clone().multiply(g.turn), elbow: g.elbow };
    this.last = out;
    return out;
  }
}
