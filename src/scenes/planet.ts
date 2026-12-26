import * as THREE from 'three';
import { GRADES } from '../data/atmosphere';
import { Snow, snowRoofs } from '../world/snow';
import { Ambience } from '../world/ambience';
import { PRESS_SPARKS, SUIT_LAMP } from '../data/ambience';
import { buildScatter } from '../world/scatter';
import { dressCliffs, type VineSpot } from '../world/cliffs';
import { buildPaintwork } from '../world/paintwork';
import { buildSite, siteFootprints } from '../world/site';
import { screeRocks } from '../world/scree';
import { useLamps } from '../world/lampLight';
import { lightSite } from '../world/lamps';
import { active } from '../core/quality';
import { FieldScene } from './fieldScene';
import { Staging } from './staging';
import { WalkWorld, type Interactable } from '../world/walkWorld';
import { buildLevelView, type LevelView } from '../world/levelView';
import { buildGroundMap, disposeGroundMap, type GroundMap } from '../world/flora/groundMap';
import { Meadow } from '../world/flora/meadow';
import { Scars } from '../world/flora/scars';
import { buildWater } from '../world/water';
import { buildStacks, stackMirror } from '../world/stacks';
import { STACK_TREE } from '../data/lake';
import { COVER, SCAR } from '../data/flora';
import { SPITTER } from '../data/enemies';
import { Tracks } from '../world/tracks';
import { terrainArrays, buildTerrainMesh, drawnGround } from '../world/terrain';
import { PlanetLight } from '../world/planetLight';
import { buildShuttle, rigShuttle } from '../world/models/shuttle';
import { NAMES, speakerName, type MissionPlanet, type ResourceId } from '../data/names';
import { PLANET_BY_ID } from '../data/planets';
import { SCAN_LIGHT, SCAN_POSE } from '../data/scan';
import { BOUNDARY, HARVEST } from '../data/tuning';
import type { Landing } from '../world/models/gait';
import { LAND_DUST } from '../data/fx';
import type { Mission, PlanetLevel } from '../missions/types';
import { createPlanet } from '../missions/registry';
import type { NodeDef, XZ } from '../data/layouts';
import { buildNodeView, nodeLabel, NODE_COLORS } from '../world/nodes';
import { PlanetWorks, isWork } from './planetWorks';
import { Scanner, type ScanTarget } from '../world/scanner';
import { Npc } from '../world/npc';
import { LOOKS } from '../data/characters';
import type { DGraph, Effect } from '../data/dialogue/types';
import type { Enemy } from '../ai/enemy';
import { compassMarkers } from './planetCompass';
import { planetInfo } from './planetInfo';
import { drawLayoutMap } from '../debug/layoutMap';

/** A landable planet: terrain, mission, shuttle, combat, NPCs and resources. */
export class PlanetScene extends FieldScene {
  readonly id = 'planet' as const;
  protected armed = true;
  protected helmet = true;
  protected hudMode = 'planet' as const;
  planet!: MissionPlanet;
  level!: PlanetLevel;
  mission!: Mission;
  private light!: PlanetLight;
  private outsideT = 0;
  private lastInside = new THREE.Vector3();
  private leaving = false;
  private staging!: Staging;
  shuttle!: THREE.Group;
  private shuttleCollider: import('@dimforge/rapier3d-compat').Collider | null = null;
  private view!: LevelView;
  private meadow: Meadow | null = null;
  /** Where acid has eaten into the ground and blasts have burnt it. */
  private scars = new Scars();
  readonly nodes = new Map<string, { def: NodeDef; view: THREE.Group; y: number; done: boolean; target: ScanTarget }>();
  /** Gates, crates, cores, the beacon, the vault and the shuttle coming in. */
  works!: PlanetWorks;
  private pad = { x: 0, z: 0, r: 0 };
  private scanner = new Scanner();
  /** How much longer the hand stays out after a scan (s). */
  private catching = 0;
  private snow: Snow | null = null;
  private tracks: Tracks | null = null;
  private ambience!: Ambience;
  private lamp: THREE.PointLight | null = null;
  boss: Enemy | null = null;
  bossName = '';
  private effectHandlers: ((e: Effect) => void)[] = [];
  private t = 0;

