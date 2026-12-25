import { describe, expect, it } from 'vitest';
import { KORR_PAINT, PAINT } from '../../src/data/markings';
import { layoutSheet } from '../../src/world/paintSheet';
import { arrowTo, before, paintGeometry, panelFor, wallFaces } from '../../src/world/paintwork';
import { korrLevel } from '../../src/world/planets/korr';

const level = korrLevel(), job = KORR_PAINT, faces = wallFaces(level.prims);
const sheet = layoutSheet([...job.signs, ...job.floor].map((s) => s.text).concat(job.serials));

describe('paintwork', () => {
  it('fits every word on the sheet, none touching another', () => {
    const cells = [...sheet.cells.values()], g = PAINT.gap;
    expect(sheet.height).toBeLessThanOrEqual(PAINT.units);
    for (const [i, a] of cells.entries()) {
      expect(a.x - g).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w + g).toBeLessThanOrEqual(PAINT.units);
      expect(a.y + a.h + g).toBeLessThanOrEqual(sheet.height);
      for (const b of cells.slice(i + 1)) expect(a.x + a.w + g > b.x - g && b.x + b.w + g > a.x - g && a.y + a.h + g > b.y - g && b.y + b.h + g > a.y - g).toBe(false);
    }
  });

  it('finds a free panel for every sign, facing the place it is read from, one sign to a panel', () => {
    const used = new Set<string>();
    for (const s of job.signs) {
      const at = panelFor(faces, s);
      expect(at, s.text + ' at ' + s.x + ',' + s.z).not.toBeNull();
      const { f, i } = at!, on = before(f, i, 0), id = faces.indexOf(f) + ':' + i;
      expect(f.fit[i]).toBeNull();
      expect((s.x - on.x) * f.out.x + (s.z - on.z) * f.out.z).toBeGreaterThan(0);
      expect(used.has(id), s.text + ' shares a panel').toBe(false);
      used.add(id);
    }
  });

  it('points arrows the right way: following one along the wall brings you nearer', () => {
    for (const s of job.signs) {
      if (!s.to) continue;
      const { f, i } = panelFor(faces, s)!, p = before(f, i, 0), way = arrowTo(f, i, s.to), d = (x: number, z: number): number => Math.hypot(x - s.to!.x, z - s.to!.z);
      // Right, for someone facing the wall, is a quarter turn clockwise from where they look.
      expect(f.right.x).toBeCloseTo(f.out.z, 6);
      expect(f.right.z).toBeCloseTo(-f.out.x, 6);
      expect(d(p.x + f.right.x * way, p.z + f.right.z * way), s.text).toBeLessThan(d(p.x, p.z));
    }
  });

  it('lies on the walls and costs phones little', () => {
    const g = paintGeometry(level.prims, job, sheet), pos = g.attributes.position;
    expect(g.index!.count / 3).toBeGreaterThan(800);
    expect(g.index!.count / 3).toBeLessThan(6000);
    for (let i = 0; i < pos.count; i++) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
  });
});
