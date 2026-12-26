import * as THREE from 'three';
import { SPACE_LOOKS } from '../data/skies';
import { buildSpaceRig } from '../world/sky';
import { GRADES } from '../data/atmosphere';
import { Scene } from './scene';
import { fillComms } from '../ui/hud';
import { icon } from '../ui/icons';
import { keyText } from '../ui/keys';
import { display } from '../ui/lettering';
import { MapSim } from './mapSim';
import { MapCloseup } from './mapCloseup';
import { MapMarkers, OrbitLine, landingRing } from './mapMarkers';
import { PLANETS, PLANET_BY_ID, STAR, BELT, type PlanetDef } from '../data/planets';
import { MAP, MAP_LOOK } from '../data/systemMap';
import { TRANSITIONS } from '../data/tuning';
import { speakerName, type MissionPlanet } from '../data/names';
import { MAP_RADIO } from '../data/dialogue/radio';
import { buildPlanetMesh } from '../world/planetMesh';
import { buildShip, setEngines } from '../world/models/ship';
import { buildShuttle, rigShuttle } from '../world/models/shuttle';
import { makeStarfield } from '../world/space';
import { makeStar, spaceTime } from '../world/star';
import { ShipTrail } from '../world/shipTrail';
import { DustDisc } from '../world/dustDisc';
import { asteroid } from '../world/flora/rocks';
import { surface } from '../world/surfaces';
import { SurveyPanel, planetPanelData, type PanelData } from '../ui/surveyPanel';
import { h } from '../ui/screens';
import { Rng } from '../core/rng';

type Phase = 'fly' | 'landing' | 'takeoff';

/** The steerable system map. */
export class SystemMapScene extends Scene {
  readonly id = 'systemMap' as const;
  grade = GRADES.systemMap;
  readonly sim = new MapSim();
  private planets = new Map<string, THREE.Group>();
  private ship = buildShip();
  private shuttle = buildShuttle();
  private trail = new ShipTrail();
  private dust = new DustDisc();
  private zoom = MAP.zoomStart;
  private panel!: SurveyPanel;
  private hudEl!: HTMLElement;
  private help!: HTMLElement;
  private markers!: MapMarkers;
  private orbits = new Map<string, OrbitLine>();
  private warn!: HTMLElement;
  private hold!: HTMLElement;
  private comms!: HTMLElement;
  private commsT = 0;
  private phase: Phase = 'fly';
  private phaseT = 0;
  private target: PlanetDef | null = null;
  private card: HTMLElement | null = null;
  private belt!: THREE.InstancedMesh;
  private closeup!: MapCloseup;
  private wasSunWarn = false;
  private bank = 0;
  private px = new THREE.Vector2(1, 1);
  private lastHeading = 0;

