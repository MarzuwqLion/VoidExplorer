import * as THREE from 'three';
import { LAMP_MAP as L } from '../data/lamps';
import { extendMaterial } from './extendMaterial';

/** The lamp map in use. One set of uniforms for every material, so a site is lit as soon as its map is baked. */
const black = new THREE.DataTexture(new Uint8Array(4), 1, 1);
black.needsUpdate = true;
const uniforms = {
  uLampMap: { value: black as THREE.Texture },
  /** Turns world x and z into a place on the map: offset and scale for each. */
  uLampArea: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLampColor: { value: new THREE.Color(L.color) },
  /** Where the faulty lamp hangs (x, z) and how bright it burns just now, 0 to 1. */
  uLampFaulty: { value: new THREE.Vector3(1e6, 1e6, 1) },
};
let on = false;

/** Whether materials made from now on can be lit by lamps. Costs a texture read each, so only where there is a map. */
export function useLamps(yes: boolean): void {
  on = yes;
  if (yes) return;
  if (uniforms.uLampMap.value !== black) uniforms.uLampMap.value.dispose();
  uniforms.uLampMap.value = black;
  uniforms.uLampArea.value.set(0, 0, 0, 0);
  uniforms.uLampFaulty.value.set(1e6, 1e6, 1);
}

/** For each square its stand-in lamp: strength, way to it (x, z) from the middle of the square, and height, the last three times the strength so that they blend in proportion. */
export interface LampField {
  data: Float32Array;
  w: number;
  h: number;
  x0: number;
  z0: number;
  cell: number;
}
export function showLamps(f: LampField): void {
  const half = new Uint16Array(f.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(f.data[i]);
  const t = new THREE.DataTexture(half, f.w, f.h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  uniforms.uLampMap.value = t;
  uniforms.uLampArea.value.set(-f.x0, -f.z0, 1 / (f.w * f.cell), 1 / (f.h * f.cell));
}
/** The faulty lamp of the site: where it hangs and how bright it burns, 0 to 1. */
export const flickerLamp = (x: number, z: number, k: number): void => void uniforms.uLampFaulty.value.set(x, z, k);

const PARS = `
uniform sampler2D uLampMap; uniform vec4 uLampArea; uniform vec3 uLampColor, uLampFaulty;
#include <common>`;
const n = (v: number): string => v.toFixed(4);
const LIGHT = `
#include <lights_fragment_end>
{
  vec3 lampP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz, lampN = inverseTransformDirection(normal, viewMatrix);
  vec2 lampUv = (lampP.xz + lampN.xz * ${n(L.off)} + uLampArea.xy) * uLampArea.zw;
  vec4 lampT = texture2D(uLampMap, lampUv);
  if (lampT.x > ${n(L.least)} && lampUv.x > 0.0 && lampUv.y > 0.0 && lampUv.x < 1.0 && lampUv.y < 1.0) {
    vec3 lampD = lampT.yzw / lampT.x, lampV = vec3(lampD.x + lampN.x * ${n(L.off)}, lampD.z - lampP.y, lampD.y + lampN.z * ${n(L.off)});
    float lampQ = dot(lampV, lampV) + 0.06, lampS = mix(uLampFaulty.z, 1.0, smoothstep(${n(L.faulty[0])}, ${n(L.faulty[1])}, distance(lampP.xz + lampV.xz, uLampFaulty.xy)));
    lampV /= sqrt(lampQ);
    float lampL = saturate((dot(lampN, lampV) + ${n(L.wrap)}) / ${n(1 + L.wrap)});
    vec3 lampC = uLampColor * lampS * min(lampT.x / lampQ, ${n(L.most)}) * smoothstep(${n(L.shade[0])}, ${n(L.shade[1])}, lampV.y) * lampL;
    reflectedLight.directDiffuse += lampC * BRDF_Lambert(diffuseColor.rgb * (1.0 - metalnessFactor));
    float lampA = max(roughnessFactor * roughnessFactor, 0.03), lampH = saturate(dot(lampN, normalize(lampV + (vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz))), lampG = lampH * lampH * (lampA * lampA - 1.0) + 1.0;
    reflectedLight.directSpecular += lampC * mix(vec3(0.04), diffuseColor.rgb, metalnessFactor) * min(lampA * lampA / (lampG * lampG * 4.0), 8.0) * ${n(L.shine / Math.PI)};
  }
}`;

/** Lets the lamps of the site light a material. Does nothing where there are none. */
export function litByLamps<T extends THREE.Material>(m: T): T {
  if (!on) return m;
  return extendMaterial(m, 'lamps', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', PARS).replace('#include <lights_fragment_end>', LIGHT);
  });
}
