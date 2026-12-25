/** One line of the controls screen. Keys stand in square brackets, icons in curly ones. */
export interface ControlRow {
  action: string;
  keys: string;
  pad: string;
  touch: string;
}
const row = (action: string, keys: string, pad: string, touch: string): ControlRow => ({ action, keys, pad, touch });

/** The controls screen, by group. */
export const CONTROLS_TABLE: { title: string; rows: ControlRow[] }[] = [
  {
    title: 'Moving',
    rows: [
      row('Move', '[W][A][S][D]', '[Left stick]', 'Drag on the left side'),
      row('Look', '[Mouse]', '[Right stick]', 'Drag on the right side'),
      row('Sprint', '[Shift] hold', '[L3]', 'Push the stick past its ring'),
      row('Dodge roll', '[Space]', '[A]', '{roll}'),
      row('Crouch', '[C]', '[B]', '{crouch}'),
      row('Interact, harvest', '[E]', '[X]', 'Tap or hold the prompt'),
      row('Objectives', '[Tab]', '[View]', 'Tap the objective'),
    ],
  },
  {
    title: 'Fighting',
    rows: [
      row('Aim', '[Right mouse] hold', '[LT]', '{aim} tap on, tap off'),
      row('Fire', '[Left mouse]', '[RT]', '{fire} drag to keep aiming'),
      row('Reload', '[R]', '[X]', '{reload}'),
      row('Melee', '[F]', '[RB]', '{melee}'),
      row('Medkit', '[Q]', '[LB]', 'Tap {medkit}'),
      row('Pick weapon', '[1][2][3]', '[D-pad]', 'Tap the weapon'),
      row('Next weapon', '[Wheel]', '[Y]', ''),
      row('Swap shoulder', '[X]', '[R3]', ''),
    ],
  },
  {
    title: 'Flying the ship',
    rows: [
      row('Steer', '[W][A][S][D]', '[Left stick]', 'Drag on the left side'),
      row('Boost', '[Shift]', '[RT]', 'Push the stick past its ring'),
      row('Zoom', '[Wheel]', '[Right stick]', 'Pinch, or {plus} {minus}'),
      row('Land', '[E]', '[A]', 'Tap Land'),
      row('Leave the map', '[Tab] hold', '[B] hold', '{bridge} hold'),
    ],
  },
  {
    title: 'Menus',
    rows: [
      row('Choose', '[W][S] [E]', '[D-pad][A]', 'Tap'),
      row('Pause', '[Esc]', '[Menu]', '{pause}'),
      row('Debug panel', '[`]', '', ''),
    ],
  },
];
