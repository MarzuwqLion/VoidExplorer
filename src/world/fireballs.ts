import * as THREE from 'three';
import { FX } from '../data/fx';
import { NOISE_GLSL } from './skyShader';

const VERT = `
attribute vec2 aLife; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vLife;
${NOISE_GLSL}
void main() {
  vec3 n = normalize(position); vLife = aLife;
  float b = fbm3(n * 1.7 + aLife.y + vec3(0.0, -aLife.x * 1.6, 0.0), 4);
  vP = n; vec4 w = modelMatrix * instanceMatrix * vec4(n * (0.72 + b * 0.62), 1.0);
  w.y += aLife.x * aLife.x * length(instanceMatrix[0].xyz) * 0.7;
  vN = n; vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `
varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vLife;
${NOISE_GLSL}
void main() {
  float t = vLife.x, f = fbm3(vP * 3.2 + vLife.y + vec3(0.0, -t * 2.6, 0.0), 5), face = max(dot(normalize(vN), normalize(vV)), 0.0);
  float heat = clamp((1.3 - t * 2.2) + (f - 0.5) * 2.3 + (face - 0.7) * 0.35, 0.0, 1.2), gone = smoothstep(t * 1.25 - 0.32, t * 1.25 - 0.12, f * 0.75 + face * 0.4);
  vec3 smoke = vec3(0.07, 0.06, 0.054) * (0.5 + f) * (0.55 + 0.75 * max(vP.y, 0.0)) + vec3(0.5, 0.16, 0.03) * max(-vP.y, 0.0) * max(0.0, 0.7 - t), fire = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.5, 0.1), smoothstep(0.25, 0.6, heat));
  fire = mix(fire, vec3(1.0, 0.9, 0.62), smoothstep(0.65, 1.1, heat)) * (0.35 + heat * 1.25);
  gl_FragColor = vec4(mix(smoke, fire, smoothstep(0.12, 0.42, heat)), gone * smoothstep(0.0, 0.35, face));
}`;

/** Rolling balls of flame that cool to smoke and burn away. One draw call, hidden when idle. */
export class Fireballs {
  readonly mesh: THREE.InstancedMesh;
  private life = new THREE.InstancedBufferAttribute(new Float32Array(FX.maxFireballs * 2).fill(1), 2);
  private items = Array.from({ length: FX.maxFireballs }, () => ({ t: 1, at: new THREE.Vector3(), r: 1 }));
  private next = 0;
  private m = new THREE.Matrix4();
  constructor() {
    const geo = new THREE.IcosahedronGeometry(1, 5);
    geo.setAttribute('aLife', this.life);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }), FX.maxFireballs);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** delay: seconds before it bursts. */
  add(p: THREE.Vector3, r: number, delay = 0): void {
    const i = this.next++ % this.items.length;
    this.life.setXY(i, 0, Math.random() * 40);
    Object.assign(this.items[i], { t: -delay / FX.fireballLife, r });
    this.items[i].at.copy(p);
  }
  update(dt: number): void {
    let on = false;
    this.items.forEach((f, i) => {
      if (f.t < 1) f.t = Math.min(1, f.t + dt / FX.fireballLife);
      if (f.t < 1) on = true;
      // Bursts out fast, then only drifts.
      const s = f.t < 1 && f.t >= 0 ? f.r * (1 - Math.pow(1 - f.t, 5)) * (0.85 + f.t * 0.3) + 0.05 : 0;
      this.life.setX(i, Math.max(0, f.t));
      this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(f.at));
    });
    if (on || this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = this.life.needsUpdate = true;
    this.mesh.visible = on;
  }
}
