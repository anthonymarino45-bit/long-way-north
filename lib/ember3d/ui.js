// Ember3D · ui.js — polished game UI in plain DOM + CSS (no frameworks, no image files):
//   Inventory        data model: stackable items, slot limit, weight, events
//   InventoryUI      grid panel (Tab/I), item icons drawn on canvas, tooltips, drag to reorder, use/drop
//   Hotbar           1-9 quick slots shown at the bottom of the screen
//   Crafting         recipes checked against an Inventory; CraftingUI panel with ingredients and timers
//   DialogueBox      typewriter text boxes with speaker name, portrait colour, choices (branching dialogue)
//   Toasts           "+3 Bandage" style pickup / notification pop-ups
//   Prompt           "[E] Pick up Ammo" interaction hint
// Every panel pauses nothing by itself: check ui.isOpen() and skip gameplay input while a panel is open.
// Usage:
//   import { Inventory, InventoryUI, Hotbar, Crafting, CraftingUI, DialogueBox, Toasts, Prompt, defineItems } from './lib/ember3d/ui.js';
//   defineItems({
//     scrap:   { name: 'Scrap Metal', icon: 'scrap',   color: '#9aa0a6', stack: 20, weight: 0.5, desc: 'Bent metal. Useful for crafting.' },
//     cloth:   { name: 'Cloth',       icon: 'cloth',   color: '#d8c8a8', stack: 20 },
//     bandage: { name: 'Bandage',     icon: 'bandage', color: '#f0f0f0', stack: 10, use: ctx => ctx.hp.heal(30) },
//   });
//   const inv = new Inventory({ slots: 24 });             inv.add('scrap', 5);
//   const invUI = new InventoryUI(inv, { key: 'Tab', context: { hp } });   // context is passed to item.use(ctx)
//   const crafting = new Crafting(inv, [{ id: 'bandage', makes: { bandage: 1 }, needs: { cloth: 2 }, time: 1.5 }]);
//   const craftUI = new CraftingUI(crafting, { key: 'KeyC' });
//   const talk = new DialogueBox();
//   await talk.say('Survivor', 'You made it! The bridge is out.', { color: '#e0a040' });
//   const pick = await talk.ask('Survivor', 'Will you help us?', ['Sure', 'What is in it for me?']);  // -> index
//   const toasts = new Toasts();  toasts.show('+2 Cloth', '#d8c8a8');
//   const prompt = new Prompt();  prompt.show('E', 'Search car');  prompt.hide();
//   // every frame: crafting.update(dt);  and skip player input while UI.isOpen()

