// Ember3D · controller.js — keyboard input, a third-person character controller with correct
// frame-rate-independent movement and jumping, and a smooth follow camera with mouse orbit.
// Usage:
//   import { Input, CharacterController, FollowCamera } from './lib/ember3d/controller.js';
//   const input = new Input();
//   const player = new CharacterController(hero.root, { groundAt: (x, z) => terrain.heightAt(x, z), speed: 4, runSpeed: 8 });
//   const cam = new FollowCamera(camera, hero.root, renderer.domElement);
//   // every frame:
//   player.update(dt, input, cam.yaw);           // WASD relative to the camera, Shift run, Space jump
//   hero.setMotion(player.motion);               // 'idle' | 'walk' | 'run' (if the model is from humanoid.js)
//   cam.update(dt);
//   input.endFrame();
import * as THREE from 'three';

export class Input {
  constructor(target = window) {
    this.down = new Set(); this.pressed = new Set();
    if (target !== window && target !== document) target = window; // a canvas never gets key events
    target.addEventListener('keydown', e => { if (!this.down.has(e.code)) this.pressed.add(e.code); this.down.add(e.code); });
    target.addEventListener('keyup', e => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }
  isDown(code) { return this.down.has(code); }
  wasPressed(code) { return this.pressed.has(code); } // true only on the frame the key went down
  axis(neg, pos) { return (this.isDown(pos) ? 1 : 0) - (this.isDown(neg) ? 1 : 0); }
  endFrame() { this.pressed.clear(); }
}

// Push a point of the given radius out of every collider. Circles: { x, z, radius }.
// Boxes: { x, z, hw, hd, rot } = centre, half-width (local x), half-depth (local z), rotation about y.
// Shared by the player controller and the enemy AI so everything collides the same way.
export function resolveCollisions(p, radius, colliders) {
  for (const c of colliders) {
    if (c.level && p.y !== undefined && (p.y > c.y1 - .25 || p.y < c.y0 - 1.2)) continue; // walls of a house with floors: only on their own floor
    if (c.hw !== undefined) {
      const dx = p.x - c.x, dz = p.z - c.z, reach = c.hw + c.hd + radius;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue; // nowhere near: most of them
      const cs = Math.cos(c.rot || 0), sn = Math.sin(c.rot || 0);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; // into box space
      const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
      let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
      if (d >= radius) continue;
      let nx, nz;
      if (d > 1e-6) { nx = qx + ox / d * radius; nz = qz + oz / d * radius; }
      else { // centre inside the box: push out through the nearest face
        const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
        if (px < pz) { nx = Math.sign(lx || 1) * (c.hw + radius); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (c.hd + radius); }
      }
      p.x = c.x + nx * cs + nz * sn; p.z = c.z - nx * sn + nz * cs;
    } else {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.radius + radius;
      if (d < min && d > 1e-6) { p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min; }
    }
  }
}

export class CharacterController {
  constructor(object, { groundAt = () => 0, speed = 4, runSpeed = 8, jumpSpeed = 6.5, gravity = 22, turnSpeed = 12, radius = 0.35, colliders = [] } = {}) {
    Object.assign(this, { object, groundAt, speed, runSpeed, jumpSpeed, gravity, turnSpeed, radius, colliders });
    this.velocity = new THREE.Vector3();
    this.faceYaw = null; // number = always face this yaw (aiming/strafing)
    this.speedMul = 1;   // e.g. 0.5 while aiming
    this.onGround = true;
    this.motion = 'idle';
    object.position.y = groundAt(object.position.x, object.position.z);
  }

