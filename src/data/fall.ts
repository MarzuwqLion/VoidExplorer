/** How bodies fall (m, s, m/s, rad). */
type V3 = readonly [number, number, number];

/** A falling body is a handful of points held together by lengths. joint: what each hangs on in the figure, at: where from it, r: how thick the
 * body is there (lie: once it is down, if that differs), mass: its weight against the others. */
export const POINTS = {
  waist: { joint: 'torso', at: [0, 0, 0], r: 0.115, mass: 3 },
  hipL: { joint: 'upperLegL', at: [0, 0, 0], r: 0.1, mass: 2.4 },
  hipR: { joint: 'upperLegR', at: [0, 0, 0], r: 0.1, mass: 2.4 },
  sideL: { joint: 'upperArmL', at: [0, 0, 0], r: 0.09, mass: 2.4 },
  sideR: { joint: 'upperArmR', at: [0, 0, 0], r: 0.09, mass: 2.4 },
  head: { joint: 'head', at: [0, 0.09, -0.01], r: 0.135, mass: 1.5 },
  elbowL: { joint: 'lowerArmL', at: [0, 0, 0], r: 0.055, mass: 0.6 },
  elbowR: { joint: 'lowerArmR', at: [0, 0, 0], r: 0.055, mass: 0.6 },
  palmL: { joint: 'handL', at: [0, -0.066, 0], r: 0.045, mass: 0.4 },
  palmR: { joint: 'handR', at: [0, -0.066, 0], r: 0.045, mass: 0.4 },
  kneeL: { joint: 'lowerLegL', at: [0, 0, 0], r: 0.07, mass: 1.2 },
  kneeR: { joint: 'lowerLegR', at: [0, 0, 0], r: 0.07, mass: 1.2 },
  ankleL: { joint: 'footL', at: [0, 0, 0], r: 0.04, lie: 0.07, mass: 0.7 },
  ankleR: { joint: 'footR', at: [0, 0, 0], r: 0.04, lie: 0.07, mass: 0.7 },
  toeL: { joint: 'footL', at: [0, -0.015, -0.125], r: 0.028, mass: 0.3 },
  toeR: { joint: 'footR', at: [0, -0.015, -0.125], r: 0.028, mass: 0.3 },
} as const satisfies Record<string, { joint: string; at: V3; r: number; lie?: number; mass: number }>;
export type PointId = keyof typeof POINTS;

/** Lengths that never change: bones, and the two triangles of the trunk that meet at the waist. */
export const TIES: readonly (readonly [PointId, PointId])[] = [
  ['waist', 'hipL'], ['waist', 'hipR'], ['hipL', 'hipR'], ['waist', 'sideL'], ['waist', 'sideR'], ['sideL', 'sideR'], ['head', 'sideL'], ['head', 'sideR'],
  ['sideL', 'elbowL'], ['sideR', 'elbowR'], ['elbowL', 'palmL'], ['elbowR', 'palmR'],
  ['hipL', 'kneeL'], ['hipR', 'kneeR'], ['kneeL', 'ankleL'], ['kneeR', 'ankleR'], ['ankleL', 'toeL'], ['ankleR', 'toeR'],
];
/** How near two points may come and how far they may part: as shares of what lies between them standing straight, or in metres. */
export const SPANS: readonly { a: PointId; b: PointId; min?: number; max?: number; share?: boolean }[] = [
  { a: 'sideL', b: 'hipL', min: 0.74, max: 1.03, share: true }, { a: 'sideR', b: 'hipR', min: 0.74, max: 1.03, share: true },
  { a: 'sideL', b: 'hipR', min: 0.76, max: 1.04, share: true }, { a: 'sideR', b: 'hipL', min: 0.76, max: 1.04, share: true },
  { a: 'head', b: 'waist', min: 0.88, max: 1.01, share: true },
  { a: 'sideL', b: 'palmL', min: 0.2 }, { a: 'sideR', b: 'palmR', min: 0.2 },
  { a: 'palmL', b: 'head', min: 0.19 }, { a: 'palmR', b: 'head', min: 0.19 }, { a: 'elbowL', b: 'head', min: 0.2 }, { a: 'elbowR', b: 'head', min: 0.2 },
  { a: 'palmL', b: 'hipL', min: 0.13 }, { a: 'palmR', b: 'hipR', min: 0.13 }, { a: 'palmL', b: 'hipR', min: 0.13 }, { a: 'palmR', b: 'hipL', min: 0.13 },
  { a: 'kneeL', b: 'kneeR', min: 0.14 }, { a: 'ankleL', b: 'ankleR', min: 0.13 }, { a: 'kneeL', b: 'ankleR', min: 0.13 }, { a: 'kneeR', b: 'ankleL', min: 0.13 },
  { a: 'kneeL', b: 'toeL', min: 0.42, max: 0.515 }, { a: 'kneeR', b: 'toeR', min: 0.42, max: 0.515 },
];
/** The shortest a leg folds to, hip to ankle. It takes this long to give way (s). */
export const FOLD = { min: 0.22, time: 0.34 };
/** Front and back of the chest, which the points at its sides do not cover: from the middle of the shoulders in the chest's own axes, and how thick. */
export const CHEST: readonly { at: V3; r: number }[] = [{ at: [0, -0.12, 0.13], r: 0.08 }, { at: [0, -0.1, -0.05], r: 0.1 }];
/** Arms keep this far off the middle of the trunk. */
export const CLEAR = { elbow: 0.17, palm: 0.16 };
/** How far joints turn, as parts of a unit vector: thighs outward, inward, backward and up; shins sideways; upper arms inward and backward,
 * forearms against the bend of the elbow; the trunk backward, sideways and over. */
