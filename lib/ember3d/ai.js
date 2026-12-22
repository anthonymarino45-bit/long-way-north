// Ember3D · ai.js — enemy brains for action games: wander, notice the player (sight + hearing),
// chase, attack in range, take hits, die. Enemies steer around colliders and keep apart from each other.
// Works with any object; if you pass a humanoid/zombie from humanoid.js it also drives its animation.
// Usage:
//   import { EnemyManager } from './lib/ember3d/ai.js';
//   import { createZombie } from './lib/ember3d/humanoid.js';
//   const enemies = new EnemyManager(scene, { groundAt: (x, z) => terrain.heightAt(x, z), colliders });
//   enemies.spawn(createZombie({ seed: i }), { x: 10, z: 5, health: 60, speed: 1.4, damage: 12 });
//   enemies.onAttack = (enemy, dmg) => playerHealth.damage(dmg);   // called when an attack lands
//   enemies.onDeath = enemy => score++;
//   // every frame:
//   enemies.update(dt, player.object.position, { noise: shotFiredThisFrame ? 25 : 0 });
//   // when you hit one (combat.js does this for you):
//   enemies.damage(enemy, 25, hitDirection);
import * as THREE from 'three';
import { resolveCollisions } from './controller.js';

const _v = new THREE.Vector3();

export class EnemyManager {
  constructor(scene, { groundAt = () => 0, colliders = [], sightRange = 18, fov = 2.2, attackRange = 1.3, separation = 0.9, despawnAfter = 8 } = {}) {
    Object.assign(this, { scene, groundAt, colliders, sightRange, fov, attackRange, separation, despawnAfter });
    this.list = [];
    this.onAttack = null; // (enemy, damage) => {}
    this.onDeath = null;  // (enemy) => {}
    this.onHit = null;    // (enemy, amount) => {}
  }

  // model: a humanoid/zombie from humanoid.js, or any { root } / Object3D.
  spawn(model, { x = 0, z = 0, health = 60, speed = 1.3, runSpeed = null, damage = 10, attackCooldown = 1.2, radius = 0.35, wanderRadius = 8, attackRange = 0 } = {}) {
    const root = model.root || model;
    if (model.isAnimal) model.groundAt ||= this.groundAt; // four legs follow the slope
    root.position.set(x, this.groundAt(x, z), z);
    root.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(root);
    const e = {
      model, root, health, maxHealth: health, speed, runSpeed: runSpeed ?? speed * 1.6, damage, attackCooldown, radius, attackRange,
      state: 'wander', home: new THREE.Vector2(x, z), wanderRadius, target: null, cooldown: 0, alertTime: 0,
      stagger: 0, deadTime: 0, stuck: 0, lastPos: new THREE.Vector2(x, z), side: Math.random() < 0.5 ? -1 : 1,
      velocity: new THREE.Vector3(), alive: true,
    };
    root.userData.enemy = e;            // so raycasts can find the enemy from any child mesh
    root.traverse(o => { o.userData.enemy = e; });
    this.list.push(e);
    return e;
  }

  get alive() { return this.list.filter(e => e.alive); }

  // Deal damage. dir (optional THREE.Vector3) pushes the enemy back a little.
  damage(e, amount, dir = null) {
    if (!e.alive) return false;
    e.health -= amount;
    e.state = 'chase'; e.alertTime = 10;
    if (dir) { e.velocity.x += dir.x * 2.5; e.velocity.z += dir.z * 2.5; }
    this.onHit?.(e, amount);
    if (e.health <= 0) {
      e.alive = false; e.state = 'dead'; e.deadTime = 0;
      if (e.model.play) e.model.play('die'); else e.root.rotation.x = -Math.PI / 2;
      this.onDeath?.(e);
      return true;
    }
    e.stagger = 0.35;
    e.model.play?.('hit');
    return false;
  }

