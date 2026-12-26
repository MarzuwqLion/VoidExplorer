const noise = (loop: string): string => `
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  ${loop} s += a * vnoise(p); n += a; a *= 0.5; p = p * 2.03 + vec3(17.1, 9.2, 5.7); }
  return s / n;
}`;
/** Shared noise for shaders that run every frame (values 0 to 1). */
export const NOISE_GLSL = noise('for (int i = 0; i < 8; i++) { if (i >= oct) break;');
/**
 * The same noise for shaders that paint a texture once and call it dozens of times. uZero is always 0: with it in the
 * bound the loop stays a loop, where Windows' shader compiler would copy its body out for every call and take many
 * seconds over the result (see surfaceBake).
 */
export const BAKE_NOISE_GLSL = 'uniform int uZero;' + noise('for (int i = 0; i < min(oct, 8) + uZero; i++) {');

/** Paints a sky without its clouds and aurora for one direction: air, high wisps, far ridges, moons and stars. Runs once, into a cube map. */
export const SKY_BAKE_FRAG = `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHorizon, uSunward, uSunDir, uSunColor, uLit;
uniform float uGlow, uStars, uWisps;
uniform vec3 uRidgeColor[3]; uniform vec3 uRidge[3];
uniform vec4 uBody[2]; uniform vec3 uBodyColor[2]; uniform vec3 uBodyBand[2]; uniform vec4 uBodyRing[2]; uniform float uBodyStrength[2];
${BAKE_NOISE_GLSL}
vec3 air(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uMid, uTop, smoothstep(0.08, 0.75, h));
  float side = max(dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz)), 0.0);
  vec3 hor = mix(uHorizon, uSunward, side * side * 0.85);
  c = mix(c, hor, exp(-h * 7.5));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * uGlow * (0.16 * pow(s, 6.0) + 0.35 * pow(s, 40.0) + 0.9 * pow(s, 320.0));
  return c;
}
vec4 body(vec3 d, int i) {
  vec3 p = normalize(uBody[i].xyz);
  float D = 1.0 / sin(uBody[i].w);
  vec3 o = -p * D;
  vec3 axis = normalize(vec3(0.35, 0.85, 0.28));
  float b = dot(o, d), disc = b * b - (D * D - 1.0);
  vec4 res = vec4(0.0);
  float tp = 1e9;
  float edge = clamp(disc * D * uBody[i].w * 0.06 + 0.5, 0.0, 1.0);
  if (disc > 0.0 && -b > 0.0) {
    tp = -b - sqrt(disc);
    vec3 n = normalize(o + d * tp);
    float lat = dot(n, axis);
    float bands = fbm3(vec3(lat * 7.0, lat * 2.0, 3.0 + float(i)) + 0.25 * fbm3(n * 5.0, 4), 5);
    vec3 col = mix(uBodyColor[i], uBodyBand[i], smoothstep(0.35, 0.7, bands));
    float l = max(dot(n, uSunDir) * 1.1 + 0.08, 0.0);
    res = vec4(col * l * 1.25, smoothstep(0.0, 0.012 * D, sqrt(disc) * D * 0.02) * (0.25 + 0.75 * smoothstep(0.0, 0.35, l)));
  }
  if (uBodyRing[i].w > 0.5) {
    float dn = dot(d, axis);
    float t = -dot(o, axis) / dn;
    if (t > 0.0 && t < tp) {
      float r = length(o + d * t);
      float m = smoothstep(1.35, 1.42, r) * (1.0 - smoothstep(2.2, 2.32, r)) * (0.45 + 0.55 * vnoise(vec3(r * 22.0, 0.0, 1.0))) * (1.0 - 0.8 * smoothstep(0.03, 0.0, abs(r - 1.86)));
      res = mix(res, vec4(uBodyRing[i].rgb * 0.85, 1.0), m * 0.8);
    }
  }
  return res;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = air(d);
  float up = max(d.y, 0.0);
  if (uStars > 0.0) {
    vec3 g = d * 190.0; vec3 id = floor(g); float k = h31(id);
    float dist = length(fract(g) - 0.5 - (vec3(h31(id + 3.1), h31(id + 7.7), h31(id + 1.3)) - 0.5) * 0.5);
    col += vec3(0.8, 0.88, 1.0) * step(0.985, k) * smoothstep(0.32, 0.0, dist) * (k - 0.985) * 160.0 * uStars * smoothstep(0.06, 0.5, up);
  }
  for (int i = 0; i < 2; i++) if (uBody[i].w > 0.0) {
    vec4 b = body(d, i);
    col = mix(col, b.rgb + col * 0.35, b.a * uBodyStrength[i] * smoothstep(0.02, 0.2, d.y));
  }
  if (d.y > 0.0) {
    // High wisps. They are far above the clouds that drift, and stay where they are.
    vec2 p = d.xz / (d.y + 0.16);
    float wisp = pow(fbm3(vec3(p.x * 0.6 + 9.0, 3.0, p.y * 3.4), 6), 2.6) * uWisps;
    col = mix(col, mix(uLit, col, 0.35) + uSunColor * pow(max(dot(d, uSunDir), 0.0), 10.0) * 0.3, clamp(wisp * smoothstep(0.03, 0.3, d.y), 0.0, 0.8));
  }
  vec2 az = normalize(d.xz + 1e-5);
  // Clouds are drawn live between this sky and its far ridges: alpha says where the sky is open to them.
  float open = 1.0;
  for (int i = 0; i < 3; i++) {
    float f = uRidge[i].y;
    vec3 q = vec3(az * f, float(i) * 7.3);
    float ridge = 1.0 - abs(fbm3(q * 1.6, 6) * 2.0 - 1.0);
    float top = uRidge[i].x * (0.25 + 0.75 * fbm3(q, 3) + 0.35 * (ridge - 0.6));
    float m = smoothstep(top, top - 0.0035, d.y);
    vec3 rc = uRidgeColor[i];
    float face = fbm3(vec3(az * f * 9.0, d.y * 26.0 + float(i)), 5);
    float side = dot(az, normalize(uSunDir.xz));
    rc *= 0.72 + 0.6 * face;
    rc += uSunColor * 0.05 * max(side, 0.0);
    float hz = clamp(uRidge[i].z + (1.0 - uRidge[i].z) * exp(-max(d.y, 0.0) / max(top, 0.01) * 2.2), 0.0, 1.0);
    vec3 hor = mix(uHorizon, uSunward, pow(max(side, 0.0), 2.0) * 0.85);
    col = mix(col, mix(rc, hor, hz), m);
    open *= 1.0 - m;
  }
  gl_FragColor = vec4(col, open);
}`;

