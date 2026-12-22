// Long Way North: post-apocalyptic survival. Fix the broken motorhome, fill it with gas, make it a home, then drive north through the wasteland to the settlement. World in world.js, items in items.js.
import * as THREE from 'three';
import { createLook } from './lib/ember3d/realistic.js';
import { createHero } from './lib/skills/hero/hero.js';
import { Input, CharacterController, FollowCamera } from './lib/ember3d/controller.js';
import { EnemyManager } from './lib/ember3d/ai.js';
import { Health } from './lib/ember3d/combat.js';
import { createAudio } from './lib/ember3d/audio.js';
import { Fighter } from './lib/skills/melee.js';
import { wearGear } from './lib/skills/armor.js';
import { holdGear } from './lib/skills/weapons.js';
import { createUI } from './lib/skills/ui-kit.js';
import { Inventory, createInventoryScreen } from './lib/skills/inventory.js';
import { createCar } from './lib/skills/vehicles.js';
import { createInfected, createWastelander } from './lib/skills/wasteland-gear.js';
import { createCoop } from './lib/skills/coop.js';
import { createLife } from './lib/skills/life.js';
import { createFactions } from './lib/skills/factions.js';
import { createServices } from './lib/skills/bases.js';
import { OLD } from './oldsave.js';
import { ITEMS, RECIPES } from './items.js';
import { buildWorld, PLACES, SEED, RUINS, BASES } from './world.js';
import { createDemolition, dynamiteModel } from './lib/skills/demolition.js';
import { createStory } from './story.js';
import { createSoundscape } from './lib/skills/soundscape.js';
import { autoQuality, createCrowd, mergeStatic, shareMaterials } from './lib/ember3d/perf.js';

const look = createLook({ time: 'day', fov: 58 }), { scene, camera, renderer } = look, world = buildWorld(look), ui = createUI({ theme: 'war', accent: '#e0a33c' }), audio = createAudio({ volume: .7 }); audio.setListener(camera);
const hero = createHero(), me = new Fighter(hero), input = new Input(); scene.add(hero.root);
const sound = createSoundscape(audio, { place: 'desert' }); sound.ground = 'sand';
const walk = new CharacterController(hero.root, { groundAt: world.groundAt, colliders: world.colliders, speed: 3, runSpeed: 6.2 });
const cam = new FollowCamera(camera, hero.root, renderer.domElement, { pointerLock: true, shoulder: .45, distance: 4.2, minDistance: 4.2, maxDistance: 4.2, lookHeight: 1.45, groundAt: world.groundAt, colliders: () => walk.colliders });
let beaten = 0;
look.setQuality(1); autoQuality(renderer, { target: 55 });   // keep 55 fps on any machine
{ const sun = []; scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) sun.push(o); });   // 3072² costs weak GPUs; 2048² looks the same at this shadow area
  for (const s of sun) { s.shadow.mapSize.set(2048, 2048); s.shadow.map?.dispose(); s.shadow.map = null; } }
const hp = new Health(100, { regen: 1, regenDelay: 10, invulnerable: .5, onDeath: () => { hero.play('die'); ui.gameOver({ title: 'The desert took you', stats: [['Enemies beaten', beaten], ['Distance north', Math.max(0, Math.round((PLACES.start.z - hero.root.position.z) * 1.0936)) + ' yd']] }); } });

