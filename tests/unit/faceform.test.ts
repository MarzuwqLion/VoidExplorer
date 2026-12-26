import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FIGURE } from '../../src/data/figures';
import { LOOKS } from '../../src/data/characters';
import { SURF } from '../../src/data/surfaces';
import { sculptMesh } from '../../src/world/sculpt/mesher';
import { Sculptor, evaluate, type Field, type Vec3 } from '../../src/world/sculpt/sdf';
import { EAR_BOXES, EYE, FACE_BOX, GAP, JAW_HINGE, LIPS, MOUTH, faceField, faceWeights, features, fineFace, seam, settle, type FaceField } from '../../src/world/models/faceField';
import { buildHumanoid } from '../../src/world/models/humanoid';

/** A head joint at the origin with the neck and chest under it, as on the figures. */
const names = new Map([['head', 0], ['neck', 1], ['chest', 2]]), bones = [0, -0.07, -0.37].map((y) => new THREE.Matrix4().makeTranslation(0, y, 0));
const make = (k?: number): Sculptor => new Sculptor(bones, names, k);
const people = ['kade', 'okonkwo', 'brandt', 'boateng', 'park'] as const, everyone = [...people, 'reyes', 'zhao', 'varga', 'kwan'] as const;
/** The openings of a face, whose edges the mesh follows. */
const rims = (F: FaceField) => [F.gaps, F.hollow, F.nostrils].map((cut) => ({ cut, skin: F.whole }));

