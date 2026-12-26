import { SHARPEN } from '../data/atmosphere';
import { ADAPT, GPU_HINTS, QUALITY, type Quality, type QualityId, type QualitySetting } from '../data/quality';

export interface DeviceInfo {
  gpu: string;
  /** Touch is the main pointer. */
  coarse: boolean;
  /** Shorter side of the screen in CSS pixels. */
  minSide: number;
  cores: number;
}

/** Best quality level for a device: phones and software renderers low, dedicated graphics high, everything else medium. */
export function pickQuality(d: DeviceInfo): QualityId {
  if (GPU_HINTS.high.test(d.gpu) && !d.coarse) return 'high';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(d.gpu)) return 'low';
  if (d.coarse) return d.minSide >= 760 && d.cores >= 8 ? 'medium' : 'low';
  return GPU_HINTS.low.test(d.gpu) && d.cores < 8 ? 'low' : 'medium';
}

export function readDevice(gl: WebGLRenderingContext | WebGL2RenderingContext | null): DeviceInfo {
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl?.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const s = typeof screen !== 'undefined' ? screen : { width: 1920, height: 1080 };
  return { gpu, coarse, minSide: Math.min(s.width, s.height), cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4 };
}

/** Quality in force right now. World builders read this when a scene is made. */
export const active: { q: Quality; auto: boolean } = { q: QUALITY.medium, auto: false };

/** Sharpening weight for a picture drawn at `shown` of the screen's real pixels per side: the more it is stretched, the more it needs. */
export function sharpenFor(shown: number): number {
  const stretch = Math.min(1, Math.max(0, (1 - shown) / (1 - SHARPEN.small)));
  return SHARPEN.peak * (SHARPEN.full + (1 - SHARPEN.full) * stretch);
}

/** Resolve the setting (or a ?quality= override used by tests and support) to a level. */
export function resolveQuality(setting: QualitySetting, device: DeviceInfo, override: string | null): void {
  const forced = override && override in QUALITY ? (override as QualityId) : null;
  const id = forced ?? (setting === 'auto' ? pickQuality(device) : setting);
  active.q = QUALITY[id];
  active.auto = !forced && setting === 'auto';
}

/** Lowers the render resolution when frames run long and carefully raises it again when they do not. */
export class ResolutionScaler {
  scale = 1;
  private sum = 0;
  private n = 0;
  private smooth = 0;
  private ceiling = 1;
  private sinceRise = Infinity;
  private warm = 0;
  /** Feed one real frame time (s). Returns true when the scale changed. */
  frame(dt: number, min: number): boolean {
    this.warm += dt;
    this.sinceRise += dt;
    // Loading hitches and background tabs say nothing about steady speed.
    if (this.warm < ADAPT.warmup || dt > 0.25) return false;
    this.sum += dt * 1000;
    if (++this.n < ADAPT.window) return false;
    const avg = this.sum / this.n;
    const span = this.sum / 1000;
    this.sum = this.n = 0;
    if (avg > ADAPT.slowMs) {
      this.smooth = 0;
      // A drop right after a rise means the higher setting does not fit: stop trying it.
      if (this.sinceRise < ADAPT.riseAfter) this.ceiling = Math.max(min, this.scale - ADAPT.step);
      const next = Math.max(min, this.scale - ADAPT.step * (avg > ADAPT.slowMs * 1.6 ? 2 : 1));
      if (next === this.scale) return false;
      this.scale = next;
      return true;
    }
    this.smooth = avg < ADAPT.fastMs ? this.smooth + span : 0;
    if (this.smooth < ADAPT.riseAfter || this.scale >= this.ceiling - 1e-6) return false;
    this.smooth = 0;
    this.sinceRise = 0;
    this.scale = Math.min(this.ceiling, this.scale + ADAPT.step);
    return true;
  }
  /** Skip the frames right after a scene change. */
  rest(): void {
    this.warm = this.sum = this.n = this.smooth = 0;
  }
}
