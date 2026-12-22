// person.js: people with balance: they flinch, stagger, get knocked over as a ragdoll, get up again, and fall for real when they die. Made by phys.person(model, options); see the top of physics.js.
import * as THREE from 'three';
import { Body, box, capsule, vec } from './engine.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), E = new THREE.Euler(), q = Q(), q2 = Q(), p3 = V(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, dirOf = (x, y, z) => vec.norm([x, y, z]);
const BONES = ['hips', 'spine', 'head', 'uaL', 'laL', 'haL', 'uaR', 'laR', 'haR', 'ulL', 'llL', 'ftL', 'ulR', 'llR', 'ftR'];
// each solid piece: [bone, parent, kilograms, shape, where its middle is seen from the bone]
const PIECES = [['hips', null, 12, s => box(.3 * s, .2 * s, .23 * s), [0, -.02, 0]], ['spine', 'hips', 26, s => box(.33 * s, .48 * s, .25 * s), [0, .25, 0]], ['head', 'spine', 5, s => capsule(.1 * s, .28 * s), [0, .12, .01]]];
for (const L of ['L', 'R']) PIECES.push(['ua' + L, 'spine', 3, s => capsule(.055 * s, .32 * s), [0, -.145, 0]], ['la' + L, 'ua' + L, 2.5, s => capsule(.045 * s, .4 * s), [0, -.19, 0]], ['ul' + L, 'hips', 9, s => capsule(.085 * s, .48 * s), [0, -.22, 0]], ['ll' + L, 'ul' + L, 5, s => capsule(.06 * s, .5 * s), [0, -.22, 0]]);
// how far each joint goes, and how hard it resists (Nm)
const JOINTS = { spine: { tone: 45, lim: { dir: [0, 1, 0], cones: [[dirOf(0, 1, .15), .5]], twist: .5 } }, head: { tone: 9, lim: { dir: [0, 1, 0], cones: [[dirOf(0, 1, .1), .6]], twist: .8 } } };
for (const [L, g] of [['L', 1], ['R', -1]]) { JOINTS['ua' + L] = { tone: 9, lim: { dir: [0, -1, 0], cones: [[dirOf(g * .6, -.6, .5), 1.3]], twist: 1.3 } }; JOINTS['la' + L] = { tone: 5, hinge: true, lim: { bend: [-2.4, 0] } }; JOINTS['ul' + L] = { tone: 30, lim: { dir: [0, -1, 0], cones: [[dirOf(g * .2, -.85, .55), .85]], twist: .5 } }; JOINTS['ll' + L] = { tone: 18, hinge: true, lim: { bend: [0, 2.4] } }; }
const SELF = new Set(); for (const [a, b] of [['laL', 'spine'], ['laR', 'spine'], ['laL', 'hips'], ['laR', 'hips'], ['ulL', 'ulR'], ['llL', 'llR'], ['laL', 'ulL'], ['laR', 'ulR']]) SELF.add(a + b).add(b + a);
// what can touch the ground while getting up: [bone, x, y, z, thickness]
const TOUCH = [['head', 0, .17, 0, .11], ['spine', .14, .42, -.03, .1], ['spine', -.14, .42, -.03, .1], ['spine', 0, .2, 0, .12], ['hips', 0, -.02, -.02, .13], ['llL', 0, 0, .02, .07], ['llR', 0, 0, .02, .07], ['ftL', 0, -.06, -.03, .025], ['ftR', 0, -.06, -.03, .025], ['ftL', 0, -.06, .14, .025], ['ftR', 0, -.06, .14, .025], ['laL', 0, 0, 0, .05], ['laR', 0, 0, 0, .05], ['haL', 0, -.08, 0, .035], ['haR', 0, -.08, 0, .035]];
// getting up, two moments each (radians): from the back: sits up; from the front: hands and knees; then both rise through a crouch on one leg
const CROUCH = { hips: [.55, 0, 0], spine: [.35, 0, 0], head: [-.5, 0, 0], ulL: [-1.75, 0, .15], llL: [2, 0, 0], ftL: [-.8, 0, 0], ulR: [-1.15, 0, -.12], llR: [1.75, 0, 0], ftR: [-.5, 0, 0], uaL: [-.75, 0, .2], laL: [-.6, 0, 0], haL: [0, 0, 0], uaR: [-.2, 0, -.25], laR: [-.6, 0, 0], haR: [0, 0, 0] };
const SIT = { hips: [-.5, 0, 0], spine: [.5, .12, 0], head: [.15, 0, 0], ulL: [-1.95, 0, .14], llL: [2.35, 0, 0], ftL: [.05, 0, 0], ulR: [-1.6, 0, -.2], llR: [2.1, 0, 0], ftR: [.05, 0, 0], uaL: [-.9, 0, .15], laL: [-.7, 0, 0], haL: [0, 0, 0], uaR: [.75, 0, -.35], laR: [-.25, 0, 0], haR: [0, 0, 0] };
const KNEEL = { hips: [1.25, 0, 0], spine: [.1, 0, 0], head: [-.6, 0, 0], ulL: [-1.8, 0, .1], llL: [2.05, 0, 0], ftL: [.8, 0, 0], ulR: [-1.3, 0, -.1], llR: [1.6, 0, 0], ftR: [.8, 0, 0], uaL: [-1.4, 0, .18], laL: [-.15, 0, 0], haL: [-.9, 0, 0], uaR: [-1.4, 0, -.18], laR: [-.15, 0, 0], haR: [-.9, 0, 0] };
const RISE = 1.7, A = .36, B = .66;

