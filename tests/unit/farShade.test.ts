import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FAR_SHADE as F, SKIES } from '../../src/data/skies';
import { QUALITY } from '../../src/data/quality';
import { active } from '../../src/core/quality';
import { FarShadow, farBox, farProxy, farShade, installFarShade, patchLights, setFarShade } from '../../src/world/farShade';
import { LodField } from '../../src/world/flora/lodField';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';

const FAR = 1 << F.layer, SHADOW_LINE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ],';
const count = (s: string, part: string): number => s.split(part).length - 1;
const sunOf = (p: 'amara' | 'korr'): THREE.Vector3 => new THREE.Vector3(...SKIES[p].sunDir).normalize();

describe('far shadows', () => {
  afterEach(() => {
    active.q = QUALITY.medium;
    setFarShade(false);
  });

  it("are worked into the engine's code for the sun, once, and nowhere else", () => {
    const before = THREE.ShaderChunk.lights_fragment_begin, after = patchLights(before);
    expect(count(before, SHADOW_LINE)).toBe(1);
    // The engine's own line is kept for when the far map is off, for a second sun of another kind, and for a lone sun.
    expect(count(after, SHADOW_LINE)).toBe(3);
    expect(after).toContain('#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )');
    expect(after).toContain('getShadow( directionalShadowMap[ 1 ], farSun.shadowMapSize');
    expect(after).toContain('texture( directionalShadowMap[ 1 ], farTo )');
    // The sun that only carries the map gives no light and is not worked out.
    expect(after).toMatch(/if \( farShadeLook\.x < 0\.5 \)\s+#endif\s+RE_Direct\(/);
    // Only the loop over suns is touched: point and spot lights read as before.
    const at = before.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), end = before.indexOf('#pragma unroll_loop_end', at);
    expect(at).toBeGreaterThan(0);
    expect(after.slice(0, at)).toBe(before.slice(0, at));
    expect(after.endsWith(before.slice(end))).toBe(true);
    // The loop is still one the engine can unroll, and a second patch, or an engine that has changed, is refused.
    expect(after).toMatch(/#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \) \{[\s\S]+?\}\s+#pragma unroll_loop_end/);
    expect(() => patchLights(after)).toThrow();
    expect(() => patchLights('void main() {}')).toThrow();
  });

  it('install once; one switch reaches every lit material', () => {
    installFarShade();
    const once = THREE.ShaderChunk.lights_fragment_begin;
    installFarShade();
    expect(THREE.ShaderChunk.lights_fragment_begin).toBe(once);
    expect(count(THREE.ShaderChunk.lights_pars_begin, 'uniform vec4 farShadeLook;')).toBe(1);
    const lib = THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, THREE.IUniform> }>;
    for (const id of ['standard', 'physical', 'lambert', 'phong']) expect(lib[id].uniforms.farShadeLook).toBe(farShade.look);
    expect(lib.basic.uniforms.farShadeLook).toBeUndefined();
    // A material copies the list but shares the value, so a later write is seen by all.
    const copy = THREE.UniformsUtils.clone(lib.standard.uniforms).farShadeLook.value as { x: number };
    expect(farShade.look.value.x).toBe(0);
    setFarShade(true);
    expect(copy.x).toBe(1);
    setFarShade(false);
    expect(copy.x).toBe(0);
    expect(farShade.look.value.y).toBeLessThan(farShade.look.value.z);
    expect(farShade.look.value.z).toBeLessThan(1);
  });

  it("the map is fitted round the whole place as each planet's sun sees it", () => {
    for (const [planet, level] of [['amara', amaraLevel()], ['korr', korrLevel()]] as const) {
      const T = level.terrain, box = farBox(T), far = new FarShadow(sunOf(planet), 2048, box), l = far.light, c = l.shadow.camera;
      expect(l.intensity).toBe(0);
      expect(l.castShadow).toBe(true);
      expect(l.shadow.autoUpdate).toBe(false);
      expect(l.shadow.needsUpdate).toBe(true);
      expect(c.layers.mask).toBe(FAR);
      l.updateMatrixWorld();
      l.target.updateMatrixWorld();
      l.shadow.updateMatrices(l);
      // The light looks down the sun's rays.
      const look = c.getWorldDirection(new THREE.Vector3());
      expect(look.dot(sunOf(planet))).toBeCloseTo(-1, 5);
      const v = new THREE.Vector4();
      for (const x of [T.min, 0, T.max])
        for (const y of [box.low, 0, box.high])
          for (const z of [T.min, 0, T.max]) {
            v.set(x, y, z, 1).applyMatrix4(l.shadow.matrix);
            for (const k of [v.x / v.w, v.y / v.w, v.z / v.w]) {
              expect(k).toBeGreaterThan(0);
              expect(k).toBeLessThan(1);
            }
          }
      // And not much wider than it need be: a texel is under a fifth of a metre across at the medium level.
      expect((c.right - c.left) / 2048).toBeLessThan(0.2);
      expect((c.top - c.bottom) / 2048).toBeLessThan(0.2);
      expect(c.far - c.near).toBeLessThan(700);
      // All the ground is inside, with room under it and for the tallest tree or mast over it.
      for (let x = T.min; x <= T.max; x += 5)
        for (let z = T.min; z <= T.max; z += 5) {
          const g = T.height(x, z);
          expect(g - 2).toBeGreaterThan(box.low);
          expect(g + 15).toBeLessThan(box.high);
        }
      far.dispose();
    }
  });

  it('the low and medium maps are read once per pixel and the high one five times', () => {
    const sun = sunOf('amara'), box = { min: -110, max: 110, low: -10, high: 60 };
    expect(QUALITY.low.farShadow).toBeLessThan(F.plainBelow);
    expect(QUALITY.medium.farShadow).toBeLessThan(F.plainBelow);
    expect(QUALITY.high.farShadow).toBeGreaterThanOrEqual(F.plainBelow);
    expect(QUALITY.high.farShadow).toBeGreaterThan(QUALITY.medium.farShadow);
    expect(new FarShadow(sun, QUALITY.low.farShadow, box).light.shadow.radius).toBe(0);
    expect(new FarShadow(sun, QUALITY.medium.farShadow, box).light.shadow.radius).toBe(0);
    expect(new FarShadow(sun, QUALITY.high.farShadow, box).light.shadow.radius).toBe(F.radius);
    for (const q of Object.values(QUALITY)) expect(new FarShadow(sun, q.farShadow, box).light.shadow.mapSize.x).toBe(q.farShadow);
  });

  it('only what stands still is marked for the far map', () => {
    const far = new FarShadow(sunOf('amara'), 1024, { min: -110, max: 110, low: -10, high: 60 });
    const mesh = (casts: boolean): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
      m.castShadow = casts;
      return m;
    };
    const scene = new THREE.Scene(), house = mesh(true), ground = mesh(false), person = new THREE.Group(), body = mesh(true), nest = new THREE.Group(), rock = mesh(true), swapped = mesh(true);
    person.add(body);
    nest.add(rock);
    swapped.userData.swapped = true;
    const leafy = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    leafy.shadowSide = THREE.DoubleSide;
    const standIn = farProxy(new THREE.BoxGeometry(), [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(4, 0, 0)], leafy);
    scene.add(house, ground, person, nest, swapped, standIn);
    far.light.shadow.needsUpdate = false;
    expect(far.mark(scene, [person])).toBe(2);
    expect(house.layers.mask).toBe(1 | FAR);
    expect(rock.layers.mask).toBe(1 | FAR);
    // Still drawn by the game's camera, which looks at layer 0.
    expect(house.layers.test(new THREE.Camera().layers)).toBe(true);
    for (const o of [ground, body, swapped]) expect(o.layers.mask).toBe(1);
    // The map is drawn again with what was marked, and marking twice changes nothing.
    expect(far.light.shadow.needsUpdate).toBe(true);
    expect(far.mark(scene, [person])).toBe(0);
    // A stand-in is seen by the far map's camera alone.
    expect(standIn.layers.mask).toBe(FAR);
    expect(standIn.count).toBe(2);
    expect(standIn.castShadow).toBe(true);
    expect(standIn.layers.test(new THREE.Camera().layers)).toBe(false);
    expect(standIn.layers.test(far.light.shadow.camera.layers)).toBe(true);
    // It shows the sun the faces its field shows: both sides of a leaf, the usual side of a rock. One material serves all alike.
    const sides = (o: THREE.Mesh): [THREE.Side, THREE.Side | null] => [(o.material as THREE.Material).side, (o.material as THREE.Material).shadowSide];
    expect(sides(standIn)).toEqual([THREE.DoubleSide, THREE.DoubleSide]);
    const stone = farProxy(new THREE.BoxGeometry(), [new THREE.Matrix4()], new THREE.MeshStandardMaterial());
    expect(sides(stone)).toEqual([THREE.FrontSide, null]);
    expect(farProxy(new THREE.BoxGeometry(), [new THREE.Matrix4()], leafy).material).toBe(standIn.material);
    expect(stone.material).not.toBe(standIn.material);
    const m = new THREE.Matrix4();
    standIn.getMatrixAt(1, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).x).toBe(4);
  });

  it('a field that swaps meshes by distance brings a stand-in with every copy', () => {
    const geos = [new THREE.BoxGeometry(), new THREE.BoxGeometry(), new THREE.BoxGeometry()];
    const items = Array.from({ length: 7 }, (_, i) => ({ m: new THREE.Matrix4().makeTranslation(i * 30, 0, 0), r: 1, y: 1 }));
    const proxies = (f: LodField): THREE.InstancedMesh[] => f.group.children.filter((c) => c.name === 'far-proxy') as THREE.InstancedMesh[];
    const field = new LodField(geos, new THREE.MeshBasicMaterial(), items, [20, 60], 200), p = proxies(field);
    expect(p).toHaveLength(1);
    expect(p[0].count).toBe(7);
    // The simplest mesh that still throws a shadow.
    expect(p[0].geometry).toBe(geos[1]);
    for (const c of field.group.children) if (c !== p[0]) expect(c.userData.swapped).toBe(true);
    // Not for fields that throw no shadows, nor where the far map is off.
    expect(proxies(new LodField(geos, new THREE.MeshBasicMaterial(), items, [20, 60], 200, false))).toHaveLength(0);
    active.q = { ...QUALITY.medium, farShadow: 0 };
    expect(proxies(new LodField(geos, new THREE.MeshBasicMaterial(), items, [20, 60], 200))).toHaveLength(0);
  });
});