// ---------------- shared styles ----------------
const CSS = `
.e3ui, .e3ui * { box-sizing: border-box; }
.e3ui { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #ece7dc; user-select: none; }
.e3-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(.96); opacity: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(34,32,28,.97), rgba(22,21,19,.97)); border: 1px solid rgba(255,235,200,.14);
  border-radius: 14px; box-shadow: 0 24px 70px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.05); padding: 18px 20px 20px;
  transition: opacity .16s, transform .16s; z-index: 50; min-width: 360px; }
.e3-panel.open { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }
.e3-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
.e3-title { font-size: 15px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #f3d9a4; }
.e3-sub { font-size: 12px; color: #a39b8c; }
.e3-grid { display: grid; gap: 6px; }
.e3-slot { position: relative; width: 58px; height: 58px; border-radius: 9px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
  display: flex; align-items: center; justify-content: center; transition: background .1s, border-color .1s, transform .1s; cursor: pointer; }
.e3-slot:hover { background: rgba(255,220,160,.09); border-color: rgba(255,210,140,.35); }
.e3-slot.sel { border-color: #f0b85a; box-shadow: 0 0 0 1px #f0b85a inset; }
.e3-slot.drag-over { transform: scale(1.06); border-color: #f0b85a; }
.e3-slot canvas { width: 40px; height: 40px; pointer-events: none; filter: drop-shadow(0 2px 2px rgba(0,0,0,.5)); }
.e3-count { position: absolute; right: 5px; bottom: 3px; font-size: 12px; font-weight: 700; text-shadow: 0 1px 2px #000; }
.e3-key { position: absolute; left: 5px; top: 3px; font-size: 10px; color: #a39b8c; }
.e3-tip { position: fixed; z-index: 60; pointer-events: none; max-width: 240px; padding: 10px 12px; border-radius: 9px; background: rgba(16,15,13,.97);
  border: 1px solid rgba(255,235,200,.16); box-shadow: 0 10px 30px rgba(0,0,0,.5); font-size: 12px; line-height: 1.45; opacity: 0; transition: opacity .1s; }
.e3-tip b { display: block; font-size: 13px; color: #f3d9a4; margin-bottom: 3px; }
.e3-tip i { display: block; color: #8f887a; font-style: normal; margin-top: 5px; }
.e3-btn { font: inherit; font-size: 13px; font-weight: 600; color: #1d1a15; background: linear-gradient(#f3c879, #d99a3a); border: 0; border-radius: 8px;
  padding: 8px 14px; cursor: pointer; box-shadow: 0 2px 0 #8a5a1a; transition: filter .1s, transform .05s; }
.e3-btn:hover { filter: brightness(1.08); } .e3-btn:active { transform: translateY(1px); box-shadow: 0 1px 0 #8a5a1a; }
.e3-btn:disabled { filter: grayscale(1) brightness(.6); cursor: default; }
.e3-btn.ghost { background: rgba(255,255,255,.06); color: #ece7dc; box-shadow: none; border: 1px solid rgba(255,255,255,.12); }
.e3-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.08); overflow: hidden; }
.e3-bar > div { height: 100%; width: 0; background: linear-gradient(90deg, #d99a3a, #f3c879); }
.e3-hotbar { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); display: flex; gap: 6px; padding: 6px; border-radius: 12px;
  background: rgba(20,19,17,.72); border: 1px solid rgba(255,255,255,.08); z-index: 20; }
.e3-hotbar .e3-slot { width: 50px; height: 50px; } .e3-hotbar canvas { width: 34px; height: 34px; }
.e3-recipes { display: flex; flex-direction: column; gap: 6px; max-height: 340px; overflow: auto; width: 230px; padding-right: 4px; }
.e3-recipe { display: flex; align-items: center; gap: 10px; padding: 7px 9px; border-radius: 9px; cursor: pointer; border: 1px solid transparent; }
.e3-recipe:hover { background: rgba(255,255,255,.05); } .e3-recipe.sel { background: rgba(240,184,90,.12); border-color: rgba(240,184,90,.45); }
.e3-recipe.no { opacity: .45; } .e3-recipe canvas { width: 30px; height: 30px; }
.e3-detail { width: 260px; display: flex; flex-direction: column; gap: 10px; }
.e3-need { display: flex; align-items: center; gap: 8px; font-size: 13px; } .e3-need canvas { width: 24px; height: 24px; }
.e3-need .have { margin-left: auto; font-weight: 700; } .e3-need .have.no { color: #e06a5a; } .e3-need .have.ok { color: #9ccf7a; }
.e3-dialog { position: fixed; left: 50%; bottom: 96px; transform: translate(-50%, 20px); width: min(760px, 92vw); opacity: 0; pointer-events: none; z-index: 55;
  transition: opacity .2s, transform .2s; display: flex; gap: 16px; padding: 18px 22px; border-radius: 14px;
  background: linear-gradient(180deg, rgba(30,28,25,.95), rgba(18,17,15,.96)); border: 1px solid rgba(255,235,200,.14); box-shadow: 0 20px 60px rgba(0,0,0,.55); }
.e3-dialog.open { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.e3-portrait { flex: none; width: 64px; height: 64px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 800;
  color: rgba(0,0,0,.55); box-shadow: inset 0 -6px 12px rgba(0,0,0,.25); }
.e3-speaker { font-size: 13px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 6px; }
.e3-text { font-size: 17px; line-height: 1.5; min-height: 52px; }
.e3-choices { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
.e3-choice { text-align: left; font: inherit; font-size: 15px; color: #ece7dc; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1);
  border-radius: 8px; padding: 8px 12px; cursor: pointer; transition: background .1s, border-color .1s, padding .1s; }
.e3-choice:hover, .e3-choice.sel { background: rgba(240,184,90,.14); border-color: rgba(240,184,90,.5); padding-left: 16px; }
.e3-choice .n { color: #f0b85a; font-weight: 700; margin-right: 8px; }
.e3-next { position: absolute; right: 18px; bottom: 12px; font-size: 12px; color: #a39b8c; animation: e3blink 1.1s infinite; }
@keyframes e3blink { 50% { opacity: .3; } }
.e3-toasts { position: fixed; right: 22px; top: 50%; display: flex; flex-direction: column; gap: 6px; z-index: 40; pointer-events: none; }
.e3-toast { display: flex; align-items: center; gap: 8px; padding: 7px 12px 7px 9px; border-radius: 9px; background: rgba(20,19,17,.85);
  border-left: 3px solid #f0b85a; font-size: 14px; font-weight: 600; animation: e3in .25s ease-out; transition: opacity .4s, transform .4s; }
.e3-toast canvas { width: 22px; height: 22px; }
@keyframes e3in { from { opacity: 0; transform: translateX(30px); } }
.e3-prompt { position: fixed; left: 50%; top: 62%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 8px 14px;
  border-radius: 10px; background: rgba(20,19,17,.8); font-size: 15px; z-index: 30; opacity: 0; transition: opacity .15s; pointer-events: none; }
.e3-prompt kbd { font: inherit; font-weight: 800; font-size: 13px; min-width: 26px; text-align: center; padding: 3px 7px; border-radius: 6px; background: #ece7dc; color: #1d1a15; box-shadow: 0 2px 0 #8f887a; }
.e3-close { font-size: 11px; color: #8f887a; }
`;
let styled = false;
function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
function div(cls, parent, html) { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; if (parent) parent.appendChild(d); return d; }
function root() { style(); let r = document.getElementById('e3ui'); if (!r) { r = div('e3ui'); r.id = 'e3ui'; document.body.appendChild(r); } return r; }

