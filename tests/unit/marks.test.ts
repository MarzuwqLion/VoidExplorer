import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SCAR } from '../../src/data/flora';
import { ACID_LOOK, BLAST_LOOK, FX } from '../../src/data/fx';
import { SPITTER } from '../../src/data/enemies';
import { Scars, scarLevel, scarSpots } from '../../src/world/flora/scars';
import { GroundCover } from '../../src/world/flora/groundCover';
import { terrainMaterial } from '../../src/world/terrainMaterial';
import { smokeTexture } from '../../src/world/fxPools';
import { Fx } from '../../src/world/fx';
import { AcidFumes, acidSplash } from '../../src/world/acidFx';
import { HazardViews } from '../../src/ai/hazardViews';

type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };
/** Run a material's shader patches over the stock shader, as three does before it compiles. */
function patched(m: THREE.Material): Shader {
  const lib = THREE.ShaderLib.standard, s: Shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return s;
}
const light = (fx: Fx): THREE.PointLight => fx.group.children.find((c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).distance === FX.blastLightRange) as THREE.PointLight;
const alive = (fx: Fx): number => {
  const p = (fx.group.children.find((c) => (c as THREE.Points).isPoints && ((c as THREE.Points).material as THREE.Material).type === 'PointsMaterial') as THREE.Points).geometry.attributes.position;
  let n = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > -9000) n++;
  return n;
};

describe('marks in the grass', () => {
  it('grass drops fast, stays down, then stands back up', () => {
    for (const kind of ['acid', 'burn'] as const) {
      const K = SCAR[kind], end = SCAR.down + K.hold + K.back;
      expect(scarLevel(kind, 0)).toBe(0);
      expect(scarLevel(kind, SCAR.down / 2)).toBeCloseTo(0.5, 5);
      expect(scarLevel(kind, SCAR.down)).toBe(1);
      expect(scarLevel(kind, SCAR.down + K.hold)).toBe(1);
      expect(scarLevel(kind, SCAR.down + K.hold + K.back / 2)).toBeCloseTo(0.5, 5);
      expect(scarLevel(kind, end)).toBe(0);
      expect(scarLevel(kind, end + 100)).toBe(0);
    }
    // Acid outlasts its pool, and a burn outlasts acid.
    expect(SCAR.down + SCAR.acid.hold).toBeGreaterThan(SPITTER.poolTime);
    expect(SCAR.burn.hold).toBeGreaterThan(SCAR.acid.hold);
  });
  it('writes each mark for the shaders, burns with a negative radius', () => {
    const s = new Scars();
    expect(scarSpots.value.every((v) => v.w === 0)).toBe(true);
    s.add(3, -4, 2.5, 'acid');
    s.add(10, 20, 2, 'burn');
    s.update(SCAR.down);
    expect(scarSpots.value[0].toArray()).toEqual([3, -4, 2.5, 1]);
    expect(scarSpots.value[1].toArray()).toEqual([10, 20, -2, 1]);
    expect(scarSpots.value[2].w).toBe(0);
    // The acid mark heals first; the burn moves up and the rest is cleared.
    s.update(SCAR.acid.hold + SCAR.acid.back);
    expect(s.count).toBe(1);
    expect(scarSpots.value[0].z).toBe(-2);
    expect(scarSpots.value[1].w).toBe(0);
    s.update(SCAR.burn.hold + SCAR.burn.back);
    expect(s.count).toBe(0);
    expect(scarSpots.value.every((v) => v.w === 0)).toBe(true);
  });
  it('never holds more than the shaders read, and drops the mark that has healed furthest', () => {
    const s = new Scars();
    s.add(0, 0, 2, 'acid');
    s.update(SCAR.down + SCAR.acid.hold + SCAR.acid.back * 0.9);
    for (let i = 1; i <= SCAR.max; i++) s.add(i, 0, 2, 'burn');
    expect(s.count).toBe(SCAR.max);
    expect(scarSpots.value.map((v) => v.x)).toEqual(Array.from({ length: SCAR.max }, (_, i) => i + 1));
    expect(scarSpots.value.length).toBe(SCAR.max);
  });
  it('a new scene starts with clean ground', () => {
    new Scars().add(1, 1, 2, 'burn');
    new Scars();
    expect(scarSpots.value.every((v) => v.w === 0)).toBe(true);
  });
  it('grass and ground both read the marks', () => {
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1), map = { height: tex, color: tex, grow: tex, min: 0, size: 10, n: 1 };
    const geo = new THREE.PlaneGeometry(1, 1);
    for (const blades of [true, false]) {
      const s = patched(new GroundCover(geo, map as never, { count: 4, range: 5, size: [0.3, 0.6], sway: 0.1, clear: 0, seed: 1, blades }).mesh.material as THREE.Material);
      expect(s.uniforms.uScar).toBe(scarSpots);
      expect(s.vertexShader).toContain(`uniform vec4 uScar[${SCAR.max}]`);
      // Blades lie down and change colour; flowers and ferns shrink away.
      expect(s.vertexShader.startsWith('#define COVER_SHRINKS')).toBe(!blades);
      expect(s.fragmentShader.includes('vScar')).toBe(blades);
    }
    const t = patched(terrainMaterial(['soil', 'snow', 'rock']));
    expect(t.uniforms.uScar).toBe(scarSpots);
    expect(t.fragmentShader).toContain(`uScar[${SCAR.max}]`);
    expect(t.fragmentShader).toContain('uScar[i]');
  });
});

