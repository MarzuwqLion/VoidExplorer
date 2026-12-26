/** Character rig constants (m, rad). */
export const FIGURE = {
  /** Height the skeleton is authored at. */
  height: 1.8,
  /** Mesh cell multiplier for distant figures. */
  farCell: 2.6,
  /** Limb spread while sculpting (rad). */
  sculptArms: 0.85,
  sculptLegs: 0.09,
  boundsY: 0.95,
  boundsR: 1.35,
  gunMount: [0.06, 0.12, -0.32],
  backMount: [0, 0.13, 0.245],
  thighMount: [0.118, -0.12, 0],
  /** Lid travel when a blink closes (rad), brow travel (m) and jaw drop (rad) at full strength. */
  blinkAngle: 0.74,
  browTravel: 1,
  jawAngle: 0.2,
} as const;

/** What is stencilled on the commander's pack, and colours of paint and thread: the Corps's stencils, daubed chalk, hazard bands, a valve wheel, stitches. */
export const MARKS = { unit: '01', pale: 0xc4ccd4, chalk: 0xb9ae98, hazard: 0xc08a22, valve: 0xa8321e, thread: 0x9c8f78 } as const;
/** Colours of what claim jumpers wear and carry, whatever else they have found. */
export const GEAR = { hide: 0x33271d, boot: 0x3a2c20, glove: 0x46331f, wrap: 0x74634c, canvas: 0x4c4534, black: 0x26262a, steel: 0x77736e, rust: 0x5e4636, rubber: 0x1b1c1f, needle: 0xb03020, handle: 0x7a5a3a, glass: 0x1c2a2e } as const;

/** How far the guards over shoulders, elbows and knees turn with the limb below, as a share. */
export const GUARDS = { cap: 0.5, elbow: 0.5, knee: 0.5 } as const;

type V3 = readonly [number, number, number];
/** Legs: hip joints out to the side and below the hips' centre, thigh and shin (m), and how high the hips are standing straight. The toe bends this far ahead of the ankle and lower than it. */
export const LEG = { hip: 0.092, drop: 0.07, thigh: 0.42, shin: 0.42, top: 0.95, toe: [0.015, -0.09] } as const;
/** Arms: shoulder to elbow, elbow to wrist (m). */
export const ARM = { upper: 0.28, fore: 0.26 } as const;

/** Where a held weapon sits relative to the chest, per stance: position (m) and rotation (rad: x up, y left, z roll). */
export const HOLD = {
  ready: { at: [0.08, 0.03, -0.275], rot: [-0.42, 0.42, 0.12] },
  /** Aiming long guns: the butt sits in the shoulder and the torso turns side-on, so the gun runs across the chest. */
  aim: { butt: [0.118, 0.215, -0.1], twist: 0.48 },
  aimPistol: { at: [0.03, 0.27, -0.47], rot: [0, 0.12, 0], twist: 0.12 },
  sprint: { at: [0.07, -0.03, -0.27], rot: [0.42, 0.95, 0.18] },
  lowered: { at: [0.09, -0.1, -0.24], rot: [-1.05, 0.3, 0.2] },
  /** Held up before the chest for a new magazine, tipped so that the well faces the left hand. */
  reload: { at: [0.13, 0.07, -0.27], rot: [0.55, 0.42, -0.5] },
  /** Raised overhead for a charge. */
  brandish: { at: [0.2, 0.62, -0.12], rot: [0.5, 0.9, 0.3] },
  /** Hugged to the chest for a roll. */
  tuck: { at: [0.06, 0.02, -0.2], rot: [0.35, 1.15, 0.25] },
  /** Face down: on its side past the shoulder, barrel ahead. */
  prone: { at: [0.27, 0.2, -0.05], rot: [1.45, 0.1, -1.5] },
  /** A blow with the butt: drawn back beside the shoulder, then the weapon comes round butt first. */
  wound: { at: [0.17, 0.08, -0.19], rot: [0.5, 0.75, 0.2] },
  struck: { at: [-0.03, 0.22, -0.44], rot: [0.25, 1.95, 0.3] },
  /** Grip to butt per weapon (m); 0 is held out in front with both hands. */
  stock: { pistol: 0, smg: 0.225, rifle: 0.32, raiderRifle: 0.29, scatter: 0.26, longGun: 0.35 },
  /** Seconds a weapon stays raised after a shot, and how fast it moves between stances (1/s). */
  raisedFor: 1.1,
  rate: 11,
  kickBack: 0.035,
  kickUp: 0.07,
  /** Elbow directions in chest space. */
  elbowR: [0.75, -1, 0.35],
  elbowL: [-0.55, -1, 0.1],
  /** How far back they go with the weapon hugged. */
  elbowTuck: -0.3,
  /** Palm centre from the wrist: inward, down the fingers. */
  palm: [0.024, 0.066],
} as const;

