// Ember3D perf: one-call fixes for the usual reasons a three.js scene gets slow.
//   instanceize(root)       many meshes sharing geometry+material -> one InstancedMesh each (1 draw call)
//   shareMaterials(root)    identical-looking materials -> one shared material (enables instancing/merging)
//   mergeStatic(group)      static meshes -> one merged mesh per material
//   freezeStatic(root)      stop recomputing matrices of objects that never move
//   addLOD(levels)          THREE.LOD from [[distance, mesh], ...]
//   autoQuality(renderer)   lowers/raises pixel ratio to hold a target frame rate
// Run them once after building the level (not every frame). Objects that move, animate or get removed
// individually should be left out (pass a group that only contains static scenery).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const isPlain = o => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && o.geometry && !o.morphTargetInfluences;

// Replaces groups of >= minCount meshes that share the same geometry AND material with one InstancedMesh.
// Keeps world transforms, shadows and the parent. Returns { replaced, instancedMeshes }.
export function instanceize(root, { minCount = 8, skip = null } = {}) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse(o => {
    if (!isPlain(o) || (skip && skip(o)) || o.userData.noInstance) return;
    const key = o.geometry.uuid + '|' + o.material.uuid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  let replaced = 0; const made = [];
  for (const list of groups.values()) {
    if (list.length < minCount) continue;
    const first = list[0];
    const inst = new THREE.InstancedMesh(first.geometry, first.material, list.length);
    inst.name = (first.name || 'mesh') + ' x' + list.length;
    inst.castShadow = list.some(o => o.castShadow);
    inst.receiveShadow = list.some(o => o.receiveShadow);
    const parentInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const m = new THREE.Matrix4();
    let hasColor = false;
    list.forEach((o, i) => {
      inst.setMatrixAt(i, m.multiplyMatrices(parentInv, o.matrixWorld));
      if (o.userData.instanceColor) { inst.setColorAt(i, new THREE.Color(o.userData.instanceColor)); hasColor = true; }
      o.parent.remove(o);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (hasColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    replaced += list.length; made.push(inst);
  }
  return { replaced, instancedMeshes: made };
}

// Materials with the same type and settings become one shared material. Returns the number removed.
export function shareMaterials(root) {
  const canon = new Map(); let removed = 0;
  const keyOf = m => [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.map?.uuid, m.normalMap?.uuid,
    m.transparent, m.opacity, m.alphaTest, m.side, m.flatShading, m.vertexColors, m.wireframe, m.depthWrite, m.fog].join('|');
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material) return;
    if (o.material.onBeforeCompile && o.material.onBeforeCompile.toString() !== THREE.Material.prototype.onBeforeCompile.toString()) return;
    if (o.material.isShaderMaterial) return;
    const k = keyOf(o.material);
    const c = canon.get(k);
    if (!c) canon.set(k, o.material);
    else if (c !== o.material) { o.material = c; removed++; }
  });
  return removed;
}

// Merges the static meshes under `group` into one mesh per material (geometry is baked into group space).
// Returns { before, after }. Meshes with userData.dynamic are left alone.
// One merged mesh per material AND per 64 m square of land (cell), so what is far away or behind the camera is not drawn.
export function mergeStatic(group, { castShadow = true, receiveShadow = true, cell = 64 } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(); const remove = [];
  group.traverse(o => {
    if (!isPlain(o) || o.userData.dynamic || o === group) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.computeBoundingSphere(); const c = g.boundingSphere.center, k = o.material.uuid + (cell ? '|' + Math.floor(c.x / cell) + ',' + Math.floor(c.z / cell) : '');   // by its middle: every part is in exactly one square
    if (!byMat.has(k)) byMat.set(k, { material: o.material, geos: [], cast: false, recv: false });
    const e = byMat.get(k); e.geos.push(g); e.cast ||= o.castShadow; e.recv ||= o.receiveShadow;
    remove.push(o);
  });
  if (!remove.length) return { before: 0, after: 0 };
  // geometries must all have the same attribute set to merge
  let after = 0;
  for (const e of byMat.values()) {
    const sets = new Map();
    for (const g of e.geos) { const s = Object.keys(g.attributes).sort().join(','); if (!sets.has(s)) sets.set(s, []); sets.get(s).push(g); }
    for (const geos of sets.values()) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, e.material);
      mesh.name = 'merged'; mesh.castShadow = castShadow && e.cast; mesh.receiveShadow = receiveShadow && e.recv;
      mesh.matrixAutoUpdate = false;
      group.add(mesh); after++;
      geos.forEach(g => g.dispose());
    }
  }
  for (const o of remove) o.parent?.remove(o);
  return { before: remove.length, after };
}

