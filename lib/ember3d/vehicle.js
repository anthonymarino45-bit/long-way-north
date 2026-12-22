// Ember3D vehicle: drivable cars built from code, arcade driving physics, and getting in / out.
//
//   import { createVehicle, VehicleController, createDriving } from './lib/ember3d/vehicle.js';
//   const car = createVehicle({ type: 'sedan', color: 0x7a2a22 });      // 'sedan' | 'pickup' | 'jeep'
//   car.root.position.set(5, 0, 3); scene.add(car.root);
//   const drive = new VehicleController(car, { colliders, groundAt });   // W/S throttle+brake/reverse, A/D steer, Space handbrake (drift)
//   const driving = createDriving({ car, drive, hero, player, cam, input, scene });   // E near the car: get in / out
//   // every frame:  driving.update(dt)   (it runs the car OR leaves the player alone; it also switches the camera)
//   //   driving.inCar             true while driving
//   //   drive.speed               m/s (negative = reverse)
//   //   drive.runOver(enemies)    damages EnemyManager enemies the car hits (call each frame while driving)
//   //   drive.onCrash = impact => {}      impact speed in m/s when hitting a wall
//   //   car.collider()            a box collider { x, z, hw, hd, rot } so players/enemies bump into a parked car
// The car faces +Z. Its wheels touch y = 0 of car.root.
import * as THREE from 'three';
import { resolveCollisions } from './controller.js';

const TYPES = {
  sedan: { length: 4.4, width: 1.8, height: 1.42, wheelR: 0.33, wheelbase: 2.65, clearance: 0.16,
    // side profile (z, y) of the lower body and the glass cabin, front at +z
    body: [[-2.2, 0.35], [-2.2, 0.8], [-1.55, 0.9], [-1.1, 0.92], [1.0, 0.92], [1.45, 0.86], [2.2, 0.75], [2.2, 0.35]],
    cabin: [[-1.45, 0.88], [-1.05, 1.38], [0.45, 1.4], [1.15, 0.9]] },
  pickup: { length: 5.0, width: 1.95, height: 1.75, wheelR: 0.4, wheelbase: 3.1, clearance: 0.28,
    body: [[-2.5, 0.45], [-2.5, 1.08], [2.0, 1.12], [2.5, 1.02], [2.5, 0.45]],
    cabin: [[-0.55, 1.08], [-0.45, 1.72], [0.75, 1.74], [1.3, 1.1]], bed: true },
  jeep: { length: 3.9, width: 1.85, height: 1.8, wheelR: 0.42, wheelbase: 2.4, clearance: 0.3,
    body: [[-1.95, 0.48], [-1.95, 1.15], [1.2, 1.15], [1.95, 1.05], [1.95, 0.48]],
    cabin: [[-1.6, 1.12], [-1.6, 1.78], [0.65, 1.8], [0.9, 1.12]], spare: true },
};

function profileGeo(points, width, bevel = 0.06) {
  const s = new THREE.Shape(); s.moveTo(points[0][0], points[0][1]);
  for (const [z, y] of points.slice(1)) s.lineTo(z, y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, steps: 1 });
  // shape is in XY (x = car z), extruded along +Z (car x). Rotate so shape-x becomes car z and the extrusion runs across the car.
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

