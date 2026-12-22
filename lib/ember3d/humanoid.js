// Ember3D · humanoid.js — a procedural, rigged human (about 1.75 m) with a detailed face,
// smooth seamless joints, clothing, and idle / walk / run animation. No assets: everything is code.
// Usage:
//   import { createHumanoid } from './lib/ember3d/humanoid.js';
//   const hero = createHumanoid({ skin: 0xd9a07c, shirt: 0x2f5d8a, pants: 0x2b2b30, hair: 0x2a1a10, hairStyle: 'short', physique: 'athletic' });
//   physique: 'athletic' (V-taper, muscular - default) | 'average' | 'heavy';  build: extra width multiplier;  sleeves: 'short' | 'long' | 'none'
//   scene.add(hero.root);
//   hero.setMotion('walk');            // 'idle' | 'walk' | 'run' | 'shamble'  (blends smoothly)
//   hero.setPose('aim');               // arm pose on top of the motion: 'aim' | 'reach' | null
//   hero.play('swing', () => {});      // one-shot: 'attack' | 'punch' | 'swing' | 'hit' | 'die' (stays down)
//   hero.hand('R').add(gun);           // attach a weapon (see combat.js createGun / createMelee)
//   const z = createZombie({ seed: 3 }); // zombie variant: decayed look, shamble + reaching arms
//   hero.update(dt);                   // every frame
//   hero.joints.head.rotation.y = 0.3; // joints: hips, chest, neck, head, shoulderL/R, elbowL/R, wristL/R, hipL/R, kneeL/R, ankleL/R
//   hero.height                        // 1.75 * scale
// The character faces +Z. Its feet are at y = 0 of hero.root.
import * as THREE from 'three';

const V2 = (x, y) => new THREE.Vector2(x, y);

// Smooth surface of revolution from (radius, y) control points (bottom to top), via a spline.
function lathe(points, { segments = 28, samples = 40 } = {}) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => V2(r, y)));
  const pts = curve.getPoints(samples).map(p => V2(Math.max(p.x, 0.0001), p.y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

// Tapered limb with rounded ends hanging down from its joint (y = 0 to y = -len).
// bulge adds muscle shape; bulgeAt is where along the limb (0 = top, 1 = bottom) it peaks.
function limbGeo(len, r1, r2, { bulge = 0, bulgeAt = 0.3, segments = 20 } = {}) {
  const pts = [];
  const N = 6;
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * Math.PI / 2; pts.push(V2(Math.max(r2 * Math.cos(a), 0.0001), -len + r2 * Math.sin(a))); }
  const M = 14;
  for (let i = 1; i < M; i++) {
    const t = 1 - i / M; // 1 at bottom .. 0 at top
    const base = r1 + (r2 - r1) * t;
    const b = bulge * Math.exp(-Math.pow((t - bulgeAt) / 0.22, 2));
    pts.push(V2(base + b, -len * t));
  }
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI / 2; pts.push(V2(Math.max(r1 * Math.cos(a), 0.0001), r1 * Math.sin(a))); }
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function ellipsoid(rx, ry, rz, w = 24, h = 16) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  return g;
}

function shade(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }

