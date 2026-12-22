# Ember3D - tested procedural building blocks for three.js (0.170, ES modules, no assets)

Everything is made from code. Import from `./lib/ember3d/<module>.js` (needs the usual import map for `three` and `three/addons/`).
Each file starts with a usage comment; read it before using a module. Build on these and customize them (colors, options, or copy and edit the code) instead of starting from scratch.

## The standard look
Every 3D game uses the look of Embers of Liberty (realistic.js + people.js) from its first version, unless the user asked for another style. It replaces environment.js, post.js, textures.js and humanoid.js: do not mix them into the same game (no second renderer, sky, sun, fog or post-processing). Call view_look to see it.

Third-person game in the standard look:
```js
import * as THREE from 'three';
import { createLook, createWorld, realMaterial } from './lib/ember3d/realistic.js';
import { createPerson, createRealZombie } from './lib/ember3d/people.js';
import { Input, CharacterController, FollowCamera } from './lib/ember3d/controller.js';
const look = createLook({ time: 'golden' });            // or 'day' 'overcast' 'sunset' 'night'
const { scene, camera, renderer } = look;
const world = createWorld(look);
world.ground('lawn', { size: 260 }).road(-5, 5, -70, 70);
world.house(14, 0, 12, 9, -Math.PI / 2).house(-14, 6, 12, 9, Math.PI / 2).tree(-8, 18).crate(6, 4).lamp(6, 10).car(3, -10, 0.2);
const { colliders, blockers, groundAt } = world.build({ grass: [-45, 45, -45, 45] });
const hero = createPerson({ look: 'hero', weapon: 'rifle' }); scene.add(hero.root);
const input = new Input();
const player = new CharacterController(hero.root, { groundAt, colliders });
const cam = new FollowCamera(camera, hero.root, renderer.domElement, { groundAt });
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  player.update(dt, input, cam.yaw); hero.setMotion(player.motion); hero.update(dt);
  cam.update(dt); look.update(dt, hero.root.position); look.render(); input.endFrame();
});
window.game = { scene, camera, renderer, THREE, look, hero, player, cam, groundAt };
```
Your own models (walls, rooms, props, machines) use realMaterial(kind, { color }), bevelled or layered shapes (frames, trims, sills, bolts, handles) and castShadow/receiveShadow, never a bare single-colour box.

