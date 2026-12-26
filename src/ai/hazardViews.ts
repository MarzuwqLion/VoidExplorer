import * as THREE from 'three';
import { FOREMAN, SPITTER } from '../data/enemies';
import { FX, HAZARD_LOOK as H } from '../data/fx';
import { Beams } from '../world/beams';
import type { GroundFn } from '../world/fx';
import { dimInHaze, haze } from '../world/haze';
import { NOISE_GLSL } from '../world/skyShader';
import { glowTexture } from '../world/space';
import { ammoCrate } from '../world/models/ammoCrate';
import { kitMaterial } from '../world/models/registry';
import type { Director } from './director';
import { lobAt } from './projectiles';

const BASE = 'varying vec2 vQ; varying vec4 vI; varying vec3 vW; attribute vec4 aInfo; void main() { vQ = vec2(position.x, position.z); vI = aInfo; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const rgb = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
/**
 * Info: x = age (s), y = seed, z = how much of the pool is left (0-1). A dark liquid that shows the sky at a low angle and the
 * sun as a glint, with a rounded bright rim, slow glowing veins, and bubbles that swell and burst into rings.
 */
const POOL = `varying vec2 vQ; varying vec4 vI; varying vec3 vW; uniform float uTime; uniform vec3 uSun;
${NOISE_GLSL}
void main() {
  float r = length(vQ), wob = fbm3(vec3(vQ * 2.3, vI.y + uTime * 0.15), 3), edge = vI.z * (0.72 + wob * 0.5) - r;
  if (edge < 0.0) discard;
  vec2 q = vQ * 3.4 + wob * 1.6; float e = 0.07, tt = vI.y + uTime * 0.32;
  float h0 = fbm3(vec3(q, tt), 3), hx = fbm3(vec3(q + vec2(e, 0.0), tt), 2), hz = fbm3(vec3(q + vec2(0.0, e), tt), 2), h1 = fbm3(vec3(q, tt), 2);
  // Bubbles swell in a loose grid and burst into a thin ring.
  vec2 g = vQ * 5.5 + vI.y, id = floor(g), f = fract(g) - 0.5; float k = h31(vec3(id, vI.y)), b = fract(uTime * (0.4 + k * 0.6) + k * 9.0);
  vec2 off = f - (vec2(h31(vec3(id, 3.0)), h31(vec3(id, 7.0))) - 0.5) * 0.45; float d = length(off), br = 0.3 * sqrt(b) * (0.35 + k * 0.65) * step(0.35, k);
  float dome = smoothstep(br, br * 0.55, d) * step(b, 0.84) * step(0.001, br), lip = smoothstep(0.045, 0.0, abs(d - br)) * step(0.001, br) * (b < 0.84 ? 0.5 : (1.0 - b) * 9.0);
  float skin = smoothstep(0.1, 0.0, edge);
  vec3 N = normalize(vec3((h1 - hx) / e * 0.2, 1.0, (h1 - hz) / e * 0.2) + vec3(off.x, 0.0, off.y) * dome * 3.0 / max(br, 0.05) * 0.35 + vec3(vQ.x, 0.0, vQ.y) / max(r, 0.01) * skin * 1.1);
  vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N);
  float F = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 4.0), glint = pow(max(dot(R, normalize(uSun)), 0.0), 220.0) * 5.0 + pow(max(dot(R, normalize(uSun)), 0.0), 24.0) * 0.35;
  vec3 c = mix(${rgb(H.acidDeep)}, ${rgb(H.acidThin)}, smoothstep(0.32, 0.72, h0) * 0.8 + skin * 0.5);
  c = mix(c, ${rgb(H.acidSky)} * (0.45 + 0.55 * max(R.y, 0.0)), F) + vec3(1.0, 0.98, 0.85) * glint;
  c += ${rgb(H.acid)} * (pow(h0, 3.0) * 1.1 + skin * skin * (0.7 + h0 * 0.9) + lip * 1.3 + dome * 0.12);
  gl_FragColor = vec4(c, mix(0.93, 1.0, skin) * smoothstep(0.0, 0.035, edge));
}`;
/** Info: x = warning progress 0-1 (over 1 = landed). */
const WARN = `varying vec2 vQ; varying vec4 vI; uniform float uTime;
void main() {
  float r = length(vQ), k = vI.x, a = atan(vQ.y, vQ.x), w = fwidth(r) * 1.2;
  float ring = smoothstep(w, 0.0, abs(r - 0.965) - 0.018), dash = smoothstep(w, 0.0, abs(r - 0.88) - 0.012) * step(0.45, fract((a / 6.2831853 + uTime * 0.12) * 24.0));
  float sweep = smoothstep(w, 0.0, abs(r - k * 0.94) - 0.012), fill = step(r, k * 0.94) * (0.1 + 0.5 * pow(r / max(k, 0.05), 5.0));
  // Four arrowheads close in on the centre.
  float q = mod(a + 0.7853982, 1.5707963) - 0.7853982, t = mix(0.8, 0.22, fract(k * 3.0)), arrow = smoothstep(w, 0.0, abs(r * cos(q) - t - abs(r * sin(q)) * 0.9) - 0.022) * step(abs(r * sin(q)), 0.12);
  float beat = 0.72 + 0.28 * sin(uTime * mix(9.0, 34.0, k)), v = ring * 1.2 + dash * 0.7 + sweep + fill * 0.6 + arrow * 0.9;
  if (r > 1.0 || k >= 1.0) discard;
  gl_FragColor = vec4(mix(vec3(1.0, 0.1, 0.03), vec3(1.0, 0.45, 0.12), ring + arrow * 0.5) * v * beat * ${H.warnGain.toFixed(1)}, clamp(v, 0.0, 1.0) * 0.9);
}`;
const WALL_VERT = 'varying vec2 vQ; varying vec4 vI; attribute vec4 aInfo; void main() { vQ = uv; vI = aInfo; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }';
const WALL = 'varying vec2 vQ; varying vec4 vI; uniform float uTime; void main() { float a = pow(1.0 - vQ.y, 3.0) * step(vI.x, 1.0) * (0.75 + 0.25 * sin(vQ.x * 150.8 + uTime * 6.0)); gl_FragColor = vec4(vec3(1.0, 0.16, 0.05) * a * (0.35 + vI.x * 0.65), 1.0); }';
const BLOB_VERT = `varying vec3 vN; varying vec3 vV; varying float vB; uniform float uTime;
${NOISE_GLSL}
void main() {
  float b = fbm3(position * 5.0 + vec3(0.0, uTime * 2.4, float(gl_InstanceID) * 3.7), 3); vB = b;
  vec4 w = modelMatrix * instanceMatrix * vec4(position * (0.75 + b * 0.55), 1.0);
  vN = normalize(mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BLOB = `varying vec3 vN; varying vec3 vV; varying float vB;
