import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHAFT_SHADE } from '../../src/data/ambience';
import { QUALITY } from '../../src/data/quality';
import { LIGHTS, SKIES } from '../../src/data/skies';
import { cloudLightAt, cloudShade, driftCloudShade, installCloudShade, setCloudShade } from '../../src/world/cloudShade';
import { cubeDome, sunDirection } from '../../src/world/sky';
import { AURORA_BAKE_FRAG, CLOUD_BAKE_FRAG, CLOUD_RING, SKY_BAKE_FRAG } from '../../src/world/skyShader';
import { swayTime } from '../../src/world/sway';

const count = (text: string, part: string): number => text.split(part).length - 1;
const amara = LIGHTS.amara.cloudShade!, sun = sunDirection(SKIES.amara);

describe('cloud shadows on the ground', () => {
  afterEach(() => setCloudShade(null));

  it('are patched into the sun light of every lit material, once', () => {
    installCloudShade();
    installCloudShade();
    const C = THREE.ShaderChunk;
    expect(count(C.lights_pars_begin, 'uniform vec4 cloudLook;')).toBe(1);
    expect(count(C.lights_fragment_begin, 'float cloudLit = cloudLight( geometryPosition );')).toBe(1);
    expect(count(C.lights_fragment_begin, 'directLight.color *= cloudLit;')).toBe(1);
    // The shade is taken before the light is used, and only by the sun's kind of light.
    const at = C.lights_fragment_begin.indexOf('directLight.color *= cloudLit;');
    expect(at).toBeGreaterThan(C.lights_fragment_begin.indexOf('getDirectionalLightInfo( directionalLight, directLight );'));
    expect(at).toBeLessThan(C.lights_fragment_begin.indexOf('RE_Direct( directLight', at));
    expect(C.lights_fragment_begin.indexOf('getPointLightInfo')).toBeLessThan(C.lights_fragment_begin.indexOf('float cloudLit'));
    // One set of values reaches every material: copies made for a material still point at it.
    for (const id of ['standard', 'physical', 'lambert', 'phong'] as const) {
      const copy = THREE.UniformsUtils.clone(THREE.ShaderLib[id].uniforms);
      expect(copy.cloudLook.value).toBe(cloudShade.look.value);
      expect(copy.cloudDrift.value).toBe(cloudShade.drift.value);
    }
    expect(THREE.ShaderLib.basic.uniforms.cloudLook).toBeUndefined();
  });

  it('take nothing away where there are none: indoors, in space, on Korr and on phones', () => {
    setCloudShade(null);
    for (let i = 0; i < 50; i++) expect(cloudLightAt(i * 37.1, 2, i * -19.3)).toBe(1);
    expect(LIGHTS.korr.cloudShade).toBeNull();
    expect(QUALITY.low.cloudShadows).toBe(false);
    expect(QUALITY.medium.cloudShadows).toBe(true);
    expect(QUALITY.high.cloudShadows).toBe(true);
  });

  it("leave most of Amara in the sun, with real shade in between, and never take all the light", () => {
    setCloudShade(amara, sun);
    let lit = 0, shaded = 0, n = 0, low = 1;
    for (let x = -150; x <= 150; x += 6)
      for (let z = -150; z <= 150; z += 6) {
        const v = cloudLightAt(x, 0, z);
        expect(v).toBeLessThanOrEqual(1);
        expect(v).toBeGreaterThanOrEqual(1 - amara.strength - 1e-9);
        n++;
        if (v > 0.97) lit++;
        if (v < 0.7) shaded++;
        low = Math.min(low, v);
      }
    expect(lit / n).toBeGreaterThan(0.45);
    expect(shaded / n).toBeGreaterThan(0.08);
    expect(shaded / n).toBeLessThan(0.4);
    expect(low).toBeGreaterThanOrEqual(0.2);
    // Beams of sunlight and the sun's rays fade under a cloud, and do not go out.
    expect(SHAFT_SHADE).toBeGreaterThan(0.1);
    expect(SHAFT_SHADE).toBeLessThan(0.6);
    // A shadow is wider than a building and much smaller than the map.
    expect(amara.size).toBeGreaterThan(40);
    expect(amara.size).toBeLessThan(200);
  });

  it('drift with the wind', () => {
    setCloudShade(amara, sun);
    const before = [[10, 20], [-64, 33], [120, -85]].map(([x, z]) => cloudLightAt(x, 0, z));
    driftCloudShade(12);
    const after = [[10, 20], [-64, 33], [120, -85]].map(([x, z]) => cloudLightAt(x + amara.wind[0] * 12, 0, z + amara.wind[1] * 12));
    after.forEach((v, i) => expect(v).toBeCloseTo(before[i], 6));
    // Fast enough to see cross a meadow, slow enough to be weather and not a strobe.
    const speed = Math.hypot(...amara.wind);
    expect(speed).toBeGreaterThan(2);
    expect(speed).toBeLessThan(12);
  });

  it('lean away from the sun: every point along one ray of sunlight is under the same cloud', () => {
    setCloudShade(amara, sun);
    for (const [x, z] of [[0, 0], [35, 50], [-30, -60], [70, 5]]) {
      const ground = cloudLightAt(x, 0, z);
      for (const s of [8, 25, 60]) expect(cloudLightAt(x + sun.x * s, sun.y * s, z + sun.z * s)).toBeCloseTo(ground, 6);
    }
  });
});

