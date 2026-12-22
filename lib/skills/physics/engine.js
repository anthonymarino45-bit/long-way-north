// engine.js: the rigid body engine behind physics.js. Plain numbers, no three.js. You normally never need to read or change this file.
// Convex shapes (box, ball, capsule, barrel, any hull), contacts by separating axes, soft sequential impulses in 4 sub-steps, sleeping, joints.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vec = { dot, sub, mul, madd, cross, len, norm };

// ---------- shapes ----------
/** points: [[x,y,z]...] round the middle; faces: [[index...]...] seen from outside counter-clockwise */
export function hull(points, faces, inertia) {
  const V = new Float64Array(points.flat()), F = [], E = new Map(), dirs = []; let bound = 0; for (const p of points) bound = Math.max(bound, len(p));
  for (const f of faces) { let n = [0, 0, 0]; for (let i = 1; i < f.length - 1; i++) n = madd(n, cross(sub(points[f[i]], points[f[0]]), sub(points[f[i + 1]], points[f[0]])), 1); if (len(n) < 1e-10) continue; F.push({ v: f, n: norm(n) }); for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; E.set(a < b ? a + '_' + b : b + '_' + a, [a, b]); } }
  const edges = [...E.values()].map(([a, b]) => { const d = norm(sub(points[b], points[a])); let k = dirs.findIndex(x => Math.abs(dot(x, d)) > .9995); if (k < 0) { k = dirs.length; dirs.push(d); } return { a, b, d: k }; });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of points) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } const s = sub(hi, lo);
  let volume = 0; for (const f of F) for (let i = 1; i < f.v.length - 1; i++) volume += dot(points[f.v[0]], cross(points[f.v[i]], points[f.v[i + 1]])) / 6;
  return { V, F, edges, dirs, r: 0, bound, size: s, volume: Math.max(volume, 1e-6), inertia: inertia || (m => [m / 12 * (s[1] * s[1] + s[2] * s[2]), m / 12 * (s[0] * s[0] + s[2] * s[2]), m / 12 * (s[0] * s[0] + s[1] * s[1])]) };
}
export function box(x, y, z) { x /= 2; y /= 2; z /= 2; return hull([[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]); }
export function cylinder(r, h, n = 16) { const p = [], f = [], R = r * 1.006; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([Math.cos(a) * R, -h / 2, Math.sin(a) * R], [Math.cos(a) * R, h / 2, Math.sin(a) * R]); } for (let i = 0; i < n; i++) { const a = i * 2, b = (i + 1) % n * 2; f.push([a, a + 1, b + 1, b]); } f.push(Array.from({ length: n }, (_, i) => i * 2)); f.push(Array.from({ length: n }, (_, i) => (n - 1 - i) * 2 + 1)); return Object.assign(hull(p, f, m => { const t = m * (3 * r * r + h * h) / 12; return [t, m * r * r / 2, t]; }), { round: true }); }
export const ball = r => ({ V: new Float64Array(3), F: [], edges: [], dirs: [], r, bound: r, size: [r * 2, r * 2, r * 2], volume: 4.19 * r * r * r, round: true, inertia: m => { const t = m * r * r * .4; return [t, t, t]; } });
export const capsule = (r, h) => ({ V: new Float64Array([0, -h / 2 + r, 0, 0, h / 2 - r, 0]), F: [], edges: [{ a: 0, b: 1, d: 0 }], dirs: [[0, 1, 0]], r, bound: h / 2, size: [r * 2, h, r * 2], volume: Math.PI * r * r * h, round: true, inertia: m => { const t = m * (3 * r * r + h * h) / 12; return [t, m * r * r / 2, t]; } });
/** Cuts a hull in two with the plane n.p = d. Gives [points, faces] twice, or null when the plane misses it. */
export function cut(points, faces, n, d) {
  const side = k => { const P = [], F = [], cap = [], put = p => { const i = P.findIndex(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-5); return i < 0 ? P.push(p) - 1 : i; };
    for (const f of faces) { const o = []; for (let i = 0; i < f.length; i++) { const a = points[f[i]], b = points[f[(i + 1) % f.length]], da = (dot(a, n) - d) * k, db = (dot(b, n) - d) * k; if (da >= 0) o.push(a); if (da * db < 0) { const x = madd(a, sub(b, a), da / (da - db)); o.push(x); cap.push(x); } else if (da === 0) cap.push(a); } const id = []; for (const p of o) { const i = put(p); if (!id.includes(i)) id.push(i); } if (id.length > 2) F.push(id); }
    const ids = [...new Set(cap.map(put))]; if (ids.length < 3) return null; const c = mul(ids.reduce((s, i) => madd(s, P[i], 1), [0, 0, 0]), 1 / ids.length), out = mul(n, -k), u = norm(sub(P[ids[0]], c)), v = cross(out, u); ids.sort((a, b) => { const A = sub(P[a], c), B = sub(P[b], c); return Math.atan2(dot(A, v), dot(A, u)) - Math.atan2(dot(B, v), dot(B, u)); }); F.push(ids); return [P, F]; };
  const a = side(1), b = side(-1); return a && b ? [a, b] : null;
}