// ---------- enemies: raiders and infected ----------
const enemies = new EnemyManager(scene, { groundAt: world.groundAt, colliders: world.colliders, sightRange: 24, fov: 3.6, attackRange: 1.75 });
let seedN = 11; const rnd = () => (seedN = (seedN * 16807) % 2147483647) / 2147483647;
function infected(kind, x, z) { const spec = { kind, seed: (rnd() * 1e6) | 0 }, m = createInfected(kind, spec), e = enemies.spawn(m, { x, z, ...m.stats }); e.spec = spec; return e; }   // spec: a friend's game draws the same one
function spawnEnemies() {
  for (const e of enemies.list) scene.remove(e.root); enemies.list.length = 0;
  const st = PLACES.shopTown;
  infected('walker', st.x + 4, st.z + 16); infected('runner', st.x - 8, st.z - 18); infected('walker', st.x + 22, st.z + 20);
  const bk = PLACES.bunker;
  infected('glower', bk.x - 34, bk.z + 30); infected('runner', bk.x + 36, bk.z + 24); infected('brute', bk.x - 6, bk.z + 44);
  infected('walker', 40, -30); infected('runner', -35, -85); infected('walker', 90, -140);
}
enemies.onAttack = (e, d) => {
  if (!ui.playing) return; if (me.safe || me.stops(e.root.position)) { audio.play('punch', { variant: 'metal' }); cam.addRecoil(.03); e.stagger = .7; return; }
  const armor = inv.stats().armor || 0;
  if (hp.damage(Math.max(2, d * 40 / (40 + armor)))) { ui.hurt(.6); look.damage(.5); audio.play('hurt'); hero.play('hit'); cam.addRecoil(.06); sound.hit('flesh', e.root.position); }
};
enemies.onDeath = e => { beaten++; audio.play('death', { position: e.root.position }); const id = rnd() < .1 ? 'dynamite' : rnd() < .4 ? 'cloth' : rnd() < .7 ? 'scrapmetal' : 'cannedmeat'; if (!inv.add(id)) ui.toast('Found ' + ITEMS[id].name, { icon: ITEMS[id].icon }); };

// ---------- inventory, bag and the life kit (hunger, searching, building, garage) ----------
const inv = new Inventory({ items: ITEMS, size: 27, hotbar: 5, gear: ['head', 'body', 'arms', 'legs', 'feet', 'cape', 'hand', 'offhand'] });
const bag = createInventoryScreen(ui, inv, { key: 'KeyI', model: () => createHero(), stats: { damage: ['Damage', 'hand'], armor: ['Armor', 'body'] }, recipes: RECIPES, onCraft: () => audio.play('craft'), onDrop: (id, n) => { for (let i = 0; i < n; i++) dropItem(id, hero.root.position); } });
const life = createLife({ scene, hero, player: walk, cam, input, ui, inv, bag, hp, groundAt: world.groundAt, colliders: world.colliders, audio, enemies });
life.survival.was = OLD.spots; life.garage.was = OLD.wrecks; life.fromWasteland(world.waste);   // shelves to search, gas pumps, dead cars to strip
for (const s of world.waste.spots) if (s.kind === 'fire') sound.fire(s.x, s.y, s.z);   // camp fires crackle when you are near
function dress() { wearGear(hero, inv, ITEMS); holdGear(me, inv, ITEMS); wearGear(bag.doll, inv, ITEMS); } inv.onChange(dress);
addEventListener('keydown', e => { const m = /^Digit([1-5])$/.exec(e.code); if (m && ui.playing && !e.repeat) inv.useSlot(m[1] - 1); });

// ---------- buildings that fall, fuel barrels, dynamite and ragdolls ----------
const boom = createDemolition({ scene, look, hero, player: walk, cam, input, hp, enemies, colliders: world.colliders, groundAt: world.groundAt, audio, life, ui, inv, bystanders: () => coop.guest ? [...coop.dolls.values()] : factions.people });
for (const r of RUINS) { boom.building(r.x, r.z, r); const c = Math.cos(r.ry), s = Math.sin(r.ry); for (const [x, z] of r.barrels) boom.barrel(r.x + x * c + z * s, r.z - x * s + z * c); }

