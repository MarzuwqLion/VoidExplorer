import * as THREE from 'three';
import { gpuIdle } from '../core/gpu';
import { SURF_COUNT } from '../data/surfaces';

/**
 * Draws one surface into one layer of a texture array. Red and green hold the bump gradient, blue the tone and alpha
 * the roughness detail (0.5 is neutral), so a material needs a single texture read per projection.
 *
 * Each surface gets a program of its own (LAYER is set per program), and every loop's bound adds uZero, which is always 0.
 * Both are for Chrome on Windows, which hands each program to Microsoft's shader compiler. That compiler copies every
 * function into its caller and every loop body out once per pass, and its time grows much faster than the program does:
 * all surfaces in one program took it over three minutes, long enough for the browser to give up on the graphics card.
 * A bound it cannot work out keeps a loop a loop.
 */
export const BAKE_FRAG = `
varying vec2 vUv; uniform float uTexel; uniform int uZero;
const int uLayer = LAYER;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { return vec2(h21(p), h21(p + 71.7)); }
float n2(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h21(mod(i, per)), h21(mod(i + vec2(1, 0), per)), f.x), mix(h21(mod(i + vec2(0, 1), per)), h21(mod(i + vec2(1, 1), per)), f.x), f.y);
}
float fbm(vec2 uv, vec2 per, int oct) {
  float s = 0.0, a = 0.5, n = 0.0; vec2 p = uv * per;
  for (int i = 0; i < min(oct, 9) + uZero; i++) { s += a * n2(p, per); n += a; a *= 0.53; p *= 2.0; per *= 2.0; p += 0.37; }
  return s / n;
}
float ridged(vec2 uv, vec2 per, int oct) {
  float s = 0.0, a = 0.5, n = 0.0; vec2 p = uv * per;
  for (int i = 0; i < min(oct, 9) + uZero; i++) { s += a * (1.0 - abs(n2(p, per) * 2.0 - 1.0)); n += a; a *= 0.55; p *= 2.0; per *= 2.0; p += 0.61; }
  return s / n;
}
/** Distance to the nearest cell point, distance to the nearest cell border (in cell widths), and a random value per cell. */
vec3 cells(vec2 uv, vec2 per) {
  vec2 p = uv * per, i = floor(p), f = fract(p), mr = vec2(0.0); float md = 8.0, id = 0.0; vec2 mg = vec2(0.0);
  for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), r = g + h22(c) * 0.85 + 0.075 - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = h21(c + 3.3); }
  }
  float e = 8.0;
  for (int y = -2; y <= 2 + uZero; y++) for (int x = -2; x <= 2 + uZero; x++) {
    vec2 g = mg + vec2(float(x), float(y)), r = g + h22(mod(i + g, per)) * 0.85 + 0.075 - f;
    if (dot(mr - r, mr - r) > 1e-5) { vec2 m = normalize(r - mr); e = min(e, dot(0.5 * (mr + r), m) * per.x / length(m * per)); }
  }
  return vec3(sqrt(md), e, id);
}
vec3 cells(vec2 uv, float per) { return cells(uv, vec2(per)); }
/** A field of randomly tilted flat faces, 0 to 1. */
float facet(vec2 uv, vec2 per) {
  vec2 p = uv * per, i = floor(p), f = fract(p); float best = -1.0;
  for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), r = f - g - h22(c); vec2 tilt = h22(c + 9.1) * 2.0 - 1.0;
    best = max(best, h21(c + 4.7) * 0.35 + 0.65 + dot(r, tilt) * 0.55 - dot(r, r) * 0.55);
  }
  return clamp(best, 0.0, 1.0);
}
/** A rounded ridge along the middle value of a noise. */
float fold(float n) { float x = n * 2.0 - 1.0; return clamp((1.044 - sqrt(x * x + 0.09)) / 0.744, 0.0, 1.0); }
/** Six-sided pads in a honeycomb, n across and down (down must be even): how far a point is from the nearest border, in pad widths, and a random value per pad. */
vec2 comb(vec2 uv, vec2 n) {
  vec2 p = uv * n, i = floor(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    vec2 c = i + vec2(float(x), float(y)), r = (c + vec2(0.5 + 0.5 * mod(c.y, 2.0), 0.5) - p) * vec2(1.0, 0.866); float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h21(mod(c, n)); } else d2 = min(d2, d);
  }
  return vec2(0.5 * (d2 - d1), id);
}
float seam(float x, float w) { return smoothstep(0.0, w, min(fract(x), 1.0 - fract(x))); }
/** Distance (0 to 1) from the border of a brick-like plate, and an id for the plate. */
vec2 plate(vec2 uv, vec2 n, float shift) {
  float row = floor(uv.y * n.y); float x = uv.x * n.x + shift * mod(row, 2.0) + floor(h21(vec2(row, 5.0)) * n.x);
  vec2 f = vec2(fract(x), fract(uv.y * n.y)); vec2 e = min(f, 1.0 - f) / n;
  return vec2(min(e.x, e.y), h21(vec2(mod(floor(x), n.x), row)));
}
float scratches(vec2 uv) {
  float s = 0.0;
  for (int i = 0; i < 4 + uZero; i++) {
    float fi = float(i);
    vec2 q = uv + vec2(fbm(uv + fi * 0.17, vec2(3.0), 2) * 0.05, 0.0);
    vec2 per = i < 2 ? vec2(3.0, 90.0) : vec2(90.0, 3.0);
    s = max(s, smoothstep(0.86, 0.97, n2(q * per + fi * 13.0, per)) * smoothstep(0.45, 0.7, n2(uv * 5.0 + fi * 3.0, vec2(5.0))));
  }
  return s;
}
/** Short grass seen from above: curved blades lying every way, nearer ones over farther ones. x height, y tone. */
vec2 turf(vec2 uv) {
  vec2 best = vec2(0.0, 0.16);
  for (int l = 0; l < 3 + uZero; l++) {
    float per = l == 0 ? 15.0 : l == 1 ? 19.0 : 25.0, up = float(l) * 0.2;
    vec2 p = uv * per + float(l) * 0.37, i = floor(p), f = fract(p);
    for (int y = -2; y <= 2 + uZero; y++) for (int x = -2; x <= 2 + uZero; x++) {
      vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), r = f - g - h22(c + 2.7 * float(l));
      float k = h21(c + 5.1 + float(l)), a = 6.2832 * h21(c + 11.3 + float(l)), len = 1.15 + 0.8 * k;
      vec2 d = vec2(cos(a), sin(a)); float t = dot(r, d) / len;
      if (t < 0.0 || t > 1.0) continue;
      float s = abs(dot(r, vec2(-d.y, d.x)) - (k - 0.5) * 1.1 * t * t), w = 0.13 * (1.0 - t * t);
      if (s > w) continue;
      float h = up + 0.14 * k + 0.4 * sin(t * 2.4) + 0.1 * (1.0 - s / w);
      if (h > best.x) best = vec2(h, 0.2 + up * 0.3 + 0.36 * t + 0.2 * fract(k * 7.7) - 0.1 * step(0.6, s / w));
    }
  }
  return best;
}
/** Ship's plating, x running aft: rows of panels cut at uneven places, some cut again or fitted with a hatch or a grille, and grime drawn out behind the seams. */
float cut(float i, float n, float row) { return i + 0.56 * (h21(vec2(mod(i, n), row + 9.0)) - 0.5); }
vec3 hull(vec2 uv) {
  const float rows = 7.0; float y = uv.y * rows, row = floor(y), fy = fract(y), n = 3.0 + floor(h21(vec2(row, 3.1)) * 2.99), x = uv.x * n, i = floor(x);
  if (x < cut(i, n, row)) i -= 1.0; else if (x > cut(i + 1.0, n, row)) i += 1.0;
  float a = cut(i, n, row), b = cut(i + 1.0, n, row), fx = (x - a) / (b - a), w = (b - a) / n, id = h21(vec2(mod(i, n), row + 21.0)), k = h21(vec2(id * 91.0, 4.0)), c = 0.3 + 0.4 * fract(id * 17.3);
  float d = min(min(fx, 1.0 - fx) * w, min(fy, 1.0 - fy) / rows), aft = fx * w;
  if (k < 0.34) { d = min(d, abs(fx - c) * w); aft = fx > c ? (fx - c) * w : aft; id = fract(id + step(c, fx) * 0.37); }
  else if (k < 0.56) { d = min(d, abs(fy - c) / rows); id = fract(id + step(c, fy) * 0.41); }
  vec2 q = vec2((fx - 0.5) * w, (fy - 0.5) / rows), r = abs(q) - vec2(0.034, 0.02);
  float box = length(max(r, 0.0)) + min(max(r.x, r.y), 0.0) - 0.008, seam = 1.0 - smoothstep(0.0009, 0.0042, d), rim = k > 0.72 ? 1.0 - smoothstep(0.0, 0.003, abs(box)) : 0.0;
  float slat = k > 0.9 && box < 0.0 ? 0.5 + 0.5 * cos(q.y * 880.0) : 0.0, tint = fract(id * 7.7);
  float streak = fbm(uv, vec2(3.0, 56.0), 4), soil = fbm(uv + 0.4, vec2(5.0), 5), grime = exp(-aft * 30.0) * smoothstep(0.35, 0.75, streak) + 0.5 * smoothstep(0.55, 0.8, soil) * streak, worn = (smoothstep(0.0095, 0.005, d) - seam) * smoothstep(0.5, 0.72, fbm(uv + 0.8, vec2(26.0), 3));
  float odd = step(0.88, tint) * 0.13 - step(tint, 0.1) * 0.1;
  return vec3(0.7 - seam * 0.3 - rim * 0.14 - slat * 0.3 + id * 0.08, 0.5 + (tint - 0.5) * 0.1 + odd - seam * 0.19 - rim * 0.08 - slat * 0.2 - grime * 0.17 + worn * 0.06 + (soil - 0.5) * 0.1, 0.5 + (id - 0.5) * 0.3 + grime * 0.3 - worn * 0.2 + seam * 0.2);
}
/** x height, y tone, z roughness, each 0 to 1. */
vec3 surf(vec2 uv) {
  if (uLayer == 0) {
    // Broken faces at two sizes, tilted at random, cut by layers of sediment.
    vec2 w = uv + (vec2(fbm(uv, vec2(3.0), 5), fbm(uv + 0.5, vec2(3.0), 5)) - 0.5) * 0.35;
    float f1 = facet(w * vec2(1.0, 1.0), vec2(4.0, 6.0)), f2 = facet(w + 0.31, vec2(11.0, 15.0));
    float strata = fbm(vec2(uv.x, w.y), vec2(2.0, 11.0), 6), big = ridged(w, vec2(3.0), 6), fine = fbm(uv, vec2(16.0), 6);
    float stain = fbm(uv + 0.7, vec2(3.0, 2.0), 5);
    float h = f1 * 0.42 + f2 * 0.16 + strata * 0.26 + big * 0.22 + fine * 0.14;
    return vec3(h, 0.1 + h * 0.42 + (strata - 0.5) * 0.3 + (stain - 0.5) * 0.35 + fine * 0.14, 0.45 + 0.25 * fine);
  }
  if (uLayer == 1) {
    float a = fbm(uv, vec2(5.0), 7), b = ridged(uv + 0.2, vec2(14.0), 4); vec3 c = cells(uv, 22.0);
    float pebble = smoothstep(0.32, 0.12, c.x) * step(0.78, c.z);
    float straw = smoothstep(0.72, 0.9, n2(uv * vec2(18.0, 120.0) + fbm(uv, vec2(4.0), 2) * 8.0, vec2(18.0, 120.0)));
    return vec3(a * 0.6 + b * 0.18 + pebble * 0.22 + straw * 0.08, 0.2 + a * 0.55 + pebble * 0.16 + straw * 0.12, 0.6 - pebble * 0.25);
  }
  if (uLayer == 2) {
    // Trodden dirt with stones of three sizes sunk into it, thick in places and bare in others.
    vec2 w = uv + (vec2(fbm(uv, vec2(9.0), 4), fbm(uv + 0.4, vec2(9.0), 4)) - 0.5) * 0.06;
    float f = fbm(uv, vec2(5.0), 8), much = fbm(uv + 0.23, vec2(3.0), 3) - 0.5, h = 0.16 + f * 0.26, t = 0.16 + f * 0.34, g = 0.72;
    for (int i = 0; i < 3 + uZero; i++) {
      float per = i == 0 ? 46.0 : i == 1 ? 21.0 : 9.0, keep = i == 0 ? 0.42 : i == 1 ? 0.56 : 0.74, tall = i == 0 ? 0.16 : i == 1 ? 0.3 : 0.44;
      vec3 c = cells(w + float(i) * 0.31, per);
      float r = 0.24 + 0.24 * fract(c.z * 7.3), d = min(c.y * 1.5, r - c.x), s = smoothstep(0.0, 0.06, d) * step(keep - much * 0.9, c.z);
      h = mix(h, 0.2 + f * 0.12 + tall * sqrt(clamp(d / r, 0.0, 1.0)), s);
      t = mix(t * (1.0 - 0.35 * smoothstep(-0.12, 0.0, d) * step(keep - much * 0.9, c.z)), 0.3 + 0.3 * fract(c.z * 13.7) + f * 0.14, s);
      g = mix(g, 0.5, s);
    }
    return vec3(h, t, g);
  }
  if (uLayer == 3) {
    float dune = ridged(uv + fbm(uv, vec2(2.0), 3) * 0.2, vec2(3.0, 5.0), 3), f = fbm(uv, vec2(24.0), 5), g = n2(uv * 160.0, vec2(160.0));
    return vec3(dune * 0.55 + f * 0.3 + g * 0.05, 0.34 + dune * 0.22 + f * 0.2, 0.7 - smoothstep(0.8, 0.95, g) * 0.6 - dune * 0.15);
  }
  if (uLayer == 4) {
    vec2 p = plate(uv, vec2(2.0, 3.0), 0.5), q = plate(uv + vec2(0.13, 0.0), vec2(6.0, 3.0), 0.0);
    float inner = step(0.7, p.y);
    float groove = smoothstep(0.003, 0.009, p.x) * mix(1.0, smoothstep(0.002, 0.005, q.x), inner);
    vec2 rv = abs(fract(uv * vec2(24.0, 18.0)) - 0.5) / vec2(24.0, 18.0); float rivet = smoothstep(0.0075, 0.005, length(rv)) * smoothstep(0.03, 0.024, p.x) * smoothstep(0.012, 0.016, p.x);
    float g = fbm(uv, vec2(4.0, 3.0), 7), drip = fbm(uv, vec2(40.0, 3.0), 4), s = scratches(uv);
    float dirt = smoothstep(0.03, 0.0, p.x) * g;
    return vec3(groove * 0.75 + p.y * 0.12 + rivet * 0.25 + g * 0.05 - s * 0.05, 0.12 + groove * 0.28 + p.y * 0.12 + g * 0.2 + drip * 0.14 + s * 0.22 - dirt * 0.25, 0.32 + g * 0.42 + dirt * 0.4 - s * 0.25);
  }
  if (uLayer == 5) {
    float b = n2(uv * vec2(4.0, 220.0), vec2(4.0, 220.0)), g = fbm(uv, vec2(5.0), 7), s = scratches(uv), pit = smoothstep(0.7, 0.85, fbm(uv + 0.3, vec2(18.0), 4));
    return vec3(0.5 + b * 0.1 + g * 0.2 - s * 0.3 - pit * 0.35, 0.28 + g * 0.32 + b * 0.08 + s * 0.22 - pit * 0.14, 0.25 + g * 0.5 - s * 0.2 + pit * 0.3);
  }
  if (uLayer == 6) {
    float g = fbm(uv, vec2(5.0), 7), p = smoothstep(0.24, 0.1, cells(uv, 26.0).x) * step(0.7, cells(uv, 26.0).z), s = seam(uv.x * 2.0, 0.008) * seam(uv.y * 2.0, 0.008);
    float crack = smoothstep(0.0, 0.012, cells(uv + fbm(uv, vec2(6.0), 4) * 0.12, 3.0).y);
    return vec3(g * 0.35 + s * 0.5 - p * 0.18 + crack * 0.22, 0.12 + g * 0.5 + s * 0.16 + crack * 0.1 - p * 0.08, 0.45 + g * 0.2);
  }
  if (uLayer == 7) {
    // Bark: long plates between deep furrows that widen and close again, thin cracks across, and fibres along each plate.
    vec2 w = uv + vec2(fbm(uv, vec2(4.0, 3.0), 4) * 0.17, fbm(uv + 0.4, vec2(7.0, 3.0), 3) * 0.06);
    vec3 c = cells(w, vec2(13.0, 4.0)), d = cells(w + 0.23, vec2(24.0, 9.0)); float wide = 0.08 + 0.3 * smoothstep(0.3, 0.7, fbm(uv + 0.6, vec2(5.0, 4.0), 3));
    float f = smoothstep(0.0, wide, c.y), fib = ridged(w, vec2(36.0, 4.0), 4), k = fbm(uv, vec2(9.0, 5.0), 6), flake = smoothstep(0.0, 0.08, d.y) * step(0.45, d.z);
    return vec3(f * (0.5 + 0.22 * fib + 0.1 * flake + 0.12 * c.z) + k * 0.08, 0.04 + f * (0.2 + 0.28 * fib + 0.08 * flake + 0.14 * c.z) + k * 0.18, 0.66 - f * 0.14);
  }
  if (uLayer == 8) {
    vec2 p = uv * 32.0; float o = mod(floor(p.x) + floor(p.y), 2.0); vec2 f = fract(p) - 0.5;
    float t = mix(cos(f.x * 3.14159) * (0.7 + 0.3 * cos(f.y * 6.283)), cos(f.y * 3.14159) * (0.7 + 0.3 * cos(f.x * 6.283)), o), g = fbm(uv, vec2(4.0), 5);
    return vec3(t, 0.2 + t * 0.36 + g * 0.22, 0.6 - t * 0.1);
  }
  if (uLayer == 9) {
    vec2 w = uv + fbm(uv, vec2(4.0), 4) * 0.12; float c = cells(w, 5.0).y, d = cells(w + 0.37, 13.0).y, g = fbm(uv, vec2(3.0), 6);
    float crack = 1.0 - smoothstep(0.0, 0.03, c), fine = 1.0 - smoothstep(0.0, 0.04, d);
    return vec3(g * 0.5 - crack * 0.4, 0.28 + g * 0.35 + crack * 0.35 + fine * 0.14, 0.3 + g * 0.4 + crack * 0.4);
  }
  if (uLayer == 10) {
    vec3 c = cells(uv + (fbm(uv, vec2(5.0), 3) - 0.5) * 0.06, 13.0), d = cells(uv + 0.2, 34.0); float g = fbm(uv, vec2(4.0), 5);
    float s = smoothstep(0.0, 0.28, c.y);
    return vec3(s * 0.65 + smoothstep(0.0, 0.3, d.y) * 0.2 + c.z * 0.15, 0.12 + s * 0.3 + c.z * 0.18 + g * 0.24, 0.65 - s * 0.3);
  }
  if (uLayer == 11) {
    vec2 p = plate(uv, vec2(2.0, 2.0), 0.0); vec2 k = uv * 24.0; float o = mod(floor(k.x) + floor(k.y), 2.0); vec2 f = fract(k) - 0.5; f = o > 0.5 ? vec2(f.x + f.y, f.x - f.y) : vec2(f.x - f.y, f.x + f.y);
    float tread = smoothstep(0.2, 0.12, abs(f.x)) * smoothstep(0.55, 0.42, abs(f.y)), groove = smoothstep(0.004, 0.01, p.x), g = fbm(uv, vec2(4.0), 7), s = scratches(uv);
    tread *= groove * smoothstep(0.02, 0.03, p.x);
    return vec3(groove * 0.6 + tread * 0.3, 0.16 + groove * 0.2 + g * 0.3 + tread * 0.1 + s * 0.14, 0.4 + g * 0.45 - tread * 0.28 - s * 0.1);
  }
  if (uLayer == 12) {
    vec3 c = cells(uv, 58.0); float g = fbm(uv, vec2(5.0), 6);
    // Pores: small pits, some deeper than others, on softly uneven skin.
    return vec3(0.75 - (1.0 - smoothstep(0.08, 0.34, c.x)) * (0.15 + 0.45 * c.z) + (g - 0.5) * 0.5, 0.3 + g * 0.4, 0.45 + g * 0.15);
  }
  if (uLayer == 14) {
    // Hair: single strands in bundles of two sizes, all running the same way.
    vec2 w = uv + vec2(fbm(uv, vec2(3.0, 2.0), 3) * 0.1, 0.0); float a = n2(w * vec2(90.0, 3.0), vec2(90.0, 3.0)), b = n2(w * vec2(38.0, 2.0), vec2(38.0, 2.0)), c = n2(w * vec2(260.0, 5.0), vec2(260.0, 5.0)), g = fbm(uv, vec2(4.0), 3);
    return vec3(a * 0.4 + b * 0.42 + c * 0.18, a * 0.32 + b * 0.32 + c * 0.32 + g * 0.08, 0.3 + a * 0.2 + c * 0.2);
  }
  if (uLayer == 15) {
    // Garment cloth: soft folds that pinch and fade, rounded along their crests, with a fine weave in the tone only.
    vec2 w = uv + (vec2(fbm(uv, vec2(3.0), 3), fbm(uv + 0.4, vec2(3.0), 3)) - 0.5) * 0.35;
    vec2 q = vec2(n2(w * vec2(3.0, 7.0), vec2(3.0, 7.0)), n2(w.yx * vec2(4.0, 9.0) + 0.5, vec2(4.0, 9.0))) * 2.0 - 1.0, r = pow(1.0 - sqrt((q * q + 0.16) / 1.16), vec2(1.8)) * 2.2;
    float m = fbm(uv + 0.2, vec2(2.0), 2), f = mix(r.y, r.x, smoothstep(0.35, 0.65, m)) * (0.2 + 0.8 * smoothstep(0.35, 0.75, n2(uv * 5.0 + 0.6, vec2(5.0))));
    vec2 t = uv * 128.0; float weave = n2(t * vec2(1.0, 0.25), vec2(128.0, 32.0)) * 0.5 + n2(t * vec2(0.25, 1.0), vec2(32.0, 128.0)) * 0.5, g = fbm(uv, vec2(5.0), 5);
    return vec3(f, 0.22 + f * 0.16 + weave * 0.24 + g * 0.2, 0.5 + weave * 0.1);
  }
  if (uLayer == 16) {
    vec3 c = cells(uv, 90.0); float g = fbm(uv, vec2(4.0), 6), crease = pow(ridged(uv + g * 0.1, vec2(5.0), 4), 6.0), s = smoothstep(0.0, 0.3, c.y);
    return vec3(s * 0.35 + g * 0.45 - crease * 0.3, 0.2 + g * 0.5 + s * 0.08 + crease * 0.2, 0.35 + g * 0.35 - s * 0.1);
  }
  if (uLayer == 17) {
    // Leaf: veins fanning off a midrib, mottled.
    vec2 w = uv + (vec2(fbm(uv, vec2(5.0), 3), fbm(uv + 0.3, vec2(5.0), 3)) - 0.5) * 0.08; float v = cells(w, 16.0).y, g = fbm(uv, vec2(6.0), 5);
    return vec3(smoothstep(0.0, 0.14, v) * 0.6 + g * 0.4, 0.2 + smoothstep(0.0, 0.1, v) * 0.14 + g * 0.42, 0.45 + g * 0.2);
  }
  if (uLayer == 19) {
    vec2 t = turf(uv); float g = fbm(uv + 0.3, vec2(4.0), 5);
    return vec3(t.x * 0.8 + g * 0.2, t.y + (g - 0.5) * 0.24, 0.5);
  }
  if (uLayer == 21) return hull(uv);
  if (uLayer == 22) {
    // Coily hair: small springs crowding each other, each wound round its own middle.
    vec2 w = uv + (vec2(fbm(uv, vec2(5.0), 3), fbm(uv + 0.4, vec2(5.0), 3)) - 0.5) * 0.12; vec3 a = cells(w, 15.0), b = cells(w + 0.37, 25.0);
    float h = smoothstep(0.0, 0.42, a.y) * (0.45 + 0.35 * sin(a.x * 16.0 + a.z * 6.28)) + 0.22 * sin(b.x * 14.0 + b.z * 6.28) + 0.2, g = fbm(uv, vec2(4.0), 4);
    return vec3(h, 0.04 + h * 0.55 + g * 0.2, 0.5);
  }
  if (uLayer == 27) {
    // Strips of cloth wound round a limb, four to a repeat, the lower edge of each lying over the one below it, frayed and slack in places.
    float y = uv.y * 4.0 + (fbm(uv, vec2(3.0), 3) - 0.5) * 0.5 + (n2(vec2(uv.x * 70.0, 2.0), vec2(70.0, 4.0)) - 0.5) * 0.09, t = fract(y), one = h21(vec2(mod(floor(y), 4.0), 3.0)), g = fbm(uv, vec2(5.0), 5);
    float edge = smoothstep(0.0, 0.07, t), sag = n2(vec2(uv.x * 7.0 + one * 5.0, y), vec2(7.0, 4.0)), weave = n2(uv * vec2(34.0, 120.0), vec2(34.0, 120.0)) * 0.5 + n2(uv * vec2(120.0, 34.0), vec2(120.0, 34.0)) * 0.5;
    return vec3(edge * (0.85 - t * 0.62) + sag * 0.12 + weave * 0.05, 0.06 + edge * 0.26 + weave * 0.2 + g * 0.16 + one * 0.12 - t * t * 0.1, 0.52 + weave * 0.08);
  }
  if (uLayer == 26) {
    // Quilted suit: padding stitched down in a diamond grid, puckered along the seams, worn and stained.
    vec2 w = uv + (vec2(fbm(uv, vec2(3.0), 3), fbm(uv + 0.4, vec2(3.0), 3)) - 0.5) * 0.03, d = vec2(w.x + w.y, w.x - w.y) * 4.0, f = abs(fract(d) - 0.5) * 2.0; float e = 1.0 - max(f.x, f.y), run = f.x > f.y ? d.y : d.x;
    float puff = (1.0 - pow(f.x, 4.0)) * (1.0 - pow(f.y, 4.0)), pucker = n2(vec2(run * 9.0, floor(f.x > f.y ? d.x + 0.5 : d.y + 0.5) * 3.0), vec2(36.0, 24.0)) * smoothstep(0.5, 0.05, e), g = fbm(uv, vec2(4.0), 5), stitch = smoothstep(0.09, 0.05, e) * step(0.42, fract(run * 6.0));
    float weave = n2(uv * vec2(110.0, 60.0), vec2(110.0, 60.0));
    return vec3(puff * 0.75 + pucker * 0.16 + g * 0.09, 0.12 + puff * 0.24 + g * 0.3 + weave * 0.08 + stitch * 0.3 - pucker * 0.06, 0.52 + g * 0.1);
  }
  if (uLayer == 25) {
    // Bellows: rubber ribs that run round a joint, eight to a repeat.
    float r = abs(sin(uv.y * 25.13274)), rib = 1.0 - pow(1.0 - r, 2.2), g = fbm(uv, vec2(6.0), 5);
    return vec3(rib * 0.6, 0.02 + rib * 0.34 + g * 0.14, 0.58 + g * 0.14 - rib * 0.14);
  }
  if (uLayer == 24) {
    // Armour weave: small hard pads set in a rubber web. A few are worn smooth.
    vec2 c = comb(uv, vec2(14.0, 16.0)); float pad = smoothstep(0.03, 0.2, c.x), g = fbm(uv, vec2(4.0), 5), web = n2(uv * 96.0, vec2(96.0));
    return vec3(pad * 0.42 + web * (1.0 - pad) * 0.03, 0.08 + pad * (0.3 + 0.12 * c.y) + g * 0.16, 0.62 - pad * (0.16 + 0.34 * step(0.8, c.y)) + g * 0.1);
  }
  if (uLayer == 23) {
    // Sawn wood: growth rings drawn out along the grain and bent round a few knots, fine fibres, and cracks where it has dried.
    vec3 k = cells(uv, vec2(4.0, 3.0)); float knot = step(0.76, k.z) * exp(-k.x * k.x * 22.0), bend = fbm(uv, vec2(3.0, 1.0), 4) * 4.5 + fbm(uv + 0.3, vec2(11.0, 2.0), 3) * 0.7 + knot * 1.6;
    float ring = fract(uv.x * 21.0 + bend), late = smoothstep(0.35, 0.9, ring) * smoothstep(1.0, 0.93, ring), fib = n2(uv * vec2(190.0, 5.0), vec2(190.0, 5.0)), tint = fbm(uv + 0.6, vec2(5.0, 1.0), 4);
    float dry = smoothstep(0.8, 0.9, n2(uv * vec2(34.0, 2.0) + 0.5, vec2(34.0, 2.0))) * smoothstep(0.45, 0.6, n2(uv * vec2(9.0, 4.0), vec2(9.0, 4.0)));
    float heart = step(0.76, k.z) * smoothstep(0.2, 0.08, k.x);
    return vec3(0.6 + fib * 0.16 - late * 0.16 - dry * 0.45, 0.42 + fib * 0.12 - late * 0.17 + (tint - 0.5) * 0.4 - dry * 0.26 - heart * 0.24, 0.55 + late * 0.12 - fib * 0.1);
  }
  if (uLayer == 20) {
    // Moss: cushions of three sizes crowding each other, dark where they meet, with a stipple of tips.
    vec2 w = uv + (vec2(fbm(uv, vec2(6.0), 3), fbm(uv + 0.4, vec2(6.0), 3)) - 0.5) * 0.1; float h = 0.0, k = 0.0;
    for (int i = 0; i < 3 + uZero; i++) {
      float per = i == 0 ? 7.0 : i == 1 ? 16.0 : 39.0, a = i == 0 ? 0.46 : i == 1 ? 0.34 : 0.2; vec3 c = cells(w + float(i) * 0.27, per);
      float d = sqrt(clamp(c.y * 2.1, 0.0, 1.0)); h += a * d * (0.65 + 0.35 * c.z); k += a * d;
    }
    float tip = n2(uv * 150.0, vec2(150.0)), g = fbm(uv + 0.2, vec2(3.0), 4);
    return vec3(h * 0.92 + tip * 0.05, 0.02 + h * 0.42 + k * 0.16 + tip * 0.16 + (g - 0.5) * 0.3, 0.55);
  }
  if (uLayer == 18) {
    // Cliff face from close by: chipped faces at two sizes, thin wandering cracks that come and go, and grit.
    vec2 w = uv + (vec2(fbm(uv, vec2(4.0), 5), fbm(uv + 0.4, vec2(4.0), 5)) - 0.5) * 0.16;
    float a = facet(w, vec2(4.0, 7.0)), b = facet(w + 0.31, vec2(11.0, 17.0)), grit = fbm(uv, vec2(30.0), 5), g = fbm(uv + 0.7, vec2(3.0), 5);
    float l1 = 1.0 - abs(fbm(w, vec2(2.0, 5.0), 4) * 2.0 - 1.0), l2 = 1.0 - abs(fbm(w + 0.5, vec2(5.0, 3.0), 4) * 2.0 - 1.0);
    // Cracks are drawn by their dark line: a deep groove this thin would only catch light like wire.
    float crack = max(smoothstep(0.93, 0.995, l1) * smoothstep(0.42, 0.6, g), smoothstep(0.94, 0.995, l2) * smoothstep(0.56, 0.4, g));
    return vec3(a * 0.6 + b * 0.26 + grit * 0.1 - crack * 0.03, 0.06 + a * 0.32 + b * 0.24 + grit * 0.3 + (g - 0.5) * 0.2 - crack * 0.24, 0.5 + grit * 0.2);
  }
  float g = fbm(uv, vec2(4.0), 7), s = scratches(uv), chip = smoothstep(0.66, 0.7, fbm(uv + 0.6, vec2(9.0), 6));
  return vec3(0.6 + g * 0.1 - s * 0.35 - chip * 0.4, 0.34 + g * 0.24 + s * 0.2 + chip * 0.14, 0.25 + g * 0.5 + chip * 0.2);
}
void main() {
  // Here, then one texel right, then one texel up: a loop, so the surface is written into the program once and not three times.
  vec3 c = vec3(0.0); vec2 near = vec2(0.0);
  for (int k = 0; k < 3 + uZero; k++) {
    vec3 s = surf(vUv + vec2(k == 1 ? uTexel : 0.0, k == 2 ? uTexel : 0.0));
    if (k == 0) c = s; else if (k == 1) near.x = s.x; else near.y = s.x;
  }
  vec2 grad = (near - c.x) / uTexel;
  gl_FragColor = vec4(clamp(grad / 48.0, -1.0, 1.0) * 0.5 + 0.5, clamp(c.yz, 0.0, 1.0));
}`;

