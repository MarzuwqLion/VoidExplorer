import * as THREE from 'three';
import { BIRD as B, type FlockDef } from '../data/ambience';
import { hash2 } from '../core/rng';

const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>';
const TAU = Math.PI * 2;

/**
 * One bird with its wings out flat, nose toward -z. aArm says how far along the inner and the outer half of a wing a point is
 * (m), so that the shader can fold the wing at the wrist; it is 0 on the body and tail. aTone shades the top of the bird.
 */
export function birdGeometry(): THREE.BufferGeometry {
  const S = B.shape, pos: number[] = [], arm: number[] = [], tone: number[] = [];
  const put = (x: number, z: number, inner: number, outer: number, t: number): void => {
    pos.push(x, 0, z);
    arm.push(inner, outer);
    tone.push(t);
  };
  // Body: a long diamond, pale along the back, with a fanned tail.
  for (const s of [-1, 1]) {
    put(0, -S.nose, 0, 0, 1);
    put(s * S.body, -S.nose * 0.25, 0, 0, 0.8);
    put(0, S.tail, 0, 0, 1);
    put(0, S.tail * 0.5, 0, 0, 1);
    put(s * S.fan, S.tail + S.fanLength, 0, 0, 0.7);
    put(0, S.tail + S.fanLength * 0.7, 0, 0, 0.8);
  }
  // Wings: an inner panel from shoulder to wrist and an outer one swept back to the tip.
  for (const s of [-1, 1]) {
    const lead = -S.chord * 0.55, trail = S.chord * 0.45, wristLead = lead + S.sweep * 0.25, wristTrail = trail * 0.8 + S.sweep * 0.25;
    put(s, lead, 1e-4, 0, 0.85);
    put(s, wristLead, S.inner, 0, 0.75);
    put(s, trail, 1e-4, 0, 0.85);
    put(s, trail, 1e-4, 0, 0.85);
    put(s, wristLead, S.inner, 0, 0.75);
    put(s, wristTrail, S.inner, 0, 0.7);
    put(s, wristLead, S.inner, 0, 0.75);
    put(s, S.sweep + S.chord * 0.1, S.inner, S.outer, 0.55);
    put(s, wristTrail, S.inner, 0, 0.7);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aArm', new THREE.Float32BufferAttribute(arm, 2));
  g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 1));
  return g;
}

/** Wings beat from the shoulder, the outer half a little behind the inner; between bursts of beating a bird holds them out and glides. */
function birdMaterial(): THREE.ShaderMaterial {
  const W = B.wing;
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `attribute vec2 aArm; attribute float aTone; attribute vec4 aBird; uniform float uTime; varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  if (aArm.x > 0.0) {
    float beat = uTime * ${W.rate.toFixed(2)} * (0.85 + 0.3 * fract(aBird.w * 3.7)) + aBird.w * 6.2832;
    float work = smoothstep(-0.25, 0.25, sin(uTime * ${W.rest.toFixed(3)} * (0.7 + 0.6 * fract(aBird.w * 7.1)) + aBird.w * 17.0) + ${W.flapping.toFixed(2)});
    float a1 = mix(${W.held.toFixed(3)}, sin(beat) * ${W.swing.toFixed(3)}, work), a2 = mix(${(W.held * 0.4).toFixed(3)}, sin(beat - ${W.lag.toFixed(2)}) * ${(W.swing * W.whip).toFixed(3)}, work);
    float arm = max(aArm.x - 1e-4, 0.0);
    p.x = sign(position.x) * (${B.shape.body.toFixed(3)} * 0.6 + arm * cos(a1) + aArm.y * cos(a2));
    p.y = arm * sin(a1) + aArm.y * sin(a2);
  }
  vColor = aBird.rgb * aTone;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `varying vec3 vColor;
#include <fog_pars_fragment>
void main() { gl_FragColor = vec4(vColor, 1.0);
${OUT}
}`,
    side: THREE.DoubleSide,
    fog: true,
  });
}

const at = new THREE.Vector3();
/**
 * Where bird i of a flock is at time t. The flock wheels round its middle, drawing in and out and rising and sinking as it
 * goes; each bird keeps its own place in it, drifting ahead and behind, in and out, up and down.
 */
export function birdAt(f: FlockDef, i: number, t: number, out = at): THREE.Vector3 {
  const h = (k: number): number => hash2(i, k, f.seed), P = B.path, turn = f.speed / f.radius;
  const a = t * turn + f.seed + (h(1) - 0.5) * f.spread[0] / f.radius + (P.lead / f.radius) * Math.sin(t * P.leadRate + h(2) * TAU);
  const r = f.radius * (1 + P.breathe * Math.sin(t * P.breatheRate + f.seed * 1.7)) + (h(3) - 0.5) * f.spread[1] + P.weave * Math.sin(t * P.weaveRate + h(4) * TAU);
  const y = f.height + f.swoop * Math.sin(t * P.swoopRate + f.seed * 2.3) + (h(5) - 0.5) * f.spread[2] + P.bob * Math.sin(t * P.bobRate + h(6) * TAU);
  return out.set(f.x + Math.cos(a) * r, y, f.z + Math.sin(a) * r);
}

/** Every flock of a place as one draw call. */
export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private who: { f: FlockDef; i: number; size: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private s = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();

  constructor(flocks: readonly FlockDef[]) {
    for (const f of flocks) for (let i = 0; i < f.count; i++) this.who.push({ f, i, size: f.size * (1 + (hash2(i, 9, f.seed) - 0.5) * B.sizes) });
    const look = new Float32Array(this.who.length * 4), tint = new THREE.Color();
    this.who.forEach(({ f, i }, k) => {
      tint.set(f.color).multiplyScalar(1 + (hash2(i, 8, f.seed) - 0.5) * B.tones);
      look.set([tint.r, tint.g, tint.b, hash2(i, 7, f.seed)], k * 4);
    });
    const g = birdGeometry();
    g.setAttribute('aBird', new THREE.InstancedBufferAttribute(look, 4));
    this.mesh = new THREE.InstancedMesh(g, birdMaterial(), this.who.length);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'birds';
  }

  get material(): THREE.ShaderMaterial {
    return this.mesh.material as THREE.ShaderMaterial;
  }

  update(t: number): void {
    const dt = B.path.ahead;
    this.who.forEach(({ f, i, size }, k) => {
      const a = birdAt(f, i, t - dt, this.a), b = birdAt(f, i, t, this.b), c = birdAt(f, i, t + dt, this.c);
      // It points where it is going, and leans into the turn by as much as the turn is tight for its speed.
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z, flat = Math.hypot(vx, vz) || 1e-6;
      const h0 = Math.atan2(b.x - a.x, b.z - a.z), h1 = Math.atan2(c.x - b.x, c.z - b.z);
      let turn = h1 - h0;
      if (turn > Math.PI) turn -= TAU;
      else if (turn < -Math.PI) turn += TAU;
      const speed = flat / (2 * dt), bank = Math.max(-B.path.bank, Math.min(B.path.bank, Math.atan(((turn / dt) * speed) / 9.8)));
      this.e.set(Math.atan2(vy, flat), Math.atan2(-vx, -vz), bank);
      this.mesh.setMatrixAt(k, this.m.compose(b, this.q.setFromEuler(this.e), this.s.setScalar(size)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