export function createVehicle({ type = 'sedan', color = 0x7a2a22, seed = 1, wrecked = false } = {}) {
  const T = TYPES[type]; if (!T) throw new Error(`createVehicle: unknown type "${type}" (sedan, pickup, jeep)`);
  const M = {
    paint: new THREE.MeshPhysicalMaterial({ color, roughness: wrecked ? 0.8 : 0.35, metalness: 0.4, clearcoat: wrecked ? 0 : 0.8, clearcoatRoughness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1c2630, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.2, metalness: 1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9a9ea4, roughness: 0.35, metalness: 0.8 }),
    head: new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff2d0, emissiveIntensity: 0.6 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a0a0a, emissive: 0xff1a10, emissiveIntensity: 0.4 }),
  };
  const root = new THREE.Group(); root.name = 'vehicle-' + type;
  const body = new THREE.Group(); root.add(body); // body rolls / pitches on its suspension
  const add = (geo, mat, parent = body, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const W = T.width, L = T.length, halfL = L / 2;
  add(profileGeo(T.body, W), M.paint);
  add(profileGeo(T.cabin, W * 0.86, 0.05), M.glass);
  // roof panel + pillars over the glass so the cabin reads as a car, not a glass box
  const cab = T.cabin, roofZ0 = cab[1][0], roofZ1 = cab[2][0], roofY = Math.max(cab[1][1], cab[2][1]);
  add(new THREE.BoxGeometry(W * 0.84, 0.05, roofZ1 - roofZ0 + 0.1), M.paint, body, 0, roofY + 0.02, (roofZ0 + roofZ1) / 2);
  for (const sx of [-1, 1]) {
    for (const [za, ya, zb, yb] of [[cab[0][0], cab[0][1], cab[1][0], cab[1][1]], [cab[2][0], cab[2][1], cab[3][0], cab[3][1]]]) {
      const len = Math.hypot(zb - za, yb - ya), pillar = add(new THREE.BoxGeometry(0.06, len, 0.08), M.paint, body, sx * W * 0.43, (ya + yb) / 2, (za + zb) / 2);
      pillar.rotation.x = Math.atan2(zb - za, yb - ya);
    }
    // B-pillar and door seam
    add(new THREE.BoxGeometry(0.06, roofY - cab[0][1], 0.07), M.paint, body, sx * W * 0.43, (roofY + cab[0][1]) / 2, (roofZ0 + roofZ1) / 2 - 0.05);
    add(new THREE.BoxGeometry(0.01, 0.5, 0.02), M.trim, body, sx * (W / 2 + 0.005), 0.62, (roofZ0 + roofZ1) / 2 - 0.05);
    add(new THREE.BoxGeometry(0.12, 0.06, 0.16), M.trim, body, sx * (W / 2 + 0.05), cab[0][1] + 0.06, cab[3][0] - 0.15); // mirror
    add(new THREE.BoxGeometry(0.04, 0.03, 0.16), M.chrome, body, sx * (W / 2 + 0.01), 0.75, (roofZ0 + roofZ1) / 2 - 0.4);  // handle
    // lights
    add(new THREE.BoxGeometry(0.34, 0.12, 0.05), M.head, body, sx * W * 0.32, T.body[T.body.length - 2][1] - 0.12, halfL + 0.075);
    add(new THREE.BoxGeometry(0.3, 0.12, 0.05), M.tail, body, sx * W * 0.34, T.body[1][1] - 0.12, -halfL - 0.075);
  }
  add(new THREE.BoxGeometry(W * 0.45, 0.16, 0.04), M.trim, body, 0, T.body[T.body.length - 2][1] - 0.16, halfL + 0.075); // grille (outside the rounded body edge)
  add(new THREE.BoxGeometry(W + 0.04, 0.16, 0.14), wrecked ? M.trim : M.chrome, body, 0, 0.42, halfL + 0.1);           // bumpers
  add(new THREE.BoxGeometry(W + 0.04, 0.16, 0.14), wrecked ? M.trim : M.chrome, body, 0, 0.42, -halfL - 0.1);
  add(new THREE.BoxGeometry(0.4, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0xe8e4d8 }), body, 0, 0.6, -halfL - 0.075); // plate
  add(new THREE.BoxGeometry(W - 0.1, 0.12, L - 0.4), M.trim, body, 0, T.clearance + 0.12, 0); // underbody
  if (T.bed) { // pickup bed: hollow box behind the cab
    const z0 = -halfL + 0.05, z1 = cab[0][0] - 0.05, bl = z1 - z0;
    add(new THREE.BoxGeometry(W - 0.2, 0.05, bl), M.trim, body, 0, 1.1, (z0 + z1) / 2);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.4, bl), M.paint, body, sx * (W / 2 - 0.05), 1.3, (z0 + z1) / 2);
  }
  if (T.spare) { const sp = add(new THREE.CylinderGeometry(T.wheelR, T.wheelR, 0.25, 20), M.tire, body, 0, 1.05, -halfL - 0.15); sp.rotation.x = Math.PI / 2; }
  // wheels: steer group -> spin group -> tire + rim
  const wheels = [];
  const zF = T.wheelbase / 2, zR = -T.wheelbase / 2;
  for (const [x, z, front] of [[W / 2 - 0.12, zF, true], [-(W / 2 - 0.12), zF, true], [W / 2 - 0.12, zR, false], [-(W / 2 - 0.12), zR, false]]) {
    const steer = new THREE.Group(); steer.position.set(x, T.wheelR, z); root.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    const tire = add(new THREE.CylinderGeometry(T.wheelR, T.wheelR, 0.24, 24), M.tire, spin); tire.rotation.z = Math.PI / 2;
    const rim = add(new THREE.CylinderGeometry(T.wheelR * 0.62, T.wheelR * 0.62, 0.25, 16), M.rim, spin); rim.rotation.z = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const sp = add(new THREE.BoxGeometry(0.26, 0.04, T.wheelR * 1.1), M.rim, spin); sp.rotation.x = i / 5 * Math.PI; sp.position.x = Math.sign(x) * 0.02; }
    wheels.push({ steer, spin, front, x, z });
    // dark wheel arch
    const arch = add(new THREE.CylinderGeometry(T.wheelR + 0.08, T.wheelR + 0.08, 0.3, 20, 1, true, 0, Math.PI), M.trim, body, x, T.wheelR, z);
    arch.rotation.set(0, 0, Math.PI / 2); // axis across the car, open half facing down
  }
  if (wrecked) { body.rotation.z = 0.04; body.position.y = -0.08; M.glass.opacity = 0.35; }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const seat = new THREE.Object3D(); seat.position.set(0.38, 0.55, (roofZ0 + roofZ1) / 2 - 0.2); root.add(seat);
  const car = {
    root, body, wheels, seat, materials: M, type, length: L, width: W, wheelbase: T.wheelbase, wheelRadius: T.wheelR, height: T.height,
    // world point beside the driver's door, where the player gets out
    exitPoint() { return root.localToWorld(new THREE.Vector3(W / 2 + 0.8, 0, seat.position.z)); },
    // box collider for this car where it stands now (add it to colliders while it is parked)
    collider() { return { x: root.position.x, z: root.position.z, hw: W / 2, hd: L / 2, rot: root.rotation.y }; },
    setLights(on) { M.head.emissiveIntensity = on ? 2.5 : 0.6; M.tail.emissiveIntensity = on ? 1.2 : 0.4; },
  };
  return car;
}

