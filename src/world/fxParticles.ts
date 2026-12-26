import * as THREE from 'three';
import { FX, SHIELD_LOOK } from '../data/fx';
import { HEX_GLSL } from './figureLight';
import { puffTexture, smokeTexture } from './fxPools';
import { dimInHaze } from './haze';

const SMOKE_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uHalfH;
varying float vAlpha;
varying vec3 vColor;
varying vec4 vWisp;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = aSize * projectionMatrix[1][1] * uHalfH / max(0.2, -mvPosition.z);
  // Each puff is one of four wisps, turned its own way. Puffs thin out before they fill the view.
  float id = float(gl_VertexID), turn = id * 2.399 + aSize * 0.12;
  vWisp = vec4(cos(turn), sin(turn), mod(id, 2.0), mod(floor(id * 0.5), 2.0));
  vAlpha = aAlpha * smoothstep(${FX.wisp.near[0].toFixed(2)}, ${FX.wisp.near[1].toFixed(2)}, -mvPosition.z);
  vColor = aColor;
  #include <fog_vertex>
}`;
const SMOKE_FRAG = `
uniform sampler2D map;
varying float vAlpha;
varying vec3 vColor;
varying vec4 vWisp;
#include <fog_pars_fragment>
void main() {
#ifdef WISPS
  vec2 p = gl_PointCoord - 0.5;
  p = vec2(p.x * vWisp.x - p.y * vWisp.y, p.x * vWisp.y + p.y * vWisp.x);
  if (dot(p, p) > 0.245) discard;
  vec4 t = texture2D(map, (p + 0.5 + vWisp.zw) * 0.5);
  float a = t.a * vAlpha, lit = t.r * 1.25;
#else
  float a = texture2D(map, gl_PointCoord).a * vAlpha, lit = 1.0;
#endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * lit, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

interface Puff {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  s0: number;
  s1: number;
  a: number;
}

/**
 * Soft billboard particles with normal blending: muzzle smoke, impact dust, blast columns, steam, mist and motes.
 * One draw call; per-particle size, alpha and colour. Additive mode for glowing motes.
 */
export class SoftParticles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private col: Float32Array;
  private items: Puff[] = [];
  private next = 0;
  private mat: THREE.ShaderMaterial;
  /** thick: rolling blast smoke in place of thin wisps. */
  constructor(max: number = FX.maxSmoke, additive = false, thick = false) {
    this.pos = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.col = new Float32Array(max * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uHalfH: { value: 360 } }]),
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: true,
      defines: additive ? {} : { WISPS: 1 },
    });
    if (additive) dimInHaze(this.mat);
    this.mat.uniforms.map.value = additive ? puffTexture() : smokeTexture(thick);
    this.points = new THREE.Points(geo, this.mat);
    // Sizes are in metres, so they follow whatever resolution is being drawn.
    this.points.onBeforeRender = (r) => {
      this.mat.uniforms.uHalfH.value = (r.getRenderTarget()?.height ?? r.domElement.height) / 2;
      this.mat.uniformsNeedUpdate = true;
    };
    this.points.frustumCulled = false;
    this.points.visible = false;
    for (let i = 0; i < max; i++) this.items.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0, s1: 0, a: 0 });
  }
  /** One puff: start position, velocity, life, start and end size (m), peak alpha, colour. */
  emit(p: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, life: number, s0: number, s1: number, a: number, color: number): void {
    const i = this.next++ % this.items.length;
    const q = this.items[i];
    q.vx = v.x;
    q.vy = v.y;
    q.vz = v.z;
    q.life = q.max = life * (0.8 + Math.random() * 0.4);
    q.s0 = s0;
    q.s1 = s1;
    q.a = a;
    this.pos.set([p.x, p.y, p.z], i * 3);
    const c = new THREE.Color(color);
    this.col.set([c.r, c.g, c.b], i * 3);
  }
  /** A cluster of puffs spreading from a point. */
  burst(p: THREE.Vector3, n: number, spread: number, rise: number, life: number, s0: number, s1: number, a: number, color: number): void {
    for (let k = 0; k < n; k++) {
      const v = { x: (Math.random() - 0.5) * spread, y: rise * (0.5 + Math.random() * 0.8), z: (Math.random() - 0.5) * spread };
      this.emit(p, v, life, s0, s1, a, color);
    }
  }
  update(dt: number): void {
    let any = false;
    for (let i = 0; i < this.items.length; i++) {
      const q = this.items[i];
      if (q.life <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      any = true;
      q.life -= dt;
      const drag = Math.max(0, 1 - dt * 1.5);
      q.vx *= drag;
      q.vz *= drag;
      const j = i * 3;
      this.pos[j] += q.vx * dt;
      this.pos[j + 1] += q.vy * dt;
      this.pos[j + 2] += q.vz * dt;
      const k = 1 - Math.max(0, q.life) / q.max;
      this.size[i] = q.s0 + (q.s1 - q.s0) * Math.sqrt(k);
      // Quick fade in, long fade out.
      this.alpha[i] = q.a * Math.min(1, k * 8) * (1 - k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    this.points.visible = any;
  }
}

/** Spark streaks: short additive lines that trail their velocity and fall. One draw call. */
export class Sparks {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array;
  private col: Float32Array;
  private items: { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; c: THREE.Color }[] = [];
  private next = 0;
  constructor(max: number = FX.maxSparks) {
    this.pos = new Float32Array(max * 6);
    this.col = new Float32Array(max * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(geo, dimInHaze(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    for (let i = 0; i < max; i++) this.items.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color() });
  }
  spray(p: THREE.Vector3, normal: THREE.Vector3, n: number, speed: number, color: number): void {
    for (let k = 0; k < n; k++) {
      const s = this.items[this.next++ % this.items.length];
      s.p.copy(p);
      s.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(1.6).add(normal).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      s.life = s.max = FX.sparkLife * (0.5 + Math.random());
      s.c.set(color);
    }
  }
  update(dt: number): void {
    let any = false;
    this.items.forEach((s, i) => {
      const j = i * 6;
      if (s.life <= 0) {
        this.col.fill(0, j, j + 6);
        return;
      }
      any = true;
      s.life -= dt;
      s.v.y += FX.gravity * 0.6 * dt;
      s.p.addScaledVector(s.v, dt);
      const k = Math.max(0, s.life / s.max);
      const t = FX.sparkTrail;
      this.pos.set([s.p.x, s.p.y, s.p.z, s.p.x - s.v.x * t, s.p.y - s.v.y * t, s.p.z - s.v.z * t], j);
      this.col.set([s.c.r * 2 * k, s.c.g * 2 * k, s.c.b * 2 * k, 0, 0, 0], j);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
    this.lines.geometry.attributes.color.needsUpdate = true;
    this.lines.visible = any;
  }
}

/** Patch of shield that flares where a shot lands: a few hexes on a shell round the body, never the whole of it, so the view stays clear. */
export class ShieldBubble {
  readonly mesh: THREE.Mesh;
  private t = 0;
  private mat: THREE.ShaderMaterial;
  constructor() {
    const S = SHIELD_LOOK;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uAmt: { value: 0 }, uColor: { value: new THREE.Color(S.color) }, uDir: { value: new THREE.Vector3(0, 0, 1) } },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uAmt; uniform vec3 uColor, uDir; varying vec3 vP;
${HEX_GLSL}
void main() {
  vec3 p = normalize(vP), t = normalize(cross(uDir, vec3(0.0, 1.0, 0.001))), b = cross(t, uDir);
  float far = acos(clamp(dot(p, uDir), -1.0, 1.0)), grow = 1.0 - uAmt, reach = ${S.patch.toFixed(2)} * (0.45 + 0.55 * sqrt(grow));
  if (far > reach) discard;
  float edge = hexEdge(vec2(dot(p, t), dot(p, b)) * ${S.cells.toFixed(1)}), ring = smoothstep(0.16, 0.0, abs(far - reach * 0.86)), inside = smoothstep(reach, reach * 0.3, far);
  gl_FragColor = vec4(uColor * uAmt * smoothstep(reach, reach * 0.7, far) * (edge * (0.12 + inside * 0.42 + ring * 0.4) + inside * 0.07), 1.0);
}`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.mat);
    this.mesh.scale.set(...S.shell);
    this.mesh.visible = false;
  }
  /** dir: from the body toward where the shot came from. */
  hit(dir: THREE.Vector3): void {
    this.t = SHIELD_LOOK.time;
    (this.mat.uniforms.uDir.value as THREE.Vector3).copy(dir).normalize();
  }
  update(dt: number, center: THREE.Vector3): void {
    this.t = Math.max(0, this.t - dt);
    this.mesh.visible = this.t > 0;
    if (!this.mesh.visible) return;
    this.mesh.position.copy(center).y -= SHIELD_LOOK.drop;
    this.mat.uniforms.uAmt.value = this.t / SHIELD_LOOK.time;
  }
}
