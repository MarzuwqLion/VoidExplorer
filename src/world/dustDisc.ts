import * as THREE from 'three';
import { valueNoise, Rng } from '../core/rng';
import { active } from '../core/quality';
import { PLANETS } from '../data/planets';
import { MAP_DUST } from '../data/systemMap';
import { NOISE_GLSL } from './skyShader';

/** How much dust lies at each distance from the star, 0 to 1: many fine rings, swept clear along every planet's orbit. */
export function dustProfile(steps = MAP_DUST.steps): Float32Array {
  const D = MAP_DUST, out = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const r = D.inner + ((D.outer - D.inner) * i) / (steps - 1);
    let v = 0;
    for (const [scale, part] of D.rings) v += valueNoise(r / scale, 0.5, D.seed) * part;
    for (const p of PLANETS) if (!p.inclination) v *= 1 - D.sweep * Math.exp(-(((r - p.orbit) / (p.size * D.gap)) ** 2));
    const t = (r - D.inner) / (D.outer - D.inner);
    out[i] = Math.min(1, v) * Math.min(1, t / D.fadeIn) * Math.min(1, (1 - t) / D.fadeOut);
  }
  return out;
}

const DISC_VERT = 'varying vec2 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }';
const CASTERS = PLANETS.filter((p) => !p.inclination);
const DISC_FRAG = `
varying vec2 vAt; uniform sampler2D uProfile; uniform vec3 uNear, uFar, uBody[${CASTERS.length}]; uniform vec2 uSpan, uPx, uGain, uEdge;
uniform float uPower, uReach, uTime, uRings, uHair, uFloor, uDim, uGlint, uShadeReach, uShadeMax, uDark, uTaper; uniform int uOct, uFineOct, uHairOct;
${NOISE_GLSL}
void main() {
  float r = length(vAt), k = (r - uSpan.x) / (uSpan.y - uSpan.x);
  if (k <= 0.0 || k >= 1.0) discard;
  // Inner dust laps outer dust, which draws clumps out into long arcs.
  float turn = 260.0 / sqrt(r) + uTime * 0.6 / r, c = cos(turn), s = sin(turn);
  vec2 q = mat2(c, s, -s, c) * vAt;
  float clump = fbm3(vec3(q * 0.022, r * 0.05), uOct), d = texture2D(uProfile, vec2(k, 0.5)).r * (0.12 + 1.6 * smoothstep(0.34, 0.72, clump));
  // Close up the bands are made of ringlets. They are left out where they would be finer than a pixel.
  float near = 1.0 - smoothstep(uPx.x, uPx.y, fwidth(r));
  if (near > 0.0) {
    float rings = uFloor + uGain.x * smoothstep(0.36, 0.66, fbm3(vec3(q * 0.03, r * uRings), uFineOct));
    if (uHairOct > 0) rings += uGain.y * near * smoothstep(0.5, 0.76, fbm3(vec3(q * 0.07 + 31.0, r * uHair), uHairOct));
    d *= mix(1.0, rings * uDim, near);
  }
  // Every planet in the plane throws a long shadow through the dust, away from the star.
  float lit = 1.0;
  for (int i = 0; i < ${CASTERS.length}; i++) {
    vec3 b = uBody[i];
    if (b.z <= 0.0) continue;
    vec2 out2 = normalize(b.xy), rel = vAt - b.xy;
    float t = dot(rel, out2), len = min(b.z * uShadeReach, uShadeMax);
    if (t <= 0.0 || t >= len) continue;
    float w = abs(rel.x * out2.y - rel.y * out2.x), cone = b.z * (1.0 - uTaper * t / len);
    lit = min(lit, 1.0 - uDark * smoothstep(cone * uEdge.x, cone * uEdge.y, w) * (1.0 - t / len));
  }
  d *= lit;
  vec3 col = mix(uNear, uFar, smoothstep(0.0, 0.55, k)) * d;
  col += vec3(1.0, 0.92, 0.8) * max(d - 0.55, 0.0) * uGlint * near;
  gl_FragColor = vec4(col * uPower / (1.0 + r / uReach), 1.0);
}`;
const MOTE_VERT = `
attribute float aSeed; uniform vec3 uAt, uBox; uniform float uPx, uFade; varying float vK;
void main() {
  // The same few motes are used over and over, wrapped round to stay about the ship.
  vec3 p = mod(position * uBox - uAt + uBox * 0.5, uBox) - uBox * 0.5; vec3 e = abs(p) / (uBox * 0.5);
  vec4 v = viewMatrix * vec4(p + vec3(uAt.x, 0.0, uAt.z), 1.0);
  gl_Position = projectionMatrix * v; gl_PointSize = max(uPx * (0.4 + aSeed) / -v.z, 1.0);
  vK = uFade * (0.3 + 0.7 * aSeed) * smoothstep(1.0, 0.7, max(e.x, max(e.y, e.z)));
}`;
const MOTE_FRAG = 'varying float vK; uniform vec3 uColor; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uColor * vK * smoothstep(1.0, 0.1, d), 1.0); }';

