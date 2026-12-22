// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Filled burlap sandbags: a few lumpy, sewn-ended bag shapes, instanced and laid in bonded courses.
import * as THREE from 'three';
import { M } from './textures.js';
const PI = Math.PI, list = []; let seed = 77; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, rr = (a, b) => a + (b - a) * R();
function bagGeo(v, L = 22, A = 16) {
  const p = [], uv = [], col = [], ix = [], a1 = v * 2.1, a2 = v * 1.3 + .7;
  for (let i = 0; i <= L; i++) {
    const s = i / L * 2 - 1, t = Math.sign(s) * (1 - Math.pow(1 - Math.abs(s), 1.35)), at = Math.abs(t), h = .118 * Math.pow(Math.max(0, 1 - at ** 6), .55) + .011 * (1 - at ** 30), w = .188 * (1 - .2 * at ** 5) * (at > .95 ? 1.07 : 1);
    for (let j = 0; j <= A; j++) {
      const f = -PI / 2 + j / A * PI * 2, c = Math.cos(f), n = Math.sin(f), lump = 1 + .05 * Math.sin(t * 4.2 + a1 + c * 1.5) + .035 * Math.sin(t * 9 - a2 + f * 2) + (at > .7 ? .05 * Math.sin(f * 7 + a1) * (at - .7) / .3 : 0);
      const y = h * Math.sign(n) * Math.pow(Math.abs(n), .8) * (n < 0 ? .88 : lump) - .02 * at ** 3 - (n > 0 ? .012 * Math.exp(-((t - .2 * Math.sin(a1)) ** 2) * 9) : 0);
      p.push(.315 * t + .012 * c * Math.sin(a2), y, w * Math.sign(c) * Math.pow(Math.abs(c), .75) * lump); uv.push((t + 1) / 2, j / A);
      const o = (n < 0 ? .5 + .5 * Math.max(0, 1 + n * 1.5) : 1) * (1 - .15 * at ** 8); col.push(o * 1.08, o * 1.0, o * .88);
    }
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const make = I => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  let g = make(ix); const mid = Math.floor(L / 2) * (A + 1) + A / 2; if (g.attributes.normal.getY(mid) < 0) { const I = []; for (let i = 0; i < ix.length; i += 3) I.push(ix[i], ix[i + 2], ix[i + 1]); g = make(I); } return g;
}
const TONE = [0x9c8a66, 0x92815f, 0xa39270, 0x877a5c, 0x8c8467, 0x7d7055];
export function layBags(k, len, rows) {
  const put = (x, y, z, ry, rx = 0, rz = 0, s = 1) => { const [a, b] = k.toWorld(x, z); list.push({ p: [a, k.y + y, b], r: [rx, k.th + ry, rz], s: [s * rr(.96, 1.05), s * rr(.95, 1.06), s * rr(.96, 1.06)], v: Math.floor(R() * 5), c: new THREE.Color(TONE[Math.floor(R() * 6)]).multiplyScalar(rr(.86, 1.1)) }); };
  for (let r = 0; r < rows; r++) {
    const y = .115 + r * .2, half = len / 2 - r * .025, j = () => rr(-.015, .015);
    if (r % 2 === 0) { const n = Math.max(2, Math.round(len / .58)), st = half * 2 / n; for (const q of [-.175, .175]) for (let i = 0; i < n; i++) put(-half + (i + .5) * st + j(), y + j(), q * (1 - r * .03) + j(), rr(-.07, .07) + (R() < .5 ? PI : 0), rr(-.07, .07), rr(-.05, .05)); }
    else { const n = Math.max(2, Math.round(len / .375)), st = half * 2 / n; for (let i = 0; i < n; i++) put(-half + (i + .5) * st + j(), y + j(), j() * 2, PI / 2 + rr(-.1, .1) + (R() < .5 ? PI : 0), rr(-.06, .06), rr(-.04, .04), 1.02); }
  }
  for (const s of [-1, 1]) if (R() < .6) put(s * (len / 2 + .05), .11, rr(.42, .55) * (R() < .5 ? 1 : -1), rr(-.8, .8), rr(-.1, .1), 0);
}
const groups = [];
export function buildBags(scene) {
  const hi = [1, 2, 3].map(v => bagGeo(v)), lo = [1, 2, 3].map(v => bagGeo(v, 8, 8)), cells = new Map(); for (const b of list) { const key = Math.floor(b.p[0] / 20) + ',' + Math.floor(b.p[2] / 20) + ',' + b.v % 3; (cells.get(key) || cells.set(key, []).get(key)).push(b); }
  list.length = 0; const d = new THREE.Object3D(); d.rotation.order = 'YXZ';
  for (const L of cells.values()) {
    const m = new THREE.InstancedMesh(lo[L[0].v % 3], M.burlap, L.length); let x = 0, z = 0;
    L.forEach((b, i) => { x += b.p[0] / L.length; z += b.p[2] / L.length; d.position.set(...b.p); d.rotation.set(...b.r); d.scale.set(...b.s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, b.c); });
    m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); groups.push({ m, x, z, hi: hi[L[0].v % 3], lo: lo[L[0].v % 3], rad: m.boundingSphere.radius });
  }
}
/** Full detail only for the bags you are standing near. */
export function lodBags(c) { for (const g of groups) { const n = Math.hypot(g.x - c.x, g.z - c.z) < g.rad + 11 ? g.hi : g.lo; if (g.m.geometry !== n) g.m.geometry = n; } }
