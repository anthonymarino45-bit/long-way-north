// save.js: saving and "Continue" in three steps.
//   const save = createSave('mygame', { state: () => ({ pos: hero.root.position.toArray(), hp: hp.value, inv }),      // plain data, ids and numbers
//                                       load: d => { hero.root.position.fromArray(d.pos); hp.value = d.hp; inv.load(d.inv); } });
//   ui.start({ title, onStart() { save.clear(); begin(); }, ...save.title });      // "Continue" + "New game" on the title screen
//   every frame while playing: save.tick(dt)      saves by itself every 20 s      save.now() at each step, chest and win
//   blocked: () => down.inside      no saving while this is true (inside a dungeon)
export function createSave(name, { state, load, every = 20, blocked = null }) {
  const key = 'save:' + name; let t = 0;
  const read = () => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const api = {
    get exists() { return !!read(); }, get data() { return read(); },
    now() { t = 0; if (blocked?.()) return false; try { localStorage.setItem(key, JSON.stringify(state())); return true; } catch (e) { console.warn('Not saved: ' + e.message); return false; } },
    tick(dt) { if ((t += dt) >= every) api.now(); },
    load() { const d = read(); if (d) load(d); return !!d; },
    clear() { t = 0; try { localStorage.removeItem(key); } catch {} },
  };
  api.title = { canContinue: () => api.exists, onContinue: () => api.load() };
  return api;
}
