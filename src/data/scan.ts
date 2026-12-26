type V3 = readonly [number, number, number];

/** Scanning a resource, in the body: how far the hand is from the shoulder (m), which way the elbow points (chest space), how fast the arm comes up and goes back (1/s), how far the head bows to the display and the chest turns behind the arm (rad), and how long the hand stays out to catch the light once it is done (s). */
export const SCAN_POSE = { reach: 0.45, elbow: [-0.55, -1, 0.15] as V3, rate: 9, bow: 0.2, turn: 0.35, after: 0.6 } as const;

/** The camera meanwhile: over the left shoulder, where the arm and its display are. Distances in metres, the angle in degrees, and how fast it changes sides (1/s). */
export const SCAN_CAMERA = { behind: 1.95, right: 0.78, height: 1.78, fov: 50, rate: 5, blend: 0.4 } as const;

/** Reaching for something to use, in seconds: the hand is there, leaves again, and is back. stoop: how far the trunk bends (rad) and the knees do (share of a crouch) for something on the ground, and from what height above the feet they do not have to (m). hand: how far above its foot each thing is taken hold of (m). */
export const TOUCH = { there: 0.26, leave: 0.42, back: 0.84, elbow: [-0.8, -0.8, 0.2] as V3, stoop: 0.75, knees: 0.8, upright: 1.05, reach: 0.58, hand: { crate: 0.7, core: 0.3, beacon: 1.15, vault: 0.95, starmap: 1, terminal: 1.1 } } as const;

/** The display over the forearm: width and height (m), where its middle is along the arm and out from it (m), how the arm is rolled when it is held out, how far it turns back and up toward the eyes (rad), how fast it opens and shuts (1/s), and its colour and brightness. */
export const WRIST = { size: [0.235, 0.15], at: [-0.13, 0.165], lens: 0.068, roll: 0.5, lean: 0.8, tilt: 0.3, rate: 7, color: 0x7fe0ff, glow: 1.5 } as const;

/** The scanning light: where it leaves the forearm (m, forearm space), half the width of its fans at the resource (m), how fast they sweep (rad/s) and how high (m), and how fast it comes and goes (1/s). */
export const SCAN_LIGHT = { from: [-0.066, -0.19, 0] as V3, wide: 0.62, sweep: 5.2, high: [0.05, 1.1], rate: 8, color: 0x7fe0ff, glow: 0.9 } as const;
/** The copy of light a resource turns into: how far it stands off the thing itself (m), the width of the band that sweeps over it (m), and how long it takes to break up once taken (s). */
export const SCAN_GHOST = { off: 0.008, band: 0.07, gone: 0.75, glow: 1.6 } as const;
/** Specks drawn from the resource to the hand: how many, their size (m), how long one takes (s), how far they swirl out of their way (m), and how much of the scan passes before the first ones come. */
export const SCAN_SPECKS = { count: 40, size: 0.016, time: 0.75, swirl: 0.16, spread: 0.45, after: 0.15 } as const;

/** The medkit's injector in the hand: from when to when it is there (s), and the wave of green light that runs over the suit from the chest: when it starts, how long it takes (s) and its colour. */
export const INJECTOR = { from: 0.22, to: 0.97, wave: 0.52, time: 0.8, color: 0x59ff9a, glow: 0.5 } as const;
