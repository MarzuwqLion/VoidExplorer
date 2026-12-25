import * as THREE from 'three';
import { PAINT, type HallPaint, type PaintJob, type PaintZone } from '../data/markings';
import { SURF } from '../data/surfaces';
import type { XZ } from '../data/layouts';
import { active } from '../core/quality';
import { hash2 } from '../core/rng';
import type { BoxPrim, Prim } from './level';
import { EDGE, SHUTTER, hallBays, type HallBay } from './models/hall';
import { wallPlan } from './models/mine';
import { drawSheet, layoutSheet, type Cell, type Sheet } from './paintSheet';
import { extendMaterial, surface } from './surfaces';

type V3 = [number, number, number];

/** One side of a wall: where it stands, which way is right for someone looking at it, and how it is divided. */
export interface WallFace {
  b: BoxPrim;
  /** Middle of the wall at its foot, the way out of the face, and right along it. */
  o: V3;
  out: XZ;
  right: XZ;
  w: number;
  h: number;
  /** Half its thickness, plinth to plinth. */
  t: number;
  n: number;
  step: number;
  pipe: number | null;
  /** What hangs in each panel, from left to right as seen from outside. */
  fit: (string | null)[];
}

/** Both sides of every wall. */
export function wallFaces(prims: readonly Prim[]): WallFace[] {
  return prims.flatMap((p) => {
    if (p.kind !== 'box' || p.model !== 'wall') return [];
    // Walls longer in z are built along x and turned a quarter.
    const turn = p.d > p.w, w = turn ? p.d : p.w, d = turn ? p.w : p.d, a = (p.rotY ?? 0) + (turn ? Math.PI / 2 : 0), plan = wallPlan({ ...p, w, d });
    return plan.sides.map(({ s, pipe, fit }): WallFace => ({
      b: p, o: [p.x, p.y ?? 0, p.z], out: { x: Math.sin(a) * s, z: Math.cos(a) * s }, right: { x: Math.cos(a) * s, z: -Math.sin(a) * s },
      w, h: p.h, t: d / 2, n: plan.n, step: plan.step, pipe, fit: s > 0 ? fit : [...fit].reverse(),
    }));
  });
}

/** Width of the pilasters between panels, how much narrower the panels are than the wall is thick, and how far pilasters stand proud of it (m), as built in models/mine.ts. */
const PILASTER = 0.34, PANEL = 0.74, PROUD = 0.025;

/** Collects flat pieces of paint into one mesh. */
class Painter {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private paint: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();

  constructor(private sheet: Sheet) {}

