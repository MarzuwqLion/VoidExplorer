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
const DISC_FRAG = `
varying vec2 vAt; uniform sampler2D uProfile; uniform vec3 uNear, uFar; uniform vec2 uSpan; uniform float uPower, uReach, uTime; uniform int uOct;
${NOISE_GLSL}
void main() {
  float r = length(vAt), k = (r - uSpan.x) / (uSpan.y - uSpan.x);
  if (k <= 0.0 || k >= 1.0) discard;
  // Inner dust laps outer dust, which draws clumps out into long arcs.
  float turn = 260.0 / sqrt(r) + uTime * 0.6 / r, c = cos(turn), s = sin(turn);
  vec2 q = mat2(c, s, -s, c) * vAt;
  float clump = fbm3(vec3(q * 0.022, r * 0.05), uOct), d = texture2D(uProfile, vec2(k, 0.5)).r * (0.12 + 1.6 * smoothstep(0.34, 0.72, clump));
  gl_FragColor = vec4(mix(uNear, uFar, smoothstep(0.0, 0.55, k)) * d * uPower / (1.0 + r / uReach), 1.0);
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
  constructor() {
    const D = MAP_DUST, prof = dustProfile(), tex = new THREE.DataTexture(prof, prof.length, 1, THREE.RedFormat, THREE.FloatType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    const disc = new THREE.Mesh(new THREE.RingGeometry(D.inner, D.outer, 96, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uProfile: { value: tex }, uNear: { value: new THREE.Color(D.near) }, uFar: { value: new THREE.Color(D.far) }, uSpan: { value: new THREE.Vector2(D.inner, D.outer) }, uPower: { value: D.power }, uReach: { value: D.reach }, uTime: this.time, uOct: { value: D.octaves[active.q.id] } },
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
  /** zoom: camera distance; height: of the picture in pixels. Motes give way to the disc as the view pulls back. */
  update(dt: number, at: THREE.Vector3, zoom: number, height: number): void {
    this.time.value += dt;
    this.at.value.set(at.x, 0, at.z);
    this.px.value = height * MAP_DUST.moteSize;
    this.fade.value = THREE.MathUtils.smoothstep(MAP_DUST.moteFar[1] - zoom, 0, MAP_DUST.moteFar[1] - MAP_DUST.moteFar[0]);
  }
}
