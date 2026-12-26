import * as THREE from 'three';

const VERT = /* glsl */ `
varying float vUp;
varying float vFace;
void main() {
  vUp = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uShine;
uniform float uTime;
uniform float uFade;
varying float vUp;
varying float vFace;
void main() {
  // Thickest along the middle, thinning upward, with slow bands rising through it.
  float a = uShine * pow(1.0 - vUp, uFade) * pow(vFace, 1.6) * (0.82 + 0.18 * sin(vUp * 16.0 - uTime * 2.2));
  gl_FragColor = vec4(uColor * a, a);
}`;

export type ShaftUniforms = { uColor: THREE.IUniform<THREE.Color>; uShine: THREE.IUniform<number>; uTime: THREE.IUniform<number>; uFade: THREE.IUniform<number> };

/** A shaft of light for an open tube: soft at its edges and thinning toward its head. fade: how soon it thins. */
export function shaftMaterial(color: number, fade: number, time = 0): THREE.ShaderMaterial & { uniforms: ShaftUniforms } {
  const uniforms: ShaftUniforms = { uColor: { value: new THREE.Color(color) }, uShine: { value: 0 }, uTime: { value: time }, uFade: { value: fade } };
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }) as THREE.ShaderMaterial & { uniforms: ShaftUniforms };
}

/** A pool of light lying on the ground: brightest in the middle, gone at its rim. Its brightness is uShine. */
export function poolMaterial(color: number): THREE.ShaderMaterial & { uniforms: { uColor: THREE.IUniform<THREE.Color>; uShine: THREE.IUniform<number> } } {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uShine: { value: 0 } };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uShine; varying vec2 vUv; void main() { float r = min(1.0, length(vUv - 0.5) * 2.0), a = uShine * pow(1.0 - r, 2.2); gl_FragColor = vec4(uColor * a, a); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }) as THREE.ShaderMaterial & { uniforms: { uColor: THREE.IUniform<THREE.Color>; uShine: THREE.IUniform<number> } };
}