// ---------- bodies ----------
let ids = 1;
export class Body {
  constructor(shape, { mass = 1, fixed = false, friction = .6, bounce = .1, x = 0, y = 0, z = 0 } = {}) {
    Object.assign(this, { id: ids++, shape, mass, friction, bounce, fixed, asleep: false, calm: 0, drag: .02, spinDrag: shape.round ? .25 : .08, gravity: 1, p: [x, y, z], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], R: new Float64Array(9), I: new Float64Array(9), wv: new Float64Array(shape.V.length), wn: new Float64Array(shape.F.length * 3), wd: new Float64Array(shape.dirs.length * 3), lo: [0, 0, 0], hi: [0, 0, 0] });
    this.im = fixed ? 0 : 1 / mass; this.ii = fixed ? [0, 0, 0] : shape.inertia(mass).map(i => 1 / Math.max(i, 1e-5)); this.sync();
  }
  rot() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }
  sync() {
    this.rot(); const { R, I, ii, p, shape: s, wv, wn, wd, lo, hi } = this, V = s.V;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i * 3 + j] = R[i * 3] * ii[0] * R[j * 3] + R[i * 3 + 1] * ii[1] * R[j * 3 + 1] + R[i * 3 + 2] * ii[2] * R[j * 3 + 2];
    lo[0] = lo[1] = lo[2] = 1e9; hi[0] = hi[1] = hi[2] = -1e9;
    for (let i = 0; i < V.length; i += 3) { const a = V[i], b = V[i + 1], c = V[i + 2]; for (let k = 0; k < 3; k++) { const t = wv[i + k] = R[k * 3] * a + R[k * 3 + 1] * b + R[k * 3 + 2] * c + p[k]; if (t < lo[k]) lo[k] = t; if (t > hi[k]) hi[k] = t; } }
    for (let k = 0; k < 3; k++) { lo[k] -= s.r; hi[k] += s.r; }
    for (let f = 0; f < s.F.length; f++) { const n = s.F[f].n; for (let k = 0; k < 3; k++) wn[f * 3 + k] = R[k * 3] * n[0] + R[k * 3 + 1] * n[1] + R[k * 3 + 2] * n[2]; }
    for (let f = 0; f < s.dirs.length; f++) { const n = s.dirs[f]; for (let k = 0; k < 3; k++) wd[f * 3 + k] = R[k * 3] * n[0] + R[k * 3 + 1] * n[1] + R[k * 3 + 2] * n[2]; }
  }
  toWorld(l) { const R = this.R, p = this.p; return [R[0] * l[0] + R[1] * l[1] + R[2] * l[2] + p[0], R[3] * l[0] + R[4] * l[1] + R[5] * l[2] + p[1], R[6] * l[0] + R[7] * l[1] + R[8] * l[2] + p[2]]; }
  toLocal(g) { const R = this.R, x = g[0] - this.p[0], y = g[1] - this.p[1], z = g[2] - this.p[2]; return [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z]; }
  turn(l) { const R = this.R; return [R[0] * l[0] + R[1] * l[1] + R[2] * l[2], R[3] * l[0] + R[4] * l[1] + R[5] * l[2], R[6] * l[0] + R[7] * l[1] + R[8] * l[2]]; }
  vertex(i) { const v = this.wv; return [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]; }
  wake() { this.asleep = false; this.calm = 0; }
  velAt(g) { const r = sub(g, this.p), c = cross(this.w, r); return [this.v[0] + c[0], this.v[1] + c[1], this.v[2] + c[2]]; }
  /** A knock: mass x speed (kg m/s), at a point of the world (or the middle). */
  hit(j, g) { if (!this.im) return; this.wake(); this.kick(j[0], j[1], j[2], g ? sub(g, this.p) : [0, 0, 0], 1); }
  kick(x, y, z, r, s) { const m = this.im * s, I = this.I, v = this.v, w = this.w; v[0] += x * m; v[1] += y * m; v[2] += z * m; const a = (r[1] * z - r[2] * y) * s, b = (r[2] * x - r[0] * z) * s, c = (r[0] * y - r[1] * x) * s; w[0] += I[0] * a + I[1] * b + I[2] * c; w[1] += I[3] * a + I[4] * b + I[5] * c; w[2] += I[6] * a + I[7] * b + I[8] * c; }
  spin(x, y, z, s) { const I = this.I, w = this.w; x *= s; y *= s; z *= s; w[0] += I[0] * x + I[1] * y + I[2] * z; w[1] += I[3] * x + I[4] * y + I[5] * z; w[2] += I[6] * x + I[7] * y + I[8] * z; }
  move(dt) { const { p, q, v, w } = this; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; const h = dt / 2, [x, y, z, s] = q, a = w[0] * h, b = w[1] * h, c = w[2] * h; q[0] = x + a * s + b * z - c * y; q[1] = y + b * s + c * x - a * z; q[2] = z + c * s + a * y - b * x; q[3] = s - a * x - b * y - c * z; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; this.rot(); }
}

