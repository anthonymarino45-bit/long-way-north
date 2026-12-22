// Ember3D creatures: more living things built from code, all compatible with ai.js EnemyManager
// (they have root, setMotion, play, busy, update) unless noted.
//
//   createMutant({ kind: 'brute' | 'runner' | 'bloater', seed })   zombie variants; m.stats = suggested spawn stats
//       enemies.spawn(m, { x, z, ...m.stats })
//   createDog({ color, feral, seed })      quadruped with idle / walk / run, attack (bite), hit, die. feral: true = zombie dog
//   createCrow({ color })                  bird with 'perch' (hop + peck), 'fly' (flapping) and 'glide' motions (not an enemy)
//   createFlock(scene, { count, center, radius, groundAt })   crows that peck on the ground, take off when scared,
//       circle, and land again:  flock.update(dt, playerPos);  flock.scare(position)  (e.g. on every gunshot)
import * as THREE from 'three';
import { createZombie } from './humanoid.js';

function rnd32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const shadowAll = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
const ell = (rx, ry, rz, w = 18, h = 12) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); return g; };

// ======================================================================= mutant zombies
export function createMutant({ kind = 'brute', seed = Math.floor(Math.random() * 1e6), ...opts } = {}) {
  const r = rnd32(seed);
  let z;
  if (kind === 'brute') {
    // huge, hunched, one swollen arm; slow and tough
    z = createZombie({ seed, scale: 1.3, physique: 'heavy', build: 1.35, skin: 0x7f8a70, sleeves: 'none', hairStyle: 'bald', ...opts });
    z.joints.shoulderR.scale.setScalar(1.45);
    z.joints.chest.scale.multiplyScalar(1.08);
    z.modify = (J, { time, weights }) => {
      J.chest.rotation.x += 0.28; J.neck.rotation.x -= 0.25;
      J.shoulderR.rotation.z += 0.18; J.shoulderL.rotation.z -= 0.1;
      J.hipL.rotation.z -= 0.08; J.hipR.rotation.z += 0.08; // wide stance
      J.head.rotation.z += Math.sin(time * 0.6) * 0.05 * weights.idle;
    };
    z.stats = { health: 260, speed: 0.9, runSpeed: 1.6, damage: 30, attackCooldown: 1.8, radius: 0.5 };
  } else if (kind === 'runner') {
    // thin, fast, leaning forward with arms trailing; uses a real run
    z = createZombie({ seed, build: 0.82, physique: 'average', skin: 0xa0a088, ...opts });
    z.isZombie = false; // so the AI picks walk/run instead of the shamble
    z.setPose(null);
    z.modify = (J, { weights, phase }) => {
      const k = weights.run + weights.walk * 0.5;
      J.chest.rotation.x += 0.45 * k; J.neck.rotation.x -= 0.35 * k;
      J.shoulderL.rotation.x += 0.5 * k + Math.sin(phase * 2) * 0.15 * k; J.shoulderR.rotation.x += 0.5 * k - Math.sin(phase * 2) * 0.15 * k;
      J.shoulderL.rotation.z -= 0.35 * k; J.shoulderR.rotation.z += 0.35 * k; // arms flung back and out
      J.head.rotation.z += Math.sin(phase) * 0.15 * k;
    };
    z.stats = { health: 45, speed: 2.2, runSpeed: 5.6, damage: 8, attackCooldown: 0.8, radius: 0.32 };
  } else if (kind === 'bloater') {
    // swollen, glowing pustules; explode it in onDeath (z.explodes = true)
    z = createZombie({ seed, physique: 'heavy', build: 1.45, skin: 0x8f9a62, sleeves: 'none', ...opts });
    z.joints.chest.scale.set(1.35, 1.15, 1.45);
    z.joints.hips.scale.set(1.15, 1, 1.25);
    const pus = new THREE.MeshStandardMaterial({ color: 0xa8c040, emissive: 0x4a7a10, emissiveIntensity: 1.2, roughness: 0.3 });
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, y = -0.05 + r() * 0.25;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.02 + r() * 0.03, 10, 8), pus);
      m.position.set(Math.sin(a) * 0.15, y, Math.cos(a) * 0.12);
      z.joints.chest.add(m);
    }
    z.modify = (J, { time }) => {
      const b = 1 + Math.sin(time * 2.2) * 0.04; J.chest.scale.set(1.35 * b, 1.15, 1.45 * b); // heaving
      J.chest.rotation.x -= 0.1; J.shoulderL.rotation.z -= 0.25; J.shoulderR.rotation.z += 0.25;
    };
    z.explodes = true;
    z.stats = { health: 80, speed: 0.8, runSpeed: 1.2, damage: 15, attackCooldown: 2, radius: 0.5 };
  } else throw new Error(`createMutant: unknown kind "${kind}" (brute, runner, bloater)`);
  z.mutant = kind;
  return z;
}

