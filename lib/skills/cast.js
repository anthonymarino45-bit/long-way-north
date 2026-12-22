// cast.js — a different person every time: body shapes, ages, skin tones, hair, and clothes that fit the role and the setting.
// Built on createPerson (lib/ember3d/people.js), so walking, running, fighting, guns, ai.js and combat.js all still work.
//   import { createCast } from './lib/skills/cast.js';
//   const cast = createCast({ seed: 52817, setting: 'desert' });        // a new seed for every game
//   const npc = cast.person({ role: 'merchant' });  scene.add(npc.root);  // everything not given is chosen to fit the role and setting
//   cast.person({ role: 'guard', sex: 'f', age: 'old', build: 'heavy', skin: 0x8d5a3a, hair: 0xd8d0c0, colors: { top, leg, accent } })
//   const villagers = cast.crowd(12, { roles: ['farmer', 'merchant', 'elder'] });   // no two alike
//   const hero = cast.person({ role: 'adventurer', hero: true })        // the player: createHero detail (pass createHero to createCast)
//   createHero(cast.heroOutfit({ role: 'ranger' }))                     the player's colours only (when the hero must be rebuilt, e.g. an inventory preview)
//   THE PLAYER, dressed for the setting (armour in medieval/fantasy, hat and vest in a western, visor and pads in sci-fi...):
//     const k = cast.heroKit({ role: 'knight' });  const hero = createHero(k.outfit);  wear(hero, k.wear);  cast.dress(hero, k.pieces);
//   WEARABLE CLOTHES for the setting, as inventory items next to the armour (GEAR): ITEMS = { ...GEAR, ...cast.clothesItems() };
//     inv.onChange(() => { wearGear(hero, inv, ITEMS); cast.wearClothes(hero, inv, ITEMS); });   cast.undress(p) takes pieces off
//   npc.info  → { role, sex, age, build, pieces }   say it in your reply so the user knows who is who
// Builds: slim average athletic muscular heavy stocky.   Ages: young adult old.   Sexes: m f.
// Settings: medieval nordic desert mediterranean eastern western modern scifi tropical fantasy wasteland
// Roles (any setting, clothes change with it): villager farmer merchant noble royal guard soldier knight monk priest wizard healer
//   blacksmith innkeeper cook hunter ranger sailor pirate cowboy sheriff outlaw scientist officeworker mechanic doctor pilot colonist
//   adventurer thief bard elder child-free (no children). An unknown role gets the setting's ordinary clothes.
// cast.dress(person, ['cloak', 'hood', 'backpack'], { cloth: 0x4a3a2a }) adds pieces to anyone (also createHero).
// Pieces: robe dress coattails labcoat cloak mantle hood hoodUp apron vest tabard sash backpack pads overalls
//   hats: wide tophat straw turban keffiyeh beanie wizard crown bandana kettle visor glasses longhair ponytail
import * as THREE from 'three';
import { createPerson } from '../ember3d/people.js';
import { realMaterial } from '../ember3d/realistic.js';

const PI = Math.PI;
const WRAP = [[1.47, .15, .098, -.012], [1.42, .176, .122, -.002], [1.37, .186, .136, .006], [1.28, .188, .146, .014], [1.17, .178, .135, .01], [1.04, .173, .131, .006], [.93, .193, .15, -.002], [.85, .213, .167, -.006], [.7, .224, .178, -.004], [.4, .24, .19, -.004]];   // the body in its clothes: height, half width, half depth, middle
const OLD = new Set(['medieval', 'nordic', 'desert', 'eastern', 'fantasy']);   // before suits: no top hats, tailcoats, lapels or shirt fronts
const SKIN = [0xf3d3c0, 0xebc4a8, 0xdcae90, 0xcd9a78, 0xbb8560, 0xa06c48, 0x8a5a3a, 0x70452c, 0x5a3624, 0x46291c];
const HAIR = { black: 0x141010, dark: 0x2a1c12, brown: 0x4e3220, auburn: 0x6e2e18, red: 0x9a3e1c, blond: 0xc8a060, platinum: 0xe0d4b0, grey: 0x9a9690, white: 0xdedad2 };
const EYES = [0x4a3020, 0x5a3a22, 0x3a2a1c, 0x5a7a8a, 0x4a6a8a, 0x5a7040, 0x6a6a50];