  enter(opts: Record<string, unknown>): void {
    const g = this.game;
    const st = g.state.data;
    this.sim.clock = st.stats.playTime;
    st.surveyed.forEach((s) => this.sim.surveyed.add(s));
    if (st.ship.x || st.ship.z) {
      this.sim.x = st.ship.x;
      this.sim.z = st.ship.z;
      this.sim.heading = st.ship.heading;
    }
    const space = buildSpaceRig(g.renderer, SPACE_LOOKS.map, new THREE.Vector3(0, 0, -1));
    this.onExit(() => space.dispose());
    space.dome.renderOrder = -1;
    this.three.add(space.dome);
    this.three.environment = space.env;
    this.three.environmentIntensity = 0.5;
    this.three.add(makeStarfield(3000, 2500, 3));
    this.three.add(makeStar(STAR.radius));
    const sunLight = new THREE.PointLight(0xffd0a0, 3.2, 0, 0);
    this.three.add(sunLight);
    // The planets light themselves; these reach the ship, the shuttle and the belt.
    const key = new THREE.DirectionalLight(MAP_LOOK.key, MAP_LOOK.keyPower);
    key.position.set(...MAP_LOOK.keyFrom);
    this.three.add(key);
    for (const p of PLANETS) {
      const mesh = buildPlanetMesh(p, { renderer: g.renderer, as: 'map' });
      this.planets.set(p.id, mesh);
      this.three.add(mesh);
      const orbit = new OrbitLine(p);
      this.orbits.set(p.id, orbit);
      this.three.add(orbit.line);
      if (p.landing.viable) mesh.add(landingRing(p.size));
    }
    this.three.add(this.dust.group);
    // The Shoal.
    const r = new Rng(42);
    this.belt = new THREE.InstancedMesh(asteroid(2, 2), surface('rock', { color: 0x7a7068, scale: 0.4 }), BELT.rocks);
    const m = new THREE.Matrix4();
    for (let i = 0; i < BELT.rocks; i++) {
      const a = r.next() * Math.PI * 2, rad = r.range(BELT.inner, BELT.outer);
      const s = r.range(0.3, 1.4);
      m.compose(new THREE.Vector3(Math.cos(a) * rad, r.range(-2, 2), Math.sin(a) * rad), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.next() * 3, r.next() * 3, 0)), new THREE.Vector3(s, s * 0.7, s));
      this.belt.setMatrixAt(i, m);
    }
    this.three.add(this.belt);
    this.ship.scale.setScalar(MAP.shipScale);
    this.three.add(this.ship);
    this.three.add(this.trail.points);
    this.shuttle.scale.setScalar(0.12);
    this.shuttle.visible = false;
    rigShuttle(this.shuttle, 1, 1);
    this.three.add(this.shuttle);
    this.camera.far = 6000;
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    // UI.
    const ui = g.ui.hud;
    this.panel = new SurveyPanel(ui);
    this.hudEl = h('div', 'map-hud', undefined, ui);
    this.warn = h('div', 'map-warn', undefined, ui);
    icon('warning', this.warn);
    h('span', '', 'Too close to the star', this.warn);
    this.hold = h('div', 'map-hold', undefined, ui);
    h('i', '', undefined, this.hold);
    this.comms = h('div', 'hud-comms map-comms', undefined, ui);
    const help = (this.help = h('div', 'map-help', '', ui));
    let shown = '';
    const glyphs = () => {
      const i = g.input, pad = i.lastDevice === 'pad';
      if (shown === i.lastDevice) return;
      shown = i.lastDevice;
      help.innerHTML = '';
      const rows: [string, string][] = [
        [pad ? '[Left stick]' : '[W][A][S][D]', 'Steer'],
        ['[' + i.glyph('boost') + ']', 'Boost'],
        [pad ? '[Right stick]' : '[Wheel]', 'Zoom'],
        [i.glyph('returnBridge').replace(/^Hold (.+)$/, 'Hold [$1]'), 'Return to bridge'],
      ];
      for (const [k, what] of rows) {
        keyText(k, help);
        h('span', '', what, help);
      }
    };
    glyphs();
    const glyphTimer = setInterval(glyphs, 1000);
    this.markers = new MapMarkers(g.ui.world);
    this.closeup = new MapCloseup(this.panel.canvas);
    this.onExit(() => {
      clearInterval(glyphTimer);
      this.panel.destroy();
      [this.hudEl, this.warn, this.hold, this.comms, help, this.card].forEach((e) => e?.remove());
      this.markers.dispose();
      this.closeup.dispose();
    });
    g.audio.setAmbient('space_drone');
    g.audio.setTension(0);
    const from = opts.fromPlanet as string | undefined;
    if (from) {
      this.sim.placeBeside(from);
      this.phase = 'takeoff';
      this.phaseT = 0;
      this.target = PLANET_BY_ID[from];
      this.zoom = 60;
    } else if (opts.fromBridge) this.radio(...MAP_RADIO.arrive);
    this.syncSurvey();
    this.api.teleportShipTo = (id) => {
      this.sim.placeBeside(id);
      this.syncSurvey();
    };
    this.api.info = () => this.info();
    this.api.completeObjective = () => this.land();
  }

  private info(): Record<string, unknown> {
    return {
      x: this.sim.x,
      z: this.sim.z,
      speed: this.sim.speed,
      near: this.sim.near,
      panel: this.panel.current ? { name: this.panel.current.name, className: this.panel.current.className, landing: this.panel.current.landing.text, canLand: this.canLand() } : null,
      surveyed: this.surveyedCount(),
      phase: this.phase,
      zoom: this.zoom,
      planets: Object.fromEntries(PLANETS.map((p) => [p.id, this.sim.planetPos(p)])),
    };
  }
  private surveyedCount(): number {
    return this.game.state.data.surveyed.filter((s) => PLANET_BY_ID[s]).length;
  }
  private syncSurvey(): void {
    for (const s of this.sim.surveyed) this.game.state.survey(s);
  }
  private radio(speaker: string, text: string): void {
    fillComms(this.comms, speakerName(speaker), text);
    this.comms.classList.add('on');
    this.commsT = 5;
  }
  private canLand(): boolean {
    const p = this.sim.near ? PLANET_BY_ID[this.sim.near] : null;
    return !!p && p.landing.viable && !this.game.state.data.missions[p.landing.mission!];
  }
  private panelFor(id: string | null): PanelData | null {
    if (!id) return null;
    if (id === STAR.id) return { id, name: STAR.name, className: STAR.className, rows: STAR.stats, note: STAR.note, landing: { kind: 'none', text: '' } };
    if (id === BELT.id) return { id, name: BELT.name, className: BELT.className, rows: BELT.stats, note: BELT.note, landing: { kind: 'none', text: '' } };
    const p = PLANET_BY_ID[id];
    return planetPanelData(p, !!p.landing.mission && this.game.state.data.missions[p.landing.mission]);
  }

  private land(): void {
    if (!this.canLand() || this.phase !== 'fly') return;
    const g = this.game;
    this.target = PLANET_BY_ID[this.sim.near!];
    this.phase = 'landing';
    this.phaseT = 0;
    g.landingSnapshot = g.state.snapshot();
    g.audio.play('shuttle_thrust');
    this.saveShip();
  }
  private saveShip(): void {
    const s = this.game.state.data.ship;
    s.x = this.sim.x;
    s.z = this.sim.z;
    s.heading = this.sim.heading;
  }

  update(dt: number): void {
    const g = this.game;
    const input = g.input;
    if (this.commsT > 0 && (this.commsT -= dt) <= 0) this.comms.classList.remove('on');
    for (const e of [this.hudEl, this.help]) e.classList.toggle('away', this.phase !== 'fly');
    if (this.phase !== 'fly') {
      this.panel.show(null, '');
      this.phaseT += dt;
      this.sim.clock += dt;
      if (this.phase === 'landing' && this.phaseT >= TRANSITIONS.landing) {
        this.phase = 'fly';
        void g.goto('planet', { planet: this.target!.landing.mission as MissionPlanet });
      }
      if (this.phase === 'takeoff' && this.phaseT >= TRANSITIONS.takeoff) {
        this.phase = 'fly';
        this.radio(...MAP_RADIO.takeoff);
      }
      return;
    }
    const res = this.sim.step(dt, input.move, input.down('boost'));
    if (res.newlySurveyed) {
      g.state.survey(res.newlySurveyed);
      const n = this.surveyedCount();
      if (n === 1) this.radio(...MAP_RADIO.firstSurvey);
      else if (n === 15) this.radio(...MAP_RADIO.surveyedAll);
      else if (res.newlySurveyed === 'goliath') this.radio(...MAP_RADIO.goliath);
      g.audio.play('scan_sweep');
      g.audio.play('scan_chime');
      g.ui.toast('Surveyed: ' + PLANET_BY_ID[res.newlySurveyed].name, 'planet');
    }
    if (res.boundary) this.radio(...MAP_RADIO.boundary);
    if (res.sunWarn && !this.wasSunWarn) {
      this.radio(...MAP_RADIO.sun);
      g.audio.play('warning');
    }
    this.wasSunWarn = res.sunWarn;
    this.warn.style.display = res.sunWarn ? 'flex' : 'none';
    if (input.pressed('boost')) {
      g.audio.play('ship_boost');
      if (!g.state.flag('heardBoost')) {
        g.state.setFlag('heardBoost');
        this.radio(...MAP_RADIO.boost);
      }
    }
    // Zoom.
    if (input.pressed('zoomIn')) this.zoom /= MAP.zoomStep;
    if (input.pressed('zoomOut')) this.zoom *= MAP.zoomStep;
    if (Math.abs(input.padLook.y) > 0.1) this.zoom *= Math.pow(1.8, -input.padLook.y * dt);
    this.zoom = Math.max(MAP.zoomMin, Math.min(MAP.zoomMax, this.zoom));
    // Panels and landing.
    this.panel.show(this.panelFor(this.sim.near), input.glyph('land'));
    if (this.canLand() && input.pressed('land')) {
      input.consume('land');
      this.land();
    }
    // Return to bridge (hold).
    const held = input.held('returnBridge');
    this.hold.style.display = held > 0 ? 'block' : 'none';
    (this.hold.firstElementChild as HTMLElement).style.width = Math.min(100, (held / MAP.returnHold) * 100) + '%';
    if (held >= MAP.returnHold) {
      this.saveShip();
      void g.goto('bridge');
    }
    this.showSurveyed(this.surveyedCount());
    this.saveShip();
  }

  render(_alpha: number, dt: number): void {
    spaceTime.value += dt;
    const s = this.sim;
    for (const p of PLANETS) {
      const m = this.planets.get(p.id)!;
      const q = s.planetPos(p);
      m.position.set(q.x, q.y, q.z);
      this.orbits.get(p.id)!.follow(m.position);
      // Keep distant planets readable: never smaller than a minimum on-screen size.
      const camDist = this.camera.position.distanceTo(m.position) || 1;
      m.scale.setScalar(Math.min(MAP.planetMaxInflate, Math.max(1, (MAP.planetMinAngle * camDist) / p.size)));
      this.dust.cast(p.id, q.x, q.z, p.size * m.scale.x);
      const surf = m.getObjectByName('surface');
      if (surf) surf.rotation.y += dt * 0.15;
      const mk = m.getObjectByName('marker');
      if (mk) mk.visible = this.phase === 'fly' && !this.game.state.data.missions[p.landing.mission!];
    }
    this.belt.rotation.y += dt * 0.002;
    this.ship.position.set(s.x, 0, s.z);
    this.ship.rotation.y = s.heading;
    const throttle = this.phase === 'fly' ? Math.min(1, s.speed / MAP.cruise) : 0;
    setEngines(this.ship, MAP_LOOK.idleBurn + (1 - MAP_LOOK.idleBurn) * throttle);
    // Lean into turns, and stay visible when the view is pulled far out.
    this.bank += (THREE.MathUtils.clamp(this.turn(s.heading) * MAP_LOOK.bankPerTurn, -MAP_LOOK.bankMax, MAP_LOOK.bankMax) - this.bank) * Math.min(1, dt * 5);
    this.ship.rotation.z = this.bank;
    this.ship.scale.setScalar(MAP.shipScale * Math.max(1, this.zoom / MAP_LOOK.shipKeep));
    this.trail.update(dt, this.ship, throttle);
    // Camera.
    let target = new THREE.Vector3(s.x, 0, s.z);
    let zoom = this.zoom;
    const tilt = (MAP.tilt * Math.PI) / 180;
    if (this.phase !== 'fly' && this.target) {
      const q = s.planetPos(this.target);
      const pp = new THREE.Vector3(q.x, q.y, q.z);
      const k = Math.min(1, this.phaseT / (this.phase === 'landing' ? TRANSITIONS.landing : TRANSITIONS.takeoff));
      const e = k * k * (3 - 2 * k);
      this.shuttle.visible = true;
      const shipP = new THREE.Vector3(s.x, 0, s.z);
      if (this.phase === 'landing') {
        this.shuttle.position.lerpVectors(shipP, pp, e);
        target = shipP.clone().lerp(pp, e);
        zoom = 40 - 28 * e;
        if (this.phaseT > 1.2 && !this.card) this.showCard();
      } else {
        this.shuttle.position.lerpVectors(pp, shipP, e);
        target = pp.clone().lerp(shipP, e);
        zoom = 18 + 30 * e;
        this.shuttle.visible = k < 0.97;
      }
      // Look away from the goal: the nose is on the -z side.
      this.shuttle.lookAt(this.phase === 'landing' ? pp : shipP);
      this.shuttle.rotateY(Math.PI);
    } else this.shuttle.visible = false;
    this.camera.position.set(target.x, target.y + zoom * Math.sin(tilt), target.z + zoom * Math.cos(tilt));
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    OrbitLine.view(window.innerWidth, window.innerHeight);
    const buf = this.game.renderer?.getDrawingBufferSize(this.px) ?? this.px;
    this.dust.update(dt, target, zoom, buf.y);
    const st = this.game.state;
    this.markers.update(this.camera, this.planets, s, this.zoom, this.phase === 'fly', (p) => !!p.landing.mission && st.missionsDone() < 2 && !st.data.missions[p.landing.mission]);
    this.closeup.render(this.panel.current?.id, dt);
  }

  private shownCount = -1;
  private showSurveyed(n: number): void {
    if (n === this.shownCount) return;
    this.shownCount = n;
    this.hudEl.innerHTML = '';
    h('div', '', 'Surveyed ' + n + ' / ' + PLANETS.length, this.hudEl);
    const pips = h('div', 'pips', undefined, this.hudEl);
    PLANETS.forEach((_, i) => h('i', i < n ? 'on' : '', undefined, pips));
  }

  /** Heading change since the last frame, wrapped to half a turn. */
  private turn(heading: number): number {
    const d = Math.atan2(Math.sin(heading - this.lastHeading), Math.cos(heading - this.lastHeading));
    this.lastHeading = heading;
    return d;
  }

  private showCard(): void {
    const p = this.target!;
    this.card = h('div', 'card', undefined, this.game.ui.overlay);
    this.card.dataset.screen = 'missionCard';
    display('div', p.landing.missionName ?? '', this.card);
    h('p', 'where', p.name, this.card).style.animationDelay = '0.5s';
  }
}
