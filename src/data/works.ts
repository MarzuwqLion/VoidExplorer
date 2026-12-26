/** Things in the world that answer when they are used: gates, crates, relay cores, the beacon, the vault, the shuttle. */

/** Sliding gates: the lock lets go (s), then the leaves take this long to part (s). keep: how much of a leaf stays out (m).
 * cut: how far inside its post a leaf is cut off (m). puff: seconds between puffs of dust under the leaves. hear: from how far it is heard (m). */
export const GATE = { unlock: 0.3, time: 1.7, keep: 0.03, cut: 0.1, puff: 0.11, hear: 45, locked: 0xff4a30, free: 0x40ff70 } as const;

/** Supply crates: the lid opens when the commander is this near (m), this far (rad), this fast (1/s). hinge: its height and how far back (m). */
export const CRATE = { near: 3.4, open: 1.85, rate: 5.5, hinge: [0.515, -0.33] as [number, number], locked: 0xff3020, free: 0x40ff70 } as const;

/** Relay cores: colour and glow, how it stands in a nest (lean rad, lift m), the shaft of light over it (height m, radius at foot
 * and head, strength before and once it can be taken, beats a second), the spark at its head (m), and how it is taken: once the
 * hand is there (s) it goes into the hand over (s). */
export const CORE = { color: 0x5cf2d0, glow: 2.4, lean: 0.45, lift: -0.06, shaft: [3.4, 0.16, 0.46] as [number, number, number], thin: 1.5, strength: [0.25, 1.1] as [number, number], beat: 0.7, spark: 0.55, there: 0.24, take: 0.22 } as const;

/** Lighting the beacon. rack: where the sockets stand from the mast (m: out, up, along). gap: between sockets (m). each: seconds
 * between cores. drop: how far each comes down (m), at seat (1/s). Then the light starts up the mast at rise (s), takes run (s),
 * and the beam fires at fire (s) and takes shoot (s) to stand. mast: the lit sleeve's radius at foot and head, and where it starts (m).
 * column: the beam's radius at foot and head and its height (m). */
export const BEACON = { rack: [0.98, 0.45, -0.1] as [number, number, number], gap: 0.3, each: 0.42, drop: 0.32, seat: 9, rise: 1.45, run: 1.15, fire: 2.6, shoot: 0.5, mast: [0.75, 0.42, 0.5] as [number, number, number], beam: 0x9fe8ff, ring: 9, column: [1.3, 2.4, 300] as [number, number, number], shine: 0.75 } as const;

/** The sample vault: the wheel turns (s, rad), then the door swings (s, rad), and the samples are taken (s after use).
 * hole and plug: radius of the opening and of the door (m). hinge: right of the middle and out from the face (m).
 * reach: where the hand goes for the samples, up and out from the vault's foot (m), this long before they are taken (s). */
export const VAULT = { spin: 0.9, turns: 7.5, swing: 1.4, open: 1.72, take: 2.5, hole: 0.74, plug: 0.84, hinge: [0.93, 0.03] as [number, number], reach: [1.2, 0.3] as [number, number], before: 0.3, color: 0xc48cff } as const;

/** The shuttle coming in to land: where it starts behind and above the pad (m), time down to the hover (s), hover height (m),
 * time from hover to the ground (s), time for the ramp (s), the strip under it that must be clear (half width and length, m),
 * nose-up flare (rad), engine power coming in and hovering, and how hard it sets down (m/s, for the dust).
 * wash: dust driven out from under it once it is below from (m): puffs a second, the ring they start on (m), how fast they
 * go (m/s) and for how long (s), their size from and to (m) and how thick. pool: the engines' light on the ground: how high it
 * lies (m), how wide (m) and how bright at most. */
export const ARRIVE = {
  back: 60,
  high: 44,
  time: 5.5,
  hover: 7.5,
  settle: 2.6,
  ramp: 1.4,
  clear: [2.6, 4.4] as [number, number],
  flare: 0.16,
  power: [1.7, 1.1] as [number, number],
  thump: 5,
  nag: 3,
  wash: { from: 13, rate: 34, ring: 1.8, speed: 6.5, life: 1.5, size: [0.6, 2.8] as [number, number], alpha: 0.26 },
  pool: { lift: 0.24, wide: 7.5, shine: 0.7 },
} as const;
