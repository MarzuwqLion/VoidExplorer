import * as THREE from 'three';
import type { CloudShadeLook } from '../data/skies';

/**
 * The shade of drifting clouds on everything the sun lights. It is patched into the engine's own code for the sun's light, so no
 * material needs to know about it. The values are plain objects on purpose (see haze.ts): one write here reaches every material.
 */
export const cloudShade = {
  /** Pattern size (1/m), share of the pattern that stays sunlit, softness of a shadow's edge, share of sunlight a cloud takes. */
  look: { value: { x: 0.01, y: 1, z: 0.2, w: 0 } },
  /** How far the pattern has drifted (m; x, z) and how far a shadow lies from its cloud for each metre of height (x, z). */
  drift: { value: { x: 0, y: 0, z: 0, w: 0 } },
};

let wind: [number, number] = [0, 0];

/** Set a planet's cloud shadows, or none. `sun` is the direction to the sun: shadows lean away from it on slopes and walls. */
export function setCloudShade(d: CloudShadeLook | null, sun?: THREE.Vector3): void {
  Object.assign(cloudShade.look.value, { x: 1 / (d?.size ?? 100), y: d?.clear ?? 1, z: d?.soft ?? 0.2, w: d?.strength ?? 0 });
  wind = d?.wind ?? [0, 0];
  const lean = sun && sun.y > 0.05 ? [sun.x / sun.y, sun.z / sun.y] : [0, 0];
  Object.assign(cloudShade.drift.value, { x: 0, y: 0, z: lean[0], w: lean[1] });
}

/** Move the shadows to where the wind has carried them after `t` seconds. */
export function driftCloudShade(t: number): void {
  cloudShade.drift.value.x = -wind[0] * t;
  cloudShade.drift.value.y = -wind[1] * t;
}

/** Share of sunlight (0 to 1) reaching a point, worked out as the shader does. For tests and for anything that must agree with the picture. */
export function cloudLightAt(x: number, y: number, z: number): number {
  const l = cloudShade.look.value, d = cloudShade.drift.value;
  if (l.w <= 0) return 1;
  const fr = (v: number): number => v - Math.floor(v);
  const hash = (px: number, py: number): number => {
    let a = fr(px * 0.1031), b = fr(py * 0.1031), c = fr(px * 0.1031);
    const k = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
    a += k; b += k; c += k;
    return fr((a + b) * c);
  };
  const noise = (px: number, py: number): number => {
    const ix = Math.floor(px), iy = Math.floor(py);
    let fx = px - ix, fy = py - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
    return mix(mix(hash(ix, iy), hash(ix + 1, iy), fx), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
  };
  const px = (x - d.z * y + d.x) * l.x, pz = (z - d.w * y + d.y) * l.x;
  const n = noise(px, pz) * 0.62 + noise(px * 2.3 + 17, pz * 2.3 + 17) * 0.38;
  const t = Math.min(1, Math.max(0, (n - l.y) / l.z));
  return 1 - l.w * t * t * (3 - 2 * t);
}

const PARS = `
uniform vec4 cloudLook;
uniform vec4 cloudDrift;
float cloudHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float cloudNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( cloudHash( i ), cloudHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( cloudHash( i + vec2( 0.0, 1.0 ) ), cloudHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
// Share of the sun's light that gets past the clouds to a point (given in view space).
float cloudLight( vec3 viewPos ) {
	if ( cloudLook.w <= 0.0 ) return 1.0;
	vec3 w = cameraPosition + ( vec4( viewPos, 0.0 ) * viewMatrix ).xyz;
	vec2 p = ( w.xz - cloudDrift.zw * w.y + cloudDrift.xy ) * cloudLook.x;
	float n = cloudNoise( p ) * 0.62 + cloudNoise( p * 2.3 + 17.0 ) * 0.38;
	return 1.0 - cloudLook.w * smoothstep( cloudLook.y, cloudLook.y + cloudLook.z, n );
}`;

const UNIFORMS = { cloudLook: cloudShade.look, cloudDrift: cloudShade.drift } as unknown as Record<string, THREE.IUniform>;
const DECLARE = '\tDirectionalLight directionalLight;', TAKE = 'getDirectionalLightInfo( directionalLight, directLight );';
let installed = false;

export function installCloudShade(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  if (!C.lights_fragment_begin.includes(DECLARE) || !C.lights_fragment_begin.includes(TAKE)) throw new Error('cloud shade: the engine light code has changed');
  C.lights_pars_begin += PARS;
  C.lights_fragment_begin = C.lights_fragment_begin
    .replace(DECLARE, `${DECLARE}\n\tfloat cloudLit = cloudLight( geometryPosition );`)
    .replace(TAKE, `${TAKE}\n\t\tdirectLight.color *= cloudLit;`);
  Object.assign(THREE.UniformsLib.lights, UNIFORMS);
  for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, THREE.IUniform> }[]) if (s.uniforms?.directionalLights) Object.assign(s.uniforms, UNIFORMS);
}
