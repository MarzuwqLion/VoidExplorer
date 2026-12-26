import * as THREE from 'three';
import { dissolve } from '../figureLight';
import { extendMaterial } from '../surfaces';
import { FELLED, THUDS } from '../../data/fall';
import { BEAST } from '../../data/figures';
import { sculptAlpha } from './beasts/alphaShape';
import { buildBeast, makeLeg, poseLeg } from './beasts/beast';
import { SPITTER_LEGS, SPITTER_RIG, sacGeometry, sculptSpitter, spitterBones } from './beasts/spitterShape';
import { LEG_IDS, sculptStalker, stalkerBones, stalkerPlan } from './beasts/stalkerShape';
import type { EnemyVisual, EnemyVisualState } from './enemyModels';
import { FelledLegs } from './beasts/felled';
import { Skid } from './skid';

const TAU = Math.PI * 2;
export const damp = (c: number, t: number, rate: number, dt: number): number => c + (t - c) * (1 - Math.exp(-rate * dt));
export const ease = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Fades a model out. Bodies dissolve; anything else goes see-through, and this remembers each material's own base opacity (e.g. a translucent sac). */
export function fader(root: THREE.Object3D): (o: number) => void {
  const base = new Map<THREE.Material, [number, boolean]>();
  root.traverse((ob) => {
    const mesh = ob as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (!base.has(m)) base.set(m, [m.opacity, m.transparent]);
  });
  return (o) => {
    for (const [m, [op, tr]] of base) {
      if (dissolve(m, o)) continue;
      const want = tr || o < 1;
      if (m.transparent !== want) {
        m.transparent = want;
        m.needsUpdate = true;
      }
      m.opacity = op * o;
    }
  };
}

const BASE_SWING = [0.42, 0, -0.42];
/** How far the front has given way t seconds after the last hit, and how far the body has gone over, both 0 to 1. */
function falling({ buckle: [a, b, c], over: [from, to] }: (typeof FELLED)['alpha'], t: number): [number, number] {
  return [ease((t - a) / (b - a)) * (1 - ease((t - b) / (c - b))), ease((t - from) / (to - from))];
}

