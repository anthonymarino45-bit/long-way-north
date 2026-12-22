// Ember3D · combat.js — shooting and melee for action games, all procedural (no assets):
//   Health            hit points with regen, invulnerability frames and callbacks
//   createGun(type)   pistol / rifle / shotgun models;  createMelee(type)  bat / machete / axe models
//   Gun               fire rate, magazine, reserve ammo, reload, spread, pellets, recoil; hitscan from the crosshair
//   meleeAttack       arc hit test in front of the attacker
//   CombatFX          muzzle flash, tracers, blood / spark impacts, floating damage numbers
//   createHUD         crosshair, health bar, ammo counter, hit marker, red damage flash, centre messages
// Usage (third-person shooter):
//   import { Health, Gun, createGun, attachWeapon, CombatFX, createHUD } from './lib/ember3d/combat.js';
//   const fx = new CombatFX(scene);  const hud = createHUD();
//   const hp = new Health(100, { regen: 2, onChange: h => hud.setHealth(h.value, h.max), onDeath: gameOver });
//   const gunModel = createGun('rifle');  attachWeapon(hero, gunModel);   // into the right hand
//   const gun = new Gun({ ...Gun.presets.rifle, model: gunModel, fx, camera, ignore: hero.root });
//   enemies.onAttack = (e, dmg) => { hp.damage(dmg); hud.flashDamage(); };
//   // every frame:
//   gun.trigger = mouseDown;  if (input.wasPressed('KeyR')) gun.reload();
//   const shot = gun.update(dt, enemyTargets(enemies), worldMeshes);  // returns shots fired this frame
//   for (const s of shot) { cam.addRecoil(gun.recoil); if (s.enemy) enemies.damage(s.enemy, s.damage, s.dir); }
//   hud.setAmmo(gun.mag, gun.reserve, gun.reloading);  fx.update(dt, camera);  hp.update(dt);
import * as THREE from 'three';
import { ParticleSystem, presets } from './particles.js';

// ---------------- health ----------------
export class Health {
  constructor(max = 100, { regen = 0, regenDelay = 4, invulnerable = 0.25, onChange = null, onDeath = null } = {}) {
    Object.assign(this, { max, value: max, regen, regenDelay, invulnerable, onChange, onDeath });
    this.sinceHit = 99; this.iframes = 0;
  }
  get alive() { return this.value > 0; }
  get fraction() { return this.value / this.max; }
  damage(n) {
    if (!this.alive || this.iframes > 0 || n <= 0) return false;
    this.value = Math.max(0, this.value - n); this.sinceHit = 0; this.iframes = this.invulnerable;
    this.onChange?.(this);
    if (!this.alive) this.onDeath?.(this);
    return true;
  }
  heal(n) { if (!this.alive) return; this.value = Math.min(this.max, this.value + n); this.onChange?.(this); }
  reset() { this.value = this.max; this.sinceHit = 99; this.onChange?.(this); }
  update(dt) {
    this.iframes = Math.max(0, this.iframes - dt); this.sinceHit += dt;
    if (this.regen && this.alive && this.value < this.max && this.sinceHit > this.regenDelay) this.heal(this.regen * dt);
  }
}

// ---------------- weapon models ----------------
// Built with the barrel along +z and the grip at the origin. attachWeapon() puts them in a humanoid's hand.
const mat = (color, rough = 0.5, metal = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function box(g, w, h, d, x, y, z, m, rx = 0) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; b.castShadow = true; g.add(b); return b; }
function cyl(g, r, len, x, y, z, m, seg = 10) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); c.castShadow = true; g.add(c); return c; }

