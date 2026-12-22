// melee.js: sword fighting for people from createPerson(): a weapon in the fist, three different swings, blocking with a shield, a dodge roll. Works for the player and for enemies.
//   import { Fighter, createBlade, createShield } from './lib/skills/melee.js';
//   const me = new Fighter(hero);  me.hold(createBlade('sword'));  me.hold(createShield(), 'L');      // me.hold(null) empties the hand.  Blades: sword, longsword, axe, club, spear, dagger
//   left click:  me.swing(() => me.sweep(enemies.alive, { range: 2.2 }).forEach(e => enemies.damage(e, 25, me.facing())));      // the callback runs when the blade lands
//   swings flow into a combo of three (slash, backhand, overhead) when the next click comes in the last third; hits pause the blade for a blink; the streak is automatic
//   right mouse: me.blocking = true / false       dodge: me.roll(controller, dirX, dirZ)  (me.safe is true meanwhile: take no damage)
//   hero.update(dt) as usual, it also plays the fighting moves. Enemies: new Fighter(bandit).hold(createBlade('axe')) and EnemyManager attacks swing it by themselves.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { realMaterial } from '../ember3d/realistic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), E = new THREE.Euler(), q = new THREE.Quaternion(), ease = THREE.MathUtils.smoothstep;
const steel = () => new THREE.MeshStandardMaterial({ color: 0xc3c9d2, metalness: .92, roughness: .28 });
/** A weapon whose grip is at the origin and whose blade points along +z. */
export function createBlade(type = 'sword', { metal = 0xc3c9d2, grip = 0x4a2f1e } = {}) {
  const g = new THREE.Group(), m = steel(); m.color.set(metal); const wood = realMaterial('wood', { color: grip }), brass = new THREE.MeshStandardMaterial({ color: 0xa9853f, metalness: .85, roughness: .4 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.raycast = () => {}; g.add(o); return o; };
  const rod = (r, l, z, mat) => add(new THREE.CylinderGeometry(r, r * 1.06, l, 12).rotateX(Math.PI / 2), mat, 0, 0, z);
  const blade = (w, l, at, t = .011) => { const P = [], n = 12; for (let i = 0; i <= n; i++) { const k = i / n, ww = w / 2 * (k < .85 ? 1 - k * .22 : (1 - k) / .15 * .81); P.push([at + l * k, ww, t * (1 - k * .5) / 2]); } const pos = []; for (let i = 0; i < n; i++) { const [z0, w0, t0] = P[i], [z1, w1, t1] = P[i + 1]; for (const s of [1, -1]) for (const u of [1, -1]) { const a = [s * t0, 0, z0], b = [0, u * w0, z0], c = [0, u * w1, z1], d = [s * t1, 0, z1]; pos.push(...(s * u > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c])); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); m.side = THREE.DoubleSide; return add(geo, m); };
  if (type === 'axe') { rod(.016, .72, .22, wood); const s = new THREE.Shape(); s.moveTo(-.05, .01); s.lineTo(.05, .01); s.quadraticCurveTo(.06, .08, .11, .13); s.quadraticCurveTo(0, .18, -.11, .13); s.quadraticCurveTo(-.06, .08, -.05, .01); const h = add(new THREE.ExtrudeGeometry(s, { depth: .016, bevelSize: .006, bevelThickness: .008, bevelSegments: 2 }), m, -.008, 0, .5); h.rotation.set(0, -Math.PI / 2, Math.PI, 'YXZ'); g.userData.reach = .6; }
  else if (type === 'club') { rod(.02, .3, .05, wood); add(new THREE.CylinderGeometry(.055, .024, .5, 10).rotateX(Math.PI / 2), wood, 0, 0, .42); for (let i = 0; i < 12; i++) { const a = i * 2.4; const s = add(new THREE.ConeGeometry(.011, .05, 6), m, Math.cos(a) * .06, Math.sin(a) * .06, .48 + (i % 4) * .05); s.rotation.z = a - Math.PI / 2; } g.userData.reach = .6; }
  else if (type === 'spear') { rod(.016, 1.9, .35, wood); blade(.07, .26, 1.28, .02); rod(.022, .08, 1.27, brass); g.userData.reach = 1.4; }
  else { const L = { dagger: .3, sword: .78, longsword: 1 }[type] || .78; rod(.016, type === 'longsword' ? .24 : .15, type === 'longsword' ? -.03 : 0, realMaterial('canvas', { color: grip })); blade(type === 'longsword' ? .062 : .052, L, .085); const guard = add(new RoundedBoxGeometry(.026, type === 'dagger' ? .09 : .2, .026, 3, .01), brass, 0, 0, .085); guard.rotation.x = 0; add(new THREE.SphereGeometry(.026, 14, 10), brass, 0, 0, type === 'longsword' ? -.16 : -.09); g.userData.reach = L; g.userData.edges = 2; }
  return g;
}
export function createShield({ color = 0x6d2a22, metal = 0x9aa0a8 } = {}) {
  const g = new THREE.Group(), wood = realMaterial('wood', { color }), m = steel(); m.color.set(metal); m.roughness = .4; const add = (geo, mat, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; o.castShadow = true; o.raycast = () => {}; g.add(o); return o; };
  add(new THREE.SphereGeometry(.62, 36, 8, 0, 6.2832, 0, .5).rotateX(Math.PI / 2), wood, -.55).scale.set(1, 1, 1); wood.side = THREE.DoubleSide; add(new THREE.TorusGeometry(.297, .016, 10, 40), m, -.005); add(new THREE.SphereGeometry(.075, 20, 10, 0, 6.2832, 0, 1.5).rotateX(Math.PI / 2), m, .055).scale.z = .7; for (let i = 0; i < 10; i++) { const r = add(new THREE.SphereGeometry(.012, 8, 6), m, .012); r.position.x = Math.cos(i * .628) * .25; r.position.y = Math.sin(i * .628) * .25; }
  return g;
}

// Each swing, moment by moment: [time 0-1,  fist x y z (metres from the middle of the shoulders; +x his left, +z forward),  where the blade points,  where its edge is going,
//   chest turn (+ = to his left), chest lean, hips turn, hips down, hips forward, left foot, right foot (forward)]. The blade lands at LAND.
const LAND = .46, SWINGS = [
  [ // from over the right shoulder down to the left hip, stepping through with the right foot
    [0, -.3, -.12, .2, -.1, .5, .85, 0, .85, -.5, -.1, 0, -.05, .02, 0, 0, 0],
    [.2, -.33, .2, .06, -.1, .85, -.5, .2, .5, .84, -.6, -.06, -.28, .05, -.05, .12, -.16],
    [.33, -.34, .25, -.06, .15, .45, -.88, .1, .9, .45, -.75, -.1, -.36, .06, -.07, .14, -.2],
    [.4, -.26, .3, .24, -.25, .95, .1, .3, 0, .95, -.35, .02, -.12, .06, .02, .06, .05],
    [.46, -.06, .1, .46, .05, .42, .9, .6, -.75, .3, .12, .16, .12, .08, .1, -.06, .24],
    [.53, .16, -.16, .42, .6, -.2, .75, .5, -.82, -.2, .5, .24, .3, .1, .12, -.12, .28],
    [.62, .3, -.3, .22, .9, -.35, .05, .1, -.6, -.75, .74, .26, .38, .1, .11, -.13, .28],
    [.74, .31, -.3, .14, .88, -.25, -.4, .2, -.5, -.8, .74, .22, .36, .08, .09, -.11, .26],
    [1, .1, -.22, .26, .5, .3, .8, .3, -.8, 0, .1, .04, .05, .02, 0, 0, 0],
  ],
  [ // backhand, flat across from the left
    [0, .1, -.16, .26, .6, .3, .7, .4, -.6, .2, .2, .04, .1, .02, 0, 0, 0],
    [.2, .2, -.12, .22, .8, .25, -.4, .5, 0, .85, .7, .06, .34, .06, -.02, -.1, .16],
    [.33, .22, -.1, .2, .75, .15, -.6, .66, 0, .74, .85, .02, .4, .07, -.04, -.12, .18],
    [.4, .16, -.1, .4, .85, .2, .4, -.5, 0, .85, .45, .1, .2, .08, .04, .02, .1],
    [.46, -.12, -.14, .44, .4, .24, .85, -1, -.05, .05, -.05, .12, -.06, .09, .09, .2, 0],
    [.53, -.36, -.12, .3, -.55, .25, .8, -.65, 0, -.75, -.42, .1, -.24, .09, .1, .24, -.1],
    [.62, -.5, -.05, .08, -.85, .35, .2, -.1, .1, -.95, -.62, .06, -.34, .08, .09, .25, -.14],
    [.74, -.5, -.06, .04, -.8, .45, 0, 0, .2, -.95, -.62, .04, -.32, .06, .07, .22, -.12],
    [1, -.32, -.14, .2, -.3, .45, .8, -.4, .6, -.4, -.12, 0, -.05, .02, 0, 0, 0],
  ],
  [ // the big one: high over the head, straight down, the whole body behind it
    [0, -.28, -.1, .22, -.2, .6, .75, 0, .8, -.6, -.1, 0, -.05, .02, 0, 0, 0],
    [.2, -.22, .34, .12, 0, .8, -.6, 0, .6, .8, -.35, -.12, -.2, 0, -.07, .14, -.18],
    [.34, -.16, .4, -.02, .05, .15, -.98, 0, .98, .15, -.42, -.2, -.24, -.01, -.1, .18, -.22],
    [.41, -.14, .42, .24, 0, .95, -.05, 0, .05, 1, -.15, 0, -.08, .06, .02, .1, .1],
    [.46, -.06, .12, .48, .02, .5, .86, 0, -.86, .5, .06, .24, .08, .12, .12, -.1, .32],
    [.53, .02, -.24, .46, .08, -.35, .93, 0, -.93, -.35, .2, .42, .16, .17, .16, -.18, .36],
    [.62, .06, -.36, .34, .15, -.62, .76, 0, -.76, -.62, .28, .46, .2, .18, .16, -.2, .36],
    [.76, .06, -.36, .32, .15, -.55, .8, 0, -.8, -.55, .26, .4, .18, .15, .13, -.18, .34],
    [1, -.2, -.18, .26, -.05, .3, .95, 0, .5, -.6, 0, .04, 0, .03, 0, 0, 0],
  ],
];
const sample = (K, k, out) => { // a smooth curve through the moments
  let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++; const p = K[Math.max(0, i - 1)], a = K[i], b = K[i + 1], n = K[Math.min(K.length - 1, i + 2)], h = b[0] - a[0], t = Math.min(1, Math.max(0, (k - a[0]) / h)), t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < a.length; c++) { const ma = (b[c] - p[c]) / (b[0] - p[0]) * h, mb = (n[c] - a[c]) / (n[0] - a[0]) * h; out[c] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * mb; } return out; };
