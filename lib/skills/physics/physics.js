// physics.js: real physics for any three.js game: things fall, stack, roll, tip over, swing, break, and can be pushed, thrown and blown up. Metres, kilograms, seconds.
//   import { Physics } from './lib/skills/physics/physics.js';
//   const phys = new Physics({ scene, groundAt: (x, z) => 0, colliders, audio, fx: look.fx });      // all but scene are optional. colliders = the same list the player has
//   phys.walker(player);                      // player = your CharacterController: blocked by things, pushes light ones, stands on them
//   every frame, AFTER player.update(...):  phys.update(dt);
// Ready-made things (x, z; they stand on the ground unless you give y):
//   phys.crate(3, 4);  phys.crate(3, 4, { size: 1.2, y: 2, ry: .3 });  phys.barrel(5, 4);  phys.ball(0, 6, { radius: .4, color: 0xc03020 });  phys.plank(0, 8, { length: 4, width: .5 });
//   phys.pyramid(0, -10, { base: 5 });  phys.brickWall(8, -6, { length: 4, height: 2 });  phys.dominoes([[0, 0], [1, 2], [4, 3]], { gap: .5 });
// Your own models:   const t = phys.add(mesh, { mass: 20 });      // moves from now on. Put it in its place first. shape: 'box' | 'ball' | 'cylinder' | 'capsule' | 'hull' (guessed when left out)
//   phys.fixed(mesh);                                             // never moves, but things land on it: ramps, floors, walls, platforms
//   add() options: mass, shape, friction .6, bounce .1, breaks: 9 (falls apart when hit at 9 m/s), material: 'wood' | 'metal' | 'stone' | 'soft' (its sound)
// Doing things to them (t = what add, crate, barrel... gave back):
//   t.push(x, y, z) adds speed in m/s;  t.place(x, y, z) moves it;  t.position;  t.speed;  t.remove();  t.smash() breaks it to pieces;  t.mesh;  t.gone
//   phys.strike(hero.root, { range: 2.2, power: 70 });             // a sword or fist hits everything in front (call it when the blade lands). Returns what was hit
//   phys.explode(x, y, z, { radius: 6, power: 14 });               // throws everything nearby, breaks what is close (add look.fx.explode(x, y, z) for the fire)
//   phys.grab(hero.root)  picks up the thing in front (or null);  phys.throw(dirX, dirY, dirZ, 11);  phys.drop();  phys.held;  after hero.update(dt): phys.carryArms(hero)
//   phys.shoot(from, dir, { power: 40 })                           // a bullet's knock: { thing, point, distance } or null
// Hanging and turning:  phys.chain(t, { x, y, z }) hangs t on a chain;  phys.rope(t, { x, y, z });  phys.hinge(t, { x, y, z }, { x: 0, y: 1, z: 0 }) (doors, seesaws: where the axle is, which way it points)
// PEOPLE that lose their balance (people from createPerson or createHero; call it AFTER new Fighter(...) and after enemies.spawn):
//   const body = phys.person(e.model, { balance: 120 });     // small hits only make them flinch; balance used up = they tumble as a ragdoll and get up again; a killed one falls as a ragdoll by itself
//   when a blade lands: body.hit(18, dir); enemies.damage(e, 20, dir);     // hit FIRST. Power: 18 a cut, 36 a heavy blow, 120+ knocks most people down. Gives 'flinch' | 'stagger' | 'down'
//   balance: 240, sturdy: 60 = a knight: blows under 60 never knock him down.  balance: Infinity = a boss: falls only when he dies.   body.down  true while on the ground or getting up
//   phys.onPersonHit = ({ person, model, power, cause }) => {}     explosions ('blast'), flying things ('thing') and hard landings ('slam') hit people by themselves: take the health here
// phys.onHit = ({ thing, other, speed, point }) => {}  a bang (other is null for the ground).  phys.onBreak = thing => {}.  phys.onPlayerHit = ({ thing, speed }) => {}  something flew into a walker
// phys.clear() removes everything that moves (start again). Hundreds of things are fine; at rest they cost almost nothing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { realMaterial } from '../../ember3d/realistic.js';
import { weather } from '../../ember3d/real/textures.js';
import { Person } from './person.js';
import { World, Body, box, ball, cylinder, capsule, hull, cut, vec } from './engine.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), tmp = V(), tq = Q(), rnd = (a, b) => a + Math.random() * (b - a), xyz = p => Array.isArray(p) ? p : [p.x, p.y, p.z];
const DENSITY = { wood: 130, metal: 420, stone: 1500, soft: 60 };
const mats = new Map();
/** A weathered material whose dirt does not slide over the thing while it moves. vertex: colours come from the geometry. */
export function movingMaterial(kind, color = 0xffffff, vertex = false, more = {}) {
  const key = [kind, color, vertex, JSON.stringify(more)].join(); if (mats.has(key)) return mats.get(key); const base = realMaterial(kind, { color }), m = base.clone(); m.vertexColors = vertex; Object.assign(m, more); const w = base.userData.weather; if (w) weather(m, { uvx: w.uvx, rlo: w.rlo, mac0: .999, mac1: 1.001 }); mats.set(key, m); return m;
}
const paint = (g, hex, k = 1) => { const c = new THREE.Color(hex).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const geos = new Map(), once = (key, f) => geos.get(key) || geos.set(key, f()).get(key);

// ---------- shapes measured from models ----------
function fromPoints(pts) { // a convex skin of at most a few dozen corners, round its own middle -> { points, faces, at }
  const pick = new Set(); for (let i = 0; i < 34; i++) { const y = 1 - (i + .5) / 17, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r); let best = 0, h = -1e9; pts.forEach((p, k) => { const t = p.dot(d); if (t > h) { h = t; best = k; } }); pick.add(best); }
  const chosen = [...pick].map(i => pts[i]), H = new ConvexHull().setFromPoints(chosen), groups = []; for (const f of H.faces) { const l = []; let e = f.edge; do { l.push(e.head().point); e = e.next; } while (e !== f.edge); let g = groups.find(g => g.n.dot(f.normal) > .9985 && Math.abs(g.n.dot(l[0]) - g.d) < .004); if (!g) groups.push(g = { n: f.normal.clone(), d: f.normal.dot(l[0]), p: new Set() }); for (const p of l) g.p.add(p); }
  const P = [], at = new Map(), id = p => { if (!at.has(p)) { at.set(p, P.length); P.push(p.toArray()); } return at.get(p); }, F = groups.map(g => { const l = [...g.p], c = l.reduce((s, p) => s.add(p), V()).divideScalar(l.length), u = V().subVectors(l[0], c).normalize(), v = V().crossVectors(g.n, u); return l.sort((a, b) => Math.atan2(tmp.subVectors(a, c).dot(v), tmp.dot(u)) - Math.atan2(tmp.subVectors(b, c).dot(v), tmp.dot(u))).map(id); });
  return middle(P, F);
}
function middle(P, F) { let vol = 0, c = [0, 0, 0]; const o = P[0]; for (const f of F) for (let i = 1; i < f.length - 1; i++) { const a = vec.sub(P[f[0]], o), b = vec.sub(P[f[i]], o), d = vec.sub(P[f[i + 1]], o), v = vec.dot(a, vec.cross(b, d)) / 6; vol += v; c = vec.madd(c, [a[0] + b[0] + d[0], a[1] + b[1] + d[1], a[2] + b[2] + d[2]], v / 4); } c = vec.madd(o, c, 1 / (vol || 1)); return { points: P.map(p => vec.sub(p, c)), faces: F, at: c, volume: vol }; }
function measure(mesh, shape) { // -> { shape, at: its middle seen from the mesh's own origin (turned with the mesh, in metres) }
  const p = mesh.position.clone(), q = mesh.quaternion.clone(), home = mesh.parent; home?.remove(mesh); mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(mesh, true), s = b.getSize(V()), c = b.getCenter(V()), pts = []; if (shape === 'hull') mesh.traverse(o => { const a = o.isMesh && o.geometry.attributes.position; if (a) for (let i = 0, n = Math.max(1, Math.floor(a.count / 4000)); i < a.count; i += n) pts.push(V().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); });
  mesh.position.copy(p); mesh.quaternion.copy(q); home?.add(mesh); mesh.updateMatrixWorld(true); const g = mesh.isMesh && !mesh.children.length ? mesh.geometry.type : '';
  shape ||= /^(Sphere|Icosahedron|Dodecahedron)/.test(g) && Math.max(s.x, s.y, s.z) < Math.min(s.x, s.y, s.z) * 1.15 ? 'ball' : g === 'CapsuleGeometry' && s.y > s.x ? 'capsule' : g === 'CylinderGeometry' && Math.abs(s.x - s.z) < s.x * .06 && Math.abs(mesh.geometry.parameters.radiusTop - mesh.geometry.parameters.radiusBottom) < .1 * mesh.geometry.parameters.radiusBottom && !/rotate/.test(mesh.geometry.name) ? 'cylinder' : 'box';
  const t = x => Math.max(x, .02); if (shape === 'hull' && pts.length > 3) { const h = fromPoints(pts); return { shape: hull(h.points, h.faces), at: h.at }; }
  return { at: c.toArray(), shape: shape === 'ball' ? ball(t(Math.max(s.x, s.y, s.z) / 2)) : shape === 'capsule' ? capsule(t(Math.max(s.x, s.z) / 2), s.y) : shape === 'cylinder' ? cylinder(t(Math.max(s.x, s.z) / 2), t(s.y)) : box(t(s.x), t(s.y), t(s.z)) };
}
function skin(P, F) { const pos = [], nor = []; for (const f of F) { const n = vec.norm(vec.cross(vec.sub(P[f[1]], P[f[0]]), vec.sub(P[f[2]], P[f[0]]))); for (let i = 1; i < f.length - 1; i++) for (const k of [f[0], f[i], f[i + 1]]) { pos.push(...P[k]); nor.push(...n); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g; }

/** Something that moves. */
class Thing {
  constructor(phys, mesh, body, at, o) { Object.assign(this, { phys, mesh, body, at, material: o.material || 'wood', breaks: o.breaks || 0, parts: o.parts || null, debris: o.debris || null, hits: 0, gone: false, kind: o.kind || '', heard: 0 }); body.thing = this; }
  get position() { return this.mesh.position; } get mass() { return this.body.mass; } get speed() { return vec.len(this.body.v); } get velocity() { return V(...this.body.v); }
  push(x, y = 0, z = 0) { this.body.wake(); this.body.v[0] += x; this.body.v[1] += y; this.body.v[2] += z; return this; }
  spin(x, y = 0, z = 0) { this.body.wake(); this.body.w[0] += x; this.body.w[1] += y; this.body.w[2] += z; return this; }
  place(x, y, z) { const b = this.body; b.wake(); this.mesh.position.set(x, y, z); b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.q = this.mesh.quaternion.toArray(); b.rot(); b.p = vec.madd([x, y, z], b.turn(this.at), 1); b.sync(); return this; }
  smash(power = 3) { this.phys.smash(this, power); }
  remove() { if (this.gone) return; this.gone = true; const p = this.phys; if (p.held === this) p.held = null; p.world.remove(this.body); p.things.splice(p.things.indexOf(this), 1); this.mesh.removeFromParent(); if (this.own) this.mesh.geometry.dispose(); this.ties?.forEach(t => t.remove()); }
  show() { const b = this.body, o = b.turn(this.at), m = this.mesh; m.position.set(b.p[0] - o[0], b.p[1] - o[1], b.p[2] - o[2]); m.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); }
}

export class Physics {
  constructor({ scene, groundAt = () => 0, colliders = [], gravity = 9.8, audio = null, fx = null } = {}) {
    Object.assign(this, { scene, groundAt, audio, fx, things: [], people: [], onPersonHit: null, debris: [], walkers: [], held: null, onHit: null, onBreak: null, onPlayerHit: null, time: 0, queue: [], ties: [], maxDebris: 120 });
    this.world = new World({ gravity, groundAt }); this.world.filter = (a, b) => this.meets(a, b); for (const c of colliders) this.wall(c);
  }
  /** A game collider ({ x, z, radius } or { x, z, hw, hd, rot }) as a wall for things. The player's own controller already stops at it. */
  wall(c) { const y = c.y0 ?? this.groundAt(c.x, c.z) - .5, h = c.y1 !== undefined ? Math.max(.1, c.y1 - y) : (c.height || 3) + .5, b = new Body(c.hw !== undefined ? box(c.hw * 2, h, c.hd * 2) : cylinder(c.radius, h, 12), { fixed: true, x: c.x, y: y + h / 2, z: c.z }); const r = (c.rot || 0) / 2; b.q = [0, Math.sin(r), 0, Math.cos(r)]; b.sync(); b.wall = true; this.world.add(b); return b; }
  add(mesh, o = {}) {
    if (!mesh.parent) this.scene.add(mesh); const { shape, at } = o.body ? { shape: o.body, at: o.at || [0, 0, 0] } : measure(mesh, o.shape), b = new Body(shape, { mass: o.mass || Math.min(600, Math.max(.3, shape.volume * (DENSITY[o.material] || 200))), friction: o.friction, bounce: o.bounce });
    b.q = mesh.quaternion.toArray(); b.rot(); b.p = vec.madd(mesh.position.toArray(), b.turn(at), 1); b.sync(); mesh.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); this.world.add(b); const t = new Thing(this, mesh, b, at, o); this.things.push(t); return t;
  }
  /** Never moves; things land on it and the player is stopped by it or walks up on it. Give walkers: false for things the player's colliders already cover. */
  fixed(mesh, { shape, friction = .7, walkers = true } = {}) { if (!mesh.parent) this.scene.add(mesh); const m = measure(mesh, shape), b = new Body(m.shape, { fixed: true, friction }); b.q = mesh.quaternion.toArray(); b.rot(); b.p = vec.madd(mesh.position.toArray(), b.turn(m.at), 1); b.sync(); b.wall = !walkers; this.world.add(b); return b; }

  // ---------- ready-made ----------
  put(geo, mat, x, y, z, ry, o) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry || 0; return this.add(m, o); }
  crate(x, z, { size: s = .8, y, ry = 0, mass } = {}) {
    const geo = once('crate' + s, () => { const l = [], bx = (sx, sy, sz, px, py, pz, c, k) => l.push(paint(new THREE.BoxGeometry(sx, sy, sz).translate(px, py, pz), c, k)), n = 5, w = (s - .03) / n; let r = 7; const R = () => (r = r * 16807 % 2147483647) / 2147483647;
      for (const [a, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) for (let i = 0; i < n; i++) { const q = (i + .5) * w - (s - .03) / 2, e = sg * (s / 2 - .035), k = .8 + R() * .4; a === 0 ? bx(.03, s - .05, w - .006, e, 0, q, 0x9a7a4e, k) : a === 1 ? bx(s - .05, .03, w - .006, 0, e, q, 0x9a7a4e, k) : bx(w - .006, s - .05, .03, q, 0, e, 0x9a7a4e, k); }
      bx(s - .08, s - .08, s - .08, 0, 0, 0, 0x2a2016, 1); const t = s * .12, e = s / 2 - t / 2; for (const u of [-1, 1]) for (const v of [-1, 1]) { const k = .85 + R() * .25; bx(s, t, t, 0, u * e, v * e, 0x75572f, k); bx(t, s - t * 2, t, u * e, 0, v * e, 0x75572f, k * .95); bx(t, t, s - t * 2, u * e, v * e, 0, 0x75572f, k * 1.05); }
      for (const [a, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) { const L = (s - t * 2) * 1.33, g = new THREE.BoxGeometry(L, t * .9, .03).rotateZ(Math.PI / 4 * sg).translate(0, 0, sg * (s / 2 - .014)); if (a === 0) g.rotateY(Math.PI / 2); l.push(paint(g, 0x75572f, .95)); } return mergeGeometries(l); });
    const boards = () => { const l = [], n = 3, w = s / n, f = .045, bd = (sx, sy, sz, px, py, pz) => l.push({ size: [sx, sy, sz], at: [px, py, pz], color: rnd(.8, 1.15) }); for (let i = 0; i < n; i++) { const q = (i + .5) * w - s / 2; for (const g of [1, -1]) { const e = g * (s / 2 - f / 2); bd(s, f, w * .96, 0, e, q); bd(f, s - f * 2, w * .96, e, 0, q); bd(w * .96, s - f * 2, f, q, 0, e); } } return l; };
    return this.put(geo, movingMaterial('wood', 0xffffff, true), x, (y ?? this.groundAt(x, z)) + s / 2, z, ry, { body: box(s, s, s), mass: mass || 40 * s * s * s * 1.4, material: 'wood', breaks: 11, parts: boards, debris: movingMaterial('wood', 0x8a6c42), kind: 'crate' });
  }
  barrel(x, z, { y, radius: r = .33, height: h = .95, ry = 0, mass = 24, lying = false } = {}) {
    const n = 18, geo = once('barrel' + r + '_' + h, () => { const l = [], bulge = k => r * (.84 + .16 * Math.sin(Math.PI * k)), R = i => .8 + (i * 7919 % 13) / 13 * .4; for (let i = 0; i < n; i++) { const g = new THREE.CylinderGeometry(1, 1, h, 2, 8, true, i / n * 6.2832 + .012, 6.2832 / n - .024), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const u = bulge(P.getY(k) / h + .5); P.setX(k, P.getX(k) * u); P.setZ(k, P.getZ(k) * u); } g.computeVertexNormals(); l.push(paint(g, 0x8a6038, R(i))); }
      const core = new THREE.CylinderGeometry(r * .97, r * .97, h * .5, n, 1, true); l.push(paint(core, 0x2a1c10)); for (const g of [1, -1]) { const c = new THREE.CylinderGeometry(r * .83, r * .83, .02, 24).translate(0, g * (h / 2 - .035), 0); l.push(paint(c, 0x7a5430, .9)); const rim = new THREE.TorusGeometry(r * .835, .014, 5, n).rotateX(Math.PI / 2).translate(0, g * (h / 2 - .008), 0); l.push(paint(rim, 0x7a5430)); }
      for (const k of [.09, .27, .73, .91]) { const u = bulge(k) + .007, g = new THREE.CylinderGeometry(u, u, .05, 36, 1, true).translate(0, (k - .5) * h, 0), b = g.clone(); b.scale(-1, 1, 1); l.push(paint(g, 0x3c3a38)); } return mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g)); });
    const staves = () => { const l = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; l.push({ size: [r * .52, h * .96, .05], at: [Math.sin(a) * r * .86, 0, Math.cos(a) * r * .86], ry: a, color: rnd(.8, 1.15) }); } for (const g of [1, -1]) for (const s of [1, -1]) l.push({ size: [r * .5, .035, r * 1.1], at: [s * r * .27, g * h * .42, 0], color: rnd(.8, 1.1) }); return l; };
    const m = new THREE.Mesh(geo, movingMaterial('wood', 0xffffff, true, { side: THREE.DoubleSide })); m.position.set(x, (y ?? this.groundAt(x, z)) + (lying ? r : h / 2), z); m.rotation.y = ry; if (lying) m.rotateX(Math.PI / 2); return this.add(m, { body: cylinder(r, h), mass, material: 'wood', breaks: 12, parts: staves, debris: movingMaterial('wood', 0x7c5632), kind: 'barrel' });
  }
  ball(x, z, { radius: r = .4, y, color = 0xc23a22, color2 = 0xe9e2d0, mass = r > .6 ? 20 : 3, bounce = .62 } = {}) {
    const geo = once('ball' + r + color + color2, () => { const g = new THREE.SphereGeometry(r, 36, 24).toNonIndexed(), P = g.attributes.position, a = new Float32Array(P.count * 3), A = new THREE.Color(color), B = new THREE.Color(color2); for (let i = 0; i < P.count; i += 3) { let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += P.getX(i + k); cy += P.getY(i + k); cz += P.getZ(i + k); } const sec = Math.floor((Math.atan2(cz, cx) / 6.2832 + .5) * 6) % 2, c = Math.abs(cy) / 3 > r * .93 || sec ? A : B; for (let k = 0; k < 3; k++) a.set([c.r, c.g, c.b], (i + k) * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
    if (!mats.has('ball')) mats.set('ball', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 })); return this.put(geo, mats.get('ball'), x, (y ?? this.groundAt(x, z)) + r, z, 0, { body: ball(r), mass, bounce, friction: .7, material: 'soft', kind: 'ball' });
  }
  brick(x, z, { y, ry = 0, size = [.5, .25, .25], color = 0x9a6650, mass = 9 } = {}) { const [a, b, c] = size, geo = once('brick' + size + color, () => { const g = new THREE.BoxGeometry(a, b, c); return g; }), shade = Math.floor(rnd(0, 4)), col = new THREE.Color(color).multiplyScalar([.72, .9, 1.08, 1.28][shade]).getHex(); return this.put(geo, movingMaterial('plain', col), x, (y ?? this.groundAt(x, z)) + b / 2, z, ry, { body: box(a, b, c), mass, friction: .7, material: 'stone', kind: 'brick' }); }
  plank(x, z, { y, ry = 0, length = 3, width = .4, thick = .08, mass = length * width * 14, color = 0x8f6d42 } = {}) { return this.put(once('plank' + [length, width, thick], () => new THREE.BoxGeometry(width, thick, length)), movingMaterial('wood', color), x, (y ?? this.groundAt(x, z)) + thick / 2, z, ry, { mass, friction: .8, material: 'wood', kind: 'plank' }); }
  pyramid(x, z, { base = 5, size = .8, ry = 0 } = {}) { const l = [], c = Math.cos(ry), s = Math.sin(ry), y = this.groundAt(x, z); for (let j = 0; j < base; j++) for (let i = 0; i < base - j; i++) { const u = (i - (base - j - 1) / 2) * size * 1.04; l.push(this.crate(x + u * c, z - u * s, { size, y: y + j * size, ry })); } return l; }
  brickWall(x, z, { length = 4, height = 2, ry = 0, size = [.5, .25, .25], color = 0x9a6650 } = {}) { const l = [], n = Math.round(length / size[0]), m = Math.round(height / size[1]), c = Math.cos(ry), s = Math.sin(ry), y = this.groundAt(x, z); for (let j = 0; j < m; j++) for (let i = 0; i < n + (j & 1); i++) { const half = j & 1 && (i === 0 || i === n), u = (j & 1 ? i === 0 ? size[0] / 4 : i === n ? length - size[0] / 4 : i * size[0] : (i + .5) * size[0]) - length / 2; l.push(this.brick(x + u * c, z - u * s, { y: y + j * size[1], ry, size: half ? [size[0] / 2 - .004, size[1], size[2]] : [size[0] - .004, size[1], size[2]], color, mass: half ? 4.5 : 9 })); } return l; }
  dominoes(points, { gap = .5, height = 1.1, color } = {}) {
    const path = new THREE.CatmullRomCurve3(points.map(p => V(p[0], 0, p[1]))), n = Math.floor(path.getLength() / gap), l = []; const C = [0xb8402c, 0xd8a63a, 0x3f7a58, 0x3a6490, 0xe0d6c0];
    for (let i = 0; i <= n; i++) { const k = i / n, p = path.getPointAt(k), t = path.getTangentAt(k); l.push(this.put(once('domino' + height, () => new THREE.BoxGeometry(height * .5, height, height * .13)), movingMaterial('wood', color ?? C[i % 5]), p.x, this.groundAt(p.x, p.z) + height / 2, p.z, Math.atan2(t.x, t.z), { mass: 8, friction: .45, material: 'wood', kind: 'domino' })); } return l;
  }

  // ---------- hanging and turning ----------
  hinge(t, at, axis = { x: 0, y: 1, z: 0 }) { t.tied = true; return this.world.link('hinge', t.body, null, xyz(at), { axis: xyz(axis) }); }
  rope(t, to, { length, at } = {}) { const top = [t.body.p[0], t.body.hi[1], t.body.p[2]], a = at ? xyz(at) : top, b = xyz(to), j = this.world.link('rope', t.body, null, a, { to: b, length: length || vec.len(vec.sub(b, a)) }); const m = new THREE.Mesh(once('rope', () => new THREE.CylinderGeometry(.025, .025, 1, 8)), realMaterial('canvas', { color: 0x8a7048 })); m.castShadow = true; this.scene.add(m); this.ties.push({ m, j }); (t.ties ||= []).push({ remove: () => { m.removeFromParent(); this.ties = this.ties.filter(x => x.m !== m); } }); return j; }
  chain(t, to) {
    const top = [t.body.p[0], t.body.hi[1], t.body.p[2]], b = xyz(to), d = vec.sub(top, b), L = vec.len(d), n = Math.max(2, Math.round(L / .16)), step = L / n, dir = vec.norm(d), m4 = tq.setFromUnitVectors(UP, V(...dir).negate()).clone(), g = t.body.group = t; let last = null;
    const geo = once('link' + step.toFixed(2), () => { const a = new THREE.TorusGeometry(.055, .017, 8, 16).scale(1, step / .11 * .78, 1), l = [a.clone().translate(0, step / 2, 0), a.clone().rotateY(Math.PI / 2)]; return mergeGeometries(l); }), mat = new THREE.MeshStandardMaterial({ color: 0x55575c, metalness: .85, roughness: .42 }), many = Math.max(1, Math.ceil(n / 10)); // a few stiff lengths look the same and stay steady
    const links = []; for (let i = 0; i < n; i += many) { const k = Math.min(many, n - i), a = vec.madd(b, dir, i * step), c = vec.madd(b, dir, (i + k / 2) * step), grp = new THREE.Group(); for (let q = 0; q < k; q++) { const o = new THREE.Mesh(geo, mat); o.position.y = (k / 2 - q - .5) * step - step / 2 + step / 4; o.rotation.y = (i + q) & 1 ? Math.PI / 2 : 0; grp.add(o); } grp.position.set(...c); grp.quaternion.copy(m4); const x = this.add(grp, { body: capsule(.05, Math.max(.12, k * step)), mass: 2, material: 'metal', kind: 'chain' }); x.body.group = g; this.world.link('ball', x.body, last?.body || null, a); last = x; links.push(x); }
    this.world.link('ball', t.body, last.body, top); this.world.link('rope', t.body, null, top, { to: b, length: L }); t.ties = links; return links;
  }

  // ---------- doing things ----------
  person(model, o) { return new Person(this, model, o); }
  strike(root, { range = 2.2, angle = 1.1, power = 70, dir, smash = true, most = 6 } = {}) {
    const p = root.position || root, y = root.rotation?.y || 0, f = dir ? V(dir.x, 0, dir.z).normalize() : V(Math.sin(y), 0, Math.cos(y)), out = [], near = [];
    for (const t of this.things) { const b = t.body; if (t === this.held || t.kind === 'chain' || b.lo[1] > p.y + 2.2 || b.hi[1] < p.y - .3) continue; const nx = Math.max(b.lo[0], Math.min(b.hi[0], p.x)), nz = Math.max(b.lo[2], Math.min(b.hi[2], p.z)); const ex = nx - p.x, ez = nz - p.z, e = Math.hypot(ex, ez), dx = b.p[0] - p.x, dz = b.p[2] - p.z, d = Math.hypot(dx, dz) || 1; if (e > range || d > .5 && (dx * f.x + dz * f.z) / d < Math.cos(angle)) continue; near.push([e + (d - e) * .2 + Math.abs(b.p[1] - p.y - 1) * .5, t, e, dx, dz, d]); }
    for (const m of this.people) if (m.rag) { const b = m.rag.spine.body, dx = b.p[0] - p.x, dz = b.p[2] - p.z, d = Math.hypot(dx, dz); if (d < range && dx * f.x + dz * f.z > d * Math.cos(angle)) b.hit([f.x * power * .5, power * .12, f.z * power * .5]); }
    near.sort((a, b) => a[0] - b[0]); let broke = 0; for (const [, t, e, dx, dz, d] of near.slice(0, most)) {
      const b = t.body, k = power * (.6 + .4 * (1 - e / range)), s = Math.min(8, k / b.mass) * b.mass, hx = f.x * .75 + dx / d * .25, hz = f.z * .75 + dz / d * .25, at = [b.p[0] - hx * b.shape.bound * .4, Math.max(b.lo[1] + .05, Math.min(b.hi[1] - .02, p.y + 1.05)), b.p[2] - hz * b.shape.bound * .4]; b.hit([hx * s, s * .22, hz * s], at); out.push(t); if (smash && t.breaks && power >= 40 && ++t.hits >= 2 && broke++ < 2) this.smash(t, 3, hx, hz); } return out;
  }
  explode(x, y, z, { radius = 6, power = 14 } = {}) {
    const out = []; for (const t of [...this.things]) { const b = t.body, dx = b.p[0] - x, dy = b.p[1] - y, dz = b.p[2] - z, d = Math.hypot(dx, dy, dz), k = 1 - Math.max(0, d - b.shape.bound * .5) / radius; if (k <= 0 || t.kind === 'chain') continue; out.push(t); const s = power * k * Math.min(1.25, Math.sqrt(25 / b.mass)) * b.mass, i = 1 / (d || 1); b.hit([dx * i * s, (Math.max(0, dy * i) * .8 + .4) * s * .8, dz * i * s], [b.p[0] + rnd(-.3, .3) * b.shape.bound, b.p[1] - b.shape.bound * .25, b.p[2] + rnd(-.3, .3) * b.shape.bound]); if (t.breaks && k > .5 && this.queue.length < 5) this.queue.push([t, 2]); }
    for (const m of this.people) m.blast(x, y, z, radius, power);
    for (const w of this.walkers) { if (w.person) continue; const p = w.root.position, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), k = 1 - Math.hypot(d, p.y + .9 - y) / radius; if (k > 0) { w.push[0] += dx / (d || 1) * power * k * .7; w.push[1] += dz / (d || 1) * power * k * .7; } } return out;
  }
  shoot(from, dir, { power = 40, far = 120 } = {}) { const o = xyz(from), d = vec.norm(xyz(dir)), h = this.world.ray(o, d, far); if (!h) return null; const t = h.body.thing || null; if (t) { h.body.hit(vec.mul(d, Math.min(power, h.body.mass * 8)), h.point); if (t.breaks && ++t.hits >= 3) this.smash(t, 3); } return { thing: t, point: V(...h.point), normal: V(...h.normal), distance: h.distance }; }
  /** The thing in front of a character that can be lifted (for a button hint), or null. */
  reachable(root, { reach = 1.1, maxMass = 45 } = {}) { const p = root.position, y = root.rotation.y, fx = Math.sin(y), fz = Math.cos(y); let best = null, s = 9; for (const t of this.things) { const b = t.body; if (b.mass > maxMass || t.dying !== undefined || t.kind === 'chain' || t.ties || t.tied || b.lo[1] > p.y + 1.6 || b.hi[1] < p.y - .2) continue; const ex = Math.max(b.lo[0], Math.min(b.hi[0], p.x)) - p.x, ez = Math.max(b.lo[2], Math.min(b.hi[2], p.z)) - p.z, e = Math.hypot(ex, ez), dx = b.p[0] - p.x, dz = b.p[2] - p.z, d = Math.hypot(dx, dz) || 1, c = (dx * fx + dz * fz) / d; if (e > reach || c < .35) continue; const v = e - c - b.hi[1] * .12; if (v < s) { s = v; best = t; } } return best; }
  grab(root, o) { const t = this.reachable(root, o); if (!t) return null; this.held = t; this.holder = root; this.holdT = 0; t.body.awake = true; t.body.wake(); t.body.gravity = 0; return t; }
  drop() { const t = this.held; if (!t) return null; this.held = null; t.body.gravity = 1; t.body.awake = false; t.body.wake(); t.mine = this.time + .4; return t; }
  throw(x, y, z, speed = 11) { const t = this.drop(); if (!t) return null; const l = Math.hypot(x, y, z) || 1, s = speed * Math.min(1, Math.sqrt(22 / t.mass)) / l; t.body.v = [x * s, y * s, z * s]; t.body.w = [rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)]; return t; }
  /** Both arms reach round the thing being carried. Call after hero.update(dt). */
  carryArms(hero, w = 1) { const b = hero.char?.b; if (!this.held || !b?.uaL) return; const k = Math.min(1, (this.holdT || 0) * 6) * w, e = new THREE.Euler(), put = (n, x, y, z) => b[n].quaternion.slerp(tq.setFromEuler(e.set(x, y, z)), k), wide = Math.min(.35, Math.max(.05, (this.held.body.shape.size[0] - .35) * .6)); for (const [s, g] of [['L', 1], ['R', -1]]) { put('ua' + s, -.85, 0, g * wide); put('la' + s, -.62, g * .1, 0); put('ha' + s, 0, 0, 0); } }
  /** Breaks a thing to pieces that fly a little apart, lie about for a while and are cleaned up. */
  smash(t, power = 3, fx = 0, fz = 0) {
    if (t.gone || t.broken || t.body.shape.r) return; t.broken = true; const b = t.body, mat = t.debris || movingMaterial({ metal: 'metal', stone: 'stone', soft: 'canvas' }[t.material] || 'wood', t.mesh.material?.color?.getHex() ?? 0x8a6c42), list = [];
    if (t.parts) for (const p of t.parts()) { const g = box(...p.size), P = [], F = g.F.map(f => f.v); for (let i = 0; i < g.V.length; i += 3) { let x = g.V[i], z = g.V[i + 2]; if (p.ry) { const c = Math.cos(p.ry), s = Math.sin(p.ry);[x, z] = [x * c + z * s, z * c - x * s]; } P.push([x + p.at[0], g.V[i + 1] + p.at[1], z + p.at[2]]); } const long = Math.max(...p.size), ax = p.size.indexOf(long); const n = [rnd(-.5, .5), rnd(-.5, .5), rnd(-.5, .5)]; n[ax] = 1; const u = vec.norm(n), half = !p.ry && long > .4 && Math.random() < .55 ? cut(P, F, u, vec.dot(u, p.at) + rnd(-.2, .2) * long) : null; list.push(...(half || [[P, F]])); }
    else { const P = []; for (let i = 0; i < b.shape.V.length; i += 3) P.push([b.shape.V[i], b.shape.V[i + 1], b.shape.V[i + 2]]); list.push([P, b.shape.F.map(f => f.v)]); for (let k = 0; k < 24 && list.length < 8; k++) { let best = 0, bv = 0; list.forEach(([q, f], i) => { const v = middle(q, f).volume; if (v > bv) { bv = v; best = i; } }); const [q, f] = list[best], n = vec.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), c = middle(q, f).at, h = cut(q, f, n, vec.dot(n, c) + rnd(-.1, .1) * b.shape.bound); if (h) list.splice(best, 1, ...h); } }
    const bits = list.map(([q, f]) => middle(q, f)).filter(m => m.volume > 2e-5 && m.faces.length > 3), total = bits.reduce((s, m) => s + m.volume, 0), R = [...b.R]; t.remove(); this.sound(t, 9, true); this.onBreak?.(t);
    for (const m of bits) { const o = [R[0] * m.at[0] + R[1] * m.at[1] + R[2] * m.at[2], R[3] * m.at[0] + R[4] * m.at[1] + R[5] * m.at[2], R[6] * m.at[0] + R[7] * m.at[1] + R[8] * m.at[2]], me = new THREE.Mesh(skin(m.points, m.faces), mat); me.position.set(b.p[0] + o[0], b.p[1] + o[1], b.p[2] + o[2]); me.quaternion.fromArray(b.q); const x = this.add(me, { body: hull(m.points, m.faces), mass: Math.max(.4, b.mass * m.volume / total), material: t.material, kind: 'piece' }); x.own = true; x.dying = this.time + rnd(9, 14); const l = vec.len(o) || 1, s = power * rnd(.4, 1.1); x.body.v = [b.v[0] * .7 + o[0] / l * s + fx * power, b.v[1] * .7 + o[1] / l * s + rnd(.3, 1.2), b.v[2] * .7 + o[2] / l * s + fz * power]; x.body.w = [rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)]; this.debris.push(x); }
    if (this.fx) for (let i = 0; i < 4; i++) this.fx.step?.(b.p[0] + rnd(-.3, .3), b.p[2] + rnd(-.3, .3)); while (this.debris.length > this.maxDebris) this.debris.shift().remove();
  }
  clear() { this.drop(); for (const t of [...this.things]) t.remove(); this.debris.length = this.queue.length = 0; }

  // ---------- people among the things ----------
  /** A character that things bump into: a CharacterController (the player), or any model that other code moves. */
  walker(who, { radius = .3, height = 1.75, weight = 75, strength = 6 } = {}) {
    const root = who.object || who.root || who, b = new Body(capsule(radius, height - .08), { mass: strength, friction: 0, bounce: 0 }); b.ii = [0, 0, 0]; b.gravity = 0; b.ghost = true; b.awake = true; const w = { root, body: b, height, radius, weight, on: null, over: new Set(), push: [0, 0], who, hitAt: 0, remove: () => { this.world.remove(b); this.walkers = this.walkers.filter(x => x !== w); if (w.old) who.groundAt = w.old; } }; b.walker = w; this.stand(w); this.world.add(b); this.walkers.push(w);
    if (who.groundAt && who.object) { w.old = who.groundAt; who.groundAt = (x, z) => { const g = w.old(x, z), y = root.position.y; let top = g; w.on = null; w.over.clear(); for (const [ox, oz] of [[0, 0], [.16, 0], [-.16, 0], [0, .16], [0, -.16]]) { const h = this.world.ray([x + ox, y + .45, z + oz], [0, -1, 0], 1.2, q => !q.wall && q !== this.held?.body && !q.rag && !(q.thing && q.mass < 12)); if (!h || h.normal[1] < .5 || h.distance <= 0) continue; w.over.add(h.body); if (h.point[1] > top) { top = h.point[1]; w.on = h; } } return top; }; }
    return w;
  }
  stand(w) { const p = w.root.position; w.body.p = [p.x, p.y + w.height / 2 + .04, p.z]; w.body.v = [0, 0, 0]; w.body.sync(); }
  meets(a, b) {
    if (b.ghost) [a, b] = [b, a]; if (!a.ghost) { return !a.rag || a.rag !== b.rag || a.rag.meets(a, b); } if (b.ghost || b.wall) return false; const w = a.walker, y = w.root.position.y; if (w.off) return false; if (b.rag) return b.hi[1] > y + .4 && b.lo[1] < y + w.height; if (w.over.has(b)) return false; if (b.thing && (b.thing === this.held && this.holder === w.root || b.thing.mine > this.time && !w.person)) return false; return !(b.hi[1] < y + .4 && (b.mass > 12 || b.fixed)) && b.lo[1] < y + w.height;
  }
  before(dt) {
    for (const w of this.walkers) { if (w.off) continue; const p = w.root.position, b = w.body, gx = p.x - b.p[0], gz = p.z - b.p[2], d = Math.hypot(gx, gz); w.push[0] *= Math.exp(-dt * 5); w.push[1] *= Math.exp(-dt * 5); if (d > 1.5) { this.stand(w); } else b.v = [gx / dt + w.push[0], 0, gz / dt + w.push[1]]; w.want = [...b.v]; b.p[1] = p.y + w.height / 2 + .04; b.wake(); if (w.on && Math.abs(w.on.point[1] - p.y) < .06 && w.on.body.im) { const o = w.on.body; if (!o.asleep || vec.len(vec.sub(o.p, w.on.point)) > o.shape.bound * .3) o.hit([0, -w.weight * 9.8 * dt, 0], [p.x, p.y, p.z]); const v = o.velAt([p.x, p.y, p.z]); b.v[0] += v[0]; b.v[2] += v[2]; w.want = [...b.v]; } }
    const t = this.held; if (t) { this.holdT += dt; const b = t.body, r = this.holder, p = r.position, y = r.rotation.y, fx = Math.sin(y), fz = Math.cos(y), s = b.shape.size, out = .3 + Math.min(.6, Math.max(s[0], s[2]) / 2) + .05, go = [p.x + fx * out, p.y + 1.02 + Math.max(0, s[1] / 2 - .25) * .5, p.z + fz * out], d = vec.sub(go, b.p), l = vec.len(d); if (l > 2.4) { this.drop(); } else { const k = Math.min(16, .35 / dt), v = vec.mul(d, k), m = vec.len(v), x = m > 14 ? 14 / m : 1; b.v = vec.mul(v, x); tq.setFromAxisAngle(UP, y); tq.multiply(Q().fromArray(b.q).invert()); if (tq.w < 0) tq.set(-tq.x, -tq.y, -tq.z, -tq.w); const a = 2 * Math.acos(Math.min(1, tq.w)), q = Math.hypot(tq.x, tq.y, tq.z); b.w = q > 1e-4 ? [tq.x / q, tq.y / q, tq.z / q].map(c => c * Math.min(8, a * 9)) : [0, 0, 0]; } }
  }
  after(dt) {
    for (const w of this.walkers) { if (w.off) continue; const b = w.body, p = w.root.position; let dx = b.v[0] - w.want[0], dz = b.v[2] - w.want[2]; const l = Math.hypot(dx, dz), over = Math.max(0, l - Math.hypot(w.want[0], w.want[2]) - 4) * dt; if (over > 0) { b.p[0] -= dx / l * over; b.p[2] -= dz / l * over; } p.x = b.p[0]; p.z = b.p[2]; b.v = [0, 0, 0]; }
    for (const h of this.world.hits) { const r = h.a.rag || h.b.rag; if (r) r.person.landed(h); const g = h.a.ghost ? h.a : h.b.ghost ? h.b : null; if (g) { const o = g === h.a ? h.b : h.a, t = o.thing; if (t) { if (g.walker.person) g.walker.person.struck(t, h, g === h.a ? 1 : -1); else if (h.speed > 4 && this.time > g.walker.hitAt && h.speed > Math.hypot(g.walker.want[0], g.walker.want[2]) + 2) { g.walker.hitAt = this.time + .4; this.onPlayerHit?.({ thing: t, speed: h.speed, walker: g.walker }); } if (h.speed > 2) this.sound(t, h.speed * .6); } continue; }
      const t = h.a.thing || h.b.thing; if (!t) continue; const o = h.a.thing ? h.b.thing || null : null; if (h.speed > 1.2) { this.sound(t, h.speed); this.onHit?.({ thing: t, other: o, speed: h.speed, point: V(...h.point), normal: V(...h.n) }); }
      for (const [x, y] of [[h.a, h.b], [h.b, h.a]]) if (x.thing?.breaks && !x.thing.broken) { const s = h.speed * (y.im ? Math.sqrt(Math.min(1, 1.6 * y.mass / (x.mass + y.mass))) : 1); if (s > x.thing.breaks) this.queue.push([x.thing, Math.min(4, s * .3)]); } }
  }
  sound(t, speed, broken) { if (!this.audio || !broken && (this.time < t.heard || this.time < (this.quiet || 0))) return; t.heard = this.time + .14; this.quiet = this.time + .018; const s = Math.min(1, speed / 10), v = Math.min(1, s * s * .9 + s * .35) * Math.min(1.1, .55 + t.mass / 60), o = { position: t.mesh.position.clone(), volume: v, pitch: rnd(.85, 1.1) * Math.max(.6, 1.25 - t.mass / 70) }; if (v < .04) return; if (broken) { this.audio.play('punch', { ...o, volume: 1, pitch: .7 }); this.audio.play('footstep', { ...o, surface: 'wood', volume: 1, pitch: 1.5 }); } else if (t.material === 'soft') this.audio.play('land', { ...o, pitch: 1.5 }); else this.audio.play('footstep', { ...o, surface: { metal: 'metal', stone: 'concrete' }[t.material] || 'wood' }); }

  update(dt) {
    dt = Math.min(dt, .05); if (!(dt > 0)) return; const n = dt > 1 / 45 ? 2 : 1, h = dt / n;
    for (let i = 0; i < n; i++) { this.time += h; this.before(h); this.world.step(h); this.after(h); }
    for (let i = 0; i < 3 && this.queue.length; i++) { const [t, p] = this.queue.shift(); this.smash(t, p); } if (this.queue.length > 24) this.queue.length = 24;
    for (let i = this.debris.length - 1; i >= 0; i--) { const t = this.debris[i], k = (this.time - t.dying) / .8; if (k > 1 || t.gone) { t.remove(); this.debris.splice(i, 1); } else if (k > 0) t.mesh.scale.setScalar(1 - k); }
    for (const m of [...this.people]) m.tick(dt);
    for (const t of this.things) if (!t.body.asleep || !t.still) { t.show(); t.still = t.body.asleep; }
    for (let i = this.things.length - 1; i >= 0; i--) { const t = this.things[i]; if (t.body.lost) t.remove(); }
    for (const { m, j } of this.ties) { const a = V(...j.a.toWorld(j.la)), b = V(...j.b.toWorld(j.lb)), d = V().subVectors(b, a), l = d.length(); m.position.copy(a).addScaledVector(d, .5); m.scale.y = l; m.quaternion.setFromUnitVectors(UP, d.divideScalar(l || 1)); }
  }
}
