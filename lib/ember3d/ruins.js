// Ember3D Â· ruins.js â€” a procedural ruined town for post-apocalyptic games, entirely in code:
// cracked roads with lane markings, sidewalks, broken multi-storey buildings (jagged tops, dark and boarded
// windows, rubble), wrecked cars, chain-link fences, sandbag and plank barricades, bent streetlamps and debris.
// Everything is merged per material (a handful of draw calls) and comes with colliders for controller.js / ai.js.
// Usage:
//   import { createRuins, createCar } from './lib/ember3d/ruins.js';
//   const town = createRuins({ seed: 7, blocks: 3 });       // 3 x 3 city blocks around the origin
//   scene.add(town.group);
//   const colliders = town.colliders;                         // pass to CharacterController and EnemyManager
//   gun.update(dt, enemyTargets(enemies), town.blockers);    // cheap invisible boxes that stop bullets
//   town.spawnPoints  -> road positions for zombies;  town.lootPoints -> spots beside buildings for pickups
//   town.fires        -> spots for burning-wreck particles;  town.playerStart -> a clear spot near the middle
//   town.groundAt(x, z) -> 0 on roads, 0.12 on sidewalks/lots: pass it to the controller, AI and camera. Size: town.halfSize metres from the centre to the edge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

// ---------- procedural textures (canvas, no image files) ----------
function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function speckle(g, s, n, colors, rnd, rMax = 2) { for (let i = 0; i < n; i++) { g.fillStyle = colors[Math.floor(rnd() * colors.length)]; g.globalAlpha = 0.15 + rnd() * 0.35; const r = 0.5 + rnd() * rMax; g.fillRect(rnd() * s, rnd() * s, r, r); } g.globalAlpha = 1; }
function concreteTex(rnd) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b9b5ac'; g.fillRect(0, 0, s, s);
    speckle(g, s, 5000, ['#8d8a83', '#cfcbc2', '#a39f96', '#6f6c66'], rnd);
    for (let i = 0; i < 7; i++) { // rain streaks / grime
      const x = rnd() * s, w = 4 + rnd() * 16, grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, 'rgba(40,36,30,0.13)'); grad.addColorStop(1, 'rgba(40,36,30,0)');
      g.fillStyle = grad; g.fillRect(x, rnd() * 40, w, s);
    }
    g.strokeStyle = 'rgba(30,28,25,0.5)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { g.beginPath(); let x = rnd() * s, y = rnd() * s; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 30; y += rnd() * 20; g.lineTo(x, y); } g.stroke(); }
  });
}
function asphaltTex(rnd) {
  return canvasTex(512, (g, s) => {
    g.fillStyle = '#3c3c3e'; g.fillRect(0, 0, s, s);
    speckle(g, s, 18000, ['#2a2a2c', '#4e4e50', '#58564f', '#1f1f20'], rnd, 2.5);
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(20,20,20,${0.15 + rnd() * 0.2})`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 20 + rnd() * 60, 10 + rnd() * 40, rnd() * 3, 0, 7); g.fill(); } // patches / oil
    g.strokeStyle = 'rgba(15,15,15,0.85)';
    for (let i = 0; i < 12; i++) { // cracks
      g.lineWidth = 1 + rnd() * 2; g.beginPath(); let x = rnd() * s, y = rnd() * s; g.moveTo(x, y);
      for (let k = 0; k < 12; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke();
    }
  });
}
function fenceTex() {
  return canvasTex(64, (g, s) => {
    g.clearRect(0, 0, s, s); g.strokeStyle = '#9aa0a2'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.moveTo(-s / 2, s / 2); g.lineTo(s / 2, -s / 2); g.stroke();
  });
}
function dirtTex(rnd) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#857660'; g.fillRect(0, 0, s, s);
    speckle(g, s, 9000, ['#6a5d4a', '#9a8a70', '#5e6a44', '#77874e', '#a09078'], rnd, 3);
  });
}

// ---------- geometry builder: collects transformed pieces per material, then merges ----------
class Builder {
  constructor() { this.parts = {}; }
  add(key, geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, color = 0xffffff } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    (this.parts[key] ||= []).push(g);
  }
  build(materials, group) {
    for (const [key, list] of Object.entries(this.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[key]);
      mesh.castShadow = key !== 'road' && key !== 'walk' && key !== 'dirt' && key !== 'paint'; mesh.receiveShadow = true;
      mesh.name = 'ruins-' + key; group.add(mesh);
    }
  }
}
// box whose UVs are in metres / tile, so textures keep the same scale on every size of box
function tiledBox(w, h, d, tile = 3) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return g;
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const SLAB = 0.12; // sidewalk / lot height above the road

// ---------- props ----------
// A wrecked car into a Builder (or alone with createCar). Returns its box collider.
function addCar(B, rnd, x, z, ry, { flipped = false } = {}) {
  const paints = [0x7a2a22, 0x2c4a6a, 0x8a8a80, 0x3a5a3a, 0xb0a070, 0x40403c, 0x6a5a4a];
  const paint = paints[Math.floor(rnd() * paints.length)];
  const L = 4.3, W = 1.8, cs = Math.cos(ry), sn = Math.sin(ry);
  const at = (lx, ly, lz) => ({ x: x + lx * cs + lz * sn, y: ly, z: z - lx * sn + lz * cs });
  const roll = flipped ? Math.PI : 0, lift = flipped ? 1.45 : 0;
  const yv = y => flipped ? lift - y : y;
  const put = (key, geo, lx, ly, lz, sx, sy, sz, color, extra = {}) => B.add(key, geo, { ...at(lx, yv(ly), lz), ry, rz: roll + (extra.rz || 0), rx: extra.rx || 0, sx, sy, sz, color });
  put('car', unitBox, 0, 0.62, 0, W, 0.55, L, paint);                                 // body
  put('car', unitBox, 0, 0.82, 1.55, W * 0.96, 0.16, 1.1, paint, { rx: 0.06 });     // hood
  put('car', unitBox, 0, 1.18, -0.25, W * 0.86, 0.5, 2.0, paint);                    // cabin
  put('glass', unitBox, 0, 1.18, -0.25, W * 0.88, 0.38, 1.9, 0x111417);             // windows (dark/broken)
  put('rust', unitBox, 0, 0.95, 0.9, W * 0.97, 0.06, 0.6, 0x5a3218);                 // rust patches
  put('rust', unitBox, W / 2, 0.6, -1.2, 0.02, 0.3, 0.9, 0x5a3218);
  put('car', unitBox, 0, 0.5, L / 2, W, 0.25, 0.08, 0x2a2a2a);                       // bumpers
  put('car', unitBox, 0, 0.5, -L / 2, W, 0.25, 0.08, 0x2a2a2a);
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  for (const [wx, wz] of [[-1, 1.35], [1, 1.35], [-1, -1.35], [1, -1.35]]) {
    if (rnd() < 0.2) continue; // missing wheel
    put('tire', wheel, wx * (W / 2 - 0.05), 0.34, wz, 1, 1, 1, 0x1a1a1a, { rz: Math.PI / 2 });
  }
  return { x, z, hw: W / 2 + 0.05, hd: L / 2 + 0.05, rot: ry };
}

export function createCar(seed = 1) {
  const B = new Builder(), group = new THREE.Group();
  const collider = addCar(B, mulberry32(seed), 0, 0, 0);
  B.build(sharedMaterials(mulberry32(seed)), group);
  return { group, collider };
}

let _mats = null;
function sharedMaterials(rnd) {
  if (_mats) return _mats;
  const concrete = concreteTex(rnd), asphalt = asphaltTex(rnd), dirt = dirtTex(rnd), fence = fenceTex();
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
  return (_mats = {
    concrete: std({ map: concrete }),
    road: std({ map: asphalt, roughness: 0.95 }),
    walk: std({ map: concrete, roughness: 0.95 }),
    dirt: std({ map: dirt, roughness: 1 }),
    paint: std({ roughness: 0.8 }),
    window: std({ roughness: 0.3, metalness: 0.2 }),
    wood: std({ roughness: 0.85 }),
    car: std({ roughness: 0.6, metalness: 0.35 }),
    glass: std({ roughness: 0.15, metalness: 0.5 }),
    rust: std({ roughness: 1 }),
    tire: std({ roughness: 0.95 }),
    metal: std({ roughness: 0.5, metalness: 0.7 }),
    fence: new THREE.MeshStandardMaterial({ map: fence, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.6, vertexColors: true }),
    sand: std({ map: dirt, roughness: 1 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc870, emissiveIntensity: 2.5, vertexColors: true }),
  });
}

// ---------- the town ----------
export function createRuins({ seed = 1, blocks = 3, blockSize = 30, roadWidth = 11, floorHeight = 3.2, maxFloors = 5, lamps = 4 } = {}) {
  const rnd = mulberry32(seed);
  const R = (a, b) => a + rnd() * (b - a);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const B = new Builder(), group = new THREE.Group(); group.name = 'ruins';
  const colliders = [], blockerBoxes = [], spawnPoints = [], lootPoints = [], fires = [], lights = [];
  const pitch = blockSize + roadWidth, half = blocks * pitch / 2 + roadWidth / 2;
  const walk = 2.2; // sidewalk width
  const collide = (c, h = 3) => { colliders.push(c); blockerBoxes.push({ ...c, h }); };

  // ground: asphalt everywhere, with a margin of dirt around the town
  B.add('dirt', new THREE.PlaneGeometry(1, 1).scale(1, 1, 1), { rx: -Math.PI / 2, sx: half * 2 + 80, sy: half * 2 + 80, y: -0.02 });
  scaleUV(B.parts.dirt.at(-1), (half * 2 + 80) / 6);
  const road = new THREE.PlaneGeometry(half * 2, half * 2); scaleUV(road, half * 2 / 12);
  B.add('road', road, { rx: -Math.PI / 2, y: 0 });

  // lane markings on every road line (faded, broken dashes)
  for (let i = 0; i <= blocks; i++) {
    const c = -half + roadWidth / 2 + i * pitch;
    for (let t = -half + 2; t < half - 2; t += 4.5) {
      if (rnd() < 0.3) continue;
      const len = R(1.4, 2.2);
      B.add('paint', unitBox, { x: c, y: 0.012, z: t, sx: 0.15, sy: 0.01, sz: len, color: 0xd8c870 });
      B.add('paint', unitBox, { x: t, y: 0.012, z: c, sx: len, sy: 0.01, sz: 0.15, color: 0xd8c870 });
    }
    for (let k = 0; k < blocks * 2; k++) spawnPoints.push(new THREE.Vector3(c + R(-3, 3), 0, -half + R(5, half * 2 - 5)), new THREE.Vector3(-half + R(5, half * 2 - 5), 0, c + R(-3, 3)));
  }

  for (let bx = 0; bx < blocks; bx++) for (let bz = 0; bz < blocks; bz++) {
    const x0 = -half + roadWidth + bx * pitch, z0 = -half + roadWidth + bz * pitch; // block corner
    const cx = x0 + blockSize / 2, cz = z0 + blockSize / 2;
    // sidewalk slab and curb
    B.add('walk', tiledBox(blockSize, 0.12, blockSize, 2), { x: cx, y: 0.06, z: cz, color: 0xb0aca2 });
    const centre = bx === Math.floor(blocks / 2) && bz === Math.floor(blocks / 2);
    const inner = blockSize - walk * 2;
    if (centre) { // the centre block is an open plaza: a safe-ish start with barricades
      B.add('dirt', new THREE.PlaneGeometry(inner, inner), { x: cx, y: 0.125, z: cz, rx: -Math.PI / 2 });
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + R(-0.2, 0.2), r = inner * 0.32;
        addSandbags(B, rnd, cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + Math.PI / 2, collide);
      }
      lootPoints.push(new THREE.Vector3(cx + 2, 0.12, cz + 2), new THREE.Vector3(cx - 3, 0.12, cz - 1));
      continue;
    }
    // split the block into 1-4 lots
    const lots = [];
    const split = pick(['one', 'two', 'two', 'four']);
    if (split === 'one') lots.push([x0 + walk, z0 + walk, inner, inner]);
    else if (split === 'two') { const a = R(0.4, 0.6) * inner; rnd() < 0.5 ? lots.push([x0 + walk, z0 + walk, a, inner], [x0 + walk + a, z0 + walk, inner - a, inner]) : lots.push([x0 + walk, z0 + walk, inner, a], [x0 + walk, z0 + walk + a, inner, inner - a]); }
    else { const a = inner / 2; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lots.push([x0 + walk + i * a, z0 + walk + j * a, a, a]); }
    for (const [lx, lz, lw, ld] of lots) {
      const kind = rnd();
      if (kind < 0.18) { // empty lot: dirt, rubble, a fence
        B.add('dirt', new THREE.PlaneGeometry(lw, ld), { x: lx + lw / 2, y: 0.125, z: lz + ld / 2, rx: -Math.PI / 2 });
        for (let k = 0; k < 6; k++) addRubble(B, rnd, lx + R(1, lw - 1), lz + R(1, ld - 1), R(0.6, 1.6));
        addFence(B, rnd, lx + 0.3, lz + 0.3, lx + lw - 0.3, lz + 0.3, collide);
        if (rnd() < 0.5) addFence(B, rnd, lx + 0.3, lz + ld - 0.3, lx + lw - 0.3, lz + ld - 0.3, collide);
        lootPoints.push(new THREE.Vector3(lx + lw / 2, 0.12, lz + ld / 2));
        continue;
      }
      addBuilding(B, rnd, lx + 1, lz + 1, lw - 2, ld - 2, kind < 0.32 ? 1 : Math.floor(R(1, maxFloors + 1)), floorHeight, collide, lootPoints);
    }
  }

  // wrecked cars on the roads, some piled into blockades, a few burning
  const roadLines = []; for (let i = 0; i <= blocks; i++) roadLines.push(-half + roadWidth / 2 + i * pitch);
  for (let n = 0; n < blocks * blocks * 3; n++) {
    const alongX = rnd() < 0.5, line = pick(roadLines), t = R(-half + 6, half - 6);
    const x = alongX ? t : line + R(-3, 3), z = alongX ? line + R(-3, 3) : t;
    if (Math.hypot(x, z) < 9) continue; // keep the start area clear
    const ry = (alongX ? Math.PI / 2 : 0) + R(-0.5, 0.5) + (rnd() < 0.5 ? Math.PI : 0);
    const c = addCar(B, rnd, x, z, ry, { flipped: rnd() < 0.12 }); collide(c, 1.5);
    if (rnd() < 0.15) fires.push(new THREE.Vector3(x, 1.0, z));
  }
  // debris on roads and sidewalks
  for (let n = 0; n < blocks * blocks * 25; n++) {
    const x = R(-half, half), z = R(-half, half);
    const r = rnd();
    if (r < 0.35) addRubble(B, rnd, x, z, R(0.2, 0.6));
    else if (r < 0.5) { B.add('tire', new THREE.TorusGeometry(0.3, 0.12, 8, 14), { x, y: 0.12, z, rx: Math.PI / 2, color: 0x1c1c1c }); }
    else if (r < 0.65) { // barrel
      const col = pick([0x7a2a1a, 0x2a4a7a, 0x5a5a3a]);
      const tipped = rnd() < 0.4;
      B.add('metal', new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12), tipped ? { x, y: 0.3, z, rz: Math.PI / 2, ry: R(0, 6), color: col } : { x, y: 0.45, z, color: col });
      if (!tipped) colliders.push({ x, z, radius: 0.35 });
    } else if (r < 0.85) { B.add('tire', new THREE.SphereGeometry(0.3, 8, 6), { x, y: 0.18, z, sy: 0.65, sx: R(0.8, 1.3), color: 0x151515 }); } // trash bag
    else B.add('paint', unitBox, { x, y: 0.015, z, sx: R(0.2, 0.4), sy: 0.01, sz: R(0.25, 0.35), ry: R(0, 6), color: 0xd8d4c8 }); // paper
  }
  // streetlamps along the sidewalks (a few still lit)
  let lit = 0;
  for (let bx = 0; bx < blocks; bx++) for (let bz = 0; bz < blocks; bz++) {
    const x0 = -half + roadWidth + bx * pitch, z0 = -half + roadWidth + bz * pitch;
    for (const [x, z, face] of [[x0 + 0.6, z0 + blockSize / 2, -Math.PI / 2], [x0 + blockSize - 0.6, z0 + blockSize / 2, Math.PI / 2], [x0 + blockSize / 2, z0 + 0.6, Math.PI], [x0 + blockSize / 2, z0 + blockSize - 0.6, 0]]) {
      if (rnd() < 0.35) continue;
      const on = lit < lamps && rnd() < 0.5; if (on) lit++;
      addLamp(B, rnd, x, z, face, on, lights);
      colliders.push({ x, z, radius: 0.18 });
    }
  }

  B.build(sharedMaterials(rnd), group);
  for (const l of lights) group.add(l);

  // invisible boxes for bullets (fast raycasts) + the ground plane
  const blockers = new THREE.Group(); blockers.name = 'ruins-blockers';
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  for (const b of blockerBoxes) {
    const m = new THREE.Mesh(unitBox, hidden);
    m.scale.set(b.hw * 2, b.h, b.hd * 2); m.position.set(b.x, b.h / 2, b.z); m.rotation.y = b.rot || 0; blockers.add(m);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(half * 4, half * 4), hidden); ground.rotation.x = -Math.PI / 2; blockers.add(ground);
  group.add(blockers); blockers.updateMatrixWorld(true);

  return {
    group, colliders, blockers: blockers.children, spawnPoints, lootPoints, fires, lights, halfSize: half,
    // ground height: blocks (sidewalks, lots, plaza) are raised 0.12 m above the road
    playerStart: new THREE.Vector3(0, SLAB, 0),
    groundAt: (x, z) => {
      const lx = x + half - roadWidth, lz = z + half - roadWidth;
      if (lx < 0 || lz < 0) return 0;
      const ix = Math.floor(lx / pitch), iz = Math.floor(lz / pitch);
      return ix < blocks && iz < blocks && lx - ix * pitch < blockSize && lz - iz * pitch < blockSize ? SLAB : 0;
    },
  };
}

function scaleUV(g, k) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); }

function addRubble(B, rnd, x, z, size) {
  const n = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const s = size * (0.3 + rnd() * 0.7);
    B.add('concrete', new THREE.DodecahedronGeometry(1, 0), { x: x + (rnd() - 0.5) * size * 1.5, y: s * 0.3, z: z + (rnd() - 0.5) * size * 1.5, sx: s, sy: s * (0.4 + rnd() * 0.4), sz: s * (0.6 + rnd() * 0.6), ry: rnd() * 6, rx: rnd(), color: 0x9a968c });
  }
  if (size > 0.8 && rnd() < 0.6) { // rebar sticking out
    for (let i = 0; i < 3; i++) B.add('rust', new THREE.CylinderGeometry(0.015, 0.015, 1.2, 4), { x: x + (rnd() - 0.5), y: 0.5, z: z + (rnd() - 0.5), rx: (rnd() - 0.5) * 1.2, rz: (rnd() - 0.5) * 1.2, color: 0x5a3a24 });
  }
}

function addBuilding(B, rnd, x, z, w, d, floors, fh, collide, lootPoints) {
  const tints = [0xd8d0c0, 0xc0b8a8, 0xb8a890, 0xa89888, 0xc8c0b0, 0x9a8f80, 0xb09078];
  const tint = tints[Math.floor(rnd() * tints.length)];
  const cx = x + w / 2, cz = z + d / 2, H = floors * fh;
  const collapsed = rnd() < 0.3;
  // solid core up to the last full floor
  const full = collapsed ? Math.max(1, floors - 1) * fh * 0.85 : H;
  B.add('concrete', tiledBox(w, full, d), { x: cx, y: full / 2 + 0.12, z: cz, color: tint });
  // broken top: columns of uneven height along each edge (jagged silhouette)
  const top = full + 0.12, seg = 2.2;
  const jag = (px, pz, len, alongX) => {
    const n = Math.max(1, Math.round(len / seg)), sl = len / n;
    for (let i = 0; i < n; i++) {
      const hh = collapsed ? (rnd() < 0.35 ? 0 : rnd() * fh * 1.2) : (rnd() < 0.12 ? 0 : 0.6 + rnd() * 0.5);
      if (hh <= 0.05) continue;
      const off = -len / 2 + sl * (i + 0.5);
      B.add('concrete', tiledBox(alongX ? sl * 0.98 : 0.35, hh, alongX ? 0.35 : sl * 0.98), { x: px + (alongX ? off : 0), y: top + hh / 2, z: pz + (alongX ? 0 : off), color: tint });
    }
  };
  jag(cx, z + 0.17, w, true); jag(cx, z + d - 0.17, w, true); jag(x + 0.17, cz, d, false); jag(x + w - 0.17, cz, d, false);
  // floor ledges
  for (let f = 1; f < Math.ceil(full / fh); f++) {
    const y = f * fh + 0.12;
    B.add('concrete', unitBox, { x: cx, y, z: cz, sx: w + 0.16, sy: 0.18, sz: d + 0.16, color: 0x8a857c });
  }
  // windows on every facade: dark glass, some boarded up, storefront openings at street level
  const faces = [[cx, z - 0.02, w, 0], [cx, z + d + 0.02, w, Math.PI], [x - 0.02, cz, d, Math.PI / 2], [x + w + 0.02, cz, d, -Math.PI / 2]];
  for (const [fx, fz, len, ry] of faces) {
    const along = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
    const n = Math.max(1, Math.floor(len / 3));
    for (let f = 0; f < Math.floor(full / fh); f++) {
      for (let i = 0; i < n; i++) {
        const off = -len / 2 + (len / n) * (i + 0.5);
        const px = fx + along.x * off, pz = fz + along.z * off;
        if (f === 0) { // ground floor: wide dark storefronts / doorways
          if (rnd() < 0.7) B.add('window', unitBox, { x: px, y: 1.45, z: pz, ry, sx: Math.min(2.4, len / n - 0.5), sy: 2.4, sz: 0.06, color: 0x0b0c0e });
          continue;
        }
        const y = f * fh + 1.7;
        const r = rnd();
        if (r < 0.12) continue; // bricked-in
        B.add('window', unitBox, { x: px, y, z: pz, ry, sx: 1.2, sy: 1.5, sz: 0.06, color: r < 0.3 ? 0x050505 : 0x1a2026 });
        if (r > 0.85) for (let k = 0; k < 3; k++) B.add('wood', unitBox, { x: px, y: y - 0.45 + k * 0.45, z: pz, ry, rz: (rnd() - 0.5) * 0.3, sx: 1.4, sy: 0.16, sz: 0.09, color: 0x6a5238 });
      }
    }
  }
  // rubble spilling out at the base
  const piles = collapsed ? 6 : 2;
  for (let i = 0; i < piles; i++) {
    const side = Math.floor(rnd() * 4), t = rnd();
    const px = side < 2 ? x + t * w : side === 2 ? x - 0.8 : x + w + 0.8, pz = side >= 2 ? z + t * d : side === 0 ? z - 0.8 : z + d + 0.8;
    addRubble(B, rnd, px, pz, collapsed ? 1.4 : 0.7);
  }
  collide({ x: cx, z: cz, hw: w / 2, hd: d / 2, rot: 0 }, Math.max(full + 1, 3));
  lootPoints.push(new THREE.Vector3(x - 0.9, 0.12, z + d * rnd()));
}

function addFence(B, rnd, x1, z1, x2, z2, collide) {
  const len = Math.hypot(x2 - x1, z2 - z1), ry = Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2;
  const n = Math.max(1, Math.round(len / 2.5)), h = 2.0;
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.15) continue; // gap
    const t = (i + 0.5) / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, sl = len / n;
    const lean = rnd() < 0.25 ? (rnd() - 0.5) * 0.5 : 0;
    const g = new THREE.PlaneGeometry(sl, h); scaleUV(g, 1); const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * sl / 0.35, uv.getY(k) * h / 0.35);
    B.add('fence', g, { x, y: h / 2 + 0.1, z, ry, rx: 0, rz: 0, color: 0xffffff, ...(lean ? { rx: lean } : {}) });
    const px = x1 + (x2 - x1) * (i / n), pz = z1 + (z2 - z1) * (i / n);
    B.add('metal', new THREE.CylinderGeometry(0.035, 0.035, h + 0.1, 6), { x: px, y: h / 2 + 0.1, z: pz, color: 0x8a9092 });
  }
  collide({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, hw: len / 2, hd: 0.08, rot: ry }, 2.1);
}

function addSandbags(B, rnd, x, z, ry, collide) {
  const len = 3.2, cs = Math.cos(ry), sn = Math.sin(ry);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - (row % 2); i++) {
    const off = -len / 2 + 0.3 + i * 0.55 + (row % 2) * 0.27;
    B.add('sand', new THREE.SphereGeometry(0.5, 10, 6), { x: x + cs * off, y: 0.2 + row * 0.25, z: z - sn * off, ry: ry + (rnd() - 0.5) * 0.2, sx: 0.6, sy: 0.3, sz: 0.4, color: 0xb8a882 });
  }
  collide({ x, z, hw: len / 2, hd: 0.35, rot: ry }, 0.9);
}

function addLamp(B, rnd, x, z, face, on, lights) {
  const bent = !on && rnd() < 0.35, tilt = bent ? (rnd() - 0.5) * 0.5 : 0;
  B.add('metal', new THREE.CylinderGeometry(0.07, 0.1, 6, 8), { x, y: 3, z, rx: tilt, color: 0x4a4e52 });
  const ax = Math.sin(face), az = Math.cos(face), top = 6 - Math.abs(tilt) * 1.5;
  B.add('metal', unitBox, { x: x + ax * 0.7, y: top, z: z + az * 0.7 + tilt * 3, ry: face, sx: 0.08, sy: 0.08, sz: 1.5, color: 0x4a4e52 });
  B.add(on ? 'lamp' : 'metal', unitBox, { x: x + ax * 1.4, y: top - 0.08, z: z + az * 1.4 + tilt * 3, ry: face, sx: 0.3, sy: 0.12, sz: 0.55, color: on ? 0xffffff : 0x2a2a2a });
  if (on) { const l = new THREE.PointLight(0xffc070, 18, 16, 2); l.position.set(x + ax * 1.4, top - 0.4, z + az * 1.4); lights.push(l); }
}
