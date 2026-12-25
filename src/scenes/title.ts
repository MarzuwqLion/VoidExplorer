import * as THREE from 'three';
import { keyText } from '../ui/keys';
import { SPACE_LOOKS } from '../data/skies';
import { buildSpaceRig } from '../world/sky';
import { GRADES } from '../data/atmosphere';
import { Scene } from './scene';
import { MenuScreen, h } from '../ui/screens';
import { openControls, openSettings } from '../ui/menus';
import { hasSave, loadGame } from '../core/save';
import { makeStarfield } from '../world/space';
import { makeStar, spaceTime } from '../world/star';
import { NAMES } from '../data/names';
import { INTRO_CARD } from '../data/dialogue/intro';
import { TRANSITIONS } from '../data/tuning';
import { buildShip } from '../world/models/ship';
import { buildPlanetMesh } from '../world/planetMesh';
import { PLANET_BY_ID, TITLE_SHOT as SHOT } from '../data/planets';

/** Title screen with the intro card. */
export class TitleScene extends Scene {
  readonly id = 'title' as const;
  grade = GRADES.title;
  private menu: MenuScreen | null = null;
  private card: HTMLElement | null = null;
  private t = 0;
  private introT = -1;
  private ship = buildShip();
  private world = new THREE.Group();

  enter(): void {
    const g = this.game;
    this.three.add(makeStarfield(2500, 1500));
    const star = makeStar(60);
    star.position.set(-560, 260, -700);
    this.three.add(star);
    const space = buildSpaceRig(g.renderer, SPACE_LOOKS.title, star.position);
    this.onExit(() => space.dispose());
    this.three.add(space.dome);
    this.three.environment = space.env;
    // The garden world below, lit from beyond its edge.
    const world = this.world, def = PLANET_BY_ID[SHOT.planet];
    world.add(buildPlanetMesh(def, new THREE.Vector3(...SHOT.light.day)));
    world.scale.setScalar(SHOT.radius / def.size);
    world.position.set(...SHOT.at);
    this.three.add(world);
    const L = SHOT.light, rim = new THREE.DirectionalLight(L.rim.color, L.rim.power);
    rim.position.copy(star.position).normalize();
    const key = new THREE.DirectionalLight(L.key.color, L.key.power), fill = new THREE.DirectionalLight(L.fill.color, L.fill.power);
    key.position.set(...L.key.from);
    fill.position.set(...L.fill.from);
    this.three.add(rim, key, fill);
    this.three.environmentIntensity = L.nebula;
    this.ship.scale.setScalar(0.08);
    this.three.add(this.ship);
    this.camera.fov = 55;
    this.camera.position.set(0, 0, 0);
    this.camera.lookAt(0, 0, -40);
    this.game.audio.setAmbient('space_drone');
    const saved = hasSave();
    this.menu = new MenuScreen(
      g.ui.modal,
      NAMES.game.toUpperCase(),
      [
        { label: 'New game', id: 'new', action: () => this.startIntro() },
        { label: 'Continue', id: 'continue', disabled: !saved, action: () => this.continueGame() },
        { label: 'Controls', id: 'controls', action: () => openControls(g) },
        { label: 'Settings', id: 'settings', action: () => openSettings(g) },
      ],
      undefined,
      { big: true, dim: false, sub: NAMES.corps },
    );
    this.menu.el.dataset.screen = 'title';
    this.menu.el.classList.add('title-screen');
    g.ui.push(this.menu);
    this.onExit(() => this.card?.remove());
  }

  private startIntro(): void {
    const g = this.game;
    g.ui.popAll();
    this.menu = null;
    g.state.reset();
    g.fillScreen();
    g.audio.play('ui_confirm');
    this.introT = 0;
    const c = h('div', 'card interactive', undefined, g.ui.overlay);
    c.dataset.screen = 'intro';
    INTRO_CARD.forEach((line, i) => {
      const p = h('p', '', line, c);
      p.style.animationDelay = i * 2.2 + 's';
    });
    keyText('[' + g.input.glyph('confirm') + ']' + (g.input.lastDevice === 'touch' ? ' to skip' : ' or click to skip'), h('div', 'skip', undefined, c));
    c.addEventListener('click', () => this.finishIntro());
    this.card = c;
  }
  private finishIntro(): void {
    if (this.introT < 0) return;
    this.introT = -1;
    void this.game.goto('bridge', { fresh: true });
  }
  private continueGame(): void {
    const g = this.game;
    if (!loadGame(g.state)) return;
    g.fillScreen();
    void g.goto(g.state.data.scene === 'systemMap' ? 'systemMap' : 'bridge');
  }

  update(dt: number): void {
    this.t += dt;
    if (this.introT >= 0) {
      this.introT += dt;
      const inp = this.game.input;
      if (inp.pressed('confirm') || inp.pressed('back') || this.introT > TRANSITIONS.introCard) this.finishIntro();
    }
  }

  render(_a: number, dt: number): void {
    spaceTime.value += dt;
    const k = this.introT >= 0 ? Math.min(1, this.introT / TRANSITIONS.introCard) : 0;
    // Leaving the intro, the ship pulls away along its heading.
    const s = SHOT.ship, run = k * k * SHOT.run, sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
    this.ship.position.set(s.x - sin * run, s.y + Math.sin(this.t * 0.3) * 0.12, s.z - cos * run);
    this.ship.rotation.set(s.pitch, s.yaw, s.roll + Math.sin(this.t * 0.4) * 0.02);
    this.world.rotation.y += dt * SHOT.spin;
    this.camera.rotation.y += Math.sin(this.t * 0.1) * 0.00005 * dt;
  }
}
