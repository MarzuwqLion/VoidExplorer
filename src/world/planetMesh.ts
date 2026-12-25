import * as THREE from 'three';
import { AIR_SHELL, CLOUD_DRIFT, CLOUD_VEIL, PLANET_BAKE, PLANET_NIGHT, SUN_LIGHT, type PlanetDef } from '../data/planets';
import { active } from '../core/quality';
import { bakePlanet } from './planetBake';
import { AIR_FRAG, AIR_VERT, PLANET_FRAG, PLANET_KIND, PLANET_VERT, RING_FRAG, RING_VERT } from './planetShader';
import { spaceTime } from './star';

/** Where a planet's light comes from, in world space. Shared by reference, so moving the vector moves the light. */
const AT_ORIGIN = new THREE.Vector3();

export interface PlanetView {
  /** Paints the planet's maps. Without one the mesh has no surface to show, which is enough for tests. */
  renderer: THREE.WebGLRenderer | null;
  /** How large it will be seen. */
  as: keyof typeof PLANET_BAKE.size;
  sun?: THREE.Vector3;
}

/** A planet with its painted surface, and air, clouds and rings where it has them. */
export function buildPlanetMesh(p: PlanetDef, view: PlanetView): THREE.Group {
  const g = new THREE.Group(), sun = view.sun ?? AT_ORIGIN, col = (c: number): { value: THREE.Color } => ({ value: new THREE.Color(c) });
  const seg = active.q.id === 'low' ? 40 : 72, light = { uSun: { value: sun }, uSunCol: col(SUN_LIGHT), uRadius: { value: p.size } };
  const air = p.air ?? { color: 0, strength: 0 }, ringN = new THREE.Vector3(0, 1, 0), ring = p.rings ? new THREE.Vector2(p.rings.inner, p.rings.outer) : new THREE.Vector2();
  const maps = bakePlanet(view.renderer, p, PLANET_BAKE.size[view.as][active.q.id]), kind = p.feature ?? 'craters';
  const skin = new THREE.ShaderMaterial({
    uniforms: {
      ...light, uSkin: { value: maps.skin }, uRelief: { value: maps.relief }, uC1: col(p.colors[1]), uC2: col(p.colors[2]), uTime: spaceTime, uVeil: { value: CLOUD_VEIL[kind] ?? 0 }, uDrift: { value: CLOUD_DRIFT },
      uKind: { value: PLANET_KIND[kind] }, uAir: col(air.color), uAirK: { value: air.strength }, uRing: { value: ring }, uRingN: { value: ringN }, uNight: col(PLANET_NIGHT[view.as]),
    },
    vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG,
  });
  skin.addEventListener('dispose', () => maps.dispose());
  const surface = new THREE.Mesh(new THREE.SphereGeometry(p.size, seg, seg * 0.75), skin);
  surface.rotation.z = p.tilt ?? 0;
  surface.name = 'surface';
  g.add(surface);
  if (air.strength > 0) {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(p.size * AIR_SHELL, seg, seg * 0.75),
      new THREE.ShaderMaterial({
        uniforms: { ...light, uAir: col(air.color), uAirK: { value: air.strength }, uEdge: { value: Math.sqrt(1 - 1 / (AIR_SHELL * AIR_SHELL)) } },
        vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
      }),
    );
    shell.name = 'air';
    g.add(shell);
  }
  if (p.rings) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(p.rings.inner, p.rings.outer, 128, 1),
      new THREE.ShaderMaterial({ uniforms: { ...light, uRing: { value: ring }, uColor: col(p.rings.color) }, vertexShader: RING_VERT, fragmentShader: RING_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2 + p.rings.tilt;
    m.name = 'rings';
    // The planet needs the ring plane to shade itself.
    surface.onBeforeRender = () => void ringN.set(0, 0, 1).transformDirection(m.matrixWorld);
    g.add(m);
  }
  return g;
}
