import * as THREE from 'three';
import { SCAR } from '../../data/flora';

export type ScarKind = 'acid' | 'burn';
interface Scar {
  x: number;
  z: number;
  r: number;
  t: number;
  kind: ScarKind;
}

/** What the grass shader reads: x, z, radius (negative where it burnt) and how far down the grass is (0-1). One list for every patch. */
export const scarSpots = { value: Array.from({ length: SCAR.max }, () => new THREE.Vector4()) };

/** How far down the grass is, t seconds after it was hit: it drops fast, stays, and slowly stands up again. */
export function scarLevel(kind: ScarKind, t: number): number {
  const K = SCAR[kind];
  if (t < SCAR.down) return Math.max(0, t / SCAR.down);
  return Math.max(0, Math.min(1, 1 - (t - SCAR.down - K.hold) / K.back));
}

/** Places where grass has been killed for a while: acid lays it down and yellows it, fire burns it black. */
export class Scars {
  private items: Scar[] = [];
  constructor() {
    this.write();
  }
  get count(): number {
    return this.items.length;
  }
  add(x: number, z: number, r: number, kind: ScarKind): void {
    // When the list is full the mark that has stood up furthest makes room.
    if (this.items.length >= SCAR.max) {
      const life = (s: Scar): number => s.t / (SCAR.down + SCAR[s.kind].hold + SCAR[s.kind].back);
      this.items.splice(this.items.reduce((best, s, i) => (life(s) > life(this.items[best]) ? i : best), 0), 1);
    }
    this.items.push({ x, z, r, t: 0, kind });
    this.write();
  }
  update(dt: number): void {
    if (!this.items.length) return;
    for (const s of this.items) s.t += dt;
    this.items = this.items.filter((s) => s.t < SCAR.down + SCAR[s.kind].hold + SCAR[s.kind].back);
    this.write();
  }
  private write(): void {
    scarSpots.value.forEach((v, i) => {
      const s = this.items[i];
      if (s) v.set(s.x, s.z, s.kind === 'burn' ? -s.r : s.r, scarLevel(s.kind, s.t));
      else v.set(0, 0, 1, 0);
    });
  }
}
