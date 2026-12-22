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
export function mergeStatic(group, { castShadow = true, receiveShadow = true } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(); const remove = [];
  group.traverse(o => {
    if (!isPlain(o) || o.userData.dynamic || o === group) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    const k = o.material.uuid;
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
