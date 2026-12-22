// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Shared state, maths, collision world and navigation grid.
import * as THREE from 'three';
export const G = { agents: [], time: 0, state: 'menu', diff: 1, stats: {} };
if (typeof window !== 'undefined') window.__G = G;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const dampAng = (a, b, l, dt) => a + wrap(b - a) * (1 - Math.exp(-l * dt));
export const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
export function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- colliders: yaw-rotated boxes ---------- */
export const cols = [];
const CS = 6, grid = new Map();
const key = (i, j) => i * 4096 + j;
export function addCol(x, z, w, d, y0, y1, th = 0, o = {}) {
  const c = { x, z, hx: w / 2, hz: d / 2, y0, y1, c: Math.cos(th), s: Math.sin(th), r: Math.hypot(w, d) / 2, th, off: false, ...o };
  cols.push(c); if (grid.size) insert(c); return c;
}
function insert(c) {
  for (let i = Math.floor((c.x - c.r - 1) / CS); i <= Math.floor((c.x + c.r + 1) / CS); i++)
    for (let j = Math.floor((c.z - c.r - 1) / CS); j <= Math.floor((c.z + c.r + 1) / CS); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
    }
}
export function buildGrid() { grid.clear(); cols.forEach(insert); }
const NONE = [];
const near = (x, z) => grid.get(key(Math.floor(x / CS), Math.floor(z / CS))) || NONE;