export function createHumanoid({
  skin = 0xd9a07c, shirt = 0x2f5d8a, pants = 0x2b2b30, shoes = 0x3a2a20, hair = 0x2a1a10, eyes = 0x4a6a8a, lips,
  hairStyle = 'short', sleeves = 'short', physique = 'athletic', build = 1.0, scale = 1.0,
} = {}) {
  const M = {
    skin: new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.52, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffc4a8) }),
    shirt: new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 }),
    pants: new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 }),
    shoes: new THREE.MeshStandardMaterial({ color: shoes, roughness: 0.6 }),
    sole: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.9 }),
    hair: new THREE.MeshStandardMaterial({ color: hair, roughness: 0.75 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xf4efe8, roughness: 0.15, clearcoat: 1 }),
    iris: new THREE.MeshPhysicalMaterial({ color: eyes, roughness: 0.3, clearcoat: 1 }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.2 }),
    lips: new THREE.MeshPhysicalMaterial({ color: lips ?? new THREE.Color(skin).lerp(new THREE.Color(0xa04a4a), 0.45), roughness: 0.4, sheen: 0.3 }),
    brow: new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 }),
  };
  const W = build; // width multiplier for the body
  const root = new THREE.Group();
  root.name = 'humanoid';
  const body = new THREE.Group(); // scaled container
  body.scale.setScalar(scale);
  root.add(body);
  const J = {};
  const joint = (name, parent, x, y, z) => { const j = new THREE.Group(); j.name = name; j.position.set(x, y, z); parent.add(j); J[name] = j; return j; };
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

  // ---- body type ----
  const P = {
    athletic: { hip: 0.156, waist: 0.136, chest: 0.192, lat: 0.188, sh: 0.196, dHip: 0.64, dWaist: 0.58, dChest: 0.7, pecs: 1, traps: 1, delt: 0.055, arm: [0.053, 0.041, 0.013], fore: [0.047, 0.028, 0.011], thigh: [0.084, 0.056, 0.014], calf: [0.056, 0.038, 0.018], neck: 0.062 },
    average:  { hip: 0.155, waist: 0.146, chest: 0.174, lat: 0.17, sh: 0.183, dHip: 0.64, dWaist: 0.62, dChest: 0.66, pecs: 0.4, traps: 0.5, delt: 0.05, arm: [0.049, 0.039, 0.007], fore: [0.042, 0.027, 0.007], thigh: [0.082, 0.055, 0.009], calf: [0.056, 0.04, 0.012], neck: 0.058 },
    heavy:    { hip: 0.172, waist: 0.178, chest: 0.19, lat: 0.185, sh: 0.192, dHip: 0.7, dWaist: 0.8, dChest: 0.74, pecs: 0.3, traps: 0.6, delt: 0.056, arm: [0.056, 0.044, 0.006], fore: [0.047, 0.03, 0.006], thigh: [0.092, 0.06, 0.008], calf: [0.062, 0.043, 0.01], neck: 0.066 },
  }[physique] || null;
  if (!P) throw new Error(`createHumanoid: unknown physique "${physique}" (use athletic, average or heavy)`);

  // ---- torso: one smooth surface (pants below the waist, shirt above), shaped per height ----
  const hips = joint('hips', body, 0, 0.975, 0);
  const torsoProfile = [
    [0.0, -0.105], [0.07, -0.098], [0.128 * W, -0.06], [P.hip * W, 0.0], [P.hip * 1.01 * W, 0.05], [(P.hip + P.waist) / 2 * W, 0.13], [P.waist * W, 0.2],
    [(P.waist + P.chest) / 2 * W, 0.28], [P.lat * W, 0.35], [P.chest * W, 0.41], [P.chest * 0.97 * W, 0.44], [0.165 * W, 0.47], [0.115 * W, 0.496], [0.07, 0.512], [0.0, 0.52],
  ];
  // depth (front-to-back) as a fraction of width at each height: deep chest, slim waist, rounded glutes
  const depthKeys = [[-0.11, 0.62], [0.03, P.dHip], [0.2, P.dWaist], [0.37, P.dChest], [0.46, P.dChest * 0.88], [0.53, 0.8]];
  const depthAt = y => {
    for (let i = 1; i < depthKeys.length; i++) if (y <= depthKeys[i][0]) {
      const [y0, d0] = depthKeys[i - 1], [y1, d1] = depthKeys[i], t = THREE.MathUtils.smoothstep(y, y0, y1);
      return d0 + (d1 - d0) * t;
    }
    return depthKeys[depthKeys.length - 1][1];
  };
  const curve = new THREE.SplineCurve(torsoProfile.map(([r, y]) => V2(r, y)));
  const all = curve.getPoints(90);
  const rAt = y => { let best = all[0]; for (const q of all) if (Math.abs(q.y - y) < Math.abs(best.y - y)) best = q; return best.x; };
  const shapeTorso = g => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); let z = pos.getZ(i) * depthAt(y);
      const x = pos.getX(i), ax = Math.abs(x);
      if (z > 0 && y > 0.1 && y < 0.3) z *= 1 - 0.07 * P.pecs * Math.sin(Math.PI * (y - 0.1) / 0.2); // flat stomach
      if (z > 0) {
        // pectorals: a broad, flat plate with a crisp lower edge and a shallow groove at the sternum
        const above = y > 0.37 ? Math.exp(-(((y - 0.37) / 0.06) ** 2)) : Math.exp(-(((y - 0.37) / 0.022) ** 2));
        const across = THREE.MathUtils.smoothstep(ax, 0.008, 0.045) * (1 - THREE.MathUtils.smoothstep(ax, 0.12 * W, 0.17 * W));
        z += 0.016 * P.pecs * above * across;
      }
      if (z < 0 && y > -0.09 && y < 0.12) z *= 1 + 0.1 * Math.sin(Math.PI * (y + 0.09) / 0.21);    // glutes
      if (z < 0 && y > 0.3 && y < 0.47) z *= 1 + 0.05 * Math.sin(Math.PI * (y - 0.3) / 0.17);      // upper back
      pos.setZ(i, z);
    }
    g.computeVertexNormals();
    return g;
  };
  const cut = 0.15; // waistline
  const lower = all.filter(p => p.y <= cut + 0.02), upper = all.filter(p => p.y >= cut - 0.004).map(p => V2(p.x + 0.003, p.y));
  for (const [pts, mat] of [[lower, M.pants], [upper, M.shirt]]) {
    mesh(shapeTorso(new THREE.LatheGeometry(pts.map(p => V2(Math.max(p.x, 0.0001), p.y)), 40)), mat, hips);
  }
  // belt that follows the waist's oval
  const beltR = rAt(cut) + 0.004;
  mesh(new THREE.TorusGeometry(beltR, 0.01, 8, 48).scale(1, depthAt(cut), 1).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a201a, roughness: 0.6 }), hips, 0, cut + 0.003, 0);
  // muscles under the shirt: pecs and trapezius
  const surfaceZ = (x, y) => depthAt(y) * Math.sqrt(Math.max(0, rAt(y) ** 2 - x * x));
  for (const side of [1, -1]) {
    // trapezius: a long, low slope from the neck down to the top of the shoulder
    const trap = mesh(ellipsoid(0.105 * W, 0.024 + 0.01 * P.traps, 0.052), M.shirt, hips, 0.098 * side * W, 0.474, -0.012);
    trap.rotation.z = -0.33 * side;
  }

  const chest = joint('chest', hips, 0, 0.30, 0);
  // ---- neck & head ----
  const neck = joint('neck', chest, 0, 0.19, -0.005);
  mesh(lathe([[P.neck, -0.06], [P.neck * 0.86, 0.0], [P.neck * 0.78, 0.06], [P.neck * 0.78, 0.105]], { segments: 24 }), M.skin, neck);
  const head = joint('head', neck, 0, 0.165, 0.012);
  buildHead(head, M, hairStyle, mesh);

  // ---- arms ----
  for (const side of [1, -1]) {
    const S = side === 1 ? 'L' : 'R';
    const sh = joint('shoulder' + S, chest, P.sh * W * side, 0.135, -0.01);
    sh.rotation.z = 0.12 * side;
    // deltoid: a teardrop capping the shoulder that tapers into the upper arm (it attaches about halfway down)
    const [a1d] = P.arm;
    const delt = mesh(limbGeo(0.15, P.delt, a1d * 0.94, { bulge: 0.004, bulgeAt: 0.3 }), M.shirt, sh, -0.006 * side, -0.02, 0);
    delt.scale.set(1, 1, 1.08);
    const [a1, a2, ab] = P.arm;
    const upperMat = sleeves === 'none' ? M.skin : M.shirt;
    mesh(limbGeo(0.29, a1, a2, { bulge: ab, bulgeAt: 0.45 }), upperMat, sh); // biceps bulge
    if (sleeves === 'short') {
      // short sleeve: shirt over the top half, bare arm below (sized to sit just inside the sleeve)
      mesh(limbGeo(0.15, (a1 + a2) / 2 + ab * 0.6 - 0.003, a2, { bulge: ab * 0.3, bulgeAt: 0.1 }), M.skin, sh, 0, -0.14, 0);
    }
    const el = joint('elbow' + S, sh, 0, -0.29, 0);
    const [f1, f2, fb] = P.fore;
    mesh(new THREE.SphereGeometry(a2 * 0.98, 16, 12), sleeves === 'long' ? M.shirt : M.skin, el);
    mesh(limbGeo(0.25, f1, f2, { bulge: fb, bulgeAt: 0.22 }), sleeves === 'long' ? M.shirt : M.skin, el);
    const wr = joint('wrist' + S, el, 0, -0.25, 0);
    buildHand(wr, side, M.skin, mesh);
  }

  // ---- legs ----
  for (const side of [1, -1]) {
    const S = side === 1 ? 'L' : 'R';
    const hp = joint('hip' + S, hips, 0.084 * W * side, -0.03, 0);
    const [t1, t2, tb] = P.thigh, [c1, c2, cb] = P.calf;
    mesh(limbGeo(0.44, t1 * W, t2, { bulge: tb, bulgeAt: 0.35 }), M.pants, hp);
    const kn = joint('knee' + S, hp, 0, -0.44, 0);
    mesh(new THREE.SphereGeometry(t2 * 1.01, 18, 12), M.pants, kn);
    mesh(limbGeo(0.43, c1, c2, { bulge: cb * 0.5, bulgeAt: 0.3 }), M.pants, kn);
    // calf muscle sits at the back of the shin
    mesh(ellipsoid(c1 * 0.78, 0.1, c1 * 0.62), M.pants, kn, 0, -0.14, -c1 * 0.38);
    const an = joint('ankle' + S, kn, 0, -0.43, 0);
    // shoe: rounded toe, heel and a dark sole
    const shoe = new THREE.Group(); an.add(shoe);
    const upperShoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.14, 8, 16).rotateX(Math.PI / 2), M.shoes);
    upperShoe.scale.set(1, 0.72, 1); upperShoe.position.set(0, -0.035, 0.05); shoe.add(upperShoe);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 16), M.shoes); collar.position.set(0, -0.02, 0); shoe.add(collar);
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.15, 6, 16).rotateX(Math.PI / 2), M.sole);
    sole.scale.set(1.04, 0.22, 1.02); sole.position.set(0, -0.068, 0.05); shoe.add(sole);
  }

  shade(root);

  // ---- animation ----
  // Locomotion blends between motions; arm poses (aim / reach) layer on top; actions (attack, punch,
  // hit, die) play once. Everything is procedural, so it works for any proportions.
  const rest = {};
  for (const [k, j] of Object.entries(J)) rest[k] = j.rotation.clone();
  const hipsRestY = hips.position.y;
  // lowest point of each foot in root space (the ankle plus the sole below it, which turns with the ankle)
  const _f = new THREE.Vector3(), soles = [new THREE.Vector3(0, -0.079, -0.06), new THREE.Vector3(0, -0.079, 0.16)]; // heel, toe
  const footY = S => Math.min(...soles.map(v => { _f.copy(v); J['ankle' + S].localToWorld(_f); return root.worldToLocal(_f).y; }));
  root.updateMatrixWorld(true);
  const footRest = Math.min(footY('L'), footY('R'));
  let time = Math.random() * 10, phase = Math.random() * 6, motion = 'idle', pose = null, dead = false;
  const w = { idle: 1, walk: 0, run: 0, shamble: 0 };
  const pw = { aim: 0, reach: 0 };
  let action = null; // { name, t, dur, onDone }
  const ACTIONS = { attack: 0.7, punch: 0.45, hit: 0.35, die: 1.0, swing: 0.6 };
  // Aim targets in chest space (metres before scale): where the hands go. Tweak via hero.aimPose.
  const AIM = { grip: new THREE.Vector3(-0.07, 0.07, 0.26), fore: new THREE.Vector3(-0.05, 0.1, 0.47), forward: new THREE.Vector3(0, 0.02, 1) };
  const UPPER = 0.29, LOWER = 0.25;
  const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
  // Two-bone IK in chest space: puts the wrist at `target`, elbow bending down and outwards, hand pointing along AIM.forward.
  function solveArm(S, target, k) {
    const sh = J['shoulder' + S], el = J['elbow' + S], wr = J['wrist' + S], side = S === 'L' ? 1 : -1;
    const Sp = sh.position, d0 = target.clone().sub(Sp), dist = Math.min(d0.length(), (UPPER + LOWER) * 0.999);
    const dir = d0.normalize();
    const pole = new THREE.Vector3(side * 0.6, -1, -0.2).normalize();
    const poleP = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize(); // perpendicular to dir
    const a = Math.acos(THREE.MathUtils.clamp((UPPER * UPPER + dist * dist - LOWER * LOWER) / (2 * UPPER * dist), -1, 1));
    const u = dir.clone().multiplyScalar(Math.cos(a)).add(poleP.clone().multiplyScalar(Math.sin(a))); // upper arm direction
    const E = Sp.clone().add(u.clone().multiplyScalar(UPPER));
    const f = Sp.clone().add(dir.clone().multiplyScalar(dist)).sub(E).normalize();           // forearm direction
    // shoulder frame: -y along the upper arm, +z toward the forearm (so a negative elbow x-rotation bends it there)
    _y.copy(u).negate(); _z.copy(f).sub(u.clone().multiplyScalar(f.dot(u))).normalize(); _x.crossVectors(_y, _z);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    sh.quaternion.slerp(_q, k);
    const bend = Math.acos(THREE.MathUtils.clamp(u.dot(f), -1, 1));
    el.rotation.set(THREE.MathUtils.lerp(el.rotation.x, -bend, k), el.rotation.y * (1 - k), el.rotation.z * (1 - k));
    // wrist: hand (-y) along the aim direction, palm facing in
    el.updateMatrix(); sh.updateMatrix();
    const parentQ = sh.quaternion.clone().multiply(el.quaternion);  // forearm orientation in chest space
    const fwd = AIM.forward.clone().normalize();
    _y.copy(fwd).negate(); _x.set(1, 0, 0).sub(_y.clone().multiplyScalar(_y.x)).normalize(); _z.crossVectors(_x, _y);
    const want = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    wr.quaternion.slerp(parentQ.invert().multiply(want), k);
  }
  const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

  function update(dt) {
    dt = Math.min(dt, 0.1);
    time += dt;
    for (const k of Object.keys(w)) w[k] += ((k === motion ? 1 : 0) - w[k]) * Math.min(1, dt * 6);
    for (const k of Object.keys(pw)) pw[k] += ((k === pose ? 1 : 0) - pw[k]) * Math.min(1, dt * 8);
    const cadence = w.walk * 1.75 + w.run * 2.7 + w.shamble * 0.9; // steps per second (each leg)
    phase += dt * Math.PI * 2 * Math.max(cadence, 0.0001);
    const s = Math.sin(phase), c = Math.cos(phase);
    const amp = w.walk * 1 + w.run * 1.6 + w.shamble * 0.75;
    for (const [k, j] of Object.entries(J)) j.rotation.copy(rest[k]);
    // idle: breathing and a slow weight shift
    const breathe = Math.sin(time * 1.6) * w.idle;
    J.chest.rotation.x = -0.02 * breathe;
    J.chest.scale.set(1 + 0.008 * breathe, 1 + 0.006 * breathe, 1 + 0.012 * breathe);
    J.hips.rotation.z = Math.sin(time * 0.5) * 0.02 * w.idle;
    J.head.rotation.y = Math.sin(time * 0.37) * 0.12 * w.idle;
    J.head.rotation.x = Math.sin(time * 0.23) * 0.03 * w.idle;
    // gait: legs swing opposite, knees bend on the forward swing, arms counter-swing
    J.hipL.rotation.x = -s * 0.42 * amp;
    J.hipR.rotation.x = s * 0.42 * amp;
    J.kneeL.rotation.x = Math.max(0, c) * 0.75 * amp + 0.05 * amp;
    J.kneeR.rotation.x = Math.max(0, -c) * 0.75 * amp + 0.05 * amp;
    J.ankleL.rotation.x = -Math.max(0, -s) * 0.25 * amp;
    J.ankleR.rotation.x = -Math.max(0, s) * 0.25 * amp;
    const armSwing = 1 - w.shamble;
    J.shoulderL.rotation.x = s * 0.38 * amp * armSwing;
    J.shoulderR.rotation.x = -s * 0.38 * amp * armSwing;
    J.elbowL.rotation.x = -(0.25 + 0.15 * Math.max(0, s)) * amp * armSwing - 0.12 * w.idle;
    J.elbowR.rotation.x = -(0.25 + 0.15 * Math.max(0, -s)) * amp * armSwing - 0.12 * w.idle;
    J.chest.rotation.y = -s * 0.08 * amp;
    J.hips.rotation.y = s * 0.06 * amp;
    J.chest.rotation.x += 0.12 * w.run;
    hips.position.y = hipsRestY + (Math.abs(c) * 0.02 - 0.012) * amp; // bob: lowest when the legs pass each other
    // shamble (zombie gait): hunched, head lolling, one leg dragging, lurching from side to side
    if (w.shamble > 0.01) {
      const k = w.shamble;
      J.chest.rotation.x += 0.32 * k; J.hips.rotation.x += 0.08 * k;
      J.neck.rotation.x += -0.15 * k; J.head.rotation.z += (0.25 + Math.sin(time * 0.8) * 0.1) * k;
      J.hips.rotation.z += s * 0.09 * k; J.chest.rotation.z += -s * 0.07 * k;
      J.kneeR.rotation.x += 0.15 * k; J.ankleR.rotation.x += 0.35 * k;  // dragging foot
      J.hipR.rotation.x *= 1 - 0.45 * k;
      hips.position.y -= 0.04 * k;
    }
    // arm poses
    if (pw.reach > 0.01) { // both arms reaching forward, fingers grasping (classic zombie)
      const k = pw.reach, sway = Math.sin(time * 1.7) * 0.12;
      J.shoulderL.rotation.x += (-1.25 + sway) * k; J.shoulderR.rotation.x += (-1.2 - sway) * k;
      J.shoulderL.rotation.z += -0.06 * k; J.shoulderR.rotation.z += 0.06 * k;
      J.elbowL.rotation.x += -0.25 * k; J.elbowR.rotation.x += -0.3 * k;
    }
    if (pw.aim > 0.01) { // two-handed weapon stance, solved with IK: right hand on the grip, left hand under the barrel
      const k = pw.aim;
      solveArm('R', AIM.grip, k); solveArm('L', AIM.fore, k);
      J.head.rotation.y = THREE.MathUtils.lerp(J.head.rotation.y, 0.05, k);
    }
    // custom pose layer (creature variants, injuries): api.modify(joints, { time, phase, weights, dt, hips })
    if (api.modify) api.modify(J, { time, phase, weights: w, dt, hips, dead });
    // keep the lowest foot planted on the ground (poses like the hunched shamble would otherwise sink it)
    if (!dead) {
      body.updateMatrixWorld(true);
      const lo = Math.min(footY('L'), footY('R'));
      hips.position.y -= (lo - footRest) / scale;
    }
    // one-shot actions
    if (action) {
      action.t += dt;
      const t = Math.min(1, action.t / action.dur), up = Math.sin(Math.PI * t);
      if (action.name === 'attack') { // two-armed lunge and claw (zombie)
        J.chest.rotation.x += 0.35 * up; J.shoulderL.rotation.x += -1.0 * up; J.shoulderR.rotation.x += -1.0 * up;
        J.shoulderL.rotation.z += -0.3 * up; J.shoulderR.rotation.z += 0.3 * up; J.head.rotation.x += -0.2 * up;
      } else if (action.name === 'punch') { // right jab
        const jab = t < 0.35 ? ease(t / 0.35) : 1 - ease((t - 0.35) / 0.65);
        J.shoulderR.rotation.x += -1.45 * jab; J.elbowR.rotation.x = THREE.MathUtils.lerp(J.elbowR.rotation.x, -0.05, jab);
        J.chest.rotation.y += -0.35 * jab;
      } else if (action.name === 'swing') { // melee weapon swing from high right to low left
        const a = t < 0.3 ? -ease(t / 0.3) : -1 + ease((t - 0.3) / 0.7) * 2;
        J.shoulderR.rotation.x += -1.6 + Math.abs(a) * 0.4; J.shoulderR.rotation.z += 0.6 * a; J.chest.rotation.y += 0.5 * a;
      } else if (action.name === 'hit') { // flinch back
        J.chest.rotation.x += -0.3 * up; J.head.rotation.x += -0.35 * up; J.shoulderL.rotation.x += 0.3 * up; J.shoulderR.rotation.x += 0.3 * up;
      } else if (action.name === 'die') { // fall onto the back
        const f = ease(t);
        body.rotation.x = -Math.PI / 2 * f;
        body.position.y = 0.14 * scale * f;
        J.shoulderL.rotation.z += -0.8 * f; J.shoulderR.rotation.z += 0.8 * f; J.head.rotation.y += 0.5 * f;
      }
      if (action.t >= action.dur) {
        const done = action.onDone, name = action.name;
        action = name === 'die' ? { ...action, t: action.dur } : null; // stay down when dead
        if (done && name !== 'die') done(); else if (done && !action.fired) { action.fired = true; done(); }
      }
    }
  }

  const api = {
    modify: null,
    root, joints: J, materials: M, height: 1.75 * scale,
    setMotion(m) { if (m in w && !dead) motion = m; },
    get motion() { return motion; },
    // Arm pose layered on the motion: 'aim' (two-handed weapon aim), 'reach' (arms forward), or null.
    setPose(p) { pose = p in pw ? p : null; },
    // One-shot animation: 'attack' (zombie claw), 'punch', 'swing' (melee weapon), 'hit' (flinch), 'die'.
    play(name, onDone) {
      if (dead || !(name in ACTIONS)) return false;
      if (name === 'die') { dead = true; motion = 'idle'; pose = null; }
      action = { name, t: 0, dur: ACTIONS[name], onDone };
      return true;
    },
    get busy() { return !!action && action.name !== 'die'; },
    get dead() { return dead; },
    // Hand attachment point for weapons/tools: hero.hand('R').add(gun)
    hand(side = 'R') { return J['wrist' + side]; },
    aimPose: AIM,
    update,
  };
  return api;
}

