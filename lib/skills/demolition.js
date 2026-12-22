// demolition.js: buildings that come down, fuel barrels that blow up, dynamite to throw, and people who fall as ragdolls. Built on physics/physics.js.
//   import { createDemolition, BOOM_ITEMS } from './lib/skills/demolition.js';       // const ITEMS = { ...BOOM_ITEMS, ...yours }: dynamite
//   const boom = createDemolition({ scene, look, hero, player, cam, input, hp, enemies, colliders, groundAt, audio, life, ui, inv });    // after all of these and after enemies.onAttack is set; life, ui and inv may be left out
//   boom.building(20, -40, { w: 7, d: 6, floors: 2, ry: .4, kind: 'concrete' });     // concrete, brick or shack. On level ground. The door is on its +z side
//   boom.barrel(24, -36);                                                            // red fuel barrel: a blow or a blast sets it off
//   every frame after player.update, enemies.update and coop.update, before cam.update:  boom.update(dt);      // T throws dynamite
//   the blade lands on e:  boom.hit(e, 18, dir); enemies.damage(e, 20, dir);         // hit FIRST. 18 a cut, 36 heavy, 120 knocks down
//   the same swing:        boom.strike();                                            // barrels, rubble and loose things in front
//   boom.throwDynamite();                                                            // takes one from the bag, throws it where the camera looks
//   boom.explode(x, y, z, { radius: 6, damage: 90 });                                // your own rocket, mine, gas tank...
//   bystanders: () => factions.people in the options: friendly people near a blast are knocked over too, unhurt
//   save: boom: boom.toJSON()      load: boom.load(d.boom)      new game: boom.reset()
//   friends (coop.js): boom.link(coop) once;   createCoop's story.get gives boom: boom.toJSON(), its story.set calls boom.merge(d.boom)
// A building costs one or two draw calls until something blows up beside it; only then it becomes 20 to 50 real pieces, and 14 seconds later its rubble is one mesh again.
import * as THREE from 'three';
import { Physics, movingMaterial } from './physics/physics.js';
import { box } from './physics/engine.js';
import { mergeStatic } from '../ember3d/perf.js';
import { M } from '../ember3d/real/textures.js';
import { photo } from './real-icons.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), PI = Math.PI, H = 2.7, SLAB = .2, WALL = H - SLAB;
// wall, floor and trim: [surface, color, the surface used when the wasteland kit is not in the game, its color]
const KINDS = {
  concrete: { wall: ['wConc', 0xb4ac9e, 'concrete', 0x9b958a], floor: ['wConc', 0x8f897e, 'concrete', 0x85807a], trim: ['wConc', 0x77726a, 'concrete', 0x6c6862], thick: .24, kg: 900, breaks: 7, sound: 'stone' },
  brick: { wall: ['wBrick', 0xc9b4a8, 'brick', 0x8a5a48], floor: ['wConc', 0x9a948a, 'concrete', 0x8b8478], trim: ['wConc', 0xb8b0a2, 'concrete', 0xa09a8e], thick: .26, kg: 800, breaks: 6.5, sound: 'stone' },
  shack: { wall: ['wTin', 0xa89a8c, 'rust', 0x8a6a50], floor: ['wTin', 0x7c6a5c, 'rust', 0x6a5a4e], trim: ['wood', 0x6d553c, 'wood', 0x6d553c], thick: .07, kg: 500, breaks: 6, sound: 'metal' },
};
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- dynamite ----------
let stickModel = null;
function dynamite() {
  if (!stickModel) {
    stickModel = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: 0x9c2a1e, roughness: .75 }), tape = new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: .6 }), cord = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: .9 }), end = new THREE.MeshStandardMaterial({ color: 0xc7a988, roughness: .9 });
    const at = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; stickModel.add(o); return o; };
    for (const [x, z] of [[0, .021], [.0185, -.0105], [-.0185, -.0105]]) { at(new THREE.CylinderGeometry(.018, .018, .2, 18), red, x, 0, z); for (const y of [-.1, .1]) at(new THREE.CylinderGeometry(.0165, .0165, .004, 18), end, x, y, z); }
    for (const y of [-.05, .05]) at(new THREE.TorusGeometry(.034, .0045, 8, 30).rotateX(PI / 2).scale(1, 3, 1), tape, 0, y, 0);
    at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, .1, .02), V(.004, .135, .024), V(.022, .155, .02), V(.034, .15, .006)]), 20, .0028, 7), cord, 0, 0, 0);
  }
  return stickModel.clone();
}
export { dynamite as dynamiteModel };
export const BOOM_ITEMS = { dynamite: { name: 'Dynamite', stack: 10, price: 25, desc: 'Press T to throw it. Two and a half seconds, so do not stand there.', get image() { return this._i ||= photo(dynamite(), { turn: [.5, .5, .35] }); } } };