/** Six-legged pack hunter: the stalker, or (alpha) a 3.5 m pack leader with crown, plated shoulders and weak flank patches. */
export function buildCreature(alpha: boolean): EnemyVisual {
  const plan = stalkerPlan(alpha), S = plan.s, H = plan.h;
  const beast = buildBeast(alpha ? 'alpha' : 'stalker', stalkerBones(plan), (b) => LEG_IDS.forEach((id) => poseLeg(makeLeg(b, id, id[1] === 'L' ? -1 : 1, plan.len, plan.splay, plan.bend), 0, 0)), (j) => (alpha ? sculptAlpha : sculptStalker)(j, plan), { y: H, r: 1.35 * S, scale: alpha ? BEAST.alphaHide : 1 });
  const { root, bones: b, pulse } = beast;
  const legs = LEG_IDS.map((id) => makeLeg(b, id, id[1] === 'L' ? -1 : 1, plan.len, plan.splay, plan.bend));
  // Tripod gait: neighbouring legs step in turn.
  const tri = LEG_IDS.map((id) => (+id[0] + (id[1] === 'R' ? 1 : 0)) % 2);
  const tip = new THREE.Object3D();
  tip.position.set(0, -0.01 * S, -0.3 * S);
  b.head.add(tip);
  const c = { y: 0, pitch: 0, roll: 0, z: 0, head: 0, jaw: 0, back: 0, tail: 0 }, seed = Math.random() * 10;
  const who = alpha ? 'alpha' : 'stalker', F = FELLED[who], high = F.high * S, slow = Math.sqrt(S);
  const skid = new Skid(root, THUDS[who], high), fallen = new FelledLegs(legs, who, plan.len, [plan.hipX, 0], seed);
  type K = keyof typeof c;
  let t = seed;
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    let ph = (s.dist / (0.9 * S)) * TAU;
    let amp = Math.min(1, s.speed / (2.5 * S)) * 0.42;
    const g = { y: Math.sin(t * 2) * 0.006, pitch: 0, roll: 0, z: 0, head: Math.sin(t * 1.3) * 0.06, jaw: 0.05, back: 0, tail: 0.12 };
    let paw = 0;
    let yaw = Math.sin(t * 0.7) * 0.12;
    switch (s.state) {
      case 'telegraph':
        if (alpha) Object.assign(g, { pitch: 0.28, head: 0.55, jaw: 1, y: 0.03, tail: 0.5 });
        else Object.assign(g, { y: -0.16, pitch: -0.08, head: 0.18, jaw: 0.85, tail: 0.6 });
        if (alpha) paw = Math.max(0, Math.sin(s.stateT * 9));
        yaw = 0;
        break;
      case 'attack':
        if (alpha) {
          amp = 0.62;
          if (s.speed < 1) ph += s.stateT * 14;
          Object.assign(g, { pitch: -0.12, head: -0.05, jaw: 0.6, y: -0.04 });
        } else Object.assign(g, { z: -0.22, pitch: 0.06, back: 0.6, jaw: 1, head: 0.15, y: 0.03 });
        yaw = 0;
        break;
      case 'recover':
        Object.assign(g, { head: -0.45, y: -0.06, jaw: 0.2 });
        amp *= 0.6;
        break;
      case 'stagger':
        Object.assign(g, { roll: 0.35 + Math.sin(t * 9) * 0.08, head: -0.2, y: -0.05 });
        break;
      case 'stunned':
        Object.assign(g, { head: -0.6 + Math.sin(t * 1.7) * 0.08, roll: Math.sin(t * 2.2) * 0.16, y: -0.08, jaw: 0.3 });
        yaw = Math.sin(t * 1.4) * 0.3;
        break;
      default:
        break;
    }
    for (const k of Object.keys(c) as K[]) c[k] = damp(c[k], g[k], 10, dt);
    // The front legs give way first, then it goes over onto its side while it skids on.
    const dead = s.state === 'dead', td = s.deadT / slow, [front, d] = dead ? falling(F, td) : [0, 0], fl = s.flinch, live = 1 - d, run = amp / 0.42;
    if (dead) skid.go(dt, s);
    else skid.watch(dt);
    const bob = Math.abs(Math.sin(ph * 2)) * 0.014 * run * live, y = c.y * S * live;
    b.body.position.set(0, H + y + bob * S + (high - H) * Math.max(d, front * 0.55), (c.z * live + fl * 0.08) * S).add(skid.off);
    b.body.rotation.set((c.pitch + Math.sin(ph * 2) * 0.03 * run) * live + fl * 0.18 - front * F.dip, (Math.sin(t * 37) * fl * 0.1 + Math.sin(ph) * 0.05 * run) * live, c.roll * live + d * F.roll * skid.side);
    b.rear.rotation.set(-c.pitch * 0.5 * live, -Math.sin(ph) * 0.09 * run + Math.sin(t * 0.9) * 0.03 * live, 0);
    b.neck.rotation.set(c.head * live - fl * 0.3 - d * 0.2, yaw * live + d * F.droop[0] * skid.side, 0);
    b.head.rotation.set(-c.pitch * 0.4 * live, yaw * 0.5 * live, 0);
    // The tail trails behind the stride and lashes before an attack.
    [b.tail1, b.tail2, b.tail3].forEach((o, i) => o.rotation.set(c.tail * 0.5 * live + 0.06 - d * 0.1, (Math.sin(ph - 0.7 * (i + 1)) * 0.2 * run + Math.sin(t * (2 + c.tail * 7) - i * 0.8) * (0.1 + c.tail * 0.22)) * live - d * F.droop[1] * skid.side, 0));
    const jaw = c.jaw * live + d * 0.35;
    b.upper.rotation.x = jaw * 0.32;
    b.jawL.rotation.set(-jaw * 0.5, jaw * 0.42, 0);
    b.jawR.rotation.set(-jaw * 0.5, -jaw * 0.42, 0);
    const crouchLift = -y / legs[0].drop;
    if (dead) fallen.update(dt, td, b.body.position.y - skid.off.y, b.body.rotation.z);
    else legs.forEach((l, i) => {
      const off = tri[i] * Math.PI;
      let sw = BASE_SWING[Math.floor(i / 2)] + Math.sin(ph + off) * amp - c.back;
      let lift = Math.max(0, Math.cos(ph + off)) * amp * 2.2 + crouchLift - c.back * 0.8;
      if (i === 0 && paw > 0) {
        sw += 0.5 * paw;
        lift += 1.6 * paw;
      }
      poseLeg(l, sw, lift);
    });
    pulse.set((0.55 + s.glow * 2.2 + Math.sin(t * 1.9) * 0.12) * (1 - d * 0.8), (0.5 + s.weakOpen * 1.7 + (s.state === 'stunned' ? 1.6 + 0.6 * Math.sin(t * 6) : 0)) * (1 - d * 0.8));
  }
  return { root, update, setOpacity: fader(root), setFar: beast.setFar, muzzle: (out) => tip.getWorldPosition(out), landed: () => skid.landed };
}

