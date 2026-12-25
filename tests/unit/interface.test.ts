import { describe, it, expect } from 'vitest';
import { lettering } from '../../src/core/letterforms';
import { NAMES, speakerName, speakerRole } from '../../src/data/names';
import { CONTROLS_TABLE } from '../../src/data/controls';
import { KEY_GLYPHS, PAD_GLYPHS, type Action } from '../../src/data/bindings';

describe('display lettering', () => {
  it('can write every name and heading the game shows with it', () => {
    const words = [NAMES.game, ...Object.values(NAMES.missions), ...Object.values(NAMES.planets), ...Object.values(NAMES.enemies), NAMES.star, NAMES.belt, 'Paused', 'Settings', 'Controls', 'Upgrades', 'Survey complete'];
    for (const w of words) {
      const l = lettering(w);
      expect(l, w).not.toBeNull();
      expect(l!.path).not.toMatch(/NaN|undefined/);
      expect(l!.width, w).toBeGreaterThan(w.length * 20);
    }
  });
  it('sets letters left to right without overlap and falls back for anything it cannot draw', () => {
    const xs = (t: string): number[] => [...lettering(t)!.path.matchAll(/[MLH]([\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...xs('EE'))).toBe(0);
    expect(Math.max(...xs('EE'))).toBeLessThanOrEqual(lettering('EE')!.width);
    expect(lettering('Ünder')).toBeNull();
    expect(lettering('')).toBeNull();
    expect(lettering('Sojourner')!.planet![0]).toBeGreaterThan(64);
  });
});

describe('controls screen', () => {
  const rows = CONTROLS_TABLE.flatMap((g) => g.rows);
  const find = (action: string): { keys: string; pad: string } => rows.find((r) => r.action === action)!;
  it('names the keys and buttons the game is really bound to', () => {
    const same: [string, Action][] = [['Reload', 'reload'], ['Sprint', 'sprint'], ['Dodge roll', 'roll'], ['Crouch', 'crouch'], ['Melee', 'melee'], ['Medkit', 'medkit'], ['Objectives', 'objectives'], ['Next weapon', 'nextWeapon'], ['Interact, harvest', 'interact'], ['Boost', 'boost'], ['Land', 'land'], ['Swap shoulder', 'shoulder']];
    const stick: Record<string, string> = { LS: 'L3', RS: 'R3' };
    for (const [name, a] of same) {
      expect(find(name).keys, name).toContain('[' + KEY_GLYPHS[a] + ']');
      expect(find(name).pad, name).toContain('[' + (stick[PAD_GLYPHS[a]!] ?? PAD_GLYPHS[a]) + ']');
    }
  });
  it('closes every key bracket', () => {
    for (const r of rows) for (const t of [r.keys, r.pad]) expect(t.split('[').length, r.action).toBe(t.split(']').length);
  });
});

it('crew speak with their role shown; everyone has a name', () => {
  for (const id of Object.keys(NAMES.crew)) expect(speakerRole(id)).not.toBe('');
  for (const id of Object.keys(NAMES.npcs)) {
    expect(speakerRole(id)).toBe('');
    expect(speakerName(id)).not.toBe(id);
  }
});
