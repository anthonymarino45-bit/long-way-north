// Long Way North: the desert wasteland. The player starts by a broken motorhome in the south and must drive north to a safe settlement.
import { createWorld } from './lib/ember3d/realistic.js';
import { createLandscape, paintSky } from './lib/skills/landscape.js';
import { createWasteland } from './lib/skills/wasteland.js';
import { createBases } from './lib/skills/bases.js';
import { shareMaterials, mergeStatic, freezeStatic } from './lib/ember3d/perf.js';

export const SEED = 917443;
export const SKY = 'sunset';
export const SIZE = 560;

// Places, placed by hand so the road north works. North is -z.
export const PLACES = {
  start: { x: 0, z: 30 },                       // motorhome + hero
  shopTown: { x: -70, z: -10 },                // ruined town with shops
  raiderCamp: { x: 75, z: -70 },
  gasStation: { x: -45, z: -120 },
  bunker: { x: 55, z: -170 },
  friendlyCamp: { x: -80, z: -60 },            // scavengers with a trader
  settlement: { x: 0, z: -250 },               // the safe place in the north
};

// Buildings that can be blown up (main.js builds them with lib/skills/demolition.js), each on level ground of its own, and the red fuel barrels beside them. Keep other scenery off these spots.
export const RUINS = [
  { x: 27, z: -9, r: 11, w: 7, d: 6, floors: 2, ry: -1.35, kind: 'concrete', name: 'the old checkpoint', barrels: [[4.6, 1.5], [4.4, 2.4]] },
  { x: 9, z: -58, r: 9, w: 6, d: 5, floors: 1, ry: -1.2, kind: 'brick', name: 'the pump house', barrels: [[3.9, 1]] },
  { x: 10, z: -100, r: 11, w: 7, d: 6, floors: 2, ry: -1.6, kind: 'brick', name: 'the motel', barrels: [[4.5, -1], [-1.5, 4]] },
  { x: 31, z: -163, r: 9, w: 5, d: 4.4, floors: 1, ry: .4, kind: 'shack', name: 'the scrap shed', barrels: [[3.4, .5], [3.5, 1.4], [-3.4, 1]] },
  { x: 42, z: -196, r: 11, w: 8, d: 6, floors: 3, ry: -1.4, kind: 'concrete', name: 'the tower block', barrels: [[5, 1]] },
];

// the highway north: from beside the motorhome, soft bends, past the gas station, under the standing half of the overpass, to the gate of Mercy
export const HIGHWAY = [[10, 17], [4, 0], [-6, -20], [-13, -48], [-15, -84], [-14, -112], [-8, -140], [5, -165], [17, -190], [18, -205], [14, -214], [6, -221], [2.7, -229], [2.7, -238]];
// the base of every camp: faction, middle, the way its gate looks (0 = south), in the order of the camps in main.js. small: an outpost
export const BASES = [
  { by: 'ashborn', x: -114, z: -14, ry: Math.PI / 2, name: 'Dry Hollow', small: true, people: 3 }, { by: 'jackals', x: 75, z: -70, ry: -Math.PI / 2, name: 'Jackal Den', people: 6, chief: 'Razor' }, { by: 'jackals', x: 121, z: -130, ry: -Math.PI / 2, name: 'Radio Hill', small: true, people: 3 },
  { by: 'ashborn', x: -74, z: -224, ry: Math.PI / 2, name: 'The Pyre', people: 6 }, { by: 'union', x: -42, z: -79, ry: Math.PI / 2, name: 'Union Station', people: 6, road: [-15, -80] }, { by: 'dustwalkers', x: -97, z: -72, ry: 0, name: 'Walker Camp', people: 6 },
  { by: 'hollow', x: 68, z: -150, ry: -Math.PI / 2, name: 'The Bunker', people: 6 }, { by: 'greenhand', x: 101, z: 60, ry: -Math.PI / 2, name: 'Shack Farm', plan: 'farm', people: 4 }, { by: 'greenhand', x: 2.6, z: -252, ry: 0, name: 'Mercy', people: 7, road: [2.7, -234] },
];
export let WRECK_POS = null;   // the wreck sedan off the road at z -190 (set while the world builds)

