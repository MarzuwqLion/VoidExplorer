/** Shaders for the post pipeline. Every pass is a full-screen triangle that writes linear HDR, except the last. */
export const FULLSCREEN_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Turns NaN and infinite pixels black so one bad pixel cannot be blurred across the frame. */
const SAFE = `
vec3 safe(vec3 c) {
  return vec3(isnan(c.r) || isinf(c.r) ? 0.0 : max(c.r, 0.0), isnan(c.g) || isinf(c.g) ? 0.0 : max(c.g, 0.0), isnan(c.b) || isinf(c.b) ? 0.0 : max(c.b, 0.0));
}`;
const LINEAR_Z = `
uniform vec2 uClip;
float viewZ(float d) { return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }`;

/** Contact shadows from depth: how much nearby geometry rises above each surface point. */
export const aoFrag = (samples: number): string => `
uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uProj; uniform float uRadius; uniform float uFade;
varying vec2 vUv;
${LINEAR_Z}
// Place each depth at the centre of the pixel it was drawn for. Using the asked-for spot instead tilts flat ground seen at a
// low angle, which then shades itself in stripes.
vec3 viewPos(vec2 uv) {
  ivec2 size = textureSize(tDepth, 0), at = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
  float z = viewZ(texelFetch(tDepth, at, 0).x);
  return vec3(((vec2(at) + 0.5) / vec2(size) * 2.0 - 1.0) * uProj * z, -z);
}
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d > 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv);
  vec3 l = viewPos(vUv - vec2(uTexel.x, 0.0)), r = viewPos(vUv + vec2(uTexel.x, 0.0));
  vec3 b = viewPos(vUv - vec2(0.0, uTexel.y)), t = viewPos(vUv + vec2(0.0, uTexel.y));
  vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p;
  vec3 dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p;
  vec3 n = normalize(cross(dx, dy));
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec2 reach = min(vec2(uRadius / -p.z) / uProj * 0.5, vec2(0.12));
  float sum = 0.0;
  for (int i = 0; i < ${samples}; i++) {
    float k = (float(i) + 0.5) / float(${samples});
    float a = spin + float(i) * 2.3999632;
    vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * reach * sqrt(k)) - p;
    float vv = dot(v, v);
    float f = max(uRadius * uRadius - vv, 0.0) / (uRadius * uRadius);
    sum += f * max((dot(v, n) - 0.012 * -p.z * 0.1 - 0.008) / sqrt(vv + 1e-4), 0.0);
  }
  float ao = 1.0 - min(sum * 2.4 / float(${samples}), 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(uFade * 0.5, uFade, -p.z)), 0.0, 0.0, 1.0);
}`;

export const AO_BLUR_FRAG = `
uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uTexel;
varying vec2 vUv;
${LINEAR_Z}
void main() {
  float z = viewZ(texture2D(tDepth, vUv).x);
  float sum = 0.0, w = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uTexel;
    float k = 1.0 / (1e-3 + abs(viewZ(texture2D(tDepth, uv).x) - z) / z * 40.0 + 0.1);
    sum += texture2D(tMap, uv).r * k; w += k;
  }
  gl_FragColor = vec4(sum / w, 0.0, 0.0, 1.0);
}`;

/** First bloom step: keep what is brighter than the threshold, with a soft knee, and tame single hot pixels. */
export const BLOOM_PICK_FRAG = `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold;
varying vec2 vUv;
${SAFE}
vec3 pick(vec2 o) {
  vec3 c = safe(texture2D(tMap, vUv + o * uTexel).rgb);
  float l = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.5;
  float s = clamp(l - uThreshold + knee, 0.0, 2.0 * knee);
  s = s * s / (4.0 * knee + 1e-4);
  return c * max(s, l - uThreshold) / max(l, 1e-4) / (1.0 + l * 0.12);
}
void main() { gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0); }`;

