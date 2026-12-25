import * as THREE from 'three';
import { active } from '../../core/quality';

/**
 * A coarser triangle list over the same vertices: corners closer together than cell are pulled onto one of them. part
 * keeps things that move separately apart. Nothing opens up, because every corner still lands on a corner.
 */
export function coarseIndex(pos: ArrayLike<number>, idx: ArrayLike<number>, cell: number, part: (v: number) => number = () => 0): number[] {
  const n = pos.length / 3, cells = new Map<string, number[]>(), stand = new Uint32Array(n);
  for (let v = 0; v < n; v++) {
    const key = Math.floor(pos[v * 3] / cell) + ',' + Math.floor(pos[v * 3 + 1] / cell) + ',' + Math.floor(pos[v * 3 + 2] / cell) + ',' + part(v), l = cells.get(key);
    if (l) l.push(v);
    else cells.set(key, [v]);
  }
  for (const l of cells.values()) {
    // The corner nearest the middle of its cell stands in for the rest.
    const c = [0, 1, 2].map((k) => l.reduce((s, v) => s + pos[v * 3 + k], 0) / l.length);
    let best = l[0], near = Infinity;
    for (const v of l) {
      const d = (pos[v * 3] - c[0]) ** 2 + (pos[v * 3 + 1] - c[1]) ** 2 + (pos[v * 3 + 2] - c[2]) ** 2;
      if (d < near) [near, best] = [d, v];
    }
    for (const v of l) stand[v] = best;
  }
  const out: number[] = [], seen = new Set<number>();
  for (let i = 0; i < idx.length; i += 3) {
    const a = stand[idx[i]], b = stand[idx[i + 1]], c = stand[idx[i + 2]];
    if (a === b || b === c || a === c) continue;
    // One of each: thin plates fold onto themselves.
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c), id = (lo * n + (a + b + c - lo - hi)) * n + hi;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(a, b, c);
  }
  return out;
}

/** Adds a coarse list for shadows behind the geometry's own triangles. Only the triangles in front are drawn otherwise. */
export function addShadowIndex(g: THREE.BufferGeometry): void {
  const pos = g.attributes.position.array, idx = g.index!.array, bone = g.attributes.skinIndex?.array, coarse = coarseIndex(pos, idx, active.q.shadowCell, bone && ((v) => bone[v * 4]));
  const all = idx instanceof Uint32Array ? new Uint32Array(idx.length + coarse.length) : new Uint16Array(idx.length + coarse.length);
  all.set(idx);
  all.set(coarse, idx.length);
  g.setIndex(new THREE.BufferAttribute(all, 1));
  g.setDrawRange(0, idx.length);
  g.userData.shadow = [idx.length, coarse.length];
}

/** Makes a mesh throw its shadow from the coarse list. */
export function castLight(m: THREE.Mesh): void {
  m.onBeforeShadow = (_r, _o, _c, _s, g) => {
    const s = g.userData.shadow as [number, number] | undefined;
    if (s) g.setDrawRange(s[0], s[1]);
  };
  m.onAfterShadow = (_r, _o, _c, _s, g) => {
    const s = g.userData.shadow as [number, number] | undefined;
    if (s) g.setDrawRange(0, s[0]);
  };
}
