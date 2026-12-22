// soundscape.js: the sound of a place and of fights, by itself: wind, birds, night, fires, water, steps on the right ground, beasts, blows, fight and boss music.
//   const audio = createAudio({ volume: .7 }); audio.setListener(camera);
//   const sound = createSoundscape(audio, { place: 'snow' });      // forest snow mountain desert village sea swamp cave crypt city
//   every frame: sound.update(dt, { player, hero, enemies, weather, inside });      // give what the game has
//   sound.fire(x, y, z)  sound.water(x, y, z)   heard when near        sound.ground = 'snow'   grass snow stone wood dirt sand metal water
//   sound.boss('name') / sound.boss(null)       sound.place = 'crypt'  sound.hit('flesh', pos)  sound.swing('heavy')  sound.beast('wolf', 'call', pos)
const PLACES = { // wind loudness, what is heard now and then by day / by night, seconds between, ground, music
  forest:   { wind: .1,  day: ['bird', 'bird', 'woodpecker', 'crow', 'rustle'], night: ['owl', 'rustle', 'wolfFar'], loopNight: 'crickets', every: 5, ground: 'grass', music: 'adventure' },
  snow:     { wind: .26, day: ['crow', 'gust', 'branch', 'gust'], night: ['wolfFar', 'gust', 'owl', 'branch'], every: 9, ground: 'snow', music: 'winter' },
  mountain: { wind: .3,  day: ['gust', 'eagle', 'crow', 'pebbles'], night: ['gust', 'wolfFar', 'pebbles'], every: 9, ground: 'stone', music: 'winter' },
  desert:   { wind: .2,  day: ['gust', 'eagle'], night: ['gust', 'owl'], loopNight: 'crickets', every: 12, ground: 'sand', music: 'adventure' },
  village:  { wind: .07, day: ['bird', 'hammer', 'dogFar', 'hen', 'bird'], night: ['owl', 'dogFar'], loopNight: 'crickets', every: 6, ground: 'dirt', music: 'calm' },
  sea:      { wind: .16, loop: 'water', day: ['gull', 'wave', 'wave', 'gull'], night: ['wave', 'wave'], every: 4, ground: 'sand', music: 'adventure' },
  swamp:    { wind: .05, day: ['frog', 'crow', 'bubble'], night: ['frog', 'frog', 'owl', 'bubble'], loopNight: 'crickets', every: 3, ground: 'water', music: 'tension' },
  cave:     { wind: .05, day: ['drip', 'drip', 'pebbles', 'draught'], every: 3, ground: 'stone', music: 'dark', closed: true },
  crypt:    { wind: .04, day: ['drip', 'draught', 'creak', 'whisper'], every: 6, ground: 'stone', music: 'dark', closed: true },
  city:     { wind: .08, loop: 'hum', day: ['dogFar', 'gust'], night: ['dogFar'], every: 12, ground: 'stone', music: 'tension' },
};
// name: (o, m) => seconds.   m = { noiseSrc, tone, voice, click } of audio.js
const R = (a, b) => a + Math.random() * (b - a);
const roar = (o, m, t, dur, f0, f1, k = 1) => { m.voice(o, t, dur, f0, f1, 'oh', true); m.voice({ ...o, vol: o.vol * .7 }, t + .02, dur * .95, f0 * 1.51, f1 * 1.4, 'uh', true); m.noiseSrc(o, t, dur, { filter: 'bandpass', freq: 520 * k, freqEnd: 240 * k, q: .8, gain: .8, a: dur * .15 }); };
const S = {
  bird(o, m) { const f = R(2200, 4200), n = 2 + Math.floor(R(0, 4)); for (let i = 0; i < n; i++) m.tone(o, o.t + i * R(.09, .16), .07, { freq: f * R(.9, 1.2), freqEnd: f * R(.8, 1.3), gain: .12, a: .01 }); return 1; },
  woodpecker(o, m) { for (let i = 0; i < 12; i++) m.noiseSrc(o, o.t + i * .055, .02, { filter: 'bandpass', freq: 1100, q: 5, gain: .5 * (1 - i / 16) }); return 1; },
  crow(o, m) { const n = 2 + Math.floor(R(0, 2)); for (let i = 0; i < n; i++) m.voice({ ...o, vol: o.vol * .5 }, o.t + i * .42, .24, 520, 400, 'ah', true); return 1.6; },
  gull(o, m) { for (let i = 0; i < 4; i++) m.tone(o, o.t + i * .28, .22, { type: 'sawtooth', freq: 1250, freqEnd: 820, gain: .07, a: .03, filter: { type: 'bandpass', freq: 1900, q: 3 } }); return 1.5; },
  eagle(o, m) { m.tone(o, o.t, .9, { type: 'sawtooth', freq: 2300, freqEnd: 1500, gain: .05, a: .05, filter: { type: 'bandpass', freq: 2400, q: 4 } }); return 1; },
  hen(o, m) { for (let i = 0; i < 4; i++) m.voice({ ...o, vol: o.vol * .3 }, o.t + i * .19, i === 3 ? .3 : .08, 480, i === 3 ? 620 : 430, 'ah'); return 1; },
  owl(o, m) { for (const [d, l] of [[0, .3], [.55, .12], [.72, .12], [.95, .5]]) m.tone(o, o.t + d, l, { freq: 330, freqEnd: 300, gain: .22, a: .04, s: .5 }); return 1.6; },
  frog(o, m) { for (let i = 0; i < 5; i++) m.tone(o, o.t + i * .045, .035, { type: 'square', freq: 190, gain: .1, filter: { type: 'bandpass', freq: 900, q: 3 } }); return .4; },
  rustle(o, m) { for (let i = 0; i < 3; i++) m.noiseSrc(o, o.t + i * .16, .14, { filter: 'highpass', freq: 2600, gain: .12, a: .04 }); return .7; },
  branch(o, m) { m.noiseSrc(o, o.t, .03, { filter: 'bandpass', freq: 1700, q: 3, gain: 1.1 }); m.noiseSrc(o, o.t + .06, .5, { filter: 'highpass', freq: 3200, gain: .1, a: .05 }); return .7; },   // a twig snaps, snow slides off
  gust(o, m) { const d = R(3, 5); m.noiseSrc(o, o.t, d, { filter: 'bandpass', freq: 320, freqEnd: R(600, 1000), q: 2.4, gain: 1, a: d * .45 }); return d; },
  draught(o, m) { m.noiseSrc(o, o.t, 3, { filter: 'bandpass', freq: 260, freqEnd: 420, q: 6, gain: .8, a: 1.3 }); return 3; },
  pebbles(o, m) { for (let i = 0; i < 7; i++) m.noiseSrc(o, o.t + i * R(.05, .12), .025, { filter: 'bandpass', freq: R(1500, 3200), q: 5, gain: .35 * (1 - i / 9) }); return 1; },
  drip(o, m) { m.tone(o, o.t, .07, { freq: 950, freqEnd: 1900, gain: .2, a: .002 }); if (Math.random() < .5) m.tone(o, o.t + .19, .06, { freq: 1250, freqEnd: 2200, gain: .09 }); return .5; },
  bubble(o, m) { for (let i = 0; i < 3; i++) m.tone(o, o.t + i * R(.08, .2), .08, { freq: 220, freqEnd: 520, gain: .16 }); return .6; },
  creak(o, m) { m.tone(o, o.t, 1.1, { type: 'sawtooth', freq: 74, freqEnd: 112, gain: .12, a: .2, filter: { type: 'bandpass', freq: 720, q: 9 } }); return 1.2; },
  whisper(o, m) { for (let i = 0; i < 4; i++) m.noiseSrc(o, o.t + i * .24, .2, { filter: 'bandpass', freq: R(1800, 3200), q: 5, gain: .14, a: .07 }); return 1.2; },
  hammer(o, m) { for (let i = 0; i < 3; i++) for (const k of [1, 2.7, 4.1]) m.tone(o, o.t + i * .55, .3 / k, { freq: 780 * k, gain: .1 / k, a: .001 }); return 2; },
  wave(o, m) { m.noiseSrc(o, o.t, 3.4, { filter: 'lowpass', freq: 420, freqEnd: 1500, gain: .5, a: 1.5 }); return 3.5; },
  wolfFar(o, m) { S.wolf_call({ ...o, vol: o.vol * .35 }, m); return 4; }, dogFar(o, m) { for (let i = 0; i < 3; i++) m.voice({ ...o, vol: o.vol * .3 }, o.t + i * .32, .13, 330, 210, 'ah', true); return 1.2; },
  // steps
  step_snow(o, m) { m.noiseSrc(o, o.t, .13, { filter: 'bandpass', freq: 1500, freqEnd: 700, q: .9, gain: .5, a: .03 }); for (let i = 0; i < 4; i++) m.noiseSrc(o, o.t + .02 + i * .026, .02, { filter: 'highpass', freq: 2600, gain: .28 }); return .2; },
  step_grass(o, m) { m.noiseSrc(o, o.t, .1, { filter: 'bandpass', freq: 2300, q: .7, gain: .3, a: .02 }); m.tone(o, o.t, .06, { freq: 85, freqEnd: 50, gain: .2 }); return .15; },
  step_dirt(o, m) { m.noiseSrc(o, o.t, .08, { filter: 'lowpass', freq: 900, gain: .55 }); m.tone(o, o.t, .06, { freq: 95, freqEnd: 50, gain: .3 }); return .15; },
  step_sand(o, m) { m.noiseSrc(o, o.t, .16, { filter: 'bandpass', freq: 1300, q: .6, gain: .4, a: .04 }); return .2; },
  step_stone(o, m) { m.noiseSrc(o, o.t, .03, { filter: 'bandpass', freq: 1900, q: 2, gain: .7 }); m.tone(o, o.t, .05, { freq: 190, freqEnd: 90, gain: .25 }); m.noiseSrc(o, o.t + .07, .03, { filter: 'bandpass', freq: 2500, q: 2, gain: .2 }); return .15; },
  step_wood(o, m) { m.tone(o, o.t, .1, { freq: 165, freqEnd: 95, gain: .55, a: .002 }); m.noiseSrc(o, o.t, .03, { filter: 'bandpass', freq: 800, q: 2, gain: .5 }); return .15; },
  step_metal(o, m) { for (const k of [1, 2.3, 3.9]) m.tone(o, o.t, .18 / k, { freq: 420 * k, gain: .12 / k, a: .001 }); m.noiseSrc(o, o.t, .02, { freq: 3000, gain: .4 }); return .2; },
  step_water(o, m) { m.noiseSrc(o, o.t, .2, { filter: 'bandpass', freq: 900, freqEnd: 1700, q: .9, gain: .5, a: .02 }); m.tone(o, o.t + .06, .07, { freq: 420, freqEnd: 800, gain: .1 }); return .25; },
  // fights
  swing_light(o, m) { m.noiseSrc(o, o.t, .17, { filter: 'bandpass', freq: 900, freqEnd: 3200, q: 1.8, gain: 1.1, a: .06 }); return .2; },
  swing_heavy(o, m) { m.noiseSrc(o, o.t, .36, { filter: 'bandpass', freq: 240, freqEnd: 1100, q: 1.5, gain: 1.9, a: .16 }); return .4; },
  hit_flesh(o, m) { m.noiseSrc(o, o.t, .1, { filter: 'lowpass', freq: 850, gain: 1.1 }); m.tone(o, o.t, .12, { freq: 140, freqEnd: 52, gain: .85, a: .002 }); m.noiseSrc(o, o.t + .015, .12, { filter: 'bandpass', freq: 1900, q: 1, gain: .3 }); return .3; },
  hit_metal(o, m) { const f = R(1500, 2100); for (const k of [1, 1.48, 2.31, 3.17]) m.tone(o, o.t, .65 / k, { freq: f * k, gain: .17 / k, a: .001 }); m.noiseSrc(o, o.t, .03, { filter: 'highpass', freq: 3500, gain: 1 }); m.tone(o, o.t, .08, { freq: 190, freqEnd: 80, gain: .5 }); return .8; },
  hit_wood(o, m) { m.tone(o, o.t, .11, { freq: 240, freqEnd: 120, gain: .85, a: .001 }); m.noiseSrc(o, o.t, .05, { filter: 'bandpass', freq: 1200, q: 1.5, gain: 1 }); return .2; },
  hit_bone(o, m) { for (let i = 0; i < 4; i++) m.noiseSrc(o, o.t + i * .022, .025, { filter: 'bandpass', freq: R(1300, 2600), q: 5, gain: 1 - i * .2 }); m.tone(o, o.t, .07, { freq: 230, freqEnd: 110, gain: .5 }); return .25; },
  // beasts
  wolf_call(o, m) { for (const [k, v] of [[1, .22], [2, .09], [3, .03]]) { m.tone(o, o.t, .7, { freq: 300 * k, freqEnd: 520 * k, gain: v, a: .25, s: .9 }); m.tone(o, o.t + .68, 2.4, { freq: 520 * k, freqEnd: 390 * k, gain: v, a: .06, s: .35 }); } return 3.2; },
  wolf_attack(o, m) { roar(o, m, o.t, .45, 150, 105, 1.7); m.noiseSrc(o, o.t + .38, .025, { filter: 'bandpass', freq: 2300, q: 3, gain: .9 }); return .6; },
  wolf_hurt(o, m) { m.tone(o, o.t, .32, { type: 'triangle', freq: 980, freqEnd: 560, gain: .26, a: .02 }); m.tone(o, o.t + .3, .24, { type: 'triangle', freq: 760, freqEnd: 460, gain: .15, a: .02 }); return .7; },
  wolf_die(o, m) { m.tone(o, o.t, .9, { type: 'triangle', freq: 720, freqEnd: 260, gain: .22, a: .04 }); return 1; },
  bear_call(o, m) { roar(o, m, o.t, 1.5, 92, 60, .8); return 1.7; }, bear_attack(o, m) { roar(o, m, o.t, .85, 125, 72, 1); return 1; },
  bear_hurt(o, m) { roar(o, m, o.t, .5, 145, 100, 1.1); return .6; }, bear_die(o, m) { roar(o, m, o.t, 1.9, 100, 38, .7); return 2; },
  stag_call(o, m) { m.voice(o, o.t, 1.5, 165, 230, 'oh', true); return 1.8; }, stag_attack(o, m) { m.noiseSrc(o, o.t, .25, { filter: 'bandpass', freq: 700, q: 1, gain: .9, a: .05 }); return .3; },
  stag_hurt(o, m) { m.voice(o, o.t, .35, 420, 300, 'ee'); return .5; }, stag_die(o, m) { m.voice(o, o.t, .9, 260, 120, 'oh', true); return 1; },
  horse_call(o, m) { for (let i = 0; i < 9; i++) m.voice({ ...o, vol: o.vol * (1 - i * .08) }, o.t + i * .11, .13, 840 - i * 52, 760 - i * 52, 'ee', true); return 1.4; },
  horse_attack(o, m) { S.horse_hurt(o, m); return .5; }, horse_hurt(o, m) { m.voice(o, o.t, .4, 900, 620, 'ee', true); return .5; },
  horse_die(o, m) { m.voice(o, o.t, 1, 640, 210, 'ee', true); return 1.2; }, hoof(o, m) { m.tone(o, o.t, .06, { freq: 170, freqEnd: 80, gain: .5, a: .002 }); m.noiseSrc(o, o.t, .04, { filter: 'lowpass', freq: 900, gain: .5 }); return .1; },
  draugr_call(o, m) { m.voice(o, o.t, 1.7, 74, 58, 'oh', true); m.noiseSrc(o, o.t, 1.7, { filter: 'bandpass', freq: 1100, q: 2, gain: .16, a: .5 }); return 2; },
  draugr_attack(o, m) { m.voice(o, o.t, .6, 118, 78, 'ah', true); m.noiseSrc(o, o.t, .5, { filter: 'bandpass', freq: 1500, q: 1.4, gain: .4, a: .08 }); return .7; },
  draugr_hurt(o, m) { m.voice(o, o.t, .3, 135, 92, 'uh', true); S.hit_bone({ ...o, vol: o.vol * .4 }, m); return .4; }, draugr_die(o, m) { m.voice(o, o.t, 1.5, 98, 36, 'oh', true); m.noiseSrc(o, o.t + .4, 1.3, { filter: 'bandpass', freq: 2000, freqEnd: 500, q: 1.5, gain: .2, a: .3 }); return 2; },
  giant_call(o, m) { roar(o, m, o.t, 2.2, 58, 34, .55); m.tone(o, o.t, 2, { freq: 44, freqEnd: 30, gain: .5, a: .3 }); return 2.4; }, giant_attack(o, m) { roar(o, m, o.t, 1.1, 78, 42, .65); m.tone(o, o.t, .9, { freq: 55, freqEnd: 32, gain: .5, a: .1 }); return 1.3; },
  giant_hurt(o, m) { roar(o, m, o.t, .6, 88, 60, .7); return .8; }, giant_die(o, m) { roar(o, m, o.t, 3, 66, 20, .5); m.tone(o, o.t + 2.4, .8, { freq: 60, freqEnd: 24, gain: 1, a: .005 }); return 3.4; },
  horn(o, m) { for (const [k, v] of [[1, .22], [2, .12], [3, .07]]) m.tone(o, o.t, 2.6, { type: 'sawtooth', freq: 110 * k, gain: v, a: .25, s: .85, filter: { freq: 700, q: 1.5 } }); return 2.8; },
};
export const SOUNDS = Object.keys(S);
const ALIKE = { deer: 'stag', elk: 'stag', dog: 'wolf', fox: 'wolf', boar: 'bear', troll: 'giant', king: 'draugr', skeleton: 'draugr', zombie: 'draugr', ghost: 'draugr' };

