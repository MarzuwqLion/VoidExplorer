import type { NavGrid } from '../../src/ai/navgrid';
import type { XZ } from '../../src/data/layouts';

/** 4-connected flood fill over open nav cells, honouring the step limit. */
export function flood(nav: NavGrid, from: XZ, allow: (p: XZ) => boolean = () => true): Uint8Array {
  const seen = new Uint8Array(nav.w * nav.h);
  const s = nav.cellOf(from.x, from.z);
  const q = [s];
  seen[s] = 1;
  while (q.length) {
    const k = q.pop()!;
    const i = k % nav.w, j = Math.floor(k / nav.w);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nav.w || jj >= nav.h) continue;
      const nk = jj * nav.w + ii;
      if (seen[nk] || !nav.walk[nk] || nav.closed[nk] || Math.abs(nav.height[nk] - nav.height[k]) > nav.maxStep) continue;
      if (!allow(nav.center(nk))) continue;
      seen[nk] = 1;
      q.push(nk);
    }
  }
  return seen;
}
