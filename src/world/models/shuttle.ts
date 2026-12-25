import * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import { Kit } from './kit';
import { kitMaterial } from './registry';
import { plumes, setPlumes, type Burn } from './plume';

const HULL: Finish = { color: 0xd9dcd8, surf: 'panel', rough: 0.45, metal: 0.25 };
const GREY: Finish = { color: 0x7c868c, surf: 'panel', rough: 0.5 };
const DARK: Finish = { color: 0x262c31, surf: 'metal', rough: 0.55 };
const STEEL: Finish = { color: 0x98a0a6, surf: 'metal' };
const AMBER: Finish = { color: 0xe0902a, surf: 'paint' };
const GLASS: Finish = { color: 0x0e2233, surf: 'skin', rough: 0.06, metal: 0.6 };
const LAMP: Finish = { color: 0xffa53a, surf: 'skin', glow: 4 };
const HOLD: Finish = { color: 0xffd9a0, surf: 'skin', glow: 2.2 };

/** Rear ramp: hinge height and depth, and how steeply it lies when lowered (rad). */
const RAMP = { y: 0.98, z: 3.86, slope: 0.33 };

/** Dropship about 9 m long: faceted cabin, stub wings with four tilting thrusters, lit hold and a lowered rear ramp. Nose points -Z. */
export function buildShuttle(): THREE.Group {
  const g = new THREE.Group(), k = new Kit(), L = 7.4;
  g.name = 'shuttle';
  // Cabin: side profile extruded across the hull (outline is z, y), with a narrower upper deck.
  k.prism(HULL, [[-5.3, 1.35], [-4.9, 0.95], [3.55, 0.8], [3.75, 1.1], [3.6, 3.1], [2.9, 3.42], [-2.5, 3.42], [-4.3, 2.55], [-5.35, 1.8]], 2.9, { bevel: 0.16 });
  k.prism(GREY, [[-3.4, 0.98], [3.5, 0.72], [3.68, 1.2], [3.4, 2.55], [-2.9, 2.55], [-3.9, 1.7]], 3.5, { bevel: 0.22 });
  k.prism({ ...DARK, surf: 'panel' }, [[-1.9, 3.3], [3.0, 3.3], [2.7, 3.72], [-1.3, 3.72]], 1.7, { bevel: 0.08 });
  // Cockpit glass: a raked windscreen in four panes with frames.
  for (const s of [-1, 1]) {
    k.box(GLASS, s * 0.62, 2.93, -3.55, 1.12, 0.05, 1.62, 0.02, [0.452, 0, 0]);
    k.box(GLASS, s * 1.47, 2.42, -3.45, 0.05, 0.5, 1.2, 0.02, [0.18, 0, 0]);
    k.box(GLASS, s * 0.55, 1.66, -5.36, 0.8, 0.26, 0.06, 0.02, [0.06, 0, 0]);
  }
  k.box(DARK, 0, 2.97, -3.55, 0.09, 0.08, 1.7, 0.02, [0.452, 0, 0]);
  // Colour bands, hatches, seams and running lights down the sides.
  for (const s of [-1, 1]) {
    k.box(AMBER, s * 1.47, 2.86, 0.6, 0.05, 0.16, 5.6, 0.015).box(AMBER, s * 1.76, 1.42, 0.2, 0.04, 0.1, 5.4, 0.012);
    k.box(HULL, s * 1.76, 1.95, -0.9, 0.08, 1.0, 1.0, 0.04).box(DARK, s * 1.79, 1.95, -0.9, 0.06, 0.8, 0.8, 0.04).box({ ...HULL, color: 0xc4c9c6 }, s * 1.8, 1.95, -0.9, 0.07, 0.7, 0.7, 0.03).box(LAMP, s * 1.84, 2.1, -0.9, 0.02, 0.05, 0.3, 0.005);
    k.vent(STEEL, s * 1.77, 1.95, 2.6, 0.8, 0.5, (s * Math.PI) / 2);
    k.box(LAMP, s * 1.5, 3.06, -1.9, 0.06, 0.08, 0.5, 0.015);
    // Skid gear.
    for (const z of [-2.5, 2.2]) k.pipe(STEEL, [[s * 1.1, 0.95, z], [s * 1.5, 0.22, z]], 0.075).pipe(DARK, [[s * 1.1, 0.95, z + 0.5], [s * 1.5, 0.24, z + 0.05]], 0.045);
    k.box(DARK, s * 1.5, 0.12, -0.15, 0.3, 0.16, 6.0, 0.06).box(STEEL, s * 1.5, 0.2, -3.05, 0.26, 0.12, 0.5, 0.05, [0.5, 0, 0]);
    // Wing stubs carry a thruster at each end.
    k.prism(HULL, [[-3.0, 2.35], [-1.7, 2.28], [-1.8, 2.72], [-2.7, 2.72]], 1.4, { x: s * 2.0, bevel: 0.06 }).prism(HULL, [[1.6, 2.28], [3.1, 2.35], [2.9, 2.78], [1.8, 2.78]], 1.4, { x: s * 2.0, bevel: 0.06 });
  }
  // Rear: frame, lit hold with a bench and nets, tail lights.
  k.box(DARK, 0, 2.0, 3.72, 2.3, 1.9, 0.12, 0.04).box({ color: 0x14181b, surf: 'deck' }, 0, 1.96, 3.78, 1.98, 1.62, 0.04, 0.02).box(HOLD, 0, 2.68, 3.82, 1.5, 0.07, 0.03, 0.01);
  for (const s of [-1, 1]) k.box(HOLD, s * 0.9, 1.9, 3.82, 0.05, 1.2, 0.03, 0.01).box({ color: 0x8a5a2c, surf: 'cloth' }, s * 0.62, 1.55, 3.82, 0.34, 0.6, 0.05, 0.03).box({ ...LAMP, color: 0xff4030 }, s * 1.3, 2.95, 3.66, 0.2, 0.1, 0.06, 0.02);
  // Dorsal kit: intake, dish, antenna and a hazard stripe.
  k.box(DARK, 0, 3.8, 2.0, 0.9, 0.24, 1.2, 0.06).vent(STEEL, 0, 3.6, 2.98, 1.2, 0.3).cyl(HULL, 0.45, 3.86, -0.6, 0.34, 0.12, { top: 0.4, seg: 20 }).pipe(STEEL, [[-0.5, 3.7, -0.9], [-0.55, 4.7, -0.75]], 0.018).ball({ ...LAMP, color: 0xff5a40 }, -0.55, 4.72, -0.75, 0.045);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? AMBER : DARK, -0.8 + i * 0.4, 3.45, -2.05, 0.4, 0.04, 0.24, 0.01);
  // Ramp with treads, built around its hinge so it can close; the struts belong to the lowered ramp.
  const a = RAMP.slope, ramp = new Kit(), struts = new Kit();
  ramp.box({ ...GREY, surf: 'deck' }, 0, 0.56 - RAMP.y, 4.72 - RAMP.z, 2.1, 0.12, L * 0.33, 0.03, [a, 0, 0]);
  for (let i = 0; i < 6; i++) ramp.box(AMBER, 0, 0.98 - RAMP.y - i * 0.135, 3.7 - RAMP.z + i * 0.395, 1.7, 0.03, 0.07, 0.008, [a, 0, 0]);
  for (const s of [-1, 1]) struts.pipe(STEEL, [[s * 1.05, 2.4, 3.75], [s * 1.0, 0.72, 4.75]], 0.035);
  const mat = kitMaterial(), body = new THREE.Mesh(k.build(), mat);
  const door = new THREE.Mesh(ramp.build(), mat), props = new THREE.Mesh(struts.build(), mat);
  door.position.set(0, RAMP.y, RAMP.z);
  door.name = 'ramp';
  props.name = 'struts';
  for (const m of [body, door]) m.castShadow = m.receiveShadow = true;
  g.add(body, door, props);

  const pods = new THREE.InstancedMesh(podKit(), mat, 4), burns: Burn[] = [];
  [-1, 1].forEach((s, i) => [-2.35, 2.35].forEach((z, j) => {
    const m = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(s * 2.95, 2.45, z);
    pods.setMatrixAt(i * 2 + j, m);
    burns.push([s * 2.95, 1.64, z, 0.36]);
  }));
  pods.castShadow = pods.receiveShadow = true;
  g.add(pods, plumes(burns, true));
  return g;
}

