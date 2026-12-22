// Ember3D · toon.js — cel-shaded (cartoon) look: banded toon materials and dark outlines.
// Usage:
//   import { toonMaterial, toonify, addOutlines } from './lib/ember3d/toon.js';
//   const mat = toonMaterial(0xc0392b, { bands: 3 });
//   toonify(hero.root, { bands: 3 });                 // convert every material under an object to toon
//   addOutlines(hero.root, { thickness: 0.008 });     // inverted-hull outlines (works on any mesh)
import * as THREE from 'three';

const gradients = new Map();
// Lookup texture that turns smooth lighting into flat bands (2-5 bands look good).
export function toonGradient(bands = 3) {
  if (gradients.has(bands)) return gradients.get(bands);
  const data = new Uint8Array(bands * 4);
  for (let i = 0; i < bands; i++) {
    const v = Math.round(40 + (215 * i) / Math.max(1, bands - 1));
    data.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, bands, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradients.set(bands, tex);
  return tex;
}

export function toonMaterial(color, { bands = 3, ...extra } = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(bands), ...extra });
}

// Replace the materials of every mesh under `root` with toon materials of the same color.
export function toonify(root, { bands = 3 } = {}) {
  const cache = new Map();
  const conv = m => {
    if (!m || m.isMeshToonMaterial || m.isShaderMaterial) return m;
    if (!cache.has(m)) {
      const t = toonMaterial(m.color ? m.color.getHex() : 0xffffff, { bands, transparent: m.transparent, opacity: m.opacity, side: m.side, map: m.map || null });
      if (m.emissive) t.emissive.copy(m.emissive);
      cache.set(m, t);
    }
    return cache.get(m);
  };
  root.traverse(o => {
    if (!o.isMesh || o.userData.isOutline) return;
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return root;
}

const outlineMats = new Map();
function outlineMaterial(color, thickness) {
  const key = color + ':' + thickness;
  if (outlineMats.has(key)) return outlineMats.get(key);
  // Inverted hull: draw the back faces pushed out along the normals in a flat dark color.
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { color: { value: new THREE.Color(color) }, thickness: { value: thickness } },
    vertexShader: `uniform float thickness;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vec3 n = normalize(normalMatrix * objectNormal);
        mv.xyz += n * thickness * (1.0 + 0.15 * -mv.z); // keeps lines visible at a distance
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  outlineMats.set(key, m);
  return m;
}

// Add an outline shell to every mesh under root. Tiny parts (eyes, fingers) can be skipped with minSize.
export function addOutlines(root, { color = 0x15110e, thickness = 0.008, minSize = 0 } = {}) {
  const meshes = [];
  root.traverse(o => { if (o.isMesh && !o.userData.isOutline && !o.isInstancedMesh) meshes.push(o); });
  const size = new THREE.Vector3();
  for (const m of meshes) {
    if (minSize > 0) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      m.geometry.boundingBox.getSize(size).multiply(m.getWorldScale(new THREE.Vector3()));
      if (Math.max(size.x, size.y, size.z) < minSize) continue;
    }
    const mat = outlineMaterial(color, thickness);
    const o = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, mat) : new THREE.Mesh(m.geometry, mat);
    if (m.isSkinnedMesh) o.bind(m.skeleton, m.bindMatrix);
    o.userData.isOutline = true;
    o.castShadow = false;
    o.raycast = () => {};
    m.add(o);
  }
  return root;
}
