import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PAINTED_BEDS as P, STRATA } from '../../src/data/surfaces';
import { terrainMaterial } from '../../src/world/terrainMaterial';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';

/** The shader a material ends up with once every patch has run. */
function patched(m: THREE.Material): { fragmentShader: string; key: string } {
  const L = THREE.ShaderLib.standard, s = { vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: { ...L.uniforms } as Record<string, THREE.IUniform> };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return { fragmentShader: s.fragmentShader, key: m.customProgramCacheKey() };
}
/** The formation a bed belongs to, as the shader works it out. */
const formationOf = (bed: number): number => Math.floor(bed / P.formation + P.uneven * Math.sin(bed * 1.3));

describe('painted rock walls', () => {
  it("Amara's walls are painted in formations and Korr's are left as they were", () => {
    const A = amaraLevel().terrain, K = korrLevel().terrain;
    expect(A.beds).toBe(P);
    expect(K.beds).toBeUndefined();
    const a = patched(terrainMaterial(A.layers, 0, A.snow, A.border, A.beds)), k = patched(terrainMaterial(K.layers, 0, K.snow, K.border, K.beds)), bare = patched(terrainMaterial(A.layers, 0, A.snow, A.border));
    expect(a.fragmentShader.startsWith('#define PAINTED_BEDS')).toBe(true);
    expect(k.fragmentShader).not.toContain('#define PAINTED_BEDS');
    expect(bare.fragmentShader).not.toContain('#define PAINTED_BEDS');
    // A different program, or the two would share one.
    expect(a.key).not.toBe(bare.key);
    for (const s of [a, k, bare]) {
      expect(s.fragmentShader).not.toContain('undefined');
      expect(s.fragmentShader).not.toContain('NaN');
      // Every patch found its place.
      expect(s.fragmentShader).toContain('gBedTint = vec3(1.0); gGrowth = 0.0;');
      expect(s.fragmentShader).toContain('vec3 formationTint(float f)');
    }
    // Beds show on gentler slopes than on a cliff planet, and the paint and the growth both reach the colour.
    expect(a.fragmentShader).toContain(`smoothstep(${P.from.toFixed(2)}, ${P.to.toFixed(2)}, 1.0 - n.y)`);
    expect(k.fragmentShader).toContain(`smoothstep(${STRATA.from.toFixed(2)}, ${STRATA.to.toFixed(2)}, 1.0 - n.y)`);
    expect(a.fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb * gBedTint,');
    expect(a.fragmentShader).toContain('gBedTint = mix(vec3(1.0), paint, steep);');
    expect(P.from).toBeLessThan(STRATA.from);
    expect(P.to).toBeLessThan(STRATA.to);
  });

  it('formations never fold back, and run from a single bed to several', () => {
    const sizes = new Map<number, number>();
    for (let bed = -300; bed < 300; bed++) {
      expect(formationOf(bed + 1)).toBeGreaterThanOrEqual(formationOf(bed));
      // Never two formations in one bed: a formation is whole beds.
      expect(formationOf(bed + 1) - formationOf(bed)).toBeLessThanOrEqual(1);
      sizes.set(formationOf(bed), (sizes.get(formationOf(bed)) ?? 0) + 1);
    }
    const n = [...sizes.values()].slice(1, -1);
    expect(Math.min(...n)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...n)).toBeLessThanOrEqual(8);
    expect(Math.max(...n)).toBeGreaterThanOrEqual(3);
    // Thick enough to read from across the valley, thin enough that a wall shows several.
    const mean = (n.reduce((a, b) => a + b, 0) / n.length) * STRATA.bed;
    expect(mean).toBeGreaterThan(3);
    expect(mean).toBeLessThan(8);
    expect(P.uneven).toBeLessThan(1 / (1.3 * P.formation));
  });

  it('the tints are a pale cap, the plain rock, a rust and a dark bed, none of them garish', () => {
    expect(P.tints).toHaveLength(4);
    expect(P.shares).toHaveLength(3);
    const rest = 1 - P.shares.reduce((a, b) => a + b, 0), light = (t: [number, number, number]): number => 0.3 * t[0] + 0.6 * t[1] + 0.1 * t[2];
    expect(rest).toBeGreaterThan(0.08);
    expect(rest).toBeLessThan(0.3);
    for (const s of P.shares) expect(s).toBeGreaterThan(0.15);
    const L = P.tints.map(light);
    expect(L[0]).toBeGreaterThan(1.1);
    expect(Math.abs(L[1] - 1)).toBeLessThan(0.06);
    expect(L[2]).toBeLessThan(0.9);
    expect(L[3]).toBeLessThan(0.65);
    for (const t of P.tints) {
      for (const v of t) {
        expect(v).toBeGreaterThan(0.45);
        expect(v).toBeLessThan(1.3);
      }
      // Warm: never bluer than it is red.
      expect(t[2]).toBeLessThanOrEqual(t[0]);
    }
    // Averaged over a wall the paint leaves the rock about as bright as it was.
    const all = [...P.shares, rest].reduce((sum, s, i) => sum + s * L[i], 0);
    expect(all).toBeGreaterThan(0.85);
    expect(all).toBeLessThan(1.05);
  });

  it('growth on ledges is green, on some beds only, and the old soft banding by height is mostly gone', () => {
    const g = new THREE.Color(P.growth.color);
    expect(g.g).toBeGreaterThan(g.r);
    expect(g.g).toBeGreaterThan(g.b);
    expect(P.growth.beds).toBeGreaterThan(0.3);
    expect(P.growth.beds).toBeLessThan(0.8);
    expect(P.growth.cover).toBeLessThanOrEqual(1);
    expect(P.even).toBeLessThan(0.5);
    // On a steep face the corner colours now differ little from one height to the next.
    const T = amaraLevel().terrain, seen: number[] = [];
    for (let h = 0; h < 14; h += 0.5) seen.push(T.color(60, 40, h, 0.5).r);
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.06);
  });
});
