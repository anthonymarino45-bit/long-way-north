// The head, in centimetres. Origin: midway between the eyeballs. x across, y up, z toward the nose.
import { clamp, mix, smooth, gauss, smin, smax, ell, cap, path, noise } from './sculpt.js';
export const EYE = { x: 3.15, r: 1.2 };
const UP = path([[0, -6.92, 2.2, .36], [.55, -6.82, 2.2, .4], [1.35, -7.05, 1.85, .34], [2.15, -7.36, 1.25, .2], [2.6, -7.5, .9, .08]]), LOW = path([[0, -7.98, 2.02, .5], [.9, -7.93, 1.92, .47], [1.75, -7.74, 1.45, .3], [2.45, -7.52, .95, .1]]), LINE = path([[0, -7.4, 2.62, .05], [.7, -7.35, 2.55, .05], [1.45, -7.41, 2.1, .05], [2.2, -7.5, 1.42, .05], [2.72, -7.58, 1.0, .03]]);
export const lips = (x, y, z) => Math.min(UP(Math.abs(x), y, z), LOW(Math.abs(x), y, z));
export const lidUp = e => .02 + .09 * e + .33 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(e + .08) / 1.08, 2.3)), .9), lidLow = e => -.02 + .09 * e - .36 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(e - .1) / 1.1, 2.2)), .9);
function ear(x, y, z) {
  x -= 7.0; y += 1.9; z += 8.5; const t = .2, Y = y * Math.cos(t) - z * Math.sin(t) * -1, Z = z * Math.cos(t) - y * Math.sin(t), f = .3, u = x * Math.cos(f) + Z * Math.sin(f) - .25, a = -(Z * Math.cos(f) - x * Math.sin(f)), v = Y, r = Math.hypot(a / (1.75 + .25 * smooth(-3, 2, v)), v / 3.15), u0 = .55 * r * r;
  let d = Math.max(Math.abs(u - u0) - .19, (r - 1) * 1.7); d = smin(d, Math.hypot((r - .94) * 1.9, u - u0 - .12) - .24 * smooth(-3.2, -1, v + a * .6), .18); d = smin(d, Math.hypot((r - .58) * 1.9, u - u0 - .16) - .24 * smooth(-.6, .6, a + .5 + v * .1), .25); d = smin(d, ell(u, v, a, .25, -.55, -1.35, .32, .5, .38), .3); d = smin(d, ell(u, v, a, .3, -2.65, -.35, .42, .85, .8), .4); d = smin(d, ell(u, v, a, .32, -1.55, .1, .24, .3, .3), .3); d += .0; d = smin(d, Math.max(Math.abs(u + .12) - .14, (r - .75) * 1.8), .2);
  return d;
}
export function head(x, y, z) {
  x += .05 * Math.sin(y * .35 + 1); const X = Math.abs(x); // nobody is exactly symmetrical
  let d = ell(X, y, z, 0, 3.1, -7.3, 7.2, 7.9, 8.7);
  d = smin(d, ell(X, y, z, 0, 3.6, -3.5, 6.1, 5.4, 5.3), 2.5); d = smax(d, -ell(X, y, z, 9.0, 1.8, -1.2, 2.2, 3.2, 3.4), 2.2);
  d = smin(d, ell(X, y, z, 0, -3.4, -4.4, 5.5, 7.2, 5.9), 2);
  d = smin(d, cap(X, y, z, 5.5, -2.5, -7, 4.75, -7.3, -6, 1.2, 1.5), 2); d = smin(d, cap(X, y, z, 4.75, -7.3, -6, 1.5, -10.35, -.4, 1.45, 1.4), 1.8); d = smin(d, ell(X, y, z, 0, -9, -3.2, 3.6, 2.0, 4), 1.6);
  d = smin(d, ell(X, y, z, 0, -10.45, .3, 1.7, 1.35, 1.6), 1.4); d = smin(d, ell(X, y, z, 0, -7, -1.3, 3.1, 2.9, 3.5), 1.6);
  d = smin(d, ell(X, y, z, 3.95, -2.5, -1.2, 1.7, 1.35, 1.8), 2.2); d = smin(d, cap(X, y, z, 4.6, -2.2, -2.4, 5.8, -1.4, -6.5, .8, .75), 2.2); d = smin(d, ell(X, y, z, 3.3, -5.2, -1.5, 1.9, 2.5, 2.4), 2.2);
  d += .22 * gauss(X - 4.7, 1) * gauss(y + 6, 1.3) * smooth(-4, -1, z); // hollow cheek
  d = smin(d, cap(X, y, z, .9, 1.35, 1.15, 4.3, 1.65, .1, .74, .62), 1.3);
  d = smax(d, -ell(X, y, z, 3.1, .1, 2.35, 2.0, 1.25, 1.6), 1.2); d = smax(d, -ell(X, y, z, 1.45, .3, 2.1, .6, 1.0, .8), .9);
  const ex = X - EYE.x, er = Math.sqrt(ex * ex + y * y + z * z), near = X < 7 && z > -3;
  if (near && y > -3 && y < 4) d = smin(d, er - 1.45, .6);
  if (z > -2 && X < 4 && y < 3 && y > -8) {
    let n = cap(X, y, z, 0, 1.0, 1.15, 0, -3.1, 3.0, .5, .6); n = smin(n, cap(X, y, z, 0, -1.3, 2.15, 0, -1.9, 2.4, .55, .55), .5); n = smin(n, ell(X, y, z, 0, -4.1, 3.2, .95, .82, 1.0), .8); n = smin(n, cap(X, y, z, .5, .2, .7, 1.2, -4, 1.5, .6, .75), 1.2); n = smin(n, ell(X, y, z, 1.22, -4.55, 2.15, .6, .6, .95), .45);
    d = smin(d, n, .75); d = smin(d, cap(X, y, z, 0, -4.4, 3.2, 0, -5.15, 2.1, .36, .4), .5); d = smax(d, -ell(X, y, z, .68, -5.2, 2.6, .28, .42, .55), .3); d += .1 * Math.exp(-Math.pow((cap(X, y, z, 1.75, -3.75, 2.05, 1.95, -5.0, 1.5, 0, 0)) / .22, 2));
  }
  if (z > -2 && y < -4.5 && y > -10.5 && X < 5) {
    d = smax(d, -cap(X, y, z, 0, -5.7, 2.75, 0, -6.45, 2.75, .12, .18), .5); d = smin(d, UP(X, y, z), .4); d = smin(d, LOW(X, y, z), .45); d += .2 * Math.exp(-Math.pow(Math.max(0, LINE(X, y, z)) / .12, 2)); d = smax(d, -ell(X, y, z, 0, -9.05, 2.45, 1.4, .4, .6), .9); d += .12 * gauss(X - 2.95, .22) * gauss(y + 7.65, .35);
  }
  if (z > -2 && X > 1) d += .13 * Math.exp(-Math.pow(cap(X, y, z, 2.25, -4.9, 1.4, 3.35, -7.3, .8, 0, 0) / .4, 2)) + .1 * Math.exp(-Math.pow(cap(X, y, z, 1.7, -.95, 1.2, 3.6, -1.75, 1.1, 0, 0) / .35, 2));
  if (X > 5 && z < -4) d = smin(d, ell(X, y, z, 6.1, -2.8, -8.2, 1.0, 2.2, 1.6), .6); d = smin(d, ear(7 + (X - 6.95) / .86, -1.9 + (y + 1.75) / .86, -8.5 + (z + 8.5) / .86) * .86, .45);
  if (y < 3) { d = smin(d, cap(X, y, z, 0, -6, -9.6, 0, -19.5, -9.4, 5.2, 6.0), 2.4); d = smin(d, cap(X, y, z, 5.9, -5.5, -9, 1.6, -19.5, -4, .9, .9), 1.5); d = smin(d, ell(X, y, z, 0, -14, -4.0, .8, 1.1, .75), 1.4); }
  if (z > -1 && y > 2.8) d += .03 * front(x, z) * (gauss(y - 4.1 - .12 * Math.sin(x * 1.1), .1) + gauss(y - 5.2 - .16 * Math.sin(x * .9 + 1), .1) + .7 * gauss(y - 6.3, .1)) * smooth(4.6, 3, X);
  if (z > 0 && X < 1 && y > .5 && y < 3) d += .02 * gauss(X - .5 - (y - 1.6) * .08, .09) * smooth(.6, 1.2, y) * smooth(2.8, 2.1, y); // frown lines
  if (near && z > -1) {
    const e = ex / 1.5, u = lidUp(e), l = lidLow(e);
    const on = smooth(1.35, .85, Math.abs(e)) * smooth(.2, .6, z); d += .085 * on * Math.exp(-Math.pow((y - u - .33 + .1 * e * e) / .12, 2)) + .04 * on * Math.exp(-Math.pow((y - l + .42) / .13, 2));
    if (Math.abs(e) > 1.05 && ex > 0 && ex < 3) for (const k of [.35, 0, -.35]) d += .02 * gauss(y - .1 - k * (ex - 1.2), .06) * smooth(1.7, 2.1, ex) * smooth(3, 2.5, ex); // crow's feet
    d = smax(d, -Math.max(Math.max(y - u, l - y) * .9, (Math.abs(e) - 1) * 1.5, .3 - z), .1);
    d = Math.max(d, 1.205 - er);
  }
  return d;
}
const front = (x, z) => smooth(-1, 1, z);
export const HEAD_BOX = [-9, -19, -18.2, 9, 12.4, 5.2];