// Stops per-frame matrix recomputation for everything under root (call after placing static scenery).
export function freezeStatic(root) {
  let n = 0;
  root.updateMatrixWorld(true);
  root.traverse(o => { if (!o.userData.dynamic) { o.matrixAutoUpdate = false; o.updateMatrix(); n++; } });
  return n;
}

// levels: [[0, detailedMesh], [40, simplerMesh], [90, simplestMesh]]. Returns a THREE.LOD placed where the first mesh was.
export function addLOD(levels, { hysteresis = 0.1 } = {}) {
  const lod = new THREE.LOD();
  const first = levels[0][1];
  if (first.parent) { lod.position.copy(first.position); lod.rotation.copy(first.rotation); lod.scale.copy(first.scale); first.parent.add(lod); }
  for (const [dist, mesh] of levels) {
    mesh.parent?.remove(mesh);
    mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
    lod.addLevel(mesh, dist, hysteresis);
  }
  return lod;
}

// Lower geometry detail for distant LOD levels: returns a copy of a primitive-built mesh with fewer segments,
// when the geometry has parameters (SphereGeometry, CylinderGeometry, ...). factor 0.5 = half the segments.
export function simplerCopy(mesh, factor = 0.5) {
  const g = mesh.geometry, p = g.parameters;
  if (!p) return mesh.clone();
  const seg = k => p[k] !== undefined ? Math.max(3, Math.round(p[k] * factor)) : undefined;
  let geo;
  switch (g.type) {
    case 'SphereGeometry': geo = new THREE.SphereGeometry(p.radius, seg('widthSegments'), Math.max(2, seg('heightSegments'))); break;
    case 'CylinderGeometry': geo = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, seg('radialSegments'), 1, p.openEnded); break;
    case 'ConeGeometry': geo = new THREE.ConeGeometry(p.radius, p.height, seg('radialSegments')); break;
    case 'CapsuleGeometry': geo = new THREE.CapsuleGeometry(p.radius, p.length, Math.max(1, seg('capSegments')), seg('radialSegments')); break;
    case 'TorusGeometry': geo = new THREE.TorusGeometry(p.radius, p.tube, seg('radialSegments'), seg('tubularSegments')); break;
    case 'IcosahedronGeometry': geo = new THREE.IcosahedronGeometry(p.radius, Math.max(0, (p.detail || 0) - 1)); break;
    default: return mesh.clone();
  }
  const m = new THREE.Mesh(geo, mesh.material); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow;
  return m;
}

// Adaptive resolution: call quality.update(dt) every frame. Drops the pixel ratio when fps < target, raises it back when there is headroom.
export function autoQuality(renderer, { target = 55, min = 0.6, max = Math.min(window.devicePixelRatio || 1, 1.5), onChange = null } = {}) {
  let ratio = Math.min(renderer.getPixelRatio(), max), acc = 0, frames = 0;
  renderer.setPixelRatio(ratio);
  return {
    get ratio() { return ratio; },
    update(dt) {
      acc += dt; frames++;
      if (acc < 1.5) return;
      const fps = frames / acc; acc = 0; frames = 0;
      let next = ratio;
      if (fps < target - 5) next = Math.max(min, ratio - 0.15);
      else if (fps > target + 3 && ratio < max) next = Math.min(max, ratio + 0.1);
      if (next !== ratio) { ratio = next; renderer.setPixelRatio(ratio); onChange?.(ratio, fps); }
    },
  };
}

// Convenience: run the safe fixes on a static scenery group. Returns a summary.
export function optimizeStatic(group, { instance = true, merge = false } = {}) {
  const shared = shareMaterials(group);
  const inst = instance ? instanceize(group).replaced : 0;
  const merged = merge ? mergeStatic(group) : { before: 0, after: 0 };
  const frozen = freezeStatic(group);
  return { sharedMaterials: shared, instanced: inst, merged, frozen };
}