// colours of the setting: [tops, legs, accents]
const PAL = {
  medieval:      [[0x6a5a40, 0x5a6a48, 0x7a4a34, 0x8a7a5a, 0x4a5060, 0x9a8a6a, 0x6a3a30], [0x4a4036, 0x5a4a3a, 0x3e3a34, 0x6a5a48], [0x8a2a22, 0x2a4a7a, 0xb08a3a, 0x3a5a3a]],
  nordic:        [[0x7a6a58, 0x5a4a3a, 0x8a3a2a, 0x3a4a6a, 0x9a9488], [0x4a4036, 0x5a5048, 0x3a3a3c], [0xb0a080, 0x8a2a22, 0x2a3a6a]],
  desert:        [[0xe8e0cc, 0xd8c8a8, 0x2a3a6a, 0xb86a3a, 0xc8b088, 0x6a3a2a], [0xd8ccb0, 0x8a7a5a, 0x4a4038, 0xe0d8c4], [0x2a4a8a, 0xb04a2a, 0xd8a840, 0x1a5a5a]],
  mediterranean: [[0xf0ece0, 0x3a5a8a, 0xc87a4a, 0xe8d8b0, 0x6a8a5a], [0x4a4a52, 0xd8ccb0, 0x5a4a3a], [0x2a5a8a, 0xb04a3a, 0xe0b040]],
  eastern:       [[0x8a2a22, 0x2a4a3a, 0x2a3a5a, 0xd8c8a0, 0x1a1a1e, 0x5a2a4a], [0x2a2a2e, 0x3a3a40, 0x5a4a3a], [0xc8a040, 0xa83a2a, 0x3a7a6a]],
  western:       [[0x8a5a3a, 0xc8b090, 0x5a6a8a, 0x7a2a22, 0xe0d8c8, 0x3a3a3a], [0x3a4a6a, 0x6a5040, 0x4a4036, 0x2a2a2e], [0x8a2a22, 0x3a3a3a, 0xc8a050]],
  modern:        [[0x2a3a6a, 0xe8e8e8, 0x8a2a2a, 0x3a3a3e, 0x5a8a9a, 0xd8b030, 0x4a6a3a, 0xd87a8a, 0x6a4a8a], [0x2a3a5a, 0x2a2a2e, 0x6a6a6a, 0xb8a888, 0x4a5a6a], [0xe84a2a, 0x2a8ad8, 0xf0c030, 0x1a1a1a]],
  scifi:         [[0xe0e2e6, 0x3a3e46, 0xc86a2a, 0x2a5a7a, 0x9aa0a8], [0x3a3e46, 0xd0d4d8, 0x2a2c30], [0xe86a2a, 0x2ac8d8, 0xd8d040, 0xc8302a]],
  tropical:      [[0xe8e0c8, 0xd86a4a, 0x3a9aa8, 0xe8c040, 0x6aa84a, 0xd84a6a], [0xd8ccb0, 0x4a6a8a, 0x8a6a48], [0xe84a2a, 0x2aa8a8, 0xf0d040]],
  fantasy:       [[0x4a2a6a, 0x2a4a6a, 0x2a5a3a, 0x6a2a2a, 0x8a8a9a, 0xd8c8a8], [0x3a3036, 0x2a2a34, 0x4a4036], [0xc8a040, 0x9a6ad8, 0x40b0a0, 0xd8d8e8]],
  wasteland:     [[0x6a6050, 0x5a4a3a, 0x7a5a40, 0x4a4a44, 0x8a6a4a], [0x4a4036, 0x3a3a36, 0x5a4a3a], [0x9a3a22, 0x3a5a6a, 0xa88a40]],
};
// the cut of the clothes in each setting (people.js and createHero: style). The old buttoned coat only where it belongs: never the same uniform in every game
const CUTS = { western: ['shirt', 'shirt', 'flannel', 'coat'], modern: ['tee', 'hoodie', 'jacket', 'flannel', 'sweater', 'shirt'], scifi: ['jacket', 'sweater', 'tee'], tropical: ['tee', 'shirt', 'tee'], wasteland: ['jacket', 'hoodie', 'flannel', 'tee', 'shirt', 'sweater'] }, OLDCUT = ['tunic'];
const NOW = new Set(['modern', 'wasteland', 'scifi']), NOWKIT = { villager: [[], [], ['backpack'], ['vest']], farmer: [['overalls'], []], merchant: [['vest'], ['apron'], ['backpack']], guard: [['vest'], ['pads']], elder: [[], ['vest']], noble: [['coattails'], []], hunter: [['vest', 'backpack'], ['backpack']], ranger: [['backpack'], ['vest']], adventurer: [['backpack'], ['vest', 'backpack']], outlaw: [['pads'], ['vest'], []], thief: [[], ['backpack']], healer: [['labcoat'], ['apron']] };   // no tunics' trimmings today
// what each role wears: pieces (one list chosen at random), hats, a build it leans to, colours rich (r) or plain
const ROLES = {
  villager:    { kit: [[], ['apron'], ['vest'], ['sash']], hats: { medieval: ['none', 'none', 'straw', 'hood'], desert: ['keffiyeh', 'turban', 'none'], eastern: ['straw', 'none'], western: ['wide', 'none'], tropical: ['straw', 'bandana', 'none'], nordic: ['beanie', 'none'], modern: ['none', 'none', 'beanie', 'glasses'] } },
  farmer:      { kit: [['apron'], ['overalls'], []], hats: ['straw', 'wide', 'none', 'bandana'], sleeves: 1 },
  merchant:    { kit: [['robe', 'sash'], ['vest', 'sash'], ['coattails']], hats: { desert: ['turban'], eastern: ['none', 'straw'], default: ['none', 'tophat', 'none'] }, build: ['heavy', 'average', 'stocky'] },
  noble:       { kit: [['mantle', 'robe'], ['cloak', 'vest'], ['coattails', 'sash'], ['dress', 'mantle']], hats: ['none', 'none', 'tophat'], rich: 1, build: ['slim', 'average', 'heavy'] },
  royal:       { kit: [['mantle', 'robe'], ['cloak', 'dress']], hats: ['crown'], rich: 1 },
  guard:       { gear: 1, kit: [['tabard'], ['tabard', 'cloak'], ['vest']], hats: { medieval: ['kettle'], fantasy: ['kettle'], eastern: ['straw'], western: ['wide'], modern: ['none'], scifi: ['visor'], default: ['kettle', 'none'] }, build: ['athletic', 'muscular', 'stocky'] },
  soldier:     { kit: [[]], hats: ['helmet'], mil: 1, build: ['athletic', 'muscular', 'average'] },
  knight:      { kit: [['tabard', 'cloak'], ['tabard', 'mantle']], hats: ['kettle'], build: ['muscular', 'athletic'], note: 'for real plate armour use skill armor-weapons on createHero' },
  monk:        { kit: [['robe', 'hood'], ['robe', 'sash']], hats: ['none', 'hoodUp'], plain: 1 },
  priest:      { kit: [['robe', 'mantle'], ['robe', 'sash']], hats: ['none', 'hoodUp'] },
  wizard:      { kit: [['robe', 'cloak'], ['robe', 'mantle'], ['robe', 'sash']], hats: ['wizard', 'hoodUp'], rich: 1, age: ['old', 'old', 'adult'] },
  healer:      { kit: [['robe', 'apron'], ['dress', 'apron'], ['labcoat']], hats: ['none', 'hood', 'keffiyeh'] },
  blacksmith:  { kit: [['apron']], hats: ['none', 'bandana'], build: ['muscular', 'heavy', 'stocky'], sleeves: 1, apron: 0x3a2a1e },
  innkeeper:   { kit: [['apron'], ['apron', 'vest']], hats: ['none'], build: ['heavy', 'stocky', 'average'], apron: 0xe0d8c8 },
  cook:        { kit: [['apron']], hats: ['none', 'bandana'], build: ['heavy', 'average'], apron: 0xe8e4dc },
  hunter:      { gear: 1, kit: [['cloak', 'backpack'], ['vest', 'backpack']], hats: ['hood', 'wide', 'none'], build: ['athletic', 'slim'] },
  ranger:      { gear: 1, kit: [['cloak', 'hood'], ['cloak', 'sash']], hats: ['hoodUp', 'none'], build: ['athletic', 'slim'] },
  sailor:      { kit: [['sash'], ['vest']], hats: ['bandana', 'beanie', 'none'], sleeves: 1 },
  pirate:      { gear: 1, kit: [['coattails', 'sash'], ['vest', 'sash']], hats: ['bandana', 'tophat', 'wide'] },
  cowboy:      { kit: [['vest'], ['coattails'], []], hats: ['wide'], build: ['athletic', 'slim', 'average'] },
  sheriff:     { gear: 1, kit: [['vest'], ['coattails', 'vest']], hats: ['wide'] },
  outlaw:      { gear: 1, kit: [['coattails'], ['vest', 'sash']], hats: ['wide', 'bandana'] },
  scientist:   { kit: [['labcoat']], hats: ['glasses', 'none'] },
  officeworker:{ kit: [['vest'], [], ['coattails']], hats: ['none', 'glasses'] },
  mechanic:    { kit: [['overalls'], ['apron']], hats: ['beanie', 'none', 'bandana'], sleeves: 1 },
  doctor:      { kit: [['labcoat']], hats: ['none', 'glasses'] },
  pilot:       { kit: [['pads'], ['vest']], hats: ['visor', 'none'] },
  colonist:    { kit: [['pads'], ['pads', 'backpack'], ['overalls']], hats: ['visor', 'none', 'beanie'] },
  adventurer:  { gear: 1, kit: [['cloak', 'backpack', 'sash'], ['vest', 'backpack'], ['coattails', 'sash']], hats: ['none', 'hood', 'wide', 'bandana'], build: ['athletic', 'average', 'slim'] },
  thief:       { kit: [['cloak', 'hood'], ['vest', 'sash']], hats: ['hoodUp', 'bandana'], build: ['slim', 'athletic'], dark: 1 },
  bard:        { kit: [['cloak', 'vest'], ['mantle', 'sash']], hats: ['tophat', 'none', 'wizard'], rich: 1 },
  elder:       { kit: [['robe'], ['coattails'], ['mantle']], hats: ['none', 'hood', 'keffiyeh'], age: ['old'] },
};
const BUILD = {   // chest, waist, belly, hips, arms, thighs, calves (how much wider than average)
  slim:     [-.09, -.1, -.06, -.06, -.12, -.12, -.1],
  average:  [0, 0, 0, 0, 0, 0, 0],
  athletic: [.07, -.04, -.03, 0, .08, .06, .05],
  muscular: [.16, .02, 0, .03, .22, .14, .1],
  heavy:    [.12, .22, .3, .14, .15, .18, .1],
  stocky:   [.11, .12, .1, .08, .12, .14, .1],
};