const hit = { t: 0, nx: 0, ny: 0, nz: 0, c: null };
/** Ray against world. Returns shared hit object or null. */
export function ray(ox, oy, oz, dx, dy, dz, max) {
  let best = max, f = false;
  if (dy < -1e-6) { const t = -oy / dy; const gx = ox + dx * t; if (t > 0 && t < best && !(gx > 42.5 && gx < 57.5)) { best = t; f = true; hit.nx = 0; hit.ny = 1; hit.nz = 0; hit.c = null; } }
  const hl = Math.hypot(dx, dz);
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i]; if (c.off || c.ghost) continue;
    const rx = ox - c.x, rz = oz - c.z;
    if (Math.abs(rx * dz - rz * dx) > c.r * hl + 1e-4) continue;
    const lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c, ex = dx * c.c - dz * c.s, ez = dx * c.s + dz * c.c;
    let t0 = -1e9, t1 = best, ax = -1, sg = 0;
    // x
    if (Math.abs(ex) < 1e-9) { if (Math.abs(lx) > c.hx) continue; } else { const a = (-c.hx - lx) / ex, b = (c.hx - lx) / ex; const lo = Math.min(a, b), h2 = Math.max(a, b); if (lo > t0) { t0 = lo; ax = 0; sg = -Math.sign(ex); } if (h2 < t1) t1 = h2; if (t0 > t1) continue; }
    if (Math.abs(ez) < 1e-9) { if (Math.abs(lz) > c.hz) continue; } else { const a = (-c.hz - lz) / ez, b = (c.hz - lz) / ez; const lo = Math.min(a, b), h2 = Math.max(a, b); if (lo > t0) { t0 = lo; ax = 2; sg = -Math.sign(ez); } if (h2 < t1) t1 = h2; if (t0 > t1) continue; }
    if (Math.abs(dy) < 1e-9) { if (oy < c.y0 || oy > c.y1) continue; } else { const a = (c.y0 - oy) / dy, b = (c.y1 - oy) / dy; const lo = Math.min(a, b), h2 = Math.max(a, b); if (lo > t0) { t0 = lo; ax = 1; sg = -Math.sign(dy); } if (h2 < t1) t1 = h2; if (t0 > t1) continue; }
    if (t0 <= 0 || t0 >= best) continue;
    best = t0; f = true; hit.c = c;
    if (ax === 1) { hit.nx = 0; hit.ny = sg; hit.nz = 0; } else { const nx = ax === 0 ? sg : 0, nz = ax === 2 ? sg : 0; hit.ny = 0; hit.nx = nx * c.c + nz * c.s; hit.nz = -nx * c.s + nz * c.c; }
  }
  if (!f) return null; hit.t = best; return hit;
}
export function los(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < .01) return true;
  const h = ray(ax, ay, az, dx / l, dy / l, dz / l, l - .05); return !h;
}
export function moveCircle(p, r, h) {
  for (let it = 0; it < 2; it++) for (const c of near(p.x, p.z)) {
    if (c.off || c.y1 <= p.y + .46 || c.y0 >= p.y + h) continue;
    const rx = p.x - c.x, rz = p.z - c.z; const lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c;
    const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let dx = lx - qx, dz = lz - qz; const dd = dx * dx + dz * dz;
    if (dd > r * r) continue; let nx, nz;
    if (dd > 1e-8) { const l = Math.sqrt(dd); nx = qx + dx / l * r; nz = qz + dz / l * r; }
    else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); nx = lx; nz = lz; if (px < pz) nx = Math.sign(lx || 1) * (c.hx + r); else nz = Math.sign(lz || 1) * (c.hz + r); }
    p.x = c.x + nx * c.c + nz * c.s; p.z = c.z - nx * c.s + nz * c.c;
  }
  p.x = clamp(p.x, -57, 61); p.z = clamp(p.z, -74, 81);
}
export function groundAt(x, y, z) {
  let g = 0;
  for (const c of near(x, z)) { if (c.off || c.ghost || c.y1 > y + .5 || c.y1 <= g) continue; const rx = x - c.x, rz = z - c.z; const lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c; if (Math.abs(lx) < c.hx + .15 && Math.abs(lz) < c.hz + .15) g = c.y1; }
  return g;
}
/* ---------- navigation ---------- */
export const NX = -62, NZ = -80, NW = 128, NH = 166;
export const nav = new Uint8Array(NW * NH);
export function buildNav() {
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
    const x = NX + i + .5, z = NZ + j + .5; let ok = x > -56.5 && x < 60 && z > -73.5 && z < 80.5;
    if (ok) for (const c of near(x, z)) {
      if (c.off || c.nonav || c.y1 <= .5 || c.y0 >= 1.6) continue;
      const rx = x - c.x, rz = z - c.z; const lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c;
      const dx = Math.max(0, Math.abs(lx) - c.hx), dz = Math.max(0, Math.abs(lz) - c.hz); if (dx * dx + dz * dz < .16) { ok = false; break; }
    }
    nav[j * NW + i] = ok ? 1 : 0;
  }
  // keep only what is connected to the player's start
  const s = cell(0, 74), q = [s], seen = new Uint8Array(NW * NH); seen[s] = 1;
  while (q.length) { const k = q.pop(); for (const n of [k - 1, k + 1, k - NW, k + NW]) if (nav[n] && !seen[n]) { seen[n] = 1; q.push(n); } }
  nav.set(seen); buildCover();
}
export const cell = (x, z) => clamp(Math.floor(z - NZ), 0, NH - 1) * NW + clamp(Math.floor(x - NX), 0, NW - 1);
export const isFree = (x, z) => nav[cell(x, z)] === 1;
const cx = k => NX + (k % NW) + .5, cz = k => NZ + Math.floor(k / NW) + .5;
export function nearestFree(x, z) {
  if (isFree(x, z)) return { x, z }; let b = null, bd = 1e9;
  for (let r = 1; r < 14 && !b; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; if (isFree(x + i, z + j)) { const dd = i * i + j * j; if (dd < bd) { bd = dd; const k = cell(x + i, z + j); b = { x: cx(k), z: cz(k) }; } } }
  return b || { x, z };
}
const N = NW * NH, gS = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N), closed = new Uint32Array(N); let run = 0;
const heapK = new Int32Array(N * 4), heapF = new Float32Array(N * 4);
export function walkLine(ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .4), px = -(bz - az) / (l || 1) * .3, pz = (bx - ax) / (l || 1) * .3;
  for (let i = 0; i <= n; i++) { const t = n ? i / n : 0, x = lerp(ax, bx, t), z = lerp(az, bz, t); if (!isFree(x + px, z + pz) || !isFree(x - px, z - pz)) return false; } return true;
}
export const coverPts = [];
function buildCover() { coverPts.length = 0; for (let j = 1; j < NH - 1; j++) for (let i = 1; i < NW - 1; i++) { const k = j * NW + i; if (nav[k] && (!nav[k - 1] || !nav[k + 1] || !nav[k - NW] || !nav[k + NW])) coverPts.push({ x: cx(k), z: cz(k) }); } }
export function findPath(ax, az, bx, bz, danger) {
  const A = nearestFree(ax, az), B = nearestFree(bx, bz), s = cell(A.x, A.z), e = cell(B.x, B.z); run++;
  let hn = 0; const ei = e % NW, ej = Math.floor(e / NW);
  const H = k => { const i = Math.abs(k % NW - ei), j = Math.abs(Math.floor(k / NW) - ej); return Math.max(i, j) + .414 * Math.min(i, j); };
  const push = (k, f) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapK[i] = heapK[p]; i = p; } heapF[i] = f; heapK[i] = k; };
  const pop = () => { const r = heapK[0], f = heapF[--hn], k = heapK[hn]; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapK[i] = heapK[c]; i = c; } heapF[i] = f; heapK[i] = k; return r; };
  gS[s] = 0; mark[s] = run; from[s] = -1; push(s, H(s));
  while (hn) {
    const k = pop(); if (k === e) break; if (closed[k] === run) continue; closed[k] = run;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const n = k + dj * NW + di; if (!nav[n]) continue; if (di && dj && (!nav[k + di] || !nav[k + dj * NW])) continue;
      const st = di && dj ? 1.414 : 1, g = gS[k] + st * (danger ? 1 + danger(cx(n), cz(n)) : 1); if (mark[n] === run && gS[n] <= g) continue; mark[n] = run; gS[n] = g; from[n] = k; push(n, g + H(n));
    }
  }
  if (mark[e] !== run) return null;
  const pts = []; for (let k = e; k !== -1; k = from[k]) pts.push({ x: cx(k), z: cz(k) }); pts.reverse(); pts[pts.length - 1] = { x: B.x, z: B.z };
  const out = []; let i = 0; while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !walkLine(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--; out.push(pts[j]); i = j; }
  if (!out.length) out.push({ x: B.x, z: B.z }); return out;
}
