// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Reusable buildings, props and vehicles for maps.
import * as THREE from 'three';
import { layBags } from './sandbags.js';
import { saloon } from './vehicles.js';
export { makeTruck, makeHalftrack } from './vehicles.js';
import { seeded } from './core.js';
export const PI = Math.PI, E = PI / 2, W = -PI / 2, S = 0, No = PI;
const R = seeded(1944), R2 = seeded(808);
export const rnd2 = R2;
export const rnd = R, rr = (a, b) => a + R() * (b - a), rp = a => a[Math.floor(R() * a.length)];
const WALLS = [0xd9c5a0, 0xcfb48a, 0xd8cdb8, 0xc9a98c, 0xbfc0ae, 0xd4b7a0, 0xc8bb98], SHUT = [0x4d6b78, 0x5a7355, 0x7a3b32, 0x6b5a48, 0x3f5568, 0x7c8a84], ROOFS = [0x9c5a3e, 0x8a4d38, 0x6d6560, 0xa5654a, 0x5f5f66];
let k;
export const useKit = x => { const o = k; k = x; return o; };
const tint = (c, a, b) => new THREE.Color(c).multiplyScalar(rr(a, b));
const quad = new THREE.PlaneGeometry(1, 1).toNonIndexed(), bag = new THREE.SphereGeometry(1, 7, 5).toNonIndexed();

export function windowAt(px, y, D, w, h, sc, lit, shutters = true) {
  if (lit) k.box('lit', 0xd08a40, px, y, D + .01, w, h, .06); else k.geo('window', new THREE.Color().setRGB(R2(), .5, .5), quad, px, y, D + .045, w, h, 1, 0, 0, 0, true);
  const f = 0xcfc8b8; k.box('plain', f, px, y, D + .06, .07, h, .05); for (const q of [1 / 6, -1 / 6]) k.box('plain', f, px, y + h * q, D + .055, w, .035, .035); for (const s of [-1, 1]) { k.box('plain', f, px + s * (w / 2 - .03), y, D + .055, .06, h, .05); k.box('plain', f, px, y + s * (h / 2 - .03), D + .055, w, .06, .05); }
  for (const s of [-1, 1]) k.box('stone', 0xcfc4ae, px + s * (w / 2 + .08), y, D + .07, .16, h + .1, .2);
  k.box('stone', 0xcfc4ae, px, y + h / 2 + .12, D + .09, w + .5, .24, .24); k.box('stone', 0xc4b9a3, px, y - h / 2 - .06, D + .13, w + .4, .12, .34); k.box('stone', 0xb5aa95, px, y + h / 2 + .27, D + .11, w + .6, .07, .3);
  if (shutters) for (const s of [-1, 1]) { const a = s * rr(.02, .22), x = px + s * (w * .75 + .16), sn = Math.sin(a), cs = Math.cos(a); k.box('wood', sc, x, y, D + .15, w / 2, h + .04, .05, a); k.geo('shutter', sc, quad, x + sn * .028, y, D + .15 + cs * .028, w / 2, h + .04, 1, 0, a, 0, true); for (const q of [-.36, .36]) k.box('metal', 0x1e2022, px + s * (w / 2 + .1), y + h * q, D + .2, .16, .04, .02); }
}
function door(px, D, col) {
  k.box('stone', 0xc4b9a3, px, 1.25, D + .05, 1.6, 2.6, .16); k.box('wood', col, px, 1.15, D + .12, 1.15, 2.3, .1); k.box('wood', 0x2a2018, px, 1.15, D + .18, .04, 2.2, .02);
  k.sph('metal', 0xb08d3a, px + .12, 1.1, D + .2, .05, .05, .05, 0, 6); k.box('stone', 0xa59a86, px, .09, D + .4, 1.7, .18, .7);
}
export function leafQuad(x, y, z, s, col, flat) { k.geo('leaf', col, quad, x, y, z, s, s, s, flat ? rr(-.25, .25) : rr(0, 6), flat ? rr(-.25, .25) : rr(0, 6), rr(0, 6), true); }
export function grass(x, z) { k.nc = [x, -3, z, 0]; const a = rr(0, 6), c = tint(0x93a052, .55, 1.05), w = rr(.4, .75), h = rr(.2, .42); for (const q of [0, 1.6]) k.geo('grass', c, quad, x, h / 2, z, w, h, 1, 0, a + q, 0, true); k.nc = null; }

