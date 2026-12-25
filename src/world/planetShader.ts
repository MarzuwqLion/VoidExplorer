import { NOISE_GLSL } from './skyShader';

/** Order matters: the shader branches on these numbers. */
export const PLANET_KIND = { garden: 0, canyons: 1, cracks: 2, craters: 3, clouds: 4, dust: 5, bands: 6, storm: 7, ice: 8, glossy: 9, basin: 10 } as const;

export const PLANET_VERT = `
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vC; varying vec3 vX; varying vec3 vY; varying vec3 vZ;
uniform vec3 uSun;
void main() {
  vP = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vC = modelMatrix[3].xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  // The planet's own axes, to turn its slopes into the world.
  vX = normalize(modelMatrix[0].xyz); vY = normalize(modelMatrix[1].xyz); vZ = normalize(modelMatrix[2].xyz);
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
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vC; varying vec3 vX; varying vec3 vY; varying vec3 vZ;
uniform samplerCube uSkin, uRelief;
uniform vec3 uC1, uC2, uSun, uSunCol, uAir, uRingN, uNight; uniform vec2 uRing;
uniform float uTime, uAirK, uRadius, uVeil, uDrift; uniform int uKind;
${NOISE_GLSL}
${RING_GLSL}
vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
void main() {
  // Size of one pixel on the unit sphere. Close to, live noise adds what the maps are too coarse to hold.
  float FOOT = max(length(dFdx(vP)), length(dFdy(vP))), near = smoothstep(0.005, 0.0022, FOOT);
  vec3 p = normalize(vP), N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun - vW);
  vec4 skin = textureCube(uSkin, p), relief = textureCube(uRelief, p);
  vec3 c = skin.rgb * skin.rgb, glow = vec3(0.0), slope = relief.xyz * 2.0 - 1.0; float cloud = 0.0, shade = 1.0, puff = 1.0;
  float fine = near > 0.0 ? (fbm3(p * 90.0, 3) - 0.5) * near : 0.0;
  c *= 1.0 + fine * 0.5;
  if (uVeil > 0.0) {
    // The clouds turn a little faster than the ground, and drop their shadows on it.
    float a = uTime * uDrift; vec3 q = turn(p, a), l = turn(vL, a);
    float d = textureCube(uRelief, q).a, sunward = textureCube(uRelief, q + l * 0.022).a;
    d = clamp(d + fine * 0.22 * smoothstep(0.0, 0.2, d), 0.0, 1.0);
    cloud = smoothstep(0.0, 0.55, d) * uVeil;
    // Tops are bright, thin parts grey, and the side away from the sun falls into shade.
    puff = clamp(0.8 + d * 0.45 + fine * 0.3 + (d - sunward) * 1.1, 0.5, 1.3);
    shade = 1.0 - 0.6 * smoothstep(0.02, 0.5, sunward) * uVeil * (1.0 - cloud);
  } else if (uKind == ${PLANET_KIND.cracks}) {
    float heat = relief.a * 1.4 * (0.82 + 0.36 * vnoise(p * 6.0 + uTime * 0.12));
    glow = uC1 * heat * 1.9 + vec3(1.0, 0.75, 0.3) * pow(heat, 5.0) * 0.35;
  }
  // Clouds hide the slope of the ground.
  vec3 n = normalize(N - (mat3(vX, vY, vZ) * slope) * (1.0 - cloud));
  float d0 = dot(N, L), lit = pow(smoothstep(-0.1, 1.0, mix(dot(n, L), d0, 0.15)), 1.25) * smoothstep(-0.12, 0.1, d0) * shade, gloss = skin.a;
  if (uRing.y > 0.0) {
    float t = -dot(vW - vC, uRingN) / dot(L, uRingN), r = (length(vW + L * t - vC) - uRing.x) / (uRing.y - uRing.x);
    if (t > 0.0 && r > 0.0 && r < 1.0) lit *= 1.0 - 0.75 * ringDensity(r, FOOT * 0.6);
  }
  c = mix(c, vec3(0.98, 0.98, 1.0) * mix(uC2, vec3(1.0), 0.6) * mix(vec3(0.72, 0.82, 1.0), vec3(1.0), smoothstep(0.4, 1.0, puff)) * puff, cloud);
  vec3 sun = uSunCol * mix(vec3(1.0), vec3(1.25, 0.72, 0.5), exp(-d0 * d0 * 26.0) * min(uAirK, 1.0));
  vec3 col = c * (sun * lit * 1.25 + uNight * (1.0 + 1.6 * pow(1.0 - max(dot(N, V), 0.0), 2.0)));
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
  // Lit air adds light and unlit air is clear. Counted as solid, it would ring the night side in black over a page.
  gl_FragColor.a = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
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
  // The star is wide, so the shadow's edge softens the farther it falls behind the planet.
  float soft = 0.03 + 0.1 * clamp((s / uRadius - 1.0) * 0.8, 0.0, 1.0), lit = s > 0.0 ? smoothstep(uRadius * (1.0 - soft), uRadius * (1.0 + soft), length(c - L * s)) : 1.0;
  vec3 col = uColor * mix(vec3(0.78, 0.7, 0.62), vec3(1.12), vnoise(vec3(t * 14.0, 2.0, 5.0))) * uSunCol * (0.05 + 1.05 * lit);
  gl_FragColor = vec4(col, a * 0.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