// Arcade car physics. input: an Input from controller.js (or anything with isDown(code)).
export class VehicleController {
  constructor(car, { colliders = [], groundAt = () => 0, maxSpeed = 24, reverseSpeed = 7, accel = 9, brake = 22, steerMax = 0.6, grip = 7, driftGrip = 1.2 } = {}) {
    Object.assign(this, { car, colliders, groundAt, maxSpeed, reverseSpeed, accel, brake, steerMax, grip, driftGrip });
    this.speed = 0; this.lateral = 0; this.steer = 0; this.throttle = 0;
    this.onCrash = null;
    this._fwd = new THREE.Vector3(); this._right = new THREE.Vector3();
  }

  update(dt, input) {
    dt = Math.min(dt, 0.05);
    const car = this.car, root = car.root;
    const up = input ? input.isDown('KeyW') || input.isDown('ArrowUp') : false;
    const down = input ? input.isDown('KeyS') || input.isDown('ArrowDown') : false;
    const left = input ? input.isDown('KeyA') || input.isDown('ArrowLeft') : false;
    const right = input ? input.isDown('KeyD') || input.isDown('ArrowRight') : false;
    const hand = input ? input.isDown('Space') : false;
    // throttle / brake / reverse
    let a = 0;
    if (up) a = this.speed < -0.3 ? this.brake : this.accel * (1 - Math.max(0, this.speed) / this.maxSpeed * 0.7);
    else if (down) a = this.speed > 0.3 ? -this.brake : -this.accel * 0.6;
    this.throttle = a;
    this.speed += a * dt;
    if (!up && !down) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (1.5 + Math.abs(this.speed) * 0.25) * dt); // rolling resistance + drag
    if (hand) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 6 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -this.reverseSpeed, this.maxSpeed);
    // steering: less lock at speed
    const want = ((left ? 1 : 0) - (right ? 1 : 0)) * this.steerMax * (1 - Math.min(0.65, Math.abs(this.speed) / this.maxSpeed * 0.75));
    this.steer += (want - this.steer) * Math.min(1, dt * 6);
    const yawRate = this.speed / car.wheelbase * Math.tan(this.steer);
    root.rotation.y += yawRate * dt;
    // sideways slip: cornering pushes the car outward; grip pulls it back (much less with the handbrake = drift)
    this.lateral += -yawRate * this.speed * 0.08 * dt * (hand ? 3 : 1);
    this.lateral -= this.lateral * Math.min(1, (hand ? this.driftGrip : this.grip) * dt);
    const fwd = this._fwd.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
    const rgt = this._right.set(fwd.z, 0, -fwd.x);
    const p = root.position;
    const before = p.clone();
    p.addScaledVector(fwd, this.speed * dt).addScaledVector(rgt, this.lateral * dt);
    // collisions: two circles along the car (front and rear)
    const r = car.width / 2, off = car.length / 2 - r;
    let pushed = 0;
    for (const s of [off, -off]) {
      const c = { x: p.x + fwd.x * s, z: p.z + fwd.z * s }, c0 = { ...c };
      resolveCollisions(c, r, this.colliders);
      const dx = c.x - c0.x, dz = c.z - c0.z;
      if (dx || dz) { p.x += dx; p.z += dz; pushed = Math.max(pushed, Math.hypot(dx, dz)); }
    }
    if (pushed > 0.001) {
      const impact = Math.abs(this.speed);
      if (impact > 3) this.onCrash?.(impact);
      this.speed *= impact > 3 ? -0.25 : 0.5; this.lateral *= 0.5;
    }
    // follow the ground: height and tilt from the wheel contact points
    const h = car.wheels.map(w => { const wp = root.localToWorld(new THREE.Vector3(w.x, 0, w.z)); return this.groundAt(wp.x, wp.z); });
    p.y = (h[0] + h[1] + h[2] + h[3]) / 4;
    const pitch = Math.atan2(((h[2] + h[3]) - (h[0] + h[1])) / 2, car.wheelbase);
    const roll = Math.atan2(((h[1] + h[3]) - (h[0] + h[2])) / 2, car.width);
    root.rotation.x += (pitch - root.rotation.x) * Math.min(1, dt * 10);
    root.rotation.z += (roll - root.rotation.z) * Math.min(1, dt * 10);
    // body motion on the suspension: squat/dive with acceleration, lean out of corners
    car.body.rotation.x += ((-a * 0.004) - car.body.rotation.x) * Math.min(1, dt * 5);
    car.body.rotation.z += ((yawRate * this.speed * 0.006 + this.lateral * 0.02) - car.body.rotation.z) * Math.min(1, dt * 5);
    // wheels
    for (const w of car.wheels) {
      w.spin.rotation.x += this.speed * dt / car.wheelRadius;
      if (w.front) w.steer.rotation.y = this.steer;
    }
    this.moved = p.distanceTo(before);
  }

  // Damage EnemyManager enemies the car drives into. Returns the number hit this frame.
  runOver(enemies, { damagePerSpeed = 12, minSpeed = 3 } = {}) {
    const v = Math.abs(this.speed);
    if (v < minSpeed) return 0;
    const root = this.car.root, inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const hl = this.car.length / 2 + 0.3, hw = this.car.width / 2 + 0.3;
    let n = 0;
    for (const e of enemies.list) {
      if (!e.alive) continue;
      const lp = e.root.position.clone().applyMatrix4(inv);
      if (Math.abs(lp.x) < hw && Math.abs(lp.z) < hl) {
        const dir = new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)).multiplyScalar(Math.sign(this.speed));
        enemies.damage(e, v * damagePerSpeed, dir); n++;
        this.speed *= 0.85;
      }
    }
    return n;
  }
}

