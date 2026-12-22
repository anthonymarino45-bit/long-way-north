// Sculpting with distance functions: describe a shape as "how far is this point from the surface" and get a smooth mesh with exact normals.
import * as THREE from 'three';
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, gauss = (x, s) => Math.exp(-x * x / (2 * s * s));
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), p = a / rx, q = b / ry, r = c / rz, k1 = Math.sqrt(p * p + q * q + r * r); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const cap = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), u = px - dx * t, v = py - dy * t, w = pz - dz * t; return Math.sqrt(u * u + v * v + w * w) - (r1 + (r2 - r1) * t); };
export const path = P => (x, y, z) => { let d = 1e9; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], e = cap(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]); if (e < d) d = e; } return d; };
// value noise
const H = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); return mix(mix(mix(H(i, j, k), H(i + 1, j, k), u), mix(H(i, j + 1, k), H(i + 1, j + 1, k), u), v), mix(mix(H(i, j, k + 1), H(i + 1, j, k + 1), u), mix(H(i, j + 1, k + 1), H(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };

/** f(x,y,z) -> distance; box [x0,y0,z0,x1,y1,z1]; h = grid step. Returns { pos, nor, idx } */
export function sculpt(f, box, h, { slack = 1.6, eps = h * .35 } = {}) {
  const n = [0, 1, 2].map(i => Math.ceil((box[i + 3] - box[i]) / h) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, S = 8;
  for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const c = f(box[0] + (i + S / 2) * h, box[1] + (j + S / 2) * h, box[2] + (k + S / 2) * h), far = Math.abs(c) > h * S * .87 * slack;
    for (let w = k; w < Math.min(k + S, nz); w++) for (let v = j; v < Math.min(j + S, ny); v++) for (let u = i; u < Math.min(i + S, nx); u++) V[at(u, v, w)] = far ? c : f(box[0] + u * h, box[1] + v * h, box[2] + w * h);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = V[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; } if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, t = 0; for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const s = c[a] / (c[a] - c[b]); x += mix(a & 1, b & 1, s); y += mix(a >> 1 & 1, b >> 1 & 1, s); z += mix(a >> 2, b >> 2, s); t++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(box[0] + (i + x / t) * h, box[1] + (j + y / t) * h, box[2] + (k + z / t) * h);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { // faces on grid edges that cross the surface
    const s = V[at(i, j, k)] < 0; for (let a = 0; a < 3; a++) { const o = V[a === 0 ? at(i + 1, j, k) : a === 1 ? at(i, j + 1, k) : at(i, j, k + 1)] < 0; if (o === s) continue; const q = a === 0 ? [id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]] : a === 1 ? [id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]] : [id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]]; if (q.some(v => v < 0)) continue; if (s) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  const nor = new Float32Array(pos.length), g = grad(f, eps); for (let i = 0; i < pos.length; i += 3) { let N; for (let r = 0; r < 2; r++) { N = g(pos[i], pos[i + 1], pos[i + 2]); const d = clamp(f(pos[i], pos[i + 1], pos[i + 2]), -h * .5, h * .5); pos[i] -= N[0] * d; pos[i + 1] -= N[1] * d; pos[i + 2] -= N[2] * d; } N = g(pos[i], pos[i + 1], pos[i + 2]); nor.set(N, i); }
  return { pos, nor, idx };
}
export const grad = (f, e) => (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.sqrt(a * a + b * b + c * c) || 1; return [a / l, b / l, c / l]; };
/** how open the surface is around a point: 1 = open, 0 = deep in a crease */
export const openness = (f, reach = [.25, .7, 1.6]) => (x, y, z, n) => { let o = 0, w = 0; reach.forEach((r, i) => { const k = 1 / (i + 1); o += k * clamp(f(x + n[0] * r, y + n[1] * r, z + n[2] * r) / r, 0, 1); w += k; }); return o / w; };
