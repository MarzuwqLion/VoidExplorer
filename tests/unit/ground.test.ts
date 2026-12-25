import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createPlanet } from '../../src/missions/registry';
import { treeSink } from '../../src/world/levelView';
import { treeGeometry } from '../../src/world/flora/plants';
import { terrainMaterial } from '../../src/world/terrainMaterial';
import { drawnGround, terrainArrays } from '../../src/world/terrain';
import { buildModel } from '../../src/world/models/registry';
import { TREE } from '../../src/data/flora';
import type { TreePrim } from '../../src/world/level';

describe('trees stand in the soil', () => {
  it.each(['amara', 'korr'] as const)('%s: no root hangs above the ground as it is drawn', (id) => {
    const { terrain: T, prims } = createPlanet(id).level, drawn = drawnGround(T);
    const trees = prims.filter((p): p is TreePrim => p.kind === 'tree');
    let bare = 0, deepest = 0;
    expect(trees.length).toBeGreaterThan(5);
    for (const p of trees) {
      // Heights left open are the ground's, as in buildLevel.
      const y = p.y ?? T.height(p.x, p.z), s = p.h / TREE.height, r = TREE.foot * s, sink = treeSink({ ...p, y }, drawn);
      const low = Math.min(...Array.from({ length: 24 }, (_, i) => drawn(p.x + Math.cos((i * Math.PI) / 12) * r, p.z + Math.sin((i * Math.PI) / 12) * r)));
      expect(y - sink - TREE.buried * s, `${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(low + 0.02);
      if (y - TREE.buried * s > low + 0.02) bare++;
      deepest = Math.max(deepest, sink);
    }
    // The check would find something if trees were not sunk, and none is swallowed whole.
    if (id === 'amara') expect(bare).toBeGreaterThan(50);
    expect(deepest).toBeLessThan(TREE.reach);
  });
  it('the drawn ground matches the mesh at its corners and inside its triangles', () => {
    const { terrain: T } = createPlanet('amara').level, { verts, idx } = terrainArrays(T), drawn = drawnGround(T);
    for (let k = 0; k < idx.length; k += 3 * 997) {
      const v = [0, 1, 2].map((q) => new THREE.Vector3().fromArray(verts, idx[k + q] * 3)), w = [0.5, 0.3, 0.2], c = new THREE.Vector3();
      v.forEach((p, q) => c.addScaledVector(p, w[q]));
      expect(drawn(c.x, c.z)).toBeCloseTo(c.y, 3);
      expect(drawn(v[0].x, v[0].z)).toBeCloseTo(v[0].y, 3);
    }
  });
  it('the roots reach no further out, and no less deep, than the sinking assumes', () => {
    for (const level of [0, 1, 2])
      for (const seed of [11, 24, 15]) {
        const p = treeGeometry({ seed, bark: 0x8a5a44, canopy: 0xff7f6a }, level).attributes.position;
        let out = 0, low = 9;
        for (let i = 0; i < p.count; i++) {
          low = Math.min(low, p.getY(i));
          if (p.getY(i) < 0) out = Math.max(out, Math.hypot(p.getX(i), p.getZ(i)));
        }
        expect(out).toBeLessThan(TREE.foot + 0.05);
        expect(low).toBeLessThan(-TREE.buried + 0.05);
      }
  });
});

describe('ground up close', () => {
  const shader = (m: THREE.Material): { fragmentShader: string; uniforms: Record<string, THREE.IUniform> } => {
    const L = THREE.ShaderLib.standard, s = { vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: { ...L.uniforms } as Record<string, THREE.IUniform> };
    m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return s;
  };
  it('cliffs gain chipped stone near the camera, and colour borders follow the texture', () => {
    const { terrain: T } = createPlanet('amara').level, s = shader(terrainMaterial(T.layers, 0, T.snow, T.border)), plain = shader(terrainMaterial(['gravel', 'snow', 'rock'], 0, 0xffffff));
    expect(s.fragmentShader).toContain('gGrad += chip');
    const b = s.uniforms.uBorder.value as THREE.Vector3;
    expect(b.x).toBeGreaterThan(0.1);
    expect((plain.uniforms.uBorder.value as THREE.Vector3).length()).toBe(0);
  });
});

describe('bones in the Den', () => {
  it('are rooted in the soil and end in a point above it', () => {
    for (const d of [0.6, 0.85, 1.1]) {
      const p = buildModel('rib', { w: 0.12, h: 0.12, d, color: 0xd8c8a8 }).attributes.position, end = (s: number): number[] => {
        const ys = [];
        for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - (s * d) / 2) < 0.012) ys.push(p.getY(i));
        return ys;
      };
      expect(Math.max(...end(-1))).toBeLessThan(-0.05);
      const tip = end(1);
      expect(Math.max(...tip) - Math.min(...tip)).toBeLessThan(0.03);
    }
  });
});
