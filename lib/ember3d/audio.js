// Ember3D · audio.js — game sound made entirely in code with the Web Audio API (no audio files):
// synthesized sound effects, 3D positional sound that follows the camera, ambient loops, and generative
// music with moods that crossfade. Browsers only start audio after a click/key press; this module
// waits for the first one automatically.
// Usage:
//   import { createAudio } from './lib/ember3d/audio.js';
//   const audio = createAudio({ volume: 0.8 });
//   audio.setListener(camera);                        // call once; positions update every audio.update()
//   audio.play('gunshot', { variant: 'rifle' });      // 2D (UI, the player's own gun)
//   audio.play('groan', { position: zombie.root.position });   // 3D: louder when near, panned left/right
//   const wind = audio.loop('wind', { volume: 0.4 }); // ambient loops: wind, rain, fire, hum, crickets, water
//   audio.music.play('tension');                      // moods: calm, adventure, tension, combat, boss, winter, dark, victory
//   audio.music.setMood('combat');                    // crossfades
//   audio.update();                                   // every frame (moves the listener with the camera)
//   audio.setVolume({ master: 1, sfx: 1, music: 0.5 }); audio.mute(true);
// Sounds: gunshot (variant pistol|rifle|shotgun), reload, empty, footstep (surface concrete|dirt|grass|wood|metal),
//   jump, land, hit (flesh impact), punch, swing (whoosh), hurt, death, groan, screech, growl, pickup, coin,
//   craft, click, hover, open, close, error, levelup, explosion, magic, heal, splash, door, bell, heartbeat.
//   Every play() accepts { volume, pitch, position, variant, surface }. Pitch and volume vary slightly each time.

export function createAudio({ volume = 0.8, sfxVolume = 1, musicVolume = 0.45 } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const engine = makeEngine(ctx, ctx.destination, { volume, sfxVolume, musicVolume });
  // autoplay policy: resume on the first gesture
  const resume = () => { if (ctx.state !== 'running') ctx.resume(); };
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, resume, { capture: true });
  return engine;
}

