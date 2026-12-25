import type { BoxPrim, Prim } from './level';
import { BRIDGE } from '../data/layouts';
import { consoleTop } from './models/bridgeStations';

/** Accent light per station. */
const BLUE = 0x4fb4ff, GREEN = 0x4fe0a8, AMBER = 0xffa53a;
const R90 = Math.PI / 2;

/**
 * What the crew bumps into on the bridge. Walls, floor and glass are drawn by bridgeShell; stations carry their own model.
 * Stations face the room: a model's front is +z before its turn.
 */
export function bridgePrims(): Prim[] {
  const B = BRIDGE, H = B.height;
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number, o: Partial<BoxPrim> = {}): Prim => ({ kind: 'box', x, y, z, w, h, d, color: 0, draw: false, ...o });
  const station = (model: string, x: number, y: number, z: number, w: number, h: number, d: number, rotY = 0, color = BLUE): Prim => ({ kind: 'box', model, x, y, z, w, h, d, rotY, color });
  return [
    wall(0, -0.2, 0, B.halfX * 2 + 1, 0.2, B.halfZ * 2 + 1, { walk: true }),
    wall(0, H, 0, B.halfX * 2 + 1, 0.3, B.halfZ * 2 + 1),
    wall(-B.halfX - 0.25, 0, 0, 0.5, H, B.halfZ * 2),
    wall(B.halfX + 0.25, 0, 0, 0.5, H, B.halfZ * 2),
    // Aft wall and lift door.
    wall(-3.6, 0, B.halfZ + 0.25, 5.2, H, 0.5),
    wall(3.6, 0, B.halfZ + 0.25, 5.2, H, 0.5),
    wall(0, 0, B.halfZ + 0.25, 2.0, H, 0.5),
    // Forward wall: viewport between x = -5 and 5.
    wall(-5.6, 0, B.viewport.z - 0.25, 1.2, H, 0.5),
    wall(5.6, 0, B.viewport.z - 0.25, 1.2, H, 0.5),
    wall(0, 0, B.viewport.z - 0.25, 10, H, 0.5),
    // Helm.
    station('console', B.helm.x, 0, B.helm.z - 1.0, 3.2, 0.95, 0.9),
    // The helm chair turns with whoever sits in it, so only its collider is here.
    wall(B.helm.x, 0, B.helm.z + 0.05, 0.7, 0.5, 0.7),
    wall(B.helm.x, 0.5, B.helm.z + 0.4, 0.7, 0.8, 0.15),
    // Map table.
    { kind: 'cyl', x: B.mapTable.x, y: 0, z: B.mapTable.z, r: B.mapTable.r, h: 0.95, color: BLUE, model: 'maptable' },
    // Science station against the port wall.
    station('console', B.science.x - 0.55, 0, B.science.z, 2.6, 1.0, 0.9, R90, GREEN),
    station('display', B.science.x - 0.85, 1.0, B.science.z, 2.4, 1.3, 0.2, R90),
    // Armory: partition, weapon rack on the starboard wall, requisition kiosk.
    station('partition', 4.4, 0, 3.9, 3.2, H, 0.4),
    station('rack', B.halfX - 0.2, 0.9, B.armory.z - 0.5, 2.2, 1.6, 0.3, -R90),
    station('kiosk', B.terminal.x, 0, B.terminal.z, 0.8, 1.1, 0.6, -R90, AMBER),
    station('display', B.terminal.x + 0.15, 1.15, B.terminal.z, 0.8, 0.6, 0.12, -R90),
    // Port aft lockers and starboard forward console bank.
    station('lockers', -5.4, 0, 6, 3.5, 2.2, 1.0, R90),
    station('console', 5.4, 0, -4.5, 3.0, 1.0, 1.0, -R90),
  ];
}

export type ScreenKind = 'nav' | 'helm' | 'science' | 'systems' | 'arms' | 'crew';
export interface ScreenSpot { kind: ScreenKind; x: number; y: number; z: number; w: number; h: number; yaw: number; pitch: number; color: number }

/** Live screens, lined up with the station models. Pitch leans a screen back from upright. */
export function bridgeScreens(): ScreenSpot[] {
  const B = BRIDGE, helm = consoleTop(0.95, 0.9), side = consoleTop(1, 0.9), bank = consoleTop(1, 1);
  return [
    { kind: 'helm', x: B.helm.x, y: helm.y, z: B.helm.z - 1 + helm.out, w: 2.66, h: helm.depth, yaw: 0, pitch: helm.pitch, color: BLUE },
    { kind: 'science', x: B.science.x - 0.745, y: 1.65, z: B.science.z, w: 2.2, h: 1.1, yaw: R90, pitch: 0, color: GREEN },
    { kind: 'nav', x: B.science.x - 0.55 + side.out, y: side.y, z: B.science.z, w: 2.06, h: side.depth, yaw: R90, pitch: side.pitch, color: GREEN },
    { kind: 'systems', x: 5.4 - bank.out, y: bank.y, z: -4.5, w: 2.46, h: bank.depth, yaw: -R90, pitch: bank.pitch, color: BLUE },
    { kind: 'systems', x: 5.86, y: 1.82, z: -4.9, w: 1.9, h: 0.9, yaw: -R90, pitch: 0, color: BLUE },
    { kind: 'arms', x: B.terminal.x + 0.075, y: 1.45, z: B.terminal.z, w: 0.62, h: 0.42, yaw: -R90, pitch: 0, color: AMBER },
    { kind: 'crew', x: -3.0, y: 1.85, z: B.halfZ - 0.09, w: 1.36, h: 0.8, yaw: Math.PI, pitch: 0, color: AMBER },
    { kind: 'nav', x: 3.0, y: 1.85, z: B.halfZ - 0.09, w: 1.36, h: 0.8, yaw: Math.PI, pitch: 0, color: BLUE },
  ];
}
