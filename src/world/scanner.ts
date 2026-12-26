import * as THREE from 'three';
import { SCAN_GHOST, SCAN_LIGHT, SCAN_SPECKS } from '../data/scan';
import { Rng } from '../core/rng';

/** Something the scanner works on: its model, where it stands and the colour of what is in it. */
export interface ScanTarget {
  view: THREE.Object3D;
  at: THREE.Vector3;
  color: number;
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;
const f = (n: number, d = 3): string => n.toFixed(d);

/** Two fans of light, one lying and sweeping up and down, one standing and sweeping from side to side. x runs from the wrist to the resource, y across. */
const FAN_VERT = `attribute vec3 aFan; uniform vec3 uFrom, uAt, uSide; uniform float uTime; varying vec3 vQ;
void main() {
  float s = sin(uTime * ${f(SCAN_LIGHT.sweep)}), up = mix(${f(SCAN_LIGHT.high[0])}, ${f(SCAN_LIGHT.high[1])}, 0.5 + 0.5 * s), w = ${f(SCAN_LIGHT.wide)};
  vec3 lying = uAt + vec3(0.0, up, 0.0) + uSide * aFan.y * w, standing = uAt + vec3(0.0, ${f((SCAN_LIGHT.high[0] + SCAN_LIGHT.high[1]) / 2)} * (1.0 + aFan.y), 0.0) + uSide * w * 0.8 * sin(uTime * ${f(SCAN_LIGHT.sweep * 0.63)});
  vQ = aFan;
  gl_Position = projectionMatrix * viewMatrix * vec4(mix(uFrom, mix(lying, standing, aFan.z), aFan.x), 1.0);
}`;
const FAN_FRAG = `uniform vec3 uColor; uniform float uTime, uOn; varying vec3 vQ;
void main() {
  float y = abs(vQ.y), edge = smoothstep(0.86, 0.985, y) * smoothstep(1.0, 0.985, y), rays = 0.6 + 0.4 * sin(vQ.y * 46.0 + sin(uTime * 3.0) * 4.0) * sin(vQ.y * 17.0 - uTime * 6.0);
  float along = 0.16 + 0.84 * pow(1.0 - vQ.x, 1.7), end = smoothstep(0.965, 0.99, vQ.x) * (1.0 - y * y), run = smoothstep(0.06, 0.0, abs(fract(vQ.x - uTime * 1.6) - 0.5)) * 0.35;
  float a = (0.16 * rays + 0.7 * edge) * along + end * 1.6 + run * (1.0 - y) * along;
  gl_FragColor = vec4(uColor * a * mix(1.0, 0.4, vQ.z) * uOn * ${f(SCAN_LIGHT.glow)}, 1.0);
}`;
/** The resource drawn again in light: a band follows the fan, fine lines all over, bright edges. uGone takes it apart from the top down. */
const GHOST_VERT = `uniform float uGone; varying vec3 vW; varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal);
  w.xyz += vN * (${f(SCAN_GHOST.off)} + uGone * uGone * 0.12); w.y += uGone * uGone * 0.18; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GHOST_FRAG = `uniform vec3 uColor, uAt; uniform float uTime, uOn, uGone; varying vec3 vW; varying vec3 vN;
float speck(vec3 p) { return fract(sin(dot(floor(p * 34.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  float h = vW.y - uAt.y, rim = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.0), lines = smoothstep(0.55, 1.0, sin(vW.y * 190.0 - uTime * 7.0));
  float up = mix(${f(SCAN_LIGHT.high[0])}, ${f(SCAN_LIGHT.high[1])}, 0.5 + 0.5 * sin(uTime * ${f(SCAN_LIGHT.sweep)})), band = exp(-pow((h - up) / ${f(SCAN_GHOST.band)}, 2.0));
  float a = (rim * 0.55 + lines * 0.16 + band * 1.3) * uOn;
  if (uGone > 0.0) {
    // What is left of it at this height, in crumbs that glow as they go.
    float left = 1.25 - uGone * 1.75 + (0.55 - h) * 0.45 - speck(vW) * 0.5;
    if (left < 0.0) discard;
    a = (0.16 + rim * 0.7 + lines * 0.2 + smoothstep(0.1, 0.0, left) * 1.3) * (1.0 - uGone * 0.6);
  }
  gl_FragColor = vec4(uColor * a * ${f(SCAN_GHOST.glow)}, 1.0);
}`;
/** Specks on their way from the resource to the hand. */
const SPECK_VERT = `attribute vec4 aSeed; uniform vec3 uFrom, uAt; uniform float uTime, uFlow, uRush; varying vec2 vQ; varying float vA;
void main() {
  float t = fract(aSeed.x + uTime / ${f(SCAN_SPECKS.time)} * (0.7 + 0.6 * aSeed.y)), e = t * t * (3.0 - 2.0 * t), a = aSeed.z * 6.2832, r = ${f(SCAN_SPECKS.spread)} * sqrt(aSeed.w);
  vec3 start = uAt + vec3(cos(a) * r, 0.1 + aSeed.y * 0.9, sin(a) * r), p = mix(start, uFrom, e);
  float mid = sin(3.14159 * t);
  p += vec3(sin(a + t * 7.0), 0.6 + cos(a * 1.7 + t * 5.0), cos(a + t * 6.0)) * mid * ${f(SCAN_SPECKS.swirl)} * (0.4 + aSeed.w);
  vec4 v = viewMatrix * vec4(p, 1.0);
  v.xy += position.xy * ${f(SCAN_SPECKS.size)} * (0.45 + mid) * (0.6 + 0.8 * aSeed.w);
  vQ = position.xy; vA = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.86, t) * step(aSeed.w * 0.9, uFlow);
  gl_Position = projectionMatrix * v;
}`;
const SPECK_FRAG = `uniform vec3 uColor; varying vec2 vQ; varying float vA;
void main() { float d = dot(vQ, vQ); if (d > 1.0) discard; gl_FragColor = vec4((mix(uColor, vec3(1.0), 0.5) * exp(-d * 9.0) * 3.0 + uColor * exp(-d * 2.5) * (1.0 - d)) * vA, 1.0); }`;

/** The light of the wrist scanner on a resource. The resource shows as a figure of light, and once it is taken it breaks up and is drawn into the hand. */
export class Scanner {
  readonly group = new THREE.Group();
  private u = { uTime: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uOn: { value: 0 }, uGone: { value: 0 }, uFlow: { value: 0 }, uColor: { value: new THREE.Color() } };
  private fan: THREE.Mesh;
  private ghost: THREE.Mesh;
  private specks: THREE.Mesh;
  /** How bright the fans are. The figure of light and the specks go on for a moment after they are out. */
  private beam = { value: 0 };
  private on: ScanTarget | null = null;
  private going = false;

  constructor() {
    const { u } = this, shader = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, ...additive, ...more });
    const q: number[] = [], idx: number[] = [], N = 24;
    for (const fan of [0, 1]) for (let i = 0; i <= N; i++) for (const x of [0, 1]) q.push(x, (i / N) * 2 - 1, fan);
    for (const fan of [0, 1]) for (let i = 0; i < N; i++) {
      const a = (fan * (N + 1) + i) * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const fans = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(q.slice(), 3)).setAttribute('aFan', new THREE.Float32BufferAttribute(q, 3)).setIndex(idx);
    this.fan = new THREE.Mesh(fans, shader(FAN_VERT, FAN_FRAG));
    this.fan.material = Object.assign(this.fan.material as THREE.ShaderMaterial, { uniforms: { ...u, uOn: this.beam, uColor: { value: new THREE.Color(SCAN_LIGHT.color) } } });
    this.ghost = new THREE.Mesh(undefined, shader(GHOST_VERT, GHOST_FRAG, { side: THREE.FrontSide }));
    this.ghost.matrixAutoUpdate = false;
    const quads = new THREE.InstancedBufferGeometry(), r = new Rng(77), seeds = Array.from({ length: SCAN_SPECKS.count * 4 }, () => r.next());
    quads.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)).setIndex([0, 1, 2, 0, 2, 3]);
    quads.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    quads.instanceCount = SCAN_SPECKS.count;
    this.specks = new THREE.Mesh(quads, shader(SPECK_VERT, SPECK_FRAG));
    for (const m of [this.fan, this.ghost, this.specks]) {
      m.frustumCulled = m.visible = false;
      this.group.add(m);
    }
  }

  /** What is being scanned, if anything, and how much of it is done (0 to 1). */
  scan(target: ScanTarget | null, done = 0): void {
    if (target) this.take(target, false);
    else if (!this.going) this.on = null;
    if (target) this.u.uFlow.value = THREE.MathUtils.smoothstep(done, SCAN_SPECKS.after, 0.9);
  }
  /** It is done: the resource itself is gone, and its light follows. */
  finish(target: ScanTarget): void {
    this.take(target, true);
    this.u.uGone.value = 0.001;
    this.u.uFlow.value = 1;
  }
  private take(t: ScanTarget, going: boolean): void {
    const m = t.view.getObjectByProperty('isMesh', true) as THREE.Mesh;
    this.on = t;
    this.going = going;
    if (!going) this.u.uGone.value = 0;
    m.updateWorldMatrix(true, false);
    this.ghost.geometry = m.geometry;
    this.ghost.matrix.copy(m.matrixWorld);
    this.u.uAt.value.copy(t.at);
    this.u.uColor.value.set(t.color);
  }

  /** from: where the light leaves the wrist. */
  update(dt: number, from: THREE.Vector3): void {
    const { u, beam } = this, live = !!this.on && !this.going, ease = Math.min(1, dt * SCAN_LIGHT.rate);
    u.uTime.value += dt;
    beam.value += ((live ? 1 : 0) - beam.value) * ease;
    u.uOn.value += ((live ? 1 : 0) - u.uOn.value) * ease;
    if (this.going) {
      u.uGone.value += dt / SCAN_GHOST.gone;
      if (u.uGone.value >= 1) {
        this.going = false;
        this.on = null;
        u.uOn.value = 0;
      }
    }
    if (!this.on && !this.going) u.uFlow.value = Math.max(0, u.uFlow.value - dt * 3);
    u.uFrom.value.copy(from);
    u.uSide.value.set(u.uAt.value.z - from.z, 0, from.x - u.uAt.value.x).normalize();
    this.fan.visible = beam.value > 0.02;
    this.ghost.visible = this.going || u.uOn.value > 0.02;
    this.specks.visible = u.uFlow.value > 0.01;
  }
  dispose(): void {
    for (const m of [this.fan, this.ghost, this.specks]) (m.material as THREE.Material).dispose();
    this.fan.geometry.dispose();
    this.specks.geometry.dispose();
  }
}