/** Close the ramp (0 lowered, 1 shut) and set the engines (0 cold, 1 cruising). */
export function rigShuttle(g: THREE.Group, shut: number, power: number): void {
  g.getObjectByName('ramp')!.rotation.x = -shut * (Math.PI / 2 + RAMP.slope);
  g.getObjectByName('struts')!.visible = shut < 0.15;
  setPlumes(g.getObjectByName('engines') as THREE.Mesh, power);
}

/** One thruster: ribbed barrel, intake lip and a glowing nozzle. */
function podKit(): THREE.BufferGeometry {
  const k = new Kit();
  k.cyl(HULL, 0, 0.05, 0, 0.56, 1.0, { top: 0.62, seg: 24, bevel: 0.06 }).cyl(DARK, 0, 0.62, 0, 0.6, 0.18, { top: 0.52, seg: 24, bevel: 0.05 }).cyl({ color: 0x0c0f12, surf: 'metal' }, 0, 0.7, 0, 0.42, 0.06, { seg: 24 });
  for (let i = 0; i < 6; i++) k.box(STEEL, 0, 0.74, 0, 0.84, 0.02, 0.05, 0.005, [0, (i * Math.PI) / 6, 0]);
  k.cyl(AMBER, 0, 0.3, 0, 0.625, 0.1, { seg: 24 }).cyl(DARK, 0, -0.6, 0, 0.4, 0.36, { top: 0.52, seg: 24 }).cyl({ color: 0x5fb8ff, surf: 'skin', glow: 1.6 }, 0, -0.79, 0, 0.34, 0.03, { seg: 24 });
  k.box(DARK, -0.6, 0.05, 0, 0.3, 0.42, 0.42, 0.05);
  return k.build();
}
