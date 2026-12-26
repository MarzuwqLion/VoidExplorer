# Handover, 26 December 2026

Read this to pick the project up again. It says where things stand, what changed, how to carry on, and what to do next.

## Where things stand

The game can be played from start to finish: title, bridge with four crew members, star map with a sun and 15 planets, two missions (Landfall on Amara, Cold Seam on Korr), upgrades, debrief and end screen.

This round (milestones M20 to M64) rebuilt how almost everything looks and moves. Weapon damage, enemy strength, maps and missions did not change. Everything is on `main`, every milestone in `PLAN.md` is ticked, and all checks were green at the end: 630 unit tests, 37 browser tests and the production build.

## Playing it

| Where | How |
| --- | --- |
| Windows PC | Double-click `Play Sojourner.bat`. It opens `play/Sojourner.html` in the browser. Nothing to install, no internet needed |
| Any computer or phone | <https://marzuwqlion.github.io/VoidExplorer/>, updated by every push to `main` |
| From the source | `npm install` once, then `npm run dev` and open <http://localhost:5199> |

`play/Sojourner.html` is a finished build packed into one file. **It does not follow changes to the source by itself.** Run `npm run build:play` and commit the file before merging to `main`.

## What the owner decided

- **Code only.** No image, model, font or sound files. Everything is generated when the game loads.
- **Stylised but detailed, with rich lighting.**
- **It must run on everything, phones included.** So there are three quality levels and fixed limits: 300 draw calls per scene, 48,000 triangles per person at medium quality.

## What changed

| Area | What is different now | Milestones | Main files |
| --- | --- | --- | --- |
| Picture | Own rendering pipeline with contact shadows, bloom, light shafts, background blur and colour grading; light taken from the sky; generated surface textures; three quality levels chosen automatically | M20, M28 | `src/core/pipeline.ts`, `src/core/quality.ts`, `src/data/quality.ts`, `src/world/surfaces.ts` |
| People | Sculpted bodies and faces that differ from person to person, lips that follow speech, hair in locks, uniforms, layered armour, stances and gestures | M21, M30, M31, M33, M37, M39, M50, M51, M54, M57 to M59 | `src/world/sculpt/`, `src/world/models/`, `src/data/characters.ts` |
| Movement | Feet stay where they are planted, rolls and falls have weight, and hands really reload, change weapons, heal, scan and reach | M60, M61, M63 | `src/world/models/legs.ts`, `limp.ts` and `hold.ts`, `src/player/`, `src/data/hands.ts`, `src/data/scan.ts` |
| Fighting | New weapons, creatures and Foreman, new impact, blast and shield effects, outlines that keep enemies readable | M25, M30, M48, M61 | `src/world/models/creature.ts`, `src/world/fx*.ts`, `src/world/figureLight.ts` |
| Amara | Dense grass, new trees and plants, layered cliffs with vines, cracked boulders, river, a lived-in station | M22, M34, M35, M40, M42, M46, M49, M52, M56, M62 | `src/world/flora/`, `src/world/cliffs.ts`, `src/world/planets/amaraProps.ts` |
| Korr | Mining outpost with working machines, painted signs, lamps, settled snow, wheel ruts, wrecks and scrap | M23, M32, M36, M41, M43, M49, M52, M55, M56, M62 | `src/world/models/mine.ts` and `machines.ts`, `src/world/snow*.ts`, `src/world/planets/korrProps.ts` |
| Space | Painted planets with clouds and relief, dust between the orbits, a rebuilt ship, new title and ending | M26, M32, M33, M38, M47, M53 | `src/world/planet*.ts`, `src/world/models/ship*.ts`, `src/scenes/systemMap.ts` |
| Bridge and talks | New interior, conversations staged in film shots with background blur | M24, M29, M45, M51, M56 | `src/scenes/bridge.ts`, `src/player/shots.ts` |
| Interface | Own lettering and icons, new HUD and menus, touch controls for phones | M27, M28 | `src/ui/`, `src/data/touch.ts` |
| Playing | One-file build and batch file | M64 | `Play Sojourner.bat`, `scripts/one-file.mjs` |

`PLAN.md` has the detail and the measurements for every milestone. `DECISIONS.md` has the reason for each choice and how to reverse it. `tests/screenshots/M<n>/` has the pictures.