// ======================================================================= dog
// About 0.6 m at the shoulder (scale it with `size`). Faces +Z, paws at y = 0.
export function createDog({ color = 0x8a6a48, belly = null, size = 1, feral = false, seed = Math.floor(Math.random() * 1e6), ears = 'pointy' } = {}) {
  const r = rnd32(seed);
  const furC = new THREE.Color(feral ? 0x5a5048 : color);
  const M = {
    fur: new THREE.MeshStandardMaterial({ color: furC, roughness: 0.95 }),
    belly: new THREE.MeshStandardMaterial({ color: belly ?? furC.clone().lerp(new THREE.Color(0xe8dcc8), feral ? 0.15 : 0.45), roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.5 }),
    eye: new THREE.MeshStandardMaterial({ color: feral ? 0xd02010 : 0x2a1a0a, emissive: feral ? 0x801008 : 0x000000, emissiveIntensity: feral ? 1.5 : 0, roughness: 0.2 }),
    teeth: new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.4 }),
    mouth: new THREE.MeshStandardMaterial({ color: feral ? 0x4a0e0a : 0x6a2a2a, roughness: 0.6 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xd8ceb4, roughness: 0.7 }),
  };
  const root = new THREE.Group(); root.name = 'dog';
  const body = new THREE.Group(); body.scale.setScalar(size); root.add(body);
  const add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const J = {};
  const H = 0.5; // torso height (recomputed below so the paws touch the ground)
  J.torso = new THREE.Group(); J.torso.position.set(0, H, 0); body.add(J.torso);
  const trunk = add(new THREE.CapsuleGeometry(0.105, 0.36, 8, 16), M.fur, J.torso, 0, 0, -0.03); trunk.rotation.x = Math.PI / 2; trunk.scale.set(1, 1, 1.12);
  add(ell(0.115, 0.15, 0.15), M.fur, J.torso, 0, -0.03, 0.16);   // deep chest
  add(ell(0.085, 0.07, 0.2), M.belly, J.torso, 0, -0.07, 0.04);  // lighter belly
  add(ell(0.105, 0.11, 0.12), M.fur, J.torso, 0, 0.01, -0.22);   // hips / rump
  if (feral) { // ribs showing, torn patches
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) { const rb = add(new THREE.TorusGeometry(0.12, 0.008, 4, 10, 1.4), M.bone, J.torso, sx * 0.01, -0.01, 0.08 - i * 0.06); rb.rotation.set(0, Math.PI / 2, sx > 0 ? -0.9 : Math.PI + 0.9); }
    for (let i = 0; i < 5; i++) { const p = add(ell(0.04 + r() * 0.04, 0.03 + r() * 0.03, 0.01), M.mouth, J.torso, (r() < 0.5 ? -1 : 1) * 0.13, (r() - 0.5) * 0.12, (r() - 0.5) * 0.4); p.rotation.y = Math.PI / 2; }
  }
  // neck + head
  J.neck = new THREE.Group(); J.neck.position.set(0, 0.05, 0.24); J.neck.rotation.x = 0.85; J.torso.add(J.neck);
  add(new THREE.CylinderGeometry(0.06, 0.085, 0.22, 12), M.fur, J.neck, 0, 0.1, 0);
  J.head = new THREE.Group(); J.head.position.set(0, 0.21, 0); J.head.rotation.x = -0.85; J.neck.add(J.head);
  add(ell(0.08, 0.075, 0.1), M.fur, J.head, 0, 0.02, 0);
  const snout = add(ell(0.048, 0.042, 0.09), M.fur, J.head, 0, -0.005, 0.1);
  add(ell(0.02, 0.016, 0.014), M.dark, J.head, 0, 0.012, 0.188);  // nose
  for (const sx of [-1, 1]) {
    add(new THREE.SphereGeometry(0.014, 10, 8), M.eye, J.head, sx * 0.045, 0.04, 0.07);
    const ear = ears === 'floppy'
      ? add(ell(0.03, 0.06, 0.012), M.fur, J.head, sx * 0.07, 0.03, -0.01)
      : add(new THREE.ConeGeometry(0.03, 0.08, 6), M.fur, J.head, sx * 0.05, 0.1, -0.02);
    ear.rotation.z = ears === 'floppy' ? sx * 0.3 : -sx * 0.25;
    if (feral && sx > 0) ear.scale.y = 0.6; // torn ear
  }
  J.jaw = new THREE.Group(); J.jaw.position.set(0, -0.035, 0.03); J.head.add(J.jaw);
  add(ell(0.038, 0.016, 0.075), M.fur, J.jaw, 0, -0.008, 0.07);
  add(ell(0.03, 0.008, 0.06), M.mouth, J.jaw, 0, 0.006, 0.07);
  for (let i = 0; i < 6; i++) { const t = add(new THREE.ConeGeometry(0.005, 0.016, 4), M.teeth, J.head, (i % 2 ? 1 : -1) * (0.012 + (i >> 1) * 0.008), -0.045, 0.16 - (i >> 1) * 0.02); t.rotation.x = Math.PI; }
  if (feral) add(ell(0.05, 0.02, 0.06), M.mouth, J.head, 0, -0.04, 0.12); // bloody muzzle
  snout.scale.z = feral ? 1.05 : 1;
  // tail
  J.tail = new THREE.Group(); J.tail.position.set(0, 0.05, -0.34); J.tail.rotation.x = -0.7; J.torso.add(J.tail);
  let parent = J.tail; J.tailSegs = [];
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group(); seg.position.y = i ? 0.09 : 0; parent.add(seg);
    add(new THREE.CylinderGeometry(0.018 - i * 0.004, 0.028 - i * 0.005, 0.1, 8), M.fur, seg, 0, 0.05, 0);
    J.tailSegs.push(seg); parent = seg;
  }
  // legs: upper (shoulder/hip) -> lower (elbow/hock) -> paw. Rear legs bend backwards like a real dog.
  const legs = [];
  const mkLeg = (name, x, z, rear) => {
    const up = new THREE.Group(); up.position.set(x, -0.02, z); J.torso.add(up);
    add(new THREE.CylinderGeometry(rear ? 0.05 : 0.042, rear ? 0.036 : 0.032, 0.22, 10), M.fur, up, 0, -0.1, 0);
    if (rear) add(ell(0.06, 0.1, 0.08), M.fur, up, 0, -0.04, 0); // thigh
    const low = new THREE.Group(); low.position.set(0, -0.21, 0); up.add(low);
    add(new THREE.CylinderGeometry(0.03, 0.024, 0.21, 8), M.fur, low, 0, -0.105, 0);
    const paw = new THREE.Group(); paw.position.set(0, -0.21, 0); low.add(paw);
    add(ell(0.032, 0.022, 0.045), M.fur, paw, 0, -0.012, 0.015);
    const rest = rear ? { up: -0.38, low: 0.62, paw: -0.24 } : { up: 0.08, low: -0.1, paw: 0.02 };
    const leg = { name, up, low, paw, rear, rest, off: 0 };
    legs.push(leg); J[name] = up; return leg;
  };
  mkLeg('legFL', 0.08, 0.2, false); mkLeg('legFR', -0.08, 0.2, false);
  mkLeg('legRL', 0.08, -0.25, true); mkLeg('legRR', -0.08, -0.25, true);
  shadowAll(root);

  // ---- animation
  let time = r() * 10, phase = 0, motion = 'idle', action = null, dead = false;
  const w = { idle: 1, walk: 0, run: 0 };
  const ACTIONS = { attack: 0.55, hit: 0.3, die: 0.9, bark: 0.5 };
  const _p = new THREE.Vector3();
  body.updateMatrixWorld(true);
  const pawY = () => Math.min(...legs.map(l => { _p.set(0, -0.034, 0.015); l.paw.localToWorld(_p); return root.worldToLocal(_p).y; }));
  const restLift = (() => { legs.forEach(l => { l.up.rotation.x = l.rest.up; l.low.rotation.x = l.rest.low; l.paw.rotation.x = l.rest.paw; }); root.updateMatrixWorld(true); return pawY(); })();
  J.torso.position.y = H - restLift / size;

  function update(dt) {
    dt = Math.min(dt, 0.1); time += dt;
    for (const k in w) w[k] += ((k === motion ? 1 : 0) - w[k]) * Math.min(1, dt * 6);
    const freq = w.walk * 1.6 + w.run * 2.9;
    phase += dt * Math.PI * 2 * Math.max(freq, 0.0001);
    // walk = trot (diagonal pairs), run = bounding gallop (front pair, then rear pair)
    const offs = { legFL: 0, legRR: 0.5 * Math.PI * 2 * 0 + Math.PI * 0, legFR: Math.PI, legRL: Math.PI };
    const gal = { legFL: 0, legFR: 0.35, legRL: Math.PI, legRR: Math.PI + 0.35 };
    const amp = w.walk * 0.45 + w.run * 0.8;
    for (const l of legs) {
      const ph = phase + (offs[l.name] * w.walk + gal[l.name] * w.run) / Math.max(w.walk + w.run, 1e-4) * (w.walk + w.run > 0.01 ? 1 : 0);
      const s = Math.sin(ph), c = Math.cos(ph);
      const swing = s * amp, lift = Math.max(0, c) * amp; // lift while the leg swings forward
      l.up.rotation.set(l.rest.up - swing * (l.rear ? 0.9 : 1), 0, 0);
      l.low.rotation.x = l.rest.low + (l.rear ? lift * 0.9 : -lift * 1.1);
      l.paw.rotation.x = l.rest.paw + (l.rear ? -lift * 0.4 : lift * 0.6);
    }
    // spine, head, tail
    const gs = Math.sin(phase);
    J.torso.rotation.set(gs * 0.08 * w.run, 0, Math.sin(phase) * 0.03 * w.walk);
    J.torso.position.y = H - restLift / size + Math.abs(Math.cos(phase)) * 0.02 * w.walk + Math.max(0, Math.sin(phase)) * 0.06 * w.run;
    J.neck.rotation.set(0.85 + w.run * 0.35 + w.walk * 0.1 + Math.sin(time * 0.4) * 0.05 * w.idle, Math.sin(time * 0.31) * 0.35 * w.idle, 0);
    J.head.rotation.set(-0.85 - w.run * 0.2 - w.walk * 0.05, 0, 0);
    J.jaw.rotation.x = (Math.sin(time * 9) * 0.5 + 0.5) * 0.25 * w.idle * (feral ? 1 : 0.5) + 0.15 * w.run; // panting / snarling
    const wag = Math.sin(time * (feral ? 3 : 12)) * (feral ? 0.15 : 0.55) * (1 - w.run * 0.7);
    J.tail.rotation.set(feral ? -1.6 : -0.7 - w.run * 0.4, wag, 0);
    J.tailSegs.forEach((sg, i) => { sg.rotation.x = (feral ? -0.1 : 0.2) + Math.sin(time * 2 + i) * 0.05; sg.rotation.z = wag * 0.4; });
    // breathing
    const br = Math.sin(time * (2 + w.run * 6)) * 0.015;
    J.torso.scale.set(1 + br, 1 + br, 1);
    // actions
    if (action) {
      action.t += dt;
      const t = Math.min(1, action.t / action.dur), up = Math.sin(Math.PI * t);
      if (action.name === 'attack') { // lunge and snap
        J.torso.position.z = up * 0.18; J.torso.rotation.x -= up * 0.12;
        J.neck.rotation.x += up * 0.5; J.jaw.rotation.x = t < 0.5 ? ease(t * 2) * 0.7 : (1 - ease((t - 0.5) * 2)) * 0.7;
        legs.forEach(l => { if (l.rear) l.up.rotation.x += up * 0.3; else l.up.rotation.x -= up * 0.5; });
      } else if (action.name === 'bark') { J.jaw.rotation.x = Math.abs(Math.sin(t * Math.PI * 3)) * 0.5; J.neck.rotation.x += up * 0.2; }
      else if (action.name === 'hit') { J.torso.rotation.z += up * 0.25; J.neck.rotation.y += up * 0.6; J.torso.position.z = -up * 0.06; }
      else if (action.name === 'die') {
        const f = ease(t);
        body.rotation.z = f * Math.PI / 2 * 0.95; body.position.y = f * 0.12 * size;
        legs.forEach((l, i) => { l.up.rotation.x = THREE.MathUtils.lerp(l.up.rotation.x, (l.rear ? -0.6 : 0.4) + i * 0.1, f); l.low.rotation.x = THREE.MathUtils.lerp(l.low.rotation.x, 0.1, f); });
        J.jaw.rotation.x = 0.3 * f; J.tail.rotation.y = 0;
      }
      if (action.t >= action.dur) {
        const done = action.onDone, name = action.name;
        action = name === 'die' ? { ...action, t: action.dur } : null;
        if (name !== 'die') { J.torso.position.z = 0; done?.(); } else if (!action.fired) { action.fired = true; done?.(); }
      }
    } else J.torso.position.z = 0;
  }
  update(0);
  return {
    root, joints: J, materials: M, isDog: true, feral, height: 0.75 * size,
    stats: feral ? { health: 35, speed: 2.2, runSpeed: 7.5, damage: 9, attackCooldown: 0.9, radius: 0.35 } : { health: 50, speed: 1.6, runSpeed: 6, damage: 6, attackCooldown: 1, radius: 0.35 },
    setMotion(m) { if (dead) return; if (m === 'shamble') m = 'walk'; if (m in w) motion = m; },
    get motion() { return motion; },
    setPose() {},
    play(name, onDone) { if (dead || !(name in ACTIONS)) return false; if (name === 'die') { dead = true; motion = 'idle'; } action = { name, t: 0, dur: ACTIONS[name], onDone }; return true; },
    get busy() { return !!action && action.name !== 'die'; },
    get dead() { return dead; },
    update,
  };
}