  // colliders: circles { x, z, radius } (trees, rocks) and boxes { x, z, hw, hd, rot } (walls, cars) - see resolveCollisions.
  update(dt, input, cameraYaw = 0) {
    dt = Math.min(dt, 0.05); // avoid tunnelling after a stall
    const fwd = input.axis('KeyS', 'KeyW') || input.axis('ArrowDown', 'ArrowUp');
    const side = input.axis('KeyA', 'KeyD') || input.axis('ArrowLeft', 'ArrowRight');
    const run = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const move = new THREE.Vector3(side, 0, -fwd);
    const moving = move.lengthSq() > 0;
    if (moving) move.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);
    // faceYaw (set it while aiming, e.g. cam.aimYaw): face that way and strafe; otherwise face the movement
    if (moving || this.faceYaw != null) {
      const target = this.faceYaw != null ? this.faceYaw : Math.atan2(move.x, move.z);
      let diff = target - this.object.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.object.rotation.y += diff * Math.min(1, this.turnSpeed * dt);
    }
    const sp = moving ? (run && this.speedMul >= 1 ? this.runSpeed : this.speed) * this.speedMul : 0;
    // horizontal velocity eases toward the target (set, not accumulated, so it never runs away)
    const k = Math.min(1, (this.onGround ? 14 : 3) * dt);
    this.velocity.x += (move.x * sp - this.velocity.x) * k;
    this.velocity.z += (move.z * sp - this.velocity.z) * k;
    if (this.onGround && (input.wasPressed('Space'))) { this.velocity.y = this.jumpSpeed; this.onGround = false; }
    this.velocity.y -= this.gravity * dt;
    const p = this.object.position;
    p.x += this.velocity.x * dt; p.z += this.velocity.z * dt; p.y += this.velocity.y * dt;
    resolveCollisions(p, this.radius, this.colliders);
    const ground = this.groundAt(p.x, p.z);
    if (p.y <= ground) { p.y = ground; this.velocity.y = 0; this.onGround = true; }
    else if (this.onGround && p.y - ground < 0.25 && this.velocity.y <= 0) { p.y = ground; this.velocity.y = 0; } // stick to slopes
    else this.onGround = false;
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.offT = this.onGround ? 0 : (this.offT || 0) + dt; this.object.userData.air = this.offT > .06; // people jump and land by this
    this.motion = hs > (this.speed + this.runSpeed) / 2 ? 'run' : hs > 0.4 ? 'walk' : 'idle';
  }
}