/** Holstered weapons: position on the mount and rotation (rad). Barrels point up on the back, down on the thigh. */
export const STOW: Record<'pistol' | 'smg' | 'rifle', { at: V3; rot: V3 }> = {
  pistol: { at: [0.02, 0.05, 0.02], rot: [-Math.PI / 2, 0, 0] },
  smg: { at: [0.1, -0.12, -0.075], rot: [Math.PI / 2, -1.45, Math.PI / 2] },
  rifle: { at: [-0.03, -0.2, -0.04], rot: [Math.PI / 2, 0, Math.PI / 2] },
};

/** Marks a vertex of a lock of hair in the face data: from here up, its numbers say where it lies across and along the lock (m). Exactly this much, with zeroes, is glass: perfectly smooth. */
export const COMBED = 10;

/** Creature and machine rigs: far-mesh cell multiplier, the glow level that marks weak spots, leg folding per unit of lift
 * (rad), and the Alpha's size and the size of her scales relative to a stalker. */
export const BEAST = { farCell: 2.4, weakGlow: 10, liftSplay: 0.45, liftKnee: 0.35, alphaScale: 2.85, alphaHide: 2.2 } as const;

/**
 * Soft shade baked into creases of sculpted figures: how far out to look for something in the way (m), how much each
 * distance counts, how much nearness to ignore (so plain curves stay clean), and the colour a full crease goes to on skin and on the rest.
 */
export const CREASE = { reach: [0.007, 0.018, 0.042], weight: [0.3, 0.4, 0.5], ignore: 0.12, skin: [0.5, 0.27, 0.22], other: [0.32, 0.32, 0.36] };

/** Where a hand rests, in chest space for the right hand or the left as listed: palm centre (m), the way its fingers point, the way the
 * palm faces, and where the elbow goes. x is scaled by the figure's width. hug: the hand lies on the other upper arm, this far down it (0 to 1);
 * at is then counted from the middle of that arm. */
export interface HandRest { at: V3; fingers: V3; palm: V3; elbow: V3; hug?: number }
export type StanceId = 'pad' | 'folded' | 'hips' | 'strap';
/** How people stand when nothing else is asked of them. A hand left out hangs at the side. look: head tilt down (rad) while alone.
 * clear: how much further out the hand they talk with goes, to miss the other arm (m). */
export const STANCES: Record<StanceId, { R?: HandRest; L?: HandRest; look?: number; clear?: V3 }> = {
  pad: {
    L: { at: [-0.05, -0.02, -0.27], fingers: [0.75, 0.3, -0.5], palm: [0.1, 0.82, 0.6], elbow: [-0.6, -1, 0.3] },
    R: { at: [0.075, 0.045, -0.255], fingers: [-0.8, -0.35, -0.5], palm: [0.1, -0.85, -0.3], elbow: [0.8, -0.9, 0.3] },
    look: 0.3,
  },
  folded: {
    // One hand tucked away between arm and chest, the other laid over the upper arm.
    L: { at: [0.115, 0.0, -0.118], fingers: [0.8, 0, 0.6], palm: [-0.6, 0, 0.8], elbow: [-0.6, -1, -0.15] },
    R: { hug: 0.6, at: [0, 0, -0.056], fingers: [-0.95, 0.16, 0.14], palm: [0.14, 0, 1], elbow: [0.6, -1, -0.25] },
    clear: [0.07, 0.13, -0.05],
  },
  hips: {
    R: { at: [0.168, -0.225, -0.035], fingers: [-0.15, -0.35, -1], palm: [-1, 0, 0.1], elbow: [1, 0.1, 0.55] },
    L: { at: [-0.168, -0.225, -0.035], fingers: [0.15, -0.35, -1], palm: [1, 0, 0.1], elbow: [-1, 0.1, 0.55] },
  },
  strap: { L: { at: [-0.055, 0.105, -0.155], fingers: [0.85, 0.5, -0.1], palm: [0.15, 0, 1], elbow: [-0.7, -1, -0.1] } },
};
/** The free hand while speaking: its rest, how far it moves (m) and how fast (rad/s) on each axis. */
export const TALK_HAND = { rest: { at: [0.17, -0.01, -0.29], fingers: [-0.3, 0.25, -1], palm: [-0.55, 0.8, 0.1], elbow: [0.7, -1, 0.35] } as HandRest, sway: [0.035, 0.05, 0.03] as V3, rate: [1.7, 2.6, 1.3] as V3 };

/** Dirt worked into clothes and skin: colour, sizes of its blotches (per m), how much heavier it gets toward the feet, how
 * abruptly blotches end, and its strength on clothes, on bare skin and on hard plates. */