// Also usable with an OfflineAudioContext (for tests): makeEngine(offlineCtx, offlineCtx.destination)
export function makeEngine(ctx, destination, { volume = 0.8, sfxVolume = 1, musicVolume = 0.45 } = {}) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  const master = ctx.createGain(); master.gain.value = volume;
  const sfx = ctx.createGain(); sfx.gain.value = sfxVolume;
  const musicBus = ctx.createGain(); musicBus.gain.value = musicVolume;
  sfx.connect(comp); musicBus.connect(comp); comp.connect(master); master.connect(destination);
  const reverb = makeReverb(ctx, 1.8); const reverbSend = ctx.createGain(); reverbSend.gain.value = 0.18;
  reverbSend.connect(reverb); reverb.connect(comp);

  let listenerObj = null, muted = false;
  const voices = new Map(); // rate limit per sound name
  const noise = noiseBuffer(ctx);

  const engine = {
    ctx, master, sfx, music: null,
    setListener(object3d) { listenerObj = object3d; },
    update() {
      if (!listenerObj) return;
      const L = ctx.listener, e = listenerObj.matrixWorld.elements;
      const px = e[12], py = e[13], pz = e[14], fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
      if (L.positionX) {
        const t = ctx.currentTime;
        L.positionX.setTargetAtTime(px, t, 0.02); L.positionY.setTargetAtTime(py, t, 0.02); L.positionZ.setTargetAtTime(pz, t, 0.02);
        L.forwardX.setTargetAtTime(fx, t, 0.02); L.forwardY.setTargetAtTime(fy, t, 0.02); L.forwardZ.setTargetAtTime(fz, t, 0.02);
        L.upX.setTargetAtTime(ux, t, 0.02); L.upY.setTargetAtTime(uy, t, 0.02); L.upZ.setTargetAtTime(uz, t, 0.02);
      } else { L.setPosition(px, py, pz); L.setOrientation(fx, fy, fz, ux, uy, uz); }
    },
    setVolume({ master: m, sfx: s, music: mu } = {}) {
      if (m != null) master.gain.value = m; if (s != null) sfx.gain.value = s; if (mu != null) musicBus.gain.value = mu;
    },
    mute(on = true) { muted = on; master.gain.setTargetAtTime(on ? 0 : volume, ctx.currentTime, 0.05); },
    get muted() { return muted; },
    // Play a one-shot sound. Returns false if it was skipped (unknown name, or too many at once).
    play(name, opts = {}) {
      const fnc = SFX[name];
      if (!fnc) { console.warn('audio: unknown sound', name, '- available:', Object.keys(SFX).join(', ')); return false; }
      if (ctx.state !== 'running' && !(ctx instanceof (window.OfflineAudioContext || Object))) return false;
      const now = ctx.currentTime, list = (voices.get(name) || []).filter(t => t > now);
      if (list.length >= (opts.maxVoices || 6)) return false;
      const out = routeOut(opts);
      const dur = fnc({ ctx, out, t: now + (opts.delay || 0), noise, rnd: Math.random, pitch: (opts.pitch || 1) * (1 + (Math.random() - 0.5) * 0.08), vol: (opts.volume ?? 1) * (0.92 + Math.random() * 0.16), ...opts });
      list.push(now + (dur || 0.5)); voices.set(name, list);
      return true;
    },
    // Start an ambient loop. Returns { stop(fade), setVolume(v), setPosition(v3) }.
    loop(name, opts = {}) {
      const fnc = LOOPS[name];
      if (!fnc) { console.warn('audio: unknown loop', name, '- available:', Object.keys(LOOPS).join(', ')); return { stop() {}, setVolume() {}, setPosition() {} }; }
      const g = ctx.createGain(); g.gain.value = 0;
      g.gain.setTargetAtTime(opts.volume ?? 0.5, ctx.currentTime, 0.4);
      let panner = null;
      if (opts.position) { panner = makePanner(ctx, opts.position, opts); g.connect(panner); panner.connect(sfx); } else g.connect(sfx);
      const stopFn = fnc({ ctx, out: g, noise, ...opts });
      return {
        stop(fade = 0.6) { g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); setTimeout(() => { stopFn?.(); g.disconnect(); }, fade * 1000 + 200); },
        setVolume(v) { g.gain.setTargetAtTime(v, ctx.currentTime, 0.1); },
        setPosition(p) { if (panner) setPannerPos(panner, p, ctx); },
      };
    },
    // your own sound, from the building blocks: audio.register('horn', (o, make) => { make.tone(o, o.t, 2, { freq: 110, type: 'sawtooth', filter: { freq: 500 } }); return 2; });   then audio.play('horn')
    register(name, fn) { SFX[name] = o => fn(o, { noiseSrc, tone, voice, click }); },
    sounds: () => Object.keys(SFX), loops: () => Object.keys(LOOPS),
  };

  function routeOut(opts) {
    const g = ctx.createGain(); g.gain.value = 1;
    let node = g;
    if (opts.position) { const p = makePanner(ctx, opts.position, opts); g.connect(p); node = p; }
    node.connect(sfx);
    if (opts.reverb !== false) { const s = ctx.createGain(); s.gain.value = opts.reverb ?? 1; node.connect(s); s.connect(reverbSend); }
    setTimeout(() => { try { g.disconnect(); } catch { /* already gone */ } }, 6000);
    return g;
  }

  engine.music = makeMusic(ctx, musicBus, reverbSend, noise);
  return engine;
}

function makePanner(ctx, pos, { refDistance = 3, maxDistance = 80, rolloff = 1.2 } = {}) {
  const p = ctx.createPanner();
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = refDistance; p.maxDistance = maxDistance; p.rolloffFactor = rolloff;
  setPannerPos(p, pos, ctx);
  return p;
}
function setPannerPos(p, pos, ctx) {
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
}

