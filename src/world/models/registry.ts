import * as THREE from 'three';
import { surface } from '../surfaces';
import { CAMP_MODELS, bannerPole, weatherMast, windsock } from './camp';
import { Kit } from './kit';
import { MINE, floodMast, listeningMast, stairs } from './mine';
import { OUTPOST, beaconTower, type ModelBox } from './outpost';
import { PLANT } from './plant';
import { padLight, surveyTripod, trailWand } from './markers';
import { STATIONS } from './bridgeStations';

/** One material for every kit model: colour, surface, shine and glow all come from the mesh. */
export function kitMaterial(): THREE.MeshStandardMaterial {
  return surface('panel', { perVertex: true, vertexColors: true });
}
const TOWERS: Record<string, (k: Kit, h: number) => void> = { beacon: beaconTower, flood: floodMast, mast: listeningMast, weather: weatherMast, banner: bannerPole, windsock, wand: trailWand, padlight: padLight, tripod: surveyTripod };
const BOXES = { ...OUTPOST, ...CAMP_MODELS, ...MINE, ...PLANT, ...STATIONS };
/** Models drawn along x. A box that is longer in z gets them turned a quarter. */
const LONG = new Set(['wall', 'housing', 'rail', 'gate', 'frame', 'deck', 'conveyor', 'barrier', 'furnace']);

/** Build a named model to fill a box. Unknown names are a mistake in the level data. */
export function buildModel(name: string, b: ModelBox): THREE.BufferGeometry {
  const k = new Kit();
  if (TOWERS[name]) TOWERS[name](k, b.h);
  else if (!BOXES[name]) throw new Error('Unknown model ' + name);
  else if (LONG.has(name) && b.d > b.w) {
    BOXES[name](k, { ...b, w: b.d, d: b.w });
    return k.build().rotateY(Math.PI / 2);
  } else BOXES[name](k, b);
  return k.build();
}
/** Stairs from the origin, climbing along -z. */
export function buildStairs(width: number, run: number, rise: number): THREE.BufferGeometry {
  const k = new Kit();
  stairs(k, width, run, rise);
  return k.build();
}
export const MODEL_NAMES = [...Object.keys(BOXES), ...Object.keys(TOWERS)];