// dropped items on the ground (the bag screen drops these)
const things = [], near = new THREE.Vector3();
function dropItem(id, p) { const m = new THREE.Mesh(new THREE.BoxGeometry(.3, .22, .3), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: .9 })); m.position.set(p.x + (rnd() - .5), 0, p.z + (rnd() - .5)); m.position.y = world.groundAt(m.position.x, m.position.z) + .11; m.castShadow = true; scene.add(m); const t = { pos: m.position, label: 'Take ' + ITEMS[id].name, loose: m, use() { if (!inv.add(id)) { t.gone = true; scene.remove(m); ui.toast(ITEMS[id].name, { icon: ITEMS[id].icon }); audio.play('pickup'); } else ui.toast('Your bag is full', { icon: 'bag' }); } }; things.push(t); }

// ---------- vehicles: the motorhome at the start, and cars to find on the way ----------
const garage = life.garage;
const S = PLACES.start;
const rv = garage.add(createCar({ kind: 'rv', condition: 'wreck', seed: 7, color: 0x9aa89b }), { x: S.x + 7, z: S.z - 1, ry: .35 });
garage.item('toolbox', S.x + 4, S.z + 2); garage.item('gascan', S.x + 3, S.z + 4); garage.item('emptycan', S.x + 2, S.z + 5);
life.partsFor(rv, { cans: 2 });   // every part the motorhome still needs lies in the nearest places to search, so it can always be done
const cars = [
  garage.add(createCar({ kind: 'pickup', condition: 'wreck', seed: 21, color: 0x7a5a3a }), { x: PLACES.shopTown.x + 10, z: PLACES.shopTown.z + 6 }),
  garage.add(createCar({ kind: 'suv', condition: 'wreck', seed: 33, color: 0x556066 }), { x: 36.5, z: -157.5, ry: .3 }),
  garage.add(createCar({ kind: 'buggy', condition: 'worn', seed: 44, color: 0x8a3a2a }), { x: -66, z: -47, ry: 1.2 }),
];
const carSnap = [rv, ...cars].map(c => c.toJSON());
// ---------- the factions: six groups with camps, people to recruit, and your own flag ----------
const factions = createFactions({ scene, hero, player: walk, cam, input, ui, inv, bag, hp, groundAt: world.groundAt, colliders: world.colliders, audio, enemies, life, swing: land => me.swing(land),
  onRecruit() { if (!steps.recruit) { steps.recruit = true; log.step('faction', 'Plant your flag (N, Plant your flag here) or take a camp from somebody else.'); } },
  onCapture(c, id) { if (id === 'you' && !steps.flag) { steps.flag = true; log.step('faction', 'Hold at least 3 camps, more than any other faction. Put your people to work and to guard (N).'); } },
  onWin() { log.done('faction', 'Your flag leads the wasteland.'); audio.music.play('victory'); if (quest >= 4) finale(); else ui.toast('Now find Mercy, in the north', { icon: 'map' }); } });
BASES.forEach((o, i) => { const b = world.bases[i]; factions.camp(o.by, b.flag.x, b.flag.z, { name: o.name, people: o.people, base: b, chief: o.chief }); });   // their bases stand in world.js; the order must stay: saved games count on it
const services = createServices({ ui, inv, bag, hp, hero, input, life, factions, audio, enemies });   // beds, meals, medicine, trade, repairs: E at a counter
for (const [x, z] of [[-7, 40], [16, 14], [30, -52], [-28, -50], [-10, -160], [70, -120]]) factions.wanderer(x, z);   // lone people who can join you

