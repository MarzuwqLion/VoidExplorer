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

type V3 = readonly [number, number, number];
/** Where a held weapon sits relative to the chest, per stance: position (m) and rotation (rad: x up, y left, z roll). */
export const HOLD = {
  ready: { at: [0.08, 0.03, -0.275], rot: [-0.42, 0.42, 0.12] },
  /** Aiming long guns: the butt sits in the shoulder and the torso turns side-on, so the gun runs across the chest. */
  aim: { butt: [0.118, 0.215, -0.1], twist: 0.48 },
  aimPistol: { at: [0.03, 0.27, -0.47], rot: [0, 0.12, 0], twist: 0.12 },
  sprint: { at: [0.06, -0.02, -0.27], rot: [-0.1, 0.95, 0.3] },
  lowered: { at: [0.09, -0.1, -0.24], rot: [-1.05, 0.3, 0.2] },
  /** Raised overhead for a charge. */
  brandish: { at: [0.2, 0.62, -0.12], rot: [0.5, 0.9, 0.3] },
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
 * palm faces, and where the elbow goes. x is scaled by the figure's width. */
export interface HandRest { at: V3; fingers: V3; palm: V3; elbow: V3 }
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
    R: { at: [-0.152, 0.0, -0.128], fingers: [-1, -0.12, 0.55], palm: [0.5, 0, 1], elbow: [0.6, -1, -0.15] },
    L: { at: [0.155, 0.055, -0.168], fingers: [1, 0.1, 0.6], palm: [-0.55, 0, 1], elbow: [-0.6, -1, -0.25] },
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