| Module | Exports | What it gives you |
|---|---|---|
| **realistic.js** | `createLook, createWorld, realMaterial` | **Start here.** The standard look: cloudy sky, sun, soft shadows, sky reflections, haze, ambient occlusion, film grading, wet cobbles that mirror the scene; detailed houses, trees, hedges, dense grass, walls, rubble, cars, lamps, sandbags, crates; weathered materials. |
| **people.js** | `createPerson, createRealZombie, createSkeleton, createRealGun` | **The standard characters and guns**: sculpted faces, folded clothing, gear, two-handed weapon holds; zombies; skeleton warriors (createSkeleton({ weapon, shield, helmet, scale })); pistol, rifle, smg, shotgun, bolt rifle, lmg models. Aim down sights: at full aim `gun.position.y = -gun.userData.sight` so the sights meet the screen centre. Reload: move `gun.userData.mag`. |
| environment.js (other styles) | `setupRenderer, createSky, createLighting, createTerrain, createWater` | Tone-mapped renderer with soft shadows; gradient sky + sun + matching fog; sun/fill lighting that can follow the player; noise terrain colored by height/slope with `heightAt(x,z)` / `normalAt` (flat spawn area via `flatCenter`, `centerHeight`); animated water. |
| nature.js | `createTree, createRock, createBush, createGrass, scatter` | Pine/oak/birch trees, lumpy rocks, bushes, 20k+ swaying grass blades in one draw call, and `scatter()` to place things on terrain by height/slope/spacing. Objects carry `userData.radius` for collisions. |
| humanoid.js (other styles) | `createHumanoid, createZombie` | Rigged ~1.75 m human: smooth seamless body (physique athletic/average/heavy), face, hair styles, clothes. Motions `setMotion('idle'\|'walk'\|'run'\|'shamble')` blend smoothly; arm poses `setPose('aim'\|'reach'\|null)` (aim = two-handed IK weapon stance); one-shot actions `play('attack'\|'punch'\|'swing'\|'hit'\|'die', onDone)`; `hand('R')` to attach weapons; feet stay planted on the ground automatically. `createZombie({ seed })`: decayed skin, bloody torn clothes, shambling with reaching arms (`isZombie`). Faces +Z, feet at y=0. |
| controller.js | `Input, CharacterController, FollowCamera, resolveCollisions` | Keyboard state with `wasPressed`, WASD relative to the camera, Shift run, Space jump, ground following via `groundAt`, colliders: circles `{x,z,radius}` and boxes `{x,z,hw,hd,rot}`. `player.faceYaw = cam.aimYaw` makes the player strafe facing the aim (shooters). FollowCamera: orbit/zoom, or shooter mode `{ pointerLock: true, shoulder: 0.55 }` (mouse look, over-the-shoulder, crosshair = screen centre) with `cam.addRecoil()`. |
| ai.js | `EnemyManager, spawnRing` | Enemy brains: wander, notice (sight cone, proximity, gunshot noise), chase, attack in range, stagger on hit, die and despawn. Steers around colliders, keeps enemies apart, drives humanoid/zombie animation. Callbacks `onAttack(e, dmg)`, `onHit`, `onDeath`. `spawnRing` spawns a wave around the player. |
| combat.js | `Health, Gun, createGun, createMelee, attachWeapon, meleeAttack, CombatFX, createHUD, enemyTargets` | Health with regen and i-frames; procedural pistol/rifle/shotgun and bat/machete/axe models; `Gun.presets` with fire rate, magazine, reload, spread, pellets, recoil, headshots, hitscan from the crosshair (returns hits); melee arc hits; muzzle flash, tracers, blood/sparks, floating damage numbers; DOM HUD (crosshair, health, ammo, hit marker, damage flash, wave messages). |
| ruins.js (other styles) | `createRuins, createCar` | Procedural ruined town: cracked roads with markings, sidewalks, broken multi-storey buildings (jagged tops, dark/boarded windows, rubble), wrecked cars, chain-link fences, sandbags, streetlamps, debris; merged into a few draw calls. Returns `colliders`, `blockers` (cheap bullet boxes), `groundAt`, `spawnPoints`, `lootPoints`, `fires`, `playerStart`. |
| ui.js | `defineItems, Inventory, InventoryUI, Hotbar, Crafting, CraftingUI, DialogueBox, Toasts, Prompt, UI, itemIcon` | Polished game UI in DOM/CSS: inventory grid (stacks, weight, tooltips, drag, use/drop) with canvas-drawn item icons, hotbar, recipe crafting with timers, typewriter dialogue boxes with speaker portraits and choices plus `conversation()` for branching scripts, pickup toasts, "[E] Search" prompts. `UI.isOpen()` tells gameplay to ignore input. |
| audio.js | `createAudio, makeEngine` | All sound made in code (Web Audio, no files): `audio.play(name, { position, variant, surface, volume })` for gunshot (pistol/rifle/shotgun), reload, empty, footstep (concrete/dirt/grass/wood/metal), jump, land, hit, punch, swing, hurt, death, groan, screech, growl, pickup, coin, craft, click, hover, open, close, error, levelup, explosion, magic, heal, splash, door, bell, heartbeat. 3D positional sound via `audio.setListener(camera)` + `audio.update()` each frame. Loops: wind, rain, fire, hum, water, crickets. Generative music `audio.music.play(mood)` / `setMood` with calm, adventure, tension, combat, dark, victory. Starts after the first click/key press (browser rule). |
| perf.js | `optimizeStatic, instanceize, shareMaterials, mergeStatic, freezeStatic, addLOD, simplerCopy, autoQuality` | Speed fixes, run once after building a level on a group of static scenery: `optimizeStatic(group)` shares look-alike materials, turns repeated meshes (same geometry + material) into one InstancedMesh, and freezes matrices; `mergeStatic(group)` merges static meshes per material; `addLOD([[0, full], [40, simplerCopy(full)]])` adds distance detail levels; `const q = autoQuality(renderer)` + `q.update(dt)` each frame keeps the target fps by adjusting resolution. Never pass groups that hold characters, enemies or anything that moves (mark such objects `userData.dynamic = true`). |
| creatures.js | `createMutant, createDog, createCrow, createFlock` | More creatures, all usable with ai.js `enemies.spawn(model, { x, z, ...model.stats })`: `createMutant({ kind: 'brute' \| 'runner' \| 'bloater' })` zombie variants (brute: huge and tough; runner: fast sprinter; bloater: swollen with glowing pustules, `m.explodes` = blow it up in onDeath); `createDog({ color, feral, ears: 'pointy' \| 'floppy' })` animated dog (trot, gallop, bite, die), `feral: true` = red-eyed zombie dog. `createFlock(scene, { count, center, radius, groundAt })` crows that peck on the ground, take off when the player gets close or on `flock.scare(pos)` (call it on gunshots), circle and land again; `flock.update(dt, playerPos)` each frame. |
| vehicle.js | `createVehicle, VehicleController, createDriving` | OLD, plain cars. Use the skill `vehicles` (garage.js) instead: realistic, repair, gas, bus and RV homes. Drivable cars: `createVehicle({ type: 'sedan' \| 'pickup' \| 'jeep', color, wrecked })`; `new VehicleController(car, { colliders, groundAt })` arcade driving (W/S throttle, brake, reverse; A/D steer; Space handbrake drift; crashes on colliders, `drive.onCrash = speed => ...`); `createDriving({ car, drive, hero, player, cam, input })` handles E to get in/out, hides the hero and moves the camera behind the car - call `driving.update(dt)` every frame and only update the player controller when `!driving.inCar`. `drive.runOver(enemies)` damages zombies the car hits. Add `car.collider()` to colliders for parked cars. |
| textures.js (other styles) | `texturedMaterial, createTexture, applyWorldUV, TEXTURE_KINDS` | Seamless surface textures made in code, each with colour + normal (bump) + roughness maps: brick, concrete, asphalt, plaster, metal, rust, wood, planks, grass, dirt, sand, cobble, tiles, stone, roof, bark. `texturedMaterial('brick', { repeat: [4, 2], color, scale, seed })` returns a MeshStandardMaterial. On scaled boxes call `applyWorldUV(mesh, 2)` so the texture tiles every 2 m instead of stretching. Textures are cached; ~70 ms each at 512 px, so create them once, not per object. |
| save.js | `createSave` | Saving, Continue and New game: see its card |
| shaders.js | `createFire, dissolve, createFogVolume, createForceField, windSway` | Animated GLSL effects, each with `update(dt)` to call every frame: `createFire({ height })` (flames + flickering light; campfires, burning cars), `dissolve(material, { edgeColor, mesh })` then `.progress = 0..1` (enemies burning away on death, teleports), `createFogVolume({ size: [w, h, d], color, density })` (ground mist, toxic gas), `createForceField({ radius, color })` with `.hit(worldPoint)` ripples and `.setPower(0..1)`, `windSway(material, { strength, height })` for bushes, flags, hanging cloth. |
| particles.js | `ParticleSystem, presets` | fire, smoke, sparks, magic, dust, blood presets; continuous `rate` or `burst(n, pos)`. |
| toon.js (other styles) | `toonMaterial, toonify, addOutlines, toonGradient` | Cel-shaded look: banded toon materials (convert a whole scene with `toonify`) and inverted-hull outlines. |
| post.js (other styles) | `createPost` | Bloom, vignette and color grading; call `post.render()` instead of `renderer.render`. |
| noise.js | `createNoise2D, createNoise3D, fbm2D, fbm3D, mulberry32` | Seeded simplex/fractal noise and a repeatable random generator. |

