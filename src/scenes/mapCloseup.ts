import * as THREE from 'three';
import { Rng } from '../core/rng';
import { BELT, PLANETS, PLANET_BY_ID, STAR, STAR_LOOK, type PlanetDef } from '../data/planets';
import { MAP_LOOK } from '../data/systemMap';
import { asteroid } from '../world/flora/rocks';
import { buildPlanetMesh } from '../world/planetMesh';
import { makeStar } from '../world/star';
import { surface } from '../world/surfaces';

/** Sunlight for the close-up: over the viewer's left shoulder. */
const CARD_SUN = new THREE.Vector3(...MAP_LOOK.cardSun);

function free(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose?.();
  });
}

/** The turning model on the survey card, drawn into the card's own canvas. */
export class MapCloseup {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  private mesh: THREE.Group | null = null;
  private id = '';
  /**
   * One ringed planet drawn once while the map loads, and kept: its shaders stay compiled, so nearing a planet never
   * stalls the game.
   */
  private warm: THREE.Group | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const sun = new THREE.DirectionalLight(0xffe0c0, 2.2);
    sun.position.set(-3, 2, 4);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35), sun);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      return;
    }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.cam.position.z = 40;
    this.warm = this.planet(PLANETS.find((p) => p.rings && p.air)!);
    this.renderer.render(new THREE.Scene().add(this.warm), this.cam);
  }
  private planet(p: PlanetDef): THREE.Group {
    return buildPlanetMesh(p, { renderer: this.renderer, as: 'card', sun: CARD_SUN });
  }
  /** Turn and draw the body with this id. */
  render(id: string | undefined, dt: number): void {
    if (!this.renderer || !id) return;
    if (this.id !== id) this.load(id);
    if (this.mesh) this.mesh.rotation.y += dt * 0.4;
    this.renderer.render(this.scene, this.cam);
  }
  private load(id: string): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      free(this.mesh);
    }
    this.id = id;
    const p = PLANET_BY_ID[id];
    this.mesh = p ? this.planet(p) : id === STAR.id ? makeStar(STAR_LOOK.cardRadius, STAR_LOOK.cardGain) : id === BELT.id ? this.rocks() : null;
    if (this.mesh) this.scene.add(this.mesh);
    const size = p ? p.size * (p.rings ? 2.4 : 1) : 2.2;
    this.cam.position.set(0, size * 0.5, size * 3.6);
    this.cam.lookAt(0, 0, 0);
  }
  private rocks(): THREE.Group {
    const g = new THREE.Group(), r = new Rng(5);
    for (let i = 0; i < 12; i++) {
      const rock = new THREE.Mesh(asteroid(i, 3), surface('rock', { color: 0x7a7068, scale: 0.4 }));
      rock.position.set(r.range(-2, 2), r.range(-1.5, 1.5), r.range(-1, 1));
      rock.scale.setScalar(r.range(0.4, 1.1));
      g.add(rock);
    }
    return g;
  }
  dispose(): void {
    free(this.scene);
    if (this.warm) free(this.warm);
    this.renderer?.dispose();
  }
}
