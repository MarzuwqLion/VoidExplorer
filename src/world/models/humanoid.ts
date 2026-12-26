import * as THREE from 'three';
import { castLight } from '../sculpt/shadowMesh';
import { active } from '../../core/quality';
import { FIGURE, type StanceId } from '../../data/figures';
import { FigureBuilder } from '../sculpt/figure';
import { Sculptor } from '../sculpt/sdf';
import { dressUniform } from './uniform';
import { LR, bodyField, type Kit } from './bodyShape';
import { dressArmor } from './armorShape';
import { dressScrap } from './scrapShape';
import { helmet } from './helmet';
import { addGear } from './gearShape';
import { JAW_HINGE, MOUTH, eyeAt, features } from './faceField';
import type { Cut } from './hairLocks';
import { sculptHead } from './headShape';
import type { NoseShape } from './nose';
import { buildRig, type JointName } from './rig';
import { figureMaterial, type Face } from './figureMaterial';

export type { JointName };
export type Gear = 'rank' | 'coat' | 'datapad' | 'headset' | 'goggles' | 'gloves' | 'toolbelt' | 'sleeves' | 'vest' | 'satchel' | 'scarf';
/** Face proportions, 1 = average unless noted. */
export interface FaceShape {
  /** Width of the jaw at its corners and of the chin; how much further the chin reaches down and forward (m). */
  jaw?: number;
  chin?: number;
  long?: number;
  jut?: number;
  /** How far the cheekbones stand out; full cheeks below 0, hollow ones above, to 1; and how heavy the brow is. */
  cheek?: number;
  hollow?: number;
  ridge?: number;
  nose?: NoseShape;
  ears?: number;
  /** Thickness of the eyebrows and how far they arch; how far the hair is set back at the temples. */
  brow?: number;
  arch?: number;
  temples?: number;
  /** 0 to 1: flatter brow, slimmer neck. */
  soft?: number;
  /** Fullness of the lips and width of the mouth. */
  lips?: number;
  mouth?: number;
  /** How far the eyes stand open, how much further apart they are (m), how much their outer corners rise (rad), and how deep the fold over the lid is (0 none). */
  eyes?: number;
  apart?: number;
  tilt?: number;
  fold?: number;
  /** Lines of age, 0 to 1. */
  age?: number;
}

export interface HumanoidLook {
  skin: number;
  hair: number;
  hairStyle: Cut | 'shaved' | 'none';
  suit: number;
  /** Yoke, collar and cuffs of a uniform. A darker shade of the suit if left out. */
  panel?: number;
  armor: number;
  trim: number;
  /** Width multiplier for shoulders and torso. */
  build: number;
  height?: number;
  helmet?: boolean;
  visor?: number;
  /** Armour of the Corps. Without it, and without a uniform, it is the patched suit of a claim jumper. */
  corps?: boolean;
  /** Cloth uniform instead of armour. */
  uniform?: boolean;
  /** Claim jumpers: fewer plates, and both forearms and shins wrapped. */
  light?: boolean;
  /** Mismatched plate colours, used in turn after the main one. */
  patches?: number[];
  /** Hands closed around a weapon. */
  grip?: boolean;
  /** Iris colour. */
  eye?: number;
  /** Brow tilt (rad); positive lifts the inner ends. */
  brow?: number;
  beard?: 'full' | 'stubble';
  /** Resting expression: -1 stern to 1 smiling. */
  mood?: number;
  face?: FaceShape;
  /** Body proportions; hips and waist 1 = average, bust and belly from 0. */
  figure?: { hips?: number; waist?: number; bust?: number; belly?: number };
  /** Signature items. */
  gear?: Gear[];
  /** More of theirs. roundVisor: 1 plain, 2 with bars over the glass, 3 with a sight clamped to it. mark: which sign they daub on their plates. */
  cloak?: number;
  cloth?: number;
  antenna?: boolean;
  roundVisor?: 1 | 2 | 3;
  mark?: 0 | 1 | 2;
  /** How dirty they are, 0 to 1. */
  grime?: number;
  /** How they stand when idle. */
  stance?: StanceId;
}

export interface Humanoid {
  root: THREE.Group;
  /** Body group offset vertically for crouch and knockdown. */
  body: THREE.Group;
  joints: Record<JointName, THREE.Bone>;
  /** Mount on the chest for a held weapon. */
  gunMount: THREE.Group;
  /** Holster points for carried weapons. */
  backMount: THREE.Group;
  thighMount: THREE.Group;
  head: THREE.Bone;
  /** Blink, brow and jaw controls (null under a helmet). */
  face: Face | null;
  /** Brightness of warning lamps, 1 = as modelled. */
  pulse: { value: number };
  mesh: THREE.SkinnedMesh;
  /** Swap to the light mesh for distant figures. The skeleton keeps animating. */
  setFar(far: boolean): void;
}

