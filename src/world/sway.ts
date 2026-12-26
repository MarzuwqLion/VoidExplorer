import { WIND } from '../data/flora';

/** Shared wind clock for everything that sways or flows (seconds). */
export const swayTime = { value: 0 };

/** Which way the wind leans the grass and carries what is loose (unit, x and z). */
export const WIND_DIR = { x: 1 / Math.hypot(1, 0.55), z: 0.55 / Math.hypot(1, 0.55) };

/** How hard the wind blows at a place, 0.1 to 1: the gusts that travel through the grass (the same sum as `windAt` in the leaf shader). */
export function gustAt(x: number, z: number, t = swayTime.value): number {
  const g = Math.sin((x * WIND.gust + z * WIND.gust * 0.7) * 6.2832 - t * WIND.speed);
  return 0.55 + 0.45 * g * Math.sin(z * WIND.gust * 2.3 + t * 0.31);
}