function noiseBuffer(ctx) {
  const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function makeReverb(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const conv = ctx.createConvolver(); conv.buffer = b; return conv;
}

// ---------- building blocks ----------
function env(ctx, param, t, { a = 0.005, d = 0.1, s = 0, r = 0.1, peak = 1, hold = 0 }) {
  param.cancelScheduledValues(t); param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.exponentialRampToValueAtTime(Math.max(0.0001, peak * s || 0.0001), t + a + d);
  if (hold) param.setValueAtTime(Math.max(0.0001, peak * s || 0.0001), t + a + d + hold);
  param.exponentialRampToValueAtTime(0.0001, t + a + d + hold + r);
  return a + d + hold + r;
}
function noiseSrc(o, t, dur, { filter = 'lowpass', freq = 2000, q = 0.7, freqEnd = null, gain = 1, a = 0.002, d = dur, rate = 1 } = {}) {
  const { ctx, out, noise } = o;
  const src = ctx.createBufferSource(); src.buffer = noise; src.playbackRate.value = rate;
  const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain(); env(ctx, g.gain, t, { a, d, r: 0.02, peak: gain * o.vol });
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.1);
  return dur;
}
function tone(o, t, dur, { type = 'sine', freq = 440, freqEnd = null, gain = 0.5, a = 0.005, d = dur, s = 0, filter = null, detune = 0, glide = 'exp' } = {}) {
  const { ctx, out } = o;
  const osc = ctx.createOscillator(); osc.type = type; osc.detune.value = detune;
  osc.frequency.setValueAtTime(freq * o.pitch, t);
  if (freqEnd) glide === 'exp' ? osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd * o.pitch), t + dur) : osc.frequency.linearRampToValueAtTime(freqEnd * o.pitch, t + dur);
  const g = ctx.createGain(); env(ctx, g.gain, t, { a, d, s, r: 0.03, peak: gain * o.vol });
  let n = osc;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq; f.Q.value = filter.q || 1; osc.connect(f); n = f; }
  n.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.1);
  return { osc, dur };
}

