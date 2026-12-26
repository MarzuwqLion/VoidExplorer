import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import { sheet } from '../sculpt/patch';
import type { Vec3 } from '../sculpt/sdf';
import type { Kit } from './bodyShape';
import { seam } from './collar';
import { shade } from './shapes';

/** One turn round the neck: how far out from the edge of the jacket and how far above it the cloth lies, how much further out and lower at the front, half its height and half its thickness (m), its pleats, and where they start (rad). */
interface Turn { out: number; up: number; front: number; dip: number; tall: number; thick: number; pleats: number; from: number }
const TURNS: readonly Turn[] = [
  { out: 0.001, up: 0.012, front: 0.002, dip: 0.004, tall: 0.021, thick: 0.019, pleats: 7, from: 0.4 },
  { out: -0.013, up: 0.034, front: 0.02, dip: 0.032, tall: 0.0215, thick: 0.0165, pleats: 6, from: 2.1 },
];
/** How deep the pleats are, as a share of the thickness. */
const DEEP = 0.3;
/** The loose end on the chest: from the throat out and up to its middle, half its width at the top and at the bottom, half its length, and how far it stands off the body (m). */
const END = { x: 0.026, y: 0.182, top: 0.018, foot: 0.034, long: 0.094, off: 0.0275 };
const TASSELS = 9;
/** Seen from afar the turns are rough, and need to be this much fuller to meet. */
const FULLER = 1.14;

/** A scarf wound twice round the neck, resting on the neck of the jacket, with one end hanging down the chest unless it is tucked in. */
export function scarf(k: Kit, fin: Finish, tucked = false): void {
  const fine = 1 / Math.sqrt(k.cell), nu = Math.round((k.far ? 22 : 46) * fine), nv = Math.round((k.far ? 12 : 30) * fine), line = seam(k, 0, 0.0165, nu);
  for (const t of TURNS) k.b.part(turn(t, line.map((q) => q.p), nv, k.far ? FULLER : 1), 'chest', [0, 0, 0], fin);
  if (k.far || tucked) return;
  // One end hangs from under both turns, gathered at the top.
  const rows = 9, wide = (v: number): number => END.top + (END.foot - END.top) * v ** 0.7, fall = Array.from({ length: rows + 1 }, (_, i) => k.b.probe(k.body, 'chest', [END.x + (i / rows) * 0.012, END.y + END.long * (1 - (2 * i) / rows), -0.32], [0, 0, 1], END.off));
  const at = (u: number, v: number): Vec3 => {
    const x = Math.min(rows - 0.001, Math.max(0, v * rows)), i = Math.floor(x), p = fall[i].clone().lerp(fall[i + 1], x - i), s = u * 2 - 1;
    return [p.x + s * wide(Math.max(0, v)), p.y, p.z + 0.006 * s * s - (0.0052 - 0.0018 * v) * Math.sin(s * (8.5 - 1.5 * v) + v * 1.2)];
  };
  k.b.cloth('chest', at, Math.round(16 * fine), rows, 0.0036, fin);
  for (let i = 0; i < TASSELS; i++) {
    const p = at(0.04 + (i / (TASSELS - 1)) * 0.92, 1);
    k.b.part(new THREE.CylinderGeometry(0.0021, 0.0032, 0.017, 5).translate(0, -0.0075, 0), 'chest', p, { ...fin, color: shade(fin.color, i % 2 ? 0.8 : 1.05) }, [0.12, 0, (i / (TASSELS - 1) - 0.5) * 0.2]);
  }
}

/** A torn cloth thrown over the right shoulder: how far round it reaches (rad), how high it starts and how low it hangs in front and behind, and how wide it stands (m, from the shoulder joint). */
const MANTLE = { round: 4.5, top: 0.112, front: -0.085, back: -0.17, wide: 0.094 };
export function mantle(k: Kit, fin: Finish): void {
  const fine = 1 / Math.sqrt(k.cell), w = k.look.build, { round, top, front, back, wide } = MANTLE;
  k.b.cloth('upperArmR', (u, v) => {
    const a = (u - 0.5) * round, over = Math.sin(Math.min(1, v * 1.9) * (Math.PI / 2)), fall = Math.max(0, (v - 0.34) / 0.66), behind = 0.5 + 0.5 * Math.sin(a);
    // Folds deepen toward the hem, which is torn into points.
    const fold = Math.sin(a * 6.4 + 1.6 * Math.sin(a * 1.7)), torn = 0.5 + 0.5 * Math.sin(a * 14 + 2 * Math.sin(a * 5));
    const r = (0.018 + (wide - 0.018) * over + 0.0095 * fold * v + 0.02 * fall * v) * (0.86 + 0.14 * w), low = front + (back - front) * behind + 0.03 * torn;
    return [0.004 + Math.cos(a) * r, top - 0.045 * (1 - Math.cos(Math.min(1, v * 1.9) * (Math.PI / 2))) + (low - top + 0.045) * fall ** 1.1, Math.sin(a) * r * 1.06];
  }, Math.round((k.far ? 16 : 42) * fine), k.far ? 4 : 9, 0.005, fin);
  // Rolled and tied at the neck.
  if (!k.far) k.b.part(new THREE.SphereGeometry(1, 12, 8).scale(0.021, 0.017, 0.026), 'upperArmR', [-0.012, top, 0], { ...fin, color: shade(fin.color, 0.8) });
}

