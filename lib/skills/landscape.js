// landscape.js: real landscapes for the standard look: shaped ground (grass, rock on steep parts, sand, snow), forests, boulders, sea or lake, painted skies.
//   import { createLook } from './lib/ember3d/realistic.js';   import { createLandscape, paintSky, SEA } from './lib/skills/landscape.js';
//   const look = createLook({ time: 'day', waterLevel: SEA.island });                  // waterLevel must be SEA[kind], or the water has no reflections
//   const land = createLandscape(look, { kind: 'island', seed: 7, trees: 160, rocks: 90 });      // hills | island | cliffs | mountains | valley | desert | snow
//   paintSky(look, 'sunset');        // sunset (purple and orange) | dawn | noon | storm | alien | or your own colours, see SKIES. Leave it out to keep the look's own sky.
//   land.heightAt(x, z)  land.colliders  land.blockers (what stops bullets)  land.sea (water height)  land.slopeAt(x, z) (0 flat, 1 steep)  land.spot(min, max) -> a random flat, dry { x, y, z }
//   player: new CharacterController(hero.root, { groundAt: land.heightAt, colliders: land.colliders });   in the loop, stop walking into deep water: land.keepAshore(position)
// THE MIDDLE IS FLAT at height 0 (radius `clearing`), so houses and props from createWorld(look) go there unchanged:
//   const world = createWorld(look); world.house(6, -8, 8, 7, 0); const b = world.build({ backdrop: false }); colliders = [...land.colliders, ...b.colliders]; blockers = [...b.blockers.slice(0, -1), ...land.blockers];
// BUILDING SITES: land.level(x, z, w, d, ry) flattens the ground under a building, slopes the edges into the hill, clears trees and rocks off it and
//   returns the floor height. The kits (places.js, medieval.js) do it themselves when given groundAt: land.heightAt; call it yourself for anything
//   you build by hand on a slope: const y = land.level(30, -20, 12, 9);   A big flat area first (a village green, a fort): land.level(x, z, 60, 60)
// Own shape: shape: (x, z, h) => h + ...   your own paths and pads: flat: [{ x: 30, z: 10, r: 8 }]   cleared of trees as well: clear: [{ x, z, r }]
// A road over the hills: roads: [{ points: [[x, z], ...], width: 7 }] grades the land for it; then draw it with the same points (waste.highway)
import * as THREE from 'three';
import { createNoise2D, fbm2D, mulberry32 } from '../ember3d/noise.js';
import { realMaterial } from '../ember3d/realistic.js';
import { M } from '../ember3d/real/textures.js';
import { Kit } from '../ember3d/real/kit.js';
import { buildGrass } from '../ember3d/real/grass.js';
import { waterMat } from '../ember3d/real/water.js';
import * as props from '../ember3d/real/props.js';

export const SEA = { hills: -9, island: -3, cliffs: -16, mountains: -9, valley: -2.5, desert: null, snow: -7 };
const LOOKS = { // colours: low ground, dry patches, rock, shore; snow = height where it starts
  hills: { grass: '#5f7a35', dry: '#8a8a4c', rock: '#8a8378', sand: '#b8a880' }, island: { grass: '#5f8038', dry: '#8f9450', rock: '#8c8272', sand: '#d8c596', water: '#2f7f86' }, cliffs: { grass: '#62793a', dry: '#8d8a50', rock: '#8f8473', sand: '#a89a80', water: '#23606e' },
  mountains: { grass: '#55703a', dry: '#7c7c4c', rock: '#85827f', sand: '#948a78', snow: 34 }, valley: { grass: '#5c7c38', dry: '#8c8c50', rock: '#8a7c6a', sand: '#b0a078' }, desert: { grass: '#e0b47c', dry: '#cf9c62', rock: '#b07a50', sand: '#d8b47c' }, snow: { grass: '#e6edf2', dry: '#cfd9e0', rock: '#7d828a', sand: '#c9d2d8', snow: -90, water: '#4a7385' },
};
const lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;