describe('drifting clouds in the sky', () => {
  it('the baked sky leaves its clouds and aurora out and says where it is open to them', () => {
    expect(SKY_BAKE_FRAG).not.toContain('cloudAt');
    expect(SKY_BAKE_FRAG).not.toContain('uAurora');
    expect(AURORA_BAKE_FRAG).toContain('uAurora');
    // Stored as a square root, which the dome undoes.
    expect(AURORA_BAKE_FRAG).toContain('sqrt(a)');
    expect(SKY_BAKE_FRAG).toContain('open *= 1.0 - m;');
    expect(SKY_BAKE_FRAG).toContain('gl_FragColor = vec4(col, open);');
    expect(CLOUD_BAKE_FRAG).toContain('float cloudAt(vec2 p)');
    // The field holds what the light needs for any sun direction: the cloud, how much more than around it, and which way it thickens.
    expect(CLOUD_BAKE_FRAG).toContain('gl_FragColor = vec4(n + dither, n - mean + 0.5 + dither, lean + 0.5 + dither);');
    expect(CLOUD_RING.count).toBeGreaterThanOrEqual(4);
    expect(CLOUD_RING.reach).toBeCloseTo(0.16, 6);
    // High wisps stay in the baked sky, behind the clouds that drift.
    expect(SKY_BAKE_FRAG).toContain('uWisps');
    expect(SKY_BAKE_FRAG.indexOf('uWisps);')).toBeLessThan(SKY_BAKE_FRAG.indexOf('float open = 1.0;'));
  });

  it('the dome turns the cloud layer with the wind clock and lights it toward the sun as it goes', () => {
    const cube = new THREE.CubeTexture(), field = new THREE.CubeTexture();
    for (const planet of ['amara', 'korr'] as const) {
      const look = SKIES[planet].clouds, m = cubeDome(cube, { dir: sunDirection(SKIES[planet]), color: SKIES[planet].sunColor, size: SKIES[planet].sunSize }, { field, look }).material as THREE.ShaderMaterial;
      expect(m.defines.CLOUDS).toBe(1);
      expect(m.uniforms.uTime).toBe(swayTime);
      expect(m.uniforms.uCloud.value).toBe(field);
      const v = m.uniforms.uCloudLook.value as THREE.Vector2;
      expect(v.x).toBe(look.cover);
      expect(v.y).toBeCloseTo((look.drift * Math.PI) / 180, 9);
      // A full turn takes many minutes: the sky lives, and nobody sees it spin.
      expect(360 / look.drift).toBeGreaterThan(8 * 60);
      expect(360 / look.drift).toBeLessThan(40 * 60);
      expect(m.fragmentShader).toContain('toSun = vec2(sun.x * ca - sun.y * sa, sun.x * sa + sun.y * ca)');
      expect(m.fragmentShader).toContain('(k.g - 0.5 - dot(k.ba - 0.5, toSun)) * 5.0');
      // Clouds and the aurora stay behind the far ridges.
      expect(count(m.fragmentShader, '* back.a')).toBe(2);
    }
  });

  it("Korr's aurora sways and shimmers on the same clock, and Amara has none", () => {
    const cube = new THREE.CubeTexture(), field = new THREE.CubeTexture(), look = SKIES.korr.aurora!;
    const m = cubeDome(cube, undefined, { field, look: SKIES.korr.clouds }, { field, look }).material as THREE.ShaderMaterial;
    expect(m.defines.AURORA).toBe(1);
    expect(m.uniforms.uAur.value).toBe(field);
    expect((m.uniforms.uAurLook.value as THREE.Vector3).toArray()).toEqual([look.sway, look.pace, look.shimmer]);
    expect(m.fragmentShader).toContain('c += au * au');
    // The aurora is behind the clouds: it is added first.
    expect(m.fragmentShader.indexOf('c += au * au')).toBeLessThan(m.fragmentShader.indexOf('uCloudLook.x + 0.22'));
    // A sway is a small part of the gap between two curtains, and the shimmer never puts a curtain out.
    expect(look.sway).toBeGreaterThan(0.02);
    expect(look.sway).toBeLessThan(0.25);
    expect(look.shimmer).toBeGreaterThan(0);
    expect(look.shimmer).toBeLessThan(0.6);
    expect(SKIES.amara.aurora).toBeNull();
  });

  it('a dome without clouds, as in space, is unchanged', () => {
    const m = cubeDome(new THREE.CubeTexture()).material as THREE.ShaderMaterial;
    expect(m.defines.CLOUDS).toBeUndefined();
    expect(m.defines.AURORA).toBeUndefined();
    expect(m.uniforms.uCloud.value).toBeNull();
  });
});
