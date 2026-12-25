import * as THREE from 'three';
import { SHIP_LOOK } from '../../data/planets';
import { spaceTime } from '../star';

const Q = Math.PI / 2;
/** Where an engine burns: nozzle position and radius. */
export type Burn = readonly [x: number, y: number, z: number, r: number];

/** Glowing nozzles with soft plumes along +z, or straight down. Brightness is the uPower uniform. */
export function plumes(burns: readonly Burn[], down = false): THREE.Mesh {
  const pos: number[] = [], info: number[] = [], idx: number[] = [];
  const push = (g: THREE.BufferGeometry, kind: number, len: number): void => {
    const b = pos.length / 3, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      info.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i), kind, len);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(b + g.index!.getX(i));
    g.dispose();
  };
  for (const [x, y, z, r] of burns) {
    const turn = down ? Q : 0;
    push(new THREE.CircleGeometry(r, 28).rotateX(turn).translate(x, y, z), 0, r);
    push(new THREE.CylinderGeometry(r * 0.12, r * 0.94, r * 9, 28, 6, true).rotateX(Q).translate(0, 0, r * 4.5).rotateX(turn).translate(x, y, z), 1, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: spaceTime, uPower: { value: 1 }, uHot: { value: new THREE.Color(SHIP_LOOK.burn) } },
    vertexShader: 'attribute vec4 aInfo; varying vec4 vI; void main() { vI = aInfo; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Kind 0 is the glowing throat, kind 1 the plume with standing shock rings along it.
    fragmentShader: `varying vec4 vI; uniform float uTime, uPower; uniform vec3 uHot;
void main() {
  float flick = 0.93 + 0.07 * sin(uTime * 41.0 + vI.w * 9.0); vec3 c;
  if (vI.z < 0.5) { float r = length(vI.xy - 0.5) * 2.0; c = mix(vec3(1.0), uHot, smoothstep(0.15, 0.95, r)) * (0.8 + 2.6 * exp(-r * r * 2.6)); }
  else { float t = vI.y, ring = 0.72 + 0.5 * pow(0.5 + 0.5 * cos(t * 34.0 - 1.2), 5.0) * (1.0 - t); c = mix(uHot, uHot * vec3(0.25, 0.5, 1.0), t) * pow(1.0 - t, 2.2) * ring * 1.5; }
  gl_FragColor = vec4(c * flick * uPower, 1.0);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  m.name = 'engines';
  return m;
}

/** Throttle a set of plumes from 0 (dark) up. */
export function setPlumes(m: THREE.Mesh, power: number): void {
  (m.material as THREE.ShaderMaterial).uniforms.uPower.value = power;
  m.visible = power > 0;
}
