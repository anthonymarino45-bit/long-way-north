// inventory.js: a complete inventory and gear screen: bag, hotbar, gear slots around a turning 3D character, stats, crafting, chests, tooltips.
// Drag or click to move, right click = half / one, Shift+click = quick move or wear, double click = use or wear, drop outside = throw away.
//   import { Inventory, createInventoryScreen } from './lib/skills/inventory.js';
//   const ITEMS = {
//     wood:   { name: 'Wood', icon: 'wood', stack: 64 },                                         // pictures are realistic by themselves, by id or icon name; pic: 'ore' picks another ready one, image: your own (photo, blockIcon)
//     sword:  { name: 'Iron sword', icon: 'sword', tier: 'rare', slot: 'hand', stats: { damage: 12 }, desc: 'Keeps its edge.' },   // slot = which gear slot it goes in
//     helmet: { name: 'Helmet', icon: 'helmet', tier: 'fine', slot: 'head', stats: { armor: 4 } },
//     apple:  { name: 'Apple', icon: 'apple', stack: 16, use: () => { player.heal(20); return true; } },   // return true: one is used up
//   };
//   const inv = new Inventory({ items: ITEMS, size: 27, hotbar: 9, gear: ['head', 'body', 'legs', 'feet', 'hand', 'offhand'] });
//   inv.add('wood', 5) -> how many did NOT fit   inv.count('wood') inv.remove('wood', 2) inv.equip('sword') inv.stats().armor   inv.held -> item id in the selected hotbar slot   inv.useHeld()
//   const screen = createInventoryScreen(ui, inv, { key: 'KeyI', model: () => createPerson({ look: 'hero' }), stats: { damage: ['Damage', 'sword'], armor: ['Armor', 'shield'] }, recipes: [{ makes: 'sword', count: 1, needs: { wood: 1, iron: 2 } }],
//     onDrop: (id, n) => spawnPickup(id, n), onGear: (slot, id) => showOnHero(slot, id) });      // it also makes the hotbar (keys 1-9 and the wheel)
//   Chest: const chest = new Inventory({ items: ITEMS, size: 18, hotbar: 0 }); chest.add('apple', 3); screen.openChest(chest, 'Old chest');
//   Save: localStorage.setItem('save', JSON.stringify(inv)); inv.load(JSON.parse(localStorage.getItem('save')))
//   ui.playing is false while it is open, so the game waits. For a game that keeps running, test screen.isOpen instead and only ignore the controls.
import * as THREE from 'three';
import { icon, TIERS, realItems } from './icons.js';

export const GEAR = { head: ['Head', 'helmet'], body: ['Body', 'armor'], legs: ['Legs', 'cloth'], feet: ['Feet', 'boots'], hand: ['Weapon', 'sword'], offhand: ['Off hand', 'shield'], ring: ['Ring', 'ring'], neck: ['Neck', 'amulet'], back: ['Back', 'bag'], gloves: ['Gloves', 'gloves'], arms: ['Arms', 'gloves'], cape: ['Cape', 'cape'] };

