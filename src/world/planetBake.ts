import * as THREE from 'three';
import { PLANET_BAKE, type PlanetDef } from '../data/planets';
import { HEIGHT_BAKE, RELIEF_BAKE, SKIN_BAKE } from './planetPaint';
import { PLANET_KIND } from './planetShader';
import { bakeCube, dirMaterial } from './sky';

/** What a planet's live shader reads: colour and gloss, then slope and what floats above. */
export interface PlanetMaps {
  skin: THREE.CubeTexture | null;
  relief: THREE.CubeTexture | null;
  dispose(): void;
}

/** The painters are kept, with a program for each kind of planet and level of detail, so only the first planet of a kind waits for its program. */
let painters: Record<'skin' | 'height' | 'relief', THREE.ShaderMaterial> | null = null;

function paintersFor(oct: number, kind: number): NonNullable<typeof painters> {
  const paint = () => ({ uC0: new THREE.Color(), uC1: new THREE.Color(), uC2: new THREE.Color(), uRing: new THREE.Vector2(), uSeed: 0 });
  painters ??= { skin: dirMaterial(SKIN_BAKE, paint()), height: dirMaterial(HEIGHT_BAKE, paint()), relief: dirMaterial(RELIEF_BAKE, { uHeight: null, uStep: 0 }) };
  for (const m of [painters.skin, painters.height]) {
    if (m.defines.OCT === oct && m.defines.KIND === kind) continue;
    m.defines = { OCT: oct, KIND: kind };
    m.needsUpdate = true;
  }
  return painters;
}

/** Paint a planet once into cube maps with faces of the given size. Without a renderer there is nothing to paint on. */
export function bakePlanet(r: THREE.WebGLRenderer | null, p: PlanetDef, size: number): PlanetMaps {
  if (!r) return { skin: null, relief: null, dispose: () => undefined };
  const { skin, height, relief } = paintersFor(size >= PLANET_BAKE.fine ? 6 : 5, PLANET_KIND[p.feature ?? 'craters']);
  for (const m of [skin, height]) {
    p.colors.forEach((c, i) => (m.uniforms['uC' + i].value as THREE.Color).set(c));
    (m.uniforms.uRing.value as THREE.Vector2).set(p.rings?.inner ?? 0, p.rings?.outer ?? 0);
    m.uniforms.uSeed.value = p.index * PLANET_BAKE.seed;
    m.uniformsNeedUpdate = true;
  }
  const skinMap = bakeCube(r, skin, size, { bytes: true, keep: true }), heightMap = bakeCube(r, height, size, { keep: true });
  relief.uniforms.uHeight.value = heightMap.texture;
  relief.uniforms.uStep.value = (Math.PI / 2 / size) * PLANET_BAKE.step;
  relief.uniformsNeedUpdate = true;
  const reliefMap = bakeCube(r, relief, size, { bytes: true, keep: true });
  relief.uniforms.uHeight.value = null;
  heightMap.dispose();
  return { skin: skinMap.texture, relief: reliefMap.texture, dispose: () => (skinMap.dispose(), reliefMap.dispose()) };
}
