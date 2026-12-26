import * as THREE from 'three';
import { active } from '../core/quality';
import { Rng, fbm } from '../core/rng';
import type { XZ } from '../data/layouts';
import { PRESSED, PRINT, RUT, TRAIL } from '../data/tracks';
import { SURF, SURFACES } from '../data/surfaces';
import { litByLamps } from './lampLight';
import { SURF_SAMPLE, extendMaterial, surfaceTexture } from './surfaces';

type Ground = (x: number, z: number) => number;

/** Relief of a mark in metres across (p.x) and along (p.y): negative is pressed in, positive is the lip pushed up beside it. */
const RELIEF = {
  tyre: `float relief(vec2 p) {
  float e = abs(p.x), in_ = 1.0 - smoothstep(0.125, 0.165, e), lip = smoothstep(0.15, 0.185, e) * (1.0 - smoothstep(0.185, 0.23, e));
  float bar = smoothstep(0.25, 0.5, abs(fract((p.y + e * 0.9) / 0.15) - 0.5) * 2.0), split = smoothstep(0.012, 0.022, e);
  return lip * 0.4 - in_ * (0.62 + 0.38 * bar * split);
}`,
  boot: `float relief(vec2 p) {
  // Sole and heel, narrower at the arch.
  float w = mix(0.036, 0.049, smoothstep(-0.05, 0.05, p.y)), sole = length(vec2(p.x, max(abs(p.y - 0.035) - 0.062, 0.0))) - w, heel = length(vec2(p.x, max(abs(p.y + 0.105) - 0.012, 0.0))) - 0.035;
  float d = min(sole, heel), in_ = 1.0 - smoothstep(-0.008, 0.006, d), lip = smoothstep(-0.002, 0.014, d) * (1.0 - smoothstep(0.014, 0.05, d));
  float bar = smoothstep(0.2, 0.5, abs(fract(p.y / 0.034) - 0.5) * 2.0);
  return lip * 0.3 - in_ * (0.68 + 0.32 * bar);
}`,
} as const;