export class Inventory {
  constructor({ items, size = 27, hotbar = 9, gear = [] }) {
    realItems(items); this.items = items; this.size = size; this.hotbar = hotbar; this.slots = new Array(hotbar + size).fill(null); // the first slots are the hotbar; a slot is null or { id, n }
    this.gear = Object.fromEntries(gear.map(g => [g, null])); this.selected = 0; this.listeners = new Set();
  }
  onChange(fn) { this.listeners.add(fn); }
  changed() { for (const f of this.listeners) f(this); }
  item(id) { return this.items[id] || { name: id, icon: 'crate' }; }
  max(id) { const it = this.item(id); return it.stack ?? (it.slot ? 1 : 64); }
  count(id) { return this.slots.reduce((t, s) => t + (s?.id === id ? s.n : 0), 0); }
  has(needs) { return Object.entries(needs).every(([id, n]) => this.count(id) >= n); }
  add(id, n = 1) {
    if (!this.items[id]) console.warn(`inventory: no item '${id}'`);
    const m = this.max(id);
    for (const s of this.slots) if (n > 0 && s?.id === id && s.n < m) { const k = Math.min(n, m - s.n); s.n += k; n -= k; }
    const worn = this.item(id).slot, from = worn && worn !== 'hand' ? this.hotbar : 0, all = this.slots.length;   // armour, clothes and shields go in the bag; the hotbar is for weapons and things to use (worn pieces land there only when the bag is full)
    for (let q = 0; q < all && n > 0; q++) { const i = (q + from) % all; if (!this.slots[i]) { const k = Math.min(n, m); this.slots[i] = { id, n: k }; n -= k; } }
    this.changed(); return n;
  }
  /** put something in the bag: true when all of it fitted (add gives the number that did NOT fit) */
  give(id, n = 1) { return this.add(id, n) === 0; }
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) { const s = this.slots[i]; if (s?.id !== id) continue; const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.slots[i] = null; }
    this.changed(); return true;
  }
  fits(slot, id) { const want = this.item(id).slot; return !!want && (want === slot || slot.replace(/\d+$/, '') === want); } // 'ring1' and 'ring2' both take a 'ring'
  equip(id) {
    const at = this.slots.findIndex(s => s?.id === id); if (at < 0) return false;
    const all = Object.keys(this.gear).filter(g => this.fits(g, id)), g = all.find(k => !this.gear[k]) || all[0]; if (!g) return false;
    const old = this.gear[g]; this.gear[g] = { id, n: 1 }; const s = this.slots[at]; if (--s.n <= 0) this.slots[at] = old; else if (old) this.add(old.id);
    this.changed(); return true;
  }
  unequip(slot) { const s = this.gear[slot]; if (!s || this.slots.every(Boolean)) return false; this.gear[slot] = null; this.add(s.id); return true; }
  stats() { const out = {}; for (const s of Object.values(this.gear)) if (s) for (const [k, v] of Object.entries(this.item(s.id).stats || {})) out[k] = (out[k] || 0) + v; return out; }
  canCraft(r) { return this.has(r.needs); }
  craft(r) { if (!this.canCraft(r)) return false; const back = JSON.stringify(this.slots); for (const [id, n] of Object.entries(r.needs)) this.remove(id, n); if (this.add(r.makes, r.count || 1)) { this.slots = JSON.parse(back); this.changed(); return false; } return true; } // no room: nothing is used
  sort() { // hotbar stays as it is
    const all = {}; for (let i = this.hotbar; i < this.slots.length; i++) { const s = this.slots[i]; if (s) all[s.id] = (all[s.id] || 0) + s.n; this.slots[i] = null; }
    let i = this.hotbar; for (const id of Object.keys(this.items).concat(Object.keys(all).filter(k => !this.items[k]))) for (let n = all[id] || 0; n > 0; n -= this.max(id)) this.slots[i++] = { id, n: Math.min(n, this.max(id)) };
    this.changed();
  }
  get held() { return this.hotbar ? this.slots[this.selected]?.id || null : null; }
  select(i) { this.selected = (i + this.hotbar) % this.hotbar; this.changed(); }
  useSlot(i) { const s = this.slots[i]; if (!s) return false; const it = this.item(s.id); if (it.use) { if (it.use(this) === true) { if (--s.n <= 0) this.slots[i] = null; this.changed(); } return true; } return it.slot ? this.equip(s.id) : false; }
  useHeld() { return this.useSlot(this.selected); }
  toJSON() { return { slots: this.slots, gear: this.gear, selected: this.selected }; }
  load(d) { if (!d) return; this.slots = this.slots.map((_, i) => d.slots?.[i] || null); for (const g in this.gear) this.gear[g] = d.gear?.[g] || null; this.selected = d.selected || 0; this.changed(); }
}