export const TURNS = { out: 0.72, in: 0.22, back: 0.4, up: 0.72, shin: 0.7, armIn: 0.5, armBack: 0.6, fore: 0.3, bendBack: 0.3, bendSide: 0.42, over: 0.3 };

export const FALL = {
  gravity: -13,
  /** Longest step of the simulation, and how often each step goes over all lengths. */
  step: 1 / 120,
  rounds: 8,
  /** What is left of a speed after a second in the air, and how fast limbs take on the speed of what they hang on (1/s). */
  drag: 0.55,
  stiff: 5,
  /** Friction: soles while the legs give way; then the trunk, and arms and legs, which slip out from under the weight instead of propping it up. From when to when that changes (s). */
  grip: { feet: 0.9, trunk: 0.5, limbs: 0.1, from: 0.3, to: 0.6 },
  /** The most a point is lifted at once: anything higher is a wall, and so is what leans less than this (upward part of its normal). */
  ledge: 0.4,
  steep: 0.6,
  /** The push of a hit that kills: gentle and hard (m/s), how much of it goes up, what counts as hard (damage), how far around the hit it is felt (m), and the share the whole body gets. */
  push: [1.7, 4.4],
  up: 0.12,
  hard: 90,
  spread: 0.3,
  whole: 0.3,
  /** Hits land up to this far off the middle, which turns the body. */
  aside: 0.13,
  /** No figure moves faster than this as it begins to fall (m/s): a leap from place to place is not a speed. */
  fastest: 9,
  /** What a step of falling always leaves of its speed, squared. */
  least: 0.3,
  /** At rest below this speed for this long, and in any case after so long. */
  rest: [0.05, 0.3],
  over: 7,
  /** The trunk meets the ground at this speed (m/s). One that settles onto it more softly has landed after this long (s), as if this fast. */
  thud: 1.3,
  soft: [0.12, 0.8],
  /** From the pose it was in to the falling one (s). */
  blend: 0.14,
  /** How far the shoulders say which way the hips are turned, against the waist, which is close to them. */
  spine: 0.6,
  /** How much of its bend the back takes at the waist, and the most a body is raised so that nothing drawn is in the ground (m). */
  waist: 0.7,
  lift: 0.12,
  /** How much of what a joint has turned too far is taken back in each round. All at once would work like a muscle and lift the body. */
  ease: 0.4,
  /** Nobody stays sitting, on their knees or with their legs drawn up: from this long after the hit (s), shoulders, hips, knees and feet higher than this
   * off the ground (m) are taken to the side they lean to, this fast (m/s²), until it settles. */
  slump: { after: 0.4, sides: 0.42, hips: 0.2, knees: 0.17, feet: 0.14, push: [8, 7, 7, 4] },
  /** From when to when a body comes to rest once its trunk touches the ground (s), what is left of a speed after a second by then, and over what time the last of it runs out. */
  settle: { from: 0.6, to: 1.3, drag: 0.004, out: [1.1, 1.8] },
  /** How far the head turns to the side once down (rad), from when to when. */
  loll: [0.7, 0.3, 0.9],
  /** A weapon leaves the hand after this long, half as thick as this, and turns onto its side this fast (1/s). */
  drop: 0.17,
  gun: 0.034,
  flat: 9,
} as const;

