import { BAKE_NOISE_GLSL } from './skyShader';

/**
 * Paints one direction of a planet: its colour, height, gloss, and what floats over it (cloud thickness, or heat on a
 * molten world). Far too costly to run every frame, so it runs once per planet, into cube maps.
 *
 * KIND is set per program, so each kind of planet gets a small program of its own. One program for all kinds took
 * Windows' shader compiler about twenty seconds, and every loop's bound adds uZero for the same reason (see surfaceBake).
 */
const PAINT_GLSL = `
varying vec3 vDir;
uniform vec3 uC0, uC1, uC2; uniform vec2 uRing; uniform float uSeed;
const int uKind = KIND;
${BAKE_NOISE_GLSL}
/** Craters: depth of bowls and height of rims from scattered points. */
float craters(vec3 p, float s) {
  vec3 q = p * s, i = floor(q), f = fract(q); float h = 0.0;
  for (int x = -1; x <= 1 + uZero; x++) for (int y = -1; y <= 1 + uZero; y++) for (int z = -1; z <= 1 + uZero; z++) {
    vec3 c = vec3(float(x), float(y), float(z)), o = vec3(h31(i + c), h31(i + c + 19.7), h31(i + c + 41.3));
    float r = 0.18 + 0.32 * h31(i + c + 7.7), d = length(c + o - f) / r;
    if (d < 1.4) h += (smoothstep(0.0, 1.0, d) - 1.0) * step(d, 1.0) * r + 0.35 * r * smoothstep(1.4, 1.0, d) * smoothstep(0.75, 1.0, d);
  }
  return h;
}
float ridge(vec3 p, int o) { return 1.0 - abs(fbm3(p, o) * 2.0 - 1.0); }
/** Zonal bands with turbulent edges. */
vec3 bands(vec3 p, float n, float swirl, out float h) {
  vec3 q = vec3(p.x * 1.6, p.y * 5.0, p.z * 1.6) + uSeed;
  float warp = (fbm3(q, OCT) - 0.5) * swirl + (fbm3(p * 9.0 + uSeed, OCT) - 0.5) * swirl * 0.22;
  float y = p.y * n + warp, a = vnoise(vec3(y, 3.0, uSeed)), b = vnoise(vec3(y * 2.7, 8.0, uSeed)), fine = mix(0.5, fbm3(vec3(p.x * 3.0, y * 2.6, p.z * 3.0) + uSeed, OCT), 0.85);
  h = fine * 0.03;
  vec3 c = mix(uC0, uC1, smoothstep(0.3, 0.72, a));
  c = mix(c, uC2, smoothstep(0.55, 0.85, b) * 0.65);
  return c * (0.8 + fine * 0.42) * (1.0 - 0.3 * smoothstep(0.7, 1.0, abs(p.y)));
}
void paint(vec3 p, out vec3 c, out float h, out float gloss, out float air) {
  float lat = abs(p.y); c = uC0; h = 0.0; gloss = 0.0; air = 0.0;
  if (uKind == 0) {
    float rough = fbm3(p * 9.0 + uSeed, OCT), dry = fbm3(p * 2.6 + uSeed + 9.0, 3);
    float land = fbm3(p * 1.75 + uSeed, OCT + 1) + (fbm3(p * 5.0 + uSeed, OCT) - 0.5) * 0.22 + (fbm3(p * 21.0 + uSeed, 3) - 0.5) * 0.06, k = smoothstep(0.507, 0.513, land);
    // Dark deeps, a paler shelf, and bright shallows in a thin line along the coast.
    vec3 sea = mix(uC0 * vec3(0.05, 0.17, 0.3), uC0 * vec3(0.14, 0.5, 0.62), smoothstep(0.4, 0.5, land)); sea = mix(sea, uC0 * vec3(0.55, 1.1, 1.05), smoothstep(0.486, 0.508, land) * 0.8);
    float hills = ridge(p * 7.0 + uSeed, OCT);
    vec3 soil = mix(uC1 * vec3(0.2, 0.36, 0.19), uC1 * vec3(0.8, 0.62, 0.42), smoothstep(0.42, 0.66, dry + (rough - 0.5) * 0.3)) * (0.4 + rough * 0.8 + hills * 0.25);
    soil = mix(soil, vec3(0.3, 0.24, 0.19) * (0.5 + rough), smoothstep(0.62, 0.74, land + (rough - 0.5) * 0.3) * 0.75);
    c = mix(sea, soil, k); h = smoothstep(0.495, 0.57, land) * (land - 0.5 + (rough * 0.3 + hills * 0.06)) * 0.12; gloss = (1.0 - k) * 0.9;
    c = mix(c, uC2 * 0.95, smoothstep(0.84, 0.88, lat + (rough - 0.5) * 0.2));
    vec3 q = p * 2.3 + uSeed, w = vec3(fbm3(q * 1.3, 3), fbm3(q * 1.3 + 5.0, 3), fbm3(q * 1.3 + 11.0, 3)) * 1.5;
    float base = fbm3(q + w, OCT + 1), fray = fbm3(q * 6.0 + w * 3.0, 4) - 0.5, small = smoothstep(0.5, 0.78, fbm3(q * 30.0 + w * 5.0, 3) + fray * 0.35) * smoothstep(0.41, 0.52, base);
    // Small clouds gather around the big fronts.
    air = max((base + fray * 0.24 - 0.51) / 0.28, small * 0.34);
  } else if (uKind == 1) {
    float a = fbm3(p * 2.1 + uSeed, OCT + 1), r = ridge(p * 2.6 + uSeed + a, OCT), beds = vnoise(vec3((a + r * 0.3) * 34.0, 1.0, 1.0));
    float cut = smoothstep(0.86, 0.97, r);
    c = mix(uC1, uC0, smoothstep(0.35, 0.62, a)) * (0.75 + beds * 0.45); c = mix(c, uC1 * 0.45, cut); h = a * 0.09 - cut * 0.035 + beds * 0.004;
    float frost = smoothstep(0.74, 0.86, lat + (fbm3(p * 6.0 + uSeed, OCT) - 0.5) * 0.34) + smoothstep(0.62, 0.7, fbm3(p * 3.4 + uSeed + 4.0, OCT)) * 0.55 * (1.0 - cut);
    c = mix(c, uC2 * 0.95, clamp(frost, 0.0, 1.0)); air = (fbm3(p * vec3(2.0, 5.0, 2.0) + uSeed, OCT) - 0.62) / 0.48;
  } else if (uKind == 2) {
    float a = fbm3(p * 2.4 + uSeed, OCT), r = ridge(p * 3.1 + uSeed + a, OCT + 1), sea = smoothstep(0.43, 0.36, a);
    c = mix(uC0, uC2, fbm3(p * 8.0, OCT)); h = a * 0.05;
    float heat = clamp(pow(r, 22.0) * 1.2 + sea * (0.4 + 0.9 * fbm3(p * 7.0, OCT)), 0.0, 1.4);
    air = heat / 1.4;
  } else if (uKind == 3 || uKind == 10) {
    float a = fbm3(p * 2.2 + uSeed, OCT), k = craters(p + uSeed, 3.0) * 0.32 + craters(p + uSeed, 7.0) * 0.14 + craters(p + uSeed, 15.0) * 0.06;
    h = k * 0.45 + a * 0.03; c = mix(uC1, uC0, smoothstep(0.35, 0.65, a)); c = mix(c, uC2, smoothstep(0.01, 0.06, k)) * (0.85 + 0.3 * fbm3(p * 14.0, OCT));
    if (uKind == 10) {
      float d = distance(p, normalize(vec3(0.6, 0.3, 0.7))) + (a - 0.5) * 0.08;
      h += -0.06 * smoothstep(0.5, 0.3, d) + 0.03 * smoothstep(0.62, 0.52, d) * smoothstep(0.42, 0.5, d) + 0.02 * smoothstep(0.1, 0.0, d); c *= 1.0 - 0.45 * smoothstep(0.52, 0.42, d);
    }
  } else if (uKind == 4) {
    vec3 q = vec3(p.x, p.y * 2.6, p.z) * 1.7 + uSeed; float w = fbm3(q, OCT), a = fbm3(q + w * 2.2, OCT + 1);
    c = mix(uC1, uC0, smoothstep(0.3, 0.55, a)); c = mix(c, uC2, smoothstep(0.52, 0.75, a)); h = a * 0.035;
  } else if (uKind == 5) {
    float a = fbm3(p * 2.0 + uSeed, OCT), d = vnoise(vec3(p.x * 9.0 + a * 14.0, p.y * 60.0 + a * 40.0, p.z * 9.0));
    c = mix(uC1, uC0, smoothstep(0.35, 0.62, a)) * (0.88 + d * 0.2); h = a * 0.05 + d * 0.002;
    float w = fbm3(p * 2.5 + uSeed, 4); air = (fbm3(p * vec3(2.2, 4.0, 2.2) + w * 2.4 + uSeed, OCT) - 0.52) / 0.48;
  } else if (uKind == 6) c = bands(p, uRing.y > 0.0 ? 8.5 : 6.0, uRing.y > 0.0 ? 0.75 : 0.45, h);
  else if (uKind == 7) {
    // One vast storm winds the bands around itself.
    vec3 s = normalize(vec3(0.55, -0.25, 0.6)), e = normalize(cross(vec3(0.0, 1.0, 0.0), s)), u = cross(s, e);
    vec2 q = vec2(dot(p, e) * 0.8, dot(p, u) * 1.35); float d = length(q), a = 5.5 * exp(-d * d * 14.0) * step(0.0, dot(p, s));
    q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q; vec3 t = normalize(s * sqrt(max(1.0 - dot(q, q), 0.05)) + e * q.x / 0.8 + u * q.y / 1.35);
    c = bands(mix(p, t, step(0.0, dot(p, s)) * smoothstep(0.55, 0.3, d)), 7.0, 0.6, h);
    float eye = smoothstep(0.36, 0.2, d) * step(0.0, dot(p, s)), arms = fbm3(vec3(q * 9.0, uSeed), OCT);
    c = mix(c, uC2 * (0.62 + arms * 0.6), eye * 0.92); c = mix(c, uC1, smoothstep(0.06, 0.0, d) * eye * 0.7); h += eye * arms * 0.04;
  } else if (uKind == 8) {
    float a = fbm3(p * 2.2 + uSeed, OCT), l = pow(ridge(p * 2.2 + uSeed + a * 0.7, 4), 30.0) + pow(ridge(p * 5.0 + uSeed, 4), 34.0) * 0.7;
    c = mix(uC0, uC2, smoothstep(0.4, 0.65, a)); c = mix(c, uC1 * vec3(0.55, 0.62, 0.75), clamp(l, 0.0, 0.85)); h = a * 0.02 - l * 0.012; gloss = 0.35;
  } else {
    float a = fbm3(p * 3.0 + uSeed, OCT + 1); c = mix(uC0, uC1, a); c = mix(c, uC2, pow(ridge(p * 4.0 + uSeed, OCT), 14.0) * 0.5); h = a * 0.05; gloss = 1.0;
  }
  air = clamp(air, 0.0, 1.0);
}`;

