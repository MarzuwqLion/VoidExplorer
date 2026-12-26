import * as THREE from 'three';
import { SCAN_LIGHT, WRIST } from '../data/scan';
import type { Humanoid } from '../world/models/humanoid';

const f = (n: number): string => n.toFixed(3);
const VERT = `varying vec2 vUv; uniform float uOpen;
void main() { vUv = uv; vec3 p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
/** A pane of light: frame, a running trace, bars, and a ring that fills. uv beyond 1 is the light that carries it up from the lens. */
const FRAG = `varying vec2 vUv; uniform float uTime, uOpen, uDone; uniform vec3 uColor, uFill;
float line(float d, float w) { return exp(-d * d / (w * w)); }
void main() {
  if (vUv.x > 1.5) {
    float up = vUv.y, side = abs(vUv.x - 3.0);
    gl_FragColor = vec4(uColor * uOpen * (0.10 + 0.2 * smoothstep(0.86, 1.0, side)) * (0.35 + 0.65 * (1.0 - up)) * (0.8 + 0.2 * sin(vUv.x * 60.0 + uTime * 9.0)), 1.0);
    return;
  }
  vec2 p = (vUv - 0.5) * vec2(${f(WRIST.size[0] / WRIST.size[1])}, 1.0);
  float half_ = ${f(WRIST.size[0] / WRIST.size[1] / 2)}, w = half_ * uOpen;
  if (abs(p.x) > w) discard;
  vec2 b = abs(p) - vec2(w - 0.07, 0.43), o = max(b, 0.0);
  float frame = length(o) + min(max(b.x, b.y), 0.0) - 0.045, a = line(frame, 0.012) * 1.1 + smoothstep(0.0, -0.02, frame) * 0.10;
  // Brighter corners.
  a += line(frame, 0.018) * step(0.2, abs(p.y)) * step(w - 0.22, abs(p.x)) * 0.9;
  vec3 fill = vec3(0.0);
  if (frame < -0.02) {
    vec2 c = p - vec2(half_ - 0.36, 0.0);
    float r = length(c), turn = fract(atan(c.x, c.y) / 6.28318 + 1.0), ring = line(r - 0.235, 0.03);
    fill = uFill * ring * (turn < uDone ? 2.2 : 0.22) + uFill * smoothstep(0.17, 0.15, r) * (0.25 + 0.75 * uDone) * (0.55 + 0.45 * sin(r * 90.0 - uTime * 8.0));
    float x = p.x + half_;
    if (x > 0.12 && x < 0.86) {
      float env = smoothstep(0.12, 0.3, x) * smoothstep(0.86, 0.66, x), y = 0.17 + env * 0.13 * sin(x * 21.0 - uTime * 8.0) * (0.45 + 0.55 * sin(x * 7.0 + uTime * 2.3));
      a += line(p.y - y, 0.014) * 1.3 + line(p.y - 0.17, 0.004) * 0.25;
      float col = floor((x - 0.12) / 0.082), at = fract((x - 0.12) / 0.082), high = 0.05 + 0.2 * (0.5 + 0.5 * sin(col * 2.7 + uTime * (1.5 + mod(col, 3.0))));
      a += step(0.22, at) * step(at, 0.78) * step(-0.36, p.y) * step(p.y, -0.36 + high) * 0.75;
    }
  }
  float scan = 0.78 + 0.22 * sin(vUv.y * 190.0 - uTime * 10.0), flick = 0.94 + 0.06 * sin(uTime * 31.0) * sin(uTime * 9.1);
  gl_FragColor = vec4((fill + uColor * a) * scan * flick * ${f(WRIST.glow)}, 1.0);
}`;

/** The scanner on the left forearm: a display of light that opens over it, and the lens its beam leaves from. */
export class Wrist {
  readonly mesh: THREE.Mesh;
  private u = { uTime: { value: 0 }, uOpen: { value: 0 }, uDone: { value: 0 }, uColor: { value: new THREE.Color(WRIST.color) }, uFill: { value: new THREE.Color(WRIST.color) } };
  private lens = new THREE.Object3D();

  constructor(rig: Humanoid) {
    const [w, h] = [WRIST.size[0] / 2, WRIST.size[1] / 2], [along, out] = WRIST.at, { roll, lean, tilt } = WRIST;
    // Up and to the side as the arm is held out. The pane stands beside the arm and faces back and a little up, to the eyes.
    const up = new THREE.Vector3(-Math.sin(roll), 0, -Math.cos(roll)), aside = new THREE.Vector3(-Math.cos(roll), 0, Math.sin(roll)), back = new THREE.Vector3(0, 1, 0);
    const n = aside.multiplyScalar(Math.cos(lean)).addScaledVector(back, Math.sin(lean)).addScaledVector(up, tilt).normalize(), u = new THREE.Vector3().crossVectors(up, n).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    const mid = new THREE.Vector3(-out, along, 0).addScaledVector(up, h * 0.6), at = (x: number, y: number): THREE.Vector3 => mid.clone().addScaledVector(u, x * w).addScaledVector(v, y * h);
    const from = (x: number): THREE.Vector3 => new THREE.Vector3(-WRIST.lens, along + x * 0.02, 0), corners = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), from(-1), from(1), at(1, -1), at(-1, -1)];
    const geo = new THREE.BufferGeometry().setFromPoints(corners).setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 2, 0, 4, 0, 4, 1, 2, 1], 2));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.name = 'wrist';
    this.mesh.visible = false;
    this.lens.position.set(...SCAN_LIGHT.from);
    rig.joints.lowerArmL.add(this.mesh, this.lens);
  }
  /** Where the scanning light leaves the arm. */
  source(out = new THREE.Vector3()): THREE.Vector3 {
    return this.lens.getWorldPosition(out);
  }
  /** done: how much of the scan is done, or below 0 if there is none. color: of what is scanned. */
  update(dt: number, done: number, color: number): void {
    const { u } = this, want = done >= 0 ? 1 : 0;
    u.uTime.value += dt;
    u.uOpen.value += Math.sign(want - u.uOpen.value) * Math.min(Math.abs(want - u.uOpen.value), dt * WRIST.rate);
    if (done >= 0) {
      u.uDone.value = done;
      u.uFill.value.set(color);
    }
    this.mesh.visible = u.uOpen.value > 0.01;
  }
}