/** Squat four-legged artillery beast with shingled bone plates and a glowing throat sac. */
export function buildSpitter(): EnemyVisual {
  const R = SPITTER_RIG, H = R.h, side = (id: string): number => (id[1] === 'L' ? -1 : 1);
  const beast = buildBeast('spitter', spitterBones(), (b) => SPITTER_LEGS.forEach((id) => poseLeg(makeLeg(b, id, side(id), R.len, R.splay, R.bend), 0, 0)), sculptSpitter, { y: 0.8, r: 1.4 });
  const { root, bones: b, pulse } = beast;
  const legs = SPITTER_LEGS.map((id) => makeLeg(b, id, side(id), R.len, R.splay, R.bend));
  // The skin glows from within: brightest where you look straight through the bladder.
  const sacM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.16, emissive: 0xff9a20, emissiveIntensity: 0.4, transparent: true, opacity: 0.92 });
  extendMaterial(sacM, 'sac', (s) => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb * (0.35 + 1.1 * pow(saturate(dot(normal, normalize(vViewPosition))), 2.0));')));
  const sac = new THREE.Mesh(sacGeometry(), sacM);
  sac.name = 'sac';
  sac.position.set(0, -0.2, -0.13);
  b.neck.add(sac);
  const mouth = new THREE.Object3D();
  mouth.position.set(0, 0, -0.46);
  b.neck.add(mouth);
  const c = { y: 0, pitch: 0, roll: 0, neck: 0, nz: 0, jaw: 0 }, F = FELLED.spitter;
  type K = keyof typeof c;
  let t = Math.random() * 10;
  const skid = new Skid(root, THUDS.spitter, F.high), fallen = new FelledLegs(legs, 'spitter', R.len, [0.36, -0.05], t);
  function update(dt: number, s: EnemyVisualState): void {
    t += dt;
    const ph = (s.dist / 1.1) * TAU;
    const amp = Math.min(1, s.speed / 1.5) * 0.3;
    const w = amp / 0.3;
    const g = { y: Math.sin(t * 1.6) * 0.008, pitch: 0, roll: 0, neck: Math.sin(t * 0.9) * 0.04, nz: 0, jaw: 0.1 + Math.max(0, Math.sin(t * 0.6)) * 0.12 };
    let jerk = 0;
    if (s.state === 'telegraph') Object.assign(g, { neck: 0.12, pitch: 0.05, jaw: 0.4, nz: 0.06 });
    else if (s.state === 'attack') jerk = s.stateT < 0.12 ? s.stateT / 0.12 : Math.max(0, 1 - (s.stateT - 0.12) / 0.5);
    else if (s.state === 'recover') Object.assign(g, { neck: -0.3, y: -0.04 });
    else if (s.state === 'stagger') Object.assign(g, { roll: 0.2 + Math.sin(t * 7) * 0.06, neck: -0.15 });
    else if (s.state === 'stunned') Object.assign(g, { neck: -0.4, roll: Math.sin(t * 2) * 0.12, y: -0.05 });
    for (const k of Object.keys(c) as K[]) c[k] = damp(c[k], g[k], 8, dt);
    // It goes down on its chin, the rest follows, and it sags to one side.
    const dead = s.state === 'dead', [front, d] = dead ? falling(F, s.deadT) : [0, 0], live = 1 - d, fl = s.flinch;
    if (dead) skid.go(dt, s);
    else skid.watch(dt);
    const bob = -Math.abs(Math.sin(ph)) * 0.035 * w;
    b.body.position.set(0, (H + c.y + bob) * live + F.high * d - front * 0.16, fl * 0.06).add(skid.off);
    b.body.rotation.set(c.pitch * live + fl * 0.1 - front * F.dip, Math.sin(ph) * 0.05 * w * live, (c.roll + Math.sin(ph) * 0.05 * w) * live + d * F.roll * skid.side);
    b.neck.rotation.set((c.neck + jerk * 0.55 - fl * 0.25) * live + front * 0.3 - d * 0.35, Math.sin(t * 0.5) * 0.1 * live * (1 - w) + d * F.droop[0] * skid.side, 0);
    b.neck.position.z = -0.56 + c.nz - jerk * 0.18;
    b.jaw.rotation.x = -(Math.max(c.jaw, jerk * 1.2) * 0.6 * live + d * 0.25);
    b.tail.rotation.set(0.1, Math.sin(t * 1.4) * 0.2 * live + Math.sin(ph) * 0.15 * w, 0);
    const throb = 1 + Math.sin(t * 3.1) * 0.025;
    sac.position.y = -0.2 - s.glow * 0.05;
    sac.scale.setScalar((throb + s.glow * 0.4) * (1 - jerk * 0.25) * (1 - d * 0.45));
    sacM.emissiveIntensity = (0.4 + s.glow * 1.5 + Math.sin(t * 3.1) * 0.08) * (1 - d * 0.85);
    pulse.set((0.7 + s.glow * 1.4) * (1 - d * 0.9), 0);
    const crouchLift = -c.y / legs[0].drop;
    if (dead) fallen.update(dt, s.deadT, b.body.position.y - skid.off.y, b.body.rotation.z);
    else legs.forEach((l, i) => {
      const off = ((i >> 1) + (l.side > 0 ? 1 : 0)) % 2 ? Math.PI : 0;
      poseLeg(l, Math.sin(ph + off) * amp, Math.max(0, Math.cos(ph + off)) * amp * 2.5 + crouchLift);
    });
  }
  return { root, update, setOpacity: fader(root), setFar: beast.setFar, muzzle: (out) => mouth.getWorldPosition(out), landed: () => skid.landed };
}
