// A hand (right, palm toward +x, fingers down, index finger at +z, origin at the wrist) and a right boot (toe toward +z, sole on y = 0), in centimetres.
import { clamp, mix, smooth, gauss, smin, smax, ell, cap, noise } from './sculpt.js';
const fingers = curl => [[2.9, -8.5, .93, 1, .16], [1.0, -9.0, 1, 1.02, .22], [-.9, -8.75, .95, 1, .28], [-2.6, -7.9, .78, .9, .34]].map(([z, y, l, r, c]) => { const L = [4.3 * l, 2.7 * l, 2.2 * l], A = curl ? [.72 + c * .1, 2.2, 3.3] : [c + .12, c + .72, c + 1.1]; let p = [-.15, y, z], out = [p]; A.forEach((a, i) => { p = [p[0] + Math.sin(a) * L[i], p[1] - Math.cos(a) * L[i], p[2] * (1 - .015 * i)]; out.push(p); }); return { p: out, r: r }; });
const F = fingers(false), F2 = fingers(true), T2 = [[.5, -2.4, 2.4], [2.4, -4.6, 3.2], [4.6, -6.2, 2.4], [5.2, -8.2, .8]], T = [[.5, -2.4, 2.6], [1.7, -5.0, 4.4], [2.6, -7.6, 4.5], [3.1, -9.9, 3.9]];
export const hand = (x, y, z) => shape(x, y, z, F, T), fist = (x, y, z) => shape(x, y, z, F2, T2);
function shape(x, y, z, F, T) {
  let d = cap(x, y, z, 0, 3.5, 0, 0, -1, 0, 2.5, 2.3); const sq = ell(x * 1.25, y, z, 0, 0, 0, 2.6, 99, 3.0); d = smax(d, sq, 1);
  d = smin(d, ell(x, y, z, .1, -5, .3, 1.35, 4.6, 3.95), 1.4); d = smin(d, ell(x, y, z, .75, -4.4, 2.2, 1.2, 2.6, 1.7), 1); d = smin(d, ell(x, y, z, .75, -4.6, -2.2, 1.0, 2.7, 1.4), 1);
  for (const f of F) { const [a, b, c, e] = f.p, r = f.r; let g = cap(x, y, z, ...a, ...b, .98 * r, .84 * r); g = smin(g, cap(x, y, z, ...b, ...c, .82 * r, .74 * r), .25); g = smin(g, cap(x, y, z, ...c, ...e, .72 * r, .6 * r), .22); g = smin(g, ell(x, y, z, a[0] - .35, a[1] + .1, a[2], .75, .85, .8), .6); g = smin(g, ell(x, y, z, b[0] - .25, b[1] - .1, b[2], .72 * r, .8 * r, .84 * r), .3); for (const q of [b, c]) g += .05 * gauss(Math.hypot(x - q[0], y - q[1], z - q[2]) - .55, .12); d = smin(d, g, .55); d = smin(d, cap(x, y, z, -.95, -1, f.p[0][2] * .35, a[0] - .75, a[1] + .6, a[2], .12, .2), .9); }
  let t = cap(x, y, z, ...T[0], ...T[1], 1.45, 1.1); t = smin(t, cap(x, y, z, ...T[1], ...T[2], 1.05, .88), .4); t = smin(t, cap(x, y, z, ...T[2], ...T[3], .86, .66), .3); d = smin(d, t, .9); d += .04 * gauss(Math.abs(y + 7.0) - .0, .12) * smooth(1, 1.6, x); return d + noise(x * 2.2, y * 2.2, z * 2.2) * .03;
}
const red = F => (x, y, z) => { let k = 0; for (const f of F) for (const q of [f.p[0], f.p[1], f.p[3]]) k = Math.max(k, gauss(Math.hypot(x - q[0], y - q[1], z - q[2]), .9)); return k; };
const nail = (F, T) => (x, y, z) => { let k = 0; for (const f of [...F.map(f => f.p), T]) { const c = f[2], e = f[3], dx = e[0] - c[0], dy = e[1] - c[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, m = [mix(c[0], e[0], .95), mix(c[1], e[1], .95), e[2]], u = ((x - m[0]) * dx + (y - m[1]) * dy) / l, v = (x - m[0]) * nx + (y - m[1]) * ny; k = Math.max(k, smooth(.2, .42, v) * smooth(.75, .6, Math.abs(u)) * smooth(.55, .42, Math.abs(z - m[2]))); } return k; };
hand.red = red(F); hand.nail = nail(F, T); fist.red = red(F2); fist.nail = () => 0;
export const HAND_BOX = [-4, -19.5, -6, 7.5, 5, 7];
const flat = (x, z, a, b, c, d, r, q) => cap(x, 0, z, a, 0, b, c, 0, d, r, q), sole = (x, z) => smin(flat(x, z, 0, -3.0, .1, 4, 4.15, 3.25), flat(x, z, .2, 6, .45, 13.2, 3.9, 4.85), 3);
export function boot(x, y, z) {
  // shaft, ankle, foot
  let d = cap(x, y, z, 0, 24, -.6, 0, 9, -1.4, 6.0, 4.5); d = smin(d, ell(x, y, z, .2, 4.5, -2.6, 3.9, 4.6, 4.9), 2); d = smin(d, cap(x, y, z, .1, 8.0, 1.5, .5, 4.6, 11, 4.2, 3.3), 2.6); d = smin(d, ell(x, y, z, .45, 4.2, 13, 4.5, 3.1, 5.0), 1.8);
  d += .16 * Math.sin(y * 1.5 + z * .35 + noise(x * .4, y * .3, z * .4) * 2.5) * gauss(y - 10, 2.5) * smooth(9, 4, Math.abs(z - 1)) + .12 * Math.sin(z * 2.2 + noise(x, y, 1) * 1.5) * gauss(z - 9.5, 1.5) * smooth(4, 6, y); // creases
  d -= .16 * smooth(11.0, 11.25, z - Math.abs(x) * .22) * (y < 9 ? 1 : 0); // toe cap
  d -= .2 * smooth(-3.1, -3.3, z) * smooth(9.5, 9.2, y); // heel counter
  const tongue = Math.abs(x - .2) < 3 && z > 2 && y > 6 ? smooth(2.0, 1.7, Math.abs(x - .2)) * smooth(13.2, 12.6, z) : 0; d += .22 * tongue; // gap under the laces
  d = smin(d, Math.max(Math.abs(y - 22.4) - 1.0, Math.abs(Math.hypot(x, z + .7) - 5.7) - .5), .5);
  d = smax(d, y - 23.3, .5); d = smax(d, 1.9 - y, .3);
  let s = smax(sole(x, z) - .05, Math.abs(y - 1.75 - .5 * smooth(13, 19, z)) - .6, .25); if (z < -.2) s = Math.min(s, Math.max(sole(x, z) - .1, y - 1.2, -y, z + .8)); if (z > 3) s = Math.min(s, Math.max(sole(x, z) - .1, y - 1.2, -y + .5 * smooth(14, 19, z), 3.5 - z)); for (let i = -8; i < 19; i += 1.6) s += .12 * gauss(z - i, .22) * smooth(1.1, .5, y); d = Math.min(d, s); return d;
}
export const BOOT_BOX = [-8, -.6, -9.5, 8, 24.5, 21];