  async enter(opts: Record<string, unknown>): Promise<void> {
    const g = this.game;
    this.planet = (opts.planet as MissionPlanet) ?? 'amara';
    this.grade = GRADES[this.planet];
    this.dust = LAND_DUST[this.planet];
    const { level, mission } = createPlanet(this.planet);
    this.level = level;
    const arrays = terrainArrays(level.terrain);
    useLamps(!!level.lamps);
    this.onExit(() => useLamps(false));
    const world = new WalkWorld({
      prims: level.prims,
      ground: level.terrain.height,
      navGround: level.navGround,
      bounds: { minX: level.terrain.min, minZ: level.terrain.min, maxX: level.terrain.max, maxZ: level.terrain.max },
      spawn: level.spawn,
      mode: 'field',
      addColliders: (ph) => ph.addTrimesh(arrays.verts, arrays.idx, { kind: 'terrain' }),
    });
    this.setupField(world);
    this.lastInside.copy(world.player.pos);
    // Acid lays the grass down and eats into the soil for a while; a blast burns both.
    this.director.events.on('splash', (p) => this.scars.add(p.x, p.z, SPITTER.radius * SCAR.reach, 'acid'));
    this.director.events.on('blast', (p) => (this.scars.add(p.x, p.z, SCAR.burn.r, 'burn'), this.meadow?.leaves?.stir(p.x, p.y, p.z)));
    const terrain = buildTerrainMesh(level.terrain, arrays);
    this.three.add(terrain);
    const ground = drawnGround(level.terrain, arrays);
    if (level.lamps) lightSite({ ground, prims: world.level.prims, min: level.terrain.min, max: level.terrain.max }, level.lamps);
    const rock = (terrain.children[0] as THREE.Mesh).material as THREE.Material, vines = dressCliffs(this.three, ground, level.terrain, rock, world.level.prims, active.q.density);
    const scree = screeRocks(this.planet, level.terrain, world.level.prims, active.q.density);
    const lv = (this.view = buildLevelView([...world.level.prims.filter((p) => !isWork(p)), ...scree], level.rockTop ?? null, ground));
    this.three.add(lv.group, (this.works = new PlanetWorks(this, this.dust)).group);
    this.onExit(() => this.works.dispose());
    this.light = new PlanetLight(g.renderer, this.planet, this.three, this.post, level.terrain);
    this.onExit(() => this.light.dispose());
    if (level.water) this.grow(buildGroundMap(level.terrain, (terrain.children[0] as THREE.Mesh).geometry, [...world.level.prims, ...siteFootprints(level.site)], COVER.slope), vines);
    this.camera.far = 1200;
    this.three.add(this.scanner.group);
    this.onExit(() => this.scanner.dispose());
    // Work lights, mist, shafts, steam, motes and the flock; ground scatter and drifts.
    this.ambience = new Ambience(this.planet, this.light.sunDir, level.lamps ?? [], world.physics, world.level.prims, (at, loud) => {
      this.fx.sparks.spray(at, THREE.Object3D.DEFAULT_UP, PRESS_SPARKS.n, PRESS_SPARKS.speed, PRESS_SPARKS.color);
      g.audio.play('press_strike', { volume: loud });
    });
    const scatter = buildScatter(this.planet, level.terrain, world.physics, world.level.prims, level.rockTop ?? null);
    lv.fields.push(...scatter.fields);
    this.three.add(this.ambience.group, scatter.group, buildPaintwork(world.level.prims, level.paint, ground), buildSite(level.site, ground));
    if (level.snowAt) this.three.add((this.tracks = new Tracks(level.roads ?? [], ground, level.snowAt, level.trails)).group);
    if (level.weather === 'snow') {
      const nav = world.nav, terrain = level.terrain;
      this.snow = new Snow(world.physics, (x, z) => Math.max(terrain.height(x, z), nav.heightAt(x, z)), snowRoofs(level.prims));
      this.three.add(this.snow.points);
      // Suit lamp for the dusk interiors.
      this.lamp = new THREE.PointLight(SUIT_LAMP.color, SUIT_LAMP.power, SUIT_LAMP.reach, SUIT_LAMP.decay);
      this.three.add(this.lamp);
    }
    // Shuttle.
    this.shuttle = buildShuttle();
    // Engines are cold while it waits on the pad.
    rigShuttle(this.shuttle, 0, 0);
    this.three.add(this.shuttle);
    this.moveShuttle(level.shuttle.x, level.shuttle.z, level.shuttle.yaw);
    world.interactables.push({
      id: 'shuttle',
      x: 0,
      y: 0,
      z: 0,
      range: 3,
      label: '',
      enabled: () => this.works.shuttleReady,
      onUse: () => (this.mission.complete ? this.extract() : this.abort()),
    });
    this.placeShuttleInteract();
    g.audio.setAmbient(level.ambient);
    this.mission = mission(this);
    const pd = PLANET_BY_ID[this.planet];
    this.hud.showBanner(pd.landing.missionName ?? '', pd.name);
    this.api.info = () => planetInfo(this);
    this.api.completeObjective = () => this.mission.completeBeat();
    this.api.beats = () => this.mission.beats();
    this.api.jumpTo = (b) => this.mission.jumpTo(b);
    this.api.layoutMap = () => this.layoutMapUrl();
    this.light.far?.mark(this.three, [this.commander.root, this.enemyViews.group, this.works.group, this.shuttle, this.fx.group, ...this.npcs.map((n) => n.root)]);
    this.staging = new Staging(world, level.terrain.height);
    if (!opts.instant) this.staging.land(this.planet);
  }

