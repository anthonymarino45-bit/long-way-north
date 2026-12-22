// Ember3D · people.js — realistic people, zombies and guns (from Embers of Liberty): sculpted faces, folded clothes, real equipment, two-handed gun holds.
// THE STANDARD for characters; use with realistic.js. Same controls as humanoid.js, so controller.js, ai.js and combat.js work with them.
// Usage:
//   import { createPerson, createRealZombie, createRealGun } from './lib/ember3d/people.js';
//   const hero = createPerson({ look: 'hero', weapon: 'rifle' }); scene.add(hero.root);
//   look: 'hero' | 'p0'..'p5' (civilian fighters) | 'soldier' | 'soldier2'..'soldier4' | 'officer'; or your own: { top, leg, hair, skin, hat, hatc, coat, ... }
//     top/leg/hair/skin/hatc/scarf/glove: colours; hat: 'none' 'cap' 'beret' 'helmet' 'peak' 'scarf'; coat, beard, tash (moustache), bun (woman), mil (soldier gear): 1
//   weapon: 'pistol' | 'rifle' | 'smg' | 'shotgun' | 'bolt' | 'lmg' | null;   hero.setWeapon('shotgun') swaps it
//     plain: 1 = ordinary clothes without braces, satchel and pouches; belt: 0 = no belt; band: an armband (leave it out for civilians)
//   hero.setMotion('idle' | 'walk' | 'run' | 'shamble');  hero.setPose('aim' | 'reach' | null);  hero.pitch = cameraPitch; hero.crouch = true
//   hero.play('attack' | 'punch' | 'swing' | 'hit' | 'reload' | 'die');  hero.update(dt) every frame;  hero.muzzle(vec3) = tip of the gun
//   const z = createRealZombie({ seed: 3 });  enemies.spawn(z, { x, z, health: 60 });   // ai.js
//   const s = createSkeleton({ weapon: 'sword', shield: true, helmet: true });  enemies.spawn(s, { x, z, health: 45 });   // undead warriors; boss: { scale: 1.8, helmet: 'crown' }
//   const gun = createRealGun('rifle'); camera.add(gun); gun.position.set(0.15, -0.19, -0.42); gun.rotation.y = Math.PI;   // first person: the barrel is +z
//   gun.userData.mag = its magazine as a separate mesh (null: none). Reload: move it down (mag.position.y = -0.25) or hide it, then back to 0. Never cut the gun's geometry.
//   Aim down sights: gun.userData.sight = height of its sights above the grip. At full aim: gun.position.set(0, -gun.userData.sight, -0.55); gun.rotation.set(0, Math.PI, 0). Then the sights meet the
//   middle of the screen, where bullets go. Blend from the hip position with a 0-1 aim value; hide the crosshair only at full aim. A gun left low while the crosshair is hidden cannot be aimed.
// Each different look takes a moment to build once and is then shared, so reuse a handful of looks or seeds (zombie seeds 0-5).
import * as THREE from 'three';
import { Char, KINDS, skeletonKind } from './real/char.js';
import { SPEC, weaponMesh, gunParts } from './real/guns.js';

export const GUN_TYPES = ['pistol', 'rifle', 'smg', 'shotgun', 'bolt', 'lmg'];
export function createRealGun(type = 'rifle') { const t = SPEC[type] ? type : 'rifle', g = new THREE.Group(); g.name = 'gun-' + t; const { body, mag } = gunParts(t); g.add(body); if (mag) g.add(mag); g.userData.mag = mag; g.userData.sight = new THREE.Box3().setFromObject(g).max.y + .003; g.userData.muzzle = new THREE.Vector3(0, .04, SPEC[t].muz); g.userData.type = t; return g; }