export function createGun(type = 'pistol') {
  const g = new THREE.Group(); g.name = 'gun-' + type;
  const steel = mat(0x2a2c30, 0.4, 0.8), dark = mat(0x161616, 0.6, 0.5), wood = mat(0x6b4426, 0.7, 0), poly = mat(0x23262a, 0.8, 0.1);
  let muzzle;
  if (type === 'pistol') {
    box(g, 0.03, 0.1, 0.045, 0, -0.04, -0.005, poly, 0.25);         // grip
    box(g, 0.032, 0.04, 0.17, 0, 0.03, 0.045, steel);                 // slide
    box(g, 0.028, 0.022, 0.11, 0, 0.0, 0.03, poly);                   // frame
    box(g, 0.006, 0.03, 0.035, 0, -0.012, 0.02, dark);                // trigger guard
    cyl(g, 0.007, 0.02, 0, 0.032, 0.135, dark);
    muzzle = new THREE.Vector3(0, 0.032, 0.15);
  } else if (type === 'rifle') {
    box(g, 0.03, 0.09, 0.04, 0, -0.04, 0, poly, 0.3);                 // pistol grip
    box(g, 0.045, 0.07, 0.3, 0, 0.03, 0.08, steel);                   // receiver
    box(g, 0.035, 0.11, 0.045, 0, -0.04, 0.1, dark, -0.15);           // magazine
    box(g, 0.05, 0.06, 0.24, 0, 0.025, 0.33, poly);                   // handguard
    cyl(g, 0.011, 0.2, 0, 0.035, 0.54, steel);                        // barrel
    box(g, 0.04, 0.08, 0.22, 0, 0.0, -0.17, poly);                    // stock
    box(g, 0.02, 0.035, 0.12, 0, 0.08, 0.08, dark);                   // sight rail / scope
    cyl(g, 0.018, 0.12, 0, 0.1, 0.08, dark);
    muzzle = new THREE.Vector3(0, 0.035, 0.65);
  } else { // shotgun
    box(g, 0.03, 0.09, 0.04, 0, -0.04, 0, wood, 0.35);
    box(g, 0.045, 0.06, 0.2, 0, 0.03, 0.06, steel);
    cyl(g, 0.016, 0.5, 0, 0.045, 0.4, steel);                         // barrel
    cyl(g, 0.013, 0.4, 0, 0.012, 0.35, dark);                         // tube magazine
    box(g, 0.055, 0.05, 0.16, 0, 0.012, 0.3, wood);                   // pump
    box(g, 0.042, 0.085, 0.25, 0, 0.0, -0.17, wood);                  // stock
    muzzle = new THREE.Vector3(0, 0.045, 0.65);
  }
  g.userData.muzzle = muzzle; g.userData.type = type;
  return g;
}

export function createMelee(type = 'bat') {
  const g = new THREE.Group(); g.name = 'melee-' + type;
  const wood = mat(0x8a5a32, 0.7, 0), grip = mat(0x1a1a1a, 0.9, 0), blade = mat(0xb8bcc2, 0.25, 0.9), rust = mat(0x6a3a1e, 0.8, 0.3);
  if (type === 'bat') {
    const pts = [[0.015, -0.08], [0.017, 0], [0.018, 0.25], [0.03, 0.5], [0.036, 0.75], [0.034, 0.8], [0, 0.81]].map(([r, y]) => new THREE.Vector2(r, y));
    const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), wood); b.rotation.x = Math.PI / 2; b.castShadow = true; g.add(b);
    cyl(g, 0.019, 0.14, 0, 0, 0.0, grip);
    for (let i = 0; i < 4; i++) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.05, 5), rust); n.position.set(Math.cos(i * 1.6) * 0.035, Math.sin(i * 1.6) * 0.035, 0.6 + i * 0.05); n.rotation.z = i * 1.6 + Math.PI / 2; g.add(n); } // nails
    g.userData.reach = 0.85;
  } else if (type === 'machete') {
    cyl(g, 0.016, 0.13, 0, 0, 0, grip);
    const shape = new THREE.Shape(); shape.moveTo(0, -0.02); shape.lineTo(0.5, -0.03); shape.quadraticCurveTo(0.56, 0.0, 0.5, 0.035); shape.lineTo(0, 0.025);
    const bl = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false }), blade);
    bl.rotation.y = -Math.PI / 2; bl.position.set(0.002, 0, 0.065); bl.castShadow = true; g.add(bl);
    g.userData.reach = 0.7;
  } else { // axe
    cyl(g, 0.017, 0.7, 0, 0, 0.3, wood);
    const head = box(g, 0.025, 0.05, 0.08, 0, 0.0, 0.6, rust);
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 16, 1, false, -0.7, 1.4), blade);
    edge.rotation.z = Math.PI / 2; edge.position.set(0, 0.05, 0.6); g.add(edge); head.castShadow = true;
    g.userData.reach = 0.85;
  }
  return g;
}

