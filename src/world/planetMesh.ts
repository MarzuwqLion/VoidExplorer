import * as THREE from 'three';
import { AIR_SHELL, SUN_LIGHT, type PlanetDef } from '../data/planets';
import { active } from '../core/quality';
import { AIR_FRAG, AIR_VERT, PLANET_FRAG, PLANET_KIND, PLANET_VERT, RING_FRAG, RING_VERT } from './planetShader';
import { spaceTime } from './star';

/** Where a planet's light comes from, in world space. Shared by reference, so moving the vector moves the light. */
const AT_ORIGIN = new THREE.Vector3();

/** A planet painted by its surface shader, with air, clouds and rings where it has them. */
export function buildPlanetMesh(p: PlanetDef, sun: THREE.Vector3 = AT_ORIGIN): THREE.Group {
  const g = new THREE.Group(), col = (c: number): { value: THREE.Color } => ({ value: new THREE.Color(c) });
  const seg = active.q.id === 'low' ? 40 : 72, light = { uSun: { value: sun }, uSunCol: col(SUN_LIGHT), uRadius: { value: p.size } };
  const air = p.air ?? { color: 0, strength: 0 }, ringN = new THREE.Vector3(0, 1, 0), ring = p.rings ? new THREE.Vector2(p.rings.inner, p.rings.outer) : new THREE.Vector2();
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(p.size, seg, seg * 0.75),
    new THREE.ShaderMaterial({
      defines: { OCT: active.q.id === 'low' ? 4 : 6 },
      uniforms: {
        ...light, uC0: col(p.colors[0]), uC1: col(p.colors[1]), uC2: col(p.colors[2]), uSeed: { value: p.index * 3.7 }, uTime: spaceTime,
        uKind: { value: PLANET_KIND[p.feature ?? 'craters'] }, uAir: col(air.color), uAirK: { value: air.strength }, uRing: { value: ring }, uRingN: { value: ringN },
      },
      vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG,
    }),
  );
  surface.rotation.z = p.tilt ?? 0;
  surface.name = 'surface';
  g.add(surface);
  if (air.strength > 0) {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(p.size * AIR_SHELL, seg, seg * 0.75),
      new THREE.ShaderMaterial({
        uniforms: { ...light, uAir: col(air.color), uAirK: { value: air.strength }, uEdge: { value: Math.sqrt(1 - 1 / (AIR_SHELL * AIR_SHELL)) } },
        vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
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
