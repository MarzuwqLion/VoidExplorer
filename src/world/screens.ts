import * as THREE from 'three';
import { SCREEN_LOOK } from '../data/ambience';
import type { ScreenKind } from './bridgeLayout';

const KIND: Record<ScreenKind, number> = { nav: 0, helm: 1, science: 2, systems: 3, arms: 4, crew: 5 };

/** Live instrument display drawn in the shader: a header, a faint grid, and a layout per station. */
export function screenMaterial(kind: ScreenKind, color: number, aspect: number, time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uColor: { value: new THREE.Color(color) }, uWarm: { value: new THREE.Color(SCREEN_LOOK.warm) }, uKind: { value: KIND[kind] }, uAspect: { value: aspect }, uGain: { value: SCREEN_LOOK.gain } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
uniform float uTime, uAspect, uGain; uniform vec3 uColor, uWarm; uniform int uKind; varying vec2 vUv;
float h1(float n) { return fract(sin(n * 91.7) * 43758.5); }
float px;
/** Filled box, outline, ring and line with edges one pixel soft. */
float box(vec2 p, vec2 a, vec2 b) { vec2 d = min(p - a, b - p); return smoothstep(-px, px, min(d.x, d.y)); }
float frame(vec2 p, vec2 a, vec2 b, float w) { return box(p, a, b) - box(p, a + w, b - w); }
float ring(vec2 p, float r, float w) { return smoothstep(w + px, w, abs(length(p) - r)); }
float disc(vec2 p, float r) { return smoothstep(r + px, r - px, length(p)); }
float line(float d, float w) { return smoothstep(w + px, w, abs(d)); }
/** Rows of text-like marks. */
float text(vec2 p, vec2 a, float w, float rows, float pitch, float seed) {
  vec2 q = p - a; float r = floor(-q.y / pitch); if (r < 0.0 || r >= rows || q.x < 0.0 || q.x > w) return 0.0;
  float c = floor(q.x / (pitch * 0.42)), len = 0.35 + 0.6 * h1(r + seed); float on = step(0.22, h1(c + r * 31.0 + seed)) * step(q.x, w * len);
  vec2 f = vec2(fract(q.x / (pitch * 0.42)), fract(-q.y / pitch)); return on * step(0.15, f.x) * step(0.3, f.y) * step(f.y, 0.72);
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y); px = max(fwidth(p.y), 0.001) * 0.7;
  float A = uAspect, a = 0.0, w = 0.0, t = uTime; vec3 c = uColor * (0.035 + 0.03 * vUv.y);
  vec2 g = abs(fract(p * 8.0) - 0.5); a += 0.045 * step(0.47, max(g.x, g.y));
  a += box(p, vec2(0.03, 0.9), vec2(A * 0.34, 0.965)) * 0.8; a += text(p, vec2(A * 0.36, 0.96), A * 0.4, 1.0, 0.055, 3.0) * 0.5; a += box(p, vec2(0.03, 0.872), vec2(A - 0.03, 0.88)) * 0.5;
  w += disc(p - vec2(A - 0.06, 0.93), 0.022) * (0.4 + 0.6 * step(0.5, fract(t * 0.6)));
  if (uKind == 0) {
    vec2 o = p - vec2(A * 0.4, 0.44); o.y *= 1.55; w += disc(o, 0.04);
    for (int i = 0; i < 5; i++) { float r = 0.12 + float(i) * 0.105, s = t * (0.24 - float(i) * 0.035) + float(i) * 2.1; a += ring(o, r, 0.002) * 0.45; float d = disc(o - vec2(cos(s), sin(s)) * r, 0.018 + 0.008 * h1(float(i))); if (i == 3) w += d + ring(o - vec2(cos(s), sin(s)) * r, 0.045, 0.003); else a += d; }
    a += text(p, vec2(A * 0.8, 0.8), A * 0.17, 8.0, 0.075, 11.0) * 0.55;
  } else if (uKind == 1) {
    for (int i = 0; i < 3; i++) { float x0 = A * (0.03 + float(i) * 0.33); a += frame(p, vec2(x0, 0.07), vec2(x0 + A * 0.285, 0.83), 0.008) * 0.35; }
    vec2 o = p - vec2(A * 0.5, 0.44); float roll = sin(t * 0.35) * 0.12; vec2 q = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * o;
    a += line(q.y, 0.004) * step(abs(q.x), 0.42) * step(0.09, abs(q.x)); a += ring(o, 0.3, 0.004) * 0.7; w += line(o.y, 0.008) * step(abs(abs(o.x) - 0.1), 0.05);
    for (int i = -3; i <= 3; i++) if (i != 0) a += line(q.y - float(i) * 0.085, 0.002) * step(abs(q.x), 0.05 + 0.03 * float(abs(i) % 2)) * 0.6;
    for (int i = 0; i < 9; i++) { float x = A * 0.05 + float(i) * A * 0.028, v = 0.2 + 0.42 * h1(float(i)) + 0.06 * sin(t * (0.7 + h1(float(i) + 4.0)) + float(i)); a += box(p, vec2(x, 0.12), vec2(x + A * 0.016, 0.12 + v)) * 0.7; w += box(p, vec2(x, 0.14 + v), vec2(x + A * 0.016, 0.155 + v)); }
    a += text(p, vec2(A * 0.71, 0.77), A * 0.25, 9.0, 0.072, 7.0 + floor(t * 0.4)) * 0.6;
  } else if (uKind == 2) {
    for (int i = 0; i < 3; i++) { float y = 0.72 - float(i) * 0.2, s = float(i) * 3.0, v = 0.055 * sin(p.x * (9.0 + s) + t * (1.4 + s * 0.2)) * sin(p.x * 3.7 - t * 0.6 + s) + 0.02 * sin(p.x * 41.0 + t * 3.0); float k = line(p.y - y - v, 0.0035) * step(0.04, p.x) * step(p.x, A * 0.6); if (i == 1) w += k; else a += k * 0.9; a += box(p, vec2(0.04, y - 0.085), vec2(A * 0.6, y - 0.082)) * 0.3; }
    vec2 o = p - vec2(A * 0.81, 0.5); float an = atan(o.y, o.x), r = length(o); a += ring(o, 0.3, 0.004) * 0.7 + ring(o, 0.2, 0.002) * 0.4 + ring(o, 0.1, 0.002) * 0.4;
    a += (1.0 - fract((an + t * 0.9) / 6.2832)) * 0.35 * step(r, 0.3); w += disc(o - vec2(0.13, 0.08), 0.016) + disc(o - vec2(-0.17, -0.05), 0.012);
    a += text(p, vec2(0.04, 0.2), A * 0.55, 2.0, 0.06, 5.0) * 0.5;
  } else if (uKind == 3) {
    vec2 o = p - vec2(A * 0.3, 0.45); o.x /= 1.0; float hull = max(abs(o.y) * 2.6 + (o.x + 0.42) * -0.35, abs(o.x) - 0.42); a += line(hull - 0.0, 0.006) * 0.9 + step(hull, 0.0) * 0.12;
    for (int i = 0; i < 4; i++) { float x = -0.28 + float(i) * 0.19; float on = step(0.25, fract(t * 0.13 + float(i) * 0.27)); a += frame(o, vec2(x - 0.07, -0.07), vec2(x + 0.07, 0.07), 0.006) * 0.8 + box(o, vec2(x - 0.05, -0.05), vec2(x + 0.05, 0.05)) * 0.3 * on; }
    for (int i = 0; i < 6; i++) { float y = 0.76 - float(i) * 0.115, v = 0.35 + 0.6 * h1(float(i) + 2.0) + 0.02 * sin(t * 1.3 + float(i)); a += frame(p, vec2(A * 0.62, y - 0.05), vec2(A - 0.05, y), 0.005) * 0.4; float b = box(p, vec2(A * 0.62 + 0.01, y - 0.04), vec2(mix(A * 0.62, A - 0.06, v), y - 0.01)); if (i == 2) w += b * 0.9; else a += b * 0.6; }
  } else if (uKind == 4) {
    vec2 o = p - vec2(A * 0.36, 0.5); a += box(o, vec2(-0.36, -0.03), vec2(0.36, 0.05)) + box(o, vec2(-0.36, -0.13), vec2(-0.22, 0.0)) + box(o, vec2(-0.06, -0.17), vec2(0.02, 0.0)) + box(o, vec2(-0.1, 0.06), vec2(0.12, 0.09)); a += frame(p, vec2(0.05, 0.24), vec2(A * 0.68, 0.78), 0.006) * 0.4;
    a += text(p, vec2(A * 0.73, 0.78), A * 0.22, 8.0, 0.075, 21.0) * 0.6; w += box(p, vec2(0.05, 0.1), vec2(0.05 + A * 0.6 * (0.5 + 0.5 * sin(t * 0.3)), 0.15));
  } else {
    for (int i = 0; i < 6; i++) { float y = 0.8 - float(i) * 0.125; a += frame(p, vec2(0.05, y - 0.1), vec2(0.15, y), 0.006) * 0.7 + disc(p - vec2(0.1, y - 0.04), 0.022) * 0.7 + box(p, vec2(0.075, y - 0.092), vec2(0.125, y - 0.065)) * 0.7; a += text(p, vec2(0.2, y - 0.01), A * 0.5, 1.0, 0.055, float(i) * 7.0) * 0.8; a += text(p, vec2(0.2, y - 0.055), A * 0.38, 1.0, 0.04, float(i) * 9.0) * 0.4; w += disc(p - vec2(A - 0.12, y - 0.05), 0.02) * step(0.3, h1(float(i))); }
  }
  c += uColor * clamp(a, 0.0, 1.0) + uWarm * clamp(w, 0.0, 1.0);
  c *= 0.93 + 0.07 * sin(vUv.y * 420.0); vec2 e = min(vUv, 1.0 - vUv) * vec2(A, 1.0); c *= smoothstep(0.0, 0.05, min(e.x, e.y)) * 0.6 + 0.4;
  gl_FragColor = vec4(c * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