export function house(x, z, w, d, ry, o = {}) {
  const fl = o.fl || rp([2, 2, 3]), H = 3.5 + (fl - 1) * 3, wall = o.wall || rp(WALLS), sc = o.sc || rp(SHUT), roof = o.roof || rp(ROOFS), mat = o.mat || (R() < .25 ? 'stone' : 'plaster'), shop = o.shop ?? R() < .35, rh = d * rr(.36, .46);
  k.at(x, 0, z, ry, () => {
    k.box(mat, wall, 0, H / 2, 0, w, H, d); k.solid(0, 0, w, d, 0, H + rh * .5);
    k.box('stone', 0x8d8371, 0, .4, 0, w + .12, .8, d + .12);
    for (const s of [-1, 1]) for (const t of [-1, 1]) for (let y = .95, i = 0; y < H - .2; y += .5, i++)
      k.box('stone', 0xbfb39b, s * (w / 2 - (i % 2 ? .13 : .2)), y, t * (d / 2 - (i % 2 ? .2 : .13)), i % 2 ? .34 : .5, .46, i % 2 ? .5 : .34);
    k.box('stone', 0xc9bea8, 0, H, 0, w + .5, .26, d + .5); for (let f = 1; f < fl; f++) k.box('stone', 0xbdb199, 0, f * 3 + .35, 0, w + .1, .14, d + .1);
    const a = Math.atan2(rh, d / 2), hd = d / 2 + .55, L = hd / Math.cos(a) + .1;
    for (const s of [-1, 1]) k.box('roof', roof, 0, H + .18 + rh - Math.tan(a) * hd / 2, s * hd / 2, w + .7, .18, L, 0, s * a);
    k.box('roof', 0x7a4a38, 0, H + rh + .26, 0, w + .72, .2, .36); k.gable(mat, wall, 0, H, 0, w, rh, d);
    for (let i = 0; i < 1 + (R() < .5); i++) { const cx = rr(-w * .4, w * .4), cz = rr(-.2, .2) * d; k.box('stone', 0x9a6b55, cx, H + rh * .8, cz, .9, 2.4, .7); for (const s of [-.2, .2]) k.cyl('plain', 0xa0522d, cx + s, H + rh * .8 + 1.4, cz, .13, .15, .5, 8); }
    if (R() < .4 && rh > 3) k.at(rr(-w * .25, w * .25), H + rh * .32, d * .3, 0, () => { k.box(mat, wall, 0, .6, 0, 1.4, 1.5, 1.6); windowAt(0, .65, .8, .7, .9, sc, false, false); for (const s of [-1, 1]) k.box('roof', roof, s * .45, 1.55, 0, 1.1, .12, 2, 0, 0, -s * .6); });
    for (const s of o.sides ? [0, 1, 2, 3] : [0, 2]) {
      const Ls = s % 2 ? d : w, D = (s % 2 ? w : d) / 2;
      k.at(0, 0, 0, s * PI / 2, () => {
        const n = Math.max(1, Math.floor((Ls - .8) / 2.7)), st = Ls / n, dr = s % 2 ? -1 : Math.floor(R() * n);
        for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) {
          const px = (i - (n - 1) / 2) * st;
          if (f === 0 && s === 0 && shop) continue;
          if (f === 0 && i === dr) { door(px, D, sc); continue; }
          if (R() < .06) continue;
          const y = f === 0 ? 1.95 : f * 3 + 2; windowAt(px, y, D, 1, f === 0 ? 1.5 : 1.65, sc, R() < .07);
          if (f === 1 && s === 0 && R() < .16) { k.box('stone', 0xb5aa95, px, y - 1, D + .45, 1.9, .14, .9); for (let q = -4; q <= 4; q++) k.box('metal', 0x24262a, px + q * .22, y - .5, D + .86, .03, .9, .03); k.box('metal', 0x24262a, px, y - .05, D + .86, 1.9, .05, .05); }
          else if (f >= 1 && R() < .22) { k.box('wood', 0x6a4a30, px, y - .98, D + .28, 1.1, .2, .28); for (let q = 0; q < 5; q++) k.sph('plain', rp([0xb03a3a, 0xd06a7a, 0xd9c14a, 0x4c6b34]), px - .42 + q * .21, y - .82, D + .28 + rr(-.06, .06), .11, .11, .11, 0, 6); }
        }
        if (s === 0 && shop) {
          const aw = rp([0x8c3030, 0x2f5a4a, 0x3a4f70, 0xa58a3a]); k.box('wood', sc, 0, 1.6, D + .06, w * .82, 3.1, .12);
          for (const q of [-1, 1]) { k.geo('window', new THREE.Color().setRGB(R2(), .5, .5), quad, q * w * .24, 1.75, D + .145, w * .26, 1.9, 1, 0, 0, 0, true); const fr = new THREE.Color(sc).multiplyScalar(1.25), gw = w * .26; for (const u of [-.5, 0, .5]) k.box('wood', fr, q * w * .24 + u * gw, 1.75, D + .16, .08, 1.98, .08); for (const u of [.95, .45, -.95]) k.box('wood', fr, q * w * .24, 1.75 + u, D + .16, gw, .07, .08); k.box('wood', fr, q * w * .24, .4, D + .14, gw * .9, .45, .06); }
          k.box('wood', 0x6a4c36, 0, 1.2, D + .15, 1.2, 2.4, .08); k.geo('window', new THREE.Color().setRGB(R2(), .5, .5), quad, 0, 1.75, D + .2, .75, 1, 1, 0, 0, 0, true); k.box('wood', 0x584638, 0, 3.15, D + .2, w * .8, .5, .1); for (const u of [-.27, .27]) k.box('wood', 0x7a6248, 0, 3.15 + u, D + .22, w * .82, .06, .14);
          for (let q = 0; q < 12; q++) k.box('plain', q % 2 ? 0xd8d0bc : aw, (q - 5.5) * w * .8 / 12, 2.72, D + .78, w * .8 / 12, .05, 1.4, 0, .36);
        }
      });
    }
    if (R() < .3) for (let i = 0; i < 26; i++) leafQuad(w / 2 * rp([-1, 1]) * rr(.75, 1), rr(.2, H * .75), d / 2 + .16, rr(.6, 1), tint(0x4e6a30, .6, 1.2), true);
    // gutters, downpipes, weeds at the wall base
    for (const s of [-1, 1]) { k.cyl('metal', 0x5c605a, 0, H + .08, s * (d / 2 + .5), .08, .08, w + .6, 8, 0, PI / 2); k.cyl('metal', 0x565a54, w / 2 - .35, H / 2, s * (d / 2 + .2), .05, .05, H, 8); for (const y of [.8, H * .5, H - .6]) k.cyl('metal', 0x3c3f3b, w / 2 - .35, y, s * (d / 2 + .2), .065, .065, .06, 8); }
    for (let i = 0; i < w * 1.6; i++) { const s = rp([-1, 1]), q = rr(.15, .38); k.geo('grass', tint(0x8a9448, .5, 1), quad, rr(-w / 2, w / 2), q / 2, s * (d / 2 + .16), rr(.3, .6), q, 1, 0, 0, 0, true); }
  });
}
/** A tapering, crooked limb. */
function limb(pts, rad, seg = 9) {
  const P = [], N = [], U = [], ring = pts.map((p, i) => { const d = new THREE.Vector3().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(), a = new THREE.Vector3(1, 0, .3).cross(d).normalize(), b = new THREE.Vector3().crossVectors(d, a); return Array.from({ length: seg + 1 }, (_, j) => { const t = j / seg * 6.2832, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); return { n, p: p.clone().addScaledVector(n, rad[i] * (1 + .13 * Math.sin(t * 3 + i * .8) + .07 * Math.sin(t * 5 + i * 2))), u: [j / seg * Math.max(1, Math.round(rad[0] * 6)), i * .45] }; }); });
  for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < seg; j++) for (const q of [ring[i][j], ring[i][j + 1], ring[i + 1][j], ring[i][j + 1], ring[i + 1][j + 1], ring[i + 1][j]]) { P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); U.push(...q.u); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); k.geo('bark', 0xb5a68e, g, 0, 0, 0, 1, 1, 1, 0, 0, 0, true);
}
export function tree(x, z, h = 6, solid = true) {
  const v = (a, b, c) => new THREE.Vector3(a, b, c), r2 = (a, b) => a + R2() * (b - a), lx = r2(-.25, .25), lz = r2(-.25, .25), r0 = h * .038, top = h * .48, trunk = [], tr = []; for (let i = 0; i <= 7; i++) { const t = i / 7; trunk.push(v(x + lx * t * t + Math.sin(t * 5 + x) * .06, -.05 + t * top, z + lz * t * t + Math.cos(t * 4 + z) * .06)); tr.push(r0 * (1 - t * .42 + Math.exp(-t * 9) * .75)); }
  limb(trunk, tr, solid ? 11 : 6); const e = trunk[7], tips = [], n = solid ? 6 : 4; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r2(-.4, .4), up = r2(.5, 1.1), L = h * r2(.2, .31), s = trunk[5 + i % 3], p = [], q = []; for (let j = 0; j <= 4; j++) { const t = j / 4; p.push(v(s.x + Math.cos(a) * L * t * .85, s.y + L * (up * t + t * t * .25), s.z + Math.sin(a) * L * t * .85)); q.push(r0 * .5 * (1 - t * .8)); } limb(p, q, 6); tips.push(p[4], p[3], p[2]); if (solid) for (let b = 0; b < 2; b++) { const w = p[2 + b], an = a + r2(-1.1, 1.1), l2 = L * .55, z2 = v(w.x + Math.cos(an) * l2, w.y + l2 * r2(.2, .8), w.z + Math.sin(an) * l2); limb([w, v((w.x + z2.x) / 2, (w.y + z2.y) / 2 + .08, (w.z + z2.z) / 2), z2], [r0 * .2, r0 * .13, r0 * .05], 5); tips.push(z2, z2); } } tips.push(v(e.x, h * .88, e.z));
  const c = rp([0x8aa04c, 0x98a854, 0x7c9648, 0xa8a850]); k.nc = [x, h * .62, z, .6]; const m = solid ? 300 : 80; for (let i = 0; i < m; i++) { const t = tips[i % tips.length], s = h * (solid ? .125 : .17), dx = (R2() + R2() - 1) * s, dy = (R2() + R2() - 1) * s * .8, dz = (R2() + R2() - 1) * s, px = t.x + dx, py = t.y + dy, pz = t.z + dz, o = Math.min(1, Math.hypot(px - x, (py - h * .68) * 1.1, pz - z) / (h * .34)); k.geo('leaf', new THREE.Color(c).multiplyScalar(r2(.55, .68) + .5 * o), quad, px, py, pz, ...Array(3).fill(r2(.5, .85) * h / 6 * (solid ? 1 : 1.9)), r2(0, 6), r2(0, 6), r2(0, 6), true); } k.nc = null;
  if (solid) k.solid(x, z, .5, .5, 0, h * .5);
}
export function poplar(x, z) { const h = rr(9, 14); k.cyl('bark', 0x8a7c66, x, 1, z, .2, .3, 2, 6); k.nc = [x, 6, z, 1]; for (let i = 0; i < 75; i++) { const y = R(), q = 1.1 * Math.sin(PI * Math.min(1, y * .9 + .08)), a = R() * 7; leafQuad(x + Math.cos(a) * q, 1 + y * h, z + Math.sin(a) * q, rr(1.2, 1.9), tint(0x5d7536, .6, 1.1)); } k.nc = null; }
export function hedge(x, z, w, d) { k.box('ground', 0x3d5228, x, .45, z, w, .9, d); const n = Math.ceil(w * d * 5); for (let i = 0; i < n; i++) leafQuad(x + rr(-.5, .5) * (w + .2), rr(.2, 1.1), z + rr(-.5, .5) * (d + .3), rr(.5, .8), tint(0x66803a, .6, 1.1)); const o = [k.nc]; const A = 2 * (w + d) + w * d; for (let i = 0; i < A * 24; i++) { let px = (R2() - .5) * w, pz = (R2() - .5) * d, py = .15 + R2() * .8; const t = R2(); if (t < .42) py = .92 + R2() * .1; else if (t < .42 + .58 * w / (w + d)) pz = Math.sign(pz) * (d / 2 + R2() * .12); else px = Math.sign(px) * (w / 2 + R2() * .12); k.nc = [x + px * .6, .2, z + pz * .6, .25]; k.geo('leaf', new THREE.Color(0x7c9448).multiplyScalar(.5 + R2() * .35 + py * .25), quad, x + px, py, z + pz, .5, .5, .5, R2() * 6, R2() * 6, R2() * 6, true); } k.nc = o[0]; k.solid(x, z, w, d, 0, 1); }
export function sandbags(x, z, len, ry, rows = 5) {
  k.at(x, 0, z, ry, () => {
    layBags(k, len, rows);
    k.solid(0, 0, len, .65, 0, rows * .21);
  });
}
export function crate(x, z, s = 1, ry = 0, y = 0) {
  k.at(x, y, z, ry, () => {
    k.box('wood', 0x8a7048, 0, s / 2, 0, s, s, s);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.box('wood', 0x6a5232, a * s * .46, s / 2, b * s * .5, s * .1, s, .04); k.box('wood', 0x6a5232, a * s * .5, s / 2, b * s * .46, .04, s, s * .1); k.box('wood', 0x6a5232, 0, s / 2 + a * s * .46, b * s * .51, s, s * .1, .03); }
    k.solid(0, 0, s, s, 0, s);
  });
}
export function barrel(x, z, col = 0x4a5a48) { k.cyl('metal', col, x, .45, z, .3, .3, .9, 12); for (const q of [.1, .45, .8]) k.cyl('metal', col, x, q, z, .32, .32, .05, 12); k.solid(x, z, .55, .55, 0, .9); }
export function wall(x, z, w, ry = 0, h = 2.6, col = 0xb0a48c) { k.at(x, 0, z, ry, () => { k.box('stone', col, 0, h / 2, 0, w, h, .5); k.box('stone', 0x968b77, 0, h + .07, 0, w + .1, .18, .7); k.solid(0, 0, w, .5, 0, h); }); }
export function rubble(x, z, rad, n, h = .7) {
  for (let i = 0; i < n; i++) { const a = R() * 7, q = rad * Math.sqrt(R()); k.rock(R() < .6 ? 'stone' : 'plaster', rp([0x9b917f, 0xb0a48c, 0x8a5f4a]), x + Math.cos(a) * q, rr(0, h) * (1 - q / rad), z + Math.sin(a) * q, rr(.14, .42), R); }
  for (let i = 0; i < n / 8; i++) k.box('wood', 0x4a3a2c, x + rr(-rad, rad) * .7, rr(.2, h), z + rr(-rad, rad) * .7, .16, .16, rr(1.2, 2.6), rr(0, 6), rr(-.3, .3));
}
export function ruinWall(x, z, w, ry, h) { k.at(x, 0, z, ry, () => { k.box('plaster', 0xc9b48e, 0, h / 2, 0, w, h, .5); k.solid(0, 0, w, .5, 0, h); for (let i = 0; i < w * 2; i++) k.box('stone', 0xa08f74, (i + .5) * .5 - w / 2, h + rr(-.1, .5), 0, .5, rr(.3, 1.1), .48); }); }
export function lamp(x, z) { k.cyl('metal', 0x23282a, x, 1.8, z, .05, .08, 3.6, 8); k.cyl('metal', 0x23282a, x, .25, z, .13, .18, .5, 8); k.box('lit', 0xe0b070, x, 3.75, z, .26, .4, .26); k.cone('metal', 0x23282a, x, 4.08, z, .28, .3, 4, PI / 4); k.solid(x, z, .25, .25, 0, 3.6); }
export function hedgehog(x, z) { for (const b of [0, 2.1, 4.2]) k.box('metal', 0x5a4538, x, .62, z, .14, 1.9, .14, b, .8); k.solid(x, z, 1.1, 1.1, 0, 1.1); }
export function cart(x, z, ry) {
  k.at(x, 0, z, ry, () => {
    k.box('wood', 0x7a5a38, 0, .75, 0, 1.5, .1, 2.8);
    for (const s of [-1, 1]) { k.box('wood', 0x6a4c2e, s * .75, 1, 0, .07, .5, 2.8); k.cyl('wood', 0x4a3826, s * .9, .6, -.1, .6, .6, .1, 14, 0, PI / 2); k.cyl('wood', 0x7a5a38, s * .92, .6, -.1, .2, .2, .16, 10, 0, PI / 2); k.box('wood', 0x6a4c2e, s * .5, .6, 2.2, .08, .08, 1.8, 0, .18); }
    for (let i = 0; i < 7; i++) k.sph('ground', 0x8a7238, rr(-.3, .3), .98 + rr(0, .15), rr(-.95, .95), .42, .28, .45, R() * 6, 7); for (let i = 0; i < 150; i++) { const x = (R2() - .5) * 1.4, z = (R2() - .5) * 2.6, t = .6 + R2() * .4; k.geo('grass', new THREE.Color(0xd8b25c).multiplyScalar(t), quad, x, 1 + R2() * .42 * (1 - Math.abs(x) * .7), z, .55, .4, 1, R2() * 6, R2() * 6, R2() * 6, true); }
    k.solid(0, 0, 1.9, 2.9, 0, 1.2);
  });
}
export const car = (x, z, ry, burnt, col) => saloon(k, x, z, ry, burnt, col);
export function tent(x, z, ry) { k.at(x, 0, z, ry, () => { const a = Math.atan2(2.4, 1.9); for (const s of [-1, 1]) k.box('plain', 0x6b6b4c, s * .95, 1.2, 0, .06, 3.1, 4, 0, 0, s * (PI / 2 - a)); k.gable('plain', 0x55553c, 0, 0, 0, .01, .01, .01); k.geo('plain', 0x55553c, triG, 0, 0, -1.9, 3.6, 2.3, .05); k.solid(0, 0, 3.2, 4, 0, 2.2); }); }
const triG = (() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); })();
export const pediment = (col, x, y, z, w, h, d) => k.geo('stone', col, triG, x, y, z, w, h, d);
export function wagon(x, z) {
  k.at(x, 0, z, 0, () => {
    k.box('wood', 0x6a3b2c, 0, 2.2, 0, 9, 2.6, 2.6); k.box('metal', 0x2b2a28, 0, .8, 0, 9.4, .25, 2.2); k.box('roof', 0x4a4642, 0, 3.58, 0, 9.3, .16, 2.9); k.box('wood', 0x4e2a20, 0, 2.2, 1.34, 2.4, 2.3, .1);
    for (const s of [-1, 1]) for (const q of [-3.4, -2.3, 2.3, 3.4]) k.cyl('metal', 0x252423, q, .5, s * .8, .48, .48, .12, 14, PI / 2);
    for (let i = -4; i <= 4; i += 1.6) k.box('metal', 0x2b2a28, i, 2.2, 1.33, .1, 2.6, .06); k.solid(0, 0, 9.2, 2.7, 0, 3.6);
  });
}
export function bench(x, z, ry) { k.at(x, 0, z, ry, () => { k.box('wood', 0x5c4a35, 0, .45, 0, 1.8, .07, .5); k.box('wood', 0x5c4a35, 0, .8, -.24, 1.8, .35, .06); for (const s of [-1, 1]) k.box('metal', 0x23282a, s * .7, .25, 0, .07, .5, .45); k.solid(0, 0, 1.8, .5, 0, .5); }); }
export function mgGun(x, z, ry, y = 1.05) { k.at(x, y, z, ry, () => { k.box('metal', 0x23241f, 0, .12, .1, .08, .12, 1); k.cyl('metal', 0x23241f, 0, .13, .8, .035, .035, .6, 8, PI / 2); for (const s of [-1, 1]) k.box('metal', 0x23241f, s * .14, -.02, .7, .03, .4, .03, 0, 0, s * .5); k.box('metal', 0x3a3a28, -.14, .06, .15, .18, .16, .2); }); }
export function tank(kk, c, x, z) {
  kk.cyl('metal', c, x, 2.6, z, 3, 3, 5, 24); kk.cyl('metal', c, x, 5.4, z, .6, 3.05, .6, 24); for (const y of [.5, 2.6, 4.7]) kk.cyl('metal', new THREE.Color(c).multiplyScalar(.8), x, y, z, 3.06, 3.06, .12, 24);
  for (let y = .4; y < 5.2; y += .4) kk.box('metal', 0x2a2a28, x, y, z + 3.1, .5, .05, .05); for (const s of [-.25, .25]) kk.box('metal', 0x2a2a28, x + s, 2.6, z + 3.1, .05, 5.2, .05);
}
export function cellar(x, z) {
  k.at(x, 0, z, 0, () => {
    k.box('stone', 0x8f8572, 0, .15, 0, 1.9, .3, 1.7); for (const s of [-1, 1]) { k.box('wood', 0x55683f, s * .4, .36, 0, .76, .1, 1.4, 0, .12); k.box('metal', 0x22201d, s * .12, .44, 0, .06, .06, .3); }
    k.box('metal', 0x2a2a28, .95, .5, -.8, .08, 1, .08); k.box('lit', 0xffc070, .95, 1.1, -.8, .18, .26, .18); k.solid(0, 0, 1.9, 1.7, 0, .42);
  });
}
export function flagMesh(kind, w = 2.4, h = 1.5) {
  const C = document.createElement('canvas'); C.width = 192; C.height = 128; const g = C.getContext('2d');
  if (kind === 'free') ['#2a3f86', '#ece6d8', '#b3282d'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 128); });
  else { g.fillStyle = '#8d1f1f'; g.fillRect(0, 0, 192, 128); g.fillStyle = '#16130f'; g.fillRect(0, 40, 192, 48); g.strokeStyle = '#d8cfb8'; g.lineWidth = 5; g.strokeRect(-8, 38, 208, 52); }
  const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace; const geo = new THREE.PlaneGeometry(w, h, 14, 8); geo.translate(w / 2, 0, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .9 })); m.castShadow = true; m.frustumCulled = false; m.userData.base = geo.attributes.position.array.slice(); m.userData.w = w; return m;
}