// Put a weapon from createGun/createMelee into a humanoid's hand (humanoid.js). side: 'R' or 'L'.
export function attachWeapon(humanoid, weapon, side = 'R') {
  if (humanoid.holdWeapon && /^gun-/.test(weapon.name)) return humanoid.holdWeapon(weapon); // people.js: held in both hands
  const hand = humanoid.hand ? humanoid.hand(side) : humanoid;
  weapon.rotation.set(Math.PI / 2, 0, 0); // barrel/blade (+z) along the hand (-y)
  weapon.position.set(0, -0.085, 0.02);   // in the palm
  hand.add(weapon);
  return weapon;
}

// ---------------- guns ----------------
export class Gun {
  static presets = {
    pistol:  { damage: 22, fireRate: 4,  magSize: 12, reserve: 60,  reloadTime: 1.2, spread: 0.008, pellets: 1, range: 60,  auto: false, recoil: 0.025, noise: 25 },
    rifle:   { damage: 18, fireRate: 10, magSize: 30, reserve: 120, reloadTime: 2.0, spread: 0.014, pellets: 1, range: 90,  auto: true,  recoil: 0.012, noise: 35 },
    shotgun: { damage: 12, fireRate: 1.2, magSize: 6, reserve: 30,  reloadTime: 2.4, spread: 0.07,  pellets: 8, range: 25,  auto: false, recoil: 0.07,  noise: 40 },
  };
  constructor({ model = null, camera, fx = null, ignore = null, damage = 20, fireRate = 5, magSize = 12, reserve = 60, reloadTime = 1.4, spread = 0.01, pellets = 1, range = 60, auto = false, recoil = 0.02, headshot = 2, noise = 30 } = {}) {
    Object.assign(this, { model, camera, fx, ignore, damage, fireRate, magSize, reserve, reloadTime, spread, pellets, range, auto, recoil, headshot, noise });
    this.mag = magSize; this.cool = 0; this.reloading = 0; this.trigger = false; this._held = false;
    this.ray = new THREE.Raycaster();
    this.onEmpty = null; this.onReloaded = null;
  }
  reload() { if (this.reloading || this.mag === this.magSize || this.reserve <= 0) return false; this.reloading = this.reloadTime; return true; }
  addAmmo(n) { this.reserve += n; }
  muzzleWorld(out = new THREE.Vector3()) {
    if (!this.model) return out.copy(this.camera.position);
    return this.model.localToWorld(out.copy(this.model.userData.muzzle || new THREE.Vector3()));
  }
  // enemyTargets: Object3Ds whose meshes carry userData.enemy (ai.js sets this). world: meshes that stop bullets.
  // Returns an array of shots fired this frame: { point, dir, enemy, damage, headshot, object }.
  update(dt, enemyTargets = [], world = []) {
    this.cool -= dt;
    const shots = [];
    if (this.reloading) {
      this.reloading -= dt;
      if (this.reloading <= 0) { const n = Math.min(this.magSize - this.mag, this.reserve); this.mag += n; this.reserve -= n; this.reloading = 0; this.onReloaded?.(); }
      return shots;
    }
    const pulled = this.trigger && (this.auto || !this._held);
    this._held = this.trigger;
    if (!pulled || this.cool > 0) return shots;
    if (this.mag <= 0) { this.onEmpty?.(); if (!this.reload()) this.cool = 0.3; return shots; }
    this.mag--; this.cool = 1 / this.fireRate;
    const muzzle = this.muzzleWorld();
    const targets = [...enemyTargets, ...world];
    for (let i = 0; i < this.pellets; i++) {
      // aim from the screen centre (crosshair), with random spread
      this.ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * 2 * this.spread * 3, (Math.random() - 0.5) * 2 * this.spread * 3), this.camera);
      this.ray.far = this.range;
      const hits = this.ray.intersectObjects(targets, true).filter(h => !this.isIgnored(h.object) && h.object.visible);
      const h = hits[0];
      const point = h ? h.point : this.ray.ray.at(this.range, new THREE.Vector3());
      const dir = point.clone().sub(muzzle).normalize();
      const enemy = h ? findEnemy(h.object) : null;
      let damage = this.damage, headshot = false;
      if (enemy) {
        const top = enemy.root.position.y + (enemy.model.height || 1.75);
        if (point.y > top - (enemy.model.height || 1.75) * 0.13) { damage *= this.headshot; headshot = true; }
      }
      shots.push({ point, dir, enemy, damage, headshot, object: h?.object || null, normal: h?.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null });
      this.fx?.tracer(muzzle, point);
      if (h) enemy ? this.fx?.blood(point, dir) : this.fx?.sparks(point);
      if (enemy) this.fx?.damageNumber(point, Math.round(damage), headshot);
    }
    this.fx?.muzzleFlash(muzzle, this.camera);
    return shots;
  }
  isIgnored(o) { for (let p = o; p; p = p.parent) if (p === this.ignore) return true; return false; }
}