/** Beasts and machines are carried on by their own speed when they die: how fast the ground slows them (m/s²), how much of the last hit's push they
 * take, how far from a wall they stop (m), and how fast they drop where there is no ground (m/s²). */
export const SKID = { friction: 8.5, push: 0.55, wall: 0.55, gravity: 16 } as const;
/** When they hit the ground after the last hit (s), how hard (m/s) and how big they are against a person. */
export const THUDS = {
  stalker: [[0.24, 2, 0.8]],
  alpha: [[0.2, 3, 1.3], [0.52, 4.5, 2]],
  spitter: [[0.22, 2.6, 1.1], [0.62, 3.6, 1.6]],
  foreman: [[0.42, 4, 1.7], [1.42, 6, 3]],
} as const satisfies Record<string, readonly (readonly [number, number, number])[]>;
/** How beasts go down. They give way in front first and are over by then (s, for one of size 1), as far as this (rad), nose down on the way (rad), and
 * end with their middle this high above the ground, against their size. Neck and tail hang down after that (rad). */
interface Felled {
  buckle: readonly [number, number, number];
  over: readonly [number, number];
  roll: number;
  dip: number;
  high: number;
  droop: readonly [number, number];
  /** How far each leg reaches out over the ground (share of its length), how far they fan out (rad), give or take, and how thick a foot is (m). */
  reach: readonly number[];
  fan: readonly number[];
  stray: number;
  sole: number;
}
const HUNTER = { buckle: [0, 0.16, 0.34], over: [0.08, 0.46], roll: 1.62, dip: 0.3, droop: [0.2, 0.1], reach: [0.92, 0.7, 0.96, 0.62, 0.84, 0.78], fan: [0.75, 0.35, 0.1, -0.15, -0.85, -0.5], stray: 0.5 } as const;
export const FELLED: Record<'stalker' | 'alpha' | 'spitter', Felled> = {
  stalker: { ...HUNTER, high: 0.115, sole: 0.02 },
  alpha: { ...HUNTER, high: 0.25, sole: 0.115 },
  spitter: { buckle: [0, 0.24, 0.55], over: [0.2, 0.72], roll: 1.28, dip: 0.24, high: 0.37, droop: [0.36, 0.2], reach: [0.95, 0.8, 0.9, 0.97], fan: [0.5, 0.2, -0.35, -0.6], stray: 0.3, sole: 0.1 },
};
/** Legs of the dead: the middle of what a hip turns through (rad), when the lower ones slip out from under the body (rad), how straight those are and how
 * tightly one folds at most (shares of its length), how springy they are, and how they kick at first (rad, 1/s, and how fast that ends). */
export const LIMBS = { hang: 0.7, slip: 0.8, flat: 0.93, tight: 0.06, spring: [150, 15], kick: [0.55, 21, 3.4] } as const;
/** How the exo-rig goes down (s, m, rad): onto its knees and over, how high its knees lie, how its shins and feet turn, how far it goes over and how the
 * fall picks up speed, how it jolts and bounces, how it nods, and leans to one side. Without this much room in front it slumps on its knees instead.
 * Then the arms: shoulder and elbow. */
export const TOPPLE = {
  knees: [0, 0.42],
  over: [0.62, 1.42],
  knee: 0.3,
  shin: 1.5,
  foot: 1.1,
  to: 1.35,
  haste: 2.3,
  jolt: 0.2,
  bounce: 0.07,
  nod: 0.22,
  tip: 0.1,
  room: 3.4,
  slump: 0.78,
  claw: [1.7, 1.1],
  cannon: [-0.5, -1.0],
} as const;
