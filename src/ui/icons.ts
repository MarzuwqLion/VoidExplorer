const SVG = 'http://www.w3.org/2000/svg';

/** Line and solid icons on a 24 by 24 grid (weapons are 96 by 32). Solid shapes carry class s. */
const ART = {
  objective: '<path class="s" d="M12 2 22 12 12 22 2 12Z"/><path d="M12 7.5 16.5 12 12 16.5 7.5 12Z" stroke="#0a1018" fill="#0a1018"/>',
  shield: '<path class="s" d="M12 2 21 5V12C21 17 17 20.500 12 22.500 7 20.500 3 17 3 12V5Z"/>',
  health: '<path class="s" d="M12 21 3.500 12.500C1 9.500 2.200 4.500 6.500 4 9 3.700 11 5 12 7 13 5 15 3.700 17.500 4 21.800 4.500 23 9.500 20.500 12.500Z"/>',
  medkit: '<path class="s" d="M9 3H15V9H21V15H15V21H9V15H3V9H9Z"/>',
  alloy: '<path class="s" d="M6 6H18L22 17H2Z"/><path d="M6 6 9 12H15L18 6M9 12 5 17M15 12 19 17" stroke="#0a1018"/>',
  biomass: '<path class="s" d="M4 20C3 10 9 3 21 3 21 15 14 21 7 19Z"/><path d="M4 21C7 15 11 11 16 8" stroke="#0a1018"/>',
  isotopes: '<path class="s" d="M12 1.500 18 8V16L12 22.500 6 16V8Z"/><path d="M6 8 12 11 18 8M12 11V22" stroke="#0a1018"/>',
  enemy: '<path class="s" d="M12 20 3 5 12 9 21 5Z"/>',
  warning: '<path d="M12 3 22 20.500H2Z"/><path d="M12 10V14.500M12 17V18"/>',
  planet: '<circle cx="12" cy="12" r="6"/><path d="M6.500 14.500C2.500 17 1.500 19 2.500 19.800 4.500 21.300 21 9 21.500 5.300 21.700 4 19 4.200 16.200 5.700"/>',
  check: '<path d="M4 12.500 9.500 18 20 6.500"/>',
  flag: '<path d="M5 22V3"/><path class="s" d="M6 3H20L16 8 20 13H6Z"/>',
  ammo: '<path class="s" d="M4 8C4 5 5 3 6 2 7 3 8 5 8 8V21H4ZM10 8C10 5 11 3 12 2 13 3 14 5 14 8V21H10ZM16 8C16 5 17 3 18 2 19 3 20 5 20 8V21H16Z"/>',
  mags: '<path class="s" d="M7 2H17L18 22H6Z"/><path d="M9 7H15M9 11H15M9 15H15" stroke="#0a1018"/>',
  land: '<path d="M12 3V14M7 9.500 12 14.500 17 9.500M4 20H20"/>',
  fire: '<path class="s" d="M12 1C15.500 4.500 16.500 8 16.500 11V16H7.500V11C7.500 8 8.500 4.500 12 1ZM7.500 18H16.500V22H7.500Z"/>',
  aim: '<circle cx="12" cy="12" r="6.5"/><path d="M12 1.500V8M12 16V22.500M1.500 12H8M16 12H22.500"/>',
  reload: '<path d="M20.500 12A8.500 8.500 0 1 1 17.800 5.800M20.500 2.500V7.500H15.500"/>',
  roll: '<path d="M4 5 11 12 4 19M13 5 20 12 13 19"/>',
  crouch: '<path d="M5 4 12 11 19 4M5 13 12 20 19 13"/>',
  melee: '<path class="s" d="M21 2 22 3 11 17 7 13ZM6 14.500 9.500 18 7.800 19.700 4.300 16.200ZM3 18.500 5.500 21 3.500 22.500 1.500 20.500Z"/>',
  pause: '<path d="M8 5V19M16 5V19" stroke-width="3.500"/>',
  plus: '<path d="M12 4V20M4 12H20"/>',
  minus: '<path d="M4 12H20"/>',
  bridge: '<path d="M10 5 3 12 10 19M3.500 12H21"/>',
  phone: '<rect x="6.500" y="2" width="11" height="20" rx="2"/><path d="M11 19H13"/>',
  next: '<path d="M8 4 16 12 8 20"/>',
  prev: '<path d="M16 4 8 12 16 20"/>',
  pistol: '<path class="s" d="M20 7H69V17H65L71 30H59L54 19H47C46 23 40 24 37 20L36 17H20Z"/>',
  smg: '<path class="s" d="M8 11H20V7H62V10H72L77 7H86V23H80L74 17H65L69 29H58L54 18H48V31H39V18H20V14H8Z"/>',
  rifle: '<path class="s" d="M1 11H26V8H37V3H60V8H70L93 10V22H86L71 18H65L68 28H58L54 18H49L47 27H38V18H25V15H1Z"/>',
};
export type IconName = keyof typeof ART;
const WIDE: ReadonlySet<string> = new Set(['pistol', 'smg', 'rifle']);

export function icon(name: IconName, parent?: Element, cls = ''): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', WIDE.has(name) ? '0 0 96 32' : '0 0 24 24');
  s.setAttribute('class', 'icon ' + name + (cls ? ' ' + cls : ''));
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ART[name];
  parent?.appendChild(s);
  return s;
}
