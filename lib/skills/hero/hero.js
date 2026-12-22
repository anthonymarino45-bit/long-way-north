// The most detailed realistic person: real face, hair and beard strands, sculpted hands, folded jacket, stitched gear, laced boots. Use it for the player or one important person.
//   import { createHero } from './lib/skills/hero/hero.js';
//   const hero = createHero({ ...colours });  scene.add(hero.root);   // with no options the look is picked for this game (see OUTFIT)          // instead of createPerson(): the same calls (update, setMotion, play, setWeapon, hand, root), works with Fighter and CharacterController
//   createHero({ top: 0x3c4a3a, leg: 0x2c2c30, scarf: null, skin: 0xbd8d72, hair: 0x6b4a2a, eye: 0x5a7040, beard: 0, bag: false })     // colours; scarf: null = none; beard 0..1; bag = satchel and strap
//   createHero({ style: 'hoodie', top: 0x4a5a48 })   the cut of the clothes: tee hoodie jacket (open, `under` = the shirt's colour) flannel shirt sweater (stripe: colour) tunic (medieval) coat (1800s and war games ONLY)
//   createHero({ detail: 'portrait' })                        // 1.5 million triangles: only for a close-up or a menu, never in a running game
// It builds itself in 3-4 seconds once for each different set of options. Distance detail is automatic. Hands close by themselves round anything added to hero.hand('R').
// To change the body: head.js (face), limbs.js (hands, boots), materials.js (skin, hair, cloth shaders), body.js (clothes and gear; 50 KB, so search in it instead of reading it whole).
import * as THREE from 'three';
import { createPerson } from '../../ember3d/people.js';
import { clothTex } from '../../ember3d/real/human.js';
import { heroMaterials } from './materials.js';
import { DETAIL, heroGeometry } from './body.js';

// The look when a game gives none: picked once per game (from its folder), so the hero is the same every time that game loads but
// different from game to game. Never the old brown jacket for everyone. Choose the hero's look yourself, or dress them with wear() (armor.js).
const seedOf = t => { let h = 2166136261; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
function defaultOutfit() {
  let s = seedOf(typeof location !== 'undefined' ? location.pathname.replace(/[^/]*$/, '') : 'x'); const R = () => ((s = Math.imul(s ^ s >>> 15, 2246822507) + 0x6D2B79F5 >>> 0) % 10007) / 10007, P = a => a[Math.floor(R() * a.length)];
 return { style: P(['tee', 'hoodie', 'jacket', 'flannel', 'sweater', 'shirt', 'tunic']), under: P([0xb8b0a0, 0x2a2a2e, 0x7a7468, 0x8a3a2a]), top: P([0x7a2a22, 0x2a3a5a, 0x3a5a3a, 0x8a6a3a, 0x5a2a4a, 0x4a5a6a, 0x2a4a4a, 0x6a4a2a, 0x3a3a3e, 0x8a3a1a, 0x5a6a2a]), leg: P([0x3a3028, 0x2a2a30, 0x4a3a2a, 0x2e3a2e, 0x4a4440]),
    scarf: R() < .4 ? P([0x7a2620, 0x2a4a6a, 0xc8b890, 0x3a5a3a]) : null, skin: P([0xf0d0b8, 0xe0b898, 0xc89878, 0xbd8d72, 0xa06a4a, 0x8a5a3a, 0x6a4028, 0x4a2c1c]),
    hair: P([0x1a1410, 0x2b1a10, 0x5a3a20, 0x8a5a2a, 0xc89a58, 0xe0c890, 0x8a2a10, 0x9a958c]), eye: P([0x5a7a8a, 0x5a4030, 0x3a6a4a, 0x2a2018, 0x4a6aa0]), beard: P([0, 0, 0, .4, 1]), bag: R() < .5 };
}
export const OUTFIT = defaultOutfit();
const done = {};
/** The same thing createPerson() gives: root, update(dt), setMotion, play, setWeapon... */
export function createHero(o = {}) {
  o = { ...OUTFIT, ...o }; const portrait = o.detail === 'portrait', key = JSON.stringify(o), p = createPerson({ look: 'hero', weapon: o.weapon || null, scale: o.scale || 1 }), c = p.char;
  const m = done[key] ||= { g: Object.fromEntries((portrait ? ['portrait'] : ['hi', 'mid', 'lo']).map(q => [q, heroGeometry({ ...o, q: DETAIL[q] })])), mat: heroMaterials(o, clothTex()) };
  c.gg = portrait ? { hi: m.g.portrait, mid: m.g.portrait, lo: m.g.portrait } : m.g; c.mesh.geometry = c.gg.hi; const hide = new THREE.MeshBasicMaterial({ visible: false }), mats = c.mesh.material = [...m.mat, hide, hide, hide, hide]; c.mesh.scale.setScalar(1);
  const pose = c.pose.bind(c); // stands upright, and the hands close round what they hold
  c.pose = (s, dt) => { s.waiting = !s.aim && !s.crouch; pose(s, dt); [['haL', 6], ['haR', 7]].forEach(([n, i]) => { const grip = !!c.wt || c.spd > (mats[i] === hide ? 2.1 : 2.7) || c.b[n].children.length > 0; mats[i] = grip ? hide : m.mat[2]; mats[i + 2] = grip ? m.mat[2] : hide; }); };
  p.update(.001); return p;
}