  /** Meadow and river: both read the terrain as textures. */
  private grow(map: GroundMap, vines: VineSpot[]): void {
    this.meadow = new Meadow(map, this.level.terrain.height, this.world.level.prims, this.level.keepClear ?? [], vines);
    const st = this.level.stacks, tree = this.world.level.prims.find((p) => p.kind === 'tree' && p.style !== 'dead');
    const look = st && { rockA: new THREE.Color(st.rock[0]), rockB: new THREE.Color(st.rock[1]), top: this.level.rockTop ?? null, bark: tree?.color ?? STACK_TREE.bark, canopy: (tree?.kind === 'tree' && tree.canopy) || STACK_TREE.canopy };
    if (st && look) this.three.add(buildStacks(st.at, this.level.water!.y, look));
    this.three.add(this.meadow.group, buildWater(this.level.water!, map, st && look && active.q.waterMirror ? stackMirror(st.at, look, this.planet, this.light.sunDir) : null));
    this.meadow.shed(this.view.shedding, this.world.physics);

    this.onExit(() => disposeGroundMap(map));
  }

  // ----- Host API used by missions -----
  radio(speaker: string, text: string, seconds = 7): void {
    this.hud.showComms(speakerName(speaker), text, seconds);
    this.game.audio.play('toast');
  }
  addInteract(it: Interactable): void {
    this.world.interactables.push(it);
  }
  removeInteract(id: string): void {
    this.world.interactables = this.world.interactables.filter((i) => i.id !== id);
  }
  addNpc(id: string, look: keyof typeof LOOKS, at: XZ & { yaw: number }, graph: () => DGraph, seated = false): Npc {
    const y = this.world.nav.heightAt(at.x, at.z);
    const npc = new Npc(id, LOOKS[look], new THREE.Vector3(at.x, y, at.z), (at.yaw * Math.PI) / 180, seated, this.npcs.length + 3);
    npc.ground = this.world.footing;
    this.npcs.push(npc);
    this.three.add(npc.root);
    this.addInteract({ id: 'talk-' + id, x: at.x, y, z: at.z, range: 2.4, label: 'Talk to ' + speakerName(id), onUse: () => this.startDialogue(graph(), npc) });
    return npc;
  }
  onEffect(fn: (e: Effect) => void): void {
    this.effectHandlers.push(fn);
  }
  protected handleEffect(e: Effect): void {
    for (const f of this.effectHandlers) f(e);
  }
  /** Save a checkpoint and unlock the crate there. */
  checkpointAt(at: XZ & { yaw: number }, crate?: string): void {
    this.setCheckpoint(at.x, this.world.nav.heightAt(at.x, at.z), at.z, at.yaw);
    if (crate) this.works.crates.unlock(crate);
    this.game.audio.play('checkpoint');
    this.game.ui.toast('Checkpoint', 'flag');
  }
  giveResource(r: ResourceId, n: number): void {
    this.game.state.give(r, n, true);
    this.game.ui.toast('+' + n + ' ' + NAMES.resources[r], r);
    this.game.audio.play('pickup');
  }
  addNodes(list: NodeDef[]): void {
    for (const n of list) {
      const y = n.y ?? this.world.nav.heightAt(n.x, n.z);
      const view = buildNodeView(n);
      view.position.set(n.x, y, n.z);
      this.three.add(view);
      const rec = { def: n, view, y, done: false, target: { view, at: view.position.clone(), color: NODE_COLORS[n.type] } };
      this.nodes.set(n.id, rec);
      this.addInteract({
        id: 'node-' + n.id,
        x: n.x,
        y,
        z: n.z,
        hold: HARVEST.holdTime,
        label: nodeLabel(n),
        enabled: () => !rec.done,
        onUse: () => {
          rec.done = true;
          view.visible = false;
          this.scanner.finish(rec.target);
          this.catching = SCAN_POSE.after;
          if (this.scan) this.scan.done = 1;
          this.giveResource(n.type, 1);
          this.game.audio.play('scan_chime');
        },
      });
    }
  }
  setBoss(e: Enemy | null, name = ''): void {
    this.boss = e;
    this.bossName = name;
  }
  /** Put the shuttle on a pad. landed false: it is still on its way there, and only the way to it is marked. */
  moveShuttle(x: number, z: number, yawDeg: number, landed = true): void {
    const y = this.level.terrain.height(x, z), r = (yawDeg * Math.PI) / 180;
    this.pad = { x, z, r };
    if (this.shuttleCollider) this.world.physics.remove(this.shuttleCollider);
    this.shuttleCollider = null;
    if (landed) {
      this.shuttle.position.set(x, y, z);
      this.shuttle.rotation.set(0, r, 0);
      this.shuttleCollider = this.world.physics.addBox({ x, y: y + 2, z }, { x: 1.8, y: 1.6, z: 3.8 }, r, { kind: 'static', id: 'shuttle' });
    }
    this.placeShuttleInteract();
  }
  private placeShuttleInteract(): void {
    const it = this.world?.interactables.find((i) => i.id === 'shuttle'), { x, z, r } = this.pad;
    if (!it) return;
    it.x = x + Math.sin(r) * 5.5;
    it.z = z + Math.cos(r) * 5.5;
    it.y = this.level.terrain.height(it.x, it.z);
  }
  shuttlePoint(): XZ {
    const it = this.world.interactables.find((i) => i.id === 'shuttle')!;
    return { x: it.x, z: it.z };
  }
  teleportTo(x: number, z: number, yaw: number): void {
    const y = this.world.nav.heightAt(x, z);
    this.world.player.setPosition(x, y + 0.1, z, yaw);
    this.world.cam.yaw = yaw;
    this.world.physics.step();
  }