describe('blast', () => {
  it('thick smoke is denser than thin wisps, and each is drawn once', () => {
    const thin = smokeTexture(), thick = smokeTexture(true);
    expect(thin).not.toBe(thick);
    expect(smokeTexture()).toBe(thin);
    expect(smokeTexture(true)).toBe(thick);
    const mean = (t: THREE.DataTexture): number => {
      const px = t.image.data as Uint8Array;
      let sum = 0;
      for (let i = 3; i < px.length; i += 4) sum += px[i];
      return sum / (px.length / 4) / 255;
    };
    expect(mean(thick)).toBeGreaterThan(mean(thin) * 1.5);
    // Still clear at the edge of each of its four puffs.
    const n = thick.image.width, px = thick.image.data as Uint8Array;
    for (let i = 0; i < n; i++) expect(px[i * 4 + 3] + px[(i * n) * 4 + 3] + px[(i * n + n / 2) * 4 + 3]).toBe(0);
  });
  it('fires the main ball at once and the smaller ones after it', () => {
    const fx = new Fx(() => 0), m = new THREE.Matrix4(), size = (i: number): number => {
      fx.fire.mesh.getMatrixAt(i, m);
      return m.elements[0];
    };
    fx.blast(new THREE.Vector3(0, 0, 0));
    fx.update(BLAST_LOOK.lobes.gap * 0.5);
    expect(fx.fire.mesh.visible).toBe(true);
    expect(size(0)).toBeGreaterThan(0.2);
    for (let i = 1; i <= BLAST_LOOK.lobes.n; i++) expect(size(i)).toBe(0);
    fx.update(BLAST_LOOK.lobes.gap * (BLAST_LOOK.lobes.n + 0.5));
    for (let i = 1; i <= BLAST_LOOK.lobes.n; i++) {
      expect(size(i)).toBeGreaterThan(0.1);
      expect(size(i)).toBeLessThan(size(0));
    }
    expect(FX.maxFireballs).toBeGreaterThanOrEqual((BLAST_LOOK.lobes.n + 1) * 4);
  });
  it('leaves thick smoke that outlasts the fire, and lights its surroundings for a moment', () => {
    const fx = new Fx(() => 0);
    expect(fx.billow.points.visible).toBe(false);
    fx.blast(new THREE.Vector3(0, 0, 0), 0xffffff);
    fx.update(0.02);
    expect(fx.billow.points.visible).toBe(true);
    expect(light(fx).intensity).toBeGreaterThan(FX.blastLight * 0.5);
    expect(light(fx).color.getHex()).toBe(0xffa050);
    for (let t = 0; t < FX.fireballLife + 0.3; t += 0.05) fx.update(0.05);
    expect(fx.fire.mesh.visible).toBe(false);
    expect(light(fx).intensity).toBe(0);
    expect(fx.billow.points.visible).toBe(true);
    for (let t = 0; t < BLAST_LOOK.smoke.life * 1.3; t += 0.05) fx.update(0.05);
    expect(fx.billow.points.visible).toBe(false);
    expect(BLAST_LOOK.smoke.n + BLAST_LOOK.smoke.lit).toBeLessThanOrEqual(BLAST_LOOK.maxPuffs / 4);
  });
});