/** Snow pressed by a tyre or a boot. Lit like the snow around it, so only the shape and the darker packed floor show. */
function pressedMaterial(kind: keyof typeof RELIEF): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: PRESSED.color, roughness: 0.7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  return litByLamps(extendMaterial(m, 'pressed:' + kind, (s) => {
    Object.assign(s.uniforms, { uDirt: { value: new THREE.Color(PRESSED.dirt) }, uSurfTex: surfaceTexture });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aAt, aDir; attribute vec2 aMark; varying vec2 vAt, vMark, vWhere; varying vec3 vAlong;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vAt = aAt; vMark = aMark; vWhere = (modelMatrix * vec4(transformed, 1.0)).xz;
#ifdef USE_INSTANCING
  vWhere = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;
  vAlong = normalize((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz);
#else
  vAlong = normalize((modelViewMatrix * vec4(aDir.x, 0.0, aDir.y, 0.0)).xyz);
#endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vAt, vMark, vWhere; varying vec3 vAlong; uniform vec3 uDirt;\n${SURF_SAMPLE}\n${RELIEF[kind]}\nfloat dent; vec4 powder;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  powder = surfRead(vWhere.yx / ${SURFACES.snow.size.toFixed(2)}, ${SURF.snow.toFixed(1)});
  // Loose snow crumbles into the edges, and has blown back over some stretches.
  vec2 crumb = powder.xy * ${PRESSED.crumble[kind].toFixed(4)};
  dent = relief(vAt + crumb);
  float blown = smoothstep(${PRESSED.blown[0].toFixed(2)}, ${PRESSED.blown[1].toFixed(2)}, surfRead(vWhere / ${PRESSED.drift.toFixed(1)}, ${SURF.snow.toFixed(1)}).z + powder.z * 0.35);
  // vMark: how strong the mark is, and how much snow lies there.
  diffuseColor.rgb = mix(uDirt, diffuseColor.rgb * (1.0 + ${PRESSED.shade.toFixed(2)} * min(dent, 0.0) + 0.25 * max(dent, 0.0) + powder.z * 0.3), vMark.y);
  diffuseColor.a = clamp(max(-dent * 1.35, dent * 1.2), 0.0, 1.0) * vMark.x * (1.0 - 0.75 * blown);
  if (diffuseColor.a < 0.01) discard;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  const float e = 0.004;
  vec2 at = vAt + powder.xy * ${PRESSED.crumble[kind].toFixed(4)};
  vec3 al = normalize(vAlong - normal * dot(vAlong, normal)), ac = cross(al, normal);
  float gx = relief(at + vec2(e, 0.0)) - relief(at - vec2(e, 0.0)), gy = relief(at + vec2(0.0, e)) - relief(at - vec2(0.0, e));
  // Far away the relief is finer than a pixel and would only sparkle.
  float k = ${PRESSED[kind].toFixed(3)} / (2.0 * e) / (1.0 + dot(vViewPosition, vViewPosition) * 0.004);
  normal = normalize(normal - (ac * gx + al * gy) * k);
}`);
  }));
}

/** Smooth line through the road points, sampled evenly, with a slow wander so it reads as driven by hand. */
export function roadLine(road: XZ[], seed: number, aside = 0): { x: number; z: number; dx: number; dz: number }[] {
  const c = new THREE.CatmullRomCurve3(road.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal'), n = Math.max(2, Math.round(c.getLength() / RUT.step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), o = aside + (fbm(i * 0.05, seed * 3.7, seed, 2) - 0.5) * 2 * RUT.wander;
    return { x: p.x - t.z * o, z: p.z + t.x * o, dx: t.x, dz: t.z };
  });
}

/** Two passes of tyre ruts along each road, laid on the drawn ground. snow gives how much snow lies at a point, 0 to 1. */
export function buildRuts(roads: XZ[][], ground: Ground, snow: Ground): THREE.Mesh {
  const pos: number[] = [], at: number[] = [], dir: number[] = [], mark: number[] = [], idx: number[] = [], w = RUT.width / 2;
  roads.forEach((road, r) => [0, RUT.stray].forEach((aside, pass) => {
    const line = roadLine(road, r * 2 + pass + 1, aside);
    for (const wheel of [-1, 1]) {
      line.forEach((p, i) => {
        const end = Math.min(1, Math.min(i, line.length - 1 - i) / 6);
        for (const s of [-1, 0, 1]) {
          const o = (wheel * RUT.gauge) / 2 + s * w, x = p.x - p.dz * o, z = p.z + p.dx * o, k = snow(x, z);
          pos.push(x, ground(x, z) + RUT.lift, z);
          at.push(s * w, i * RUT.step);
          dir.push(p.dx, p.dz);
          mark.push(end * (pass ? 0.75 : 1) * (PRESSED.onGravel + (PRESSED.onSnow - PRESSED.onGravel) * k), k);
        }
        if (i) for (const s of [0, 1]) {
          const b = pos.length / 3 - 3 + s, a = b - 3;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      });
    }
  }));
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['aAt', at, 2], ['aDir', dir, 2], ['aMark', mark, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, pressedMaterial('tyre'));
  m.name = 'ruts';
  m.receiveShadow = true;
  return m;
}

/** Room for a number of boot prints: one flat piece each, with its strength and the snow under it in `mark`. */
function printMesh(count: number, name: string): { mesh: THREE.InstancedMesh; mark: THREE.InstancedBufferAttribute } {
  const g = new THREE.PlaneGeometry(PRINT.width, PRINT.length).rotateX(-Math.PI / 2), p = g.attributes.position;
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i) * PRINT.fit[0], -p.getZ(i) * PRINT.fit[1]]).flat(), 2));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(new Array(p.count * 2).fill(0), 2));
  const mark = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  g.setAttribute('aMark', mark);
  const mesh = new THREE.InstancedMesh(g, pressedMaterial('boot'), count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, mark };
}

const UP = new THREE.Vector3(), FWD = new THREE.Vector3(), RIGHT = new THREE.Vector3();
/** Lays a print flat on the ground at (x, z), toes towards (fx, fz). */
function layPrint(m: THREE.Matrix4, x: number, z: number, fx: number, fz: number, ground: Ground): THREE.Matrix4 {
  const e = PRINT.length / 2;
  UP.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
  FWD.set(fx, 0, fz).addScaledVector(UP, -(fx * UP.x + fz * UP.z)).normalize();
  RIGHT.crossVectors(FWD, UP);
  return m.makeBasis(RIGHT, UP, FWD.negate()).setPosition(x, ground(x, z) + RUT.lift, z);
}

/** Prints left by people who walked each line several times, there and back by turns. They stay as they are. */
export function buildTrail(lines: XZ[][], ground: Ground, snow: Ground, passes: number = TRAIL.passes[active.q.id]): THREE.InstancedMesh {
  const prints: { x: number; z: number; fx: number; fz: number; k: number; s: number }[] = [], T = TRAIL;
  lines.forEach((line, l) => {
    const c = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal'), len = c.getLength();
    for (let pass = 0; pass < passes; pass++) {
      const r = new Rng(l * 131 + pass * 17 + 5), back = pass % 2 ? -1 : 1, aside = r.range(-T.spread, T.spread), fresh = T.oldest + (1 - T.oldest) * ((pass + 1) / passes);
      for (let d = r.range(0, T.stride), i = 0; d < len; d += T.stride * (1 + r.range(-T.uneven, T.uneven)), i++) {
        const p = c.getPointAt(d / len), t = c.getTangentAt(d / len), foot = (i % 2 ? 1 : -1) * back;
        const o = aside + (fbm(d / T.wave, pass * 3.1, l * 7 + 11, 2) - 0.5) * 2 * T.wander + (foot * T.gauge) / 2, x = p.x - t.z * o, z = p.z + t.x * o, k = snow(x, z);
        if (k < PRINT.snow) continue;
        const turn = r.range(-T.turn, T.turn) + foot * 0.1, cs = Math.cos(turn), sn = Math.sin(turn), end = Math.min(1, Math.min(d, len - d) / 1.5 + 0.25);
        prints.push({ x, z, fx: (t.x * cs - t.z * sn) * back, fz: (t.x * sn + t.z * cs) * back, k, s: PRESSED.onSnow * fresh * end });
      }
    }
  });
  const { mesh, mark } = printMesh(Math.max(1, prints.length), 'trail'), m = new THREE.Matrix4();
  prints.forEach((p, i) => {
    mesh.setMatrixAt(i, layPrint(m, p.x, p.z, p.fx, p.fz, ground));
    mark.setXY(i, p.s, p.k);
  });
  mesh.count = prints.length;
  return mesh;
}

/** Boot prints behind a walker. The oldest fade and are reused. */
export class Footprints {
  mesh: THREE.InstancedMesh;
  private mark: THREE.InstancedBufferAttribute;
  private next = 0;
  private made = 0;
  private m = new THREE.Matrix4();

  constructor(private ground: Ground, private snow: Ground, readonly count = active.q.prints) {
    ({ mesh: this.mesh, mark: this.mark } = printMesh(count, 'prints'));
    this.mesh.count = 0;
  }

  /** A foot came down with its ankle over a point: leaves a print if there is snow. */
  press(at: { x: number; y: number; z: number; yaw: number }): void {
    const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw), x = at.x + fx * PRINT.ahead, z = at.z + fz * PRINT.ahead, y = this.ground(x, z), k = this.snow(x, z);
    if (Math.abs(at.y - y) > PRINT.gap || k < PRINT.snow) return;
    this.mesh.setMatrixAt(this.next, layPrint(this.m, x, z, fx, fz, this.ground));
    this.mark.setXY(this.next, 0, k);
    this.next = (this.next + 1) % this.count;
    this.made = Math.min(this.made + 1, this.count);
    this.mesh.count = this.made;
    for (let i = 0; i < this.made; i++) {
      const age = (this.next - 1 - i + this.count) % this.count, left = 1 - age / this.count;
      this.mark.setX(i, PRESSED.onSnow * Math.min(1, left / (1 - PRINT.fresh)));
    }
    this.mesh.instanceMatrix.needsUpdate = this.mark.needsUpdate = true;
  }
}

/** Everything that has marked the snow: ruts on the roads and the commander's own prints. */
export class Tracks {
  group = new THREE.Group();
  prints: Footprints;
  constructor(roads: XZ[][], ground: Ground, snow: Ground, trails: XZ[][] = []) {
    this.prints = new Footprints(ground, snow);
    this.group.add(this.prints.mesh);
    if (trails.length) this.group.add(buildTrail(trails, ground, snow));
    if (roads.length) this.group.add(buildRuts(roads, ground, snow));
  }
}
