import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TREE } from '../data/flora';
import { STACK as S, STACK_MIRROR, type StackDef } from '../data/lake';
import { LIGHTS } from '../data/skies';
import type { MissionPlanet } from '../data/names';
import { SURF } from '../data/surfaces';
import { active } from '../core/quality';
import { Rng, valueNoise } from '../core/rng';
import { boulderGeometry } from './flora/boulder';
import { floraMaterial } from './flora/leafMaterial';
import { treeGeometry } from './flora/plants';
import { noise3, rockMaterial, type RockTop } from './flora/rocks';
import { extendMaterial, SURF_SAMPLE, surfaceTexture } from './surfaces';
import { swayTime } from './sway';
import type { WaterMirror } from './water';

const TAU = Math.PI * 2, ss = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface StackShape {
  geo: THREE.BufferGeometry;
  /** The waterline, as x and z pairs going round. */
  shore: number[];
  /** The middle of the top, and how far the flat of it reaches. */
  top: { x: number; y: number; z: number; r: number; rise: number };
}

/**
 * One stack, standing at the origin with the water at y = 0: a many-cornered tower of rock in layers. Each layer stands a
 * little in or out from the one below, blocks have fallen from its corners, the waves have cut a notch round its foot and
 * the top is a low dome. Colour carries the banding of the rock, the wet foot, the salt line and the streaks that run down.
 */
