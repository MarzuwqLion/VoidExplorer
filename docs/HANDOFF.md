# Handover, 26 December 2026

Read this to pick the project up again. It says where things stand, what changed, how to carry on, and what to do next.

## Where things stand

The game can be played from start to finish: title, bridge with four crew members, star map with a sun and 15 planets, two missions (Landfall on Amara, Cold Seam on Korr), upgrades, debrief and end screen.

This round (milestones M20 to M79) rebuilt how almost everything looks and moves. Weapon damage, enemy strength, maps and missions did not change. All checks were green at the end of M79: 736 unit tests, 38 browser tests and the production build.

**M20 to M64 are on `main` and on the website. M65 to M79 are on the branch `claude/gallant-johnson-nc071e` and not on `main`.** The owner asked for them to be published, then stopped it when the published build froze Chrome on their Windows laptop. M79 found the cause by measurement and repaired it (first item in `KNOWN_ISSUES.md`), but the repair has not been tried on that laptop, and the website still serves the build that freezes. To publish: run `npm run build:play`, commit `play/Sojourner.html`, and merge the branch into `main`; the website rebuilds itself from `main`.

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
| Things that are used | Gates slide into their posts, crates open, relay cores are taken by hand, the beacon lights in steps, the vault's wheel turns and its door swings, and Korr's shuttle flies in and lands | M65 | `src/scenes/planetWorks.ts`, `src/world/works/`, `src/data/works.ts` |
| Marks of a fight | Acid pools look liquid, fume and spit; acid and blasts lay the grass down and darken the soil for a while; blasts roll into thick smoke, throw dust or snow and embers. Fixed: on Korr, far snow drifts were drawn over near fireballs | M66 | `src/world/acidFx.ts`, `src/world/flora/scars.ts`, `src/world/fx.ts`, `src/ai/hazardViews.ts`, `src/data/fx.ts` |
| Star map close up | The dust breaks into fine ringlets near the ship; planets throw shadows through it | M67 | `src/world/dustDisc.ts`, `MAP_DUST` in `src/data/systemMap.ts` |
| Bridge deck | The deck and the walkway mirror the ceiling lights and the lit lines on the walls | M68 | `src/world/deckShine.ts`, `DECK_SHINE` in `src/data/ambience.ts`, `SHELL_LAMPS` in `src/world/models/bridgeShell.ts` |
| Mist | Ground mist lies low, breaks into wisps, takes the sun's light and pools when seen from above | M69 | `src/world/mist.ts`, `MIST` in `src/data/ambience.ts` |
| Sharpness | The last pass sharpens the picture, more on phones where it is drawn small and stretched; sprint blur eased | M70 | `crisp()` in `src/core/postShaders.ts`, `SHARPEN` and `POST.runBlur` in `src/data/atmosphere.ts` |
| Sky | Clouds drift and stay bright toward the sun, their shadows slide over Amara and dim the sunbeams, Korr's aurora sways | M71 | `src/world/sky.ts`, `skyShader.ts` and `cloudShade.ts`, `SKIES` and `LIGHTS` in `src/data/skies.ts` |
| Falling leaves | Leaves come off Amara's trees near the player, slide down the wind, land on soil, grass tops and boulders, and fly up from a blast or a runner's feet | M72 | `src/world/flora/leafFall.ts`, `LEAF_FALL` in `src/data/flora.ts`, `leaves` in `src/data/quality.ts` |
| The lake | Ten rock stacks with trees on top stand in Amara's lake, mirrored in the water, with foam round their feet; gusts cross the water | M73 | `src/world/stacks.ts`, `src/world/water.ts`, `src/data/lake.ts`, `waterMirror` in `src/data/quality.ts` |
| The far land and the birds | High ground at the border of a map ends in a cliff instead of a cone, far mesas step up in ledges, and three flocks of birds with beating wings wheel over Amara | M74 | `src/world/outerLand.ts` (`edgeBlend`, `mesaHeight`), `src/world/birds.ts`, `MESAS`, `MESA_EDGE`, `BIRD` and `flocks` in `src/data/ambience.ts` |
| Painted walls | Amara's rock walls are painted in crisp formations of cream, rust and umber with green growing on their ledges, where they were soft orange bands | M75 | `PAINTED_BEDS` in `src/data/surfaces.ts`, `src/world/terrainMaterial.ts`, `beds` in `src/world/planets/amara.ts` |
| Far shadows | Trees, rocks and buildings throw sun shadows right across the map, not only near the player: a second shadow map of everything that stands still, drawn once | M76 | `src/world/farShade.ts`, `FAR_SHADE` in `src/data/skies.ts`, `farShadow` in `src/data/quality.ts` |
| Tree canopies | Amara's trees are dense layered foliage with little sky showing through, where they were loose flakes: large dark leaves lie inside each pad | M77 | `canopy` in `src/world/flora/plants.ts`, `TREE.inner` in `src/data/flora.ts` |
| Korr's landing ground | The first view of Korr is the survey team's landing ground, where it was a shuttle on empty snow: landing lights, a windsock, their stores and instrument, lantern wands down the ramp and along the canyon, and a trail of boot prints | M78 | `KORR.lzDress` in `src/data/layouts.ts`, `KORR_TRAILS` in `src/data/tracks.ts`, `src/world/models/markers.ts`, `buildTrail` in `src/world/tracks.ts` |
| Starting up | Chrome on Windows froze before the first picture: its shader compiler took over three minutes on the program that painted every surface texture. Each surface and each kind of planet now has a small program of its own, the page stays free while they are made, and the loading card counts them. Not yet tried on a Windows PC | M79 | `src/world/surfaceBake.ts`, `src/world/planetPaint.ts`, `src/core/gpu.ts`, `scripts/shader-times.mjs` |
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

## What to do next

Best first. The score says how much it would improve the game for the work it takes.

1. **Have the owner try the repaired start-up on their Windows laptop (10/10).** M79 made the change on measurements alone. If it starts, publish (see above). If it does not, ask what the loading card says: `KNOWN_ISSUES.md`, first item, lists what to suspect for each answer. Before changing any shader that paints a texture, and after, run `node scripts/shader-times.mjs`: it is the only way here to see what Windows will make of it.
2. **Play it on a real PC and a real phone (10/10).** Ten minutes on each, with the checklist at the end of `README.md`. Speed and feel are the two things that could not be checked here. The Tuning tab (Backquote key) changes the feel while you play.
3. **Korr's loading dock (8/10).** The last arena is still a dark, bare gravel yard. Planned and not started: an overhead gantry crane across it with work lamps (lamps listed in `KORR.lamps` get light pools and light cones for free), pallets of isotope casks by the pad, and a look at the bridge, crew and fights at eye level to choose what comes after.
4. **Better sound (7/10).** Every sound is generated and works, but none of it is as good as the picture now is.
5. **The small leftovers above (5/10).** Each is quick, and few players would notice any one of them.
