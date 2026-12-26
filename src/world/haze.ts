import * as THREE from 'three';

/**
 * Distance fog with height falloff and a warm glow toward the sun, patched into every fogged material.
 * The values are plain objects on purpose: three clones vectors when it builds a material but keeps plain objects by
 * reference, so one write here reaches every material in the scene.
 */
export const haze = {
  sunDir: { value: { x: 0, y: 1, z: 0 } },
  sunColor: { value: { x: 0, y: 0, z: 0 } },
  /** Density per metre at the base height, falloff per metre up, base height. */
  height: { value: { x: 0, y: 0.1, z: 0 } },
};

export interface HazeDef {
  sun?: THREE.Vector3;
  color?: number;
  /** Sun glow strength. */
  glow?: number;
  density?: number;
  falloff?: number;
  base?: number;
}

export function setHaze(d: HazeDef | null): void {
  const s = (d?.sun ?? new THREE.Vector3(0, 1, 0)).clone().normalize();
  Object.assign(haze.sunDir.value, { x: s.x, y: s.y, z: s.z });
  const c = new THREE.Color(d?.color ?? 0).multiplyScalar(d?.glow ?? 0);
  Object.assign(haze.sunColor.value, { x: c.r, y: c.g, z: c.b });
  Object.assign(haze.height.value, { x: d?.density ?? 0, y: d?.falloff ?? 0.1, z: d?.base ?? 0 });
}

/** For light that is added to the picture. Haze dims it; taking on the haze's colour, as solid things do, would paint its whole shape. */
export function dimInHaze<T extends THREE.Material>(m: T): T {
  m.defines = { ...m.defines, HAZE_FADES: 1 };
  return m;
}

const UNIFORMS = { hazeSunDir: haze.sunDir, hazeSunColor: haze.sunColor, hazeHeight: haze.height } as unknown as Record<string, THREE.IUniform>;
let installed = false;

export function installHaze(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogView;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogView = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor;
 varying float vFogDepth;
 varying vec3 vFogView;
 uniform vec3 hazeSunDir;
 uniform vec3 hazeSunColor;
 uniform vec3 hazeHeight;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear;
  uniform float fogFar;
 #endif
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
 #else
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
 #endif
 vec3 hzW = ( vec4( vFogView, 0.0 ) * viewMatrix ).xyz;
 float hzLen = length( vFogView );
 float hzA = hazeHeight.y * hzW.y;
 float hzI = abs( hzA ) > 1e-3 ? ( 1.0 - exp( - hzA ) ) / hzA : 1.0;
 float hzT = hazeHeight.x * exp( - hazeHeight.y * max( cameraPosition.y - hazeHeight.z, 0.0 ) ) * hzI * hzLen;
 fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - clamp( hzT, 0.0, 20.0 ) );
 float hzS = pow( max( dot( hzW / max( hzLen, 1e-3 ), hazeSunDir ), 0.0 ), 6.0 );
 #ifdef HAZE_FADES
  gl_FragColor.rgb *= 1.0 - fogFactor;
 #else
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + hazeSunColor * hzS, fogFactor );
 #endif
#endif`;
  Object.assign(THREE.UniformsLib.fog, UNIFORMS);
  for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, THREE.IUniform> }[]) if (s.uniforms?.fogColor) Object.assign(s.uniforms, UNIFORMS);
}
