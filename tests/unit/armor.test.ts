import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { MARKS } from '../../src/data/figures';
import { NAMES } from '../../src/data/names';
import { SURF } from '../../src/data/surfaces';
import { commanderPose, type CommanderAnim } from '../../src/player/anim';
import { bodyField } from '../../src/world/models/bodyShape';
import { applyPose, buildHumanoid, type Humanoid } from '../../src/world/models/humanoid';
import { GunHold } from '../../src/world/models/hold';
import { stencil } from '../../src/world/models/marks';
import { SUIT } from '../../src/world/models/plates';
import { buildWeapon } from '../../src/world/models/weapons';
import { RIM, patch, type Piece } from '../../src/world/sculpt/patch';
import { Sculptor, evaluate, type Field } from '../../src/world/sculpt/sdf';
import { Shields } from '../../src/world/sculpt/shield';
import { March } from './march';

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const SOLDIERS = { commander: { ...LOOKS.kade, helmet: true }, rifleman: LOOKS.rifleman, rusher: LOOKS.rusher, marksman: LOOKS.marksman, lookout: LOOKS.lookout } as const;
type Who = keyof typeof SOLDIERS;
const all = Object.keys(SOLDIERS) as Who[];
const attr = (h: Humanoid, n: string): THREE.BufferAttribute => h.mesh.geometry.attributes[n] as THREE.BufferAttribute;
const boneOf = (h: Humanoid, name: string): number => h.mesh.skeleton.bones.findIndex((b) => b.name === name);
/** Which triangles are drawn, by the layer of their surface. */
function layers(h: Humanoid): Map<number, number> {
  const out = new Map<number, number>(), idx = h.mesh.geometry.index!, s = attr(h, 'aSurf');
  for (let t = 0; t < h.mesh.geometry.drawRange.count; t += 3) {
    const l = Math.floor(s.getX(idx.getX(t)) + 0.5);
    out.set(l, (out.get(l) ?? 0) + 1);
  }
  return out;
}
/** How far in from its rim a point of a hard plate lies (m), or -1 if it belongs to none. */
const inFrom = (face: number): number => (face > RIM.lined + 0.01 ? -1 : (face > (RIM.lined + RIM.bare) / 2 ? RIM.lined : RIM.bare) - face);

const still: Omit<CommanderAnim, 'step'> = { t: 0, armed: true, crouch: 0, aim: 0, aimPitch: 0, sprint: 0, roll: 0, reload: 0, swap: 0, melee: 0, hit: 0, knock: 0, dead: 0, harvest: 0, recoil: 0, heavy: false };
/** What a figure does, how fast it goes ahead (m/s), and how many moments of it to look at. */
const MOVES: Record<string, { a?: Partial<CommanderAnim>; ahead?: number; looks?: number }[]> = {
  standing: [{}],
  aiming: [{ a: { aim: 1 } }],
  running: [{ ahead: 5, looks: 6 }, { ahead: 7, a: { sprint: 1 }, looks: 6 }],
  crouching: [{ a: { crouch: 1 } }, { a: { crouch: 1, aim: 1 } }, { a: { crouch: 1 }, ahead: 2, looks: 4 }],
};

