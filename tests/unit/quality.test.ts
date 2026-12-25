import { describe, it, expect } from 'vitest';
import { ResolutionScaler, active, pickQuality, resolveQuality, type DeviceInfo } from '../../src/core/quality';
import { ADAPT, QUALITY } from '../../src/data/quality';

const dev = (o: Partial<DeviceInfo>): DeviceInfo => ({ gpu: '', coarse: false, minSide: 1080, cores: 8, ...o });

describe('quality levels', () => {
  it('picks low for phones and software renderers, medium for laptops, high for dedicated graphics', () => {
    expect(pickQuality(dev({ gpu: 'Adreno (TM) 740', coarse: true, minSide: 412 }))).toBe('low');
    expect(pickQuality(dev({ gpu: 'Apple GPU', coarse: true, minSide: 390, cores: 6 }))).toBe('low');
    expect(pickQuality(dev({ gpu: 'ANGLE (Google, Vulkan (SwiftShader Device))' }))).toBe('low');
    expect(pickQuality(dev({ gpu: 'ANGLE (Intel, Iris Xe Graphics)' }))).toBe('medium');
    expect(pickQuality(dev({ gpu: 'Apple GPU', cores: 8 }))).toBe('medium');
    expect(pickQuality(dev({ gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)' }))).toBe('high');
  });
  it('follows the setting, and a forced level beats both and turns adaptive resolution off', () => {
    resolveQuality('high', dev({}), null);
    expect([active.q.id, active.auto]).toEqual(['high', false]);
    resolveQuality('auto', dev({ coarse: true, minSide: 400 }), null);
    expect([active.q.id, active.auto]).toEqual(['low', true]);
    resolveQuality('auto', dev({}), 'high');
    expect([active.q.id, active.auto]).toEqual(['high', false]);
    resolveQuality('auto', dev({}), 'nonsense');
    expect(active.q.id).toBe('medium');
  });
  it('costs rise with each level', () => {
    const [l, m, h] = [QUALITY.low, QUALITY.medium, QUALITY.high];
    for (const k of ['maxPixelRatio', 'shadowMap', 'shadowRange', 'grass', 'density'] as const) {
      expect(l[k], k).toBeLessThan(m[k]);
      expect(m[k], k).toBeLessThan(h[k]);
    }
  });
});

describe('adaptive resolution', () => {
  const run = (s: ResolutionScaler, seconds: number, ms: (scale: number) => number, min = 0.5): void => {
    for (let t = 0; t < seconds; ) {
      const dt = ms(s.scale) / 1000;
      s.frame(dt, min);
      t += dt;
    }
  };
  it('drops when frames run long, stops at the floor, and holds steady at a good speed', () => {
    const s = new ResolutionScaler();
    run(s, 30, () => 40);
    expect(s.scale).toBeCloseTo(0.5, 5);
    const good = new ResolutionScaler();
    run(good, 30, () => 16.6);
    expect(good.scale).toBe(1);
  });
  it('settles instead of bouncing between a size that fits and one that does not', () => {
    const s = new ResolutionScaler();
    const cost = (k: number): number => (k > 0.75 ? 26 : 15);
    run(s, 40, cost);
    let changes = 0, last = s.scale;
    for (let i = 0; i < 4000; i++) {
      s.frame(cost(s.scale) / 1000, 0.5);
      if (s.scale !== last) changes++;
      last = s.scale;
    }
    expect(s.scale).toBeLessThanOrEqual(0.75);
    expect(changes).toBe(0);
  });
  it('ignores loading hitches and the moments after a scene change', () => {
    const s = new ResolutionScaler();
    for (let i = 0; i < 200; i++) s.frame(0.4, 0.5);
    expect(s.scale).toBe(1);
    s.rest();
    for (let t = 0; t < ADAPT.warmup * 0.9; t += 0.05) s.frame(0.05, 0.5);
    expect(s.scale).toBe(1);
  });
});
