import * as THREE from 'three';
import { SHUTTLE_RADIO } from '../data/dialogue/missionRadio';
import type { XZ } from '../data/layouts';
import { TOUCH } from '../data/scan';
import type { SoundId } from '../data/sounds';
import { BEACON, GATE, VAULT } from '../data/works';
import type { BoxPrim, Prim } from '../world/level';
import { Arrival } from '../world/works/arrival';
import { Beacon } from '../world/works/beacon';
import { Cores, type CoreState } from '../world/works/cores';
import { Crates } from '../world/works/crates';
import { Gates } from '../world/works/gates';
import { Vault } from '../world/works/vault';
import type { PlanetScene } from './planet';

/** Whether the works draw a piece of the level, so that the level view leaves it out. */
export const isWork = (p: Prim): boolean => p.kind === 'box' && !!p.id && (p.model === 'gate' || p.model === 'vault');

/** What answers when it is used on a planet: gates, crates, relay cores, the beacon, the vault and the shuttle coming in. */
export class PlanetWorks {
  readonly group = new THREE.Group();
  readonly gates: Gates;
  readonly crates = new Crates();
  readonly cores = new Cores();
  beacon: Beacon | null = null;
  vault: Vault | null = null;
  arrival: Arrival | null = null;
  /** False until the first step: what is done before that is how the level starts, and simply is so. */
  private live = false;
  private hand = new THREE.Vector3();

  constructor(
    private s: PlanetScene,
    private dust: number,
  ) {
    const all = s.world.level.prims, mine = all.filter(isWork) as BoxPrim[], v = mine.find((p) => p.model === 'vault'), b = all.find((p) => p.id === 'beacon');
    this.gates = new Gates(mine.filter((p) => p.model === 'gate'));
    if (v) this.group.add((this.vault = new Vault(v)).group);
    if (b?.kind === 'cyl') this.group.add((this.beacon = new Beacon(new THREE.Vector3(b.x, b.y ?? 0, b.z), b.h, this.cores.material, this.cores.geometry)).group);
    this.group.add(this.gates.group, this.crates.group, this.cores.group);
  }
  /** Sounds of the works fade with distance. */
  private hear = (id: SoundId, at: THREE.Vector3Like): void => {
    const v = Math.max(0, 1 - this.s.world.player.pos.distanceTo(at) / GATE.hear) ** 1.5;
    if (v > 0.02) this.s.game.audio.play(id, { volume: v });
  };

  openGate(id: string): void {
    if (this.s.world.openGate(id)) this.gates.open(id, !this.live, this.hear);
  }
  addCrate(id: string, at: XZ): void {
    const s = this.s, y = s.world.nav.heightAt(at.x, at.z);
    this.crates.add(id, new THREE.Vector3(at.x, y, at.z));
    s.addInteract({
      id: 'crate-' + id,
      x: at.x,
      y,
      z: at.z,
      hand: TOUCH.hand.crate,
      label: 'Refill ammo and medkits',
      enabled: () => this.crates.unlocked(id),
      onUse: () => {
        s.combat.refillAmmo();
        s.game.audio.play('pickup');
        s.game.ui.toast('Ammo and medkits refilled', 'medkit');
      },
    });
  }
  /** A relay core lying at a spot. Returns what to call when a hand goes out for it. */
  addCore(at: XZ, state: () => CoreState): () => void {
    const i = this.cores.add(new THREE.Vector3(at.x, this.s.world.nav.heightAt(at.x, at.z), at.z), state);
    return () => this.cores.take(i);
  }
  lightBeacon(): void {
    this.beacon?.light(!this.live);
  }
  /** Open the sample vault. taken is called once the samples are in hand. */
  openVault(taken: () => void): void {
    if (this.vault && this.live) this.vault.open(taken, this.hear);
    else taken();
  }
  /** Bring the shuttle in to land on a pad. */
  flyShuttleIn(x: number, z: number, yawDeg: number): void {
    const s = this.s;
    s.moveShuttle(x, z, yawDeg, !this.live);
    if (!this.live) return;
    this.arrival?.dispose();
    this.arrival = new Arrival(s.shuttle, new THREE.Vector3(x, s.level.terrain.height(x, z), z), (yawDeg * Math.PI) / 180);
    this.group.add(this.arrival.pool);
    s.game.audio.play('shuttle_thrust');
  }
  /** Whether the shuttle stands ready to be boarded. */
  get shuttleReady(): boolean {
    return !this.arrival || this.arrival.done;
  }

  update(dt: number): void {
    const s = this.s, p = s.world.player.pos, a = this.arrival;
    this.live = true;
    this.gates.update(dt, (at) => s.fx.smoke.emit(at, { x: (Math.random() - 0.5) * 0.8, y: 0.3 + Math.random() * 0.4, z: (Math.random() - 0.5) * 0.8 }, 1.3, 0.35, 1.1, 0.3, this.dust), this.hear);
    this.crates.update(dt, p, this.hear);
    this.cores.update(dt, s.commander.rig.joints.handL.getWorldPosition(this.hand));
    this.beacon?.update(dt, this.hear, (at) => s.fx.rings.add(at, BEACON.ring, BEACON.beam));
    // A second reach, into the open vault.
    if (this.vault?.update(dt, this.hear)) s.commander.use(this.vault.at.clone().add(new THREE.Vector3(0, VAULT.reach[0], VAULT.reach[1])));
    if (a?.update(dt, a.under(p), s.fx, this.dust, this.hear, () => s.radio(...SHUTTLE_RADIO.padBlocked))) s.moveShuttle(a.pad.x, a.pad.z, yawDeg(a.yaw));
  }

  dispose(): void {
    this.vault?.finish();
    for (const part of [this.gates, this.crates, this.cores, this.beacon, this.vault, this.arrival]) part?.dispose();
  }
}
const yawDeg = (rad: number): number => (rad * 180) / Math.PI;