// ---------- the quest: fix the motorhome, fuel it, make it a home, drive north ----------
let quest = 0, won = false; const steps = {}; let goalT = 0;
const goal = ui.objective('Repair the motorhome (V beside it)');
const log = ui.journal({ goal });
// ---------- the stories along the way: three stops on the highway, three side stories from three camps ----------
const story = createStory({ scene, ui, inv, audio, enemies, world, log, things, onFull: (id, p) => dropItem(id, p) });
const MAP_MARKS = () => [
  ...coop.marks(),
  // label only when it is far enough away not to cover your own arrow
  ...(Math.hypot(rv.root.position.x - hero.root.position.x, rv.root.position.z - hero.root.position.z) > 18
    ? [{ x: rv.root.position.x, z: rv.root.position.z, name: 'Your motorhome', color: '#ffd24a' }] : []),
  ...factions.marks(),
  ...story.marks(),
];
const map = ui.minimap({ range: 60 });
// the big map draws the land: dune shade by height, the road north, and every camp's ground
const landH = world.land.heightAt;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const SAND_LO = [150, 124, 92], SAND_MID = [201, 178, 140], SAND_HI = [233, 216, 178], ROAD = [112, 95, 74], CAMP = [151, 113, 79];
const roadCells = new Set();   // the highway on a 2 m grid, so the map stays quick
const cell = (x, z) => Math.round(x / 2) + ',' + Math.round(z / 2);
for (const r of world.waste.roads) for (const [x, z] of r.points)
  for (let a = -4; a <= 4; a += 2) for (let b = -4; b <= 4; b += 2)
    if (a * a + b * b <= (r.width / 2 + 1) ** 2) roadCells.add(cell(x + a, z + b));
