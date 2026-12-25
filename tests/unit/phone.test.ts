import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Input } from '../../src/core/input';
import { TOUCH, TOUCH_BUTTONS } from '../../src/data/touch';
import { CONTROLS_TABLE } from '../../src/data/controls';
import { ACTIONS } from '../../src/data/bindings';
import { QUALITY } from '../../src/data/quality';
import { TREE } from '../../src/data/flora';
import { TERRAIN_PATCHES } from '../../src/data/ambience';
import { active, resolveQuality } from '../../src/core/quality';
import { buildLevelView } from '../../src/world/levelView';
import { flowerGeometry } from '../../src/world/flora/plants';
import { COVER } from '../../src/data/flora';
import { buildTerrainMesh, terrainArrays, type TerrainDef } from '../../src/world/terrain';

describe('touch input', () => {
  it('moves, holds and taps like any other device', () => {
    const i = new Input();
    i.lastDevice = 'touch';
    i.touch.move = { x: 0, y: 0.6 };
    i.touch.held.add('fire');
    i.touch.taps.add('reload');
    i.poll(1 / 60);
    expect(i.move).toEqual({ x: 0, y: 0.6 });
    expect(i.down('fire') && i.pressed('fire')).toBe(true);
    expect(i.pressed('reload')).toBe(true);
    i.poll(1 / 60);
    expect(i.pressed('reload')).toBe(false);
    expect(i.down('fire') && !i.pressed('fire')).toBe(true);
    expect(i.glyph('interact')).toBe('Tap');
  });
  it('turns the view once per drag: right is right, up is up, slower while aiming', () => {
    const i = new Input();
    const drag = (aiming: boolean): { x: number; y: number } => {
      i.touch.look = { x: 100, y: -40 };
      i.poll(1 / 60);
      return i.look(1 / 60, aiming, false);
    };
    const a = drag(false), b = drag(true);
    expect(a.x).toBeCloseTo(100 * TOUCH.degPerPx);
    expect(a.y).toBeCloseTo(40 * TOUCH.degPerPx);
    expect(b.x).toBeCloseTo(a.x * TOUCH.aimMul);
    i.poll(1 / 60);
    expect(i.look(1 / 60, false, false).x).toBe(0);
  });
  it('lets go of everything on reset, so nothing keeps firing behind a menu', () => {
    const i = new Input();
    i.touch.held.add('fire');
    i.touch.move = { x: 1, y: 0 };
    i.poll(1 / 60);
    i.reset();
    i.poll(1 / 60);
    expect(i.down('fire')).toBe(false);
    expect(i.move).toEqual({ x: 0, y: 0 });
  });
  it('every button is a real action, every mode can pause, and the controls screen explains touch', () => {
    for (const list of Object.values(TOUCH_BUTTONS)) {
      for (const b of list) expect(ACTIONS).toContain(b.action);
      expect(list.some((b) => b.action === 'pause')).toBe(true);
    }
    for (const name of ['Move', 'Look', 'Fire', 'Aim', 'Medkit', 'Land']) expect(CONTROLS_TABLE.flatMap((g) => g.rows).find((r) => r.action === name)!.touch).not.toBe('');
  });
});

describe('phones draw less', () => {
  it('each step down in quality never asks for more', () => {
    for (const [a, b] of [[QUALITY.low, QUALITY.medium], [QUALITY.medium, QUALITY.high]])
      for (const k of ['maxPixelRatio', 'msaa', 'shadowMap', 'shadowRange', 'textureSize', 'grass', 'grassRange', 'density', 'people', 'round'] as const) expect(a[k], k).toBeLessThanOrEqual(b[k]);
    TREE.lowLeaves.forEach((n, i) => expect(n).toBeLessThan(TREE.leaves[i] * 0.6));
  });
  it('ground patches cover the land exactly once, each with bounds that hold its points', () => {
    const def: TerrainDef = { min: -20, max: 21, step: 1, height: (x, z) => Math.sin(x * 0.3) * 2 + z * 0.1, color: () => new THREE.Color(1, 1, 1), layers: ['rock', 'rock', 'rock'], mix: () => [1, 0, 0] };
    const arrays = terrainArrays(def), parts = buildTerrainMesh(def, arrays).children as THREE.Mesh[], seen = new Map<string, number>();
    expect(parts.length).toBe(TERRAIN_PATCHES ** 2);
    const v = new THREE.Vector3();
    for (const p of parts) {
      const idx = p.geometry.index!.array, box = p.geometry.boundingBox!;
      for (let k = 0; k < idx.length; k += 3) {
        const key = [idx[k], idx[k + 1], idx[k + 2]].join();
        seen.set(key, (seen.get(key) ?? 0) + 1);
        expect(box.containsPoint(v.fromBufferAttribute(p.geometry.attributes.position as THREE.BufferAttribute, idx[k]))).toBe(true);
      }
    }
    expect(seen.size).toBe(arrays.idx.length / 3);
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
  });
});

describe('low quality pays less for what it repeats', () => {
  const tris = (o: THREE.Object3D): number => {
    let n = 0;
    o.traverse((m) => (m as THREE.Mesh).isMesh && (n += (m as THREE.Mesh).geometry.index!.count / 3));
    return n;
  };
  it('rock pillars and flowers', () => {
    const was = active.q.id, pillar = (): number => tris(buildLevelView([{ kind: 'cyl', x: 0, z: 0, y: 0, r: 2, h: 6, color: 0x808080, mat: 'rock' }]).group), device = { mobile: false, gpu: '', width: 1280, height: 720 } as unknown as Parameters<typeof resolveQuality>[1];
    try {
      resolveQuality('high', device, null);
      const high = pillar();
      resolveQuality('low', device, null);
      expect(pillar()).toBeLessThan(high * 0.4);
    } finally {
      resolveQuality(was, device, null);
    }
    const f = (petals: number): number => flowerGeometry(1, COVER.amara.flowers.colors, petals).index!.count;
    expect(f(4)).toBeLessThan(f(6) * 0.7);
  });
});
