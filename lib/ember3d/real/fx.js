// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Particles, tracers, decals, flashes, explosions, persistent smoke.
import * as THREE from 'three';
import { G, rand, clamp, V } from './core.js';
import { puffTex, holeTex, scorchTex } from './textures.js';
class Particles {
  constructor(scene, max, add) {
    this.max = max; this.n = 0; this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max); this.r = new Float32Array(max); this.d = [];
    const g = new THREE.BufferGeometry(); const at = (n, a, k) => { const q = new THREE.BufferAttribute(a, k); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); }; at('position', this.p, 3); at('aC', this.c, 4); at('aS', this.s, 1); at('aR', this.r, 1);
    this.m = new THREE.ShaderMaterial({ uniforms: { t: { value: puffTex(add) }, h: { value: 500 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 aC;attribute float aS;attribute float aR;varying vec4 vC;varying float vR;varying vec3 vS;uniform float h;void main(){vC=aC;vS=(viewMatrix*vec4(-.78,.59,-.24,0.)).xyz;vR=aR;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aS*h/max(.3,-m.z),900.);vC.a*=smoothstep(.4,1.6,-m.z);}',
      fragmentShader: 'uniform sampler2D t;varying vec4 vC;varying float vR;varying vec3 vS;void main(){vec2 q=gl_PointCoord-.5;float c=cos(vR),s=sin(vR);q=vec2(q.x*c-q.y*s,q.x*s+q.y*c);if(dot(q,q)>.25)discard;vec4 k=texture2D(t,q+.5);' + (add ? 'gl_FragColor=vec4(vC.rgb*k.rgb,vC.a*k.a);}' : 'vec2 n=k.rg*2.-1.;n=vec2(n.x*c+n.y*s,-n.x*s+n.y*c);n.y=-n.y;float l=clamp(dot(vec3(n,k.b*.8),normalize(vec3(vS.x,vS.y,.45)))*.5+.5,0.,1.);gl_FragColor=vec4(vC.rgb*mix(vec3(.5,.56,.66),vec3(1.35,1.18,.95),l*l*1.15)*(.7+k.b*.4),vC.a*k.a);}') });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = add ? 6 : 5; scene.add(this.o);
  }
  add(x, y, z, o) { if (this.d.length >= this.max) this.d.shift(); this.d.push({ x, y, z, vx: 0, vy: 0, vz: 0, g: 0, dr: 1, s0: .3, s1: 1, l: 1, a: 1, r: 1, G: 1, b: 1, rot: rand(0, 6), w: rand(-1, 1), t: 0, ...o }); }
  update(dt) {
    let j = 0; const D = this.d;
    for (let i = 0; i < D.length; i++) { const q = D[i]; q.t += dt; if (q.t >= q.l) continue; const k = Math.exp(-q.dr * dt); q.vx *= k; q.vy = q.vy * k - q.g * dt; q.vz *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.g > 3 && q.y < .03) { q.y = .03; q.vy *= -.3; q.vx *= .6; q.vz *= .6; } const u = q.t / q.l; q.rot += q.w * dt; this.p[j * 3] = q.x; this.p[j * 3 + 1] = q.y; this.p[j * 3 + 2] = q.z; this.c[j * 4] = q.r; this.c[j * 4 + 1] = q.G; this.c[j * 4 + 2] = q.b; this.c[j * 4 + 3] = q.a * (q.fi && u < .15 ? u / .15 : 1) * (1 - u * u); this.s[j] = q.s0 + (q.s1 - q.s0) * Math.sqrt(u); this.r[j] = q.rot; D[j++] = q; }
    D.length = j; const g = this.o.geometry; g.setDrawRange(0, j); for (const n in g.attributes) { const a = g.attributes[n]; a.clearUpdateRanges(); if (j) { a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; } }
  }
}
let scor, scI = 0, sm, fl, tr, trs = [], dec, decI = 0, lights = [], li = 0, rings = [], shakes = 0; const em = []; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = V(), _b = V(), Z = V(0, 0, 1);
export const fx = {
  shake: 0,
  init(scene) {
    sm = new Particles(scene, 1400, false); fl = new Particles(scene, 700, true);
    tr = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, .012, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.1), transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }), 60); tr.frustumCulled = false; scene.add(tr);
    dec = new THREE.InstancedMesh(new THREE.PlaneGeometry(.16, .16), new THREE.MeshBasicMaterial({ map: holeTex(), color: 0x6a655c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 160); dec.frustumCulled = false; _m.makeScale(0, 0, 0); for (let i = 0; i < 160; i++) dec.setMatrixAt(i, _m); scene.add(dec);
    scor = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: scorchTex(), color: 0x383430, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 24); scor.frustumCulled = false; scor.userData.noAO = true; for (let i = 0; i < 24; i++) scor.setMatrixAt(i, _m); scene.add(scor);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffa850, 0, 14, 1.8); scene.add(l); lights.push(l); }
    const rg = new THREE.RingGeometry(.75, .95, 36); rg.rotateX(-Math.PI / 2); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: 2 })); r.visible = false; scene.add(r); rings.push(r); }
  },
  light(p, i) { const l = lights[li++ % 3]; l.position.copy(p); l.intensity = i; },
  muzzle(p, dx, dy, dz, big = 1) { fl.add(p.x, p.y, p.z, { r: 5, G: 3, b: 1.2, s0: .16 * big, s1: .3 * big, l: .04, a: .75 }); fl.add(p.x + dx * .2, p.y + dy * .2, p.z + dz * .2, { r: 4, G: 2, b: .7, s0: .1 * big, s1: .2 * big, l: .035, a: .7 }); sm.add(p.x + dx * .3, p.y + dy * .3, p.z + dz * .3, { vx: dx * 1.5, vy: .4, vz: dz * 1.5, dr: 4, r: .6, G: .6, b: .6, s0: .12, s1: .6, l: .5, a: .22 }); this.light(p, 9 * big); },
  casing(p, rx, rz) { sm.add(p.x, p.y, p.z, { vx: rx * rand(1.5, 2.5), vy: rand(1.5, 2.6), vz: rz * rand(1.5, 2.5), g: 9.8, dr: .2, r: 1, G: .75, b: .3, s0: .05, s1: .05, l: .9 }); },
  tracer(a, b) { if (trs.length > 58) trs.shift(); const d = a.distanceTo(b); if (d < 2) return; trs.push({ a: a.clone(), b: b.clone(), d, t: 0 }); },
  impact(x, y, z, nx, ny, nz, flesh) {
    if (flesh) { for (let i = 0; i < 5; i++) sm.add(x, y, z, { vx: rand(-1, 1), vy: rand(-.2, 1.2), vz: rand(-1, 1), g: 5, dr: 3, r: .085, G: .009, b: .007, s0: .05, s1: .2, l: .32, a: .65 }); return; }
    for (let i = 0; i < 4; i++) sm.add(x, y, z, { vx: nx * rand(.5, 2) + rand(-.6, .6), vy: ny * rand(.5, 2) + rand(0, .8), vz: nz * rand(.5, 2) + rand(-.6, .6), dr: 3, r: .55, G: .5, b: .42, s0: .08, s1: rand(.4, .9), l: rand(.4, .8), a: .42 });
    for (let i = 0; i < 3; i++) fl.add(x, y, z, { vx: nx * 4 + rand(-2, 2), vy: ny * 4 + rand(0, 3), vz: nz * 4 + rand(-2, 2), g: 9, dr: 1, r: 3, G: 1.6, b: .6, s0: .05, s1: .02, l: .25 });
    _a.set(nx, ny, nz); _q.setFromUnitVectors(Z, _a); _m.compose(_b.set(x + nx * .015, y + ny * .015, z + nz * .015), _q, _a.setScalar(rand(.7, 1.2))); dec.setMatrixAt(decI++ % 160, _m); dec.instanceMatrix.needsUpdate = true;
  },
  splash(dt) { if (Math.random() > dt * 70) return; const a = Math.floor(rand(0, 10)) * .62832 + .2, x = Math.cos(a) * 1.72, z = -3 + Math.sin(a) * 1.72; for (let i = 0; i < 2; i++) sm.add(x, .55, z, { vx: rand(-.7, .7), vy: rand(.6, 1.6), vz: rand(-.7, .7), g: 9, dr: .4, r: .85, G: .92, b: .95, s0: .035, s1: .02, l: .35, a: .7 }); if (Math.random() < .3) sm.add(x, .6, z, { vy: .25, dr: 1, r: .8, G: .86, b: .88, s0: .2, s1: .7, l: .7, a: .1 }); },
  step(x, z) { sm.add(x, .05, z, { vy: .25, r: .5, G: .46, b: .38, s0: .1, s1: .45, l: .6, a: .13 }); },
  explode(x, y, z, k = 1) {
    this.light(V(x, y + 1, z), 260 * k); if (y < 1.2) { _m.compose(_b.set(x, .065 + (scI % 8) * .002, z), _q.setFromAxisAngle(_a.set(0, 1, 0), rand(0, 6)), _a.setScalar(rand(4.5, 6) * k)); scor.setMatrixAt(scI++ % 24, _m); scor.instanceMatrix.needsUpdate = true; }
    fl.add(x, y + .6, z, { r: 9, G: 6, b: 3, s0: 3 * k, s1: 6 * k, l: .09, a: .9 });
    for (let i = 0; i < 18; i++) { const a = rand(0, 6.28), v = rand(4, 8) * k; sm.add(x, .25, z, { vx: Math.cos(a) * v, vy: rand(.1, .7), vz: Math.sin(a) * v, dr: 2.6, r: .42, G: .37, b: .3, s0: .6, s1: rand(2.2, 3.6) * k, l: rand(1.6, 3.2), a: .3 }); }
    for (let i = 0; i < 10; i++) { const v = rand(6, 13) * Math.sqrt(k), a = rand(0, 6.28), q = rand(.05, .3) * v; sm.add(x, y + .2, z, { vx: Math.cos(a) * q, vy: v, vz: Math.sin(a) * q, g: 7, dr: 1.1, r: .14, G: .115, b: .09, s0: .35, s1: rand(1.2, 2) * k, l: rand(1, 1.7), a: .75 }); }
    for (let i = 0; i < 16 * k; i++) fl.add(x, y + .3, z, { vx: rand(-5, 5) * k, vy: rand(1, 7) * k, vz: rand(-5, 5) * k, dr: 4, r: rand(3, 5), G: rand(1, 2), b: .35, s0: 1 * k, s1: 2.6 * k, l: rand(.25, .6), a: .8 });
    for (let i = 0; i < 22 * k; i++) { const g = rand(.05, .2); sm.add(x + rand(-.5, .5), y + .3, z + rand(-.5, .5), { vx: rand(-4, 4) * k, vy: rand(1, 6) * k, vz: rand(-4, 4) * k, dr: 2.2, g: -.4, r: g * 1.1, G: g, b: g * .9, s0: .9 * k, s1: rand(3, 5) * k, l: rand(1.4, 3), a: .7 }); }
    for (let i = 0; i < 26; i++) sm.add(x, y + .2, z, { vx: rand(-8, 8) * k, vy: rand(3, 11) * k, vz: rand(-8, 8) * k, g: 12, dr: .3, r: .1, G: .09, b: .07, s0: rand(.08, .25), s1: .08, l: rand(1, 2) });
    for (let i = 0; i < 18; i++) fl.add(x, y + .3, z, { vx: rand(-9, 9), vy: rand(2, 11), vz: rand(-9, 9), g: 9, dr: .6, r: 5, G: 2.4, b: .7, s0: .09, s1: .03, l: rand(.5, 1.1) });
    if (G.camera) this.shake = Math.max(this.shake, clamp(1.4 * k - G.camera.position.distanceTo(_a.set(x, y, z)) / 28, 0, 1.2));
  },
  emitter(x, y, z, o) { const e = { x, y, z, rate: 4, size: 1, fire: false, t: 0, ...o }; em.push(e); return e; },
  ring(x, z, col) { const r = rings.find(q => !q.visible) || rings[0]; r.visible = true; r.position.set(x, .08, z); r.material.color.set(col); r.userData.t = 0; },
  chimney(x, y, z) { this.emitter(x, y, z, { rate: 1.2, size: .5, pale: 1 }); },
  update(dt, H) {
    sm.m.uniforms.h.value = fl.m.uniforms.h.value = H;
    for (const l of lights) l.intensity *= Math.exp(-18 * dt);
    const cp = G.camera.position;
    for (const e of em) { e.t += dt * e.rate; while (e.t > 1) { e.t -= 1; if (Math.hypot(e.x - cp.x, e.z - cp.z) > 110 && Math.random() < .5) continue; const s = e.size, g = e.pale ? rand(.5, .62) : rand(.06, .16); sm.add(e.x + rand(-.4, .4) * s, e.y, e.z + rand(-.4, .4) * s, { vx: rand(.3, .9), vy: rand(1.2, 2) * Math.sqrt(s), vz: rand(-.3, .2), dr: .12, r: g * 1.05, G: g, b: g * .97, s0: .6 * s, s1: rand(3, 5) * s, l: rand(4, 6), a: e.pale ? .2 : .42, fi: 1 }); if (e.fire) for (let i = 0; i < 2; i++) fl.add(e.x + rand(-.5, .5) * s, e.y + rand(-.2, .2), e.z + rand(-.5, .5) * s, { vy: rand(1, 2.4) * Math.sqrt(s), dr: .6, r: 3.2, G: rand(.9, 1.4), b: .25, s0: .7 * s, s1: .15 * s, l: rand(.4, .9), a: .55, fi: 1 }); } }
    if (Math.random() < dt * 9) { const a = rand(0, 7), q = rand(3, 22); sm.add(cp.x + Math.cos(a) * q, rand(.5, 5), cp.z + Math.sin(a) * q, { vx: rand(.4, 1), vy: rand(-.25, .1), vz: rand(-.4, .4), dr: 0, r: 1, G: .9, b: .7, s0: .03, s1: .05, l: 5, a: .5, fi: 1, w: 3 }); }
    let n = 0; for (let i = trs.length - 1; i >= 0; i--) { const t = trs[i]; t.t += dt * 210; if (t.t > t.d) { trs.splice(i, 1); continue; } } for (const t of trs) { const len = Math.min(2.6, t.d - t.t); _a.subVectors(t.b, t.a).divideScalar(t.d); _q.setFromUnitVectors(Z, _a); _b.copy(t.a).addScaledVector(_a, t.t + len / 2); _m.compose(_b, _q, _a.set(1, 1, len)); tr.setMatrixAt(n++, _m); } tr.count = n; tr.instanceMatrix.needsUpdate = true;
    for (const r of rings) if (r.visible) { r.userData.t += dt; const t = r.userData.t; r.scale.setScalar(1 + Math.sin(t * 6) * .12); r.material.opacity = clamp(2.5 - t, 0, 1) * .85; if (t > 2.5) r.visible = false; }
    sm.update(dt); fl.update(dt); this.shake = Math.max(0, this.shake - dt * 1.6);
  }
};