/** Colour, stored as its square root so dark ground keeps its shades, and gloss. */
export const SKIN_BAKE = `${PAINT_GLSL}
void main() { vec3 c; float h, gloss, air; paint(normalize(vDir), c, h, gloss, air); gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), gloss); }`;

/** Height and what floats above, at full precision, for the slopes to be taken from. */
export const HEIGHT_BAKE = `${PAINT_GLSL}
void main() { vec3 c; float h, gloss, air; paint(normalize(vDir), c, h, gloss, air); gl_FragColor = vec4(h, air, 0.0, 1.0); }`;

/** Which way the ground climbs and how steeply, and what floats above it. */
export const RELIEF_BAKE = `
varying vec3 vDir; uniform samplerCube uHeight; uniform float uStep;
float at(vec3 d) { return textureCube(uHeight, d).r; }
void main() {
  vec3 p = normalize(vDir), e = normalize(cross(abs(p.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), p)), n = cross(p, e);
  vec3 g = (e * (at(p + e * uStep) - at(p - e * uStep)) + n * (at(p + n * uStep) - at(p - n * uStep))) / (2.0 * uStep);
  gl_FragColor = vec4(clamp(g, -1.0, 1.0) * 0.5 + 0.5, textureCube(uHeight, p).g);
}`;
