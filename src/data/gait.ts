/** How people walk and run at one speed. Everything is for a figure of normal height and grows with taller ones. */
export interface Pace {
  /** Speed (m/s), length of a full stride of two steps (m), and the share of it that each foot stays on the ground. */
  v: number;
  stride: number;
  ground: number;
  /** How far the hips sink below standing straight, and how they rise and fall: below 0 they are lowest as each foot lands (walking), above 0 highest between steps (running) (m). */
  sink: number;
  bounce: number;
  /** How much less a foot reaches ahead than behind (m). */
  back: number;
  /** Top of a foot's path, how far the heel swings up behind, and how far the toes are raised to land on the heel (m, rad, rad). */
  lift: number;
  kick: number;
  toe: number;
  /** Hips: sway over the foot they stand on (m), and turn with the forward leg (rad). */
  sway: number;
  turn: number;
  /** How far the body leans forward (rad). */
  lean: number;
}

/** Standing, walking, jogging, sprinting. Speeds in between are blended. */
export const PACES: readonly Pace[] = [
  { v: 0, stride: 0.8, ground: 0.66, sink: 0.014, bounce: -0.004, back: 0, lift: 0.05, kick: 0.12, toe: 0.04, sway: 0.018, turn: 0.02, lean: 0 },
  { v: 2, stride: 1.38, ground: 0.57, sink: 0.024, bounce: -0.014, back: 0.05, lift: 0.078, kick: 0.72, toe: 0.32, sway: 0.022, turn: 0.1, lean: 0.08 },
  { v: 4.5, stride: 2.45, ground: 0.36, sink: 0.055, bounce: 0.03, back: 0.11, lift: 0.27, kick: 1.3, toe: 0.08, sway: 0.014, turn: 0.13, lean: 0.23 },
  { v: 7, stride: 3.15, ground: 0.3, sink: 0.09, bounce: 0.034, back: 0.12, lift: 0.36, kick: 1.45, toe: 0, sway: 0.012, turn: 0.15, lean: 0.24 },
];

/** Where a foot rests: out to its side and ahead (m), toes turned out and heel raised (rad). Left foot first. */
export type Rest = readonly [out: number, ahead: number, turn: number, heel: number];
export const RESTS = {
  easy: [[0.1, 0.02, 0.14, 0], [0.11, -0.05, 0.24, 0]],
  ready: [[0.12, 0.1, 0.06, 0], [0.13, -0.1, 0.45, 0]],
  aim: [[0.12, 0.16, 0, 0], [0.15, -0.16, 0.62, 0]],
  kneel: [[0.13, 0.25, 0.08, 0], [0.12, -0.2, 0.12, 1.12]],
} as const satisfies Record<string, readonly [Rest, Rest]>;