// ======================================================================= crow
export function createCrow({ color = 0x16161a, size = 1, seed = Math.floor(Math.random() * 1e6) } = {}) {
  const r = rnd32(seed);
  const M = {
    body: new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 }),
    beak: new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.4 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1 }),
  };
  const root = new THREE.Group(); root.name = 'crow';
  const body = new THREE.Group(); body.scale.setScalar(size * 1.2); root.add(body);
  const add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const J = {};
  J.body = new THREE.Group(); J.body.position.y = 0.11; body.add(J.body);
  add(ell(0.05, 0.05, 0.11), M.body, J.body);
  J.head = new THREE.Group(); J.head.position.set(0, 0.045, 0.09); J.body.add(J.head);
  add(new THREE.SphereGeometry(0.038, 14, 10), M.body, J.head);
  const beak = add(new THREE.ConeGeometry(0.016, 0.06, 8), M.beak, J.head, 0, -0.005, 0.055); beak.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.007, 8, 6), M.eye, J.head, sx * 0.03, 0.01, 0.02);
  const tail = add(new THREE.BoxGeometry(0.06, 0.008, 0.09), M.body, J.body, 0, 0.005, -0.14); tail.rotation.x = -0.15; J.tail = tail;
  // wings: inner + outer segment, flat tapered feathers
  const wingGeo = (len, w1, w2) => {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(len, -0.01); shape.lineTo(len * 0.95, -w2); shape.lineTo(0, -w1); shape.closePath();
    const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); return g; // lies in the XZ plane, trailing edge toward -Z
  };
  J.wings = [];
  for (const sx of [-1, 1]) {
    const inner = new THREE.Group(); inner.position.set(sx * 0.035, 0.03, 0.04); inner.scale.x = sx; J.body.add(inner);
    const mi = add(wingGeo(0.13, 0.1, 0.09), M.body, inner); mi.material = M.body;
    const outer = new THREE.Group(); outer.position.x = 0.13; inner.add(outer);
    add(wingGeo(0.15, 0.09, 0.04), M.body, outer);
    J.wings.push({ inner, outer, sx });
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material.side = THREE.DoubleSide; } });
  for (const sx of [-1, 1]) { const leg = add(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4), M.beak, J.body, sx * 0.02, -0.07, 0.01); J['leg' + (sx < 0 ? 'R' : 'L')] = leg; }
  let time = r() * 10, motion = 'perch', flap = r() * 6, peck = 0;
  const w = { perch: 1, fly: 0, glide: 0 };
  function update(dt) {
    dt = Math.min(dt, 0.1); time += dt;
    for (const k in w) w[k] += ((k === motion ? 1 : 0) - w[k]) * Math.min(1, dt * 8);
    flap += dt * (w.fly * 14 + w.glide * 2);
    const s = Math.sin(flap);
    for (const { inner, outer, sx } of J.wings) {
      // the right wing is mirrored (scale.x = -1), so its angles are flipped to move the same way as the left
      const folded = w.perch, m = -sx;
      inner.rotation.set(0, m * folded * 1.35, m * ((s * 0.85 * w.fly + Math.sin(time * 3) * 0.05 * w.glide + 0.08 * w.glide) - folded * 0.1));
      outer.rotation.set(0, folded * 1.6, (Math.sin(flap - 0.8) * 0.6 * w.fly) - folded * 0.05);
    }
    // perched: occasional peck at the ground and hops
    if (w.perch > 0.5) { peck -= dt; if (peck < -2 - Math.sin(time) * 1.5) peck = 0.4; }
    const pk = peck > 0 ? Math.sin((0.4 - peck) / 0.4 * Math.PI) : 0;
    J.body.rotation.x = pk * 0.6 * w.perch - 0.05 * (w.fly + w.glide);
    J.head.rotation.x = pk * 0.5 * w.perch;
    J.head.rotation.y = Math.sin(time * 0.9) * 0.6 * w.perch;
    J.body.position.y = 0.11 + s * 0.01 * w.fly;
    J.legL.visible = J.legR.visible = w.perch > 0.3;
  }
  update(0);
  return { root, joints: J, isCrow: true, setMotion(m) { if (m in w) motion = m; }, get motion() { return motion; }, update };
}

