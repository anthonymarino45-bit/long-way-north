// Ember3D textures: seamless surface textures generated in code (no image files).
// Each kind gives a colour map plus a matching normal map (bumps) and roughness map.
//
//   const mat = texturedMaterial('brick', { repeat: [4, 2] });          // MeshStandardMaterial, ready to use
//   const { map, normalMap, roughnessMap } = createTexture('rust', { size: 512, seed: 3 });
//   applyWorldUV(mesh, 2);   // re-UV a (scaled) box/mesh so the texture tiles every 2 world units instead of stretching
//
// Kinds: brick, concrete, asphalt, plaster, metal, rust, wood, planks, grass, dirt, sand, cobble, tiles, stone, roof, bark
// Options: size (power of two, default 512), seed, color (base colour override, hex), scale (pattern size multiplier),
//          repeat [u, v], normalScale (bump strength, default 1). Results are cached per kind+options.
import * as THREE from 'three';

// ---------- tileable noise (wraps every `period` cells so the texture repeats seamlessly)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y, seed) { let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const fade = t => t * t * (3 - 2 * t);
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = v => ((v % period) + period) % period;
  const a = hash2(w(xi), w(yi), seed), b = hash2(w(xi + 1), w(yi), seed), c = hash2(w(xi), w(yi + 1), seed), d = hash2(w(xi + 1), w(yi + 1), seed);
  const u = fade(xf), v = fade(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// fractal noise in [0,1]; u,v in [0,1) texture space; base = cells across the texture
function fbm(u, v, base, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, p = base;
  for (let o = 0; o < octaves; o++) { sum += vnoise(u * p, v * p, p, seed + o * 17) * amp; norm += amp; amp *= 0.5; p *= 2; }
  return sum / norm;
}
// tileable Worley (cell) noise: returns [nearest distance, second distance, cell id]
function worley(u, v, cells, seed) {
  const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
    const px = cx + hash2(wx, wy, seed), py = cy + hash2(wx, wy, seed + 1);
    const d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash2(wx, wy, seed + 2); } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const rgb = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---------- pattern definitions: (u, v, ctx) -> { c: [r,g,b] 0..1, h: height 0..1, r: roughness 0..1 }
const KINDS = {
  brick: { color: 0x9a4a32, rough: 0.9, init: (o) => ({ rows: Math.round(8 * o.scale), cols: Math.round(4 * o.scale) }),
    px(u, v, o, k) {
      const row = Math.floor(v * k.rows), off = (row % 2) * 0.5;
      const bu = u * k.cols + off, col = Math.floor(bu);
      const fx = bu - col, fy = v * k.rows - row;
      const mortar = 0.06;
      const edge = Math.min(fx, 1 - fx) * (k.rows / k.cols) * 2, edgeY = Math.min(fy, 1 - fy);
      const inBrick = smooth(mortar * 0.6, mortar, Math.min(edge, edgeY));
      const id = hash2(((col % k.cols) + k.cols) % k.cols, row, o.seed);
      const n = fbm(u, v, 16, 4, o.seed);
      const brick = shade(mixC(o.base, rgb(0x6e3424), id * 0.6), 0.85 + n * 0.3 + (hash2(col, row, o.seed + 5) - 0.5) * 0.15);
      const mortarC = shade(rgb(0xb8b0a0), 0.8 + n * 0.3);
      return { c: mixC(mortarC, brick, inBrick), h: inBrick * (0.8 + n * 0.2), r: mix(0.95, 0.85, inBrick) };
    } },
  concrete: { color: 0x8c8a85, rough: 0.92,
    px(u, v, o) {
      const n = fbm(u, v, 4 * o.scale, 5, o.seed), fine = vnoise(u * 128, v * 128, 128, o.seed + 9);
      const stain = smooth(0.55, 0.75, fbm(u, v, 3, 4, o.seed + 3));
      const pit = fine > 0.93 ? 0.6 : 1;
      const [d1, d2] = worley(u, v, Math.round(5 * o.scale), o.seed + 4);
      const crack = 1 - smooth(0, 0.025, d2 - d1) * 0.0 - (1 - smooth(0.0, 0.02, d2 - d1)) * smooth(0.6, 0.7, fbm(u, v, 6, 3, o.seed + 8));
      const c = shade(mixC(o.base, shade(o.base, 0.6), stain * 0.6), (0.8 + n * 0.35) * pit * crack);
      return { c, h: n * 0.5 + fine * 0.15 + (pit < 1 ? -0.3 : 0) + (crack < 1 ? -0.4 : 0), r: 0.85 + fine * 0.1 };
    } },
  asphalt: { color: 0x2e2e30, rough: 0.95,
    px(u, v, o) {
      const g = vnoise(u * 256, v * 256, 256, o.seed), n = fbm(u, v, 6 * o.scale, 4, o.seed + 1);
      const stone = g > 0.8 ? 1.6 : g < 0.15 ? 0.6 : 1;
      const [d1, d2] = worley(u, v, Math.round(3 * o.scale), o.seed + 2);
      const crack = (1 - smooth(0, 0.015, d2 - d1)) * smooth(0.55, 0.65, fbm(u, v, 5, 3, o.seed + 3));
      return { c: shade(o.base, (0.85 + n * 0.3) * stone * (1 - crack * 0.6)), h: g * 0.4 + n * 0.3 - crack * 0.5, r: 0.9 + g * 0.08 };
    } },
  plaster: { color: 0xc9bfa8, rough: 0.9,
    px(u, v, o) {
      const n = fbm(u, v, 8 * o.scale, 5, o.seed), dirt = smooth(0.5, 0.8, fbm(u, v, 2, 4, o.seed + 2) * (0.6 + v * 0.6));
      const peel = smooth(0.66, 0.7, fbm(u, v, 5, 4, o.seed + 5));
      const c = mixC(shade(mixC(o.base, rgb(0x6b5f4a), dirt * 0.7), 0.88 + n * 0.2), rgb(0x8a8378), peel);
      return { c, h: n * 0.4 + (1 - peel) * 0.4, r: 0.9 };
    } },
  metal: { color: 0x7d8288, rough: 0.45, metal: 0.8, init: o => ({ plates: Math.max(1, Math.round(2 * o.scale)) }),
    px(u, v, o, k) {
      const brushed = vnoise(u * 4, v * 256, 256, o.seed) * 0.5 + vnoise(u * 8, v * 512, 512, o.seed + 1) * 0.5;
      const fu = (u * k.plates) % 1, fv = (v * k.plates) % 1;
      const seam = smooth(0, 0.012, Math.min(fu, 1 - fu, fv, 1 - fv));
      const rd = Math.min(Math.hypot(fu - 0.04, fv - 0.04), Math.hypot(fu - 0.96, fv - 0.04), Math.hypot(fu - 0.04, fv - 0.96), Math.hypot(fu - 0.96, fv - 0.96));
      const rivet = 1 - smooth(0.01, 0.016, rd);
      const n = fbm(u, v, 4, 4, o.seed + 3);
      return { c: shade(o.base, (0.8 + brushed * 0.3 + n * 0.1) * mix(0.5, 1, seam)), h: seam * 0.6 + rivet * 0.5 + brushed * 0.05, r: 0.35 + n * 0.25 };
    } },
  rust: { color: 0x7d8288, rough: 0.6, metal: 0.5,
    px(u, v, o) {
      const n = fbm(u, v, 4 * o.scale, 6, o.seed), fine = vnoise(u * 200, v * 200, 200, o.seed + 1);
      const r = smooth(0.42, 0.6, n + (fine - 0.5) * 0.15);
      const rustC = mixC(rgb(0x7a3a16), rgb(0xb0602a), fbm(u, v, 12, 3, o.seed + 2));
      const c = mixC(shade(o.base, 0.75 + fine * 0.25), shade(rustC, 0.8 + fine * 0.4), r);
      return { c, h: r * (0.5 + fine * 0.5), r: mix(0.4, 0.95, r), m: mix(0.8, 0.1, r) };
    } },
  wood: { color: 0x8a5a32, rough: 0.75,
    px(u, v, o) {
      const warp = fbm(u, v, 4, 4, o.seed) * 3;
      const ring = (Math.sin((u * 24 * o.scale + warp) * Math.PI * 2) * 0.5 + 0.5);
      const grain = vnoise(u * 64, v * 4, 64, o.seed + 1) * 0.5 + vnoise(u * 256, v * 8, 256, o.seed + 2) * 0.5;
      const knot = 1 - smooth(0, 0.08, worley(u, v, 3, o.seed + 3)[0]);
      return { c: shade(o.base, 0.7 + ring * 0.25 + grain * 0.15 - knot * 0.35), h: ring * 0.3 + grain * 0.3 - knot * 0.2, r: 0.7 + grain * 0.15 };
    } },
  planks: { color: 0x8a5a32, rough: 0.8, init: o => ({ n: Math.round(6 * o.scale) }),
    px(u, v, o, k) {
      const p = Math.floor(u * k.n), fu = u * k.n - p;
      const id = hash2(p, 0, o.seed);
      const endPos = (v + id) % 1; // one end joint per plank per tile, at a random height
      const gap = smooth(0, 0.04, Math.min(fu, 1 - fu)) * smooth(0, 0.006, Math.min(endPos, 1 - endPos));
      const warp = fbm(u, v, 3, 3, o.seed + p) * 2;
      const grain = Math.sin((fu * 6 + warp + vnoise(fu * 3, v * 30, 30, o.seed + p) * 2) * Math.PI) * 0.5 + 0.5;
      const c = shade(mixC(o.base, rgb(0x5a3a22), id * 0.7), (0.75 + grain * 0.25) * mix(0.25, 1, gap));
      return { c, h: gap * (0.8 + grain * 0.2), r: 0.75 + grain * 0.1 };
    } },
  grass: { color: 0x4d7a2e, rough: 0.95,
    px(u, v, o) {
      const n = fbm(u, v, 6 * o.scale, 5, o.seed), blade = vnoise(u * 160, v * 40, 160, o.seed + 1) * 0.5 + vnoise(u * 300, v * 80, 300, o.seed + 2) * 0.5;
      const dry = smooth(0.55, 0.75, fbm(u, v, 3, 4, o.seed + 3));
      const c = shade(mixC(o.base, rgb(0x8a8a3a), dry * 0.7), 0.6 + n * 0.35 + blade * 0.35);
      return { c, h: blade * 0.7 + n * 0.3, r: 0.9 };
    } },
  dirt: { color: 0x6e5236, rough: 0.97,
    px(u, v, o) {
      const n = fbm(u, v, 5 * o.scale, 5, o.seed), [d1, , id] = worley(u, v, Math.round(18 * o.scale), o.seed + 1);
      const pebble = (1 - smooth(0.12, 0.2, d1)) * (id > 0.6 ? 1 : 0);
      const c = mixC(shade(o.base, 0.7 + n * 0.45), shade(rgb(0x8a8070), 0.8 + id * 0.3), pebble);
      return { c, h: n * 0.5 + pebble * 0.5, r: 0.95 - pebble * 0.2 };
    } },
  sand: { color: 0xc8b083, rough: 0.95,
    px(u, v, o) {
      const ripple = Math.sin((v * 20 * o.scale + fbm(u, v, 3, 3, o.seed) * 4) * Math.PI * 2) * 0.5 + 0.5;
      const g = vnoise(u * 256, v * 256, 256, o.seed + 1);
      return { c: shade(o.base, 0.85 + ripple * 0.1 + g * 0.12), h: ripple * 0.5 + g * 0.2, r: 0.95 };
    } },
  cobble: { color: 0x7a7670, rough: 0.85,
    px(u, v, o) {
      const [d1, d2, id] = worley(u, v, Math.round(7 * o.scale), o.seed);
      const e = d2 - d1, stone = smooth(0.03, 0.12, e);
      const n = fbm(u, v, 16, 4, o.seed + 1);
      const c = mixC(shade(rgb(0x3a3630), 0.8 + n * 0.3), shade(mixC(o.base, rgb(0x8a7a66), id), 0.75 + n * 0.3 + id * 0.15), stone);
      return { c, h: Math.sqrt(stone) * (0.8 + n * 0.2), r: mix(0.98, 0.8, stone) };
    } },
  tiles: { color: 0xd8d4cc, rough: 0.35, init: o => ({ n: Math.round(4 * o.scale) }),
    px(u, v, o, k) {
      const fu = (u * k.n) % 1, fv = (v * k.n) % 1, tx = Math.floor(u * k.n), ty = Math.floor(v * k.n);
      const grout = smooth(0.015, 0.035, Math.min(fu, 1 - fu, fv, 1 - fv));
      const id = hash2(tx, ty, o.seed), n = fbm(u, v, 8, 4, o.seed + 1);
      const dirt = smooth(0.6, 0.8, fbm(u, v, 3, 4, o.seed + 2));
      const c = mixC(shade(rgb(0x6a655c), 0.8 + n * 0.3), shade(mixC(o.base, shade(o.base, 0.7), dirt * 0.5), 0.92 + id * 0.08), grout);
      return { c, h: grout * 0.7 + n * 0.05, r: mix(0.9, 0.3 + dirt * 0.4, grout) };
    } },
  stone: { color: 0x85827a, rough: 0.85,
    px(u, v, o) {
      const n = fbm(u, v, 4 * o.scale, 6, o.seed), [d1, d2] = worley(u, v, Math.round(4 * o.scale), o.seed + 1);
      const vein = 1 - smooth(0, 0.03, d2 - d1);
      const lichen = smooth(0.62, 0.72, fbm(u, v, 6, 4, o.seed + 2));
      const c = mixC(shade(o.base, 0.7 + n * 0.45 - vein * 0.25), rgb(0x6f7a4a), lichen * 0.6);
      return { c, h: n * 0.8 - vein * 0.3, r: 0.85 };
    } },
  roof: { color: 0x7a3a2e, rough: 0.8, init: o => ({ rows: Math.round(8 * o.scale), cols: Math.round(8 * o.scale) }),
    px(u, v, o, k) {
      const row = Math.floor(v * k.rows), off = (row % 2) * 0.5, bu = u * k.cols + off, col = Math.floor(bu);
      const fx = bu - col, fy = v * k.rows - row;
      const tile = smooth(0, 0.06, Math.min(fx, 1 - fx)) * (0.35 + 0.65 * fy);
      const id = hash2(((col % k.cols) + k.cols) % k.cols, row, o.seed), n = fbm(u, v, 12, 4, o.seed + 1);
      return { c: shade(mixC(o.base, rgb(0x4a2a20), id * 0.5), (0.55 + tile * 0.5) * (0.85 + n * 0.25)), h: tile, r: 0.8 };
    } },
  bark: { color: 0x5a4632, rough: 0.95,
    px(u, v, o) {
      const n = Math.round(9 * o.scale);
      const wav = fbm(u, v, 3, 3, o.seed) * 1.6 + vnoise(u * 4, v * 12, 12, o.seed + 1) * 0.5;
      const ridge = Math.abs(Math.sin((u * n + wav) * Math.PI));             // vertical furrows
      const plate = vnoise(u * n * 2, v * 6, 6, o.seed + 2);                  // breaks along the ridges
      const cross = smooth(0.82, 0.9, vnoise(u * n, v * 24, 24, o.seed + 3)); // small horizontal cracks
      const h = Math.pow(ridge, 0.6) * (0.75 + plate * 0.25) * (1 - cross * 0.6);
      const fine = vnoise(u * 256, v * 256, 256, o.seed + 4);
      return { c: shade(o.base, 0.3 + h * 0.7 + fine * 0.1), h, r: 0.95 };
    } },
};
export const TEXTURE_KINDS = Object.keys(KINDS);

const cache = new Map();

// Builds the textures for one kind. Returns { map, normalMap, roughnessMap, metalness, roughness }.
export function createTexture(kind, { size = 512, seed = 1, color = null, scale = 1, normalScale = 1, repeat = [1, 1] } = {}) {
  const K = KINDS[kind];
  if (!K) throw new Error(`Unknown texture kind "${kind}". Kinds: ${TEXTURE_KINDS.join(', ')}`);
  const key = [kind, size, seed, color, scale, normalScale, repeat.join('x')].join('|');
  if (cache.has(key)) return cache.get(key);
  const o = { seed, scale, base: rgb(color ?? K.color) };
  const k = K.init ? K.init(o) : {};
  const N = size, col = new Uint8ClampedArray(N * N * 4), rough = new Uint8ClampedArray(N * N * 4), H = new Float32Array(N * N);
  let metalSum = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = K.px((x + 0.5) / N, (y + 0.5) / N, o, k);
    const i = y * N + x;
    col[i * 4] = clamp01(p.c[0]) * 255; col[i * 4 + 1] = clamp01(p.c[1]) * 255; col[i * 4 + 2] = clamp01(p.c[2]) * 255; col[i * 4 + 3] = 255;
    H[i] = p.h;
    const r = clamp01(p.r ?? K.rough) * 255;
    rough[i * 4] = r; rough[i * 4 + 1] = r; rough[i * 4 + 2] = r; rough[i * 4 + 3] = 255; // three reads roughness from G
    metalSum += p.m ?? K.metal ?? 0;
  }
  // normal map from the height field (wrapping, so it stays seamless)
  const nrm = new Uint8ClampedArray(N * N * 4), strength = 2.5 * normalScale * (N / 512);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = (xx, yy) => H[((yy + N) % N) * N + ((xx + N) % N)];
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    nrm[i] = (-dx / len * 0.5 + 0.5) * 255; nrm[i + 1] = (dy / len * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / len * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  const out = { map: tex(col, true), normalMap: tex(nrm, false), roughnessMap: tex(rough, false), roughness: 1, metalness: metalSum / (N * N) };
  cache.set(key, out);
  return out;
}

// A MeshStandardMaterial using the generated maps. Extra options are passed to the material.
export function texturedMaterial(kind, { size, seed, color, scale, normalScale = 1, repeat = [1, 1], ...matOpts } = {}) {
  const t = createTexture(kind, { size, seed, color, scale, normalScale, repeat });
  return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: t.metalness,
    normalScale: new THREE.Vector2(normalScale, normalScale), ...matOpts });
}

// Re-computes UVs so a texture tiles every `tileSize` world units on any (scaled) mesh, instead of stretching:
// each face is projected along its main axis (box mapping). Bakes the mesh's scale into a copied geometry's UVs.
export function applyWorldUV(mesh, tileSize = 1) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = g.attributes.position, nor = g.attributes.normal || (g.computeVertexNormals(), g.attributes.normal);
  const s = mesh.scale, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * s.x, y = pos.getY(i) * s.y, z = pos.getZ(i) * s.z;
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / tileSize; uv[i * 2 + 1] = v / tileSize;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.geometry = g;
  return mesh;
}
