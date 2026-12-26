import * as THREE from 'three';
import { GAIT, PACES, RESTS, SOLE, type Pace, type Rest } from '../../data/gait';
import { LEG } from '../../data/figures';
import { ankleOver, type FootAt } from './legs';

/** Height of whatever one can stand on at a point, looked for near height y. */
export type GroundAt = (x: number, z: number, y: number) => number | null;

/** How someone carries themselves, all 0 to 1. */
export interface Carriage {
  armed?: number;
  aim?: number;
  crouch?: number;
  /** Not touching the ground. */
  air?: boolean;
}
/** What the legs are doing, for the rest of the body to go along with. */
export interface Footing {
  feet: readonly [FootAt, FootAt];
  /** Hips: moved from where they are standing straight (m), turned and tilted sideways (rad). */
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  /** Left leg ahead (1) or right (-1), for arms and shoulders to go against; and the same twice as fast, for bobbing. */
  swing: number;
  beat: number;
  /** 0 standing, 1 on the move; 0 walking, 1 running. */
  pace: number;
  run: number;
  /** Leaning forward and to the right (rad). */
  lean: number;
  side: number;
}
/** A foot coming down. side: -1 left, 1 right. */
export interface Landing { x: number; y: number; z: number; yaw: number; side: -1 | 1; speed: number }

const TAU = Math.PI * 2, { smoothstep, lerp, clamp } = THREE.MathUtils;
const frac = (a: number): number => a - Math.floor(a);
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
const ease = (t: number): number => t * t * (3 - 2 * t);
const KEYS = Object.keys(PACES[0]) as (keyof Pace)[];

/** How people move at a speed (m/s). */
export function paceAt(v: number): Pace {
  let i = 1;
  while (i < PACES.length - 1 && v > PACES[i].v) i++;
  const a = PACES[i - 1], b = PACES[i], t = clamp((v - a.v) / (b.v - a.v), 0, 1);
  return Object.fromEntries(KEYS.map((k) => [k, lerp(a[k], b[k], t)])) as unknown as Pace;
}

/** One foot: planted on a spot in the world, or on its way to the next. */
class Foot {
  /** The spot under the ankle, the way the foot points and the slope it stands on. */
  spot = new THREE.Vector3();
  yaw = 0;
  slope = 0;
  down = true;
  /** The ground it saw there: where it looked, and how far the foot keeps from the edge of a step (m). */
  seen = new THREE.Vector3(Infinity, 0, 0);
  clear = 0;
  heel = 0;
  slap = 0;
  /** How it came down (heel up above 0), until the sole goes on from there. */
  hit: number | null = null;
  onToes = false;
  toe = 0;
  /** Where the ankle is. */
  ankle = new THREE.Vector3();
  pitch = 0;
  /** The swing: when in the stride it began, and from where. */
  since = 0;
  from = new THREE.Vector3();
  /** The spot it left, where its ankle will be as it lands, how far along it is (0 to 1) and the time left (s). */
  was = new THREE.Vector3();
  to = new THREE.Vector3();
  t = 0;
  left = 0;
  fromPitch = 0;
  fromYaw = 0;
  fromToe = 0;
  constructor(readonly side: -1 | 1) {}
}

/**
 * Walks a figure over the ground. Give it where the figure is on every frame; it works out speed and direction, keeps each foot on
 * its spot until it has to move, and swings it to where the body will be. It never slides a planted foot.
 */
export class Gait {
  /** Where in a stride we are, 0 to 1: the left foot comes down at 0, the right at one half. */
  phase = 0;
  /** Feet that came down in the last update. */
  readonly landed: Landing[] = [];
  readonly out: Footing;
  private feet = [new Foot(-1), new Foot(1)] as const;
  private last = new THREE.Vector3(Infinity, 0, 0);
  private vel = new THREE.Vector3();
  private slow = new THREE.Vector3();
  private under = false;
  private settling = false;
  private hips = 0;
  private back = false;
  private sag = 0;
  private low = 0;
  private t: number;
  private spin = 0;
  private lastYaw = 0;
  /** How far the body is below (or above) where it should be after a step (m). */
  private behind = 0;
  /** Rise over run of the way we go. */
  private grade = 0;
  private flying = false;
  /** Which leg carries the weight while standing: -1 left, 1 right. */
  private weight = 0;
  private fall = 0;

