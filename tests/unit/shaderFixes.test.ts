import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Fx } from '../../src/world/fx';
import { ScanBeam } from '../../src/world/nodes';
import { dimInHaze, installHaze } from '../../src/world/haze';
import { SoftParticles } from '../../src/world/fxParticles';
import { installShaderFixes } from '../../src/world/shaderFixes';

describe('shader fixes', () => {
  it('guards the flat-shading normal against a zero-length derivative cross product', () => {
    expect(THREE.ShaderChunk.normal_fragment_begin).toContain('normalize( cross( fdx, fdy ) )');
    installShaderFixes();
    const c = THREE.ShaderChunk.normal_fragment_begin;
    expect(c).not.toContain('normalize( cross( fdx, fdy ) )');
    expect(c).toContain('dot( flatN, flatN ) > 1e-24');
    installShaderFixes();
    expect(THREE.ShaderChunk.normal_fragment_begin).toBe(c);
  });
});

describe('light in haze', () => {
  it('grows dim instead of turning the colour of the haze', () => {
    installHaze();
    expect(THREE.ShaderChunk.fog_fragment).toMatch(/#ifdef HAZE_FADES\s+gl_FragColor\.rgb \*= 1\.0 - fogFactor;\s+#else/);
    const m = dimInHaze(new THREE.MeshBasicMaterial());
    m.defines = { ...m.defines, OTHER: 1 };
    expect(dimInHaze(m).defines).toEqual({ HAZE_FADES: 1, OTHER: 1 });
  });
  it('holds for everything that adds light to a scene with haze', () => {
    const found: string[] = [];
    for (const o of [new Fx(() => 0).group, new ScanBeam().mesh, new SoftParticles(4, true).points]) o.traverse((c) => {
      const m = (c as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      // Shader materials take part in haze only if they say so; all others do unless they opt out.
      if (!m || m.blending !== THREE.AdditiveBlending || !(m as { fog?: boolean }).fog) return;
      found.push(m.type);
      expect(m.defines?.HAZE_FADES, m.type).toBe(1);
    });
    expect(found.length).toBeGreaterThan(3);
  });
});
