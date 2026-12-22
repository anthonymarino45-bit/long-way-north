// places.js — towns, villages, cities and camps that look different in every game. Built into createWorld's kit, so they get the
// standard look (textures, weathering, shadows) and colliders, and cost one draw call per material.
//   import { createPlaces, SETTINGS } from './lib/skills/places.js';
//   const world = createWorld(look); world.ground(...);
//   const places = createPlaces(world, { seed: 1234, setting: 'desert' });   // seed: a NEW number for every game (never 1 or 7)
//   places.town({ x: 0, z: 0, radius: 40, count: 14, layout: 'village' });   // a whole settlement in the setting's styles
//      layouts: village street grid ring scattered;  middle: false = no well/fountain in the middle;  keep: [{ x, z, r }] places left free (spawn, NPCs)
//   places.building('timber', x, z, { w: 8, d: 6, floors: 2, ry: 0 });      // one building; anything left out is chosen at random
//   ...props: places.well(x, z) places.fountain(x, z) places.statue(x, z) places.stall(x, z, ry) places.fence(x0, z0, x1, z1)
//            places.lampPost(x, z) places.palm(x, z) places.pine(x, z) places.cactus(x, z) places.bush(x, z) places.deadTree(x, z)
//            places.rocks(x, z, r, n) places.tent(x, z, ry) places.campfire(x, z) places.signpost(x, z, ry) places.cart(x, z, ry)
//            places.walls({ x, z, w, d, towers: true, gate: 'south' })   a fortress wall with towers round a rectangle
//            places.path(points, { width, kind, color })   a winding dirt/stone path through [[x, z], ...]
//   places.horizon()   the far horizon to match (dunes, mesas, pines, palms, skyline), then world.build({ grass: ..., backdrop: false }) ONCE.
// STYLES (building looks): timber stone nordic adobe mediterranean pagoda western modern brick industrial scifi hut tent tower ruin
// SETTINGS: a ready mix of styles, ground, road, trees, props and a time of day for a kind of place (see the list below). Every value
// is a starting point: change colours, mix two settings, add a landmark. Two games should never get the same seed and setting.
// Everything is built on flat ground y = 0, or on a landscape with { groundAt: land.heightAt } (land.heightAt itself, not a wrapper: buildings and towns then level their own ground).
import * as THREE from 'three';
import * as props from '../ember3d/real/props.js';

const PI = Math.PI;
const cache = {};
const nonIdx = g => (g.index ? g.toNonIndexed() : g);
const GEO = {
  pyr: () => nonIdx(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(PI / 4).translate(0, .5, 0)),          // square pyramid 1 x 1 x 1, base at 0
  hemi: () => nonIdx(new THREE.SphereGeometry(1, 24, 10, 0, PI * 2, 0, PI / 2)),
  quad: () => nonIdx(new THREE.PlaneGeometry(1, 1)),
  ring: () => nonIdx(new THREE.TorusGeometry(1, .06, 6, 32).rotateX(PI / 2)),
  arch: () => nonIdx(new THREE.CylinderGeometry(.5, .5, 1, 16, 1, false, -PI / 2, PI).rotateX(PI / 2)),           // half disc, flat side down
};
const geo = k => cache[k] ||= GEO[k]();

export const SETTINGS = {
  medieval:      { styles: ['timber', 'timber', 'stone', 'tower'], ground: ['lawn', 0xc9c8a8], road: ['cobble', 0xb5aa98], trees: ['tree', 'bush'], props: ['well', 'stall', 'cart', 'fence'], time: ['golden', 'overcast', 'day'], layout: 'village' , horizon: 'trees' },
  highlands:     { styles: ['stone', 'nordic', 'stone'], ground: ['lawn', 0xa9b08a], road: ['dirt', 0x9c8c74], trees: ['pine', 'rocks'], props: ['fence', 'cart', 'campfire'], time: ['overcast', 'golden'], layout: 'scattered' , horizon: 'pines' },
  nordic:        { styles: ['nordic', 'nordic', 'tower'], ground: ['dirt', 0xb8b4a8], road: ['dirt', 0x8e8270], trees: ['pine', 'pine', 'rocks'], props: ['campfire', 'fence', 'cart'], time: ['overcast', 'day'], layout: 'ring' , horizon: 'pines' },
  desert:        { styles: ['adobe', 'adobe', 'tent'], ground: ['dirt', 0xd9b98a], road: ['dirt', 0xcaa77a], trees: ['palm', 'cactus', 'rocks'], props: ['stall', 'well', 'tent'], time: ['day', 'golden', 'sunset'], layout: 'grid' , horizon: 'dunes' },
  mediterranean: { styles: ['mediterranean', 'mediterranean', 'stone'], ground: ['dirt', 0xcdbb98], road: ['cobble', 0xd0c4ae], trees: ['palm', 'bush', 'tree'], props: ['fountain', 'stall', 'lampPost'], time: ['day', 'golden'], layout: 'street' , horizon: 'trees' },
  eastern:       { styles: ['pagoda', 'pagoda', 'timber'], ground: ['lawn', 0xb8bf98], road: ['cobble', 0xa8a294], trees: ['tree', 'bush', 'pine'], props: ['lampPost', 'stall', 'statue'], time: ['golden', 'day', 'overcast'], layout: 'street' , horizon: 'trees' },
  western:       { styles: ['western', 'western', 'western', 'hut'], ground: ['dirt', 0xcdb48c], road: ['dirt', 0xbfa27a], trees: ['cactus', 'deadTree', 'rocks'], props: ['cart', 'fence', 'signpost', 'well'], time: ['day', 'sunset', 'golden'], layout: 'street' , horizon: 'mesas' },
  modern:        { styles: ['modern', 'modern', 'brick'], ground: ['ground', 0x8f8c86], road: ['ground', 0x55565a], trees: ['tree', 'bush'], props: ['lampPost', 'bench', 'statue'], time: ['day', 'overcast', 'night'], layout: 'grid' , horizon: 'skyline' },
  oldcity:       { styles: ['brick', 'brick', 'stone', 'modern'], ground: ['cobble', 0x9e968a], road: ['cobble', 0x8a8378], trees: ['tree'], props: ['lampPost', 'bench', 'fountain'], time: ['overcast', 'golden', 'night'], layout: 'grid' , horizon: 'skyline' },
  industrial:    { styles: ['industrial', 'industrial', 'brick'], ground: ['ground', 0x85807a], road: ['ground', 0x5a5856], trees: ['deadTree', 'rocks'], props: ['barrel', 'crate', 'fence'], time: ['overcast', 'sunset'], layout: 'grid' , horizon: 'skyline' },
  scifi:         { styles: ['scifi', 'scifi', 'modern'], ground: ['dirt', 0xb89a86], road: ['ground', 0x7c7a80], trees: ['rocks', 'rocks'], props: ['lampPost', 'crate', 'barrel'], time: ['sunset', 'day', 'night'], layout: 'ring' , horizon: 'mesas' },
  tropical:      { styles: ['hut', 'hut', 'hut', 'tent'], ground: ['dirt', 0xe0cfa4], road: ['dirt', 0xcdb98e], trees: ['palm', 'palm', 'bush'], props: ['campfire', 'fence', 'cart'], time: ['day', 'golden'], layout: 'scattered' , horizon: 'palms' },
  ruins:         { styles: ['ruin', 'ruin', 'tower'], ground: ['dirt', 0xa8a088], road: ['cobble', 0x9a9284], trees: ['deadTree', 'bush', 'rocks'], props: ['statue', 'rocks'], time: ['overcast', 'sunset', 'golden'], layout: 'scattered' , horizon: 'trees' },
  camp:          { styles: ['tent', 'tent', 'hut'], ground: ['lawn', 0xbcbf98], road: ['dirt', 0x9c8c74], trees: ['pine', 'tree', 'rocks'], props: ['campfire', 'cart', 'fence'], time: ['golden', 'night', 'overcast'], layout: 'ring' , horizon: 'pines' },
};