## Carrying on

1. Read `CLAUDE.md` (the working rules), `PLAN.md`, `docs/SPEC.md`, then the rest of this file.
2. Add the next milestone to `PLAN.md` as an open box (`- [ ] M65 ...`). A hook keeps Claude Code working for as long as there is an open one.
3. Before each commit: `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e -- --workers=3` (about 11 minutes on four cores).
4. Before merging to `main`: `npm run build:play`, and commit `play/Sojourner.html`. A push to `main` also publishes the website.

Things that cost time to find out:

- Do not edit `src/` while the browser tests or a photo script run. Pages load the changed code halfway through. Run them on a copy of the project instead.
- Look at new models up close, from the player's camera, and at `?quality=low`. Most faults only showed in one of the three.
- The game needs no real graphics card to be looked at. With `npm run dev` running, a Playwright script can photograph any spot:

```js
await page.goto('http://localhost:5199/?quality=medium');
await page.waitForFunction(() => window.__game?.ready?.());
await page.evaluate(() => window.__game.goto('planet', { planet: 'korr', instant: true }));
await page.waitForFunction(() => window.__game.scene() === 'planet' && window.__game.ready());
await page.evaluate(() => {
  const g = window.__game;
  g.god(true);
  g.teleport(50, 0.1, 8); // x, y, z
  g.step(0.5); // half a second of game time
  g.game.renderNow();
});
await page.screenshot({ path: 'korr.png' });
```

## Not verified

- **Nobody has played this version on a real graphics card or phone.** All pictures and tests used a software renderer. They show what is drawn and that it works, not how fast it runs or how it feels in the hand.
- **The batch file has not run on a real Windows PC.** It was tested with Wine, a stand-in for Windows, from folders with spaces, brackets and `&` in their names, and with the game file missing.

`KNOWN_ISSUES.md` lists the known weak points in order of importance. Small leftovers that are not in it:

- Two-line text in Varga's conversation leaves no gap above the first answer.
- Zhao's goggles strap is partly covered by hair.
- When climbing stairs, a boot's toe can pass a few centimetres through the step.
- Fallen bodies can overlap small loose stones, and sink slightly into snow.
- The dead Alpha can come to rest with one leg in the air.
- Amara's upper slopes look soft, and one bare rock face near x 69, z 42 is plain.
- The blur at the edges while sprinting is strong (`runBlur` in `src/data/atmosphere.ts`; about 0.65 may be better than 1).

## What to do next

Best first. The score says how much it would improve the game for the work it takes.

1. **Play it on a real PC and a real phone (10/10).** Ten minutes on each, with the checklist at the end of `README.md`. Speed and feel are the two things that could not be checked here. The Tuning tab (Backquote key) changes the feel while you play.
2. **M65: things that answer when they are used (9/10).** This is now the weakest part of what a player sees, and the plan below is ready to build.
3. **Better sound (7/10).** Every sound is generated and works, but none of it is as good as the picture now is.
4. **The small leftovers above (5/10).** Each is quick, and few players would notice any one of them.

### Plan for M65

| Now | Should be |
| --- | --- |
| Gates vanish when they open (`openGate` in `src/scenes/planet.ts` hides them) | The two leaves slide apart into their posts, with a lamp turning green, dust and a sound. Build one leaf and draw it twice, so it stays one draw call. Remove the collider at the start, as now. A gate that is already open when the level loads should simply be open |
| Relay cores are not drawn at all, there is only a prompt | A glowing canister half sunk in each nest. The hand takes it and puts it away at the belt |
| The beacon lights all at once | The three cores click into the base one by one, light runs up the mast, then the beam fires |
| Ammo crates only change the colour of a lamp | The lid swings open on magazines and medkits with a light inside, and shuts when the commander leaves |
| The vault door vanishes, with solid wall behind it | The wheel turns and the door swings open on a lit niche with sample canisters |
| On Korr the shuttle appears on the pad after the last fight | It flies in and lands, and waits in the air while someone stands underneath |

The left hand can already reach for things (`use()` in `src/player/view.ts`, `TOUCH` in `src/data/scan.ts`), and `src/scenes/staging.ts` already flies the shuttle out.