function mapGround(x, z) {
  const h = landH(x, z) || 0, t = Math.max(-1, Math.min(1, h / 16));
  let c = t < 0 ? mix(SAND_MID, SAND_LO, -t) : mix(SAND_MID, SAND_HI, t);
  if (roadCells.has(cell(x, z))) c = ROAD;   // the real highway north
  for (const camp of factions.camps) if (camp.base ? Math.hypot(x - camp.base.x, z - camp.base.z) < camp.base.r - 3 : Math.hypot(x - camp.x, z - camp.z) < 12) c = CAMP;   // camp ground
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
ui.worldMap({ size: 320, ground: mapGround, me: () => ({ x: hero.root.position.x, z: hero.root.position.z, yaw: cam.yaw }), marks: MAP_MARKS });
const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function dirTo(x, z) {   // compass word + distance from where the hero stands to x, z
  const p = hero.root.position, dx = x - p.x, dz = z - p.z;
  const d = Math.round(Math.hypot(dx, dz) * 1.0936), a = (Math.atan2(dx, -dz) + Math.PI * 2 + Math.PI / 8) % (Math.PI * 2);
  return d + ' yd to the ' + DIRS[Math.floor(a / (Math.PI / 4)) % 8];
}
// search spots worth a look: not looted yet; those with parts hidden in them first
const unsearched = s => !s.box, withParts = s => unsearched(s) && s.extra && s.extra.length;
function nearestSpot(from, filter) {
  let best = null, d = 1e9;
  for (const s of life.survival.spots) { if (filter && !filter(s)) continue; const l = Math.hypot(s.x - from.x, s.z - from.z); if (l < d) { d = l; best = s; } }
  return best;
}
function questText() {
  const rvP = rv.root.position, heroP = hero.root.position;
  if (quest === 0) {
    const need = rv.missing().filter(m => m !== 'gas').length;
    if (!need) return 'Repair the motorhome (V beside it)';
    let s = nearestSpot(rvP, withParts) || nearestSpot(rvP, unsearched);
    if (!s) return 'Repair the motorhome — ' + need + ' part' + (need > 1 ? 's' : '') + ' left. No wreck left nearby: go back and install the parts (V beside it)';
    return 'Repair the motorhome — ' + need + ' part' + (need > 1 ? 's' : '') + ' left. Search the wreck ' + dirTo(s.x, s.z);
  }
  if (quest === 1) {
    // gas lies at the pumps of the world, or in a gas can someone dropped
    let pump = null, d = 1e9;
    for (const s of world.waste.spots) if (s.kind === 'pump') { const l = Math.hypot(s.x - rvP.x, s.z - rvP.z); if (l < d) { d = l; pump = s; } }
    if (pump) return 'Fuel the motorhome (G beside it). Nearest gas pump ' + dirTo(pump.x, pump.z);
    return 'Fuel the motorhome (G beside it). No pump nearby — pour a gas can (G) or siphon a wreck';
  }
  if (quest === 2) return 'Make it a home: build a bed and a stove (V beside it, Home tab)';
  if (quest === 3) return 'Drive north to Mercy — ' + dirTo(PLACES.settlement.x, PLACES.settlement.z);
  const mine = factions.camps.filter(c => c.owner === 'you').length;
  const rest = factions.camps.filter(c => c.owner !== 'you'), foes = rest.filter(c => !c.owner || factions.standing(c.owner) <= -30);   // enemies first, never a friend while there is one
  const c = (foes.length ? foes : rest).sort((a, b) => Math.hypot(a.x - heroP.x, a.z - heroP.z) - Math.hypot(b.x - heroP.x, b.z - heroP.z))[0];
  return 'Hold 3 camps (' + mine + '/3). Nearest: ' + (c ? c.name + ', ' + dirTo(c.x, c.z) : 'find a camp (N)');
}
function checkQuest() {
  if (!coop.guest) questSteps();   // in co-op the host decides, coop.js brings it to the guests
  if (--goalT <= 0) { goalT = 30; goal.set(questText()); }   // twice a second: distances keep up with your steps
}
function questSteps() {
  const fixed = () => !rv.missing().some(m => m !== 'gas');
  if (quest === 0 && fixed()) { quest = 1; log.step('north', questText()); ui.banner('The engine turns over', 'Now find gas'); audio.play('levelup'); }
  if (quest === 1 && rv.fuel >= rv.tank - .5) { quest = 2; log.step('north', questText()); ui.banner('Full tank', 'Make the motorhome your home'); audio.play('levelup'); }
  if (quest === 2 && rv.furniture.includes('bed') && rv.furniture.includes('stove')) { quest = 3; log.step('north', questText()); ui.banner('Home on wheels', 'Head north to Mercy'); audio.play('levelup'); }
}

// ---------- combat: swing what you hold ----------
let energy = 100, left = false;
function strike() {
  if (energy < 12 || !inv.gear.hand || life.driving) return;
  if (me.swing(() => {
    const n = me.sweep(enemies.alive, { range: 2.3 }); boom.strike();
    for (const e of n) {
      const force = inv.stats().damage; boom.hit(e, 14 + force * .7, me.facing());   // staggers them, and a hard blow knocks them down
      const dead = enemies.damage(e, force, me.facing());
      look.fx.impact(e.root.position.x, e.root.position.y + 1.2, e.root.position.z, 0, .4, 0, true);
      ui.hit(dead); sound.hit('flesh', e.root.position);
      cam.addRecoil(dead ? .1 : .045);                       // a kill lands harder
      if (dead) look.fx.impact(e.root.position.x, e.root.position.y + 1, e.root.position.z, 0, .9, 0, true);
    }
  })) { energy -= 12; sound.swing('light'); }
}
renderer.domElement.addEventListener('mousedown', e => { if (!ui.playing) return; if (e.button === 0) strike(); if (e.button === 2) left = true; });
addEventListener('mouseup', e => { if (e.button === 2) left = false; });

// ---------- playing together: the host's game runs the enemies, the camps and the story ----------
const coop = createCoop({ game: 'long-way-north', ui, scene, hero, fighter: me, player: walk, cam, input, inv, items: ITEMS, hp, enemies, life, factions, audio,
  avatar: n => createWastelander('survivor', { seed: 40 + n, weapon: 'pipe' }), describe: e => e.spec, make: d => d.person ? createWastelander(d.person, { seed: d.seed, weapon: d.weapon }) : createInfected(d.kind, { seed: d.seed }), things: () => things,
  story: { get: () => ({ quest, won, steps, beaten, log: log.toJSON(), side: story.toJSON(), boom: boom.toJSON() }), set(d) { boom.merge(d.boom); const k = JSON.stringify(d.side); if (k !== JSON.stringify(story.toJSON())) story.load(d.side); quest = d.quest; won = d.won; beaten = d.beaten; Object.assign(steps, d.steps); log.load(d.log); } },
  newGame: () => reset(), loadGame: () => load(), canLoad: () => !!localStorage.getItem(SAVE), spawn: () => [S.x + 2, S.z + 6], tick: dt => update(dt) });

boom.link(coop);   // friends see the same building fall

// a box of dynamite beside the old checkpoint, once per game (steps.dynamite is saved and shared)
const box = new THREE.Group(); { const wood = new THREE.MeshStandardMaterial({ color: 0x7d6040, roughness: .92 }), put = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; box.add(m); };
  put(.62, .03, .4, 0, .015, 0); for (const q of [-1, 1]) { put(.62, .24, .025, 0, .12, q * .19); put(.025, .24, .36, q * .3, .12, 0); } for (let i = 0; i < 4; i++) { const m = dynamiteModel(); m.rotation.set(0, i * .3, Math.PI / 2); m.position.set(0, .09 + (i % 2) * .05, -.12 + i * .075); box.add(m); }
  const x = RUINS[0].x - 5.6, z = RUINS[0].z + 1.5; box.position.set(x, world.groundAt(x, z), z); box.rotation.y = .5; scene.add(box); shareMaterials(box); mergeStatic(box, { cell: 0 }); }
