import * as THREE from 'three';
import type { LightLook, RoomLook, SkyBody, SkyLook, SpaceLook } from '../data/skies';
import { active } from '../core/quality';
import { AURORA_BAKE_FRAG, CLOUD_BAKE_FRAG, ROOM_BAKE_FRAG, SKY_BAKE_FRAG, SPACE_BAKE_FRAG } from './skyShader';
import { swayTime } from './sway';

const col = (c: number): THREE.Color => new THREE.Color(c);
const NO_BODY: SkyBody = { dir: [0, 1, 0], size: 0, color: 0, band: 0, ring: null, strength: 0 };
const DIR_VERT = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** Unit vector to the sun. */
export function sunDirection(s: SkyLook): THREE.Vector3 {
  return new THREE.Vector3(...s.sunDir).normalize();
}

function bakeMaterial(s: SkyLook): THREE.ShaderMaterial {
  const bodies = [0, 1].map((i) => s.bodies[i] ?? NO_BODY);
  const ridge = [0, 1, 2].map((i) => s.ridges[i] ?? { color: 0, height: -1, freq: 1, haze: 1 });
  const u = (value: unknown) => ({ value });
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: DIR_VERT,
    fragmentShader: SKY_BAKE_FRAG,
    uniforms: {
      uZero: u(0),
      uTop: u(col(s.top)), uMid: u(col(s.mid)), uHorizon: u(col(s.horizon)), uSunward: u(col(s.sunward)),
      uSunDir: u(sunDirection(s)), uSunColor: u(col(s.sunColor)), uGlow: u(s.glow),
      uStars: u(s.stars), uLit: u(col(s.clouds.lit)), uWisps: u(s.clouds.wisps),
      uRidgeColor: u(ridge.map((r) => col(r.color))), uRidge: u(ridge.map((r) => new THREE.Vector3(r.height, r.freq, r.haze))),
      uBody: u(bodies.map((b) => new THREE.Vector4(...new THREE.Vector3(...b.dir).normalize().toArray(), b.size))),
      uBodyColor: u(bodies.map((b) => col(b.color))), uBodyBand: u(bodies.map((b) => col(b.band))),
      uBodyRing: u(bodies.map((b) => new THREE.Vector4(...col(b.ring ?? 0).toArray(), b.ring === null ? 0 : 1))),
      uBodyStrength: u(bodies.map((b) => b.strength)),
    },
  });
}

/** Render a direction shader once into a cube map. `bytes`: 8-bit with mipmaps, for colours seen from afar. `keep`: leave the material for the next bake. */
export function bakeCube(r: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, size: number, o: { bytes?: boolean; keep?: boolean } = {}): THREE.WebGLCubeRenderTarget {
  const hdr = !o.bytes && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
  const rt = new THREE.WebGLCubeRenderTarget(size, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: !!o.bytes, minFilter: o.bytes ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, depthBuffer: false,
  });
  const scene = new THREE.Scene();
  const ball = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  scene.add(ball);
  const cam = new THREE.CubeCamera(0.1, 10, rt);
  cam.update(r, scene);
  ball.geometry.dispose();
  if (!o.keep) mat.dispose();
  return rt;
}

/** A cloud layer for a dome: its baked field and how it looks and moves. */
export interface DomeClouds {
  field: THREE.Texture;
  look: SkyLook['clouds'];
}
/** An aurora for a dome: its baked picture and how it moves. */
export interface DomeAurora {
  field: THREE.Texture;
  look: NonNullable<SkyLook['aurora']>;
}

/**
 * A dome that shows a baked cube map behind everything, with an optional live sun disc bright enough to bloom, an optional
 * aurora that sways and shimmers, and an optional layer of clouds that drifts and is lit as it goes.
 */