function findEnemy(o) { for (let p = o; p; p = p.parent) if (p.userData?.enemy) return p.userData.enemy; return null; }

// All live enemy roots from an EnemyManager (ai.js), for Gun.update.
export function enemyTargets(manager) { return manager.list.filter(e => e.alive).map(e => e.root); }

// ---------------- melee ----------------
// Hits every enemy within `range` metres in a cone of `arc` radians in front of the attacker.
// Call it partway through the swing animation (e.g. hero.play('swing') then setTimeout(..., 200)).
export function meleeAttack(attacker, manager, { range = 1.9, arc = 1.6, damage = 35, knockback = 1, fx = null } = {}) {
  const p = attacker.position, yaw = attacker.rotation.y, hit = [];
  for (const e of manager.list) {
    if (!e.alive) continue;
    const dx = e.root.position.x - p.x, dz = e.root.position.z - p.z, d = Math.hypot(dx, dz);
    if (d > range) continue;
    let a = Math.atan2(dx, dz) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) > arc / 2) continue;
    const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1)).multiplyScalar(knockback);
    const at = e.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    manager.damage(e, damage, dir);
    fx?.blood(at, dir); fx?.damageNumber(at, damage, false);
    hit.push(e);
  }
  return hit;
}

// ---------------- effects ----------------
export class CombatFX {
  constructor(scene) {
    this.scene = scene;
    this.bloodPS = new ParticleSystem({ ...presets.blood, max: 600, size: [0.09, 0.05] }); scene.add(this.bloodPS.points);
    this.sparkPS = new ParticleSystem({ ...presets.sparks, max: 300 }); scene.add(this.sparkPS.points);
    this.dustPS = new ParticleSystem({ life: [0.4, 0.9], speed: [0.3, 0.9], spread: 0.6, size: [0.12, 0.35], colors: [0x8a8274, 0x5a554c], gravity: 0.3, additive: false, opacity: 0.5, max: 200 }); scene.add(this.dustPS.points);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 6, 2); scene.add(this.flashLight);
    const fm = new THREE.SpriteMaterial({ map: flashTexture(), color: 0xffd090, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flash = new THREE.Sprite(fm); this.flash.scale.setScalar(0.35); this.flash.visible = false; scene.add(this.flash);
    this.flashT = 0;
    this.tracers = []; this.numbers = [];
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  muzzleFlash(at) {
    this.flash.position.copy(at); this.flash.material.rotation = Math.random() * Math.PI; this.flash.scale.setScalar(0.25 + Math.random() * 0.2);
    this.flash.visible = true; this.flashLight.position.copy(at); this.flashLight.intensity = 6; this.flashT = 0.05;
  }
  tracer(from, to) {
    const g = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const l = new THREE.Line(g, this.tracerMat.clone()); this.scene.add(l); this.tracers.push({ l, t: 0.07 });
  }
  blood(at, dir = null) {
    if (dir) this.bloodPS.direction.copy(dir).multiplyScalar(-0.4).add(new THREE.Vector3(0, 0.6, 0)).normalize();
    this.bloodPS.burst(14, at);
  }
  sparks(at) { this.sparkPS.burst(8, at); this.dustPS.burst(4, at); }
  damageNumber(at, value, crit = false) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d'); g.font = `bold ${crit ? 44 : 34}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(String(value), 64, 32);
    g.fillStyle = crit ? '#ffd23a' : '#ffffff'; g.fillText(String(value), 64, 32);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    s.scale.set(0.6, 0.3, 1); s.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2, 0)); s.renderOrder = 999;
    this.scene.add(s); this.numbers.push({ s, t: 0.9 });
  }
  update(dt) {
    this.bloodPS.update(dt); this.sparkPS.update(dt); this.dustPS.update(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { this.flash.visible = false; this.flashLight.intensity = 0; } }
    for (const t of this.tracers) { t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.07) * 0.9; if (t.t <= 0) { this.scene.remove(t.l); t.l.geometry.dispose(); t.l.material.dispose(); } }
    this.tracers = this.tracers.filter(t => t.t > 0);
    for (const n of this.numbers) { n.t -= dt; n.s.position.y += dt * 0.8; n.s.material.opacity = Math.min(1, n.t * 2); if (n.t <= 0) { this.scene.remove(n.s); n.s.material.map.dispose(); n.s.material.dispose(); } }
    this.numbers = this.numbers.filter(n => n.t > 0);
  }
}