export function createSoundscape(audio, { place = 'forest', music = true, volume = 1 } = {}) {
  if (!audio.register) throw new Error('soundscape.js needs the newest lib/ember3d/audio.js: call add_library with update: true.');
  for (const n in S) audio.register(n, S[n]);
  if (!PLACES[place]) { console.warn(`createSoundscape: there is no place '${place}' (${Object.keys(PLACES).join(' ')}), using 'forest'`); place = 'forest'; }
  let now = place, loops = {}, wait = 3, last = 0, calm = 0, boss = null, mood = null, hoof = 0, wasInside = false, outside = place; const fires = [], waters = [], known = new Set();
  const P = () => PLACES[now], at = { x: 0, y: 0, z: 0 };
  const loop = (key, name, v) => { const l = loops[key]; if (v < .005) { if (l) { l.h.stop(1.5); delete loops[key]; } return; } if (!l || l.name !== name) { l?.h.stop(1.5); loops[key] = { name, v, h: audio.loop(name, { volume: v * volume }) }; } else if (Math.abs(l.v - v) > .01) { l.v = v; l.h.setVolume(v * volume); } };
  const say = (n, pos, v = 1, o = {}) => audio.play(n, { position: pos, volume: v * volume, ...o });
  const play = m => { if (!music || !audio.music || m === mood) return; mood = m; audio.music.mood ? audio.music.setMood(m) : audio.music.play(m, { volume: .8 }); };
  const api = {
    places: Object.keys(PLACES), ground: PLACES[place].ground,
    get place() { return now; },
    set place(p) { if (!PLACES[p]) return console.warn(`soundscape: there is no place '${p}'`); if (p === now) return; now = p; api.ground = P().ground; wait = 2; },
    fire(x, y, z) { const f = { x, y, z, l: null }; fires.push(f); return f; },
    water(x, y, z) { const f = { x, y, z, l: null, w: true }; waters.push(f); return f; },
    remove(f) { f.l?.stop(); for (const a of [fires, waters]) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
    swing: (kind = 'light', pos) => say('swing_' + kind, pos, .6),
    hit: (kind = 'flesh', pos) => say(S['hit_' + kind] ? 'hit_' + kind : 'hit_flesh', pos, .9),
    beast(kind, what = 'call', pos) { kind = S[kind + '_call'] ? kind : ALIKE[kind] || 'wolf'; say(`${kind}_${what}`, pos, 1, { refDistance: what === 'call' ? 14 : 5, maxVoices: 3 }); },
    horn: pos => say('horn', pos, .8, { refDistance: 20 }),
    boss(name) { boss = name || null; if (boss) { play('boss'); } else { mood = null; play(P().music); } },
    update(dt, { player, hero, enemies, weather, inside = false } = {}) {
      const root = hero?.root || player?.object || player?.root, p = root?.position || player?.position || player?.pos || (player?.isVector3 ? player : at);
      if (inside !== wasInside) { wasInside = inside; if (inside) { outside = now; if (!P().closed) api.place = 'crypt'; } else if (P().closed) api.place = outside; }
      const closed = P().closed, night = weather ? !!weather.night : false, gale = closed || weather?.indoors ? 0 : (weather?.wind || 0);
      // the air
      loop('wind', 'wind', (P().wind + gale * .55) * (weather?.indoors && !closed ? .3 : 1)); loop('rain', 'rain', !closed && /rain|storm/.test(weather?.kind || '') ? .15 + .35 * (weather.strength ?? 1) : 0);
      loop('place', P().loop || 'hum', P().loop ? .22 : 0); loop('night', P().loopNight || 'crickets', night && P().loopNight && gale < .3 ? .25 : 0);
      if ((wait -= dt) < 0) { const list = night && P().night || P().day; let n = list[Math.floor(Math.random() * list.length)]; if (gale > .5 && !closed) n = 'gust'; const a = Math.random() * 6.28, r = R(8, 26); say(n, { x: p.x + Math.cos(a) * r, y: (p.y || 0) + R(1, 6), z: p.z + Math.sin(a) * r }, .8, { refDistance: 8 }); wait = P().every * R(.5, 1.6); }
      // fires and water: only the near ones run
      for (const f of [...fires, ...waters]) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (!f.l && d < 18) f.l = audio.loop(f.w ? 'water' : 'fire', { volume: .7 * volume, position: f, refDistance: 1.6, rolloff: 1.5 }); else if (f.l && d > 24) { f.l.stop(); f.l = null; } }
      // steps
      // the speed comes from how far he really moved, so any of player, player.position or only hero will do
      const v = dt > 0 && api.lastX != null ? Math.hypot(p.x - api.lastX, p.z - api.lastZ) / dt : 0; api.lastX = p.x; api.lastZ = p.z; const running = player?.motion ? player.motion === 'run' : v > 4.2;
      const moving = (player?.onGround ?? true) && v > .6 && v < 15;
      const ph = hero?.char?.ph, k = ph != null ? Math.floor(ph / Math.PI) : Math.floor(hoof += dt * (running ? 5.2 : 3.4) * (moving ? 1 : 0));
      if (moving && k !== last) say(S['step_' + api.ground] ? 'step_' + api.ground : 'step_dirt', null, running ? .5 : .32, { reverb: closed ? 2 : .4, maxVoices: 3 });
      last = k;
      // music follows the fight
      if (enemies && !boss) { const hot = (Array.isArray(enemies) ? enemies : enemies.alive || []).some(e => /chase|attack/.test(e.state) && e.root.position.distanceTo(p) < 22); calm = hot ? 5 : calm - dt; play(calm > 0 ? 'combat' : P().music); } else if (!boss) play(P().music);
    },
    stop() { for (const k in loops) loops[k].h.stop(); loops = {}; for (const f of [...fires, ...waters]) { f.l?.stop(); f.l = null; } audio.music?.stop?.(); mood = null; },
  };
  return api;
}
