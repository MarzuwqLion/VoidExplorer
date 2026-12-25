import * as THREE from 'three';

const VERT = `
attribute vec3 aA; attribute vec3 aB; attribute vec4 aCol; attribute vec3 aShape;
varying vec2 vQ; varying vec4 vCol; varying float vTail;
uniform float uPixel;
void main() {
  vec3 a = (viewMatrix * vec4(aA, 1.0)).xyz, b = (viewMatrix * vec4(aB, 1.0)).xyz;
  // Keep the part in front of the camera, so a beam that starts behind it does not fold over.
  if (a.z > -0.12 && b.z < -0.12) a = mix(a, b, (a.z + 0.12) / (a.z - b.z));
  else if (b.z > -0.12 && a.z < -0.12) b = mix(b, a, (b.z + 0.12) / (b.z - a.z));
  vec3 p = mix(a, b, position.x), side = normalize(cross(b - a, p) + vec3(1e-6));
  float want = mix(aShape.x, aShape.y, position.x), w = max(want, -p.z * uPixel);
  p += side * position.y * w;
  vQ = position.xy; vCol = vec4(aCol.rgb, aCol.a * sqrt(want / w)); vTail = aShape.z;
  gl_Position = a.z > -0.12 && b.z > -0.12 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(p, 1.0);
}`;
const FRAG = `
varying vec2 vQ; varying vec4 vCol; varying float vTail;
void main() {
  float d = vQ.y * vQ.y, core = exp(-d * 26.0), halo = exp(-d * 5.0) * (1.0 - d);
  float along = mix(1.0, vQ.x, vTail) * smoothstep(0.0, 0.03, vQ.x) * smoothstep(1.0, 0.97, vQ.x);
  gl_FragColor = vec4((mix(vCol.rgb, vec3(1.0), 0.45) * core * 1.7 + vCol.rgb * halo * 0.55) * along * vCol.a, 1.0);
}`;

/** Glowing lines with a hot core and a soft edge that always face the camera: tracers, lasers and marker lights. One draw call. */
export class Beams {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private at: Record<'aA' | 'aB' | 'aCol' | 'aShape', THREE.InstancedBufferAttribute>;
  private n = 0;
  private c = new THREE.Color();

  constructor(private max: number, minPixels = 1.1) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const make = (size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.at = { aA: make(3), aB: make(3), aCol: make(4), aShape: make(3) };
    for (const [k, a] of Object.entries(this.at)) this.geo.setAttribute(k, a);
    this.geo.instanceCount = 0;
    const uPixel = { value: 0.001 };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: { uPixel }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Never thinner than about a pixel, so distant beams do not break into dots.
    this.mesh.onBeforeRender = (r, _s, cam) => {
      const h = r.getRenderTarget()?.height ?? r.domElement.height;
      uPixel.value = (Math.tan(THREE.MathUtils.degToRad((cam as THREE.PerspectiveCamera).fov) / 2) * 2 * minPixels) / h;
    };
  }
  begin(): void {
    this.n = 0;
  }
  /** tail: 0 = even brightness, 1 = fades to nothing at the start. */
  add(a: THREE.Vector3, b: THREE.Vector3, color: number, alpha: number, width: number, widthEnd = width, tail = 0): void {
    if (this.n >= this.max) return;
    const i = this.n++, c = this.c.set(color);
    this.at.aA.setXYZ(i, a.x, a.y, a.z);
    this.at.aB.setXYZ(i, b.x, b.y, b.z);
    this.at.aCol.setXYZW(i, c.r, c.g, c.b, alpha);
    this.at.aShape.setXYZ(i, width, widthEnd, tail);
  }
  end(): void {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) for (const a of Object.values(this.at)) a.needsUpdate = true;
  }
}
