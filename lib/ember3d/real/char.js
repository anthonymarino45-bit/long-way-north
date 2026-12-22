// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Procedural skinned characters: one draw call each, animated with two-bone IK.
import * as THREE from 'three';
import { G, clamp, lerp, damp, rand } from './core.js';
import { SPEC as WM, weaponMesh } from './guns.js';
export { weaponMesh };
import { humanGeo, clothTex, realism } from './human.js';
const B = ['hips', 'spine', 'head', 'uaL', 'laL', 'haL', 'uaR', 'laR', 'haR', 'ulL', 'llL', 'ftL', 'ulR', 'llR', 'ftR'];
const PAR = { spine: 'hips', head: 'spine', uaL: 'spine', laL: 'uaL', uaR: 'spine', laR: 'uaR', haL: 'laL', haR: 'laR', ulL: 'hips', llL: 'ulL', ftL: 'llL', ulR: 'hips', llR: 'ulR', ftR: 'llR' };
const UL = .45, LL = .42, UA = .29, LA = .26, HIP = .93;
// Characters face +Z, so their left side is +X.
const OFF = { hips: [0, HIP, 0], spine: [0, .06, 0], head: [0, .517, .012], uaL: [.172, .44, -.004], laL: [0, -UA, 0], uaR: [-.172, .44, -.004], laR: [0, -UA, 0], haL: [0, -LA, 0], haR: [0, -LA, 0], ulL: [.1, -.03, 0], llL: [0, -UL, 0], ftL: [0, -LL, 0], ulR: [-.1, -.03, 0], llR: [0, -UL, 0], ftR: [0, -LL, 0] };
const WP = {}; for (const b of B) { const p = PAR[b] ? WP[PAR[b]] : [0, 0, 0]; WP[b] = OFF[b].map((v, i) => v + p[i]); }

function builder() {
  const P = [], Nn = [], C = [], SI = [], SW = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), n3 = new THREE.Matrix3(), c = new THREE.Color();
  return {
    add(bone, g, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
      if (g.index) g = g.toNonIndexed(); m.compose(v.set(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); n3.getNormalMatrix(m); const bi = B.indexOf(bone), o = WP[bone];
      for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m); P.push(v.x + o[0], v.y + o[1], v.z + o[2]); const sh = .92 + .08 * Math.sin(v.x * 60) * Math.sin(v.y * 47 + v.z * 51); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(n3).normalize(); Nn.push(v.x, v.y, v.z); c.set(col).multiplyScalar(sh); C.push(c.r, c.g, c.b); SI.push(bi, 0, 0, 0); SW.push(1, 0, 0, 0); }
    },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.addGroup(0, P.length / 3, 0); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); return g; }
  };
}
const sph = (s = 12) => new THREE.SphereGeometry(1, s, Math.round(s * .75)), bx = () => new THREE.BoxGeometry(1, 1, 1);
const limb = (rt, rb, l, s = 10) => { const g = new THREE.CylinderGeometry(rt, rb, l, s); g.translate(0, -l / 2, 0); return g; };
const lathe = (p, s = 14) => new THREE.LatheGeometry((p[0][1] > p.at(-1)[1] ? [...p].reverse() : p).map(a => new THREE.Vector2(...a)), s);