export function stackShape(d: StackDef, rockA: THREE.Color, rockB: THREE.Color, fine: boolean): StackShape {
  const r = new Rng(d.seed * 7717 + 3), K = r.int(...S.corners), m = S.edge[fine ? 0 : 1], N = K * m;
  const ang = Array.from({ length: K }, (_, k) => ((k + r.range(-0.3, 0.3)) / K) * TAU), rad = ang.map(() => d.r * r.range(...S.spread));
  const taper = r.range(...S.taper), bulge = r.range(...S.bulge), way = r.range(0, TAU), lean = r.range(0, S.lean), lx = Math.cos(way) * lean, lz = Math.sin(way) * lean;
  // The plan is squeezed along one line, so that a stack is broad from one side and narrow from another.
  const line = r.range(0, TAU), ux = Math.cos(line), uz = Math.sin(line), squash = 1 - r.range(S.squash, 1);
  interface Ring { y: number; s: number; jit: number[]; tone: number; hue: number; joint?: boolean[] }
  const ones = rad.map(() => 1), rings: Ring[] = [];
  for (const y of [-S.under, 0, S.notch[0]]) rings.push({ y, s: S.foot, jit: ones, tone: 1, hue: 0 });
  // Layers, from the lip over the cut to the shoulder under the cap: hard ones in blocks, with soft ones worn back between them.
  const top = d.h - d.r * S.cap, held = rad.map(() => 0);
  let y = S.notch[1], was = S.foot, jit = ones, soft = true, shoulders = 0, bites: { k: number; depth: number; left: number }[] = [];
  while (y < top - 0.01) {
    const thin: boolean = !soft && top - y > S.bed[0] + S.thin.t[1] && r.chance(S.thin.chance);
    let t = thin ? r.range(...S.thin.t) : r.range(...S.bed);
    if (top - y - t < S.bed[0] * 0.6) t = top - y;
    const u = (y + t / 2) / d.h, full = 1 - taper * u ** 1.4 + bulge * Math.sin(Math.PI * u);
    let s = full * (thin ? 1 - r.range(...S.thin.back) : 1 + r.range(...S.step));
    if (Math.abs(s - was) < 0.014) s = was - 0.018;
    if (!thin) {
      bites = bites.filter((b) => --b.left > 0);
      if (r.chance(S.bite.chance)) bites.push({ k: r.int(0, K - 1), depth: r.range(...S.bite.depth), left: r.int(...S.bite.beds) });
      if (shoulders < S.shoulder.most && u > S.shoulder.from && r.chance(S.shoulder.chance)) {
        // One side steps back and stays back, all the way up.
        const k0 = r.int(0, K - 1), span = r.int(...S.shoulder.span), depth = r.range(...S.shoulder.depth);
        for (let q = 0; q <= span; q++) held[(k0 + q) % K] += depth * (q === 0 || q === span ? 0.5 : 1);
        shoulders++;
      }
      jit = rad.map((_, k) => Math.max(0.35, 1 + r.range(-S.block, S.block) - held[k] - bites.reduce((sum, b) => sum + (b.k === k ? b.depth : b.k === (k + 1) % K ? b.depth * 0.35 : 0), 0)));
    }
    // A soft layer is dark, and so is the corner behind a ledge.
    const tone = thin ? S.thin.tone : 1 + r.range(-S.bedTone, S.bedTone), hue = thin ? 0 : r.range(-S.bedHue, S.bedHue);
    // Hard layers are jointed: at some corners a dark crack runs from the bottom of the layer to its top.
    const joint = thin ? undefined : rad.map(() => r.chance(S.joint.chance));
    rings.push({ y, s, jit, tone: tone * (!thin && s < was ? S.ledge : 1), hue, joint }, { y: y + t, s: s * (thin ? 1 : r.range(0.985, 1)), jit, tone, hue, joint });
    was = s;
    soft = thin;
    y += t;
  }
  const last = rings[rings.length - 1], rise = d.r * S.cap * last.s;
  rings.push({ y: top + rise * 0.5, s: last.s * 0.84, jit: last.jit, tone: 1, hue: 0 }, { y: top + rise * 0.88, s: last.s * 0.5, jit: last.jit, tone: 1, hue: 0 });
  /** A corner of a ring, squeezed. */
  const corner = (R: Ring, k: number): [number, number] => {
    const x = Math.cos(ang[k]) * rad[k] * R.s * R.jit[k], z = Math.sin(ang[k]) * rad[k] * R.s * R.jit[k], along = (x * ux + z * uz) * squash;
    return [x - ux * along, z - uz * along];
  };

  const pos: number[] = [], col: number[] = [], idx: number[] = [], shore: number[] = [], c = new THREE.Color(), salt = new THREE.Color(S.salt.color);
  const streak = Array.from({ length: N }, (_, i) => ss(0.52, 0.8, valueNoise(i * (5.3 / m), d.seed * 3.1, 7)));
  rings.forEach((R) => {
    for (let k = 0; k < K; k++) {
      const [ax, az] = corner(R, k), [bx, bz] = corner(R, (k + 1) % K);
      for (let j = 0; j < m; j++) {
        const f = j / m, push = 1 + noise3((ax + (bx - ax) * f) * 0.3, R.y * 0.45, (az + (bz - az) * f) * 0.3, d.seed + 40) * 2 * S.rough;
        const x = (ax + (bx - ax) * f) * push + lx * R.y, z = (az + (bz - az) * f) * push + lz * R.y, i = k * m + j;
        pos.push(x, R.y, z);
        if (R.y === 0) shore.push(x, z);
        c.copy(rockA).lerp(rockB, Math.max(0, Math.min(1, (0.5 + 0.5 * Math.sin(R.y * S.band + valueNoise(i * (1.9 / m), 0.5, d.seed + 9) * 5)) * 0.75 + R.hue))).multiplyScalar(R.tone);
        c.multiplyScalar(1 - S.stain.strength * streak[i] * ss(1 - S.stain.run - 0.2, 1 - S.stain.run + 0.2, R.y / d.h));
        if (j === 0 && R.joint?.[k]) c.multiplyScalar(S.joint.shade);
        if (R.y <= S.wet.y) c.multiplyScalar(S.wet.shade);
        else if (R.y < S.wet.y + S.salt.width) c.lerp(salt, S.salt.strength);
        col.push(c.r, c.g, c.b);
      }
    }
  });
  for (let q = 0; q + 1 < rings.length; q++)
    for (let i = 0; i < N; i++) {
      const a = q * N + i, b = q * N + ((i + 1) % N), up = a + N, upB = b + N;
      idx.push(a, up, b, b, up, upB);
    }
  const peak = pos.length / 3, capY = top + rise, at = (rings.length - 1) * N;
  pos.push(lx * capY, capY, lz * capY);
  c.copy(rockA).lerp(rockB, 0.4);
  col.push(c.r, c.g, c.b);
  for (let i = 0; i < N; i++) idx.push(at + i, peak, at + ((i + 1) % N));
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  raw.setIndex(idx);
  // Layers stay crisp where they meet; along a face the rock is smooth.
  const geo = toCreasedNormals(raw, S.crease), nor = geo.getAttribute('normal'), tint = geo.getAttribute('color');
  for (let i = 0; i < nor.count; i++) {
    const k = 1 - (1 - S.below) * ss(-0.12, -0.6, nor.getY(i));
    tint.setXYZ(i, tint.getX(i) * k, tint.getY(i) * k, tint.getZ(i) * k);
  }
  const flat = Math.min(...rad.map((_, k) => Math.hypot(...corner(last, k)))) * 0.84;
  return { geo, shore, top: { x: lx * top, y: top, z: lz * top, r: flat, rise } };
}