export const GRIME = { color: 0x63523f, size: [7, 24], low: 0.3, edge: 3, cloth: 0.7, skin: 0.4, hard: 0.55 };

type V4 = readonly [index: number, middle: number, ring: number, little: number];
/** How a hand is closed. For each finger: its bend at the knuckle and at the middle joint (rad; the last joint follows), and how far it leans
 * toward the little finger (rad). thumb: which way each of its three bones points: away from the fingers, toward their tips, into the palm.
 * nail: which way the thumb's nail faces (up from the back of the hand, toward the wrist, toward the little finger). */
export interface Grasp { knuckle: V4; middle: V4; lean: V4; thumb: readonly [V3, V3, V3]; nail?: V3 }
export type GraspId = 'rest' | 'clasp' | 'point' | 'tray' | 'hook' | 'hip' | 'trigger' | 'cradle';
export const GRASPS: Record<GraspId, Grasp> = {
  /** Hanging loose. */
  rest: { knuckle: [0.3, 0.38, 0.44, 0.5], middle: [0.48, 0.56, 0.6, 0.56], lean: [0.05, 0.01, -0.03, -0.09], thumb: [[0.6, 0.74, 0.3], [0.26, 0.94, 0.22], [0.02, 0.97, 0.24]] },
  /** Laid round an arm. */
  clasp: { knuckle: [0.4, 0.44, 0.48, 0.54], middle: [0.56, 0.6, 0.62, 0.6], lean: [0.02, 0, -0.02, -0.05], thumb: [[0.66, 0.7, 0.28], [0.5, 0.82, 0.3], [0.36, 0.86, 0.36]] },
  /** One finger out, to tap or to make a point. */
  point: { knuckle: [0.24, 0.72, 0.86, 0.95], middle: [0.22, 1.2, 1.3, 1.25], lean: [0, 0, -0.02, -0.06], thumb: [[0.52, 0.72, 0.46], [0.14, 0.86, 0.5], [-0.14, 0.93, 0.34]] },
  /** Under a tablet, the thumb over its edge. */
  tray: { knuckle: [0.04, 0.05, 0.08, 0.12], middle: [0.2, 0.18, 0.2, 0.26], lean: [-0.06, 0, 0.05, 0.12], thumb: [[0.88, 0.48, 0.02], [0.9, 0.36, 0.24], [0.3, 0.3, 0.9]] },
  /** Closed round a strap. */
  hook: { knuckle: [0.78, 0.84, 0.9, 0.95], middle: [1.2, 1.28, 1.3, 1.22], lean: [0.04, 0.01, -0.03, -0.08], thumb: [[0.5, 0.78, 0.38], [0.16, 0.94, 0.3], [-0.06, 0.95, 0.3]] },
  /** On the hip, thumb to the back. */
  hip: { knuckle: [0.22, 0.24, 0.28, 0.34], middle: [0.34, 0.34, 0.38, 0.42], lean: [-0.02, 0, 0.02, 0.03], thumb: [[0.88, 0.46, 0.08], [0.88, 0.46, 0.1], [0.8, 0.58, 0.14]] },
  /** Round a pistol grip, one finger on the trigger. */
  trigger: { knuckle: [0.16, 0.7, 0.72, 0.76], middle: [0.72, 1.46, 1.46, 1.36], lean: [0.2, 0.03, -0.01, -0.05], thumb: [[0.4, 0.44, 0.8], [0.12, 0.93, 0.36], [-0.08, 0.99, 0.08]] },
  /** Under the fore-end of a long gun. */
  cradle: { knuckle: [0.88, 0.92, 0.94, 0.96], middle: [0.7, 0.68, 0.68, 0.7], lean: [0, 0, 0, 0], thumb: [[0.45, 0.72, 0.5], [0.1, 0.25, 0.96], [0.05, 0.1, 0.99]], nail: [0, 0.6, -0.8] },
};
/** Hands: what each does in every stance; the nail of a thumb unless a grasp says otherwise; how much slimmer soft-featured people's are; the
 * mesh cell below which they get every ring; the colour of palms and how far skin goes toward it (light skin, dark skin); the same for nails; wear on gloves. */
export const HAND = {
  of: { none: { L: 'rest', R: 'rest' }, pad: { L: 'tray', R: 'point' }, folded: { L: 'hook', R: 'clasp' }, hips: { L: 'hip', R: 'hip' }, strap: { L: 'hook', R: 'rest' } } as Record<StanceId | 'none', { L: GraspId; R: GraspId }>,
  thumbNail: [0.75, 0, -0.75] as V3,
  slim: 0.06,
  fineCell: 1.3,
  palm: 0xe0a892,
  palmMix: [0.3, 0.55],
  nail: 0xf0cabc,
  nailMix: [0.5, 0.16],
  gloveWear: 0.35,
};
