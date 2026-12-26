import * as THREE from 'three';
import { SNOWDRESS } from '../data/ambience';
import { HEAPS, SCRAP } from '../data/litter';
import { SURF, SURFACES } from '../data/surfaces';
import { KORR } from '../data/layouts';
import { Rng, valueNoise } from '../core/rng';
import type { BoxPrim, Prim } from './level';
import { extendMaterial } from './extendMaterial';
import { LodField, type LodItem } from './flora/lodField';
import { litterGeometry } from './models/litter';
import { kitMaterial } from './models/registry';
import { groundNormal, type OpenGround } from './stones';
import type { TerrainDef } from './terrain';

/** Metal that has lain out in the snow: it settles on whatever looks up, and lies deepest close to the ground. */
export function scrapMaterial(): THREE.MeshStandardMaterial {
  const S = SURFACES.snow, T = SCRAP.snow, f = (n: number): string => n.toFixed(3);
  return extendMaterial(kitMaterial(), 'scrap', (s) => {
    s.uniforms.uTop = { value: new THREE.Color(SNOWDRESS.driftColor) };
    s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vLayP; varying vec3 vLayN; varying float vLayH;\n#include <common>').replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 layW = vec4(transformed, 1.0);
  float layY = 0.0;
  #ifdef USE_INSTANCING
  layW = instanceMatrix * layW;
  layY = instanceMatrix[3].y;
  #endif
  vLayP = (modelMatrix * layW).xyz;
  vLayH = layW.y - layY;
  vLayN = inverseTransformDirection(transformedNormal, viewMatrix);
}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'uniform vec3 uTop; varying vec3 vLayP; varying vec3 vLayN; varying float vLayH;\n#include <common>')
      .replace('float roughnessFactor = clamp(vSurfA.y + surfT.y, 0.04, 1.0);', `vec4 layT = surfRead(vLayP.zx / ${f(S.size)}, ${f(SURF.snow)});
float layK = smoothstep(${f(T.from)}, ${f(T.to)}, normalize(vLayN).y + layT.z * ${f(T.fray)} + surfRead(vLayP.xz / ${f(T.broad)}, 1.0).z * ${f(T.patch)} + ${f(T.low)} * (1.0 - smoothstep(0.0, ${f(T.deep)}, vLayH)));
diffuseColor.rgb = mix(diffuseColor.rgb, uTop * (1.0 + layT.z * ${f(T.tone)}), layK);
surfGrad *= 1.0 - layK;
float roughnessFactor = clamp(mix(vSurfA.y + surfT.y, ${f(S.rough)}, layK), 0.04, 1.0);`)
      .replace('float metalnessFactor = vSurfA.z;', 'float metalnessFactor = vSurfA.z * (1.0 - layK);');
  });
}

/** The pieces of a heap and where they lie in the level. y is the ground under its middle. */
export function heapPieces(p: BoxPrim, y: number, variant: number): { kind: string; m: THREE.Matrix4 }[] {
  const at = new THREE.Matrix4().makeRotationY(p.rotY ?? 0).setPosition(p.x, y, p.z), q = new THREE.Quaternion(), e = new THREE.Euler();
  return HEAPS[variant % HEAPS.length].map(([kind, px, py, pz, yaw, lean, tip, size]) => ({
    kind, m: new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q.setFromEuler(e.set(lean, yaw, tip, 'YXZ')), new THREE.Vector3().setScalar(size)).premultiply(at),
  }));
}