/** Largest bump gradient the texture can store, in height units per texture repeat. */
export const BUMP_RANGE = 48;

/** The program that draws one surface. */
export function surfaceBakeMaterial(layer: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { LAYER: layer },
    uniforms: { uTexel: { value: 1 }, uZero: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BAKE_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

/** Kept between bakes, so a change of quality draws again with programs that are already built. */
let stage: { scene: THREE.Scene; cam: THREE.Camera; quads: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] } | null = null;

function bakeStage(): NonNullable<typeof stage> {
  if (stage) return stage;
  const scene = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2);
  const quads = Array.from({ length: SURF_COUNT }, (_, i) => {
    const quad = new THREE.Mesh(plane, surfaceBakeMaterial(i));
    quad.frustumCulled = false;
    scene.add(quad);
    return quad;
  });
  return (stage = { scene, cam: new THREE.Camera(), quads });
}

/**
 * Draw every surface into a texture array without holding the page up. The programs are built in the background where
 * the browser can do that, and after each surface the page is free until the graphics card has finished it, so the
 * count passed to onStep is work done and not work queued.
 */
export async function bakeSurfaces(r: THREE.WebGLRenderer, size: number, anisotropy: number, onStep?: (done: number, of: number) => void): Promise<THREE.WebGLArrayRenderTarget> {
  const rt = new THREE.WebGLArrayRenderTarget(size, size, SURF_COUNT, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(anisotropy, r.capabilities.getMaxAnisotropy()),
  });
  const { scene, cam, quads } = bakeStage();
  for (const q of quads) {
    q.visible = true;
    q.material.uniforms.uTexel.value = 1 / size;
  }
  // A program is built for the target it will draw into, so the target is set while the building is started.
  const start = r.getRenderTarget();
  r.setRenderTarget(rt, 0);
  const built = r.compileAsync(scene, cam);
  r.setRenderTarget(start);
  await built;
  for (let i = 0; i < SURF_COUNT; i++) {
    // The game may have drawn a frame since the last surface, so what it was drawing into is looked up each time.
    const before = r.getRenderTarget();
    quads.forEach((q, k) => (q.visible = k === i));
    // Mipmaps are built once, after the last layer.
    rt.texture.mipmapsAutoUpdate = i === SURF_COUNT - 1;
    r.setRenderTarget(rt, i);
    r.render(scene, cam);
    r.setRenderTarget(before);
    await gpuIdle(r);
    onStep?.(i + 1, SURF_COUNT);
  }
  return rt;
}