export const DOWN_FRAG = `
uniform sampler2D tMap; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

export const UP_FRAG = `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uMix;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += (texture2D(tMap, vUv + uTexel * vec2(-2.0, 0.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(2.0, 0.0)).rgb);
  c += (texture2D(tMap, vUv + uTexel * vec2(0.0, -2.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(0.0, 2.0)).rgb);
  c += 2.0 * (texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb);
  c += 2.0 * (texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb);
  gl_FragColor = vec4(c / 12.0 * uMix, 1.0);
}`;

/** Light shafts: smear the open sky around the sun outward from it. */
export const SHAFT_FRAG = `
uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect;
varying vec2 vUv;
${SAFE}
void main() {
  vec2 stepUv = (uSun - vUv) / 28.0;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 uv = vUv + stepUv * jitter;
  vec3 sum = vec3(0.0);
  float w = 1.0;
  for (int i = 0; i < 24; i++) {
    float open = step(0.99999, texture2D(tDepth, uv).x);
    float near = 1.0 - smoothstep(0.0, 0.42, length((uv - uSun) * vec2(uAspect, 1.0)));
    sum += min(safe(texture2D(tMap, uv).rgb), vec3(4.0)) * open * near * near * w;
    w *= 0.95;
    uv += stepUv;
  }
  gl_FragColor = vec4(sum / 24.0, 1.0);
}`;

/** Background blur: a disc of samples sized by distance from the focus plane. Alpha carries the blur amount. Things well in front
 * of the focus blur too, and spill over what is behind their edges, as they do through a real lens. */
export const DOF_FRAG = `
uniform sampler2D tMap; uniform sampler2D tDepth; uniform float uFocus; uniform float uAmount; uniform float uAspect;
varying vec2 vUv;
${SAFE}
${LINEAR_Z}
float coc(vec2 uv) { float z = viewZ(texture2D(tDepth, uv).x); return clamp((z - uFocus) / z * 1.6 - 0.12, 0.0, 1.0) * uAmount; }
void main() {
  float c = coc(vUv);
  vec3 sum = safe(texture2D(tMap, vUv).rgb);
  float w = 1.0;
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  for (int i = 0; i < 20; i++) {
    float k = sqrt((float(i) + 0.5) / 20.0);
    float a = spin + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * k * c * 0.02;
    float s = smoothstep(0.0, 0.35, coc(uv)) + 0.02;
    sum += min(safe(texture2D(tMap, uv).rgb), vec3(6.0)) * s; w += s;
  }
  vec3 far = sum / w, front = vec3(0.0);
  float fw = 0.0;
  for (int i = 0; i < 16; i++) {
    float k = sqrt((float(i) + 0.5) / 16.0), a = spin + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * k * 0.016;
    float z = viewZ(texture2D(tDepth, uv).x), s = smoothstep(k - 0.25, k, clamp((uFocus - z) / z * 0.7 - 0.15, 0.0, 1.0) * uAmount);
    front += min(safe(texture2D(tMap, uv).rgb), vec3(6.0)) * s; fw += s;
  }
  float over = clamp(fw / 16.0 * 1.6, 0.0, 1.0);
  gl_FragColor = vec4(mix(far, front / max(fw, 0.001), over), max(c, over));
}`;

/** Last pass: contact shadows, blur, bloom and shafts over the scene, then grade, tone map and output. */
export const FINAL_FRAG = `
uniform sampler2D tMap; uniform sampler2D tAo; uniform sampler2D tBloom; uniform sampler2D tShaft; uniform sampler2D tDof;
uniform float uAo; uniform float uBloom; uniform vec3 uShaft; uniform float uDof;
uniform vec3 uLift; uniform vec3 uGain;
uniform float uSat; uniform float uContrast; uniform float uVignette; uniform float uGrain;
uniform float uRun; uniform float uHit; uniform float uTime; uniform vec2 uRes; uniform float uSharp;
varying vec2 vUv;
${SAFE}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 scene(vec2 uv) {
  vec3 c = safe(texture2D(tMap, uv).rgb);
  if (uAo > 0.001) {
    float a = mix(1.0, texture2D(tAo, uv).r, uAo);
    // Occluded light keeps a little of the surface colour, and bright light hides contact shadows.
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(vec3(a), vec3(1.0), clamp(l * 0.35, 0.0, 0.7));
  }
  return c;
}
// Bright light is squeezed under 1 while sharpening, so a lamp next to a dark wall does not ring.
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
/** Sharpens by contrast: soft detail most, hard edges least, so nothing gains a halo. Taps are one scene pixel apart. */
vec3 crisp(vec2 uv, vec3 mid) {
  vec2 t = 1.0 / uRes;
  vec3 m = squash(mid), a = squash(scene(uv - vec2(0.0, t.y))), b = squash(scene(uv - vec2(t.x, 0.0))), d = squash(scene(uv + vec2(t.x, 0.0))), e = squash(scene(uv + vec2(0.0, t.y)));
  vec3 lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
  vec3 w = -sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-4), 0.0, 1.0)) * uSharp;
  return unsquash(clamp((m + (a + b + d + e) * w) / (1.0 + 4.0 * w), 0.0, 0.999));
}
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c * vec2(uRes.x / uRes.y, 1.0)) / 0.9;
  vec3 col = scene(vUv);
  if (uSharp > 0.001) col = crisp(vUv, col);
  // Four taps between texels melt the pattern the half-size blur leaves.
  // The blur is half size with sampling noise that cancels out over 3 x 3 of its pixels.
  if (uDof > 0.001) { vec2 t = 2.0 / uRes; vec4 d = vec4(0.0); for (int i = 0; i < 9; i++) d += texture2D(tDof, vUv + vec2(float(i % 3 - 1), float(i / 3 - 1)) * t) / 9.0; col = mix(col, d.rgb, smoothstep(0.04, 0.3, d.a)); }
  if (uRun > 0.001) {
    float k = uRun * smoothstep(0.25, 0.8, r);
    vec3 acc = col;
    for (int i = 1; i < 8; i++) acc += scene(0.5 + c * (1.0 - float(i) / 7.0 * 0.045 * k));
    col = acc / 8.0;
  }
  if (uHit > 0.001) {
    vec2 off = c * uHit * 0.009 * smoothstep(0.12, 0.7, r);
    col.r = scene(vUv + off).r;
    col.b = scene(vUv - off).b;
  }
  col += safe(texture2D(tBloom, vUv).rgb) * uBloom + safe(texture2D(tShaft, vUv).rgb) * uShaft;
  col = max(col * uGain + uLift, 0.0);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSat), 0.0);
  col = 0.18 * pow(col / 0.18 + 1e-6, vec3(uContrast));
  col *= 1.0 - uVignette * smoothstep(0.3, 1.0, r);
  col += (hash(vUv * uRes + fract(uTime * 7.31) * 91.7) - 0.5) * uGrain * (0.3 + min(l, 1.0));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(vUv * uRes + 3.7) - 0.5) / 255.0;
}`;
