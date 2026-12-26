import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { SURF } from '../../src/data/surfaces';
import { faceField } from '../../src/world/models/faceField';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { Sculptor, evaluate, type Field } from '../../src/world/sculpt/sdf';
import type { SculptMesh } from '../../src/world/sculpt/mesher';
import { hides, tailor } from '../../src/world/sculpt/tailor';

type Who = keyof typeof LOOKS;
/** Uniforms are cut from cloth; sealed suits are woven or quilted, with rubber at the joints and strips of cloth wound round them. */
const WORN: readonly number[] = [SURF.cloth, SURF.comb, SURF.quilt, SURF.rib, SURF.wrap];
const rig = (): Sculptor => new Sculptor([new THREE.Matrix4()], new Map([['a', 0]]), 0.03);
const OFF = 0.02;
/** A trunk with a stump of an arm, and a sleeveless top with a round neck cut from it. */
const body: Field = { solids: rig().cone('a', [0, -0.3, 0], [0, 0.2, 0], 0.13, 0.15).cone('a', [0.1, 0.18, 0], [0.35, 0.1, 0], 0.06, 0.05).solids };
const top: Field = { solids: rig().box('a', [0, 0.1, 0], [0.19, 0.3, 0.25], 0.004, { k: 0 }).ell('a', [0, 0.36, 0], [0.1, 0.12, 0.1], { cut: true, k: 0 }).solids, over: { field: body, offset: OFF, edge: 0, hem: OFF } };
const pattern: Field = { solids: top.solids };

/** Corners of a mesh by how many sides end in the open, and how its triangles face against its normals. */
function read(m: SculptMesh) {
  const sides = new Map<string, number>(), rim = new Set<number>(), p = (i: number, a = m.pos): THREE.Vector3 => new THREE.Vector3().fromArray(a, i * 3);
  let folded = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const c = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], n = p(c[1]).sub(p(c[0])).cross(p(c[2]).sub(p(c[0])));
    if (n.dot(p(c[0], m.nor).add(p(c[1], m.nor)).add(p(c[2], m.nor))) < 0 && n.length() > 1e-9) folded++;
    for (let e = 0; e < 3; e++) sides.set(c[e] + '>' + c[(e + 1) % 3], 1);
  }
  for (const k of sides.keys()) {
    const [a, b] = k.split('>');
    if (!sides.has(b + '>' + a)) rim.add(+a).add(+b);
  }
  return { p, rim, folded };
}

describe('tailoring', () => {
  it.each([0.012, 0.026, 0.06])('cuts cloth cleanly along its pattern at any mesh size (%s m)', (cell) => {
    const m = tailor(top, cell), { p, rim, folded } = read(m), n = m.pos.length / 3;
    expect(folded).toBe(0);
    let onLine = 0, foot = 0;
    for (let i = 0; i < n; i++) {
      const q = p(i), off = evaluate(body, q.x, q.y, q.z), side = evaluate(pattern, q.x, q.y, q.z);
      // On the cloth nothing lies outside the pattern. The hem goes straight down from the line, but not into the body.
      if (off > OFF / 2) expect(side).toBeLessThan(0.0015);
      expect(off).toBeGreaterThan(-0.004);
      expect(off).toBeLessThan(OFF + Math.max(0.0015, cell * 0.05));
      if (!rim.has(i)) continue;
      // Open sides are the cut line itself, or the foot of the hem, which is down on the body.
      if (off > OFF / 2) {
        onLine++;
        expect(Math.abs(side)).toBeLessThan(0.0012);
        expect(Math.abs(off - OFF)).toBeLessThan(0.0012);
      } else {
        foot++;
        expect(Math.abs(off)).toBeLessThan(0.004);
      }
    }
    expect(onLine).toBeGreaterThan(20);
    expect(foot).toBeGreaterThan(10);
  });
  it('covers all of the body inside the pattern', () => {
    const m = tailor(top, 0.026), g = new THREE.BufferGeometry(), ray = new THREE.Raycaster();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)).setIndex(new THREE.BufferAttribute(m.idx, 1));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    let tried = 0;
    for (let i = 0; i < 200; i++) {
      const a = i * 2.39996, y = -0.17 + ((i * 0.618) % 1) * 0.42, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), at = d.clone().setY(y);
      let r = 0;
      while (r < 0.4 && evaluate(body, d.x * r, y, d.z * r) < OFF) r += 0.001;
      if (evaluate(pattern, d.x * r, y, d.z * r) > -0.004) continue;
      tried++;
      ray.set(at.multiplyScalar(1).set(d.x, y, d.z), d.clone().negate());
      const hit = ray.intersectObject(mesh)[0];
      expect(hit, `${a} ${y}`).toBeDefined();
      expect(Math.abs(hit.distance - (1 - r))).toBeLessThan(0.006);
    }
    expect(tried).toBeGreaterThan(100);
  });
  it('knows what is hidden: under the cloth and well in from its edge', () => {
    const hidden = hides(top), z = -0.145;
    expect(evaluate(body, 0, 0, z)).toBeLessThan(OFF - 0.004);
    expect(hidden(0, 0, z)).toBe(true);
    expect(hidden(0, 0, z - 0.03)).toBe(false);
    expect(hidden(0, -0.198, z)).toBe(false);
    expect(hides({ solids: body.solids })(0, 0, 0)).toBe(true);
  });
});

