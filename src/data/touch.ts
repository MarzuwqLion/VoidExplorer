import type { Action } from './bindings';
import type { IconName } from '../ui/icons';

/** Touch controls: stick size and thumb travel (CSS pixels), and how far a drag turns the view. */
export const TOUCH = {
  /** Thumb travel for full speed, and the slack in the middle (share of it). */
  radius: 46,
  dead: 0.14,
  /** Pushing this far past the edge (in radii) sprints, or boosts the ship. */
  sprintAt: 1.45,
  /** Share of the screen, from the left, that belongs to the stick. */
  stickSide: 0.42,
  degPerPx: 0.26,
  aimMul: 0.55,
  /** Pinch change that steps the map zoom once. */
  pinchStep: 1.12,
};

export type TouchMode = 'fight' | 'walk' | 'map';
export interface TouchButton {
  action: Action;
  icon: IconName;
  label: string;
  /** Stays on until tapped again. */
  toggle?: boolean;
  /** Dragging from this button also turns the view. */
  look?: boolean;
}
/** Buttons on screen in each mode. Weapons, medkits, prompts and objectives are tapped where they are shown. */
export const TOUCH_BUTTONS: Record<TouchMode, TouchButton[]> = {
  fight: [
    { action: 'fire', icon: 'fire', label: 'Fire', look: true },
    { action: 'aim', icon: 'aim', label: 'Aim', toggle: true },
    { action: 'reload', icon: 'reload', label: 'Reload' },
    { action: 'roll', icon: 'roll', label: 'Dodge roll' },
    { action: 'crouch', icon: 'crouch', label: 'Crouch' },
    { action: 'melee', icon: 'melee', label: 'Melee' },
    { action: 'pause', icon: 'pause', label: 'Pause' },
  ],
  walk: [{ action: 'pause', icon: 'pause', label: 'Pause' }],
  map: [
    { action: 'zoomIn', icon: 'plus', label: 'Zoom in' },
    { action: 'zoomOut', icon: 'minus', label: 'Zoom out' },
    { action: 'returnBridge', icon: 'bridge', label: 'Hold to return to the bridge' },
    { action: 'pause', icon: 'pause', label: 'Pause' },
  ],
};
