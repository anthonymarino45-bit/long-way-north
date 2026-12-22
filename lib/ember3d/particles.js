// Ember3D · particles.js — GPU-friendly particle effects (fire, smoke, sparks, magic, dust, bursts).
// Usage:
//   import { ParticleSystem, presets } from './lib/ember3d/particles.js';
//   const fire = new ParticleSystem({ ...presets.fire, max: 400 }); scene.add(fire.points);
//   fire.emitter.set(0, 0.2, 0);  fire.rate = 120;          // continuous emission (particles per second)
//   fire.burst(50, position);                                // one-off explosion / hit effect
//   fire.update(dt, camera);                                  // every frame
import * as THREE from 'three';

let softTex = null;
function softCircle() {
  if (softTex) return softTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

export const presets = {
  fire:   { life: [0.5, 1.0], speed: [0.4, 1.0], spread: 0.25, size: [0.35, 0.05], colors: [0xfff2a0, 0xff8a1e, 0x8a1a05], gravity: 1.6, additive: true, rate: 90 },
  smoke:  { life: [2.0, 3.5], speed: [0.3, 0.6], spread: 0.3, size: [0.4, 1.6], colors: [0x6a6a6a, 0x3a3a3a], gravity: 0.35, additive: false, opacity: 0.45, rate: 20 },
  sparks: { life: [0.3, 0.8], speed: [2.5, 5.0], spread: 1.0, size: [0.08, 0.02], colors: [0xffffff, 0xffc04a, 0xff5a1a], gravity: -9, additive: true, rate: 0 },
  magic:  { life: [0.6, 1.4], speed: [0.2, 0.8], spread: 1.0, size: [0.2, 0.02], colors: [0xe0d0ff, 0x8a5cff, 0x2a0a6a], gravity: 0.4, additive: true, rate: 60 },
  dust:   { life: [0.6, 1.2], speed: [0.5, 1.5], spread: 1.0, size: [0.15, 0.5], colors: [0xb8a88a, 0x8a7a60], gravity: 0.2, additive: false, opacity: 0.5, rate: 0 },
  blood:  { life: [0.4, 0.8], speed: [1.5, 3.0], spread: 0.8, size: [0.07, 0.04], colors: [0xa01010, 0x500000], gravity: -9, additive: false, rate: 0 },
};

export class ParticleSystem {
  constructor({ max = 500, life = [0.5, 1], speed = [0.5, 1], spread = 0.5, size = [0.3, 0.05], colors = [0xffffff], gravity = 0, additive = true, opacity = 1, rate = 0, direction = new THREE.Vector3(0, 1, 0) } = {}) {
    Object.assign(this, { max, life, speed, spread, size, gravity, rate, direction: direction.clone().normalize() });
    this.colors = colors.map(c => new THREE.Color(c));
    this.emitter = new THREE.Vector3();
    this.p = []; this.acc = 0;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.sz = new Float32Array(max); this.alpha = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sz, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: softCircle() }, opacity: { value: opacity }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vColor; varying float vAlpha; uniform float scale;
        void main(){ vColor = color; vAlpha = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec3 vColor; varying float vAlpha;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vColor, t.a * vAlpha * opacity); if (gl_FragColor.a < 0.01) discard; }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  spawn(at) {
    if (this.p.length >= this.max) return;
    const r = (a) => a[0] + Math.random() * (a[1] - a[0]);
    const d = this.direction.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(this.spread)).normalize();
    this.p.push({ x: at.clone(), v: d.multiplyScalar(r(this.speed)), t: 0, life: r(this.life) });
  }

  burst(n, at = this.emitter) { for (let i = 0; i < n; i++) this.spawn(at); }

  update(dt) {
    dt = Math.min(dt, 0.1);
    if (this.rate > 0) { this.acc += dt * this.rate; while (this.acc >= 1) { this.spawn(this.emitter); this.acc--; } }
    const c = new THREE.Color();
    let n = 0;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.t += dt;
      if (q.t >= q.life) { this.p.splice(i, 1); continue; }
      q.v.y += this.gravity * dt;
      q.v.multiplyScalar(1 - 0.6 * dt);
      q.x.addScaledVector(q.v, dt);
    }
    for (const q of this.p) {
      const k = q.t / q.life;
      const seg = k * (this.colors.length - 1), a = Math.floor(seg), b = Math.min(a + 1, this.colors.length - 1);
      c.copy(this.colors[a]).lerp(this.colors[b], seg - a);
      this.pos.set([q.x.x, q.x.y, q.x.z], n * 3);
      this.col.set([c.r, c.g, c.b], n * 3);
      this.sz[n] = this.size[0] + (this.size[1] - this.size[0]) * k;
      this.alpha[n] = Math.min(1, k * 8) * (1 - k);
      n++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const a of ['position', 'color', 'size', 'alpha']) g.attributes[a].needsUpdate = true;
  }
}