describe('clothes', () => {
  it.each(Object.keys(LOOKS) as Who[])('%s: cloth has no folds to speak of', (who) => {
    const g = buildHumanoid(LOOKS[who]).mesh.geometry, idx = g.index!, at = (i: number, a = 'position'): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(g.attributes[a] as THREE.BufferAttribute, i);
    let cloth = 0, folded = 0;
    for (let t = 0; t < g.drawRange.count; t += 3) {
      const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (!WORN.includes(Math.round(g.attributes.aSurf.getX(a)))) continue;
      cloth++;
      const n = at(b).sub(at(a)).cross(at(c).sub(at(a)));
      if (n.length() > 1e-9 && n.dot(at(a, 'normal').add(at(b, 'normal')).add(at(c, 'normal'))) < 0) folded++;
    }
    expect(cloth).toBeGreaterThan(3000);
    expect(folded / cloth).toBeLessThan(0.004);
  });
  it('from afar a uniform keeps its colours and has no gap round the neck', () => {
    const far = (who: Who) => {
      const h = buildHumanoid(LOOKS[who]);
      h.setFar(true);
      return h;
    };
    for (const who of ['okonkwo', 'brandt'] as const) {
      const look = LOOKS[who], h = far(who), g = h.mesh.geometry, pos = g.attributes.position, col = g.attributes.color, panel = new THREE.Color(look.panel), trim = new THREE.Color(look.trim), like = (i: number, c: THREE.Color): boolean => Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 0.02;
      let yoke = 0, piping = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 1.2 || Math.round(g.attributes.aSurf.getX(i)) !== SURF.cloth) continue;
        if (like(i, panel)) yoke++;
        if (like(i, trim)) piping++;
      }
      expect(yoke, who).toBeGreaterThan(8);
      expect(piping, who).toBeGreaterThan(20);
      expect(g.drawRange.count / 3, who).toBeLessThan(9000);
      // Looking down past the collar from every side, cloth is met before any skin of the chest.
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), neck = new THREE.Vector3().setFromMatrixPosition(h.mesh.skeleton.boneInverses[h.mesh.skeleton.bones.findIndex((b) => b.name === 'neck')].clone().invert());
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        ray.set(neck.clone().addScaledVector(d, 0.45).add(new THREE.Vector3(0, 0.02, 0)), d.clone().negate());
        const hit = ray.intersectObject(mesh)[0];
        expect(Math.round(g.attributes.aSurf.getX(hit.face!.a)), `${who} ${i}`).not.toBe(SURF.skin);
      }
    }
  });
  const collared = (Object.keys(LOOKS) as Who[]).filter((w) => LOOKS[w].uniform && !LOOKS[w].gear?.includes('scarf'));
  it.each(collared)('%s: the piping of the collar stands round the neck without touching it', (who) => {
    const look = LOOKS[who], h = buildHumanoid(look), g = h.mesh.geometry, bones = h.mesh.skeleton.bones, rest = h.mesh.skeleton.boneInverses.map((m) => m.clone().invert()), names = new Map(bones.map((b, i) => [b.name, i]));
    const skin = faceField((k) => new Sculptor(rest, names, k), look, false).skin, neck = new THREE.Vector3().setFromMatrixPosition(rest[names.get('neck')!]), trim = new THREE.Color(look.trim), pos = g.attributes.position, col = g.attributes.color;
    let low = 9, high = -9, n = 0;
    const turns = new Set<number>();
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), d = p.clone().sub(neck);
      // Its colour, if a little darker for dirt, close round the neck and above the shoulders.
      const like = col.getY(i) > trim.g * 0.4 && Math.abs(col.getX(i) / col.getY(i) - trim.r / trim.g) < 0.05 && Math.abs(col.getZ(i) / col.getY(i) - trim.b / trim.g) < 0.05;
      if (!like || Math.hypot(d.x, d.z) > 0.1 || d.y < 0.03 || d.y > 0.09) continue;
      const off = evaluate(skin, p.x, p.y, p.z);
      low = Math.min(low, off);
      high = Math.max(high, off);
      turns.add(Math.floor((Math.atan2(d.x, d.z) / Math.PI + 1) * 4));
      n++;
    }
    expect(n).toBeGreaterThan(40);
    expect(turns.size).toBeGreaterThanOrEqual(6);
    expect(low).toBeGreaterThan(0.003);
    expect(high).toBeLessThan(0.05);
  });
});
