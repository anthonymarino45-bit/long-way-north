// coop.js: play together. One player hosts and gets a 5-letter code, up to 3 friends join with it. The host's game runs the enemies, the people and the story;
// everybody has his own bag, health and gear. Searched shelves, chests, cars, bases and camps are the same for all, and friends can ride in one car.
//   import { createCoop } from './lib/skills/coop.js';
//   const coop = createCoop({ game: 'iron-hollow', ui, scene, hero, fighter: me, player: walk, cam, input, inv, items: ITEMS, hp, enemies, life, factions, audio,      // life and factions may be left out
//     avatar: n => createWastelander('survivor', { seed: 40 + n }),            // the body of friend n; his own gear is put on it
//     describe: e => e.spec, make: spec => createInfected(spec.kind, { seed: spec.seed }),      // your own enemies: e.spec = { kind, seed } is set where you spawn them
//     story: { get: () => ({ quest, goal: goalText() }), set: d => { quest = d.quest; goal.set(d.goal); } },      // what only the host decides and all see
//     things: () => things,      // your own spots with E: { pos, label, use() }, the same list in every browser. A guest calls coop.use(t) instead of t.use()
//     newGame: reset, loadGame: load, canLoad: () => !!localStorage.getItem(SAVE), spawn: () => [x, z], tick: update });
//   ui.start({ ..., extra: coop.menu, noRestart: () => coop.on, onMenu: coop.leave });      // puts "Play together" on the title and the code on the pause screen
//   the loop:  if (ui.playing || coop.on) update(dt);     // friends keep playing while your bag is open
//   update(dt): coop.update(dt) as the LAST thing before cam.update(dt)
//   save(): if (coop.guest) return;      story steps, quest checks, spawning: only if (!coop.guest)      hp.onDeath and ui.gameOver: coop does it while coop.on
//   the maps: marks: () => [...yours, ...coop.marks()]
import * as THREE from 'three';
import { hostRoom, joinRoom, cleanCode } from './room.js';
import { wearGear } from './armor.js';
import { holdGear } from './weapons.js';
import { Fighter } from './melee.js';

const MOTIONS = ['idle', 'walk', 'run', 'shamble'], r2 = v => Math.round(v * 100) / 100, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), COLORS = ['#ffd24a', '#6fc3ff', '#8fe07a', '#ff9d6b'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), num = v => Number.isFinite(v) ? v : 0;

