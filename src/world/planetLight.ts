import * as THREE from 'three';
import { SHAFT_SHADE } from '../data/ambience';
import { LIGHTS, SKIES } from '../data/skies';
import type { MissionPlanet } from '../data/names';
import { active } from '../core/quality';
import type { PostState } from '../core/pipeline';
import { cloudLightAt, driftCloudShade, setCloudShade } from './cloudShade';
import { FarShadow, farBox, setFarShade } from './farShade';
import { setFigureLight } from './figureLight';
import { setHaze } from './haze';
import { buildSkyRig, type SkyRig } from './sky';
import { swayTime } from './sway';

const SUN_DISTANCE = 80;

/** A planet's sky, ambient light, sun with shadows, fog and haze. */
export class PlanetLight {
  readonly sunDir: THREE.Vector3;
  private sky: SkyRig;
  private sun: THREE.DirectionalLight;
  private right: THREE.Vector3;
  private up: THREE.Vector3;
  private rays: number;
  /** Shadows beyond the reach of the map that follows the player, of what stands still. */
  readonly far: FarShadow | null;

  constructor(renderer: THREE.WebGLRenderer | null, planet: MissionPlanet, scene: THREE.Scene, private post: PostState, land?: { min: number; max: number; height: (x: number, z: number) => number }) {
    const L = LIGHTS[planet], q = active.q;
    this.sky = buildSkyRig(renderer, SKIES[planet], L);
    this.sunDir = this.sky.sunDir;
    scene.environment = this.sky.env;
    scene.environmentIntensity = L.env;
    scene.fog = new THREE.Fog(L.fog.color, L.fog.near, L.fog.far);
    setHaze({ sun: this.sunDir, color: L.sunColor, ...L.haze });
    setCloudShade(q.cloudShadows ? L.cloudShade : null, this.sunDir);
    setFigureLight(L.figure);
    Object.assign(post, { ao: L.ao, sun: this.sunDir, shafts: L.shafts });
    this.rays = L.shafts;
    this.sun = new THREE.DirectionalLight(L.sunColor, L.sun);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -q.shadowRange;
    c.right = c.top = q.shadowRange;
    c.near = 1;
    c.far = 200;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.right = new THREE.Vector3(0, 1, 0).cross(this.sunDir).normalize();
    this.up = this.sunDir.clone().cross(this.right);
    scene.add(this.sky.dome, new THREE.HemisphereLight(L.hemiSky, L.ground, L.hemi), this.sun, this.sun.target);
    // After the sun, so that the sun stays the first light and this one the second.
    this.far = land && q.farShadow ? new FarShadow(this.sunDir, q.farShadow, farBox(land)) : null;
    if (this.far) scene.add(this.far.light, this.far.light.target);
    setFarShade(!!this.far);
  }

  /** Keep the shadow area on the player, moving in whole shadow texels so its edges do not crawl, and let the cloud shadows drift. */
  follow(p: THREE.Vector3): void {
    driftCloudShade(swayTime.value);
    // The sun's rays through the air fade while a cloud is over the player.
    this.post.shafts = this.rays * (SHAFT_SHADE + (1 - SHAFT_SHADE) * cloudLightAt(p.x, p.y, p.z));
    const cell = (active.q.shadowRange * 2) / this.sun.shadow.mapSize.x, d = this.sunDir;
    const snap = (axis: THREE.Vector3): number => Math.round(p.dot(axis) / cell) * cell;
    const at = this.sun.target.position.set(0, 0, 0).addScaledVector(this.right, snap(this.right)).addScaledVector(this.up, snap(this.up)).addScaledVector(d, p.dot(d));
    this.sun.position.copy(at).addScaledVector(d, SUN_DISTANCE);
  }

  dispose(): void {
    this.far?.dispose();
    setFarShade(false);
    this.sky.dispose();
  }
}