Zombie / shooter setup (see also the usage comments at the top of ai.js, combat.js, ruins.js and ui.js):
```js
// world, hero, camera as in the setup above, then:
import { createRealGun } from './lib/ember3d/people.js';
import { EnemyManager, spawnRing } from './lib/ember3d/ai.js';
import { Health, Gun, attachWeapon, CombatFX, createHUD, enemyTargets } from './lib/ember3d/combat.js';
hero.setPose('aim');
const cam = new FollowCamera(camera, hero.root, renderer.domElement, /* instead of the cam above */ { pointerLock: true, shoulder: 0.55, distance: 3, lookHeight: 1.5 });
const fx = new CombatFX(scene), hud = createHUD();
const gunModel = createRealGun('rifle'); attachWeapon(hero, gunModel);
const gun = new Gun({ ...Gun.presets.rifle, model: gunModel, camera, fx, ignore: hero.root });
const hp = new Health(100, { regen: 3, onChange: h => hud.setHealth(h.value, h.max) });
const enemies = new EnemyManager(scene, { groundAt, colliders });
enemies.onAttack = (e, dmg) => { if (hp.damage(dmg)) hud.flashDamage(); };
spawnRing(enemies, i => createRealZombie({ seed: i }), hero.root.position, { count: 8 });
let mouseDown = false; renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0) mouseDown = true; }); addEventListener('mouseup', () => mouseDown = false);
// every frame:
player.faceYaw = cam.aimYaw; player.update(dt, input, cam.yaw); hero.setMotion(player.motion);
gun.trigger = mouseDown; if (input.wasPressed('KeyR')) gun.reload();
for (const s of gun.update(dt, enemyTargets(enemies), blockers)) if (s.enemy) enemies.damage(s.enemy, s.damage, s.dir);
enemies.update(dt, hero.root.position, { playerAlive: hp.alive });
hp.update(dt); hero.pitch = -cam.pitch; hero.update(dt); cam.update(dt); look.update(dt, hero.root.position); look.render(); fx.update(dt); hud.setAmmo(gun.mag, gun.reserve, !!gun.reloading); input.endFrame();
window.game = { scene, camera, renderer, THREE, hero, player, enemies, look, groundAt };
```
Every game should have sound: create it with audio.js (effects for actions, a loop for ambience, music that follows the situation).
Always put the ground function on window.game (`groundAt`) so check_character can verify that feet touch the ground.