const FLAT = [[.75, .7, 0], [0, 1, 0], [1, 0, 0]]; // which way the flat of the blade faces in each swing, so the edge always leads: down/up in the sideways one
const ROLL = .64; // seconds
// the parts of the body that can touch the ground while rolling: [bone, x, y, z, thickness]
const TOUCH = [['head', 0, .17, 0, .11], ['head', 0, .12, -.06, .1], ['spine', 0, .42, -.05, .12], ['spine', .16, .42, -.03, .1], ['spine', -.16, .42, -.03, .1], ['spine', 0, .2, -.05, .12], ['hips', 0, 0, -.06, .13], ['llL', 0, 0, .02, .08], ['llR', 0, 0, .02, .08], ['ftL', 0, -.06, -.03, .025], ['ftR', 0, -.06, -.03, .025], ['ftL', 0, -.06, .14, .025], ['ftR', 0, -.06, .14, .025], ['laL', 0, 0, 0, .06], ['laR', 0, 0, 0, .06], ['haL', 0, -.08, 0, .04], ['haR', 0, -.08, 0, .04]];
const ARM = ['uaR', 'laR', 'haR'], BODY = 10, U = .29, W = .26, OUT = [], GO = new THREE.Vector3(), ELB = new THREE.Vector3(), SH = new THREE.Vector3(), AX = new THREE.Vector3(), q0 = new THREE.Quaternion(), qt = new THREE.Quaternion();
/** The streak of light a fast blade leaves behind. */
function createTrail() {
  const N = 48, g = new THREE.BufferGeometry(), P = new Float32Array(N * 6), C = new Float32Array(N * 8), I = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); m.frustumCulled = false; m.visible = false; m.raycast = () => {}; m.renderOrder = 5; let S = [];
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return { mesh: m, clear() { S = []; m.visible = false; }, add(a, b, power, dt) {
    for (const s of S) s.age += dt; if (power > .01) S.unshift({ v: [a.x, a.y, a.z, b.x, b.y, b.z], power, age: 0 }); S = S.filter(s => s.age < .13).slice(0, 24); m.visible = S.length > 2; if (!m.visible) return;
    for (let i = 0; i < N; i++) { const f = i / (N - 1) * (S.length - 1), k = Math.min(S.length - 2, f | 0), t = f - k, [A, b1, c1, d1] = [S[Math.max(0, k - 1)], S[k], S[k + 1], S[Math.min(S.length - 1, k + 2)]]; for (let c = 0; c < 6; c++) P[i * 6 + c] = cr(A.v[c], b1.v[c], c1.v[c], d1.v[c], t); const o = Math.pow(Math.max(0, 1 - (b1.age + (c1.age - b1.age) * t) / .13), 1.5) * (b1.power + (c1.power - b1.power) * t); C.set([.75, .85, 1, 0, .9, .95, 1, o * .42], i * 8); }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } };
}
const inv = new THREE.Quaternion(), qa = new THREE.Quaternion(), qe = new THREE.Quaternion(), qh = new THREE.Quaternion(), M = new THREE.Matrix4(), [D, F, N, X, Y, Z] = Array.from({ length: 6 }, () => V(0, 0, 0));

