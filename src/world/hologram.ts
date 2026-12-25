import * as THREE from 'three';
import { HOLO } from '../data/ambience';
import { PLANETS } from '../data/planets';

/** Light projected into the air: bright at the rim, faint inside, with fine scan lines and a slow flicker. */
function light(color: number, core: number, time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uCore: { value: core }, uTime: time, uGain: { value: HOLO.gain } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uColor; uniform float uCore, uTime, uGain; varying vec3 vN; varying vec3 vV; varying float vY;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8), scan = 0.72 + 0.28 * sin(vY * 520.0 - uTime * 5.0), flick = 0.94 + 0.06 * sin(uTime * 23.0) * sin(uTime * 7.3);
  gl_FragColor = vec4(uColor * (uCore + rim) * scan * flick * uGain, 1.0);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

/** Small holographic model of the system for the map table: orbits, planets, the star and the beam that carries them. */
export function buildHologram(time: { value: number }): THREE.Group {
  const g = new THREE.Group(), scale = HOLO.radius / Math.max(...PLANETS.map((p) => p.orbit)), glow = (c: number, core: number) => light(c, core, time);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), glow(HOLO.star, 1.1)));
  const orbit = new THREE.MeshBasicMaterial({ color: HOLO.orbit, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mats = { land: glow(HOLO.landing, 0.55), far: glow(HOLO.planet, 0.35) };
  for (const p of PLANETS) {
    const r = p.orbit * scale + 0.1, ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.004, r + 0.004, 96), orbit);
    ring.rotation.x = -Math.PI / 2;
    const s = 0.014 + p.size * 0.0052, m = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 12), p.landing.viable ? mats.land : mats.far);
    m.position.set(Math.cos(p.phase) * r, 0, Math.sin(p.phase) * r);
    g.add(ring, m);
    if (p.rings) {
      const hoop = new THREE.Mesh(new THREE.RingGeometry(s * 1.4, s * 2.2, 32), orbit);
      hoop.position.copy(m.position);
      hoop.rotation.x = -Math.PI / 2 + p.rings.tilt;
      g.add(hoop);
    }
    if (p.landing.viable) {
      const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.16, 6), mats.land);
      mark.position.copy(m.position).y += 0.11;
      g.add(mark);
    }
  }
  return g;
}

/** Faint cone of light rising from the glass. It does not turn with the model. */
export function hologramBeam(height: number, time: { value: number }): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(HOLO.radius * 1.12, HOLO.radius * 0.72, height, 48, 1, true).translate(0, height / 2, 0),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(HOLO.beam) }, uTime: time },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  float a = pow(1.0 - vUv.y, 1.6) * pow(abs(dot(normalize(vN), normalize(vV))), 1.3), ray = 0.65 + 0.35 * sin(vUv.x * 150.0 + sin(uTime * 0.4) * 3.0) * sin(vUv.x * 61.0 - uTime * 0.3);
  gl_FragColor = vec4(uColor * a * ray, 1.0);
}`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }),
  );
  m.name = 'beam';
  return m;
}
