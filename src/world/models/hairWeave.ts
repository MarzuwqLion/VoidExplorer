import * as THREE from 'three';
import { ss } from './faceField';

type V = THREE.Vector3;
/** One lock of hair. */
export interface Lock {
  /** The line it follows, and the way out of the head at each point. */
  pts: V[];
  out: V[];
  /** Width and thickness (m), share of the width left at the tip, brightness, and turn over its length (rad). */
  wide: number;
  thick: number;
  tip: number;
  tone: number;
  roll: number;
  /** Its underside can be seen. */
  under: boolean;
  /** Brightness left at the root, half if not given; and over what share of its length it thickens from single hairs there. */
  root?: number;
  fray?: number;
}

/** The hair texture repeats after this far (m); each lock takes another part of it. */
const REPEAT = 0.22;

/** Strips with an arched top that thin out into single hairs at both ends; dark at the root and along their edges, so each stands out from the next. */
export function weave(locks: Lock[], across: number, wider: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], comb: number[] = [], idx: number[] = [], m = new THREE.Vector3();
  locks.forEach((l, nth) => {
    const n = l.pts.length - 1, first = pos.length / 3, at = (nth * 0.0618) % REPEAT, row = across + (l.under ? 3 : 1);
    let run = (nth * 0.037) % REPEAT;
    l.pts.forEach((p, i) => {
      const s = i / n, along = l.pts[Math.min(n, i + 1)].clone().sub(l.pts[Math.max(0, i - 1)]).normalize();
      const side = along.clone().cross(l.out[i]).normalize().applyAxisAngle(along, l.roll * ss(0, 0.6, s)), up = side.clone().cross(along);
      const w = (l.wide / 2) * wider * (0.6 + 0.4 * ss(0, 0.3, s)) * (1 - (1 - l.tip) * ss(0.45, 1, s)), h = l.thick * (0.35 + 0.65 * ss(0, 0.3, s)) * (1 - 0.8 * ss(0.5, 1, s));
      const thin = Math.max(0.92 * ss(0.62, 1, s), (l.fray ? 0.92 : 0.7) * ss(l.fray ?? 0.16, 0, s)), dark = l.root ?? 0.5, tone = l.tone * (dark + (1 - dark) * ss(0, 0.4, s)) * (1 + 0.16 * s);
      if (i) run += p.distanceTo(l.pts[i - 1]);
      const put = (u: number, high: number, normal: V, lit: number): void => {
        m.copy(p).addScaledVector(side, u * w).addScaledVector(up, high);
        pos.push(m.x, m.y, m.z);
        nor.push(normal.x, normal.y, normal.z);
        col.push(lit, lit, lit);
        comb.push(at + u * w, run, thin);
      };
      for (let j = 0; j <= across; j++) {
        const u = (j / across) * 2 - 1;
        put(u, h * (1 - u * u), up.clone().addScaledVector(side, (2 * u * h) / w).normalize(), tone * (1 - 0.4 * u * u));
      }
      const down = up.clone().negate();
      if (l.under) for (const u of [1, -1]) put(u, 0, down, tone * 0.4);
    });
    for (let i = 0; i < n; i++) for (let j = 0; j < row - 1; j++) {
      if (j === across) continue;
      const a = first + i * row + j, b = a + row;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
  const g = new THREE.BufferGeometry(), set = (name: string, a: number[]): void => void g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  set('position', pos);
  set('normal', nor);
  set('color', col);
  set('comb', comb);
  g.setIndex(idx);
  return g;
}