// A zombie: the same rig with decayed skin, torn bloody clothes, pale eyes, a shambling gait and reaching arms.
// Options are the same as createHumanoid (override any). Call z.update(dt) every frame like a humanoid.
export function createZombie(options = {}) {
  const rnd = mulberry(options.seed ?? Math.floor(Math.random() * 1e6));
  const skins = [0x8a9a7a, 0x9aa088, 0x7d8b6e, 0xa3a08a, 0x8c8f80];
  const shirts = [0x5a5a52, 0x6b4a3a, 0x3e4a5a, 0x7a7060, 0x4a3a3a, 0x8a8478];
  const pants = [0x2e3440, 0x3a3328, 0x4a4438, 0x2a2a2a];
  const z = createHumanoid({
    skin: skins[Math.floor(rnd() * skins.length)], shirt: shirts[Math.floor(rnd() * shirts.length)], pants: pants[Math.floor(rnd() * pants.length)],
    hair: 0x2a2418, eyes: 0xd8d4b0, lips: 0x5a4a48, hairStyle: rnd() < 0.3 ? 'bald' : 'short', physique: rnd() < 0.25 ? 'heavy' : 'average', ...options,
  });
  const M = z.materials;
  M.skin.roughness = 0.8; M.skin.sheen = 0; M.shirt.roughness = 1; M.pants.roughness = 1;
  M.iris.emissive = new THREE.Color(0x30301a);
  // grime, wounds and blood stains: dark patches pressed onto the clothes and skin
  const blood = new THREE.MeshStandardMaterial({ color: 0x4a0e0a, roughness: 0.45 });
  const grime = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 1 });
  const spots = [['chest', 0, 0.06, 0.12], ['chest', 0.09, 0.0, 0.11], ['hips', -0.06, 0.2, 0.1], ['hips', 0.05, 0.05, 0.11], ['chest', -0.1, 0.08, -0.11]];
  for (const [j, x, y, zz] of spots) {
    if (rnd() < 0.35) continue;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), rnd() < 0.6 ? blood : grime);
    m.scale.set(0.02 + rnd() * 0.035, 0.02 + rnd() * 0.045, 0.006);
    m.position.set(x, y, zz); m.rotation.z = rnd() * Math.PI;
    if (zz < 0) m.rotation.y = Math.PI;
    z.joints[j].add(m);
  }
  z.isZombie = true;
  z.setMotion('shamble');
  z.setPose('reach');
  return z;
}