describe('hard armour', () => {
  it.each(all)('%s: guards stay over shoulders, elbows and knees whatever the figure does', (who) => {
    const h = buildHumanoid(SOLDIERS[who]), gun = buildWeapon('rifle'), hold = new GunHold(h), face = attr(h, 'aFace'), pos = attr(h, 'position'), bi = attr(h, 'skinIndex'), { bones, boneInverses } = h.mesh.skeleton;
    h.gunMount.add(gun);
    const guards = (['L', 'R'] as const).flatMap((L) => [['cap', 'upperArm', 'shoulder', 'lowerArm'], ['elbow', 'lowerArm', 'upperArm', 'hand'], ['knee', 'lowerLeg', 'upperLeg', 'foot']].map((n) => n.map((s) => s + L)));
    let worn = 0;
    for (const [name, joint, before, after] of guards) {
      const b = boneOf(h, name), mid = V(), q = V();
      let n = 0;
      for (let i = 0; i < pos.count; i++) {
        if (bi.getX(i) !== b || inFrom(face.getZ(i)) < 0.01) continue;
        mid.add(q.fromBufferAttribute(pos, i));
        n++;
      }
      if (!n) continue;
      worn++;
      mid.divideScalar(n).applyMatrix4(boneInverses[b]);
      for (const [move, ways] of Object.entries(MOVES)) for (const w of ways) for (let look = 0; look < (w.looks ?? 1); look++) {
        const a = { ...still, ...w.a }, way = { ahead: w.ahead, as: { armed: 1, aim: a.aim, crouch: a.crouch } }, m = new March().go(1.2 + look * 0.07, way);
        m.go(0.7, way, (step) => {
          applyPose(h, commanderPose({ ...a, step }));
          hold.update(1 / 60, gun, 'rifle', { aim: a.aim, sprint: a.sprint });
        });
        h.root.updateMatrixWorld(true);
        const at = (id: string): THREE.Vector3 => bones[boneOf(h, id)].getWorldPosition(V()), c = at(joint), up = at(before).sub(c).normalize(), down = at(after).sub(c).normalize();
        // Away from both ends of the joint: the outside of the bend. A straight limb has none.
        const out = up.clone().add(down).negate(), off = mid.clone().applyMatrix4(bones[b].matrixWorld).sub(c);
        if (out.length() > 0.35) expect(off.dot(out.normalize()), `${name} ${move}`).toBeGreaterThan(name.startsWith('cap') ? 0.015 : 0.03);
        expect(off.length(), `${name} ${move}`).toBeLessThan(0.1);
      }
    }
    // The rusher has bare elbows and a cloth over one shoulder; the others miss an elbow guard at most.
    expect(worn).toBeGreaterThanOrEqual(who === 'commander' ? 6 : who === 'rusher' ? 3 : 5);
  });
  it.each(all)('%s: plates lie outside the body, and the suit under them is still there round their edges', (who) => {
    const look = SOLDIERS[who], h = buildHumanoid(look), rest = h.mesh.skeleton.boneInverses.map((m) => m.clone().invert()), names = new Map(h.mesh.skeleton.bones.map((b, i) => [b.name, i]));
    const body = bodyField((k) => new Sculptor(rest, names, k), look), pos = attr(h, 'position'), face = attr(h, 'aFace'), bi = attr(h, 'skinIndex'), head = names.get('head')!;
    // Under the shoulder caps the plates from the neck run in below the arm, where nobody sees them.
    const caps = ['capL', 'capR'].map((n) => ({ bone: names.get(n)!, at: V().setFromMatrixPosition(rest[names.get(n)!]) })), q = V();
    let faces = 0, low = 9;
    for (let i = 0; i < pos.count; i++) {
      if (inFrom(face.getZ(i)) < 0.007 || bi.getX(i) === head || caps.some((c) => bi.getX(i) !== c.bone && q.fromBufferAttribute(pos, i).distanceTo(c.at) < 0.075)) continue;
      faces++;
      low = Math.min(low, evaluate(body, pos.getX(i), pos.getY(i), pos.getZ(i)));
    }
    expect(faces).toBeGreaterThan(250);
    expect(low).toBeGreaterThan(SUIT - 0.005);
    const l = layers(h), suit = l.get(look.corps ? SURF.comb : SURF.quilt) ?? 0;
    expect(suit).toBeGreaterThan(2000);
  });
  it('the Corps and the claim jumpers wear nothing of each other', () => {
    for (const who of all) {
      const l = layers(buildHumanoid(SOLDIERS[who])), corps = who === 'commander';
      expect(l.has(SURF.comb), who).toBe(corps);
      expect(l.has(SURF.quilt), who).toBe(!corps);
      expect(l.has(SURF.wrap), who).toBe(!corps);
    }
  });
  it('the name on the pack reads from left to right for whoever stands behind', () => {
    const h = buildHumanoid(SOLDIERS.commander), pos = attr(h, 'position'), col = attr(h, 'color'), bi = attr(h, 'skinIndex'), chest = boneOf(h, 'chest'), pale = new THREE.Color(MARKS.pale), pts: THREE.Vector2[] = [];
    for (let i = 0; i < pos.count; i++) if (bi.getX(i) === chest && pos.getZ(i) > 0.15 && Math.abs(col.getX(i) - pale.r) + Math.abs(col.getZ(i) - pale.b) < 0.01) pts.push(new THREE.Vector2(pos.getX(i), pos.getY(i)));
    // The word, without the badge to its right.
    const word = pts.filter((p) => p.x < 0.025), x0 = Math.min(...word.map((p) => p.x)), x1 = Math.max(...word.map((p) => p.x)), y0 = Math.min(...word.map((p) => p.y)), y1 = Math.max(...word.map((p) => p.y)), w = stencil(NAMES.corpsMark);
    expect(word.length).toBeGreaterThan(30);
    expect((x1 - x0) / (y1 - y0)).toBeGreaterThan(w.aspect * 0.85);
    expect((x1 - x0) / (y1 - y0)).toBeLessThan(w.aspect * 1.15);
    // Its last letter is a C, open toward the end of the word: nothing is painted at mid height there. An A, at the start, is painted all the way down.
    const mid = (p: THREE.Vector2): boolean => Math.abs(p.y - (y0 + y1) / 2) < (y1 - y0) * 0.2, third = (x1 - x0) / 3;
    expect(word.filter((p) => p.x > x1 - third * 0.35 && mid(p)).length).toBe(0);
    expect(word.filter((p) => p.x < x0 + third * 0.9 && mid(p)).length).toBeGreaterThan(0);
  });
  it('the air hose reaches from the tank to the mask and bends in between', () => {
    const h = buildHumanoid(LOOKS.rifleman), s = attr(h, 'aSurf'), bi = attr(h, 'skinIndex'), bw = attr(h, 'skinWeight'), pos = attr(h, 'position'), head = boneOf(h, 'head'), chest = boneOf(h, 'chest');
    const share = (i: number, b: number): number => [0, 1, 2, 3].reduce((a, k) => a + (bi.getComponent(i, k) === b ? bw.getComponent(i, k) : 0), 0);
    let mask = 0, tank = 0, both = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.round(s.getX(i)) !== SURF.rib || pos.getY(i) < 1.4) continue;
      const a = share(i, head), b = share(i, chest);
      if (a + b < 0.99) continue;
      if (a > 0.97) mask++;
      else if (b > 0.97) tank++;
      else both++;
    }
    expect(mask).toBeGreaterThan(20);
    expect(tank).toBeGreaterThan(20);
    expect(both).toBeGreaterThan(20);
  });
});

