import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DECK_SHINE } from '../../src/data/ambience';
import { deckShine } from '../../src/world/deckShine';
import { SHELL_LAMPS, bowGeometry, bridgeShell } from '../../src/world/models/bridgeShell';
import { kitMaterial } from '../../src/world/models/registry';

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
function patched(m: THREE.Material): Shader {
  const s: Shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return s;
}
/** Every glowing vertex of a kit mesh: position and how strongly it glows. */
function lamps(g: THREE.BufferGeometry): { p: THREE.Vector3; glow: number }[] {
  const pos = g.attributes.position, surf = g.attributes.aSurf, out: { p: THREE.Vector3; glow: number }[] = [];
  for (let i = 0; i < pos.count; i++) if (surf.getW(i) > 1) out.push({ p: new THREE.Vector3().fromBufferAttribute(pos, i), glow: surf.getW(i) });
  return out;
}

describe('the deck mirrors the lamps of the room', () => {
  const shell = bridgeShell(), lit = lamps(shell), L = SHELL_LAMPS;
  it('the mirrored light troughs are where the ceiling troughs are, and stop at the frames', () => {
    const trough = lit.filter((v) => v.p.y > L.top - 0.05 && Math.abs(Math.abs(v.p.x) - L.trough.x) <= L.trough.w / 2 + 0.01);
    expect(trough.length).toBeGreaterThan(40);
    expect(Math.max(...trough.map((v) => v.p.y))).toBeCloseTo(L.top + 0.015, 1);
    for (const s of [-1, 1]) expect(trough.some((v) => Math.sign(v.p.x) === s), 'side ' + s).toBe(true);
    // No trough runs under a frame: the mirror hides them there too.
    for (const z of L.ribs) expect(trough.filter((v) => Math.abs(v.p.z - z) < L.ribDeep / 2), 'frame at ' + z).toHaveLength(0);
    expect(Math.min(...trough.map((v) => v.p.z))).toBeGreaterThan(L.ribs[0]);
    expect(Math.max(...trough.map((v) => v.p.z))).toBeLessThan(L.ribs[L.ribs.length - 1]);
  });
  it('the mirrored wall lines are where the lit lines on the walls are', () => {
    for (const [name, line] of [['cove', L.cove], ['amber', L.amber]] as const) {
      const on = lit.filter((v) => Math.abs(Math.abs(v.p.x) - (L.wall - line.out)) < 0.03 && Math.abs(v.p.y - line.y) < line.w);
      expect(on.length, name).toBeGreaterThan(40);
      expect(on.every((v) => Math.abs(v.glow - (line.finish.glow ?? 0)) < 1e-6), name).toBe(true);
    }
  });
  it('only the deck is patched to shine: up-facing and at floor level', () => {
    const plain = patched(kitMaterial()), shiny = patched(deckShine(kitMaterial()));
    expect(plain.fragmentShader).not.toContain('deckShine');
    expect(shiny.fragmentShader).toContain('if (vDeckUp > 0.9 && vDeckW.y < uDeck.x) totalEmissiveRadiance += deckShine(');
    expect(shiny.vertexShader).toContain('vDeckW = (modelMatrix * vec4(transformed, 1.0)).xyz');
    expect(shiny.uniforms.uDeck.value.x).toBe(DECK_SHINE.floorTop);
    expect(shiny.uniforms.uDeckRib.value).toEqual(L.ribs);
    expect(shiny.fragmentShader).toContain(`uDeckRib[${L.ribs.length}]`);
    // The deck's own top is below the limit, and nothing else in the shell faces up between it and ankle height but floor dressing.
    expect(DECK_SHINE.floorTop).toBeGreaterThan(0.02);
    expect(DECK_SHINE.floorTop).toBeLessThan(0.1);
    const n = shell.attributes.normal, p = shell.attributes.position;
    let deck = 0;
    for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.9 && p.getY(i) < DECK_SHINE.floorTop) deck++;
    expect(deck).toBeGreaterThan(100);
    // A second material keeps its own patch key, so the plain kit material is not swapped for the shiny one by the program cache.
    expect(deckShine(kitMaterial()).customProgramCacheKey()).not.toBe(kitMaterial().customProgramCacheKey());
  });
  it('the bow outside the window is below the deck and keeps the plain material', () => {
    const p = bowGeometry().attributes.position, n = bowGeometry().attributes.normal;
    let up = 0;
    for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.9 && p.getY(i) < DECK_SHINE.floorTop) up++;
    // It would shine if it were given the deck's material, which is why BridgeFx gives it its own.
    expect(up).toBeGreaterThan(0);
  });
  it('the walkway is polished and the deck around it less so', () => {
    const surf = shell.attributes.aSurf, p = shell.attributes.position, n = shell.attributes.normal, walk: number[] = [], deck: number[] = [];
    for (let i = 0; i < p.count; i++) {
      if (n.getY(i) < 0.9) continue;
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
      if (x < 1.105 && z > 8.7 && z < 8.9 && y > 0.009 && y < 0.02) walk.push(surf.getY(i));
      if (Math.abs(y) < 0.001) deck.push(surf.getY(i));
    }
    expect(walk.length).toBeGreaterThan(1);
    expect(deck.length).toBeGreaterThan(3);
    expect(Math.max(...walk)).toBeLessThan(0.35);
    expect(Math.min(...deck)).toBeGreaterThan(Math.max(...walk));
    expect(Math.max(...deck)).toBeLessThan(0.5);
  });
});
