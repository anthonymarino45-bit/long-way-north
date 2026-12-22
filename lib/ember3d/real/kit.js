// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Geometry kit: accumulates primitives into one merged mesh per material.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, UV } from './textures.js';
import { addCol } from './core.js';
const cache = {}, C = (k, f) => cache[k] || (cache[k] = (g => g.index ? g.toNonIndexed() : g)(f()));
const boxG = () => C('b', () => new THREE.BoxGeometry(1, 1, 1));
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
/** Cut a merged buffer into map squares so the renderer can skip whatever is out of sight. */
function split(B, S = 48) { if (B.p.length < 9 * 5000) return [B];
  const out = new Map(); for (let t = 0; t < B.p.length; t += 9) { const key = Math.floor((B.p[t] + B.p[t + 3] + B.p[t + 6]) / 3 / S) * 1000 + Math.floor((B.p[t + 2] + B.p[t + 5] + B.p[t + 8]) / 3 / S); let o = out.get(key); if (!o) out.set(key, o = { p: [], n: [], u: [], c: [] }); for (let i = 0; i < 9; i++) { o.p.push(B.p[t + i]); o.n.push(B.n[t + i]); o.c.push(B.c[t + i]); } const w = t / 3 * 2; for (let i = 0; i < 6; i++) o.u.push(B.u[w + i]); }
  return [...out.values()];
}
export class Kit {
  constructor(world = true) { this.world = world; this.b = {}; this.x = 0; this.y = 0; this.z = 0; this.th = 0; }
  toWorld(x, z) { const c = Math.cos(this.th), s = Math.sin(this.th); return [this.x + x * c + z * s, this.z - x * s + z * c]; }
  at(x, y, z, th, fn) { const o = [this.x, this.y, this.z, this.th]; const [a, b] = this.toWorld(x, z); this.x = a; this.z = b; this.y += y; this.th += th; fn(); [this.x, this.y, this.z, this.th] = o; }
  geo(mat, col, g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, keepUV = false) {
    if (g.index) g = g.toNonIndexed();
    const B = this.b[mat] || (this.b[mat] = { p: [], n: [], u: [], c: [] }), P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv;
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); _n.getNormalMatrix(_m); _c.set(col);
    const c = Math.cos(this.th), s = Math.sin(this.th), uv = UV[mat] || .5;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); _w.fromBufferAttribute(Nn, i).applyMatrix3(_n).normalize(); if (!(_w.lengthSq() > .5)) _w.set(0, 1, 0); if (this.nc) _w.set(_v.x - this.nc[0], (_v.y - this.nc[1]) * 1.2 + this.nc[3], _v.z - this.nc[2]).normalize();
      if (keepUV) B.u.push(U.getX(i), U.getY(i));
      else { const ax = Math.abs(_w.x), ay = Math.abs(_w.y), az = Math.abs(_w.z); if (ay >= ax && ay >= az) B.u.push(_v.x * uv, -_v.z * uv); else if (ax > az) B.u.push(_v.z * uv, _v.y * uv); else B.u.push(_v.x * uv, _v.y * uv); }
      B.p.push(this.x + _v.x * c + _v.z * s, this.y + _v.y, this.z - _v.x * s + _v.z * c);
      B.n.push(_w.x * c + _w.z * s, _w.y, -_w.x * s + _w.z * c); B.c.push(_c.r, _c.g, _c.b);
    }
  }
  box(mat, col, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { if (!this.world && Math.min(w, h, d) > .04) return this.geo(mat, col, new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * .22), x, y, z, 1, 1, 1, rx, ry, rz); this.geo(mat, col, boxG(), x, y, z, w, h, d, rx, ry, rz); }
  bx(mat, col, x, y, z, w, h, d, ry = 0, o) { this.box(mat, col, x, y, z, w, h, d, ry); this.solid(x, z, w, d, y - h / 2, y + h / 2, ry, o); }
  cyl(mat, col, x, y, z, rt, rb, h, seg = 10, rx = 0, rz = 0, ry = 0) { this.geo(mat, col, C(`c${rt.toFixed(3)},${rb.toFixed(3)},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg)), x, y, z, 1, h, 1, rx, ry, rz); }
  sph(mat, col, x, y, z, sx, sy = sx, sz = sx, ry = 0, seg = 9) { this.geo(mat, col, C('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3))), x, y, z, sx, sy, sz, 0, ry, 0); }
  rock(mat, col, x, y, z, s, r) { this.geo(mat, col, C('i', () => new THREE.IcosahedronGeometry(1, 0)), x, y, z, s * (.7 + r() * .6), s * (.5 + r() * .5), s * (.7 + r() * .6), r() * 6, r() * 6, r() * 6); }
  gable(mat, col, x, y, z, w, h, d) { this.geo(mat, col, C('g', () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); g.rotateY(Math.PI / 2); return g; }), x, y, z, w, h, d); }
  cone(mat, col, x, y, z, r, h, seg = 4, ry = 0) { this.geo(mat, col, C('k' + seg, () => new THREE.ConeGeometry(1, 1, seg)), x, y, z, r, h, r, 0, ry, 0); }
  solid(x, z, w, d, y0, y1, ry = 0, o) { if (!this.world) return; const [a, b] = this.toWorld(x, z); return addCol(a, b, w, d, this.y + y0, this.y + y1, this.th + ry, o); }
  build(group = new THREE.Group()) {
    const parts = []; for (const k in this.b) parts.push(...(this.world ? split(this.b[k]) : [this.b[k]]).map(B => [k, B]));
    for (const [k, B] of parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
      const m = new THREE.Mesh(g, M[k]); m.castShadow = k !== 'cobble' && k !== 'grass'; m.userData.noAO = k === 'leaf' || k === 'grass'; m.receiveShadow = true; m.userData.noRefl = k === 'grass'; group.add(m);
    }
    this.b = {}; return group;
  }
}
