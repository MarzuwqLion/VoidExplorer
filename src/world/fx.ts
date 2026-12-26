import * as THREE from 'three';
import { BLAST_LOOK, FX } from '../data/fx';
import { Chunks, Decals, Rings, flashTexture, puffTexture } from './fxPools';
import { Beams } from './beams';
import { Fireballs } from './fireballs';
import { SoftParticles, Sparks, ShieldBubble } from './fxParticles';
import { dimInHaze } from './haze';

const UP = new THREE.Vector3(0, 1, 0);
/** Floor height below a point, for bouncing bits and ground marks. */
export type GroundFn = (x: number, y: number, z: number) => number | null;

const MAX_PARTS = 600;

/**
 * Pooled effects: tracers, particles, muzzle flashes, shell casings, chips, sparks, smoke, surface marks, shockwave
 * rings and the shield shell. Each pool is one draw call and hides itself while idle.
 */
export class Fx {
  readonly group = new THREE.Group();
  readonly casings: Chunks;
  readonly chips: Chunks;
  readonly decals = new Decals();
  readonly rings = new Rings();
  readonly smoke = new SoftParticles();
  /** Thick rolling smoke that blasts leave behind. */
  readonly billow = new SoftParticles(BLAST_LOOK.maxPuffs, false, true);
  readonly sparks = new Sparks();
  readonly shield = new ShieldBubble();
  private blastLight: THREE.PointLight;
  private blastT = 0;
  private glowPower: number = FX.blastLight;
  private glowTime: number = FX.blastLightTime;
  private tint = new THREE.Color();
  private shieldCenter = new THREE.Vector3();
  readonly fire = new Fireballs();
  private beams = new Beams(FX.maxTracers);
  private tracers = Array.from({ length: FX.maxTracers }, () => ({ life: 0, max: 1, color: 0xffffff, a: new THREE.Vector3(), b: new THREE.Vector3() }));
  private head = new THREE.Vector3();
  private tail = new THREE.Vector3();
  private tracerIdx = 0;
  private partGeo: THREE.BufferGeometry;
  private pPos: Float32Array;
  private pCol: Float32Array;
  private parts: { vx: number; vy: number; vz: number; life: number; max: number; g: number; r: number; gC: number; b: number }[] = [];
  private partIdx = 0;
  private flash: THREE.Sprite;
  private flashLight: THREE.PointLight;
  private flashT = 0;
  private tex: THREE.Texture | null = null;

