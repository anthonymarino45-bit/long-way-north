// ui-kit.js: a polished interface for a game: title, pause, settings and game-over screens, and a HUD whose parts never overlap.
//   import { createUI } from './lib/skills/ui-kit.js';
//   const ui = createUI({ theme: 'clean', accent: '#ffb454' });          // themes: clean, war, fantasy, scifi, cozy, block (pixel look for block games)
// SCREENS (they handle the mouse lock, Esc, pausing and the Restart button):
//   ui.start({ title: 'Iron Hollow', subtitle: 'Hold the mill until dawn', lock: renderer.domElement,      // leave lock out for mouse-pointer games
//     controls: [['WASD', 'Move'], ['Mouse', 'Look'], ['R', 'Reload']], settings: [{ id: 'sens', label: 'Mouse speed', min: .2, max: 3, value: 1 }, { id: 'music', label: 'Music', value: true }],
//     picture: 'assets/title.jpg',  (a painted backdrop for the starting screen: make_picture with save_as; keep the left third dark and calm, the title stands there)
//     onStart() { resetGame(); }, onSetting(id, value) { } });
//   A saved game: add canContinue: () => !!localStorage.getItem('mygame-save'), onContinue() { loadGame(JSON.parse(localStorage.getItem('mygame-save'))); }
//     — the title then shows Continue (continueLabel) first and 'New game' (newLabel) under it. Save with localStorage.setItem(key, JSON.stringify(plainData)) after each turn or fight;
//     save plain data only (ids, numbers, lists), never three.js objects, and rebuild the world from it on load.
//   in the loop:  if (ui.playing) update(dt);   (always render)      ui.settings.sens = the current value
//   ui.gameOver({ win: false, title: 'You fell', stats: [['Wave', 5], ['Kills', 42]] });        ui.pause() ui.resume()
// HUD (places: 'tl' 'tc' 'tr' 'bl' 'bc' 'br'; parts in the same place stack neatly):
//   const hp = ui.bar({ icon: 'heart', color: '#e5484d', place: 'bl' });  hp.set(72, 100);
//   const coins = ui.counter({ icon: 'coin', place: 'tr' });  coins.set(12);     const ammo = ui.ammo({ place: 'br' }); ammo.set(24, 90, 'Rifle');
//   const hot = ui.hotbar([{ icon: 'sword' }, { icon: 'wood', count: 5 }]);  hot.select(1); hot.set(1, { icon: 'wood', count: 4 });     // also image: modelIcon(...) or color: '#8a5a33'
//   const goal = ui.objective('Find the key');  goal.set('Open the gate');       const map = ui.minimap({ range: 40 });  map.draw(player, yaw, [{ x, z, color: '#f55' }]);
//   ui.crosshair('cross' | 'dot' | 'none');  ui.hit(killed);  ui.hurt(amount01);  ui.toast('Found a key', { icon: 'key' });  ui.banner('Wave 3', 'They come from the north');
//   ui.prompt('E', 'Open door') / ui.prompt(null);     ui.bossBar('The Warden', hp, max) / ui.bossBar(null)
// MAP AND JOURNAL (every game with places to go and things to do has the minimap, the big map (M) and the journal (J)):
//   const bigMap = ui.worldMap({ size: 320, ground: (x, z) => land.heightAt(x, z) > 4 ? '#8a8f96' : '#e8eef2', me: () => ({ x: hero.root.position.x, z: hero.root.position.z, yaw: cam.yaw }),
//                                marks: () => [{ x, z, name: 'Ice Cave', color: '#a8e0ff' }] });       M opens and closes it; north is up; bigMap.redraw() after the land changes
//   const log = ui.journal({ goal });      J opens it; the quest being followed fills the HUD goal (goal from ui.objective)
//   log.add('crown', 'The Barrow Crown', 'Talk to the elder.');  log.step('crown', 'Find the key by the wreck.');  log.done('crown', 'The winter is over.');
//   saving: data.log = log.toJSON();  loading: log.load(data.log)
// TALKING: ui.dialogue('Elder Maren', 'Bring back the stones.', [['I will', () => { quest = 1; }], ['Not now']])   (name, words, buttons; closes itself)
// PANELS (a shop: use shop.js; an inventory: inventory.js): const notes = ui.panel({ title: 'Notes', icon: 'book' });  notes.body.innerHTML = '...';  notes.open(); notes.close();   class="k-btn" for buttons, class="k-grid" > class="k-tile" for items
import { icon, hasIcon } from './icons.js';