function bodyGeo(o) {
  const b = builder(), { top, leg, skin, boot = 0x1d1916, belt = 0x2a1f16, hair = 0x3a2a1c } = o, SK = skin || 0xc99a7a;
  // torso (z-squashed lathe), hips, collar
  b.add('hips', sph(), leg, 0, -.02, 0, .165, .13, .125);
  b.add('spine', lathe([[.001, -.08], [.15, -.07], [.155, .02], [.165, .15], [.195, .3], [.2, .38], [.165, .46], [.085, .515], [.06, .53], [.001, .53]]), top, 0, 0, 0, 1, 1, .66);
  b.add('spine', new THREE.CylinderGeometry(.162, .162, .055, 14), belt, 0, 0, 0, 1, 1, .72); b.add('spine', bx(), 0xa89a6a, 0, 0, .118, .05, .05, .02);
  b.add('spine', new THREE.TorusGeometry(.078, .026, 6, 12), o.collar || top, 0, .5, .005, 1, 1, 1, Math.PI / 2);
  if (o.coat) { b.add('hips', limb(.165, .215, .3, 14), top, 0, .06, 0, 1, 1, .76); }
  else b.add('hips', limb(.162, .175, .12, 14), top, 0, .06, 0, 1, 1, .74);
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R';
    b.add('ua' + L, sph(10), top, 0, -.01, 0, .078, .08, .075); b.add('ua' + L, limb(.068, .054, UA), top); b.add('la' + L, sph(8), o.sleeve || top, 0, 0, 0, .055, .055, .055); b.add('la' + L, limb(.054, .042, LA - .03), o.sleeve || top); b.add('la' + L, limb(.05, .05, .04), o.cuff || top, 0, -LA + .07); b.add('la' + L, sph(8), o.glove || SK, 0, -LA - .01, 0, .042, .055, .045);
    b.add('ul' + L, sph(10), leg, 0, -.01, 0, .098, .1, .098); b.add('ul' + L, limb(.098, .07, UL), leg); b.add('ll' + L, sph(8), leg, 0, 0, 0, .071, .071, .071); b.add('ll' + L, limb(.07, .055, LL), leg);
    b.add('ll' + L, limb(.07, .06, o.tall ? .3 : .16), boot, 0, o.tall ? -.14 : -.28); b.add('ft' + L, bx(), boot, 0, -.035, .05, .1, .09, .2); b.add('ft' + L, sph(8), boot, 0, -.035, .14, .052, .045, .07); b.add('ft' + L, bx(), 0x0f0d0b, 0, -.07, .055, .105, .025, .28);
  }
  // head
  b.add('head', limb(.052, .062, .1), SK, 0, .06, 0); b.add('head', sph(16), SK, 0, .15, .005, .093, .122, .108); b.add('head', sph(10), SK, 0, .085, .03, .066, .06, .068); b.add('head', bx(), SK, 0, .14, .115, .024, .048, .035, -.25);
  for (const s of [-1, 1]) { b.add('head', sph(6), SK, s * .093, .145, -.005, .016, .032, .022); b.add('head', sph(6), 0xe8e2d8, s * .037, .168, .094, .017, .011, .012); b.add('head', sph(6), 0x1c1510, s * .037, .168, .104, .008, .009, .006); b.add('head', bx(), hair, s * .038, .192, .102, .042, .01, .016, 0, 0, s * -.12); }
  b.add('head', bx(), 0x8a5548, 0, .085, .099, .042, .008, .008); if (o.beard) b.add('head', sph(10), hair, 0, .075, .04, .07, .055, .066); if (o.tash) b.add('head', bx(), hair, 0, .103, .106, .06, .016, .014);
  if (o.hat !== 'helmet') b.add('head', sph(14), hair, 0, .172, -.018, .1, .112, .106); if (o.bun) { b.add('head', sph(10), hair, 0, .13, -.11, .055, .06, .05); b.add('head', sph(10), hair, 0, .12, -.05, .1, .11, .075); }
  if (o.hat === 'helmet') { b.add('head', lathe([[.001, .145], [.06, .135], [.105, .1], [.126, .045], [.13, 0], [.15, -.035], [.152, -.042], [.132, -.03], [.12, 0]], 18), o.hatc, 0, .185, -.01, 1, 1, 1.12); b.add('head', new THREE.TorusGeometry(.1, .008, 5, 14), belt, 0, .13, .02, 1, 1.2, 1); }
  if (o.hat === 'beret') { b.add('head', sph(14), o.hatc, .025, .25, -.01, .135, .04, .13, 0, 0, -.2); b.add('head', new THREE.CylinderGeometry(.1, .1, .025, 16), o.hatc, 0, .225, 0, 1, 1, 1.05); }
  if (o.hat === 'cap') { b.add('head', sph(14), o.hatc, 0, .24, -.005, .122, .05, .128); b.add('head', sph(10), o.hatc, 0, .22, .1, .078, .012, .06, .2); }
  if (o.hat === 'peak') { b.add('head', lathe([[.001, .11], [.14, .09], [.145, .07], [.105, .03], [.105, -.02]], 16), o.hatc, 0, .22, -.005, 1, 1, 1.06, -.1); b.add('head', sph(10), 0x141210, 0, .205, .1, .08, .012, .055, .3); b.add('head', bx(), 0xc9b878, 0, .27, .12, .03, .03, .01); }
  if (o.hat === 'scarf') { b.add('head', sph(14), o.hatc, 0, .185, -.015, .106, .112, .113); b.add('head', sph(8), o.hatc, 0, .08, -.1, .03, .05, .02); }
  if (o.scarf) { b.add('spine', new THREE.TorusGeometry(.085, .042, 8, 14), o.scarf, 0, .51, .01, 1, 1, 1, Math.PI / 2 - .12); b.add('spine', bx(), o.scarf, .05, .4, .135, .07, .2, .02, -.12, 0, .1); }
  if (o.band) b.add('uaL', limb(.07, .066, .09), o.band, 0, -.1); if (o.band) b.add('uaL', limb(.072, .07, .03), 0xe8e2d0, 0, -.13);
  if (o.mil) { for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) b.add('spine', bx(), 0x3a2c1e, s * (.07 + i * .06), -.015, .112 - i * .022, .05, .08, .05, 0, s * .3); b.add('spine', bx(), 0x2a2018, s * .085, .25, .112, .03, .48, .02, -.14); b.add('spine', bx(), o.mil === 2 ? 0xb8a878 : 0x4a5240, s * .155, .43, 0, .1, .02, .08, 0, 0, s * -.35); } b.add('hips', new THREE.CylinderGeometry(.055, .055, .2, 10), 0x59614f, -.1, .0, -.15, 1, 1, 1, 0, 0, Math.PI / 2); b.add('hips', bx(), 0x7d7558, .13, -.06, -.12, .14, .16, .07); b.add('spine', new THREE.CylinderGeometry(.06, .06, .18, 10), 0x4d5347, 0, .12, -.15); }
  else { b.add('spine', bx(), 0x5a4028, 0, .24, 0, .035, .62, .3, 0, 0, .72); b.add('hips', bx(), 0x6b5236, .18, -.04, -.03, .07, .17, .18); if (o.open) { b.add('spine', bx(), o.open, 0, .27, .118, .07, .4, .03, -.16); for (const s of [-1, 1]) b.add('spine', bx(), top, s * .055, .38, .128, .05, .16, .02, -.15, 0, s * .35); } }
  return b.done();
}
export const KINDS = {
  hero: { top: 0x4a3222, leg: 0x2f3540, hat: 'cap', hatc: 0x39424e, scarf: 0x9c2620, open: 0xd5cbb5, tash: 0, hair: 0x2a1c12, glove: 0x3a281c, coat: 1 },
  p0: { eye: 0x44583a, top: 0x46545a, leg: 0x55493a, hat: 'scarf', hatc: 0xa8483c, hair: 0x6a3f22, bun: 1, open: 0xcfc4a8, band: 0x2a3f86, skin: 0xd4a88a },
  p1: { top: 0x6b5a3c, leg: 0x3a3a3c, hat: 'cap', hatc: 0x5a4c38, beard: 1, hair: 0x4a3826, band: 0x2a3f86, coat: 1 },
  p2: { eye: 0x4a5c6c, top: 0x343c4c, leg: 0x6a5c48, hat: 'beret', hatc: 0x1c2438, scarf: 0xb8a878, hair: 0x1c1410, band: 0x2a3f86 },
  p3: { old: 1, top: 0x565c46, leg: 0x4a4036, hat: 'beret', hatc: 0x2a2420, tash: 1, hair: 0x7a7268, open: 0xc9bfae, band: 0x2a3f86 },
  p4: { top: 0x7a4a38, leg: 0x383c44, hat: 'none', hair: 0x8a5a2c, bun: 1, scarf: 0x3f5a78, band: 0x2a3f86, skin: 0xd8ae90 },
  p5: { top: 0x8a8068, leg: 0x4a4a52, hat: 'cap', hatc: 0x33302c, hair: 0x14100c, sleeve: 0x8a5c3e, skin: 0x8a5c3e, band: 0x2a3f86 },
  soldier: { top: 0x5b6252, leg: 0x50554a, hat: 'helmet', hatc: 0x4a5046, coat: 1, mil: 1, tall: 1, collar: 0x2e3a32 },
  soldier2: { top: 0x525a50, leg: 0x4a4d48, hat: 'helmet', hatc: 0x3e443c, coat: 1, mil: 1, tall: 1, collar: 0x2e3a32, skin: 0xbf8f70, tash: 1 },
  soldier3: { top: 0x565c4e, leg: 0x4b5048, hat: 'helmet', hatc: 0x444a40, coat: 1, mil: 1, tall: 1, collar: 0x2e3a32, skin: 0xb48468, eye: 0x4a6070, old: 1, hair: 0x5a5048 },
  soldier4: { top: 0x5f6454, leg: 0x52564a, hat: 'helmet', hatc: 0x4c5044, coat: 1, mil: 1, tall: 1, collar: 0x2e3a32, skin: 0xc59a80, eye: 0x3c5030, hair: 0x8a6a40 },
  officer: { old: .6, eye: 0x5a6a78, top: 0x606a5c, leg: 0x4a5048, hat: 'peak', hatc: 0x4a5248, coat: 1, mil: 2, tall: 1, collar: 0x1f2a24 }
};
const gc = {}; let mat;
// A walking skeleton on the same rig as the people: bones instead of a body. skeletonKind() registers it; createSkeleton() in people.js uses it.
function undeadGeo() {
  const b = builder(), I = 0xd9cfb2, D = 0xb4a684, H = 0x1a140e, T = (r, t, arc) => { const g = new THREE.TorusGeometry(r, t, 6, 18, arc); g.rotateZ(Math.PI / 2 + (Math.PI * 2 - arc) / 2); return g; };
  const bone = (n, len, r, x = 0) => { b.add(n, limb(r * 1.15, r, len, 7), I, x, 0, 0); b.add(n, sph(8), D, x, -.02, 0, r * 1.7, r * 1.5, r * 1.7); b.add(n, sph(8), D, x, -len + .015, 0, r * 1.6, r * 1.4, r * 1.6); };
  // skull, jaw, sockets, teeth
  b.add('head', sph(14), I, 0, .115, .005, .092, .108, .112); b.add('head', sph(10), I, 0, .055, .045, .07, .05, .072);
  b.add('head', bx(), I, 0, .022, .06, .075, .03, .07); b.add('head', bx(), 0xe8e0c8, 0, .042, .1, .062, .018, .012);
  for (const s of [-1, 1]) { b.add('head', sph(8), H, s * .036, .112, .092, .026, .028, .02); b.add('head', sph(6), D, s * .06, .08, .07, .016, .02, .03); }
  b.add('head', sph(6), H, 0, .075, .108, .012, .018, .01);
  for (let i = 0; i < 4; i++) b.add('head', limb(.018, .018, .03, 6), D, 0, -.0 - i * .035, -.01);
  // spine, ribs, collar bones, breastbone
  for (let i = 0; i < 10; i++) b.add('spine', limb(.022, .022, .035, 6), i % 2 ? D : I, 0, .02 + i * .043, -.075 + Math.sin(i / 9 * Math.PI) * .02);
  for (let i = 0; i < 6; i++) { const y = .2 + i * .04, r = .1 + Math.sin((i + 1) / 7 * Math.PI) * .045; b.add('spine', T(r, .011, Math.PI * 1.62), i % 2 ? I : D, 0, y, -.01, 1, 1, .78, Math.PI / 2 + .12, 0, 0); }
  b.add('spine', bx(), I, 0, .3, .1, .028, .17, .014, -.12); b.add('spine', limb(.012, .012, .15, 6), I, .02, .43, .04, 1, 1, 1, 0, 0, Math.PI / 2 - .12); b.add('spine', limb(.012, .012, .15, 6), I, -.02, .43, .04, 1, 1, 1, 0, 0, -Math.PI / 2 + .12);
  for (const s of [-1, 1]) b.add('spine', bx(), D, s * .09, .36, -.1, .06, .09, .01, 0, s * .3, s * .3);
  // pelvis
  b.add('hips', T(.1, .03, Math.PI * 1.5), I, 0, .0, -.005, 1.35, 1, .85, Math.PI / 2 - .25, 0, 0);
  for (const s of [-1, 1]) b.add('hips', sph(8), D, s * .1, -.03, 0, .04, .045, .04);
  b.add('hips', limb(.03, .015, .1, 6), D, 0, .02, -.075, 1, 1, 1, .4);
  // arms, hands, legs, feet
  for (const s of ['L', 'R']) { const x = s === 'L' ? 1 : -1;
    bone('ua' + s, UA, .019); bone('la' + s, LA - .01, .012, .012); b.add('la' + s, limb(.01, .009, LA - .02, 6), D, -.012, 0, 0);
    b.add('ha' + s, bx(), I, 0, -.03, 0, .05, .04, .02); for (let f = 0; f < 4; f++) b.add('ha' + s, limb(.006, .005, .07, 5), I, (f - 1.5) * .013, -.05, .006); b.add('ha' + s, limb(.007, .006, .05, 5), I, x * .03, -.03, .01, 1, 1, 1, 0, 0, x * .5);
    bone('ul' + s, UL, .026); b.add('ul' + s, sph(8), I, 0, -UL, .03, .03, .035, .02); bone('ll' + s, LL - .02, .018); b.add('ll' + s, limb(.009, .008, LL - .04, 6), D, x * .02, -.01, 0);
    b.add('ft' + s, bx(), I, 0, -.06, .045, .065, .028, .1); for (let t = 0; t < 4; t++) b.add('ft' + s, limb(.007, .006, .06, 5), D, (t - 1.5) * .014, -.07, .13, 1, 1, 1, Math.PI / 2); b.add('ft' + s, sph(8), D, 0, -.055, -.03, .03, .03, .035); }
  const g = b.done(); g.clearGroups(); g.addGroup(0, g.attributes.position.count, 1); return g;
}
export function skeletonKind() { if (!gc.skeleton) { const g = undeadGeo(); gc.skeleton = { lo: g, hi: g, mid: g }; KINDS.skeleton = { top: 0xd9cfb2, leg: 0xd9cfb2 }; } return 'skeleton'; }
 const kindOf = c => c.gg === gc.hero;

