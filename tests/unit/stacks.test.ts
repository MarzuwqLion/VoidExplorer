import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AMARA_STACKS, STACK as S, STACK_MIRROR as M, type StackDef } from '../../src/data/lake';
import { WATER } from '../../src/data/flora';
import { QUALITY } from '../../src/data/quality';
import { active } from '../../src/core/quality';
import { amaraLevel } from '../../src/world/planets/amara';
import { riverX } from '../../src/world/planets/amaraProps';
import { buildStacks, skerries, stackMirror, stackShape, stackTrees, type StackLook } from '../../src/world/stacks';
import { buildWater, mirrorDrums } from '../../src/world/water';
import type { GroundMap } from '../../src/world/flora/groundMap';

const A = new THREE.Color(0x9a7060), B = new THREE.Color(0xc89c70), def: StackDef = { x: 0, z: 0, r: 12, h: 36, seed: 4 };
const look: StackLook = { rockA: A, rockB: B, top: { color: 0x4c6b34 }, bark: 0x6a4030, canopy: 0xd86a50 };
const lum = (c: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): number => c.getX(i) + c.getY(i) + c.getZ(i);
/** Compile a material's patches against the engine's own shader text, as the renderer would. */
const compiled = (m: THREE.Material): { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> } => {
  const s = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, uniforms: {} as Record<string, { value: unknown }> };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return s;
};