const boxSpot = { pos: box.position, label: 'Take the dynamite', range: 1.8, story: true, get gone() { return !!steps.dynamite; }, use() { steps.dynamite = true; const left = inv.add('dynamite', 4); if (left) steps.dynamite = false; ui.toast(left ? 'Your bag is full' : 'Four sticks of dynamite. T throws one: get away from it', { icon: 'chest', seconds: 6 }); audio.play('pickup'); } };

// ---------- new game ----------
const START_WORN = ['goggles', 'duster', 'workboots'], START_BAG = ['headwraps', 'kneepads', 'pipe', 'crowbar'];
function reset() {
  spawnEnemies(); won = false; quest = 0; beaten = 0; energy = 100; tipT = 0; tipI = 0; hp.reset(); hero.revive();
  for (const k in steps) delete steps[k];
  life.reset();   // cars, loot, gas, hunger and buildings back to the start
  hero.root.position.set(S.x, world.groundAt(S.x, S.z + 6), S.z + 6); hero.root.rotation.y = Math.atan2(rv.root.position.x - S.x, rv.root.position.z - S.z - 6); walk.velocity.set(0, 0, 0); cam.yaw = hero.root.rotation.y + Math.PI; cam.pitch = .12; cam.first = true;
  inv.slots.fill(null); for (const g in inv.gear) inv.gear[g] = null;
  for (const id of [...START_WORN, 'pipe']) { inv.add(id); inv.equip(id); }
  for (const id of START_BAG) if (id !== 'pipe') inv.add(id);
  inv.add('cleanwater', 2); inv.add('beans', 2); inv.add('bandage', 1);
  [rv, ...cars].forEach((c, i) => c.restore(carSnap[i]));   // belt and braces: life.reset() already did this
  factions.reset();
  for (const t of things) if (t.loose) { scene.remove(t.loose); t.gone = true; } things.length = 0;
  story.reset();   // highway stops and side stories back to the start
  boom.reset(); things.push(boxSpot);   // every building stands again
  log.add('north', 'The Long Way North', 'Fix the motorhome, fill it with gas, make it a home — then drive north to Mercy.');
  log.step('north', questText());
  log.add('faction', 'Your own flag', 'Six factions share the wasteland. Win people over, hold 3 camps, and the wasteland is yours.');
  goal.set(questText()); dress(); audio.music.play('adventure');
}

function finale() { ui.gameOver({ win: true, title: 'The wasteland is yours', stats: [['Camps', factions.camps.filter(c => c.owner === 'you').length], ['Your people', factions.yours.length], ['Enemies beaten', beaten]] }); }