  private extract(): void {
    this.game.state.data.missions[this.planet] = true;
    this.game.state.setFlag(this.planet + 'Done');
    this.liftOff();
  }
  private abort(): void {
    const g = this.game;
    if (g.landingSnapshot) g.state.restore(g.landingSnapshot);
    this.liftOff();
  }
  /** Everyone aboard: the fight is over and only the shuttle moves. */
  private liftOff(): void {
    this.leaving = true;
    this.world.focus = null;
    this.commander.root.visible = false;
    this.hud.setPrompt(null, '', 0);
    this.game.audio.play('shuttle_thrust');
    this.staging.leave(this.shuttle);
  }

  update(dt: number): void {
    if (!this.leaving) return super.update(dt);
    this.hud.update(dt);
    if (this.staging.fly(dt, this.fx, this.dust)) void this.game.goto('systemMap', { fromPlanet: this.planet });
  }

  objective() {
    const o = this.mission.objective();
    const target = o.target ? new THREE.Vector3(o.target.x, 0, o.target.z) : null;
    return { text: o.text, target, log: this.mission.log() };
  }

  protected postStep(dt: number): void {
    super.postStep(dt);
    this.t += dt;
    const sh = this.world.interactables.find((i) => i.id === 'shuttle');
    if (sh) sh.label = this.mission.complete ? 'Extract' : 'Abort mission';
    this.mission.update(dt);
    this.works.update(dt);
    const p = this.world.player.pos;
    // The wrist scanner on a resource.
    const f = this.world.focus, node = f?.id.startsWith('node-') && this.world.holdT > 0 ? this.nodes.get(f.id.slice(5)) : undefined, done = node ? this.world.holdT / HARVEST.holdTime : 0;
    this.catching = this.world.player.speed > 0.5 || this.world.player.aiming ? 0 : Math.max(0, this.catching - dt);
    if (node) this.scan = { at: new THREE.Vector3(node.def.x, node.y + SCAN_LIGHT.high[1] / 2, node.def.z), done, color: node.target.color };
    else if (this.catching <= 0) this.scan = null;
    this.scanner.scan(node?.target ?? null, done);
    this.world.cam.working = !!this.scan;
    if (node && this.t % 0.5 < dt) this.game.audio.play('harvest_beam');
    // Mission area boundary.
    if (this.level.inside(p.x, p.z) || this.combat.dead) {
      this.outsideT = 0;
      if (this.world.player.grounded) this.lastInside.copy(p);
      this.hud.setWarning(null);
    } else {
      this.outsideT += dt;
      this.hud.setWarning('Return to the mission area ' + Math.max(0, Math.ceil(BOUNDARY.warnTime - this.outsideT)));
      if (this.outsideT >= BOUNDARY.warnTime) {
        this.world.player.setPosition(this.lastInside.x, this.lastInside.y + 0.2, this.lastInside.z);
        this.outsideT = 0;
      }
    }
    this.hud.setCompass(this.world.cam.yaw, compassMarkers(this));
    // Boss bar.
    if (this.boss && this.boss.alive && this.boss.alerted) {
      const b = this.boss.v;
      this.hud.setBoss(this.bossName, b.health / b.maxHealth, b.maxArmor > 0 ? b.armor / b.maxArmor : null);
    } else this.hud.setBoss(null);
  }

