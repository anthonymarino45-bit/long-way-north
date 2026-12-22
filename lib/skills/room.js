// room.js: joins the browsers of up to 4 players with a 5-letter code. No server of your own, no library: they meet at PeerJS's free public server, then talk directly (WebRTC).
//   coop.js uses this for you. On its own:  const room = await hostRoom('my-game');  room.code   |   const room = await joinRoom('my-game', 'K7M2P');
//   room.onJoin = peer => {}   room.onLeave = peer => {}   room.onMessage = (data, peer) => {}      peer.id 1..3 (the host is 0)
//   room.send(data)  to all (a guest: to the host)     room.send(data, { to: peer, fast: true })  fast = may be lost: positions only
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
const word = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTERS[b % LETTERS.length]).join('');
export const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const tag = p => ({ type: 'data', connectionId: p.connectionId }); // the meeting server drops a message without these two
const PART = 15000, MAX = 4e6;

/** the meeting place: passes a few messages until the players have found each other */
function meet(id, onMail, onDown) {
  const token = word(10); let ws, beat, closed = false;
  const api = { close() { closed = true; clearInterval(beat); ws?.close(); }, mail: (dst, type, payload) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ type, dst, payload })); } };
  const open = () => new Promise((ok, no) => {
    ws = new WebSocket(`wss://0.peerjs.com/peerjs?key=peerjs&id=${id}&token=${token}&version=1.5.4`); const late = setTimeout(() => { ws.close(); no(new Error('The meeting server does not answer. Check the internet connection.')); }, 12000);
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'OPEN') { clearTimeout(late); clearInterval(beat); beat = setInterval(() => ws.readyState === 1 && ws.send('{"type":"HEARTBEAT"}'), 5000); ok(api); } else if (m.type === 'ID-TAKEN') { clearTimeout(late); no(Object.assign(new Error('taken'), { taken: true })); } else onMail(m); };
    ws.onerror = () => { clearTimeout(late); no(new Error('The meeting server cannot be reached. Check the internet connection.')); };
    ws.onclose = () => { clearInterval(beat); if (!closed) onDown?.(open); };
  });
  return open();
}