void main() {
  vec3 n = normalize(vN), v = normalize(vV); float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0), spec = pow(max(dot(n, normalize(v + vec3(0.3, 0.9, 0.2))), 0.0), 60.0);
  gl_FragColor = vec4(mix(vec3(0.16, 0.4, 0.03), vec3(0.55, 1.0, 0.12), rim * 0.8 + (vB - 0.4)) * 1.5 + vec3(0.7, 1.0, 0.3) * rim + spec * 1.6, 1.0);
}`;

/** Acid in flight and on the ground, mortar warnings, laser sights and dropped ammunition. */
export class HazardViews {
  readonly group = new THREE.Group();
  readonly beams = new Beams(H.maxLobs + H.maxPicks * 2);
  private time = { value: 0 };
  private blobs: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;
  private warns: THREE.InstancedMesh;
  private walls: THREE.InstancedMesh;
  private crates: THREE.InstancedMesh;
  private dots: THREE.Points;
  private dotN = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(private dir: Director, private ground: GroundFn = () => null) {
    const disc = (frag: string, max: number, additive = false): THREE.InstancedMesh => this.make(new THREE.CircleGeometry(1.15, 48).rotateX(-Math.PI / 2), BASE, frag, max, { blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    this.blobs = this.make(new THREE.IcosahedronGeometry(H.lobSize, 4), BLOB_VERT, BLOB, H.maxLobs * H.drops, { transparent: false, depthWrite: true });
    this.pools = disc(POOL, H.maxLobs);
    this.warns = disc(WARN, H.maxMortars);
    this.walls = this.make(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), WALL_VERT, WALL, H.maxMortars, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.crates = new THREE.InstancedMesh(ammoCrate(), kitMaterial(), H.maxPicks);
    this.crates.castShadow = this.crates.receiveShadow = true;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(H.maxLasers * 3), 3));
    this.dots = new THREE.Points(dg, dimInHaze(new THREE.PointsMaterial({ size: H.dotSize, map: typeof document === 'undefined' ? null : glowTexture('rgba(255,200,180,1)', 'rgba(255,30,10,0)', 64), color: 0xff6a50, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    this.group.add(this.blobs, this.pools, this.warns, this.walls, this.crates, this.dots, this.beams.mesh);
    for (const o of this.group.children) {
      o.frustumCulled = false;
      o.renderOrder = FX.order;
    }
    this.dots.visible = false;
    for (const im of [this.blobs, this.pools, this.warns, this.walls, this.crates]) im.count = 0;
  }
  private make(geo: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, max: number, o: THREE.ShaderMaterialParameters): THREE.InstancedMesh {
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
    return new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uSun: haze.sunDir as unknown as THREE.IUniform }, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...o }), max);
  }
  /** Lay a disc on the ground at the slope found around it. */
  private lie(x: number, y: number, z: number, r: number, out: THREE.Matrix4): void {
    const h = (dx: number, dz: number): number => {
      const g = this.ground(x + dx, y + 1, z + dz);
      return g === null || Math.abs(g - y) > r ? y : g;
    }, e = r * 0.6;
    const px = h(e, 0), nx = h(-e, 0), pz = h(0, e), nz = h(0, -e);
    this.q.setFromUnitVectors(this.a.set(0, 1, 0), this.b.set((nx - px) / (2 * e), 1, (nz - pz) / (2 * e)).normalize());
    out.compose(this.a.set(x, Math.max(y, (px + nx + pz + nz) / 4) + H.lift, z), this.q, this.s.set(r, r, r));
  }
  private info(im: THREE.InstancedMesh): THREE.InstancedBufferAttribute {
    return im.geometry.attributes.aInfo as THREE.InstancedBufferAttribute;
  }
  begin(dt: number): void {
    this.time.value += dt;
    this.dotN = 0;
    this.beams.begin();
  }
  /** Laser sight from a rifle to where it points. charge 0-1 brightens it. */
  laser(from: THREE.Vector3, to: THREE.Vector3, charge: number): void {
    if (this.dotN >= H.maxLasers) return;
    this.beams.add(from, to, H.laser, (0.35 + charge * 0.9) * (0.9 + 0.1 * Math.sin(this.time.value * 60)), H.laserWidth * (1 + charge));
    const p = this.dots.geometry.attributes.position as THREE.BufferAttribute;
    this.a.copy(from).sub(to).setLength(0.06).add(to);
    p.setXYZ(this.dotN++, this.a.x, this.a.y, this.a.z);
  }
  end(): void {
    const p = this.dir.proj, m = this.m, t = this.time.value;
    let n = 0;
    for (const l of p.lobs.slice(0, H.maxLobs)) {
      const k = l.t / l.dur;
      for (let i = 0; i < H.drops; i++) {
        const kk = k - i * H.dropGap;
        if (kk < 0) break;
        lobAt(l, kk, this.a);
        lobAt(l, kk + 0.01, this.b).sub(this.a);
        this.q.setFromUnitVectors(this.s.set(0, 0, 1), this.b.normalize());
        const r = i === 0 ? 1 : 0.62 * Math.pow(0.72, i);
        if (i === 0) this.beams.add(lobAt(l, Math.max(0, k - H.dropGap * H.drops), new THREE.Vector3()), this.a, H.acid, 0.35, 0.05, H.lobSize, 1);
        this.blobs.setMatrixAt(n++, m.compose(this.a, this.q, this.s.set(r * 0.88, r * 0.88, r * 1.3)));
      }
    }
    this.flush(this.blobs, n);
    n = Math.min(H.maxLobs, p.pools.length);
    for (let i = 0; i < n; i++) {
      const o = p.pools[i], left = Math.min(1, o.t * 5) * Math.min(1, (SPITTER.poolTime - o.t) * 2);
      this.lie(o.x, o.y, o.z, o.r, m);
      this.pools.setMatrixAt(i, m);
      this.info(this.pools).setXYZW(i, o.t, Math.abs(o.x * 3.1 + o.z * 7.7) % 50, Math.max(0, left), 0);
    }
    this.flush(this.pools, n);
    n = Math.min(H.maxMortars, p.mortars.length);
    for (let i = 0; i < n; i++) {
      const o = p.mortars[i], k = o.t / FOREMAN.mortarWarn;
      this.lie(o.x, o.y, o.z, FOREMAN.mortarRadius, m);
      this.warns.setMatrixAt(i, m);
      this.info(this.warns).setXYZW(i, k, 0, 0, 0);
      this.walls.setMatrixAt(i, m.compose(this.a.set(o.x, o.y - 0.2, o.z), this.q.identity(), this.s.set(FOREMAN.mortarRadius, H.wallHeight, FOREMAN.mortarRadius)));
      this.info(this.walls).setXYZW(i, k, 0, 0, 0);
    }
    this.flush(this.warns, n);
    this.flush(this.walls, n);
    n = Math.min(H.maxPicks, this.dir.pickups.length);
    for (let i = 0; i < n; i++) {
      const o = this.dir.pickups[i];
      this.lie(o.x, o.y, o.z, 0.4, m);
      this.crates.setMatrixAt(i, m.compose(this.a.setFromMatrixPosition(m), this.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.x * 5 + o.z)), this.s.setScalar(1)));
      this.b.copy(this.a);
      this.b.y += H.markerHeight;
      this.beams.add(this.b, this.a, H.marker, 0.5 + 0.12 * Math.sin(t * 3 + i), 0.02, 0.09, 1);
    }
    this.flush(this.crates, n);
    this.beams.end();
    this.dots.visible = this.dotN > 0;
    this.dots.geometry.setDrawRange(0, this.dotN);
    this.dots.geometry.attributes.position.needsUpdate = true;
  }
  private flush(im: THREE.InstancedMesh, n: number): void {
    im.count = n;
    im.visible = n > 0;
    if (!n) return;
    im.instanceMatrix.needsUpdate = true;
    if (im.geometry.attributes.aInfo) im.geometry.attributes.aInfo.needsUpdate = true;
  }
}
