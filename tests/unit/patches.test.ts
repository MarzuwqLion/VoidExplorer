import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { rockMaterial } from '../../src/world/flora/rocks';
import { figureMaterial } from '../../src/world/models/figureMaterial';
import { dissolve, setFigureLight } from '../../src/world/figureLight';
import { smokeTexture } from '../../src/world/fxPools';
import { fader } from '../../src/world/models/creature';
import { buildEnemyVisual } from '../../src/world/models/enemyModels';
import { terrainMaterial } from '../../src/world/terrainMaterial';
import { LIGHTS } from '../../src/data/skies';

/** The shader a material ends up with once every patch has run. A patch whose anchor text has changed leaves no trace. */
function patched(m: THREE.Material): { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> } {
  const L = THREE.ShaderLib.standard, s = { vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: { ...L.uniforms } as Record<string, THREE.IUniform> };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return s;
}

describe('material patches take hold', () => {
  it('snow hides rock, moss tints it and bare rock has neither', () => {
    const snow = patched(rockMaterial(0x7a4a38, { color: 0xe4ecf6, cover: true })), moss = patched(rockMaterial(0x7a4a38, { color: 0x4c6b34 })), bare = patched(rockMaterial(0x7a4a38, null));
    for (const s of [snow, moss]) {
      expect(s.fragmentShader).toContain('uTop * (1.0 + topT.z');
      expect(s.fragmentShader).toContain('mix(roughness,');
      expect(s.uniforms.uTop).toBeDefined();
    }
    expect(snow.fragmentShader).not.toBe(moss.fragmentShader);
    expect(bare.fragmentShader).not.toContain('uTop');
  });
  it('one write lights every figure, and leaving a planet turns it off', () => {
    const a = patched(figureMaterial(null).material), b = patched(figureMaterial(null).material);
    expect(a.fragmentShader).toContain('uFigRim * figE');
    expect(a.uniforms.uFigRim).toBe(b.uniforms.uFigRim);
    setFigureLight(LIGHTS.korr.figure);
    expect((a.uniforms.uFigRim.value as { z: number }).z).toBeGreaterThan(0.5);
    setFigureLight(null);
    expect(a.uniforms.uFigRim.value).toEqual({ x: 0, y: 0, z: 0 });
  });
  it('edge light follows the form of a figure, not every rib and fold on it', () => {
    const s = patched(figureMaterial(null).material);
    expect(s.fragmentShader).toMatch(/figF = 1\.0 - saturate\(dot\(normalize\(mix\(nonPerturbedNormal, normal, 0\.\d+\)\)/);
    // three.js hands over the smooth normal under this name, before any bumps.
    expect(THREE.ShaderChunk.normal_fragment_begin).toContain('vec3 nonPerturbedNormal = normal;');
  });
  it('hard plates are worn along the rim and have a line engraved inside it', () => {
    const s = patched(figureMaterial(null).material);
    expect(s.vertexShader).toContain('vRim = min(aFace.z, 0.0);');
    expect(s.vertexShader).toContain('vSurfP = vec3(aFace.x -');
    expect(s.fragmentShader).toContain('float chip =');
    expect(s.fragmentShader).toContain('float rimOff =');
  });
  it('snow on the ground is judged by the face, and only where there is snow', () => {
    expect(patched(terrainMaterial(['gravel', 'snow', 'rock'], 0, 0xe4ecf6)).fragmentShader).toContain('#define SETTLED_SNOW');
    expect(patched(terrainMaterial(['soil', 'gravel', 'rock'])).fragmentShader).not.toContain('#define SETTLED_SNOW');
  });
  it('a figure dissolves on its own without turning see-through; other materials report that they cannot', () => {
    const a = figureMaterial(null).material, b = figureMaterial(null).material, s = patched(a);
    expect(s.fragmentShader).toContain('>= uSolid) discard');
    expect(dissolve(a, 0.4)).toBe(true);
    expect(s.uniforms.uSolid.value).toBe(0.4);
    expect((b.userData.solid as { value: number }).value).toBe(1);
    expect(a.transparent).toBe(false);
    expect(dissolve(new THREE.MeshStandardMaterial(), 0.4)).toBe(false);
  });
  it('a dead spitter fades whole: the body dissolves and its sac goes see-through', () => {
    const v = buildEnemyVisual('spitter');
    fader(v.root)(0.5);
    const mats: THREE.Material[] = [];
    v.root.traverse((o) => (o as THREE.Mesh).isMesh && mats.push((o as THREE.Mesh).material as THREE.Material));
    for (const m of mats) expect(m.userData.solid ? (m.userData.solid as { value: number }).value : m.opacity, m.type).toBeLessThan(0.51);
    expect(mats.length).toBe(2);
  });
  it('smoke has four different wisps, clear at the edges and thick inside', () => {
    const t = smokeTexture(), n = t.image.width, px = t.image.data as Uint8Array, at = (x: number, y: number): number => px[(y * n + x) * 4 + 3], h = n / 2;
    for (const [ox, oy] of [[0, 0], [h, 0], [0, h], [h, h]]) {
      for (let i = 0; i < h; i++) expect(Math.max(at(ox + i, oy), at(ox, oy + i), at(ox + i, oy + h - 1), at(ox + h - 1, oy + i))).toBe(0);
      // Mean thickness of the round core, and of the outermost ring.
      const mean = (from: number, to: number): number => {
        let sum = 0, k = 0;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < h; x++) {
            const r = Math.hypot(x - h / 2, y - h / 2) / (h / 2);
            if (r < from || r >= to) continue;
            sum += at(ox + x, oy + y);
            k++;
          }
        return sum / k;
      };
      expect(mean(0, 0.5)).toBeGreaterThan(20 * mean(0.8, 1));
      expect(mean(0, 0.5)).toBeGreaterThan(40);
    }
    expect(at(h / 2 + 9, h / 2)).not.toBe(at(h + h / 2 + 9, h / 2));
  });
});