// ---------- sound effects ----------
const SFX = {
  gunshot(o) {
    const { t } = o, v = o.variant || 'rifle';
    const P = { pistol: [0.18, 2600, 0.9, 140], rifle: [0.24, 3200, 1.0, 110], shotgun: [0.42, 1800, 1.25, 80] }[v] || [0.24, 3200, 1, 110];
    noiseSrc(o, t, 0.03, { filter: 'highpass', freq: 1500, gain: 1.4 });                       // crack
    noiseSrc(o, t, P[0], { filter: 'lowpass', freq: P[1], freqEnd: 300, gain: P[2] });         // blast
    tone(o, t, 0.16, { type: 'sine', freq: P[3], freqEnd: 40, gain: 1.1 });                    // thump
    noiseSrc(o, t + 0.05, P[0] * 2.5, { filter: 'bandpass', freq: 700, freqEnd: 200, gain: 0.25, a: 0.02 }); // tail
    return P[0] * 3;
  },
  reload(o) { const { t } = o; click(o, t, 2200, 0.5); click(o, t + 0.28, 1500, 0.6); noiseSrc(o, t + 0.3, 0.08, { filter: 'bandpass', freq: 900, gain: 0.4 }); click(o, t + 0.62, 2800, 0.7); return 0.8; },
  empty(o) { click(o, o.t, 3200, 1.6); click(o, o.t + 0.02, 1600, 0.8); return 0.1; },
  footstep(o) {
    const { t } = o, s = o.surface || 'concrete';
    const P = { concrete: ['bandpass', 1800, 0.05, 0.55], dirt: ['lowpass', 700, 0.09, 0.6], grass: ['highpass', 2500, 0.12, 0.3], wood: ['bandpass', 600, 0.06, 0.6], metal: ['bandpass', 3000, 0.07, 0.4] }[s] || ['bandpass', 1500, 0.06, 0.5];
    noiseSrc(o, t, P[2], { filter: P[0], freq: P[1] * (0.85 + o.rnd() * 0.3), gain: P[3] * 1.8, q: 1.2 });
    tone(o, t, 0.05, { freq: s === 'wood' ? 160 : s === 'metal' ? 420 : 90, freqEnd: 50, gain: s === 'metal' ? 0.15 : 0.25 });
    return 0.15;
  },
  jump(o) { noiseSrc(o, o.t, 0.14, { filter: 'bandpass', freq: 600, freqEnd: 1400, gain: 1.2, q: 1.2 }); tone(o, o.t, 0.08, { freq: 140, freqEnd: 90, gain: 0.25 }); return 0.15; },
  land(o) { noiseSrc(o, o.t, 0.1, { filter: 'lowpass', freq: 500, gain: 0.7 }); tone(o, o.t, 0.12, { freq: 80, freqEnd: 40, gain: 0.6 }); return 0.15; },
  hit(o) { noiseSrc(o, o.t, 0.09, { filter: 'lowpass', freq: 900, gain: 0.9 }); tone(o, o.t, 0.1, { freq: 130, freqEnd: 60, gain: 0.7 }); noiseSrc(o, o.t + 0.01, 0.12, { filter: 'bandpass', freq: 2200, gain: 0.25, q: 3 }); return 0.2; },
  punch(o) { noiseSrc(o, o.t, 0.07, { filter: 'lowpass', freq: 1200, gain: 0.8 }); tone(o, o.t, 0.08, { freq: 180, freqEnd: 70, gain: 0.6 }); return 0.12; },
  swing(o) { noiseSrc(o, o.t, 0.28, { filter: 'bandpass', freq: 400, freqEnd: 2200, gain: 1.6, q: 1.5, a: 0.08 }); return 0.3; },
  hurt(o) { voice(o, o.t, 0.28, 210, 160, 'ah'); return 0.35; },
  death(o) { voice(o, o.t, 0.9, 190, 90, 'oh'); return 1; },
  groan(o) { const f = 75 + o.rnd() * 35; voice(o, o.t, 1.1 + o.rnd() * 0.6, f, f * 0.8, o.rnd() < 0.5 ? 'oh' : 'uh', true); return 1.8; },
  screech(o) { voice(o, o.t, 0.6, 420, 300, 'ee', true); noiseSrc(o, o.t, 0.5, { filter: 'bandpass', freq: 2500, gain: 0.3, q: 2 }); return 0.7; },
  growl(o) { voice(o, o.t, 0.8, 60, 55, 'uh', true); noiseSrc(o, o.t, 0.8, { filter: 'lowpass', freq: 400, gain: 0.4, a: 0.1 }); return 0.9; },
  pickup(o) { tone(o, o.t, 0.09, { type: 'triangle', freq: 880, gain: 0.35 }); tone(o, o.t + 0.07, 0.18, { type: 'triangle', freq: 1320, gain: 0.35 }); return 0.3; },
  coin(o) { tone(o, o.t, 0.07, { type: 'square', freq: 988, gain: 0.18, filter: { freq: 4000 } }); tone(o, o.t + 0.07, 0.3, { type: 'square', freq: 1319, gain: 0.18, filter: { freq: 4000 } }); return 0.4; },
  craft(o) { click(o, o.t, 1800, 0.5); click(o, o.t + 0.12, 1400, 0.5); [523, 659, 784].forEach((f, i) => tone(o, o.t + 0.25 + i * 0.07, 0.25, { type: 'triangle', freq: f, gain: 0.25 })); return 0.6; },
  click(o) { click(o, o.t, 2400, 0.35); return 0.05; },
  hover(o) { tone(o, o.t, 0.04, { type: 'sine', freq: 1800, gain: 0.08 }); return 0.05; },
  open(o) { tone(o, o.t, 0.12, { type: 'triangle', freq: 440, freqEnd: 880, gain: 0.2 }); return 0.15; },
  close(o) { tone(o, o.t, 0.12, { type: 'triangle', freq: 880, freqEnd: 440, gain: 0.2 }); return 0.15; },
  error(o) { tone(o, o.t, 0.12, { type: 'square', freq: 180, gain: 0.15, filter: { freq: 1200 } }); tone(o, o.t + 0.13, 0.18, { type: 'square', freq: 140, gain: 0.15, filter: { freq: 1200 } }); return 0.35; },
  levelup(o) { [523, 659, 784, 1047].forEach((f, i) => tone(o, o.t + i * 0.09, 0.4, { type: 'triangle', freq: f, gain: 0.25 })); return 0.8; },
  explosion(o) {
    const { t } = o;
    noiseSrc(o, t, 1.6, { filter: 'lowpass', freq: 1800, freqEnd: 120, gain: 1.6, a: 0.005 });
    tone(o, t, 0.6, { freq: 70, freqEnd: 25, gain: 1.4 });
    noiseSrc(o, t + 0.1, 2.2, { filter: 'lowpass', freq: 500, freqEnd: 80, gain: 0.5, a: 0.2 });   // rumble
    return 2.4;
  },
  magic(o) { for (let i = 0; i < 6; i++) tone(o, o.t + i * 0.05, 0.4, { type: 'sine', freq: 600 + i * 180 + o.rnd() * 60, gain: 0.12 }); noiseSrc(o, o.t, 0.6, { filter: 'highpass', freq: 5000, gain: 0.15, a: 0.1 }); return 0.8; },
  heal(o) { [392, 494, 587, 784].forEach((f, i) => tone(o, o.t + i * 0.08, 0.5, { type: 'sine', freq: f, gain: 0.18 })); return 0.9; },
  splash(o) { noiseSrc(o, o.t, 0.5, { filter: 'bandpass', freq: 1200, freqEnd: 400, gain: 0.7, q: 0.8 }); return 0.6; },
  door(o) { tone(o, o.t, 0.6, { type: 'sawtooth', freq: 95, freqEnd: 120, gain: 0.12, filter: { freq: 600, q: 6 }, a: 0.1 }); noiseSrc(o, o.t + 0.55, 0.12, { filter: 'lowpass', freq: 600, gain: 0.8 }); return 0.8; },
  bell(o) { [1, 2.76, 5.4].forEach((m, i) => tone(o, o.t, 2.2 / (i + 1), { type: 'sine', freq: 660 * m, gain: 0.25 / (i + 1), a: 0.002 })); return 2.2; },
  heartbeat(o) { for (const dt of [0, 0.18]) tone(o, o.t + dt, 0.12, { freq: 55, freqEnd: 40, gain: dt ? 0.6 : 0.9 }); return 0.4; },
};