/** The pieces of one building, from its own middle: [width, height, depth, x, y, z, turn, is a floor, trim]. trim: boxes fixed on the piece, [w, h, d, x, y, z, iron]. */
function plan(o) {
  const { w, d, floors, kind } = o, K = KINDS[kind], T = K.thick, R = random(o.seed), out = [], put = (...p) => out.push(p);
  for (let f = 0; f < floors; f++) {
    const y = f * H;
    for (const [len, cx, cz, ry, front] of [[w, 0, d / 2 - T / 2, 0, true], [w, 0, -d / 2 + T / 2, PI, false], [d - T * 2, w / 2 - T / 2, 0, PI / 2, false], [d - T * 2, -w / 2 + T / 2, 0, -PI / 2, false]]) {
      const n = Math.max(1, Math.round(len / 2.1)), l = len / n, open = Math.floor(n / 2), c = Math.cos(ry), s = Math.sin(ry), side = (a, b, x, h, trim = []) => put(a - .012, b - .012, T, cx + x * c, y + h, cz - x * s, ry, false, trim), shack = kind === 'shack', E = .05;
      const post = x => [.3, WALL - .02, T + E * 2, x, 0, 0], bars = (a, h0, h1) => [[.04, h1 - h0, .05, 0, (h1 - h0) / 2, 0, 1], [a, .04, .05, 0, (h1 - h0) * .55, 0, 1]];
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + l * (i + .5), door = f === 0 && front && i === open, window = !door && (i === open || R() < .25) && l > 1.4;
        if (floors > 1 && f === floors - 1 && !door && R() < .16) continue;   // years without repair
        const ends = shack ? [] : [...(i === 0 ? [post(-l / 2 + .15)] : []), ...(i === n - 1 ? [post(l / 2 - .15)] : [])];
        if (!door && !window) { side(l, WALL, x, WALL / 2, shack ? [[l - .05, .09, .05, 0, .7, .05], [l - .05, .09, .05, 0, -.7, .05]] : ends); continue; }
        const jamb = (l - (door ? 1.15 : 1.2)) / 2, low = door ? 0 : .95, high = 2.08; const gap = door ? 1.15 : 1.2; if (low) side(l, low, x, low / 2, [[gap + .16, .08, T + .16, 0, low / 2 - .03, 0], ...(R() < .7 ? bars(gap, 0, high - low).map(b => [b[0], b[1], b[2], b[3], b[4] + low / 2, b[5], 1]) : [])]);
        side(l, WALL - high, x, (WALL + high) / 2, [[gap + .36, .18, T + .08, 0, -(WALL - high) / 2 + .09, 0]]);
        for (const q of [-1, 1]) side(jamb, high - low, x + q * (l - jamb) / 2, (high + low) / 2, ends.length && (q < 0 ? i === 0 : i === n - 1) ? [[.3, high - low - .02, T + E * 2, q * (jamb / 2 - .15), 0, 0]] : door ? [[.08, high, T + .06, -q * (jamb / 2 - .04), 0, 0]] : []);
      }
    }
    const over = kind === 'shack' ? .5 : .16; for (const q of [-1, 1]) put(w / 2 + over / 2 - .01, SLAB - .01, d + over, q * (w / 4 + over / 4), y + WALL + SLAB / 2, 0, 0, true, []);
  }
  if (kind !== 'shack') for (const [len, x, z, ry] of [[w, 0, d / 2 - .1, 0], [w, 0, -d / 2 + .1, 0], [d - .4, w / 2 - .1, 0, PI / 2], [d - .4, -w / 2 + .1, 0, PI / 2]]) { const n = Math.max(2, Math.round(len / 1.6)), l = len / n; for (let i = 0; i < n; i++) { if (R() < .3) continue; const h = .34 + (R() < .25 ? -.14 : 0), o = -len / 2 + l * (i + .5); put(l - .02, h, .18, x + o * Math.cos(ry), floors * H + h / 2 + .002, z - o * Math.sin(ry), ry, false, []); } }
  return out;
}

