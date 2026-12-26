import * as THREE from 'three';
import { BRIDGE_FX, SCREEN_LOOK } from '../data/ambience';
import { BRIDGE } from '../data/layouts';
import { SoftParticles } from './fxParticles';
import { bridgeScreens } from './bridgeLayout';
import { deckShine } from './deckShine';
import { buildHologram, hologramBeam } from './hologram';
import { bowGeometry, bridgeShell } from './models/bridgeShell';
import { RACK_ROWS } from './models/bridgeStations';
import { kitMaterial } from './models/registry';
import { buildWeapon } from './models/weapons';
import { screenMaterial } from './screens';

/** Everything on the bridge that is not a station: the room itself, live screens, the hologram, dust, and the bow outside. */
export class BridgeFx {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  private dust = new SoftParticles(BRIDGE_FX.motes, true);
  private lamps: THREE.MeshBasicMaterial;
  private holo: THREE.Group;
  private acc = 0;
  constructor() {
    const B = BRIDGE, mat = kitMaterial();
    const shell = new THREE.Mesh(bridgeShell(), deckShine(kitMaterial())), bow = new THREE.Mesh(bowGeometry(), mat);
    shell.castShadow = shell.receiveShadow = true;
    this.group.add(shell, bow, this.dust.points);
    // Glass catches a faint sheen instead of hard light spots.
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), new THREE.MeshBasicMaterial({ color: SCREEN_LOOK.glass, transparent: true, opacity: SCREEN_LOOK.glassOpacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    glass.position.set(0, 2, B.viewport.z - 0.24);
    this.group.add(glass);
    for (const s of bridgeScreens()) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), screenMaterial(s.kind, s.color, s.w / s.h, this.time));
      m.position.set(s.x, s.y, s.z);
      m.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
      this.group.add(m);
    }
    this.holo = buildHologram(this.time);
    this.holo.position.set(B.mapTable.x, BRIDGE_FX.holoHeight, B.mapTable.z);
    const beam = hologramBeam(BRIDGE_FX.holoHeight - 0.95, this.time);
    beam.position.set(B.mapTable.x, 0.98, B.mapTable.z);
    this.group.add(this.holo, beam);
    // The guns the armory issues, hung on the rack.
    (['rifle', 'smg', 'pistol'] as const).forEach((id, i) => {
      const gun = buildWeapon(id);
      gun.position.set(B.halfX - 0.4, 0.9 + 1.6 * RACK_ROWS[2 - i] + 0.05, B.armory.z - 0.5);
      gun.scale.setScalar(BRIDGE_FX.gunScale);
      this.group.add(gun);
    });
    this.lamps = new THREE.MeshBasicMaterial({ color: 0xffa53a });
    const bulb = new THREE.SphereGeometry(0.07, 12, 8);
    for (const [x, y, z] of BRIDGE_FX.lamps) {
      const m = new THREE.Mesh(bulb, this.lamps);
      m.position.set(x, y, z);
      this.group.add(m);
    }
  }
  update(dt: number): void {
    const t = (this.time.value += dt), B = BRIDGE;
    this.holo.rotation.y += dt * BRIDGE_FX.holoSpin;
    this.lamps.color.set(0xffa53a).multiplyScalar(t % BRIDGE_FX.blink < 0.25 ? 5 : 0.4);
    this.acc += dt * (BRIDGE_FX.motes / 8);
    while (this.acc >= 1) {
      this.acc -= 1;
      const pos = { x: (Math.random() * 2 - 1) * (B.halfX - 0.5), y: 0.4 + Math.random() * (B.height - 0.8), z: (Math.random() * 2 - 1) * (B.halfZ - 0.5) };
      this.dust.emit(pos, { x: (Math.random() - 0.5) * 0.08, y: (Math.random() - 0.3) * 0.05, z: (Math.random() - 0.5) * 0.08 }, 8, 0.012, 0.018, 0.4, BRIDGE_FX.moteColor);
    }
    this.dust.update(dt);
  }
}