function click(o, t, freq, gain) { noiseSrc(o, t, 0.025, { filter: 'bandpass', freq, q: 4, gain }); tone(o, t, 0.02, { type: 'square', freq: freq / 2, gain: gain * 0.2 }); }

// a growl/voice: sawtooth through vowel formant filters with wobble
const VOWELS = { ah: [800, 1150, 2900], oh: [450, 800, 2830], uh: [500, 1000, 2500], ee: [270, 2300, 3000] };
function voice(o, t, dur, f0, f1, vowel, rough = false) {
  const { ctx, out } = o;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0 * o.pitch, t); osc.frequency.linearRampToValueAtTime(f1 * o.pitch, t + dur);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = rough ? 7 + o.rnd() * 5 : 5; lg.gain.value = rough ? f0 * 0.18 : 4;
  lfo.connect(lg); lg.connect(osc.frequency);
  const g = ctx.createGain(); env(ctx, g.gain, t, { a: 0.06, d: dur * 0.5, s: 0.6, r: dur * 0.4, peak: 0.5 * o.vol });
  for (const [i, F] of VOWELS[vowel].entries()) {
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = F * (0.9 + o.rnd() * 0.2); f.Q.value = 6;
    const fg = ctx.createGain(); fg.gain.value = [1, 0.6, 0.25][i] * 3;
    osc.connect(f); f.connect(fg); fg.connect(g);
  }
  if (rough) { const src = ctx.createBufferSource(); src.buffer = o.noise; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; const ng = ctx.createGain(); ng.gain.value = 0.25; src.connect(nf); nf.connect(ng); ng.connect(g); src.start(t); src.stop(t + dur + 0.1); }
  g.connect(out); osc.start(t); lfo.start(t); osc.stop(t + dur + 0.2); lfo.stop(t + dur + 0.2);
}

// ---------- ambient loops ----------
function noiseLoop(ctx, out, noise, { filter = 'lowpass', freq = 800, q = 0.5, gain = 1, lfoRate = 0, lfoDepth = 0 }) {
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(out); src.start();
  let lfo = null;
  if (lfoRate) { lfo = ctx.createOscillator(); lfo.frequency.value = lfoRate; const lg = ctx.createGain(); lg.gain.value = lfoDepth; lfo.connect(lg); lg.connect(f.frequency); lfo.start(); }
  return () => { src.stop(); lfo?.stop(); };
}
const LOOPS = {
  wind: ({ ctx, out, noise }) => { const a = noiseLoop(ctx, out, noise, { freq: 500, q: 1.5, gain: 0.9, lfoRate: 0.13, lfoDepth: 300 }); const b = noiseLoop(ctx, out, noise, { filter: 'bandpass', freq: 1200, q: 4, gain: 0.15, lfoRate: 0.21, lfoDepth: 500 }); return () => { a(); b(); }; },
  rain: ({ ctx, out, noise }) => { const a = noiseLoop(ctx, out, noise, { filter: 'highpass', freq: 1500, gain: 0.5 }); const b = noiseLoop(ctx, out, noise, { freq: 3500, gain: 0.35 }); return () => { a(); b(); }; },
  fire: ({ ctx, out, noise }) => {
    const a = noiseLoop(ctx, out, noise, { freq: 600, gain: 0.6, lfoRate: 0.7, lfoDepth: 200 });
    let alive = true;
    const crackle = () => { if (!alive) return; const t = ctx.currentTime; noiseSrc({ ctx, out, noise, vol: 1 }, t, 0.015, { filter: 'highpass', freq: 2500 + Math.random() * 3000, gain: 0.5 + Math.random() }); setTimeout(crackle, 30 + Math.random() * 220); };
    crackle();
    return () => { alive = false; a(); };
  },
  hum: ({ ctx, out }) => { const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(); o1.frequency.value = 60; o2.frequency.value = 120; o2.type = 'triangle'; g.gain.value = 0.15; o1.connect(g); o2.connect(g); g.connect(out); o1.start(); o2.start(); return () => { o1.stop(); o2.stop(); }; },
  water: ({ ctx, out, noise }) => noiseLoop(ctx, out, noise, { filter: 'bandpass', freq: 700, q: 0.8, gain: 0.7, lfoRate: 0.3, lfoDepth: 250 }),
  crickets: ({ ctx, out }) => {
    let alive = true;
    const chirp = () => { if (!alive) return; const t = ctx.currentTime, f = 4200 + Math.random() * 600; for (let i = 0; i < 3; i++) tone({ ctx, out, vol: 1, pitch: 1 }, t + i * 0.045, 0.03, { freq: f, gain: 0.05 }); setTimeout(chirp, 250 + Math.random() * 900); };
    chirp(); return () => { alive = false; };
  },
};

