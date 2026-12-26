import { SCREE } from '../data/ambience';
import { hash2 } from '../core/rng';
import type { Prim, RockPrim } from './level';
import type { TerrainDef } from './terrain';

/** Is this spot within `gap` of a level piece, seen from above? */
export function touches(p: Prim, x: number, z: number, gap: number): boolean {
  if (p.kind === 'ramp') {
    const L = Math.hypot(p.x1 - p.x0, p.z1 - p.z0), ux = (p.x1 - p.x0) / L, uz = (p.z1 - p.z0) / L, t = (x - p.x0) * ux + (z - p.z0) * uz;
    // The way on and off stays clear as well.
    return t > -p.width && t < L + p.width && Math.abs((x - p.x0) * uz - (z - p.z0) * ux) < p.width / 2 + gap;
  }
  const dx = x - p.x, dz = z - p.z;
  if (p.kind === 'cyl' || p.kind === 'tree') return Math.hypot(dx, dz) < Math.max(p.r, (p.kind === 'cyl' && p.rTop) || 0) + gap;
  const c = Math.cos(p.rotY ?? 0), s = Math.sin(p.rotY ?? 0);
  return Math.abs(dx * c - dz * s) < p.w / 2 + gap && Math.abs(dx * s + dz * c) < p.d / 2 + gap;
}

/**
 * Fallen rock lying where level ground meets a cliff. It breaks up the seam where the ground turns upward. Pieces are
 * for show only (no collider) and lean into the cliff, so they never stand in anyone's way.
 */
export function screeRocks(planet: 'amara' | 'korr', terrain: TerrainDef, prims: readonly Prim[], density = 1): RockPrim[] {
  const S = SCREE, out: RockPrim[] = [], H = terrain.height, n = Math.floor((S.extent * 2) / S.step);
  const add = (x: number, z: number, y: number, i: number, j: number, most: number): void => {
    const w = S.size[0] + hash2(i, j, 44) ** 2 * (most - S.size[0]), h = w * (0.5 + 0.35 * hash2(i, j, 45));
    out.push({ kind: 'rock', x, z, y: y - h * 0.12, w, h, d: w * (0.7 + 0.4 * hash2(i, j, 46)), rotY: hash2(i, j, 47) * Math.PI * 2, seed: Math.floor(hash2(i, j, 48) * 6), color: S.color[planet][hash2(i, j, 49) > 0.5 ? 1 : 0], solid: false });
  };
  // The mounds that hold up ledges are steep on every side but the ramp's: pack their feet.
  prims.forEach((p, k) => {
    if (p.kind === 'ramp') {
      if (p.model !== 'ledge') return;
      const L = Math.hypot(p.x1 - p.x0, p.z1 - p.z0), ux = (p.x1 - p.x0) / L, uz = (p.z1 - p.z0) / L, out = p.width / 2 + S.ringOut;
      for (let i = 0; i * S.ring < L; i++)
        for (const m of [-1, 1]) {
          const t = i * S.ring, x = p.x0 + ux * t + uz * m * out, z = p.z0 + uz * t - ux * m * out, y = H(x + uz * m * 0.8, z - ux * m * 0.8);
          // Only where the ramp has climbed enough to leave a bank, and never over its edge.
          const bank = p.y0 + ((p.y1 - p.y0) * t) / L - y;
          if (bank > S.bank) add(x, z, y, i + (m + 2) * 300, k, Math.min(S.size[1], bank));
        }
      return;
    }
    if (p.kind !== 'box' || p.model !== 'ledge') return;
    const c = Math.cos(p.rotY ?? 0), s = Math.sin(p.rotY ?? 0), round = 2 * (p.w + p.d), count = Math.floor(round / S.ring);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * 4, side = Math.floor(t), u = (t - side - 0.5) * (p.w + S.ringOut * 2), e = p.w / 2 + S.ringOut;
      const lx = side === 0 ? u : side === 1 ? e : side === 2 ? -u : -e, lz = side === 0 ? -e : side === 1 ? u : side === 2 ? e : -u;
      const x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, y = H(x + (lx * c + lz * s) * 0.2, z + (lz * c - lx * s) * 0.2);
      if (prims.some((q) => q.kind === 'ramp' && touches(q, x, z, -0.2))) continue;
      add(x, z, y, i + 900, k, S.size[1]);
    }
  });
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (hash2(i, j, 41) > S.chance * density) continue;
      const x = -S.extent + (i + hash2(i, j, 42)) * S.step, z = -S.extent + (j + hash2(i, j, 43)) * S.step, y = H(x, z);
      // The steepest way up from here, and how level the ground is on the other side.
      let rise = 0, ux = 0, uz = 0;
      for (let a = 0; a < 8; a++) {
        const c = Math.cos((a * Math.PI) / 4), s = Math.sin((a * Math.PI) / 4), up = H(x + c * S.look, z + s * S.look) - y;
        if (up > rise) [rise, ux, uz] = [up, c, s];
      }
      if (rise < S.rise || Math.abs(y - H(x - ux * S.look, z - uz * S.look)) > S.level) continue;
      if (prims.some((p) => touches(p, x, z, S.clear))) continue;
      const w = S.size[0] + hash2(i, j, 44) ** 2 * (S.size[1] - S.size[0]), deep = w * (0.5 + 0.35 * hash2(i, j, 45)) * S.sunk;
      // As far into the slope as leaves its foot in the open: with that swallowed, a corner of it would seem stuck to the wall.
      let lean = S.lean * w;
      while (lean > 0 && H(x + ux * lean, z + uz * lean) - y > deep) lean = Math.max(0, lean - 0.1);
      // A pebble cannot rest on a steep face; it would look stuck on.
      const px = x + ux * lean, pz = z + uz * lean;
      if (w < S.pebble && Math.hypot(H(px + 0.5, pz) - H(px - 0.5, pz), H(px, pz + 0.5) - H(px, pz - 0.5)) > S.steep) continue;
      add(px, pz, y, i, j, S.size[1]);
    }
  return out;
}
