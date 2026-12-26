import { TOUCH } from '../data/scan';
import { UPGRADE_PITCH } from '../data/upgrades';
import { counterShot } from '../player/shots';
import * as THREE from 'three';
import { BRIDGE_LIGHT, BRIDGE_ROOM, SPACE_LOOKS } from '../data/skies';
import { buildRoomEnv, buildSpaceRig } from '../world/sky';
import { BridgeFx } from '../world/bridgeFx';
import { GRADES } from '../data/atmosphere';
import { WalkScene } from './walkScene';
import { WalkWorld } from '../world/walkWorld';
import { bridgePrims } from '../world/bridgeLayout';
import { buildLevelView } from '../world/levelView';
import { BRIDGE } from '../data/layouts';
import { NAMES, type CrewId } from '../data/names';
import { LOOKS } from '../data/characters';
import { Npc } from '../world/npc';
import { buildModel, kitMaterial } from '../world/models/registry';
import { CREW_GRAPHS } from '../data/dialogue/crew';
import { makeStarfield } from '../world/space';
import { makeStar, spaceTime } from '../world/star';
import { buildPlanetMesh } from '../world/planetMesh';
import { PLANETS } from '../data/planets';
import { openUpgradeTerminal } from '../ui/upgradeTerminal';
import type { Effect } from '../data/dialogue/types';

const CREW: { id: CrewId; look: keyof typeof LOOKS; x: number; z: number; yaw: number; seated?: boolean }[] = [
  { id: 'xo', look: 'okonkwo', x: BRIDGE.xo.x, z: BRIDGE.xo.z, yaw: Math.atan2(BRIDGE.xo.x - BRIDGE.mapTable.x, BRIDGE.xo.z - BRIDGE.mapTable.z) },
  { id: 'helm', look: 'reyes', x: BRIDGE.helm.x, z: BRIDGE.helm.z, yaw: 0, seated: true },
  { id: 'science', look: 'zhao', x: BRIDGE.science.x + 0.6, z: BRIDGE.science.z, yaw: Math.PI / 2 },
  { id: 'quartermaster', look: 'brandt', x: BRIDGE.armory.x, z: BRIDGE.armory.z, yaw: Math.PI / 2 },
];

/** The bridge hub: crew, star map console, upgrade terminal. */
export class BridgeScene extends WalkScene {
  readonly id = 'bridge' as const;
  grade = GRADES.bridge;
  protected armed = false;
  protected helmet = false;
  protected hudMode = 'bridge' as const;
  private planet: THREE.Group | null = null;
  private fx!: BridgeFx;

  enter(): void {
    const g = this.game;
    const B = BRIDGE;
    const world = new WalkWorld({
      prims: bridgePrims(),
      ground: () => 0,
      bounds: { minX: -B.halfX, minZ: -B.halfZ, maxX: B.halfX, maxZ: B.halfZ },
      spawn: { x: B.spawn.x, z: B.spawn.z - B.spawnInset, yaw: B.spawn.yaw, y: 0.02 },
      mode: 'bridge',
    });
    this.setupWalk(world);
    const view = buildLevelView(world.level.prims);
    this.three.add(view.group);
    this.buildScenery();
    for (const c of CREW) {
      const npc = new Npc(c.id, LOOKS[c.look], new THREE.Vector3(c.x, c.seated ? 0.05 : 0, c.z), c.yaw, !!c.seated, CREW.indexOf(c) + 1);
      npc.ground = world.footing;
      this.npcs.push(npc);
      this.three.add(npc.root);
      if (c.seated) npc.root.add(helmChair());
      world.interactables.push({
        id: 'talk-' + c.id,
        x: c.x,
        y: 0,
        z: c.z,
        range: c.seated ? 2.6 : 2.2,
        label: 'Talk to ' + NAMES.crew[c.id].short,
        onUse: () => this.talk(c.id, npc),
      });
    }
    world.interactables.push({
      id: 'starmap',
      x: B.mapTable.x,
      y: 0,
      z: B.mapTable.z,
      range: B.mapTable.r + 1.2,
      hand: TOUCH.hand.starmap,
      label: 'Use the star map',
      onUse: () => this.useStarMap(),
    });
    world.interactables.push({
      id: 'terminal',
      x: B.terminal.x,
      y: 0,
      z: B.terminal.z,
      hand: TOUCH.hand.terminal,
      label: 'Upgrade terminal',
      onUse: () => openUpgradeTerminal(g),
    });
    g.audio.setAmbient('bridge_hum');
    g.audio.setTension(0);
    this.api.info = () => ({
      objective: this.objective().text,
      prompt: this.world.focus?.label ?? null,
      focus: this.world.focus?.id ?? null,
      inDialogue: !!this.dialogue,
      dialogueNode: this.dialogue?.runner.node?.id ?? null,
      dialogueText: this.dialogue?.runner.node?.text ?? null,
      choices: this.dialogue?.runner.choices().map((c) => c.label) ?? [],
      x: this.world.player.pos.x,
      y: this.world.player.pos.y,
      z: this.world.player.pos.z,
      yaw: this.world.cam.yaw,
      targets: this.world.interactables.map((i) => ({ id: i.id, x: i.x, z: i.z })),
    });
    this.api.completeObjective = () => {
      const s = g.state;
      if (!s.flag('briefed')) s.setFlag('briefed');
      else if (s.missionsDone() >= 2 && !s.flag('debriefed')) {
        s.setFlag('debriefed');
        void g.goto('end');
      }
    };
  }

