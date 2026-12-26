import type { WeaponId } from './names';

type V3 = readonly [number, number, number];
/** Shares of a stretch of time: from, to. */
type Span = readonly [number, number];

/**
 * Reloading, as shares of the time it takes. The weapon comes up before the chest (up) and goes back (down), and the spent
 * magazine drops (out). The left hand leaves the weapon (off), takes a new magazine from the belt (belt), has it below the well
 * (under), pushes it home (home), lets go (loose) and is back (back). kick: how far the push lifts the weapon (m). drop: how fast
 * the weapon comes down when a reload is cut short (1/s).
 */
export const RELOAD = { up: [0.02, 0.15], down: [0.76, 0.95], out: 0.12, off: 0.06, belt: [0.3, 0.37], under: 0.55, home: 0.63, loose: 0.7, back: 0.9, kick: 0.018, look: 0.3, drop: 7 } as const;

/** Where the left hand holds a magazine: its middle [forward, up] in the weapon's own space (m), and how far below its place it is brought first. */
export const MAGAZINE: Record<WeaponId, { hold: readonly [number, number]; below: number }> = {
  pistol: { hold: [-0.036, -0.146], below: 0.13 },
  smg: { hold: [0.108, -0.098], below: 0.16 },
  rifle: { hold: [0.114, -0.072], below: 0.13 },
};

/** Spent magazines: speed out of the weapon (m/s), spin (rad/s), what is left after a bounce, below what speed it stays down (m/s), how fast it tips over flat (1/s), how thick it is lying down (m), how long it lies there and fades (s), and how many may. */
export const SPENT = { speed: 1.1, spin: 5, bounce: 0.28, stay: 0.7, slide: 0.55, flat: 14, thick: 0.016, life: 14, fade: 0.5, most: 4, gravity: -9.8 } as const;

/** Points on the body a hand goes to, in the space of a bone: the pouch on the left hip, the port on the left of the chest. elbow: which way the arm bends (chest space). */
export const SPOTS = {
  belt: { bone: 'pelvis', at: [-0.232, 0.03, 0.01], rot: [0.35, 0, -0.1], elbow: [-0.75, 0.1, 0.75] },
  port: { bone: 'chest', at: [0.055, 0.2, -0.165], rot: [1.9, 0, 0.9], elbow: [-0.8, -0.75, -0.2] },
} as const satisfies Record<string, { bone: 'pelvis' | 'chest'; at: V3; rot: V3; elbow: V3 }>;

/** Putting a weapon away and drawing another: where the hand passes on the way to the back and to the thigh, and where the left hand waits meanwhile (chest space, m and rad). */
export const DRAW = {
  back: { at: [0.37, -0.06, -0.03], rot: [1.45, 0.1, -0.12] },
  thigh: { at: [0.3, -0.2, -0.2], rot: [-0.95, 0.15, 0.05] },
  wait: { at: [-0.1, -0.02, -0.3], rot: [1.2, 0, -0.9] },
} as const satisfies Record<string, { at: V3; rot: V3 }>;

/** Using a medkit, in seconds: the hand is at the belt, on the port, lets go of it, and is back. */
export const HEAL = { belt: 0.22, on: 0.5, off: 0.95, back: 1.25 } as const;

/** How the left hand moves: how far its way bulges out from the body (m), how fast a sudden change of plan is caught up with (1/s), and what counts as one (m/s). */
export const LEFT = { bulge: 0.07, settle: 13, sudden: 6.5 } as const;
export type { Span };