// Crows that peck around on the ground, take off when the player comes close or something scares them,
// circle overhead for a while and land again somewhere near `center`.
export function createFlock(scene, { count = 8, center = new THREE.Vector3(), radius = 10, height = 9, groundAt = () => 0, scareDistance = 5, seed = 7 } = {}) {
  const r = rnd32(seed);
  const birds = [];
  const randomSpot = () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * radius; return new THREE.Vector3(center.x + Math.cos(a) * d, 0, center.z + Math.sin(a) * d); };
  for (let i = 0; i < count; i++) {
    const crow = createCrow({ seed: seed * 100 + i, size: 0.9 + r() * 0.25 });
    const p = randomSpot(); p.y = groundAt(p.x, p.z);
    crow.root.position.copy(p); crow.root.rotation.y = r() * Math.PI * 2;
    scene.add(crow.root);
    birds.push({ crow, state: 'ground', vel: new THREE.Vector3(), angle: r() * Math.PI * 2, orbit: radius * (0.4 + r() * 0.6), alt: height * (0.7 + r() * 0.6), timer: 0, target: null, hop: r() * 3 });
  }
  const scare = (pos, range = 30) => {
    for (const b of birds) {
      if (b.state !== 'ground' || b.crow.root.position.distanceTo(pos) > range) continue;
      b.state = 'takeoff'; b.timer = 8 + r() * 8;
      const away = b.crow.root.position.clone().sub(pos).setY(0).normalize();
      b.vel.set(away.x * 4, 5 + r() * 2, away.z * 4);
      b.angle = Math.atan2(b.crow.root.position.z - center.z, b.crow.root.position.x - center.x);
    }
  };
  const update = (dt, playerPos = null) => {
    dt = Math.min(dt, 0.1);
    for (const b of birds) {
      const p = b.crow.root.position;
      if (b.state === 'ground') {
        b.crow.setMotion('perch');
        b.hop -= dt;
        if (b.hop < 0) { b.hop = 1.5 + r() * 4; b.crow.root.rotation.y += (r() - 0.5) * 2; p.x += Math.sin(b.crow.root.rotation.y) * 0.15; p.z += Math.cos(b.crow.root.rotation.y) * 0.15; }
        p.y = groundAt(p.x, p.z);
        if (playerPos && p.distanceTo(playerPos) < scareDistance) scare(playerPos, scareDistance + 4);
      } else if (b.state === 'takeoff' || b.state === 'circle') {
        b.timer -= dt;
        if (b.state === 'takeoff') { b.crow.setMotion('fly'); if (p.y > groundAt(p.x, p.z) + b.alt * 0.6) b.state = 'circle'; }
        else b.crow.setMotion(Math.sin(b.angle * 3) > 0.3 ? 'glide' : 'fly');
        b.angle += dt * 4 / b.orbit;
        const want = new THREE.Vector3(center.x + Math.cos(b.angle) * b.orbit, groundAt(center.x, center.z) + b.alt + Math.sin(b.angle * 2) * 1.5, center.z + Math.sin(b.angle) * b.orbit);
        const steer = want.sub(p).multiplyScalar(0.8);
        b.vel.lerp(steer.clampLength(0, 7), Math.min(1, dt * (b.state === 'takeoff' ? 0.8 : 1.5)));
        if (b.timer <= 0 && b.state === 'circle') { b.state = 'landing'; b.target = randomSpot(); b.target.y = groundAt(b.target.x, b.target.z); }
      } else if (b.state === 'landing') {
        b.crow.setMotion('glide');
        const d = b.target.clone().sub(p), dist = d.length();
        b.vel.lerp(d.normalize().multiplyScalar(Math.min(6, dist * 1.2 + 0.5)), Math.min(1, dt * 2));
        if (dist < 0.3) { p.copy(b.target); b.vel.set(0, 0, 0); b.state = 'ground'; }
      }
      if (b.state !== 'ground') {
        p.addScaledVector(b.vel, dt);
        const hs = Math.hypot(b.vel.x, b.vel.z);
        if (hs > 0.2) b.crow.root.rotation.y = Math.atan2(b.vel.x, b.vel.z);
        b.crow.root.rotation.z = THREE.MathUtils.clamp(-b.vel.y * 0.02, -0.3, 0.3);
      } else b.crow.root.rotation.z = 0;
      b.crow.update(dt);
    }
  };
  return { birds, update, scare };
}