// ---------- people far away ----------
// The same model with fewer triangles: points closer together than `cell` metres and of one colour become one point.
// Shares all its data with the original, only the list of triangles is new. A generator: it rests every few thousand points.
function* thin(geo, cell) {
  const p = geo.attributes.position, c = geo.attributes.color, idx = geo.index, seen = new Map(), to = new Uint32Array(p.count), out = [], tone = v => Math.min(7, Math.max(0, Math.round(v * 7)));
  for (let i = 0; i < p.count; i++) {
    const key = ((Math.round(p.getX(i) / cell) + 2048) * 4096 + Math.round(p.getY(i) / cell) + 2048) * 2097152 + (Math.round(p.getZ(i) / cell) + 2048) * 512 + (c ? tone(c.getX(i)) * 64 + tone(c.getY(i)) * 8 + tone(c.getZ(i)) : 0), had = seen.get(key);
    if (had === undefined) { seen.set(key, i); to[i] = i; } else to[i] = had; if (i % 4000 === 3999) yield;
  }
  const count = idx ? idx.count : p.count, at = k => to[idx ? idx.getX(k) : k], groups = geo.groups.length ? geo.groups : [{ start: 0, count, materialIndex: 0 }], g = new THREE.BufferGeometry(); let n = 0;
  for (const q of groups) { const start = out.length; for (let k = q.start; k < Math.min(count, q.start + q.count) - 2; k += 3) { const x = at(k), y = at(k + 1), z = at(k + 2); if (x !== y && y !== z && x !== z) out.push(x, y, z); if (++n % 12000 === 0) yield; } if (geo.groups.length) g.addGroup(start, out.length - start, q.materialIndex); }
  for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]); g.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g;
}
/** The simpler model at once (loading time only: up to 50 ms each). */
export function thinner(geo, cell = .013) { const t = thin(geo, cell); for (;;) { const r = t.next(); if (r.done) return r.value; } }
const triangles = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** Everybody gets simpler with distance, and nobody is drawn beyond `hide` metres (they go on living). Once: const crowd = createCrowd(scene, { keep: [hero.root] }); every frame: crowd.update(dt, hero.root.position); */
export function createCrowd(scene, { keep = [], hide = 90, shadow = 18, levels = [[3, .006], [7, .013], [15, .026], [32, .05]] } = {}) {
  const made = new WeakMap(), base = new WeakMap(), hidden = new Set(); let wait = 0, look = 0, people = [], queue = [], job = null;
  const stay = new Set(keep), ask = (g, l) => { const have = made.get(g); if (have?.[l]) return have[l]; if (!queue.some(q => q.g === g && q.l === l)) queue.push({ g, l }); for (let k = l - 1; k >= 0; k--) if (have?.[k]) return have[k]; return null; };
  function find() { people = []; for (const root of scene.children) { if (stay.has(root) || !root.isGroup) continue; const parts = [], small = []; root.traverse(o => { if (o.isSkinnedMesh) parts.push(o); else if (o.isMesh && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); small.push(o); } }); if (parts.length) people.push({ root, parts, small, all: [...parts, ...small] }); } }
  return {
    get people() { return people.length; }, /** all of it now, while a loading screen is up */ prepare() { find(); for (const { parts } of people) for (const m of parts) { const g = base.get(m.geometry) || m.geometry; if (triangles(g) < 800) continue; const all = made.get(g) || made.set(g, []).get(g); levels.forEach(([, c], l) => { if (!all[l]) { all[l] = thinner(g, c); base.set(all[l], g); } }); } },
    get waiting() { return queue.length; },
    update(dt, at) {
      if (!job && queue.length) { const q = queue[0]; job = { ...q, t: thin(q.g, levels[q.l][1]) }; }
      if (job) { const t0 = performance.now(); let r; do r = job.t.next(); while (!r.done && performance.now() - t0 < 2); if (r.done) { const { g, l } = job, all = made.get(g) || made.set(g, []).get(g); all[l] = r.value; base.set(all[l], g); queue.shift(); job = null; } }   // 2 ms a frame: no hitch
      if ((look -= dt) <= 0) { look = 1; find(); } if ((wait -= dt) > 0) return; wait = .2;
      for (const { root, parts, small, all } of people) {
        const d = Math.hypot(root.position.x - at.x, root.position.z - at.z);
        // only those it hid itself are shown again: somebody the game hid stays hidden
        if (d > hide) { if (root.visible) { root.visible = false; hidden.add(root); } continue; } if (hidden.delete(root)) root.visible = true;
        const dark = d < shadow; for (const m of all) if (m.castShadow !== dark && (dark ? m.userData.noShadow : true)) { m.castShadow = dark; m.userData.noShadow = !dark; }   // shadows only close by
        for (const m of small) { const tiny = d > 7 && m.geometry.boundingSphere.radius < d * .004; if (tiny && m.visible) { m.visible = false; hidden.add(m); } else if (!tiny && hidden.delete(m)) m.visible = true; }   // an eye or a bolt a pixel wide
        let l = -1; levels.forEach(([from], i) => { if (d > from) l = i; });
        for (const m of parts) { const g = base.get(m.geometry) || m.geometry; if (triangles(g) < 800) continue; const want = l < 0 ? g : ask(g, l); if (want && m.geometry !== want) m.geometry = want; }
      }
    },
  };
}
