import * as THREE from 'three';
import { CHEST, CLEAR, FALL, FOLD, POINTS, SPANS, TIES, TURNS, type PointId } from '../../data/fall';

/** What bodies fall on: the height of the ground near a point, and what stands between two points. Flat ground at 0 and nothing else if left out. */
export interface Solid {
  ground(x: number, y: number, z: number): number | null;
  wall?(from: THREE.Vector3, to: THREE.Vector3): { point: THREE.Vector3Like; normal: THREE.Vector3Like } | null;
}

export const IDS = Object.keys(POINTS) as PointId[];
const I = Object.fromEntries(IDS.map((id, i) => [id, i])) as Record<PointId, number>;
const LEGS = [[-1, I.hipL, I.kneeL, I.ankleL], [1, I.hipR, I.kneeR, I.ankleR]] as const, ARMS = [[-1, I.sideL, I.elbowL, I.palmL], [1, I.sideR, I.elbowR, I.palmR]] as const;
/** What each point hangs on, for taking on its speed. */
const HANGS: readonly (readonly [number, number])[] = [[I.kneeL, I.hipL], [I.kneeR, I.hipR], [I.ankleL, I.kneeL], [I.ankleR, I.kneeR], [I.toeL, I.ankleL], [I.toeR, I.ankleR], [I.elbowL, I.sideL], [I.elbowR, I.sideR], [I.palmL, I.elbowL], [I.palmR, I.elbowR], [I.head, I.sideL], [I.head, I.sideR]];
const TRUNK = [I.waist, I.hipL, I.hipR, I.sideL, I.sideR];
const LOOSE = new Set([...ARMS, ...LEGS].flatMap(([, , a, b]) => [a, b]).concat(I.toeL, I.toeR));
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const v3 = (): THREE.Vector3 => new THREE.Vector3();
const d = v3(), t = v3(), f = v3(), s = v3(), c = v3(), side = v3(), to = v3();

/** Three axes: right, up and back. */
export class Axes {
  readonly x = v3();
  readonly y = v3();
  readonly z = v3();
  /** From a line to the right and something above it. */
  set(left: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): this {
    this.x.subVectors(right, left).normalize();
    this.z.crossVectors(this.x, up).normalize();
    this.y.crossVectors(this.z, this.x);
    return this;
  }
}
/** The way ahead (-back) for a limb that hung down and now points along `dir`, unit. */
function ahead(out: THREE.Vector3, axes: Axes, dir: THREE.Vector3): THREE.Vector3 {
  // The shortest turn from straight down to dir, applied to straight ahead.
  const w = 1 - dir.dot(axes.y);
  c.crossVectors(axes.y, dir).negate();
  out.copy(axes.z).negate();
  if (w < 0.05) return out;
  t.crossVectors(c, out);
  out.add(t).addScaledVector(t.cross(c), -1 / w);
  return out.normalize();
}

/** A body falling: points with weight, lengths between them, joints that only turn so far, and the ground. */
export class Ragdoll {
  readonly at: THREE.Vector3[];
  readonly vel: THREE.Vector3[];
  /** Seconds since it began to fall. */
  t = 0;
  asleep = false;
  /** How hard the trunk hit the ground in the last update (m/s), if it did. */
  thud = 0;
  readonly hips = new Axes();
  readonly chest = new Axes();
  /** Middle of the shoulders. */
  readonly mid = v3();
  private was: THREE.Vector3[];
  private light: number[];
  private weight: number;
  /** Height of the ground under each point. */
  floor: number[];
  private press: number[];
  private grip: number[];
  private ties: [number, number, number][];
  private spans: [number, number, number, number][];
  private folds: number[];
  private low = v3();
  private calm = 0;
  /** How long its trunk has touched the ground (s). */
  private lain = 0;
  private landed = false;