export function cubeDome(cube: THREE.Texture, sun?: { dir: THREE.Vector3; color: number; size: number }, clouds?: DomeClouds, aurora?: DomeAurora): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthWrite: false,
    defines: { ...(clouds && { CLOUDS: 1 }), ...(aurora && { AURORA: 1 }) },
    uniforms: {
      uCube: { value: cube },
      uCloud: { value: clouds?.field ?? null }, uLit: { value: col(clouds?.look.lit ?? 0) }, uShade: { value: col(clouds?.look.shade ?? 0) }, uTime: swayTime,
      uCloudLook: { value: new THREE.Vector2(clouds?.look.cover ?? 1, ((clouds?.look.drift ?? 0) * Math.PI) / 180) },
      uAur: { value: aurora?.field ?? null }, uAurLook: { value: new THREE.Vector3(aurora?.look.sway ?? 0, aurora?.look.pace ?? 0, aurora?.look.shimmer ?? 0) },
      uSunDir: { value: sun?.dir.clone().normalize() ?? new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: col(sun?.color ?? 0) },
      uSunCos: { value: sun ? Math.cos(sun.size) : 2 },
    },
    // One triangle over the whole picture. A box round the camera has corners behind it, and where its faces are cut there
    // the depth goes wrong: at some angles the sky was painted over the ground.
    vertexShader: 'varying vec3 vDir; void main() { vDir = transpose(mat3(viewMatrix)) * vec3((position.xy + projectionMatrix[2].xy) / vec2(projectionMatrix[0].x, projectionMatrix[1].y), -1.0); gl_Position = vec4(position.xy, 0.999999, 1.0); }',
    fragmentShader: `
uniform samplerCube uCube; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunCos;
uniform float uTime;
#ifdef CLOUDS
uniform samplerCube uCloud; uniform vec3 uLit; uniform vec3 uShade; uniform vec2 uCloudLook;
#endif
#ifdef AURORA
uniform samplerCube uAur; uniform vec3 uAurLook;
#endif
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec4 back = textureCube(uCube, d);
  vec3 c = back.rgb;
  float s = dot(d, uSunDir);
#ifdef AURORA
  if (d.y > 0.03) {
    // The curtains swing sideways in waves that run along them, and their rays brighten and fade.
    float along = d.z / (d.y + 0.12), t = uTime * uAurLook.y;
    float swing = (sin(along * 2.1 - t) + 0.6 * sin(along * 4.7 + t * 1.7)) * uAurLook.x;
    vec3 au = textureCube(uAur, normalize(d + vec3(swing * (d.y + 0.12), 0.0, 0.0))).rgb;
    c += au * au * (1.0 + uAurLook.z * sin(along * 9.0 + t * 3.1) * sin(along * 3.7 - t * 1.3)) * back.a;
  }
#endif
#ifdef CLOUDS
  if (d.y > 0.0) {
    // The cloud layer turns slowly about the zenith. Its light is worked out here, so its bright side stays toward the sun.
    float a = uTime * uCloudLook.y, ca = cos(a), sa = sin(a);
    vec4 k = textureCube(uCloud, vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca));
    vec2 sun = normalize(uSunDir.xz), toSun = vec2(sun.x * ca - sun.y * sa, sun.x * sa + sun.y * ca);
    float dens = smoothstep(uCloudLook.x, uCloudLook.x + 0.22, k.r);
    // Bright where there is more cloud here than a step toward the sun: thick middles and sunward edges.
    float light = clamp(0.55 + (k.g - 0.5 - dot(k.ba - 0.5, toSun)) * 5.0, 0.0, 1.0);
    float sp = max(s, 0.0);
    vec3 cc = mix(uShade, uLit, light) + uSunColor * pow(sp, 14.0) * (1.0 - dens * 0.6) * 0.9;
    c = mix(c, mix(cc, c, exp(-d.y * 5.0) * 0.75), dens * smoothstep(0.015, 0.13, d.y) * 0.94 * back.a);
  }
#endif
  c += uSunColor * 9.0 * smoothstep(uSunCos, uSunCos + (1.0 - uSunCos) * 0.35, s) * smoothstep(0.0, 0.03, d.y + 0.02);
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), mat);
  m.name = 'sky';
  m.frustumCulled = false;
  // Drawn after solid geometry so hidden sky costs nothing.
  m.renderOrder = 50;
  return m;
}

export interface SkyRig {
  dome: THREE.Mesh;
  sunDir: THREE.Vector3;
  /** Prefiltered sky light for materials, or null without a renderer. */
  env: THREE.Texture | null;
  dispose(): void;
}

/** Bake a planet's sky and the ambient light and reflections it gives off. */
export function buildSkyRig(r: THREE.WebGLRenderer | null, s: SkyLook, light: LightLook): SkyRig {
  const sunDir = sunDirection(s);
  if (!r) return { dome: new THREE.Mesh(), sunDir, env: null, dispose: () => undefined };
  const size = active.q.id === 'low' ? 512 : 1024;
  // Cloud is soft, and its field is asked for at seven points per texel: half the sky's size is enough, and keeps the bake short.
  const cube = bakeCube(r, bakeMaterial(s), size), field = bakeCube(r, dirMaterial(CLOUD_BAKE_FRAG, { uScale: s.clouds.scale, uStretch: s.clouds.stretch }), size / 2, { bytes: true });
  const clouds: DomeClouds = { field: field.texture, look: s.clouds };
  const glow = s.aurora && bakeCube(r, dirMaterial(AURORA_BAKE_FRAG, { uSunDir: sunDir, uAurLow: col(s.aurora.low), uAurHigh: col(s.aurora.high), uAurora: s.aurora.strength }), size / 2, { bytes: true });
  const aurora: DomeAurora | undefined = glow && s.aurora ? { field: glow.texture, look: s.aurora } : undefined;
  const dome = cubeDome(cube.texture, { dir: sunDir, color: s.sunColor, size: s.sunSize }, clouds, aurora);
  const env = environmentFrom(r, cubeDome(cube.texture, undefined, clouds, aurora), light.ground, light.sunColor);
  return { dome, sunDir, env: env.texture, dispose: () => (cube.dispose(), field.dispose(), glow?.dispose(), env.dispose()) };
}

/** Prefilter what a sky dome looks like from the ground, including light bounced off that ground. */
export function environmentFrom(r: THREE.WebGLRenderer, dome: THREE.Object3D, ground: number | null, bounce = 0xffffff): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  scene.add(dome);
  if (ground !== null) {
    const g = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col(ground).lerp(col(bounce), 0.12).multiplyScalar(0.55) }));
    g.position.y = -1.2;
    scene.add(g);
  }
  const p = new THREE.PMREMGenerator(r);
  const rt = p.fromScene(scene, 0, 0.1, 100, { size: active.q.envSize });
  p.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose();
  });
  return rt as unknown as THREE.WebGLRenderTarget;
}

/** A shader that colours directions, for baking. */
export function dirMaterial(frag: string, uniforms: Record<string, unknown>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: DIR_VERT,
    fragmentShader: frag,
    uniforms: Object.fromEntries(Object.entries({ ...uniforms, uZero: 0 }).map(([k, v]) => [k, { value: v }])),
  });
}

/** Bake a nebula backdrop and the light it gives off. The star itself is separate. */
export function buildSpaceRig(r: THREE.WebGLRenderer | null, s: SpaceLook, keyDir: THREE.Vector3): SkyRig {
  const dir = keyDir.clone().normalize();
  if (!r) return { dome: new THREE.Mesh(), sunDir: dir, env: null, dispose: () => undefined };
  const cube = bakeCube(
    r,
    dirMaterial(SPACE_BAKE_FRAG, { uDeep: col(s.deep), uGasA: col(s.gas[0]), uGasB: col(s.gas[1]), uGasC: col(s.gas[2]), uBand: new THREE.Vector3(...s.band), uKeyDir: dir, uKeyColor: col(s.key), uGas: s.strength, uSeed: s.seed }),
    active.q.id === 'low' ? 512 : 1024,
  );
  const env = buildRoomEnv(r, { ceiling: s.gas[1], wall: s.deep, floor: s.gas[0], strip: 0, strips: 0, key: s.key, dim: s.envDim }, dir)!;
  return { dome: cubeDome(cube.texture), sunDir: dir, env: env.texture, dispose: () => (cube.dispose(), env.dispose()) };
}

/** Reflections and ambient light for interiors and space, from a few soft areas of colour. */
export function buildRoomEnv(r: THREE.WebGLRenderer | null, l: RoomLook, keyDir: THREE.Vector3): THREE.WebGLRenderTarget | null {
  if (!r) return null;
  const k = l.dim ?? 1;
  const mat = dirMaterial(ROOM_BAKE_FRAG, { uCeil: col(l.ceiling).multiplyScalar(k), uWall: col(l.wall).multiplyScalar(k), uFloor: col(l.floor).multiplyScalar(k), uStrip: col(l.strip), uStrips: l.strips, uKeyDir: keyDir.clone().normalize(), uKeyColor: col(l.key) });
  return environmentFrom(r, new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), mat), null);
}
