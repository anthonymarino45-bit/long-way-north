# Long Way North

Post-apocalyptic survival: the hero starts beside a broken motorhome in the desert. Repair it (V), fuel it (G), make it a home (bed + stove, V Home tab), then drive north to the settlement of Mercy. After Mercy the goal is to lead the wasteland: hold at least 3 camps, more than any other faction. That is the win.

## How to run
Open `index.html` (any static server). three.js r170 via import map, all code local except unpkg.

## Files
- `main.js` — bootstrap: look/world/ui/audio/hero/life/garage wiring, quest state, combat, reset, frame loop. `window.game` exposes scene, camera, renderer, hero, walk, rv, inv, life, quest, step().
- `world.js` — buildWorld: landscape + sky + wasteland; runs shareMaterials/mergeStatic/freezeStatic for perf.
- `items.js` — ITEMS = WASTE_GEAR + LIFE_ITEMS + own items (bandage, scrapmetal...).
- `lib/ember3d/`, `lib/skills/` — Ember3D renderer + kits (garage, life, survival, vehicles, ui-kit, inventory...). Never edit.

## Architecture
- `life = createLife({...})` drives food/water bars, searching, garage, gas, building; `life.update(dt)` then `player.update` only when `!life.driving`.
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

- Highway: the list HIGHWAY in world.js goes to createLandscape (roads: grades the land) AND to waste.highway (draws it). Change it only there; keep buildings, billboards and gardens off it.
- Camp details per faction: end of buildWorld in world.js.

## Status
- Works (verified in game): opening camera framing on hero + rv; parts findable near start and quest text says where; quest 0→3 advances on fix/fuel/home; win screen after leading the wasteland, with stats; death → "The desert took you" → Play again fully resets (hp 100, quest 0, missing parts back, fuel 0, enemies respawned, toolbox + gas can back on the ground).
- Perf: world ~55-65 fps after merging statics; garage panel open drops to ~22-32 fps in the preview (many draw calls, ~9M tris) — `autoQuality(renderer, { target: 55 })` adapts on weaker machines. Known remaining idea: merge the garage UI scene too.
- Note: the RV workshop needs the hero within 1.35 m of the car body; panels render once per open (close/reopen to refresh disabled buttons).