  /** straight: the points as the figure stands straight, for lengths; at: where they are now; k: the figure's size; lean: the side it tips over to, 1 its right. */
  constructor(straight: readonly THREE.Vector3[], at: readonly THREE.Vector3[], vel: readonly THREE.Vector3[], private k: number, private solid: Solid = { ground: () => 0 }, private lean: 1 | -1 = 1) {
    this.at = at.map((p) => p.clone());
    this.was = at.map((p) => p.clone());
    this.vel = vel.map((p) => p.clone());
    this.light = IDS.map((id) => 1 / POINTS[id].mass);
    this.weight = this.light.reduce((sum, l) => sum + 1 / l, 0);
    this.floor = at.map(() => -Infinity);
    this.press = at.map(() => 0);
    this.grip = at.map(() => 0);
    const gap = (a: number, b: number): number => straight[a].distanceTo(straight[b]);
    this.ties = TIES.map(([a, b]) => [I[a], I[b], gap(I[a], I[b])]);
    this.spans = SPANS.map((q) => {
      const u = q.share ? gap(I[q.a], I[q.b]) : k;
      return [I[q.a], I[q.b], (q.min ?? 0) * u, (q.max ?? 99) * u];
    });
    this.folds = LEGS.map(([, h, , a]) => at[h].distanceTo(at[a]));
    this.frame();
    this.look();
  }

  update(dt: number): void {
    this.thud = 0;
    if (this.asleep || dt <= 0) return;
    this.look();
    dt *= 1 - smoothstep(this.lain, FALL.settle.out[0], FALL.settle.out[1]);
    const n = Math.ceil(dt / FALL.step), h = dt / n, G = FALL.grip, slack = smoothstep(this.t, G.from, G.to);
    this.grip = this.grip.map((_, i) => (LOOSE.has(i) ? lerp(G.feet, G.limbs, slack) : G.trunk));
    for (let i = 0; i < n; i++) this.step(h);
    this.walls();
    this.frame();
    const fastest = Math.max(...this.vel.map((v) => v.lengthSq()));
    this.calm = fastest < FALL.rest[0] ** 2 ? this.calm + dt : 0;
    if (TRUNK.some((i) => this.press[i] > 0)) this.lain += dt;
    this.asleep = (this.calm > FALL.rest[1] && this.lain > FALL.settle.from) || dt < 1e-4 || this.t > FALL.over;
  }

  /** How thick the body is at a point. */
  radius(i: number): number {
    const p = POINTS[IDS[i]] as { r: number; lie?: number };
    return (p.lie ? p.r + (p.lie - p.r) * clamp((this.t - 0.1) / 0.3, 0, 1) : p.r) * this.k;
  }
  /** Heights of the ground under every point. */
  private look(): void {
    this.at.forEach((p, i) => {
      const y = this.solid.ground(p.x, p.y, p.z);
      this.floor[i] = y === null || y > p.y + FALL.ledge * this.k ? -Infinity : y;
    });
  }
  private frame(): void {
    const a = this.at;
    this.mid.addVectors(a[I.sideL], a[I.sideR]).multiplyScalar(0.5);
    // Hips and waist are close together, so which way is up along the hips also comes from the shoulders.
    s.addVectors(a[I.hipL], a[I.hipR]).multiplyScalar(0.5);
    d.subVectors(this.mid, s).normalize().multiplyScalar(FALL.spine);
    this.hips.set(a[I.hipL], a[I.hipR], d.add(s.sub(a[I.waist]).normalize().multiplyScalar(FALL.spine - 1)));
    this.chest.set(a[I.sideL], a[I.sideR], d.subVectors(this.mid, a[I.waist]));
  }