// ---------- do two shapes touch? -> { n: from A to B, c: [[point on B, gap]...] } ----------
const lowest = (b, x, y, z) => { const v = b.wv; let m = 1e9; for (let i = 0; i < v.length; i += 3) { const d = v[i] * x + v[i + 1] * y + v[i + 2] * z; if (d < m) m = d; } return m; };
const highest = (b, x, y, z) => -lowest(b, -x, -y, -z);
function nearSeg(p1, q1, p2, q2) { const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c1 = v => Math.max(0, Math.min(1, v)); let s = 0, t = 0; if (a < 1e-9 && e < 1e-9) {} else if (a < 1e-9) t = c1(f / e); else { const c = dot(d1, r); if (e < 1e-9) s = c1(-c / a); else { const b = dot(d1, d2), D = a * e - b * b; s = D > 1e-9 ? c1((b * f - c * e) / D) : .5; t = (b * s + f) / e; if (t < 0) { t = 0; s = c1(-c / a); } else if (t > 1) { t = 1; s = c1((b - c) / a); } } } return [madd(p1, d1, s), madd(p2, d2, t)]; }
function nearHull(b, c) { // the nearest point of a hull to c, or null when c is inside
  const F = b.shape.F; let best = null, bd = 1e9, inside = true;
  for (let f = 0; f < F.length; f++) { const n = [b.wn[f * 3], b.wn[f * 3 + 1], b.wn[f * 3 + 2]], v = F[f].v, v0 = b.vertex(v[0]), d = dot(sub(c, v0), n); if (d <= 0) continue; inside = false; let p = madd(c, n, -d), out = false, ep = null, ed = 1e9; for (let i = 0; i < v.length; i++) { const A = b.vertex(v[i]), B = b.vertex(v[(i + 1) % v.length]), e = sub(B, A); if (dot(cross(e, sub(p, A)), n) < 0) { out = true; const t = Math.max(0, Math.min(1, dot(sub(c, A), e) / dot(e, e))), q = madd(A, e, t), l = len(sub(c, q)); if (l < ed) { ed = l; ep = q; } } } if (out) { p = ep; } const l = len(sub(c, p)); if (l < bd) { bd = l; best = p; } }
  return inside ? null : best;
}
function clip(poly, b, f) { const F = b.shape.F[f], v = F.v, n = [b.wn[f * 3], b.wn[f * 3 + 1], b.wn[f * 3 + 2]]; for (let i = 0; i < v.length && poly.length; i++) { const A = b.vertex(v[i]), s = cross(n, sub(b.vertex(v[(i + 1) % v.length]), A)), out = [], N = poly.length; for (let k = 0; k < N; k++) { const P = poly[k], Q = poly[(k + 1) % N], dp = dot(sub(P, A), s), dq = dot(sub(Q, A), s); if (dp >= 0) out.push(P); if (dp * dq < 0 && (N > 2 || k === 0)) out.push(madd(P, sub(Q, P), dp / (dp - dq))); } poly = out; } return poly; }
const thin = c => { if (c.length <= 4) return c; let a = c[0]; for (const x of c) if (x[1] < a[1]) a = x; let b = a, m = -1; for (const x of c) { const d = len(sub(x[0], a[0])); if (d > m) { m = d; b = x; } } const ab = sub(b[0], a[0]); let d1 = null, d2 = null, h = 1e-9, l = -1e-9, ref = null; for (const x of c) { const k = cross(ab, sub(x[0], a[0])); if (!ref && len(k) > 1e-9) ref = norm(k); if (!ref) continue; const t = dot(k, ref); if (t > h) { h = t; d1 = x; } if (t < l) { l = t; d2 = x; } } return [...new Set([a, b, d1, d2].filter(Boolean))]; };
export function touch(A, B, m) {
  const a = A.shape, b = B.shape; if (!a.F.length && b.F.length) { const t = touch(B, A, m); if (!t) return null; const n = t.n; return { n: mul(n, -1), c: t.c.map(([p, s]) => [madd(p, n, -s), s]) }; }
  if (!a.F.length) { const e = x => x.vertex(x.shape.V.length > 3 ? 1 : 0), [p, q] = nearSeg(A.vertex(0), e(A), B.vertex(0), e(B)); let n = sub(q, p); const d = len(n), s = d - a.r - b.r; if (s > m) return null; n = d > 1e-6 ? mul(n, 1 / d) : [0, 1, 0]; return { n, c: [[madd(q, n, -b.r), s]] }; }
  const rad = b.r; let best = -1e9, kind = 0, at = 0, n = null;
  for (let f = 0; f < a.F.length; f++) { const x = A.wn[f * 3], y = A.wn[f * 3 + 1], z = A.wn[f * 3 + 2], i = a.F[f].v[0] * 3, s = lowest(B, x, y, z) - (A.wv[i] * x + A.wv[i + 1] * y + A.wv[i + 2] * z) - rad; if (s > m) return null; if (s > best) { best = s; kind = 1; at = f; n = [x, y, z]; } }
  for (let f = 0; f < b.F.length; f++) { const x = B.wn[f * 3], y = B.wn[f * 3 + 1], z = B.wn[f * 3 + 2], i = b.F[f].v[0] * 3, s = lowest(A, x, y, z) - (B.wv[i] * x + B.wv[i + 1] * y + B.wv[i + 2] * z); if (s > m) return null; if (s > best + .003) { best = s; kind = 2; at = f; n = [-x, -y, -z]; } }
  let pc = null; if (rad) for (let i = 0; i < b.V.length / 3; i++) { const c = B.vertex(i), q = nearHull(A, c); if (!q) continue; const d = sub(c, q), l = len(d); if (l < 1e-6) continue; const x = mul(d, 1 / l), s = lowest(B, ...x) - highest(A, ...x) - rad; if (s > m) return null; if (s > best + 1e-4) { best = s; kind = 3; n = x; pc = c; } }
  const dx = B.p[0] - A.p[0], dy = B.p[1] - A.p[1], dz = B.p[2] - A.p[2], D = A.wd, G = B.wd;
  for (let i = 0; i < D.length; i += 3) for (let j = 0; j < G.length; j += 3) { let x = D[i + 1] * G[j + 2] - D[i + 2] * G[j + 1], y = D[i + 2] * G[j] - D[i] * G[j + 2], z = D[i] * G[j + 1] - D[i + 1] * G[j]; let l = Math.hypot(x, y, z); if (l < .03) continue; l = (x * dx + y * dy + z * dz < 0 ? -1 : 1) / l; x *= l; y *= l; z *= l; const s = lowest(B, x, y, z) - highest(A, x, y, z) - rad; if (s > m) return null; if (s > best + .006) { best = s; kind = 4; n = [x, y, z]; at = [i / 3, j / 3]; } }
  const out = [];
  if (kind === 1) { const i0 = a.F[at].v[0], v0 = A.vertex(i0); let poly; if (b.F.length) { let k = 0, md = 1e9; for (let f = 0; f < b.F.length; f++) { const d = n[0] * B.wn[f * 3] + n[1] * B.wn[f * 3 + 1] + n[2] * B.wn[f * 3 + 2]; if (d < md) { md = d; k = f; } } poly = b.F[k].v.map(i => B.vertex(i)); } else { poly = [B.vertex(0)]; if (b.V.length > 3) poly.push(B.vertex(1)); } const all = poly; if (poly.length > 1) poly = clip(poly, A, at); if (!poly.length) poly = all; for (const p of poly) { const s = dot(sub(p, v0), n) - rad; if (s <= m) out.push([madd(p, n, -rad), s]); } }
  else if (kind === 2) { const nb = mul(n, -1), v0 = B.vertex(b.F[at].v[0]); let k = 0, md = 1e9; for (let f = 0; f < a.F.length; f++) { const d = nb[0] * A.wn[f * 3] + nb[1] * A.wn[f * 3 + 1] + nb[2] * A.wn[f * 3 + 2]; if (d < md) { md = d; k = f; } } for (const p of clip(a.F[k].v.map(i => A.vertex(i)), B, at)) { const s = dot(sub(p, v0), nb); if (s <= m) out.push([madd(p, nb, -s), s]); } }
  else if (kind === 3) out.push([madd(pc, n, -rad), best]);
  else { const pick = (X, d, sg) => { let e = null, h = -1e9; for (const k of X.shape.edges) if (k.d === d) { const t = sg * (dot(X.vertex(k.a), n) + dot(X.vertex(k.b), n)); if (t > h) { h = t; e = k; } } return [X.vertex(e.a), X.vertex(e.b)]; }, [p, q] = nearSeg(...pick(A, at[0], 1), ...pick(B, at[1], -1)); out.push([madd(q, n, -rad), best]); }
  return out.length ? { n, c: thin(out) } : null;
}

