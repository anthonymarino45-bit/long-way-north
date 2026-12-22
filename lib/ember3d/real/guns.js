// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Procedural period firearms. Grip at the origin, barrel along +Z, the shooter's right side is -X.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NOISE } from './human.js';
/* How each gun is held. grip/fore: what the hands wrap (gun space); under: palm-up support hand, otherwise wrapped upright; tilt: angle of the firing hand;
   aim/low/run: gun position in chest space for a right-hander and [pitch, yaw]; mag: where the free hand goes to reload; bolt: the firing hand works the bolt instead. */
export const SPEC = {
  kar: { muz: .92, grip: [0, -.02, -.05], tilt: -.5, fore: [0, .004, .25], under: 1, aim: [-.045, .5, .33], low: [-.06, .33, .31], lowR: [.72, .6], run: [-.1, .2, .27], runR: [-.5, .95], tw: .5, bolt: [-.05, .02, -.02] },
  sten: { muz: .62, grip: [0, -.062, .0], tilt: .12, fore: [0, .032, .33], under: 1, aim: [-.055, .485, .285], low: [-.06, .32, .29], lowR: [.72, .6], run: [-.1, .2, .26], runR: [-.5, .95], tw: .5, mag: [.17, .035, .207] },
  mp40: { muz: .6, grip: [0, -.06, -.006], tilt: .12, fore: [0, -.085, .222], under: 0, aim: [-.055, .485, .285], low: [-.06, .33, .29], lowR: [.7, .6], run: [-.1, .24, .26], runR: [-.45, .95], tw: .5, mag: [0, -.2, .222] },
  mg42: { muz: .98, grip: [0, -.06, -.005], tilt: .12, fore: [0, .0, .24], under: 1, aim: [-.045, .48, .36], low: [-.06, .3, .31], lowR: [.6, .6], run: [-.1, .2, .27], runR: [-.4, .95], tw: .5, mag: [.085, 0, .13] },
  pistol: { muz: .24, grip: [0, -.04, -.006], tilt: .1, fore: [0, -.05, .012], under: 0, wrap: 1, aim: [-.025, .545, .43], low: [-.06, .26, .33], lowR: [.8, .2], run: [-.16, .2, .26], runR: [.3, .2], tw: .1, mag: [0, -.13, -.015] }
};
Object.assign(SPEC, { rifle: { ...SPEC.mp40, muz: .72, grip: [0, -.055, -.008], fore: [0, .0, .3], under: 1, mag: [0, -.13, .12] }, shotgun: { ...SPEC.kar, muz: .78, fore: [0, .002, .33] } }); Object.assign(SPEC, { smg: SPEC.mp40, bolt: SPEC.kar, lmg: SPEC.mg42 });
const POLY = 0x1c1d1f;
const BLUE = 0x24272c, DARK = 0x15171a, STEEL = 0x83868a, GREY = 0x34373b, BLACK = 0x050505, WOOD = 0x6b3f20, WOOD2 = 0x5c351b, BAKE = 0x2c1a10, STRAP = 0x3b2716;
function maker() {
  const P = [], N = [], C = [], M = [], mags = [], col = new THREE.Color();
  // kind: 0 metal, 1 wood, 2 leather or bakelite
  const put = (g, c, kind = 0) => { if (g.index) g = g.toNonIndexed(); col.set(c); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); for (let i = 0; i < g.attributes.position.count; i++) { C.push(col.r, col.g, col.b); M.push(kind); } };
  return {
    box(c, x, y, z, w, h, d, kind, rx = 0, ry = 0, rz = 0) { const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * .24); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); put(g.translate(x, y, z), c, kind); },
    /** the removable magazine: everything drawn inside fn becomes a part of its own (createRealGun: userData.mag) */
    mag(fn) { const from = P.length / 3; fn(); mags.push([from, P.length / 3]); },
    /** tube along Z from z0 to z1, optionally tapered */
    rod(c, x, y, z0, z1, r0, r1 = r0, kind = 0, seg = 18) { put(new THREE.CylinderGeometry(r1, r0, z1 - z0, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2), c, kind); },
    /** hollow muzzle end */
    bore(x, y, z, r) { put(new THREE.CylinderGeometry(r, r, .004, 14).rotateX(Math.PI / 2).translate(x, y, z), BLACK); },
    /** revolved profile [z, radius] */
    turn(c, x, y, pts, kind = 0, seg = 20) { put(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[1], q[0])), seg).rotateX(Math.PI / 2).translate(x, y, 0), c, kind); },
    /** side silhouette [z, y] extruded to a width with rounded edges */
    plate(c, pts, w, kind = 0, bev = .008, x = 0, smooth = false) { const s = new THREE.Shape(); if (smooth) { s.setFromPoints(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(q[0], q[1], 0)), true, 'catmullrom', .25).getPoints(pts.length * 4).map(v => new THREE.Vector2(v.x, v.y))); } else s.setFromPoints(pts.map(q => new THREE.Vector2(q[0], q[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, w - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .8, bevelOffset: -bev * .8, bevelSegments: 3, steps: 1 }); g.translate(0, 0, -Math.max(.001, w - bev * 2) / 2); g.rotateY(-Math.PI / 2); put(g.translate(x, 0, 0), c, kind); },
    wire(c, pts, r, kind = 0, closed = false) { put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q)), closed, 'catmullrom', .3), pts.length * 4, r, 7, closed), c, kind); },
    /** flat strap following points */
    strap(c, pts, w) { const cv = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), n = 18, g = new THREE.PlaneGeometry(1, 1, 1, n), p = g.attributes.position, v = new THREE.Vector3(); for (const sgn of [1, -1]) { const h = g.clone(), q = h.attributes.position; for (let i = 0; i < p.count; i++) { const row = Math.floor(i / 2); cv.getPoint(row / n, v); q.setXYZ(i, v.x + sgn * .0012, v.y + (i % 2 ? 1 : -1) * w / 2, v.z); } if (sgn < 0) { const ix = h.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } } h.computeVertexNormals(); put(h, c, 2); } },
    ball(c, x, y, z, r, kind = 0) { put(new THREE.SphereGeometry(r, 12, 9).translate(x, y, z), c, kind); },
    /** rod across X */
    pin(c, x, y, z, len, r, kind = 0) { put(new THREE.CylinderGeometry(r, r, len, 12).rotateZ(Math.PI / 2).translate(x, y, z), c, kind); },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(M, 1)); g.userData.mags = mags; g.computeBoundingSphere(); return g; }
  };
}
const guard = (m, z, y, l = .075, h = .034) => { m.wire(BLUE, [[0, y, z - l / 2], [0, y - h * .85, z - l * .36], [0, y - h, z], [0, y - h * .85, z + l * .36], [0, y, z + l / 2]], .0036); m.wire(STEEL, [[0, y, z], [0, y - h * .4, z + .006], [0, y - h * .75, z - .001]], .003); };
/** dark perforations around a tube */
const holes = (m, y, r, z0, z1, n, rows, hr) => { for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const a = k / rows * Math.PI * 2 + (i % 2) * Math.PI / rows; m.ball(BLACK, Math.cos(a) * r, y + Math.sin(a) * r, z0 + (z1 - z0) * i / (n - 1), hr); } };
const BUILD = {
  kar(m) {
    m.plate(WOOD, [[-.26, -.122], [-.255, -.005], [-.2, .0], [-.12, -.002], [-.075, -.008], [-.035, .002], [0, .02], [.1, .026], [.3, .027], [.5, .026], [.64, .025], [.65, .012], [.63, .002], [.5, -.004], [.3, -.012], [.12, -.026], [.04, -.03], [-.02, -.036], [-.055, -.047], [-.085, -.056], [-.14, -.074]], .044, 1, .0135, 0, true);
    m.turn(WOOD2, 0, .034, [[.235, .002], [.236, .0165], [.3, .019], [.42, .0185], [.5, .016], [.505, .002]], 1);
    m.plate(GREY, [[-.266, -.124], [-.262, -.002], [-.252, -.002], [-.254, -.124]], .044, 0, .002); m.pin(STEEL, 0, -.06, -.17, .046, .011);
    m.turn(BLUE, 0, .036, [[.13, .016], [.2, .016], [.235, .0135], [.4, .0112], [.62, .0096], [.91, .0082], [.918, .006]]); m.bore(0, .036, .919, .0042);
    m.rod(BLUE, 0, .036, -.005, .135, .0172); m.box(BLUE, 0, .022, .07, .036, .024, .15); m.box(DARK, -.002, .052, .075, .022, .004, .075); m.box(BLUE, 0, .03, -.02, .026, .03, .05);
    m.rod(STEEL, 0, .04, -.06, .1, .0098); m.turn(STEEL, 0, .04, [[-.092, .005], [-.09, .0105], [-.065, .0125], [-.05, .012]]); m.box(STEEL, 0, .058, -.048, .006, .016, .014);
    m.wire(STEEL, [[-.008, .04, -.022], [-.034, .036, -.022], [-.05, .02, -.022], [-.056, .0, -.02]], .0052); m.ball(STEEL, -.057, -.006, -.02, .0105);
    guard(m, .01, -.03, .085, .032); m.box(BLUE, 0, -.032, .085, .026, .008, .09);
    for (const z of [.35, .575]) { m.plate(BLUE, [[z - .009, -.013], [z - .009, .053], [z + .009, .053], [z + .009, -.012]], .049, 0, .012); } m.plate(BLUE, [[.63, .0], [.63, .047], [.66, .046], [.66, .004]], .04, 0, .01); m.rod(BLUE, 0, .004, .65, .78, .0032);
    m.plate(BLUE, [[.165, .05], [.165, .058], [.185, .066], [.26, .06], [.26, .05]], .016, 0, .002); m.box(DARK, 0, .068, .178, .016, .006, .008); m.box(BLUE, 0, .048, .895, .012, .016, .022); m.box(BLUE, 0, .062, .895, .004, .016, .008); m.wire(BLUE, [[-.009, .05, .895], [-.01, .07, .895], [0, .078, .895], [.01, .07, .895], [.009, .05, .895]], .0022);
    m.strap(STRAP, [[.024, .005, .35], [.028, -.045, .24], [.03, -.07, .1], [.028, -.075, -.05], [.024, -.065, -.17]], .024); m.box(GREY, .025, -.002, .35, .006, .026, .012);
  },
  sten(m) {
    m.turn(BLUE, 0, .035, [[-.1, .002], [-.098, .017], [-.092, .0205], [.3, .0205], [.302, .0185]]); m.turn(GREY, 0, .035, [[.295, .0245], [.3, .0265], [.4, .0265], [.405, .024], [.406, .012]]); holes(m, .035, .0245, .32, .385, 3, 6, .0065);
    m.turn(BLUE, 0, .035, [[.4, .0115], [.6, .0105], [.615, .01], [.618, .007]]); m.bore(0, .035, .618, .0052);
    m.rod(GREY, 0, .035, .16, .25, .0268); m.box(GREY, .034, .035, .205, .05, .05, .056); m.box(DARK, .13, .035, .207, .19, .021, .036); for (const x of [.08, .12, .16, .2]) m.box(GREY, x, .035, .207, .006, .024, .038); m.box(DARK, .226, .035, .207, .006, .026, .04);
    m.box(BLACK, -.0195, .042, .07, .004, .009, .16); m.wire(STEEL, [[-.012, .042, .13], [-.034, .042, .13], [-.042, .042, .128]], .006); m.box(BLACK, 0, .0545, .2, .02, .004, .05);
    m.plate(BLUE, [[-.07, .022], [-.07, -.012], [-.02, -.024], [.1, -.024], [.12, .0], [.12, .022]], .03, 0, .005); m.pin(STEEL, 0, -.002, .06, .042, .006); guard(m, .045, -.022, .08, .034); m.plate(BAKE, [[-.005, -.02], [.028, -.02], [.014, -.115], [-.026, -.115]], .028, 2, .009);
    m.rod(BLUE, 0, .035, -.215, -.09, .0105); m.wire(BLUE, [[0, .03, -.09], [0, -.03, -.13], [0, -.075, -.21]], .007); m.plate(BLUE, [[-.225, -.1], [-.225, .052], [-.212, .052], [-.212, -.1]], .026, 0, .003);
    m.box(GREY, 0, .062, -.06, .02, .014, .006); m.box(GREY, 0, .065, .39, .004, .016, .01); m.strap(STRAP, [[.018, .03, .36], [.034, -.05, .24], [.036, -.1, .06], [.026, -.09, -.1], [.014, -.04, -.2]], .022);
  },
  mp40(m) {
    m.turn(BLUE, 0, .035, [[-.07, .002], [-.069, .016], [-.06, .0215], [.31, .0215], [.318, .018]]); for (let i = 0; i < 7; i++) m.rod(DARK, 0, .035, .0 + i * .022, .006 + i * .022, .0222);
    m.turn(GREY, 0, .035, [[.31, .022], [.33, .022], [.335, .015], [.36, .0125], [.56, .0108], [.565, .0145], [.595, .0145], [.598, .008]]); m.bore(0, .035, .598, .0052); m.plate(BLUE, [[.35, .022], [.35, .006], [.365, -.004], [.53, -.004], [.55, .012], [.55, .022]], .014, 0, .003);
    m.plate(BAKE, [[-.06, .024], [-.06, -.006], [-.02, -.018], [.06, -.018], [.12, -.014], [.17, -.014], [.17, .024]], .036, 2, .007); m.plate(BAKE, [[-.012, -.012], [.026, -.012], [.004, -.12], [-.04, -.116], [-.026, -.06]], .031, 2, .01, 0, true); for (let i = 0; i < 4; i++) m.box(BLACK, 0, -.045 - i * .015, -.006 - i * .006, .0325, .003, .022, 2);
    guard(m, .055, -.016, .075, .034); m.plate(BLUE, [[.19, .02], [.19, -.06], [.205, -.066], [.24, -.066], [.252, -.02], [.252, .02]], .034, 0, .006); m.mag(() => { m.box(DARK, 0, -.145, .222, .023, .2, .036); for (const x of [-.0115, .0115]) m.box(GREY, x, -.15, .222, .004, .18, .012); m.box(GREY, 0, -.246, .222, .028, .008, .042); });
    m.box(BLACK, .02, .044, .11, .005, .009, .16); m.wire(STEEL, [[.014, .044, .16], [.034, .046, .16], [.046, .048, .156]], .0055); m.box(BLACK, 0, .056, .22, .018, .003, .05);
    for (const x of [-.017, .017]) m.wire(BLUE, [[x, .012, -.04], [x, .006, -.12], [x * .8, -.004, -.2]], .0062); m.pin(GREY, 0, .012, -.045, .046, .013); m.plate(BLUE, [[-.222, -.078], [-.21, .03], [-.198, .03], [-.204, -.078]], .03, 0, .004);
    m.box(GREY, 0, .062, .0, .018, .016, .022); m.box(GREY, 0, .056, .575, .008, .02, .014); m.wire(GREY, [[-.011, .048, .575], [-.013, .066, .575], [0, .077, .575], [.013, .066, .575], [.011, .048, .575]], .0024); m.strap(STRAP, [[.02, .025, .3], [.036, -.05, .18], [.038, -.1, .04], [.03, -.08, -.1], [.018, 0, -.19]], .022);
  },
  pistol(m) {
    m.plate(BLUE, [[.0, .03], [-.004, .056], [.0, .063], [.208, .063], [.214, .056], [.214, .032]], .025, 0, .005); m.rod(DARK, 0, .046, .205, .224, .0078); m.bore(0, .046, .2245, .0048); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) m.box(BLACK, s * .0122, .047, .008 + i * .006, .0016, .022, .0022); m.box(BLACK, -.0122, .054, .11, .002, .012, .034);
    m.plate(BLUE, [[-.012, .02], [-.004, .032], [.2, .032], [.2, .018], [.09, .012], [.04, .006], [.022, -.03], [.008, -.092], [-.032, -.088], [-.02, -.03], [-.016, .006]], .023, 0, .005); for (const s of [-1, 1]) { m.plate(WOOD2, [[-.014, .0], [.016, .0], [.012, -.03], [.001, -.08], [-.026, -.077], [-.016, -.03]], .007, 1, .0028, s * .0125); m.ball(STEEL, s * .0155, -.012, .002, .003); }
    guard(m, .058, .01, .06, .03); m.box(GREY, 0, .058, -.01, .007, .018, .012, 0, .4); m.mag(() => { m.box(DARK, 0, -.094, -.011, .025, .007, .044, 0, .06); m.box(DARK, 0, -.05, -.004, .013, .085, .024, 0, .2); }); m.box(BLUE, 0, .067, .202, .004, .008, .012); m.box(BLUE, 0, .067, .008, .014, .007, .01); m.box(STEEL, .0125, .02, .03, .003, .006, .022);
  },
  mg42(m) {
    m.plate(BLUE, [[-.1, .06], [-.11, .0], [-.06, -.012], [.28, -.012], [.28, .06], [.26, .068], [-.06, .068]], .058, 0, .008); m.plate(GREY, [[.03, .064], [.04, .086], [.23, .086], [.26, .064]], .052, 0, .006); for (let i = 0; i < 3; i++) m.box(DARK, 0, .087, .08 + i * .06, .03, .003, .034);
    m.plate(BLUE, [[.27, .0], [.27, .07], [.8, .064], [.82, .056], [.82, .012], [.8, .004]], .05, 0, .012); for (let i = 0; i < 7; i++) { for (const s of [-1, 1]) m.box(BLACK, s * .0245, .036, .32 + i * .068, .003, .026, .044); if (i < 6) m.box(BLACK, 0, .0675 - i * .0006, .32 + i * .068, .02, .003, .04); }
    m.turn(DARK, 0, .035, [[.8, .012], [.86, .012], [.87, .016], [.94, .026], [.975, .028], [.976, .014]]); m.bore(0, .035, .973, .013);
    m.plate(WOOD, [[-.36, -.085], [-.355, .05], [-.3, .052], [-.2, .046], [-.1, .052], [-.1, .004], [-.2, .0], [-.28, -.03]], .042, 1, .011, 0, true); m.plate(BAKE, [[-.015, -.01], [.024, -.01], [.006, -.118], [-.034, -.112]], .032, 2, .01); guard(m, .06, -.012, .085, .036);
    m.turn(GREY, .085, 0, [[.06, .002], [.061, .058], [.07, .064], [.19, .064], [.199, .058], [.2, .002]]); for (const z of [.09, .13, .17]) m.rod(DARK, .085, 0, z, z + .006, .0655); m.box(GREY, .03, .02, .13, .06, .05, .1);
    m.box(BLACK, -.029, .03, .1, .004, .01, .2); m.wire(STEEL, [[-.03, .03, .02], [-.055, .03, .02], [-.07, .028, .015]], .008); for (const s of [-1, 1]) m.wire(GREY, [[s * .01, .0, .76], [s * .07, -.12, .78], [s * .13, -.25, .79]], .008); m.box(GREY, 0, .0, .765, .04, .03, .03); m.box(GREY, 0, .085, .0, .016, .022, .012); m.box(GREY, 0, .078, .79, .006, .026, .012);
  }
};
Object.assign(BUILD, {
  rifle(m) { // modern carbine
    m.plate(BLUE, [[-.07, .06], [-.075, .022], [-.03, -.006], [.02, -.012], [.13, -.012], [.185, .006], [.19, .06]], .036, 0, .006); m.plate(GREY, [[-.07, .034], [-.066, .068], [.19, .068], [.19, .034]], .038, 0, .008);
    m.plate(POLY, [[-.02, -.006], [.02, -.008], [.004, -.108], [-.042, -.1], [-.03, -.05]], .03, 2, .01, 0, true); guard(m, .055, -.008, .075, .034);
    m.mag(() => { m.plate(DARK, [[.085, .0], [.148, .0], [.156, -.06], [.176, -.125], [.122, -.138], [.098, -.07]], .023, 0, .005); for (let i = 0; i < 3; i++) m.box(GREY, 0, -.04 - i * .026, .124 + i * .008, .026, .004, .05, 0, .2); });
    m.plate(POLY, [[.19, .014], [.19, .07], [.45, .066], [.455, .022]], .044, 2, .012); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) m.box(BLACK, s * .0215, .041, .225 + i * .046, .003, .012, .03);
    m.box(BLUE, 0, .0745, .19, .021, .009, .5); for (let i = 0; i < 24; i++) m.box(BLACK, 0, .0795, -.045 + i * .0205, .022, .0022, .008);
    m.turn(BLUE, 0, .043, [[.44, .012], [.5, .0105], [.64, .0095], [.645, .0135], [.715, .0135], [.718, .007]]); m.bore(0, .043, .7185, .0048); holes(m, .043, .0125, .66, .7, 3, 4, .0035);
    m.rod(DARK, 0, .046, -.25, -.06, .0145); m.plate(POLY, [[-.275, -.066], [-.28, .056], [-.262, .064], [-.13, .062], [-.125, .036], [-.16, .022], [-.235, -.07]], .034, 2, .009); m.box(BLACK, 0, -.004, -.279, .032, .12, .008, 2);
    m.box(BLACK, -.0195, .046, .06, .003, .022, .075); m.box(STEEL, -.018, .046, .07, .003, .018, .05); m.pin(BLUE, 0, .006, -.012, .044, .006); m.box(GREY, .02, .012, .03, .004, .014, .02); m.box(GREY, 0, .069, -.07, .04, .01, .018);
    m.box(DARK, 0, .09, .07, .032, .022, .07); m.turn(DARK, 0, .118, [[.025, .003], [.026, .016], [.115, .016], [.116, .003]]); m.turn(GREY, 0, .118, [[.02, .0175], [.034, .0175]]); m.turn(GREY, 0, .118, [[.106, .0175], [.12, .0175]]); m.pin(GREY, -.018, .118, .07, .02, .009);
    m.box(BLUE, 0, .09, .43, .006, .028, .012);
  },
  shotgun(m) { // pump action
    m.plate(WOOD, [[-.3, -.11], [-.295, .006], [-.2, .012], [-.1, .02], [-.04, .03], [-.04, -.02], [-.09, -.05], [-.16, -.07]], .04, 1, .013, 0, true); m.box(BLACK, 0, -.052, -.302, .038, .118, .014, 2);
    m.plate(BLUE, [[-.05, .052], [-.055, .02], [-.03, -.016], [.16, -.016], [.175, .0], [.175, .056], [-.03, .06]], .036, 0, .007); m.box(BLACK, -.018, .034, .08, .003, .022, .08); m.box(BLACK, 0, -.0165, .1, .022, .003, .08); guard(m, .02, -.016, .085, .034);
    m.turn(BLUE, 0, .04, [[.17, .0155], [.22, .0142], [.765, .0128], [.77, .009]]); m.bore(0, .04, .771, .0092); m.turn(DARK, 0, .008, [[.17, .0135], [.6, .0135], [.61, .0155], [.64, .0155], [.646, .006]]);
    m.turn(WOOD2, 0, .008, [[.26, .014], [.264, .022], [.28, .0245], [.42, .0245], [.436, .022], [.44, .014]], 1); for (let i = 0; i < 7; i++) m.rod(0x3a2213, 0, .008, .285 + i * .02, .291 + i * .02, .025, .025, 1);
    for (const s of [-1, 1]) m.box(STEEL, s * .0155, .01, .21, .003, .008, .13); m.plate(BLUE, [[.59, -.004], [.59, .052], [.61, .052], [.61, -.004]], .03, 0, .008); m.ball(0xb8923a, 0, .0565, .755, .0035); m.pin(STEEL, 0, .0, .02, .04, .0045);
  }
}); Object.assign(BUILD, { smg: BUILD.mp40, bolt: BUILD.kar, lmg: BUILD.mg42 });
const cache = {}; let mat;
export function weaponMesh(t) {
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .85 }); mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;varying float vK;varying vec3 vB,vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=kind;vB=position;vBN=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;varying vec3 vB,vBN;float gW=0.,gRf=.4,gMt=.8,gH=0.;\n' + NOISE)
        .replace('#include <color_fragment>', `#include <color_fragment>
{float wood=step(.5,vK)*step(vK,1.5),hide=step(1.5,vK),nr=1.-smoothstep(5.,10.,length(vViewPosition));float sm1=rn(vB*38.),scr=rn(vB*vec3(700.,700.,60.)),bl=rn(vB*90.+7.);
if(wood>.5){float warp=rn(vB*vec3(30.,30.,7.))*3.;float ring=.5+.5*sin((vB.y*210.+vB.x*90.)+warp*4.2+vB.z*9.);float fine=rn(vB*vec3(900.,900.,34.));diffuseColor.rgb*=mix(.52,1.18,ring*.45+fine*.55);diffuseColor.rgb*=.78+.4*sm1;float dent=smoothstep(.74,.9,rn(vB*75.+4.));diffuseColor.rgb*=1.-.45*dent;gRf=.44+.22*sm1+.12*fine;gMt=0.;gH=nr*(fine*.00018-dent*.0006);}
else if(hide>.5){diffuseColor.rgb*=.7+.5*sm1;gRf=.5+.25*bl;gMt=0.;gH=nr*bl*.0003;}
else{float edge=clamp(length(fwidth(vBN))*.35,0.,1.)*nr;float wear=clamp(edge*smoothstep(.3,.7,bl)+smoothstep(.83,.97,scr)*.28*nr+smoothstep(.72,.9,sm1)*.18,0.,1.);float oil=rn(vB*vec3(22.,22.,11.)+3.);diffuseColor.rgb*=.8+.4*oil;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.33,.34),wear*.8);float rust=smoothstep(.8,.95,rn(vB*55.+11.))*.35;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.075,.035),rust);gRf=clamp(.3+.22*oil-.1*wear+rust*.5,.16,.9);gMt=.82-rust*.6;gH=nr*scr*.00006;}}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRf;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMt;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(length(vViewPosition)<10.)normal=rbump(normal,-vViewPosition,gH);');
    }; mat.customProgramCacheKey = () => 'gunmetal';
  }
  if (!cache[t]) { const m = maker(); BUILD[t](m); cache[t] = m.done(); }
  const o = new THREE.Mesh(cache[t], mat); o.castShadow = true; return o;
}
const split = {};
/** { body, mag }: the gun without its magazine, and the magazine in place (null for guns without one) */
export function gunParts(t) {
  const whole = weaponMesh(t), mags = cache[t].userData.mags;
  if (!mags.length) return { body: whole, mag: null };
  if (!split[t]) {
    const inMag = i => mags.some(([a, b]) => i >= a && i < b);
    const part = want => { const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(cache[t].attributes)) { const out = []; for (let i = 0; i < a.count; i++) if (inMag(i) === want) for (let k = 0; k < a.itemSize; k++) out.push(a.array[i * a.itemSize + k]); g.setAttribute(name, new THREE.Float32BufferAttribute(out, a.itemSize)); } g.computeBoundingSphere(); return g; };
    split[t] = { body: part(false), mag: part(true) };
  }
  const mk = g => { const o = new THREE.Mesh(g, mat); o.castShadow = true; return o; }, mag = mk(split[t].mag); mag.name = 'magazine';
  return { body: mk(split[t].body), mag };
}
