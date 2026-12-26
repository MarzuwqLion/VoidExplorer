import * as THREE from 'three';
import { PAINT } from '../data/markings';
import type { Cell, Sheet } from './paintSheet';
import type { WallFace } from './paintwork';

export type V3 = [number, number, number];
/** Colour, strength, and how much of it has chipped off. */
export interface PaintLook {
  color: number;
  alpha: number;
  wear: number;
}

/** Collects flat pieces of paint into one mesh. */
export class Painter {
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
  quad(id: string, at: V3, right: V3, up: V3, w: number, h: number, look: PaintLook, u: [number, number] = [0, 1], v: [number, number] = [0, 1]): void {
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
  onWall(f: WallFace, id: string, x: number, y: number, off: number, w: number, h: number, look: PaintLook, u?: [number, number], v?: [number, number]): void {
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