  // playerPos: THREE.Vector3. opts.noise: radius in metres that a sound (gunshot) alerts enemies within.
  update(dt, playerPos, { noise = 0, playerAlive = true } = {}) {
    dt = Math.min(dt, 0.1);
    for (const e of this.list) {
      const p = e.root.position;
      if (!e.alive) {
        e.model.update?.(dt);
        e.deadTime += dt;
        if (this.despawnAfter && e.deadTime > this.despawnAfter) { // sink into the ground, then remove
          p.y -= dt * 0.4;
          if (e.deadTime > this.despawnAfter + 3) { this.scene.remove(e.root); e.removed = true; }
        }
        continue;
      }
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z, dist = Math.hypot(dx, dz);
      // perception: in sight cone and range, very close, or heard a noise
      const facing = e.root.rotation.y, angTo = Math.atan2(dx, dz);
      const inCone = Math.abs(wrap(angTo - facing)) < this.fov / 2;
      if (playerAlive && ((dist < this.sightRange && inCone) || dist < 4 || (noise && dist < noise))) { e.state = e.state === 'attack' ? 'attack' : 'chase'; e.alertTime = 6; }
      if (e.alertTime > 0) e.alertTime -= dt; else if (e.state === 'chase') e.state = 'wander';
      if (!playerAlive && e.state !== 'wander') { e.state = 'wander'; e.target = null; }

      let want = null, speed = 0;
      e.cooldown -= dt;
      if (e.stagger > 0) { e.stagger -= dt; }
      else if (e.state === 'chase' || e.state === 'attack') {
        if (dist < (e.attackRange || this.attackRange)) {
          e.state = 'attack';
          if (e.cooldown <= 0 && !e.model.busy) {
            e.cooldown = e.attackCooldown;
            const landed = () => { if (e.alive && e.root.position.distanceTo(playerPos) < (e.attackRange || this.attackRange) + 0.4) this.onAttack?.(e, e.damage); };
            if (e.model.play) { e.model.play('attack'); setTimeout(landed, 350); } else landed();
          }
        } else {
          e.state = 'chase';
          want = _v.set(dx, 0, dz).normalize().clone();
          speed = dist > 8 ? e.runSpeed : e.speed;
        }
      } else { // wander between random points near home
        if (!e.target || Math.hypot(e.target.x - p.x, e.target.y - p.z) < 0.6 || Math.random() < dt * 0.05) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * e.wanderRadius;
          e.target = new THREE.Vector2(e.home.x + Math.cos(a) * r, e.home.y + Math.sin(a) * r);
          e.pause = Math.random() * 3;
        }
        if (e.pause > 0) e.pause -= dt;
        else { want = new THREE.Vector3(e.target.x - p.x, 0, e.target.y - p.z).normalize(); speed = e.speed * 0.5; }
      }

      // steering: separation from other enemies + feelers that slide around obstacles
      const steer = new THREE.Vector3();
      if (want) steer.copy(want);
      for (const o of this.list) {
        if (o === e || !o.alive) continue;
        const ox = p.x - o.root.position.x, oz = p.z - o.root.position.z, d = Math.hypot(ox, oz);
        if (d < this.separation && d > 1e-4) { steer.x += ox / d * (this.separation - d) * 2; steer.z += oz / d * (this.separation - d) * 2; }
      }
      if (want && this.blocked(p, want, e.radius + 0.6)) { // turn along the obstacle, keeping the same side
        const side = new THREE.Vector3(-want.z * e.side, 0, want.x * e.side);
        if (this.blocked(p, side, e.radius + 0.6)) { e.side *= -1; side.negate(); }
        steer.add(side.multiplyScalar(1.4));
      }
      if (steer.lengthSq() > 1e-6) steer.normalize();
      const k = Math.min(1, dt * 6);
      e.velocity.x += (steer.x * speed - e.velocity.x) * k;
      e.velocity.z += (steer.z * speed - e.velocity.z) * k;
      p.x += e.velocity.x * dt; p.z += e.velocity.z * dt;
      resolveCollisions(p, e.radius, this.colliders);
      p.y = this.groundAt(p.x, p.z);
      // face movement (or the player when attacking)
      const faceTo = e.state === 'attack' ? angTo : (Math.hypot(e.velocity.x, e.velocity.z) > 0.15 ? Math.atan2(e.velocity.x, e.velocity.z) : null);
      if (faceTo !== null) e.root.rotation.y += wrap(faceTo - e.root.rotation.y) * Math.min(1, dt * 5);
      // stuck detection: pick the other side if we haven't moved in a while
      e.stuck += dt;
      if (e.stuck > 1) { if (e.lastPos.distanceTo(new THREE.Vector2(p.x, p.z)) < 0.3 && want) e.side *= -1; e.lastPos.set(p.x, p.z); e.stuck = 0; }
      // animation
      if (e.model.setMotion) {
        const hs = Math.hypot(e.velocity.x, e.velocity.z);
        const zombie = e.model.isZombie;
        e.model.setMotion(hs < 0.2 ? 'idle' : zombie ? (hs > e.speed * 1.3 ? 'walk' : 'shamble') : hs > e.speed * 1.3 ? 'run' : 'walk');
      }
      e.model.update?.(dt);
    }
    this.list = this.list.filter(e => !e.removed);
  }

  // true if a circle moving from p in direction dir would hit a collider within `ahead` metres
  blocked(p, dir, ahead) {
    const probe = { x: p.x + dir.x * ahead, z: p.z + dir.z * ahead };
    const before = { ...probe };
    resolveCollisions(probe, 0.3, this.colliders);
    return Math.abs(probe.x - before.x) + Math.abs(probe.z - before.z) > 1e-4;
  }
}

// Wave spawner helper: spawns `count` enemies from `make()` at random points in a ring around the player,
// at least minDist away and not inside colliders.
export function spawnRing(manager, make, playerPos, { count = 5, minDist = 18, maxDist = 30, ...stats } = {}) {
  const out = [];
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < 20; tries++) {
      const a = Math.random() * Math.PI * 2, r = minDist + Math.random() * (maxDist - minDist);
      const pt = { x: playerPos.x + Math.cos(a) * r, z: playerPos.z + Math.sin(a) * r }, before = { ...pt };
      resolveCollisions(pt, 0.5, manager.colliders);
      if (pt.x !== before.x || pt.z !== before.z) continue;
      out.push(manager.spawn(make(i), { ...pt, ...stats }));
      break;
    }
  }
  return out;
}

function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