const hidden = new THREE.MeshBasicMaterial({ visible: false }), bodyG = new THREE.CapsuleGeometry(.27, .95, 2, 8).translate(0, .78, 0), headG = new THREE.SphereGeometry(.15, 8, 6);
const SPEED = { idle: 0, walk: 1.5, run: 4.6, shamble: .8 }, DUR = { attack: .7, punch: .4, swing: .55, hit: .3, reload: 1.8, die: 1 };
export function createPerson({ look = 'hero', weapon = null, scale = 1, zombie = false, stain = 0 } = {}) {
  if (look?.renderer || look?.scene) look = 'hero'; // createLook()'s result passed by mistake
  let kind = look; if (typeof look === 'object') { kind = 'x' + JSON.stringify(look) + stain; KINDS[kind] ||= { leg: 0x3a3a40, top: 0x4a4a44, hat: 'none', hair: 0x2a1c12, ...look }; } else if (!KINDS[kind]) kind = 'hero';
  const c = new Char(kind); if (stain) for (const g of Object.values(c.gg)) bloody(g, stain);
  c.root.scale.setScalar(scale); c.mesh.raycast = () => {}; const hb = new THREE.Mesh(bodyG, hidden), hh = new THREE.Mesh(headG, hidden); hb.name = 'hitbox-body'; hh.name = 'hitbox-head'; hh.position.y = .15; c.root.add(hb); c.b.head.add(hh);
  if (weapon) c.setWeapon(SPEC[weapon] ? weapon : 'rifle');
  let motion = 'idle', pose = zombie ? 'reach' : null, act = null, dead = false, last = null, air = 0, vy = 0, reach = 0, yaw = 0;
  const s = { vx: 0, vz: 0 }, v = new THREE.Vector3(), api = {
    root: c.root, char: c, height: 1.75 * scale, isZombie: zombie, isRealPerson: true, pitch: 0, crouch: false, joints: { hips: c.b.hips, chest: c.b.spine, head: c.b.head, shoulderL: c.b.uaL, shoulderR: c.b.uaR, elbowL: c.b.laL, elbowR: c.b.laR, wristL: c.b.haL, wristR: c.b.haR, hipL: c.b.ulL, hipR: c.b.ulR, kneeL: c.b.llL, kneeR: c.b.llR, ankleL: c.b.ftL, ankleR: c.b.ftR },
    get motion() { return motion; }, get busy() { return !!act && act.name !== 'die'; }, get dead() { return dead; },
    setMotion(m) { if (m in SPEED && !dead) motion = m; }, setPose(p) { pose = p; }, setWeapon(t) { c.setWeapon(t && !SPEC[t] ? 'rifle' : t); },
    /** used by attachWeapon() in combat.js: takes the gun in both hands */
    holdWeapon(g) { c.setWeapon(SPEC[g.userData.type] ? g.userData.type : 'rifle'); c.wep.clear(); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); c.wep.add(g); return g; },
    hand: side => c.b['ha' + (side || 'R')], muzzle: out => c.muzzle(out || new THREE.Vector3()), kick(a = 1) { c.kick = a; },
    play(name, done) { if (dead || !(name in DUR)) return false; if (name === 'die') { dead = true; hb.removeFromParent(); hh.removeFromParent(); } if (name === 'hit') c.flinch = 1; if (name === 'swing') c.throwT = .6; act = { name, t: 0, done }; return true; },
    revive() { dead = false; act = null; c.fall = 0; c.root.add(hb); c.b.head.add(hh); },
    update(dt) {
      dt = Math.min(Math.max(dt, .0001), .1); const p = c.root.position, ry = c.root.rotation.y, turn = Math.abs(Math.atan2(Math.sin(ry - yaw), Math.cos(ry - yaw))) / dt; yaw = ry; s.turn = Math.min(1, turn / 3);
      if (last) { v.subVectors(p, last).divideScalar(dt); const up = v.y / scale, hv = Math.hypot(v.x, v.z) / scale; const ua = c.root.userData.air; if (ua !== undefined) air = ua ? 1 : 0; else if (!air && up > 3 + hv * .9 && up < 14) air = 2; else if (air > 0) { air -= dt; if (vy < -.8 && up > -.4) air = 0; } if (air < 0) air = 0; vy = up; s.air = air > 0 && !dead; v.y = 0; last.copy(p); } else last = p.clone(); const sp = v.length() / scale;
      if (motion === 'idle' || dead) s.vx = s.vz = 0; else if (sp > .15 && sp < 14) { const cs = Math.cos(ry), sn = Math.sin(ry), k = Math.min(1, 7 / sp) / scale; s.vx = (v.x * cs - v.z * sn) * k; s.vz = (v.x * sn + v.z * cs) * k; } else { s.vx = 0; s.vz = SPEED[motion]; }
      let u = 0; if (act) { act.t += dt; u = Math.min(1, act.t / DUR[act.name]); if (u >= 1 && !act.over) { const a = act; a.over = true; if (a.name !== 'die') act = null; a.done?.(); } }
      const up = act ? Math.sin(Math.PI * u) : 0, n = act?.name; reach += ((pose === 'reach' && !dead ? 1 : 0) - reach) * Math.min(1, dt * 6); s.reach = reach; s.strike = n === 'attack' || n === 'punch' ? up : 0; s.reload = n === 'reload' ? u : 0;
      s.aim = pose === 'aim'; s.pitch = api.pitch; s.crouch = api.crouch; s.ease = !s.aim && !s.crouch && !zombie; s.sprint = motion === 'run'; s.dead = dead; c.pose(s, dt);
      if (zombie && !dead) { c.b.spine.rotation.x += .22 + s.strike * .3; c.b.spine.rotation.z += Math.sin(c.ph) * .12; c.b.head.rotation.z += .22 + Math.sin(c.sway) * .1; c.b.head.rotation.x -= .15; }
    },
  };
  return api;
}

