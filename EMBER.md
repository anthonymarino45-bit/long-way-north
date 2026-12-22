# Long Way North

Post-apocalyptic survival: the hero starts beside a broken motorhome in the desert. Repair it (V), fuel it (G), make it a home (bed + stove, V Home tab), then drive north to the settlement of Mercy. After Mercy the goal is to lead the wasteland: hold at least 3 camps, more than any other faction. That is the win.

## How to run
Open `index.html` (any static server). three.js r170 via import map, all code local except unpkg.

## Files
- `main.js` — bootstrap: look/world/ui/audio/hero/life/garage wiring, quest state, combat, reset, frame loop. `window.game` exposes scene, camera, renderer, hero, walk, rv, inv, life, quest, step().
- `world.js` — buildWorld: landscape + sky + wasteland; runs shareMaterials/mergeStatic/freezeStatic for perf. Exports `WRECK_POS` (the wreck sedan scenery off the highway, used by story.js).
- `story.js` — the highway stops and side stories (see Architecture). Plain data; saves/loads/resets.
- `items.js` — ITEMS = WASTE_GEAR + LIFE_ITEMS + own items (bandage, scrapmetal...).
- `lib/ember3d/`, `lib/skills/` — Ember3D renderer + kits (garage, life, survival, vehicles, ui-kit, inventory...). Never edit.

## Architecture
- `life = createLife({...})` drives food/water bars, searching, garage, gas, building; `life.update(dt)` then `player.update` only when `!life.driving`.
- Containers: every `box` spot (shelf, fridge, dumpster, crate, car trunk...) is searchable. The prompt shows only close by and looking right at it (`survival.within`). New ones go at the END of `survival.spots`: saves count on the order. Take all = R, double click moves items (lib/skills/inventory.js).
- The motorhome: `rv = garage.add(createCar({ kind: 'rv', condition: 'wreck' }))`. Parts/gas are placed by `life.partsFor(rv, { cans: 2 })` — every missing part lies in the nearest search spots, so the repair is always doable.
- Quest (main.js `checkQuest`, quest 0..4): fixed = `!rv.missing().some(m => m !== 'gas')`; fuelled = `rv.fuel >= rv.tank - .5`; home = furniture has bed + stove; quest 4 = reached Mercy (z ≈ -245), the game goes on; the win is `finale()`, called when factions `onWin` has fired and quest is 4. Journal via `ui.journal`, HUD goal via `ui.objective`.
- Quest text (`questText` + `dirTo`) is short and names the nearest place with distance and direction ("4 parts left. Search the wreck 65 m to the east"); the HUD goal refreshes every 1.5 s so distances track your steps.
- Big map (M) draws the land: dune shade by height, the road north, camp ground circles (`mapGround` in main.js).
- Soundscape kit (`lib/skills/soundscape.js`, place 'desert'): wind/steps/fight music each frame via `sound.update`, camp-fire crackle from `waste.spots` kind 'fire', `sound.hit/swing` in combat.
- Teaching: timed `TIPS` toasts (recruit with E at 20 s, N at 75 s, H at 140 s); reset on new game. Start area has a burned bus, dead cars, water tower, barrel fire (`world.js`).
- Combat feel: bigger camera recoil on kills, extra impact burst on kill, `sound.hit('flesh')` both ways.
- Reset (`reset()`): hp/hero/quest/enemies/inv restored, `life.reset()` restores cars/loot/gas, `rv.restore(carSnap)` as backup.

- Factions: `factions = createFactions({...})` (lib/skills/factions.js) makes ALL people of the 9 camps, the lone wanderers, recruits, raids, flags. Spawn no raiders by hand. `spawnEnemies()` in main.js makes only infected and animals. Keys N (factions screen) and H (follow / wait) belong to it.
- The RV interior is first person (kit garage.js): bed, table, stove, storage in each piece (F), L light.
- Saving: `save()` every 60 s (not while driving) into localStorage, `load()` for Continue on the title screen. New state must go into both.
- Speeds in mph, gas in gallons, American spelling.

- Highway: the list HIGHWAY in world.js goes to createLandscape (roads: grades the land) AND to waste.highway (draws it). Change it only there; keep buildings, billboards and gardens off it. story.js keeps its OWN copy of HIGHWAY for placing stops.
- Faction bases (lib/skills/bases.js): the list `BASES` in world.js says who, where, which way the gate looks, how many people. Its order must stay (saves count camps by it); add new ones at the end. They are built BEFORE town and highway. main.js gives each to `factions.camp(..., { base })`; `services` = what the buildings do (E at a counter). Put nothing else inside a base.
- Containers and wrecks are saved by their place, so new buildings are safe. oldsave.js keeps older saves working: never change it.

