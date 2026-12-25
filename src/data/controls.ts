/** One line of the controls screen. Keys stand in square brackets. */
export interface ControlRow {
  action: string;
  keys: string;
  pad: string;
}
const row = (action: string, keys: string, pad: string): ControlRow => ({ action, keys, pad });

/** The controls screen, by group. */
export const CONTROLS_TABLE: { title: string; rows: ControlRow[] }[] = [
  {
    title: 'Moving',
    rows: [
      row('Move', '[W][A][S][D]', '[Left stick]'),
      row('Look', '[Mouse]', '[Right stick]'),
      row('Sprint', '[Shift] hold', '[L3]'),
      row('Dodge roll', '[Space]', '[A]'),
      row('Crouch', '[C]', '[B]'),
      row('Interact, harvest', '[E]', '[X]'),
      row('Objectives', '[Tab]', '[View]'),
    ],
  },
  {
    title: 'Fighting',
    rows: [
      row('Aim', '[Right mouse] hold', '[LT]'),
      row('Fire', '[Left mouse]', '[RT]'),
      row('Reload', '[R]', '[X]'),
      row('Melee', '[F]', '[RB]'),
      row('Medkit', '[Q]', '[LB]'),
      row('Pick weapon', '[1][2][3]', '[D-pad]'),
      row('Next weapon', '[Wheel]', '[Y]'),
      row('Swap shoulder', '[X]', '[R3]'),
    ],
  },
  {
    title: 'Flying the ship',
    rows: [
      row('Steer', '[W][A][S][D]', '[Left stick]'),
      row('Boost', '[Shift]', '[RT]'),
      row('Zoom', '[Wheel]', '[Right stick]'),
      row('Land', '[E]', '[A]'),
      row('Leave the map', '[Tab] hold', '[B] hold'),
    ],
  },
  {
    title: 'Menus',
    rows: [
      row('Choose', '[W][S] [E]', '[D-pad][A]'),
      row('Pause', '[Esc]', '[Menu]'),
      row('Debug panel', '[`]', ''),
    ],
  },
];
