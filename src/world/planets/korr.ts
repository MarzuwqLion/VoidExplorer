import * as THREE from 'three';
import type { PlanetLevel } from '../../missions/types';
import { KORR } from '../../data/layouts';
import { fbm } from '../../core/rng';
import { MESAS, MESA_EDGE } from '../../data/ambience';
import { edgeBlend, mesaHeight } from '../outerLand';
import { KORR_ROADS, KORR_TRAILS, WORN } from '../../data/tracks';
import { KORR_PAINT } from '../../data/markings';
import { SEED, RAMP, MESA, CANYON, BASIN, LOOKOUT_CAP, ALLEY, DOOR_POCKET, ALCOVES, FLATS, segDist, polyDist, canyonHw, korrProps } from './korrProps';

const P = KORR.places;
const SNOW = 0xe4ecf6;

function rectDist(x: number, z: number, r: [number, number, number, number]): number {
  const dx = Math.max(r[0] - x, 0, x - r[1]), dz = Math.max(r[2] - z, 0, z - r[3]);
  return Math.hypot(dx, dz);
}
function ss(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
/** Terraced canyon-wall profile: ~72 degree faces with narrow frost ledges every ~9 m. */
function cliff(d: number): number {
  const band = 4.2, n = Math.floor(d / band), f = d - n * band;
  return n * 9.3 + (f < 3 ? f * 3 : 9 + (f - 3) * 0.25);
}

interface Dists {
  flat: number;
  rough: number;
  mesa: number;
  /** Position along the LZ ramp and lateral distance beyond its half width. */
  t: number;
  lat: number;
}
const D: Dists = { flat: 0, rough: 0, mesa: 0, t: 0, lat: 0 };
function dists(x: number, z: number): Dists {
  let f = Infinity;
  for (const r of FLATS) f = Math.min(f, rectDist(x, z, r));
  let r = polyDist(x, z, CANYON) - canyonHw(x, z);
  r = Math.min(r, Math.hypot(x - BASIN.x, z - BASIN.z) - BASIN.r);
  r = Math.min(r, segDist(x, z, LOOKOUT_CAP.a, LOOKOUT_CAP.b) - LOOKOUT_CAP.r);
  r = Math.min(r, polyDist(x, z, ALLEY) - 3.4, segDist(x, z, DOOR_POCKET.a, DOOR_POCKET.b) - DOOR_POCKET.r);
  for (const a of ALCOVES) r = Math.min(r, segDist(x, z, a.p, a.end) - a.r);
  const vx = x - RAMP.a.x, vz = z - RAMP.a.z;
  D.flat = f;
  D.rough = r;
  D.mesa = Math.hypot(x - MESA.x, z - MESA.z) - MESA.r;
  D.t = vx * RAMP.u.x + vz * RAMP.u.z;
  D.lat = Math.abs(vx * RAMP.u.z - vz * RAMP.u.x) - RAMP.hw;
  return D;
}
/** Distance outside every walkable region (0 inside). */
function regionDist(x: number, z: number): number {
  const d = dists(x, z);
  const ramp = d.t >= 0 && d.t <= RAMP.len ? d.lat : Infinity;
  return Math.max(0, Math.min(d.flat, d.rough, d.mesa, ramp));
}

/** Seeded canyon terrain: a high rim carved down to the mesa, the canyon floor and the flat mine floors. */
function height(x: number, z: number): number {
  const d = dists(x, z);
  const j = Math.min(d.flat, d.rough, d.mesa) > 0 ? 1.4 * fbm(x * 0.2, z * 0.2, SEED + 3, 2) : 0;
  const rough = 0.32 * (fbm(x * 0.06, z * 0.06, SEED, 3) - 0.5);
  let h = Math.min(cliff(Math.max(0, d.flat - j)), rough + cliff(Math.max(0, d.rough - j)), P.lz.h + cliff(Math.max(0, d.mesa - j)));
  if (h > 26) h = Math.min(h, 27 + 12 * fbm(x * 0.012, z * 0.012, SEED + 2, 3));
  // LZ ramp: a causeway (cut where the ground is higher) falling from the mesa edge to the canyon floor.
  if (d.t > -3 && d.t < RAMP.len + 1) {
    const top = RAMP.top * (1 - Math.min(1, Math.max(0, d.t / RAMP.len)));
    const c = cliff(Math.max(0, d.lat));
    h = Math.min(Math.max(h, top - c), top + c);
  }
  // Ledge ramps: a steep-sided wedge just under each ramp prim.
  for (const a of ALCOVES) {
    const vx = x - a.foot.x, vz = z - a.foot.z, t = vx * a.u.x + vz * a.u.z;
    if (t < -1 || t > a.len + 3.5) continue;
    const lat = Math.abs(vx * a.u.z - vz * a.u.x) - 1.1;
    h = Math.max(h, a.y * Math.min(1, Math.max(0, t / a.len)) - 0.08 - cliff(Math.max(0, lat)));
  }
  // Lookout platform: an 8 m square raised to +1 with a straight 12 degree apron.
  const L = P.lookout;
  const qx = Math.max(Math.abs(x - L.x) - 4, 0), qz = Math.max(Math.abs(z - L.z) - 4, 0), q = Math.hypot(qx, qz);
  if (q < 4.5) h = Math.max(h, L.h * (1 - q / 4.5));
  return h;
}

const C = {
  ground: new THREE.Color(0x55504e), ground2: new THREE.Color(0x67584f), rust: new THREE.Color(0x94583f), rustDark: new THREE.Color(0x643a2b),
  ash: new THREE.Color(0x4a4140),
};
/** Drifted snow against bare gravel. */
const drift = (x: number, z: number): number => ss(0.42, 0.6, fbm(x * 0.05 + 3, z * 0.05, SEED + 9, 3) + 0.12 * (fbm(x * 0.4, z * 0.4, SEED + 11, 2) - 0.5));
/** How far trucks have worn the snow through, 0 to 1. */
const worn = (x: number, z: number): number => 1 - ss(WORN.half, WORN.half + WORN.edge, Math.min(...KORR_ROADS.map((r) => polyDist(x, z, r))) + 1.6 * (fbm(x * 0.3, z * 0.3, SEED + 13, 2) - 0.5));
/** The bare ground; the terrain material lays the snow over it. */
function color(x: number, z: number, h: number, slope: number): THREE.Color {
  const n = fbm(x * 0.08, z * 0.08, SEED + 7, 3);
  if (slope > 0.18 || h > 2.5) return C.rustDark.clone().lerp(C.rust, 0.5 + 0.5 * Math.sin(h * 0.42 + n * 4)).lerp(C.ash, ss(0.52, 0.72, n) * 0.6);
  return C.ground.clone().lerp(C.ground2, n);
}

/** How much bare gravel, snow and rock shows. */
function mix(x: number, z: number, h: number, slope: number): [number, number, number] {
  const rock = ss(0.18, 0.34, slope);
  const snow = h > 2.5 ? 1 : drift(x, z) * (1 - WORN.share * worn(x, z));
  return [(1 - snow) * (1 - rock), snow * (1 - rock), rock];
}

/** The high desert beyond the mine: stepped mesas and buttes over a snowfield. */
function outer(x: number, z: number, near: number, far: number): number {
  const n = fbm(x * 0.007 - 5, z * 0.007 + 8, SEED + 41, 4), mesa = mesaHeight(n, MESAS.korr);
  const land = 22 + mesa * ss(24, 120, far) + MESAS.korr.roll * fbm(x * 0.03, z * 0.03, SEED + 42, 3) + far * 0.04, k = edgeBlend(near, land, far, fbm(x * MESA_EDGE.wander - 2, z * MESA_EDGE.wander + 6, SEED + 43, 2));
  return near + (land - near) * k;
}

/** Korr, mission "Cold Seam": a frozen canyon from the mesa LZ (south-west) to the mine's loading dock (north-east). */
export function korrLevel(): PlanetLevel {
  return {
    id: 'korr',
    terrain: { min: -110, max: 110, step: 1, height, color, layers: ['gravel', 'snow', 'rock'], mix, skirt: 300, outer, snow: SNOW },
    navGround: (x, z) => (regionDist(x, z) < 1.5 ? height(x, z) : null),
    prims: korrProps(height),
    spawn: { ...KORR.spawn },
    shuttle: { ...KORR.shuttle },
    ambient: 'korr_wind',
    footstep: 'footstep_snow',
    inside: (x, z) => Math.abs(x) < 108 && Math.abs(z) < 108 && regionDist(x, z) < 3,
    weather: 'snow',
    roads: KORR_ROADS,
    trails: KORR_TRAILS,
    snowAt: (x, z) => mix(x, z, height(x, z), 0)[1],
    rockTop: { color: SNOW, cover: true },
    lamps: KORR.lamps,
    paint: KORR_PAINT,
  };
}
