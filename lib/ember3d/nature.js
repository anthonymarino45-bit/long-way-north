// Ember3D · nature.js — procedural trees, rocks, bushes and instanced grass, plus a scatter helper.
// Usage:
//   import { createTree, createRock, createBush, createGrass, scatter } from './lib/ember3d/nature.js';
//   const tree = createTree({ type: 'pine', height: 7, seed: 4 }); scene.add(tree);
//   scatter(scene, terrain, (rand) => createTree({ type: rand() < 0.5 ? 'pine' : 'oak', seed: rand() * 1e6 }),
//           { count: 120, area: 180, minHeight: 2, maxSlope: 0.35, seed: 1 });
//   scene.add(createGrass(terrain, { count: 20000, area: 120 }));   // call grass.userData.update(time) to sway
import * as THREE from 'three';
import { mulberry32, createNoise3D } from './noise.js';

const mats = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts }));
  return mats.get(key);
}

// Displace a geometry's vertices with 3D noise for organic, lumpy shapes.
function lumpify(geo, amount, seed, freq = 1.4) {
  const n = createNoise3D(seed), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + n(v.x * freq, v.y * freq, v.z * freq) * amount;
    p.setXYZ(i, v.x * d, v.y * (1 + (d - 1) * 0.6), v.z * d);
  }
  geo.computeVertexNormals();
  return geo;
}

function shadowed(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }

export function createTree({ type = 'oak', height = 6, seed = 1, trunkColor = 0x6b4a2f, leafColor } = {}) {
  const rand = mulberry32(Math.floor(seed));
  const g = new THREE.Group();
  const jitter = (c, amt = 0.08) => new THREE.Color(c).offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * amt, (rand() - 0.5) * amt).getHex();
  if (type === 'pine') {
    const trunkH = height * 0.35;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.025, height * 0.045, trunkH + height * 0.5, 8), mat(trunkColor));
    trunk.position.y = (trunkH + height * 0.5) / 2;
    g.add(trunk);
    const tiers = 4 + Math.floor(rand() * 2);
    const leaf = mat(jitter(leafColor ?? 0x2f5d34), { flatShading: true });
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const r = height * (0.32 - t * 0.22), h = height * 0.32;
      const cone = new THREE.Mesh(lumpify(new THREE.ConeGeometry(r, h, 9, 2), 0.08, seed + i, 2), leaf);
      cone.position.y = trunkH + t * height * 0.62 + h * 0.3;
      cone.rotation.y = rand() * Math.PI;
      g.add(cone);
    }
  } else {
    const trunkH = height * 0.45;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.04, height * 0.07, trunkH, 9), mat(trunkColor));
    trunk.position.y = trunkH / 2;
    g.add(trunk);
    const leaf = mat(jitter(leafColor ?? (type === 'birch' ? 0x8fb34a : 0x4f7d32)), { flatShading: true });
    const blobs = 5 + Math.floor(rand() * 4);
    for (let i = 0; i < blobs; i++) {
      const r = height * (0.16 + rand() * 0.12);
      const s = new THREE.Mesh(lumpify(new THREE.IcosahedronGeometry(r, 2), 0.22, seed * 7 + i), leaf);
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : height * (0.1 + rand() * 0.16);
      s.position.set(Math.cos(a) * d, trunkH + height * 0.12 + rand() * height * 0.3, Math.sin(a) * d);
      g.add(s);
    }
    // a couple of visible branches
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.012, height * 0.025, height * 0.3, 6), mat(trunkColor));
      const a = rand() * Math.PI * 2;
      b.position.set(Math.cos(a) * height * 0.06, trunkH * 0.85, Math.sin(a) * height * 0.06);
      b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      g.add(b);
    }
  }
  g.rotation.y = rand() * Math.PI * 2;
  g.userData.radius = height * 0.12; // for simple collision
  return shadowed(g);
}

