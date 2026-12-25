import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { rockMaterial } from '../../src/world/flora/rocks';
import { figureMaterial } from '../../src/world/models/figureMaterial';
import { setFigureLight } from '../../src/world/figureLight';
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
  it('snow on the ground is judged by the face, and only where there is snow', () => {
    expect(patched(terrainMaterial(['gravel', 'snow', 'rock'], 0, 0xe4ecf6)).fragmentShader).toContain('#define SETTLED_SNOW');
    expect(patched(terrainMaterial(['soil', 'gravel', 'rock'])).fragmentShader).not.toContain('#define SETTLED_SNOW');
  });
});