const cache = new Map<string, THREE.BufferGeometry>();
/** The sculpted mesh for a look, made once per look, detail level and quality. */
function figureGeometry(look: HumanoidLook, bones: THREE.Matrix4[], names: Map<string, number>, far: boolean): THREE.BufferGeometry {
  const cell = far ? FIGURE.farCell : active.q.meshCell;
  const key = JSON.stringify(look) + cell;
  let g = cache.get(key);
  if (g) return g;
  const make = (k?: number) => new Sculptor(bones, names, k);
  const b = new FigureBuilder(bones, names);
  const limb: Kit['limb'] = (name, m) => bodyField(make, look, `${name}${LR(m)}`), trunk = bodyField(make, look, 'trunk'), hips = { solids: [trunk, limb('Leg', -1), limb('Leg', 1)].flatMap((f) => f.solids) };
  const kit: Kit = { b, make, look, body: bodyField(make, look), trunk, hips, limb, cell, far };
  if (look.uniform) dressUniform(kit);
  else if (look.corps) dressArmor(kit);
  else dressScrap(kit);
  addGear(kit);
  if (look.helmet) helmet(kit);
  else sculptHead(b, make, look, cell, kit.trunk);
  if (look.grime) b.soil(look.grime);
  g = b.build();
  g.userData.shared = true;
  cache.set(key, g);
  return g;
}

/** Build a jointed humanoid about 1.8 m tall facing -Z, feet at y = 0: one sculpted skin over an animated skeleton. */
export function buildHumanoid(look: HumanoidLook): Humanoid {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const { joints: j, bones, names } = buildRig(body, look.build);
  // Sculpt with arms and legs held apart so they never melt into the body or each other.
  for (const [k, z] of [['upperArm', FIGURE.sculptArms], ['upperLeg', FIGURE.sculptLegs]] as const) {
    j[`${k}L`].rotation.z = -z;
    j[`${k}R`].rotation.z = z;
  }
  root.updateMatrixWorld(true);
  const bind = bones.map((b) => b.matrixWorld.clone());
  for (const k in j) j[k as JointName].rotation.set(0, 0, 0);
  const near = figureGeometry(look, bind, names, false);
  const headAt = new THREE.Vector3().setFromMatrixPosition(bind[names.get('head')!]);
  const { material, shadow, face, pulse } = figureMaterial(look.helmet ? null : { eye: headAt.clone().add(new THREE.Vector3(...eyeAt(features(look)))), jaw: headAt.clone().add(new THREE.Vector3(...JAW_HINGE)), mouth: headAt.clone().add(new THREE.Vector3(...MOUTH)) });
  const mesh = new THREE.SkinnedMesh(near, material);
  mesh.name = 'figure';
  mesh.castShadow = mesh.receiveShadow = true;
  castLight(mesh);
  mesh.customDepthMaterial = shadow;
  body.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, bind.map((m) => m.clone().invert())), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FIGURE.boundsY, 0), FIGURE.boundsR);
  // Height scales the whole body so feet stay on the floor.
  body.scale.setScalar((look.height ?? FIGURE.height) / FIGURE.height);
  const mount = (parent: THREE.Object3D, at: readonly number[], rz = 0): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    g.rotation.z = rz;
    parent.add(g);
    return g;
  };
  const gunMount = mount(j.chest, FIGURE.gunMount);
  const backMount = mount(j.chest, FIGURE.backMount, Math.PI / 4);
  const thighMount = mount(j.upperLegR, [FIGURE.thighMount[0] * look.build, FIGURE.thighMount[1], FIGURE.thighMount[2]]);
  root.updateMatrixWorld(true);
  const setFar = (far: boolean): void => {
    mesh.geometry = far ? figureGeometry(look, bind, names, true) : near;
  };
  return { root, body, joints: j, gunMount, backMount, thighMount, head: j.head, face, pulse, mesh, setFar };
}

/** Euler rotations per joint. */
export type Pose = Partial<Record<JointName, [number, number, number]>> & { lift?: number; pitch?: number; roll?: number; pivot?: number };

export function applyPose(h: Humanoid, p: Pose): void {
  for (const k in h.joints) {
    const r = p[k as JointName];
    const jn = h.joints[k as JointName];
    if (r) jn.rotation.set(r[0], r[1], r[2]);
    else jn.rotation.set(0, 0, 0);
  }
  // Rotate the body about a pivot height (0 = feet, ~0.55 = middle, for rolls).
  const th = p.pitch ?? 0, c = p.pivot ?? 0;
  h.body.rotation.set(th, 0, p.roll ?? 0);
  h.body.position.set(0, (p.lift ?? 0) + c - c * Math.cos(th), -c * Math.sin(th));
}

/** Linear blend between two poses. */
export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'lift' || k === 'pitch' || k === 'roll' || k === 'pivot') {
      out[k] = ((a[k] as number) ?? 0) * (1 - t) + ((b[k] as number) ?? 0) * t;
      continue;
    }
    const ra = a[k as JointName] ?? [0, 0, 0], rb = b[k as JointName] ?? [0, 0, 0];
    out[k as JointName] = [ra[0] + (rb[0] - ra[0]) * t, ra[1] + (rb[1] - ra[1]) * t, ra[2] + (rb[2] - ra[2]) * t];
  }
  return out;
}