  protected footstep() {
    return this.level.footstep;
  }
  protected busyWith(): THREE.Vector3 | null {
    return this.scan?.at ?? super.busyWith();
  }

  protected onStep(s: Landing): void {
    super.onStep(s);
    this.tracks?.prints.press(s);
  }

  protected onRespawned(): void {
    (this.mission as { onRespawn?: () => void }).onRespawn?.();
  }

  render(alpha: number, frameDt: number): void {
    this.staging.render(frameDt);
    if (!this.dialogue) this.hud.setTalking(this.leaving || this.staging.showing);
    super.render(alpha, frameDt);
    this.scanner.update(frameDt, this.commander.wrist.source());
    const p = this.commander.root.position;
    this.light.follow(p);
    this.camera.updateMatrixWorld();
    this.view.update(this.camera);
    this.meadow?.update(this.camera, p);
    this.scars.update(frameDt);
    if (this.lamp) this.lamp.position.set(p.x, p.y + SUIT_LAMP.up, p.z).addScaledVector(this.world.cam.forward(), SUIT_LAMP.ahead);
    this.ambience.update(frameDt, p, this.talkLight);
    if (this.snow) this.snow.wind = this.ambience.wind;
    this.snow?.update(frameDt, p);
  }

  /** Top-down layout map rendered to a data URL (no WebGL needed). */
  layoutMapUrl(): string {
    return drawLayoutMap(this);
  }
}

export { NODE_COLORS };
