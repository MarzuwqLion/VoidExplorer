import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AMBIENCE, MIST } from '../../src/data/ambience';
import { QUALITY } from '../../src/data/quality';
import { active } from '../../src/core/quality';
import { buildMist } from '../../src/world/mist';

const build = (planet: 'amara' | 'korr') => buildMist(AMBIENCE[planet].mist, AMBIENCE[planet].mistColor, AMBIENCE[planet].mistSpeed);

describe('ground mist', () => {
  afterEach(() => void (active.q = QUALITY.medium));

  it('lies low: every puff sits just off its patch floor, and even the biggest ends below head height', () => {
    for (const planet of ['amara', 'korr'] as const) {
      const g = build(planet).geometry, at = g.getAttribute('aAt'), look = g.getAttribute('aLook');
      expect(at.count).toBeGreaterThan(20);
      const floors = new Set(AMBIENCE[planet].mist.map((p) => Math.fround(p.y)));
      for (let i = 0; i < at.count; i++) {
        const size = at.getW(i), floor = look.getX(i);
        expect(floors.has(floor)).toBe(true);
        expect(size).toBeGreaterThanOrEqual(MIST.size[0]);
        expect(size).toBeLessThanOrEqual(MIST.size[1]);
        expect(at.getY(i) - floor).toBeCloseTo(size * MIST.lift, 5);
        // Top edge of the puff, where it has already thinned to nothing.
        expect(at.getY(i) + size * MIST.squat - floor).toBeLessThan(2.3);
      }
    }
    // The thick middle of a puff is at knee to waist height.
    expect(MIST.size[1] * MIST.lift).toBeLessThan(1.1);
    expect(MIST.fade).toBeLessThan(MIST.size[0] * MIST.lift);
  });

  it('is one mesh however many patches there are, drawn after the effects of a fight', () => {
    const m = build('amara');
    expect(m).toBeInstanceOf(THREE.Mesh);
    expect(m.children.length).toBe(0);
    expect(m.renderOrder).toBe(61);
    expect(m.material.transparent).toBe(true);
    expect(m.material.depthWrite).toBe(false);
  });

  it('has fewer puffs at lower quality, and some at every quality', () => {
    const counts = (['low', 'medium', 'high'] as const).map((q) => {
      active.q = QUALITY[q];
      return build('korr').geometry.getAttribute('aAt').count;
    });
    expect(counts[0]).toBeGreaterThan(10);
    expect(counts[0]).toBeLessThan(counts[1]);
    expect(counts[1]).toBeLessThan(counts[2]);
  });

  it('takes the light: bright toward the sun, dull and cooler away from it', () => {
    const m = build('amara').material, lit = m.uniforms.uColor.value as THREE.Color, shade = m.uniforms.uShade.value as THREE.Color;
    expect(m.fragmentShader).toContain('hazeSunDir');
    expect(m.fragmentShader).toContain('uShade');
    expect(shade.r + shade.g + shade.b).toBeLessThan((lit.r + lit.g + lit.b) * 0.6);
    // Cooler: the shade keeps more of its blue than of its red.
    expect(shade.b / lit.b).toBeGreaterThan(shade.r / lit.r);
    expect(MIST.lit).toBeGreaterThan(0);
    expect(MIST.lit).toBeLessThan(0.5);
  });

  it('is ragged and lies down when seen from above', () => {
    const m = build('amara').material;
    expect(m.fragmentShader).toContain('mistNoise');
    expect(MIST.wisp).toBeGreaterThan(0.3);
    expect(MIST.wisp).toBeLessThanOrEqual(1);
    expect(m.vertexShader).toContain('cameraPosition');
    expect(MIST.pool).toBeGreaterThan(MIST.squat * 3);
    expect(MIST.poolFrom[0]).toBeLessThan(MIST.poolFrom[1]);
    // From the commander's own camera, a few metres off and a little above, puffs still stand upright.
    expect(MIST.poolFrom[0]).toBeGreaterThanOrEqual(0.05);
    // No word that newer shader languages reserve is used as a name.
    expect(m.vertexShader).not.toMatch(/\b(flat|smooth|sample|patch|input|output|filter)\b\s*[=;,)]/);
  });
});