export function createPlaces(world, { seed = (Math.random() * 1e9) | 0, setting = null, groundAt = null } = {}) {
  const k = world.kit;
  let s = seed | 0;
  const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rr = (a, b) => a + R() * (b - a), ri = (a, b) => Math.floor(rr(a, b + 1)), rp = a => a[Math.floor(R() * a.length)];
  const col = new THREE.Color();
  /** a colour near hex: a little lighter, darker or warmer, so no two walls match */
  const jit = (hex, a = .06) => col.set(hex).offsetHSL(rr(-a, a) * .25, rr(-a, a), rr(-a, a)).getHex();
  /** level ground for a building (or a whole town): the landscape is flattened there; ground that cannot be: its highest point under the building */
  const site = (name, x, z, w, d, ry = 0, y = null) => { if (groundAt?.level) y = groundAt.level(x, z, w + 1.5, d + 1.5, ry, { y }); else { y = groundAt ? -1e9 : 0; if (groundAt) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) y = Math.max(y, groundAt(x + a * w / 8, z + b * d / 8)); }
    (world.group.userData.sites ||= []).push({ name, x, z, w, d, ry, y }); return y; };
  const y0 = (x, z, w = 2, d = 2) => groundAt ? Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => groundAt(x + a * w / 2, z + b * d / 2))) : 0;
  const withProps = fn => { const old = props.useKit(k); try { return fn(); } finally { props.useKit(old); } };
  const S = SETTINGS[setting] || null;

  // ---------- shared parts (all in the building's own frame: front faces +z, ground at y 0) ----------
  const faces = (w, d, fn) => [[0, w, d / 2], [PI / 2, d, w / 2], [PI, w, d / 2], [-PI / 2, d, w / 2]].forEach(([th, width, half], i) => k.at(0, 0, 0, th, () => fn(width, half, i)));
  function glass(x, y, z, w, h, lit = false) { if (lit) k.box('lit', 0xd08a40, x, y, z, w, h, .05); else k.geo('window', new THREE.Color().setRGB(R(), .5, .5), geo('quad'), x, y, z, w, h, 1, 0, 0, 0, true); }
  /** a window on a wall face at local z = half: frame, glass, and the style's extras */
  function win(x, y, half, w, h, { frame = 0xd8d0c0, fmat = 'plain', sill = true, shutters = null, arch = false, bars = 0, lintel = null, lit = R() < .12 } = {}) {
    glass(x, y, half + .045, w, h, lit);
    for (const sx of [-1, 1]) k.box(fmat, frame, x + sx * (w / 2 + .04), y, half + .05, .09, h + .1, .08);
    k.box(fmat, frame, x, y + h / 2 + .04, half + .05, w + .16, .09, .08); k.box(fmat, frame, x, y - h / 2 - .04, half + .05, w + .16, .09, .08);
    for (let i = 1; i < bars + 1; i++) k.box(fmat, frame, x, y - h / 2 + h * i / (bars + 1), half + .06, w, .035, .03);
    if (bars) k.box(fmat, frame, x, y, half + .06, .035, h, .03);
    if (sill) k.box('stone', jit(0xcfc6b2), x, y - h / 2 - .1, half + .1, w + .3, .08, .22);
    if (lintel) k.box(lintel[0], lintel[1], x, y + h / 2 + .16, half + .06, w + .34, .22, .14);
    if (arch) k.geo(fmat, frame, geo('arch'), x, y + h / 2 + .04, half + .05, w + .16, w * .55, .08);
    if (shutters !== null) for (const sx of [-1, 1]) { const a = sx * rr(.05, 1.2); k.box('wood', shutters, x + sx * (w / 2 + w / 4 * Math.cos(a)), y, half + .06 + w / 4 * Math.sin(Math.abs(a)), w / 2, h, .04, a); }
  }
  function door(x, half, { w = 1.1, h = 2.2, color = 0x5c4330, frame = 0x3a2c20, arch = false, steps = 0, mat = 'wood' } = {}) {
    k.box(mat, color, x, h / 2, half + .03, w, h, .08);
    for (let i = 0; i < 3; i++) k.box(mat, jit(color, .1), x, .35 + i * (h - .5) / 3 + (h - .5) / 6, half + .075, w * .8, (h - .7) / 3, .02);
    for (const sx of [-1, 1]) k.box('wood', frame, x + sx * (w / 2 + .06), h / 2, half + .06, .12, h + .1, .12);
    k.box('wood', frame, x, h + .06, half + .06, w + .24, .14, .14);
    if (arch) k.geo(mat, color, geo('arch'), x, h, half + .03, w, w * .6, .08);
    k.box('metal', 0x2a2622, x + w * .32, h * .48, half + .1, .05, .14, .05);
    for (let i = 0; i < steps; i++) k.box('stone', jit(0xa89e8c), x, .08 + i * .16, half + .25 + (steps - i) * .28, w + .6, .16, .3 + (steps - i) * .02);
  }
  /** windows along a face, every floor, leaving room for a door in the middle of the ground floor on the front */
  function windowRows(width, half, floors, fh, base, opt, faceIndex, doorGap = 1.6, every = rr(2, 2.8)) {
    const n = Math.max(1, Math.floor((width - .8) / every));
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const x = -width / 2 + width * (i + .5) / n;
      if (f === 0 && faceIndex === 0 && Math.abs(x) < doorGap) continue;
      if (R() < (opt.skip || .08)) continue;
      win(x, base + f * fh + fh * .55, half, opt.w || rr(.7, 1), opt.h || rr(1, 1.35), opt);
    }
  }
  function gableRoof(w, d, H, rh, mat, color, oh = .4, ridge = null) {
    k.gable(mat, color, 0, H, 0, w + oh * 2, rh, d + oh * 2);
    k.gable('plaster', 0x000000, 0, H - .001, 0, .01, .01, .01);   // keeps the kit's gable geometry cached
    if (ridge) k.box(mat, ridge, 0, H + rh + .02, 0, w + oh * 2 + .05, .14, .22);
    k.solid(0, 0, w, d, H, H + rh * .6);
  }
  const hipRoof = (w, d, H, rh, mat, color, oh = .4) => k.geo(mat, color, geo('pyr'), 0, H, 0, w + oh * 2, rh, d + oh * 2);
  const flatRoof = (w, d, H, mat, color, parapet = .5) => { k.box(mat, color, 0, H + .1, 0, w + .1, .2, d + .1); if (parapet) faces(w, d, (width, half) => k.box(mat, color, 0, H + .2 + parapet / 2, half - .1, width + .1, parapet, .2)); };
  function chimney(x, z, top, color = 0x8a5a48) { k.box('stone', color, x, top - .6, z, .7, 2.4, .6); k.box('stone', jit(0x6e6058), x, top + .65, z, .82, .16, .72); for (const sx of [-.15, .15]) k.cyl('plain', 0x8a4a2c, x + sx, top + .85, z, .09, .1, .3, 8); }
  const body = (mat, color, w, d, H) => { k.box(mat, color, 0, H / 2, 0, w, H, d); k.solid(0, 0, w, d, 0, H); };
  const foundation = (w, d, color = 0x8d8371, h = .5) => k.box('stone', color, 0, h / 2 - (groundAt ? 1.5 : 0) / 2, 0, w + .14, h + (groundAt ? 1.5 : 0), d + .14);

  // ---------- the styles: each picks its own roof, colours, windows and extras every time ----------
  const STYLE = {
    timber(w, d, floors) {   // half-timbered: plaster between dark beams, an upper floor jutting out, a steep roof
      const fh = 2.9, H = floors * fh, plaster = jit(rp([0xe8dfc8, 0xe2d4b0, 0xd9c9a6, 0xf0e8d8, 0xd8c0a0])), beam = jit(rp([0x3e2c20, 0x4a3426, 0x2e2420, 0x5a4030]));
      foundation(w, d); body('plaster', plaster, w, d, H);
      faces(w, d, (width, half, fi) => {
        for (let f = 0; f <= floors; f++) k.box('wood', beam, 0, Math.min(H - .1, f * fh + .1), half + .04, width + .1, .2, .1);
        const n = Math.max(2, Math.round(width / 1.6));
        for (let i = 0; i <= n; i++) for (let f = 0; f < floors; f++) {
          const x = -width / 2 + width * i / n; k.box('wood', beam, x, f * fh + fh / 2, half + .04, .18, fh, .1);
          if (i < n && R() < .35) { const a = Math.atan2(fh, width / n) * (R() < .5 ? 1 : -1); k.box('wood', beam, x + width / n / 2, f * fh + fh / 2, half + .035, Math.hypot(fh, width / n) - .2, .14, .08, 0, 0, a); }
        }
        windowRows(width, half + .02, floors, fh, 0, { frame: beam, fmat: 'wood', sill: false, bars: 1, w: rr(.6, .9), h: rr(.8, 1.1), shutters: R() < .5 ? jit(rp([0x4a6a5a, 0x7a3a2a, 0x3a4a6a])) : null }, fi);
        if (fi === 0) door(rr(-.3, .3), half + .02, { color: jit(0x5a3e28), frame: beam, arch: R() < .3 });
      });
      const roof = jit(rp([0x7a4a38, 0x5a5048, 0x8a5a3a, 0x6a6a68])), thatch = R() < .2;
      gableRoof(w, d, H, d * rr(.55, .8), thatch ? 'burlap' : 'roof', thatch ? jit(0xb8a070) : roof, thatch ? .6 : .45, thatch ? null : jit(0x5a3a2c));
      if (!thatch || R() < .5) chimney(rr(-w * .3, w * .3), rr(-.2, .2), H + d * .45);
    },
    stone(w, d, floors) {   // fieldstone cottage or hall: thick walls, small deep windows, slate or tile roof
      const fh = 3, H = floors * fh, stone = jit(rp([0xa8a090, 0x9a9488, 0xb8a88e, 0x8e8a82, 0xc2b49a]));
      body('stone', stone, w, d, H);
      faces(w, d, (width, half, fi) => {
        for (const sx of [-1, 1]) for (let y = .3; y < H; y += .55) k.box('stone', jit(stone, .1), sx * (width / 2 - .2), y, half + .02, .45, .5, .12);
        windowRows(width, half, floors, fh, 0, { frame: jit(0x4a3a2a), fmat: 'wood', w: rr(.55, .8), h: rr(.8, 1.1), lintel: ['stone', jit(stone, .1)], bars: 1, arch: R() < .3 }, fi);
        if (fi === 0) door(0, half, { color: jit(rp([0x4a3828, 0x3a4a3a, 0x6a3a28])), arch: R() < .5, steps: ri(0, 2) });
      });
      const slate = R() < .6, rh = d * rr(.45, .7);
      R() < .25 && w < 9 ? hipRoof(w, d, H, rh, 'roof', jit(slate ? 0x56585e : 0x8a5040)) : gableRoof(w, d, H, rh, 'roof', jit(slate ? 0x56585e : 0x8a5040), .35, jit(0x4a4a4e));
      chimney(R() < .5 ? -w / 2 + .5 : w / 2 - .5, 0, H + rh * .7, jit(stone));
    },
    nordic(w, d) {   // log house: stacked logs with crossed ends, a turf or plank roof, carved gable ends
      const H = rr(2.6, 3.4), log = jit(rp([0x7a5a3a, 0x6a4a30, 0x8a6a48, 0x5a4434])), r = .16;
      faces(w, d, (width, half, fi) => {
        for (let y = r; y < H; y += r * 1.9) k.cyl('bark', jit(log, .05), 0, y, half - r, r, r, width + .6 + (fi % 2 ? 0 : .3), 8, 0, PI / 2);
        windowRows(width, half - .1, 1, H, 0, { frame: jit(0xe8e0d0), fmat: 'plain', w: rr(.6, .8), h: rr(.6, .9), shutters: R() < .6 ? jit(rp([0x8a2a22, 0x2a4a6a, 0x3a5a3a])) : null, sill: false }, fi, 1, rr(2.2, 3));
        if (fi === 0) door(0, half - .05, { color: jit(log, .1), frame: jit(log, .15), h: 2 });
      });
      k.solid(0, 0, w, d, 0, H);
      const turf = R() < .55;
      gableRoof(w, d, H, d * rr(.4, .6), turf ? 'lawn' : 'wood', turf ? jit(0x6a7a40) : jit(0x4a3a2c), .7);
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) k.box('wood', jit(log), sx * .35, H + d * .5, sz * (d / 2 + .7), 1.2, .14, .1, 0, 0, sx * .8);   // crossed boards at the gable tops
      if (R() < .7) chimney(rr(-w * .2, w * .2), 0, H + d * .35, jit(0x7a7a74));
    },
    adobe(w, d, floors) {   // mud brick: soft edges, flat roof with a parapet, beams poking out, an arched door, steps up to a roof room
      const fh = 2.8, H = floors * fh, mud = jit(rp([0xd2a878, 0xc89a6a, 0xdcb890, 0xb98a5c, 0xe0c8a0]));
      body('plaster', mud, w, d, H);
      faces(w, d, (width, half, fi) => {
        windowRows(width, half, floors, fh, 0, { frame: jit(0x5a4028), fmat: 'wood', w: rr(.5, .8), h: rr(.6, .9), sill: false, bars: ri(0, 2), arch: R() < .4, lit: R() < .2 }, fi);
        if (fi === 0) door(rr(-.5, .5), half, { color: jit(rp([0x4a6a8a, 0x5a3a28, 0x2a6a6a])), arch: true, h: 2 });
        if (fi % 2 === 0) for (let i = 0; i < Math.floor(width / .9); i++) k.cyl('wood', jit(0x5a4028, .1), -width / 2 + .45 + i * .9, H - .35, half + .25, .09, .1, .6, 7, PI / 2);
      });
      flatRoof(w, d, H, 'plaster', jit(mud, .04), rr(.3, .7));
      if (R() < .6) { const rw = w * rr(.35, .55), rd = d * rr(.35, .55), rx = rr(-1, 1) * (w - rw) / 2, rz = -(d - rd) / 2 + .1;
        k.at(rx, H, rz, 0, () => { body('plaster', jit(mud, .05), rw, rd, 2.4); flatRoof(rw, rd, 2.4, 'plaster', mud, .3); door(0, rd / 2, { color: jit(0x5a3a28), h: 1.9, arch: true }); }); }
      if (R() < .5) { const a = jit(rp([0xb84a3a, 0x3a6a8a, 0xd8b060, 0x6a8a4a])), ax = rr(-w * .2, w * .2); for (const sx of [-1, 1]) k.cyl('wood', 0x5a4028, ax + sx * 1.3, 1.2, d / 2 + 1.6, .05, .05, 2.4, 6); k.box('canvas', a, ax, 2.45, d / 2 + .8, 3, .05, 1.7, 0, -.25); }
    },
    mediterranean(w, d, floors) {   // white or pastel plaster, low terracotta roof, coloured shutters, balconies with flowers
      const fh = 3, H = floors * fh, wall = jit(rp([0xf4f0e8, 0xf0e4cc, 0xe8d0b0, 0xf2dcc8, 0xd8e4e8, 0xf0d8a8])), sh = jit(rp([0x2a5a8a, 0x3a7a5a, 0x2a6a7a, 0x8a3a2a, 0x5a7a9a]));
      foundation(w, d, jit(0xc8bca8), .4); body('plaster', wall, w, d, H);
      faces(w, d, (width, half, fi) => {
        windowRows(width, half, floors, fh, 0, { frame: 0xf4f0e8, w: rr(.8, 1), h: rr(1.3, 1.6), shutters: sh, sill: true }, fi);
        if (fi === 0) {
          door(0, half, { color: sh, frame: 0xe8e4dc, arch: R() < .5, steps: ri(1, 2) });
          for (let f = 1; f < floors; f++) if (R() < .7) { const bw = rr(1.6, Math.min(4, width - 1)), y = f * fh + .1, bx = rr(-1, 1) * (width - bw) / 2;
            k.box('stone', jit(0xd8d0c0), bx, y, half + .45, bw, .14, .9);
            for (let i = 0; i <= Math.round(bw / .14); i++) k.box('metal', 0x1e2020, bx - bw / 2 + i * bw / Math.round(bw / .14), y + .5, half + .88, .025, .9, .025);
            k.box('metal', 0x1e2020, bx, y + .95, half + .88, bw, .04, .04);
            for (let i = 0; i < 3; i++) props.leafQuad(bx + rr(-bw / 2, bw / 2), y + rr(.2, .7), half + .85, rr(.35, .55), jit(rp([0x6a8a3a, 0xb04a6a, 0xd06a8a])));
          }
        }
      });
      R() < .7 ? hipRoof(w, d, H, rr(1, 1.8), 'roof', jit(rp([0xb4603c, 0xc06a40, 0xa85a3a])), .5) : flatRoof(w, d, H, 'plaster', wall, .6);
    },
    pagoda(w, d, floors) {   // eastern hall: stone plinth, red pillars, lattice walls, one to three tiers of wide curved-eave roofs
      const fh = 3.2, pl = .8, red = jit(rp([0x8a2a22, 0x9a3428, 0x6a2a24])), wall = jit(rp([0xe8dcc0, 0xd8c8a8, 0x8a6a48])), roof = jit(rp([0x3a3e44, 0x2a4a3a, 0x4a3a34, 0x5a6a6a]));
      k.box('stone', jit(0x9a9488), 0, pl / 2, 0, w + 2, pl, d + 2); k.solid(0, 0, w + 2, d + 2, 0, pl);
      for (let i = 0; i < 3; i++) k.box('stone', jit(0x9a9488), 0, i * pl / 3 + pl / 6, d / 2 + 1.2 + (2 - i) * .35, 2.4, pl / 3, .35);
      let y = pl, ww = w, dd = d;
      const tiers = Math.max(1, Math.min(3, floors));
      for (let t = 0; t < tiers; t++) {
        k.at(0, y, 0, 0, () => {
          body('wood', wall, ww, dd, fh);
          faces(ww, dd, (width, half, fi) => {
            const n = Math.max(2, Math.round(width / 2));
            for (let i = 0; i <= n; i++) k.cyl('paint', red, -width / 2 + width * i / n, fh / 2, half + .25, .16, .18, fh, 12);
            for (let i = 0; i < n; i++) { const x = -width / 2 + width * (i + .5) / n; for (let j = 1; j < 6; j++) k.box('wood', jit(0x5a3a28), x, .4 + j * (fh - .8) / 6, half + .03, width / n - .4, .04, .03); for (let j = -2; j <= 2; j++) k.box('wood', jit(0x5a3a28), x + j * (width / n - .4) / 5, fh / 2, half + .03, .04, fh - .8, .03); }
          });
          const ow = ww + 3.2, od = dd + 3.2;
          k.geo('roof', roof, geo('pyr'), 0, fh, 0, ow, t === tiers - 1 ? rr(2, 3) : 1.4, od);
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('roof', roof, sx * ow / 2 * .96, fh + .2, sz * od / 2 * .96, .5, .18, 1.2, sx * sz * PI / 4, 0, 0);
          k.box('roof', jit(roof, .1), 0, fh + .02, 0, ow, .14, od);
        });
        y += fh + 1.2; ww *= .72; dd *= .72;
      }
      k.cyl('metal', 0xb08a3a, 0, y - .4, 0, .06, .12, 1.4, 8);
    },
    western(w, d) {   // frontier wood: plank walls, a tall false front with a sign, a porch with posts and a rail
      const H = rr(3.2, 4), plank = jit(rp([0x8a6a48, 0x9a7a58, 0x7a5a40, 0xa88a68, 0x6a5040])), paint = R() < .4 ? jit(rp([0xc8b090, 0x8a3a2a, 0x6a7a8a, 0xd8c8a0])) : plank;
      body('wood', paint, w, d, H);
      faces(w, d, (width, half, fi) => { for (let y = .15; y < H; y += .3) k.box('wood', jit(paint, .04), 0, y, half + .02, width + .04, .05, .03); windowRows(width, half, 1, H, 0, { frame: 0xe8e0d0, w: rr(.8, 1), h: rr(1.2, 1.4), sill: false, lit: R() < .2 }, fi, 1.4); });
      const fh = H + rr(1.2, 2.4);
      k.box('wood', paint, 0, fh / 2, d / 2 + .08, w, fh, .16); k.box('wood', jit(paint, .1), 0, fh + .1, d / 2 + .08, w + .2, .2, .3);
      k.box('wood', jit(rp([0x2a2420, 0xe8e0d0, 0x6a2a22])), 0, H + .7, d / 2 + .2, w * .7, .8, .06);
      gableRoof(w, d - .3, H, rr(.8, 1.4), 'wood', jit(0x4a3a2c), .2);
      door(0, d / 2 + .08, { color: jit(plank), h: 2.3, w: 1.3 });
      k.box('wood', jit(plank, .1), 0, .25, d / 2 + 1.3, w + .4, .12, 2.4); k.box('wood', jit(plank), 0, H - .1, d / 2 + 1.3, w + .6, .12, 2.6);
      for (const sx of [-1, 1, 0]) if (sx || w > 8) k.box('wood', jit(plank, .1), sx * (w / 2), H / 2, d / 2 + 2.4, .16, H, .16);
      if (R() < .6) for (const sx of [-1, 1]) k.box('wood', jit(plank), sx * w / 4, .9, d / 2 + 3.4, w / 2.4, .08, .08);
    },
    modern(w, d, floors) {   // concrete, render or dark panels; bands of glass; flat roof with plant; sometimes a stepped top
      const fh = 3.4, H = floors * fh, wall = jit(rp([0xd8d6d0, 0xb8b6b0, 0x4a4c50, 0xe8e4dc, 0x8a8c90, 0xc8b8a0])), mat = rp(['plaster', 'stone', 'metal']);
      body(mat, wall, w, d, H);
      const band = R() < .5;
      faces(w, d, (width, half, fi) => {
        for (let f = 0; f < floors; f++) {
          if (band) { glass(0, f * fh + fh * .55, half + .03, width - .6, fh * .55, false); k.box('metal', 0x2a2c30, 0, f * fh + fh * .55 - fh * .28, half + .05, width - .5, .06, .08); }
          else { const n = Math.max(1, Math.floor(width / 1.8)); for (let i = 0; i < n; i++) { const x = -width / 2 + width * (i + .5) / n; if (!(f === 0 && fi === 0 && Math.abs(x) < 1.4)) { glass(x, f * fh + fh * .5, half + .03, 1.3, fh * .7, R() < .1); k.box('metal', 0x2a2c30, x, f * fh + fh * .5, half + .05, .06, fh * .7, .06); } } }
        }
        if (fi === 0) { k.geo('glass', 0x3a4a54, geo('quad'), 0, 1.3, half + .04, 2.4, 2.6); k.box('metal', 0x2a2c30, 0, 2.7, half + .7, 3.2, .12, 1.4); }
      });
      flatRoof(w, d, H, mat, jit(wall, .03), .4);
      for (let i = 0; i < ri(1, 3); i++) k.box('metal', jit(0x8a8c90), rr(-w / 3, w / 3), H + .7, rr(-d / 3, d / 3), rr(1, 2.4), 1, rr(1, 2));
      if (floors > 3 && R() < .5) k.at(0, H, 0, 0, () => STYLE.modern(w * .6, d * .6, ri(1, Math.max(1, floors / 3))));
    },
    brick(w, d, floors) {   // old city block: red or brown brick, cornice, lintels, a shop front with awning, fire escape, water tank
      const fh = 3.1, H = floors * fh + .6, brick = jit(rp([0x8a4a38, 0x7a3a2c, 0x9a5a44, 0x6a4034, 0xa86a50, 0x5a4a44])), trim = jit(rp([0xd8ccb8, 0xc8bca8, 0x4a4a48]));
      body('stone', brick, w, d, H);
      faces(w, d, (width, half, fi) => {
        windowRows(width, half, floors, fh, .6, { frame: 0xe8e4dc, w: .9, h: 1.5, lintel: ['stone', trim], skip: .02 }, fi, fi === 0 ? width : 1.6, rr(1.7, 2.2));
        k.box('stone', trim, 0, H + .1, half + .15, width + .4, .35, .3); k.box('stone', trim, 0, fh + .35, half + .08, width + .1, .18, .16);
        if (fi === 0) {
          glass(0, 1.6, half + .04, width - 1.4, 1.9, R() < .3); door(width / 2 - 1.2, half, { color: jit(0x2a3a2a), w: 1 });
          if (R() < .7) k.box('canvas', jit(rp([0x2a5a3a, 0x8a2a22, 0x2a3a6a, 0xc8a050])), 0, 2.9, half + .7, width - .8, .06, 1.5, 0, -.35);
          k.box('wood', jit(rp([0x1a2a22, 0x3a1a18, 0x1a1e2a])), 0, 3.25, half + .1, width * .6, .45, .06);
        }
        if (fi === 1 && floors > 2 && R() < .6) for (let f = 1; f < floors; f++) { k.box('metal', 0x2a2826, 0, f * fh + .6, half + .6, 3, .06, 1.1); k.box('metal', 0x2a2826, 0, f * fh + 1.5, half + 1.12, 3, .05, .05); k.box('metal', 0x2a2826, (f % 2 ? 1 : -1) * .6, f * fh + 2.1, half + .6, 1.8, .06, .5, 0, 0, (f % 2 ? 1 : -1) * .9); }
      });
      k.box('stone', jit(brick, .05), 0, H + .1, 0, w, .2, d);
      if (R() < .4) { const tx = rr(-w / 4, w / 4), tz = rr(-d / 4, d / 4); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl('wood', 0x3a2c22, tx + a * .7, H + .9, tz + b * .7, .06, .06, 1.6, 6); k.cyl('wood', jit(0x6a5040), tx, H + 2.6, tz, 1.1, 1.1, 1.9, 14); k.cone('wood', 0x4a3a2c, tx, H + 3.85, tz, 1.15, .6, 14); }
    },
    industrial(w, d) {   // shed or works: ribbed metal walls, sawtooth or curved roof, big doors, a chimney stack, pipes and tanks
      const H = rr(5, 8), metal = jit(rp([0x7a8088, 0x6a7a6a, 0x9a8a70, 0x5a6070, 0x8a5a44])), rusty = R() < .4;
      body(rusty ? 'rust' : 'metal', metal, w, d, H);
      faces(w, d, (width, half, fi) => {
        for (let x = -width / 2 + .3; x < width / 2; x += .45) k.box('metal', jit(metal, .04), x, H / 2, half + .03, .08, H, .06);
        if (fi === 0) { k.box('metal', jit(0x4a4c50), 0, 2.5, half + .08, Math.min(5, width - 2), 5, .1); for (let y = .3; y < 5; y += .3) k.box('metal', 0x3a3c40, 0, y, half + .14, Math.min(5, width - 2), .04, .03); }
        for (let i = 0; i < Math.floor(width / 3); i++) glass(-width / 2 + 1.5 + i * 3, H - 1.1, half + .07, 2.2, .9);
      });
      if (R() < .5) for (let i = 0; i < Math.max(1, Math.round(w / 5)); i++) { const x = -w / 2 + w * (i + .5) / Math.max(1, Math.round(w / 5)), sw = w / Math.max(1, Math.round(w / 5)); k.box('metal', jit(metal, .05), x, H + 1, 0, sw, .12, d, 0, 0, .35); glass(x + sw * .45, H + .9, 0, .05, 1.6); }
      else k.geo('metal', jit(metal, .05), geo('hemi'), 0, H, 0, w / 2 + .2, rr(1.2, 2.4), d / 2 + .2);
      const cx = R() < .5 ? -w / 2 - 1.5 : w / 2 + 1.5, ch = H + rr(6, 14);
      k.cyl('stone', jit(0x8a4a38), cx, ch / 2, rr(-d / 3, d / 3), .7, 1, ch, 14);
      for (let i = 0; i < ri(1, 3); i++) { const tx = rr(-w / 2, w / 2), tz = -d / 2 - 2.5; k.cyl('metal', jit(0xb8b8b0), tx, 2, tz, 1.4, 1.4, 4, 18); k.geo('metal', jit(0xa8a8a0), geo('hemi'), tx, 4, tz, 1.4, .7, 1.4); k.solid(tx, tz, 2.8, 2.8, 0, 4.7); }
      for (let i = 0; i < 3; i++) k.cyl('metal', jit(0x5a5a58), 0, H - .8 - i * .5, -d / 2 - .4, .15, .15, w, 8, 0, PI / 2);
    },
    scifi(w, d) {   // colony module: a dome or capsule on a ring base, window band, airlock, antenna, solar panels, tubes
      const shell = jit(rp([0xe8e8ec, 0xd0d4d8, 0xc8c0b0, 0x9aa0a8])), trim = jit(rp([0x3a4a5a, 0x5a3a2a, 0x2a2c30, 0xc86a2a])), r = Math.min(w, d) / 2;
      k.cyl('metal', trim, 0, .4, 0, r + .3, r + .5, .8, 32); k.solid(0, 0, r * 1.7, r * 1.7, 0, r);
      if (R() < .6) { k.geo('paint', shell, geo('hemi'), 0, .8, 0, r, r * rr(.7, 1), r); k.geo('glass', 0x2a3440, geo('ring'), 0, .8 + r * .35, 0, r * .96, 4, r * .96); }
      else { k.cyl('paint', shell, 0, .8 + r * .5, 0, r, r, r, 28); k.geo('paint', shell, geo('hemi'), 0, .8 + r, 0, r, r * .35, r); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; k.at(0, 0, 0, a, () => glass(0, .8 + r * .55, r + .01, r * .45, .7)); } }
      k.box('metal', jit(0x5a5e64), 0, 1.4, r + .7, 1.6, 2.2, 1.6); k.box('glass', 0x1a2028, 0, 1.4, r + 1.51, 1, 1.8, .03); k.box('lit', 0xd08a40, 0, 2.6, r + 1.51, 1.2, .08, .04);
      k.cyl('metal', 0x8a8c90, r * .5, .8 + r + 1.6, 0, .04, .06, 3.2, 6); k.sph('chrome', 0xc0c0c0, r * .5, .8 + r + 3.2, 0, .12);
      if (R() < .6) for (const sx of [-1, 1]) { k.cyl('metal', 0x5a5e64, sx * (r + 2), 1.1, 0, .08, .08, 2.2, 6); k.box('glass', 0x1a2436, sx * (r + 2), 2.2, 0, 2.4, .05, 1.6, 0, 0, sx * .4); }
    },
    hut(w, d) {   // round or square hut: mud or woven walls, a deep thatch roof; on stilts near water now and then
      const round = R() < .6, stilts = R() < .3 ? rr(1, 1.8) : 0, H = rr(2.2, 2.8), wall = jit(rp([0xb89a70, 0xa88a60, 0xc8a878, 0x8a6a48])), thatch = jit(rp([0xb8a070, 0xa89060, 0xc8b080, 0x8a7a50]));
      const r = Math.min(w, d) / 2;
      if (stilts) { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) k.cyl('bark', 0x6a5038, a * r * .8, stilts / 2, b * r * .8, .1, .12, stilts, 7); k.box('wood', 0x7a5a40, 0, stilts, 0, r * 2.2, .14, r * 2.2); for (let i = 0; i < 5; i++) k.box('wood', 0x6a5038, r * .6, i * stilts / 5 + .1, r * 1.1 + i * .25, .8, .06, .22); }
      k.at(0, stilts, 0, 0, () => {
        if (round) { k.cyl('plaster', wall, 0, H / 2, 0, r, r * 1.04, H, 18); k.cone('burlap', thatch, 0, H + r * .45, 0, r + .9, r * rr(1, 1.5), 18); }
        else { body('plaster', wall, r * 2, r * 2, H); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('bark', 0x5a4430, sx * r, H / 2, sz * r, .08, .09, H, 6); hipRoof(r * 2, r * 2, H, r * rr(.9, 1.3), 'burlap', thatch, .8); }
        k.box('wood', 0x2a2018, 0, 1, r + .02, .9, 1.9, .1);
        if (R() < .5) k.box('burlap', jit(rp([0x8a3a2a, 0x3a5a6a, 0xc8a050])), 0, 1.1, r + .08, .8, 1.7, .02);
      });
      k.solid(0, 0, r * 2, r * 2, 0, H + stilts);
    },
    tent(w, d) {   // cloth tent: a ridge tent, a round yurt or a big market canopy
      const cloth = jit(rp([0xd8ccb0, 0xb8a888, 0x8a6a4a, 0x8a3a2a, 0x5a6a5a, 0xe8e0d0, 0x3a4a6a]));
      const kind = rp(['ridge', 'yurt', 'canopy']);
      if (kind === 'ridge') { const h = rr(1.8, 2.6); k.gable('canvas', cloth, 0, 0, 0, d, h, w); k.cyl('wood', 0x5a4030, 0, h / 2, w / 2 + .05, .04, .04, h + .2, 6); k.solid(0, 0, d, w, 0, h); }
      else if (kind === 'yurt') { const r = Math.min(w, d) / 2; k.cyl('canvas', cloth, 0, 1, 0, r, r, 2, 20); k.cone('canvas', jit(cloth, .1), 0, 2.5, 0, r + .15, 1.2, 20); for (let i = 0; i < 3; i++) k.cyl('wood', 0x5a4030, 0, .4 + i * .65, 0, r + .02, r + .02, .05, 20); k.box('wood', jit(rp([0x8a3a2a, 0x3a5a8a])), 0, .9, r + .03, .9, 1.7, .05); k.solid(0, 0, r * 1.8, r * 1.8, 0, 2.5); }
      else { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl('wood', 0x5a4030, a * w / 2, 1.4, b * d / 2, .06, .06, 2.8, 6); k.geo('canvas', cloth, geo('pyr'), 0, 2.8, 0, w + .4, rr(.8, 1.4), d + .4); withProps(() => { for (let i = 0; i < ri(2, 5); i++) props.crate(rr(-w / 3, w / 3), rr(-d / 3, d / 3), rr(.5, .8), rr(0, 3)); }); }
    },
    tower(w, d, floors) {   // a round or square stone tower with battlements or a cone roof
      const round = R() < .5, H = Math.max(2, floors + 2) * 3, stone = jit(rp([0xa8a090, 0x9a9488, 0xb8a88e, 0x8a8478])), r = Math.min(w, d) / 2;
      if (round) k.cyl('stone', stone, 0, H / 2, 0, r, r * 1.08, H, 24); else body('stone', stone, r * 2, r * 2, H);
      k.solid(0, 0, r * 2, r * 2, 0, H);
      for (let f = 1; f < H / 3; f++) { const a = f * 1.7; k.at(0, 0, 0, a, () => win(0, f * 3, r - .05, .35, .9, { frame: jit(stone, .1), fmat: 'stone', sill: false })); }
      k.at(0, 0, 0, 0, () => door(0, r - .1, { arch: true, color: jit(0x4a3828), w: 1.2, h: 2.4 }));
      if (R() < .5) { if (round) { k.cyl('stone', jit(stone, .05), 0, H + .3, 0, r + .35, r + .2, .6, 24); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; k.box('stone', stone, Math.sin(a) * (r + .25), H + .95, Math.cos(a) * (r + .25), .55, .7, .4, a); } }
        else { k.box('stone', jit(stone, .05), 0, H + .3, 0, r * 2 + .6, .6, r * 2 + .6); faces(r * 2 + .6, r * 2 + .6, (width, half) => { for (let x = -width / 2 + .3; x < width / 2; x += .9) k.box('stone', stone, x, H + .95, half - .2, .5, .7, .4); }); } }
      else round ? k.cone('roof', jit(rp([0x56585e, 0x8a5040, 0x3a5a6a])), 0, H + r * 1.1, 0, r + .5, r * 2.2, 24) : hipRoof(r * 2, r * 2, H, r * 2, 'roof', jit(0x56585e), .4);
    },
    ruin(w, d, floors) {   // what is left of a stone building: broken walls of different heights, no roof, rubble round it
      const stone = jit(rp([0xb8ac94, 0xa8a090, 0xc8bca0, 0x9a8e7a])), H = Math.max(1, floors) * 3;
      faces(w, d, (width, half, fi) => {
        if (R() < .15) return;
        const n = Math.ceil(width / 1.2);
        for (let i = 0; i < n; i++) { const h = H * Math.max(.1, 1 - Math.abs(Math.sin(i * 1.3 + fi + R())) * rr(.2, 1)), x = -width / 2 + (i + .5) * width / n;
          k.box('stone', jit(stone, .05), x, h / 2, half - .3, width / n + .02, h, .6); k.solid(x, half - .3, width / n, .6, 0, h);
          if (h > 2.2 && i % 3 === 1) win(x, h * .55, half, .7, 1.1, { frame: jit(stone, .1), fmat: 'stone', sill: false, arch: true }); }
      });
      withProps(() => props.rubble(0, 0, Math.max(w, d) * .6, ri(10, 22)));
      for (let i = 0; i < ri(2, 5); i++) k.cyl('stone', jit(stone), rr(-w / 2, w / 2), .2, d / 2 + rr(.5, 2), .3, .3, rr(.6, 3), 10, R() < .5 ? PI / 2 : 0);
    },
  };

  // ---------- props ----------
  const P = {
    well(x, z) { const y = y0(x, z); k.at(x, y, z, 0, () => { k.cyl('stone', jit(0x9a9488), 0, .45, 0, .9, .95, .9, 16); k.cyl('dirt', 0x2a2620, 0, .88, 0, .75, .75, .04, 16); for (const s of [-1, 1]) k.box('wood', 0x5a4030, s * .8, 1.4, 0, .12, 1.9, .12); k.gable('roof', jit(0x6a4a38), 0, 2.3, 0, 2.2, .6, 1.4); k.cyl('wood', 0x5a4030, 0, 1.8, 0, .08, .08, 1.6, 8, 0, PI / 2); k.solid(0, 0, 1.9, 1.9, 0, 1); }); },
    fountain(x, z) { const y = y0(x, z, 6, 6); k.at(x, y, z, 0, () => { k.cyl('stone', jit(0xc8bca8), 0, .35, 0, 2.6, 2.7, .7, 28); k.cyl('dirt', 0x3a4a50, 0, .66, 0, 2.35, 2.35, .04, 28); k.cyl('stone', jit(0xc8bca8), 0, 1.3, 0, .25, .35, 1.6, 12); k.cyl('stone', jit(0xc8bca8), 0, 2.1, 0, .9, .4, .3, 18); k.solid(0, 0, 5, 5, 0, .7); }); world.water?.(x, z, 4.4, 4.4, y + .62); },
    statue(x, z) { const y = y0(x, z); const c = jit(rp([0xc8c0b0, 0x5a6a5a, 0x8a7a5a])); k.at(x, y, z, rr(0, 6), () => { k.box('stone', jit(0xa8a090), 0, .9, 0, 1.4, 1.8, 1.4); k.cyl('stone', c, 0, 2.6, 0, .28, .35, 1.6, 10); k.sph('stone', c, 0, 3.6, 0, .26); for (const s of [-1, 1]) k.box('stone', c, s * .4, 2.9, 0, .14, .9, .14, 0, 0, s * rr(.1, .9)); k.solid(0, 0, 1.4, 1.4, 0, 4); }); },
    stall(x, z, ry = 0) { const y = y0(x, z, 3, 2); const cl = jit(rp([0xc8b090, 0x8a3a2a, 0x2a5a8a, 0xd8a040, 0x5a7a4a])); k.at(x, y, z, ry, () => { k.box('wood', 0x6a4a30, 0, .45, 0, 2.6, .9, 1.2); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl('wood', 0x5a4030, a * 1.25, 1.2, b * .55, .05, .05, 2.4, 6); k.box('canvas', cl, 0, 2.45, .1, 2.9, .05, 1.6, 0, -.2); for (let i = 0; i < 6; i++) k.sph('plain', jit(rp([0xc84a2a, 0xd8b040, 0x6a8a3a, 0x8a5a3a])), rr(-1.1, 1.1), .97, rr(-.4, .4), rr(.08, .16)); k.solid(0, 0, 2.6, 1.2, 0, 1); }); },
    fence(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0) - PI / 2, n = Math.ceil(L / 2), c = jit(rp([0x6a5038, 0x8a7a68, 0x5a4a3a])); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; k.cyl('wood', jit(c, .1), x, y0(x, z) + .55, z, .06, .07, 1.1, 6); } k.at((x0 + x1) / 2, y0((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2, a, () => { for (const h of [.4, .85]) k.box('wood', c, 0, h, 0, L, .08, .05); k.solid(0, 0, L, .2, 0, 1); }); },
    lampPost(x, z) { const y = y0(x, z), st = setting === 'scifi' || setting === 'modern' ? 'modern' : 'old'; k.at(x, y, z, 0, () => { if (st === 'modern') { k.cyl('metal', 0x5a5c60, 0, 2.5, 0, .06, .09, 5, 8); k.box('metal', 0x5a5c60, .5, 5, 0, 1.1, .1, .25); k.box('lit', 0xffe0b0, .8, 4.93, 0, .5, .04, .2); } else withProps(() => props.lamp(0, 0)); }); },
    bench(x, z, ry = 0) { withProps(() => props.bench(x, z, ry)); },
    cart(x, z, ry = rr(0, 6)) { withProps(() => props.cart(x, z, ry)); },
    barrel(x, z) { withProps(() => props.barrel(x, z, jit(rp([0x4a5a48, 0x6a3a2a, 0x3a4a5a, 0x5a4a38])))); },
    crate(x, z) { withProps(() => props.crate(x, z, rr(.6, 1), rr(0, 3))); },
    tent(x, z, ry = rr(0, 6)) { k.at(x, y0(x, z), z, ry, () => STYLE.tent(rr(2.5, 4), rr(2.5, 4))); },
    campfire(x, z) { const y = y0(x, z); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; k.rock('stone', jit(0x7a7468), x + Math.cos(a) * .6, y + .1, z + Math.sin(a) * .6, .18, R); } for (let i = 0; i < 4; i++) k.cyl('bark', 0x4a3424, x, y + .15, z, .06, .06, 1, 6, PI / 2, 0, i * PI / 4); },
    signpost(x, z, ry = rr(0, 6)) { k.at(x, y0(x, z), z, ry, () => { k.cyl('wood', 0x5a4030, 0, 1.3, 0, .07, .08, 2.6, 6); for (let i = 0; i < ri(1, 3); i++) k.box('wood', jit(0x8a6a48), .45, 2.2 - i * .4, 0, 1.1, .26, .05, rr(-.4, .4)); }); },
    rocks(x, z, r = 3, n = 6) { for (let i = 0; i < n; i++) { const a = R() * PI * 2, q = R() * r, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, sz = rr(.3, 1.4); k.rock('stone', jit(rp([0x8a8478, 0x9a9080, 0x7a7468, 0xa8987c])), px, y0(px, pz) + sz * .3, pz, sz, R); if (sz > .9) k.solid(px, pz, sz * 1.4, sz * 1.4, 0, sz); } },
    tree(x, z) { withProps(() => props.tree(x, z, rr(4.5, 8))); },
    pine(x, z) { const y = y0(x, z), h = rr(6, 13), c = jit(rp([0x2e4a2c, 0x3a5232, 0x2a4030])); k.cyl('bark', 0x5a4434, x, y + h * .2, z, .12, .25, h * .4, 7); for (let i = 0; i < 5; i++) { const t = i / 5; k.cone('leaf', jit(c, .05), x, y + h * (.3 + t * .55), z, h * .26 * (1 - t * .75), h * .3, 9, R() * 3); } k.solid(x, z, .5, .5, 0, h * .4); },
    palm(x, z) { const y = y0(x, z), h = rr(5, 9), lean = rr(-.25, .25), dir = R() * PI * 2; let px = x, pz = z; for (let i = 0; i < 8; i++) { const t = i / 8; px = x + Math.cos(dir) * lean * h * t * t; pz = z + Math.sin(dir) * lean * h * t * t; k.cyl('bark', jit(0x8a7458), px, y + t * h + h / 16, pz, .14, .17, h / 8 + .05, 7); } for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + R() * .3; for (let j = 1; j < 6; j++) props.leafQuad(px + Math.cos(a) * j * .5, y + h - j * j * .05, pz + Math.sin(a) * j * .5, rr(.6, .9), jit(0x6a8a3a)); } k.solid(x, z, .4, .4, 0, h); },
    cactus(x, z) { const y = y0(x, z), h = rr(1.5, 4), c = jit(0x5a7a4a); k.cyl('plain', c, x, y + h / 2, z, .22, .26, h, 10); k.sph('plain', c, x, y + h, z, .22); for (let i = 0; i < ri(0, 3); i++) { const s = R() < .5 ? 1 : -1, ay = rr(.8, h * .7); k.cyl('plain', c, x + s * .4, y + ay, z, .14, .14, .3, 8, 0, PI / 2); k.cyl('plain', c, x + s * .55, y + ay + .45, z, .14, .14, .9, 8); } k.solid(x, z, .5, .5, 0, h); },
    bush(x, z) { const y = y0(x, z), c = jit(rp([0x5a7a3a, 0x6a8040, 0x4a6a34])); withProps(() => { for (let i = 0; i < 30; i++) props.leafQuad(x + rr(-.9, .9), y + rr(.1, 1.2), z + rr(-.9, .9), rr(.5, .8), jit(c, .1)); }); },
    deadTree(x, z) { const y = y0(x, z), h = rr(3, 6); k.cyl('bark', jit(0x5a5048), x, y + h / 2, z, .1, .2, h, 7); for (let i = 0; i < ri(2, 5); i++) { const a = R() * PI * 2, b = rr(.4, 1); k.cyl('bark', jit(0x5a5048), x + Math.cos(a) * .5, y + h * rr(.5, .9), z + Math.sin(a) * .5, .03, .06, rr(1, 2), 5, Math.cos(a) * b, -Math.sin(a) * b); } },
  };

  /** a winding path through points [[x, z], ...] */
  function path(pts, { width = 2.6, kind = S?.road[0] || 'dirt', color = S?.road[1] || 0x9c8c74 } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      k.at(mx, y0(mx, mz) + .02, mz, a, () => k.box(kind, jit(color, .02), 0, 0, 0, width, .06, L + width * .6));
      world.indoors?.(Math.min(ax, bx) - width / 2, Math.max(ax, bx) + width / 2, Math.min(az, bz) - width / 2, Math.max(az, bz) + width / 2);
    }
  }

  const api = {
    seed, setting, styles: Object.keys(STYLE), random: R,
    /** one building. style: one of the STYLES; o: { w, d, floors, ry }, anything missing is chosen at random */
    building(style, x, z, o = {}) {
      const st = STYLE[style] ? style : rp(Object.keys(STYLE));
      const big = { modern: [8, 16, 2, 9], brick: [7, 12, 3, 6], industrial: [10, 20, 1, 1], pagoda: [6, 11, 1, 3], tower: [4, 7, 1, 5], scifi: [6, 11, 1, 1], hut: [3.5, 6, 1, 1], tent: [3, 6, 1, 1] }[st] || [5.5, 10, 1, 3];
      const w = o.w ?? rr(big[0], big[1]), d = o.d ?? rr(big[0] * .8, big[1] * .8), floors = o.floors ?? ri(big[2], big[3]), ry = o.ry ?? 0;
      const y = site(st, x, z, w, d, ry); k.at(x, y, z, ry, () => STYLE[st](w, d, floors));
      return { style: st, x, z, w, d, ry, floors };
    },
    /** a whole settlement in this setting (or styles: [...]) round x, z */
    town({ x = 0, z = 0, radius = 40, count = 12, layout = S?.layout || 'village', styles = S?.styles || ['timber', 'stone'], road = true, middle = true, keep = [] } = {}) {
      if (groundAt?.level) groundAt.level(x, z, radius * 2 + 10, radius * 2 + 10, 0, { y: groundAt(x, z) });   // the whole town on one level, so streets and squares are flat too
      const lots = keep.map(k => ({ x: k.x, z: k.z, r: k.r || 3 })), free = (px, pz, r) => lots.every(l => Math.hypot(l.x - px, l.z - pz) > r + l.r + 1.5) && Math.hypot(px - x, pz - z) > 6;
      const place = (px, pz, ry, sz = rr(.8, 1.2)) => { const st = rp(styles), r = 4.5 * sz; if (!free(px, pz, r)) return; lots.push({ x: px, z: pz, r }); api.building(st, px, pz, { ry, w: st === 'tower' || st === 'tent' || st === 'hut' ? undefined : 7 * sz, d: st === 'tower' || st === 'tent' || st === 'hut' ? undefined : 6 * sz }); };
      if (layout === 'street' || layout === 'grid') {
        const ang = R() < .5 ? 0 : PI / 2, streets = layout === 'grid' ? [-1, 0, 1] : [0];
        for (const sIdx of streets) {
          const off = sIdx * 22; const c = Math.cos(ang), s2 = Math.sin(ang);
          if (road) { const L = radius * 2; world.road?.(x + (ang ? -L / 2 : off - 4), x + (ang ? L / 2 : off + 4), z + (ang ? off - 4 : -L / 2), z + (ang ? off + 4 : L / 2), { kind: S?.road[0] || 'cobble', color: S?.road[1] || 0xb5aa98 }); }
          for (let t = -radius + 6; t < radius - 4; t += rr(8, 11)) for (const side of [-1, 1]) {
            const along = t, across = off + side * rr(9.5, 11);
            const px = x + (ang ? along : across), pz = z + (ang ? across : along);
            place(px, pz, ang ? (side > 0 ? PI : 0) : (side > 0 ? -PI / 2 : PI / 2));
            if (lots.length >= count * (layout === 'grid' ? 1 : 1)) break;
          }
          void c; void s2;
        }
      } else {
        const ring = layout === 'ring', pts = [];
        for (let i = 0; i < count * 6 && lots.length < count; i++) {
          const a = ring ? (lots.length / count) * PI * 2 + rr(-.15, .15) : R() * PI * 2, q = ring ? radius * rr(.55, .75) : radius * Math.sqrt(rr(.12, 1));
          const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
          const before = lots.length; place(px, pz, Math.atan2(x - px, z - pz) + rr(-.3, .3));
          if (lots.length > before && road) pts.push([px + (x - px) * .25, pz + (z - pz) * .25]);
        }
        if (road) for (const p of pts) path([[x + rr(-2, 2), z + rr(-2, 2)], [(x + p[0]) / 2 + rr(-3, 3), (z + p[1]) / 2 + rr(-3, 3)], p], { width: 2.2 });
      }
      // the middle: one landmark, then trees and props between the buildings
      const mid = S?.props?.find(p => ['well', 'fountain', 'statue', 'campfire'].includes(p)) || rp(['well', 'fountain', 'statue']);
      if (middle) P[mid](x, z);
      for (let i = 0; i < count * 2; i++) { const a = R() * PI * 2, q = radius * rr(.2, 1.1), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; if (free(px, pz, 1.2)) { const kind = rp([...(S?.trees || ['tree']), ...(S?.props || [])]); if (kind === 'fence') { const b = R() * PI * 2; P.fence(px, pz, px + Math.cos(b) * 6, pz + Math.sin(b) * 6); } else if (kind === 'rocks') P.rocks(px, pz, 2, ri(3, 6)); else P[kind]?.(px, pz); lots.push({ x: px, z: pz, r: 1 }); } }
      return lots;
    },
    /** a fortress wall round a rectangle with towers at the corners and a gate */
    walls({ x = 0, z = 0, w = 60, d = 60, h = 6, towers = true, gate = 'south', color } = {}) {
      const stone = color ?? jit(0xa8a090); if (groundAt?.level) groundAt.level(x, z, w + 8, d + 8, 0, { y: groundAt(x, z) });
      const side = (ax, az, bx, bz, hasGate) => { const L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az) - PI / 2, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        k.at(mx, y0(mx, mz), mz, a, () => { const parts = hasGate ? [[-L / 4 - 1.5, L / 2 - 3], [L / 4 + 1.5, L / 2 - 3]] : [[0, L]];
          for (const [cx, len] of parts) { k.box('stone', stone, cx, h / 2, 0, len, h, 2); k.solid(cx, 0, len, 2, 0, h); for (let t = -len / 2 + .4; t < len / 2; t += 1.2) k.box('stone', stone, cx + t, h + .45, .7, .7, .9, .5); }
          if (hasGate) { for (const sx of [-1, 1]) { k.box('stone', jit(stone, .05), sx * 3.5, h * .65, 0, 2, h * 1.3, 3); k.solid(sx * 3.5, 0, 2, 3, 0, h * 1.3); } k.box('stone', stone, 0, h - .5, 0, 5, 1.6, 2.2); k.geo('stone', stone, geo('arch'), 0, h - 1.3, 0, 5, 1.2, 2.2); } }); };
      const g = { south: 0, east: 1, north: 2, west: 3 }[gate] ?? -1;
      side(x - w / 2, z + d / 2, x + w / 2, z + d / 2, g === 0); side(x + w / 2, z + d / 2, x + w / 2, z - d / 2, g === 1); side(x + w / 2, z - d / 2, x - w / 2, z - d / 2, g === 2); side(x - w / 2, z - d / 2, x - w / 2, z + d / 2, g === 3);
      if (towers) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) api.building('tower', x + a * w / 2, z + b * d / 2, { w: 6, d: 6, floors: 2 });
    },
    /** the far horizon in the setting's own kind (dunes, mesas, pines, palms, a city skyline, woods and hills).
     *  Use it instead of the default ring of green trees and hills: world.build({ backdrop: false }) */
    horizon({ distance = 95, kind = S?.horizon || 'trees', color = S?.ground?.[1] ?? 0xa9b08a } = {}) {
      const ringAt = (i, n, extra = 40) => { const a = i / n * PI * 2 + rr(-.02, .02), r = distance + R() * extra; return [Math.cos(a) * r, Math.sin(a) * r, a]; };
      const hills = (c, hgt) => { for (let i = 0; i < 26; i++) { const [x, z, a] = ringAt(i, 26, 60); k.sph('ground', jit(c, .05), x * 1.5, -hgt * .2, z * 1.5, rr(40, 80), rr(hgt * .5, hgt), rr(25, 45), a, 12); } };
      if (kind === 'trees') { hills(0x7a8a5a, 22); for (let i = 0; i < 140; i++) { const [x, z] = ringAt(i, 140); i % 6 ? props.tree(x, z, rr(7, 13), false) : props.poplar(x, z); } }
      else if (kind === 'pines') { hills(0x6a7064, 40); for (let i = 0; i < 160; i++) { const [x, z] = ringAt(i, 160, 60); P.pine(x, z); } }
      else if (kind === 'palms') { hills(0x8a9a5a, 16); for (let i = 0; i < 90; i++) { const [x, z] = ringAt(i, 90); P.palm(x, z); } }
      else if (kind === 'dunes') { for (let i = 0; i < 40; i++) { const [x, z, a] = ringAt(i, 40, 80); k.sph('dirt', jit(color, .04), x * 1.3, -2, z * 1.3, rr(25, 50), rr(5, 14), rr(12, 25), a + PI / 2, 14); } }
      else if (kind === 'mesas') { const c = setting === 'scifi' ? 0x9a5a48 : 0xb8805a; hills(c, 14); for (let i = 0; i < 22; i++) { const [x, z, a] = ringAt(i, 22, 90); const h = rr(9, 24), w = rr(26, 55); k.at(x * 1.4, 0, z * 1.4, a, () => { const dd = w * rr(.4, .8); k.geo('stone', jit(c, .06), geo('pyr'), 0, -h * .1, 0, w * 1.9, h * .75, dd * 2.2); k.box('stone', jit(c, .06), 0, h / 2, 0, w, h, dd); k.box('stone', jit(c, .1), 0, h + .6, 0, w * 1.04, 1.2, dd * 1.04); for (let j = 0; j < 6; j++) k.rock('stone', jit(c, .08), rr(-w / 2, w / 2), rr(0, 3), w * .4, rr(3, 7), R); }); } }
      else if (kind === 'skyline') { for (let i = 0; i < 90; i++) { const [x, z, a] = ringAt(i, 90, 70); const h = rr(18, 90), w = rr(10, 22); k.at(x * 1.3, 0, z * 1.3, a + PI / 2, () => { k.box(rp(['metal', 'stone', 'plaster']), jit(rp([0x6a7078, 0x8a8a88, 0x4a4e56, 0xa8a49c, 0x5a6470])), 0, h / 2, 0, w, h, w); faces(w, w, (width, half) => { for (let y = 3; y < h - 2; y += 3.4) glass(0, y, half + .02, width - 1.2, 2.2); }); if (R() < .4) k.box('metal', 0x3a3c40, 0, h + 3, 0, .3, 6, .3); }); } }
    },
    path,
    ...P,
  };
  // props.js draws into whichever kit is active: make it this world's kit during every call
  for (const key in api) if (typeof api[key] === 'function') { const f = api[key]; api[key] = (...a) => withProps(() => f(...a)); }
  return api;
}