const CSS = `
.ki { display: flex; gap: calc(var(--u) * 1.4); align-items: flex-start; } .ki h3 { margin: 0 0 .5em; font-size: .95em; color: var(--dim); font-weight: 700; display: flex; justify-content: space-between; align-items: center; } .ki-col { display: flex; flex-direction: column; gap: calc(var(--u) * .9); }
.ki-grid { display: grid; gap: calc(var(--u) * .28); --s: clamp(34px, calc(var(--u) * 2.9), 64px); } .ki-slot { position: relative; width: var(--s); height: var(--s); display: grid; place-items: center; background: rgba(128,128,128,.13); border: 1px solid var(--line); border-radius: calc(var(--r) * .7); cursor: pointer; touch-action: none; } .ki-slot:hover { border-color: var(--a); background: rgba(128,128,128,.26); } .ki-slot svg, .ki-slot img { width: 70%; height: 70%; object-fit: contain; pointer-events: none; } .ki-slot b { position: absolute; right: .25em; bottom: 0; font-size: .85em; color: #fff; text-shadow: 0 0 3px #000, 0 0 3px #000, 0 1px 2px #000; pointer-events: none; } .ki-slot[data-t] { box-shadow: inset 0 0 0 1px var(--t), inset 0 -.7em 1em -.4em var(--t); } .ki-slot.ok { border-color: #6fce6f; box-shadow: inset 0 0 .8em rgba(111,206,111,.55); } .ki-slot.no { opacity: .35; } .ki-slot.sel { outline: 2px solid var(--a); outline-offset: -1px; } .ki-ghost { opacity: .22; filter: grayscale(1); }
.ki-doll { display: grid; grid-template-columns: auto minmax(9em, 13em) auto; gap: calc(var(--u) * .5); } .ki-doll canvas { width: 100%; height: 100%; min-height: calc(var(--u) * 14); display: block; border-radius: var(--r); background: radial-gradient(circle at 50% 45%, rgba(160,160,160,.3), rgba(0,0,0,.18)); cursor: grab; } .ki-side { display: flex; flex-direction: column; justify-content: space-between; gap: calc(var(--u) * .28); }
.ki-stats { display: grid; grid-template-columns: auto 1fr auto; gap: .3em .6em; align-items: center; } .ki-stats svg { width: 1.3em; height: 1.3em; } .ki-stats b { font-variant-numeric: tabular-nums; } .ki-mini { font: inherit; font-size: .85em; color: var(--ink); background: rgba(128,128,128,.18); border: 1px solid var(--line); border-radius: calc(var(--r) * .6); padding: .15em .6em; cursor: pointer; }
.ki-rec { display: flex; flex-direction: column; gap: .35em; max-height: calc(var(--u) * 21); overflow: auto; width: calc(var(--u) * 13.5); } .ki-r { display: flex; align-items: center; gap: .6em; text-align: left; font: inherit; color: var(--ink); background: rgba(128,128,128,.13); border: 1px solid var(--line); border-radius: calc(var(--r) * .7); padding: .4em .6em; cursor: pointer; } .ki-r:hover { border-color: var(--a); } .ki-r:disabled { opacity: .5; cursor: default; } .ki-r svg, .ki-r img { width: 2em; height: 2em; object-fit: contain; flex: none; } .ki-r small { display: block; color: var(--dim); } .ki-r small i { font-style: normal; color: #e66a5c; }
.ki-tip, .ki-hand { position: fixed; z-index: 60; pointer-events: none; } .ki-tip { max-width: 17em; padding: .6em .8em; background: var(--solid); border: 1px solid var(--t, var(--line)); border-radius: var(--r); box-shadow: 0 .5em 1.5em rgba(0,0,0,.5); } .ki-tip strong { color: var(--t, var(--ink)); display: block; } .ki-tip small { color: var(--dim); display: block; } .ki-tip .up { color: #6fce6f; } .ki-tip .dn { color: #e66a5c; } .ki-hand { width: 46px; height: 46px; transform: translate(-50%, -50%) scale(1.1); display: grid; place-items: center; filter: drop-shadow(0 4px 6px rgba(0,0,0,.6)); } .ki-hand svg, .ki-hand img { width: 100%; height: 100%; object-fit: contain; } .ki-hand b { position: absolute; right: 0; bottom: -2px; color: #fff; text-shadow: 0 0 3px #000, 0 0 3px #000; }
@media (max-width: 760px) { .ki { flex-direction: column; } }`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createInventoryScreen(ui, inv, { key = 'KeyI', title = 'Inventory', model = null, stats = {}, recipes = [], columns = 9, hotbar = true, onDrop = null, onGear = null, onCraft = null } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const panel = ui.panel({ title, icon: 'bag', width: 'max-content' }), root = ui.root, pic = id => { const it = inv.item(id); return it.image ? `<img src="${esc(it.image)}" alt="">` : icon(it.icon || 'crate', { color: it.color }); }, tier = id => { const t = inv.item(id).tier; return t ? TIERS[t] || t : ''; };
  if (!Object.keys(inv.gear).length && (model || Object.values(inv.items).some(i => i.slot))) for (const g of new Set(['head', 'body', 'arms', 'legs', 'feet', 'cape', 'hand', 'offhand', ...Object.values(inv.items).map(i => i.slot).filter(Boolean)])) inv.gear[g] = null; // the player always has gear slots
  let chest = null, hand = null, from = null, downAt = null, lastClick = 0, lastSlot = null, doll = null;
  const tip = document.createElement('div'), ghost = document.createElement('div'); tip.className = 'ki-tip'; ghost.className = 'ki-hand'; tip.hidden = ghost.hidden = true; root.append(tip, ghost);
  // A place is { box: Inventory, i } for a slot or { gear: 'head' }.
  const get = p => p.gear ? inv.gear[p.gear] : p.box.slots[p.i], put = (p, s) => { if (p.gear) { const was = inv.gear[p.gear]?.id; inv.gear[p.gear] = s; if (was !== s?.id) onGear?.(p.gear, s?.id || null); } else p.box.slots[p.i] = s; };
  const place = e => { const d = e?.closest?.('.ki-slot'); return !d || !panel.el.contains(d) ? null : d.dataset.g ? { gear: d.dataset.g, el: d } : { box: d.dataset.b === 'c' ? chest : inv, i: +d.dataset.i, el: d }; };
  const same = (a, b) => a && b && a.gear === b.gear && a.box === b.box && a.i === b.i;
  const slotHTML = (s, attr, extra = '', empty = '') => `<div class="ki-slot${extra}" ${attr}${s && tier(s.id) ? ` data-t style="--t:${tier(s.id)}"` : ''}>${s ? pic(s.id) + (s.n > 1 ? `<b>${s.n}</b>` : '') : empty}</div>`;
  const grid = (box, b, a, z, sel) => `<div class="ki-grid" style="grid-template-columns:repeat(${columns},var(--s))">${box.slots.slice(a, z).map((s, k) => slotHTML(s, `data-b="${b}" data-i="${a + k}"`, sel && a + k === inv.selected ? ' sel' : '')).join('')}</div>`;
  const gearSlot = g => { const d = GEAR[g.replace(/\d+$/, '')] || [g, 'crate']; return slotHTML(inv.gear[g], `data-g="${g}" aria-label="${esc(d[0])}"`, '', `<span class="ki-ghost">${icon(d[1], { size: 26 })}</span>`); };

  function layout() {
    const g = Object.keys(inv.gear), half = Math.ceil(g.length / 2), S = Object.keys(stats);
    panel.el.querySelector('h2').lastChild.textContent = chest ? chest.title || 'Chest' : title;
    panel.body.innerHTML = `<div class="ki">${!chest && g.length ? `<div class="ki-col"><div class="ki-doll"><div class="ki-side ki-grid" data-k="l"></div><div class="ki-view"></div><div class="ki-side ki-grid" data-k="r"></div></div><div class="ki-stats"></div></div>` : ''}<div class="ki-col">${chest ? '<div><h3>Inside <button class="ki-mini" data-all>Take all (R)</button></h3><div class="ki-chest"></div></div>' : ''}<div><h3>Bag <button class="ki-mini" data-sort>Sort</button></h3><div class="ki-bag"></div></div>${inv.hotbar ? '<div><h3>Hotbar</h3><div class="ki-hot"></div></div>' : ''}</div>${!chest && recipes.length ? '<div><h3>Crafting</h3><div class="ki-rec"></div></div>' : ''}</div>`;
    const v = panel.body.querySelector('.ki-view'); if (v && model) { doll ||= makeDoll(model); v.append(doll.canvas); } else if (v) v.remove();
    panel.body.querySelector('[data-sort]').onclick = () => inv.sort(); const all = panel.body.querySelector('[data-all]'); if (all) all.onclick = takeAll;
    if (S.length === 0) panel.body.querySelector('.ki-stats')?.remove();
    draw();
    function q(s) { return panel.body.querySelector(s); }
    layout.draw = draw; function draw() {
      if (q('[data-k=l]')) { q('[data-k=l]').innerHTML = g.slice(0, half).map(gearSlot).join(''); q('[data-k=r]').innerHTML = g.slice(half).map(gearSlot).join(''); }
      const t = inv.stats(); if (q('.ki-stats')) q('.ki-stats').innerHTML = S.map(k => `${icon(stats[k][1] || 'star')}<span>${esc(stats[k][0])}</span><b>${t[k] || 0}</b>`).join('');
      if (chest) q('.ki-chest').innerHTML = grid(chest, 'c', 0, chest.slots.length);
      q('.ki-bag').innerHTML = grid(inv, 'i', inv.hotbar, inv.slots.length); if (inv.hotbar) q('.ki-hot').innerHTML = grid(inv, 'i', 0, inv.hotbar, true);
      if (q('.ki-rec')) { const box = q('.ki-rec'), y = box.scrollTop; box.innerHTML = recipes.map((r, i) => `<button class="ki-r" data-r="${i}" ${inv.canCraft(r) ? '' : 'disabled'}>${pic(r.makes)}<span>${esc(inv.item(r.makes).name)}${(r.count || 1) > 1 ? ' x' + r.count : ''}<small>${Object.entries(r.needs).map(([id, n]) => { const c = inv.count(id), s = `${Math.min(c, 999)}/${n} ${esc(inv.item(id).name)}`; return c < n ? `<i>${s}</i>` : s; }).join(', ')}</small></span></button>`).join(''); box.scrollTop = y; for (const b of box.children) b.onclick = () => { const r = recipes[b.dataset.r]; if (inv.craft(r)) { ui.toast(`Made ${inv.item(r.makes).name}`, { icon: inv.item(r.makes).icon }); onCraft?.(r); } else ui.toast('The bag is full', { icon: 'warning' }); }; }
      if (hand) for (const d of panel.body.querySelectorAll('[data-g]')) d.classList.add(inv.fits(d.dataset.g, hand.id) ? 'ok' : 'no');
    }
  }
  const refresh = () => { if (panel.isOpen) layout.draw?.(); };
  const say = () => { inv.changed(); chest?.changed(); refresh(); };
  const hold = s => { hand = s && s.n > 0 ? s : null; ghost.hidden = !hand; if (hand) ghost.innerHTML = pic(hand.id) + (hand.n > 1 ? `<b>${hand.n}</b>` : ''); tip.hidden = true; };
  // Puts n of what is in the hand into a place; swaps when something else is there.
  function drop(p, n = hand.n) {
    const there = get(p); if (p.gear && !inv.fits(p.gear, hand.id)) return;
    const m = p.gear ? 1 : inv.max(hand.id); n = Math.min(n, hand.n);
    if (!there) { const k = Math.min(n, m); put(p, { id: hand.id, n: k }); hold({ id: hand.id, n: hand.n - k }); }
    else if (there.id === hand.id && there.n < m) { const k = Math.min(n, m - there.n); there.n += k; hold({ id: hand.id, n: hand.n - k }); }
    else if (there.id !== hand.id && hand.n <= m) { put(p, hand); hold(there); }
    say();
  }
  function quick(p) { // Shift+click
    const s = get(p); if (!s) return;
    const into = (box, a, z) => { const m = inv.max(s.id); for (let i = a; i < z && s.n; i++) { const o = box.slots[i]; if (o?.id === s.id && o.n < m) { const k = Math.min(s.n, m - o.n); o.n += k; s.n -= k; } } for (let i = a; i < z && s.n; i++) if (!box.slots[i]) { box.slots[i] = { id: s.id, n: s.n }; s.n = 0; } if (!s.n) put(p, null); };
    if (p.gear) into(inv, inv.hotbar, inv.slots.length); else if (chest) p.box === chest ? into(inv, 0, inv.slots.length) : into(chest, 0, chest.slots.length);
    else { const g = Object.keys(inv.gear).filter(k => inv.fits(k, s.id)), k = g.find(x => !inv.gear[x]) || g[0]; if (k) { const old = inv.gear[k]; put({ gear: k }, { id: s.id, n: 1 }); if (--s.n <= 0) put(p, old); else if (old) inv.add(old.id); } else p.i < inv.hotbar ? into(inv, inv.hotbar, inv.slots.length) : into(inv, 0, inv.hotbar); }
    say();
  }
  // Everything out of the chest into the bag; what does not fit stays inside.
  function takeAll() {
    if (!chest) return; giveBack(); let got = 0, left = 0; chest.slots.forEach((s, i) => { if (!s) return; const n = inv.add(s.id, s.n); got += s.n - n; left += n; chest.slots[i] = n ? { id: s.id, n } : null; });
    say(); if (left) ui.toast('Your bag is full', { icon: 'bag' }); else if (got) panel.close();
  }
  const giveBack = () => { if (!hand) return; const s = hand; hold(null); const left = inv.add(s.id, s.n); if (left) onDrop?.(s.id, left); };
  panel.body.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('pointerdown', e => {
    if (!panel.isOpen) return; e.inPanel = panel.el.contains(e.target); const p = place(e.target); if (!p) return; e.preventDefault(); downAt = p;
    if (e.shiftKey && !hand) { quick(p); downAt = null; return; }
    const now = performance.now();
    if (e.button === 0 && same(p, lastSlot) && now - lastClick < 320) { // double click: into the bag or into the open chest; without a chest: wear, take off or use
      lastClick = 0; if (hand && from && same(p, from) && !get(p)) { put(p, hand); hold(null); }
      if (chest) { const n = get(p)?.n || 0; if (n) { quick(p); if ((get(p)?.n || 0) === n) ui.toast(p.box === chest ? 'Your bag is full' : 'No room in here', { icon: 'bag' }); } }
      else if (p.gear) inv.unequip(p.gear) && onGear?.(p.gear, null); else if (p.box === inv && !hand) { const before = Object.fromEntries(Object.entries(inv.gear).map(([k, v]) => [k, v?.id])); inv.useSlot(p.i); for (const k in inv.gear) if (inv.gear[k]?.id !== before[k]) onGear?.(k, inv.gear[k]?.id || null); }
      downAt = null; say(); return;
    }
    lastClick = now; lastSlot = p;
    if (hand) { drop(p, e.button === 2 ? 1 : hand.n); from = null; downAt = null; return; }
    const s = get(p); if (!s) return; from = p; const n = e.button === 2 ? Math.ceil(s.n / 2) : s.n; s.n -= n; const id = s.id; if (!s.n) put(p, null); hold({ id, n }); ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; say();
  });
  addEventListener('pointerup', e => {
    if (!panel.isOpen || !hand || !downAt) return; const p = place(document.elementFromPoint(e.clientX, e.clientY)); const was = downAt; downAt = null;
    if (p && !same(p, was)) drop(p, e.button === 2 ? 1 : hand.n); // dragged to another slot
    else if (!p && !panel.el.contains(document.elementFromPoint(e.clientX, e.clientY))) { if (onDrop) { const s = hand; hold(null); onDrop(s.id, s.n); say(); } else { giveBack(); say(); } }
  });
  addEventListener('pointerdown', e => { if (panel.isOpen && hand && !e.inPanel) { // slots are redrawn while being clicked, so ask where the click began
    if (onDrop) { const s = hand; hold(null); onDrop(s.id, s.n); } else giveBack(); say(); } });
  addEventListener('pointermove', e => {
    if (!panel.isOpen) return; ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    const p = place(e.target), s = p && get(p); if (hand || !p || (!s && !p.gear)) { tip.hidden = true; return; }
    const it = s && inv.item(s.id), g = it?.slot && Object.keys(inv.gear).find(k => inv.fits(k, s.id)), worn = g && inv.gear[g] && !p.gear ? inv.item(inv.gear[g].id).stats || {} : null;
    const keys = it ? [...new Set([...Object.keys(it.stats || {}), ...Object.keys(worn || {})])] : [];
    tip.style.setProperty('--t', s && tier(s.id) || 'var(--line)'); if (s && !tier(s.id)) tip.style.removeProperty('--t');
    tip.innerHTML = s ? `<strong>${esc(it.name)}</strong>${it.slot ? `<small>${esc((GEAR[it.slot] || [it.slot])[0])}</small>` : ''}${keys.map(k => { const v = it.stats?.[k] || 0, d = worn ? v - (worn[k] || 0) : 0; return `<div>${esc(stats[k]?.[0] || k)} ${v}${d ? ` <span class="${d > 0 ? 'up' : 'dn'}">(${d > 0 ? '+' : ''}${d})</span>` : ''}</div>`; }).join('')}${it.desc ? `<small>${esc(it.desc)}</small>` : ''}${chest ? `<small>Double click to ${p.box === chest ? 'take' : 'put inside'}</small>` : it.use ? '<small>Double click to use</small>' : it.slot && !p.gear ? '<small>Double click to wear</small>' : ''}` : `<small>${esc((GEAR[p.gear.replace(/\d+$/, '')] || [p.gear])[0])}</small>`;
    tip.hidden = false; tip.style.left = Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.min(e.clientY + 16, innerHeight - tip.offsetHeight - 8) + 'px';
  });
  panel.onClose = () => { giveBack(); tip.hidden = true; chest = null; doll?.stop(); screen.onClose?.(); };
  const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  // ---------- hotbar ----------
  let hot = null;
  if (hotbar && inv.hotbar) {
    hot = ui.hotbar(Array.from({ length: inv.hotbar }, () => ({}))); hot.set && inv.onChange(drawHot); drawHot();
    addEventListener('keydown', e => { const m = /^Digit([1-9])$/.exec(e.code); if (m && +m[1] <= inv.hotbar && ui.state === 'playing' && !typing()) inv.select(+m[1] - 1); });
    addEventListener('wheel', e => { if (ui.playing) inv.select(inv.selected + Math.sign(e.deltaY)); }, { passive: true });
  }
  function drawHot() { for (let i = 0; i < inv.hotbar; i++) { const s = inv.slots[i], it = s && inv.item(s.id); hot.set(i, s ? { icon: it.icon, image: it.image, tint: it.color, count: s.n > 1 ? s.n : undefined } : {}); } if (hot.index !== inv.selected) hot.select(inv.selected); }
  inv.onChange(refresh);
  addEventListener('keydown', e => { if (e.repeat || typing()) return; if (e.code === 'KeyR' && chest && panel.isOpen) { e.preventDefault(); takeAll(); return; } if (e.code === key || (key === 'KeyI' && e.code === 'Tab')) { e.preventDefault(); if (panel.isOpen) panel.close(); else if (ui.state === 'playing') screen.open(); } });
  const screen = { panel, hotbar: hot, get isOpen() { return panel.isOpen; }, open() { if (panel.isOpen) return; panel.open(); layout(); doll?.start(); }, close: () => panel.close(), toggle() { panel.isOpen ? panel.close() : screen.open(); }, openChest(box, name = 'Chest') { if (panel.isOpen) panel.close(); chest = box; chest.title = name; panel.open(); layout(); }, /** the character in the middle; change what it wears from onGear */ get doll() { return doll?.model || null; } };
  if (model) { doll = makeDoll(model); }
  return screen;
}