// Getting in and out. While in the car the hero is hidden, the camera follows the car from further back,
// and the car drives; outside, nothing here moves the player (keep calling player.update yourself when !inCar).
export function createDriving({ car, drive, hero, player, cam, input, key = 'KeyE', range = 2.6, onEnter = null, onExit = null } = {}) {
  const state = { inCar: false, saved: null };
  const near = () => hero.root.position.distanceTo(car.root.position) < range + car.length / 2 - 1;
  const api = {
    get inCar() { return state.inCar; },
    get canEnter() { return !state.inCar && near(); },
    enter() {
      if (state.inCar) return;
      state.inCar = true; hero.root.visible = false;
      if (cam) { state.saved = { target: cam.target, distance: cam.distance, shoulder: cam.shoulder, lookHeight: cam.lookHeight }; cam.target = car.root; cam.distance = Math.max(6.5, car.length * 1.5); cam.shoulder = 0; cam.lookHeight = 1.2; cam.yaw = car.root.rotation.y + Math.PI; }
      car.setLights(true); onEnter?.();
    },
    exit() {
      if (!state.inCar) return;
      state.inCar = false;
      const p = car.exitPoint(); hero.root.position.copy(p); hero.root.rotation.y = car.root.rotation.y;
      if (player) { player.velocity?.set(0, 0, 0); if (player.groundAt) hero.root.position.y = player.groundAt(p.x, p.z); }
      hero.root.visible = true; drive.speed = 0; drive.lateral = 0;
      if (cam && state.saved) Object.assign(cam, state.saved);
      car.setLights(false); onExit?.();
    },
    update(dt) {
      if (input?.wasPressed(key)) { if (state.inCar) { if (Math.abs(drive.speed) < 2) api.exit(); } else if (near()) api.enter(); }
      if (state.inCar) {
        drive.update(dt, input); hero.root.position.copy(car.seat.getWorldPosition(new THREE.Vector3()));
        // swing the camera in behind the car (FollowCamera sits at target + (sin yaw, cos yaw) * distance)
        if (cam && !cam.locked && Math.abs(drive.speed) > 1) {
          const behind = car.root.rotation.y + (drive.speed < 0 ? 0 : Math.PI);
          const d = Math.atan2(Math.sin(behind - cam.yaw), Math.cos(behind - cam.yaw));
          cam.yaw += d * Math.min(1, dt * 2.5);
        }
      }
      else drive.update(dt, null); // coast to a stop when empty
    },
  };
  return api;
}