export class Person {
  /** balance: how much it takes to knock them over. sturdy: blows weaker than this never do. Infinity: only death does. drop: let go of what they hold when they die. */
  constructor(phys, model, { balance = 120, sturdy = 0, drop = true, walker = true, fighter = null } = {}) {
    Object.assign(this, { phys, model, max: balance, balance, sturdy, drop, fighter, root: model.root, c: model.char, b: model.char.b, state: 'stand', wait: 0, safe: 0, rag: null, t: 0, calm: 0, sink: 0, stun: 0, lean: V(), leanV: V(), push: V(), heard: 0, blow: null });
    const upd = model.update, play = model.play, revive = model.revive; model.person = this;
    model.update = dt => this.update(dt, upd); model.play = (n, done) => { if (n === 'die') { if (model.dead) return false; play(n, done); this.die(); return true; } if (this.down || this.stun > 0 && n !== 'hit') return false; return play(n, done); };
    model.revive = () => { revive(); this.limbsOff(); this.state = 'stand'; this.balance = this.max; };
    phys.people.push(this); if (walker) { this.walker = phys.walker(model.root); this.walker.person = this; }
  }
  get down() { return this.state !== 'stand'; }
  get time() { return this.phys.time; }
  /** A blow. dir: which way it pushes ({ x, z }). */
  hit(power, dir = { x: 0, z: 0 }, { speed, up } = {}) {
    const l = Math.hypot(dir.x, dir.z) || 1, d = V(dir.x / l, 0, dir.z / l); this.blow = { d, power, speed, up, at: this.time }; if (this.model.dead && !this.rag) return 'dead';
    if (this.rag) { const s = speed || Math.min(3, power / 25), y = up ?? s * .3; for (const n in this.rag) { const b = this.rag[n].body; if (b) { b.wake(); b.v[0] += d.x * s * .6; b.v[1] += y * .6; b.v[2] += d.z * s * .6; } } return 'down'; }
    const y = this.root.rotation.y, side = d.x * Math.cos(y) - d.z * Math.sin(y), fwd = d.x * Math.sin(y) + d.z * Math.cos(y), k = clamp(power / 18, .7, 2.2); this.leanV.x += fwd * 3.6 * k; this.leanV.z -= side * 3 * k; this.leanV.y += (side || .4) * 2.4 * k * (Math.random() < .5 ? -1 : 1);
    if (this.state !== 'stand') return 'flinch'; const was = this.balance; this.balance = Math.max(power < this.sturdy ? 1 : 0, was - power); this.wait = 1.3;
    if (this.balance <= 0 && this.time > this.safe) { this.fall(); return 'down'; } if (this.balance <= 0) this.balance = 1;
    if (power >= this.max * .28 || was >= this.max * .45 && this.balance < this.max * .45) { this.stun = .75; this.push.copy(d); this.face = y; if (this.fighter) { this.fighter.t = 0; this.fighter.land = null; } return 'stagger'; } return 'flinch';
  }
  /** Down they go. v: { x, y, z } speed in m/s, or the last blow's. */
  fall(v) {
    if (this.rag) return; const w = this.blow, fresh = w && this.time - w.at < .5; if (!v) { const s = fresh ? w.speed ?? clamp(w.power / 22, 1.4, 6) : .6; v = fresh ? { x: w.d.x * s, y: w.up ?? s * .22, z: w.d.z * s } : { x: rand(), y: 0, z: rand() }; }
    this.limbs(v); this.state = 'down'; this.t = this.calm = this.stun = 0; this.sink = 0; this.lean.set(0, 0, 0); this.leanV.set(0, 0, 0); if (this.fighter) { this.fighter.t = this.fighter.rollT = 0; this.fighter.land = null; this.fighter.blocking = false; this.fighter.trail?.clear(); } this.hold(false);
  }
  die() { if (!this.rag) this.fall(); this.state = 'down'; if (this.drop) this.letGo(); }
  hold(on) { const w = this.walker; if (!w || !w.off === on) return; w.off = !on; if (on) { w.body.gone = false; this.phys.stand(w); this.phys.world.add(w.body); } else this.phys.world.remove(w.body); }
  limbs(v) {
    const { b, root, c } = this, W = this.phys.world, R = this.rag = { person: this, meets: (x, y) => SELF.has(x.bone + y.bone) }, s = (root.scale.x || 1) * (c.mesh.scale.x || 1), S = V(); root.updateMatrixWorld(true);
    for (const [n, par, kg, shape, at] of PIECES) { const P = V(), T = Q(); b[n].matrixWorld.decompose(P, T, S); const o = V(...at).multiplyScalar(s), body = new Body(shape(s), { mass: kg, friction: .8, bounce: 0 }); body.q = T.toArray(); body.p = p3.copy(o).applyQuaternion(T).add(P).toArray(); body.rag = R; body.bone = n; body.spinDrag = .7; body.drag = .05; body.sync(); const up = clamp((body.p[1] - root.position.y) / (1.2 * s), 0, 1.25); body.v = [v.x * (.35 + .65 * up), v.y, v.z * (.35 + .65 * up)]; W.add(body); R[n] = { body, o, par };
      if (par) { const J = JOINTS[n], a = R[par].body; R[n].j = W.link(J.hinge ? 'hinge' : 'ball', a, body, P.toArray(), { axis: a.turn([1, 0, 0]), lim: J.lim, tone: J.tone }); } }
    this.loose = { haL: b.haL.quaternion.clone(), haR: b.haR.quaternion.clone(), ftL: b.ftL.quaternion.clone(), ftR: b.ftR.quaternion.clone() };
  }
  limbsOff() { if (!this.rag) return; for (const [n] of PIECES) this.phys.world.remove(this.rag[n].body); this.rag = null; this.hold(true); }
  letGo() { // whatever they held drops and lies there
    for (const h of ['haR', 'haL']) for (const o of [...this.b[h].children]) { if (o.isBone || /^hitbox/.test(o.name) || o === this.c.wep || !this.phys.scene) continue; let n = 0; o.traverse(m => n += m.isMesh ? 1 : 0); if (!n) continue; this.phys.scene.attach(o); const t = this.phys.add(o, { mass: 2, material: 'metal', friction: .7, kind: 'piece' }), v = this.rag?.['la' + h[2]]?.body.v || [0, 0, 0]; t.push(v[0], v[1] + .6, v[2]).spin(rand() * 4, rand() * 4, rand() * 4); t.dying = this.time + 14; this.phys.debris.push(t); if (this.fighter) this.fighter.held[h[2]] = null; }
  }
  /** The model follows the solid pieces. */
  pose() {
    const { rag, b, root, c } = this, mesh = c.mesh, h = rag.hips.body; if (this.model.dead && this.setY !== undefined) this.sink += Math.max(0, this.setY - root.position.y);
    const g = this.phys.groundAt(h.p[0], h.p[2]); root.position.set(h.p[0], g - this.sink, h.p[2]); this.setY = root.position.y; mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
    const bq = n => q2.fromArray(rag[n].body.q), T = Q().fromArray(h.q); p3.copy(rag.hips.o).applyQuaternion(T).negate().add(V(...h.p)); p3.y -= this.sink; mesh.worldToLocal(p3); b.hips.position.copy(p3); mesh.getWorldQuaternion(q).invert(); b.hips.quaternion.copy(q).multiply(T);
    for (const [n, par] of PIECES) if (par) b[n].quaternion.fromArray(rag[par].body.q).invert().multiply(bq(n)); const k = smooth(this.t / .4); for (const n of ['haL', 'haR']) b[n].quaternion.copy(this.loose[n]).slerp(q.setFromEuler(E.set(b[n].children.length ? -1.25 : -.15, 0, 0)), k); for (const n of ['ftL', 'ftR']) b[n].quaternion.copy(this.loose[n]).slerp(q.setFromEuler(E.set(.75, 0, 0)), k);
  }
  /** Called by phys.update. */
  tick(dt) {
    if (!this.root.parent) return this.remove(); if (this.state !== 'down' || !this.rag) return; this.t += dt; const dead = this.model.dead, k = dead ? Math.max(.12, .8 - this.t) : Math.max(.25, .7 - this.t * .5); for (const n in JOINTS) this.rag[n].j.tone = JOINTS[n].tone * k;
    this.pose(); if (dead) return; const h = this.rag.hips.body; this.calm = vec.len(h.v) < .7 && vec.len(this.rag.spine.body.v) < .9 ? this.calm + dt : 0; if (this.t > 1.3 && this.calm > .35 || this.t > 5 && vec.len(h.v) < 2) this.rise();
  }
  rise() {
    const { b, root, rag } = this, h = rag.hips.body, f = rag.spine.body.turn([0, 0, 1]), u = rag.spine.body.turn([0, 1, 0]), back = f[1] > -.1, s = back ? -1 : 1; this.first = back ? SIT : KNEEL;
    const hit = this.phys.world.ray([h.p[0], h.p[1] + .1, h.p[2]], [0, -1, 0], 1, x => !x.rag && !x.wall && !x.ghost); this.floor = Math.max(this.phys.groundAt(h.p[0], h.p[2]), hit ? hit.point[1] : -1e9);
    this.face = root.rotation.y = Math.hypot(u[0], u[2]) > .2 ? Math.atan2(u[0] * s, u[2] * s) : root.rotation.y; this.pose(); this.limbsOff(); this.hold(false);
    this.snap = Object.fromEntries(BONES.map(n => [n, b[n].quaternion.clone()])); this.hip0 = b.hips.position.clone();
    this.put(null, this.first, 1); this.rest(); const a = this.feet(), dx = a.x, dz = a.z; b.hips.position.x = this.hip0.x -= dx; b.hips.position.z = this.hip0.z -= dz; p3.set(dx, 0, dz).multiplyScalar(this.c.mesh.scale.x).applyQuaternion(root.quaternion).multiplyScalar(root.scale.x); this.spot = { x: root.position.x + p3.x, z: root.position.z + p3.z }; this.state = 'up'; this.t = 0; this.update(1e-4, null);
  }
  put(from, to, k) { for (const n of BONES) { const e = to[n], z = e.isQuaternion ? e : q.setFromEuler(E.set(...e)), bone = this.b[n]; if (!from) bone.quaternion.copy(z); else { const s = from[n]; bone.quaternion.copy(s.isQuaternion ? s : q2.setFromEuler(E.set(...s))).slerp(z, k); } } }
  feet() { const { b, c } = this; this.root.updateMatrixWorld(true); const a = V().setFromMatrixPosition(b.ftL.matrixWorld).add(p3.setFromMatrixPosition(b.ftR.matrixWorld)).multiplyScalar(.5); return c.mesh.worldToLocal(a); } // the middle between the ankles, seen from the model
  rest() { const { b, root, c } = this, s = root.scale.y * c.mesh.scale.y; root.updateMatrixWorld(true); let low = 9; for (const [n, x, y, z, t] of TOUCH) low = Math.min(low, p3.set(x, y, z).applyMatrix4(b[n].matrixWorld).y - t * s); b.hips.position.y -= (low - this.floor) / s; } // lies exactly on the ground
  update(dt, upd) {
    const { b, root, model, c } = this, e = root.userData.enemy, quiet = () => { if (e?.alive) { e.stagger = Math.max(e.stagger, .15); e.velocity.set(0, 0, 0); e.target = null; } };
    if (this.state === 'down' && this.rag) { quiet(); this.pose(); return; }
    if (this.state === 'up') {
      quiet(); root.position.x = this.spot.x; root.position.z = this.spot.z; root.rotation.y = this.face; this.t += dt; const k = this.t / RISE; if (upd) { model.setMotion('idle'); upd.call(model, dt); } const live = Object.fromEntries(BONES.map(n => [n, b[n].quaternion.clone()])), hip = b.hips.position.clone(), w = smooth((k - B) / (1 - B)); c.mesh.position.set(0, 0, 0); c.mesh.rotation.set(0, 0, 0); this.floor += (root.position.y - this.floor) * Math.min(1, dt * 3 * w);
      if (k < A) this.put(this.snap, this.first, smooth(k / A)); else if (k < B) this.put(this.first, CROUCH, smooth((k - A) / (B - A))); else this.put(CROUCH, live, w);
      b.hips.position.copy(k < A ? this.hip0 : hip); if (k >= A) { const f = this.feet(), y = w; b.hips.position.x -= f.x * (1 - y); b.hips.position.z -= f.z * (1 - y); } this.rest(); b.hips.position.y += (hip.y - b.hips.position.y) * w * w;
      if (k >= 1) { this.state = 'stand'; this.balance = this.max; this.safe = this.time + 3; this.hold(true); } return;
    }
    if (this.wait > 0) this.wait -= dt; else if (this.balance < this.max) this.balance = Math.min(this.max, this.balance + this.max * .35 * dt);
    if (this.stun > 0) { this.stun -= dt; const s = Math.max(0, this.stun / .75), v = 2.5 * s * dt; root.position.x += this.push.x * v; root.position.z += this.push.z * v; root.rotation.y = this.face; model.setMotion(s > .25 ? 'walk' : 'idle'); if (e?.alive) { e.stagger = Math.max(e.stagger, .12); e.velocity.set(0, 0, 0); } }
    upd.call(model, dt); if (model.dead) return; const L = this.lean, Z = this.leanV, n = Math.ceil(dt * 120); for (let i = 0; i < n; i++) { const h = dt / n; Z.addScaledVector(L, -110 * h).multiplyScalar(Math.exp(-11 * h)); L.addScaledVector(Z, h); } const cl = x => clamp(x, -.6, .6);
    if (L.lengthSq() > 1e-5) { b.spine.rotation.x += cl(L.x); b.spine.rotation.y += cl(L.y); b.spine.rotation.z += cl(L.z); b.head.rotation.x -= cl(L.x) * .5 + cl(Z.x * .03); b.head.rotation.z -= cl(L.z) * .4; b.head.rotation.y += cl(L.y) * .4; }
    if (this.stun > 0) { const w = Math.sin(Math.min(1, (1 - this.stun / .75) * 1.15) * Math.PI) * .75; for (const [s, g] of [['L', 1], ['R', -1]]) { b['ua' + s].quaternion.slerp(q.setFromEuler(E.set(-.55, 0, g * .8)), w); b['la' + s].quaternion.slerp(q.setFromEuler(E.set(-.8, 0, 0)), w); } b.spine.rotation.x -= .16 * w; }
  }
  // ---------- hit by the world ----------
  blast(x, y, z, radius, power) {
    const p = this.rag ? V(...this.rag.spine.body.p) : V(this.root.position.x, this.root.position.y + .9, this.root.position.z), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, p.y - y, dz), k = 1 - Math.max(0, d - .4) / radius; if (k <= 0) return; const s = power * k * .55;
    this.hit(power * k * 22, d > .05 ? { x: dx, z: dz } : { x: rand(), z: rand() }, { speed: s, up: s * .5 }); if (!this.model.dead) this.phys.onPersonHit?.({ person: this, model: this.model, power: power * k * 22, cause: 'blast' });
  }
  struck(t, h, side) {
    const v = vec.len(t.was || t.body.v), s = Math.max(h.speed, v * .8); if (h.speed < 3.5 || this.time < (this.bumped || 0) || this.state === 'up') return; const want = Math.hypot(...(this.walker.want || [0, 0])); if (h.speed < want + 2.5) return; this.bumped = this.time + .35;
    const p = this.root.position, b = t.body, dx = p.x - b.p[0], dz = p.z - b.p[2], power = Math.min(3.2, Math.pow(t.mass / 25, .75)) * s * 16; this.hit(power, { x: dx, z: dz }, { speed: Math.min(6.5, s * .5 * Math.min(1.4, Math.sqrt(t.mass / 30)) + .8) }); if (!this.model.dead) this.phys.onPersonHit?.({ person: this, model: this.model, power, cause: 'thing', thing: t });
  }
  landed(h) { if (h.speed > 2.2 && this.time > this.heard) { this.heard = this.time + .2; this.phys.audio?.play('land', { position: V(...h.point), volume: Math.min(1, h.speed / 7), pitch: .75 }); } if (h.speed > 7.5 && !this.model.dead && this.time > (this.hurtAt || 0)) { this.hurtAt = this.time + .6; this.phys.onPersonHit?.({ person: this, model: this.model, power: h.speed * 6, cause: 'slam' }); } }
  remove() { if (this.rag) { for (const [n] of PIECES) this.phys.world.remove(this.rag[n].body); this.rag = null; } if (this.walker) { if (!this.walker.off) this.phys.world.remove(this.walker.body); this.phys.walkers = this.phys.walkers.filter(w => w !== this.walker); } this.phys.people = this.phys.people.filter(p => p !== this); }
}
function rand() { return Math.random() * 2 - 1; }
