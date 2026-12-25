import type { PlanetScene } from './planet';

/** How a landing stands: where everyone is, what is asked of the player and how the fight goes. Read by the test and debug tools. */
export function planetInfo(s: PlanetScene): Record<string, unknown> {
  const o = s.mission.objective();
  const p = s.world.player.pos;
  const sh = s.world.interactables.find((i) => i.id === 'shuttle');
  return {
    planet: s.planet,
    objective: o.text,
    target: o.target,
    beat: s.mission.beatId(),
    complete: s.mission.complete,
    wantFocus: (s.mission as { wantFocus?: () => string | null }).wantFocus?.() ?? null,
    prompt: s.world.focus ? s.world.focus.label : null,
    focus: s.world.focus?.id ?? null,
    inDialogue: !!s.dialogue,
    dialogueNode: s.dialogue?.runner.node?.id ?? null,
    choices: s.dialogue?.runner.choices().map((c) => c.label) ?? [],
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: s.world.cam.yaw,
    shuttle: sh ? { x: sh.x, y: sh.y, z: sh.z } : null,
    enemies: s.director.activeCount(),
    health: s.combat.health,
    shield: s.combat.shield,
    dead: s.combat.dead,
    harvested: [...s.nodes.values()].filter((n) => n.done).length,
    boss: s.boss ? { hp: s.boss.v.health, armor: s.boss.v.armor, alive: s.boss.alive } : null,
  };
}
