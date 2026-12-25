import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { cubeDome } from '../../src/world/sky';
import { JOINTS, STRATA } from '../../src/data/surfaces';

describe('sky', () => {
  it('is one triangle over the whole picture, at a fixed depth, so no part of it can come out in front of the ground', () => {
    const m = cubeDome(new THREE.CubeTexture()), p = m.geometry.attributes.position, mat = m.material as THREE.ShaderMaterial;
    expect(p.count).toBe(3);
    // Every corner of the picture lies inside the triangle.
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(p, i)), t = new THREE.Triangle(a, b, c);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) expect(t.containsPoint(new THREE.Vector3(x, y, 0))).toBe(true);
    expect(mat.vertexShader).toMatch(/gl_Position = vec4\(position\.xy, 0\.9+, 1\.0\)/);
    expect(mat.depthWrite).toBe(false);
    expect(m.frustumCulled).toBe(false);
  });
});

describe('cliff blocks', () => {
  it('cracks are thin beside the blocks they part, and some are left out', () => {
    expect(JOINTS.width).toBeLessThan(JOINTS.block[0] / 10);
    expect(JOINTS.block[1]).toBeGreaterThan(JOINTS.block[0]);
    expect(JOINTS.skip).toBeGreaterThan(0);
    expect(JOINTS.skip).toBeLessThan(1);
    expect(JOINTS.beds * STRATA.bed).toBeGreaterThan(JOINTS.block[0]);
  });
});