function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function buildHead(head, M, hairStyle, mesh) {
  // skull + jaw: one ellipsoid, sculpted so the jaw narrows to a chin and the cheeks soften
  const RX = 0.077, RY = 0.112, RZ = 0.094;
  const geo = new THREE.SphereGeometry(1, 48, 36);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) {
      const t = Math.pow(-y, 1.3);
      x *= 1 - 0.38 * t;                 // jaw narrows toward the chin
      if (z > 0) z *= 1 - 0.10 * t;      // chin slightly back
      if (z < 0) z *= 1 - 0.45 * t;      // under the skull, tucks into the neck
    }
    if (y > 0.2 && z > 0) z *= 1 - 0.07 * (y - 0.2); // forehead slopes back a little
    if (z > 0.55 && Math.abs(y) < 0.35) z *= 0.985;  // flatter face plane
    p.setXYZ(i, x * RX, y * RY, z * RZ);
  }
  geo.computeVertexNormals();
  mesh(geo, M.skin, head);
  // surface z of the (unsculpted) face at x, y — used to seat features on the skin
  const faceZ = (x, y) => RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2)) * 0.985;

  // eyes: eyeball + iris + pupil, set slightly into the head, with upper lids
  for (const side of [1, -1]) {
    const ex = 0.031 * side, ey = 0.012;
    const ez = faceZ(ex, ey) - 0.0118; // set into the socket
    const eye = new THREE.Group(); eye.position.set(ex, ey, ez); head.add(eye);
    eye.add(new THREE.Mesh(new THREE.SphereGeometry(0.0125, 20, 14), M.white));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 10).scale(1, 1, 0.35), M.iris); iris.position.z = 0.0118; eye.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 12, 8).scale(1, 1, 0.4), M.pupil); pupil.position.z = 0.0136; eye.add(pupil);
    // upper eyelid (skin shell covering the top of the eyeball) and lower lid
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0136, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), M.skin);
    lid.rotation.x = 0.35; eye.add(lid);
    const low = new THREE.Mesh(new THREE.SphereGeometry(0.0132, 20, 8, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28), M.skin);
    low.rotation.x = -0.2; eye.add(low);
    // eyebrow
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.026, 4, 8).rotateZ(Math.PI / 2), M.brow);
    brow.position.set(0.033 * side, 0.036, faceZ(0.033, 0.036) + 0.002);
    brow.rotation.set(-0.25, 0.25 * side, -0.12 * side);
    brow.scale.set(1, 0.7, 0.8);
    head.add(brow);
    // ear
    const ear = new THREE.Mesh(ellipsoid(0.011, 0.027, 0.018), M.skin);
    ear.position.set(RX * 0.97 * side, 0.0, -0.004); ear.rotation.y = 0.35 * side; head.add(ear);
    const lobe = new THREE.Mesh(ellipsoid(0.007, 0.009, 0.007), M.skin); lobe.position.set(RX * 0.97 * side, -0.022, 0.0); head.add(lobe);
  }
  // nose: bridge, tip and nostril wings
  const nz = faceZ(0, -0.01);
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0056, 0.022, 6, 12), M.skin);
  bridge.position.set(0, -0.006, nz - 0.001); bridge.rotation.x = -0.38; bridge.scale.set(1, 1, 1.2); head.add(bridge);
  mesh(new THREE.SphereGeometry(0.0092, 16, 12).scale(1, 0.85, 0.95), M.skin, head, 0, -0.022, nz + 0.0055);
  for (const side of [1, -1]) mesh(new THREE.SphereGeometry(0.0064, 14, 10).scale(1, 0.8, 1), M.skin, head, 0.0095 * side, -0.025, nz + 0.0005);
  // mouth: upper and lower lip with a dark line between
  const mz = faceZ(0, -0.054);
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0038, 0.022, 4, 12).rotateZ(Math.PI / 2), M.lips);
  upperLip.position.set(0, -0.049, mz - 0.0015); upperLip.scale.set(1, 0.75, 0.8); head.add(upperLip);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0046, 0.017, 4, 12).rotateZ(Math.PI / 2), M.lips);
  lowerLip.position.set(0, -0.0565, mz - 0.0025); lowerLip.scale.set(1, 0.8, 0.8); head.add(lowerLip);

  // hair
  if (hairStyle !== 'bald') {
    const long = hairStyle === 'long';
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * (long ? 0.62 : 0.5)), M.hair);
    cap.scale.set(RX * 1.09, RY * 1.07, RZ * 1.1);
    cap.rotation.x = -0.55; // hairline high at the front, low at the back
    cap.position.set(0, 0.006, -0.006);
    head.add(cap);
    // sideburns / back of the head
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, Math.PI * 1.12, Math.PI * 0.76, Math.PI * 0.3, Math.PI * (long ? 0.55 : 0.32)), M.hair);
    back.scale.set(RX * 1.06, RY * 1.03, RZ * 1.06); back.rotation.y = 0; head.add(back);
    if (long) {
      const fall = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 8, 20), M.hair);
      fall.scale.set(1.05, 1, 0.45); fall.position.set(0, -0.1, -0.06); head.add(fall);
    }
  }
}

