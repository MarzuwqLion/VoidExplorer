import * as THREE from 'three';
import { buildRaider } from './raider';
import type { EnemyType } from '../../data/names';
import { buildCreature, buildSpitter } from './creature';
import { buildForeman } from './foreman';
import type { GroundAt } from './gait';
import type { Blow, Landed } from './limp';
import type { Solid } from './ragdoll';

export type EnemyAnimState = 'idle' | 'move' | 'telegraph' | 'attack' | 'recover' | 'flinch' | 'stagger' | 'stunned' | 'cover' | 'dead';
export interface EnemyVisualState {
  state: EnemyAnimState;
  /** Seconds in current state. */
  stateT: number;
  /** Ground speed m/s. */
  speed: number;
  /** Distance travelled (m), for gait phase. */
  dist: number;
  /** 0..1, decays; adds a quick recoil. */
  flinch: number;
  /** Where the last hit came from. */
  hitFrom?: THREE.Vector3Like;
  /** 0..1 telegraph colour cue intensity (attack wind-up). */
  glow: number;
  /** 0..1, raiders crouched behind cover. */
  crouch: number;
  /** Radians, positive aims up (raiders and foreman). */
  aimPitch: number;
  /** 0..1, foreman heat sinks open; alpha flank patches glow. */
  weakOpen: number;
  /** Seconds since death. */
  deadT: number;
  /** What people put their feet on. Flat ground if left out. */
  ground?: GroundAt;
  /** What killed them, and what they fall on. */
  blow?: Blow | null;
  solid?: Solid;
}
export interface EnemyVisual {
  /** Caller sets position (feet on ground) and rotation.y (model faces -Z at yaw 0). */
  root: THREE.Group;
  update(dt: number, s: EnemyVisualState): void;
  setOpacity(o: number): void;
  /** Swap to a lighter mesh for the distance. It keeps animating. */
  setFar(far: boolean): void;
  /** World position of weapon muzzle / spit origin / cannon tip. */
  muzzle(out: THREE.Vector3): THREE.Vector3;
  /** Where and how hard (m/s) a falling body met the ground in the last update, if it did. */
  landed?(): Landed | null;
}

/** Build the animated visual for one enemy. Every call creates its own materials. */
export function buildEnemyVisual(type: EnemyType): EnemyVisual {
  switch (type) {
    case 'stalker':
      return buildCreature(false);
    case 'alpha':
      return buildCreature(true);
    case 'spitter':
      return buildSpitter();
    case 'foreman':
      return buildForeman();
    default:
      return buildRaider(type);
  }
}