const done = new WeakSet();
function bloody(g, seed) { // dried blood and mud painted into the clothes and skin
  if (done.has(g)) return; done.add(g); const P = g.attributes.position, C = g.attributes.color, a = new THREE.Color(), b = new THREE.Color(0x2c0705), m = new THREE.Color(0x1a1712), N = (x, y, z) => Math.sin(x * 13 + seed * 3 + Math.sin(y * 17 + seed)) * Math.sin(y * 11 - seed * 2 + Math.sin(z * 19)) + .4 * Math.sin(x * 47 + z * 41) * Math.sin(y * 53 + seed);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), front = z > 0 ? .25 : 0, mouth = y > 1.5 && y < 1.56 && z > .05 && Math.abs(x) < .05 ? .9 : 0, k = Math.min(1, Math.max(0, (N(x, y, z) + front + mouth - .55) * 3)), d = Math.min(1, Math.max(0, (N(y + 4, x, z + 2) - .4) * 2)) * .6; a.fromBufferAttribute(C, i).lerp(m, d).lerp(b, k * .9); C.setXYZ(i, a.r, a.g, a.b); }
  C.needsUpdate = true;
}
export function createRealZombie({ seed = Math.floor(Math.random() * 6), look = {}, scale = 1 } = {}) {
  const n = Math.abs(Math.floor(seed)) % 6, pick = a => a[n % a.length];
  const z = createPerson({ zombie: true, stain: n + 1, scale: scale * (.97 + (n % 3) * .03), look: { top: pick([0x6e3a30, 0x77725f, 0x4a5a4c, 0x5a4634, 0x8a8168, 0x5c4a52]), leg: pick([0x2c3038, 0x3a3228, 0x453f34, 0x282828]), skin: pick([0x84907a, 0x93967f, 0x76846c, 0x98937f, 0x848a7c, 0x8a8474]), hair: pick([0x2a2418, 0x14110d, 0x57503f]), eye: 0xcfcaa4, old: 1, hat: 'none', beard: n === 4 ? 1 : 0, coat: 0, plain: 1, style: pick(['flannel', 'tee', 'hoodie', 'jacket', 'shirt', 'sweater']), under: 0x7a7466, ...look } });
  z.stats = { health: 60, speed: 1.1, damage: 12 }; z.setMotion('shamble'); return z;
}

/** A walking skeleton warrior (crypts, tombs, cursed ruins), on the people's rig: it walks, attacks, flinches and falls like them and works with EnemyManager.
 *  createSkeleton({ weapon: 'sword' | 'axe' | 'spear' | null, shield: true, helmet: true, scale: 1, glow: 0x66ccff })   glow = eyes that shine in the dark (0 for none)
 *  A boss: createSkeleton({ scale: 1.8, weapon: 'axe', helmet: 'crown', glow: 0xff5522 }). Never build skeletons out of sticks yourself. */
