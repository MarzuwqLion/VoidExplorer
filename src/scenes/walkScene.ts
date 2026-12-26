import * as THREE from 'three';
import { Scene } from './scene';
import type { WalkWorld } from '../world/walkWorld';
import { CommanderView, type WeaponPose } from '../player/view';
import { Hud } from '../ui/hud';
import { DialogueRunner } from '../core/dialogueRunner';
import { DialogueView } from '../ui/dialogueView';
import type { DGraph, Effect } from '../data/dialogue/types';
import type { Npc } from '../world/npc';
import type { PlayerCmd } from '../player/controller';
import { frame, keyFor, openingShot, shotFor, type Shot, type ShotKind } from '../player/shots';
import { LOOKS } from '../data/characters';
import { DIALOGUE_LIGHT, FEEL, TALK_SHOTS } from '../data/tuning';
import { GAIT } from '../data/gait';
import type { Landing } from '../world/models/gait';

/** Shared base for scenes where the commander walks: bridge, planets, test gym. */
export abstract class WalkScene extends Scene {
  world!: WalkWorld;
  commander!: CommanderView;
  hud!: Hud;
  npcs: Npc[] = [];
  dialogue: DialogueView | null = null;
  private talkingTo: Npc | null = null;
  /** Someone shown close up behind an open panel, lit and focused like a speaker. */
  protected portrait: { npc: Npc; shot: Shot } | null = null;
  /** The conversation's opening shot and what is on screen now. */
  private opening: Shot | null = null;
  private shot: ShotKind = 'over';
  private lineId = '';
  private lines = 0;
  private logOpen = false;
  protected weaponPose: WeaponPose | null = null;
  /** Conversation key and rim lights; always present (at zero) so starting a conversation never recompiles shaders. */
  private keyLight = new THREE.PointLight(DIALOGUE_LIGHT.keyColor, 0, DIALOGUE_LIGHT.range, 2);
  private rimLight = new THREE.PointLight(DIALOGUE_LIGHT.rimColor, 0, DIALOGUE_LIGHT.range, 2);
  protected talkLight = 0;
  private keyShare = 1;
  protected abstract armed: boolean;
  protected abstract helmet: boolean;
  protected abstract hudMode: 'bridge' | 'planet';

  /** Called once the world exists to add commander, HUD and API. */
  protected setupWalk(world: WalkWorld): void {
    this.world = world;
    this.commander = new CommanderView(this.armed, this.helmet);
    this.commander.ground = world.footing;
    world.onHand = (at) => this.commander.use(at);
    this.three.add(this.commander.root);
    this.three.add(this.keyLight, this.rimLight);
    this.hud = new Hud(this.game.ui.hud, this.hudMode);
    this.world.cam.shakeEnabled = this.game.settings.shake;
    this.onExit(() => {
      this.dialogue?.destroy();
      this.hud.destroy();
      this.world.dispose();
    });
    this.api.teleport = (x, y, z) => {
      this.world.player.setPosition(x, y, z);
      this.world.physics.step();
    };
    // Settle the camera.
    this.world.cam.update(1 / 60, this.world.player, this.world.physics, { aiming: false, running: false });
    this.world.cam.snap();
  }

  /** Objective line, log items and an optional world target for compass and distance. */
  abstract objective(): { text: string; target?: THREE.Vector3 | null; log?: { text: string; done: boolean }[] };

  startDialogue(graph: DGraph, npc: Npc | null, onEffect: (e: Effect) => void = () => undefined, onDone: () => void = () => undefined): void {
    const g = this.game;
    const runner = new DialogueRunner(graph, g.state, (e) => {
      onEffect(e);
      this.handleEffect(e);
    });
    if (runner.done) return onDone();
    this.dialogue?.destroy();
    this.dialogue = new DialogueView(g.ui.overlay, runner, (a) => g.input.glyph(a));
    this.dialogue.onTick = () => g.audio.play('type_tick');
    this.hud.setTalking(true);
    this.world.locked = true;
    this.talkingTo = npc;
    g.audio.play('ui_open');
    if (npc) {
      npc.faceToward(this.world.head());
      const head = npc.head();
      const me = this.world.head();
      this.opening = openingShot(me, head, this.world.physics, FEEL.dialogueFov);
      this.shot = 'over';
      this.lineId = runner.node?.id ?? '';
      this.lines = 0;
      this.world.cam.setDialogue(this.opening);
      // Face the commander toward the speaker.
      this.world.player.facing = Math.atan2(-(head.x - me.x), -(head.z - me.z));
    }
    this.dialogueDone = onDone;
  }
  private dialogueDone: () => void = () => undefined;
  protected handleEffect(_e: Effect): void {}

  /** Cut between shots as the conversation moves on. */
  private direct(d: DialogueView): void {
    const n = d.runner.node, npc = this.talkingTo;
    if (n) (n.speaker === 'player' ? this.commander : npc)?.speech.say(n.text);
    if (!n || !npc || !this.opening) return;
    if (n.id !== this.lineId) {
      this.lineId = n.id;
      this.lines++;
    }
    const kind = shotFor(this.lines, n.speaker === 'player', d.choosing);
    if (kind === this.shot) return;
    this.shot = kind;
    this.world.cam.setDialogue(frame(kind, this.world.head(), npc.head(), this.world.physics, this.opening), true);
  }

