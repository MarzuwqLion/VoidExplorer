import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { gpuIdle } from '../../src/core/gpu';
import { BOOT_STEPS } from '../../src/data/names';
import { GPU_WAIT } from '../../src/data/tuning';
import { SURF_COUNT } from '../../src/data/surfaces';
import { HEIGHT_BAKE, SKIN_BAKE } from '../../src/world/planetPaint';
import { PLANET_KIND } from '../../src/world/planetShader';
import { AURORA_BAKE_FRAG, BAKE_NOISE_GLSL, CLOUD_BAKE_FRAG, NOISE_GLSL, SKY_BAKE_FRAG, SPACE_BAKE_FRAG } from '../../src/world/skyShader';
import { BAKE_FRAG, bakeSurfaces, surfaceBakeMaterial } from '../../src/world/surfaceBake';

/** The bound of every counted loop in a shader. */
const bounds = (glsl: string): string[] => [...glsl.matchAll(/for \(int \w+ = [^;]+; ([^;]+);/g)].map((m) => m[1]);

/**
 * Chrome on Windows compiles each program with Microsoft's shader compiler, which took over three minutes on the
 * surface painter when all surfaces shared one program, and about twenty seconds on the planet painter. The browser
 * froze before the first picture. These tests hold the two things that brought every program under half a second.
 */
describe('texture painters stay small enough for Windows to compile', () => {
  it('gives each surface a program of its own', () => {
    expect(BAKE_FRAG).not.toMatch(/uniform int uLayer/);
    expect(BAKE_FRAG).toContain('const int uLayer = LAYER;');
    const layers = Array.from({ length: SURF_COUNT }, (_, i) => surfaceBakeMaterial(i));
    expect(new Set(layers.map((m) => m.defines.LAYER)).size).toBe(SURF_COUNT);
    for (const m of layers) expect(m.uniforms.uZero.value).toBe(0);
  });

  it('gives each kind of planet a program of its own', () => {
    for (const frag of [SKIN_BAKE, HEIGHT_BAKE]) {
      expect(frag).not.toMatch(/uniform int uKind/);
      expect(frag).toContain('const int uKind = KIND;');
    }
    // Every kind is still painted.
    for (const k of Object.values(PLANET_KIND).filter((k) => k !== PLANET_KIND.glossy)) expect(SKIN_BAKE).toContain(`uKind == ${k}`);
  });

  it('keeps every loop of the painters a loop', () => {
    for (const [name, frag] of Object.entries({ BAKE_FRAG, SKIN_BAKE, HEIGHT_BAKE })) {
      const all = bounds(frag);
      expect(all.length, name).toBeGreaterThan(3);
      for (const b of all) expect(b, name).toContain('uZero');
      expect(frag, name).not.toMatch(/\bbreak;/);
    }
    // The surface painter samples the surface three times in a loop and not as three copies.
    expect(BAKE_FRAG.match(/surf\(vUv/g)).toHaveLength(1);
  });

  it('uses the steady noise for every shader that paints a texture, and leaves the per-frame noise alone', () => {
    expect(bounds(BAKE_NOISE_GLSL)).toEqual(['i < min(oct, 8) + uZero']);
    expect(BAKE_NOISE_GLSL).toContain('uniform int uZero;');
    expect(NOISE_GLSL).not.toContain('uZero');
    for (const frag of [SKY_BAKE_FRAG, CLOUD_BAKE_FRAG, AURORA_BAKE_FRAG, SPACE_BAKE_FRAG, SKIN_BAKE, HEIGHT_BAKE]) expect(frag).toContain('i < min(oct, 8) + uZero');
    // Same noise: the two differ only in how the loop ends.
    const strip = (s: string) => s.replace('uniform int uZero;', '').replace(/for \(int i[^{]*\{( if \(i >= oct\) break;)?/, '');
    expect(strip(BAKE_NOISE_GLSL)).toBe(strip(NOISE_GLSL));
  });
});

describe('making the surface textures', () => {
  /** Stands in for the renderer: records what it is asked to build and draw. */
  function fakeRenderer() {
    const log = { built: [] as number[], drawn: [] as { layer: number; target: number; mips: boolean }[], targets: [] as (number | null)[] };
    let target: { rt: THREE.WebGLArrayRenderTarget | null; layer: number } = { rt: null, layer: 0 };
    const r = {
      capabilities: { getMaxAnisotropy: () => 4 },
      getRenderTarget: () => target.rt,
      setRenderTarget: (rt: THREE.WebGLArrayRenderTarget | null, layer = 0) => {
        target = { rt, layer };
        log.targets.push(rt ? layer : null);
      },
      compileAsync: (scene: THREE.Scene) => {
        scene.traverse((o) => o instanceof THREE.Mesh && log.built.push((o.material as THREE.ShaderMaterial).defines.LAYER as number));
        return Promise.resolve(scene);
      },
      render: (scene: THREE.Scene) => {
        const seen = scene.children.filter((o) => o.visible) as THREE.Mesh[];
        expect(seen).toHaveLength(1);
        log.drawn.push({ layer: (seen[0].material as THREE.ShaderMaterial).defines.LAYER as number, target: target.layer, mips: target.rt!.texture.mipmapsAutoUpdate });
      },
    };
    return { r: r as unknown as THREE.WebGLRenderer, log };
  }

  it('builds every program in the background first, then draws each surface into its own layer', async () => {
    const { r, log } = fakeRenderer();
    const steps: number[] = [];
    const rt = await bakeSurfaces(r, 128, 16, (done, of) => (expect(of).toBe(SURF_COUNT), steps.push(done)));
    const all = Array.from({ length: SURF_COUNT }, (_, i) => i);
    expect(log.built).toEqual(all);
    expect(log.drawn.map((d) => d.layer)).toEqual(all);
    expect(log.drawn.map((d) => d.target)).toEqual(all);
    // Mipmaps are made once, with the last layer.
    expect(log.drawn.map((d) => d.mips)).toEqual(all.map((i) => i === SURF_COUNT - 1));
    expect(steps).toEqual(all.map((i) => i + 1));
    expect(rt.depth).toBe(SURF_COUNT);
    expect(rt.width).toBe(128);
    expect(rt.texture.anisotropy).toBe(4);
    // Whatever was being drawn into before is put back after every step, so a frame of the game can come in between.
    expect(log.targets[log.targets.length - 1]).toBeNull();
    expect(log.targets.filter((t) => t === null).length).toBeGreaterThanOrEqual(SURF_COUNT);
  });

  it('draws again at another size with the same programs', async () => {
    const { r, log } = fakeRenderer();
    const seen: THREE.Material[][] = [];
    const real = r.compileAsync.bind(r);
    r.compileAsync = (scene: THREE.Object3D, cam: THREE.Camera) => {
      seen.push(scene.children.map((o) => (o as THREE.Mesh).material as THREE.Material));
      return real(scene, cam);
    };
    await bakeSurfaces(r, 64, 1);
    const big = await bakeSurfaces(r, 256, 1);
    expect(seen[0]).toEqual(seen[1]);
    expect((seen[1][0] as THREE.ShaderMaterial).uniforms.uTexel.value).toBeCloseTo(1 / 256, 9);
    expect(big.width).toBe(256);
    expect(log.drawn).toHaveLength(SURF_COUNT * 2);
  });
});

describe('waiting for the graphics card', () => {
  /** A context whose queued work is finished after a number of looks. */
  function fakeGl(looksUntilDone: number, lost = false) {
    const gl = {
      SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3,
      looks: 0, flushed: 0, deleted: 0,
      fenceSync: () => ({}),
      flush: () => void gl.flushed++,
      clientWaitSync: () => (++gl.looks >= looksUntilDone ? gl.CONDITION_SATISFIED : gl.TIMEOUT_EXPIRED),
      isContextLost: () => lost,
      deleteSync: () => void gl.deleted++,
    };
    return gl;
  }
  const on = (gl: unknown) => ({ getContext: () => gl }) as unknown as THREE.WebGLRenderer;

  it('does not wait where there is nothing to ask', async () => {
    await gpuIdle(null);
    await gpuIdle({} as unknown as THREE.WebGLRenderer);
    await gpuIdle(on({}));
  });

  it('asks until the work is done, each time in a task of its own', async () => {
    const gl = fakeGl(4);
    let done = false;
    const wait = gpuIdle(on(gl)).then(() => (done = true));
    // Asking in the same task would never see the answer change.
    expect(gl.looks).toBe(0);
    expect(gl.flushed).toBe(1);
    await Promise.resolve();
    expect(done).toBe(false);
    await wait;
    expect(gl.looks).toBe(4);
    expect(gl.deleted).toBe(1);
  });

  it('stops waiting when the driver is gone or the limit has passed', async () => {
    const gone = fakeGl(Infinity, true);
    await gpuIdle(on(gone));
    expect(gone.looks).toBe(1);
    const stuck = fakeGl(Infinity);
    const real = performance.now.bind(performance);
    let t = 0;
    performance.now = () => (t += GPU_WAIT.limitMs / 3);
    try {
      await gpuIdle(on(stuck));
    } finally {
      performance.now = real;
    }
    expect(stuck.looks).toBeLessThanOrEqual(4);
    expect(stuck.deleted).toBe(1);
  });
});

describe('what the loading card says', () => {
  it('names the step and says what to do if the driver stops', () => {
    expect(BOOT_STEPS.surfaces(3, 28)).toBe('Preparing surfaces 3 of 28');
    expect(BOOT_STEPS.lost('Preparing surfaces 3 of 28')).toContain('(preparing surfaces 3 of 28)');
    expect(BOOT_STEPS.lost('')).not.toContain('(');
    expect(BOOT_STEPS.lost('')).toContain('?quality=low');
  });
});