/** Dust between the planets on the star map: a wide lit disc, and motes that drift past the ship and show its speed. */
export class DustDisc {
  readonly group = new THREE.Group();
  private at = { value: new THREE.Vector3() };
  private fade = { value: 1 };
  private time = { value: 0 };
  private px = { value: 1 };
  /** Where each planet in the plane is, and how big it is drawn: x, z, radius. */
  private bodies = CASTERS.map(() => new THREE.Vector3());
  constructor() {
    const D = MAP_DUST, F = D.fine, S = D.shadow, q = active.q.id, prof = dustProfile(), tex = new THREE.DataTexture(prof, prof.length, 1, THREE.RedFormat, THREE.FloatType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    const disc = new THREE.Mesh(new THREE.RingGeometry(D.inner, D.outer, 96, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uProfile: { value: tex }, uNear: { value: new THREE.Color(D.near) }, uFar: { value: new THREE.Color(D.far) }, uSpan: { value: new THREE.Vector2(D.inner, D.outer) }, uPower: { value: D.power }, uReach: { value: D.reach }, uTime: this.time, uOct: { value: D.octaves[q] }, uBody: { value: this.bodies }, uPx: { value: new THREE.Vector2(...F.px) }, uGain: { value: new THREE.Vector2(...F.gain) }, uRings: { value: F.rings }, uHair: { value: F.hair }, uFloor: { value: F.floor }, uDim: { value: F.dim }, uGlint: { value: F.glint }, uFineOct: { value: F.octaves[q] }, uHairOct: { value: F.hairs[q] }, uShadeReach: { value: S.reach }, uShadeMax: { value: S.max }, uDark: { value: S.dark }, uTaper: { value: S.taper }, uEdge: { value: new THREE.Vector2(...S.edge) } },
      vertexShader: DISC_VERT, fragmentShader: DISC_FRAG, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    disc.name = 'dust';
    // Drawn with the solid things but before them, so planets always stand in front of it.
    disc.renderOrder = -0.5;
    disc.material.addEventListener('dispose', () => tex.dispose());
    const r = new Rng(D.seed), n = D.motes[active.q.id], pos = new Float32Array(n * 3).map(() => r.next()), seed = new Float32Array(n).map(() => r.next() ** 3);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const motes = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uAt: this.at, uBox: { value: new THREE.Vector3(...D.box) }, uPx: this.px, uFade: this.fade, uColor: { value: new THREE.Color(D.mote) } },
      vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    motes.name = 'motes';
    motes.frustumCulled = false;
    this.group.add(disc, motes);
  }
  /** Tell the dust where a planet is and how big it is drawn, so that it can lie in its shadow. Tilted orbits cast none. */
  cast(id: string, x: number, z: number, radius: number): void {
    const i = CASTERS.findIndex((p) => p.id === id);
    if (i >= 0) this.bodies[i].set(x, z, radius);
  }
  /** zoom: camera distance; height: of the picture in pixels. Motes give way to the disc as the view pulls back. */
  update(dt: number, at: THREE.Vector3, zoom: number, height: number): void {
    this.time.value += dt;
    this.at.value.set(at.x, 0, at.z);
    this.px.value = height * MAP_DUST.moteSize;
    this.fade.value = THREE.MathUtils.smoothstep(MAP_DUST.moteFar[1] - zoom, 0, MAP_DUST.moteFar[1] - MAP_DUST.moteFar[0]);
  }
}