  /** scale: how much taller than normal the figure is; wide: how broad. */
  constructor(private scale = 1, private wide = 1, seed = 0) {
    this.t = seed * 7.3;
    const at = (): FootAt => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, toe: 0, knee: 0 });
    this.out = { feet: [at(), at()], x: 0, y: 0, z: 0, yaw: 0, roll: 0, swing: 0, beat: 0, pace: 0, run: 0, lean: 0, side: 0 };
  }

  /** The figure was off its feet. The next update puts them where they rest, wherever it is by then. */
  lose(): void {
    this.last.x = Infinity;
  }
  /** Whether a foot (0 left, 1 right) is on the ground. */
  standing(i: number): boolean {
    return this.feet[i].down && !this.flying;
  }
  private rest(i: number, s: Carriage): Rest {
    const mix = (a: Rest, b: Rest, k: number): Rest => a.map((v, n) => lerp(v, b[n], k)) as unknown as Rest;
    return mix(mix(mix(RESTS.easy[i], RESTS.ready[i], s.armed ?? 0), RESTS.aim[i], s.aim ?? 0), RESTS.kneel[i], s.crouch ?? 0);
  }
  private floor(x: number, z: number, y: number, ground?: GroundAt): number {
    const h = ground?.(x, z, y) ?? y;
    return Math.abs(h - y) > GAIT.reach ? y : h;
  }
  /** Find footing around a point: its height, and the slope along the foot. Close to where it looked last, and with time to spare, it does not look again. */
  private plant(f: Foot, x: number, z: number, y: number, yaw: number, ground?: GroundAt, spare = 0): void {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), s = f.seen;
    f.yaw = yaw;
    if (spare < GAIT.look[1] || Math.hypot(x - s.x, z - s.z) > GAIT.look[0]) {
      s.set(x, this.floor(x, z, y, ground), z);
      f.slope = f.clear = 0;
      if (ground) {
        const a = this.floor(x + fx * SOLE.tip, z + fz * SOLE.tip, y, ground), b = this.floor(x - fx * SOLE.heel, z - fz * SOLE.heel, y, ground), rise = Math.atan2(a - b, SOLE.tip + SOLE.heel);
        // On steps a sole lies flat, over the edge if need be, and keeps clear of the next step up.
        if (Math.abs(rise) < GAIT.slope) f.slope = rise;
        else f.clear = a - s.y > GAIT.edge ? -GAIT.clear[0] : b - s.y > GAIT.edge ? GAIT.clear[1] : 0;
      }
    }
    f.spot.set(x + fx * f.clear, s.y + Math.tan(f.slope) * ((x - s.x) * fx + (z - s.z) * fz), z + fz * f.clear);
  }
  /** Put both feet where they rest, without walking there. */
  private settle(at: THREE.Vector3, yaw: number, s: Carriage, ground?: GroundAt): void {
    this.feet.forEach((f, i) => {
      const [x, z, turn] = this.restAt(i, at, yaw, s);
      this.plant(f, x, z, at.y, turn, ground);
      f.ankle.copy(f.spot);
      f.down = true;
      f.slap = f.toe = 0;
    });
    this.vel.set(0, 0, 0);
    this.slow.set(0, 0, 0);
    this.under = this.settling = this.back = false;
    this.hips = this.sag = this.low = this.spin = this.behind = this.grade = 0;
  }
  private restAt(i: number, at: THREE.Vector3, yaw: number, s: Carriage): [x: number, z: number, yaw: number] {
    const [out, ahead, turn] = this.rest(i, s), m = i ? 1 : -1, c = Math.cos(yaw), n = Math.sin(yaw), x = m * out * this.wide * this.scale, z = -ahead * this.scale;
    return [at.x + x * c + z * n, at.z - x * n + z * c, yaw - m * turn];
  }
  /** How far a foot is from its place, as a share of what is allowed. */
  private off(i: number, at: THREE.Vector3, yaw: number, s: Carriage, [far, turned]: readonly [number, number]): number {
    const [x, z, want] = this.restAt(i, at, yaw, s), f = this.feet[i];
    return Math.max(Math.hypot(f.spot.x - x, f.spot.z - z) / (far * this.scale), Math.abs(wrap(f.yaw - want)) / turned);
  }

  /** Which way the hips turn for a way of travel, relative to where the figure faces, and whether the feet walk backward. */
  private turnHips(way: number, aim: number): number {
    const lo = -GAIT.hips, hi = lerp(GAIT.hips, GAIT.hipsAim, aim), pick = (back: boolean): [cost: number, hips: number] => {
      const a = back ? wrap(way + Math.PI) : way, h = clamp(a, lo, hi);
      return [Math.abs(a - h) + 0.25 * Math.abs(h) + (back ? 0.15 : 0) - (back === this.back ? GAIT.hipsKeep : 0), h];
    }, f = pick(false), b = pick(true);
    this.back = b[0] < f[0];
    return this.back ? b[1] : f[1];
  }

  update(dt: number, at: THREE.Vector3, yaw: number, s: Carriage = {}, ground?: GroundAt): Footing {
    const k = this.scale, o = this.out, dx = at.x - this.last.x, dz = at.z - this.last.z, d = Math.hypot(dx, dz), crouch = s.crouch ?? 0;
    this.landed.length = 0;
    this.t += dt;
    if (!(d < GAIT.jump && Math.abs(at.y - this.last.y) < GAIT.jump)) this.settle(at, yaw, s, ground);
    else if (dt > 1e-5) {
      const f = Math.min(1, dt * 20);
      this.vel.x += (dx / dt - this.vel.x) * f;
      this.vel.z += (dz / dt - this.vel.z) * f;
      // Whatever is steeper than a slope was a step. The body takes it more slowly than the feet.
      const dy = at.y - this.last.y, most = d * GAIT.steep + 0.002, climb = s.air || Math.abs(dy) <= most ? dy : this.vel.y * dt;
      this.behind = clamp(this.behind - (dy - climb), -GAIT.reach, GAIT.reach) * Math.exp(-dt * GAIT.climb);
      this.vel.y += (climb / dt - this.vel.y) * f;
      this.grade += ((d > 1e-4 ? climb / d : 0) - this.grade) * Math.min(1, dt * 6);
      this.spin += (wrap(yaw - this.lastYaw) / dt - this.spin) * f;
    }
    if (this.flying && !s.air) {
      // Back on the ground: feet stay where they touch it and the knees give.
      for (const f of this.feet) {
        this.plant(f, f.ankle.x, f.ankle.z, at.y, f.yaw, ground);
        f.down = true;
        f.slap = -f.pitch;
      }
      this.sag = clamp(this.fall * GAIT.give[0], 0, GAIT.give[1]) * k;
    }
    if (dt > 1e-5) this.fall = s.air ? Math.max(0, (this.last.y - at.y) / dt) : 0;
    this.flying = !!s.air;
    this.last.copy(at);
    this.lastYaw = yaw;
    this.slow.lerp(this.vel, Math.min(1, dt * GAIT.pushRate));
    const speed = Math.hypot(this.vel.x, this.vel.z), v = speed / k, pace = smoothstep(v, GAIT.still, GAIT.going), g = paceAt(v), run = smoothstep(v, 2.4, 4.2);
    const facing = (yw: number): [number, number] => [-Math.sin(yw), -Math.cos(yw)], way = speed > 1e-3 ? wrap(Math.atan2(-this.vel.x, -this.vel.z) - yaw) : 0;

    // Hips: turned the way we go, or halfway between feet and shoulders while standing.
    const stood = this.feet.reduce((a, f, i) => a + wrap(f.yaw - yaw + (i ? 1 : -1) * this.rest(i, s)[2]), 0) / 2;
    const want = v > GAIT.still ? this.turnHips(way, s.aim ?? 0) * pace : clamp(stood * 0.5, -0.6, 0.6);
    this.hips += (want - this.hips) * Math.min(1, dt * GAIT.hipsRate);
    const legs = yaw + this.hips, off = way - this.hips, across = Math.abs(Math.sin(off));
    const hilly = clamp(Math.abs(this.grade) / GAIT.hill[0], 0, 1) * pace, stride = g.stride * k * (1 - GAIT.cross * across * pace) * (1 - GAIT.lowStride * crouch) * (1 - GAIT.hill[1] * hilly) * (this.back ? GAIT.backward[1] : 1), under = v > GAIT.still;

    // Setting off: the foot that is behind goes first, the other one is in the middle of its step.
    const down = this.feet.every((f) => f.down);
    if (under && !this.under && down) {
      const [l, r] = this.feet.map((f) => (f.spot.x - at.x) * this.vel.x + (f.spot.z - at.z) * this.vel.z), first = l <= r ? 0 : 1;
      this.phase = frac(g.ground * 0.5 + (first ? 0 : 0.5));
      this.settling = false;
    }
    if (!under && !this.settling) {
      if (this.under) this.settling = true;
      else if (down) {
        const o2 = [0, 1].map((i) => this.off(i, at, yaw, s, GAIT.far));
        if (Math.max(...o2) > 1) {
          this.settling = true;
          this.phase = frac(g.ground + (o2[0] >= o2[1] ? 0 : 0.5));
        }
      }
    }
    this.under = under;
    const rate = Math.max(speed / stride, this.settling || !down ? GAIT.settle + GAIT.hurry * Math.abs(this.spin) : 0);
    this.phase = frac(this.phase + Math.max(d < GAIT.jump ? d / stride : 0, under ? 0 : rate * dt));

    this.feet.forEach((f, i) => {
      const u = frac(this.phase + (i ? 0.5 : 0));
      if (f.down && u >= g.ground && (under || (this.settling && this.off(i, at, yaw, s, GAIT.near) > 1))) {
        f.down = false;
        // Under way it left the ground between two frames, not on this one.
        f.since = under && u - g.ground < 0.08 ? g.ground : u;
        f.from.copy(f.ankle);
        f.was.copy(f.spot);
        f.fromPitch = f.pitch;
        f.fromYaw = f.yaw;
        f.fromToe = f.toe;
      }
      if (!f.down) {
        // The frame it lands in runs on a little after it has landed.
        const over = u < f.since, t = over ? 1 : (u - f.since) / (1 - f.since);
        f.t = t;
        f.left = clamp((over ? -u : 1 - u) / Math.max(rate, 1e-3), -0.05, 0.6);
        this.aimFoot(f, i, at, yaw, legs, way, s, g, stride, pace, f.left, ground);
        const land = -g.toe * pace * (this.back ? -1.2 : 1), [a, up] = ankleOver(land, f.slope), [fx, fz] = facing(f.yaw), [lift, kick] = [g.lift * lerp(1, 0.6, crouch) * (this.back ? GAIT.backward[2] : 1) * k, g.kick * lerp(1, 0.55, crouch) * (this.back ? GAIT.backward[3] : 1)];
        f.to.set(f.spot.x + fx * a * k, f.spot.y + up * k, f.spot.z + fz * a * k);
        // Up a step the foot rises first and then goes over; down one it goes over first. On a slope it does both at once.
        const step = f.spot.y - f.was.y - Math.tan(f.slope) * ((f.spot.x - f.was.x) * fx + (f.spot.z - f.was.z) * fz), high = Math.min(1, Math.abs(step) / GAIT.step), e = lerp(ease(t), ease(step > 0 ? Math.max(0, t - 0.25) / 0.75 : Math.min(1, t / 0.75)), high), rise = ease(step > 0 ? Math.min(1, t / 0.6) : Math.max(0, t - 0.4) / 0.6);
        f.ankle.lerpVectors(f.from, f.to, e);
        f.ankle.y = lerp(f.from.y, f.to.y, e) + step * (rise - e) * high + lift * Math.sin(Math.PI * t ** 0.8);
        // The heel swings up behind, comes level under the body, and the toes rise before landing.
        const key = [f.fromPitch, Math.max(kick, f.fromPitch * 0.8) - Math.max(0, f.slope), 0.18 * kick - f.slope, land - f.slope], w = [0, 0.25, 0.7, 1], n = t < w[1] ? 0 : t < w[2] ? 1 : 2;
        f.pitch = lerp(key[n], key[n + 1], ease((t - w[n]) / (w[n + 1] - w[n])));
        f.toe = f.fromToe * (1 - smoothstep(t, 0, 0.35)) + Math.max(0, land) * smoothstep(t, 0.7, 1);
        if (t >= 1) {
          f.down = true;
          f.hit = land;
          this.landed.push({ x: f.spot.x, y: f.spot.y, z: f.spot.z, yaw: f.yaw, side: f.side, speed: v });
        }
      }
    });
    if (this.settling && !under && this.feet.every((f, i) => f.down && this.off(i, at, yaw, s, GAIT.near) <= 1)) this.settling = false;
    const mid = g.ground / 2, beat = Math.cos(2 * TAU * (this.phase - mid)), over = Math.cos(TAU * (this.phase - mid));
    o.swing = Math.cos(TAU * (this.phase + 0.03)) * pace * (this.back ? -1 : 1);
    o.beat = beat * pace;
    o.pace = pace;
    o.run = run;
    // Standing, the weight goes from one leg to the other and rests there a while.
    const calm = (1 - pace) * (1 - (s.crouch ?? 0)) * lerp(1, GAIT.alert, s.armed ?? 0);
    this.weight = clamp(1.6 * Math.sin(this.t * GAIT.shift[1]), -1, 1) * calm;
    o.roll = this.weight * GAIT.shift[2] - over * 0.05 * pace * (1 - 0.5 * run);
    o.yaw = this.hips - o.swing * g.turn;
    this.stand(dt, at, yaw, legs, s, g, pace, run, hilly);
    const [ax, az] = [this.vel.x - this.slow.x, this.vel.z - this.slow.z], c = Math.cos(yaw), n = Math.sin(yaw), cap = (a: number): number => clamp(a, -GAIT.pushMost, GAIT.pushMost);
    o.lean = g.lean * Math.max(0, Math.cos(way)) * pace + cap(-(ax * n + az * c) * GAIT.push[0]);
    o.side = cap((ax * c - az * n) * GAIT.push[1]);
    return o;
  }

  /** Where a foot in the air will come down: beside where the body will be by then, and ahead of it by half of what it has to cover on the ground. */
  private aimFoot(f: Foot, i: number, at: THREE.Vector3, yaw: number, legs: number, way: number, s: Carriage, g: Pace, stride: number, pace: number, left: number, ground?: GroundAt): void {
    const turned = clamp(this.spin * (left + GAIT.early), -0.6, 0.6), [rx, rz, turn] = this.restAt(i, at, yaw + turned, s), m = i ? 1 : -1, go = yaw + way, reach = Math.max(0, (g.ground * stride) / 2 - g.back * this.scale * (this.back ? GAIT.backward[0] : 1)), side = m * lerp(GAIT.track[0], GAIT.track[1], smoothstep(g.v, 2.4, 4.2)) * this.wide * this.scale;
    const a = legs + turned;
    const mx = at.x + side * Math.cos(a) - Math.sin(go) * reach, mz = at.z - side * Math.sin(a) - Math.cos(go) * reach;
    const x = lerp(rx, mx, pace) + this.vel.x * left, z = lerp(rz, mz, pace) + this.vel.z * left;
    this.plant(f, x, z, at.y, turn + wrap(a - m * 0.06 - turn) * pace, ground, left);
  }

  /** Raise heels as far as the legs ask for, then lower the hips until both legs reach. */
  private stand(dt: number, at: THREE.Vector3, yaw: number, legs: number, s: Carriage, g: Pace, pace: number, run: number, hilly: number): void {
    const o = this.out, k = this.scale, crouch = s.crouch ?? 0, c = Math.cos(yaw), n = Math.sin(yaw), most = (LEG.thigh + LEG.shin) * GAIT.stretch * k;
    const drop = lerp(g.sink + GAIT.hill[2] * hilly, lerp(GAIT.kneel, GAIT.low, pace), crouch), mid = g.ground / 2;
    // Standing, the body stays over its feet; walking, it sways over the one it stands on.
    const cx = (this.feet[0].ankle.x + this.feet[1].ankle.x) / 2 - at.x, cz = (this.feet[0].ankle.z + this.feet[1].ankle.z) / 2 - at.z, stay = (1 - pace) * 0.5;
    o.x = (cx * c - cz * n) * stay + this.weight * GAIT.shift[0] * k - Math.cos(TAU * (this.phase - mid)) * g.sway * pace * k;
    o.z = (cx * n + cz * c) * stay * (1 - crouch);
    const lows = this.feet.map((f) => (f.down ? f.spot.y : lerp(f.was.y, f.spot.y, ease(f.t))) - at.y - this.behind), under = s.air ? 0 : Math.min(...lows) * GAIT.lower + Math.max(...lows) * (1 - GAIT.lower);
    this.low += (Math.min(under, 0.1) - this.low) * Math.min(1, dt * 11);
    let y = this.behind + this.low - (drop + g.bounce * Math.cos(2 * TAU * (this.phase - mid)) * (1 - 0.6 * crouch)) * k;
    // How far the hips have to come down for a leg to reach. They start on it before the foot lands.
    const low = (to: THREE.Vector3, x: number, h: number, z: number): number => clamp(h - to.y - Math.sqrt(Math.max(0, most * most - (to.x - x) ** 2 - (to.z - z) ** 2)), 0, GAIT.stoop * k);
    let need = 0;
    this.feet.forEach((f, i) => {
      const m = i ? 1 : -1, hx = m * LEG.hip * this.wide * k, hc = Math.cos(o.yaw), hn = Math.sin(o.yaw), lx = o.x + hx * hc, lz = o.z - hx * hn, wx = at.x + lx * c + lz * n, wz = at.z - lx * n + lz * c, hy = at.y + y + (LEG.top - LEG.drop) * k;
      f.slap *= Math.exp(-dt * GAIT.slap);
      if (s.air) {
        const [fx, fz] = [-Math.sin(legs), -Math.cos(legs)], h = GAIT.hang;
        f.ankle.set(wx + fx * h.ahead[i] * k, at.y + (SOLE.ankle + h.up[i]) * k, wz + fz * h.ahead[i] * k);
        f.pitch = h.heel;
        f.yaw = legs;
        f.spot.set(f.ankle.x, at.y, f.ankle.z);
      } else if (f.down) {
        const [fx, fz] = [-Math.sin(f.yaw), -Math.cos(f.yaw)], ahead = ((wx - f.spot.x) * fx + (wz - f.spot.z) * fz) / k, rest = this.rest(i, s)[3] * (1 - pace);
        const place = (heel: number): number => {
          const [a, up] = ankleOver(heel, f.slope);
          f.ankle.set(f.spot.x + fx * a * k, f.spot.y + up * k, f.spot.z + fz * a * k);
          return Math.hypot(f.ankle.x - wx, f.ankle.y - hy, f.ankle.z - wz);
        };
        let heel = Math.max(rest, GAIT.heel[2] * clamp((ahead - GAIT.heel[0]) / GAIT.heel[1], 0, 1) ** 1.3);
        let hi = GAIT.heelMost * clamp((ahead - GAIT.over[0]) / GAIT.over[1], 0, 1);
        if (hi > heel && place(heel) > most) {
          for (let j = 0; j < 6; j++) {
            const h = (heel + hi) / 2;
            if (place(h) > most) heel = h;
            else hi = h;
          }
          heel = hi;
        }
        f.heel = heel;
        if (f.hit !== null) {
          f.slap = heel - f.hit;
          f.onToes = f.hit >= 0;
        }
        f.hit = null;
        const up = f.onToes ? Math.max(0, heel - f.slap) : heel - f.slap;
        place(up);
        f.pitch = up - f.slope;
        f.toe = Math.max(0, up);
        need = Math.max(need, low(f.ankle, wx, hy, wz));
      } else need = Math.max(need, low(f.to, wx + this.vel.x * f.left, hy + this.vel.y * f.left, wz + this.vel.z * f.left) * smoothstep(f.t, GAIT.ready, 1));
      const e = o.feet[i], rx = f.ankle.x - at.x, rz = f.ankle.z - at.z;
      e.x = rx * c - rz * n;
      e.y = f.ankle.y - at.y;
      e.z = rx * n + rz * c;
      e.yaw = f.down || s.air ? wrap(f.yaw - yaw) : wrap(f.fromYaw + wrap(f.yaw - f.fromYaw) * ease(clamp((frac(this.phase + (i ? 0.5 : 0)) - f.since) / (1 - f.since), 0, 1)) - yaw);
      e.pitch = f.pitch;
      e.toe = f.toe;
      e.knee = o.yaw + wrap(e.yaw - o.yaw) * 0.5 - m * GAIT.knees * crouch * (1 - run);
    });
    this.sag = need > this.sag ? Math.min(need, this.sag + GAIT.dip * k * dt) : Math.max(need, this.sag - this.sag * Math.min(1, dt * GAIT.sag));
    y -= this.sag;
    o.y = y;
  }
}