  cell(id: string): Cell {
    const c = this.sheet.cells.get(id);
    if (!c) throw new Error('Nothing on the paint sheet called ' + id);
    return c;
  }
  /** A flat piece round a middle point. right and up are unit vectors; u and v pick part of the cell, 0 to 1 from its left and top. */
  quad(id: string, at: V3, right: V3, up: V3, w: number, h: number, look: { color: number; alpha: number; wear: number }, u: [number, number] = [0, 1], v: [number, number] = [0, 1]): void {
    const c = this.cell(id), H = this.sheet.height, base = this.pos.length / 3, n: V3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
    this.c.set(look.color);
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const a = (i - 0.5) * w, b = (0.5 - j) * h;
      this.pos.push(at[0] + right[0] * a + up[0] * b, at[1] + right[1] * a + up[1] * b, at[2] + right[2] * a + up[2] * b);
      this.nor.push(...n);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.paint.push((c.x + u[i] * c.w) / PAINT.units, 1 - (c.y + v[j] * c.h) / H, look.wear, look.alpha);
    }
    this.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  /** A piece on a wall: x metres right of its middle, y up from its foot, standing `off` out from the middle of the wall. */
  onWall(f: WallFace, id: string, x: number, y: number, off: number, w: number, h: number, look: { color: number; alpha: number; wear: number }, u?: [number, number], v?: [number, number]): void {
    const d = off + PAINT.lift;
    this.quad(id, [f.o[0] + f.right.x * x + f.out.x * d, f.o[1] + y, f.o[2] + f.right.z * x + f.out.z * d], [f.right.x, 0, f.right.z], [0, 1, 0], w, h, look, u, v);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aPaint', new THREE.Float32BufferAttribute(this.paint, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const middle = (f: WallFace, i: number): number => -f.w / 2 + (i + 0.5) * f.step;
/** World position a metre and a half in front of panel i. */
export const before = (f: WallFace, i: number, d = 1.5): XZ => ({ x: f.o[0] + f.right.x * middle(f, i) + f.out.x * d, z: f.o[2] + f.right.z * middle(f, i) + f.out.z * d });
const zoneAt = (zones: readonly PaintZone[], p: XZ): PaintZone | undefined => zones.find((z) => p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1);

/** The panel a sign goes on: the nearest one without fittings on a wall that faces the place it was asked for. */
export function panelFor(faces: readonly WallFace[], s: XZ): { f: WallFace; i: number } | null {
  let best: { f: WallFace; i: number } | null = null, near = 4.5;
  for (const f of faces)
    for (let i = 0; i < f.n; i++) {
      if (f.fit[i] || f.step < 2) continue;
      const p = before(f, i, 0), dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
      if (d < near && dx * f.out.x + dz * f.out.z > 0.2) [best, near] = [{ f, i }, d];
    }
  return best;
}

/** Which way an arrow on a wall points to lead to a place: 1 right, -1 left. */
export const arrowTo = (f: WallFace, i: number, to: XZ): 1 | -1 => {
  const p = before(f, i, 0);
  return (to.x - p.x) * f.right.x + (to.z - p.z) * f.right.z >= 0 ? 1 : -1;
};

function paintWall(p: Painter, f: WallFace, zone: PaintZone, seed: number): void {
  const B = PAINT.band, W = PAINT.wear, panel = f.t * PANEL, post = f.t + PROUD, open = f.step - PILASTER, creep = zone.indoor ? PAINT.grime : PAINT.frost, hash = (i: number, k: number): number => hash2(seed * 7 + i, k, 131);
  const flat = (x: number, off: number, w: number, y0: number, y1: number, color: number): void => p.onWall(f, '#solid', x, (y0 + y1) / 2, off, w, y1 - y0, { color, alpha: B.alpha, wear: W.band }, [0.3, 0.7], [0.3, 0.7]);
  for (let i = 0; i <= f.n; i++) {
    const x = Math.max(-f.w / 2 + PILASTER / 2, Math.min(f.w / 2 - PILASTER / 2, -f.w / 2 + i * f.step));
    flat(x, post, PILASTER - 0.07, B.from, B.to, zone.color);
    flat(x, post, PILASTER - 0.07, B.line[0], B.line[1], PAINT.color.white);
  }
  for (let i = 0; i < f.n; i++) {
    const x = middle(f, i);
    flat(x, panel, open, B.from, B.to, zone.color);
    flat(x, panel, open, B.line[0], B.line[1], PAINT.color.white);
    if (hash(i, 1) < PAINT.rust.chance) {
      const R = PAINT.rust, w = R.width[0] + hash(i, 2) * (R.width[1] - R.width[0]), top = f.pipe !== null && hash(i, 3) < 0.5 ? f.pipe - 0.16 : f.h - 0.18, l = Math.min(top - 0.6, R.length[0] + hash(i, 4) * (R.length[1] - R.length[0]));
      p.onWall(f, '#rust' + Math.floor(hash(i, 5) * 3), x + (hash(i, 6) - 0.5) * (open - w), top - l / 2, panel, w, l, { color: R.color, alpha: R.alpha * (0.6 + 0.4 * hash(i, 7)), wear: W.stain });
    }
  }
  // Frost or grime: the lower part lies on the plinth, the rest on the panels behind it.
  const plinth = 0.44, cut = 1 - plinth / creep.height, runs = Math.max(1, Math.round(f.w / creep.run)), w = f.w / runs, look = { color: creep.color, alpha: creep.alpha, wear: W.stain };
  for (let i = 0; i < runs; i++) {
    const x = -f.w / 2 + (i + 0.5) * w, id = '#creep' + Math.floor(hash(i, 9) * 2);
    p.onWall(f, id, x, plinth / 2, f.t, w, plinth, look, [0, 1], [cut, 1]);
    p.onWall(f, id, x, (plinth + creep.height) / 2, panel, w, creep.height - plinth, look, [0, 1], [0, cut]);
  }
}

/** A machine hall: its name over the windows, numbered shutters between striped posts, rust under the sills and frost on the plinth. */
function paintHall(p: Painter, bays: readonly HallBay[], job: HallPaint, seed: number): void {
  const H = PAINT.hall, C = PAINT.color, W = PAINT.wear, hash = (i: number, k: number): number => hash2(seed + i, k, 137);
  const put = (b: HallBay, id: string, x: number, y: number, off: number, w: number, h: number, look: { color: number; alpha: number; wear: number }, u?: [number, number], v?: [number, number]): void => {
    const d = off + PAINT.lift;
    p.quad(id, [b.o[0] + b.right.x * x + b.out.x * d, b.o[1] + y, b.o[2] + b.right.z * x + b.out.z * d], [b.right.x, 0, b.right.z], [0, 1, 0], w, h, look, u, v);
  };
  const word = (b: HallBay, text: string, x: number, y: number, off: number, size: number, color: number, wear: number): void => {
    const c = p.cell(text);
    put(b, text, x, y, off, (c.w / c.h) * size, size, { color, alpha: 0.9, wear });
  };
  bays.forEach((b, i) => {
    if (job.over.includes(i)) word(b, job.name, 0, (EDGE.sill[1] + EDGE.eaves(b.h)) / 2, 0, H.name, C.white, W.sign);
    if (b.no !== null) {
      word(b, String(b.no), 0, SHUTTER.h * 0.6, SHUTTER.off, H.number, C.white, W.floor);
      word(b, job.shutter, 0, SHUTTER.h * 0.26, SHUTTER.off, H.warning, C.hazard, W.sign);
      // Stripes turned a quarter to run up the posts.
      const [y0, y1, w] = H.post, d = SHUTTER.post + PAINT.lift;
      for (const s of [-1, 1]) {
        const x = s * (SHUTTER.w / 2 + 0.09);
        p.quad('#hazard', [b.o[0] + b.right.x * x + b.out.x * d, b.o[1] + (y0 + y1) / 2, b.o[2] + b.right.z * x + b.out.z * d], [0, 1, 0], [-b.right.x, 0, -b.right.z], y1 - y0, w, { color: C.hazard, alpha: 0.95, wear: W.hazard }, [0, (y1 - y0) / (PAINT.hazard.repeat * 2)], [0.3, 0.7]);
      }
    }
    for (let n = 0; n < H.streaks; n++) {
      if (hash(i * 9 + n, 1) > PAINT.rust.chance) continue;
      const R = PAINT.rust, high = hash(i * 9 + n, 2) < 0.4, top = high ? EDGE.eaves(b.h) - 0.05 : EDGE.sill[0] - 0.08, w = R.width[0] + hash(i * 9 + n, 3) * (R.width[1] - R.width[0]), l = (0.35 + 0.65 * hash(i * 9 + n, 4)) * (high ? 1.2 : R.length[1]);
      put(b, '#rust' + Math.floor(hash(i * 9 + n, 5) * 3), (hash(i * 9 + n, 6) - 0.5) * (b.w - w), top - l / 2, 0, w, l, { color: R.color, alpha: R.alpha * (0.5 + 0.5 * hash(i * 9 + n, 7)), wear: W.stain });
    }
    // Frost on the plinth, which stops at doors and shutters.
    const F = PAINT.frost, gap = b.kind === 'shutter' ? SHUTTER.w / 2 + 0.2 : b.kind === 'door' ? 0.66 : 0, mid = b.kind === 'door' ? b.door : 0;
    for (const [x0, x1] of gap ? [[-b.w / 2, mid - gap], [mid + gap, b.w / 2]] : [[-b.w / 2, b.w / 2]])
      put(b, '#creep' + Math.floor(hash(i, 8) * 2), (x0 + x1) / 2, EDGE.plinth / 2, EDGE.foot, x1 - x0, EDGE.plinth, { color: F.color, alpha: F.alpha, wear: W.stain }, [0, Math.min(1, (x1 - x0) / F.run)]);
  });
}

/** All paint and stains of a level, as one mesh. */
export function paintGeometry(prims: readonly Prim[], job: PaintJob, sheet: Sheet): THREE.BufferGeometry {
  const p = new Painter(sheet), faces = wallFaces(prims), C = PAINT.color, W = PAINT.wear, Z = PAINT.hazard;
  faces.forEach((f, k) => {
    // A zone may cover only part of a long wall: what stands before its middle decides.
    const zone = zoneAt(job.zones, before(f, Math.floor(f.n / 2)));
    if (zone) paintWall(p, f, zone, k);
  });
  for (const s of job.signs) {
    const at = panelFor(faces, s);
    if (!at) continue;
    const { f, i } = at, cell = p.cell(s.text), arrow = p.cell('#arrow'), room = f.step - PILASTER - 0.3, off = f.t * PANEL, gap = 0.3;
    let size = s.size, w = (cell.w / cell.h) * size, aw = s.to ? (arrow.w / arrow.h) * size * 0.9 : 0;
    const k = Math.min(1, room / (w + (s.to ? aw + gap * size : 0)));
    [size, w, aw] = [size * k, w * k, aw * k];
    // Tall walls carry signs below their middle seam, low ones above it, clear of the band and the pipe.
    const low = f.h >= 5, y0 = low ? PAINT.band.line[1] : f.h * 0.52, y1 = low ? f.h * 0.52 : (f.pipe ?? f.h - 0.2) - 0.2, y = (y0 + y1) / 2, look = { color: s.color ?? C.white, alpha: 0.95, wear: W.sign };
    const way = s.to ? arrowTo(f, i, s.to) : 1, x = middle(f, i), all = w + (s.to ? aw + gap * size : 0);
    p.onWall(f, s.text, x - (way * (all - w)) / 2, y, off, w, size, look);
    if (s.to) p.onWall(f, '#arrow', x + (way * (all - aw)) / 2, y, off, aw, size * 0.8, look, way > 0 ? [0, 1] : [1, 0]);
  }
  const flat = (id: string, x: number, z: number, yaw: number, w: number, h: number, look: { color: number; alpha: number; wear: number }, u?: [number, number]): void =>
    p.quad(id, [x, job.floorY, z], [Math.cos(yaw), 0, -Math.sin(yaw)], [-Math.sin(yaw), 0, -Math.cos(yaw)], w, h, look, u);
  for (const s of job.floor) {
    const c = p.cell(s.text), a = (s.yaw * Math.PI) / 180, look = { color: C.white, alpha: 0.9, wear: W.floor }, tall = s.size * 1.5;
    flat(s.text, s.x, s.z, a, (c.w / c.h) * s.size, tall, look);
    // The arrow lies beyond the word, turned to point the way it is read.
    if (s.arrow) p.quad('#arrow', [s.x - Math.sin(a) * tall * 1.3, job.floorY, s.z - Math.cos(a) * tall * 1.3], [-Math.sin(a), 0, -Math.cos(a)], [-Math.cos(a), 0, Math.sin(a)], tall, s.size, look);
  }
  const stripes = (len: number, put: (mid: number, w: number, u: [number, number]) => void): void => {
    for (let x = 0; x < len - 0.01; x += Z.repeat * 2) {
      const w = Math.min(Z.repeat * 2, len - x);
      put(x + w / 2 - len / 2, w, [0, w / (Z.repeat * 2)]);
    }
  };
  const hazard = { color: C.hazard, alpha: 0.95, wear: W.hazard };
  for (const s of job.strips) {
    const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, len = Math.hypot(dx, dz), a = Math.atan2(-dz, dx), mx = (s.a.x + s.b.x) / 2, mz = (s.a.z + s.b.z) / 2;
    stripes(len, (m, w, u) => flat('#hazard', mx + (dx / len) * m, mz + (dz / len) * m, a, w, s.width, hazard, u));
  }
  for (const b of prims) {
    if (b.kind !== 'box') continue;
    if (b.model === 'housing' && job.hall) paintHall(p, hallBays(b), job.hall, Math.round(b.x * 3 + b.w));
    const a = b.rotY ?? 0, side = (k: number): { r: V3; o: V3 } => ({ r: [Math.cos(a + k), 0, -Math.sin(a + k)], o: [Math.sin(a + k), 0, Math.cos(a + k)] });
    const on = (k: number, x: number, y: number, off: number): V3 => {
      const { r, o } = side(k);
      return [b.x + r[0] * x + o[0] * off, (b.y ?? 0) + y, b.z + r[2] * x + o[2] * off];
    };
    if (b.model === 'container') {
      // Serial numbers on the white plates of both long sides.
      const id = job.serials[Math.floor(hash2(Math.round(b.x * 3), Math.round(b.z * 3 + (b.y ?? 0)), 17) * job.serials.length)], c = p.cell(id), h = 0.19;
      for (const s of [1, -1]) p.quad(id, on(s > 0 ? 0 : Math.PI, -b.w * 0.3 * s, b.h * 0.68, b.d / 2 - 0.022 + PAINT.lift), side(s > 0 ? 0 : Math.PI).r, [0, 1, 0], Math.min(0.82, (c.w / c.h) * h), h, { color: C.serial, alpha: 1, wear: W.sign * 0.5 });
    } else if (b.model === 'frame' && b.y === 0) {
      const [y0, y1] = Z.post;
      for (let k = 0; k < 4; k++) p.quad('#hazard', on((k * Math.PI) / 2, 0, (y0 + y1) / 2, (k % 2 ? b.w : b.d) / 2), side((k * Math.PI) / 2).r, [0, 1, 0], (k % 2 ? b.d : b.w) - 0.06, y1 - y0, hazard, [0, 0.5]);
    }
  }
  return p.build();
}

/** Lit like the concrete it lies on, chipped where the noise runs high, and see-through where there is no paint. */
function paintMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = surface('concrete', { space: 'world', vertexColors: true, transparent: true });
  // The sheet is only known to the shader, so it has to go when the material goes.
  m.addEventListener('dispose', () => map.dispose());
  Object.assign(m, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return extendMaterial(m, 'paint', (s) => {
    s.uniforms.uPaint = { value: map };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPaint; varying vec4 vPaint;').replace('#include <project_vertex>', '#include <project_vertex>\nvPaint = aPaint;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPaint; varying vec4 vPaint;')
      .replace('#include <alphatest_fragment>', `
{
  vec2 ink = texture2D(uPaint, vPaint.xy).rg, q = vec2(vSurfP.x + vSurfP.z, vSurfP.y + (vSurfP.x - vSurfP.z) * step(0.5, abs(vSurfN.y)));
  float chip = surfRead(q / ${PAINT.chips[0].toFixed(2)}, ${SURF.soil.toFixed(1)}).z * 0.75 + surfRead(q.yx / ${PAINT.chips[1].toFixed(2)}, ${SURF.gravel.toFixed(1)}).z * 0.3 + surfT.x;
  float lost = vPaint.z > 0.0 ? smoothstep(-0.06, 0.06, chip + vPaint.z - 0.42) : 0.0;
  diffuseColor.rgb *= mix(${PAINT.dark.toFixed(2)}, 1.0, ink.g / max(ink.r, 0.01));
  diffuseColor.a = ink.r * vPaint.w * (1.0 - lost);
  if (diffuseColor.a < 0.01) discard;
}`);
  });
}

/** Every word that has to be on the sheet. */
export function paintWords(prims: readonly Prim[], job: PaintJob): string[] {
  const h = job.hall, halls = h ? prims.flatMap((p) => (p.kind === 'box' && p.model === 'housing' ? hallBays(p) : [])) : [];
  return [...job.signs, ...job.floor].map((s) => s.text).concat(job.serials, h ? [h.name, h.shutter] : [], halls.flatMap((b) => (b.no === null ? [] : [String(b.no)])));
}

/** The painted signs, bands and stains of a level. Empty when it has none. */
export function buildPaintwork(prims: readonly Prim[], job: PaintJob | undefined): THREE.Object3D {
  const g = new THREE.Group();
  if (!job) return g;
  const sheet = layoutSheet(paintWords(prims, job));
  const mesh = new THREE.Mesh(paintGeometry(prims, job, sheet), paintMaterial(drawSheet(sheet, PAINT.sheet[active.q.id], active.q.anisotropy)));
  mesh.receiveShadow = true;
  mesh.name = 'paintwork';
  return g.add(mesh);
}
