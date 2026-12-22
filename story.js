// Long Way North: the stories along the way. Three stops on the highway north (a Jackal toll, a stranded traveler, a wreck with a locked trunk)
// and three short side stories, one asked by a person in three camps, each ending in a piece of gear that faction prizes.
// Friends in co-op can do all of it too. Everything here is plain data, so it saves, comes back with Continue, and starts clean with a new game.
import { createWastelander } from './lib/skills/wasteland-gear.js';
import { ITEMS } from './items.js';
import { WRECK_POS } from './world.js';

// a point on the highway at a given z, with the direction along it
function onRoad(HIGHWAY, z) {
  for (let i = 1; i < HIGHWAY.length; i++) {
    const a = HIGHWAY[i - 1], b = HIGHWAY[i];
    if ((a[1] >= z && b[1] <= z) || (b[1] >= z && a[1] <= z)) {
      const t = (z - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * t;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x, z, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L };
    }
  }
  return { x: 0, z, tx: 0, tz: -1 };
}

export function createStory({ scene, ui, inv, audio, enemies, world, log, things, onFull }) {
  const HIGHWAY = [[10, 17], [4, 0], [-6, -20], [-13, -48], [-15, -84], [-14, -112], [-8, -140], [5, -165], [17, -190], [18, -205], [14, -214], [6, -221], [2.7, -229], [2.7, -238]];
  const S = { stops: {}, stories: {}, guards: [] };
  const people = [];
  const ground = world.groundAt;
  const say = (name, text, buttons) => ui.dialogue(name, text, buttons);
  const toast = (text, icon) => ui.toast(text, { icon });

  // ---------- a person who stands still and talks: they join the prompt list ----------
  function person(kind, x, z, ry, label, use) {
    const m = createWastelander(kind, { seed: (Math.abs(x * 7 + z * 13) | 0) + 3 });
    m.root.position.set(x, ground(x, z), z); m.root.rotation.y = ry; scene.add(m.root);
    const p = { root: m.root, model: m };
    const t = { pos: m.root.position, label, use, range: 2.4, story: true, person: p }; things.push(t);
    p.thing = t; people.push(p);
    return p;
  }

  // ---------- stop 1: the Jackal toll at the roadblock (never across the road) ----------
  const toll = onRoad(HIGHWAY, -84);
  const rx = -toll.tz, rz = toll.tx;   // to the side of the road
  const bx = toll.x + rx * 6, bz = toll.z + rz * 6, bry = Math.atan2(rx, rz);
  world.waste.barrier(bx, bz, bry);
  world.waste.barrier(bx + toll.tx * 5, bz + toll.tz * 5, bry);
  const face = Math.atan2(-rx, -rz);   // looking back down the road
  const lookouts = [person('raider', toll.x + rx * 4.5, toll.z + rz * 4.5, face, 'Talk to the Jackal lookout', tollTalk),
    person('raider', toll.x + rx * 7.5, toll.z + rz * 7.5, face, 'Talk to Skarn', tollTalk)];
  // once they fight they are enemies: the two who stood there talking are gone
  function showLookouts(on) { for (const p of lookouts) { p.root.visible = on; p.thing.gone = !on; } }
  function tollTalk() {
    if (S.stops.toll) { say('Skarn', S.stops.toll === 'paid' ? 'Move along. You already paid.' : 'The road is clear because you said so.', [['Goodbye']]); return; }
    say('Skarn', 'Toll road, driver. Two cans of food or two pieces of scrap, and the highway is yours. Or take it the hard way.', [
      ['Pay with 2 canned food', () => {
        if (!inv.remove('cannedmeat', 2)) return toast('You need 2 canned food', 'cannedmeat');
        S.stops.toll = 'paid'; say('Skarn', 'Pleasure doing business.'); inv.add('scrapmetal', 2); toast('Skarn throws you 2 Scrap metal', 'scrapmetal'); audio.play('coin');
      }],
      ['Pay with 2 scrap metal', () => {
        if (!inv.remove('scrapmetal', 2)) return toast('You need 2 scrap metal', 'scrapmetal');
        S.stops.toll = 'paid'; say('Skarn', 'Good scrap. The road is clear.'); inv.add('cannedmeat', 2); toast('Skarn throws you 2 canned food', 'cannedmeat'); audio.play('coin');
      }],
      ['Refuse — take it the hard way', () => { S.stops.toll = 'fought'; showLookouts(false); if (!S.guards.length) fightGuards(); toast('Skarn: Then bleed for the road!', 'sword'); }],
      ['Not now', () => {}],
    ]);
  }
  function fightGuards() {
    for (let i = 0; i < 2; i++) {
      const x = toll.x + rx * (5 + i * 3), z = toll.z + rz * (5 + i * 3);
      const spec = { person: 'raider', seed: 51 + i, weapon: i ? 'crowbar' : 'bat' }, r = createWastelander('raider', spec);
      const g = enemies.spawn(r, { x, z, ...r.stats, health: 42 }); g.spec = spec; S.guards.push(g);   // the pipe (16 a swing) wins this, but not for free
    }
    audio.play('growl');
  }

  // ---------- stop 2: the stranded traveler beside the gas station ----------
  const trav = onRoad(HIGHWAY, -112);
  const dot = person('survivor', trav.x - 4, trav.z - 2, 2.6, 'Talk to the stranded traveler', travTalk);
  function travTalk() {
    if (S.stops.traveler) { say('Dot', 'Heading north? Watch the overpass — the Jackals like it.', [['Goodbye']]); return; }
    say('Dot', 'My engine is gone and my legs are shorter than my fuel. One full gas can — two and a half gallons — and I will tell you what the road up north looks like.', [
      ['Give a full gas can', () => {
        if (!inv.remove('gascan', 1)) return toast('You need a full gas can — fill an empty one at a pump', 'emptycan');
        S.stops.traveler = true; dot.thing.label = 'Talk to Dot';
        say('Dot', 'Mercy takes people who bring gas north. Take this — it belonged to a Union fitter.');
        give('gasmask', dot.root.position); audio.play('levelup');
      }],
      ['Maybe later', () => {}],
    ]);
  }

  // ---------- stop 3: the wreck off the road with a locked trunk ----------
  const wreck = WRECK_POS;
  // the wreck itself is scenery: built with the world (world.js), so it is merged and lit like everything else
  const trunk = { pos: { x: wreck.x, y: ground(wreck.x, wreck.z), z: wreck.z }, label: 'Search the wreck', use: wreckSearch, range: 3.8, story: true }; things.push(trunk);
  function wreckSearch() {
    if (S.stops.wreck) { say('The wreck', 'Empty now. You took what mattered.', [['Goodbye']]); return; }
    if (inv.count('crowbar')) {
      S.stops.wreck = true; say('The wreck', 'The crowbar pops the trunk. Inside: a coat of Union road-sign armor, folded and oiled.');
      give('scrapmail', { x: wreck.x + 3, z: wreck.z }); audio.play('pickup');
    } else say('The wreck', 'The trunk is locked solid. The gap in the lid is just wide enough for a crowbar.', [['Goodbye']]);
  }

  // a reward into the bag; when the bag is full it lies on the ground instead
  function give(id, p) {
    if (!inv.add(id)) toast('Found ' + ITEMS[id].name, ITEMS[id].icon);
    else { onFull(id, p); toast('Your bag is full — ' + ITEMS[id].name + ' lies on the ground', ITEMS[id].icon); }
  }

  // ---------- the three side stories: a person in each camp, a place nobody visits ----------
  const STORIES = {
    water: {
      title: 'The Dry Reservoir', who: 'the Dustwalker scout', reward: 'rucksack',
      ask: 'Our reservoir in the west ran dry. The old water tank still stands out past the dunes — someone should check its valve and bring back word.',
      step1: 'Check the water tank in the west and bring back word.',
      done: 'The valve was stuck, but the tank is full. The Dustwalkers will drink tonight.',
    },
    farm: {
      title: "The Farmer's Son", who: 'the Greenhand farmer', reward: 'rubberboots',
      ask: 'My son went north to the old houses looking for his father and did not come back. He wore rubber boots, you cannot miss the prints. Look for him at the third house.',
      step1: 'Look for the farmer\'s son at the houses in the northwest.',
      done: 'The boots were by the third house, with a note: gone north to Mercy with Father. The farmer wants you to keep the boots.',
    },
    union: {
      title: 'The Radio Tower', who: 'the Union mechanic', reward: 'hazsuit',
      ask: 'The radio tower in the east still broadcasts, and the signal is rotten with leak from some pre-war lab. I have a hazmat suit I never earned. Climb the tower, silence the leak, and it is yours.',
      step1: 'Climb the radio tower in the east and silence the leak.',
      done: 'The leak was a cracked pipe at the base. The broadcast is clean now — someone, somewhere, is listening.',
    },
  };
  const targets = {
    water: { x: -140, z: -90, label: 'Check the water tank' },
    farm: { x: -86, z: -188, label: 'Search the third house' },
    union: { x: 140, z: -150, label: 'Silence the tower leak' },
  };
  const active = {};   // one spot for each story that is under way, so that several can run at once
  const givers = {
    water: person('nomad', -74, -63, .4, 'Talk to the Dustwalker scout', () => storyTalk('water')),
    farm: person('scavenger', 94, 44, 2.2, 'Talk to the Greenhand farmer', () => storyTalk('farm')),
    union: person('mechanic', -27, -106, 1.1, 'Talk to the Union mechanic', () => storyTalk('union')),
  };
  function storyTalk(key) {
    const st = STORIES[key], t = targets[key];
    if (!S.stories[key]) {
      say(st.who.charAt(0).toUpperCase() + st.who.slice(1), st.ask, [
        ['I will do it', () => {
          S.stories[key] = 1;
          const d = Math.round(Math.hypot(t.x - givers[key].root.position.x, t.z - givers[key].root.position.z) * 1.0936);
          const id = 'story.' + key;
          log.add(id, st.title, st.ask); log.step(id, st.step1 + ' (' + d + ' yd away)');
          armTarget(key); audio.play('click');
        }],
        ['Not now', () => {}],
      ]);
      return;
    }
    if (S.stories[key] === 2) { say(st.who, 'Done and done. Wear it well.', [['Goodbye']]); return; }
    say(st.who, 'Not yet? ' + st.title + ' is marked on your map (M).', [['Goodbye']]);
  }
  function armTarget(key) {
    if (active[key]) active[key].gone = true;
    const t = targets[key];
    const target = active[key] = { pos: { x: t.x, y: ground(t.x, t.z), z: t.z }, label: t.label, range: 3, story: true, key,
      use() { if (this.done) return; this.done = this.gone = true; S.stories[this.key] = 2;
        log.done('story.' + this.key, STORIES[this.key].title + '. ' + STORIES[this.key].done);
        give(STORIES[this.key].reward, { x: t.x, z: t.z }); audio.play('levelup'); } };
    things.push(target);
  }

  // ---------- reset, save, load ----------
  function reset() {
    S.stops = {}; S.stories = {}; S.guards = [];
    for (let i = things.length - 1; i >= 0; i--) if (things[i].story) things.splice(i, 1);
    for (const p of people) things.push(p.thing); things.push(trunk); showLookouts(true);   // the meshes stay; only the prompts come back
    dot.thing.label = 'Talk to the stranded traveler';
    for (const k in active) delete active[k];
  }
  function toJSON() { return { stops: S.stops, stories: S.stories }; }
  function load(d) {
    reset();
    S.stops = d.stops || {}; S.stories = d.stories || {};
    if (S.stops.toll === 'fought') showLookouts(false);
    if (S.stops.traveler) dot.thing.label = 'Talk to Dot';
    for (const k in S.stories) if (S.stories[k] === 1) armTarget(k);
  }
  // marks for the big map: an active story target, and the three stops once they are done
  function marks() {
    const m = [];
    for (const k in active) if (!active[k].done) m.push({ x: active[k].pos.x, z: active[k].pos.z, name: STORIES[k].title, color: '#ffd24a' });
    if (S.stops.toll) m.push({ x: toll.x, z: toll.z, name: 'Jackal roadblock', color: '#b8402a' });
    if (S.stops.traveler) m.push({ x: trav.x - 4, z: trav.z - 2, name: 'Dot', color: '#8fc7ff' });
    if (S.stops.wreck) m.push({ x: wreck.x + 7, z: wreck.z, name: 'The wreck', color: '#c8c8c8' });
    return m;
  }
  // the people breathe and shift their weight while you are near
  function update(dt, p) { for (const o of people) if (o.root.visible && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < 45) o.model.update(dt); }
  return { reset, toJSON, load, update, S, people, marks };
}