export class Fighter {
  constructor(hero) {
    this.hero = hero; this.b = hero.char.b; this.t = 0; this.time = .62; this.n = -1; this.stop = 0; this.body = new Array(7).fill(0); this.act = hero.char.act = { drop: 0, fwd: 0, yaw: 0, stepL: 0, stepR: 0, liftL: 0, liftR: 0 }; this.blocking = false; this.block = 0; this.jolt = 0; this.rollT = 0; this.held = {}; this.onHit = null;
    const update = hero.update.bind(hero), play = hero.play.bind(hero);
    hero.update = dt => { const c = hero.char; const k = 1 - this.rollT / ROLL; c.cr = Math.max(c.cr, this.block * .42, this.rollT > 0 ? ease(k, 0, .12) * (1 - ease(k, .78, 1)) : 0); update(dt); this.pose(dt); }; // knees bent behind the shield
    hero.play = (name, done) => { if ((name === 'attack' || name === 'swing') && this.held.R) return this.swing(done); return play(name, done); };
  }
  /** The last third of a swing can be cut short by the next swing or a roll, so swings flow into each other. */
  get busy() { return this.t > this.time * .34 || this.rollT > 0; }
  get safe() { return this.rollT > .12; }
  facing(out = V(0, 0, 0)) { const y = this.hero.root.rotation.y; return out.set(Math.sin(y), 0, Math.cos(y)); }
  hold(model, side = 'R') {
    this.held[side]?.removeFromParent(); this.held[side] = model; if (!model) return this; const h = this.hero.hand(side);
    if (side === 'R') { model.position.set(.03, -.083, .003); model.rotation.set(-.12, 0, 0); } else if (model.userData.offhand) { model.position.set(-.03, -.083, .003); model.rotation.set(-.12, 0, 0); } else { model.position.set(.06, -.02, .03); model.rotation.set(0, Math.PI / 2, 0); }
    h.add(model); return this;
  }
  /** Swings; land() runs when the blade arrives. False while still busy. */
  swing(land, { time = .62 } = {}) {
    if (this.busy || this.hero.dead) return false; const now = performance.now(); if (now - (this.lastSwing || 0) > 1600) this.n = -1; this.lastSwing = now; this.n = (this.n + 1) % SWINGS.length; // a fresh attack always opens with the first swing
    this.t = this.time = time * (this.n === 2 ? 1.18 : 1); this.land = land; this.blocking = false; this.from = ARM.map(n => this.b[n].quaternion.clone()); this.body0 = [...this.body]; this.twist = 0; this.prev = null; return true;
  }
  /** Everyone in front of the fighter: list of enemies ({ root }) or objects. */
  sweep(list, { range = 2.2, angle = 1.1 } = {}) { const f = this.facing(), p = this.hero.root.position; const hit = list.filter(e => { const o = e.root || e, dx = o.position.x - p.x, dz = o.position.z - p.z, d = Math.hypot(dx, dz); return d < range && Math.abs(o.position.y - p.y) < 2 && (d < .6 || (dx * f.x + dz * f.z) / d > Math.cos(angle)); }); if (hit.length && this.t > 0) this.stop = .055; return hit; } // the blade bites: a blink of a pause
  /** True when a blow from `from` is stopped by the shield. */
  stops(from) { if (!this.blocking || this.block < .5) return false; const f = this.facing(), p = this.hero.root.position, dx = from.x - p.x, dz = from.z - p.z, d = Math.hypot(dx, dz) || 1; const hit = (dx * f.x + dz * f.z) / d > .2; if (hit) this.jolt = 1; return hit; }
  roll(controller, x = 0, z = 0) { if (this.busy) return false; const l = Math.hypot(x, z); if (l < .1) { const f = this.facing(); x = f.x; z = f.z; } else { x /= l; z /= l; } const was = this.hero.root.rotation.y, to = Math.atan2(x, z); this.swung = Math.atan2(Math.sin(was - to), Math.cos(was - to)); this.rollT = ROLL; this.t = 0; this.land = null; this.dir = [x, z]; this.ctl = controller; this.hero.root.rotation.y = Math.atan2(x, z); return true; }
  pose(dt) {
    const b = this.b, bend = (bone, e, w) => b[bone].quaternion.slerp(q.setFromEuler(E.set(...e)), w); this.hero.char.mesh.rotation.order = 'YXZ';
    if (this.rollT > 0) return this.tumble(dt);
    if (this.hero.dead) return;
    if (this.held.R) { const r = b.haR.quaternion; r.slerp(q.setFromEuler(E.set(-.5, 0, 0)), .8 * (1 - (this.t > 0 ? Math.max(0, 1 - ease(1 - this.t / this.time, .74, 1)) : 0))); if (this.hero.motion === 'idle') bend('laR', [-.55, 0, 0], .6); }
    this.cut(dt);
    this.block += ((this.blocking ? 1 : 0) - this.block) * Math.min(1, dt * 14);
    if (this.held.L && this.block <= .01) this.held.L.position.y = -.02; this.jolt *= Math.exp(-dt * 9); if (this.block > .01) this.guard(this.block, this.jolt);
  }
  /** Behind the shield: forearm across the chest, the shield flat toward the enemy, left shoulder forward, knees bent, sword drawn back. jolt 1 = just hit. */
  guard(w, jolt) {
    const b = this.b, put = (bone, e, k) => b[bone].quaternion.slerp(q.setFromEuler(E.set(...e)), k), sw = w * (this.t > 0 ? 0 : 1);
    if (!this.held.L) { put('uaR', [-1.05, .5, .1], sw); put('laR', [-1.15, 0, 0], sw); put('haR', [0, .9 + jolt * .3, 0], sw); b.spine.rotation.x -= jolt * .12 * w; return; }
    b.spine.rotation.y -= .38 * w; b.spine.rotation.x += (.06 - jolt * .16) * w; b.head.rotation.y += .34 * w; b.head.rotation.x += .05 * w;
    put('uaR', [.42, 0, -.36], sw); put('laR', [-1.45, 0, 0], sw); put('haR', [.45, 0, 0], sw);
    inv.copy(b.hips.quaternion).multiply(b.spine.quaternion).invert(); // everything below is measured from the body, so the shield stays still while he walks
    const d = D.set(.22, -.8, .6 - jolt * .35).normalize().applyQuaternion(inv), f = F.set(-.8, .26, .3).normalize().applyQuaternion(inv), n = N.set(.08, .12, 1).applyQuaternion(inv);
    Y.copy(d).negate(); Z.copy(f).addScaledVector(d, -f.dot(d)).normalize(); X.crossVectors(Y, Z); qa.setFromRotationMatrix(M.makeBasis(X, Y, Z)); // upper arm; the elbow bends toward the hand
    Y.copy(f).negate(); Z.crossVectors(X, Y); qe.setFromRotationMatrix(M.makeBasis(X, Y, Z)); // forearm
    X.copy(n).addScaledVector(f, -n.dot(f)).normalize(); Z.crossVectors(X, Y); qh.setFromRotationMatrix(M.makeBasis(X, Y, Z)); // hand: the shield's face looks forward
    qe.slerp(qh, .5); b.uaL.quaternion.slerp(qa, w); b.laL.quaternion.slerp(q.copy(qa).invert().multiply(qe), w); b.haL.quaternion.slerp(q.copy(qe).invert().multiply(qh), w);
    this.held.L.position.y = -.02 + .09 * w;
  }
  /** One moment of a swing: the fist follows its path, the elbow and shoulder follow the fist, the chest, hips and feet drive it. */
  cut(dt) {
    const b = this.b, B = this.body, a = this.act;
    if (this.t > 0) {
      if (this.stop > 0) this.stop -= dt; else this.t = Math.max(0, this.t - dt);
      const k = 1 - this.t / this.time, o = sample(SWINGS[this.n], k, OUT), win = ease(k, 0, .28), w = 1 - ease(k, .74, 1);
      for (let i = 0; i < 7; i++) { B[i] = (this.body0[i] + (o[BODY + i] - this.body0[i]) * win) * w; }
      this.lean(1);
      // where the fist must be, seen from the chest
      inv.copy(b.hips.quaternion).multiply(b.spine.quaternion).invert(); SH.set(-.172, .44, -.004); GO.set(o[1], o[2], o[3]).applyQuaternion(inv); GO.y += .44; D.subVectors(GO, SH); const len = Math.min(D.length(), (U + W) * .985); D.normalize();
      const ca = (U * U + len * len - W * W) / (2 * U * len), sa = Math.sqrt(Math.max(0, 1 - ca * ca)); const hi = ease(o[2], 0, .28); N.set(-.75 - hi * .25, -.75 + hi * .65, -.25 + hi * .55); N.addScaledVector(D, -N.dot(D)).normalize(); ELB.copy(D).multiplyScalar(ca * U).addScaledVector(N, sa * U); F.copy(D).multiplyScalar(len).sub(ELB).normalize(); D.copy(ELB).normalize();
      Y.copy(D).negate(); Z.copy(F).addScaledVector(D, -F.dot(D)).normalize(); X.crossVectors(Y, Z); qa.setFromRotationMatrix(M.makeBasis(X, Y, Z)); Y.copy(F).negate(); Z.crossVectors(X, Y); qe.setFromRotationMatrix(M.makeBasis(X, Y, Z));
      // the fist: blade one way, edge the other; the forearm rolls with it and the wrist never bends further than a wrist can
      Z.set(o[4], o[5], o[6]).normalize().applyQuaternion(inv); Y.set(o[7], o[8], o[9]).applyQuaternion(inv).multiplyScalar(.45).add(F); Y.addScaledVector(Z, -Y.dot(Z)).normalize().negate(); X.crossVectors(Y, Z); qh.setFromRotationMatrix(M.makeBasis(X, Y, Z)); q0.copy(qe).invert().multiply(qh); if (q0.w < 0) q0.set(-q0.x, -q0.y, -q0.z, -q0.w);
      const tl = Math.hypot(q0.y, q0.w) || 1; qt.set(0, q0.y / tl, 0, q0.w / tl); q0.multiply(q.copy(qt).invert()); let ang = 2 * Math.acos(Math.min(1, Math.abs(q0.w))); if (ang > .95) q0.slerp(q.identity(), 1 - .95 / ang); // q0: bend of the wrist, qt: roll
      let roll = 2 * Math.atan2(qt.y, qt.w); const was = this.twist ?? 0; roll += Math.round((was - roll) / 6.2832) * 6.2832; this.twist = roll; roll = Math.max(-2.6, Math.min(2.8, roll)); qt.setFromAxisAngle(AX.set(0, 1, 0), roll); const half = q.setFromAxisAngle(AX.set(0, 1, 0), roll * .6).clone(), goal = [qa, qe.clone().premultiply(qa.clone().invert()).multiply(half), half.clone().invert().multiply(q0).multiply(qt)];
      ARM.forEach((n, i) => { qh.copy(this.from[i]).slerp(goal[i], win); b[n].quaternion.slerp(qh, w); const p = this.prev?.[i]; if (p) { const a = p.angleTo(b[n].quaternion), m = 34 * dt; if (a > m) b[n].quaternion.copy(q.copy(p).slerp(b[n].quaternion, m / a)); } }); this.prev = ARM.map(n => b[n].quaternion.clone()); // no joint ever snaps
      if (this.held.L) { const s = win * w; b.uaL.quaternion.slerp(q.setFromEuler(E.set(.1, 0, .42)), s * .8); b.laL.quaternion.slerp(q.setFromEuler(E.set(-1.25, 0, 0)), s * .8); b.haL.quaternion.slerp(q.identity(), s); } else { const s = win * w * .7; b.uaL.quaternion.slerp(q.setFromEuler(E.set(.25, 0, .5)), s); b.laL.quaternion.slerp(q.setFromEuler(E.set(-.9, 0, 0)), s); }
      if (this.n === 1) this.level(ease(k, .2, .36) * (1 - ease(k, .66, .9)), o[4], o[6]);
      this.edge(ease(k, .18, .34) * (1 - ease(k, .72, .95)));
      if (this.land && k > LAND) { const f = this.land; this.land = null; f(); }
      this.streak(dt, Math.min(ease(k, .36, .42), 1 - ease(k, .54, .62)));
    } else { for (let i = 0; i < 7; i++) B[i] *= Math.exp(-dt * 10); this.lean(1); this.edge(0); this.streak(dt, 0); }
    const lift = (n, v, old) => { const t = Math.min(.09, Math.abs(v - old) / Math.max(dt, .001) * .03); a[n] += (t - a[n]) * Math.min(1, dt * 22); }; lift('liftL', B[5], a.stepL); lift('liftR', B[6], a.stepR);
    a.yaw = B[2]; a.drop = B[3]; a.fwd = B[4]; a.stepL = B[5]; a.stepR = B[6];
  }
  lean(w) { const b = this.b, B = this.body; b.spine.rotation.y += B[0] * w; b.spine.rotation.x += B[1] * w; b.head.rotation.y -= B[0] * .8 * w; b.head.rotation.x -= B[1] * .6 * w; }
  /** The dodge: dives low, hands to the ground, tucks into a ball over one shoulder, comes up on the feet. The body always rests exactly on the ground. */
  tumble(dt) {
    const b = this.b, m = this.hero.char.mesh, bend = (n, e, w) => b[n].quaternion.slerp(q.setFromEuler(E.set(...e)), w); this.rollT = Math.max(0, this.rollT - dt); if (this.hero.dead) { this.rollT = 0; return; }
    const k = 1 - this.rollT / ROLL, tuck = ease(k, .08, .3) * (1 - ease(k, .64, .88)), dive = ease(k, .01, .13) * (1 - ease(k, .22, .36)), a = (ease(k, .05, .84) * .6 + Math.min(1, Math.max(0, (k - .1) / .66)) * .4) * Math.PI * 2, w = Math.sin(Math.min(1, k) * Math.PI);
    if (this.ctl) { const s = 7.6 * (1 - .5 * k * k); this.ctl.velocity.x = this.dir[0] * s; this.ctl.velocity.z = this.dir[1] * s; }
    for (let i = 0; i < 7; i++) this.body[i] *= Math.exp(-dt * 14); Object.assign(this.act, { yaw: this.body[2], drop: this.body[3], fwd: this.body[4], stepL: this.body[5], stepR: this.body[6], liftL: 0, liftR: 0 }); this.trail?.clear(); this.edge(0); this.block *= Math.exp(-dt * 14);
    for (const [L, s] of [['L', 1], ['R', -1]]) {
      bend('ul' + L, [-2.05 - s * .12, 0, s * .12], tuck); bend('ll' + L, [2.2 + s * .12, 0, 0], tuck); bend('ft' + L, [.35, 0, 0], tuck);
      bend('ua' + L, [-1.05, 0, s * .32], tuck); bend('la' + L, [-1.55, 0, 0], tuck); bend('ua' + L, [-2.0, 0, s * .22], dive); bend('la' + L, [-.45, 0, 0], dive);
    }
    if (this.held.R) { bend('haR', [.5, 0, 0], tuck); bend('haR', [-1.15, 0, 0], dive); } if (this.held.L) { bend('haL', [0, 0, 0], Math.max(tuck, dive)); bend('uaL', [-1.1, 0, .75], Math.max(dive, tuck) * .8); bend('laL', [-1.3, 0, 0], Math.max(dive, tuck) * .8); } // blade along the arm, shield out to the side
    b.spine.rotation.x += tuck * .85 + dive * .35; b.spine.rotation.y += tuck * .3; b.head.rotation.x += tuck * .65; b.head.rotation.y *= 1 - tuck;
    m.rotation.set(a, (this.swung || 0) * (1 - ease(k, 0, .18)) - w * .3, w * .32);
    // put the ball on the ground, under the spot where the player is
    const root = this.hero.root, sc = root.scale.x || 1; m.position.set(0, 0, 0); root.updateWorldMatrix(true, false); m.updateMatrixWorld(true); let low = 9; for (const [n, x, y, z, t] of TOUCH) low = Math.min(low, (X.set(x, y, z).applyMatrix4(b[n].matrixWorld).y - root.position.y) / sc - t);
    X.setFromMatrixPosition(b.spine.matrixWorld); root.worldToLocal(X); const on = ease(k, 0, .12) * (1 - ease(k, .86, 1)); m.position.set(-X.x * on, -low * on, (.05 - X.z) * on);
  }
  /** The sideways swing stays level: the wrist keeps the tip at the height of the fist. */
  level(w, x, z) {
    const h = this.b.haR, m = this.held.R; if (!m || w < .001) return; m.rotation.set(-.12, 0, 0); m.updateWorldMatrix(true, false); X.set(0, 0, 1).transformDirection(m.matrixWorld); const y = this.hero.root.rotation.y, c = Math.cos(y), n = Math.sin(y); Y.set(x * c + z * n, 0, z * c - x * n).normalize().setY(.06).normalize();
    q0.setFromUnitVectors(X, Y); qt.identity().slerp(q0, w); h.parent.getWorldQuaternion(q0); h.quaternion.premultiply(q0).premultiply(qt).premultiply(q0.invert());
  }
  /** Turns a two-edged blade in the fist so that it cuts with its edge and not with its flat. */
  edge(w) {
    const m = this.held.R; if (!m?.userData.edges) return; m.rotation.set(-.12, 0, 0); if (w < .001) { this.turn = 0; return; }
    const y = this.hero.root.rotation.y, [nx, ny, nz] = FLAT[this.n]; m.updateWorldMatrix(true, false); X.set(nx * Math.cos(y) + nz * Math.sin(y), ny, nz * Math.cos(y) - nx * Math.sin(y)).transformDirection(M.copy(m.matrixWorld).invert());
    let a = Math.atan2(X.y, X.x); a += Math.round(((this.turn || 0) - a) / Math.PI) * Math.PI; this.turn = a; m.rotateZ(a * w);
  }
  streak(dt, power) {
    const m = this.held.R; if (!m) return; if (!this.trail) { if (power <= 0) return; this.trail = createTrail(); } const t = this.trail, home = this.hero.root.parent; if (home && t.mesh.parent !== home) home.add(t.mesh);
    m.updateWorldMatrix(true, false); const r = m.userData.reach || .7; t.add(GO.set(0, 0, .085 + r * .35).applyMatrix4(m.matrixWorld), ELB.set(0, 0, .085 + r).applyMatrix4(m.matrixWorld), power, dt);
  }
}
