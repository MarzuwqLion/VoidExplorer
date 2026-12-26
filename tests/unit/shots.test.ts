import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { initPhysics, PhysicsWorld } from '../../src/world/physics';
import { WalkWorld } from '../../src/world/walkWorld';
import { counterShot, frame, keyFor, openingShot, overShoulder, shotFor, single } from '../../src/player/shots';
import { Staging } from '../../src/scenes/staging';
import { LOOKS } from '../../src/data/characters';
import { ARRIVAL, COUNTER_SHOT, DEPARTURE, DIALOGUE_CAM, FEEL, TALK_SHOTS } from '../../src/data/tuning';
import { buildShuttle, rigShuttle } from '../../src/world/models/shuttle';
import type { Fx } from '../../src/world/fx';

const me = new THREE.Vector3(0, 1.68, 0), them = new THREE.Vector3(0, 1.68, -2);
/** Which side of the line from me to them a point is on: 1 = right. */
const sideOf = (p: THREE.Vector3): number => Math.sign(p.x);

beforeAll(async () => initPhysics());

describe('conversation shots', () => {
  it('opens wide, closes in on the speaker, goes wide for choices and turns round for the commander', () => {
    expect([0, 1, 2, 3].map((n) => shotFor(n, false, false))).toEqual(['over', 'single', 'single', 'over']);
    expect(shotFor(1, false, true)).toBe('over');
    expect(shotFor(1, true, false)).toBe('reverse');
  });
  it('keeps every shot on one side of the two people, so they never swap places on screen', () => {
    const ph = new PhysicsWorld(), open = openingShot(me, them, ph, FEEL.dialogueFov);
    for (const kind of ['over', 'single', 'reverse'] as const) expect(sideOf(frame(kind, me, them, ph, open).pos), kind).toBe(open.side);
    const near = single(me, them, ph, open.side)!;
    expect(near.pos.distanceTo(them)).toBeLessThan(TALK_SHOTS.dist + 0.1);
    // The face fills more of the picture than in the wide shot.
    const size = (s: { pos: THREE.Vector3; fov: number }): number => 0.24 / (2 * s.pos.distanceTo(them) * Math.tan((s.fov * Math.PI) / 360));
    expect(size(near)).toBeGreaterThan(size(open) * 1.4);
    expect(size(near)).toBeLessThan(0.45);
    ph.dispose();
  });
  it('fills the frame with the speaker, right of centre, and keeps the commander at its edge', () => {
    const ph = new PhysicsWorld();
    for (const gap of [1.4, 1.9, 2.4])
      for (const drop of [0, 0.43])
        for (const aspect of [16 / 9, 21 / 9]) {
          const who = new THREE.Vector3(0, me.y - drop, -gap), shot = openingShot(me, who, ph, FEEL.dialogueFov), cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 50), name = [gap, drop, aspect].join(' ');
          cam.position.copy(shot.pos);
          cam.lookAt(shot.look);
          cam.updateMatrixWorld();
          const speaker = who.clone().project(cam), commander = me.clone().project(cam), crown = who.clone().add(new THREE.Vector3(0, 0.13, 0)).project(cam);
          // Mirrored when the camera stands on the commander's other side.
          expect(speaker.x * shot.side, name).toBeGreaterThan(0.1);
          expect(speaker.x * shot.side, name).toBeLessThan(0.45);
          expect(commander.x * shot.side, name).toBeLessThan(-0.4);
          expect(Math.abs(speaker.x - commander.x), name).toBeGreaterThan(0.55);
          expect(speaker.y, name).toBeGreaterThan(0.05);
          expect(crown.y, name).toBeLessThan(0.8);
          // A head is about 0.24 m tall: at least an eighth of the picture.
          expect((crown.y - speaker.y) / 0.13 * 0.24 / 2, name).toBeGreaterThan(0.125);
        }
    ph.dispose();
  });
  it('gives pale faces less light than dark ones, and none too little', () => {
    const share = Object.values(LOOKS).filter((l) => l.uniform).sort((a, b) => a.skin - b.skin).map((l) => keyFor(l.skin));
    expect(keyFor(LOOKS.okonkwo.skin)).toBeGreaterThan(keyFor(LOOKS.brandt.skin) * 1.3);
    expect(Math.min(...share)).toBeGreaterThan(0.5);
    expect(Math.max(...share)).toBeLessThan(1);
  });
  it('swaps to a portrait in a corner too tight to stand behind the commander', () => {
    const ph = new PhysicsWorld();
    ph.addBox({ x: 0, y: 1.5, z: 0.75 }, { x: 4, y: 1.5, z: 0.25 }, 0, { kind: 'static' });
    ph.step();
    const room = Math.hypot(DIALOGUE_CAM.back, DIALOGUE_CAM.side) * TALK_SHOTS.roomShare;
    expect(overShoulder(me, them, ph, FEEL.dialogueFov).pos.distanceTo(me)).toBeLessThan(room);
    const open = openingShot(me, them, ph, FEEL.dialogueFov);
    expect(open.pos.distanceTo(them)).toBeLessThan(TALK_SHOTS.dist + 0.1);
    ph.dispose();
  });
});

