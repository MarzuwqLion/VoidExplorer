import type { RockTop } from '../world/flora/rocks';
import type { Prim } from '../world/level';
import type { TerrainDef } from '../world/terrain';
import type { MissionPlanet } from '../data/names';
import type { AmbientId } from '../core/synth';
import type { SoundId } from '../data/sounds';
import type { XZ } from '../data/layouts';
import type { SiteDress } from '../data/camp';
import type { PaintJob } from '../data/markings';
import type { WaterDef } from '../world/water';
import type { StackDef } from '../data/lake';

export interface PlanetLevel {
  id: MissionPlanet;
  terrain: TerrainDef;
  navGround?: (x: number, z: number) => number | null;
  prims: Prim[];
  spawn: { x: number; z: number; yaw: number };
  shuttle: { x: number; z: number; yaw: number };
  ambient: AmbientId;
  footstep: SoundId;
  /** True when a point is inside the mission area. */
  inside: (x: number, z: number) => boolean;
  /** Open water. */
  water?: WaterDef;
  /** Rock stacks that stand in it, and the two colours of their rock. */
  stacks?: { at: StackDef[]; rock: [number, number] };
  /** Colour that settles on top of rocks. */
  rockTop?: RockTop;
  /** Places bushes must stay clear of. */
  keepClear?: XZ[];
  /** Snow or dust particles. */
  weather?: 'snow' | 'pollen';
  /** Roads that wheels have worn into the snow, and how much snow lies at a point, 0 to 1. */
  roads?: XZ[][];
  /** Lines that people have trodden into the snow on foot. */
  trails?: XZ[][];
  snowAt?: (x: number, z: number) => number;
  /** Painted signs, bands and stains on walls and floors. */
  paint?: PaintJob;
  /** Cables, boards, strung lamps and signposts that tie a settlement together. */
  site?: SiteDress;
  /** Fixed work lights (interiors). */
  lamps?: { x: number; y: number; z: number; color: number; intensity: number; range: number }[];
}

export interface Objective {
  text: string;
  target: XZ | null;
}

/** A planet mission script. The planet scene hosts it. */
export interface Mission {
  readonly title: string;
  complete: boolean;
  objective(): Objective;
  log(): { text: string; done: boolean }[];
  update(dt: number): void;
  beats(): string[];
  jumpTo(beat: string): void;
  /** Force the current beat to finish (debug). */
  completeBeat(): void;
  beatId(): string;
}
