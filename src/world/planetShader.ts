import { NOISE_GLSL } from './skyShader';

/** Order matters: the shader branches on these numbers. */
export const PLANET_KIND = { garden: 0, canyons: 1, cracks: 2, craters: 3, clouds: 4, dust: 5, bands: 6, storm: 7, ice: 8, glossy: 9, basin: 10 } as const;

export const PLANET_VERT = `
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vC;
uniform vec3 uSun;
void main() {
  vP = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vC = modelMatrix[3].xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  // Direction to the sun in the planet's own space, for cloud shadows.
  vL = normalize(transpose(mat3(modelMatrix)) * (uSun - w.xyz));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Fine structure of a ring system at radius r (0 at the inner edge, 1 at the outer). */
const RING_GLSL = `
/** w: how much of t one pixel covers. Ringlets thinner than that fade to their average instead of flickering. */
float ringDensity(float t, float w) {
  float fine = mix(0.5, vnoise(vec3(t * 95.0, 1.0, 1.0)), smoothstep(0.008, 0.002, w)) * 0.5 + mix(0.5, vnoise(vec3(t * 31.0, 4.0, 1.0)), smoothstep(0.024, 0.008, w)) * 0.5, broad = vnoise(vec3(t * 7.0, 9.0, 2.0));
  float gap = 1.0 - 0.92 * smoothstep(0.03, 0.012, abs(t - 0.62)) - 0.6 * smoothstep(0.02, 0.008, abs(t - 0.86));
  return clamp((0.25 + fine * 0.75) * (0.35 + broad), 0.0, 1.0) * gap * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t);
}`;

export const PLANET_FRAG = `
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vC;
uniform vec3 uC0, uC1, uC2, uSun, uSunCol, uAir, uRingN; uniform vec2 uRing;
uniform float uSeed, uTime, uAirK, uRadius; uniform int uKind;
${NOISE_GLSL}
${RING_GLSL}
/** Size of one pixel on the unit sphere; detail finer than this is faded out. */
float FOOT = 0.0;
/** Craters: depth of bowls and height of rims from scattered points. */
float craters(vec3 p, float s) {
  vec3 q = p * s, i = floor(q), f = fract(q); float h = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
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
  float warp = (fbm3(q + vec3(uTime * 0.01, 0.0, 0.0), OCT) - 0.5) * swirl + (fbm3(p * 9.0 + uSeed, OCT) - 0.5) * swirl * 0.22;
  float y = p.y * n + warp, a = vnoise(vec3(y, 3.0, uSeed)), b = vnoise(vec3(y * 2.7, 8.0, uSeed)), fine = mix(0.5, fbm3(vec3(p.x * 3.0, y * 2.6, p.z * 3.0) + uSeed, OCT), smoothstep(0.03, 0.006, FOOT));
  h = fine * 0.03;
  vec3 c = mix(uC0, uC1, smoothstep(0.3, 0.72, a));
  c = mix(c, uC2, smoothstep(0.55, 0.85, b) * 0.65);
  return c * (0.8 + fine * 0.42) * (1.0 - 0.3 * smoothstep(0.7, 1.0, abs(p.y)));
}
void main() {
  FOOT = max(length(dFdx(vP)), length(dFdy(vP)));
  vec3 p = vP, N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun - vW);
  vec3 c = uC0, glow = vec3(0.0); float h = 0.0, gloss = 0.0, cloud = 0.0, shade = 1.0;
  float lat = abs(p.y);
  if (uKind == 0) {
    float land = fbm3(p * 1.75 + uSeed, OCT + 1) + (fbm3(p * 5.0 + uSeed, OCT) - 0.5) * 0.22, k = smoothstep(0.505, 0.52, land);
    float rough = fbm3(p * 9.0 + uSeed, OCT), dry = fbm3(p * 2.6 + uSeed + 9.0, 4);
    vec3 sea = mix(uC0 * vec3(0.12, 0.3, 0.42), uC0, smoothstep(0.38, 0.51, land));
    vec3 soil = mix(uC1 * vec3(0.24, 0.42, 0.22), uC1 * vec3(0.8, 0.62, 0.42), smoothstep(0.42, 0.66, dry + (rough - 0.5) * 0.3)) * (0.45 + rough * 0.95);
    soil = mix(soil, vec3(0.3, 0.24, 0.19) * (0.5 + rough), smoothstep(0.62, 0.74, land + (rough - 0.5) * 0.3) * 0.75);
    c = mix(sea, soil, k); h = k * (land - 0.5 + rough * 0.3) * 0.12; gloss = (1.0 - k) * 0.9;
    c = mix(c, uC2 * 0.95, smoothstep(0.84, 0.9, lat + (rough - 0.5) * 0.18));
    vec3 q = p * 2.3 + vec3(uTime * 0.004, 0.0, 0.0) + uSeed, w = vec3(fbm3(q * 1.3, 4), fbm3(q * 1.3 + 5.0, 4), fbm3(q * 1.3 + 11.0, 4));
    cloud = smoothstep(0.5, 0.74, fbm3(q + w * 1.5, OCT + 1));
    shade = 1.0 - 0.45 * smoothstep(0.5, 0.74, fbm3(q + vL * 0.05 + w * 1.5, 4));
  } else if (uKind == 1) {
    float a = fbm3(p * 2.1 + uSeed, OCT + 1), r = ridge(p * 2.6 + uSeed + a, OCT), beds = vnoise(vec3((a + r * 0.3) * 34.0, 1.0, 1.0));
    float cut = smoothstep(0.86, 0.97, r);
    c = mix(uC1, uC0, smoothstep(0.35, 0.62, a)) * (0.75 + beds * 0.45); c = mix(c, uC1 * 0.45, cut); h = a * 0.09 - cut * 0.035 + beds * 0.004;
    float frost = smoothstep(0.74, 0.86, lat + (fbm3(p * 6.0 + uSeed, OCT) - 0.5) * 0.34) + smoothstep(0.62, 0.7, fbm3(p * 3.4 + uSeed + 4.0, OCT)) * 0.55 * (1.0 - cut);
    c = mix(c, uC2 * 0.95, clamp(frost, 0.0, 1.0)); cloud = smoothstep(0.62, 0.86, fbm3(p * vec3(2.0, 5.0, 2.0) + uSeed + uTime * 0.004, OCT)) * 0.35;
  } else if (uKind == 2) {
    float a = fbm3(p * 2.4 + uSeed, OCT), r = ridge(p * 3.1 + uSeed + a, OCT + 1), sea = smoothstep(0.43, 0.36, a);
    c = mix(uC0, uC2, fbm3(p * 8.0, OCT)); h = a * 0.05;
    float heat = clamp(pow(r, 22.0) * 1.2 + sea * (0.4 + 0.9 * fbm3(p * 7.0 + uTime * 0.02, OCT)), 0.0, 1.4);
    glow = (uC1 * heat * 1.9 + vec3(1.0, 0.75, 0.3) * pow(heat, 5.0) * 0.35);
  } else if (uKind == 3 || uKind == 10) {
    float a = fbm3(p * 2.2 + uSeed, OCT), k = craters(p + uSeed, 3.0) * 0.32 + craters(p + uSeed, 7.0) * 0.14 + craters(p + uSeed, 15.0) * 0.06;
    h = k * 0.45 + a * 0.03; c = mix(uC1, uC0, smoothstep(0.35, 0.65, a)); c = mix(c, uC2, smoothstep(0.01, 0.06, k)) * (0.85 + 0.3 * fbm3(p * 14.0, OCT));
    if (uKind == 10) {
      float d = distance(p, normalize(vec3(0.6, 0.3, 0.7))) + (a - 0.5) * 0.08;
      h += -0.06 * smoothstep(0.5, 0.3, d) + 0.03 * smoothstep(0.62, 0.52, d) * smoothstep(0.42, 0.5, d) + 0.02 * smoothstep(0.1, 0.0, d); c *= 1.0 - 0.45 * smoothstep(0.52, 0.42, d);
    }
  } else if (uKind == 4) {
    vec3 q = vec3(p.x, p.y * 2.6, p.z) * 1.7 + uSeed; float w = fbm3(q + vec3(uTime * 0.006, 0.0, 0.0), OCT), a = fbm3(q + w * 2.2, OCT + 1);
    c = mix(uC1, uC0, smoothstep(0.3, 0.55, a)); c = mix(c, uC2, smoothstep(0.52, 0.75, a)); h = a * 0.035;
  } else if (uKind == 5) {
    float a = fbm3(p * 2.0 + uSeed, OCT), d = vnoise(vec3(p.x * 9.0 + a * 14.0, p.y * 60.0 + a * 40.0, p.z * 9.0));
    c = mix(uC1, uC0, smoothstep(0.35, 0.62, a)) * (0.88 + d * 0.2); h = a * 0.05 + d * 0.002;
    float w = fbm3(p * 2.5 + uSeed + vec3(uTime * 0.012, 0.0, 0.0), 4); cloud = smoothstep(0.52, 0.76, fbm3(p * vec3(2.2, 4.0, 2.2) + w * 2.4 + uSeed, OCT)) * 0.8;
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
  // Relief: tilt the normal along the height's slope on screen.
  h *= uRadius * (1.0 - cloud) * smoothstep(0.035, 0.006, FOOT);
  vec3 sx = dFdx(vW), sy = dFdy(vW), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2), n = abs(det) > 1e-12 ? normalize(abs(det) * N - g) : N;
  float d0 = dot(N, L), lit = pow(smoothstep(-0.1, 1.0, mix(dot(n, L), d0, 0.15)), 1.25) * smoothstep(-0.12, 0.1, d0) * shade;
  if (uRing.y > 0.0) {
    float t = -dot(vW - vC, uRingN) / dot(L, uRingN), r = (length(vW + L * t - vC) - uRing.x) / (uRing.y - uRing.x);
    if (t > 0.0 && r > 0.0 && r < 1.0) lit *= 1.0 - 0.75 * ringDensity(r, FOOT * 0.6);
  }
  c = mix(c, vec3(0.98, 0.98, 1.0) * mix(uC2, vec3(1.0), 0.6), cloud);
  vec3 sun = uSunCol * mix(vec3(1.0), vec3(1.25, 0.72, 0.5), exp(-d0 * d0 * 26.0) * min(uAirK, 1.0));
  vec3 col = c * (sun * lit * 1.25 + vec3(0.02, 0.026, 0.042));
  // Sunlight on water spreads wide and soft; ice keeps a tighter sheen.
  float shine = max(dot(n, normalize(L + V)), 0.0);
  col += sun * gloss * (1.0 - cloud) * lit * (gloss > 0.95 ? 1.1 * pow(shine, 26.0) : 0.1 * pow(shine, 9.0));
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  col = mix(col, uAir * uSunCol * 1.35 * smoothstep(-0.25, 0.6, d0), clamp(rim * uAirK * 0.85, 0.0, 0.9));
  gl_FragColor = vec4(col + glow, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Thin shell of air around the planet, brightest where it meets the edge on the day side. */
export const AIR_VERT = `
varying vec3 vN; varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
export const AIR_FRAG = `
varying vec3 vN; varying vec3 vW; uniform vec3 uSun, uAir, uSunCol; uniform float uAirK, uEdge;
void main() {
  vec3 V = normalize(cameraPosition - vW); float k = clamp(-dot(normalize(vN), V) / uEdge, 0.0, 1.0), d = dot(normalize(vN), normalize(uSun - vW));
  float a = pow(k, 3.2) * smoothstep(-0.35, 0.45, d) * uAirK;
  gl_FragColor = vec4(mix(uAir, vec3(1.0, 0.62, 0.38), exp(-d * d * 18.0) * 0.55) * uSunCol * a * 0.95, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const RING_VERT = `
varying vec2 vQ; varying vec3 vW; varying vec3 vC;
void main() { vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = modelMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const RING_FRAG = `
varying vec2 vQ; varying vec3 vW; varying vec3 vC; uniform vec2 uRing; uniform vec3 uColor, uSun, uSunCol; uniform float uRadius;
${NOISE_GLSL}
${RING_GLSL}
void main() {
  float t = (length(vQ) - uRing.x) / (uRing.y - uRing.x), a = ringDensity(t, fwidth(t));
  vec3 L = normalize(uSun - vW), c = vC - vW; float s = dot(c, L);
  float lit = s > 0.0 ? smoothstep(uRadius * 0.96, uRadius * 1.04, length(c - L * s)) : 1.0;
  vec3 col = uColor * mix(vec3(0.78, 0.7, 0.62), vec3(1.12), vnoise(vec3(t * 14.0, 2.0, 5.0))) * uSunCol * (0.05 + 1.05 * lit);
  gl_FragColor = vec4(col, a * 0.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
