import * as THREE from 'three';
import { FAR_SHADE as F } from '../data/skies';

/**
 * Sun shadows beyond the reach of the shadow map that follows the player: a second map of the whole place, drawn once, of what
 * never moves. It rides on a second sun that gives no light, so the engine draws and hands out the map by itself, and it is
 * patched into the engine's own code for the sun's light, so no material needs to know about it. The value is a plain object
 * on purpose (see haze.ts): one write here reaches every material.
 */
export const farShade = {
  /** Whether it is on, where between the middle (0) and the edge (1) of the near map the far one starts and has taken over. */
  look: { value: { x: 0, y: F.reach[0], z: F.reach[1], w: 0 } },
};

const SHADOW =
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/** The first sun takes the far map where its own gives out; the second sun, which only carries that map, is passed over. */
const PATCHED = `#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		if ( farShadeLook.x > 0.5 ) {
			float farLit = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
			vec3 farAt = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			float farUse = smoothstep( farShadeLook.y, farShadeLook.z, max( abs( farAt.x - 0.5 ), abs( farAt.y - 0.5 ) ) * 2.0 );
			if ( farUse > 0.0 ) {
				DirectionalLightShadow farSun = directionalLightShadows[ 1 ];
				float farShadow = 1.0;
				#if defined( SHADOWMAP_TYPE_PCF )
				if ( farSun.shadowRadius < 0.01 ) {
					// One read, which the hardware blends from four texels: for small maps and slow machines.
					vec3 farTo = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
					farTo.z += farSun.shadowBias;
					if ( farTo.x >= 0.0 && farTo.x <= 1.0 && farTo.y >= 0.0 && farTo.y <= 1.0 && farTo.z <= 1.0 ) farShadow = mix( 1.0, texture( directionalShadowMap[ 1 ], farTo ), farSun.shadowIntensity );
				} else
				#endif
				farShadow = getShadow( directionalShadowMap[ 1 ], farSun.shadowMapSize, farSun.shadowIntensity, farSun.shadowBias, farSun.shadowRadius, vDirectionalShadowCoord[ 1 ] );
				farLit = mix( farLit, farShadow, farUse );
			}
			directLight.color *= ( directLight.visible && receiveShadow ) ? farLit : 1.0;
		} else {
			${SHADOW}
		}
		#elif ( UNROLLED_LOOP_INDEX == 1 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		if ( farShadeLook.x < 0.5 ) {
			${SHADOW}
		}
		#else
		${SHADOW}
		#endif`;
const SKIP = `#if ( UNROLLED_LOOP_INDEX == 1 ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		if ( farShadeLook.x < 0.5 )
		#endif
		${DIRECT}`;
const UNIFORMS = { farShadeLook: farShade.look } as unknown as Record<string, THREE.IUniform>;
let installed = false;

/** The engine's light code with the far map worked in. Throws if the engine's code is no longer what this was written for. */
export function patchLights(code: string): string {
  const at = code.indexOf(SHADOW), direct = code.indexOf(DIRECT, at);
  if (at < 0 || direct < 0 || code.indexOf(SHADOW, at + 1) >= 0) throw new Error('far shade: the engine light code has changed');
  return code.slice(0, at) + PATCHED + code.slice(at + SHADOW.length, direct) + SKIP + code.slice(direct + DIRECT.length);
}

export function installFarShade(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  C.lights_fragment_begin = patchLights(C.lights_fragment_begin);
  C.lights_pars_begin += '\nuniform vec4 farShadeLook;\n';
  Object.assign(THREE.UniformsLib.lights, UNIFORMS);
  for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, THREE.IUniform> }[]) if (s.uniforms?.directionalLights) Object.assign(s.uniforms, UNIFORMS);
}

/** Turn the far map on or off for everything the sun lights. */
export function setFarShade(on: boolean): void {
  farShade.look.value.x = on ? 1 : 0;
}