/** one direct line to another player: a sure channel for events, a fast one for positions */
function line(pc, sure, fast, onData, onEnd) {
  let ended = false, parts = {}, n = 0; const L = { pc, open: false, last: performance.now(), send(data, quick) { const t = JSON.stringify(data); if (quick) { if (fast.readyState === 'open' && fast.bufferedAmount < 60000) fast.send(t); return; } if (sure.readyState !== 'open') return; if (t.length < PART) return void sure.send(t); const k = ++n, all = Math.ceil(t.length / PART); for (let i = 0; i < all; i++) sure.send(`#${k},${i},${all},` + t.slice(i * PART, (i + 1) * PART)); }, end() { if (ended) return; ended = true; clearInterval(tick); try { pc.close(); } catch { /* closed already */ } onEnd?.(); } };
  const take = e => { L.last = performance.now(); let t = e.data; if (t === '~') return; if (t[0] === '#') { const [, k, i, all] = /^#(\d+),(\d+),(\d+),/.exec(t) || []; if (!k || all * PART > MAX) return; const p = parts[k] ||= []; p[+i] = t.slice(t.indexOf(',', t.indexOf(',', t.indexOf(',') + 1) + 1) + 1); if (p.filter(x => x != null).length < +all) return; delete parts[k]; t = p.join(''); } let d; try { d = JSON.parse(t); } catch { return; } onData(d); };
  sure.onmessage = fast.onmessage = take; sure.onclose = () => L.end(); pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') L.end(); });
  const tick = setInterval(() => { if (sure.readyState !== 'open') return; sure.send('~'); if (performance.now() - L.last > 12000) L.end(); }, 3000); // a player whose browser just vanished
  return L;
}
const NEEDS = 'Both of you are online, but a direct connection was refused. A phone hotspot, a VPN or a strict school or work network does this: try another network.';

export async function hostRoom(game, { max = 4, code = null } = {}) {
  const lines = new Map(), pending = new Map(); let place, gone = false;
  const room = { host: true, me: 0, code: null, peers: [], onJoin: null, onLeave: null, onMessage: null,
    send(d, { to = null, fast = false, except = null } = {}) { for (const p of room.peers) if ((to == null || p === to) && p !== except) p.line.send(d, fast); },
    close() { gone = true; place?.close(); for (const p of [...room.peers]) p.line.end(); } };
  const mail = async m => {
    const src = m.src; if (!src || gone) return;
    if (m.type === 'OFFER') { if (room.peers.length + pending.size >= max - 1) return place.mail(src, 'ANSWER', { ...tag(m.payload), full: true });
      const pc = new RTCPeerConnection(ICE), q = { pc, ice: [] }; pending.set(src, q); const giveUp = setTimeout(() => { if (pending.delete(src)) pc.close(); }, 25000);
      pc.onicecandidate = e => e.candidate && place.mail(src, 'CANDIDATE', { candidate: e.candidate, ...tag(m.payload) }); const ch = {};
      pc.ondatachannel = ({ channel }) => { ch[channel.label] = channel; if (!ch.sure || !ch.fast) return; let id = 1; while (room.peers.some(p => p.id === id)) id++; const peer = { id }; peer.line = line(pc, ch.sure, ch.fast, d => room.onMessage?.(d, peer), () => { const i = room.peers.indexOf(peer); if (i >= 0) { room.peers.splice(i, 1); room.onLeave?.(peer); } });
        const go = () => { if (peer.on || ch.sure.readyState !== 'open' || ch.fast.readyState !== 'open') return; peer.on = true; clearTimeout(giveUp); pending.delete(src); room.peers.push(peer); peer.line.send({ hi: id }); room.onJoin?.(peer); }; ch.sure.onopen = ch.fast.onopen = go; go(); };
      try { await pc.setRemoteDescription(m.payload.sdp); for (const c of q.ice.splice(0)) await pc.addIceCandidate(c); q.ready = true; await pc.setLocalDescription(await pc.createAnswer()); place.mail(src, 'ANSWER', { sdp: pc.localDescription, ...tag(m.payload) }); } catch { pending.delete(src); pc.close(); }
    } else if (m.type === 'CANDIDATE') { const q = pending.get(src); if (!q) return; if (q.ready) q.pc.addIceCandidate(m.payload.candidate).catch(() => {}); else q.ice.push(m.payload.candidate); }
  };
  // the players stay connected without the meeting place; it is only needed again for the next one who joins
  const back = open => { if (gone) return; setTimeout(() => { if (!gone) open().catch(() => back(open)); }, 3000); };
  for (let i = 0; ; i++) { room.code = (i === 0 && cleanCode(code)) || word(5); try { place = await meet(`${game}-${room.code}`.toLowerCase(), mail, open => place && back(open)); return room; } catch (e) { if (!e.taken || i > 4) throw e; } }
}

export async function joinRoom(game, code) {
  code = cleanCode(code); if (code.length !== 5) throw new Error('A code has 5 letters and numbers.');
  const pc = new RTCPeerConnection(ICE), sure = pc.createDataChannel('sure'), fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }), ice = [], host = `${game}-${code}`.toLowerCase(), me = tag({ connectionId: 'dc_' + word(10).toLowerCase() }); let place, ready = false, done, fail;
  const met = new Promise((a, b) => { done = a; fail = b; }), room = { host: false, me: null, code, peers: [{ id: 0 }], onJoin: null, onLeave: null, onMessage: null, send: (d, { fast: q = false } = {}) => L.send(d, q), close: () => { place?.close(); L.end(); } };
  const L = line(pc, sure, fast, d => { if (d.hi) { room.me = d.hi; done(); } else room.onMessage?.(d, room.peers[0]); }, () => { fail(new Error(NEEDS)); if (room.me) room.onLeave?.(room.peers[0]); });
  const late = setTimeout(() => fail(new Error(ready ? NEEDS : `No game answers to ${code}. Check the code, and that your friend's game is still open.`)), 20000);
  try {
    place = await meet(`${game}-guest-${word(12)}`.toLowerCase(), async m => { try { if (m.type === 'EXPIRE') fail(new Error(`There is no game with the code ${code}. Check the letters, and that your friend's game is open.`)); else if (m.type === 'ANSWER') { if (m.payload.full) return fail(new Error('That game is full.')); await pc.setRemoteDescription(m.payload.sdp); ready = true; for (const c of ice.splice(0)) await pc.addIceCandidate(c); } else if (m.type === 'CANDIDATE') { if (ready) await pc.addIceCandidate(m.payload.candidate); else ice.push(m.payload.candidate); } } catch (e) { fail(e); } }, null);
    pc.onicecandidate = e => e.candidate && place.mail(host, 'CANDIDATE', { candidate: e.candidate, ...me }); await pc.setLocalDescription(await pc.createOffer()); place.mail(host, 'OFFER', { sdp: pc.localDescription, ...me, label: me.connectionId, reliable: true, serialization: 'json' }); await met; place.close(); return room;
  } catch (e) { place?.close(); L.end(); throw e; } finally { clearTimeout(late); met.catch(() => {}); }
}