/** Paints the aurora alone for one direction. The sky dome waves it and lets it shimmer every frame. Runs once, into a cube map. */
export const AURORA_BAKE_FRAG = `
varying vec3 vDir;
uniform vec3 uSunDir, uAurLow, uAurHigh;
uniform float uAurora;
${BAKE_NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  vec3 a = vec3(0.0);
  if (d.y > 0.03) {
    for (int i = 0; i < 40; i++) {
      float f = float(i) / 40.0;
      vec2 p = d.xz / (d.y + 0.12) * (0.55 + f * 0.5);
      float w = fbm3(vec3(p * 0.7, 2.0), 3) * 5.0;
      float line = 1.0 - abs(sin(p.x * 1.3 + w));
      a += mix(uAurLow, uAurHigh, f) * pow(line, 9.0) * (1.0 - f) * exp(-f * 2.0) * (0.5 + 0.5 * vnoise(vec3(p * 7.0, 1.0)));
    }
    a = a / 40.0 * 5.0 * uAurora * smoothstep(0.03, 0.3, d.y) * smoothstep(0.4, -0.4, dot(normalize(d.xz), normalize(uSunDir.xz)));
  }
  // Stored as its square root: eight bits then keep the faint edges of a curtain smooth.
  gl_FragColor = vec4(sqrt(a) + (h31(vec3(gl_FragCoord.xy, 3.0)) - 0.5) / 255.0, 1.0);
}`;

/** How far from a point of cloud the light looks for its neighbours (sky units), and how many it asks. */
export const CLOUD_RING = { reach: 0.16, count: 6 };

/**
 * Paints the cloud field for one direction, as numbers and not as colour: how much cloud there is, how much more than around it
 * (thick middles are bright), and which way it thickens (east, north). From these the sky dome lights the layer for any sun
 * direction, so it can turn the layer every frame. Runs once, into a cube map.
 */