// ---------- generative music ----------
// A lookahead scheduler plays chords, bass, an arpeggio/melody and drums depending on the mood.
const MOODS = {
  calm:      { bpm: 72,  root: 57, scale: [0, 2, 4, 7, 9],          prog: [0, 5, 3, 4],  pad: 0.5, bass: 0.3, arp: 0.18, drums: 0,   dark: false },
  adventure: { bpm: 104, root: 55, scale: [0, 2, 4, 5, 7, 9, 11],   prog: [0, 4, 5, 3],  pad: 0.4, bass: 0.45, arp: 0.22, drums: 0.5, dark: false },
  tension:   { bpm: 84,  root: 50, scale: [0, 1, 3, 5, 7, 8, 10],   prog: [0, 0, 5, 1],  pad: 0.45, bass: 0.5, arp: 0.12, drums: 0.25, dark: true },
  combat:    { bpm: 132, root: 45, scale: [0, 2, 3, 5, 7, 8, 10],   prog: [0, 5, 6, 4],  pad: 0.3, bass: 0.6, arp: 0.2, drums: 0.9, dark: true },
  dark:      { bpm: 60,  root: 43, scale: [0, 1, 3, 6, 7, 8, 11],   prog: [0, 1, 0, 6],  pad: 0.55, bass: 0.4, arp: 0,   drums: 0,   dark: true },
  boss:      { bpm: 92,  root: 38, scale: [0, 1, 3, 5, 7, 8, 10],   prog: [0, 0, 5, 1],  pad: 0.5, bass: 0.6, arp: 0,   drums: 0,   dark: true, war: 1 },
  winter:    { bpm: 66,  root: 50, scale: [0, 2, 3, 7, 10],         prog: [0, 3, 4, 0],  pad: 0.45, bass: 0.25, arp: 0.14, drums: 0,  dark: false },
  victory:   { bpm: 116, root: 60, scale: [0, 2, 4, 5, 7, 9, 11],   prog: [0, 3, 4, 0],  pad: 0.4, bass: 0.4, arp: 0.25, drums: 0.6, dark: false },
};
function makeMusic(ctx, bus, reverbSend, noise) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
  const wet = ctx.createGain(); wet.gain.value = 0.6; out.connect(wet); wet.connect(reverbSend);
  let mood = null, timer = null, step = 0, nextTime = 0;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const o = { ctx, out, noise, vol: 1, pitch: 1, rnd: Math.random };
  function chordNotes(m, degree) { const sc = m.scale, n = sc.length; return [0, 2, 4].map(k => { const i = degree + k; return m.root + sc[i % n] + 12 * Math.floor(i / n); }); }
  function schedule() {
    if (!mood) return;
    const m = MOODS[mood], spb = 60 / m.bpm / 2; // eighth notes
    while (nextTime < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 8), inBar = step % 8, deg = m.prog[bar % m.prog.length], chord = chordNotes(m, deg);
      if (inBar === 0 && m.pad) for (const n of chord) { // pad: two detuned saws through a soft lowpass
        for (const det of [-7, 7]) tone(o, nextTime, spb * 8, { type: 'sawtooth', freq: midi(n), gain: m.pad * 0.07, a: spb * 2, s: 0.8, detune: det, filter: { freq: m.dark ? 700 : 1100, q: 0.5 } });
      }
      if (m.bass && (inBar === 0 || inBar === 4 || (m.drums > 0.7 && inBar % 2 === 0))) tone(o, nextTime, spb * 1.8, { type: 'triangle', freq: midi(chord[0] - 12), gain: m.bass * 0.35, s: 0.4, filter: { freq: 500 } });
      if (m.arp && (m.drums > 0.4 || inBar % 2 === 0) && Math.random() < 0.85) {
        const n = chord[(step * 7 + bar) % 3] + (inBar >= 4 ? 12 : 0);
        tone(o, nextTime, spb * 1.5, { type: m.dark ? 'sine' : 'triangle', freq: midi(n), gain: m.arp * 0.22, d: spb * 1.2 });
      }
      if (m.drums) {
        if (inBar === 0 || inBar === 4 || (m.drums > 0.7 && inBar === 6)) tone(o, nextTime, 0.18, { freq: 110, freqEnd: 40, gain: m.drums * 0.6 });                 // kick
        if (inBar === 2 || inBar === 6) noiseSrc(o, nextTime, 0.14, { filter: 'bandpass', freq: 1800, gain: m.drums * 0.35 });                                  // snare
        if (m.drums > 0.4) noiseSrc(o, nextTime, 0.03, { filter: 'highpass', freq: 7000, gain: m.drums * (inBar % 2 ? 0.08 : 0.14) });                           // hat
      }
      if (m.war) { // big skin drums, low horns every second bar, a scrape of strings
        const hit = [1, 0, 0, .5, .9, 0, .6, .6][inBar] * (bar % 4 === 3 ? 1.15 : 1);
        if (hit) { tone(o, nextTime, 0.5, { freq: 92, freqEnd: 44, gain: hit * 0.75, a: 0.002 }); noiseSrc(o, nextTime, 0.09, { filter: 'lowpass', freq: 420, gain: hit * 0.5 }); }
        if (bar % 4 === 3 && inBar > 3) noiseSrc(o, nextTime + spb / 2, 0.07, { filter: 'lowpass', freq: 700, gain: 0.35 });
        if (inBar === 0 && bar % 2 === 0) for (const [n, k] of [[0, 1], [12, .5], [7, .55]]) for (const det of [-9, 0, 9]) tone(o, nextTime, spb * 7, { type: 'sawtooth', freq: midi(chord[0] + n), gain: 0.1 * k, a: 0.18, s: 0.7, detune: det, filter: { freq: 620, q: 1.2 } });
        if (bar % 4 >= 2) tone(o, nextTime, spb * 0.8, { type: 'sawtooth', freq: midi(m.root + 24 + (inBar % 2)), gain: 0.05, filter: { freq: 1500, q: 1 } });
      }
      if (m.dark && inBar === 0 && bar % 4 === 3) noiseSrc(o, nextTime, spb * 6, { filter: 'bandpass', freq: 300, freqEnd: 1200, gain: 0.12, a: spb * 3 }); // swell
      step++; nextTime += spb;
    }
  }
  return {
    moods: () => Object.keys(MOODS),
    get mood() { return mood; },
    play(name = 'calm', { volume = 1, fade = 2 } = {}) {
      if (!MOODS[name]) { console.warn('audio: unknown mood', name, '- available:', Object.keys(MOODS).join(', ')); return; }
      mood = name;
      if (!timer) { step = 0; nextTime = ctx.currentTime + 0.1; timer = setInterval(schedule, 60); schedule(); }
      out.gain.setTargetAtTime(volume, ctx.currentTime, fade / 3);
    },
    // switch mood at the next bar with a short dip so it doesn't clash
    setMood(name, { fade = 1.5 } = {}) {
      if (!MOODS[name] || name === mood) return;
      if (!timer) return this.play(name);
      const v = out.gain.value || 1;
      out.gain.setTargetAtTime(v * 0.25, ctx.currentTime, fade / 4);
      setTimeout(() => { mood = name; out.gain.setTargetAtTime(v, ctx.currentTime, fade / 3); }, fade * 500);
    },
    stop({ fade = 2 } = {}) { out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); setTimeout(() => { clearInterval(timer); timer = null; mood = null; }, fade * 1000); },
    setVolume(v) { out.gain.setTargetAtTime(v, ctx.currentTime, 0.2); },
    _schedule: schedule, // for offline rendering in tests
  };
}