// ---------- saving: every minute, and Continue on the title screen ----------
const SAVE = 'long-way-north-1';
function save() { if (coop.guest || !hp.alive || life.driving) return; const p = hero.root.position; try { localStorage.setItem(SAVE, JSON.stringify({ bases: 1, life: life.toJSON(), factions: factions.toJSON(), inv: inv.toJSON(), log: log.toJSON(), story: story.toJSON(), boom: boom.toJSON(), steps, quest, won, beaten, hp: hp.value, at: [p.x, p.z, cam.yaw] })); } catch { /* no room */ } }
function load() { const d = JSON.parse(localStorage.getItem(SAVE)); reset();
  if (!d.bases) { // saved before the bases stood here: what is parked where a base is now waits at its gate
    let n = 0; const out = (x, z) => { const b = world.kit.at(x, z, -2); return b && [b.gate.x + (n++ % 2 ? 5 : -5), b.gate.z + 3 * (n >> 1)]; };
    for (const c of d.life?.garage?.cars || []) { const o = out(c.x, c.z); if (o) [c.x, c.z] = o; } const o = out(d.at[0], d.at[1]); if (o) [d.at[0], d.at[1]] = o;
  }
  life.load(d.life); factions.load(d.factions); inv.load(d.inv); log.load(d.log); story.load(d.story || {}); boom.load(d.boom); Object.assign(steps, d.steps); quest = d.quest; won = d.won; beaten = d.beaten; hp.value = d.hp; tipI = TIPS.length; hero.root.position.set(d.at[0], walk.groundAt(d.at[0], d.at[1]), d.at[1]); cam.yaw = d.at[2]; cam.first = true; goal.set(questText()); dress(); }
let saveT = 60;

// ---------- teaching, a word at a time so the first minutes do not become a wall of text ----------
const TIPS = [
  { at: 8, text: 'Fix the motorhome: missing parts lie at the wreck by the road. Search it with E.' },
  { at: 26, text: 'V opens the workshop at the motorhome: it shows which parts are still missing.' },
  { at: 48, text: 'Lone wastelanders out here can join you. Walk up to one and press E.' },
  { at: 75, text: 'Press N any time: factions, your people, and which camps they hold.' },
  { at: 110, text: 'A box of dynamite was left at the old checkpoint, east of the road. T throws it, and that building will not survive it.' },
  { at: 140, text: 'Press H to make your people wait, or to call them to follow again.' },
];
let tipT = 0, tipI = 0;