describe('the upgrade counter', () => {
  it('keeps its keeper face-on and right of the offers on any shape of screen', () => {
    const ph = new PhysicsWorld();
    for (const yaw of [0, Math.PI / 2, 2.4])
      for (const aspect of [4 / 3, 16 / 9, 2.4]) {
        const shot = counterShot(them, yaw, ph, aspect), cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 50);
        cam.position.copy(shot.pos);
        cam.lookAt(shot.look);
        cam.updateMatrixWorld();
        const at = them.clone().project(cam), front = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        expect(at.x).toBeCloseTo(COUNTER_SHOT.place, 1);
        expect(Math.abs(at.y)).toBeLessThan(0.6);
        expect(shot.pos.clone().sub(them).setY(0).normalize().dot(front)).toBeGreaterThan(0.85);
      }
    ph.dispose();
  });
  it('comes closer when something stands in the way, but not into their face', () => {
    const ph = new PhysicsWorld();
    ph.addBox({ x: 0, y: 1.5, z: them.z - 1.5 }, { x: 4, y: 1.5, z: 0.1 }, 0, { kind: 'static' });
    ph.step();
    const d = counterShot(them, 0, ph, 16 / 9).pos.distanceTo(them);
    expect(d).toBeLessThan(COUNTER_SHOT.dist - 0.2);
    expect(d).toBeGreaterThan(TALK_SHOTS.minDist - 0.01);
    ph.dispose();
  });
});

describe('staged shots', () => {
  const setup = (): { world: WalkWorld; stage: Staging } => {
    const world = new WalkWorld({ prims: [{ kind: 'box', x: 0, y: -0.2, z: 0, w: 80, h: 0.2, d: 80, color: 0, walk: true }], ground: () => 0, bounds: { minX: -40, minZ: -40, maxX: 40, maxZ: 40 }, spawn: { x: 0, z: 0, yaw: 0 }, mode: 'field' });
    world.cam.update(1 / 60, world.player, world.physics, { aiming: false, running: false });
    world.cam.snap();
    return { world, stage: new Staging(world, () => 0) };
  };
  it('the landing shot moves the picture, never the camera the game aims with, and ends on time', () => {
    const { world, stage } = setup(), before = world.cam.pos.clone(), cam = new THREE.PerspectiveCamera();
    stage.land('amara');
    world.cam.apply(cam, 1);
    expect(cam.position.distanceTo(before)).toBeGreaterThan(8);
    expect(world.cam.pos.distanceTo(before)).toBe(0);
    for (let t = 0; t < ARRIVAL.time + 0.1; t += 0.05) stage.render(0.05);
    world.cam.apply(cam, 1);
    expect(cam.position.distanceTo(before)).toBeLessThan(1e-6);
    world.dispose();
  });
  it('acting hurries the landing shot along', () => {
    const { world, stage } = setup();
    stage.land('korr');
    world.cam.yaw += 10;
    for (let t = 0; t < (ARRIVAL.time / ARRIVAL.hurry) * 1.1; t += 0.05) stage.render(0.05);
    expect(world.cam.staged.k).toBe(0);
    world.dispose();
  });
  it('the shuttle shuts its ramp before it leaves the ground, then climbs away', () => {
    const { world, stage } = setup(), craft = buildShuttle(), fx = { downwash: () => undefined } as unknown as Fx;
    rigShuttle(craft, 0, 0);
    expect(craft.getObjectByName('engines')!.visible).toBe(false);
    stage.leave(craft);
    let t = 0;
    const open = craft.getObjectByName('ramp')!.rotation.x;
    while (!stage.fly(1 / 60, fx, 0)) {
      t += 1 / 60;
      if (t < DEPARTURE.spool - 0.05) expect(craft.position.y).toBeLessThan(0.05);
    }
    expect(craft.getObjectByName('ramp')!.rotation.x).toBeLessThan(open - 1.5);
    expect(craft.position.y).toBeGreaterThan(10);
    expect(t).toBeCloseTo(DEPARTURE.time, 1);
    world.dispose();
  });
});