function groundMaterial(p, sea) {
  realMaterial('plain'); // the textures exist from here on
  const m = new THREE.MeshStandardMaterial({ roughness: .96, envMapIntensity: .5 }), c = v => ({ value: new THREE.Color(v) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: M.ground.map }, tN: { value: M.ground.normalMap }, cGrass: c(p.grass), cDry: c(p.dry), cRock: c(p.rock), cSand: c(p.sand), uSea: { value: sea ?? -999 }, uSnow: { value: p.snow ?? 999 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 lW, lN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 lp = vec4(transformed, 1.); vec3 ln = objectNormal;
      #ifdef USE_INSTANCING
      lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;
      #endif
      lW = (modelMatrix * lp).xyz; lN = normalize(mat3(modelMatrix) * ln);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 lW, lN; uniform sampler2D tA, tN; uniform vec3 cGrass, cDry, cRock, cSand; uniform float uSea, uSnow; vec3 lB;
      vec3 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }`)
      .replace('#include <map_fragment>', `
      vec3 n0 = normalize(lN), w = pow(abs(n0), vec3(4.)); w /= w.x + w.y + w.z;
      vec3 fine = tri(tA, lW * .31, w), mid = tri(tA, lW * .063, w), big = tri(tA, lW * .011, w); float d = fine.r * 1.25, v = mid.r + big.r - 1.2;
      vec3 turf = mix(cGrass, cDry, smoothstep(-.25, .5, v)) * (.3 + .42 * d); float strata = .82 + .3 * smoothstep(.3, .7, texture2D(tA, vec2(lW.x * .01 + lW.z * .008, lW.y * .16)).r);
      vec3 rock = cRock * (.12 + .42 * d + .3 * mid.r) * strata; vec3 shore = cSand * (.5 + .28 * d);
      float steep = 1. - smoothstep(.66, .84, n0.y + (mid.r - .6) * .3), wet = 1. - smoothstep(.15, 1.5, lW.y - uSea + (mid.r - .6) * 1.6);
      vec3 col = mix(turf, shore, wet); col = mix(col, vec3(.8, .85, .92) * (.72 + .2 * d), smoothstep(uSnow, uSnow + 7., lW.y + (mid.r - .6) * 12.) * smoothstep(.5, .72, n0.y)); col = mix(col, rock, steep);
      col *= 1. - .45 * smoothstep(.3, 0., lW.y - uSea); diffuseColor.rgb = col; lB = (tri(tN, lW * .31, w) * 2. - 1.) * (.45 + .6 * steep);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * normalize(lN + vec3(lB.x, 0., lB.y) * w.y + vec3(0., lB.y, lB.x) * w.x + vec3(lB.x, lB.y, 0.) * w.z));');
  };
  return m;
}

// One tree of the standard look, built once and drawn many times.
function treeParts(kind, seed) {
  const kit = new Kit(false), old = props.useKit(kit), r = mulberry32(seed), g = new THREE.Group();
  try {
    if (kind === 'oak') props.tree(0, 0, 6.5 + r() * 2.5, false);
    else if (kind === 'poplar') props.poplar(0, 0);
    else { // pine
      const h = 8 + r() * 4; kit.cyl('bark', 0x6b5744, 0, h * .46, 0, .06, .2, h * .95, 7); kit.nc = [0, h * .4, 0, .4];
      for (let i = 0; i < 130; i++) { const y = Math.pow(r(), .75), R = (1 - y) * h * .24 + .1, a = r() * 6.28, q = R * (.35 + .65 * r()), k = .55 + .5 * q / R; props.leafQuad(Math.cos(a) * q, h * (.16 + y * .84) - q * .25, Math.sin(a) * q, 1.15 * (1 - y * .55), new THREE.Color(kind === 'snowpine' && r() < .4 ? 0xdfe8ee : 0x5f7d4c).multiplyScalar(k)); }
    }
  } finally { kit.nc = null; props.useKit(old); }
  kit.build(g); return g.children;
}
// An angular boulder: flat faces and sharp edges, like broken cliff.
function rockShape(seed) {
  const r = mulberry32(seed), g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, v = new THREE.Vector3(), cuts = Array.from({ length: 20 }, () => [new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), .45 + r() * .28]);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k); } P.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