/* ---------- two-bone IK ---------- */
const DN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
function ik(S, T, a, b, pole, up, lo, tot) {
  _d.subVectors(T, S); let l = _d.length() || .001; _d.divideScalar(l); l = clamp(l, Math.abs(a - b) + .02, a + b - .002);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); const ca = (a * a + l * l - b * b) / (2 * a * l), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  _e.copy(_d).multiplyScalar(a * ca).addScaledVector(_p, a * sa); _f.copy(_d).multiplyScalar(l).sub(_e).normalize(); _e.normalize();
  up.quaternion.setFromUnitVectors(DN, _e); lo.quaternion.setFromUnitVectors(DN, _f); if (tot) tot.copy(lo.quaternion); lo.quaternion.premultiply(_q.copy(up.quaternion).invert());
}
const KNEE = new THREE.Vector3(0, 0, 1), ELR = new THREE.Vector3(-.4, -1, -.3), ELL = new THREE.Vector3(.32, -1, -.05), tS = new THREE.Vector3(), tT = new THREE.Vector3(), tQ = new THREE.Quaternion();

/* Hand bones: fingers run along -Y, the index finger is at +Z, and the palm faces inward (-X on the left hand, +X on the right). HOLD is the middle of the closed fist. */
const HOLD = new THREE.Vector3(.03, -.083, .003), hP = new THREE.Vector3(), hP2 = new THREE.Vector3(), hQ = new THREE.Quaternion(), hQ2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _pole = new THREE.Vector3(), _m = new THREE.Matrix4(), hx1 = new THREE.Vector3(), hy1 = new THREE.Vector3(), hz1 = new THREE.Vector3(), holds = new Map();
/** Wrist position and hand orientation, in gun space, for hand sd (1 left, -1 right) firing or supporting. */
function hold(g, sd, fire, P, Q) {
  let c = holds.get(g); if (!c) holds.set(g, c = {}); const key = sd + (fire ? 'f' : 's');
  if (!c[key]) {
    const under = !fire && g.under, n = under ? hx1.set(.3 * sd, .95, 0) : hx1.set(-sd, 0, 0), pt = fire ? g.grip : g.fore, F = under ? hy1.set(-.62 * sd, .3, .7) : hy1.set(fire || g.wrap ? 0 : -.0, fire ? Math.sin(g.tilt) : g.wrap ? -.1 : .12, fire ? Math.cos(g.tilt) : 1); n.normalize(); F.addScaledVector(n, -F.dot(n)).normalize();
    n.multiplyScalar(-sd); F.negate(); hz1.crossVectors(n, F); const q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(n, F, hz1)); const p = new THREE.Vector3(-sd * HOLD.x, HOLD.y, HOLD.z).applyQuaternion(q).negate().add(new THREE.Vector3(...pt)); if (!fire && g.wrap) p.x += sd * .022; c[key] = { p, q };
  }
  P.copy(c[key].p); Q.copy(c[key].q);
}
/* ---------- walking and running ---------- */
// One leg's step. u: 0 = the foot lands, d = it leaves the ground. The planted foot moves back exactly as fast as the body moves on (no sliding), rolls from heel to toe, then swings through.
const FOOT = { z: 0, y: 0, p: 0 }, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function planted(t, A, r, roll, o) { // t 0..1 through the time on the ground. Sole: heel 5 cm behind the ankle, ball 12 cm in front, ankle 8.5 cm up
  const z = A.f - (A.f + A.b) * t, k = clamp((t - lerp(.52, .4, r)) / lerp(.48, .6, r), 0, 1), p = (-lerp(.34, .1, r) * (1 - sm(0, .2, t)) + lerp(.72, .95, r) * k * k * (1.5 - .5 * k)) * roll, c = Math.cos(p), n = Math.sin(p); o.p = p; o.z = z;
  if (p < 0) { o.o = -.05 + .085 * n + .05 * c; o.y = .085 * c - .05 * n; } else { o.o = .12 + .085 * n - .12 * c; o.y = .085 * c + .12 * n; } return o;
}
const F0 = { z: 0, o: 0, y: 0, p: 0 }, F1 = { z: 0, o: 0, y: 0, p: 0 }, A0 = { f: 0, b: 0 }, TE = new THREE.Euler(), HQ = new THREE.Quaternion(), FQ = new THREE.Quaternion();
function stepAt(u, d, A, r, roll) {
  if (u < d) return planted(u / d, A, r, roll, FOOT);
  const w = (u - d) / (1 - d), a = planted(1, A, r, roll, F0), e = planted(0, A, r, roll, F1), w2 = w * w, w3 = w2 * w, m = -(A.f + A.b) * (1 - d) / d * lerp(.75, .3, r);
  FOOT.z = (2 * w3 - 3 * w2 + 1) * a.z + (w3 - 2 * w2 + w) * m * 1.15 + (3 * w2 - 2 * w3) * e.z + (w3 - w2) * m * lerp(.9, .6, r);
  FOOT.o = lerp(a.o, e.o, sm(0, 1, w)); FOOT.y = lerp(a.y, e.y, sm(0, 1, w)) + Math.pow(Math.sin(Math.PI * Math.pow(w, lerp(.85, .8, r))), lerp(1.4, 1.5, r)) * lerp(.045, .33, r);
  FOOT.p = lerp(a.p, e.p, sm(0, lerp(.85, 1, r), w)) + Math.sin(Math.PI * w) * r * .45 * roll; return FOOT;
}
export const CHAR_KINDS = () => Object.keys(KINDS), GUNS = () => Object.keys(WM);
const NOACT = { drop: 0, fwd: 0, yaw: 0, stepL: 0, stepR: 0, liftL: 0, liftR: 0 }; // char.act: what a fighting move does with the hips (metres, radians) and the feet
export class Char {
  constructor(kind) {
    if (!mat) { const [ct, cn] = clothTex(); mat = realism([new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .95, map: ct, normalMap: cn, normalScale: new THREE.Vector2(.55, .55), sheen: .35, sheenRoughness: .8, sheenColor: new THREE.Color(.4, .38, .34) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .56 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .08 })], WP); }
    this.root = new THREE.Group(); const gg = gc[kind] || (gc[kind] = { lo: bodyGeo(KINDS[kind]), hi: humanGeo({ id: kind, ...KINDS[kind] }, B, WP), mid: humanGeo({ id: kind, ...KINDS[kind], q: .5 }, B, WP) }), g = gg.hi; this.gg = gg; this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.6); this.mesh.castShadow = this.mesh.receiveShadow = true; this.b = {};
    const bones = B.map(n => { const o = new THREE.Bone(); o.position.set(...OFF[n]); this.b[n] = o; return o; }); for (const n of B) (PAR[n] ? this.b[PAR[n]] : this.mesh).add(this.b[n]);
    this.root.add(this.mesh); this.root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(bones)); if (kind !== 'hero') this.mesh.scale.setScalar(rand(.965, 1.03)); this.wep = new THREE.Group(); this.b.spine.add(this.wep);
    this.ph = Math.random() * 6; this.aim = 0; this.cr = 0; this.kick = 0; this.throwT = 0; this.fall = 0; this.fallDir = Math.random() < .6 ? -1 : 1; this.mvx = 0; this.mvz = 0; this.spd = 0; this.sway = Math.random() * 9; this.flinch = 0; this.rl = 0; this.side = this.hs = 1; this.ln = 0;
  }
  setWeapon(t) { this.wt = t; this.wep.clear(); if (t) this.wep.add(weaponMesh(t)); }
  muzzle(out) { const w = WM[this.wt]; this.wep.updateWorldMatrix(true, false); return out.set(0, .03, w ? w.muz : .3).applyMatrix4(this.wep.matrixWorld); }
  /** s: {vx,vz (local m/s), crouch, aim, pitch, reload(0..1), sprint, down, dead, air} */
  pose(s, dt) {
    if (G.camera) { const dd = this.root.position.distanceTo(G.camera.position) * G.camera.fov / 62, cur = this.mesh.geometry, w = dd > (cur === this.gg.lo ? 32 : 36) ? this.gg.lo : dd > (cur === this.gg.hi ? 9 : 8) ? this.gg.mid : this.gg.hi; if (this.mesh.geometry !== w) this.mesh.geometry = w; }
    const b = this.b; this.mvx = damp(this.mvx, s.vx, 10, dt); this.mvz = damp(this.mvz, s.vz, 10, dt); const sp = this.spd = Math.hypot(this.mvx, this.mvz);
    this.cr = damp(this.cr, s.crouch === 2 ? 1.4 : s.crouch ? 1 : s.mount ? .2 : 0, 9, dt); this.aim = damp(this.aim, s.aim ? 1 : 0, 14, dt); this.kick = damp(this.kick, 0, 16, dt); this.flinch = damp(this.flinch, 0, 8, dt); this.sway += dt; this.throwT = Math.max(0, this.throwT - dt);
    const lying = s.dead || s.down; this.fall = lying ? Math.min(1, this.fall + dt * 1.9) : Math.max(0, this.fall - dt * 2.5);
    const ux = sp > .05 ? this.mvx / sp : 0, uz = sp > .05 ? this.mvz / sp : 1; const mov = clamp(sp / 1.2, 0, 1), run = sm(1.7, 4.4, sp), stride = Math.min(1.55, .4 + .175 * sp) * Math.max(mov, .35) * (1 - .38 * Math.abs(ux) - .2 * Math.max(0, -uz)), part = Math.min(1, mov / .35); const tn = this.tn = damp(this.tn || 0, s.turn || 0, 8, dt); this.ph += dt * (sp * Math.PI / stride + tn * (1 - mov) * 6.5); if (this.ph > 1e4) this.ph -= Math.PI * 2000;
    const TAU = Math.PI * 2, uL = ((this.ph / TAU) % 1 + 1) % 1, dty = lerp(.62, .31, run), C = Math.cos(TAU * uL) * mov, side = Math.cos(TAU * (uL - dty / 2)) * mov, beat = Math.cos(TAU * 2 * (uL - dty / 2)) * mov; // C: +1 left leg in front; side: +1 weight on the left leg; beat: +1 in the middle of every step
    const yd = this.yw === undefined ? 0 : Math.atan2(Math.sin(this.root.rotation.y - this.yw), Math.cos(this.root.rotation.y - this.yw)); this.yw = this.root.rotation.y; this.bank = damp(this.bank || 0, clamp(yd / Math.max(dt, .001) * sp * .009, -.16, .16), 7, dt); this.acc = damp(this.acc || 0, clamp((s.vz - this.mvz) * .045, -.16, .16), 8, dt);
    this.jg = damp(this.jg || 0, sm(1.7, 2.9, sp) * mov, 7, dt); this.rg = damp(this.rg || 0, run, 7, dt); this.mf = damp(this.mf || 0, mov * clamp(uz, -1, 1), 9, dt); this.ar = damp(this.ar || 0, s.air ? 1 : 0, s.air ? 12 : 20, dt); if (this.wasAir && !s.air) this.dip = 1; this.wasAir = s.air; this.dip = damp(this.dip || 0, 0, 7, dt); this.ez = damp(this.ez || 0, s.waiting || s.ease ? 1 : 0, 4, dt);
    const X = this.act || NOACT; const idleY = HIP - .015 + this.ez * .066, moveY = lerp(.944, .874, run) + lerp(.028, -.034, run) * beat; const hipY = lerp(lerp(idleY, moveY, mov), .56 + Math.abs(beat) * .015, this.cr) - Math.sin(this.dip * Math.PI) * .13 - X.drop;
    const H = this.hs = damp(this.hs, this.side, 11, dt), sw = 1 - H * H; this.ln = damp(this.ln, s.lean || 0, 10, dt); const hx = -this.ln * .14; const ws = side * lerp(.02, .01, run) + Math.sin(this.sway * .37) * .016 * (1 - mov) * (1 - this.aim) + (this.wt8 || 0) * .045; this.wt8 = damp(this.wt8 || 0, (s.shift || 0) * (1 - mov), 2.2, dt); this.hy = damp(this.hy || 0, s.hy || 0, 3.5, dt); this.hp = damp(this.hp || 0, s.hp || 0, 3.5, dt); this.cy = damp(this.cy || 0, s.carry || 0, 4, dt); if (s.gest) { if (!this.gk || this.gw < .05) { this.gk = s.gest; this.gt = 0; } } this.gw = damp(this.gw || 0, s.gest && s.gest === this.gk ? 1 : 0, 4, dt); this.gt = (this.gt || 0) + dt; this.look = (s.waiting ? .25 : 1) * (1 - this.aim) * (1 - run); b.hips.position.set(hx + ws, hipY, -.07 * this.cr + X.fwd); 
    const fw = clamp(uz, -1, 1), pYaw = -lerp(.085, .15, run) * C * fw + X.yaw, pRoll = lerp(.04, .05, run) * side, shY = lerp(.085, .17, run) * C * fw * (1 - this.aim); b.hips.rotation.set(run * .07 * mov * fw, pYaw, pRoll); HQ.copy(b.hips.quaternion).invert();
    A0.f = stride * dty * lerp(.98, .86, run) * part; A0.b = stride * dty * 2 * part - A0.f;
    for (const sd of [1, -1]) {
      const L = sd > 0 ? 'L' : 'R', u = sd > 0 ? uL : (uL + .5) % 1, f = stepAt(u, dty, A0, run, Math.max(0, fw) * mov), tl = Math.max(0, -Math.sin(this.ph + (sd > 0 ? 0 : Math.PI))) * .06 * tn * (1 - mov), idle = (1 - mov) * (1 - this.cr), ar = this.ar;
      const fy = lerp(lerp(.085, f.y, mov) + tl, sd > 0 ? .36 : .2, ar), fz = lerp(f.z, sd > 0 ? .16 : -.2, ar * .8), fo = f.o * mov * (1 - ar), px = sd * (lerp(.105, lerp(.082, .055, run), mov) + .05 * this.cr) + ux * fz;
      tS.set(OFF['ul' + L][0], OFF['ul' + L][1], 0); tT.set(px - hx - ws, fy + X['lift' + L] * idle - hipY, X['step' + L] * idle - X.fwd + uz * fz + fo - sd * ux * ux * .075 * mov + sd * .03 * idle + .07 * this.cr + (this.cr * (sd * H * .18 - .02)) * (1 - mov * .6)).applyQuaternion(HQ);
      KNEE.set(sd * lerp(.14, .04, mov), 0, 1).applyQuaternion(HQ); ik(tS, tT, UL, LL, KNEE, b['ul' + L], b['ll' + L], tQ);
      FQ.setFromEuler(TE.set(lerp(f.p * mov, .5, ar), sd * lerp(.17, .06, mov), 0, 'YXZ')); b['ft' + L].quaternion.copy(tQ).premultiply(b.hips.quaternion).invert().multiply(FQ);
    }
    const pistol = this.wt === 'pistol', lean = mov * .03 * fw + run * .23 * fw + this.cr * .3 + this.acc * (1 - this.aim) + this.dip * .12; const pit = -(s.pitch || 0) * .75; b.spine.rotation.set(lean - run * .05 * mov * fw + beat * lerp(.008, .03, run) + Math.sin(this.sway * 1.6) * .009 + pit * this.aim - this.kick * .07 + this.flinch * .25, shY - pYaw - (WM[this.wt] || WM.sten).tw * this.aim * H, -ux * run * .06 - pRoll * 1.35 + this.ln * .34);
    b.head.position.set(OFF.head[0] - H * this.aim * (pistol ? 0 : .022), OFF.head[1] - this.aim * (pistol ? 0 : .018), OFF.head[2] + this.aim * .012); b.head.rotation.set(-lean * .8 + this.aim * (pistol ? .03 : .16) + pit * (1 - this.aim) * .7 - beat * lerp(.006, .022, run) + Math.sin(this.sway * .51) * .04 * this.look, (WM[this.wt] || WM.sten).tw * this.aim * H + (Math.sin(this.sway * .43) + Math.sin(this.sway * .97 + 1)) * .16 * this.look * (kindOf(this) ? .3 : 1) - shY * .9, pRoll * .3 + this.aim * (pistol ? 0 : .2) * H - this.ln * .2);
    const gk = this.gk, gw = this.gw, ge = n => gk === n ? gw : 0, gT = this.gt, down = ge('check') * .42 + ge('watch') * .4 + ge('rub') * .3; b.spine.rotation.y += this.hy * .22; b.spine.rotation.z -= this.wt8 * .045; b.head.rotation.x += this.hp * (1 - gw) + down; b.head.rotation.y += this.hy * .78 * (1 - (gk === 'neck' ? .6 : .85) * gw) + ge('watch') * .25 + ge('check') * -.1; b.head.rotation.z += ge('neck') * Math.sin(gT * 2.1) * .28; b.head.rotation.x += ge('neck') * Math.cos(gT * 2.1) * .16;
    const w = this.wep, br = Math.sin(this.sway * 1.6) * .006, A = this.aim; this.rs = damp(this.rs || 0, s.sprint ? 1 : 0, 8, dt); const R = this.rs * (1 - A);
    const rp = s.reload ? Math.min(1, s.reload) : 0, rl = Math.sin(rp * Math.PI) ** .6 || 0, at = (q, i) => lerp(lerp(q.low[i], q.run[i], R), q.aim[i], A), gun = WM[this.wt] || WM.sten, tw = gun.tw;
    w.position.set(H * at(gun, 0), at(gun, 1) + br - .07 * sw - rl * .05, at(gun, 2) - this.kick * .035 + sw * .06);
    w.rotation.set(lerp(lerp(gun.lowR[0], gun.runR[0], R), -lean * .9 - (s.pitch || 0) * .25, A) - rl * .22 - this.kick * .04, H * (lerp(lerp(gun.lowR[1], gun.runR[1], R), tw, A)), H * rl * .25 - this.ln * .3 * A);
    w.position.y += Math.sin(this.ph * 2) * .012 * mov * (1 - A);
    const cy = this.cy, ck = ge('check'); if (ck > .01) { w.position.lerp(_v.set(-.07, .3, .34), ck); w.rotation.x = lerp(w.rotation.x, -.15, ck); w.rotation.y = lerp(w.rotation.y, .85, ck); w.rotation.z = lerp(w.rotation.z, Math.sin(gT * 1.3) * .45 - .2, ck); }
    if (cy > .01) { w.position.lerp(_v.set(-.2, .2 + Math.sin(this.ph * 2) * .008 * mov, .24), cy); w.rotation.x = lerp(w.rotation.x, -2.05, cy); w.rotation.y = lerp(w.rotation.y, 0, cy); w.rotation.z = lerp(w.rotation.z, .05, cy); }
    const lf = sd => sd > 0 ? Math.max(cy, ge('watch'), ge('brow')) : 0;
    if (s.mount) { b.spine.updateWorldMatrix(true, false); _m.copy(b.spine.matrixWorld).invert().multiply(s.mount.matrixWorld).decompose(w.position, w.quaternion, _v); } // the gun stays on its mount; the hands go to it
    const k = (1 + H) / 2; // 1: right hand fires, 0: left hand fires
    for (const sd of [-1, 1]) {
      const L = sd > 0 ? 'L' : 'R', u = sd < 0 ? k : 1 - k; tS.set(...OFF['ua' + L]);
      hold(gun, sd, true, hP, hQ); hold(gun, sd, false, hP2, hQ2); hP.lerp(hP2, 1 - u); hQ.slerp(hQ2, 1 - u);
      if (rl > 0) { const fire = u > .5; if (gun.bolt ? fire : !fire) { const m = gun.bolt || gun.mag, e = gun.bolt ? Math.sin(rp * Math.PI * 6) * .035 : 0; hP2.set(m[0], m[1], m[2] - e); hP.lerp(hP2.add(_v.set(sd * .03, -HOLD.y * -.5, -.03)), rl); } }
      tT.copy(hP).applyQuaternion(w.quaternion).add(w.position); hQ.premultiply(w.quaternion);
      if (rl > 0 && !gun.bolt && u < .5) tT.lerp(_v.set(sd * .13, .04, .17), Math.sin(clamp((rp - .25) / .4, 0, 1) * Math.PI)); // fresh magazine from the pouch
      let free = 0; if (sd < 0 && this.throwT > 0) { const t = 1 - this.throwT / .6; tT.set(-.25, lerp(.35, .85, Math.sin(t * 2)), lerp(-.3, .45, t)); free = 1; }
      const fr = lf(sd); if (fr > .01) { _v.set(.25, -.06, .05 + Math.sin(this.ph + Math.PI) * .17 * mov); _v.lerp(hP2.set(.04, .27 + Math.sin(gT * 2) * .008, .3), ge('watch')); _v.lerp(hP2.set(.05 + Math.sin(gT * 3.2) * .05, .6, .19), ge('brow')); tT.lerp(_v, fr); }
      _pole.set(sd * lerp(.18, .75, u), -1, lerp(0, -.15, u)); ik(tS, tT, UA, LA, _pole, b['ua' + L], b['la' + L]);
      const ha = b['ha' + L]; if (free || !this.wt) ha.quaternion.identity(); else ha.quaternion.copy(b['ua' + L].quaternion).multiply(b['la' + L].quaternion).invert().multiply(hQ).slerp(_q.identity(), fr);
    }
    {
      if (!this.wt) { for (const sd of [1, -1]) { const L = sd > 0 ? 'L' : 'R'; tS.set(...OFF['ua' + L]); tT.set(sd * .26, -.02 + (s.hands ? .55 : 0), Math.sin(this.ph + (sd > 0 ? Math.PI : 0)) * .22 * mov + .06); if (s.reach) tT.lerp(_v.set(sd * .15, .34 + Math.sin(this.sway * 1.7 + sd) * .05, .47), s.reach); if (s.strike && (sd < 0 || s.reach)) tT.lerp(_v.set(sd * .06, .4, .56), s.strike); if (sd > 0) tT.lerp(_v.set(.05 + Math.sin(gT * 3.2) * .05, .6, .19), ge('brow')); tT.lerp(_v.set(sd * .035, .22 + sd * Math.sin(gT * 7) * .015, .27 + sd * Math.sin(gT * 7) * .02), ge('rub')); ik(tS, tT, UA, LA, sd > 0 ? ELL : ELR, b['ua' + L], b['la' + L]);
        const busy = clamp(Math.max(s.reach || 0, s.strike && (sd < 0 || s.reach) ? s.strike : 0, s.hands ? 1 : 0, sd > 0 ? ge('brow') : 0, ge('rub'), sd < 0 && this.throwT > 0 ? 1 : 0), 0, 1); if (busy < 1) { // arms hang and swing against the legs; they bend up for running
          const held = b['ha' + L].children.length > 0, f = -sd * Math.cos(TAU * uL - .25) * this.mf, jog = this.jg, amp = lerp(lerp(.3, .46, jog), .72, this.rg) * (f > 0 ? lerp(1, .72, jog) : 1) * (held ? .6 : 1), el = lerp(.2, held ? .6 : 1.68, jog) + (f > 0 ? f * lerp(.26, .16, jog) : f * lerp(.08, .42, jog)), breathe = Math.sin(this.sway * 1.6) * .012, ar = this.ar;
          _q.setFromEuler(TE.set(lerp(.03 + breathe - f * amp + jog * .14 - lean * .5, -.35, ar), -sd * lerp(.05, held ? -.3 : .16, jog), sd * lerp(lerp(lerp(lerp(.2, .31, mov), .38, jog), .28, this.rg), .42, ar), 'XYZ')); b['ua' + L].quaternion.slerp(_q, 1 - busy); _q.setFromEuler(TE.set(-lerp(el, .7, ar), 0, -sd * .05, 'XYZ')); b['la' + L].quaternion.slerp(_q, 1 - busy); b['ha' + L].quaternion.setFromEuler(TE.set(-.08 - f * .12 * mov, 0, sd * .06, 'XYZ')); } } }
    }
    const f = this.fall; if (f > 0) {
      const e = f < .7 ? (f / .7) ** 2 : 1 - Math.sin((f - .7) / .3 * Math.PI) * .05, dir = this.fallDir;
      this.mesh.rotation.x = dir * e * Math.PI / 2; this.mesh.position.y = e * (dir < 0 ? .13 : .16); this.mesh.position.z = -dir * e * .55; b.hips.position.y = lerp(hipY, HIP - .02, e); b.hips.rotation.z = e * .12;
      this.mesh.rotation.z = 0; const set = (n, x, z) => { b[n].quaternion.slerp(_q.setFromEuler(new THREE.Euler(x, 0, z)), e); };
      set('uaL', .2, 1.1); set('laL', -.5, .2); set('uaR', -.3, -.9); set('laR', -.7, 0); set('ulL', s.down ? -.9 : -.15, .18); set('llL', s.down ? 1.4 : .25, 0); set('ulR', .02, -.2); set('llR', .35, 0); b.spine.rotation.set(0, .12 * e, .08 * e); b.head.rotation.set(dir * .1, .5 * e, 0); w.visible = !s.dead; if (s.down) b.head.rotation.x = Math.sin(this.sway * 2) * .1 - .25;
    } else { this.mesh.rotation.set(0, 0, -this.bank); this.mesh.position.set(0, 0, 0); w.visible = true; }
  }
}