// ---------- the frame ----------
let time = 0;
const crowd = createCrowd(scene, { keep: [hero.root] });   // people get simpler with distance and are not drawn beyond 90 m
function update(dt) {
  time += dt; if ((saveT -= dt) <= 0) { saveT = 60; save(); } const p = hero.root.position;
  if (tipI < TIPS.length && ui.playing && !life.driving && !life.busy && (tipT += dt) > TIPS[tipI].at) { ui.toast(TIPS[tipI++].text, { seconds: 6 }); }
  life.update(dt, factions.urgent); services.update(life.busy || factions.urgent); factions.update(dt, life.busy || services.busy);   // somebody begging for their life comes before a crate
  crowd.update(dt, p);
  if (!life.driving) walk.update(dt, input, cam.yaw);
  me.blocking = false; hero.setMotion(life.driving ? 'idle' : walk.motion); hero.update(dt);
  enemies.update(dt, p, { playerAlive: hp.alive }); hp.update(dt);
  sound.update(dt, { player: walk, hero, enemies: enemies.alive });
  world.waste.update(dt, p); story.update(dt, p);
  energy = Math.min(100, Math.max(0, energy + (walk.motion === 'run' ? -9 : 22) * dt));
  // own prompts only when the life kit is not showing one
  let best = null, d = 99; for (const t of things) if (!t.gone) { const l = near.subVectors(t.pos, p).length(); if (l < (t.range || 1.7) && l < d) { d = l; best = t; } }
  if (!life.busy && !services.busy && !factions.busy) { ui.prompt(best ? 'E' : null, best?.label); if (best && input.wasPressed('KeyE')) coop.guest && best.story ? coop.use(best) : best.use(); }
  for (let i = things.length - 1; i >= 0; i--) if (things[i].gone && things[i].loose) things.splice(i, 1);
  checkQuest();
  // arrival at Mercy
  if (!coop.guest && quest === 3 && !won && Math.hypot(p.x - PLACES.settlement.x, p.z - PLACES.settlement.z) < 16) {
    won = true; quest = 4; audio.play('bell'); factions.change('greenhand', 25); ui.banner('Mercy', 'You made it. Now make the wasteland yours');
    log.done('north', 'You reached Mercy.'); goal.set(questText()); if (factions.toJSON().won) finale(); else save();
  }
  coop.update(dt); boom.update(dt); box.visible = !steps.dynamite; cam.update(dt); input.endFrame(); audio.update();
  look.lowHealth = Math.max(0, 1 - hp.value / 35);
  map.draw(p, cam.yaw, MAP_MARKS().map(mk => ({ x: mk.x, z: mk.z, color: mk.color, size: 5 })), ...enemies.alive.filter(e => e.root.position.distanceTo(p) < 30).map(e => ({ x: e.root.position.x, z: e.root.position.z })));
}
hero.root.position.set(S.x, world.groundAt(S.x, S.z + 6), S.z + 6); hero.root.rotation.y = Math.atan2(rv.root.position.x - S.x, rv.root.position.z - S.z - 6); cam.yaw = hero.root.rotation.y + Math.PI; cam.pitch = .12; hero.update(.016); cam.update(.016); hero.update(.016); cam.update(.016); // the view behind the title

// ---------- title screen ----------
ui.start({
  title: 'Long Way North', subtitle: 'The world ended. Fix an old motorhome and drive north to Mercy.', lock: renderer.domElement, onStart: reset, canContinue: () => !!localStorage.getItem(SAVE), onContinue: load, extra: coop.menu, noRestart: () => coop.on, onMenu: coop.leave,
  controls: [['WASD', 'Move'], ['Shift', 'Run'], ['Mouse', 'Look'], ['Left click', 'Attack'], ['T', 'Throw dynamite'], ['E', 'Use / drive / get out'], ['V', 'Workshop (repair, paint, home)'], ['G', 'Pour gas'], ['B', 'Build a base'], ['N', 'Factions and your people'], ['H', 'Your people follow / wait'], ['F', 'Drawers (in the motorhome)'], ['M', 'World map'], ['J', 'Journal'], ['I', 'Bag and gear'], ['1-5', 'Use an item']],
  settings: [{ id: 'look', label: 'Mouse speed', min: .3, max: 2.5, value: 1 }, { id: 'sound', label: 'Sound', min: 0, max: 1, value: .7 }],
  onSetting(id, v) { if (id === 'look') cam.sensitivity = .0025 * v; if (id === 'sound') audio.setVolume({ master: v }); },
});

const clock = new THREE.Clock(); renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), .05); if (ui.playing || coop.on) update(dt); look.update(dt, hero.root.position); look.render(); });
// Escape closes whichever screen is open (kit panels only close by their X otherwise)
window.addEventListener('keydown', ev => {
  if (ev.code !== 'Escape') return;
  const vis = [...document.querySelectorAll('.k-panel')].find(p => !p.hidden);
  const x = vis && vis.querySelector('.k-x2');
  if (x) { x.click(); ev.stopPropagation(); }
}, true);
coop.onSave = save;
window.game = { services, coop, scene, camera, renderer, THREE, look, ui, player: walk, hero, fighter: me, cam, hp, inv, bag, life, garage, factions, story, save, load, enemies, rv, cars, things, world, strike, input, get quest() { return quest; }, set quest(v) { quest = v; }, get beaten() { return beaten; }, crowd, boom, step(seconds) { for (let t = 0; t < seconds; t += 1 / 60) update(1 / 60); } };