describe('rock stacks in the lake', () => {
  afterEach(() => void (active.q = QUALITY.medium));

  it('a stack is a tower of layered rock: as tall and as wide as asked, closed all round, faces looking outward', () => {
    for (const seed of [1, 4, 8]) {
      const d = { ...def, seed }, { geo, shore, top } = stackShape(d, A, B, true), p = geo.getAttribute('position'), n = geo.getAttribute('normal');
      const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
      expect(box.min.y).toBeCloseTo(-S.under, 5);
      expect(box.max.y).toBeGreaterThan(d.h * 0.97);
      expect(box.max.y).toBeLessThan(d.h * 1.03);
      let inward = 0;
      for (let i = 0; i < p.count; i++) {
        const far = Math.hypot(p.getX(i) - S.lean * p.getY(i), p.getZ(i) - S.lean * p.getY(i));
        expect(far).toBeLessThan(d.r * S.spread[1] * 1.2 + S.lean * d.h);
        // Side faces look away from the middle; only the cap looks up.
        if (p.getY(i) < top.y - 0.5 && p.getY(i) > 0 && n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) < -0.2 * Math.hypot(p.getX(i), p.getZ(i))) inward++;
      }
      expect(inward / p.count).toBeLessThan(0.01);
      // The waterline goes once round, at about the radius asked for.
      expect(shore.length / 2).toBeGreaterThanOrEqual(S.corners[0] * S.edge[0]);
      let turned = 0;
      for (let i = 0; i < shore.length; i += 2) {
        const far = Math.hypot(shore[i], shore[i + 1]), j = (i + 2) % shore.length;
        expect(far).toBeGreaterThan(d.r * S.spread[0] * S.foot * S.squash * 0.9);
        expect(far).toBeLessThan(d.r * S.spread[1] * S.foot * 1.1);
        let step = Math.atan2(shore[j + 1], shore[j]) - Math.atan2(shore[i + 1], shore[i]);
        if (step < -Math.PI) step += Math.PI * 2;
        expect(step).toBeGreaterThan(0);
        turned += step;
      }
      expect(turned).toBeCloseTo(Math.PI * 2, 5);
      expect(top.r).toBeGreaterThan(d.r * 0.12);
      expect(top.r).toBeLessThan(d.r);
    }
  });

  it('the waves have cut the foot back, the foot is wet and dark, and faces that look down are in shade', () => {
    const { geo } = stackShape(def, A, B, true), p = geo.getAttribute('position'), n = geo.getAttribute('normal'), c = geo.getAttribute('color');
    const mean = (pick: (i: number) => boolean, of: (i: number) => number): number => {
      let sum = 0, count = 0;
      for (let i = 0; i < p.count; i++)
        if (pick(i)) {
          sum += of(i);
          count++;
        }
      expect(count).toBeGreaterThan(10);
      return sum / count;
    };
    const far = (i: number): number => Math.hypot(p.getX(i), p.getZ(i)), at = (y: number) => (i: number) => Math.abs(p.getY(i) - y) < 0.01;
    // The foot is cut back: the rock over the water stands further out than the waterline.
    expect(mean(at(0), far)).toBeLessThan(mean(at(S.notch[1]), far) * 0.99);
    expect(mean(at(S.notch[0]), far)).toBeCloseTo(mean(at(0), far), 1);
    const side = (i: number): boolean => Math.abs(n.getY(i)) < 0.3;
    expect(mean((i) => side(i) && p.getY(i) <= S.wet.y && p.getY(i) >= 0, (i) => lum(c, i))).toBeLessThan(mean((i) => side(i) && p.getY(i) > 4, (i) => lum(c, i)) * 0.7);
    expect(mean((i) => n.getY(i) < -0.6 && p.getY(i) > 4, (i) => lum(c, i))).toBeLessThan(mean((i) => side(i) && p.getY(i) > 4, (i) => lum(c, i)) * 0.75);
    // Ledges: some rock looks up below the cap, for moss to lie on.
    let ledges = 0;
    for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.8 && p.getY(i) > 3 && p.getY(i) < def.h * 0.8) ledges++;
    expect(ledges).toBeGreaterThan(20);
  });

  it('the same stack comes out the same every time, no two alike, and coarser on a phone', () => {
    const a = stackShape(def, A, B, true).geo.getAttribute('position'), b = stackShape(def, A, B, true).geo.getAttribute('position');
    expect(Array.from(a.array as Float32Array)).toEqual(Array.from(b.array as Float32Array));
    const other = stackShape({ ...def, seed: 5 }, A, B, true).shore;
    expect(other).not.toEqual(stackShape(def, A, B, true).shore);
    expect(stackShape(def, A, B, false).geo.getAttribute('position').count).toBeLessThan(a.count * 0.6);
    expect(a.count / 3).toBeLessThan(6000);
  });

  it('low rocks lie in the water round the foot, and trees stand on the top', () => {
    for (const d of AMARA_STACKS) {
      const k = skerries(d);
      expect(k.length).toBeGreaterThanOrEqual(S.skerries.n[0]);
      expect(k.length).toBeLessThanOrEqual(S.skerries.n[1]);
      for (const s of k) {
        expect(Math.hypot(s.x, s.z)).toBeGreaterThan(d.r * 1.15);
        expect(s.size * S.skerries.flat).toBeLessThan(d.h * 0.2);
      }
      const { top } = stackShape(d, A, B, true), trees = stackTrees(d, top);
      expect(trees.length).toBeLessThanOrEqual(S.trees.most);
      if (top.r > 2) expect(trees.length).toBeGreaterThanOrEqual(1);
      for (const t of trees) {
        expect(Math.hypot(t.x - top.x, t.z - top.z)).toBeLessThanOrEqual(top.r * S.trees.out + 1e-9);
        expect(t.y).toBeGreaterThan(top.y - 0.4);
        expect(t.y).toBeLessThan(top.y + top.rise);
        expect(t.h).toBeLessThan(d.h);
      }
    }
    // The big ones carry a few trees, the least of them at least one.
    expect(stackTrees(AMARA_STACKS[3], stackShape(AMARA_STACKS[3], A, B, true).top).length).toBeGreaterThanOrEqual(3);
  });

  it("Amara's stacks stand in open water, out of reach, clear of one another, the nearest off the landing site", () => {
    const level = amaraLevel(), w = level.water!, t = level.terrain, clampTo = (v: number): number => Math.max(t.min, Math.min(t.max, v));
    expect(level.stacks!.at).toBe(AMARA_STACKS);
    expect(AMARA_STACKS.length).toBeLessThanOrEqual(M.most);
    AMARA_STACKS.forEach((d, i) => {
      const reach = d.r * S.skerries.out[1] + S.skirt.shelf;
      expect(d.x + reach).toBeLessThan(riverX(d.z) - 12);
      expect(d.x - reach).toBeGreaterThan(w.x0);
      expect(d.z - reach).toBeGreaterThan(w.z0);
      expect(d.z + reach).toBeLessThan(w.z1);
      // The lake bed lies under the water all round it.
      for (let a = 0; a < 8; a++) {
        const x = d.x + Math.cos(a * 0.785) * reach, z = d.z + Math.sin(a * 0.785) * reach, far = Math.hypot(x - clampTo(x), z - clampTo(z));
        expect(t.outer!(x, z, t.height(clampTo(x), clampTo(z)), far)).toBeLessThan(w.y - 1.5);
      }
      for (const o of AMARA_STACKS.slice(i + 1)) expect(Math.hypot(d.x - o.x, d.z - o.z)).toBeGreaterThan((d.r + o.r) * 1.2 + 4);
    });
    const near = Math.min(...AMARA_STACKS.map((d) => Math.hypot(d.x - level.shuttle.x, d.z - level.shuttle.z)));
    expect(near).toBeGreaterThan(40);
    expect(near).toBeLessThan(100);
    // Where the ground used to rise into islets there is now only lake bed.
    for (let x = -280; x < -130; x += 9) for (let z = -120; z < 120; z += 11) expect(t.outer!(x, z, t.height(t.min, clampTo(z)), t.min - x)).toBeLessThan(w.y);
  });

  it('they are drawn as rock, trees and foam: three draw calls, no shadows, foam that fades to nothing at its outer edge', () => {
    const g = buildStacks(AMARA_STACKS, -2, look);
    expect(g.children.map((c) => c.name)).toEqual(['stacks', 'stack-trees', 'stack-foam']);
    const [stone, wood, foam] = g.children as [THREE.Mesh, THREE.InstancedMesh, THREE.Mesh];
    expect(stone.castShadow).toBe(false);
    expect(wood.count).toBe(AMARA_STACKS.reduce((n, d) => n + stackTrees(d, stackShape(d, A, B, true).top).length, 0));
    const box = new THREE.Box3().setFromBufferAttribute(stone.geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(box.min.y).toBeLessThan(-2 - S.under + 0.01);
    expect(box.max.y).toBeGreaterThan(-2 + Math.max(...AMARA_STACKS.map((d) => d.h)) * 0.97);
    const c = foam.geometry.getAttribute('color'), p = foam.geometry.getAttribute('position');
    expect(c.itemSize).toBe(4);
    expect(foam.position.y).toBeGreaterThan(-2);
    expect(foam.renderOrder).toBeGreaterThan(60);
    expect((foam.material as THREE.Material).depthWrite).toBe(false);
    let edge = 0;
    for (let i = 0; i < c.count; i += 3) {
      expect(c.getW(i)).toBeCloseTo(S.skirt.foamAlpha, 5);
      expect(c.getW(i + 2)).toBe(0);
      expect(p.getY(i)).toBe(0);
      edge++;
    }
    expect(edge).toBeGreaterThan(AMARA_STACKS.length * S.corners[0] * S.edge[0]);
    const fs = compiled(foam.material as THREE.Material);
    expect(fs.fragmentShader).toContain('diffuseColor.a *= clamp(1.0 -');
    expect(fs.vertexShader).toContain('vFoamP = (modelMatrix');
    // On a phone: coarser rock and the far mesh of the trees.
    active.q = QUALITY.low;
    const low = buildStacks(AMARA_STACKS, -2, look).children as [THREE.Mesh, THREE.InstancedMesh];
    expect(low[0].geometry.getAttribute('position').count).toBeLessThan(stone.geometry.getAttribute('position').count * 0.7);
    expect(low[1].geometry.getAttribute('position').count).toBeLessThan(wood.geometry.getAttribute('position').count);
  });

  it('the water mirrors them where the quality level allows, and gusts cross it in patches', () => {
    expect(QUALITY.low.waterMirror).toBe(false);
    expect(QUALITY.medium.waterMirror && QUALITY.high.waterMirror).toBe(true);
    const drums = mirrorDrums(AMARA_STACKS);
    expect(drums.length).toBe(M.most);
    AMARA_STACKS.forEach((d, i) => expect(drums[i].toArray()).toEqual([d.x, d.z, d.r * M.drum, d.h + M.crown]));
    expect(mirrorDrums(AMARA_STACKS.slice(0, 3))[3].z).toBe(0);
    const sun = new THREE.Vector3(-0.6, 0.26, -0.5).normalize(), mirror = stackMirror(AMARA_STACKS, look, 'amara', sun);
    const light = (c: THREE.Color): number => c.r + c.g + c.b;
    expect(light(mirror.lit)).toBeGreaterThan(light(mirror.shade) * 1.8);
    expect(light(mirror.shade)).toBeGreaterThan(0.1);
    expect(mirror.top.g).toBeGreaterThan(0.02);
    const map = { height: new THREE.DataTexture(new Float32Array(4), 2, 2), min: -110, size: 220, n: 221 } as unknown as GroundMap, def2 = amaraLevel().water!;
    const plain = compiled(buildWater(def2, map).material as THREE.Material), shown = compiled(buildWater(def2, map, mirror).material as THREE.Material);
    expect(plain.fragmentShader).not.toContain('uStack');
    expect(plain.uniforms.uStack).toBeUndefined();
    expect(shown.fragmentShader).toContain(`uniform vec4 uStack[${M.most}]`);
    expect(shown.fragmentShader).toContain('rw = reflect(vw, nw)');
    expect(shown.fragmentShader).toContain('outgoingLight = mix(outgoingLight, seen, hit);');
    expect((shown.uniforms.uStack.value as THREE.Vector4[]).length).toBe(M.most);
    expect((shown.uniforms.uStackSun.value as THREE.Vector2).length()).toBeCloseTo(1, 6);
    for (const s of [plain, shown]) {
      expect(s.fragmentShader).toContain('waterGust = smoothstep(');
      expect(s.fragmentShader).toContain(`roughness + waterGust * ${WATER.gust.dull.toFixed(2)}`);
      // Every anchor in the engine's shader was found: nothing of the patch is left out.
      expect(s.fragmentShader).not.toContain('#include <roughnessmap_fragment>');
      expect(s.fragmentShader).toContain('normal = surfBump(-vViewPosition, normal, waterG');
    }
    // A patch of wind is tens of metres across, and far water is dull under one rather than rippled.
    expect(1 / WATER.gust.size).toBeGreaterThan(40);
    expect(WATER.gust.from[1]).toBeGreaterThan(WATER.gust.from[0]);
  });
});