describe('drawing order', () => {
  it('effects are drawn after the other see-through things of a level, and before water and mist', () => {
    // Snow drifts, ice and glass keep rank 0. Without a later rank a far drift was painted over a near fireball.
    const fx = new Fx(() => 0);
    for (const o of fx.group.children) {
      expect(o.renderOrder, o.type).toBeGreaterThan(0);
      expect(o.renderOrder, o.type).toBeLessThan(50);
    }
    expect(fx.fire.mesh.renderOrder).toBe(FX.order);
    expect(fx.billow.points.renderOrder).toBe(FX.order);
    expect(fx.decals.mesh.renderOrder).toBeLessThan(FX.order);
    const hz = new HazardViews({ proj: { lobs: [], pools: [], mortars: [] }, pickups: [] } as never);
    for (const o of hz.group.children) expect(o.renderOrder, o.type).toBe(FX.order);
  });
});

describe('acid', () => {
  it('lands with a crown of drops, vapour and a flash of its own colour', () => {
    const fx = new Fx(() => 0), S = ACID_LOOK.splash;
    acidSplash(fx, { x: 2, y: 0, z: 3 }, SPITTER.radius);
    expect(alive(fx)).toBe(S.crown + S.jet);
    fx.update(0.02);
    expect(fx.smoke.points.visible).toBe(true);
    expect(light(fx).intensity).toBeGreaterThan(S.power * 0.5);
    expect(light(fx).color.g).toBeGreaterThan(light(fx).color.r);
    expect(light(fx).position.x).toBe(2);
    for (let t = 0; t < S.time + 0.1; t += 0.02) fx.update(0.02);
    expect(light(fx).intensity).toBe(0);
  });
  it('a pool fumes and spits while it lasts, less as it dries, and a dry one does nothing', () => {
    const run = (age: number): number => {
      const fx = new Fx(() => 0), fumes = new AcidFumes(), pool = { x: 0, y: 0, z: 0, r: SPITTER.radius, t: age };
      let drops = 0;
      const fling = fx.fling.bind(fx);
      fx.fling = (...a) => {
        drops++;
        fling(...a);
      };
      for (let i = 0; i < 120; i++) fumes.update(fx, 1 / 60, [pool], [], SPITTER.poolTime);
      return drops;
    };
    const fresh = run(0), late = run(SPITTER.poolTime - 0.3), dry = run(SPITTER.poolTime);
    expect(fresh).toBeGreaterThan(ACID_LOOK.hop.rate);
    expect(late).toBeLessThan(fresh);
    expect(dry).toBe(0);
  });
  it('a shot in flight trails vapour', () => {
    const fx = new Fx(() => 0), fumes = new AcidFumes();
    fumes.update(fx, ACID_LOOK.trail * 0.5, [], [{ pos: new THREE.Vector3(0, 3, 0) }], SPITTER.poolTime);
    fx.update(0.01);
    expect(fx.smoke.points.visible).toBe(false);
    fumes.update(fx, ACID_LOOK.trail, [], [{ pos: new THREE.Vector3(0, 3, 0) }], SPITTER.poolTime);
    fx.update(0.01);
    expect(fx.smoke.points.visible).toBe(true);
  });
});