  private step(h: number): void {
    const { at, was, vel, light } = this, S = FALL.settle, still = smoothstep(this.lain, S.from, S.to), drag = lerp(FALL.drag, S.drag, still) ** h;
    this.t += h;
    if (this.t > FALL.slump.after) this.slump(h * (1 - still));
    const had = this.motion() + this.height();
    at.forEach((p, i) => {
      was[i].copy(p);
      vel[i].y += FALL.gravity * h;
      p.addScaledVector(vel[i].multiplyScalar(drag), h);
      this.press[i] = 0;
    });
    const free = this.motion();
    this.meet();
    for (let r = 0; r < FALL.rounds; r++) {
      for (const [a, b, len] of this.ties) this.span(a, b, len, len);
      for (const [a, b, min, max] of this.spans) this.span(a, b, min, max);
      // Legs give way over a moment instead of at once.
      const give = clamp(this.t / FOLD.time, 0, 1) ** 2;
      LEGS.forEach(([, hip, , ankle], i) => this.span(hip, ankle, Math.min(this.folds[i], this.folds[i] + (FOLD.min * this.k - this.folds[i]) * give), 99));
      this.joints();
      this.rest();
    }
    at.forEach((p, i) => {
      vel[i].subVectors(p, was[i]).divideScalar(h);
      if (this.press[i] > 0 && vel[i].y > 0) vel[i].y *= 0.1;
    });
    // Joints and ground can take energy out of a fall but never put any in. Once down, only what comes lower still gains speed, or the hips would rock on.
    const has = this.motion(), left = lerp(free, Math.max(had - this.height(), (FALL.gravity * h) ** 2 * FALL.least * this.weight), smoothstep(this.lain, 0, S.from));
    if (has > left) for (const v of vel) v.multiplyScalar(Math.sqrt(left / has));
    const take = Math.min(1, FALL.stiff * h);
    for (const [a, b] of HANGS) {
      const w = light[a] / (light[a] + light[b]);
      d.subVectors(vel[b], vel[a]).multiplyScalar(take);
      vel[a].addScaledVector(d, w);
      vel[b].addScaledVector(d, w - 1);
    }
  }
  /** What stays up on its own tips over: hips to one side, knees outward, one of them more than the other. */
  private slump(h: number): void {
    const S = FALL.slump, { at, vel, floor, k, lean } = this;
    const over = (i: number, by: number): number => clamp((at[i].y - floor[i] - by * k) / 0.1, 0, 1), push = (i: number, by: number): THREE.Vector3 => vel[i].addScaledVector(s, by * h);
    s.copy(this.hips.x).setY(0);
    if (s.lengthSq() < 0.05) return;
    s.normalize();
    for (const i of [I.hipL, I.hipR, I.waist]) push(i, S.push[1] * lean * over(i, S.hips));
    for (const [m, , knee, ankle] of LEGS) if (at[ankle].y < at[knee].y) push(knee, S.push[2] * (m + lean * 0.6) * over(knee, S.knees));
    // A foot in the air goes on outward from the knee, and down.
    for (const [, , knee, ankle] of LEGS) {
      const by = S.push[3] * over(ankle, S.feet);
      if (by <= 0) continue;
      vel[ankle].addScaledVector(d.subVectors(at[ankle], at[knee]).setY(0).normalize(), by * h);
      vel[ankle].y -= by * h;
    }
    // Whoever still sits up goes the way they already lean.
    s.multiplyScalar(lean * 0.1).add(this.mid).addScaledVector(at[I.ankleL], -0.5).addScaledVector(at[I.ankleR], -0.5).setY(0).normalize();
    for (const i of [I.sideL, I.sideR, I.head]) push(i, S.push[0] * over(i, S.sides));
  }
  /** Energy of motion and of height, both times two. */
  private motion(): number {
    return this.vel.reduce((e, v, i) => e + v.lengthSq() / this.light[i], 0);
  }
  private height(): number {
    return -2 * FALL.gravity * this.at.reduce((e, p, i) => e + p.y / this.light[i], 0);
  }
  /** Notice the trunk meeting the ground. */
  private meet(): void {
    let hit = 0;
    for (const i of TRUNK) if (this.at[i].y < this.floor[i] + this.radius(i)) hit = Math.max(hit, -this.vel[i].y);
    for (const q of CHEST) if (this.place(q.at).y < Math.max(this.floor[I.sideL], this.floor[I.sideR]) + q.r * this.k) hit = Math.max(hit, -this.vel[I.waist].y);
    if ((hit > FALL.thud || this.lain > FALL.soft[0]) && !this.landed) {
      this.thud = Math.max(this.thud, hit, FALL.soft[1]);
      this.landed = true;
    }
  }
  /** Move two points along the line between them until they are at least min and at most max apart. */
  private span(a: number, b: number, min: number, max: number): void {
    d.subVectors(this.at[b], this.at[a]);
    const l = d.length() || 1e-6, want = clamp(l, min, max);
    if (l === want) return;
    this.part(a, b, d.multiplyScalar((want - l) / l));
  }
  /** Shift b by a step against a, each by its lightness. */
  private part(a: number, b: number, by: THREE.Vector3): void {
    const { at, light } = this, w = light[b] / (light[a] + light[b]);
    at[b].addScaledVector(by, w);
    at[a].addScaledVector(by, w - 1);
  }