// The turning character. It has its own small renderer that only works while the screen is open.
function makeDoll(make) {
  const m = make(), obj = m.root || m; if (obj.parent) throw new Error('createInventoryScreen: model must make a NEW person for the picture, e.g. model: () => createHero(k.outfit). You gave one that is already in the game: it would vanish from there.');
  const canvas = document.createElement('canvas'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .05, 60), holder = new THREE.Group(); let r = null, on = false, last = 0, yaw = .35, drag = null;
  scene.add(holder, new THREE.HemisphereLight(0xf0f4ff, 0x9a8a78, 2.6)); const key = new THREE.DirectionalLight(0xfff2dd, 3.2), rim = new THREE.DirectionalLight(0x9dbcff, 2.4); key.position.set(2, 3, 4); rim.position.set(-3, 3, -3); scene.add(key, rim); holder.add(obj);
  obj.position.set(0, 0, 0); m.update?.(.016); const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()); if (!(size.y > 0 && size.y < 50)) { size.set(.8, 1.8, .5); mid.set(0, .9, 0); }
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (drag !== null) { yaw += (e.clientX - drag) * .012; drag = e.clientX; } }); canvas.addEventListener('pointerup', () => { drag = null; });
  const frame = t => {
    if (!on) return; requestAnimationFrame(frame); const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (!r) { r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.toneMapping = THREE.ACESFilmicToneMapping; const sky = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), ball = (c, s, x, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.BackSide })); o.position.set(x, y, z); sky.add(o); if (x || y) o.material.side = THREE.FrontSide; }; ball([.16, .17, .2], 20, 0, 0, 0); ball([5, 4.6, 4], 4, 6, 8, 8); ball([2, 2.4, 3.2], 3, -9, 5, -5); ball([.5, .4, .3], 8, 0, -16, 0); scene.environment = pm.fromScene(sky, .03).texture; scene.environmentIntensity = .7; pm.dispose(); } // something for steel to mirror
    const pr = Math.min(devicePixelRatio, 2); if (canvas.width !== Math.round(w * pr)) { r.setPixelRatio(pr); r.setSize(w, h, false); cam.aspect = w / h; const half = Math.tan(cam.fov * Math.PI / 360), d = Math.max(size.y * .56 / half, Math.max(size.x, size.z) * .62 / half / cam.aspect); cam.position.set(0, mid.y + size.y * .06, d + size.z / 2); cam.lookAt(0, mid.y, 0); cam.updateProjectionMatrix(); }
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; holder.rotation.y = yaw; m.update?.(dt); r.render(scene, cam);
  };
  return { canvas, model: m, start() { if (!on) { on = true; requestAnimationFrame(frame); } }, stop() { on = false; } };
}