/** The low rocks round the foot of a stack: where, how big, and which way turned. */
export function skerries(d: StackDef): { x: number; z: number; size: number; turn: number; seed: number }[] {
  const r = new Rng(d.seed * 331 + 17), K = S.skerries;
  return Array.from({ length: r.int(...K.n) }, () => {
    const a = r.range(0, TAU), out = d.r * r.range(...K.out);
    return { x: Math.cos(a) * out, z: Math.sin(a) * out, size: Math.max(1.2, d.r * r.range(...K.size)), turn: r.range(0, TAU), seed: r.int(1, 9) };
  });
}

/** Where trees stand on a stack's top: place, height and turn. */
export function stackTrees(d: StackDef, top: StackShape['top']): { x: number; y: number; z: number; h: number; turn: number }[] {
  const r = new Rng(d.seed * 911 + 29), T = S.trees, n = top.r < 2 ? 0 : Math.max(1, Math.min(T.most, Math.round((Math.PI * top.r * top.r) / T.per)));
  return Array.from({ length: n }, (_, i) => {
    const a = r.range(0, TAU), out = i ? top.r * T.out * Math.sqrt(r.range(0.15, 1)) : top.r * 0.15;
    // The dome falls away toward the rim, and a tree is set a little into it.
    return { x: top.x + Math.cos(a) * out, y: top.y + top.rise * (1 - 0.7 * (out / top.r) ** 2) - 0.35, z: top.z + Math.sin(a) * out, h: r.range(...T.height) * (i ? 1 : 1.12), turn: r.range(0, TAU) };
  });
}

/** Foam against the rock and pale shallows round it, as a ring that follows a waterline. Colour carries how much of each shows. */
function skirt(shore: number[], ox: number, oz: number, pos: number[], col: number[], idx: number[]): void {
  const K = S.skirt, n = shore.length / 2, base = pos.length / 3, foam = new THREE.Color(K.foamColor), shelf = new THREE.Color(K.shelfColor);
  let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    cx += shore[i * 2] / n;
    cz += shore[i * 2 + 1] / n;
  }
  for (let i = 0; i < n; i++) {
    const x = shore[i * 2], z = shore[i * 2 + 1], l = Math.hypot(x - cx, z - cz) || 1, ux = (x - cx) / l, uz = (z - cz) / l;
    // Under the rock, at the edge of the foam, and where the shallows end.
    for (const [out, tone, a] of [[-0.6, foam, K.foamAlpha], [K.foam, shelf, K.shelfAlpha], [K.shelf, shelf, 0]] as const) {
      pos.push(ox + x + ux * out, 0, oz + z + uz * out);
      col.push(tone.r, tone.g, tone.b, a);
    }
    const a = base + i * 3, b = base + ((i + 1) % n) * 3;
    idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
  }
}

function foamMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return extendMaterial(m, 'stack-foam', (s) => {
    Object.assign(s.uniforms, { uSurfTex: surfaceTexture, uWindT: swayTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFoamP;').replace('#include <project_vertex>', '#include <project_vertex>\nvFoamP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoamP; uniform float uWindT;\n${SURF_SAMPLE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  // The foam breathes with the swell and breaks up along its edge.
  vec4 t = surfRead(vFoamP.xz / 2.7 + vec2(uWindT * 0.04, 0.0), ${SURF.snow.toFixed(1)});
  float lap = 0.5 + 0.5 * sin(uWindT * 1.05 + vFoamP.x * 0.55 + vFoamP.z * 0.8);
  diffuseColor.a *= clamp(1.0 - ${S.skirt.lap.toFixed(2)} * (lap + 1.6 * (0.5 - t.z) - 0.5), 0.0, 1.0);
}`,
    );
  });
}

/** How the stacks show in the water: their mean colour under this planet's sun and sky. */
export function stackMirror(stacks: readonly StackDef[], look: StackLook, planet: MissionPlanet, sun: THREE.Vector3): WaterMirror {
  const L = LIGHTS[planet], M = STACK_MIRROR, rock = look.rockA.clone().lerp(look.rockB, 0.4);
  const sky = new THREE.Color(L.hemiSky).multiplyScalar((L.hemi + L.env * 0.45) * M.shade), direct = new THREE.Color(L.sunColor).multiplyScalar((L.sun / Math.PI) * M.lit);
  const shade = rock.clone().multiply(sky), lit = rock.clone().multiply(direct).add(shade);
  return { stacks, lit, shade, top: new THREE.Color(look.canopy).lerp(new THREE.Color(look.top?.color ?? look.canopy), 0.5).multiply(sky.clone().add(direct.multiplyScalar(0.4))), sun };
}

export interface StackLook {
  rockA: THREE.Color;
  rockB: THREE.Color;
  top: RockTop | null;
  bark: number;
  canopy: number;
}

/** Every stack as one mesh of rock, one of trees and one of foam, standing in water whose surface is at waterY. */
export function buildStacks(defs: readonly StackDef[], waterY: number, look: StackLook): THREE.Group {
  const out = new THREE.Group(), fine = active.q.id !== 'low', rock: THREE.BufferGeometry[] = [], mid = look.rockA.clone().lerp(look.rockB, 0.4).multiplyScalar(0.8);
  const pos: number[] = [], col: number[] = [], idx: number[] = [], trees: { m: THREE.Matrix4; tint: THREE.Color }[] = [], up = new THREE.Vector3(0, 1, 0);
  for (const d of defs) {
    const shape = stackShape(d, look.rockA, look.rockB, fine), r = new Rng(d.seed * 53 + 7);
    rock.push(shape.geo.translate(d.x, waterY, d.z));
    skirt(shape.shore, d.x, d.z, pos, col, idx);
    for (const k of skerries(d)) {
      const g = boulderGeometry(k.seed, 2).toNonIndexed(), tone = g.getAttribute('color');
      for (let i = 0; i < tone.count; i++) tone.setXYZ(i, tone.getX(i) * mid.r, tone.getY(i) * mid.g, tone.getZ(i) * mid.b);
      rock.push(g.scale(k.size, k.size * S.skerries.flat, k.size).rotateY(k.turn).translate(d.x + k.x, waterY - k.size * S.skerries.flat * 0.2, d.z + k.z));
      const ring: number[] = [];
      for (let i = 0; i < 10; i++) ring.push(Math.cos((i / 10) * TAU) * k.size * 0.5, Math.sin((i / 10) * TAU) * k.size * 0.5);
      skirt(ring, d.x + k.x, d.z + k.z, pos, col, idx);
    }
    for (const t of stackTrees(d, shape.top)) {
      const s = t.h / TREE.height, v = r.next();
      trees.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(d.x + t.x, waterY + t.y, d.z + t.z), new THREE.Quaternion().setFromAxisAngle(up, t.turn), new THREE.Vector3(s, s * (0.94 + v * 0.12), s)), tint: new THREE.Color().setHSL(0.09 * v, 0.2 * v, 0.88 + 0.12 * v) });
    }
  }
  // Too far out to throw a shadow on anything, and nothing near enough to throw one on them.
  const stone = new THREE.Mesh(mergeGeometries(rock), rockMaterial(0xffffff, look.top));
  stone.name = 'stacks';
  out.add(stone);
  if (trees.length) {
    const wood = new THREE.InstancedMesh(treeGeometry({ seed: 24, bark: look.bark, canopy: look.canopy }, fine ? 1 : 2), floraMaterial(1), trees.length);
    trees.forEach((t, i) => (wood.setMatrixAt(i, t.m), wood.setColorAt(i, t.tint)));
    wood.name = 'stack-trees';
    wood.computeBoundingSphere();
    out.add(wood);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const foam = new THREE.Mesh(g, foamMaterial());
  foam.position.y = waterY + 0.03;
  foam.renderOrder = 61;
  foam.name = 'stack-foam';
  out.add(foam);
  return out;
}
