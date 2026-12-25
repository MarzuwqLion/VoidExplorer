import * as THREE from 'three';
import type { ShipLight } from '../data/planets';

/** Lights a scene with the Sojourner in it: a key and a fill so the hull keeps its own colour, a rim from the star, and less nebula glow. */
export function lightShip(scene: THREE.Scene, star: THREE.Vector3, look: ShipLight): void {
  const rim = new THREE.DirectionalLight(look.rim.color, look.rim.power), key = new THREE.DirectionalLight(look.key.color, look.key.power), fill = new THREE.DirectionalLight(look.fill.color, look.fill.power);
  rim.position.copy(star).normalize();
  key.position.set(...look.key.from);
  fill.position.set(...look.fill.from);
  scene.add(rim, key, fill);
  scene.environmentIntensity = look.nebula;
}