  /** Turn joints back that have gone too far. */
  private joints(): void {
    const { at, hips, chest } = this, T = TURNS;
    this.frame();
    // The trunk over the hips.
    d.subVectors(this.mid, at[I.waist]);
    const l = d.length(), b = d.dot(hips.z), o = d.dot(hips.x), u = d.dot(hips.y);
    to.set(0, 0, 0).addScaledVector(hips.z, Math.min(b, T.bendBack * l) - b).addScaledVector(hips.x, clamp(o, -T.bendSide * l, T.bendSide * l) - o).addScaledVector(hips.y, Math.max(u, T.over * l) - u);
    to.multiplyScalar(FALL.ease);
    if (to.lengthSq() > 0) {
      // The waist gives way one way and both ends the other, so the whole stays where it is.
      for (const i of [I.sideL, I.sideR, I.head]) at[i].addScaledVector(to, 0.25);
      for (const i of [I.hipL, I.hipR]) at[i].addScaledVector(to, 0.15);
      at[I.waist].addScaledVector(to, -0.75);
    }
    for (const [m, hip, knee, ankle] of LEGS) {
      this.aim(hip, knee, hips, m, T.out, T.in, T.back, T.up);
      // Knees only fold backward, and turn sideways as far as the hip lets them.
      const len = this.along(knee, ankle), fwd = ahead(f, hips, s.subVectors(at[knee], at[hip]).normalize());
      side.crossVectors(s, fwd);
      this.fold(knee, ankle, len, Math.min(0, d.dot(fwd)), T.shin);
    }
    for (const [m, shoulder, elbow, palm] of ARMS) {
      this.aim(shoulder, elbow, chest, m, 1, T.armIn, T.armBack, 1);
      const len = this.along(elbow, palm), fwd = ahead(f, chest, s.subVectors(at[elbow], at[shoulder]).normalize());
      side.crossVectors(s, fwd);
      this.fold(elbow, palm, len, Math.max(-T.fore, d.dot(fwd)), 1);
      for (const [i, clear] of [[elbow, CLEAR.elbow], [palm, CLEAR.palm]] as const) this.keepOff(i, clear * this.k);
    }
  }
  /** d becomes the way from a to b (unit). Returns how far it is. */
  private along(a: number, b: number): number {
    d.subVectors(this.at[b], this.at[a]);
    const l = d.length();
    d.divideScalar(l || 1);
    return l;
  }
  /** Keep the limb from a to b within its range outward, inward, backward and up. */
  private aim(a: number, b: number, x: Axes, m: number, out: number, inward: number, back: number, up: number): void {
    const len = this.along(a, b), o = m * d.dot(x.x), z = d.dot(x.z), y = d.dot(x.y), o1 = clamp(o, -inward, out), z1 = Math.min(z, back), y1 = Math.min(y, up);
    if (o === o1 && z === z1 && y === y1) return;
    to.copy(d);
    to.addScaledVector(x.x, m * (o1 - o)).addScaledVector(x.z, z1 - z).addScaledVector(x.y, y1 - y).normalize();
    this.part(a, b, to.sub(d).multiplyScalar(len * FALL.ease));
  }
  /** Bend the lower part of a limb (d) so that it points `fwd` ahead, and sideways no more than `most`. */
  private fold(a: number, b: number, len: number, fwd: number, most: number): void {
    const f0 = d.dot(f), s0 = d.dot(side), s1 = clamp(s0, -most, most);
    if (f0 === fwd && s0 === s1) return;
    to.copy(d).addScaledVector(f, fwd - f0).addScaledVector(side, s1 - s0).normalize();
    this.part(a, b, to.sub(d).multiplyScalar(len * FALL.ease));
  }
  /** Keep a point off the line through the trunk. The trunk is pushed back as much, or an arm pressed against it would drive the body along. */
  private keepOff(i: number, clear: number): void {
    const { at, light } = this;
    d.subVectors(this.mid, at[I.waist]);
    const along = clamp(to.subVectors(at[i], at[I.waist]).dot(d) / d.lengthSq(), 0, 1);
    to.addScaledVector(d, -along);
    const l = to.length();
    if (l >= clear || l < 1e-6) return;
    to.multiplyScalar((clear - l) / l);
    const upper = [I.waist, I.sideL, I.sideR], w = 1 / (1 + light[i] * upper.reduce((sum, j) => sum + 1 / light[j], 0));
    at[i].addScaledVector(to, 1 - w);
    for (const j of upper) at[j].addScaledVector(to, -w);
  }
  /** A place on the chest, in its own axes from the middle of the shoulders. */
  private place([x, y, z]: readonly [number, number, number]): THREE.Vector3 {
    return this.low.copy(this.mid).addScaledVector(this.chest.x, x * this.k).addScaledVector(this.chest.y, y * this.k).addScaledVector(this.chest.z, z * this.k);
  }
  /** Lift what is below the ground and hold it there by friction. */
  private rest(): void {
    const { at } = this, up = Math.max(this.floor[I.sideL], this.floor[I.sideR], this.floor[I.waist]);
    for (const q of CHEST) {
      const deep = up + q.r * this.k - this.place(q.at).y;
      if (deep > 0) for (const i of [I.sideL, I.sideR, I.waist]) this.lift(i, deep);
    }
    at.forEach((p, i) => {
      const deep = this.floor[i] + this.radius(i) - p.y;
      if (deep > 0) this.lift(i, deep);
    });
  }
  private lift(i: number, by: number): void {
    const p = this.at[i], q = this.was[i], x = p.x - q.x, z = p.z - q.z, l = Math.hypot(x, z), hold = l > 0 ? Math.min(1, (this.grip[i] * by) / l) : 0;
    p.y += by;
    p.x -= x * hold;
    p.z -= z * hold;
    this.press[i] += by;
  }
  /** Nothing goes through a wall: whatever cannot be seen from the trunk is brought back. */
  private walls(): void {
    const { at, vel, solid } = this;
    if (!solid.wall) return;
    this.mid.addVectors(at[I.sideL], at[I.sideR]).multiplyScalar(0.5);
    at.forEach((p, i) => {
      if (i === I.waist) return;
      const hit = solid.wall!(i === I.head || i === I.elbowL || i === I.elbowR || i === I.palmL || i === I.palmR ? this.mid : at[I.waist], p);
      if (!hit) return;
      s.copy(hit.normal as THREE.Vector3);
      p.copy(hit.point as THREE.Vector3).addScaledVector(s, this.radius(i));
      vel[i].addScaledVector(s, Math.max(0, -vel[i].dot(s)));
    });
  }
}