/** A hood. Its rim: height of the crown and of the feet at the sides, half its width, how far forward it stands at the top and at the feet; the seam behind: where it leaves the crown, where it is furthest back and where it ends (height and depth). All from the head joint (m). */
const HOOD = { top: 0.268, foot: -0.085, wide: 0.127, front: -0.078, side: -0.03, seam: [[0.262, 0.05], [0.2, 0.158], [0.08, 0.17], [-0.03, 0.115], [-0.1, 0.13]] } as const;
/** A wide hood of heavy cloth, with a seam from the crown down the back, that falls in folds onto the shoulders. */
export function hood(k: Kit, fin: Finish): void {
  const fine = 1 / Math.sqrt(k.cell), seamLine = new THREE.CatmullRomCurve3(HOOD.seam.map(([y, z]) => new THREE.Vector3(0, y, z))), mid = 0.52;
  const p = sheet((u, v) => {
    // u runs from the left shoulder over the crown to the right one, v from the rim to the seam.
    const s = Math.abs(u - 0.5) * 2, side = Math.sign(u - 0.5) || 1, over = Math.min(1, s / mid) * (Math.PI / 2), down = Math.max(0, (s - mid) / (1 - mid)), turn = Math.min(1, Math.max(0, v)) * (Math.PI / 2);
    const y0 = 0.13 + Math.cos(over) * (HOOD.top - 0.13) + (HOOD.foot - 0.13) * down, x0 = Math.sin(over) * HOOD.wide * (1 - 0.1 * Math.sin(down * Math.PI) + 0.12 * down * down), z0 = HOOD.front + (HOOD.side - HOOD.front) * s ** 1.5;
    const back = seamLine.getPoint(Math.min(1, s)), e = Math.sin(turn), q = new THREE.Vector3(side * x0 * Math.cos(turn) ** 0.8, y0 + (back.y - y0) * e ** 1.5, z0 + (back.z - z0) * e);
    // Long folds run down from the crown and crowd together toward the neck.
    const slack = 0.0015 + 0.0085 * down + 0.004 * s, fold = Math.sin(v * 15 + 2.2 * Math.sin(s * 3 + side) + side) * 0.7 + Math.sin(v * 31 - s * 4 + side * 2) * 0.3;
    return q.addScaledVector(new THREE.Vector3(q.x, (q.y - 0.12) * 0.4, q.z - 0.03).normalize(), slack * fold);
  }, Math.round((k.far ? 12 : 30) * fine), Math.round((k.far ? 6 : 16) * fine), 0.006);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
  g.setIndex(p.idx);
  k.b.part(g, 'head', [0, 0, 0], fin, [0, 0, 0], undefined, { bone: 'chest', share: (q) => THREE.MathUtils.smoothstep(-q.y, -0.03, 0.09) });
  scarf(k, { ...fin, color: shade(fin.color, 0.82) }, true);
}

/** A closed roll of gathered cloth along a line round the neck. Its pleats run along it, winding slowly, and are darker in their depths. */
function turn(t: Turn, line: THREE.Vector3[], nv: number, fuller: number): THREE.BufferGeometry {
  const nu = line.length, pos: number[] = [], col: number[] = [], idx: number[] = [], out = new THREE.Vector3(), q = new THREE.Vector3();
  line.forEach((p, i) => {
    const a = (i / nu) * Math.PI * 2, front = (0.5 + 0.5 * Math.cos(a)) ** 1.5;
    out.set(p.x, 0, p.z).normalize();
    q.copy(p).addScaledVector(out, t.out + t.front * front + 0.0025 * Math.sin(a * 3 + t.from));
    q.y += t.up - t.dip * front + 0.003 * Math.sin(a * 2 + t.from * 2);
    // A little fuller here, gathered tighter there.
    const full = fuller * (1 + 0.1 * Math.sin(a * 2 + t.from) + 0.07 * Math.sin(a * 5 + t.from * 3));
    for (let j = 0; j < nv; j++) {
      const b = (j / nv) * Math.PI * 2, x = (b * t.pleats) / 2 + a + 0.55 * Math.sin(a * 2 + b) + t.from;
      // Round on the ridges and sharp in the valleys, some of them shallower than others.
      const ridge = Math.abs(Math.sin(x)) ** 0.75, deep = DEEP * (0.7 + 0.3 * Math.sin(a * 3 + b * 2 + t.from)), r = full * (1 - deep + deep * ridge), side: Vec3 = [Math.cos(b) * t.thick * r, Math.sin(b) * t.tall * r, 0];
      pos.push(q.x + out.x * side[0], q.y + side[1] - side[0] * 0.35, q.z + out.z * side[0]);
      const lit = 0.5 + 0.5 * ridge ** 0.8;
      col.push(lit, lit, lit);
    }
  });
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = ((i + 1) % nu) * nv + j, d = ((i + 1) % nu) * nv + ((j + 1) % nv);
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
