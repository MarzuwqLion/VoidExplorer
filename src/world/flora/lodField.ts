import * as THREE from 'three';
import { LOD_STEP } from '../../data/flora';
import { active } from '../../core/quality';
import { farProxy } from '../farShade';

export interface LodItem {
  m: THREE.Matrix4;
  /** Bounding radius (m) around the item's middle, and how high that middle sits above its origin. */
  r: number;
  y: number;
  tint?: THREE.Color;
}

/** Many copies of one object, each drawn with the mesh that suits its distance, and only when it can be seen or throw a shadow into view. */
export class LodField {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[];
  private at = new THREE.Vector3(Infinity, 0, 0);
  private dir = new THREE.Vector3();
  private centres: THREE.Vector3[];

  /** geos run from the finest to the simplest; dist[i] is where geos[i] ends. Beyond view nothing is drawn. casts: whether they throw shadows. */
  constructor(
    geos: THREE.BufferGeometry[],
    material: THREE.Material,
    private items: LodItem[],
    private dist: readonly number[],
    private view: number,
    private casts = true,
  ) {
    this.meshes = geos.map((g, i) => {
      const m = new THREE.InstancedMesh(g, material, items.length);
      m.count = 0;
      m.castShadow = casts && (i === 0 || i < geos.length - 1);
      m.receiveShadow = true;
      // Items are culled one by one below.
      m.frustumCulled = false;
      if (items.some((it) => it.tint)) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3).fill(1), 3);
      // The far shadow map takes a stand-in instead: which copies a mesh holds changes as the player moves.
      m.userData.swapped = true;
      this.group.add(m);
      return m;
    });
    if (casts && active.q.farShadow && items.length) this.group.add(farProxy(geos[Math.max(0, geos.length - 2)], items.map((it) => it.m), material));
    this.centres = items.map((it) => new THREE.Vector3().setFromMatrixPosition(it.m).add(new THREE.Vector3(0, it.y, 0)));
  }

  update(cam: THREE.PerspectiveCamera): void {
    const pos = tmpPos.setFromMatrixPosition(cam.matrixWorld), dir = cam.getWorldDirection(tmpDir);
    if (pos.distanceToSquared(this.at) < LOD_STEP.move ** 2 && dir.dot(this.dir) > LOD_STEP.turn) return;
    this.at.copy(pos);
    this.dir.copy(dir);
    frustum.setFromProjectionMatrix(tmpM.multiplyMatrices(cam.projectionMatrix, tmpM2.copy(cam.matrixWorld).invert()));
    const n = this.meshes.map(() => 0), shadow = active.q.shadowRange;
    this.items.forEach((it, i) => {
      const c = this.centres[i], d = c.distanceTo(pos);
      if (d > this.view + it.r) return;
      sphere.center.copy(c);
      sphere.radius = it.r + LOD_STEP.pad;
      if ((!this.casts || d > shadow + it.r) && !frustum.intersectsSphere(sphere)) return;
      let l = 0;
      while (l < this.dist.length && d > this.dist[l]) l++;
      const m = this.meshes[Math.min(l, this.meshes.length - 1)], k = n[Math.min(l, this.meshes.length - 1)]++;
      m.setMatrixAt(k, it.m);
      if (it.tint) m.setColorAt(k, it.tint);
    });
    this.meshes.forEach((m, i) => {
      m.count = n[i];
      m.visible = n[i] > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }
}
const tmpPos = new THREE.Vector3(), tmpDir = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpM2 = new THREE.Matrix4(), sphere = new THREE.Sphere(), frustum = new THREE.Frustum();