  constructor(private ground: GroundFn = () => null) {
    const brass = new THREE.MeshStandardMaterial({ color: FX.casingColor, metalness: 0.85, roughness: 0.3 });
    this.casings = new Chunks(new THREE.CylinderGeometry(0.28, 0.28, 1, 6), brass, FX.maxCasings);
    const chipMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.1, flatShading: true });
    this.chips = new Chunks(new THREE.IcosahedronGeometry(0.5, 0), chipMat, FX.maxChunks);
    this.blastLight = new THREE.PointLight(0xffa050, 0, FX.blastLightRange, 2);
    this.group.add(this.casings.mesh, this.chips.mesh, this.decals.mesh, this.rings.mesh, this.smoke.points, this.billow.points, this.sparks.lines, this.shield.mesh, this.fire.mesh, this.beams.mesh, this.blastLight);
    this.pPos = new Float32Array(MAX_PARTS * 3);
    this.pCol = new Float32Array(MAX_PARTS * 3);
    this.partGeo = new THREE.BufferGeometry();
    this.partGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.partGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    for (let i = 0; i < MAX_PARTS; i++) {
      this.parts.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 1, g: 0, r: 0, gC: 0, b: 0 });
      this.pPos[i * 3 + 1] = -9999;
    }
    const pts = new THREE.Points(this.partGeo, dimInHaze(new THREE.PointsMaterial({ size: FX.partSize, map: puffTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    pts.frustumCulled = false;
    this.group.add(pts);
    this.tex = flashTexture();
    this.flash = new THREE.Sprite(dimInHaze(new THREE.SpriteMaterial({ map: this.tex, color: 0xffd090, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
    this.flash.scale.setScalar(0.5);
    this.flash.visible = false;
    this.group.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffc070, 0, 8, 2);
    this.group.add(this.flashLight);
    // Snow drifts, ice and glass are see-through too, and three draws see-through things of one rank in no fixed order: a far
    // drift would be painted over a near fireball. Effects take a later rank.
    for (const o of this.group.children) o.renderOrder ||= FX.order;
  }

  tracer(a: THREE.Vector3, b: THREE.Vector3, color: number, life = 0.07): void {
    const t = this.tracers[this.tracerIdx++ % FX.maxTracers];
    t.life = t.max = life;
    t.color = color;
    t.a.copy(a);
    t.b.copy(b);
  }
  muzzle(p: THREE.Vector3, color = 0xffc070): void {
    this.flash.position.copy(p);
    (this.flash.material as THREE.SpriteMaterial).color.set(color);
    this.flash.material.rotation = Math.random() * Math.PI;
    this.flash.scale.setScalar(0.55 + Math.random() * 0.4);
    this.flash.visible = true;
    this.flashLight.position.copy(p);
    this.flashLight.color.set(color);
    this.flashLight.intensity = FX.muzzleLight;
    this.flashT = FX.muzzleTime;
    this.smoke.burst(p, 2, 0.5, 0.35, 0.7, 0.08, 0.45, 0.22, FX.muzzleSmoke);
  }
  /** Eject a spent casing from near the muzzle toward the shooter's right. */
  casing(p: THREE.Vector3, right: THREE.Vector3): void {
    const v = right.clone().multiplyScalar(FX.casingSpeed).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6));
    this.casings.spawn(p, v, FX.casingLife, this.floor(p), FX.casingSize);
  }
  private floor(p: THREE.Vector3Like): number {
    return this.ground(p.x, p.y, p.z) ?? p.y - 1.4;
  }
  /** A flat mark on the ground below a point. */
  splat(p: THREE.Vector3, color: number, size: number): void {
    const y = this.ground(p.x, p.y + 0.3, p.z);
    if (y === null || p.y - y > 3) return;
    this.decals.add(new THREE.Vector3(p.x, y, p.z), UP, size * (0.7 + Math.random() * 0.6), color);
  }
  /** A flash of coloured light from a point that dies away over time (s). */
  glow(p: THREE.Vector3Like, color: number, power: number, time: number): void {
    this.blastLight.position.set(p.x, p.y + 1, p.z);
    this.blastLight.color.set(color);
    this.glowPower = power;
    this.blastT = this.glowTime = time;
  }
  /** One glowing drop thrown with a set velocity. */
  fling(p: THREE.Vector3Like, v: THREE.Vector3Like, color: number, life: number, gravity = -9): void {
    const i = this.partIdx++ % MAX_PARTS, c = this.tint.set(color);
    Object.assign(this.parts[i], { vx: v.x, vy: v.y, vz: v.z, life, max: life, g: gravity, r: c.r, gC: c.g, b: c.b });
    this.pPos.set([p.x, p.y, p.z], i * 3);
  }
  /**
   * Mortar or explosive blast: flash, a fireball with smaller bursts after it, sparks, embers, chips, smoke that rolls up and
   * hangs, what the ground throws out low (dust: its colour), a shockwave ring and a scorch mark.
   */
  blast(p: THREE.Vector3, dust: number = FX.dustColor): void {
    const B = BLAST_LOOK, S = B.smoke, size = FX.fireballSize;
    this.burst(p, 40, 0xffa040, 9, 0.7, -10, 1.2);
    this.burst(p, B.embers.n, 0xff8a30, B.embers.speed, B.embers.life, B.embers.fall, 1.6);
    this.sparks.spray(p, UP, 24, 11, 0xffb050);
    for (let i = 0; i < 12; i++) this.chips.spawn(p.clone().add(new THREE.Vector3(0, 0.2, 0)), new THREE.Vector3((Math.random() - 0.5) * 9, 4 + Math.random() * 6, (Math.random() - 0.5) * 9), FX.chunkLife, this.floor(p), FX.chunkSize * 2.2, FX.rockChips);
    // Smoke lit from the fire below in the first moment, then the dark column.
    this.billow.burst(p.clone().setY(p.y + 0.5), S.lit, 2.6, S.rise * 1.4, 0.8, 0.8, 2.6, 0.5, S.litColor);
    for (let i = 0; i < S.n; i++) {
      const a = Math.random() * Math.PI * 2, out = Math.random() * 1.6, k = i / S.n;
      this.billow.emit({ x: p.x + Math.cos(a) * 0.4, y: p.y + 0.5 + k * 1.2, z: p.z + Math.sin(a) * 0.4 }, { x: Math.cos(a) * out, y: S.rise * (0.45 + k * 0.9), z: Math.sin(a) * out }, S.life * (0.6 + 0.4 * k), S.size[0], S.size[1] * (0.7 + 0.5 * Math.random()), S.alpha, S.color);
    }
    this.smoke.burst(p, 6, 3.5, 0.4, 1.4, 0.6, 2.2, 0.4, dust);
    this.thump(p, B.skirt.speed, dust, B.skirt.size);
    this.fire.add(p.clone().setY(p.y + size * 0.35), size);
    for (let i = 0; i < B.lobes.n; i++) {
      const a = Math.random() * Math.PI * 2, out = B.lobes.out * size * (0.55 + Math.random() * 0.45);
      this.fire.add(new THREE.Vector3(p.x + Math.cos(a) * out, p.y + size * (0.35 + B.lobes.up * Math.random()), p.z + Math.sin(a) * out), size * B.lobes.size, B.lobes.gap * (i + 1));
    }
    this.rings.add(p, FX.ringRadius, 0xffb070);
    this.splat(p, FX.scorchColor, FX.scorchSize);
    this.glow(p, 0xffa050, FX.blastLight, FX.blastLightTime);
  }
  /** Dust or snow thrown outward from under the shuttle, at an angle round the pad. */
  downwash(p: THREE.Vector3, color: number): void {
    this.smoke.burst(p, 2, FX.wash.spread, 0.7, 1.5, 0.6, 3.6, FX.wash.alpha, color);
  }
  /** Something heavy lands (m/s): what lies there is pushed out all round, low over the ground. size: how big it is against a person. */
  thump(p: THREE.Vector3Like, speed: number, color: number, size = 1): void {
    const T = FX.thump, k = Math.min(1, speed / T.hard), y = this.floor(p) + T.lift, wide = Math.sqrt(size);
    for (let i = 0; i < T.puffs; i++) {
      const a = ((i + Math.random()) / T.puffs) * Math.PI * 2, v = T.spread * k * wide * (0.6 + Math.random() * 0.8), x = Math.cos(a), z = Math.sin(a);
      this.smoke.emit({ x: p.x + x * T.from * size, y, z: p.z + z * T.from * size }, { x: x * v, y: T.rise * k * wide, z: z * v }, T.life * wide, T.size[0] * wide, T.size[1] * wide, T.alpha * k, color);
    }
  }
  /** Flare the commander's shield on the side a shot came from. */
  shieldHit(from: { x: number; z: number }): void {
    // Level with the chest: shots are logged from the shooter's feet.
    this.shield.hit(new THREE.Vector3(from.x - this.shieldCenter.x, FX.shieldTilt * Math.hypot(from.x - this.shieldCenter.x, from.z - this.shieldCenter.z), from.z - this.shieldCenter.z));
  }
  setShieldCenter(p: THREE.Vector3): void {
    this.shieldCenter.copy(p);
  }
  /** Burst of particles. */
  burst(p: THREE.Vector3, n: number, color: number, speed: number, life: number, gravity = -9, up = 0.4, normal?: THREE.Vector3): void {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.partIdx++ % MAX_PARTS;
      const q = this.parts[i];
      let vx = (Math.random() - 0.5) * 2, vy = Math.random() * up + (Math.random() - 0.5), vz = (Math.random() - 0.5) * 2;
      if (normal) {
        vx += normal.x * 1.5;
        vy += normal.y * 1.5;
        vz += normal.z * 1.5;
      }
      const l = Math.hypot(vx, vy, vz) || 1;
      const s = speed * (0.4 + Math.random() * 0.6);
      q.vx = (vx / l) * s;
      q.vy = (vy / l) * s;
      q.vz = (vz / l) * s;
      q.life = q.max = life * (0.6 + Math.random() * 0.4);
      q.g = gravity;
      q.r = c.r;
      q.gC = c.g;
      q.b = c.b;
      this.pPos.set([p.x, p.y, p.z], i * 3);
    }
  }
  /** Bullet impact by surface: sparks, chips, dust, holes and spatter. Surface hits leave a mark along the normal. */
  impact(p: THREE.Vector3, normal: THREE.Vector3, kind: 'hard' | 'flesh' | 'metal' | 'shield', surface = true): void {
    if (kind === 'hard') {
      this.burst(p, 6, 0xffd080, 4, 0.25, -12, 0.5, normal);
      this.sparks.spray(p, normal, 3, 5, 0xffc070);
      for (let i = 0; i < 3; i++) this.chips.spawn(p, normal.clone().multiplyScalar(2.5).add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3)), FX.chunkLife, this.floor(p), FX.chunkSize, FX.rockChips);
      this.smoke.burst(p.clone().addScaledVector(normal, 0.1), 2, 0.8, 0.3, 0.9, 0.12, 0.6, 0.35, FX.dustColor);
      if (surface) this.decals.add(p, normal, FX.holeSize, FX.holeColor);
    } else if (kind === 'metal') {
      this.burst(p, 6, 0xfff0a0, 6, 0.3, -12, 0.5, normal);
      this.sparks.spray(p, normal, 8, 7, 0xffe0a0);
      if (surface) this.decals.add(p, normal, FX.holeSize * 0.8, FX.metalHoleColor);
    } else if (kind === 'shield') this.burst(p, 12, 0x5cc8ff, 3, 0.35, 0, 0.5, normal);
    else {
      this.burst(p, 7, 0xff7050, 2.5, 0.35, -9, 0.4, normal);
      if (Math.random() < FX.spatterChance) this.splat(p, 0x2a120c, FX.spatterSize);
    }
  }
  update(dt: number): void {
    // Each streak runs down its path and fades behind its head.
    this.beams.begin();
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      const k = 1 - Math.max(0, t.life / t.max), end = Math.min(1, k + FX.tracerLength);
      this.beams.add(this.tail.lerpVectors(t.a, t.b, k * (1 - FX.tracerLength * 0.5)), this.head.lerpVectors(t.a, t.b, end), t.color, 1.4 * (1 - k * k), FX.tracerWidth * 0.5, FX.tracerWidth, 1);
    }
    this.beams.end();
    for (let i = 0; i < MAX_PARTS; i++) {
      const q = this.parts[i];
      if (q.life <= 0) continue;
      q.life -= dt;
      q.vy += q.g * dt;
      const j = i * 3;
      this.pPos[j] += q.vx * dt;
      this.pPos[j + 1] += q.vy * dt;
      this.pPos[j + 2] += q.vz * dt;
      const k = Math.max(0, q.life / q.max);
      this.pCol.set([q.r * k, q.gC * k, q.b * k], j);
      if (q.life <= 0) this.pPos[j + 1] = -9999;
    }
    this.partGeo.attributes.position.needsUpdate = true;
    this.partGeo.attributes.color.needsUpdate = true;
    this.casings.update(dt);
    this.chips.update(dt);
    this.decals.update(dt);
    this.rings.update(dt);
    this.smoke.update(dt);
    this.billow.update(dt);
    this.sparks.update(dt);
    this.shield.update(dt, this.shieldCenter);
    this.fire.update(dt);
    if (this.blastT > 0) {
      this.blastT = Math.max(0, this.blastT - dt);
      this.blastLight.intensity = this.glowPower * (this.blastT / this.glowTime) ** 2;
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) {
        this.flash.visible = false;
        this.flashLight.intensity = 0;
      }
    }
  }
}
