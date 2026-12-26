import { describe, it, expect } from 'vitest';
import { commanderPose, type CommanderAnim } from '../../src/player/anim';
import { CameraRig } from '../../src/player/camera';
import { ROADIE, SHAKE } from '../../src/data/tuning';
import { March } from './march';

const jogging = new March().go(1.5, { ahead: 4.5, as: { armed: 1 } }).gait.out;
const base: CommanderAnim = { t: 1, step: jogging, armed: true, crouch: 0, aim: 0, aimPitch: 0, sprint: 0, roll: 0, reload: 0, swap: 0, melee: 0, hit: 0, knock: 0, dead: 0, harvest: 0, recoil: 0, heavy: false };
/** Something about a pose, on average over some strides at a speed. */
function average(ahead: number, a: Partial<CommanderAnim>, of: (p: ReturnType<typeof commanderPose>) => number): number {
  const m = new March().go(1, { ahead, as: { armed: 1 } });
  let sum = 0, n = 0;
  m.go(2, { ahead, as: { armed: 1 } }, (step) => {
    sum += of(commanderPose({ ...base, ...a, step }));
    n++;
  });
  return sum / n;
}

describe('roadie run', () => {
  it('hunches hard forward, drops low and keeps the head up', () => {
    // Negative x hunches forward (the rig faces -z).
    const lean = (p: ReturnType<typeof commanderPose>) => -(p.pelvis![0] + p.torso![0] + p.chest![0]), run = average(7, { sprint: 1 }, lean);
    expect(run).toBeGreaterThan(0.7);
    expect(run - average(4.5, {}, lean)).toBeGreaterThan(0.6);
    // Lower on average across a stride, bounce included.
    const lift = (p: ReturnType<typeof commanderPose>) => p.lift!;
    expect(average(7, { sprint: 1 }, lift)).toBeLessThan(average(4.5, {}, lift) - ROADIE.drop * 0.5);
    // Neck counters most of the hunch so the commander looks where they run.
    expect(run - average(7, { sprint: 1 }, (p) => p.neck![0])).toBeLessThan(0.3);
  });
  it('leans into turns, capped', () => {
    const left = commanderPose({ ...base, sprint: 1, turn: 3 });
    const right = commanderPose({ ...base, sprint: 1, turn: -3 });
    const hard = commanderPose({ ...base, sprint: 1, turn: 50 });
    expect(left.roll!).toBeGreaterThan(0);
    expect(right.roll!).toBeLessThan(0);
    expect(hard.roll!).toBeLessThanOrEqual(ROADIE.maxLean);
    expect(commanderPose({ ...base, turn: 3 }).roll ?? 0).toBe(0);
  });
});

describe('screen shake', () => {
  it('trauma accumulates from kicks and saturates at 1', () => {
    const cam = new CameraRig();
    cam.addShake(SHAKE.hitHealth);
    expect(cam.trauma).toBeCloseTo(SHAKE.hitHealth);
    for (let i = 0; i < 10; i++) cam.addShake(0.5);
    expect(cam.trauma).toBe(1);
  });
});
