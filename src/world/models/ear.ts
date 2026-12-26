import * as THREE from 'three';
import type { Sculptor, Vec3 } from '../sculpt/sdf';

/** Middle of the ear on the right side of the head (m from the head joint). */
const AT: Vec3 = [0.0772, 0.105, 0.0105];

/** Ear: a tilted shell with a rolled rim, an inner fold, a bowl, a lobe and the flap in front. m is the side, size 1 = average. */
export function ear(s: Sculptor, m: number, size: number): void {
  const U = new THREE.Vector3(m * 0.12, Math.cos(0.2), Math.sin(0.2)).normalize(), V = new THREE.Vector3(m * Math.sin(0.42), -Math.sin(0.2) * Math.cos(0.42), Math.cos(0.2) * Math.cos(0.42));
  const W = U.clone().cross(V).normalize();
  V.crossVectors(W, U).normalize();
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(W, U, V)), rot: Vec3 = [e.x, e.y, e.z], mid = new THREE.Vector3(m * AT[0], AT[1], AT[2]);
  /** u up the ear, v toward its back edge, w outward (m). */
  const at = (u: number, v: number, w: number): Vec3 => mid.clone().addScaledVector(U, u * size).addScaledVector(V, v * size).addScaledVector(W, w * m).toArray() as unknown as Vec3;
  s.ell('head', at(0.002, 0.001, 0), [0.0042, 0.0285 * size, 0.0148 * size], { k: 0.005, rot });
  s.ell('head', at(-0.0235, -0.0045, 0.001), [0.0046, 0.0075 * size, 0.0068 * size], { k: 0.004, rot });
  const rim: [number, number, number][] = [[0.004, -0.0085, 0.0042], [0.016, -0.0125, 0.0048], [0.0265, -0.0065, 0.0046], [0.0305, 0.0035, 0.0044], [0.026, 0.0125, 0.0042], [0.012, 0.0165, 0.004], [-0.004, 0.0145, 0.0036], [-0.0165, 0.0075, 0.003]];
  s.tube('head', rim.map((p) => [at(...p), 0.0026]), { k: 0.0025 });
  const fold: [number, number, number][] = [[0.017, 0.0035, 0.0036], [0.005, 0.0082, 0.0046], [-0.0095, 0.005, 0.0042], [-0.0145, -0.004, 0.004]];
  s.tube('head', fold.map((p) => [at(...p), 0.0025]), { k: 0.0035 });
  s.ell('head', at(-0.0035, -0.0025, 0.0062), [0.0068, 0.0092 * size, 0.0072 * size], { k: 0.002, cut: true, rot });
  s.ell('head', at(-0.0045, -0.0125, 0.0028), [0.0034, 0.005, 0.0036], { k: 0.003, rot });
}