- `story = createStory({ scene, ui, inv, audio, enemies, world, log, things, onFull })` (story.js). Three highway stops (`S.stops.toll/traveler/wreck`, each a `ui.dialogue`): Jackal toll at a roadblock (pay 2 canned food OR 2 scrap, or refuse → `fightGuards()` spawns 2 raiders, health 42, pipe beats them but not free); stranded traveler Dot (give a full gas can → gasmask); wreck with locked trunk (needs crowbar → scrapmail). Stops use `world.waste.barrier` off to the side so the road is never fully blocked.
- Three side stories (`S.stories.water/farm/union`, each ask→step→done, given by a `createWastelander` in a different camp): water = Dustwalker scout (west water tank), farm = Greenhand farmer (third house NW, rubber boots), union = Union mechanic (radio tower east, hazsuit). Accept arms a target point on `things` (with `y = groundAt`); completing it `log.done`s and gives the faction gear (dropped on the ground via `onFull` when the bag is full). Targets/marks for the big map (M) via `story.marks()`, merged into the map marks in main.js.
- Several side stories can run at once: `active[key]` in story.js. `inv.add()` gives back how many did NOT fit (0 = all fit).
- Giving up: a beaten human falls, drops the weapon and begs with raised hands; E: Join me / Finish them / Let them go. They take the weapon back while rising. Needs `swing` in createFactions and `life.update(dt, factions.urgent)`.
- Co-op (lib/skills/coop.js): `coop` in main.js. The host's game runs enemies, people, factions and stories; guests see them. `questSteps()` runs only on the host. New story state must go into createCoop's `story.get / set`. Spots in `things` with `story: true` work for guests through `coop.use`. Guests never save the game; their bag stays in their own browser.
- Story state saves/loads with the rest: `save()`/`load()` in main.js include `story.toJSON()/load()`; `reset()` clears stops/stories/guards and re-pushes the person prompts. Wreck sedan is static scenery in world.js (merged, lit) so `WRECK_POS` is shared. Story givers avoid the survival search shelves.

- Speed: scenery is merged per 64 m square (`mergeStatic`), people get simpler with distance, lose their shadow beyond 18 m and are not drawn beyond 90 m (`crowd = createCrowd(...)`, lib/ember3d/perf.js). Compare draw calls and triangles, not fps: check_performance({ places: ['0 20', '-10 -84', '-6 -119', '-6 -240'] }).
- Level ground under camps and houses: the `flat` list in world.js. A new building gets its own entry there.
- Escape closes any open screen (end of main.js).

- Physics (lib/skills/demolition.js on lib/skills/physics): `boom` in main.js. Five breakable buildings and red fuel barrels stand at `RUINS` in world.js (each with its own level ground); dynamite is thrown with T, found in a box at the old checkpoint (`steps.dynamite`), dropped by enemies, crafted (items.js). In `strike()`: `boom.hit` BEFORE `enemies.damage`. `boom.update(dt)` runs after `coop.update`. Saved as `boom` in save()/load(), reset in reset(), shared through createCoop's story and `boom.link(coop)`. Camps, Mercy and quest buildings are solid on purpose.
- The highway climbs evenly from z -118 to the overpass: the list of pads with `y` at the top of `flat` in world.js. Do not remove them.

## Status
- Works (verified in game): opening camera framing on hero + rv; parts findable near start and quest text says where; quest 0→3 advances on fix/fuel/home; win screen after leading the wasteland, with stats; death → "The desert took you" → Play again fully resets (hp 100, quest 0, missing parts back, fuel 0, enemies respawned, toolbox + gas can back on the ground).
- Highway stops + side stories verified end to end: toll (pay/refuse→fight), Dot (gas can→gasmask), wreck (crowbar→scrapmail); water/farm/union stories arm their target, complete on the ground mark, journal updates, faction gear drops. Story state round-trips through save/Continue; new game resets it.
- Perf: world ~55-65 fps after merging statics; garage panel open drops to ~22-32 fps in the preview (many draw calls, ~9M tris) — `autoQuality(renderer, { target: 55 })` adapts on weaker machines. Known remaining idea: merge the garage UI scene too.
- Note: the RV workshop needs the hero within 1.35 m of the car body; panels render once per open (close/reopen to refresh disabled buttons).