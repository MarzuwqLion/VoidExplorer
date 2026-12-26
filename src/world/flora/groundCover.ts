import * as THREE from 'three';
import { COVER, SCAR } from '../../data/flora';
import { Rng } from '../../core/rng';
import { extendMaterial, surface } from '../surfaces';
import { swayTime } from '../sway';
import type { GroundMap } from './groundMap';
import { THROUGH_GLSL, WIND_GLSL, leafShade } from './leafMaterial';
import { scarSpots } from './scars';

export interface CoverOpts {
  count: number;
  /** Distance (m) from the middle of the patch at which plants have shrunk to nothing. */
  range: number;
  size: readonly [number, number];
  sway: number;
  /** 0 grows everywhere; higher values leave more bare ground between patches. */
  clear: number;
  seed: number;
  /** Plain blades take the colour of the ground they stand on; other plants bring their own. */
  blades?: boolean;
}

const f = (n: number): string => n.toFixed(4);
const vec = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
};
/** Everything one plant needs, worked out from its fixed seed and the terrain textures. */
const PLACE = `
attribute vec4 aSeed;
uniform sampler2D uGround; uniform sampler2D uGroundCol; uniform sampler2D uGrow;
uniform vec4 uPatch; uniform vec4 uMap; uniform vec4 uKind; uniform vec3 uFoot; uniform vec4 uScar[${SCAR.max}];
varying vec4 vCover; varying vec2 vScar;
${WIND_GLSL}
vec2 cvW; float cvS; float cvY; vec2 cvR;
void placeCover() {
  float L = uPatch.z;
  cvW = aSeed.xy * L; cvW += floor((uPatch.xy - cvW) / L + 0.5) * L;
  vec2 t = (cvW - uMap.x) / uMap.y;
  float grow = textureLod(uGrow, t * (1.0 - uMap.w) + 0.5 * uMap.w, 0.0).r * step(0.0, min(t.x, t.y)) * step(max(t.x, t.y), 1.0);
  grow *= 1.0 - smoothstep(${f(COVER.fade)}, 1.0, length(cvW - uPatch.xy) / (L * 0.5));
  float drift = 0.5 + 0.25 * (sin(cvW.x * 0.19 + 2.1 * sin(cvW.y * 0.083)) + sin(cvW.y * 0.23 + 1.7 * sin(cvW.x * 0.097)));
  grow *= smoothstep(uKind.z, uKind.z + 0.12, drift + 0.001);
  cvS = mix(uKind.x, uKind.y, fract(aSeed.w * 7.13)) * (0.72 + 0.5 * drift) * smoothstep(aSeed.w * 0.85, aSeed.w * 0.85 + 0.15, grow);
  vec2 q = t * (1.0 - uMap.z) + 0.5 * uMap.z;
  cvY = textureLod(uGround, q, 0.0).r;
  cvR = vec2(cos(aSeed.z), sin(aSeed.z));
  vCover = vec4(textureLod(uGroundCol, q, 0.0).rgb, 0.0);
  // Marks in the grass: x is how far down it lies, y how much of that is burnt.
  vScar = vec2(0.0);
  for (int i = 0; i < ${SCAR.max}; i++) {
    vec4 s = uScar[i]; float rr = abs(s.z), burnt = step(s.z, 0.0), k = s.w * (1.0 - smoothstep(rr * mix(0.7, 0.3, burnt), rr * 1.05, length(cvW - s.xy)));
    vScar = max(vScar, vec2(k, k * burnt));
  }
}
vec3 turnCover(vec3 v) { return vec3(v.x * cvR.x + v.z * cvR.y, v.y, v.z * cvR.x - v.x * cvR.y); }
`;
const MOVE = `
vec3 transformed = turnCover(position) * cvS;
{
  float h = max(position.y, 0.0), lie = vScar.x;
#ifdef COVER_SHRINKS
  transformed *= 1.0 - lie;
#else
  transformed = vec3(transformed.x + cvR.x * transformed.y * lie * ${f(SCAR.fall)}, transformed.y * (1.0 - lie * ${f(SCAR.flat)}), transformed.z + cvR.y * transformed.y * lie * ${f(SCAR.fall)});
#endif
  vec3 w = windAt(cvW, aSeed.w) * uKind.w * h * h * (0.6 + cvS) * (1.0 - lie);
  vec2 away = cvW - uFoot.xz; float d = length(away);
  float press = (1.0 - smoothstep(${f(COVER.press * 0.35)}, ${f(COVER.press)}, d)) * step(abs(cvY - uFoot.y), 1.5);
  w.xz += away / max(d, 0.05) * press * h * 0.42; w.y -= press * h * cvS * 0.62;
  transformed += w + vec3(cvW.x, cvY - 0.03, cvW.y);
  vCover.a = clamp(position.y, 0.0, 1.0);
}`;

