// life.js: survival, base building and vehicles together, in one call, sharing one prompt. Use this instead of making the three yourself.
//   import { createLife, LIFE_ITEMS } from './lib/skills/life.js';
//   const ITEMS = { ...LIFE_ITEMS, ...WASTE_GEAR };
//   const life = createLife({ scene, hero, player, cam, input, ui, inv, bag, hp, groundAt, colliders, audio, enemies });   // after hero, player, cam, inv, bag, hp and enemies
//   life.fromWasteland(W);                                                                      // every shelf can be searched, pumps give gas, dead cars give parts
//   life.garage.add(createCar({ kind: 'pickup', condition: 'worn' }), { x: 8, z: 4, ry: .5 });
//   every frame, while ui.playing:  life.update(dt);  if (!life.driving) player.update(dt, input, cam.yaw);       show your own prompts only when !life.busy
//   save: data.life = life.toJSON();   load: life.load(data.life);
import { createSurvival, SURVIVAL_ITEMS } from './survival.js';
import { createBuilder } from './building.js';
import { createGarage } from './garage.js';
import { VEHICLE_ITEMS, REPAIRS } from './vehicles.js';
export { createCar, vehicleItem, VEHICLE_ITEMS } from './vehicles.js';
export { SURVIVAL_ITEMS } from './survival.js';

export const LIFE_ITEMS = { ...VEHICLE_ITEMS, ...SURVIVAL_ITEMS };
export function createLife({ rate = 1, fuelUse, recipes, cooking, onSleep, onEnter, onExit, onBuild, bars, building = true, ...o }) {
  const survival = createSurvival({ ...o, rate, recipes, cooking, onSleep, bars }), builder = building ? createBuilder({ ...o, home: survival.home, onBuild }) : null, garage = createGarage({ ...o, groundAt: o.groundAt, home: survival.home, ...(fuelUse && { fuelUse }), onEnter(c) { builder?.stop(); onEnter?.(c); }, onExit });
  let first = null; const snap = () => JSON.stringify(life.toJSON());
  const life = { survival, builder, garage, busy: false, get driving() { return garage.driving; }, get inside() { return !!garage.inside || !!builder?.inside; }, fromWasteland(W) { survival.fromWasteland(W); garage.fromWasteland(W); for (const w of garage.wrecks) { const lid = survival.spots.find(q => (q.place === 'trunk' || q.place === 'luggage') && Math.hypot(q.x - w.x, q.z - w.z) < 6.5); w.mine = () => survival.ahead({ x: w.x, z: w.z, r: 1.3 }, 3) < 9 && !(lid && survival.within(lid) < 9); } return life; }, /** hides all that a car still needs to drive (parts, toolbox, gas) in the nearest places to search, so it can always be repaired */ partsFor(car, { cans = 2 } = {}) { const need = {}, P = car.parts, put = (id, n) => { need[id] = (need[id] || 0) + n; }; for (const [p, r] of Object.entries(REPAIRS)) { const times = p === 'tires' ? P.tires.filter(t => t <= 0).length : p === 'body' ? +(P.body <= 0) : ['engine', 'battery'].includes(p) ? +(P[p] < 10) : p === 'seats' ? +(P.seats <= 0) : 0; if (times) for (const [id, n] of Object.entries(r.needs)) put(id, n * times); } put('gascan', cans); if (!garage.lying.some(l => l.id === 'toolbox')) put('toolbox', 1); const at = car.root.position, S = survival.spots.filter(q => !q.box && !q.small).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z)).slice(0, 8); if (!S.length) { console.warn('life.partsFor: there is nothing to search yet. Call it after fromWasteland or survival.search'); return need; } Object.entries(need).forEach(([id, n], i) => { (S[i % S.length].extra ||= []).push([id, n]); }); return need; },
    /** everything as it was at the start (new game): cars, loot, gas, hunger, buildings */ reset() { if (first) life.load(JSON.parse(first)); }, /** quiet: something more urgent wants E (factions.urgent) */ update(dt, quiet = false) { first ??= snap(); if (garage.driving || life.inside) quiet = false; let b = garage.driving ? false : builder?.update(dt, quiet) || quiet; if (garage.driving) builder?.update(dt, true); b = garage.update(dt, b) || b; b = survival.update(dt, b) || b; if (quiet) b = false; life.busy = b; return b; }, toJSON: () => ({ survival: survival.toJSON(), base: builder?.toJSON(), garage: garage.toJSON() }), load(d) { if (!d) return; survival.load(d.survival); builder?.load(d.base); garage.load(d.garage); } };
  return life;
}