describe('plates and what they hide', () => {
  const box: Field = { solids: new Sculptor([new THREE.Matrix4(), new THREE.Matrix4()], new Map([['a', 0], ['b', 1]]), 0).box('a', [0, 0, 0], [0.1, 0.1, 0.1], 0.001).solids };
  const lay = (worn: boolean): Piece => patch(box, (u, v) => ({ o: V(u * 0.06, v * 0.05, -0.3), d: V(0, 0, 1) }), { nu: 6, nv: 5, height: 0.01, worn });
  it('every point of a hard plate knows how far in from the rim it lies', () => {
    const p = lay(true);
    let n = 0;
    for (let i = 0; i < p.pos.length / 3; i++) {
      const [x, y, z] = p.pos.slice(i * 3, i * 3 + 3), d = inFrom(p.rim![i]);
      if (Math.abs(z + 0.11) > 1e-4 || Math.abs(x) > 0.0601) continue;
      n++;
      // The sloped rim runs on outside the face, so the face starts a little way in.
      const face = Math.min(0.06 - Math.abs(x), 0.05 - Math.abs(y));
      expect(d - face).toBeGreaterThan(0.003);
      expect(d - face).toBeLessThan(0.008);
    }
    expect(n).toBeGreaterThanOrEqual(42);
    expect(lay(false).rim).toBeUndefined();
  });
  it('what lies well under a plate that moves with it is hidden; its surroundings are not', () => {
    const hidden = (piece: Piece, bone: number) => {
      const s = new Shields();
      s.add(piece, bone);
      return s.over(box, box, 0.02);
    };
    const on = hidden(lay(true), 0);
    expect(on(0, 0, -0.1)).toBe(true);
    expect(on(0.03, 0.02, -0.1)).toBe(true);
    // Near the rim one can look in under it; the far side was never covered.
    expect(on(0.055, 0, -0.1)).toBe(false);
    expect(on(0, 0.045, -0.1)).toBe(false);
    expect(on(0, 0, 0.1)).toBe(false);
    // A plate on another bone slides over the suit, so what is under it may come into sight.
    expect(hidden(lay(true), 1)(0, 0, -0.1)).toBe(false);
    // The same goes near a joint, where the suit is shared between two bones.
    const pair: Field = { solids: new Sculptor([new THREE.Matrix4(), new THREE.Matrix4()], new Map([['a', 0], ['b', 1]]), 0).box('a', [-0.05, 0, 0], [0.05, 0.1, 0.1], 0.001).box('b', [0.05, 0, 0], [0.05, 0.1, 0.1], 0.001).solids }, s = new Shields();
    s.add(lay(true), 0);
    const shared = s.over(pair, pair, 0.02);
    expect(shared(-0.035, 0, -0.1)).toBe(true);
    expect(shared(0, 0, -0.1)).toBe(false);
    // One that bends with the body hides it, and a strap or patch of cloth hides nothing.
    expect(hidden(lay(true), -1)(0, 0, -0.1)).toBe(true);
    expect(hidden(lay(false), 0)(0, 0, -0.1)).toBe(false);
  });
});