// Third-person camera. Click the game once, then moving the mouse looks around (Esc gives the mouse back), wheel zooms.
// Shooter setup: new FollowCamera(camera, hero.root, dom, { shoulder: 0.6, distance: 3.2 })
//   pointerLock: false only for a game played by pointing and clicking with a visible mouse: then dragging turns the camera.
//   shoulder: over-the-shoulder offset to the right (metres) so the crosshair isn't blocked by the player.
//   cam.aimYaw = the yaw a character should face to look where the camera looks (use as player.faceYaw).
//   cam.addRecoil(0.03) kicks the view up; it settles back on its own.
//   Walls: { colliders: () => player.colliders, ceiling: 3 } keeps the camera in front of walls and under a roof (houses, dungeons),
//   so the hero never disappears behind stone. Give it whenever there are buildings or corridors.
export class FollowCamera {
  constructor(camera, target, dom, { distance = 5, height = 1.6, minDistance = 2, maxDistance = 14, lookHeight = 1.3, dragButton = 0, groundAt = null, pointerLock = true, shoulder = 0, sensitivity = 0.0025, colliders = null, ceiling = null } = {}) {
    Object.assign(this, { camera, target, distance, height, minDistance, maxDistance, lookHeight, groundAt, shoulder, sensitivity, colliders, ceiling });
    this.yaw = 0; this.pitch = 0.25; this.recoil = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.first = true;
    this.locked = false;
    let drag = false, lx = 0, ly = 0;
    {
      // requestPointerLock can reject (unfocused or hidden window): ignore that, drag-to-orbit still works
      if (pointerLock) dom.addEventListener('click', () => { if (this.locked) return; try { dom.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not allowed here */ } });
      document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; if (this.locked) drag = false; }); // also when the menu's Play button took the mouse
      window.addEventListener('mousemove', e => {
        if (!this.locked) return;
        this.yaw -= e.movementX * this.sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * this.sensitivity, -0.5, 1.2);
      });
    }
    // drag to orbit works in both modes (handy when the pointer is not locked, e.g. automated play-tests)
    dom.addEventListener('pointerdown', e => { if (e.button === dragButton && !this.locked) { drag = true; lx = e.clientX; ly = e.clientY; } });
    window.addEventListener('pointerup', () => { drag = false; });
    window.addEventListener('pointermove', e => {
      if (!drag) return;
      this.yaw -= (e.clientX - lx) * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - ly) * 0.004, -0.5, 1.2);
      lx = e.clientX; ly = e.clientY;
    });
    dom.addEventListener('wheel', e => { this.distance = THREE.MathUtils.clamp(this.distance * (1 + Math.sign(e.deltaY) * 0.1), this.minDistance, this.maxDistance); }, { passive: true });
    dom.addEventListener('contextmenu', e => e.preventDefault());
  }
  get aimYaw() { return this.yaw + Math.PI; }
  addRecoil(a) { this.recoil += a; }
  update(dt) {
    this.recoil *= Math.exp(-12 * dt);
    const pitch = this.pitch - this.recoil;
    const t = this.target.position;
    const rx = Math.cos(this.yaw) * this.shoulder, rz = -Math.sin(this.yaw) * this.shoulder; // camera-right
    let want, lookAt;
    if (this.shoulder) {
      // shooter: orbit a pivot at head height beside the shoulder, so the screen centre (crosshair) is exactly where the camera points
      const pivot = new THREE.Vector3(t.x + rx, t.y + this.lookHeight, t.z + rz);
      want = pivot.clone().add(new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)).multiplyScalar(this.distance));
      lookAt = pivot;
    } else {
      want = new THREE.Vector3(
        t.x + Math.sin(this.yaw) * Math.cos(pitch) * this.distance,
        t.y + this.height * 0.5 + Math.sin(pitch) * this.distance,
        t.z + Math.cos(this.yaw) * Math.cos(pitch) * this.distance);
      lookAt = new THREE.Vector3(t.x, t.y + this.lookHeight, t.z);
    }
    if (this.groundAt) want.y = Math.max(want.y, this.groundAt(want.x, want.z) + 0.5);
    const blocked = this.keepClear(new THREE.Vector3(t.x, t.y + this.lookHeight, t.z), want);
    const k = this.first || blocked ? 1 : 1 - Math.exp(-(this.shoulder ? 25 : 10) * dt);
    this.pos.lerp(want, k); this.look.lerp(lookAt, k); this.first = false;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }
  // pulls `want` in toward `from` (the hero's head) when a wall, a box or the ceiling is in between; true if it did
  keepClear(from, want) {
    const cols = typeof this.colliders === 'function' ? this.colliders() : this.colliders;
    const ceil = this.ceiling;
    if (!cols?.length && ceil == null) return false;
    const pad = 0.25, d = from.distanceTo(want), steps = Math.max(2, Math.ceil(d / 0.15));
    const inside = (x, y, z) => {
      const top = typeof ceil === 'function' ? ceil(x, z) : ceil;
      if (top != null && y > top - pad) return true;
      for (const c of cols || []) {
        if (c.y1 !== undefined && (y < (c.y0 || 0) - pad || y > c.y1 + pad)) continue;
        const dx = x - c.x, dz = z - c.z;
        if (c.hw !== undefined) { const cs = Math.cos(c.rot || 0), sn = Math.sin(c.rot || 0); if (Math.abs(dx * cs - dz * sn) < c.hw + pad && Math.abs(dx * sn + dz * cs) < c.hd + pad) return true; }
        else if (dx * dx + dz * dz < (c.radius + pad) ** 2) return true;
      }
      return false;
    };
    const near = Math.min(1, 0.9 / Math.max(d, 0.01));   // never closer than 0.9 m: nearer than that the camera is inside the hero
    for (let i = 1; i <= steps; i++) {
      const t = i / steps; if (t < near) continue;
      const x = from.x + (want.x - from.x) * t, y = from.y + (want.y - from.y) * t, z = from.z + (want.z - from.z) * t;
      if (inside(x, y, z)) { const back = Math.max(near, (i - 1) / steps); want.set(from.x + (want.x - from.x) * back, from.y + (want.y - from.y) * back, from.z + (want.z - from.z) * back); return true; }
    }
    return false;
  }
}