export const GAIT = {
  /** Slower than this counts as standing; faster than the second as fully under way (m/s). */
  still: 0.3,
  going: 1.1,
  /** Steps taken on the spot: how many strides a second, how far off (m, rad) a foot has to be before it moves, and when it is near enough. */
  settle: 1.75,
  /** And so many more for every rad/s of turning. Feet are put down for where the body will be facing this much later (s). */
  hurry: 0.35,
  early: 0.08,
  far: [0.15, 0.62],
  near: [0.05, 0.2],
  /** Half the width of the track people leave when walking and when running (m). */
  track: [0.075, 0.05],
  /** Hips turn toward the way of travel, at most this far (rad), less far left while a long gun is up; how fast (1/s), and the pull of staying as they are. */
  hips: 1.15,
  hipsAim: 0.6,
  hipsRate: 9,
  hipsKeep: 0.3,
  /** Walking backward: feet reach further back than ahead (share of what they do walking forward), take shorter steps, are lifted less and hardly swing their heels up. */
  backward: [-0.8, 0.82, 0.55, 0.15],
  /** Steps get shorter by up to this share when the feet have to cross. */
  cross: 0.35,
  /** The heel comes up once the hips are this far past the foot, and is fully up (rad) after so much more (m). */
  heel: [0.12, 0.42, 1.05],
  heelMost: 1.3,
  /** To make up for a leg that is too short, it comes up from this far past the foot, all the way after so much more (m). */
  over: [0.03, 0.12],
  /** How fast the sole slaps down after the heel lands, and hips give way and come back (1/s). */
  slap: 16,
  sag: 9,
  /** Crouching: hips lower when kneeling and when walking low (m), steps shorter by this share, knees apart (rad). */
  kneel: 0.54,
  low: 0.28,
  lowStride: 0.38,
  /** Crouched, the trunk bends forward by this much, and by so much more on the move (rad). Not while aiming. */
  huddle: [0.36, 0.3],
  knees: 0.22,
  /** Leaning into a start and back from a stop, forward and sideways (rad per m/s of change), how long it takes to notice (1/s), and the most (rad). */
  push: [0.034, 0.03],
  pushRate: 5,
  pushMost: 0.2,
  /** Ground: greatest difference in height a foot will reach for (m), steepest sole (rad), and how closely the hips follow the lower foot. */
  reach: 0.5,
  /** Feet look for ground from this far above it, down to as far below (m). */
  probe: 0.55,
  slope: 0.5,
  /** A step: a rise under the foot of more than this (m) takes the foot up before it goes over; one ahead of the toes by more than the second moves the foot back, one behind the heel forward, by so much (m). */
  step: 0.12,
  edge: 0.06,
  clear: [0.165, 0.07],
  /** Steeper than this (rise over run) is a step, not a slope; the body catches up with it this fast (1/s). */
  steep: 1.3,
  climb: 7,
  /** On a hill as steep as this (rise over run) steps are shorter by this share and the knees bent by so much more (m). */
  hill: [0.4, 0.3, 0.045],
  lower: 0.7,
  /** A greater move than this in one frame is a jump: feet start afresh (m). */
  jump: 1,
  /** A foot in the air looks for ground again when its goal has moved this far (m), and always from this long before landing (s). */
  look: [0.03, 0.05],
  /** Longest a leg gets, as a share of its bones; how long it is planned to get; and how far the hips may stoop for it (m). */
  straight: 0.996,
  stretch: 0.982,
  stoop: 0.24,
  /** From this far into a step the hips come down to meet the ground. */
  ready: 0.3,
  /** They come down no faster than this (m/s). */
  dip: 1.5,
  /** Landing from a drop: how far the knees give per m/s of fall, at most (m). */
  give: [0.035, 0.3],
  /** Shifting weight from leg to leg while standing: width (m), speed (rad/s), how far the hips drop on the free side (rad), and the share of it left with a weapon in hand. */
  shift: [0.03, 0.42, 0.07],
  alert: 0.35,
  /** In the air for longer than this (s), feet hang this far below the hips' height, the left ahead and the right behind (m), heels up (rad). */
  airborne: 0.12,
  hang: { up: [0.2, 0.1], ahead: [0.16, -0.18], heel: 0.7 },
} as const;

/** The sole, from the ankle: height over the ground, heel behind, ball and tip of the toes ahead (m). */
export const SOLE = { ankle: 0.04, heel: 0.07, ball: 0.09, tip: 0.165, soft: 0.02 } as const;

/** What the trunk and arms make of the legs. Leaning is shared between hips, waist and chest, and the neck levels the head again by this much. */
export const CARRY = {
  /** Looking up or down a sight: waist, chest and neck share it; the weapon itself turns by what waist and chest leave. */
  sight: [0.3, 0.4, 0.3],
  lean: [0.35, 0.4, 0.25],
  level: 0.7,
  /** Shoulders turning against the hips, and arms swinging, walking and running (rad). */
  shoulders: [0.07, 0.13],
  arms: [0.38, 0.78],
  /** Running: upper arms held back and elbows bent (rad); elbows close on the way forward by this much. */
  back: 0.3,
  bent: 1.2,
  elbow: 0.32,
} as const;