// Every screen is black: the user wants it so. Themes only change the accent colour, font and corners.
const THEMES = {
  clean:   { accent: '#ffb454', font: "'Segoe UI', system-ui, sans-serif", head: "'Segoe UI Semibold', 'Segoe UI', system-ui, sans-serif", ink: '#f4f5f7', dim: '#a9b0bb', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(255,255,255,.12)', r: 10, caps: '0', weight: 700 },
  war:     { accent: '#e0873c', font: "'Bahnschrift', 'Segoe UI', sans-serif", head: "Impact, 'Bahnschrift Condensed', 'Arial Narrow', sans-serif", ink: '#efe8d8', dim: '#a89f8a', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(224,200,150,.2)', r: 2, caps: '.05em', up: 1, weight: 400 },
  fantasy: { accent: '#d9a441', font: "'Palatino Linotype', Georgia, serif", head: "'Palatino Linotype', Georgia, serif", ink: '#f3e9d2', dim: '#b9a888', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(217,164,65,.38)', r: 6, caps: '.02em', weight: 700 },
  scifi:   { accent: '#4fd8ff', font: "'Bahnschrift', 'Segoe UI', sans-serif", head: "'Bahnschrift', 'Segoe UI', sans-serif", ink: '#e6f7ff', dim: '#86a7b8', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(79,216,255,.3)', r: 0, caps: '.1em', up: 1, weight: 600 },
  cozy:    { accent: '#f2789f', font: "'Trebuchet MS', 'Segoe UI', sans-serif", head: "'Trebuchet MS', 'Segoe UI', sans-serif", ink: '#f4f1ee', dim: '#aaa4a0', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(255,255,255,.13)', r: 12, caps: '0', weight: 800 },
  block:   { accent: '#ffd75e', font: "Consolas, 'Lucida Console', monospace", head: "Consolas, 'Lucida Console', monospace", ink: '#ffffff', dim: '#b9b9c2', glass: 'rgba(8,9,11,.74)', solid: '#0b0c0e', line: 'rgba(255,255,255,.16)', r: 0, caps: '0', weight: 700, pixel: 1 },
};
const css = t => `
.kui, .kui * { box-sizing: border-box; }
.kui { color-scheme: dark; --a: ${t.accent}; --ink: ${t.ink}; --dim: ${t.dim}; --glass: ${t.glass}; --solid: ${t.solid}; --line: ${t.line}; --r: ${t.r}px; --u: clamp(13px, 1.75vmin, 22px); position: fixed; inset: 0; z-index: 20; pointer-events: none; font: 500 var(--u)/1.35 ${t.font}; color: var(--ink); user-select: none; -webkit-user-select: none; }
.kui h1, .kui h2, .k-big { font-family: ${t.head}; font-weight: ${t.weight}; letter-spacing: ${t.caps}; ${t.up ? 'text-transform: uppercase;' : ''} margin: 0; line-height: 1.05; text-wrap: balance; }
.kui svg { display: block; flex: none; } .kui [hidden] { display: none !important; }
.k-hud { position: absolute; inset: 0; padding: calc(var(--u) * 1.2); display: grid; grid-template: 1fr auto / 1fr auto 1fr; transition: opacity .25s; } .kui:not([data-s=playing]) .k-hud { opacity: 0; } .kui[data-p] .k-hud { opacity: .12; }
.k-p { display: flex; flex-direction: column; gap: calc(var(--u) * .5); min-width: 0; } .k-tl, .k-bl { align-items: flex-start; } .k-tc, .k-bc { align-items: center; } .k-tr, .k-br { align-items: flex-end; } .k-bl, .k-bc, .k-br { justify-content: flex-end; }
.k-tight.k-hud { grid-template-rows: 1fr auto auto; row-gap: calc(var(--u) * .6); } .k-tight .k-bl { grid-area: 2 / 1; } .k-tight .k-br { grid-area: 2 / 3; } .k-tight .k-bc { grid-area: 3 / 1 / 4 / 4; } .k-tight .k-hot { flex-wrap: wrap; justify-content: center; }
.k-chip { display: flex; align-items: center; gap: calc(var(--u) * .5); padding: calc(var(--u) * .35) calc(var(--u) * .7); background: var(--glass); border: 1px solid var(--line); border-radius: var(--r); font-variant-numeric: tabular-nums; max-width: 34vw; } .k-chip svg { width: 1.5em; height: 1.5em; } .k-chip b { font-size: 1.15em; }
.k-bar { display: flex; align-items: center; gap: calc(var(--u) * .5); padding: calc(var(--u) * .4) calc(var(--u) * .6); background: var(--glass); border: 1px solid var(--line); border-radius: var(--r); } .k-bar svg { width: 1.6em; height: 1.6em; } .k-bar.k-small { --u: clamp(10px, 1.2vmin, 15px); font-size: var(--u); padding: calc(var(--u) * .25) calc(var(--u) * .5); } .k-small .k-track { width: calc(var(--u) * 11); height: calc(var(--u) * .7); } .k-small + .k-small { margin-top: calc(var(--u) * -.45); }
.k-track { position: relative; width: min(24vw, calc(var(--u) * 14)); height: calc(var(--u) * .85); background: rgba(0,0,0,.45); border-radius: calc(var(--r) * .6); overflow: hidden; } .k-track i { position: absolute; inset: 0; transform-origin: left; border-radius: inherit; } .k-ghost { background: #fff; opacity: .65; transition: transform .6s .25s; } .k-fill { background: linear-gradient(rgba(255,255,255,.32), transparent 55%), var(--c); transition: transform .15s; }
.k-bar b { min-width: 2.2em; text-align: right; font-variant-numeric: tabular-nums; } .k-low .k-fill { animation: kpulse .7s infinite alternate; } @keyframes kpulse { to { filter: brightness(1.7); } }
.k-ammo { text-align: right; padding: calc(var(--u) * .4) calc(var(--u) * .8); background: var(--glass); border: 1px solid var(--line); border-radius: var(--r); font-variant-numeric: tabular-nums; } .k-ammo b { font-size: 2.3em; line-height: 1; } .k-ammo span { font-size: 1.2em; color: var(--dim); } .k-ammo small { display: block; color: var(--dim); } .k-ammo.low b { color: #ff6a5a; }
.k-hot { display: flex; gap: calc(var(--u) * .35); } .k-slot { position: relative; width: calc(var(--u) * 3.3); height: calc(var(--u) * 3.3); display: grid; place-items: center; background: var(--glass); border: 1px solid var(--line); border-radius: var(--r); transition: transform .12s, border-color .12s; } .k-slot svg, .k-slot img { width: 66%; height: 66%; object-fit: contain; } .k-slot img, .ki-slot img { filter: brightness(1.5) drop-shadow(0 0 1px rgba(255,255,255,.75)); } .k-slot em { width: 54%; height: 54%; border-radius: calc(var(--r) * .5); box-shadow: inset 0 .5em .6em rgba(255,255,255,.22), inset 0 -.5em .6em rgba(0,0,0,.22); }
.k-slot.on { transform: translateY(-12%); border: 2px solid var(--a); box-shadow: 0 0 calc(var(--u) * .8) color-mix(in srgb, var(--a) 45%, transparent); } .k-slot u { position: absolute; left: .35em; top: .1em; font-size: .68em; color: var(--dim); text-decoration: none; } .k-slot b { position: absolute; right: .3em; bottom: 0; font-size: .85em; text-shadow: 0 0 3px #000, 0 0 3px #000; color: #fff; } .k-slot.none > :not(u) { opacity: .35; }
.k-goal { max-width: 26em; padding: calc(var(--u) * .4) calc(var(--u) * .8); background: var(--glass); border-left: 3px solid var(--a); border-radius: calc(var(--r) * .5); } .k-goal small { display: block; color: var(--a); font-weight: 700; font-size: .78em; } .k-goal.new { animation: knew .8s; } @keyframes knew { 0% { transform: translateX(-1em); opacity: 0; } 40% { background: var(--a); } }
.k-map { border-radius: 50%; border: 2px solid var(--line); background: var(--glass); width: calc(var(--u) * 9); height: calc(var(--u) * 9); }
.k-c { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); } .k-x { width: 26px; height: 26px; } .k-x::before, .k-x::after { content: ''; position: absolute; } .k-x.cross::before { left: 12px; top: 0; width: 2px; height: 26px; background: linear-gradient(#fff 0 8px, transparent 8px 18px, #fff 18px); } .k-x.cross::after { top: 12px; left: 0; height: 2px; width: 26px; background: linear-gradient(90deg, #fff 0 8px, transparent 8px 18px, #fff 18px); } .k-x.dot::before { left: 11px; top: 11px; width: 5px; height: 5px; border-radius: 50%; background: #fff; } .k-x { filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000); }
.k-hit { width: 34px; height: 34px; opacity: 0; } .k-hit::before, .k-hit::after { content: ''; position: absolute; left: 16px; top: 0; width: 2.5px; height: 34px; background: linear-gradient(currentColor 0 10px, transparent 10px 24px, currentColor 24px); transform: rotate(45deg); } .k-hit::after { transform: rotate(-45deg); }
.k-hurt { position: absolute; inset: 0; box-shadow: inset 0 0 22vmin 3vmin rgba(190,10,10,.85); opacity: 0; }
.k-toasts { position: absolute; right: calc(var(--u) * 1.2); top: 34%; display: flex; flex-direction: column; gap: calc(var(--u) * .4); align-items: flex-end; } .k-toasts .k-chip { border-left: 3px solid var(--a); animation: kin .25s; transition: opacity .3s; } @keyframes kin { from { transform: translateX(2em); opacity: 0; } }
.k-ban { position: absolute; left: 0; right: 0; top: 20%; text-align: center; color: #fff; text-shadow: 0 2px 14px rgba(0,0,0,.75), 0 0 3px #000; opacity: 0; transition: opacity .3s; } .k-ban.on { opacity: 1; } .k-ban .k-big { font-size: calc(var(--u) * 3.4); } .k-ban p { margin: .3em 0 0; font-size: 1.2em; }
.k-ask { position: absolute; left: 50%; top: 62%; transform: translateX(-50%); } kbd.k-key { font: inherit; font-weight: 800; min-width: 1.7em; padding: .05em .45em; text-align: center; border-radius: 5px; background: #f4f1ea; color: #1d1f24; box-shadow: 0 2px 0 #9b968b; }
.k-boss { width: min(52vw, 44em); text-align: center; text-shadow: 0 1px 4px #000; color: #fff; } .k-boss .k-track { width: 100%; height: calc(var(--u) * .7); margin-top: .25em; }
.k-scr { position: absolute; inset: 0; display: grid; pointer-events: auto; animation: kfade .3s; } @keyframes kfade { from { opacity: 0; } }
.k-scr.menu { align-content: center; justify-items: start; padding: 6vmin 9vw; background: linear-gradient(90deg, rgba(6,8,11,.86), rgba(6,8,11,.5) 45%, rgba(6,8,11,.08) 80%); color: #fff; } .k-scr.mid { place-items: center; background: rgba(6,8,11,.62); backdrop-filter: blur(5px); }
.k-scr h1 { font-size: clamp(38px, 9vmin, 120px); text-shadow: 0 4px 30px rgba(0,0,0,.6); max-width: 12ch; } .k-scr.menu > p { font-size: 1.25em; margin: .6em 0 1.8em; max-width: 34em; opacity: .88; }
.k-card { min-width: min(92vw, 25em); max-width: 92vw; max-height: 90vh; overflow: auto; padding: calc(var(--u) * 1.8); background: var(--solid); border: 1px solid var(--line); border-radius: calc(var(--r) * 1.4); box-shadow: 0 1.5em 4em rgba(0,0,0,.5); } .k-card h2 { font-size: 2.1em; display: flex; align-items: center; gap: .4em; } .k-card > p { color: var(--dim); margin: .3em 0 0; }
.k-btns { display: flex; flex-direction: column; gap: calc(var(--u) * .55); width: min(82vw, 18em); margin-top: 1.4em; } .k-scr.menu .k-btns { margin-top: 0; } .k-card .k-btns { width: 100%; }
.k-btn { display: flex; align-items: center; gap: .6em; font: inherit; font-weight: 700; font-size: 1.1em; color: var(--ink); background: var(--glass); border: 1px solid var(--line); border-radius: var(--r); padding: .62em 1em; cursor: pointer; pointer-events: auto; text-align: left; transition: transform .12s, background .12s, border-color .12s; } .k-btn:hover, .k-btn:focus-visible { transform: translateX(6px); border-color: var(--a); outline: none; } .k-btn:active { transform: translateX(6px) scale(.98); } .k-btn.main { background: var(--a); color: #16130d; border-color: transparent; } .k-btn.main:hover { filter: brightness(1.12); } .k-btn:disabled { opacity: .4; pointer-events: none; } .k-btn svg { width: 1.2em; height: 1.2em; }
.k-keys { display: grid; grid-template-columns: auto 1fr; gap: .4em .9em; align-items: center; margin: 1.2em 0 0; } .k-keys span { color: var(--dim); } .k-scr.menu .k-keys { position: absolute; right: 5vw; bottom: 6vmin; padding: 1em 1.3em; background: rgba(6,8,11,.5); border-radius: var(--r); } .k-scr.menu .k-keys span { color: #dfe3e8; }
.k-stats { display: grid; grid-template-columns: 1fr auto; gap: .35em 2em; margin: 1.2em 0 0; font-size: 1.1em; font-variant-numeric: tabular-nums; } .k-stats span { color: var(--dim); } .k-stats b { text-align: right; }
.k-set { display: grid; grid-template-columns: 1fr minmax(8em, 12em); gap: .8em 1.4em; align-items: center; margin: 1.3em 0 0; } .k-set input[type=range] { width: 100%; accent-color: var(--a); } .k-tog { justify-self: end; width: 3em; height: 1.6em; border-radius: 1em; border: 1px solid var(--line); background: rgba(128,128,128,.35); position: relative; cursor: pointer; transition: background .15s; } .k-tog::after { content: ''; position: absolute; width: 1.2em; height: 1.2em; left: .15em; top: .15em; border-radius: 50%; background: #fff; transition: left .15s; } .k-tog[aria-checked=true] { background: var(--a); } .k-tog[aria-checked=true]::after { left: 1.5em; }
.k-panel { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); pointer-events: auto; } .k-panel .k-x2 { position: absolute; right: 1em; top: 1em; padding: .4em; } .k-card > h2:has(+ .k-x2) { padding-right: 1.6em; } .k-body { margin-top: 1em; } .k-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(4.4em, 1fr)); gap: .5em; } .k-tile { aspect-ratio: 1; display: grid; place-items: center; position: relative; background: rgba(128,128,128,.14); border: 1px solid var(--line); border-radius: var(--r); cursor: pointer; } .k-tile:hover { border-color: var(--a); } .k-tile svg, .k-tile img { width: 62%; height: 62%; object-fit: contain; } .k-tile b { position: absolute; right: .35em; bottom: .1em; }
${t.pixel ? `.kui img { image-rendering: pixelated; filter: none !important; } .kui { font-weight: 700; text-shadow: 1px 1px 0 #000; } .k-key { text-shadow: none; } .k-slot, .k-chip, .k-bar, .k-ammo, .ki-slot, .k-tile { border: 2px solid #101014; box-shadow: inset 2px 2px 0 rgba(255,255,255,.18), inset -2px -2px 0 rgba(0,0,0,.4); } .ki-slot { box-shadow: inset 2px 2px 0 rgba(0,0,0,.45), inset -2px -2px 0 rgba(255,255,255,.16); } .k-slot.on { border: 3px solid #fff; transform: none; box-shadow: none; } .k-slot img, .ki-slot img { width: 78%; height: 78%; } .k-card { border: 3px solid #101014; box-shadow: inset 3px 3px 0 rgba(255,255,255,.16), inset -3px -3px 0 rgba(0,0,0,.4), 0 1em 3em rgba(0,0,0,.5); } .k-btn { border: 2px solid #101014; background: #6d6d78; color: #fff; box-shadow: inset 2px 2px 0 rgba(255,255,255,.25), inset -2px -2px 0 rgba(0,0,0,.3); } .k-btn.main { text-shadow: none; }` : ''}
.k-pips { display: flex; gap: 1px; } .k-pips span { position: relative; width: calc(var(--u) * 1.35); height: calc(var(--u) * 1.35); } .k-pips img, .k-pips svg { position: absolute; inset: 0; width: 100%; height: 100%; } .k-pips .e { filter: brightness(0); opacity: .5; } .k-pips .half { clip-path: inset(0 50% 0 0); } .k-row { display: flex; justify-content: space-between; gap: calc(var(--u) * 2); width: 100%; }
@media (max-width: 720px) { .k-scr.menu .k-keys { position: static; } }
@media (prefers-reduced-motion: reduce) { .kui * { animation: none !important; } }`;

export function createUI({ theme = 'clean', accent, parent = document.body } = {}) {
  const t = { ...(THEMES[theme] || THEMES.clean) }; if (accent) t.accent = accent;
  const style = document.createElement('style'); style.textContent = css(t); document.head.append(style);
  const el = (cls, html = '', into) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; into?.append(d); return d; };
  const root = el('kui', '', parent), hud = el('k-hud', '', root), P = {}; root.dataset.s = 'playing';
  for (const p of ['tl', 'tc', 'tr', 'bl', 'bc', 'br']) P[p] = el('k-p k-' + p, '', hud);
  // The bottom corners and the hotbar share a row; when the window is too narrow for them side by side, the corners move above the hotbar.
  const wide = p => Math.max(0, ...[...P[p].children].map(e => e.offsetWidth)), fit = () => {
    const mid = wide('bc'), side = Math.max(wide('bl'), wide('br')), tight = hud.classList.contains('k-tight');
    const room = hud.clientWidth - 2 * parseFloat(getComputedStyle(hud).paddingLeft) - (mid + 2 * side + 16); hud.classList.toggle('k-tight', !!mid && !!side && room < (tight ? 24 : 0)); };   // 24: no flicker at the edge
  const sizes = new ResizeObserver(fit); sizes.observe(hud);
  new MutationObserver(list => { for (const m of list) { for (const n of m.addedNodes) if (n.nodeType === 1 && n.parentNode?.parentNode === hud) sizes.observe(n); for (const n of m.removedNodes) if (n.nodeType === 1) sizes.unobserve(n); } fit(); }).observe(hud, { childList: true, subtree: true });
  const hurtE = el('k-hurt', '', root); hud.before(hurtE);
  const cross = el('k-c k-x', '', hud), hitE = el('k-c k-hit', '', hud), toasts = el('k-toasts', '', hud), ban = el('k-ban', '<div class="k-big"></div><p></p>', hud), ask = el('k-ask k-chip', '', hud); ask.hidden = true;
  const ic = (n, o) => n && hasIcon(n) ? icon(n, o) : '', esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = k => `<kbd class="k-key">${esc(k)}</kbd>`;
  let cfg = null, scr = null, banT, boss = null, hadLock = false, lockLost = 0; const panels = new Set();
  const store = 'ui-kit:' + location.pathname;

  // ---------- screens ----------
  const close = () => { scr?.remove(); scr = null; };
  const setState = s => { ui.state = root.dataset.s = s; };
  const grab = () => { if (cfg?.lock && document.pointerLockElement !== cfg.lock) { try { cfg.lock.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here: the game still runs */ } } };
  const free = () => { if (document.pointerLockElement) document.exitPointerLock(); };
  function screen(cls, html, buttons) {
    close(); scr = el('k-scr ' + cls, html, root); const at = scr.querySelector('.k-btns');
    for (const b of buttons) { const e = document.createElement('button'); e.className = 'k-btn' + (b.main ? ' main' : ''); e.innerHTML = ic(b.icon, { flat: true, color: b.main ? '#16130d' : '#ffffff' }) + esc(b.label); e.onclick = ev => { ev.stopPropagation(); e.blur(); b.go(); }; at.append(e); }
    return scr;
  }
  const keysHTML = () => cfg?.controls?.length ? `<div class="k-keys">${cfg.controls.map(([k, v]) => `<div>${key(k)}</div><span>${esc(v)}</span>`).join('')}</div>` : '';
  function settingsScreen(back) {
    screen('mid', `<div class="k-card"><h2>Settings</h2><div class="k-set"></div><div class="k-btns"></div></div>`, [{ label: 'Back', icon: 'back', main: true, go: back }]);
    const box = scr.querySelector('.k-set');
    for (const s of cfg.settings) {
      const l = document.createElement('label'); l.textContent = s.label; l.htmlFor = 'kset-' + s.id; let c;
      const put = v => { ui.settings[s.id] = v; cfg.onSetting?.(s.id, v); try { localStorage.setItem(store, JSON.stringify(ui.settings)); } catch { /* private window */ } };
      if (typeof s.value === 'boolean') { c = document.createElement('button'); c.className = 'k-tog'; c.setAttribute('role', 'switch'); c.setAttribute('aria-checked', ui.settings[s.id]); c.onclick = () => { put(!ui.settings[s.id]); c.setAttribute('aria-checked', ui.settings[s.id]); }; }
      else { c = document.createElement('input'); c.type = 'range'; c.min = s.min ?? 0; c.max = s.max ?? 1; c.step = s.step ?? (c.max - c.min) / 50; c.value = ui.settings[s.id]; c.oninput = () => put(+c.value); }
      c.id = 'kset-' + s.id; box.append(l, c);
    }
  }
  const extra = back => [...(cfg.extra?.(back === title ? 'title' : 'pause', back) || []), ...(cfg.settings?.length ? [{ label: 'Settings', icon: 'settings', go: () => settingsScreen(back) }] : [])];
  function title() { setState('title'); free(); screen('menu', `<h1>${esc(cfg.title)}</h1><p>${esc(cfg.subtitle)}</p><div class="k-btns"></div>${keysHTML()}`, [...(cfg.onContinue && (cfg.canContinue?.() ?? true) ? [{ label: cfg.continueLabel || 'Continue', icon: 'play', main: true, go: () => { close(); hadLock = false; setState('playing'); grab(); cfg.onContinue(); } }] : []), { label: cfg.onContinue && (cfg.canContinue?.() ?? true) ? cfg.newLabel || 'New game' : cfg.playLabel || 'Play', icon: 'play', main: !(cfg.onContinue && (cfg.canContinue?.() ?? true)), go: begin }, ...extra(title)]); if (cfg.picture) scr.style.alignContent = 'start', scr.style.background = `linear-gradient(90deg, rgba(4,5,8,.82), rgba(4,5,8,.4) 42%, rgba(4,5,8,0) 72%), #060709 url("${cfg.picture}") center / cover no-repeat`; }
  function begin() { close(); hadLock = false; setState('playing'); grab(); cfg.onStart?.(); }
  function pauseScreen() { screen('mid', `<div class="k-card"><h2>Paused</h2>${keysHTML()}<div class="k-btns"></div></div>`, [{ label: 'Resume', icon: 'play', main: true, go: () => ui.resume() }, ...extra(pauseScreen), ...(cfg.noRestart?.() ? [] : [{ label: 'Restart', icon: 'restart', go: begin }]), { label: 'Main menu', icon: 'home', go: () => cfg.onMenu?.() || title() }]); }

  document.addEventListener('pointerlockchange', () => {
    if (!cfg?.lock) return;
    if (document.pointerLockElement === cfg.lock) hadLock = true;
    else if (hadLock) { hadLock = false; lockLost = performance.now(); if (ui.state === 'playing' && !panels.size) ui.pause(); }
  });
  addEventListener('keydown', e => {
    if (!cfg || e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
    if (panels.size) { for (const p of [...panels]) p.close(); return; }
    if (ui.state === 'playing') ui.pause(); else if (ui.state === 'paused' && performance.now() - lockLost > 400) ui.resume();
  });
  addEventListener('blur', () => { if (cfg?.pauseOnBlur && ui.state === 'playing') ui.pause(); });

  const ui = {
    root, state: 'playing', settings: {}, icon,
    get playing() { return ui.state === 'playing' && !panels.size; },
    /** Shows the title screen; see the top of this file for what to pass. */
    start(o) {
      cfg = { title: document.title, subtitle: '', settings: [], controls: [], ...o };
      for (const s of cfg.settings) ui.settings[s.id] = s.value;
      try { const old = JSON.parse(localStorage.getItem(store) || '{}'); for (const s of cfg.settings) if (typeof old[s.id] === typeof s.value) ui.settings[s.id] = old[s.id]; } catch { /* nothing saved */ }
      for (const s of cfg.settings) cfg.onSetting?.(s.id, ui.settings[s.id]);
      cfg.lock?.addEventListener('click', () => { if (ui.playing) grab(); });
      title();
    },
    menu: () => title(),
    /** a card on the title or pause screen with your own html: ui.card('<h2>Play together</h2>...', [{ label, icon, main, go }]) returns its element. ui.play(fn) closes it and starts */
    card: (html, buttons) => screen('mid', `<div class="k-card">${html}<div class="k-btns"></div></div>`, buttons), play(fn) { close(); hadLock = false; setState('playing'); grab(); fn?.(); },
    pause() { if (ui.state !== 'playing') return; setState('paused'); free(); pauseScreen(); cfg?.onPause?.(); },
    resume() { if (ui.state !== 'paused') return; close(); setState('playing'); grab(); cfg?.onResume?.(); },
    gameOver({ win = false, title: h = win ? 'You won' : 'Game over', text = '', stats = [] } = {}) {
      if (ui.state === 'over') return; setState('over'); free();
      screen('mid', `<div class="k-card"><h2>${ic(win ? 'trophy' : 'skull', { size: 44 })}${esc(h)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="k-stats">${stats.map(([a, b]) => `<span>${esc(a)}</span><b>${esc(b)}</b>`).join('')}</div><div class="k-btns"></div></div>`, [{ label: 'Play again', icon: 'restart', main: true, go: begin }, { label: 'Main menu', icon: 'home', go: title }]);
    },
    // ---------- HUD ----------
    bar({ icon: n = 'heart', color = '#e5484d', place = 'bl', number = true, low = .25, small = false } = {}) {
      const e = el(small ? 'k-bar k-small' : 'k-bar', `${ic(n, { color })}<div class="k-track" style="--c:${color}"><i class="k-ghost"></i><i class="k-fill"></i></div>${number ? '<b></b>' : ''}`, P[place]); let was = '';
      return { el: e, set(v, max = 100) { const k = Math.max(0, Math.min(1, v / max)), s = k.toFixed(3) + Math.ceil(v); if (s === was) return; was = s; for (const i of e.querySelectorAll('i')) i.style.transform = `scaleX(${k})`; if (number) e.querySelector('b').textContent = Math.max(0, Math.ceil(v)); e.classList.toggle('k-low', k > 0 && k < low); } };
    },
    /** a row of hearts or food: ui.pips({ image: pixelIcon('heart') }).set(7, 20). Give two of them the same row: 'life' to sit side by side above the hotbar. */
    pips({ image, icon: n = 'heart', place = 'bc', count = 10, row = null } = {}) {
      let at = P[place]; if (row) { at = P[place].querySelector(`[data-row="${row}"]`); if (!at) { at = el('k-row', ''); at.dataset.row = row; P[place].prepend(at); } }
      const one = c => image ? `<img class="${c}" src="${image}" alt="">` : icon(n, { cls: c }), e = el('k-pips', `<span>${one('e')}${one('f')}</span>`.repeat(count), at); let was = -1;
      return { el: e, set(v, max = 100) { const k = Math.ceil(Math.max(0, v) / max * count * 2); if (k === was) return; was = k; [...e.children].forEach((c, i) => { const f = c.lastElementChild, left = k - i * 2; f.style.display = left > 0 ? '' : 'none'; f.classList.toggle('half', left === 1); }); } };
    },
    counter({ icon: n = 'coin', place = 'tr', label = '', color } = {}) {
      const e = el('k-chip', `${ic(n, { color })}<span>${esc(label)}</span><b>0</b>`, P[place]), b = e.querySelector('b'); if (!label) e.querySelector('span').remove();
      return { el: e, set(v) { v = String(v); if (b.textContent === v) return; b.textContent = v; b.animate?.([{ transform: 'scale(1.35)', color: t.accent }, { transform: 'scale(1)' }], 220); } };
    },
    ammo({ place = 'br' } = {}) {
      const e = el('k-ammo', '<b>0</b> <span></span><small></small>', P[place]); let was = '';
      return { el: e, set(mag, reserve, name = '', reloading = false) { const s = [mag, reserve, name, reloading].join(); if (s === was) return; was = s; e.querySelector('b').textContent = mag; e.querySelector('span').textContent = reserve === undefined ? '' : '/ ' + reserve; e.querySelector('small').textContent = reloading ? 'Reloading' : name; e.classList.toggle('low', mag <= 3); } };
    },
    hotbar(items, { place = 'bc' } = {}) {
      const e = el('k-hot', '', P[place]); let at = 0; const seen = [];
      const api = {
        el: e, get index() { return at; },
        set(i, o = {}) { const s = JSON.stringify(o); if (seen[i] === s) return; seen[i] = s; while (e.children.length <= i) el('k-slot', '', e); const d = e.children[i]; d.innerHTML = `<u>${i + 1}</u>${o.image ? `<img src="${esc(o.image)}" alt="">` : o.icon ? ic(o.icon, { color: o.tint }) : o.color ? `<em style="background:${esc(o.color)}"></em>` : ''}${o.count === undefined ? '' : `<b>${esc(o.count)}</b>`}`; d.classList.toggle('none', o.count === 0); },
        select(i) { at = (i + e.children.length) % e.children.length; [...e.children].forEach((c, k) => c.classList.toggle('on', k === at)); },
      };
      items.forEach((o, i) => api.set(i, o)); api.select(0); return api;
    },
    objective(text, { place = 'tl', label = 'Goal' } = {}) {
      const e = el('k-goal', `<small>${esc(label)}</small><div></div>`, P[place]), d = e.querySelector('div');
      const api = { el: e, set(s) { if (d.textContent === String(s)) return; d.textContent = s; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); } }; api.set(text); return api;
    },
    minimap({ place = 'tr', range = 40 } = {}) {
      const c = document.createElement('canvas'); c.className = 'k-map'; c.width = c.height = 180; P[place].prepend(c); const g = c.getContext('2d');
      return { el: c, /** yaw: the way the camera faces (0 looks along -z). dots: { x, z, color, size } */ draw(me, yaw, dots = []) {
        g.clearRect(0, 0, 180, 180); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1.500; for (const r of [30, 60]) { g.beginPath(); g.arc(90, 90, r, 0, 7); g.stroke(); }
        const s = Math.sin(yaw), k = Math.cos(yaw);
        for (const d of dots) { const dx = d.x - me.x, dz = d.z - me.z; let x = (dx * k - dz * s) / range * 82, y = (dx * s + dz * k) / range * 82; const l = Math.hypot(x, y), far = l > 82; if (far) { x *= 82 / l; y *= 82 / l; } g.globalAlpha = far ? .5 : 1; g.fillStyle = d.color || '#ff5a4a'; g.beginPath(); g.arc(90 + x, 90 + y, d.size || 5, 0, 7); g.fill(); }
        g.globalAlpha = 1; g.fillStyle = t.accent; g.beginPath(); g.moveTo(90, 80); g.lineTo(97, 98); g.lineTo(90, 94); g.lineTo(83, 98); g.fill();
      } };
    },
    crosshair(kind = 'cross') { cross.className = 'k-c k-x ' + kind; },
    hit(kill = false) { hitE.style.color = kill ? '#ff4a3a' : '#fff'; hitE.animate?.([{ opacity: 1, transform: 'translate(-50%,-50%) scale(1.25)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.9)' }], kill ? 380 : 200); },
    hurt(a = .6) { hurtE.animate?.([{ opacity: Math.min(1, .35 + a) }, { opacity: 0 }], 600); },
    toast(text, { icon: n, seconds = 3.5 } = {}) { const e = el('k-chip', `${ic(n)}<span>${esc(text)}</span>`); toasts.prepend(e); while (toasts.children.length > 5) toasts.lastChild.remove(); setTimeout(() => { e.style.opacity = 0; setTimeout(() => e.remove(), 300); }, seconds * 1000); },
    banner(text, sub = '', seconds = 2.6) { ban.querySelector('.k-big').textContent = text; ban.querySelector('p').textContent = sub; ban.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => ban.classList.remove('on'), seconds * 1000); },
    prompt(k, text = '') { const s = k ? key(k) + `<span>${esc(text)}</span>` : ''; if (ask.dataset.s === s) return; ask.dataset.s = s; ask.hidden = !k; ask.innerHTML = s; },
    bossBar(name, v = 1, max = 1) {
      if (!name) { boss?.remove(); boss = null; return; }
      if (!boss) { boss = el('k-boss', '<b></b><div class="k-track" style="--c:#c9302c"><i class="k-ghost"></i><i class="k-fill"></i></div>'); P.tc.prepend(boss); }
      boss.querySelector('b').textContent = name; for (const i of boss.querySelectorAll('i')) i.style.transform = `scaleX(${Math.max(0, v / max)})`;
    },
    /** The big map: see the top of this file. size: the width of the world in metres, centred on 0, 0 */
    worldMap({ key: k = 'KeyM', size = 300, ground = null, me = null, marks = () => [], title: h = 'Map' } = {}) {
      const p = this.panel({ title: h, icon: 'map', width: 'min(44em, 92vw, calc(100vh - 9em))' }), c = document.createElement('canvas'), N = 640; c.width = c.height = N; c.style.cssText = 'width:100%;aspect-ratio:1;display:block;border-radius:var(--r);background:#111'; p.body.append(c);
      const g = c.getContext('2d'), mid = [0, 0], at = v => ((v - mid[0]) / size + .5) * N, atZ = v => ((v - mid[1]) / size + .5) * N; let back = null;
      // a mark or the player outside: the map grows until everything is on it
      const fit = () => { const l = [...(marks() || []), ...(me?.() ? [me()] : [])], h = size / 2; if (!l.some(m => Math.abs(m.x - mid[0]) > h || Math.abs(m.z - mid[1]) > h)) return; const X = [...l.map(m => m.x), mid[0] - h * .5, mid[0] + h * .5], Z = [...l.map(m => m.z), mid[1] - h * .5, mid[1] + h * .5], a = Math.min(...X), b = Math.max(...X), c = Math.min(...Z), d = Math.max(...Z); mid[0] = (a + b) / 2; mid[1] = (c + d) / 2; size = Math.max(b - a, d - c) * 1.16; back = null; };
      const paint = () => { const b = document.createElement('canvas'); b.width = b.height = N; const q = b.getContext('2d'), S = 4; q.fillStyle = '#1b1d20'; q.fillRect(0, 0, N, N); if (ground) for (let y = 0; y < N; y += S) for (let x = 0; x < N; x += S) { const col = ground((x + S / 2) / N * size - size / 2 + mid[0], (y + S / 2) / N * size - size / 2 + mid[1]); if (col) { q.fillStyle = col; q.fillRect(x, y, S, S); } } back = b; };
      const draw = () => {
        fit(); if (!back) paint(); g.drawImage(back, 0, 0); g.font = `600 ${Math.round(N / 34)}px ${t.font}`; g.textAlign = 'center';
        for (const m of marks() || []) { const x = at(m.x), y = atZ(m.z); g.fillStyle = m.color || t.accent; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, m.size || 7, 0, 7); g.fill(); g.stroke(); if (m.name) { const w = g.measureText(m.name).width / 2 + 6, tx = Math.max(w, Math.min(N - w, x)), ty = y < 34 ? y + 26 : y - 13; g.lineWidth = 4; g.strokeText(m.name, tx, ty); g.fillStyle = '#fff'; g.fillText(m.name, tx, ty); } }
        const w = me?.(); if (w) { const x = at(w.x), y = atZ(w.z), fx = -Math.sin(w.yaw || 0), fz = -Math.cos(w.yaw || 0); g.save(); g.translate(x, y); g.rotate(Math.atan2(fx, -fz)); g.fillStyle = t.accent; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 11); g.lineTo(0, 6); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      };
      p.onOpen = draw; addEventListener('keydown', e => { if (e.code !== k || e.repeat || !cfg) return; if (p.isOpen) p.close(); else if (ui.playing) p.open(); });
      return Object.assign(p, { redraw() { back = null; if (p.isOpen) draw(); } });
    },
    /** The quest journal: see the top of this file */
    journal({ key: k = 'KeyJ', goal = null, title: h = 'Journal' } = {}) {
      const p = this.panel({ title: h, icon: 'book', width: 'min(36em, 92vw)' }), list = []; let followed = null;
      const show = () => {
        const q = list.find(e => e.id === followed && !e.finished) || list.find(e => !e.finished); followed = q?.id ?? null; if (goal && q) goal.set(q.steps[q.steps.length - 1]);
        if (!p.isOpen) return; p.body.innerHTML = list.length ? '' : '<p style="color:var(--dim)">Nothing yet.</p>';
        for (const e of [...list.filter(e => e.id === followed), ...list.filter(e => !e.finished && e.id !== followed), ...list.filter(e => e.finished)]) {
          const d = document.createElement('div'), now = e.id === followed; d.style.cssText = `padding:.7em .9em;margin-bottom:.6em;border:1px solid ${now ? 'var(--a)' : 'var(--line)'};border-radius:var(--r);cursor:${e.finished ? 'default' : 'pointer'};opacity:${e.finished ? .55 : 1}`;
          d.innerHTML = `<b style="font-size:1.1em">${e.finished ? '&#10003; ' : ''}${esc(e.title)}</b>${now ? ' <small style="color:var(--a)">followed</small>' : ''}<p style="margin:.35em 0 0">${esc(e.steps[e.steps.length - 1])}</p>${e.steps.length > 1 ? `<p style="margin:.3em 0 0;color:var(--dim);font-size:.85em">${e.steps.slice(0, -1).reverse().map(esc).join('<br>')}</p>` : ''}`;
          if (!e.finished) d.onclick = () => { followed = e.id; show(); }; p.body.append(d);
        }
      };
      const get = id => list.find(e => e.id === id);
      p.onOpen = show; addEventListener('keydown', e => { if (e.code !== k || e.repeat || !cfg) return; if (p.isOpen) p.close(); else if (ui.playing) p.open(); });
      return Object.assign(p, {
        add(id, title, text) { if (get(id)) return; list.push({ id, title, steps: [text], finished: false }); followed ??= id; show(); if (ui.state === 'playing') ui.toast('New in your journal: ' + title, { icon: 'book' }); },
        step(id, text) { const e = get(id); if (!e || e.steps[e.steps.length - 1] === text) return; e.steps.push(text); show(); },
        done(id, text) { const e = get(id); if (!e || e.finished) return; if (text) e.steps.push(text); e.finished = true; show(); if (goal && !list.some(q => !q.finished)) goal.set(text || 'Nothing left to do'); },
        follow(id) { followed = id; show(); }, get entries() { return list; },
        toJSON() { return { list, followed }; }, load(d) { list.length = 0; for (const e of d?.list || []) list.push(e); followed = d?.followed ?? null; show(); },
      });
    },
    // ---------- panels ----------
    panel({ title: h = '', icon: n, width = '34em' } = {}) {
      const e = el('k-panel k-card', `<h2>${ic(n, { size: 36 })}${esc(h)}</h2><button class="k-btn k-x2" aria-label="Close">${icon('cross', { size: 16, flat: true, color: t.ink })}</button><div class="k-body"></div>`, root); e.style.width = width; e.hidden = true;
      const p = { el: e, body: e.querySelector('.k-body'), get isOpen() { return !e.hidden; }, open() { e.hidden = false; panels.add(p); root.dataset.p = 1; free(); p.onOpen?.(); }, close() { if (e.hidden) return; e.hidden = true; panels.delete(p); if (!panels.size) delete root.dataset.p; grab(); p.onClose?.(); }, toggle() { e.hidden ? p.open() : p.close(); } };
      e.querySelector('.k-x2').onclick = () => p.close(); return p;
    },
    /** someone talks: ui.dialogue('Elder Maren', 'Bring back the stones.', [['I will', () => quest = 1], ['Not now']]). Pauses play while open; a button closes it, then runs its function */
    dialogue(name, text, buttons = [['Goodbye']], { icon: n = 'chat' } = {}) {
      const d = this._talk ||= this.panel({ title: ' ', icon: n, width: '30em' }); d.el.querySelector('h2').lastChild.textContent = name; d.body.innerHTML = '';
      const p = document.createElement('p'); p.textContent = text; p.style.margin = '0 0 1.2em'; d.body.append(p);
      for (const [label, go] of buttons) { const b = document.createElement('button'); b.className = 'k-btn main'; b.textContent = label; b.style.marginRight = '.6em'; b.onclick = () => { d.close(); go?.(); }; d.body.append(b); }
      d.open(); return d;
    },
  };
  return ui;
}