// ---------------- items and icons ----------------
export const ITEMS = {};
export function defineItems(defs) { for (const [id, d] of Object.entries(defs)) ITEMS[id] = { id, name: id, icon: 'box', color: '#c8b890', stack: 10, weight: 0, desc: '', ...d }; }
const item = id => ITEMS[id] || { id, name: id, icon: 'box', color: '#c8b890', stack: 99, weight: 0, desc: '' };

// Icons are drawn with canvas paths, so items need no image files. Shapes: ammo, bandage, medkit, scrap, cloth, wood, nails,
// can, water, gear, battery, fuel, knife, bat, gun, rifle, shotgun, key, herb, rope, tape, box (fallback), and any emoji/letter.
const iconCache = new Map();
export function itemIcon(id, size = 64) {
  const it = item(id), key = it.icon + it.color + size;
  if (iconCache.has(key)) return cloneCanvas(iconCache.get(key));
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.scale(size / 64, size / 64);
  const col = it.color, dark = shade(col, -0.35), light = shade(col, 0.3);
  g.lineJoin = g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.55)';
  const fillStroke = (fill) => { g.fillStyle = fill; g.fill(); g.stroke(); };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const grad = (y0, y1, a = light, b = col) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr; };
  switch (it.icon) {
    case 'ammo': for (let i = 0; i < 3; i++) { const x = 14 + i * 13; rr(x, 22, 10, 30, 2); fillStroke(grad(22, 52, '#e8c26a', '#a87a28')); g.beginPath(); g.moveTo(x, 22); g.quadraticCurveTo(x + 5, 6, x + 10, 22); fillStroke(grad(8, 22, '#e0a070', '#9a5a30')); } break;
    case 'bandage': g.save(); g.translate(32, 32); g.rotate(-0.6); rr(-24, -10, 48, 20, 6); fillStroke(grad(-10, 10, '#ffffff', '#d8d4c8')); g.fillStyle = '#c8b8a0'; rr(-8, -10, 16, 20, 2); g.fill(); g.restore(); break;
    case 'medkit': rr(8, 16, 48, 36, 6); fillStroke(grad(16, 52, '#f06050', '#a02020')); g.fillStyle = '#fff'; g.fillRect(28, 22, 8, 24); g.fillRect(20, 30, 24, 8); rr(24, 10, 16, 8, 3); g.stroke(); break;
    case 'scrap': g.beginPath(); g.moveTo(10, 40); g.lineTo(22, 14); g.lineTo(38, 22); g.lineTo(54, 12); g.lineTo(50, 44); g.lineTo(30, 52); g.closePath(); fillStroke(grad(12, 52)); g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.moveTo(22, 24); g.lineTo(40, 40); g.stroke(); break;
    case 'cloth': g.beginPath(); g.moveTo(10, 18); g.quadraticCurveTo(32, 8, 54, 18); g.lineTo(50, 50); g.quadraticCurveTo(32, 58, 12, 48); g.closePath(); fillStroke(grad(10, 54)); g.strokeStyle = dark; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(16, 24 + i * 9); g.quadraticCurveTo(32, 18 + i * 9, 48, 24 + i * 9); g.stroke(); } break;
    case 'wood': for (let i = 0; i < 3; i++) { rr(8, 14 + i * 13, 48, 11, 4); fillStroke(grad(14 + i * 13, 25 + i * 13, '#c08a50', '#7a4e24')); } break;
    case 'nails': for (let i = 0; i < 4; i++) { g.save(); g.translate(18 + i * 9, 32); g.rotate(-0.3 + i * 0.2); g.fillStyle = '#b8bcc2'; g.fillRect(-1.5, -18, 3, 34); g.strokeRect(-1.5, -18, 3, 34); rr(-5, -21, 10, 4, 1); fillStroke('#d0d4d8'); g.restore(); } break;
    case 'can': rr(16, 12, 32, 42, 5); fillStroke(grad(12, 54, '#d8dce0', '#8a9096')); g.fillStyle = col; g.fillRect(16, 22, 32, 20); g.strokeRect(16, 22, 32, 20); break;
    case 'water': g.beginPath(); g.moveTo(26, 8); g.lineTo(38, 8); g.lineTo(38, 16); g.quadraticCurveTo(48, 20, 48, 30); g.lineTo(48, 52); g.quadraticCurveTo(48, 56, 44, 56); g.lineTo(20, 56); g.quadraticCurveTo(16, 56, 16, 52); g.lineTo(16, 30); g.quadraticCurveTo(16, 20, 26, 16); g.closePath(); fillStroke(grad(8, 56, '#bfe4ff', '#3a8ac8')); break;
    case 'gear': g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 18 : 24; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.closePath(); fillStroke(grad(8, 56)); g.beginPath(); g.arc(32, 32, 7, 0, 7); fillStroke(dark); break;
    case 'battery': rr(12, 18, 38, 28, 4); fillStroke(grad(18, 46, '#4a4a4a', '#1a1a1a')); g.fillStyle = col; g.fillRect(14, 20, 14, 24); rr(50, 26, 5, 12, 1); fillStroke('#888'); break;
    case 'fuel': rr(14, 14, 36, 42, 5); fillStroke(grad(14, 56)); rr(36, 6, 10, 10, 2); fillStroke(dark); g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 22); g.lineTo(44, 48); g.moveTo(44, 22); g.lineTo(20, 48); g.stroke(); break;
    case 'knife': g.save(); g.translate(32, 32); g.rotate(-0.8); g.beginPath(); g.moveTo(-4, -26); g.quadraticCurveTo(8, -10, 4, 6); g.lineTo(-4, 6); g.closePath(); fillStroke(grad(-26, 6, '#f0f4f8', '#9aa0a8')); rr(-6, 6, 12, 22, 3); fillStroke('#3a2a1a'); g.restore(); break;
    case 'bat': g.save(); g.translate(32, 32); g.rotate(-0.8); g.beginPath(); g.moveTo(-3, 28); g.lineTo(-7, -20); g.quadraticCurveTo(0, -30, 7, -20); g.lineTo(3, 28); g.closePath(); fillStroke(grad(-28, 28, '#d8a060', '#8a5a2a')); g.restore(); break;
    case 'gun': rr(10, 20, 40, 12, 3); fillStroke('#3a3e44'); g.beginPath(); g.moveTo(16, 30); g.lineTo(28, 30); g.lineTo(24, 52); g.lineTo(12, 52); g.closePath(); fillStroke('#2a2c30'); break;
    case 'rifle': rr(4, 26, 56, 8, 2); fillStroke('#3a3e44'); g.beginPath(); g.moveTo(4, 30); g.lineTo(4, 42); g.lineTo(16, 34); g.closePath(); fillStroke('#2a2c30'); rr(26, 32, 7, 16, 2); fillStroke('#2a2c30'); rr(22, 20, 16, 6, 2); fillStroke('#1a1a1a'); break;
    case 'shotgun': rr(4, 24, 58, 7, 2); fillStroke('#4a4e54'); rr(26, 30, 18, 7, 2); fillStroke('#7a4e24'); g.beginPath(); g.moveTo(4, 28); g.lineTo(2, 42); g.lineTo(18, 34); g.closePath(); fillStroke('#7a4e24'); break;
    case 'key': g.beginPath(); g.arc(20, 32, 11, 0, 7); fillStroke(grad(20, 44, '#f8e08a', '#b8902a')); g.fillStyle = '#b8902a'; g.fillRect(30, 29, 26, 6); g.fillRect(46, 35, 4, 8); g.fillRect(52, 35, 4, 6); g.beginPath(); g.arc(20, 32, 4, 0, 7); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill(); break;
    case 'herb': g.strokeStyle = '#2a4a1a'; g.beginPath(); g.moveTo(32, 56); g.lineTo(32, 18); g.stroke(); for (const [x, y, r] of [[22, 22, -0.7], [42, 28, 0.7], [24, 38, -0.6], [40, 44, 0.6], [32, 12, 0]]) { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.ellipse(0, 0, 6, 11, 0, 0, 7); g.fillStyle = grad(-10, 10, '#9cd86a', '#3a7a2a'); g.fill(); g.restore(); } break;
    case 'rope': g.lineWidth = 6; g.strokeStyle = dark; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(32, 32, 22 - i * 6, 14 - i * 4, 0, 0, 7); g.stroke(); } g.lineWidth = 3; g.strokeStyle = col; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(32, 32, 22 - i * 6, 14 - i * 4, 0, 0, 7); g.stroke(); } break;
    case 'tape': g.beginPath(); g.arc(32, 32, 22, 0, 7); fillStroke(grad(10, 54, '#c8ccd0', '#7a8088')); g.beginPath(); g.arc(32, 32, 10, 0, 7); g.fillStyle = '#3a3020'; g.fill(); g.stroke(); break;
    case 'box': rr(12, 16, 40, 36, 4); fillStroke(grad(16, 52)); g.strokeStyle = dark; g.beginPath(); g.moveTo(12, 28); g.lineTo(52, 28); g.moveTo(32, 16); g.lineTo(32, 28); g.stroke(); break;
    default: g.font = '40px system-ui, "Segoe UI Emoji"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(it.icon, 32, 35);
  }
  iconCache.set(key, c);
  return cloneCanvas(c);
}
function cloneCanvas(c) { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); return d; }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255; const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(r)},${f(gg)},${f(b)})`; }

// ---------------- open-panel bookkeeping ----------------
const openPanels = new Set();
export const UI = {
  isOpen: () => openPanels.size > 0,             // true while any panel or dialogue is open: skip gameplay input
  closeAll() { for (const p of [...openPanels]) p.close(); },
};
function trackOpen(panel, open) {
  if (open) { openPanels.add(panel); if (document.pointerLockElement) document.exitPointerLock(); } else openPanels.delete(panel);
}

// ---------------- inventory model ----------------
export class Inventory {
  constructor({ slots = 24, maxWeight = Infinity } = {}) {
    this.slots = Array(slots).fill(null); this.maxWeight = maxWeight; this.listeners = [];
  }
  onChange(fn) { this.listeners.push(fn); return this; }
  emit() { for (const f of this.listeners) f(this); }
  count(id) { return this.slots.reduce((n, s) => n + (s && s.id === id ? s.n : 0), 0); }
  has(id, n = 1) { return this.count(id) >= n; }
  get weight() { return this.slots.reduce((w, s) => w + (s ? item(s.id).weight * s.n : 0), 0); }
  // Adds as many as fit; returns how many were added.
  add(id, n = 1) {
    const it = item(id);
    const want = it.weight ? Math.max(0, Math.min(n, Math.floor((this.maxWeight - this.weight) / it.weight + 1e-9))) : n;
    let left = want;
    for (const s of this.slots) if (left > 0 && s && s.id === id && s.n < it.stack) { const k = Math.min(left, it.stack - s.n); s.n += k; left -= k; }
    for (let i = 0; i < this.slots.length && left > 0; i++) if (!this.slots[i]) { const k = Math.min(left, it.stack); this.slots[i] = { id, n: k }; left -= k; }
    const added = want - left;
    if (added > 0) this.emit();
    return added;
  }
  // Removes n (from the last stacks first); returns false and removes nothing if there are not enough.
  remove(id, n = 1) {
    if (!this.has(id, n)) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) { const s = this.slots[i]; if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.slots[i] = null; } }
    this.emit(); return true;
  }
  move(from, to) { if (from === to) return; const a = this.slots[from], b = this.slots[to];
    if (a && b && a.id === b.id) { const st = item(a.id).stack, k = Math.min(a.n, st - b.n); b.n += k; a.n -= k; if (!a.n) this.slots[from] = null; }
    else { this.slots[from] = b; this.slots[to] = a; }
    this.emit(); }
  use(index, ctx) { const s = this.slots[index]; if (!s) return false; const it = item(s.id); if (!it.use) return false; if (it.use(ctx, it) === false) return false; if (it.consume !== false) this.remove(s.id, 1); return true; }
  toJSON() { return this.slots; }
  load(slots) { this.slots = slots.map(s => s && { ...s }); this.emit(); }
}

// ---------------- inventory panel ----------------
export class InventoryUI {
  constructor(inv, { key = 'Tab', title = 'Inventory', columns = 6, context = {}, onDrop = null } = {}) {
    Object.assign(this, { inv, context, onDrop });
    const r = root();
    this.el = div('e3-panel', r);
    this.el.innerHTML = `<div class="e3-head"><div class="e3-title">${title}</div><div class="e3-sub"></div></div><div class="e3-grid" style="grid-template-columns: repeat(${columns}, 58px)"></div>
      <div class="e3-head" style="margin:12px 0 0"><span class="e3-close">${keyName(key)} to close · click to use · right-click to drop · drag to move</span></div>`;
    this.grid = this.el.querySelector('.e3-grid'); this.sub = this.el.querySelector('.e3-sub');
    this.tip = div('e3-tip', r);
    inv.onChange(() => this.render());
    if (key) addEventListener('keydown', e => { if (e.code === key) { e.preventDefault(); this.toggle(); } else if (e.code === 'Escape' && this.isOpen) this.close(); });
    this.render();
  }
  get isOpen() { return this.el.classList.contains('open'); }
  open() { this.el.classList.add('open'); trackOpen(this, true); this.render(); }
  close() { this.el.classList.remove('open'); this.tip.style.opacity = 0; trackOpen(this, false); }
  toggle() { this.isOpen ? this.close() : this.open(); }
  render() {
    this.grid.replaceChildren();
    this.sub.textContent = isFinite(this.inv.maxWeight) ? `${this.inv.weight.toFixed(1)} / ${this.inv.maxWeight} kg` : `${this.inv.slots.filter(Boolean).length} / ${this.inv.slots.length}`;
    this.inv.slots.forEach((s, i) => {
      const slot = div('e3-slot', this.grid);
      if (s) { slot.appendChild(itemIcon(s.id)); if (s.n > 1) div('e3-count', slot, s.n); slot.draggable = true; }
      slot.onmouseenter = e => this.showTip(s, e); slot.onmousemove = e => this.moveTip(e); slot.onmouseleave = () => this.tip.style.opacity = 0;
      slot.onclick = () => { if (s && this.inv.use(i, this.context)) this.tip.style.opacity = 0; };
      slot.oncontextmenu = e => { e.preventDefault(); if (!s) return; this.inv.remove(s.id, s.n); this.onDrop?.(s.id, s.n); };
      slot.ondragstart = e => { e.dataTransfer.setData('text/plain', String(i)); this.tip.style.opacity = 0; };
      slot.ondragover = e => { e.preventDefault(); slot.classList.add('drag-over'); };
      slot.ondragleave = () => slot.classList.remove('drag-over');
      slot.ondrop = e => { e.preventDefault(); this.inv.move(+e.dataTransfer.getData('text/plain'), i); };
    });
  }
  showTip(s, e) {
    if (!s) return;
    const it = item(s.id);
    this.tip.innerHTML = `<b>${it.name}${s.n > 1 ? ' ×' + s.n : ''}</b>${it.desc || ''}${it.use ? '<i>Click to use</i>' : ''}${it.weight ? `<i>${(it.weight * s.n).toFixed(1)} kg</i>` : ''}`;
    this.tip.style.opacity = 1; this.moveTip(e);
  }
  moveTip(e) { this.tip.style.left = e.clientX + 16 + 'px'; this.tip.style.top = e.clientY + 12 + 'px'; }
}

// ---------------- hotbar ----------------
// Shows the first `size` inventory slots; number keys 1..size use them (or call onSelect instead).
export class Hotbar {
  constructor(inv, { size = 5, context = {}, onSelect = null, keys = true } = {}) {
    Object.assign(this, { inv, size, context, onSelect }); this.selected = 0;
    this.el = div('e3-hotbar', root());
    inv.onChange(() => this.render()); this.render();
    if (keys) addEventListener('keydown', e => { const m = /^Digit([1-9])$/.exec(e.code); if (m && +m[1] <= size && !UI.isOpen()) this.activate(+m[1] - 1); });
  }
  activate(i) { this.selected = i; if (this.onSelect) this.onSelect(i, this.inv.slots[i]); else this.inv.use(i, this.context); this.render(); }
  render() {
    this.el.replaceChildren();
    for (let i = 0; i < this.size; i++) {
      const s = this.inv.slots[i], slot = div('e3-slot' + (i === this.selected && this.onSelect ? ' sel' : ''), this.el);
      div('e3-key', slot, i + 1);
      if (s) { slot.appendChild(itemIcon(s.id)); if (s.n > 1) div('e3-count', slot, s.n); }
      slot.onclick = () => this.activate(i);
    }
  }
}

// ---------------- crafting ----------------
// recipe: { id, name?, makes: { itemId: n }, needs: { itemId: n }, tools?: [itemId] (kept), time?: seconds, unlocked?: bool }
export class Crafting {
  constructor(inv, recipes = []) { this.inv = inv; this.recipes = recipes; this.queue = []; this.listeners = []; }
  onChange(fn) { this.listeners.push(fn); return this; }
  emit() { for (const f of this.listeners) f(this); }
  canCraft(r, times = 1) {
    if (r.unlocked === false) return false;
    for (const [id, n] of Object.entries(r.needs || {})) if (!this.inv.has(id, n * times)) return false;
    for (const id of r.tools || []) if (!this.inv.has(id)) return false;
    return true;
  }
  // Takes the ingredients now; the result arrives after r.time seconds (call update(dt) every frame).
  craft(r) {
    if (typeof r === 'string') r = this.recipes.find(x => x.id === r);
    if (!r || !this.canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.needs || {})) this.inv.remove(id, n);
    this.queue.push({ r, t: 0, time: r.time || 0 });
    if (!r.time) this.update(0);
    this.emit(); return true;
  }
  update(dt) {
    if (!this.queue.length) return;
    const job = this.queue[0]; job.t += dt;
    if (job.t >= job.time) {
      this.queue.shift();
      for (const [id, n] of Object.entries(job.r.makes)) this.inv.add(id, n);
      this.onCrafted?.(job.r);
      this.emit();
    } else this.emit();
  }
  get progress() { const j = this.queue[0]; return j ? (j.time ? j.t / j.time : 1) : 0; }
}

export class CraftingUI {
  constructor(crafting, { key = 'KeyC', title = 'Crafting' } = {}) {
    this.c = crafting; this.sel = 0;
    const r = root();
    this.el = div('e3-panel', r);
    this.el.innerHTML = `<div class="e3-head"><div class="e3-title">${title}</div><div class="e3-sub"></div></div>
      <div style="display:flex; gap:16px"><div class="e3-recipes"></div><div class="e3-detail"></div></div>
      <div class="e3-head" style="margin:12px 0 0"><span class="e3-close">${keyName(key)} to close</span></div>`;
    this.list = this.el.querySelector('.e3-recipes'); this.detail = this.el.querySelector('.e3-detail'); this.sub = this.el.querySelector('.e3-sub');
    crafting.onChange(() => this.isOpen && this.renderProgress());
    crafting.inv.onChange(() => this.isOpen && this.render());
    if (key) addEventListener('keydown', e => { if (e.code === key) { e.preventDefault(); this.toggle(); } else if (e.code === 'Escape' && this.isOpen) this.close(); });
  }
  get isOpen() { return this.el.classList.contains('open'); }
  open() { this.el.classList.add('open'); trackOpen(this, true); this.render(); }
  close() { this.el.classList.remove('open'); trackOpen(this, false); }
  toggle() { this.isOpen ? this.close() : this.open(); }
  render() {
    const rs = this.c.recipes.filter(r => r.unlocked !== false);
    this.sub.textContent = `${rs.filter(r => this.c.canCraft(r)).length} craftable`;
    this.list.replaceChildren();
    rs.forEach((r, i) => {
      const out = Object.keys(r.makes)[0], ok = this.c.canCraft(r);
      const row = div('e3-recipe' + (i === this.sel ? ' sel' : '') + (ok ? '' : ' no'), this.list);
      row.appendChild(itemIcon(out)); div('', row, `<div style="font-weight:600">${r.name || item(out).name}</div><div class="e3-sub">${Object.values(r.makes)[0] > 1 ? '×' + Object.values(r.makes)[0] : ''}</div>`);
      row.onclick = () => { this.sel = i; this.render(); };
    });
    const r = rs[this.sel]; this.detail.replaceChildren(); if (!r) return;
    const out = Object.keys(r.makes)[0], it = item(out);
    const head = div('', this.detail); head.style.cssText = 'display:flex;gap:12px;align-items:center';
    const big = itemIcon(out); big.style.cssText = 'width:52px;height:52px'; head.appendChild(big);
    div('', head, `<div style="font-size:16px;font-weight:700;color:#f3d9a4">${r.name || it.name}</div><div class="e3-sub">${it.desc || ''}</div>`);
    div('e3-sub', this.detail, 'REQUIRES');
    for (const [id, n] of Object.entries(r.needs || {})) {
      const have = this.c.inv.count(id), row = div('e3-need', this.detail);
      row.appendChild(itemIcon(id)); div('', row, item(id).name); div('have ' + (have >= n ? 'ok' : 'no'), row, `${have}/${n}`);
    }
    for (const id of r.tools || []) { const row = div('e3-need', this.detail); row.appendChild(itemIcon(id)); div('', row, item(id).name + ' <span class="e3-sub">(tool)</span>'); div('have ' + (this.c.inv.has(id) ? 'ok' : 'no'), row, this.c.inv.has(id) ? '✓' : '✗'); }
    this.bar = div('e3-bar', this.detail, '<div></div>');
    const btn = document.createElement('button'); btn.className = 'e3-btn'; btn.textContent = r.time ? `Craft (${r.time}s)` : 'Craft';
    btn.disabled = !this.c.canCraft(r); btn.onclick = () => this.c.craft(r); this.detail.appendChild(btn);
    this.renderProgress();
  }
  renderProgress() { if (this.bar) this.bar.firstChild.style.width = Math.round(this.c.progress * 100) + '%'; }
}

// ---------------- dialogue ----------------
export class DialogueBox {
  constructor({ speed = 45, advanceKeys = ['Space', 'Enter', 'KeyE'] } = {}) {
    this.speed = speed; this.keys = advanceKeys;
    this.el = div('e3-dialog', root());
    this.el.innerHTML = `<div class="e3-portrait"></div><div style="flex:1;min-width:0"><div class="e3-speaker"></div><div class="e3-text"></div><div class="e3-choices"></div></div><div class="e3-next">▼</div>`;
    this.portrait = this.el.querySelector('.e3-portrait'); this.speaker = this.el.querySelector('.e3-speaker'); this.text = this.el.querySelector('.e3-text');
    this.choicesEl = this.el.querySelector('.e3-choices'); this.next = this.el.querySelector('.e3-next');
    this.onKey = null;
    addEventListener('keydown', e => this.onKey?.(e));
    this.el.addEventListener('click', () => this.onKey?.({ code: this.keys[0], preventDefault() {} }));
  }
  get isOpen() { return this.el.classList.contains('open'); }
  close() { this.el.classList.remove('open'); trackOpen(this, false); this.onKey = null; }
  setSpeaker(name, { color = '#c8a060', initial } = {}) {
    this.speaker.textContent = name || ''; this.speaker.style.color = color;
    this.portrait.style.display = name ? '' : 'none'; this.portrait.style.background = `linear-gradient(160deg, ${color}, ${shade(color, -0.45)})`;
    this.portrait.textContent = initial ?? (name || '?')[0].toUpperCase();
  }
  // Show a line with a typewriter effect; resolves when the player advances. Keeps the box open for the next line;
  // call close() (or use conversation()) when done.
  say(name, line, opts = {}) {
    this.el.classList.add('open'); trackOpen(this, true);
    this.setSpeaker(name, opts); this.choicesEl.replaceChildren(); this.next.style.display = 'none';
    return new Promise(resolve => {
      let i = 0, done = false; this.text.textContent = '';
      const timer = setInterval(() => { i++; this.text.textContent = line.slice(0, i); if (i >= line.length) finish(); }, 1000 / this.speed);
      const finish = () => { clearInterval(timer); this.text.textContent = line; done = true; this.next.style.display = ''; };
      this.onKey = e => {
        if (!this.keys.includes(e.code)) return; e.preventDefault?.();
        if (!done) finish(); else { this.onKey = null; resolve(); }
      };
    });
  }
  // Ask a question with choices; resolves with the chosen index. Number keys, arrows + Enter, or click.
  async ask(name, line, choices, opts = {}) {
    this.el.classList.add('open'); trackOpen(this, true);
    this.setSpeaker(name, opts); this.next.style.display = 'none'; this.text.textContent = line; this.choicesEl.replaceChildren();
    return new Promise(resolve => {
      let sel = 0;
      const btns = choices.map((c, i) => { const b = document.createElement('button'); b.className = 'e3-choice'; b.innerHTML = `<span class="n">${i + 1}.</span>${c}`; b.onclick = ev => { ev.stopPropagation(); pick(i); }; b.onmouseenter = () => mark(i); this.choicesEl.appendChild(b); return b; });
      const mark = i => { sel = i; btns.forEach((b, k) => b.classList.toggle('sel', k === i)); };
      const pick = i => { this.onKey = null; this.choicesEl.replaceChildren(); resolve(i); };
      mark(0);
      this.onKey = e => {
        const m = /^Digit([1-9])$/.exec(e.code);
        if (m && +m[1] <= choices.length) return pick(+m[1] - 1);
        if (e.code === 'ArrowDown' || e.code === 'KeyS') mark((sel + 1) % choices.length);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') mark((sel + choices.length - 1) % choices.length);
        else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault?.(); pick(sel); }
      };
    });
  }
  // Run a whole branching conversation. script: { start: node, nodeId: { speaker, text, color?, choices?: [{ text, next, action? }], next?, action? } }
  // Returns the id of the last node. Example:
  //   await talk.conversation({ start: 'hi', hi: { speaker: 'Mara', text: 'Got any bandages?', choices: [ { text: 'Here.', next: 'thanks', action: () => inv.remove('bandage') }, { text: 'No.', next: 'bye' } ] },
  //                             thanks: { speaker: 'Mara', text: 'Bless you.' }, bye: { speaker: 'Mara', text: 'Figures.' } });
  async conversation(script) {
    let id = script.start, last = id;
    while (id && script[id]) {
      const n = script[id]; last = id; n.action?.();
      if (n.choices?.length) { const i = await this.ask(n.speaker, n.text, n.choices.map(c => c.text), n); const c = n.choices[i]; c.action?.(); id = c.next; }
      else { await this.say(n.speaker, n.text, n); id = n.next; }
    }
    this.close(); return last;
  }
}

// ---------------- toasts and prompts ----------------
export class Toasts {
  constructor() { this.el = div('e3-toasts', root()); }
  show(text, color = '#f0b85a', { icon = null, seconds = 2.2 } = {}) {
    const t = div('e3-toast', this.el); t.style.borderLeftColor = color;
    if (icon) t.appendChild(itemIcon(icon)); div('', t, text);
    setTimeout(() => { t.style.opacity = 0; t.style.transform = 'translateX(20px)'; setTimeout(() => t.remove(), 400); }, seconds * 1000);
  }
  // convenience for pickups: toasts.item('bandage', 2) -> "+2 Bandage" with its icon and colour
  item(id, n = 1) { this.show(`+${n} ${item(id).name}`, item(id).color, { icon: id }); }
}

export class Prompt {
  constructor() { this.el = div('e3-prompt', root(), '<kbd></kbd><span></span>'); }
  show(key, text) { this.el.querySelector('kbd').textContent = key; this.el.querySelector('span').textContent = text; this.el.style.opacity = 1; }
  hide() { this.el.style.opacity = 0; }
}

function keyName(code) { return !code ? '' : code.replace(/^Key/, '').replace(/^Digit/, ''); }