function buildHand(wrist, side, skin, mesh) {
  // Relaxed hand: palm faces the thigh (inward), fingers slightly curled, thumb in front.
  const hand = new THREE.Group(); wrist.add(hand);
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.04, 6, 12), skin);
  palm.scale.set(0.42, 1, 1); palm.position.y = -0.045; hand.add(palm);
  const fingers = [[0.019, 0.044, 0.0078], [0.0065, 0.05, 0.0082], [-0.0065, 0.047, 0.008], [-0.019, 0.037, 0.007]]; // index .. pinky (front to back)
  for (const [fz, len, r] of fingers) {
    const f = new THREE.Group(); f.position.set(0, -0.082, fz); f.rotation.z = -0.3 * side; hand.add(f);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.5, 4, 8), skin); a.position.y = -len * 0.28; f.add(a);
    const tip = new THREE.Group(); tip.position.y = -len * 0.55; tip.rotation.z = -0.45 * side; f.add(tip);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.92, len * 0.38, 4, 8), skin); b.position.y = -len * 0.22; tip.add(b);
  }
  const thumb = new THREE.Group(); thumb.position.set(-0.006 * side, -0.035, 0.026); thumb.rotation.set(-0.45, 0, -0.35 * side); hand.add(thumb);
  const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.032, 4, 8), skin); t.position.y = -0.025; thumb.add(t);
}
