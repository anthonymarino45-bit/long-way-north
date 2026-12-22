# Ember3D

The building blocks of every game. Do not read the source: `read_file` on a kit's file shows its card, which is all you need.

## Which kit for what
| I need | Kit | Skill |
|---|---|---|
| a whole game to start from | (complete game) | starter-third-person, starter-fps, starter-topdown, starter-party-rpg, starter-voxel |
| picture, light, sky, simple scenery | lib/ember3d/realistic.js | - |
| hills, forest, desert, sea; towns | landscape.js, places.js | world-building |
| buildings to walk into | medieval.js, dungeon.js, wasteland.js | medieval-town, dungeons, wasteland |
| the player | hero.js dressed by cast.js | realistic-hero, cast-of-characters |
| townspeople | cast.js | cast-of-characters |
| enemies and bosses | models.js, monster.js, people.js (skeletons, zombies), animals.js | character-models, monsters, animals |
| walking, camera, keys | lib/ember3d/controller.js | - |
| enemies that chase and hit | lib/ember3d/ai.js | - |
| health, guns | lib/ember3d/combat.js, fps.js | fps-combat |
| swords, shields, armor | melee.js, weapons.js | melee-combat, armor-weapons |
| HUD, map, journal, talking, bag, shop | ui-kit.js, inventory.js, shop.js | game-ui |
| people to talk to, quests, choices | story.js, from the recipe | quests |
| food, water, searching, a base | life.js | survival |
| cars, gas, repairs, an RV as a home | garage.js | vehicles |
| rival groups, recruiting | factions.js | factions |
| buildings that collapse, explosions, dynamite, ragdolls | demolition.js | demolition |
| playing together | coop.js | coop |
| spells, blows, explosions | vfx.js | vfx |
| sounds and music | lib/ember3d/audio.js, soundscape.js | soundscape |
| snow, rain, day and night | weather.js | weather |
| saving, Continue | lib/ember3d/save.js | - |
| more speed | lib/ember3d/perf.js | first the tool check_performance |

## The player and the people
`createPerson` in people.js makes soldiers. Use it only when the game is about soldiers. The player is `createHero(cast.heroKit({ role }).outfit)`, everybody else `cast.person({ role })`.

## Only for another art style (cartoon, low-poly, neon)
environment.js humanoid.js ruins.js textures.js toon.js post.js. Never together with realistic.js.
Old, replaced by the kits above: ui.js vehicle.js.