let _flashTex = null;
function flashTexture() {
  if (_flashTex) return _flashTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32); grad.addColorStop(0, 'rgba(255,255,230,1)'); grad.addColorStop(0.3, 'rgba(255,190,80,0.8)'); grad.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = grad; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 12 : 32; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.fill();
  return (_flashTex = new THREE.CanvasTexture(c));
}

// ---------------- HUD ----------------
// A plain-DOM overlay. Call the setters whenever values change; everything else animates itself.
export function createHUD(parent = document.body) {
  const root = document.createElement('div');
  root.id = 'combat-hud';
  root.innerHTML = `
  <style>
    #combat-hud { position: fixed; inset: 0; pointer-events: none; font-family: system-ui, sans-serif; color: #fff; z-index: 10; }
    #combat-hud .ch { position: absolute; left: 50%; top: 50%; width: 22px; height: 22px; transform: translate(-50%, -50%); }
    #combat-hud .ch i { position: absolute; background: rgba(255,255,255,.9); box-shadow: 0 0 2px #000; }
    #combat-hud .ch i:nth-child(1) { left: 10px; top: 0; width: 2px; height: 7px; } #combat-hud .ch i:nth-child(2) { left: 10px; bottom: 0; width: 2px; height: 7px; }
    #combat-hud .ch i:nth-child(3) { top: 10px; left: 0; height: 2px; width: 7px; } #combat-hud .ch i:nth-child(4) { top: 10px; right: 0; height: 2px; width: 7px; }
    #combat-hud .hm { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; transform: translate(-50%, -50%) rotate(45deg); opacity: 0; transition: opacity .15s; }
    #combat-hud .hm::before, #combat-hud .hm::after { content: ''; position: absolute; background: #fff; }
    #combat-hud .hm::before { left: 14px; top: 0; width: 2px; height: 30px; } #combat-hud .hm::after { top: 14px; left: 0; height: 2px; width: 30px; }
    #combat-hud .hm.kill::before, #combat-hud .hm.kill::after { background: #ff4a3a; }
    #combat-hud .hp { position: absolute; left: 24px; bottom: 24px; width: 260px; }
    #combat-hud .hp .bar { height: 12px; background: rgba(0,0,0,.5); border: 1px solid rgba(255,255,255,.3); border-radius: 3px; overflow: hidden; }
    #combat-hud .hp .fill { height: 100%; width: 100%; background: linear-gradient(#e0483a, #a01e14); transition: width .2s; }
    #combat-hud .hp .lbl, #combat-hud .ammo .lbl { font-size: 12px; letter-spacing: .1em; opacity: .8; margin-bottom: 4px; text-shadow: 0 1px 2px #000; }
    #combat-hud .ammo { position: absolute; right: 28px; bottom: 22px; text-align: right; text-shadow: 0 2px 4px #000; }
    #combat-hud .ammo .n { font-size: 40px; font-weight: 700; } #combat-hud .ammo .r { font-size: 20px; opacity: .7; }
    #combat-hud .dmg { position: absolute; inset: 0; box-shadow: inset 0 0 160px 40px rgba(170,0,0,.75); opacity: 0; transition: opacity .4s; }
    #combat-hud .msg { position: absolute; left: 0; right: 0; top: 30%; text-align: center; font-size: 44px; font-weight: 800; letter-spacing: .06em; text-shadow: 0 3px 8px #000; opacity: 0; transition: opacity .4s; }
    #combat-hud .sub { position: absolute; left: 0; right: 0; top: calc(30% + 60px); text-align: center; font-size: 18px; opacity: 0; text-shadow: 0 2px 4px #000; transition: opacity .4s; }
    #combat-hud .info { position: absolute; left: 24px; top: 20px; font-size: 18px; font-weight: 600; text-shadow: 0 2px 4px #000; }
  </style>
  <div class="dmg"></div><div class="ch"><i></i><i></i><i></i><i></i></div><div class="hm"></div>
  <div class="hp"><div class="lbl">HEALTH</div><div class="bar"><div class="fill"></div></div></div>
  <div class="ammo"><div class="lbl">AMMO</div><span class="n">0</span> <span class="r">/ 0</span></div>
  <div class="info"></div><div class="msg"></div><div class="sub"></div>`;
  parent.appendChild(root);
  const q = s => root.querySelector(s);
  let hmTimer, dmgTimer, msgTimer;
  return {
    root,
    setHealth(v, max = 100) { q('.hp .fill').style.width = Math.max(0, v / max * 100) + '%'; },
    setAmmo(mag, reserve, reloading = false) { q('.ammo .n').textContent = reloading ? '…' : mag; q('.ammo .r').textContent = '/ ' + reserve; q('.ammo .lbl').textContent = reloading ? 'RELOADING' : 'AMMO'; },
    setInfo(html) { q('.info').innerHTML = html; },               // top-left: wave, score, kills…
    hitMarker(kill = false) { const h = q('.hm'); h.classList.toggle('kill', kill); h.style.opacity = 1; clearTimeout(hmTimer); hmTimer = setTimeout(() => h.style.opacity = 0, 120); },
    flashDamage() { const d = q('.dmg'); d.style.transition = 'none'; d.style.opacity = 1; clearTimeout(dmgTimer); dmgTimer = setTimeout(() => { d.style.transition = 'opacity .6s'; d.style.opacity = 0; }, 60); },
    message(text, sub = '', seconds = 2.5) { // seconds = 0 keeps it on screen
      q('.msg').textContent = text; q('.sub').textContent = sub; q('.msg').style.opacity = 1; q('.sub').style.opacity = 1;
      clearTimeout(msgTimer); if (seconds) msgTimer = setTimeout(() => { q('.msg').style.opacity = 0; q('.sub').style.opacity = 0; }, seconds * 1000);
    },
    showCrosshair(on) { q('.ch').style.display = on ? '' : 'none'; },
  };
}