// ---------- the world ----------
const CELL = 4, SUB = 4;
export class World {
  constructor({ gravity = 9.8, groundAt = null } = {}) { this.gravity = gravity; this.groundAt = groundAt; this.bodies = []; this.fixed = new Map(); this.big = []; this.joints = []; this.pairs = new Map(); this.ground = new Body(box(1, 1, 1), { fixed: true, friction: .8 }); this.ground.id = 0; this.hits = []; this.filter = null; this.tick = 0; }
  add(b) {
    if (!b.fixed) { this.bodies.push(b); return b; }
    b.sync(); const x0 = Math.floor(b.lo[0] / CELL), x1 = Math.floor(b.hi[0] / CELL), z0 = Math.floor(b.lo[2] / CELL), z1 = Math.floor(b.hi[2] / CELL); if ((x1 - x0 + 1) * (z1 - z0 + 1) > 100) this.big.push(b); else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 73856093 ^ z * 19349663; (this.fixed.get(k) || this.fixed.set(k, []).get(k)).push(b); } return b;
  }
  remove(b) { b.gone = true; let i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); if ((i = this.big.indexOf(b)) >= 0) this.big.splice(i, 1); if (b.fixed) for (const l of this.fixed.values()) { const j = l.indexOf(b); if (j >= 0) l.splice(j, 1); } for (const [k, m] of this.pairs) if (m.a === b || m.b === b) { (m.a === b ? m.b : m.a).wake(); this.pairs.delete(k); } this.joints = this.joints.filter(j => { if (j.a !== b && j.b !== b) return true; (j.a === b ? j.b : j.a)?.wake(); return false; }); }
  near(b, pad, f) { const seen = new Set(), lo = b.lo, hi = b.hi; for (let x = Math.floor((lo[0] - pad) / CELL); x <= Math.floor((hi[0] + pad) / CELL); x++) for (let z = Math.floor((lo[2] - pad) / CELL); z <= Math.floor((hi[2] + pad) / CELL); z++) for (const s of this.fixed.get(x * 73856093 ^ z * 19349663) || []) if (!seen.has(s)) { seen.add(s); f(s); } for (const s of this.big) f(s); }
  step(dt) {
    const B = this.bodies, h = dt / SUB, t = ++this.tick; this.hits.length = 0;
    // who is close to whom
    for (const b of B) if (!b.asleep) b.sync();
    const order = [...B].sort((p, q) => p.lo[0] - q.lo[0]), pads = new Map(); for (const b of B) pads.set(b, b.asleep ? .02 : Math.min(.6, .02 + len(b.v) * dt));
    const meet = (a, b, pad) => { if (a.im + b.im === 0 || (a.asleep || !a.im) && (b.asleep || !b.im)) { const k = a.id < b.id ? a.id * 1048576 + b.id : b.id * 1048576 + a.id, m = this.pairs.get(k); if (m) m.t = t; return; } if (a.hi[0] + pad < b.lo[0] || b.hi[0] + pad < a.lo[0] || a.hi[1] + pad < b.lo[1] || b.hi[1] + pad < a.lo[1] || a.hi[2] + pad < b.lo[2] || b.hi[2] + pad < a.lo[2]) return; if (a.skip === b || b.skip === a || a.group && a.group === b.group || this.filter && !this.filter(a, b)) return; if (a.id > b.id) [a, b] = [b, a]; const r = touch(a, b, pad); if (r) this.contact(a, b, r); };
    for (let i = 0; i < order.length; i++) { const a = order[i], pa = pads.get(a); for (let j = i + 1; j < order.length; j++) { const b = order[j]; if (b.lo[0] > a.hi[0] + .6) break; meet(a, b, pa + pads.get(b) - .02); } if (!a.ghost || !a.asleep) this.near(a, pa, s => meet(a, s, pa)); }
    if (this.groundAt) for (const b of B) if (!b.ghost) { if (b.asleep) { const m = this.pairs.get(b.id); if (m) m.t = t; } else this.land(b, pads.get(b)); }
    for (const [k, m] of this.pairs) if (m.t !== t) this.pairs.delete(k);
    this.rest();
    // solve
    const M = [], J = this.joints.filter(j => (j.a.im && !j.a.asleep) || (j.b?.im && !j.b.asleep)); for (const m of this.pairs.values()) if ((m.a.im && !m.a.asleep) || (m.b.im && !m.b.asleep)) M.push(m);
    for (const m of M) { m.a.touch = m.b.touch = t; this.prepare(m); } for (const j of J) this.prepareJoint(j);
    const soft = (hz, z, dt) => { const o = 6.2832 * Math.min(hz, .25 / dt), a1 = 2 * z + dt * o, a2 = dt * o * a1, a3 = 1 / (1 + a2); return [o / a1, a2 * a3, a3]; }, sc = soft(30, 10, h), sf = soft(60, 10, h), sj = soft(60, 5, h);
    for (let s = 0; s < SUB; s++) {
      for (const b of B) if (!b.asleep && b.im) { const v = b.v, w = b.w; v[1] -= this.gravity * b.gravity * h; const d = 1 / (1 + b.drag * h), e = 1 / (1 + b.spinDrag * h); for (let k = 0; k < 3; k++) { v[k] *= d; w[k] *= e; } const l = len(v); if (l > 80) for (let k = 0; k < 3; k++) v[k] *= 80 / l; const o = len(w); if (o > 30) for (let k = 0; k < 3; k++) w[k] *= 30 / o; }
      for (const j of J) this.joint(j, sj, 0); for (const m of M) for (const c of m.c) this.apply(m, c, c.jn, c.j1, c.j2);
      for (const j of J) this.joint(j, sj, 1, h); for (const m of M) this.solve(m, m.a.im && m.b.im ? sc : sf, 1 / h);
      for (const b of B) if (!b.asleep && b.im) b.move(h);
      for (const j of J) this.joint(j, null, 1, h); for (const m of M) this.solve(m, null, 1 / h);
    }
    for (const m of M) { const e = Math.max(m.a.bounce, m.b.bounce); let hit = 0, jn = 0, pt = null; for (const c of m.c) { jn += c.top; if (-c.v0 > hit && c.top > 0) { hit = -c.v0; pt = c; } if (e && c.v0 < -1 && c.top > 0) { const l = -c.mn * (this.rel(m, c, m.n) + e * c.v0), o = c.jn; c.jn = Math.max(0, o + l); this.apply(m, c, c.jn - o, 0, 0); } } if (hit > .8 && pt) this.hits.push({ a: m.a, b: m.b, speed: hit, n: m.n, point: m.b.toWorld(pt.lb), force: jn }); }
    for (const b of B) if (!b.asleep) { if (b.p[1] < -200) { b.p[1] = -200; b.v = [0, 0, 0]; b.gravity = 0; b.lost = true; } const sv = dot(b.v, b.v), sw = dot(b.w, b.w); if (b.touch === t && sv < .06 && sw < .3 && !b.ghost) for (let k = 0; k < 3; k++) { b.v[k] *= .97; b.w[k] *= .95; } b.calm = sv < .02 && sw < .15 ? Math.min(2, b.calm + dt) : sv < .25 && sw < 1.5 ? Math.max(0, b.calm - dt) : 0; }
  }
  contact(a, b, r) {
    const k = a.id * 1048576 + b.id, old = this.pairs.get(k), c = []; for (const [p, s] of r.c) { const la = a.toLocal(madd(p, r.n, -s)), lb = b.toLocal(p); let o = null, d = .0025; if (old) for (const x of old.c) if (!x.used) { const e = (x.la[0] - la[0]) ** 2 + (x.la[1] - la[1]) ** 2 + (x.la[2] - la[2]) ** 2; if (e < d) { d = e; o = x; } } if (o) o.used = true; c.push({ la, lb, jn: o ? o.jn : 0, j1: 0, j2: 0, f: o && old ? madd(mul(old.t1, o.j1), old.t2, o.j2) : null, top: 0 }); }
    const n = r.n, t1 = norm(Math.abs(n[0]) < .57 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0])), t2 = cross(n, t1); for (const x of c) if (x.f) { x.j1 = dot(x.f, t1); x.j2 = dot(x.f, t2); } this.pairs.set(k, { a, b, n, t1, t2, c, t: this.tick, mu: Math.sqrt(a.friction * b.friction) });
  }
  land(b, pad) { // rests on the terrain by its corners
    const g = this.groundAt, r = b.shape.r, V = b.wv, hm = g(b.p[0], b.p[2]); if (b.lo[1] > hm + b.shape.bound * 1.2 + pad + .5) return; const c = []; let n = null, low = 1e9; for (let i = 0; i < V.length; i += 3) { const y = g(V[i], V[i + 2]), s = V[i + 1] - y; if (s - r * 1.5 < pad + .1 && s < low) { low = s; n = [V[i], V[i + 2]]; } } if (!n) return;
    const [x, z] = n, e = .3; n = norm([g(x - e, z) - g(x + e, z), 2 * e, g(x, z - e) - g(x, z + e)]); for (let i = 0; i < V.length; i += 3) { const s = (V[i + 1] - g(V[i], V[i + 2])) * n[1] - r; if (s <= pad) c.push([[V[i] - n[0] * r, V[i + 1] - n[1] * r, V[i + 2] - n[2] * r], s]); } if (c.length) this.contact(this.ground, b, { n, c: thin(c) });
  }
  rest() { // things that touch sleep and wake together
    const P = new Map(), find = b => { let r = b; while (P.has(r)) r = P.get(r); while (P.has(b)) { const n = P.get(b); P.set(b, r); b = n; } return r; }, join = (a, b) => { if (!a?.im || !b?.im || a.ghost || b.ghost) return; a = find(a); b = find(b); if (a !== b) P.set(a, b); }; for (const m of this.pairs.values()) join(m.a, m.b); for (const j of this.joints) join(j.a, j.b);
    const low = new Map(); for (const b of this.bodies) { const r = find(b), c = b.ghost ? 0 : b.calm; low.set(r, Math.min(low.get(r) ?? 9, c)); } for (const m of this.pairs.values()) for (const [g, o] of [[m.a, m.b], [m.b, m.a]]) if (g.ghost && o.im && len(g.v) > .05) low.set(find(o), 0);
    for (const b of this.bodies) { if (b.ghost || b.awake) { b.asleep = false; continue; } const s = low.get(find(b)) > .5; if (s && !b.asleep) { b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.sync(); } if (!s && b.asleep) b.calm = 0; b.asleep = s; }
  }
  eff(a, b, ra, rb, n) { let k = a.im + b.im; for (const [x, r] of [[a, ra], [b, rb]]) if (x.im) { const c = cross(r, n), I = x.I; k += c[0] * (I[0] * c[0] + I[1] * c[1] + I[2] * c[2]) + c[1] * (I[3] * c[0] + I[4] * c[1] + I[5] * c[2]) + c[2] * (I[6] * c[0] + I[7] * c[1] + I[8] * c[2]); } return k > 0 ? 1 / k : 0; }
  prepare(m) { for (const c of m.c) { c.ra = m.a.turn(c.la); c.rb = m.b.turn(c.lb); if (m.a.id === 0) c.ra = [...c.la]; c.mn = this.eff(m.a, m.b, c.ra, c.rb, m.n); c.m1 = this.eff(m.a, m.b, c.ra, c.rb, m.t1); c.m2 = this.eff(m.a, m.b, c.ra, c.rb, m.t2); c.v0 = this.rel(m, c, m.n); c.top = 0; } }
  rel(m, c, d) { const { a, b } = m, A = c.ra, B = c.rb, u = a.v, o = a.w, v = b.v, w = b.w; return (v[0] + w[1] * B[2] - w[2] * B[1] - u[0] - o[1] * A[2] + o[2] * A[1]) * d[0] + (v[1] + w[2] * B[0] - w[0] * B[2] - u[1] - o[2] * A[0] + o[0] * A[2]) * d[1] + (v[2] + w[0] * B[1] - w[1] * B[0] - u[2] - o[0] * A[1] + o[1] * A[0]) * d[2]; }
  apply(m, c, n, p, q) { const N = m.n, T = m.t1, U = m.t2, x = N[0] * n + T[0] * p + U[0] * q, y = N[1] * n + T[1] * p + U[1] * q, z = N[2] * n + T[2] * p + U[2] * q; if (m.a.im) m.a.kick(x, y, z, c.ra, -1); if (m.b.im) m.b.kick(x, y, z, c.rb, 1); }
  solve(m, sf, ih) {
    const { a, b, n } = m;
    for (const c of m.c) { const A = a.R, B = b.R, la = c.la, lb = c.lb; let s = 0; for (let k = 0; k < 3; k++) s += n[k] * (b.p[k] + B[k * 3] * lb[0] + B[k * 3 + 1] * lb[1] + B[k * 3 + 2] * lb[2] - a.p[k] - A[k * 3] * la[0] - A[k * 3 + 1] * la[1] - A[k * 3 + 2] * la[2]);
      let bias = 0, ms = 1, is = 0; if (s > 0) bias = s * ih; else if (sf) { bias = Math.max(sf[0] * Math.min(0, s + .004), -3); ms = sf[1]; is = sf[2]; } const l = -c.mn * ms * (this.rel(m, c, n) + bias) - is * c.jn, o = c.jn; c.jn = Math.max(0, o + l); if (c.jn > c.top) c.top = c.jn; this.apply(m, c, c.jn - o, 0, 0); }
    for (const c of m.c) { const f = m.mu * c.jn, o1 = c.j1, o2 = c.j2; let x = o1 - c.m1 * this.rel(m, c, m.t1), y = o2 - c.m2 * this.rel(m, c, m.t2); const l = Math.hypot(x, y); if (l > f) { x *= f / l; y *= f / l; } c.j1 = x; c.j2 = y; this.apply(m, c, 0, x - o1, y - o2); }
  }
  // limits for ball and hinge joints between two limbs (a = the parent): lim = { cones: [[middle direction in a, half angle]], dir: which way the limb points in b, twist: radians, bend: [from, to] round the hinge's x }; tone = how hard the joint resists (Nm)
  // ---------- joints: { kind 'ball' | 'hinge' | 'rope', a, b (or null = the world), la, lb, axisA, axisB, length } ----------
  link(kind, a, b, at, { axis = [0, 1, 0], to = null, length, lim = null, tone = 0 } = {}) { const w = b || this.ground; a.sync(); b?.sync(); const j = { kind, a, b: w, la: a.toLocal(at), lb: w.toLocal(to || at), j: [0, 0, 0], k: [0, 0], length, lim, tone }; if (kind === 'hinge') { const t = x => [x.R[0] * axis[0] + x.R[3] * axis[1] + x.R[6] * axis[2], x.R[1] * axis[0] + x.R[4] * axis[1] + x.R[7] * axis[2], x.R[2] * axis[0] + x.R[5] * axis[1] + x.R[8] * axis[2]]; j.xa = t(a); j.xb = t(w); } this.joints.push(j); a.wake(); return j; }
  prepareJoint(j) {
    j.ra = j.a.turn(j.la); j.rb = j.b.turn(j.lb); const K = [0, 0, 0, 0, 0, 0, 0, 0, 0], add = (x, r) => { if (!x.im) return; const S = [0, -r[2], r[1], r[2], 0, -r[0], -r[1], r[0], 0], T = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) for (let n = 0; n < 3; n++) T[i * 3 + k] += S[i * 3 + n] * x.I[n * 3 + k]; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { let s = 0; for (let n = 0; n < 3; n++) s += T[i * 3 + n] * S[k * 3 + n]; K[i * 3 + k] += s + (i === k ? x.im : 0); } }; add(j.a, j.ra); add(j.b, j.rb);
    const [a, b, c, d, e, f, g, h, i] = K, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); j.K = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map(x => x / (D || 1));
    if (j.kind === 'hinge') { const x = j.a.turn(j.xa), u = norm(Math.abs(x[0]) < .57 ? cross(x, [1, 0, 0]) : cross(x, [0, 1, 0])); j.u = [u, cross(x, u)]; j.m = j.u.map(n => { let k = 0; for (const b of [j.a, j.b]) if (b.im) k += dot(n, [b.I[0] * n[0] + b.I[1] * n[1] + b.I[2] * n[2], b.I[3] * n[0] + b.I[4] * n[1] + b.I[5] * n[2], b.I[6] * n[0] + b.I[7] * n[1] + b.I[8] * n[2]]); return k ? 1 / k : 0; }); }
  }
  joint(j, sf, go, h) {
    const { a, b } = j, push = (x, y, z) => { if (a.im) a.kick(x, y, z, j.ra, -1); if (b.im) b.kick(x, y, z, j.rb, 1); }, twist = (n, l) => { if (a.im) a.spin(n[0], n[1], n[2], -l); if (b.im) b.spin(n[0], n[1], n[2], l); };
    if (!go) { push(...j.j); if (j.u) j.u.forEach((n, i) => twist(n, j.k[i])); return; }
    if (j.u) { const xa = a.turn(j.xa), xb = b.turn(j.xb), e = cross(xa, xb); j.u.forEach((n, i) => { const l = -j.m[i] * (sf ? sf[1] : 1) * (dot(sub(b.w, a.w), n) + (sf ? sf[0] * dot(e, n) : 0)) - (sf ? sf[2] : 0) * j.k[i]; j.k[i] += l; twist(n, l); }); }
    if (j.lim) this.limits(j, sf, h, twist);
    const pa = a.toWorld(j.la), pb = b.toWorld(j.lb), e = sub(pb, pa), ca = cross(a.w, j.ra), cb = cross(b.w, j.rb), v = [b.v[0] + cb[0] - a.v[0] - ca[0], b.v[1] + cb[1] - a.v[1] - ca[1], b.v[2] + cb[2] - a.v[2] - ca[2]];
    if (j.kind === 'rope') { const d = len(e), n = d > 1e-6 ? mul(e, 1 / d) : [0, 1, 0], s = d - j.length, m = this.eff(a, b, j.ra, j.rb, n), bias = s < 0 ? s / h : sf ? sf[0] * s : 0, o = dot(j.j, n), l = Math.min(0, o - m * (dot(v, n) + bias) * (s < 0 || !sf ? 1 : sf[1]) - (s > 0 && sf ? sf[2] * o : 0)), x = mul(n, l - o); j.j = mul(n, l); push(...x); return; }
    const K = j.K, t = sf ? madd(v, e, sf[0]) : v, ms = sf ? sf[1] : 1, is = sf ? sf[2] : 0, l = [0, 1, 2].map(i => -(K[i * 3] * t[0] + K[i * 3 + 1] * t[1] + K[i * 3 + 2] * t[2]) * ms - is * j.j[i]); j.j = madd(j.j, l, 1); push(...l);
  }
  limits(j, sf, h, twist) {
    const { a, b, lim } = j, w = sub(b.w, a.w), mass = n => { let k = 0; for (const x of [a, b]) if (x.im) { const I = x.I; k += n[0] * (I[0] * n[0] + I[1] * n[1] + I[2] * n[2]) + n[1] * (I[3] * n[0] + I[4] * n[1] + I[5] * n[2]) + n[2] * (I[6] * n[0] + I[7] * n[1] + I[8] * n[2]); } return k ? 1 / k : 0; };
    if (sf && j.tone) { const l = len(w); if (l > 1e-4) { const n = mul(w, 1 / l); twist(n, -Math.min(mass(n) * l * .6, j.tone * h)); } }
    const row = (n, gap) => { const l = -mass(n) * (dot(sub(b.w, a.w), n) + (gap > 0 ? gap / h : sf ? Math.max(gap * 12, -4) : 0)); if (l > 0) twist(n, l); };
    if (lim.cones) { const d = b.turn(lim.dir); for (const [c, half] of lim.cones) { const m = a.turn(c), k = dot(d, m), ang = Math.acos(Math.max(-1, Math.min(1, k))); if (ang > half - .25) { const n = cross(d, m); if (len(n) > 1e-4) row(norm(n), half - ang); } } }
    if (lim.twist || lim.bend) { const p = a.q, q = b.q, s = p[3] * q[3] + p[0] * q[0] + p[1] * q[1] + p[2] * q[2], i = lim.bend ? 0 : 1, u = (i + 1) % 3, v = (i + 2) % 3; let t = 2 * Math.atan2(p[3] * q[i] - q[3] * p[i] - (p[u] * q[v] - p[v] * q[u]), s); if (t > Math.PI) t -= 6.2832; if (t < -Math.PI) t += 6.2832;
      let n; if (i) { const y = [0, 1, 0]; n = madd(a.turn(y), b.turn(y), 1); if (len(n) < .5) return; n = norm(n); } else n = a.turn([1, 0, 0]); const [lo, hi] = lim.bend || [-lim.twist, lim.twist]; if (t < lo + .25) row(n, t - lo); if (t > hi - .25) row(mul(n, -1), hi - t); }
  }
  /** The first body a ray meets: { body, point, normal, distance } or null. */
  ray(o, d, far = 100, ok = null) {
    let best = null; const test = b => { if (ok && !ok(b) || b.ghost) return; const s = b.shape; let t = null, n = null;
      if (s.F.length) { let t0 = 0, t1 = far; for (let f = 0; f < s.F.length; f++) { const m = [b.wn[f * 3], b.wn[f * 3 + 1], b.wn[f * 3 + 2]], e = dot(sub(b.vertex(s.F[f].v[0]), o), m), k = dot(d, m); if (Math.abs(k) < 1e-9) { if (e < 0) return; continue; } const x = e / k; if (k < 0) { if (x > t0) { t0 = x; n = m; } } else if (x < t1) t1 = x; if (t0 > t1) return; } t = t0; }
      else { const P = b.vertex(0), Q = b.vertex(s.V.length > 3 ? 1 : 0), [, q] = nearSeg(o, madd(o, d, far), P, Q), x = sub(q, o), k = dot(x, d), m = dot(x, x) - k * k; if (m > s.r * s.r || k < 0) return; t = Math.max(0, k - Math.sqrt(s.r * s.r - m)); n = norm(sub(madd(o, d, t), q)); }
      if (t !== null && t < (best ? best.distance : far)) best = { body: b, distance: t, normal: n || mul(d, -1), point: madd(o, d, t) }; };
    for (const b of this.bodies) { const c = sub(b.p, o), k = Math.max(0, Math.min(far, dot(c, d))), m = sub(c, mul(d, k)); if (dot(m, m) <= b.shape.bound ** 2 * 1.1) test(b); } const seen = new Set(); for (const l of this.fixed.values()) for (const b of l) if (!seen.has(b)) { seen.add(b); const c = sub(b.p, o), k = Math.max(0, Math.min(far, dot(c, d))), m = sub(c, mul(d, k)); if (dot(m, m) <= b.shape.bound ** 2 * 1.1) test(b); } for (const b of this.big) test(b); return best;
  }
}
