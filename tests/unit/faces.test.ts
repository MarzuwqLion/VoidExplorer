import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { patch } from '../../src/world/sculpt/patch';
import { Sculptor } from '../../src/world/sculpt/sdf';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { plumes } from '../../src/world/models/plume';
import { LOOKS } from '../../src/data/characters';
import { SURF } from '../../src/data/surfaces';

describe('faces up close', () => {
  it('the rim of a thin curved strip always slopes away from it', () => {
    const f = new Sculptor([new THREE.Matrix4()], new Map([['head', 0]]), 0).ell('head', [0, 0, 0], [0.09, 0.09, 0.09]), nu = 14, cols = nu + 1;
    // A strongly arched eyebrow, narrowing to almost nothing at its outer end.
    const p = patch({ solids: f.solids }, (u, v) => {
      const t = (u + 1) / 2;
      return { o: new THREE.Vector3(0.0135 + t * 0.0425, 0.02 + Math.sin(t * 2.3) * 0.012 - t * t * 0.0035 + v * (0.0046 - 0.0042 * t * t), -0.2), d: new THREE.Vector3(0, 0, 1) };
    }, { nu, nv: 2, height: 0.0016, bevel: 0.0014 });
    const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(p.pos, i * 3), middle = Array.from({ length: cols }, (_, i) => at(cols + i));
    /** From the nearest point of the strip's middle line to here. */
    const out = (q: THREE.Vector3): THREE.Vector3 => {
      const near = middle.slice(1).map((m, i) => new THREE.Line3(middle[i], m).closestPointToPoint(q, true, new THREE.Vector3()));
      return q.clone().sub(near.reduce((a, b) => (b.distanceTo(q) < a.distanceTo(q) ? b : a)));
    };
    let rims = 0;
    for (let i = cols * 3; i < p.pos.length / 3; i += 4) {
      const q = at(i), away = out(q);
      // The two ends of the middle line itself have no side to be on.
      if (away.length() < 1e-4) continue;
      expect(at(i + 1).sub(q).dot(away), 'rim ' + rims++).toBeGreaterThan(0);
    }
    expect(rims).toBeGreaterThan(nu * 2);
  });
  it('a full beard is thick round the chin and reaches up to the hair in front of the ears', () => {
    const g = (buildHumanoid(LOOKS.brandt).root.getObjectByName('figure') as THREE.SkinnedMesh).geometry, f = g.attributes.aSurf, at = g.attributes.position;
    // The crown of the head measures from the chin whatever the height of the figure.
    let top = -9;
    for (let i = 0; i < f.count; i++) if (Math.round(f.getX(i)) === SURF.hair) top = Math.max(top, at.getY(i));
    let chin = 0, bare = 0, cheek = 0;
    for (let i = 0; i < f.count; i++) {
      if (Math.round(f.getX(i)) !== SURF.hair) continue;
      const down = top - at.getY(i), side = Math.abs(at.getX(i));
      if (down > 0.21 && side < 0.04) {
        chin++;
        if (f.getW(i) < -0.3) bare++;
      }
      if (down > 0.1 && down < 0.13 && side > 0.06 && at.getZ(i) < 0) cheek++;
    }
    expect(chin).toBeGreaterThan(50);
    expect(bare / chin).toBeLessThan(0.3);
    expect(cheek).toBeGreaterThan(4);
  });
  it.each(['okonkwo', 'reyes', 'zhao'] as const)('%s: hair thins to strands at the hairline and is full on top', (id) => {
    const g = (buildHumanoid(LOOKS[id]).root.getObjectByName('figure') as THREE.SkinnedMesh).geometry, s = g.attributes.aSurf, y = g.attributes.position;
    let hair = 0, thin = 0, top = -9, topThin = 0;
    for (let i = 0; i < s.count; i++) if (Math.round(s.getX(i)) === SURF.hair) top = Math.max(top, y.getY(i));
    for (let i = 0; i < s.count; i++) {
      if (Math.round(s.getX(i)) !== SURF.hair) expect(s.getW(i)).toBeGreaterThanOrEqual(0);
      else {
        hair++;
        if (s.getW(i) < -0.2) thin++;
        if (s.getW(i) < -0.2 && y.getY(i) > top - 0.012) topThin++;
      }
    }
    expect(thin).toBeGreaterThan(20);
    expect(thin).toBeLessThan(hair * 0.6);
    expect(topThin).toBe(0);
  });
  it('engine plumes know which way they burn, so they also glow from straight behind', () => {
    const axis = (down: boolean): number[] => ((plumes([[0, 0, 0, 1]], down).material as THREE.ShaderMaterial).uniforms.uAxis.value as THREE.Vector3).toArray();
    expect(axis(false)).toEqual([0, 0, 1]);
    expect(axis(true)).toEqual([0, -1, 0]);
    const g = plumes([[0, 0, 0, 1]], true).geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeLessThan(-8);
  });
});
