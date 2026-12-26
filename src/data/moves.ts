/** The commander's big moves: how the body goes through a roll, a strike and getting up. Times are shares of the whole move, angles in radians, lengths in metres. */
type V3 = readonly [number, number, number];

export const ROLL = {
  /** How evenly the body goes over: 1 all the same speed, 0 slow at both ends. It is over by then, and comes up out of a crouch this low. */
  even: 0.35,
  done: 0.88,
  low: 0.9,
  /** Curled up: from when to when it draws in, and opens again. */
  tuck: [0.08, 0.32, 0.55, 0.88],
  /** Stretched toward the ground before that. */
  dive: [0, 0.14, 0.16, 0.36],
  /** Coming up with the legs under the body. */
  squat: [0.5, 0.74],
  /** The legs leave their run by here, and take it up again from here. */
  off: 0.16,
  on: 0.72,
  /** The body turns about its hips. */
  pivot: 0.95,
  /** Over one shoulder rather than the head. */
  shoulder: 0.42,
  /** Height of the leap into it. */
  hop: 0.1,
  /** When the back meets the ground, and how much dust that raises and the leap before it, as from a fall this fast (m/s). */
  touch: 0.3,
  dust: [1.5, 2.1],
  curl: { torso: [-0.5, 0, 0], chest: [-0.45, 0.1, 0], neck: [-0.45, 0, 0], upperLegL: [2.05, 0, -0.06], upperLegR: [1.75, 0, 0.1], lowerLegL: [-2.2, 0, 0], lowerLegR: [-1.95, 0, 0], footL: [-0.35, 0, 0], footR: [-0.35, 0, 0] },
  land: { torso: [-0.3, 0, 0], chest: [-0.2, 0, 0], neck: [0.3, 0, 0], upperLegL: [1.75, 0, -0.05], upperLegR: [1.05, 0, 0.08], lowerLegL: [-1.85, 0, 0], lowerLegR: [-2.0, 0, 0], footL: [0.1, 0, 0], footR: [0.4, 0, 0] },
  reach: { torso: [-0.25, 0, 0], chest: [-0.2, 0, 0], neck: [0.3, 0, 0], upperLegL: [0.75, 0, 0], upperLegR: [-0.55, 0, 0], lowerLegL: [-1.1, 0, 0], lowerLegR: [-0.45, 0, 0], footL: [-0.3, 0, 0], footR: [-0.7, 0, 0] },
} as const satisfies Record<string, number | readonly number[] | Record<string, V3>>;

/** A blow with the butt of the weapon: when it is drawn back, when it lands and how long it stays there, before it comes back. */
export const STRIKE = {
  back: 0.26,
  hit: 0.42,
  stay: 0.54,
  /** What the trunk does drawn back and as it lands, and how far the hips go forward and down with it (m). */
  wound: { torso: [0.06, -0.3, 0], chest: [0.05, -0.5, 0], neck: [0, 0.65, 0] },
  landed: { torso: [-0.2, 0.32, 0], chest: [-0.12, 0.6, 0], neck: [0.2, -0.75, 0] },
  lunge: [0.16, 0.07],
} as const satisfies Record<string, number | readonly number[] | Record<string, V3>>;

/** Getting up after a knockdown: how long one stays down (s), from when to when the body gathers itself onto one knee, and from when it stands up from there (shares of the rest). */
export const RISE = {
  after: 0.62,
  kneel: [0, 0.62],
  stand: [0.5, 1],
  /** Knocked down, the weapon is drawn in within this time (s), and the hips stay this near to where the commander is (m), pulled back this fast (1/s). */
  hug: 0.3,
  /** From how far to how far the back points up when they lie on the front. */
  prone: [0.1, 0.6],
  near: 0.35,
  pull: 9,
} as const;

/** When the way the commander faces changes at once, by more than this in a step (rad), the body follows this fast (1/s). */
export const SLIP = { snap: 0.3, rate: 17 } as const;
