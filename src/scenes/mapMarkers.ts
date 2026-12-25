import * as THREE from 'three';
import { PLANETS, type PlanetDef } from '../data/planets';
import { MAP, MAP_LOOK } from '../data/systemMap';
import { h } from '../ui/screens';

/** Orbit that is brightest just behind its planet and fades round the circle. */
export class OrbitLine {
  readonly line: THREE.Line;
  private at = { value: 0 };
  private cos: number;
  constructor(p: PlanetDef) {
    const inc = p.inclination ?? 0, n = MAP_LOOK.orbitSteps, pos = new Float32Array((n + 1) * 3), ang = new Float32Array(n + 1);
    this.cos = Math.cos(inc);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.set([Math.cos(a) * p.orbit, Math.sin(a) * p.orbit * Math.sin(inc), Math.sin(a) * p.orbit * Math.cos(inc)], i * 3);
      ang[i] = a;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aAngle', new THREE.BufferAttribute(ang, 1));
    this.line = new THREE.Line(g, new THREE.ShaderMaterial({
      uniforms: { uAt: this.at, uColor: { value: new THREE.Color(p.landing.viable ? MAP_LOOK.orbitLanding : MAP_LOOK.orbit) } },
      vertexShader: 'attribute float aAngle; varying float vA; void main() { vA = aAngle; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; uniform float uAt; uniform vec3 uColor; void main() { float k = fract((uAt - vA) / 6.2831853); gl_FragColor = vec4(uColor * (0.16 + 1.25 * pow(1.0 - k, 3.0)), 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
  }
  follow(p: THREE.Vector3): void {
    this.at.value = Math.atan2(p.z / this.cos, p.x);
  }
}

/** Landing marker laid flat round a planet: a thin ring with four ticks. */
export function landingRing(size: number): THREE.Mesh {
  const L = MAP_LOOK.ring, s = new THREE.Shape().absarc(0, 0, size * L.outer, 0, Math.PI * 2, false), g: THREE.Shape[] = [s];
  s.holes.push(new THREE.Path().absarc(0, 0, size * L.inner, 0, Math.PI * 2, true));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, at = (r: number, d: number): THREE.Vector2 => new THREE.Vector2(Math.cos(a + d) * r * size, Math.sin(a + d) * r * size);
    g.push(new THREE.Shape([at(L.outer * 1.06, 0.09), at(L.outer * 1.06, -0.09), at(L.tick, 0)]));
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(g, 64), new THREE.MeshBasicMaterial({ color: MAP_LOOK.landing, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.name = 'marker';
  return m;
}

/** Planet names under their planets, and arrows round the ship toward missions still to do. */
export class MapMarkers {
  private labels = new Map<string, HTMLElement>();
  private arrows = new Map<string, HTMLElement>();
  private v = new THREE.Vector3();
  private e = new THREE.Vector3();
  constructor(layer: HTMLElement) {
    for (const p of PLANETS) {
      this.labels.set(p.id, h('div', 'map-label' + (p.landing.viable ? ' hab' : ''), p.name, layer));
      if (p.landing.viable) this.arrows.set(p.id, h('div', 'map-arrow', undefined, layer));
    }
  }
  /** open(p): its mission is still to be done. */
  update(cam: THREE.PerspectiveCamera, planets: Map<string, THREE.Group>, ship: { x: number; z: number }, zoom: number, flying: boolean, open: (p: PlanetDef) => boolean): void {
    const w = window.innerWidth, hh = window.innerHeight, taken: [number, number, number][] = [];
    const px = hh / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)), v = this.v;
    const far = (p: PlanetDef): number => Math.hypot(planets.get(p.id)!.position.x - ship.x, planets.get(p.id)!.position.z - ship.z);
    // Mission planets first, then the nearest: a name that would cover one already placed is left out.
    for (const p of [...PLANETS].sort((a, b) => Number(b.landing.viable) - Number(a.landing.viable) || far(a) - far(b))) {
      const m = planets.get(p.id)!, l = this.labels.get(p.id)!;
      const depth = this.e.copy(m.position).applyMatrix4(cam.matrixWorldInverse).z, rim = p.landing.viable && open(p) ? MAP_LOOK.ring.outer : p.rings ? p.rings.outer / p.size : 1;
      v.copy(m.position).project(cam);
      const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * hh + ((p.size * m.scale.x * Math.min(rim, MAP_LOOK.labelRim)) / Math.max(1, -depth)) * px + MAP_LOOK.labelGap;
      const half = l.textContent!.length * MAP_LOOK.labelChar;
      const show = flying && on && (far(p) < MAP.labelRange || zoom > MAP.zoomLabels) && !taken.some(([a, b, c]) => Math.abs(a - x) < c + half && Math.abs(b - y) < MAP_LOOK.labelLine);
      l.style.display = show ? 'block' : 'none';
      if (show) {
        taken.push([x, y, half]);
        l.style.left = x + 'px';
        l.style.top = y + 'px';
      }
      const a = this.arrows.get(p.id);
      if (a) this.point(a, flying && !on && open(p), w, hh);
    }
  }
  private point(a: HTMLElement, need: boolean, w: number, hh: number): void {
    a.style.display = need ? 'block' : 'none';
    if (!need) return;
    // On a ring round the ship, clear of the card and the text at the edges.
    const s = this.v.z > 1 ? -1 : 1, ang = Math.atan2(this.v.y * s * hh, this.v.x * s * w), r = Math.min(w, hh) * MAP_LOOK.arrowRing;
    a.style.left = w / 2 + Math.cos(ang) * r + 'px';
    a.style.top = hh / 2 - Math.sin(ang) * r + 'px';
    a.style.transform = 'translate(-50%,-50%) rotate(' + (90 - (ang * 180) / Math.PI) + 'deg)';
  }
  dispose(): void {
    for (const e of [...this.labels.values(), ...this.arrows.values()]) e.remove();
  }
}