let BONE_MAT = null;
export function createSkeleton({ weapon = 'sword', shield = false, helmet = false, scale = 1, glow = 0x7fd4ff, seed = Math.random() * 9 } = {}) {
  const p = createPerson({ look: skeletonKind(), scale }); p.char.mesh.material = BONE_MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }); const R = (() => { let t = (seed * 9301 + 49297) % 233280; return () => (t = (t * 9301 + 49297) % 233280) / 233280; })();
  const M = (c, rough = .7, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const rust = M(0x6a5a4a, .55, .6), wood = M(0x4a3626, .9), iron = M(0x8a8478, .4, .75), gold = M(0xc8a040, .35, .85);
  const add = (parent, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  if (weapon) { const h = new THREE.Group(); h.position.set(0, -.06, .015); h.rotation.x = Math.PI - .55; p.char.b.haR.add(h);   // grip in the right hand, blade forward
    add(h, new THREE.CylinderGeometry(.016, .016, .14, 8), wood, 0, 0, 0);
    if (weapon === 'axe') { add(h, new THREE.CylinderGeometry(.018, .018, .7, 8), wood, 0, .3, 0); add(h, B(.012, .16, .2), rust, 0, .58, .08); }
    else if (weapon === 'spear') { add(h, new THREE.CylinderGeometry(.016, .016, 1.6, 8), wood, 0, .5, 0); add(h, new THREE.ConeGeometry(.035, .22, 4), rust, 0, 1.38, 0); }
    else { add(h, B(.16, .025, .03), rust, 0, .08, 0); const bl = add(h, B(.05, .72, .01), R() < .5 ? rust : iron, 0, .45, 0); bl.scale.x = .9 + R() * .2; add(h, new THREE.ConeGeometry(.026, .08, 4), rust, 0, .85, 0, 0, Math.PI / 4); }
  }
  if (shield) { const s = new THREE.Group(); s.position.set(.07, -.12, 0); s.rotation.z = Math.PI / 2; p.char.b.laL.add(s);
    add(s, new THREE.CylinderGeometry(.26, .26, .03, 18), wood, 0, 0, 0); add(s, new THREE.CylinderGeometry(.07, .08, .05, 12), rust, 0, .02, 0);
    add(s, new THREE.TorusGeometry(.26, .014, 6, 24), rust, 0, 0, 0, Math.PI / 2); add(s, B(.5, .032, .04), iron, 0, .002, .08 - R() * .2, 0, R() * 3); }
  if (helmet) { const hd = p.char.b.head;
    if (helmet === 'crown') { const c = add(hd, new THREE.CylinderGeometry(.1, .095, .05, 14, 1, true), gold, 0, .2, .005); c.material.side = THREE.DoubleSide; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(hd, new THREE.ConeGeometry(.016, .06, 4), gold, Math.sin(a) * .1, .25, .005 + Math.cos(a) * .1); } }
    else { const helm = M(0x7a5a40, .5, .55); const cap = add(hd, new THREE.ConeGeometry(.118, .17, 14, 1, true), helm, 0, .24, .0); cap.material.side = THREE.DoubleSide; cap.scale.z = 1.08;   // an old rusted spangenhelm with a nose guard
      add(hd, new THREE.CylinderGeometry(.12, .12, .04, 16, 1, true), helm, 0, .15, 0).material.side = THREE.DoubleSide; add(hd, B(.02, .09, .012), helm, 0, .11, .126); add(hd, new THREE.SphereGeometry(.012, 6, 4), helm, 0, .33, 0); }
  }
  if (glow) for (const s of [-1, 1]) add(p.char.b.head, new THREE.SphereGeometry(.011, 8, 6), new THREE.MeshBasicMaterial({ color: glow }), s * .036, .112, .114);
  p.isUndead = true; p.stats = { health: 45, speed: 1.7, damage: 10 }; p.setMotion('walk'); return p;
}
