import * as THREE from 'three';
import { surface } from '../surfaces';
import { Kit } from './kit';
import { OUTPOST, beaconTower, type ModelBox } from './outpost';

/** One material for every kit model: colour, surface, shine and glow all come from the mesh. */
export function kitMaterial(): THREE.MeshStandardMaterial {
  return surface('panel', { perVertex: true, vertexColors: true });
}
const TOWERS: Record<string, (k: Kit, h: number) => void> = { beacon: beaconTower };

/** Build a named model to fill a box. Unknown names are a mistake in the level data. */
export function buildModel(name: string, b: ModelBox): THREE.BufferGeometry {
  const k = new Kit();
  if (TOWERS[name]) TOWERS[name](k, b.h);
  else if (OUTPOST[name]) OUTPOST[name](k, b);
  else throw new Error('Unknown model ' + name);
  return k.build();
}
export const MODEL_NAMES = [...Object.keys(OUTPOST), ...Object.keys(TOWERS)];