export function createDemolition({ scene, look = null, hero, player, cam = null, input = null, hp = null, enemies = null, colliders = player.colliders, groundAt = player.groundAt, audio = null, life = null, ui = null, inv = null, ragdolls = true, bystanders = null, onFall = null, throwKey = 'KeyT' }) {
  const ground = groundAt, fx = look?.fx || null, phys = new Physics({ scene, groundAt: ground, colliders: [...colliders], audio, fx }), houses = [], barrels = [], sticks = [], lists = [...new Set([colliders, player.colliders])];
  phys.walker(player); const play = (n, o) => { try { audio?.play(n, o); } catch { /* no sound */ } }, at = () => hero.root.position;
  const block = c => { for (const l of lists) l.push(c); return { c, body: phys.wall(c) }; }, free = b => { for (const l of lists) { const i = l.indexOf(b.c); if (i >= 0) l.splice(i, 1); } phys.world.remove(b.body); };
  const mats = K => [K.wall, K.floor, K.trim].map(m => M[m[0]] ? movingMaterial(m[0], m[1]) : movingMaterial(m[2], m[3])), iron = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: .8, metalness: .4 });

  // ---------- buildings ----------
  function building(x, z, { w = 6, d = 5, floors = 1, ry = 0, kind = 'concrete', y = ground(x, z), seed = houses.length * 37 + 11, name = '' } = {}) {
    if (!KINDS[kind]) { console.warn(`demolition: no kind '${kind}'. There is: ${Object.keys(KINDS).join(' ')}`); kind = 'concrete'; }
    const h = { id: houses.length, x, y, z, w, d, floors, ry, kind, seed, name, state: 'up', still: null, walls: [], parts: [], t: 0 }; h.plan = plan(h); houses.push(h); stand(h); return h;
  }
  const place = (h, p, m) => { const c = Math.cos(h.ry), s = Math.sin(h.ry); m.position.set(h.x + p[3] * c + p[5] * s, h.y + p[4], h.z - p[3] * s + p[5] * c); m.rotation.set(0, h.ry + p[6], 0); return m; };
  const mesh = (h, p) => { const [wall, floor, trim] = mats(KINDS[h.kind]), m = new THREE.Mesh(new THREE.BoxGeometry(p[0], p[1], p[2]), p[7] ? floor : wall); for (const t of p[8]) { const c = new THREE.Mesh(new THREE.BoxGeometry(t[0], t[1], t[2]), t[6] ? iron : trim); c.position.set(t[3], t[4], t[5]); c.castShadow = c.receiveShadow = true; m.add(c); } m.castShadow = m.receiveShadow = true; return m; };
  function bake(h, list) { const g = new THREE.Group(); g.name = 'building'; for (const m of list) g.add(m); mergeStatic(g, { cell: 0 }); scene.add(g); h.still = g; }
  function clean(h) { if (h.still) { scene.remove(h.still); h.still.traverse(o => o.geometry?.dispose()); h.still = null; } h.walls.splice(0).forEach(free); for (const t of h.parts.splice(0)) if (!t.gone) t.remove(); }
  function stand(h) { clean(h); h.state = 'up'; bake(h, h.plan.map(p => place(h, p, mesh(h, p)))); for (const p of h.plan) if (!p[7] && p[4] < H && p[4] - p[1] / 2 < 1.6) { const m = place(h, p, new THREE.Object3D()); h.walls.push(block({ x: m.position.x, z: m.position.z, hw: p[0] / 2, hd: p[2] / 2, rot: h.ry + p[6], y0: m.position.y - p[1] / 2, y1: m.position.y + p[1] / 2 })); } }
  /** From one drawing to real pieces. */
  function wake(h, from = null) {
    if (h.state === 'loose') { h.t = 0; return; } const again = h.state === 'down', old = h.left; clean(h); h.state = 'loose'; h.t = 0; const K = KINDS[h.kind];
    
    h.parts = (again ? old || [] : h.plan.map(p => ({ p }))).map(({ p, pos, q }) => { const m = mesh(h, p); if (pos) { m.position.fromArray(pos); m.quaternion.fromArray(q); } else place(h, p, m); const t = phys.add(m, { mass: Math.min(600, Math.max(8, p[0] * p[1] * p[2] * K.kg)), material: K.sound, breaks: K.breaks, body: box(p[0], p[1], p[2]), friction: .75 }); t.plan = p; t.floor = Math.floor(p[4] / H); return t; });
    if (!again) { h.give = 0; h.from = from; onFall?.(h); }
  }
  /** A stack of slabs is steady and would stand there with a hole in it, so the walls give way, storey after storey, away from the blast. */
  function giveWay(h) {
    const f = h.give++, c = Math.cos(h.ry), s = Math.sin(h.ry), walls = h.parts.filter(t => !t.gone && !t.broken && !t.plan[7] && t.floor === f); let n = 0;
    for (const t of walls) { const [ox, oz] = [t.plan[3] * c + t.plan[5] * s, t.plan[5] * c - t.plan[3] * s], l = Math.hypot(ox, oz) || 1; let ax = 0, az = 0; if (h.from) { ax = h.x - h.from.x; az = h.z - h.from.z; const k = Math.hypot(ax, az) || 1; ax /= k; az /= k; } const v = f ? 1.6 : 2.6, j = .7 + Math.random() * .7; t.push((ax * .9 + ox / l * .7) * v * j, .1, (az * .9 + oz / l * .7) * v * j).spin((Math.random() - .5) * 2.4, (Math.random() - .5), (Math.random() - .5) * 2.4); if (f === 0 && n < 4 && Math.random() < .35) { n++; t.smash(3); } }
    if (fx) for (let i = 0; i < 10; i++) fx.step?.(h.x + (Math.random() - .5) * h.w * 1.3, h.z + (Math.random() - .5) * h.d * 1.3); if (f === 0) play('hit', { position: V(h.x, h.y + 1, h.z), volume: 1 });
  }
  /** Everything lies still: one drawing again, with walls where something is still too high to step over. */
  function settle(h) {
    const parts = h.parts.filter(t => !t.gone && !t.broken); h.left = parts.map(t => ({ p: t.plan, pos: t.mesh.position.toArray(), q: t.mesh.quaternion.toArray() })); h.parts = []; for (const t of parts) t.remove(); lie(h);
  }
  function lie(h) {
    clean(h); h.state = 'down'; const up = V(), list = h.left.map(l => { const m = mesh(h, l.p); m.position.fromArray(l.pos); m.quaternion.fromArray(l.q); return m; });
    for (const [i, m] of list.entries()) { const p = h.left[i].p; m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), g = ground(m.position.x, m.position.z); if (b.max.y - g < .55 || b.min.y - g > 1.5) continue; up.set(0, 1, 0).applyQuaternion(m.quaternion); const y = V(1, 0, 0).applyQuaternion(m.quaternion);
      h.walls.push(block(up.y > .97 ? { x: m.position.x, z: m.position.z, hw: p[0] / 2, hd: p[2] / 2, rot: Math.atan2(-y.z, y.x), y0: b.min.y, y1: b.max.y } : { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, hw: (b.max.x - b.min.x) * .4, hd: (b.max.z - b.min.z) * .4, rot: 0, y0: b.min.y, y1: b.max.y })); }
    if (list.length) bake(h, list);
  }
  /** Already destroyed when the game is loaded: its rubble, without the show. */
  function ruin(h) {
    const R = random(h.seed + 5), e = new THREE.Euler(); h.left = []; for (const p of h.plan) { if (R() < .45) continue; const a = R() * PI * 2, r = Math.sqrt(R()) * .5, x = h.x + Math.cos(a) * r * h.w, z = h.z + Math.sin(a) * r * h.d, flat = p[7]; e.set((flat ? 0 : PI / 2) + (R() - .5) * .3, R() * 6.28, (R() - .5) * .3, 'YXZ'); h.left.push({ p, pos: [x, ground(x, z) + .06 + R() * .28, z], q: new THREE.Quaternion().setFromEuler(e).toArray() }); } lie(h);
  }
  const reach = (h, x, z) => { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.ry), s = Math.sin(h.ry); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - h.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - h.d / 2)); };

  // ---------- fuel barrels ----------
  let barrelGeo = null; const red = new THREE.MeshStandardMaterial({ color: 0x9a2f20, roughness: .55, metalness: .45 });
  function barrel(x, z, { y = ground(x, z) } = {}) {
    barrelGeo ||= new THREE.LatheGeometry([[.0001, 0], [.29, 0], [.3, .02], [.29, .05], [.285, .29], [.3, .31], [.285, .33], [.285, .58], [.3, .6], [.285, .62], [.29, .85], [.3, .88], [.29, .9], [.27, .885], [.0001, .885]].map(p => new THREE.Vector2(...p)), 28);
    const b = { id: barrels.length, x, y, z, up: true, lit: 0, mesh: new THREE.Mesh(barrelGeo, red), wall: null }; b.mesh.position.set(x, y, z); b.mesh.castShadow = b.mesh.receiveShadow = true; b.mesh.name = 'fuel barrel'; scene.add(b.mesh); b.wall = block({ x, z, radius: .3, height: .9 }); barrels.push(b); return b;
  }
  const gone = b => { if (!b.up) return; b.up = false; b.lit = 0; b.mesh.visible = false; if (b.wall) free(b.wall); b.wall = null; }, back = b => { if (b.up) return; b.up = true; b.mesh.visible = true; b.wall = block({ x: b.x, z: b.z, radius: .3, height: .9 }); };
  const light = (b, s) => { if (b.up && (!b.lit || b.lit > s)) b.lit = s; };

  // ---------- explosions ----------
  /** far: it happened in a friend's game, who does the damage himself. */
  function explode(x, y, z, { radius = 6, power = 13, damage = 90, size = radius / 6 } = {}, far = false, burnt = -1) {
    const o = { radius, power, damage, size }; if (!far) send?.({ k: 'boom', at: [x, y, z].map(v => Math.round(v * 100) / 100), o, b: burnt });
    fx?.explode(x, y, z, size); play('explosion', { position: V(x, y, z), volume: 1 });
    for (const h of houses) if (reach(h, x, z) < radius * .75 && y < h.y + h.floors * H + 1) wake(h, { x, z });
    if (ragdolls) for (const e of new Set([...(enemies?.alive || []), ...(bystanders?.() || []).filter(e => e.alive && e.root?.parent && e.root.visible)])) if (Math.hypot(e.root.position.x - x, e.root.position.z - z) < radius * 1.3) body(e);
    phys.explode(x, y + .2, z, { radius, power }); let n = 0; const p = V(x, y, z);
    for (const t of [...phys.things]) if (!t.gone && t.plan && t.mesh.position.distanceTo(p) < radius * .55 && n++ < 7) t.smash(5);
    for (const b of barrels) if (b.up) { const d = Math.hypot(b.x - x, b.z - z); if (d < radius * .8) light(b, .12 + d * .06); }
    const near = q => 1 - Math.hypot(q.x - x, q.y + .9 - y, q.z - z) / radius;
    if (!far && enemies) for (const e of [...enemies.alive]) { const k = near(e.root.position); if (k > 0) enemies.damage(e, damage * Math.min(1, k * 1.5), V(e.root.position.x - x, 0, e.root.position.z - z).normalize()); }
    const k = near(at()); if (k > 0 && hp?.alive !== false && !life?.driving) { hp?.damage(damage * .6 * Math.min(1, k * 1.4)); ui?.hurt?.(1); } const d = at().distanceTo(p); if (d < 30) cam?.addRecoil?.(.25 * (1 - d / 30));
  }

  // ---------- dynamite ----------
  function toss(p, v, mine) { const m = dynamite(); m.position.set(...p); scene.add(m); const t = phys.add(m, { mass: .7, shape: 'cylinder', material: 'wood', friction: .9, bounce: .15, kind: 'stick' }); t.push(...v).spin(9, 2, 5); t.mine = phys.time + .5; sticks.push({ t, fuse: 2.5, mine }); play('swing', { position: V(...p), volume: .6 }); }
  function throwDynamite() {
    if (inv && !inv.count('dynamite') || life?.driving || life?.inside) return false; inv?.remove('dynamite', 1); const y = cam ? cam.yaw + PI : hero.root.rotation.y, up = cam ? Math.max(-.2, Math.min(1.1, .42 - (cam.pitch || 0))) : .45, s = 12.5, dx = Math.sin(y), dz = Math.cos(y), h = at(), r = q => Math.round(q * 100) / 100;
    hero.root.rotation.y = y; hero.play?.('attack'); const p = [h.x + dx * .5, h.y + 1.55, h.z + dz * .5].map(r), v = [dx * s * Math.cos(up), s * Math.sin(up), dz * s * Math.cos(up)].map(r); toss(p, v, true); send?.({ k: 'throw', p, v }); return true;
  }

  // ---------- people ----------
  /** Gives somebody a body that staggers, is knocked over and falls as a ragdoll. Animals keep their own way to fall. */
  function body(e) { const had = e.model?.person; if (had) { if (!phys.people.includes(had)) { had.rag = null; if (!e.model.dead) had.state = 'stand'; had.balance = had.max; phys.people.push(had); had.walker = phys.walker(e.model.root); had.walker.person = had; } return e.body = had; } if (e.body || e.noBody || !e.model?.play) return e.body || null; const b = e.model.char?.b; if (!b?.haL || !b.ftR || !b.spine || e.model.isAnimal || e.model.dead) { e.noBody = true; return null; } try { const big = (e.maxHealth || 60) > 150; e.body = phys.person(e.model, big ? { balance: 260, sturdy: 40 } : { balance: 110 }); } catch (x) { console.warn('demolition: no ragdoll for', e.model.kind || 'somebody', x.message); e.noBody = true; } return e.body || null; }
  const hit = (e, power = 18, dir) => { const b = body(e); if (!b) return 'none'; const v = dir || { x: Math.sin(hero.root.rotation.y), z: Math.cos(hero.root.rotation.y) }; if (e.nid) send?.({ k: 'blow', n: e.nid, p0: power, dir: [v.x, 0, v.z] }); return b.hit(power, v); };
  if (enemies?.onAttack) { const a = enemies.onAttack; enemies.onAttack = (e, d) => { if (e.body && (e.body.down || e.body.stun > 0)) return; return a(e, d); }; }
  function strike({ range = 2.1, power = 70 } = {}) { const p = at(), y = hero.root.rotation.y, fx2 = Math.sin(y), fz = Math.cos(y); let b2 = null; for (const b of barrels) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (b.up && !b.lit && d < range && (dx * fx2 + dz * fz) / (d || 1) > .6) b2 = b; } if (b2) { light(b2, 1.8); send?.({ k: 'light', id: b2.id }); play('hit', { position: V(b2.x, b2.y + .5, b2.z), volume: .8 }); ui?.toast?.('It is leaking and burning. Run!', { icon: 'flame' }); } return phys.strike(hero.root, { range, power }); }

  // ---------- a car through the wall ----------
  function ram(p, v, far, half = 2.2) {
    const s = Math.hypot(v.x, v.z); if (s < 5) return; const ax = p.x + v.x / s * (half + s * .06), az = p.z + v.z / s * (half + s * .06); let slow = false;
    for (const h of houses) if (h.state === 'up' && Math.abs(p.y - h.y) < 2 && reach(h, ax, az) < 1.3) { wake(h, p); slow = true; if (!far) send?.({ k: 'ram', p: [p.x, p.y, p.z], v: [v.x, 0, v.z], half }); play('hit', { position: p.clone?.() || p, volume: 1 }); }
    let n = 0; for (const t of [...phys.things]) { if (t.gone || t.kind === 'stick') continue; const b = t.body; if (b.lo[1] > p.y + 2 || b.hi[1] < p.y + .15) continue; const dx = Math.max(b.lo[0] - ax, 0, ax - b.hi[0]), dz = Math.max(b.lo[2] - az, 0, az - b.hi[2]); if (Math.hypot(dx, dz) > 1.5) continue; const k = Math.min(1, 80 / b.mass + .35); if (Math.hypot(b.v[0], b.v[2]) < s * .7) t.push(v.x * k, 1.2 * k, v.z * k); if (t.breaks && t.kind !== 'piece' && slow && n++ < 4) t.smash(2 + s * .2); }
    return slow;
  }

  let look4 = 0, friends = null, send = null, last = null; const fine = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  phys.onPlayerHit = ({ thing, speed }) => { const n = Math.min(45, Math.sqrt(thing.mass) * speed * .35); if (n > 4 && !life?.driving) { hp?.damage(n); ui?.hurt?.(.6); } };
  phys.onPersonHit = ({ model, power, cause }) => { const e = model.root.userData.enemy; if (cause !== 'blast' && !friends?.guest && e?.alive && enemies.alive.includes(e)) enemies.damage(e, Math.min(80, power * .3)); };
  const api = {
    phys, houses, barrels, building, barrel, explode, throwDynamite, hit, strike, body, link(coop) { friends = coop; send = d => { if (coop.on) coop.tell(d); }; coop.onTell = api.hear; },
    /** What friends did. */
    hear(d) { if (!d || ['at', 'p', 'v', 'dir'].some(k => d[k] !== undefined && !fine(d[k]))) return; if (d.k === 'blow') { const e = [...(enemies?.list || [])].find(e => e.nid === d.n); if (e) body(e)?.hit(Math.min(200, +d.p0 || 0), { x: d.dir[0], z: d.dir[2] }); } else if (d.k === 'boom') { for (const s of sticks) if (!s.mine && s.t.mesh.position.distanceTo(V(...d.at)) < 6) s.fuse = -1; if (barrels[d.b]) gone(barrels[d.b]); explode(...d.at, d.o, true); } else if (d.k === 'throw') toss(d.p, d.v, false); else if (d.k === 'light' && barrels[d.id]) light(barrels[d.id], 1.8); else if (d.k === 'ram') { const [x, y, z] = d.p; ram(V(x, y, z), V(...d.v), true, Math.min(8, +d.half || 2.2)); } },
    update(dt) {
      if (throwKey && inv && input?.wasPressed(throwKey) && (!ui || ui.playing) && !life?.busy && !life?.driving && hp?.alive !== false) { if (!throwDynamite() && !inv.count('dynamite')) ui?.toast?.('No dynamite', { icon: 'cross' }); }
      if (ragdolls && enemies && (look4 -= dt) <= 0) { look4 = .5; const p = at(); for (const e of enemies.alive) if (!e.body && !e.noBody && Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z) < 24) body(e); }
      const car = life?.driving; if (car && dt > 0) { const p = car.root.position; if (last?.car === car) { const v = p.clone().sub(last.p).divideScalar(dt), q = life.garage?.cars.find(c => c.car === car); if (v.length() < 60 && ram(p, v, false, (car.length || 4.4) / 2) && q?.drive) q.drive.speed *= .6; } last = { car, p: p.clone() }; } else last = null;
      phys.update(dt);
      for (let i = sticks.length - 1; i >= 0; i--) { const s = sticks[i], m = s.t.mesh; s.fuse -= dt; if (!s.t.gone && Math.random() < .4) fx?.impact(m.position.x, m.position.y + .1, m.position.z, 0, 1, 0); if (s.fuse > 0 && !s.t.gone) continue; const p = m.position.clone(); s.t.remove(); sticks.splice(i, 1); if (s.mine) explode(p.x, p.y, p.z, { radius: 6.5, power: 14, damage: 110 }); }
      if (!friends?.guest) for (const b of barrels) if (b.lit > 0 && (b.lit -= dt) <= 0) { gone(b); explode(b.x, b.y + .4, b.z, { radius: 6, power: 13, damage: 90 }, false, b.id); }
      for (const h of houses) if (h.state === 'loose' && h.give < h.floors && h.t > .12 + h.give * .3) giveWay(h);
      for (const h of houses) if (h.state === 'loose' && ((h.t += dt) > 14 || h.t > 5 && h.parts.every(t => t.gone || t.body.asleep))) settle(h);
    },
    toJSON: () => ({ down: houses.filter(h => h.state !== 'up').map(h => h.id), burnt: barrels.filter(b => !b.up).map(b => b.id) }),
    /** Only adds what is destroyed: for friends, whose games already show the rest. */
    merge(d) { if (!d) return; for (const id of d.down || []) if (houses[id]?.state === 'up') ruin(houses[id]); for (const id of d.burnt || []) if (barrels[id] && !barrels[id].lit) gone(barrels[id]); },
    load(d) { api.reset(); api.merge(d); },
    reset() { for (const s of sticks.splice(0)) s.t.remove(); for (const h of houses) if (h.state !== 'up') stand(h); barrels.forEach(back); for (const b of barrels) b.lit = 0; phys.clear(); },
  };
  return api;
}