/** A patch of grass, flowers or ferns that travels with the camera. Each plant keeps its own place on the ground; one draw call. */
export class GroundCover {
  readonly mesh: THREE.Mesh;
  private patch = new THREE.Vector4();
  private foot = new THREE.Vector3(0, -99, 0);
  private dir = new THREE.Vector3();

  constructor(shape: THREE.BufferGeometry, map: GroundMap, private o: CoverOpts) {
    const g = new THREE.InstancedBufferGeometry(), r = new Rng(o.seed), seed = new Float32Array(o.count * 4);
    g.index = shape.index;
    for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.attributes[k]);
    // Jittered grid: even cover without clumps or gaps.
    const side = Math.ceil(Math.sqrt(o.count)), cells = Array.from({ length: side * side }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(r.next() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (let i = 0; i < o.count; i++) seed.set([((cells[i] % side) + r.next()) / side, (Math.floor(cells[i] / side) + r.next()) / side, r.next() * Math.PI * 2, r.next()], i * 4);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = o.count;
    this.patch.z = o.range * 2;
    this.mesh = new THREE.Mesh(g, this.material(map));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  private material(map: GroundMap): THREE.Material {
    const { o } = this;
    const m: THREE.MeshStandardMaterial = o.blades ? new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide }) : leafShade(surface('leaf', { perVertex: true, vertexColors: true, side: THREE.DoubleSide }));
    const tip = new THREE.Color(COVER.tip.warm), grow = map.grow.image as { width: number };
    return extendMaterial(m, 'cover' + (o.blades ? ':blades' : ''), (s) => {
      Object.assign(s.uniforms, {
        uGround: { value: map.height }, uGroundCol: { value: map.color }, uGrow: { value: map.grow }, uWindT: swayTime,
        uPatch: { value: this.patch }, uFoot: { value: this.foot }, uScar: scarSpots, uMap: { value: new THREE.Vector4(map.min, map.size, 1 / map.n, 1 / grow.width) }, uKind: { value: new THREE.Vector4(o.size[0], o.size[1], o.clear, o.sway) },
      });
      s.vertexShader = (o.blades ? '' : '#define COVER_SHRINKS\n') + s.vertexShader
        .replace('#include <common>', '#include <common>\n' + PLACE)
        .replace('#include <beginnormal_vertex>', 'placeCover();\n#include <beginnormal_vertex>\nobjectNormal = turnCover(objectNormal);')
        .replace('#include <begin_vertex>', MOVE);
      if (!o.blades) return;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vCover; varying vec2 vScar;')
        .replace('#include <color_fragment>', `
float bladeT = vCover.a;
vec3 bladeTip = mix(vCover.rgb, vec3(${f(tip.r)}, ${f(tip.g)}, ${f(tip.b)}), ${f(COVER.tip.mix)} * bladeT) * ${f(COVER.tip.bright)};
diffuseColor.rgb = mix(vCover.rgb * ${f(COVER.root)}, bladeTip, bladeT);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(${vec(SCAR.acid.tint)}, mix(${vec(SCAR.burn.singe)}, ${vec(SCAR.burn.tint)}, smoothstep(0.45, 0.95, vScar.x)), step(0.5 * vScar.x, vScar.y)) * (0.6 + 0.4 * bladeT), min(1.0, vScar.x * 1.5) * 0.92);`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + THROUGH_GLSL.replace('LEAF_MASK', '(bladeT * bladeT)'));
    });
  }

  /** Follow the camera, and press plants aside under the player's feet. */
  update(cam: THREE.PerspectiveCamera, feet: THREE.Vector3): void {
    const d = cam.getWorldDirection(this.dir).setY(0);
    if (d.lengthSq() > 1e-6) d.normalize();
    const p = cam.matrixWorld.elements, k = this.o.range * COVER.ahead;
    this.patch.x = p[12] + d.x * k;
    this.patch.y = p[14] + d.z * k;
    this.foot.copy(feet);
  }
}