export function createRock({ size = 1, seed = 1, color = 0x8a8580 } = {}) {
  const rand = mulberry32(Math.floor(seed));
  const geo = lumpify(new THREE.IcosahedronGeometry(size, 3), 0.28, seed, 1.1 / size);
  geo.scale(1 + rand() * 0.5, 0.55 + rand() * 0.35, 1 + rand() * 0.4);
  const m = new THREE.Mesh(geo, mat(new THREE.Color(color).offsetHSL(0, 0, (rand() - 0.5) * 0.1).getHex(), { flatShading: true }));
  m.rotation.y = rand() * Math.PI * 2;
  m.userData.radius = size * 1.1;
  return shadowed(m);
}

export function createBush({ size = 1, seed = 1, color = 0x4c7a2e } = {}) {
  const rand = mulberry32(Math.floor(seed));
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(lumpify(new THREE.IcosahedronGeometry(size * (0.45 + rand() * 0.25), 2), 0.25, seed + i), mat(color, { flatShading: true }));
    s.position.set((rand() - 0.5) * size, size * 0.35 + rand() * size * 0.2, (rand() - 0.5) * size);
    g.add(s);
  }
  return shadowed(g);
}

// Place objects on a terrain (from environment.js createTerrain) at random spots that fit the rules.
export function scatter(parent, terrain, factory, { count = 50, area = 100, minHeight = -Infinity, maxHeight = Infinity, maxSlope = 0.4, avoid = [], minSpacing = 0, seed = 1, sink = 0.1 } = {}) {
  const rand = mulberry32(seed), placed = [], n = new THREE.Vector3();
  let tries = 0;
  while (placed.length < count && tries++ < count * 30) {
    const x = (rand() - 0.5) * area, z = (rand() - 0.5) * area;
    const y = terrain.heightAt(x, z);
    if (y < minHeight || y > maxHeight) continue;
    if (1 - terrain.normalAt(x, z, n).y > maxSlope) continue;
    if (avoid.some(a => Math.hypot(a.x - x, a.z - z) < (a.radius || 3))) continue;
    if (minSpacing && placed.some(p => Math.hypot(p.position.x - x, p.position.z - z) < minSpacing)) continue;
    const o = factory(rand);
    o.position.set(x, y - sink, z);
    parent.add(o);
    placed.push(o);
  }
  return placed;
}

// Thousands of grass blades in one draw call, swaying in the wind. Call grass.userData.update(time).
export function createGrass(terrain, { count = 15000, area = 100, center = new THREE.Vector3(), color = 0x6f9a3e, tip = 0xb8d070, height = 0.45, maxSlope = 0.35, minHeight = -Infinity, seed = 5 } = {}) {
  const blade = new THREE.PlaneGeometry(0.07, height, 1, 3);
  blade.translate(0, height / 2, 0);
  const uniforms = { time: { value: 0 }, base: { value: new THREE.Color(color) }, tip: { value: new THREE.Color(tip) } };
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform float time; varying float vH;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vH = position.y / ${height.toFixed(3)};
      vec4 wpos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(time * 1.8 + wpos.x * 0.35 + wpos.z * 0.25) * 0.18 + sin(time * 3.1 + wpos.x) * 0.05;
      transformed.x += sway * vH * vH;`);
    shader.fragmentShader = 'uniform vec3 base; uniform vec3 tip; varying float vH;\n' + shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( mix(base, tip, vH), opacity );');
  };
  const mesh = new THREE.InstancedMesh(blade, material, count);
  const rand = mulberry32(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), nrm = new THREE.Vector3(), e = new THREE.Euler();
  let i = 0, tries = 0;
  while (i < count && tries++ < count * 4) {
    const x = center.x + (rand() - 0.5) * area, z = center.z + (rand() - 0.5) * area;
    const y = terrain.heightAt(x, z);
    if (y < minHeight || 1 - terrain.normalAt(x, z, nrm).y > maxSlope) continue;
    e.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.4);
    q.setFromEuler(e);
    const k = 0.6 + rand() * 0.8;
    m.compose(p.set(x, y - 0.02, z), q, s.set(1, k, 1));
    mesh.setMatrixAt(i++, m);
  }
  mesh.count = i;
  mesh.receiveShadow = true;
  mesh.userData.update = (t) => { uniforms.time.value = t; };
  return mesh;
}