export function createCast({ seed = (Math.random() * 1e9) | 0, setting = 'medieval', createHero = null } = {}) {
  let s = seed | 0;
  const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rr = (a, b) => a + R() * (b - a), rp = a => a[Math.floor(R() * a.length)];
  const col = new THREE.Color();
  const jit = (hex, a = .06) => col.set(hex).offsetHSL(rr(-a, a) * .2, rr(-a, a), rr(-a, a)).getHex();
  const pal = PAL[setting] || PAL.medieval;
  const mats = new Map();
  const mat = (kind, color, o = {}) => { const k = kind + color + JSON.stringify(o); if (!mats.has(k)) { const m = realMaterial(kind, { color, ...o }); if (o.double) { m.side = THREE.DoubleSide; } mats.set(k, m); } return mats.get(k); };

  // ---------- body shape: reshape the mesh in its rest pose (so every animation still fits) ----------
  const shaped = new WeakSet();
  function shape(p, b) {
    const c = p.char, mesh = c.mesh, sk = mesh.skeleton;
    const name = sk.bones.map(bn => Object.keys(c.b).find(n => c.b[n] === bn));
    const rest = sk.boneInverses.map(m => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
    const at = n => rest[name.indexOf(n)];
    const [chest, waist, belly, hips, arms, thighs, calves] = b;
    const gs = (y, c0, w) => { const t = (y - c0) / w; return Math.exp(-t * t); };
    for (const g of Object.values(c.gg || { hi: mesh.geometry })) {
      if (!g || shaped.has(g)) continue; shaped.add(g);
      const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
      if (!SI || !SW) continue;
      for (let i = 0; i < P.count; i++) {
        let best = 0, bw = -1; for (let j = 0; j < 4; j++) { const w = SW.getComponent(i, j); if (w > bw) { bw = w; best = SI.getComponent(i, j); } }
        const n = name[best]; let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        if (n === 'hips' || n === 'spine') {
          if (y > 1.52) continue;   // neck and head stay
          const fade = 1 - gs(y, 1.56, .05);
          const W = chest * gs(y, 1.33, .13) + waist * gs(y, 1.08, .1) + hips * gs(y, .9, .08) + belly * .4 * gs(y, 1.03, .12);
          const F = chest * .7 * gs(y, 1.32, .1) + belly * gs(y, 1.04, .13) + hips * .4 * gs(y, .9, .08) + waist * .3 * gs(y, 1.08, .1);
          const Bk = chest * .4 * gs(y, 1.32, .12) + belly * .25 * gs(y, 1.04, .14) + hips * .8 * gs(y, .86, .08);
          x *= 1 + W * fade; z *= 1 + (z > 0 ? F : Bk) * fade;
        } else {
          const sideL = x > 0, limb = { uaL: 'uaL', laL: 'uaL', haL: null, uaR: 'uaR', laR: 'uaR', haR: null, ulL: 'ulL', llL: 'ulL', ulR: 'ulR', llR: 'ulR' }[n];
          if (!limb) continue;
          const base = at(limb), k = n.startsWith('ua') ? arms : n.startsWith('la') ? arms * .7 : n.startsWith('ul') ? thighs : calves;
          x = base.x + (x - base.x) * (1 + k); z = base.z + (z - base.z) * (1 + k);
          void sideL;
        }
        P.setXYZ(i, x, y, z);
      }
      P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    }
    // move the shoulders and hips with the new width, so arms and legs hang outside the body
    const sh = .17 * Math.max(-.08, chest * .75), hp = .1 * Math.max(-.06, hips * .9 + belly * .25);
    c.b.uaL.position.x += sh; c.b.uaR.position.x -= sh; c.b.ulL.position.x += hp; c.b.ulR.position.x -= hp;
  }

  // ---------- clothes and hats laid on the bones ----------
  const HEAD = new THREE.Vector3(0, .152, .022);   // middle of the head from the head bone
  function piece(p, name, C) {
    const b = p.char.b, add = (bone, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; b[bone].add(o); o.userData.castPiece = name; return o; };
    const cloth = c => mat('canvas', c, { double: true }), felt = c => mat('plain', c), H = HEAD;
    const folds = (g, amt = .012, n = 9) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i), a = Math.atan2(x, z), t = (g.parameters.height / 2 - y) / g.parameters.height, f = 1 + Math.sin(a * n + y * 3) * amt * t / Math.max(.1, Math.hypot(x, z)); P.setX(i, x * f); P.setZ(i, z * f); } g.computeVertexNormals(); return g; };
    const tube = (rt, rb, h, start = 0, len = PI * 2, seg = 28) => new THREE.CylinderGeometry(rt, rb, h, seg, 6, true, start, len);
    // cloth that follows the body: from angle a0 to a1 (PI/2 = the front) and height y1 down to y0 (metres on a standing person), split at the waist so it bends
    const wrapOn = (m, a0, a1, y0, y1, off = .008, { armhole = false, flare = 0, wave = 0 } = {}) => { for (const [bone, lo, hi, org] of [['spine', Math.max(y0, 1), y1, .99], ['hips', y0, Math.min(y1, 1.004), .93]]) { if (hi - lo < .01) continue; const nu = Math.max(6, Math.round((a1 - a0) * 10)), nv = Math.max(3, Math.round((hi - lo) * 26)), g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = a0 + (P.getX(i) + .5) * (a1 - a0), v = .5 - P.getY(i); let top = hi; if (armhole && bone === 'spine') top = hi - .15 * Math.min(1, Math.max(0, (Math.abs(Math.cos(a)) - .62) / .2)); const y = top + (lo - top) * v; let q = 0; while (q < WRAP.length - 2 && y < WRAP[q + 1][0]) q++; const A = WRAP[q], Z = WRAP[q + 1], t = Math.min(1, Math.max(0, (A[0] - y) / (A[0] - Z[0]))), k = off + flare * Math.max(0, 1 - y) + wave * Math.sin(a * 9 + y * 3) * Math.max(0, 1 - y), ca = Math.cos(a), sa = Math.sin(a); P.setXYZ(i, Math.sign(ca) * Math.pow(Math.abs(ca), .86) * (A[1] + (Z[1] - A[1]) * t + k), y - org, A[3] + (Z[3] - A[3]) * t + Math.sign(sa) * Math.pow(Math.abs(sa), .86) * (A[2] + (Z[2] - A[2]) * t + k)); } g.computeVertexNormals(); add(bone, g, m); } };
    const F0 = PI / 2;
    switch (name) {
      case 'robe': add('hips', folds(tube(.205, rr(.34, .42), 1.02)), cloth(C.cloth), 0, -.38, -.005, 0, 0, 0, 1, 1, .82); add('hips', new THREE.TorusGeometry(.19, .025, 8, 28), felt(C.accent), 0, .1, 0, PI / 2, 0, 0, 1, .8, 1); break;
      case 'dress': add('hips', folds(tube(.2, rr(.3, .38), .62)), cloth(C.cloth), 0, -.2, -.005, 0, 0, 0, 1, 1, .82); break;
      case 'labcoat': wrapOn(cloth(0xe8eae8), F0 + .2, F0 + PI * 2 - .2, .5, 1.468, .015, { armhole: true, flare: .05, wave: .012 }); break;
      case 'coattails': add('hips', folds(tube(.215, .29, name === 'labcoat' ? .78 : rr(.6, .9), .45, PI * 2 - .9), .008), cloth(name === 'labcoat' ? 0xe8eae8 : C.coat), 0, name === 'labcoat' ? -.3 : -.3, 0, 0, 0, 0, 1, 1, .84); if (name === 'labcoat') add('spine', tube(.19, .2, .46, .5, PI * 2 - 1), cloth(0xe8eae8), 0, .22, .004, 0, 0, 0, 1.02, 1, .78); break;
      case 'cloak': add('spine', folds(tube(.2, rr(.4, .5), 1.3, PI * .55, PI * .9), .01, 7), cloth(C.cloak), 0, -.18, -.01, 0, 0, 0, 1.05, 1, .9); add('spine', new THREE.TorusGeometry(.13, .03, 8, 24), cloth(C.cloak), 0, .47, -.01, PI / 2); break;
      case 'mantle': add('spine', folds(tube(.15, .235, .3), .006, 12), cloth(C.cloak), 0, .33, -.005, 0, 0, 0, 1.02, 1, .8); add('spine', new THREE.TorusGeometry(.16, .045, 8, 24), felt(C.fur), 0, .46, 0, PI / 2, 0, 0, 1, .85, 1); break;
      case 'hood': add('spine', new THREE.SphereGeometry(1, 16, 10), cloth(C.cloak), 0, .45, -.11, 0, 0, 0, .15, .08, .09); break;
      case 'hoodUp': add('head', new THREE.SphereGeometry(.14, 24, 16, PI / 2 + .95, PI * 2 - 1.9, 0, PI * .72), cloth(C.cloak), H.x, H.y - .005, H.z - .01, 0, 0, 0, 1, 1.12, 1.1); add('spine', new THREE.TorusGeometry(.13, .035, 8, 24), cloth(C.cloak), 0, .47, -.01, PI / 2); break;
      case 'apron': wrapOn(cloth(C.apron), F0 - 1.15, F0 + 1.15, .5, 1.0, .014, { flare: .02, wave: .012 }); wrapOn(cloth(C.apron), F0 - .55, F0 + .55, .995, 1.34, .012); wrapOn(cloth(jit(C.apron, .04)), 0, PI * 2, .985, 1.018, .02); for (const sx of [-1, 1]) wrapOn(cloth(C.apron), F0 + sx * .5 - .07, F0 + sx * .5 + .07, 1.33, 1.468, .014); break;
      case 'vest': wrapOn(cloth(C.vest), F0 + .24, F0 + PI * 2 - .24, .87, 1.468, .013, { armhole: true }); break;
      case 'tabard': for (const c of [F0, -F0]) wrapOn(cloth(C.tabard), c - .82, c + .82, .52, 1.465, .012, { flare: .02, wave: .01 }); wrapOn(mat('canvas', 0x3a2618, { double: true }), 0, PI * 2, .98, 1.02, .02); break;
      case 'sash': add('hips', new THREE.TorusGeometry(.162, .03, 8, 32), cloth(C.accent), 0, .075, -.002, PI / 2 + .08, 0, 0, 1, .76, 1.4); add('hips', new THREE.BoxGeometry(.07, .26, .012), cloth(C.accent), .1, -.06, .115, -.05, -.5, .12); break;
      case 'backpack': add('spine', new THREE.BoxGeometry(.28, .36, .15), mat('canvas', C.pack), 0, .23, -.2); add('spine', new THREE.CylinderGeometry(.07, .07, .34, 12), mat('canvas', jit(C.pack, .1)), 0, .45, -.2, 0, 0, PI / 2); break;
      case 'pads': for (const S of ['uaL', 'uaR']) add(S, new THREE.SphereGeometry(.085, 14, 10, 0, PI * 2, 0, PI / 2), mat('gloss', C.accent), 0, -.01, 0, 0, 0, S === 'uaL' ? -.3 : .3, 1, .8, 1.05); add('spine', new THREE.BoxGeometry(.3, .08, .2), mat('gloss', jit(C.accent, .1)), 0, .4, 0); break;
      case 'overalls': wrapOn(cloth(C.leg), F0 - .62, F0 + .62, 1.0, 1.31, .011); wrapOn(cloth(C.leg), 0, PI * 2, .84, 1.02, .011); for (const c of [F0, -F0]) for (const sx of [-1, 1]) wrapOn(cloth(C.leg), c + sx * .5 - .1, c + sx * .5 + .1, c > 0 ? 1.3 : 1.0, 1.468, .013); break;
      // hats and hair (head bone)
      case 'wide': add('head', new THREE.CylinderGeometry(.21, .22, .012, 32), felt(C.hat), H.x, H.y + .075, H.z, -.06); add('head', new THREE.CylinderGeometry(.095, .108, .12, 24), felt(C.hat), H.x, H.y + .135, H.z - .005, -.06); add('head', new THREE.CylinderGeometry(.109, .109, .024, 24), felt(0x2a2420), H.x, H.y + .09, H.z, -.06); break;
      case 'tophat': add('head', new THREE.CylinderGeometry(.16, .16, .01, 32), felt(C.hat), H.x, H.y + .085, H.z); add('head', new THREE.CylinderGeometry(.1, .095, .2, 24), felt(C.hat), H.x, H.y + .19, H.z); add('head', new THREE.CylinderGeometry(.097, .097, .03, 24), felt(C.accent), H.x, H.y + .105, H.z); break;
      case 'straw': add('head', new THREE.ConeGeometry(.28, .14, 28), mat('burlap', jit(0xc8b080, .05)), H.x, H.y + .14, H.z); break;
      case 'turban': for (let i = 0; i < 3; i++) add('head', new THREE.TorusGeometry(.1 - i * .012, .04, 10, 28), cloth(C.hat), H.x, H.y + .055 + i * .038, H.z - .01, PI / 2 + .12); add('head', new THREE.SphereGeometry(.085, 16, 10), cloth(C.hat), H.x, H.y + .12, H.z - .01); break;
      case 'keffiyeh': add('head', new THREE.SphereGeometry(.126, 24, 14, 0, PI * 2, 0, PI / 2), cloth(C.hat), H.x, H.y + .015, H.z - .01, 0, 0, 0, 1, 1.05, 1.08); add('head', tube(.126, .17, .24, PI * .6, PI * .8), cloth(C.hat), H.x, H.y - .1, H.z - .01); add('head', new THREE.TorusGeometry(.12, .012, 8, 28), felt(0x1a1a1a), H.x, H.y + .06, H.z - .01, PI / 2 + .1); break;
      case 'beanie': add('head', new THREE.SphereGeometry(.12, 24, 14, 0, PI * 2, 0, PI / 2), felt(C.hat), H.x, H.y + .035, H.z - .01, -.15, 0, 0, 1, 1.1, 1.05); add('head', new THREE.TorusGeometry(.118, .018, 8, 28), felt(jit(C.hat, .1)), H.x, H.y + .045, H.z - .01, PI / 2 - .15); break;
      case 'wizard': add('head', new THREE.CylinderGeometry(.22, .23, .012, 32), felt(C.hat), H.x, H.y + .075, H.z); add('head', new THREE.ConeGeometry(.12, .46, 24), felt(C.hat), H.x, H.y + .3, H.z - .04, -.22); break;
      case 'crown': add('head', tube(.108, .104, .06, 0, PI * 2, 32), mat('metal', 0xd8a840, { metalness: 1, roughness: .3, double: true }), H.x, H.y + .1, H.z); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; add('head', new THREE.ConeGeometry(.018, .05, 6), mat('metal', 0xd8a840, { metalness: 1, roughness: .3 }), H.x + Math.sin(a) * .105, H.y + .155, H.z + Math.cos(a) * .105); } break;
      case 'bandana': add('head', new THREE.SphereGeometry(.118, 24, 14, 0, PI * 2, 0, PI / 2), cloth(C.accent), H.x, H.y + .02, H.z - .012, -.2, 0, 0, 1, 1, 1.05); add('head', new THREE.ConeGeometry(.03, .1, 8), cloth(C.accent), H.x, H.y - .02, H.z - .125, -2.4); break;
      case 'kettle': add('head', new THREE.SphereGeometry(.128, 24, 14, 0, PI * 2, 0, PI / 2), mat('metal', 0x8a8c90, { metalness: .9, roughness: .4 }), H.x, H.y + .03, H.z - .008); add('head', new THREE.CylinderGeometry(.19, .2, .012, 32), mat('metal', 0x8a8c90, { metalness: .9, roughness: .4 }), H.x, H.y + .03, H.z - .008, .08); break;
      case 'visor': add('head', tube(.124, .124, .05, -1.1, 2.2), mat('glass', 0x1a2a3a, { double: true }), H.x, H.y + .005, H.z - .005); add('head', new THREE.TorusGeometry(.124, .01, 6, 30, 2.4), mat('gloss', C.accent), H.x, H.y + .032, H.z - .005, PI / 2, 0, -PI / 2 - 1.2); break;
      case 'glasses': for (const sx of [-1, 1]) add('head', new THREE.TorusGeometry(.021, .003, 6, 20), mat('metal', 0x1a1a1a), H.x + sx * .034, H.y + .012, H.z + .092); add('head', new THREE.BoxGeometry(.026, .003, .003), mat('metal', 0x1a1a1a), H.x, H.y + .016, H.z + .094); break;
      case 'longhair': add('head', tube(.118, .135, .28, PI * .58, PI * .84), mat('plain', C.hair, { double: true }), H.x, H.y - .08, H.z - .012); add('head', new THREE.SphereGeometry(.119, 24, 14, 0, PI * 2, 0, PI * .5), mat('plain', C.hair), H.x, H.y + .012, H.z - .014, -.62); break;
      case 'ponytail': add('head', new THREE.CylinderGeometry(.03, .015, .22, 10), mat('plain', C.hair), H.x, H.y - .04, H.z - .15, .5); break;
    }
  }

  /** the createPerson look object (and the hero's colours) for a role */
  function choose(o = {}) {
    const role = ROLES[o.role] ? o.role : 'villager', RL = ROLES[role];
    const sex = o.sex || (R() < .5 ? 'f' : 'm'), age = o.age || rp(RL.age || ['young', 'adult', 'adult', 'adult', 'old']);
    const build = o.build || rp(RL.build || ['slim', 'average', 'average', 'athletic', 'heavy', 'stocky', 'muscular']);
    const skin = o.skin ?? jit(rp(SKIN), .03);
    const hair = o.hair ?? (age === 'old' ? rp([HAIR.grey, HAIR.white, HAIR.grey]) : jit(rp(Object.values(HAIR).slice(0, 7)), .04));
    const rich = RL.rich, dark = RL.dark;
    const top = o.colors?.top ?? jit(dark ? rp([0x2a2a2e, 0x3a3430, 0x2a3036]) : rich ? rp(pal[2].concat(pal[0])) : rp(pal[0]));
    const leg = o.colors?.leg ?? jit(dark ? 0x26262a : rp(pal[1]));
    const accent = o.colors?.accent ?? jit(rp(pal[2]));
    const C = { cloth: o.colors?.cloth ?? (rich ? jit(rp(pal[2])) : top), coat: jit(rp(pal[0])), cloak: jit(dark ? 0x2a2a30 : rp(pal[0].concat(pal[1]))), vest: jit(rp(pal[1].concat(pal[2]))), tabard: accent, apron: RL.apron ?? jit(rp([0xd8ccb0, 0x8a6a48, 0x5a4a3a])), pack: jit(0x6a5a40), fur: jit(rp([0x8a7a68, 0x5a4a3a, 0xd8d0c0])), hat: jit(rp(pal[1].concat([0x5a4a3a, 0x3a3430]))), leg, accent, hair };
    let pieces = [...(o.pieces || rp(NOW.has(setting) && NOWKIT[role] || RL.kit))];
    let hats = Array.isArray(RL.hats) ? RL.hats : (RL.hats[setting] || RL.hats.default || ['none']);
    const old = OLD.has(setting) && role !== 'pirate'; if (old && !o.pieces) pieces = pieces.map(p => p === 'coattails' ? (rich ? 'mantle' : 'cloak') : p);
    if (old) hats = hats.map(h => h === 'tophat' ? (setting === 'desert' ? 'turban' : 'none') : h);
    if (old && setting !== 'desert') hats = hats.map(h => h === 'wide' ? 'hood' : h); if (NOW.has(setting)) hats = hats.map(h => h === 'wide' || h === 'straw' ? 'beanie' : h === 'tophat' || h === 'kettle' ? 'none' : h);
    const hat = o.hat || rp(hats);
    if (sex === 'f' && !pieces.includes('robe') && pieces.length < 3 && R() < (NOW.has(setting) ? .12 : .45)) pieces.push('dress');
    if (hat !== 'none' && hat !== 'helmet') pieces.push(hat);
    if (sex === 'f' && !['hoodUp', 'turban', 'keffiyeh', 'kettle', 'wizard'].includes(hat) && R() < .55) pieces.push('longhair');
    else if (sex === 'f' && R() < .4) pieces.push('ponytail');
    const style = o.style || (RL.mil || pieces.includes('coattails') ? 'coat' : role === 'mechanic' && !OLD.has(setting) ? 'tee' : role === 'officeworker' || role === 'doctor' ? 'shirt' : rp(CUTS[setting] || OLDCUT)), under = o.colors?.under ?? jit(rp([0xc8c0b0, 0x2e2e32, 0x7a7468, 0x8a3a2a, 0x4a5a6a]));
    const look = { ...(style !== 'coat' && { style, under }), top, leg, skin, hair, eye: rp(EYES), hat: hat === 'helmet' ? 'helmet' : 'none', hatc: C.hat, coat: old || pieces.includes('coattails') ? 0 : +(R() < .3), beard: sex === 'm' && R() < (age === 'old' ? .55 : .3) ? 1 : 0, tash: sex === 'm' && R() < .15 ? 1 : 0,
      bun: sex === 'f' ? 1 : 0, old: age === 'old' ? 1 : 0, mil: RL.mil || 0, plain: RL.mil || RL.gear ? 0 : 1, belt: R() < .7 ? 1 : 0, scarf: R() < .15 ? accent : undefined, glove: R() < .2 ? jit(0x3a2a1e) : skin, sleeve: RL.sleeves && R() < .7 ? skin : undefined, open: old ? 0 : jit(rp([0xd8d0c0, top, 0x2a2a2e])), collar: jit(top, .1), _b: build };
    if (look.scarf === undefined) delete look.scarf; if (look.sleeve === undefined) delete look.sleeve;
    const height = (sex === 'f' ? rr(.92, 1) : rr(.96, 1.07)) * (build === 'stocky' ? .95 : 1) * (age === 'young' ? .98 : 1);
    return { role, sex, age, build, look, pieces: [...new Set(pieces)], C, height };
  }

  const api = {
    seed, setting, roles: Object.keys(ROLES), builds: Object.keys(BUILD),
    look: choose,
    /** a new person: createPerson (or createHero with hero: true) with a body, clothes and colours chosen for the role */
    person(o = {}) {
      const ch = choose(o);
      let p;
      if (o.hero && createHero) p = createHero({ style: ch.look.style || 'coat', under: ch.look.under ?? 0xb8b0a0, top: ch.look.top, leg: ch.look.leg, skin: ch.look.skin, hair: ch.look.hair, eye: ch.look.eye, beard: ch.look.beard ? rr(.4, 1) : 0, scarf: ch.look.scarf ?? null, bag: ch.pieces.includes('backpack') ? false : R() < .3, weapon: o.weapon, _b: ch.build, scale: ch.height });
      else p = createPerson({ look: ch.look, weapon: o.weapon || null, scale: ch.height });
      shape(p, BUILD[ch.build].map(v => v + rr(-.02, .02)));
      for (const n of ch.pieces) piece(p, n, ch.C);
      p.info = { role: ch.role, sex: ch.sex, age: ch.age, build: ch.build, pieces: ch.pieces }; p.root.name = ch.role; p.root.userData.role = ch.role;
      return p;
    },
    /** createHero options (clothes, skin, hair, eyes, beard) for a role: createHero(cast.heroOutfit({ role: 'ranger', sex: 'f' })) */
    heroOutfit(o = {}) { const ch = choose({ age: rp(['young', 'adult', 'adult']), ...o }); return { style: ch.look.style || 'coat', under: ch.look.under ?? 0xb8b0a0, top: ch.look.top, leg: ch.look.leg, skin: ch.look.skin, hair: ch.look.hair, eye: ch.look.eye, beard: ch.look.beard ? rr(.4, 1) : 0, scarf: R() < .4 ? ch.C.accent : null, bag: R() < .5 }; },
    /** The player dressed for THIS game: { outfit (createHero colours), wear (armor.js pieces), pieces (cast.dress extras) }.
     *  const k = cast.heroKit({ role: 'knight' }); const hero = createHero(k.outfit); wear(hero, k.wear); cast.dress(hero, k.pieces); */
    heroKit(o = {}) {
      const set = o.setting || setting, role = o.role || ({ western: 'cowboy', scifi: 'colonist', modern: 'villager', wasteland: 'outlaw' }[set] || 'adventurer');
      const outfit = this.heroOutfit({ ...o, role }), cape = () => rp(['red', 'blue', 'green', 'black', 'white', null]);
      const W = {
        knight: () => ({ head: rp(['nasal', 'great', null]), body: rp(['plate', 'mail']), arms: 'plate', legs: 'plate', feet: 'plate', cape: cape() }),
        guard: () => ({ head: 'nasal', body: rp(['mail', 'surcoat']), arms: 'leather', feet: 'leather', cape: cape() }),
        soldier: () => ({ head: 'nasal', body: 'mail', arms: 'leather', legs: 'leather', feet: 'leather' }),
        wizard: () => ({ head: rp(['mage', null]), body: rp(['wizard', 'robe']), cape: rp([null, 'blue', 'black']) }),
        priest: () => ({ head: rp(['cowl', null]), body: 'robe' }), monk: () => ({ head: 'cowl', body: 'robe' }), healer: () => ({ head: 'druid', body: 'druid' }),
        ranger: () => ({ head: rp(['ranger', null]), body: 'leather', arms: 'leather', feet: 'leather', cape: rp(['green', 'black', null]) }),
        hunter: () => ({ body: 'leather', arms: 'leather', feet: 'leather', back: 'quiver' }),
        thief: () => ({ head: rp(['cowl', 'ranger']), body: 'leather', feet: 'leather', cape: 'black' }),
        adventurer: () => rp([{ body: 'leather', arms: 'leather', feet: 'leather', cape: cape() }, { head: 'nasal', body: 'mail', feet: 'leather', cape: cape() }, { body: 'surcoat', arms: 'leather', legs: 'leather', feet: 'leather' }]),
      };
      const armoured = ['medieval', 'nordic', 'fantasy', 'highlands', 'ruins'].includes(set);
      const wear = armoured ? (W[role] || W.adventurer)() : set === 'wasteland' ? { body: 'leather', arms: 'leather', feet: 'leather' } : {};
      const P = { western: [['wide', 'vest'], ['wide', 'coattails'], ['wide', 'vest', 'bandana']], scifi: [['visor', 'pads'], ['pads', 'backpack'], ['visor', 'backpack']],
        modern: [['backpack'], ['glasses'], ['beanie'], []], desert: [['keffiyeh', 'sash'], ['turban', 'robe'], ['wide', 'sash']], tropical: [['bandana'], ['straw'], ['bandana', 'sash']],
        eastern: [['sash'], ['robe', 'sash'], ['straw', 'sash']], mediterranean: [['sash'], ['vest'], ['straw']], wasteland: [['bandana', 'backpack'], ['pads', 'bandana']] };
      return { outfit, wear, pieces: armoured ? [] : rp(P[set] || [[]]), role, setting: set };
    },
    /** n different people; roles: which roles to draw from (default: the setting's ordinary folk) */
    crowd(n, { roles = ['villager', 'villager', 'farmer', 'merchant', 'elder', 'guard', 'innkeeper'], weapon = null } = {}) {
      return Array.from({ length: n }, () => api.person({ role: rp(roles), weapon }));
    },
    /** add clothing pieces to any person (createPerson or createHero) */
    /** take pieces off again (all cast pieces, or only the names given) */
    undress(p, names = null) { const gone = []; p.root.traverse(o => { if (o.userData.castPiece && (!names || names.includes(o.userData.castPiece))) gone.push(o); }); for (const o of gone) o.parent.remove(o); return p; },
    /** Wearable clothes for THIS setting, as inventory items (slots head, body, cape like the armour in GEAR). Put them in ITEMS, LOOT and shops:
     *  export const ITEMS = { ...GEAR, ...cast.clothesItems() };   then   inv.onChange(() => { wearGear(hero, inv, ITEMS); cast.wearClothes(hero, inv, ITEMS); }) */
    clothesItems(set = setting) {
      const it = (name, slot, piece, armor, tier, icon, color) => ({ name, slot, clothes: piece, tier, icon, stats: { armor }, ...(color && { color }) });
      const all = {
        widehat: it('Wide-brim hat', 'head', 'wide', 1, 'common', 'helmet', '#6a4a2a'), tophat: it('Top hat', 'head', 'tophat', 1, 'fine', 'helmet', '#2a2a2a'), strawhat: it('Straw hat', 'head', 'straw', 1, 'common', 'helmet', '#c8a860'),
        turban: it('Turban', 'head', 'turban', 1, 'common', 'cloth', '#e0d8c0'), keffiyeh: it('Keffiyeh', 'head', 'keffiyeh', 1, 'common', 'cloth', '#d8d0c0'), beanie: it('Wool beanie', 'head', 'beanie', 1, 'common', 'cloth', '#4a5a6a'),
        bandana: it('Bandana', 'head', 'bandana', 1, 'common', 'cloth', '#8a2a22'), visor: it('Visor', 'head', 'visor', 3, 'fine', 'helmet', '#5a8aa0'), hood: it('Travel hood', 'head', 'hoodUp', 2, 'common', 'cloth', '#4a3a2a'), crown: it('Crown', 'head', 'crown', 1, 'rare', 'coin', '#d8a840'),
        vest: it('Leather vest', 'body', 'vest', 3, 'common', 'cloth', '#6a4a2a'), longcoat: it('Long coat', 'body', 'coattails', 4, 'fine', 'cloth', '#3a3028'), labcoat: it('Lab coat', 'body', 'labcoat', 1, 'common', 'cloth', '#e8e8e8'),
        robe: it('Robe', 'body', 'robe', 2, 'common', 'cloth', '#5a4a8a'), overalls: it('Overalls', 'body', 'overalls', 2, 'common', 'cloth', '#3a4a6a'), pads: it('Armor pads', 'body', 'pads', 7, 'fine', 'shield', '#4a4a50'), tabard: it('Tabard', 'body', 'tabard', 3, 'fine', 'cloth', '#7a1a1a'),
        cloak: it('Cloak', 'cape', 'cloak', 2, 'common', 'cloth', '#3a3a40'), mantle: it('Mantle', 'cape', 'mantle', 1, 'fine', 'cloth', '#6a2a2a'), backpack: it('Backpack', 'cape', 'backpack', 0, 'common', 'chest', '#5a4a30'), sash: it('Sash', 'cape', 'sash', 1, 'common', 'cloth', '#c84a2a'),
      };
      const pick = { western: ['widehat', 'tophat', 'bandana', 'vest', 'longcoat', 'sash', 'backpack'], scifi: ['visor', 'beanie', 'pads', 'labcoat', 'overalls', 'backpack'], modern: ['beanie', 'bandana', 'overalls', 'labcoat', 'longcoat', 'backpack'],
        desert: ['turban', 'keffiyeh', 'widehat', 'robe', 'vest', 'sash', 'cloak'], tropical: ['strawhat', 'bandana', 'vest', 'sash', 'backpack'], eastern: ['strawhat', 'robe', 'sash', 'vest', 'cloak'], mediterranean: ['strawhat', 'vest', 'sash', 'cloak', 'robe'],
        wasteland: ['bandana', 'hood', 'pads', 'longcoat', 'backpack', 'cloak'] }[set] || ['hood', 'widehat', 'strawhat', 'crown', 'tabard', 'robe', 'vest', 'cloak', 'mantle', 'backpack'];
      return Object.fromEntries(pick.map(id => [id, all[id]]));
    },
    /** wear the clothes items that are in the inventory's gear slots (others come off); next to armor.js wearGear for the armour */
    wearClothes(p, inv, items, colors = {}) { const want = Object.values(inv.gear || {}).map(g => g && items[g.id]).filter(it => it?.clothes);
      api.undress(p); for (const it of want) { const c = it.color ? parseInt(it.color.slice(1), 16) : null; api.dress(p, [it.clothes], { ...(c != null && { cloth: c, accent: c, coat: c, cloak: c, hat: c }), ...colors }); } return p; },
    dress(p, pieces, colors = {}) { const c = choose({ role: 'villager' }).C; Object.assign(c, colors); for (const n of pieces) piece(p, n, c); return p; },
    /** reshape any person's body: a build name or [chest, waist, belly, hips, arms, thighs, calves] */
    reshape(p, build) { shape(p, Array.isArray(build) ? build : BUILD[build] || BUILD.average); return p; },
  };
  return api;
}
