import { describe, expect, it } from 'vitest';
import { POST, SHARPEN } from '../../src/data/atmosphere';
import { FINAL_FRAG } from '../../src/core/postShaders';
import { sharpenFor } from '../../src/core/quality';

describe('sharpening in the last pass', () => {
  it('is mild on a screen shown at full size and strongest on a picture that is stretched', () => {
    expect(sharpenFor(1)).toBeCloseTo(SHARPEN.peak * SHARPEN.full, 6);
    expect(sharpenFor(SHARPEN.small)).toBeCloseTo(SHARPEN.peak, 6);
    // A phone at the low level: drawn at 1.25 x 0.55 of its layout size on a screen with three real pixels to each.
    expect(sharpenFor((1.25 * 0.55) / 3)).toBeCloseTo(SHARPEN.peak, 6);
    expect(sharpenFor(2)).toBeCloseTo(SHARPEN.peak * SHARPEN.full, 6);
    let last = sharpenFor(1);
    for (let s = 0.95; s > 0.2; s -= 0.05) {
      const v = sharpenFor(s);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('can never divide by nothing: four neighbours at full weight stay under the middle pixel', () => {
    expect(SHARPEN.peak * 4).toBeLessThan(1);
    expect(SHARPEN.peak).toBeGreaterThan(0);
    expect(SHARPEN.full).toBeGreaterThan(0);
    expect(SHARPEN.full).toBeLessThan(1);
    expect(SHARPEN.small).toBeLessThan(1);
  });

  it('works on squeezed light and takes its taps one scene pixel apart', () => {
    expect(FINAL_FRAG).toContain('uniform float uSharp');
    expect(FINAL_FRAG).toContain('vec3 crisp(vec2 uv, vec3 mid)');
    expect(FINAL_FRAG).toContain('vec2 t = 1.0 / uRes;');
    expect(FINAL_FRAG).toMatch(/squash\(scene\(uv [-+] vec2/);
    // Sharpened before blur, bloom and grading are laid over the scene.
    expect(FINAL_FRAG.indexOf('col = crisp(vUv, col)')).toBeLessThan(FINAL_FRAG.indexOf('tBloom, vUv'));
    expect(FINAL_FRAG.indexOf('col = crisp(vUv, col)')).toBeLessThan(FINAL_FRAG.indexOf('uDof > 0.001'));
  });

  it('the blur at the screen edge while sprinting is a hint, not a smear', () => {
    expect(POST.runBlur).toBeGreaterThan(0.3);
    expect(POST.runBlur).toBeLessThanOrEqual(0.7);
  });
});
