import * as THREE from 'three';
import { FixedLoop } from './loop';
import { Input } from './input';
import { GameState, type SceneId } from './state';
import { AudioEngine } from './audio';
import { Emitter } from './events';
import { loadSettings, saveSettings, saveGame, type Settings } from './save';
import { SIM, TRANSITIONS } from '../data/tuning';
import { HITSTOP } from '../data/fx';
import { Pipeline } from './pipeline';
import { ResolutionScaler, active, readDevice, resolveQuality, type DeviceInfo } from './quality';
import { UI } from '../ui/ui';
import { openPause } from '../ui/menus';
import { MenuList } from '../ui/screens';
import type { Scene } from '../scenes/scene';
import { initPhysics } from '../world/physics';
import { installShaderFixes } from '../world/shaderFixes';
import { installHaze, setHaze } from '../world/haze';
import { initSurfaces } from '../world/surfaces';

export type SceneFactory = (game: Game) => Scene;
export interface GameEvents extends Record<string, unknown> {
  scene: SceneId;
}

/** Owns the renderer, input, state, audio, UI and the current scene. */
export class Game {
  readonly renderer: THREE.WebGLRenderer | null;
  private pipeline: Pipeline | null = null;
  private device: DeviceInfo;
  private scaler = new ResolutionScaler();
  readonly ui: UI;
  readonly input = new Input();
  readonly state = new GameState();
  readonly audio = new AudioEngine();
  readonly events = new Emitter<GameEvents>();
  readonly loop: FixedLoop;
  settings: Settings = loadSettings();
  scene: Scene | null = null;
  sceneId: SceneId | null = null;
  transitioning = false;
  debug = { god: false, infiniteAmmo: false, showColliders: false, showNav: false, aiLabels: false };
  /** Called each frame with real dt for the debug panel. */
  onFrame: ((dt: number) => void) | null = null;
  onTick: ((dt: number) => void) | null = null;
  /** Runs before input is sampled each step (the loop bot injects input here). */
  preTick: ((dt: number) => void) | null = null;
  fps = 0;
  drawCalls = 0;
  /** Real seconds of hit-stop left (simulation runs at HITSTOP.scale). */
  private hitStopT = 0;
  private lastT = 0;
  private wantsLock = false;
  private factories = new Map<SceneId, SceneFactory>();
  webgl = true;
  /** Least time between drawn frames (ms). 0 draws every frame; scripted tests raise it because software drawing is slow. */
  drawGap = 0;
  private lastDraw = 0;
  private kept = new WeakSet<object>();
  /** Game state captured at the moment of landing, restored by "Abort mission". */
  landingSnapshot: import('./state').GameStateData | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ) {
    installShaderFixes();
    installHaze();
    let r: THREE.WebGLRenderer | null = null;
    try {
      r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.0;
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFShadowMap;
    } catch (e) {
      console.error('WebGL unavailable', e);
      this.webgl = false;
    }
    this.renderer = r;
    if (r) {
      r.info.autoReset = false;
      this.pipeline = new Pipeline(r);
    }
    this.device = readDevice(r?.getContext() ?? null);
    this.ui = new UI(uiRoot);
    this.loop = new FixedLoop(SIM.hz, (dt) => this.tick(dt), SIM.maxStepsPerFrame);
    this.applySettings();
    MenuList.onTick = () => this.audio.play('ui_tick');
  }

  /** Freeze the action for a beat (kills, headshots). Only real-time frames slow; scripted test steps are unaffected. */
  hitStop(seconds: number): void {
    this.hitStopT = Math.max(this.hitStopT, seconds);
  }

  /** Gamepad rumble where supported. */
  rumble(strong: number, weak: number, ms: number): void {
    if (this.input.lastDevice !== 'pad' || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    for (const p of navigator.getGamepads()) {
      const a = (p as unknown as { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } } | null)?.vibrationActuator;
      a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => undefined);
    }
  }

  register(id: SceneId, f: SceneFactory): void {
    this.factories.set(id, f);
  }

  async start(): Promise<void> {
    await initPhysics();
    this.input.attach(this.canvas);
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.canvas.addEventListener('click', () => {
      if (this.scene && this.lockScene() && !this.ui.blocking()) this.requestLock();
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.canvas) return;
      if (this.wantsLock && this.scene && this.lockScene() && !this.ui.top() && !this.transitioning) this.pause(true);
      this.wantsLock = false;
    });
    window.addEventListener('resize', () => this.resize());
    this.resize();
    await this.goto('title');
    requestAnimationFrame(this.frame);
  }

  private lockScene(): boolean {
    return this.sceneId === 'bridge' || this.sceneId === 'planet' || this.sceneId === 'systemMap' || this.sceneId === 'gym';
  }
  requestLock(): void {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      this.wantsLock = true;
      p?.catch?.(() => (this.wantsLock = false));
    } catch {
      this.wantsLock = false;
    }
  }
  exitLock(): void {
    this.wantsLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    if (this.renderer && this.pipeline) {
      const ratio = Math.min(window.devicePixelRatio || 1, active.q.maxPixelRatio);
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
      // The scene may render smaller than the canvas; the last pass scales it up.
      const k = ratio * (active.auto ? this.scaler.scale : 1);
      this.pipeline.setSize(w * k, h * k, active.q);
    }
    if (this.scene) {
      this.scene.camera.aspect = w / h;
      this.scene.camera.updateProjectionMatrix();
    }
  }

  applySettings(): void {
    const s = this.settings;
    this.input.settings.mouseSens = s.mouseSens;
    this.input.settings.padSens = s.padSens;
    this.input.settings.invertY = s.invertY;
    const before = active.q;
    resolveQuality(s.quality, this.device, new URLSearchParams(location.search).get('quality'));
    if (this.renderer) initSurfaces(this.renderer, active.q);
    if (before !== active.q) this.scaler = new ResolutionScaler();
    this.resize();
    this.audio.setVolumes({ master: s.master, effects: s.effects, ambient: s.ambient, music: s.music });
    saveSettings(s);
  }

  /** One fixed simulation step. */
  private tick(dt: number): void {
    this.preTick?.(dt);
    this.input.poll(dt);
    this.onTick?.(dt);
    if (this.ui.blocking()) {
      this.ui.update(this.input, dt);
      return;
    }
    if (!this.scene || this.transitioning) return;
    if (this.input.pressed('pause') && this.sceneId !== 'title' && this.sceneId !== 'end') {
      this.input.consume('pause');
      this.input.consume('back');
      this.pause(false);
      return;
    }
    if (this.sceneId !== 'title') this.state.data.stats.playTime += dt;
    this.scene.update(dt);
  }

  pause(lockLost: boolean): void {
    this.exitLock();
    openPause(this, lockLost);
  }
  resume(): void {
    this.ui.popAll();
    this.input.reset();
    if (this.lockScene()) this.requestLock();
  }

  private frame = (t: number): void => {
    const dt = this.lastT ? (t - this.lastT) / 1000 : 1 / 60;
    this.lastT = t;
    this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    const slow = this.hitStopT > 0 ? HITSTOP.scale : 1;
    this.hitStopT = Math.max(0, this.hitStopT - dt);
    const alpha = this.loop.advance(dt * slow);
    this.renderNow(alpha, dt * slow, false);
    if (active.auto && this.pipeline && !document.hidden && this.scaler.frame(dt, active.q.minScale)) this.resize();
    this.onFrame?.(dt);
    requestAnimationFrame(this.frame);
  };

  /** Update the view and draw it. Without force, drawing (not updating) is limited to one frame per drawGap. */
  renderNow(alpha = 1, dt = 1 / 60, force = true): void {
    if (!this.scene) return;
    this.scene.render(alpha, dt * this.loop.timeScale);
    if (this.renderer && (force || performance.now() - this.lastDraw >= this.drawGap)) {
      this.renderer.info.reset();
      this.renderer.toneMappingExposure = this.scene.grade.exposure ?? 1;
      this.pipeline?.render(this.scene.three, this.scene.camera, this.scene.grade, this.scene.post, this.settings.bloom, dt);
      this.drawCalls = this.renderer.info.render.calls;
      this.lastDraw = performance.now();
    }
  }

  /**
   * Keep every compiled shader for the rest of the session. Three deletes a program once no material uses it, so without
   * this each scene change would compile the same shaders again. The set is finite: one per distinct material setup.
   */
  private keepPrograms(): void {
    for (const p of this.renderer?.info.programs ?? []) {
      if (this.kept.has(p)) continue;
      this.kept.add(p);
      p.usedTimes++;
    }
  }

  /** Change scene with a fade. Exits and disposes the old scene first. */
  async goto(id: SceneId, opts: Record<string, unknown> = {}): Promise<void> {
    const f = this.factories.get(id);
    if (!f) throw new Error('Unknown scene ' + id);
    if (this.transitioning) return;
    this.transitioning = true;
    try {
      const fadeTime = opts.instant ? 0 : TRANSITIONS.fade;
      if (this.scene) await this.ui.fade(true, fadeTime);
      this.exitLock();
      this.input.reset();
      this.keepPrograms();
      this.scene?.exit();
      this.scene = null;
      this.ui.popAll();
      setHaze(null);
      this.scaler.rest();
      const s = f(this);
      this.scene = s;
      this.sceneId = id;
      this.resize();
      await s.enter(opts);
      if (id === 'bridge' || id === 'systemMap') {
        this.state.data.scene = id;
        saveGame(this.state);
      }
      this.events.emit('scene', id);
      this.renderNow();
      void this.ui.fade(false, fadeTime);
    } finally {
      this.transitioning = false;
    }
  }
}