/** Edges that do not have exactly one triangle on each side. */
function openEdges(idx: ArrayLike<number>): number {
  const seen = new Map<string, number>();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + ((e + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`;
    seen.set(k, (seen.get(k) ?? 0) + (a < b ? 1 : -1));
  }
  return [...seen.values()].filter((v) => v !== 0).length;
}
/** First surface met going from the front to the back at x, y. */
function front(f: Field, x: number, y: number): number {
  let z = -0.16;
  for (let i = 0; i < 200; i++) {
    const d = evaluate(f, x, y, z);
    if (d < 1e-5) return z;
    z += d * 0.7;
  }
  return z;
}

describe('sculpted faces', () => {
  it('a tube curves through its points without swelling where its parts meet', () => {
    const r = 0.004, knots = [[-0.02, 0, 0], [-0.008, 0.004, 0], [0.008, 0.004, 0], [0.02, 0, 0]].map((p) => [p as unknown as Vec3, r] as const);
    const f: Field = { solids: make(0).tube('head', knots, {}, 4).solids };
    for (let i = 0; i <= 40; i++) {
      const x = -0.018 + (i / 40) * 0.036;
      let top = 0.02;
      while (evaluate(f, x, top, 0) > 0) top -= 0.00005;
      let low = -0.02;
      while (evaluate(f, x, low, 0) > 0) low += 0.00005;
      // As thick as its radius says, a little more where it runs at a slant.
      expect(top - low).toBeGreaterThan(r * 1.96);
      expect(top - low).toBeLessThan(r * 2.35);
    }
    expect(evaluate(f, 0.008, 0.004, 0)).toBeCloseTo(-r, 5);
  });
  it('hair starts thin at its border and thickens inward', () => {
    const skull: Field = { solids: make(0).ell('head', [0, 0, 0], [0.09, 0.09, 0.09]).solids }, half = make(0).box('head', [0, 0.1, 0], [0.2, 0.1, 0.2], 0.001).solids;
    const cap: Field = { solids: half, over: { field: skull, offset: 0.012, edge: 0.002, taper: 0.03 } };
    const thick = (y: number): number => {
      let d = 0.14;
      while (d > 0 && evaluate(cap, d * Math.sqrt(1 - (y / 0.09) ** 2), y * (d / 0.09), 0) > 0) d -= 0.0001;
      return d - 0.09;
    };
    const at = [0.006, 0.012, 0.02, 0.04, 0.07].map(thick);
    expect(at[0]).toBeLessThan(0.006);
    for (let i = 1; i < 4; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    expect(at[4]).toBeCloseTo(0.012, 3);
  });
  it('lids, lips and nostrils get finer triangles, the rest does not, and no cracks open between them', () => {
    const F = faceField(make, LOOKS.okonkwo, false), f = F.skin, detail = fineFace(LOOKS.okonkwo), m = sculptMesh(f, 0.0037, { fine: detail, rims: rims(F) }), plain = sculptMesh(f, 0.0037);
    /** Triangles on the parts that ask for detail, and elsewhere. */
    const split = ({ idx, pos }: typeof m): [number, number] => {
      let [n, rest] = [0, 0];
      for (let t = 0; t < idx.length; t += 3) {
        const [x, y, z] = [0, 1, 2].map((k) => (pos[idx[t] * 3 + k] + pos[idx[t + 1] * 3 + k] + pos[idx[t + 2] * 3 + k]) / 3);
        if (detail(x, y, z)) n++;
        else rest++;
      }
      return [n, rest];
    };
    const [fine, rest] = split(m), [coarse, before] = split(plain);
    expect(openEdges(m.idx)).toBe(0);
    expect(fine).toBeGreaterThan(coarse * 3.5);
    expect(rest).toBeLessThan(before * 1.02);
  });
  it.each(people)('%s: no triangle reaches across the edge of a lid, a lip or a nostril', (id) => {
    const look = LOOKS[id], F = faceField(make, look, false), count = (list: ReturnType<typeof rims>): number => {
      const { pos, idx } = sculptMesh(F.skin, 0.0045, { box: FACE_BOX, fine: fineFace(look), rims: list });
      let torn = 0;
      for (const { cut } of rims(F)) {
        // 1 on the skin outside an opening, -1 on its walls, 0 on the edge itself.
        const side = Array.from({ length: pos.length / 3 }, (_, i) => {
          const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]] as const, out = evaluate(cut, ...p), deep = -evaluate(F.whole, ...p);
          return out < 0.0025 ? (out > 0.0002 && deep < 0.0002 ? 1 : deep > 0.0002 && out < 0.0002 ? -1 : 0) : 0;
        });
        for (let t = 0; t < idx.length; t += 3) {
          const s = [side[idx[t]], side[idx[t + 1]], side[idx[t + 2]]];
          if (s.includes(1) && s.includes(-1)) torn++;
        }
      }
      return torn;
    };
    const [ragged, drawn] = [count([]), count(rims(F))];
    expect(ragged).toBeGreaterThan(150);
    expect(drawn).toBeLessThan(ragged * 0.12);
  });
  it('nobody shares a face: outline, profile and features all tell people apart', () => {
    const shape = everyone.map((id) => {
      const F = faceField(make, LOOKS[id], false), f = features(LOOKS[id]), wide = (y: number): number => {
        let x = 0.12;
        while (x > 0 && evaluate(F.bare, x, y, -0.045) > 0) x -= 0.0004;
        return x;
      };
      return { id, outline: [0.012, 0.03, 0.05, 0.075, 0.1].map(wide), profile: [0.006, 0.025, 0.048, 0.082, 0.092, 0.105, 0.115, 0.135].map((y) => front(F.bare, 0, y)), nose: 0.0106 * (f.nose.wide ?? 1) };
    });
    for (const [i, a] of shape.entries()) for (const b of shape.slice(i + 1)) {
      const far = (k: 'outline' | 'profile'): number => Math.max(...a[k].map((v, j) => Math.abs(v - b[k][j])));
      expect(far('outline') + far('profile') + Math.abs(a.nose - b.nose), `${a.id} and ${b.id}`).toBeGreaterThan(0.004);
    }
  });
  it('the skull ends inside the finer face and ears, so no gap shows between them', () => {
    const f = faceField(make, LOOKS.kade, false).skin, boxes = [FACE_BOX, ...EAR_BOXES], skull = sculptMesh(f, 0.009, { holes: boxes }), parts = boxes.map((box) => sculptMesh(f, 0.004, { box }));
    const inside = (p: number[], b: readonly number[]): boolean => p.every((v, i) => v > b[i] && v < b[i + 3]);
    // Every part reaches past the edge of its hole.
    parts.forEach((m, i) => {
      let out = 0;
      for (let v = 0; v < m.pos.length; v += 3) if (!inside([m.pos[v], m.pos[v + 1], m.pos[v + 2]], boxes[i])) out++;
      expect(out, 'part ' + i).toBeGreaterThan(8);
    });
    expect(skull.idx.length).toBeLessThan(sculptMesh(f, 0.009).idx.length);
  });
  it.each(everyone)('%s: the skull stays under the finer face where the two overlap', (id) => {
    const F = faceField(make, LOOKS[id], false);
    for (const cell of [1, 1.15, 1.5]) {
      const m = sculptMesh(F.bare, cell * 0.0078, { holes: [FACE_BOX, ...EAR_BOXES], fine: seam });
      let out = 0;
      for (let t = 0; t < m.idx.length; t += 3) {
        const c = [0, 1, 2].map((k) => (m.pos[m.idx[t] * 3 + k] + m.pos[m.idx[t + 1] * 3 + k] + m.pos[m.idx[t + 2] * 3 + k]) / 3);
        // Beside the eyes and on the cheekbones, a little way in from the edge.
        if (Math.abs(c[0]) < 0.054 && c[1] > 0.07 && c[1] < 0.14 && c[2] < -0.046 && evaluate(F.whole, c[0], c[1], c[2]) > 0.00015) out++;
      }
      expect(out, 'at ' + cell).toBe(0);
    }
  });
  it('the shadow of a face opens its mouth too, and a helmet needs none of that', () => {
    const { mesh, face } = buildHumanoid(LOOKS.kade), s = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}', fragmentShader: '' } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
    mesh.customDepthMaterial!.onBeforeCompile(s, null as never);
    expect(s.uniforms.uFace.value).toBe(face!.state);
    expect(s.vertexShader).toContain('faceTurn(transformed, uJaw');
    expect(buildHumanoid({ ...LOOKS.kade, helmet: true }).mesh.customDepthMaterial).toBeUndefined();
  });
  it.each(people)('%s: creases are shallow and both halves of the face match', (id) => {
    const { face } = LOOKS[id], f = faceField(make, LOOKS[id], false).skin, plain = faceField(make, { ...LOOKS[id], face: { ...face, age: 0 } }, false).skin;
    // But for a nose that was broken once, and lines that are cut square to the skin.
    const even = faceField(make, { ...LOOKS[id], face: { ...face, age: 0, nose: { ...face?.nose, bent: 0 } } }, false).skin;
    for (const [x, y] of [[0.0262, 0.0705], [0.031, 0.0995], [0.02, 0.079]]) {
      // Lines of age are a millimetre deep, not trenches.
      expect(-evaluate(plain, x, y, front(f, x, y))).toBeLessThan(0.0019);
      expect(front(even, x, y)).toBeCloseTo(front(even, -x, y), 5);
      expect(Math.abs(front(f, x, y) - front(f, -x, y))).toBeLessThan(0.0003);
    }
    // The groove under the nose is one too.
    expect(front(f, 0, 0.069) - front(f, 0.0075, 0.069)).toBeLessThan(0.002);
  });
  it.each(people)('%s: the lips meet when the mouth is shut and part when it opens', (id) => {
    const look = LOOKS[id], F = faceField(make, look, false), half = LIPS * features(look).mouth, weigh = faceWeights(look), close = settle(look), n = new THREE.Vector3(0, 1, 0);
    const m = sculptMesh(F.skin, 0.004, { box: FACE_BOX, fine: fineFace(look), rims: rims(F) });
    /** Lowest point of the upper lip and highest of the lower one near x, with the jaw open by a share of its full swing. */
    const gap = (x: number, open: number): number => {
      let up = 9, low = -9;
      for (let i = 0; i < m.pos.length; i += 3) {
        const p = new THREE.Vector3().fromArray(m.pos, i);
        if (Math.abs(p.x - x) > 0.0025 || evaluate(F.hollow, p.x, p.y, p.z) > 0.0006 || p.z > -0.088) continue;
        const w = weigh(p), above = w[2] < 0.5;
        close(p, n, w);
        const a = -open * w[2] * FIGURE.jawAngle, dy = p.y - JAW_HINGE[1], dz = p.z - JAW_HINGE[2], y = JAW_HINGE[1] + dy * Math.cos(a) - dz * Math.sin(a);
        if (above) up = Math.min(up, y);
        else low = Math.max(low, y);
      }
      return up - low;
    };
    for (const x of [0, half * 0.35, -half * 0.6]) {
      expect(gap(x, 0), 'shut at ' + x).toBeLessThan(0.0001);
      expect(gap(x, 1), 'open at ' + x).toBeGreaterThan(0.004);
    }
    expect(Math.abs(MOUTH[1] - 0.05)).toBeLessThan(0.005);
  });
  it.each(people)('%s: blinking closes the lids over the whole eye', (id) => {
    const look = LOOKS[id], f = features(look), F = faceField(make, look, false), weigh = faceWeights(look), m = sculptMesh(F.skin, 0.004, { box: FACE_BOX, fine: fineFace(look), rims: rims(F) });
    // The upper lid's edge after a full blink against the lower lid's edge, along the eye.
    for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) {
      let lid = 9, under = -9;
      for (let i = 0; i < m.pos.length; i += 3) {
        const p = new THREE.Vector3().fromArray(m.pos, i), dx = p.x - EYE[0], dy = p.y - EYE[1], u = dx + dy * f.tilt, v = dy - dx * f.tilt;
        if (Math.abs(u - s * GAP[0] * 0.92) > 0.0016 || Math.hypot(dx, dy) > 0.018 || p.z > -0.066 || evaluate(F.gaps, p.x, p.y, p.z) > 0.0007) continue;
        const a = -weigh(p)[0] * FIGURE.blinkAngle, z = p.z - EYE[2], y = dy * Math.cos(a) - z * Math.sin(a);
        if (v > 0) lid = Math.min(lid, y - dx * f.tilt);
        else under = Math.max(under, y - dx * f.tilt);
      }
      expect(lid - under, 'at ' + s).toBeLessThan(0.0012);
    }
  });
  it('dirt settles in blotches on clothes and skin, heavier low down, and leaves eyes and hair clean', () => {
    const [dirty, clean] = [LOOKS.kwan, { ...LOOKS.kwan, grime: 0 }].map((l) => buildHumanoid(l).mesh.geometry.attributes), n = dirty.position.count;
    expect(clean.position.count).toBe(n);
    let high = 0, low = 0, highN = 0, lowN = 0, spotless = 0;
    for (let i = 0; i < n; i++) {
      const d = [0, 1, 2].reduce((t, k) => t + Math.abs(dirty.color.getComponent(i, k) - clean.color.getComponent(i, k)), 0), layer = Math.round(clean.aSurf.getX(i)), y = clean.position.getY(i);
      if (layer === SURF.hair || clean.aFace.getX(i) < 0) expect(d).toBe(0);
      if (layer !== SURF.cloth) continue;
      if (d === 0) spotless++;
      if (y > 1.1) {
        high += d;
        highN++;
      } else if (y < 0.7) {
        low += d;
        lowN++;
      }
    }
    expect(spotless).toBeGreaterThan(20);
    expect(low / lowN).toBeGreaterThan(0.02);
    expect(low / lowN).toBeGreaterThan(high / highN);
  });
  it('skin that hair or clothes hide is not drawn', () => {
    const at = (id: 'okonkwo' | 'kade'): number => {
      const g = buildHumanoid(LOOKS[id]).mesh.geometry, s = g.attributes.aSurf, p = g.attributes.position;
      let n = 0;
      for (let i = 0; i < s.count; i++) if (Math.round(s.getX(i)) === SURF.skin && p.getY(i) > 1.855) n++;
      return n;
    };
    // The crown lies about 1.87 m up.
    expect(at('okonkwo')).toBe(0);
    expect(at('kade')).toBe(0);
  });
});