export function createLandscape(look, { kind = 'hills', seed = 7, size = 320, clearing = 18, height = 1, trees = 160, rocks = 80, grass = 45, flat = [], clear = [], roads = [], colors = {}, shape = null } = {}) {
  if (!(kind in SEA)) { console.warn(`createLandscape: no kind '${kind}', using 'hills'`); kind = 'hills'; }
  const scene = look.scene, sea = SEA[kind], pal = { ...LOOKS[kind], ...colors }, N = createNoise2D(seed), f = (x, z, s, o = 4) => fbm2D(N, x, z, { octaves: o, scale: s }), rnd = mulberry32(seed + 5), group = new THREE.Group(); group.name = 'landscape'; scene.add(group);
  const pads = [];   // level pads; one without y takes the height of the land around it, so it is never a pit
  const base = (x, z) => {
    const r = Math.hypot(x, z), roll = f(x, z, .012) * 9 + f(x + 90, z, .05, 3) * 1.2, rn = f(x - 40, z + 70, .009, 2), ridge = Math.pow(Math.max(0, 1 - Math.sqrt(rn * rn * 2.2 + .012)), 2) + f(x, z, .06, 3) * .05 + .03;
    const k = smooth(r, clearing, clearing * 2.4); let h = roll * k;
    if (kind === 'island') h = lerp(Math.abs(roll) * .9 * k + 1.5 * k, -13, smooth(r + f(x, z, .02) * 26, size * .2, size * .34));
    if (kind === 'mountains' || kind === 'snow') h = roll * k * .6 + ridge * smooth(r, 30, size * .45) * 66;
    if (kind === 'valley') { const c = Math.sin(z * .02) * 16 + f(z, 5, .015, 2) * 14 + 30, d = Math.abs(x - c); h = roll * k * .35 - 5.5 * (1 - smooth(d, 5, 11)) + smooth(Math.abs(x - 6), 42, 110) * (34 + ridge * 26); }
    if (kind === 'desert') h = (Math.pow(1 - Math.abs(f(x, z * .55, .013, 2)), 2) * 9 - 4) * k + ridge * smooth(r, 70, 150) * 24;
    if (kind === 'cliffs') { h = roll * k * .5; const e = x - 27 - f(z, 3, .03, 3) * 13 - f(z, 30, .18, 2) * 2.4, step = f(x * .4, z, .12, 2) * 2; h = lerp(h, -9 + step, smooth(e, 0, 3.2)); h = lerp(h, -26, smooth(e, 5 + step, 9.5 + step)); }
    if (shape) h = shape(x, z, h);
    for (const p of pads) { const y = p.y; h = lerp(y, h, smooth(Math.hypot(x - p.x, z - p.z), p.r, p.r * 1.8)); }
    return h * height;
  };
  { const all = flat.map(p => { if (p.y != null) return p; let y = base(p.x, p.z); for (let i = 0; i < 8; i++) y += base(p.x + Math.cos(i * .785) * p.r, p.z + Math.sin(i * .785) * p.r); y = y / 9 / (height || 1); if (kind === 'island' || kind === 'cliffs') y = Math.max(y, .8); return { ...p, y }; }); pads.push(...all); }
  // ---------- ground: heights on a grid, so feet and the picture agree exactly ----------
  const n = 260, cell = size / n, HH = new Float32Array((n + 1) * (n + 1)), H = HH, P = new Float32Array(H.length * 3), I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i * cell - size / 2, z = j * cell - size / 2, q = j * (n + 1) + i; H[q] = base(x, z); P.set([x, H[q], z], q * 3); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  // roads: the land is graded along them like a real roadbed: level from side to side, gentle along its length, sloping back into the hills
  const beds = roads.map(r => { const w = (r.width || 7) / 2, c = new THREE.CatmullRomCurve3((r.points || r).map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), m = Math.ceil(c.getLength() / 1.5), p = c.getSpacedPoints(m); let y = p.map(q => base(q.x, q.z)); for (let k = 0; k < 60; k++) y = y.map((v, i) => (y[Math.max(0, i - 1)] + v * 2 + y[Math.min(m, i + 1)]) / 4); return { w, p, y }; });
  for (const { w, p, y } of beds) { const near = new Float32Array(H.length).fill(1e9), to = new Float32Array(H.length), far = w + 26; p.forEach((c, k) => { for (let j = Math.max(0, Math.floor((c.z - far + size / 2) / cell)); j <= Math.min(n, (c.z + far + size / 2) / cell); j++) for (let i = Math.max(0, Math.floor((c.x - far + size / 2) / cell)); i <= Math.min(n, (c.x + far + size / 2) / cell); i++) { const q = j * (n + 1) + i, d = Math.hypot(i * cell - size / 2 - c.x, j * cell - size / 2 - c.z); if (d < near[q]) { near[q] = d; to[q] = y[k]; } } });
    const core = w + cell * 1.5; for (let q = 0; q < H.length; q++) if (near[q] < far) { H[q] = lerp(to[q], H[q], smooth(near[q], core, core + Math.min(far - core, Math.max(5, Math.abs(H[q] - to[q]) * 2.2)))); P[q * 3 + 1] = H[q]; } clear = [...clear, ...p.filter((_, i) => i % 2 === 0).map(c => ({ x: c.x, z: c.z, r: w + 1.5 }))]; }
  const heightAt = (x, z, from) => { const H = from && from.length ? from : HH; const u = Math.min(n - 1e-4, Math.max(0, (x + size / 2) / cell)), v = Math.min(n - 1e-4, Math.max(0, (z + size / 2) / cell)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * (n + 1) + i; return a + b < 1 ? H[q] + (H[q + 1] - H[q]) * a + (H[q + n + 1] - H[q]) * b : H[q + n + 2] + (H[q + n + 1] - H[q + n + 2]) * (1 - a) + (H[q + 1] - H[q + n + 2]) * (1 - b); };
  // ---------- level building sites ----------
  const locked = new Uint8Array(H.length), sites = [], things = []; let before = null;
  const rectAway = (s, x, z) => { const dx = x - s.x, dz = z - s.z, c = Math.cos(s.ry), sn = Math.sin(s.ry); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * sn) - s.w / 2), Math.max(0, Math.abs(dx * sn + dz * c) - s.d / 2)); };
  const level = (x, z, w, d = w, ry = 0, { y = null, edge = null } = {}) => {
    const s = { x, z, w, d, ry }, pad = cell * 1.42, core = [], R0 = Math.hypot(w, d) / 2;
    const near = (far, fn) => { for (let j = Math.max(0, Math.floor((z - far + size / 2) / cell)); j <= Math.min(n, Math.ceil((z + far + size / 2) / cell)); j++) for (let i = Math.max(0, Math.floor((x - far + size / 2) / cell)); i <= Math.min(n, Math.ceil((x + far + size / 2) / cell)); i++) { const q = j * (n + 1) + i, a = rectAway(s, i * cell - size / 2, j * cell - size / 2); if (a < far) fn(q, a); } };
    near(R0 + pad, (q, a) => { if (a <= pad) core.push(q); }); if (!core.length) return y ?? heightAt(x, z);
    const shared = core.filter(q => locked[q]);   // touches a site that is level already: both stand on the same terrace
    if (shared.length) y = Math.max(...shared.map(q => H[q])); else y ??= core.reduce((t, q) => t + H[q], 0) / core.length;
    if (sea !== null) y = Math.max(y, sea + .6);
    before ||= H.slice(); let most = 0; for (const q of core) most = Math.max(most, Math.abs(H[q] - y));
    const e = edge ?? Math.max(4, most * 3); for (const q of core) { H[q] = y; locked[q] = 1; }
    near(R0 + pad + e, (q, a) => { if (a > pad && !locked[q]) H[q] = lerp(y, H[q], smooth(a, pad, pad + e)); });
    s.y = y; s.reach = pad + e; sites.push(s); if (sites.fresh === undefined) { sites.fresh = sites.length - 1; queueMicrotask(settle); } return y;
  };
  /** once after a batch of level() calls, before the next picture: the mesh, the trees, the rocks and the grass follow the new ground */
  const settle = () => {
    const fresh = sites.slice(sites.fresh), old = before; sites.fresh = undefined; before = null; if (!old) return;
    for (let q = 0; q < H.length; q++) P[q * 3 + 1] = H[q]; geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox(); if (seaTex) seaTex.needsUpdate = true;
    const e = new THREE.Matrix4(), touched = new Set(), rise = (x, z) => heightAt(x, z) - heightAt(x, z, old), hit = (x, z, more) => fresh.some(s => rectAway(s, x, z) < more), close = (x, z, r) => fresh.some(s => rectAway(s, x, z) < s.reach + r);
    for (const t of things) { if (t.gone || !close(t.p.x, t.p.z, 1)) continue; const off = hit(t.p.x, t.p.z, 1.5 + (t.p.col?.radius || 0)), dy = rise(t.p.x, t.p.z);
      for (const im of t.ims) { im.getMatrixAt(t.i, e); if (off) e.elements[13] = -500; else e.elements[13] += dy; im.setMatrixAt(t.i, e); touched.add(im); }
      if (t.p.solid) { t.p.solid.position.y += off ? -500 : dy; t.p.solid.updateMatrixWorld(); } if (off) { t.gone = true; const c = colliders.indexOf(t.p.col); if (c >= 0) colliders.splice(c, 1); } }
    for (const im of group.children) { const g = im.userData.grass; if (!g || !close(g[0], g[1], 10)) continue; for (let i = 0; i < g[2]; i++) { im.getMatrixAt(i, e); const x = e.elements[12], z = e.elements[14]; if (!close(x, z, 1)) continue; e.elements[13] += hit(x, z, .1) || slopeAt(x, z) > .13 ? -60 : rise(x, z); im.setMatrixAt(i, e); } touched.add(im); }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  };
  const slopeAt = (x, z) => { const e = .7, gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); return 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz); };
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = groundMaterial(pal, sea), ground = new THREE.Mesh(geo, mat); ground.name = 'ground'; ground.receiveShadow = ground.castShadow = true; group.add(ground);
  ground.raycast = (ray, hits) => { // walks along the ray: far quicker than testing every triangle
    const o = ray.ray.origin, d = ray.ray.direction, far = Math.min(ray.far, 400); let t0 = ray.near;
    for (let t = ray.near + .4; t < far; t += .4 + t * .006) { if (o.y + d.y * t < heightAt(o.x + d.x * t, o.z + d.z * t)) { let a = t0, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } const p = ray.ray.at(b, new THREE.Vector3()), e = .4; hits.push({ distance: b, point: p, object: ground, face: { a: 0, b: 1, c: 2, normal: new THREE.Vector3(heightAt(p.x - e, p.z) - heightAt(p.x + e, p.z), 2 * e, heightAt(p.x, p.z - e) - heightAt(p.x, p.z + e)).normalize() } }); return; } t0 = t; }
  };
  // ---------- water ----------
  let water = null, seaTex = null;
  if (sea !== null) {
    const tex = new THREE.DataTexture(H, n + 1, n + 1, THREE.RedFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; seaTex = tex;
    const wm = waterMat('lake'), first = wm.onBeforeCompile; if (pal.water) wm.color.set(pal.water).multiplyScalar(.45);
    wm.onBeforeCompile = s => { first(s); s.uniforms.tH = { value: tex }; s.uniforms.shoal = { value: new THREE.Color(pal.water || '#4f7a62').lerp(new THREE.Color('#bfe8d8'), .25) };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tH; uniform vec3 shoal; float hAt(vec2 p) { vec2 q = clamp((p / ${size.toFixed(1)} + .5), 0., 1.) * ${n.toFixed(1)}, i = min(floor(q), ${(n - 1).toFixed(1)}), f = q - i; float k = 1. / ${(n + 1).toFixed(1)}; vec2 u = (i + .5) * k; return mix(mix(texture2D(tH, u).r, texture2D(tH, u + vec2(k, 0.)).r, f.x), mix(texture2D(tH, u + vec2(0., k)).r, texture2D(tH, u + k).r, f.x), f.y); }`)
        .replace('rip=g;', `rip=g; float deep = vW.y - hAt(vW.xz); diffuseColor.rgb = mix(shoal, diffuseColor.rgb, smoothstep(0., 4.5, deep)); float lap = deep + (g.x + g.y) * 4.; foam = max(foam, smoothstep(.55, .1, lap) * .8 + .5 * smoothstep(.12, 0., abs(lap - 1. - .25 * sin(rfTime * .9))) * step(deep, 1.8));`); };
    wm.customProgramCacheKey = () => 'shore' + kind + size; water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), wm); water.position.y = sea; water.receiveShadow = true; water.userData.water = 1; water.name = 'sea'; water.raycast = () => {}; group.add(water);
  } else { const far = new THREE.Mesh(new THREE.RingGeometry(size * .45, 800, 48).rotateX(-Math.PI / 2), mat); far.position.y = -3; far.raycast = () => {}; group.add(far); }
  // ---------- things on it ----------
  const colliders = [], dry = y => sea === null || y > sea + 1, busy = (x, z, pad = 0) => Math.hypot(x, z) < clearing + pad || [...flat, ...clear].some(p => Math.hypot(x - p.x, z - p.z) < p.r + pad), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(), at = new THREE.Vector3();
  const scatter = (parts, list, shadow = true) => { const ims = []; list.forEach((p, i) => things.push({ p, i, ims })); for (const m of parts) { const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); list.forEach((p, i) => { M4.compose(at.set(p.x, p.y, p.z), q.setFromEuler(E.set(p.rx || 0, p.ry, p.rz || 0)), p.sv || one.setScalar(p.s)); im.setMatrixAt(i, M4); }); im.castShadow = shadow; im.receiveShadow = true; im.userData.noAO = m.userData.noAO; im.raycast = () => {}; im.computeBoundingSphere(); group.add(im); ims.push(im); } };
  const kinds = { desert: [], snow: ['snowpine', 'snowpine', 'pine'], mountains: ['pine', 'pine', 'oak'], hills: ['oak', 'oak', 'poplar'], island: ['oak', 'oak', 'oak'], cliffs: ['oak', 'pine', 'oak'], valley: ['oak', 'pine', 'poplar'] }[kind], put = kinds.map(() => []), hard = [];
  for (let i = 0, c = 0; kinds.length && c < trees && i < trees * 25; i++) {
    const R = size * .47, x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R, y = heightAt(x, z); if (busy(x, z, 1.5) || !dry(y - .6) || slopeAt(x, z) > .16 || y > (pal.snow > 0 ? pal.snow + 4 : 60) || f(x + 300, z, .022, 2) < -.12 + rnd() * .25) continue; // woods and glades
    if (colliders.some(o => Math.hypot(o.x - x, o.z - z) < 2.6)) continue;
    put[c++ % kinds.length].push({ x, y: y - .12, z, ry: rnd() * 6.28, s: .75 + rnd() * .6, col: { x, z, radius: .34 } }); colliders.push(put[(c - 1) % kinds.length].at(-1).col);
  }
  kinds.forEach((k, i) => put[i].length && scatter(treeParts(k, seed + i * 7), put[i]));
  const stones = [0, 1, 2, 3].map(() => []);
  for (let i = 0, c = 0; c < rocks && i < rocks * 30; i++) {
    const R = size * .46, x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R, y = heightAt(x, z), sl = slopeAt(x, z); if (busy(x, z, 1) || sl > .38 || (sl < .12 && rnd() > .22) || (sea !== null && y < sea - 5)) continue;
    const s = sl > .2 ? 1.2 + rnd() * 2.6 : .3 + Math.pow(rnd(), 3) * 1.8, sv = new THREE.Vector3(s * (.8 + rnd() * .5), s * (.6 + rnd() * .6), s * (.8 + rnd() * .5)); stones[c++ % 4].push({ x, y: y + sv.y * (.2 - sl), z, ry: rnd() * 6.28, rx: rnd() * .5, rz: rnd() * .5, sv }); if (s > .6) { const p = stones[(c - 1) % 4].at(-1); p.col = { x, z, radius: s * .75 }; colliders.push(p.col); hard.push([x, y + sv.y * (.2 - sl), z, s * .7, p]); }
  }
  if (kind === 'cliffs') for (let i = 0; i < 70; i++) { // broken rock along the edge and foot, and stacks standing in the sea
    const z = (i / 70 - .5) * size * .85 + rnd() * 3; let x = 10; while (x < 70 && heightAt(x, z) > -4) x += .6; const big = i % 12 === 5, sx = big ? x + 18 + rnd() * 24 : x + (rnd() - .6) * 5, s = big ? 5 + rnd() * 4 : 1.4 + rnd() * 2.2, y = heightAt(sx, z); stones[i % 4].push({ x: sx, y: big ? sea : y + .2, z, ry: rnd() * 6.28, rx: rnd() * .25, rz: rnd() * .25, sv: new THREE.Vector3(s * (big ? .6 : 1), s * (big ? 2.4 : 1.2), s * (big ? .6 : 1)) });
  }
  const rockMat = groundMaterial({ ...pal, grass: pal.rock, dry: pal.rock, sand: pal.rock, snow: kind === 'snow' ? -90 : pal.snow }, sea); rockMat.flatShading = true;
  stones.forEach((l, i) => l.length && scatter([{ geometry: rockShape(seed + i * 11), material: rockMat, userData: {} }], l));
  if (grass && kind !== 'desert' && kind !== 'snow') { const a = grass, gh = (x, z) => { const y = heightAt(x, z); return !dry(y - .5) || slopeAt(x, z) > .13 ? y - 30 : y - .01; }; buildGrass(group, { area: [-a, a, -a, a], groundAt: gh, paved: [...flat, ...clear].filter(p => p.bare).map(p => [p.x - p.r, p.x + p.r, p.z - p.r, p.z + p.r]) }); }
  const hidden = new THREE.MeshBasicMaterial({ visible: false }), ball = new THREE.SphereGeometry(1, 8, 6), solids = hard.map(([x, y, z, s, p]) => { const m = new THREE.Mesh(ball, hidden); m.position.set(x, y, z); m.scale.setScalar(s); m.updateMatrixWorld(); group.add(m); p.solid = m; return m; });
  heightAt.level = level; ground.userData.heightAt = heightAt;   // the building kits find level() here, play-tests check buildings against the ground
  const edge = size / 2 - 12;
  const land = {
    group, ground, water, sea, heightAt, slopeAt, level, colliders, blockers: [ground, ...solids], size, kind,
    /** a random flat, dry place between min and max metres from the middle (or from around) */
    spot(min = clearing, max = 80, around = { x: 0, z: 0 }) { for (let i = 0; i < 300; i++) { const a = Math.random() * 6.28, r = min + Math.random() * (max - min), x = around.x + Math.cos(a) * r, z = around.z + Math.sin(a) * r, y = heightAt(x, z); if (Math.abs(x) < edge && Math.abs(z) < edge && dry(y) && slopeAt(x, z) < .1 && !colliders.some(c => Math.hypot(c.x - x, c.z - z) < (c.radius || 1) + 1)) return { x, y, z }; } return { x: 0, y: heightAt(0, 0), z: 0 }; },
    /** call after moving someone: keeps them out of deep water, off steep rock and inside the map */
    keepAshore(p, memory = p) { const x = THREE.MathUtils.clamp(p.x, -edge, edge), z = THREE.MathUtils.clamp(p.z, -edge, edge), y = heightAt(x, z), bad = (sea !== null && y < sea - .6) || (slopeAt(x, z) > .42 && memory._ok && y > memory._ok.y + .05); if (bad && memory._ok) { p.x = memory._ok.x; p.z = memory._ok.z; } else { p.x = x; p.z = z; memory._ok = { x, y, z }; } },
  };
  return land;
}

// ---------- painted skies ----------
// top, mid, low: sky colours from overhead to the horizon; glow: around the sun; lit / shade: the sunny and dark side of clouds; cover: how cloudy (0..1); sun: sunlight colour; power: sunlight strength
export const SKIES = {
  sunset: { top: '#33285f', mid: '#a34f78', low: '#ff9a4d', glow: '#ffd27a', lit: '#ffb98a', shade: '#6d3a72', cover: .55, sun: '#ff9d5c', power: 4.6, fog: '#b8788a', fill: '#b79ad6' },
  dawn: { top: '#5f86c4', mid: '#d9a9b8', low: '#ffd9a8', glow: '#fff0c8', lit: '#ffe6d0', shade: '#a991b5', cover: .4, sun: '#ffd0a0', power: 4.2, fog: '#d0b8b8', fill: '#c8d0ec' },
  noon: { top: '#2168c0', mid: '#5aa5e8', low: '#bfe0f2', glow: '#ffffff', lit: '#ffffff', shade: '#a5b8cc', cover: .45, sun: '#fff4e0', power: 5.2, fog: '#b5cfe0', fill: '#cfe4ff' },
  storm: { top: '#2c333d', mid: '#4b545f', low: '#7d8586', glow: '#a8adab', lit: '#8d959b', shade: '#31363e', cover: .95, sun: '#c8d0d8', power: 1.5, fog: '#6f787c', fill: '#a8b4c0' },
  alien: { top: '#0e2a3a', mid: '#1f7a74', low: '#a6e07a', glow: '#f0ffb0', lit: '#c6f5b0', shade: '#2c5a6a', cover: .45, sun: '#d8ffb0', power: 4, fog: '#6fb09a', fill: '#a0e0d0' },
};
export function paintSky(look, sky = 'sunset') {
  const s = { ...SKIES.sunset, ...(typeof sky === 'string' ? SKIES[sky] || (console.warn(`paintSky: no sky '${sky}'`), {}) : sky) }, c = v => ({ value: new THREE.Color(v) }), old = look.sky.material.uniforms;
  look.sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: old.s, t: old.t, top: c(s.top), mid: c(s.mid), low: c(s.low), glow: c(s.glow), lit: c(s.lit), shade: c(s.shade), cover: { value: s.cover } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 s, top, mid, low, glow, lit, shade; uniform float t, cover;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } float fb(vec2 p) { float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * n(p); p = p * 2.03 + 7.; a *= .5; } return r; }
      void main() { vec3 v = normalize(d); float y = max(v.y, 0.), m = max(dot(v, s), 0.), side = .5 + .5 * dot(normalize(v.xz + 1e-4), normalize(s.xz + 1e-4));
        vec3 c = mix(mix(mid, low, .35 + .65 * side), mid, smoothstep(.0, .22, y)); c = mix(c, top, smoothstep(.12, .7, y)); c += glow * (pow(m, 8.) * .28 + pow(m, 90.) * .7 + smoothstep(.9992, .9997, m) * 10.);
        vec2 q = v.xz / (y + .16) * .7 + vec2(t * .005, 0.); float k = fb(q * 1.4) + (fb(q * 5.) - .5) * .25, a = smoothstep(.72 - cover * .42, .95 - cover * .42, k) * smoothstep(.01, .14, y), l = clamp((k - fb(q * 1.4 + normalize(s.xz) * .14)) * 2.4 + .45 + m * .25, 0., 1.);
        c = mix(c, mix(shade, lit, l) + glow * pow(m, 6.) * .35, a * .92); vec2 w = v.xz / (y + .22) * vec2(.8, 3.) + t * .002; c = mix(c, lit, smoothstep(.52, .85, fb(w)) * smoothstep(.04, .2, y) * .3 * (1. - a));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  look.sun.color.set(s.sun); look.sun.intensity = s.power; look.fill.color.set(s.fill); look.scene.fog.color.set(s.fog);
  const pm = new THREE.PMREMGenerator(look.renderer), es = new THREE.Scene(), dome = look.sky.clone(); dome.position.set(0, 0, 0); es.add(dome); const floor = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.low).multiplyScalar(.25) })); floor.position.y = -3; es.add(floor); look.scene.environment = pm.fromScene(es, 0, .1, 900).texture; pm.dispose();
}
