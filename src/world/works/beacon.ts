import * as THREE from 'three';
import { BEACON } from '../../data/works';
import { glow } from '../materials';
import { coreRack, socketAt } from '../models/works';
import { smooth, type Hear } from './gates';
import { shaftMaterial } from './shaft';

const VERT = /* glsl */ `
varying float vUp;
varying float vRim;
void main() {
  vUp = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAt;
uniform float uLit;
uniform float uTime;
varying float vUp;
varying float vRim;
void main() {
  float d = vUp - uAt;
  // A bright front climbing the mast, a banded glow in its wake, and a faint steady light once it is lit.
  float front = exp(-d * d * 700.0);
  float wake = d < 0.0 ? exp(d * 4.5) * (0.6 + 0.4 * sin(vUp * 110.0 - uTime * 10.0)) : 0.0;
  float a = (front * 3.0 + wake * 1.3) * (0.35 + 0.65 * vRim) + uLit * (0.1 + 0.06 * sin(uTime * 3.0 + vUp * 9.0)) * (0.4 + vRim);
  gl_FragColor = vec4(uColor * a, a);
}`;

/** The survey beacon being lit: three cores drop into their sockets, light climbs the mast, and the beam fires. */
export class Beacon {
  readonly group = new THREE.Group();
  private cores: THREE.Mesh[] = [];
  private sleeve: THREE.Mesh;
  private beam: THREE.Mesh;
  private lamp: THREE.Mesh;
  private u = { uColor: { value: new THREE.Color(BEACON.beam) }, uAt: { value: -1 }, uLit: { value: 0 }, uTime: { value: 0 } };
  private t = -1;
  private seated = 0;
  /** It was lit before anyone was there to hear it. */
  private quiet = false;
  private foot: THREE.Vector3;

  /** foot: the mast's foot on the ground. tall: the mast's height (m). core: what a relay core looks like. */
  constructor(foot: THREE.Vector3, tall: number, kit: THREE.Material, core: THREE.BufferGeometry) {
    this.foot = foot.clone();
    this.group.position.copy(foot);
    const rack = new THREE.Mesh(coreRack(), kit);
    rack.position.set(...BEACON.rack);
    rack.castShadow = rack.receiveShadow = true;
    this.group.add(rack);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(core, kit);
      c.visible = false;
      c.castShadow = true;
      rack.add(c);
      this.cores.push(c);
    }
    const [r0, r1, y0] = BEACON.mast;
    this.sleeve = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, tall - y0, 20, 1, true).translate(0, y0 + (tall - y0) / 2, 0), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.sleeve.visible = false;
    const [b0, b1, bh] = BEACON.column;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(b1, b0, bh, 24, 1, true).translate(0, bh / 2, 0), shaftMaterial(BEACON.beam, 0.7));
    this.beam.position.y = tall + 0.35;
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 28, 18), glow(BEACON.beam, 4));
    this.lamp.position.y = tall + 0.85;
    this.beam.visible = this.lamp.visible = false;
    this.beam.name = 'beam';
    this.group.add(this.sleeve, this.beam, this.lamp);
  }
  /** Whether the beam stands. */
  get lit(): boolean {
    return this.beam.visible;
  }
  /** How many cores sit in their sockets. */
  get cored(): number {
    return this.seated;
  }

  /** Light it. at once: it simply is lit, as when a level starts with it lit. */
  light(atOnce: boolean): void {
    if (this.t >= 0) return;
    this.t = atOnce ? BEACON.fire + BEACON.shoot + 2 : 0;
    this.quiet = atOnce;
  }

  update(dt: number, hear: Hear, fired: (at: THREE.Vector3) => void): void {
    if (this.t < 0) return;
    const was = this.t;
    this.t += dt;
    this.u.uTime.value += dt;
    this.cores.forEach((c, i) => {
      const k = (this.t - i * BEACON.each) * BEACON.seat * 0.4, [x, y, z] = socketAt(i);
      if (k < 0) return;
      c.visible = true;
      c.position.set(x, y + BEACON.drop * (1 - Math.min(1, k)) ** 2, z);
      c.scale.setScalar(0.4 + 0.6 * Math.min(1, k * 2));
      if (k >= 1 && this.seated <= i) {
        this.seated = i + 1;
        if (!this.quiet) hear('core_seat', this.foot);
      }
    });
    if (was < BEACON.rise && this.t >= BEACON.rise && !this.quiet) hear('beacon_charge', this.foot);
    this.sleeve.visible = this.t >= BEACON.rise;
    this.u.uAt.value = (this.t - BEACON.rise) / BEACON.run;
    this.u.uLit.value = smooth((this.t - BEACON.fire) / BEACON.shoot);
    if (this.t < BEACON.fire) return;
    if (!this.beam.visible) {
      this.beam.visible = this.lamp.visible = true;
      if (!this.quiet) {
        hear('beacon_fire', this.foot);
        fired(this.foot);
      }
    }
    const k = smooth((this.t - BEACON.fire) / BEACON.shoot);
    const beam = (this.beam.material as ReturnType<typeof shaftMaterial>).uniforms;
    this.beam.scale.set(1 + (1 - k) * 0.8, Math.max(0.004, k), 1 + (1 - k) * 0.8);
    this.lamp.scale.setScalar(1 + (1 - k) * 0.45);
    beam.uTime.value += dt * 4;
    beam.uShine.value = BEACON.shine * (1 + Math.sin(this.u.uTime.value * 3) * 0.18 + (1 - k) * 0.8);
  }

  dispose(): void {
    for (const m of [this.sleeve, this.beam, this.lamp, this.group.children[0] as THREE.Mesh]) {
      m.geometry.dispose();
      if (m !== this.group.children[0]) (m.material as THREE.Material).dispose();
    }
  }
}
