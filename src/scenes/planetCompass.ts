import type { PlanetScene } from './planet';
import type { CompassMarker } from '../ui/compass';
import { HARVEST } from '../data/tuning';

/** Compass bearing in degrees: 0 = north (-Z), 90 = east (+X). */
export function bearing(fx: number, fz: number, tx: number, tz: number): number {
  const b = (Math.atan2(tx - fx, -(tz - fz)) * 180) / Math.PI;
  return (b + 360) % 360;
}

/** What the compass shows: the objective, resource nodes nearby (all biomass if Varga shared her survey) and the last stragglers of a fight. */
export function compassMarkers(s: PlanetScene): CompassMarker[] {
  const p = s.world.player.pos, o = s.mission.objective(), out: CompassMarker[] = [];
  if (o.target) out.push({ bearing: bearing(p.x, p.z, o.target.x, o.target.z), kind: 'obj', dist: Math.hypot(o.target.x - p.x, o.target.z - p.z) });
  const allBio = s.game.state.flag('amara_varga_biomass');
  for (const n of s.nodes.values()) {
    if (n.done) continue;
    const d = Math.hypot(n.def.x - p.x, n.def.z - p.z);
    if (d <= HARVEST.compassRange || (allBio && n.def.type === 'biomass')) out.push({ bearing: bearing(p.x, p.z, n.def.x, n.def.z), kind: n.def.type });
  }
  for (const enc of s.director.encounters) {
    if (!s.director.isActive(enc.id)) continue;
    const left = s.director.enemies.filter((e) => e.alive && e.encounter === enc.id && !e.mem.flee);
    if (left.length && left.length <= 2) for (const e of left) out.push({ bearing: bearing(p.x, p.z, e.pos.x, e.pos.z), kind: 'enemy' });
  }
  return out;
}