  private endDialogue(): void {
    this.dialogue?.destroy();
    this.dialogue = null;
    this.hud.setTalking(false);
    this.world.locked = false;
    this.world.cam.setDialogue(null);
    this.talkingTo?.faceToward(null);
    this.commander.speech.say('');
    this.talkingTo = null;
    this.game.input.reset();
    const done = this.dialogueDone;
    this.dialogueDone = () => undefined;
    done();
  }

  /** Scene-specific per-step work before the player moves (combat etc.). Returns extra command fields. */
  protected preStep(_dt: number): Partial<PlayerCmd> {
    return {};
  }
  protected postStep(_dt: number): void {}
  /** What the commander is using, to turn to. */
  protected busyWith(): THREE.Vector3 | null {
    return this.commander.busyWith;
  }

  update(dt: number): void {
    const input = this.game.input;
    if (this.dialogue) {
      this.dialogue.update(input, dt);
      if (this.dialogue.runner.done) this.endDialogue();
      else this.direct(this.dialogue);
    }
    this.world.applyLook(input, dt, this.lookSlowdown());
    if (input.pressed('shoulder') && this.world.player.mode === 'field') this.world.cam.shoulder *= -1;
    const extra = this.preStep(dt), at = this.busyWith(), me = this.world.player.pos;
    this.world.stepPlayer(dt, this.world.cmdFromInput(input, { ...extra, face: at && Math.atan2(me.x - at.x, me.z - at.z) }));
    if (!this.dialogue) this.world.updateInteract(input, dt);
    this.postStep(dt);
    this.stepSounds();
    // Objective and prompt.
    const o = this.objective();
    const p = this.world.player.pos;
    const dist = o.target ? Math.hypot(o.target.x - p.x, o.target.z - p.z) : undefined;
    if (this.hud.setObjective(o.text, this.hudMode === 'planet' ? dist : undefined)) this.game.audio.play('objective');
    const f = this.world.focus;
    this.hud.setPrompt(f && !this.dialogue ? f.label : null, input.glyph('interact'), f?.hold ? this.world.holdT / f.hold : 0);
    if (input.pressed('objectives')) this.logOpen = !this.logOpen;
    this.hud.setLog(this.logOpen, 'Objectives', o.log ?? [{ text: o.text, done: false }]);
    this.hud.update(dt);
  }

  private wasRoll = false;
  /** Surface sound for footsteps in this scene. */
  protected footstep(): import('../data/sounds').SoundId {
    return 'footstep_metal';
  }
  protected stepSounds(): void {
    const p = this.world.player;
    const roll = p.state === 'roll';
    if (roll && !this.wasRoll) this.onRollStart();
    this.wasRoll = roll;
  }
  /** One of the commander's feet came down. */
  protected onStep(s: Landing): void {
    const p = this.world.player;
    this.game.audio.play(this.footstep(), { volume: p.crouched || s.speed < GAIT.going ? 0.5 : p.sprinting ? 1.3 : 1 });
  }
  protected onRollStart(): void {
    this.game.audio.play('roll');
  }

  protected lookSlowdown(): boolean {
    return false;
  }

  render(alpha: number, frameDt: number): void {
    const cam = this.world.cam;
    this.commander.update(frameDt, alpha, this.world.player, this.weaponPose, cam.headDist);
    for (const s of this.commander.gait.landed) this.onStep(s);
    ({ beat: cam.beat, swing: cam.swing } = this.commander.gait.out);
    cam.apply(this.camera, alpha);
    for (const n of this.npcs) n.update(frameDt, this.camera.position);
    this.post.run = cam.runAmount;
    this.updateTalkLight(frameDt);
  }

  /** Fade the conversation lights in around the speaker's head, placed from the dialogue shot. */
  private updateTalkLight(dt: number): void {
    const L = DIALOGUE_LIGHT;
    const shot = this.world.cam.dialogue ?? this.portrait?.shot, who = this.talkingTo ?? this.portrait?.npc;
    this.talkLight += ((who && shot ? 1 : 0) - this.talkLight) * Math.min(1, dt * L.fade);
    // The background softens behind whoever is in focus.
    const subject = this.talkingTo && this.shot === 'reverse' ? this.world.head() : who?.head();
    if (subject && shot) this.post.focus = shot.pos.distanceTo(subject);
    this.post.dof = (this.post.dof ?? 0) + ((subject && shot ? TALK_SHOTS.blur : 0) - (this.post.dof ?? 0)) * Math.min(1, dt * TALK_SHOTS.blurFade);
    if (who && subject && shot) {
      const head = subject;
      this.keyShare = keyFor(this.shot === 'reverse' && this.talkingTo ? LOOKS.kade.skin : who.skin);
      const toCam = new THREE.Vector3().subVectors(shot.pos, head).setY(0).normalize();
      const side = new THREE.Vector3(-toCam.z, 0, toCam.x);
      // Of the two sides, light from the one further from the commander so the key never blows out the shoulder.
      const me = this.shot === 'reverse' && this.talkingTo ? this.talkingTo.head() : this.world.head();
      const a = head.clone().addScaledVector(toCam, L.keyDist).addScaledVector(side, L.keySide);
      const b = head.clone().addScaledVector(toCam, L.keyDist).addScaledVector(side, -L.keySide);
      this.keyLight.position.copy(a.distanceToSquared(me) > b.distanceToSquared(me) ? a : b).y += L.keyUp;
      this.rimLight.position.copy(head).addScaledVector(toCam, -L.rimBack).y += L.rimUp;
    }
    this.keyLight.intensity = L.key * this.keyShare * this.talkLight;
    this.rimLight.intensity = L.rim * this.talkLight;
  }
}