export function createCoop({ game, ui, scene, hero, fighter = null, player, cam, input, inv, items, hp, enemies = null, life = null, factions = null, audio = null, avatar, describe = e => e.spec, make = null, story = null, things = null, newGame, loadGame = null, canLoad = () => false, spawn = () => [0, 0], tick = null, max = 4 }) {
  const garage = life?.garage, at = () => hero.root.position, play = (n, o) => { try { audio?.play(n, o); } catch { /* no sound */ } }, say = (t, icon = 'chat') => ui.toast(t, { icon });
  let room = null, name = 'Player', down = 0, sendT = 0, pieceT = 0, seq = 0, world = null, stats = null;
  try { name = localStorage.getItem('coop-name') || name; } catch { /* private window */ }
  const mates = new Map(); // id -> { id, name, model, fighter, state... }

  // ---------- the other players, as people in the world ----------
  function tag(text, color) { const c = document.createElement('canvas'); c.width = 320; c.height = 64; const g = c.getContext('2d'); g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(text, 160, 32); g.fillStyle = color; g.fillText(text, 160, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(1.25, .25, 1); s.position.y = 2.12; s.raycast = () => {}; return s; }
  function mate(id, d) {
    let m = mates.get(id); if (m) return m; const model = avatar(id); m = { id, ally: true, name: d?.name && d.name !== 'Player' ? String(d.name).slice(0, 16) : `Player ${id + 1}`, model, root: model.root, fighter: model.fighter || new Fighter(model), to: null, car: -1, seat: 0, hp: 1, fallen: false, gear: {}, wheel: null };
    m.root.add(tag(m.name, COLORS[id % 4])); m.root.traverse(o => { o.raycast = () => {}; }); m.root.visible = false; scene.add(m.root);
    m.give = (l, who) => { const d = {}; for (const [id, n] of l) d[id] = (d[id] || 0) + n; room?.send({ t: 'bag', d, from: who }, { to: m.peer }); }; m.hurt = (n, by) => room?.send({ t: 'hurt', n: r2(n), by: by?.nid }, { to: m.peer }); Object.defineProperty(m, 'alive', { get: () => !m.fallen && m.car < 0 && !!m.to });
    sit(m); mates.set(id, m); if (room?.host) { factions?.allies?.push(m); } return m;
  }
  function sit(m) { const c = m.model.char, b = c?.b; if (!b?.ulL || !c.pose) return; const pose = c.pose.bind(c); c.pose = (s, dt) => { pose(s, dt); if (m.car < 0) return; b.hips.position.set(0, .1, 0); b.hips.rotation.set(-.16, 0, 0); b.spine.rotation.set(.06, 0, 0); b.head.rotation.set(.08, 0, 0); for (const [S, d] of [['L', 1], ['R', -1]]) { b['ul' + S].rotation.set(-1.3, 0, d * .1); b['ll' + S].rotation.set(1.05, 0, 0); b['ft' + S].rotation.set(.1, 0, 0); b['ua' + S].rotation.set(m.seat ? -.35 : -.72, 0, d * .08); b['la' + S].rotation.set(m.seat ? -.85 : -.62, 0, -d * .18); b['ha' + S].rotation.set(.1, 0, 0); } }; }
  function dress(m, gear) { m.gear = {}; for (const s in gear || {}) if (items[gear[s]]) m.gear[s] = { id: gear[s], n: 1 }; try { wearGear(m.model, { gear: m.gear }, items); holdGear(m.fighter, { gear: m.gear }, items); } catch (e) { console.warn('coop: gear of a friend', e.message); } }
  function lose(id) { const m = mates.get(id); if (!m) return; mates.delete(id); if (m.car >= 0 && m.seat === 0) garage?.taken(garage.cars[m.car]?.car, null); m.root.removeFromParent(); const i = factions?.allies?.indexOf(m) ?? -1; if (i >= 0) factions.allies.splice(i, 1); say(`${m.name} left the game`); }

  // ---------- what a player tells the others about himself, 12 times a second ----------
  const carIndex = car => car ? garage.cars.findIndex(q => q.car === car) : -1;
  function mine() {
    const p = at(), car = carIndex(garage?.driving), seat = garage?.atWheel ? 0 : garage?.seat ?? 0, d = [r2(p.x), r2(p.y), r2(p.z), r2(hero.root.rotation.y), Math.max(0, MOTIONS.indexOf(garage?.driving ? 'idle' : player.motion)), car, car < 0 ? 0 : seat, r2(hp.value / hp.max), down > 0 ? 1 : 0, garage?.resting ? 1 : 0];
    if (car >= 0 && seat === 0) { const c = garage.atWheel, q = c.root.quaternion, o = c.root.position; d.push([r2(o.x), r2(o.y), r2(o.z), ...[q.x, q.y, q.z, q.w].map(v => Math.round(v * 1e4) / 1e4), r2(garage.speed), Math.round(c.fuel * 10) / 10, c.lit ? 1 : 0]); }
    return d;
  }
  function hear(m, d) {
    if (!Array.isArray(d)) return; const was = m.car, wasSeat = m.seat; m.to = { x: num(d[0]), y: num(d[1]), z: num(d[2]), ry: num(d[3]), motion: MOTIONS[d[4]] || 'idle' }; m.car = garage?.cars[d[5]] ? d[5] : -1; m.seat = num(d[6]); m.hp = num(d[7]);
    if (!m.root.visible) { m.root.visible = true; m.root.position.set(m.to.x, m.to.y, m.to.z); }
    if (!!d[8] !== m.fallen) { m.fallen = !!d[8]; m.fallen ? m.model.play('die') : m.model.revive?.(); }
    if (was >= 0 && wasSeat === 0 && (m.car !== was || m.seat !== 0)) { garage.taken(garage.cars[was].car, null); m.wheel = null; }
    if (m.car >= 0 && m.seat === 0 && d[10]) { const car = garage.cars[m.car].car; if (garage.atWheel === car) { if (m.id < room.me) garage.exit(); else return; } garage.taken(car, m.name); m.wheel = d[10].map(num); car.fuel = m.wheel[8]; if (!!m.wheel[9] !== !!car.lit) car.setLights(!!m.wheel[9]); }
  }
  const q1 = new THREE.Quaternion(), v1 = new THREE.Vector3();
  function moveMates(dt) {
    const k = 1 - Math.exp(-dt * 11);
    for (const m of mates.values()) { if (!m.to) continue; const p = m.root.position;
      if (m.wheel && m.car >= 0 && m.seat === 0) { const { car, drive } = garage.cars[m.car], w = m.wheel, o = car.root.position; v1.set(w[0], w[1], w[2]); if (o.distanceTo(v1) > 14) o.copy(v1); else o.lerp(v1, k); car.root.quaternion.slerp(q1.set(w[3], w[4], w[5], w[6]).normalize(), k); for (const h of car.wheels || []) h.spin.rotation.x += w[7] * dt / (car.wheelRadius || .35); if (drive) drive.speed = 0; }
      if (m.car >= 0) { const { car } = garage.cars[m.car]; garage.seatOf(car, m.seat, p); m.root.quaternion.copy(car.root.quaternion); m.model.setMotion('idle'); }
      else { v1.set(m.to.x, m.to.y, m.to.z); if (p.distanceTo(v1) > 8) p.copy(v1); else p.lerp(v1, k); const ry = m.root.rotation.y; m.root.rotation.set(0, ry + wrap(m.to.ry - ry) * k, 0); m.model.setMotion(m.to.motion); }
      m.model.update(dt); }
  }

  // ---------- things that are the same for everybody: only what changed is sent ----------
  const pieces = new Map(), piece = (key, get, set, host = false) => pieces.set(key, { get, set, host, was: undefined });
  function listPieces() {
    pieces.clear(); if (garage) { garage.cars.forEach((q, i) => { const { car } = q; piece('car' + i, () => garage.carState(car), d => garage.loadCar(car, d)); piece('gas' + i, () => car.taken || garage.atWheel === car ? null : Math.round(car.fuel * 10) / 10, v => { if (v != null) car.fuel = num(v); }); }); piece('ground', garage.share, garage.loadShare); }
    if (life) { life.survival.spots.forEach((q, i) => piece('spot' + i, () => q.box ? q.box.toJSON() : null, d => life.survival.loadSpot(q, d))); if (life.builder) piece('base', () => life.builder.toJSON(), d => life.builder.load(d)); }
    if (factions) { piece('factions', factions.share, d => { factions.loadShare(d); stores(); }, true); stores(); } if (story) piece('story', story.get, story.set, true);
  }
  function stores() { factions.camps.forEach((c, i) => { if (!pieces.has('store' + i)) piece('store' + i, () => c.store.toJSON(), d => c.store.load(d)); }); }
  const read = p => { try { return JSON.stringify(p.get()) ?? 'null'; } catch { return p.was; } }, remember = () => { for (const p of pieces.values()) p.was = read(p); };
  function sendChanges() { if (factions && room.host) stores(); const out = {}; let n = 0; for (const [k, p] of pieces) { if (p.host && !room.host) continue; const s = read(p); if (s !== p.was) { p.was = s; out[k] = JSON.parse(s); n++; } } if (n) room.send({ t: 'set', d: out }); }
  function takeChanges(d, from) { for (const k in d || {}) { const p = pieces.get(k); if (!p || (p.host && room.host)) continue; try { p.set(d[k]); } catch (e) { console.warn('coop: could not take', k, e.message); } p.was = read(p); } if (room.host) room.send({ t: 'set', d }, { except: from }); }

  // ---------- the host: his enemies see and hit everybody ----------
  let nid = 0, killer = null; const known = e => e.nid ||= ++nid;
  function hostRules() {
    if (!enemies) return; const up = enemies.update.bind(enemies), attack = enemies.onAttack, death = enemies.onDeath, hit = enemies.damage.bind(enemies);
    enemies.update = (dt, pos, o = {}) => { const all = enemies.list, M = [...mates.values()].filter(m => m.alive); if (!M.length) { for (const e of all) e.prey = null; return up(dt, pos, o); }
      const band = all.filter(e => e.band), me = garage?.driving ? null : { root: hero.root }, groups = new Map([[null, []], ...M.map(m => [m, []])]);
      for (const e of all) { if (e.band) continue; let best = null, d = me && hp.alive ? e.root.position.distanceTo(at()) : 1e9; for (const m of M) { const x = e.root.position.distanceTo(m.root.position) - (e.prey === m ? 3 : 0); if (x < d) { d = x; best = m; } } e.prey = best; groups.get(best).push(e); }
      const kept = []; for (const [m, l] of groups) { if (!l.length) continue; enemies.list = l; up(dt, m ? m.root.position : pos, m ? { ...o, playerAlive: true } : o); kept.push(...enemies.list.filter(e => !e.band)); } enemies.list = [...kept, ...band]; };
    enemies.onAttack = (e, n) => e.prey && !e.band ? e.prey.hurt(n, e) : attack?.(e, n);
    enemies.onDeath = e => { if (!killer) return death?.(e); room.send({ t: 'kill', n: e.nid }, { to: killer.peer }); play('death', { position: e.root.position }); };
    enemies.damage = (e, n, dir) => { if (!killer) e.by = null; return hit(e, n, dir); };
  }
  const shown = () => [...(enemies?.list || []).filter(e => !e.band && !e.removed), ...(factions?.people || []).filter(e => e.shown && e.root)];
  function wireActs(e) { const M = e.model; if (!M?.play || M.coopActs) return; M.coopActs = true; const p = M.play; M.play = (a, ...r) => { if (room?.host && mates.size && M.coopOf) room.send({ t: 'act', n: M.coopOf.nid, a }); return p.call(M, a, ...r); }; }
  function picture() {
    const all = shown(); for (const e of all) { known(e); wireActs(e); if (e.model) e.model.coopOf = e; } const P = Object.fromEntries([[0, mine()], ...[...mates.values()].filter(m => m.raw).map(m => [m.id, m.raw])]);
    for (const m of mates.values()) { if (!m.peer || !m.ready) continue; const o = m.root.position, l = [], fresh = []; m.told ||= new Map();
      for (const e of all) { const p = e.root.position; if (Math.hypot(p.x - o.x, p.z - o.z) > 100) continue; const as = `${e.faction}:${e.weapon}`; if (m.told.get(e.nid) !== as) { // new here, or changed sides or weapon
          const d = e.band ? { band: 1, ...factions.describe(e) } : describe(e); if (!d) continue; m.told.set(e.nid, as); fresh.push([e.nid, d, e.name || '', r2(e.radius || .35)]); } l.push([e.nid, r2(p.x), r2(p.y), r2(p.z), r2(e.root.rotation.y), Math.max(0, MOTIONS.indexOf(e.model?.motion ?? 'idle')), r2(Math.max(0, e.health / e.maxHealth)), e.maxHealth, (e.alive ? 1 : 0) + (!e.band || (e.foe && e.alive) ? 2 : 0) + (e.surrender ? 4 : 0) + (e.target && !e.surrender ? 8 : 0) + (e.order === 'raid' || e.order === 'leave' ? 16 : 0)]); }
      if (fresh.length) room.send({ t: 'who', l: fresh }, { to: m.peer }); room.send({ t: 'w', q: seq, l, P }, { to: m.peer, fast: true }); }
    seq++;
  }

  // ---------- a guest talks to somebody: the host's game holds the talk with the guest's bag, the guest sees it and chooses ----------
  const counts = () => { const o = {}; for (const s of inv.slots) if (s) o[s.id] = (o[s.id] || 0) + s.n; return o; }, clean = s => s && items[s.id] && s.n > 0 ? { id: s.id, n: Math.min(999, Math.floor(s.n)) } : null; let talks = 0;
  function borrow(m, b, fn) {
    const keep = { slots: inv.slots, gear: inv.gear, listeners: inv.listeners }, p = at().clone(), q = hero.root.quaternion.clone(), { dialogue, toast, banner } = ui, own = ['dialogue', 'toast', 'banner'].filter(k => Object.hasOwn(ui, k)), tell = d => room?.send(d, { to: m.peer });
    try {
      inv.listeners = new Set(); inv.slots = keep.slots.map((_, i) => clean(b?.slots?.[i])); inv.gear = Object.fromEntries(Object.keys(keep.gear).map(g => [g, clean(b?.gear?.[g])])); at().copy(m.root.position); hero.root.quaternion.copy(m.root.quaternion); if (factions) factions.actor = m;
      ui.dialogue = (who, text, buttons = [['Goodbye']]) => { m.talk = { k: ++talks, buttons, from: m.root.position.clone() }; tell({ t: 'talk', k: talks, who, text, l: buttons.map(b => b[0]) }); }; ui.toast = (t, o) => { const i = Object.keys(items).find(k => items[k].icon === o?.icon) || (typeof o?.icon === 'string' && o.icon.length < 20 ? o.icon : 'chat'); tell({ t: 'say', x: t, i }); }; ui.banner = (a, c) => { banner.call(ui, a, c); tell({ t: 'banner', a, b: c }); };
      const was = counts(), hand = inv.gear.hand?.id; fn(); const now = counts(), d = {}; for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) if ((now[id] || 0) !== (was[id] || 0)) d[id] = (now[id] || 0) - (was[id] || 0); const gone = hand && !inv.gear.hand; if (Object.keys(d).length || gone) tell({ t: 'bag', d, hand: gone ? hand : null });
    } finally { Object.assign(inv, keep); at().copy(p); hero.root.quaternion.copy(q); Object.assign(ui, { dialogue, toast, banner }); if (factions) factions.actor = null; void own; }
  }
  function asked(m, a) { // from a guest
    const near = o => Math.hypot(o.x - m.root.position.x, o.z - m.root.position.z) < 6;
    if (a.a === 'talk') { const e = factions?.people.find(e => e.nid === a.v); if (e && e.root && near(e.root.position) && factions.canTalk(e)) { const f = e.faction; borrow(m, a.bag, () => factions.meet(e)); if (m.talk) m.talk.ok = () => e.faction === f && (e.alive || f === 'you'); } }
    else if (a.a === 'flag') { const c = factions?.camps[a.v]; if (c && near(c)) borrow(m, a.bag, () => factions.claim(a.v)); } else if (a.a === 'gift') { const id = a.v?.id; if (factions?.camps.some(c => c.owner === id && Math.hypot((c.base || c).x - m.root.position.x, (c.base || c).z - m.root.position.z) < 45)) factions.change(id, Math.max(0, Math.min(10, num(a.v.n)))); } else if (a.a === 'squad') borrow(m, a.bag, () => factions?.whistle()); else if (a.a === 'plant') borrow(m, a.bag, () => factions?.plant());
    else if (a.a === 'use') { const t = things?.().find(t => !t.gone && t.label === a.v?.label && Math.hypot(t.pos.x - a.v.x, t.pos.z - a.v.z) < 1.5); if (t && near(t.pos)) borrow(m, a.bag, () => t.use()); }
    else if (a.a === 'pick') { const T = m.talk; if (!T || T.k !== a.v?.k) return; m.talk = null; if (T.ok && !T.ok()) return room.send({ t: 'say', x: 'Too late, somebody else was faster', i: 'chat' }, { to: m.peer }); const go = T.buttons[a.v.i]?.[1]; if (go) { borrow(m, a.bag, go); if (m.talk && T.ok) m.talk.ok = T.ok; } }
    sendT = 0; pieceT = 0;
  }
  const ask = (a, v) => room?.send({ t: 'ask', a, v, bag: { slots: inv.slots, gear: inv.gear } });
  function takeBag(d) { const back = []; for (const id in d) { if (!items[id]) continue; const n = Math.floor(num(d[id])); if (n < 0) inv.remove(id, Math.min(-n, inv.count(id))); else if (n) { const left = inv.add(id, n); if (left) back.push([id, left]); } } if (back.length) { say('Your bag is full: the host keeps the rest for you', 'bag'); room.send({ t: 'back', l: back }); } }

  // ---------- a guest: the enemies and people are pictures of the host's ----------
  const dolls = new Map(), coming = []; let lastSeq = -1, making = 0;
  function guestRules() {
    if (!enemies) return; for (const e of enemies.list) e.root.removeFromParent(); enemies.list = [];
    enemies.update = dt => { const k = 1 - Math.exp(-dt * 10); making -= dt; if (coming.length && making <= 0) { making = .12; born(coming.shift()); }
      for (const [id, e] of dolls) { if (!e.to) continue; const [x, y, z, ry, mo] = e.to, p = e.root.position; v1.set(x, y, z); if (p.distanceTo(v1) > 6) p.copy(v1); else p.lerp(v1, k); e.root.rotation.y += wrap(ry - e.root.rotation.y) * k; if (factions?.beg && (e.surrender || e.begT !== undefined)) factions.beg(e, dt); else { if (e.alive) e.model.setMotion?.(MOTIONS[mo] || 'idle'); e.model.update?.(dt); } if ((e.gone += dt) > 1.5) bury(id); } sortDolls(); };
    enemies.damage = (e, n, dir) => { if (!e.alive) return false; room.send({ t: 'hit', n: e.nid, d: r2(n), v: dir ? [r2(dir.x), r2(dir.z)] : null }); e.model.play?.('hit'); e.health -= n; return e.health <= 0; };
  }
  const sortDolls = () => { enemies.list = [...dolls.values()].filter(e => e.foe || !e.alive); };
  function born([id, d, label, radius]) { if (dolls.has(id)) return; let f = null; try { f = d.band ? factions.figure(d) : { model: make(d) }; } catch (e) { console.warn('coop: cannot draw', d, e.message); } if (!f?.model) return; const m = f.model; m.revive?.(); const e = { nid: id, model: m, root: m.root, free: f.free, name: label, radius, alive: true, health: 1, maxHealth: 1, foe: false, gone: 0, velocity: new THREE.Vector3(), stagger: 0, spec: d, to: null }; m.root.visible = false; m.root.traverse(o => { o.userData.enemy = e; }); scene.add(m.root); dolls.set(id, e); if (late.has(id)) { seeDoll(e, late.get(id)); late.delete(id); } }
  const late = new Map(); function bury(id) { const e = dolls.get(id); if (!e) return; dolls.delete(id); if (e.dropped) factions?.disarm?.(e, false); e.root.removeFromParent(); e.free?.(); late.set(id, null); specs.has(id) || late.delete(id); }
  const specs = new Map();
  function seeDoll(e, a) { if (!a) return; if (!e.to) { e.root.position.set(a[1], a[2], a[3]); e.root.rotation.y = a[4]; e.root.visible = true; } e.to = a.slice(1, 6).map(num); e.gone = 0; e.maxHealth = a[7]; if (e.alive || a[8] & 1) e.health = a[6] * a[7]; const alive = !!(a[8] & 1); if (e.alive && !alive) e.model.play?.('die'); if (!e.alive && alive) e.model.revive?.(); e.alive = alive; e.foe = !!(a[8] & 2); e.surrender = !!(a[8] & 4); e.busy = !!(a[8] & 8); e.away = !!(a[8] & 16); }
  function seeWorld(m) {
    if (m.q < lastSeq) return; lastSeq = m.q; for (const a of m.l || []) { const e = dolls.get(a[0]); if (e) seeDoll(e, a); else if (specs.has(a[0]) && !coming.some(c => c[0] === a[0])) coming.push(specs.get(a[0])); }
    coming.sort((a, b) => near(m.l, a[0]) - near(m.l, b[0])); for (const id in m.P || {}) if (+id !== room.me) { const f = mates.get(+id); if (f) hear(f, m.P[id]); }
  }
  const near = (l, id) => { const a = l.find(o => o[0] === id); return a ? Math.hypot(a[1] - at().x, a[3] - at().z) : 1e4; };

  // ---------- falling and getting up ----------
  function rules() { const die = hp.onDeath; hp.onDeath = (...a) => { if (!room) return die?.(...a); down = 7; hero.play('die'); if (garage?.driving) garage.riding ? garage.unride() : garage.exit(); ui.banner('You are down', 'You will be back on your feet in a moment'); }; const over = ui.gameOver.bind(ui); ui.gameOver = o => { if (!room) return over(o); if (o?.win) { ui.banner(o.title || 'You won', 'Play on together as long as you like'); play('levelup'); } }; }
  function getUp() { down = 0; hero.revive?.(); hp.reset(); hp.value = hp.max * .6; const m = [...mates.values()].filter(m => m.to && !m.fallen).sort((a, b) => a.root.position.distanceTo(at()) - b.root.position.distanceTo(at()))[0], [x, z] = m ? [m.root.position.x + 1.4, m.root.position.z + 1.4] : spawn(); at().set(x, player.groundAt(x, z), z); player.velocity?.set(0, 0, 0); cam.first = true; }

  // ---------- messages ----------
  const hello = () => ({ name, gear: Object.fromEntries(Object.entries(inv.gear).filter(([, s]) => s).map(([k, s]) => [k, s.id])) });
  function message(m, peer) {
    if (!room || !m || typeof m !== 'object') return;
    if (room.host) { const f = mates.get(peer.id);
      if (m.t === 'hello') { const n = mate(peer.id, m); n.peer = peer; dress(n, m.gear); room.send({ t: 'welcome', world, story: story?.get(), life: life?.toJSON(), factions: factions?.share(), at: [r2(at().x), r2(at().z)], players: [[0, hello()], ...[...mates.values()].filter(o => o !== n).map(o => [o.id, { name: o.name, gear: o.ids }])] }, { to: peer }); n.ids = m.gear; room.send({ t: 'joined', id: peer.id, name: n.name, gear: m.gear }, { except: peer }); say(`${n.name} joined you`); play('levelup'); return; }
      if (!f) return; if (m.t === 'me') { if (m.q < (f.q ?? -1)) return; f.q = m.q; f.raw = m.d; hear(f, m.d); } else if (m.t === 'ask') asked(f, m); else if (m.t === 'back') { for (const [id, n] of m.l || []) if (items[id]) inv.add(id, Math.min(99, Math.floor(num(n)))); } else if (m.t === 'ready') { f.ready = true; f.told = new Map(); } else if (m.t === 'set') takeChanges(m.d, peer);
      else if (m.t === 'hit') { const e = shown().find(e => e.nid === m.n); if (e?.alive) { killer = f; e.by = f; try { enemies.damage(e, Math.min(500, num(m.d)), m.v ? new THREE.Vector3(num(m.v[0]), 0, num(m.v[1])) : null); } finally { killer = null; } } }
      else if (m.t === 'game') { room.send(m, { except: peer }); api.onTell?.(m.d, f); }
      else if (m.t === 'swing') { f.model.play(m.a); room.send({ t: 'swing', id: f.id, a: m.a }, { except: peer }); } else if (m.t === 'gear') { f.ids = m.gear; dress(f, m.gear); room.send({ t: 'gear', id: f.id, gear: m.gear }, { except: peer }); }
      return; }
    if (m.t === 'w') return seeWorld(m); if (m.t === 'who') { for (const w of m.l) { const e = dolls.get(w[0]), to = e?.to; specs.set(w[0], w); if (e) { bury(w[0]); making = 0; born(w); const n = dolls.get(w[0]); if (n && to) { n.root.position.set(to[0], to[1], to[2]); n.root.rotation.y = to[3]; n.root.visible = true; n.to = to; } } } return; }
    if (m.t === 'talk') return ui.dialogue(String(m.who), String(m.text), m.l.map((b, i) => [String(b), () => ask('pick', { k: m.k, i })])); if (m.t === 'say') return say(String(m.x), items[m.i]?.icon || m.i); if (m.t === 'banner') return ui.banner(m.a, m.b);
    if (m.t === 'bag') { if (m.hand && inv.gear.hand?.id === m.hand) { inv.gear.hand = null; inv.changed(); } takeBag(m.d); if (m.from) { say(`${m.from} brings: ${Object.entries(m.d).map(([id, n]) => `${items[id]?.name || id}${n > 1 ? ' × ' + n : ''}`).slice(0, 5).join(', ')}`, 'chest'); play('pickup'); } return; } if (m.t === 'set') return takeChanges(m.d);
    if (m.t === 'act') { const e = dolls.get(m.n); if (e && m.a !== 'die') { e.model.play?.(m.a); if (m.a === 'attack') play(e.model.gun ? 'gunshot' : 'swing', { position: e.root.position, volume: .5 }); } return; }
    if (m.t === 'hurt') { const e = dolls.get(m.by) || { root: { position: at().clone() }, stagger: 0 }; if (hp.alive) enemies?.onAttack ? enemies.onAttack(e, num(m.n)) : hp.damage(num(m.n)); return; }
    if (m.t === 'kill') { const e = dolls.get(m.n); if (e) { if (e.alive) { e.alive = false; e.model.play?.('die'); } enemies.onDeath?.(e); } return; }
    if (m.t === 'joined') { const n = mate(m.id, m); dress(n, m.gear); return say(`${n.name} joined`); } if (m.t === 'left') return lose(m.id);
    if (m.t === 'swing') return mates.get(m.id)?.model.play(m.a); if (m.t === 'gear') { const n = mates.get(m.id); return n && dress(n, m.gear); }
    if (m.t === 'game') return api.onTell?.(m.d, null); if (m.t === 'welcome') welcome(m);
  }
  let arrive = null;
  function welcome(m) {
    world = m.world; const own = life?.toJSON(); newGame(); guestRules(); const host = m.players[0][1].name || 'Friend'; if (factions) { factions.visitor(host); factions.ask = ask; factions.nearby = () => [...dolls.values()].filter(e => e.spec.band && e.to); }
    if (life && m.life) { const d = m.life; for (const k of ['food', 'water', 'rest', 'rad', 'sick']) if (d.survival) delete d.survival[k]; life.load(d); } if (factions && m.factions) factions.loadShare(m.factions);
    try { const bag = JSON.parse(localStorage.getItem(`coop-bag:${game}:${world}`)); if (bag) inv.load(bag); } catch { /* first visit */ }
    for (const [id, p] of m.players) { const n = mate(id, p); dress(n, p.gear); } const x = m.at[0] + 1.6, z = m.at[1] + 1.6; at().set(x, player.groundAt(x, z), z); cam.first = true; listPieces(); remember(); story?.set(m.story); pieces.get('story') && (pieces.get('story').was = read(pieces.get('story')));
    room.send({ t: 'ready' }); arrive?.(); arrive = null; ui.banner(`${host}'s world`, 'You are in'); void own;
  }

  // ---------- starting, joining, leaving ----------
  let worker = null, lastTick = 0, wired = false;
  function begin() {
    if (!wired) { wired = true; rules(); const down0 = input.isDown.bind(input), press = input.wasPressed.bind(input), quiet = () => room && (!ui.playing || down > 0); input.isDown = c => !quiet() && down0(c); input.wasPressed = c => !quiet() && press(c);
      const p = hero.play; hero.play = (a, ...r) => { const ok = p.call(hero, a, ...r); if (room && ok !== false && ['attack', 'swing', 'punch', 'hit'].includes(a)) room.send({ t: 'swing', a, id: 0 }); return ok; }; if (fighter?.swing) { const s = fighter.swing.bind(fighter); fighter.swing = (...a) => { const ok = s(...a); if (room && ok) room.send({ t: 'swing', a: 'swing', id: 0 }); return ok; }; }
      let was = ''; inv.onChange(() => { if (!room) return; const g = hello().gear, s = JSON.stringify(g); if (s !== was) { was = s; room.send({ t: 'gear', gear: g, id: 0 }); } });
      addEventListener('pagehide', () => { keepBag(); room?.close(); });
      // a browser stops drawing a page that is not in front: a worker keeps the world going for the friends
      try { worker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); worker.onmessage = () => { const t = performance.now(), dt = Math.min(.1, (t - lastTick) / 1000); lastTick = t; if (document.hidden && room && tick) tick(dt); }; } catch { /* then the world waits while the page is hidden */ } }
    room.onMessage = (m, p) => { try { message(m, p); } catch (e) { console.error('coop: ' + e.message, e); } };
  }
  const keepBag = () => { if (room && !room.host && world) try { localStorage.setItem(`coop-bag:${game}:${world}`, JSON.stringify(inv)); } catch { /* no room */ } };
  async function host(old) {
    room = await hostRoom(game, { max }); try { const k = 'coop-world:' + game; world = old && localStorage.getItem(k) || Math.random().toString(36).slice(2, 10); localStorage.setItem(k, world); } catch { world = 'w'; }
    begin(); hostRules(); ui.play(old ? loadGame : newGame); listPieces(); remember(); room.onLeave = p => { lose(p.id); room.send({ t: 'left', id: p.id }); }; ui.banner(room.code, 'Your code. Friends press Play together and type it'); say(`Your code is ${room.code}. It is also on the pause screen.`); return room.code;
  }
  async function join(code) {
    room = await joinRoom(game, code); begin(); room.onLeave = () => { keepBag(); const n = mates.get(0)?.name || 'Your friend'; room = null; ui.card(`<h2>The game has ended</h2><p>${esc(n)} closed the game or lost the connection. Your bag is kept for the next time.</p>`, [{ label: 'Main menu', icon: 'home', main: true, go: () => location.replace(location.pathname) }]); ui.state = 'over'; };
    const inside = new Promise((a, b) => { arrive = a; setTimeout(() => b(new Error('Your friend\'s game did not send its world. Try again.')), 60000); }); room.send({ t: 'hello', ...hello() }); await inside; ui.play(); return true;
  }
  /** back to the title: a fresh page, so nothing of the shared world stays in your own game */
  function leave() { if (!room) return false; keepBag(); if (room.host) api.onSave?.(); room.close(); room = null; location.replace(location.pathname); return true; }

  // ---------- the screens ----------
  const box = 'font:inherit;color:var(--ink);background:#17181b;border:1px solid var(--line);border-radius:var(--r);padding:.55em .7em;pointer-events:auto;user-select:text;width:100%;box-sizing:border-box';
  function screen(back, code = '') {
    const busy = t => { const e = card.querySelector('.co-say'); if (e) { e.textContent = t; e.style.color = 'var(--dim)'; } }, fail = e => { room?.close?.(); room = null; const s = card.querySelector('.co-say'); if (s) { s.textContent = e.message; s.style.color = '#ff9d7a'; } on(true); }, on = v => card.querySelectorAll('button').forEach(b => { b.disabled = !v; b.style.opacity = v ? '' : .5; });
    const named = () => { name = (card.querySelector('.co-name').value.trim() || 'Player').slice(0, 16); try { localStorage.setItem('coop-name', name); } catch { /* private window */ } }, goHost = old => async () => { named(); on(false); busy('Opening your game...'); try { await host(old); } catch (e) { fail(e); } }, goJoin = async () => { named(); const c = cleanCode(card.querySelector('.co-code').value); on(false); busy('Looking for your friend. Loading the world takes a moment...'); try { await join(c); } catch (e) { fail(e); } };
    const card = ui.card(`<h2>Play together</h2><p style="margin:0 0 1em">One of you hosts and gets a code. The others join with it. Up to ${max} players.</p><label style="display:block;margin-bottom:.8em;text-align:left">Your name<input class="co-name" maxlength="16" value="${esc(name)}" style="${box}"></label><label style="display:block;text-align:left">A friend's code<input class="co-code" maxlength="7" placeholder="K7M2P" autocomplete="off" spellcheck="false" value="${esc(code)}" style="${box};text-transform:uppercase;letter-spacing:.3em;font-weight:700"></label><p class="co-say" role="status" style="min-height:1.4em;margin:.8em 0 0;color:var(--dim)"></p>`,
      [{ label: 'Join with the code', icon: 'play', main: true, go: goJoin }, ...(loadGame && canLoad() ? [{ label: 'Host my saved game', icon: 'home', go: goHost(true) }] : []), { label: 'Host a new game', icon: 'home', go: goHost(false) }, { label: 'Back', icon: 'back', go: back }]);
    card.querySelectorAll('input').forEach(i => { i.onkeydown = i.onkeyup = e => { e.stopPropagation(); if (e.type === 'keydown' && e.key === 'Enter' && i.classList.contains('co-code')) goJoin(); }; }); if (code) card.querySelector('.co-name').focus();
  }
  const link = () => `${location.origin}${location.pathname}?join=${room.code}`;
  function menu(where, back) { if (where === 'title') { const c = cleanCode(new URLSearchParams(location.search).get('join')); if (c.length === 5 && !menu.asked) { menu.asked = true; setTimeout(() => screen(back, c)); } return [{ label: 'Play together', icon: 'chat', go: () => screen(back) }]; } return room ? [{ label: `Copy the link · code ${room.code}`, icon: 'chat', go: () => { navigator.clipboard?.writeText(link()).then(() => say('The link is copied. Send it to your friends'), () => say(link())); } }] : []; }

  const api = {
    get on() { return !!room; }, get guest() { return !!room && !room.host; }, get host() { return !!room && room.host; }, get code() { return room?.code || null; }, get mates() { return [...mates.values()]; }, get down() { return down > 0; }, hostGame: host, joinGame: join, leave, menu, screen, onSave: null, dolls, /** something of your own that all friends must see at once: coop.tell({ k: 'boom', x, z }), and coop.onTell = d => ... in every game */ tell: d => room?.send({ t: 'game', d }), onTell: null, /** a guest uses one of your own spots: the host's game does it with his bag */ use: t => ask('use', { label: t.label, x: t.pos.x, z: t.pos.z }),
    marks: () => [...mates.values()].filter(m => m.to).map(m => ({ x: m.root.position.x, z: m.root.position.z, name: m.name, color: COLORS[m.id % 4] })),
    update(dt) {
      if (!room) return; lastTick = performance.now(); if (garage) garage.seat = Math.min(3, room.host ? 1 : seatFree()); moveMates(dt);
      if (down > 0) { player.velocity?.set(0, 0, 0); if ((down -= dt) <= 0) getUp(); }
      if ((sendT -= dt) <= 0) { sendT = .083; if (room.host) picture(); else room.send({ t: 'me', q: seq++, d: mine() }, { fast: true }); }
      if ((pieceT -= dt) <= 0) { pieceT = .5; if (mates.size || !room.host) sendChanges(); if (!room.host && (stats = (stats || 0) + 1) % 20 === 0) keepBag(); }
    },
  };
  // the first empty seat beside the driver
  function seatFree() { const car = carIndex(garage.driving), taken = new Set([...mates.values()].filter(m => m.car === car && car >= 0).map(m => m.seat)); if (garage.riding && !taken.has(garage.seat)) return garage.seat; for (let i = 1; i < 4; i++) if (!taken.has(i)) return i; return 3; }
  return api;
}
