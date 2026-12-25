import * as THREE from 'three';
import { COUNTER_SHOT, DIALOGUE_CAM, DIALOGUE_LIGHT, TALK_SHOTS } from '../data/tuning';
import type { PhysicsWorld } from '../world/physics';

const DEG = Math.PI / 180;
export type ShotKind = 'over' | 'single' | 'reverse';
export interface Shot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  /** Which side of the line between the two people the camera is on (1 = the commander's right). Kept for the whole talk. */
  side: number;
}

/** Horizontal aim that puts the subject deg off centre, on the side away from the other person. */
function offCentre(pos: THREE.Vector3, subject: THREE.Vector3, other: THREE.Vector3, deg: number, otherMax?: number): number {
  const flat = (v: THREE.Vector3): number => Math.atan2(-(v.x - pos.x), -(v.z - pos.z));
  const to = flat(subject), rest = flat(other);
  let rel = rest - to;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sgn = Math.sign(rel) || 1;
  if (otherMax !== undefined && Math.abs(rel) > (deg + otherMax) * DEG) return rest - sgn * otherMax * DEG;
  return to + sgn * deg * DEG;
}
function aim(pos: THREE.Vector3, yaw: number, subject: THREE.Vector3, drop: number): THREE.Vector3 {
  const d = Math.hypot(subject.x - pos.x, subject.z - pos.z);
  return new THREE.Vector3(pos.x - Math.sin(yaw) * d, subject.y - drop, pos.z - Math.cos(yaw) * d);
}
/** Unit vectors toward the other person and to the right of that line. */
function axes(from: THREE.Vector3, to: THREE.Vector3): { fwd: THREE.Vector3; right: THREE.Vector3 } {
  const fwd = to.clone().sub(from).setY(0);
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  return { fwd, right: new THREE.Vector3(-fwd.z, 0, fwd.x) };
}

/**
 * Over-the-shoulder shot from behind one head toward the other. Tries the given sides in turn, sphere-casting so the
 * camera never ends up inside a wall; pulls in if every side is tight.
 */
export function overShoulder(me: THREE.Vector3, them: THREE.Vector3, physics: PhysicsWorld, fov: number, sides = [1, -1]): Shot {
  const D = DIALOGUE_CAM, { fwd, right } = axes(me, them);
  let best = { pos: me.clone(), side: sides[0], clear: -1 };
  for (const side of sides) {
    const want = me.clone().addScaledVector(fwd, -D.back).addScaledVector(right, D.side * side).add(new THREE.Vector3(0, D.rise, 0));
    const dir = want.sub(me), len = dir.length();
    dir.normalize();
    const toi = physics.sphereCast(me, dir, D.probe, len), dist = toi === null ? len : Math.max(0.05, toi - 0.02);
    const pos = me.clone().addScaledVector(dir, dist);
    // The shot also needs a clear line to the speaker's face.
    const sees = physics.clear(pos, them), clear = dist / len + (sees ? 1 : 0);
    if (clear > best.clear + 1e-3) best = { pos, side, clear };
    if (dist >= len - 1e-3 && sees) break;
  }
  if (best.pos.distanceTo(me) < D.minBack) best.pos.y += 0.15;
  return { pos: best.pos, look: aim(best.pos, offCentre(best.pos, them, me, D.speakerDeg, D.commanderMaxDeg), them, D.drop), fov, side: best.side };
}

/** Closer portrait of the speaker from the same side of the line. Null when there is no room for it. */
export function single(me: THREE.Vector3, them: THREE.Vector3, physics: PhysicsWorld, side: number): Shot | null {
  const S = TALK_SHOTS, { fwd, right } = axes(me, them), dist = Math.min(S.dist, me.distanceTo(them) - S.gap);
  if (dist < S.minDist) return null;
  const pos = them.clone().addScaledVector(fwd, -Math.cos(S.angle * DEG) * dist).addScaledVector(right, Math.sin(S.angle * DEG) * dist * side);
  pos.y += S.rise;
  const dir = pos.clone().sub(them), len = dir.length();
  if (physics.sphereCast(them, dir.normalize(), S.probe, len) !== null) return null;
  return { pos, look: aim(pos, offCentre(pos, them, me, S.offDeg), them, S.drop), fov: S.fov, side };
}

/** The shot a conversation opens on: over the commander's shoulder, or a portrait where a corner leaves no room behind them. */
export function openingShot(me: THREE.Vector3, them: THREE.Vector3, physics: PhysicsWorld, fov: number): Shot {
  const wide = overShoulder(me, them, physics, fov), D = DIALOGUE_CAM;
  if (wide.pos.distanceTo(me) > Math.hypot(D.back, D.side) * TALK_SHOTS.roomShare) return wide;
  return single(me, them, physics, wide.side) ?? single(me, them, physics, -wide.side) ?? wide;
}

/** Which shot suits a line: the speaker's opening line and every choice wide, the lines between them close, the commander's own lines in reverse. */
export function shotFor(line: number, commanderSpeaks: boolean, choosing: boolean): ShotKind {
  if (commanderSpeaks) return 'reverse';
  if (choosing || line % TALK_SHOTS.wideEvery === 0) return 'over';
  return 'single';
}

/** Build a shot, falling back to the opening one when the place is too tight. */
export function frame(kind: ShotKind, me: THREE.Vector3, them: THREE.Vector3, physics: PhysicsWorld, opening: Shot): Shot {
  if (kind === 'single') return single(me, them, physics, opening.side) ?? opening;
  // Seen from the other person, the same side of the line is the opposite shoulder.
  if (kind === 'reverse') {
    const back = overShoulder(them, me, physics, opening.fov, [-opening.side]);
    return physics.clear(back.pos, me) ? back : opening;
  }
  return opening;
}

/** Someone behind a counter, facing yaw, placed to the right of the picture so a panel fits beside them. Pulls in where something is in the way. */
export function counterShot(head: THREE.Vector3, yaw: number, physics: PhysicsWorld, aspect: number): Shot {
  const C = COUNTER_SHOT, a = yaw + C.angle * DEG, out = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), toi = physics.sphereCast(head, out, TALK_SHOTS.probe, C.dist);
  const pos = head.clone().addScaledVector(out, Math.max(TALK_SHOTS.minDist, toi === null ? C.dist : toi - 0.02));
  pos.y += C.rise;
  const turn = Math.atan(C.place * Math.tan((C.fov / 2) * DEG) * aspect);
  return { pos, look: aim(pos, Math.atan2(out.x, out.z) + turn, head, C.drop), fov: C.fov, side: 1 };
}

const tone = new THREE.Color();
/** Share of the full key light a face needs, by its skin colour. */
export function keyFor(skin: number): number {
  tone.set(skin);
  return 1 / (1 + DIALOGUE_LIGHT.fair * (0.2126 * tone.r + 0.7152 * tone.g + 0.0722 * tone.b));
}
