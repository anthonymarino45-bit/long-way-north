// shop.js: a complete shop: what the shop sells on the left, your bag on the right, the chosen item with how many and one Buy or Sell button below. Never build a shop by hand.
//   import { createPurse, createShop } from './lib/skills/shop.js';   import { Inventory } from './lib/skills/inventory.js';
//   const ITEMS = { potion: { name: 'Healing potion', price: 25, stack: 9, desc: 'Heals 50.' }, sword: { name: 'Iron sword', price: 45, slot: 'hand', stats: { damage: 12 }, tier: 'fine' }, letter: { name: 'Letter', price: 0 } };   // price: what the shop asks. 0 or none = cannot be sold. sell: what it pays (half the price when left out)
//   const inv = new Inventory({ items: ITEMS, size: 24, hotbar: 0 });            // hotbar: 9 when the game has createInventoryScreen
//   const purse = createPurse(ui, 200);                                        // the player's money, shown top right. purse.add(10)  purse.spend(5) -> false when too poor  purse.amount  purse.set(200)
//   const shop = createShop(ui, inv, { purse, name: "Mira's Market", hello: 'Fresh from the harbour!', stock: { potion: 5, sword: 1 } });   // how many it has; stock: ['potion', 'sword'] = never runs out
// HOW THE PLAYER GETS IN (one of these; the player can always close it and come back). It sells weapons or armour? Then 2, and the player wears them: createInventoryScreen + dressHero (skill armor-weapons):
//   1. The shop is the whole game ('a shop game'): only screens on a plain background, no 3D world, no player to walk around. Key B and a Shop button open it. Open it at once: ui.start({ ..., onStart() { shop.reset(); inv.load({}); purse.set(200); shop.open(); } })
//   2. A shopkeeper in the world: createShop(ui, inv, { ..., key: 'KeyE', near: () => player.position.distanceTo(keeper.position) < 3 })   -> shows 'E Trade' and opens only there. Write no key or prompt code yourself. Start the player and the camera on the open street, 5 m in FRONT of the counter, so no stall or roof is behind the player and in the camera's way
// It says 'Bought ...' itself: no toasts in onTrade.
// ALSO: shop.open() shop.close() shop.isOpen   sellRate: .5   onTrade: (kind, id, n, total) => {}  kind is 'buy' or 'sell'   Several shops: give each the same purse and inv.
// ui.playing is false while it is open, so the game waits. Save: { gold: purse.amount, bag: inv, stock: shop.stock }
import { icon, TIERS } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
.k-panel.ks { max-width: 94vw; padding: calc(var(--u) * 1.3); } .ks .k-body { margin-top: .7em; }
.ks-top { display: flex; align-items: center; gap: 1em; min-height: 1.6em; color: var(--dim); } .ks-top span { flex: 1; font-style: italic; } .ks-gold { display: flex; align-items: center; gap: .35em; color: var(--ink); font-weight: 700; font-size: 1.15em; font-variant-numeric: tabular-nums; } .ks svg { display: block; flex: none; }
.ks-two { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 1.1em; margin-top: .6em; } .ks-two h3 { margin: 0 0 .4em; font-size: 1em; font-weight: 700; color: var(--dim); }
.ks-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.3em, 1fr)); grid-auto-rows: max-content; align-content: start; gap: .5em; height: min(50vh, 26.8em); overflow-y: auto; padding: 2px; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.ks-it { all: unset; box-sizing: border-box; position: relative; display: flex; flex-direction: column; align-items: center; min-width: 0; padding: .4em .3em .45em; text-align: center; background: rgba(128,128,128,.13); border: 1px solid var(--t, var(--line)); border-radius: var(--r); cursor: pointer; pointer-events: auto; transition: background .12s, box-shadow .12s; }
.ks-it:hover { background: rgba(128,128,128,.26); } .ks-it:focus-visible, .ks-it.on { box-shadow: 0 0 0 2px var(--a); } .ks-it.no { opacity: .5; }
.ks-pic { width: 4.1em; height: 4.1em; display: grid; place-items: center; } .ks-pic img, .ks-pic svg { width: 100%; height: 100%; object-fit: contain; } .ks-pic svg { padding: 14%; }
.ks-it em { font-style: normal; font-size: .84em; font-weight: 600; line-height: 1.15; height: 2.3em; width: 100%; display: grid; place-items: center; overflow: hidden; overflow-wrap: anywhere; } .ks-pr { display: inline-flex; align-items: center; gap: .25em; font-size: .9em; font-weight: 700; font-variant-numeric: tabular-nums; } .ks-it b { position: absolute; right: .4em; top: .2em; font-size: .85em; } .ks-none { grid-column: 1 / -1; align-self: center; text-align: center; color: var(--dim); padding: 2em .5em; }
.ks-foot { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 1em; margin-top: .9em; padding: .6em .8em; height: 6.4em; background: rgba(128,128,128,.13); border: 1px solid var(--line); border-radius: var(--r); } .ks-foot .ks-pic { width: 4.6em; height: 4.6em; }
.ks-txt strong { display: block; font-size: 1.1em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ks-txt small { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: .88em; color: var(--dim); line-height: 1.25; } .ks-txt i { font-style: normal; font-weight: 600; font-size: .88em; margin-right: .8em; } .ks-txt .up { color: #58b862; } .ks-txt .dn, .ks-msg.bad { color: #e5605f; }
.ks-n { display: flex; align-items: center; gap: .3em; } .ks-n span { min-width: 2em; text-align: center; font-weight: 700; font-variant-numeric: tabular-nums; } .ks .k-btn { justify-content: center; white-space: nowrap; font-size: 1em; padding: .5em .8em; } .ks .k-btn:hover, .ks .k-btn:focus-visible, .ks .k-btn:active { transform: none; } .ks-n .k-btn { width: 2.1em; height: 2.1em; padding: 0; } .ks-go { min-width: 9.5em; }
.ks-msg { margin-top: .5em; height: 1.4em; text-align: center; font-weight: 600; color: var(--ink); } .ks-open { pointer-events: auto; } .ks-open svg { display: block; }
@media (max-width: 720px) { .ks-two { grid-template-columns: 1fr; gap: .5em; } .ks-list { height: 24vh; grid-template-columns: repeat(auto-fill, minmax(5.4em, 1fr)); } .ks-foot { grid-template-columns: auto minmax(0, 1fr); height: auto; } }`;

/** The player's money, with a counter at the top right. */
export function createPurse(ui, start = 0, { icon: pic = 'coin', place = 'tr' } = {}) {
  let amount = start; const fns = new Set(), show = ui.counter({ icon: pic, place }), tell = () => { show.set(amount); for (const f of fns) f(amount); }; show.set(amount);
  return { icon: pic, get amount() { return amount; }, set(n) { amount = Math.max(0, Math.floor(n) || 0); tell(); }, add(n) { this.set(amount + n); }, spend(n) { if (!(n <= amount)) return false; this.set(amount - n); return true; }, onChange: f => fns.add(f) };
}

export function createShop(ui, inv, { purse = createPurse(ui, 100), name = 'Shop', hello = '', stock = Object.keys(inv.items), key = 'KeyB', near = null, sellRate = .5, onTrade } = {}) {
  if (!document.getElementById('ks-css')) { const s = document.createElement('style'); s.id = 'ks-css'; s.textContent = CSS; document.head.append(s); }
  const first = Array.isArray(stock) ? Object.fromEntries(stock.map(id => [id, Infinity])) : { ...stock }; for (const id in first) { if (first[id] === true || first[id] == null) first[id] = Infinity; if (!inv.items[id]) { console.warn(`shop: no item '${id}'`); delete first[id]; } else if (!(inv.items[id].price > 0)) console.warn(`shop: item '${id}' has no price, so it is not for sale`); }
  let have = { ...first }, side = 'buy', id = null, n = 1, msgT;
  const price = i => Math.max(0, Math.round(inv.item(i).price || 0)), pays = i => { const p = price(i); return p ? Math.min(p, Math.max(1, Math.round(inv.item(i).sell ?? p * sellRate))) : Math.max(0, Math.round(inv.item(i).sell || 0)); };
  const keyName = key.replace(/^Key|^Digit/, ''), panel = ui.panel({ title: name, icon: purse.icon, width: '58em' }); panel.el.classList.add('ks');
  panel.body.innerHTML = `<div class="ks-top"><span>${esc(hello)}</span><div class="ks-gold"></div></div><div class="ks-two"><section><h3>For sale</h3><div class="ks-list" data-s="buy"></div></section><section><h3>Your bag</h3><div class="ks-list" data-s="sell"></div></section></div><div class="ks-foot"></div><div class="ks-msg" role="status"></div>`;
  const $ = q => panel.body.querySelector(q), coin = icon(purse.icon, { size: 18 }), pic = i => { const it = inv.item(i); return `<div class="ks-pic">${it.image ? `<img src="${esc(it.image)}" alt="">` : icon(it.icon || 'crate', { color: it.color })}</div>`; };
  const ids = s => s === 'buy' ? Object.keys(have).filter(i => have[i] > 0 && price(i) > 0) : [...new Set(inv.slots.filter(Boolean).map(x => x.id))];
  // how many fit in the bag
  const room = i => inv.slots.reduce((t, s) => t + (!s ? inv.max(i) : s.id === i ? Math.max(0, inv.max(i) - s.n) : 0), 0);
  const most = () => !id ? 0 : side === 'buy' ? Math.min(have[id] || 0, Math.floor(purse.amount / price(id)), room(id)) : pays(id) ? inv.count(id) : 0;
  function say(t, bad) { const m = $('.ks-msg'); m.textContent = t; m.classList.toggle('bad', !!bad); clearTimeout(msgT); msgT = setTimeout(() => { m.textContent = ''; }, 2600); }
  function draw() {
    if (!panel.isOpen) return;
    if (id && !ids(side).includes(id)) id = null; if (!id) { id = ids(side)[0] || null; n = 1; } n = Math.max(1, Math.min(n, most()));
    $('.ks-gold').innerHTML = `${icon(purse.icon, { size: 24 })}${purse.amount.toLocaleString()}`;
    for (const s of ['buy', 'sell']) {
      const box = $(`.ks-list[data-s=${s}]`), top = box.scrollTop, f = box.contains(document.activeElement) && document.activeElement.dataset.id, l = ids(s);
      box.innerHTML = l.map(i => { const it = inv.item(i), t = it.tier && (TIERS[it.tier] || it.tier), c = s === 'buy' ? have[i] : inv.count(i), p = s === 'buy' ? price(i) : pays(i); return `<button class="ks-it${side === s && id === i ? ' on' : ''}${s === 'buy' ? p > purse.amount ? ' no' : '' : p ? '' : ' no'}" data-id="${esc(i)}"${t ? ` style="--t:${esc(t)}"` : ''}>${pic(i)}${c !== Infinity && c > 1 ? `<b>${c}</b>` : ''}<em>${esc(it.name)}</em><span class="ks-pr">${p ? coin + p.toLocaleString() : 'Keep'}</span></button>`; }).join('') || `<div class="ks-none">${s === 'buy' ? 'Sold out' : 'Your bag is empty'}</div>`;
      box.scrollTop = top; if (f) [...box.children].find(e => e.dataset.id === f)?.focus({ preventScroll: true });
    }
    const it = id && inv.item(id), m = most(), each = id ? side === 'buy' ? price(id) : pays(id) : 0, foot = $('.ks-foot'), f2 = foot.contains(document.activeElement) && document.activeElement.dataset.a;
    const slot = it?.slot && Object.keys(inv.gear).find(g => inv.fits(g, id)), worn = slot && inv.gear[slot] && inv.item(inv.gear[slot].id).stats, st = it?.stats ? Object.entries(it.stats).map(([k, v]) => { const d = worn ? v - (worn[k] || 0) : 0; return `<i>${esc(k[0].toUpperCase() + k.slice(1))} ${v}${d ? ` <span class="${d > 0 ? 'up' : 'dn'}">(${d > 0 ? '+' : ''}${d})</span>` : ''}</i>`; }).join('') : '';
    const why = side === 'buy' ? purse.amount < each ? `Needs ${each.toLocaleString()}` : 'Bag is full' : 'Not for sale';
    foot.innerHTML = !it ? '<div></div><div class="ks-txt"><small>Nothing to trade.</small></div>' : `${pic(id)}<div class="ks-txt"><strong>${esc(it.name)}</strong>${st}<small>${esc(it.desc || '')}</small></div><div class="ks-n"><button class="k-btn" data-a="less" aria-label="Fewer" ${n <= 1 ? 'disabled' : ''}>&minus;</button><span>${n}</span><button class="k-btn" data-a="more" aria-label="More" ${n >= m ? 'disabled' : ''}>+</button></div><button class="k-btn main ks-go" data-a="go" ${m < 1 ? 'disabled' : ''}>${m < 1 ? why : `${side === 'buy' ? 'Buy' : 'Sell'} ${icon(purse.icon, { size: 18 })} ${(each * n).toLocaleString()}`}</button>`;
    if (f2) foot.querySelector(`[data-a=${f2}]`)?.focus();
  }
  function trade() {
    const m = most(), k = Math.min(n, m), what = id; if (!what || k < 1) return false; const nm = `${k > 1 ? k + ' × ' : ''}${inv.item(what).name}`;
    if (side === 'buy') { const total = price(what) * k; if (!purse.spend(total)) return false; have[what] -= k; inv.add(what, k); say(`Bought ${nm}`); onTrade?.('buy', what, k, total); }
    else { const total = pays(what) * k; if (!inv.remove(what, k)) return false; have[what] = (have[what] || 0) + k; purse.add(total); say(`Sold ${nm} for ${total.toLocaleString()}`); onTrade?.('sell', what, k, total); }
    n = 1; draw(); return true;
  }
  panel.body.addEventListener('click', e => {
    const c = e.target.closest('.ks-it'), a = e.target.closest('[data-a]')?.dataset.a;
    if (c) { const s = c.parentNode.dataset.s; if (side === s && id === c.dataset.id && e.detail === 2) { n = 1; if (!trade()) say('You cannot do that', true); return; } side = s; id = c.dataset.id; n = 1; draw(); }
    else if (a === 'less' || a === 'more') { n += (a === 'more' ? 1 : -1) * (e.shiftKey ? 10 : 1); draw(); } else if (a === 'go') trade();
  });
  // ---------- getting in and out ----------
  let hint = false; const btn = document.createElement('button'); btn.className = 'k-btn ks-open'; btn.innerHTML = `<kbd class="k-key">${esc(keyName)}</kbd> ${esc(name)}`; btn.onclick = () => { btn.blur(); shop.open(); };
  if (!near) (ui.root.querySelector('.k-tr') || ui.root).append(btn);
  else setInterval(() => { const now = ui.playing && !!near(); if (now !== hint) { hint = now; ui.prompt(now ? keyName : null, now ? `Trade: ${name}` : ''); } }, 120);
  addEventListener('keydown', e => { // first in line: other screens' keys do nothing while the shop is open
    if (e.repeat && panel.isOpen && e.code === key) return; if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    if (panel.isOpen) { if (e.code === key) { e.stopImmediatePropagation(); panel.close(); } else if (/^(Key|Digit|Tab)/.test(e.code)) e.stopImmediatePropagation(); }
    else if (e.code === key && !e.repeat && ui.playing && (!near || near())) { e.stopImmediatePropagation(); shop.open(); }
  }, true);
  inv.onChange(draw); purse.onChange(draw);
  const shop = { panel, purse, get stock() { return have; }, get isOpen() { return panel.isOpen; }, open() { if (panel.isOpen) return; if (hint) { hint = false; ui.prompt(null); } side = 'buy'; id = null; n = 1; panel.open(); draw(); }, close: () => panel.close(), toggle() { panel.isOpen ? panel.close() : shop.open(); }, /** the stock as it was at the start */ reset() { have = { ...first }; draw(); },
    /** buy or sell from code or a test: shop.trade('buy', 'potion', 2) */ trade(kind, what, count = 1) { const was = [side, id, n]; side = kind; id = what; n = count; const ok = (kind === 'sell' || price(what) > 0) && most() >= count && trade(); if (!ok) [side, id, n] = was; return !!ok; } };
  return shop;
}