/** Snow that has filled a heap from below and run out round it. Its colours thin it out at the edge, as those of a drift do. */
export function heapBank(p: BoxPrim, ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const B = SCRAP.bank, n = B.round, c = Math.cos(p.rotY ?? 0), s = Math.sin(p.rotY ?? 0), pos: number[] = [], col: number[] = [], idx: number[] = [];
  const put = (lx: number, lz: number, r: number): void => {
    const x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, k = (1 - r * r) ** 2;
    pos.push(x, ground(x, z) + B.height * k * (0.55 + 0.9 * valueNoise(x * 1.7, z * 1.7, 57)) + 0.015 * (1 - r), z);
    col.push(1, 1, 1, Math.min(1, (1 - r) * 2.4));
  };
  put(0, 0, 0);
  for (let i = 1; i <= B.rings; i++)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, r = i / B.rings, out = r * (0.8 + 0.4 * valueNoise(Math.cos(a) * 1.4 + p.x, Math.sin(a) * 1.4 + p.z, 58));
      put(Math.cos(a) * out * p.w * B.reach, Math.sin(a) * out * p.d * B.reach, r);
    }
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    idx.push(0, 1 + m, 1 + k);
    for (let i = 0; i < B.rings - 1; i++) {
      const a = 1 + i * n;
      idx.push(a + k, a + m, a + n + k, a + m, a + n + m, a + n + k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Every place in the level where scrap has been thrown together. Only their boxes stop people; what is seen of them is made here. */
export const heaps = (prims: readonly Prim[]): BoxPrim[] => prims.filter((p): p is BoxPrim => p.kind === 'box' && p.model === 'heap');

/** Scrap in the yard and on the dock: the heaps, and single pieces that ended up beside walls, machines and containers. */
export function layScrap(terrain: TerrainDef, open: OpenGround, prims: readonly Prim[]): LodField[] {
  const S = SCRAP, r = new Rng(3307), items = new Map<string, LodItem[]>(), at: THREE.Vector3[] = [], n = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const add = (kind: string, m: THREE.Matrix4, size: number): void => {
    if (!items.has(kind)) items.set(kind, []);
    items.get(kind)!.push({ m, r: size, y: 0.2 * size, tint: new THREE.Color().setScalar(r.range(S.shade[0], S.shade[1])) });
  };
  heaps(prims).forEach((p, i) => heapPieces(p, p.y ?? terrain.height(p.x, p.z), i).forEach(({ kind, m }) => add(kind, m, 1.3)));
  const areas = [KORR.yard, KORR.dock], sides = prims.filter((p): p is BoxPrim => p.kind === 'box' && p.solid !== false && p.h >= 1 && Math.abs((p.y ?? 0) - terrain.height(p.x, p.z)) < 0.3 && areas.some((a) => p.x > a.x0 - 2 && p.x < a.x1 + 2 && p.z > a.z0 - 2 && p.z < a.z1 + 2));
  for (let tries = 0; tries < S.loose * 12 && at.length < S.loose; tries++) {
    const p = r.pick(sides), out = r.range(S.near[0], S.near[1]), along = r.next() - 0.5, way = r.next() < 0.5 ? -1 : 1, c = Math.cos(p.rotY ?? 0), s = Math.sin(p.rotY ?? 0);
    // Beside a long side more often than a short one.
    const [lx, lz] = r.next() * (p.w + p.d) < p.w ? [along * p.w, way * (p.d / 2 + out)] : [way * (p.w / 2 + out), along * p.d], x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, y = open(x, z);
    if (y === null || !areas.some((a) => x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) || at.some((o) => Math.hypot(o.x - x, o.z - z) < S.apart)) continue;
    const size = r.range(S.size[0], S.size[1]);
    groundNormal(terrain, x, z, n);
    n.x += r.spread() * S.tip;
    n.z += r.spread() * S.tip;
    q.setFromUnitVectors(up, n.normalize()).multiply(turn.setFromAxisAngle(up, r.next() * Math.PI * 2));
    const spot = new THREE.Vector3(x, y - S.sunk * size, z);
    at.push(spot);
    add(r.pick(S.kinds), new THREE.Matrix4().compose(spot, q, new THREE.Vector3().setScalar(size)), size);
  }
  const mat = scrapMaterial();
  return [...items].map(([kind, list]) => new LodField([litterGeometry(kind)], mat, list, [], S.view));
}