export const CLOUD_BAKE_FRAG = `
varying vec3 vDir;
uniform float uScale, uStretch;
${BAKE_NOISE_GLSL}
float cloudAt(vec2 p) {
  vec3 q = vec3(p.x, 0.0, p.y * uStretch) * uScale;
  float warp = fbm3(q * 0.7 + 4.0, 4);
  return fbm3(q + warp * 1.4, 7);
}
void main() {
  vec3 d = normalize(vDir);
  vec2 p = d.xz / (max(d.y, 0.0) + 0.16);
  float n = cloudAt(p), mean = 0.0;
  vec2 lean = vec2(0.0);
  for (int i = 0; i < ${CLOUD_RING.count}; i++) {
    float a = float(i) * ${(Math.PI * 2 / CLOUD_RING.count).toFixed(5)};
    vec2 e = vec2(cos(a), sin(a));
    float v = cloudAt(p + e * ${CLOUD_RING.reach.toFixed(2)});
    mean += v / ${CLOUD_RING.count.toFixed(1)};
    lean += e * v * ${(2 / CLOUD_RING.count).toFixed(5)};
  }
  // A little noise, so that eight bits do not show as steps along a cloud's edge.
  float dither = (h31(vec3(gl_FragCoord.xy, 7.0)) - 0.5) / 255.0;
  gl_FragColor = vec4(n + dither, n - mean + 0.5 + dither, lean + 0.5 + dither);
}`;

/** Paints deep space for one direction: a dusty star band, coloured gas lit from the star's side, and faint far stars. */
export const SPACE_BAKE_FRAG = `
varying vec3 vDir;
uniform vec3 uDeep, uGasA, uGasB, uGasC, uBand, uKeyDir, uKeyColor; uniform float uGas, uSeed;
${BAKE_NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir), s = d + uSeed;
  vec3 col = uDeep;
  vec3 warp = vec3(fbm3(s * 1.6 + 1.7, 5), fbm3(s * 1.6 + 8.3, 5), fbm3(s * 1.6 + 4.4, 5)) - 0.5;
  float band = exp(-pow(dot(d, normalize(uBand)) * 2.6 + warp.x * 1.1, 2.0));
  float gas = fbm3(s * 2.1 + warp * 2.4, 8), gas2 = fbm3(s * 3.4 - warp * 3.0 + 11.0, 8), dust = fbm3(s * 4.6 + warp * 3.5 + 23.0, 8);
  float a = smoothstep(0.42, 0.78, gas) * (0.25 + band), b = smoothstep(0.46, 0.8, gas2) * (0.12 + band);
  float key = pow(max(dot(d, uKeyDir), 0.0), 3.0);
  col += uGas * (uGasA * a * 0.55 + uGasB * b * 0.6 + uGasC * pow(a * b, 1.4) * 2.2 + uGasC * key * 0.16 * (0.4 + gas));
  col += uGas * vec3(0.5, 0.55, 0.7) * band * 0.05 * (0.5 + gas);
  col *= 1.0 - 0.82 * smoothstep(0.5, 0.72, dust) * (0.35 + band * 0.65);
  for (int k = 0; k < 2; k++) {
    float f = k == 0 ? 210.0 : 120.0; vec3 g = d * f, id = floor(g); float r = h31(id + float(k) * 5.0);
    float dist = length(fract(g) - 0.5);
    float on = step(0.955 - band * 0.05, r);
    vec3 tint = mix(vec3(1.0, 0.8, 0.62), vec3(0.7, 0.82, 1.0), h31(id + 2.2));
    col += tint * on * smoothstep(0.42, 0.0, dist) * (0.05 + 0.4 * pow(h31(id + 9.0), 5.0));
  }
  col += uKeyColor * (0.05 * pow(max(dot(d, uKeyDir), 0.0), 8.0));
  gl_FragColor = vec4(col, 1.0);
}`;

/** Soft studio light for one direction: ceiling, walls and floor colours with bright strips. Used only for reflections. */
export const ROOM_BAKE_FRAG = `
varying vec3 vDir;
uniform vec3 uCeil, uWall, uFloor, uStrip, uKeyDir, uKeyColor; uniform float uStrips;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = d.y > 0.0 ? mix(uWall, uCeil, smoothstep(0.0, 0.7, d.y)) : mix(uWall, uFloor, smoothstep(0.0, 0.5, -d.y));
  vec2 p = d.xz / max(d.y, 0.05);
  float s = smoothstep(0.16, 0.1, abs(abs(p.x) - 0.8)) * step(0.25, d.y) * smoothstep(2.6, 1.8, abs(p.y));
  col += uStrip * uStrips * s;
  col += uKeyColor * (0.6 * pow(max(dot(d, uKeyDir), 0.0), 6.0) + 5.0 * pow(max(dot(d, uKeyDir), 0.0), 90.0));
  gl_FragColor = vec4(col, 1.0);
}`;