  private buildScenery(): void {
    const L = BRIDGE_LIGHT;
    this.three.add(makeStarfield(1500, 600, 11));
    const star = makeStar(L.starRadius);
    star.position.set(...L.star);
    // Amara hangs in the window, lit by the same star.
    const planet = buildPlanetMesh(PLANETS.find((p) => p.id === 'amara')!, { renderer: this.game.renderer, as: 'hero', sun: star.position });
    planet.scale.setScalar(L.planetScale);
    planet.position.set(...L.planet);
    this.planet = planet;
    this.three.add(star, planet);
    const space = buildSpaceRig(this.game.renderer, SPACE_LOOKS.bridge, star.position);
    const room = buildRoomEnv(this.game.renderer, BRIDGE_ROOM, new THREE.Vector3(-0.2, 0.35, -1));
    this.onExit(() => (space.dispose(), room?.dispose()));
    this.three.add(space.dome);
    this.three.environment = room?.texture ?? null;
    this.post.ao = 0.9;
    this.three.add(new THREE.HemisphereLight(...L.sky));
    const key = new THREE.DirectionalLight(...L.key);
    key.position.set(...L.keyAt);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    this.three.add(key, key.target);
    for (const p of L.lamps) {
      const lamp = new THREE.PointLight(p.color, p.power, p.reach, 1.5);
      lamp.position.set(...p.at);
      this.three.add(lamp);
    }
    this.fx = new BridgeFx();
    this.three.add(this.fx.group);
  }

  private talk(id: CrewId, npc: Npc): void {
    this.startDialogue(CREW_GRAPHS[id], npc);
  }
  protected handleEffect(e: Effect): void {
    if (e.event === 'debriefDone') {
      setTimeout(() => void this.game.goto('end'), 50);
    }
    if (e.event === 'openTerminal') setTimeout(() => openUpgradeTerminal(this.game), 30);
  }

  private useStarMap(): void {
    this.game.audio.play('ui_confirm');
    void this.game.goto('systemMap', { fromBridge: true });
  }

  objective(): { text: string; target?: THREE.Vector3 | null; log?: { text: string; done: boolean }[] } {
    const s = this.game.state;
    const B = BRIDGE;
    const briefed = s.flag('briefed');
    const done = s.missionsDone();
    let text: string, target: THREE.Vector3 | null;
    if (!briefed) {
      text = 'Speak with the XO';
      target = new THREE.Vector3(B.xo.x, 0, B.xo.z);
    } else if (done < 2) {
      text = 'Use the star map';
      target = new THREE.Vector3(B.mapTable.x, 0, B.mapTable.z);
    } else if (!s.flag('debriefed')) {
      text = 'Report to the XO for debrief';
      target = new THREE.Vector3(B.xo.x, 0, B.xo.z);
    } else {
      text = 'Explore the ' + NAMES.system + ' system';
      target = null;
    }
    return {
      text,
      target,
      log: [
        { text: 'Speak with the XO', done: briefed },
        { text: 'Mission: ' + NAMES.missions.amara + ' (' + NAMES.planets.amara + ')', done: s.data.missions.amara },
        { text: 'Mission: ' + NAMES.missions.korr + ' (' + NAMES.planets.korr + ')', done: s.data.missions.korr },
        { text: 'Report to the XO for debrief', done: s.flag('debriefed') },
      ],
    };
  }

  /** While the upgrade counter is open the picture shows its keeper beside the offers. */
  private serve(): void {
    const open = this.game.ui.top()?.el.dataset.screen === 'terminal', npc = this.npcs.find((n) => n.id === 'quartermaster')!, s = this.world.cam.staged;
    if (open !== !!this.portrait) {
      this.portrait = open ? { npc, shot: counterShot(npc.head(), npc.baseYaw, this.world.physics, this.camera.aspect) } : null;
      npc.faceToward(this.portrait?.shot.pos ?? null);
      if (open) npc.speech.say(UPGRADE_PITCH);
      s.k = open ? 1 : 0;
      if (this.portrait) {
        const { pos, look, fov } = this.portrait.shot;
        s.pos.copy(pos);
        s.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0)));
        s.fov = fov;
      }
    }
  }

  render(alpha: number, frameDt: number): void {
    this.serve();
    super.render(alpha, frameDt);
    // The commander stands at the counter, in the way of the shot.
    this.commander.root.visible = !this.portrait;
    spaceTime.value += frameDt;
    if (this.planet) this.planet.rotation.y += frameDt * BRIDGE_LIGHT.planetSpin;
    this.fx.update(frameDt);
  }
}

/** The helm chair, hung on its sitter so the two swivel together. */
function helmChair(): THREE.Mesh {
  const m = new THREE.Mesh(buildModel('seat', { w: 0.7, h: 0.5, d: 0.7, color: 0 }), kitMaterial());
  m.position.set(0, -0.05, 0.05);
  m.castShadow = m.receiveShadow = true;
  return m;
}