export function buildWorld(look) {
  const land = createLandscape(look, { kind: 'desert', seed: SEED % 997, size: SIZE, clearing: 30, rocks: 120, roads: [{ points: HIGHWAY, width: 7 }], flat: [
    // the road climbs evenly from the gas station to the overpass: without these it went over a steep hill and into a hole at z -184
    ...[[-13, -118, 3.3], [-11, -126, 4.2], [-9, -134, 5.1], [-7, -142, 6], [-2, -150, 6.9], [1, -156, 7.4], [5, -165, 8.2], [9, -173, 8.9], [13, -181, 9.5], [17, -189, 10]].map(([x, z, y]) => ({ x, z, y, r: 9 })),
    { ...PLACES.start, r: 16 }, { ...PLACES.gasStation, r: 14 }, { ...PLACES.settlement, r: 22 },
    // level ground under every camp, shop and the toll, or walls stand on slopes and the ground swallows them
    { x: PLACES.shopTown.x, z: PLACES.shopTown.z, r: 55 }, { x: PLACES.raiderCamp.x, z: PLACES.raiderCamp.z, r: 20 },
    { x: PLACES.friendlyCamp.x, z: PLACES.friendlyCamp.z, r: 20 }, { x: PLACES.bunker.x, z: PLACES.bunker.z, r: 14 },
    ...RUINS.map(({ x, z, r }) => ({ x, z, r })),
    { x: -11, z: -84, r: 12 },   // the Jackal toll
    { x: -75, z: -205, r: 20 },  // the Ashborn ring
    { x: -120, z: -160, r: 12 }, { x: -103, z: -174, r: 12 }, { x: -86, z: -188, r: 12 }, { x: -69, z: -160, r: 12 }, { x: -52, z: -174, r: 12 }, { x: -35, z: -188, r: 12 }, { x: -18, z: -160, r: 12 },
  ] });
  paintSky(look, SKY);
  const world = createWorld(look);
  const waste = createWasteland(world, { seed: SEED, groundAt: land.heightAt, overgrown: .08 });

  // every faction has a base of its own (lib/skills/bases.js). First, because the ground under them is levelled; they use random numbers of their own, so nothing else changes
  const kit = createBases(world, waste), bases = BASES.map(b => { const o = { ...b, y: b.road ? land.heightAt(...b.road) : null }; return b.small ? kit.outpost(b.by, b.x, b.z, o) : kit.base(b.by, b.x, b.z, o); });
  // the road north: a town, a gas station, a raider camp, a bunker, and the settlement
  waste.town(PLACES.shopTown.x, PLACES.shopTown.z, { blocks: 3, name: 'Dry Hollow', ry: .2 });
  waste.gasStation(PLACES.gasStation.x, PLACES.gasStation.z);
  waste.rng = 1760429607;   // where the random numbers stood after two camps that are gone: what follows stays as it was
  waste.bunker(PLACES.bunker.x, PLACES.bunker.z);
  waste.rng = 505507925;
  waste.shop(PLACES.shopTown.x + 20, PLACES.shopTown.z - 26, { kind: 'market', name: 'Dry Hollow Market' });
  waste.shop(PLACES.shopTown.x - 24, PLACES.shopTown.z + 18, { kind: 'pharmacy', name: 'Hollow Pharmacy' });
  waste.shop(PLACES.shopTown.x + 6, PLACES.shopTown.z + 30, { kind: 'hardware', name: 'Hollow Hardware' });
  waste.shop(PLACES.shopTown.x - 12, PLACES.shopTown.z - 30, { kind: 'diner', name: 'The Last Diner' });
  for (let i = 0; i < 7; i++) waste.house(-120 + i * 17, -160 - (i % 3) * 14, { ry: i * .8 });
  for (let i = 0; i < 5; i++) waste.shack(120 - i * 15, 10 + (i % 2) * 20, { ry: i * 1.3 });
  waste.waterTank(-140, -90);
  waste.radioTower(140, -150);
  waste.overpass(0, -205, { length: 60 });
  waste.billboard(-24, -40, { text: 'NORTH 155 MI - MERCY' });
  waste.billboard(30, -140, { text: 'QUARANTINE ZONE AHEAD' });
  waste.highway(HIGHWAY, { width: 7 });
  // the Jackal toll beside the road at z -84: its barriers are scenery, so they belong here, before build() (story.js places the people)
  for (let i = 1; i < HIGHWAY.length; i++) {
    const a = HIGHWAY[i - 1], b = HIGHWAY[i]; if (!(a[1] >= -84 && b[1] <= -84)) continue;
    const t = (-84 - a[1]) / (b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, x = a[0] + (b[0] - a[0]) * t - tz * 6, z = -84 + tx * 6, ry = Math.atan2(-tz, tx);
    waste.barrier(x, z, ry); waste.barrier(x + tx * 5, z + tz * 5, ry); break;
  }
  // the wreck off the road at z -190: scenery built now (story.js only places the person and the search)
  {
    let px = 0, pz = -190, tx = 0, tz = 1;
    for (let i = 1; i < HIGHWAY.length; i++) {
      const a = HIGHWAY[i - 1], b = HIGHWAY[i];
      if ((a[1] - pz) * (b[1] - pz) <= 0 && a[1] !== b[1]) {
        const t = (pz - a[1]) / (b[1] - a[1]);
        px = a[0] + (b[0] - a[0]) * t; pz = b[1];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        tx = (b[0] - a[0]) / L; tz = (b[1] - a[1]) / L;
        break;
      }
    }
    const nx = -tz, nz = tx, ry = Math.atan2(tx, tz);
    waste.car(px + nx * 7, pz + nz * 7, ry + .9, 'sedan');
    const own = waste.spots.findLastIndex(q => q.kind === 'wreck'); if (own >= 0) waste.spots.splice(own, 1); const lid = waste.spots.findLastIndex(q => q.what === 'trunk'); if (lid >= 0) waste.spots.splice(lid, 1);   // no 'Take parts' here: E opens the locked trunk (story.js)
    waste.rubble(px + nx * 8.5, pz + nz * 8.5);
    WRECK_POS = { x: px + nx * 7, z: pz + nz * 7 };
  }
  // roadside: every ~40 m of the highway something worth a look, beside the road and never on it
  const hw = waste.roads[0];
  const skip = [...RUINS, { ...PLACES.gasStation, r: 15 }, { ...PLACES.settlement, r: 30 }, ...BASES.map(b => ({ x: b.x, z: b.z, r: b.small ? 17 : 26 })), { x: 0, z: -205, r: 34 }, { x: 0, z: 30, r: 16 }, { x: -18, z: -160, r: 10 }, { x: 140, z: -150, r: 12 }, { x: -140, z: -90, r: 12 }, { x: PLACES.raiderCamp.x, z: PLACES.raiderCamp.z, r: 16 }, { x: PLACES.friendlyCamp.x, z: PLACES.friendlyCamp.z, r: 16 }];
  let walked = 0, next = 24, side = 1, pick = 0, poles = 0;
  for (let i = 1; i < hw.points.length; i++) {
    const a = hw.points[i - 1], b = hw.points[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx;
    while (walked + L >= next) {
      const t = (next - walked) / L;
      const px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
      const off = side * (6.5 + ((pick * 37) % 4));
      const x = px + nx * off, z = pz + nz * off;
      pick++; side = -side; next += 38;   // counter moves first, so a skipped spot cannot freeze the loop
      if (skip.some(s => Math.hypot(s.x - x, s.z - z) < s.r)) continue;
      const ry = Math.atan2(tx, tz);
      const kind = [ 'car', 'tires', 'barrel', 'bus', 'barricade', 'poles', 'dumpster', 'rubble', 'vending', 'scrap', 'barrier', 'billboard' ][pick % 12];
      if (kind === 'poles' && poles < 4) { for (let q = 0; q < 3; q++) waste.powerPole(px + nx * side * 5.5 + tx * (q - 1) * 22, pz + nz * side * 5.5 + tz * (q - 1) * 22); poles++; }
      else if (kind === 'car') waste.car(x, z, ry + .5, ['sedan', 'hatch', 'suv', 'pickup', 'van'][pick % 5]);
      else if (kind === 'tires') waste.tires(x, z);
      else if (kind === 'barrel') waste.barrelFire(x, z);
      else if (kind === 'bus') waste.bus(x, z, ry + .3);
      else if (kind === 'barricade') waste.barricade(x, z, ry);
      else if (kind === 'dumpster') waste.dumpster(x, z, ry);
      else if (kind === 'rubble') waste.rubble(x, z);
      else if (kind === 'vending') waste.vending(x, z, ry);
      else if (kind === 'scrap') waste.scrapWall(x, z, ry + .4);
      else if (kind === 'barrier') waste.barrier(x, z, ry);
      else if (kind === 'billboard') waste.billboard(x, z, { text: ['MERCY 90 MI', 'LAST GAS 12 MI', 'SLOW - BRIDGE OUT', 'MERCY AHEAD'][pick % 4] });
    }
    walked += L;
  }
  // the first minutes are not empty: a burned bus, a dead sedan, a water tower and camp remains beside the start
  waste.bus(-14, 48, .7); waste.car(16, 56, 2.4, 'sedan'); waste.car(-9, 22, 1.2, 'pickup');
  waste.waterTank(28, 58); waste.tires(-19, 36); waste.barrelFire(-4, 41); waste.scrapWall(11, 44, 1.9);

  const b = world.build({ backdrop: false });
  shareMaterials(world.group); mergeStatic(world.group); freezeStatic(world.group);   // the ruins never move: one mesh per material and 64 m square, so what is far away is not drawn
  return { land, waste, bases, kit, groundAt: land.heightAt, colliders: [...land.colliders, ...b.colliders], walls: b.blockers.slice(0, -1) };
}