/**
 * Stands in for a field of many copies in the far map, where every copy must be, whatever mesh it is drawn with just now.
 * like: the field's own material. The stand-in shows the same faces to the sun as it does, so that leaves, which are single
 * sheets, throw as much shade far off as near to.
 */
export function farProxy(geo: THREE.BufferGeometry, matrices: readonly THREE.Matrix4[], like: THREE.Material): THREE.InstancedMesh {
  const key = `${like.side}:${like.shadowSide}`;
  let mat = proxyMaterials.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ side: like.side });
    mat.shadowSide = like.shadowSide;
    proxyMaterials.set(key, mat);
  }
  const m = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((mat, i) => m.setMatrixAt(i, mat));
  m.castShadow = true;
  m.frustumCulled = false;
  // Only the far map's camera looks at this layer: the picture and the near map never draw it.
  m.layers.set(F.layer);
  m.name = 'far-proxy';
  return m;
}
const proxyMaterials = new Map<string, THREE.MeshBasicMaterial>();

export interface FarBox {
  min: number;
  max: number;
  low: number;
  high: number;
}

/** The box that holds a place's ground and what stands on it: its square, from under its lowest point to over its highest. */
export function farBox(d: { min: number; max: number; height: (x: number, z: number) => number }): FarBox {
  let low = Infinity, high = -Infinity;
  for (let x = d.min; x <= d.max; x += F.probe)
    for (let z = d.min; z <= d.max; z += F.probe) {
      const h = d.height(x, z);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  return { min: d.min, max: d.max, low: low - F.under, high: high + F.tall };
}

/** The far map and the sun that carries it. Add `light` and its target to the scene, then `mark` what stands still. */
export class FarShadow {
  readonly light = new THREE.DirectionalLight(0x000000, 0);

  /** sun: the direction to the sun. box: the ground square and the heights between which anything throws or takes a shadow. */
  constructor(sun: THREE.Vector3, size: number, box: FarBox) {
    const l = this.light, s = l.shadow, c = s.camera, mid = new THREE.Vector3((box.min + box.max) / 2, (box.low + box.high) / 2, (box.min + box.max) / 2);
    l.castShadow = true;
    l.name = 'far-sun';
    s.mapSize.set(size, size);
    s.bias = F.bias;
    s.normalBias = F.normalBias;
    s.radius = size < F.plainBelow ? 0 : F.radius;
    s.intensity = F.strength;
    // Drawn once: nothing in it moves.
    s.autoUpdate = false;
    s.needsUpdate = true;
    c.layers.set(F.layer);
    l.target.position.copy(mid);
    l.position.copy(mid).addScaledVector(sun, F.distance);
    // Fit the map round the box as the sun sees it. The camera looks from the light to its target with the world's up as its own.
    const z = sun.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), v = new THREE.Vector3();
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const px of [box.min - F.pad, box.max + F.pad])
      for (const py of [box.low, box.high])
        for (const pz of [box.min - F.pad, box.max + F.pad]) {
          v.set(px, py, pz).sub(l.position);
          const p = new THREE.Vector3(v.dot(x), v.dot(y), -v.dot(z));
          lo.min(p);
          hi.max(p);
        }
    Object.assign(c, { left: lo.x, right: hi.x, bottom: lo.y, top: hi.y, near: Math.max(0.5, lo.z - F.pad), far: hi.z + F.pad });
    c.updateProjectionMatrix();
  }

  /**
   * Let what stands still throw shadows into the far map: every shadow caster under `root` that is not under one of `not`.
   * Fields that swap meshes by distance bring their own stand-ins and are passed over. Returns how many were taken.
   */
  mark(root: THREE.Object3D, not: readonly THREE.Object3D[]): number {
    let n = 0;
    const walk = (o: THREE.Object3D): void => {
      if (not.includes(o)) return;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.castShadow && !mesh.userData.swapped && mesh.layers.mask === 1) {
        mesh.layers.enable(F.layer);
        n++;
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
    this.light.shadow.needsUpdate = true;
    return n;
  }

  dispose(): void {
    setFarShade(false);
    this.light.dispose();
  }
}
