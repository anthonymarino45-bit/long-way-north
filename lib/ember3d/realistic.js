// Ember3D · realistic.js — THE STANDARD LOOK (from Embers of Liberty). Start every 3D game with this unless the user wants another style.
// It makes the renderer, scene, camera, sun + soft shadows, cloudy sky, sky reflections, haze, ambient occlusion, bloom, film grading and resize.
// Usage:
//   import { createLook, createWorld, realMaterial } from './lib/ember3d/realistic.js';
//   const look = createLook({ time: 'golden' });          // 'golden' (default) | 'day' | 'overcast' | 'sunset' | 'night'
//   const { scene, camera, renderer, fx } = look;         // do NOT make another renderer, sky, sun, fog or post-processing
//   const world = createWorld(look);                      // detailed scenery, built in code; positions are in metres on flat ground y = 0
//   world.ground('lawn', { size: 300 });                  // 'lawn' | 'dirt' | 'cobble' | 'ground'
//   world.road(-5, 5, -80, 80);                           // paved rectangle x0, x1, z0, z1 (kind 'cobble' by default; grass stays off it)
//   world.house(14, 0, 12, 9, -Math.PI / 2);              // x, z, width, depth, rotation; the front faces +z before rotating. A solid building, not walk-in
//   world.tree(-8, 6); world.hedge(-8, 12, 6, 1); world.crate(3, 4); world.barrel(4, 4); world.lamp(6, 2); world.car(7, 12, 0.2);
//   const { colliders, blockers } = world.build({ grass: [-50, 50, -50, 50] });   // call ONCE after placing everything. grass = area x0, x1, z0, z1 (or leave out)
//   // every frame: look.update(dt, player.position); look.render();   // instead of renderer.render(scene, camera)
// Own models: const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.3), realMaterial('stone', { color: 0xb0a48c })); wall.castShadow = wall.receiveShadow = true;
//   Walk-in building of your own: world.indoors(x0, x1, z0, z1) before build(), or grass grows through its floor.
//   kinds: concrete brick stone plaster wood metal rust cobble roof dirt lawn ground paint gloss canvas bark plain burlap. Textures scale to metres by themselves.
// Effects: fx.muzzle(pos, dx, dy, dz) fx.tracer(from, to) fx.impact(x, y, z, nx, ny, nz, isFlesh) fx.explode(x, y, z, size) fx.emitter(x, y, z, { rate, size, fire: true })
// Another scene (a dungeon, an interior): look.show(otherScene) draws that one, look.show() goes back. For dungeons use createDungeonBelow (dungeon.js), which does it for you.
// Dark rooms and night: add PointLights/SpotLights (castShadow on 1 or 2 at most); time: 'night' lights the rest with the moon.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, cols, addCol } from './real/core.js';
import { M, UV, buildMaterials, installHaze, weather, wind } from './real/textures.js';
import { Kit } from './real/kit.js';
import { fx } from './real/fx.js';
import { buildGrass, updateGrass } from './real/grass.js';
import { RF, waterMat, renderReflection } from './real/water.js';
import { buildBags, lodBags } from './real/sandbags.js';
import * as props from './real/props.js';

export const TIMES = {
  golden:   { dir: [-.66, .5, -.2], sun: 0xffd9a6, power: 5.6, fill: 1.25, fog: 0xa9b4bd, haze: .0027, env: .95, exposure: 1.2, tint: [1, 1, 1], cloud: 0, grey: 0, glow: [1.5, 1.12, .72] },
  day:      { dir: [-.45, .8, -.3], sun: 0xfff1da, power: 5, fill: 1.35, fog: 0xb0bfcc, haze: .0022, env: .95, exposure: 1.1, tint: [.96, 1.02, 1.1], cloud: 0, grey: 0, glow: [1.15, 1.1, 1] },
  overcast: { dir: [-.5, .7, -.3], sun: 0xe2e8ee, power: 1.7, fill: 2, fog: 0x9aa3aa, haze: .006, env: 1, exposure: 1.1, tint: [.82, .86, .9], cloud: .16, grey: .8, glow: [.72, .75, .78] },
  sunset:   { dir: [-.86, .24, -.25], sun: 0xff9c5a, power: 4.8, fill: .9, fog: 0xab8a78, haze: .004, env: .8, exposure: 1.2, tint: [1.12, .82, .72], cloud: -.02, grey: 0, glow: [1.9, 1, .48] },
  night:    { dir: [-.5, .62, -.3], sun: 0x9db6ff, power: 2.4, fill: 1.1, fog: 0x121a27, haze: .006, env: 1.8, exposure: 1.4, tint: [.05, .07, .12], cloud: 0, grey: .3, glow: [.07, .09, .14], stars: 1 },
};
const SKY_V = 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const SKY_F = `varying vec3 d;uniform vec3 s,tint;uniform float t,cloud,grey,stars;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p=p*2.03+7.;a*=.5;}return r;}
float cd(vec2 q){float b=fb(q);return b+(fb(q*3.1+b)-.5)*.34;}void main(){vec3 v=normalize(d);float y=max(v.y,0.),m=max(dot(v,s),0.);vec3 c=mix(vec3(.66,.66,.62),vec3(.4,.55,.72),smoothstep(0.,.22,y));c=mix(c,vec3(.12,.27,.52),smoothstep(.12,.85,y));c=mix(c,vec3(.95,.72,.45),pow(1.-y,7.)*(.25+.5*pow(m,2.)));float sd=1.-grey;c+=sd*(vec3(1.,.66,.32)*pow(m,7.)*.4+vec3(1.,.82,.55)*pow(m,70.)*.8+vec3(1.,.9,.7)*smoothstep(.9993,.9997,m)*18.);
vec2 q=v.xz/(y+.13)*.8+vec2(t*.006,0.);float k=cd(q*1.25),cov=smoothstep(.5-cloud,.74-cloud,k)*smoothstep(.015,.16,y);float lit=clamp((k-cd(q*1.25+normalize(s.xz)*.16))*2.6+.5,0.,1.);float th=smoothstep(.55,.95,k);vec3 cc=mix(vec3(.4,.44,.52),vec3(1.3,1.14,.95),lit*(1.-th*.45)+.12);cc=mix(cc,vec3(.8,.78,.74),pow(1.-y,5.)*.6);cc+=vec3(1.,.72,.42)*pow(m,5.)*(1.-th)*.7*sd;c=mix(c,cc,cov*.94);
vec2 w=v.xz/(y+.3)*vec2(1.2,4.)+t*.003;float ci=smoothstep(.5,.9,fb(w))*smoothstep(.1,.4,y)*.3*(1.-cov);c=mix(c,vec3(.95,.92,.88),ci);c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),grey)*tint;
if(stars>0.){vec2 g=v.xz/(y+.25)*90.;float r=h(floor(g));c+=step(.988,r)*smoothstep(.35,.0,length(fract(g)-.5))*(1.-cov)*smoothstep(.03,.2,y)*(r-.985)*60.;}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const GRADE = `uniform sampler2D tDiffuse;uniform float t,dm,lo;uniform vec2 px;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+t)*43758.5);}void main(){vec3 c=texture2D(tDiffuse,u).rgb;vec3 bl=(texture2D(tDiffuse,u+vec2(px.x,0.)).rgb+texture2D(tDiffuse,u-vec2(px.x,0.)).rgb+texture2D(tDiffuse,u+vec2(0.,px.y)).rgb+texture2D(tDiffuse,u-vec2(0.,px.y)).rgb)*.25;c=clamp(c+clamp((c-bl)*.45,-.08,.08),0.,1.);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(1.0,.25,lo));c=mix(c,c*c*(3.-2.*c),.38);c*=mix(vec3(.95,.99,1.05),vec3(1.03,1.0,.95),smoothstep(0.,.7,l));vec2 q=u-.5;float v=dot(q,q);c*=1.-v*.5;c=mix(c,vec3(.45,.02,.01),clamp(v*1.5*dm+v*lo*.7,0.,.85));c+=(h(u)-.5)*.02;gl_FragColor=vec4(c,1.);}`;

// Draws the scene once into an antialiased buffer whose depth is shared with the ambient-occlusion pass.
class ScenePass extends Pass {
  constructor(scene, camera) { super(); this.s = scene; this.c = camera; this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) }); this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: this.rt.texture }, opacity: { value: 1 } }, vertexShader: CopyShader.vertexShader, fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;bool ok(vec4 c){return !(any(isnan(c))||any(isinf(c)))&&c.r>=0.&&c.g>=0.&&c.b>=0.;}void main(){vec4 c=texture2D(tDiffuse,vUv);if(!ok(c)){vec2 p=1.5/vec2(textureSize(tDiffuse,0));c=texture2D(tDiffuse,vUv+p);if(!ok(c))c=texture2D(tDiffuse,vUv-p);if(!ok(c))c=vec4(.1,.1,.1,1.);}gl_FragColor=vec4(min(c.rgb,vec3(6e4)),c.a);}', /* one broken pixel (NaN) would spread through the bloom and black out the screen */ depthTest: false, depthWrite: false })); }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(r, write) { r.setRenderTarget(this.rt); r.clear(); r.render(this.s, this.c); r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
let ready = false;
const materials = () => { if (!ready) { ready = true; buildMaterials(); } };

export function createLook({ time = 'golden', parent = document.body, fov = 62, quality = 1, shadowArea = 40, waterLevel = .03 } = {}) {
  if (typeof time === 'string' && !TIMES[time]) { const t = { dusk: 'sunset', dawn: 'sunset', evening: 'sunset', noon: 'day', morning: 'day', storm: 'overcast', cloudy: 'overcast', fog: 'overcast', midnight: 'night', dark: 'night' }[time]; console.warn(`createLook: there is no time '${time}' (${Object.keys(TIMES).join(' ')}), using '${t || 'golden'}'`); time = t || 'golden'; }
  const T = { ...TIMES.golden, ...(typeof time === 'string' ? TIMES[time] : time) }, SUN = new THREE.Vector3(...T.dir).normalize();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = T.exposure; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;'; parent.prepend(renderer.domElement); if (parent === document.body) parent.style.margin = '0';
  installHaze(SUN, T.glow);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, .05, 700); scene.fog = new THREE.FogExp2(T.fog, T.haze); camera.position.set(0, 1.7, 8); scene.add(camera); G.scene = scene; G.camera = camera;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: { s: { value: SUN }, t: { value: 0 }, tint: { value: new THREE.Vector3(...T.tint) }, cloud: { value: T.cloud }, grey: { value: T.grey }, stars: { value: T.stars || 0 } } }));
  sky.name = 'sky'; sky.renderOrder = -1; sky.frustumCulled = false; sky.raycast = () => {}; scene.add(sky);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(sky.clone()); const gr = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7a6a50).multiply(new THREE.Color(...T.tint)) })); gr.position.y = -3; es.add(gr); scene.environment = pm.fromScene(es, 0, .1, 900).texture; scene.environmentIntensity = T.env; pm.dispose();
  const fill = new THREE.HemisphereLight(0xb2c8e4, 0x84745a, T.fill), sun = new THREE.DirectionalLight(T.sun, T.power); sun.castShadow = true; const q = sun.shadow.camera; q.left = q.bottom = -shadowArea; q.right = q.top = shadowArea; q.near = 10; q.far = 190; sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6; scene.add(fill, sun, sun.target);
  materials(); const before = new Set(scene.children); fx.init(scene); const fxParts = scene.children.filter(o => !before.has(o)); let shown = scene;
  let level = quality, pr = 1, frame = 0, acc = 0, n = 0, slow = 0, dmg = 0, full = 1, good = 0, raised = false, stay = false;
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false })), sp = new ScenePass(scene, camera); composer.addPass(sp);
  const gtao = new GTAOPass(scene, camera, 8, 8), gs = gtao.setSize; gtao.setGBuffer(sp.rt.depthTexture); gtao.setSize = function (w, h) { const k = level > 1 ? .75 : .5; gs.call(this, Math.ceil(w * k), Math.ceil(h * k)); }; gtao.updateGtaoMaterial({ radius: .9, distanceExponent: 1.3, thickness: 1.2, scale: 1.3, samples: 12 });
  composer.addPass(gtao); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .16, .6, 1.1); composer.addPass(bloom); composer.addPass(new OutputPass());
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dm: { value: 0 }, px: { value: new THREE.Vector2(1, 1) }, lo: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: GRADE }); composer.addPass(grade);
  const resize = () => { const w = innerWidth || 1, h = innerHeight || 1; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); grade.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr)); };
  const setQuality = k => { level = k; gtao.enabled = k >= 1; pr = Math.min(devicePixelRatio, [.75, 1.25, 2][k]); full = pr; raised = stay = false; const s = [1024, 3072, 4096][k]; sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; resize(); };
  addEventListener('resize', resize); setQuality(quality);
  const look = {
    renderer, scene, camera, sky, sun, fill, fx, composer, bloom, gtao, grade, sunDirection: SUN, fps: 0, quality: () => level, setQuality,
    /** red screen edges for a moment: look.damage(0.6) */
    damage(a = .6) { if (a > 0) dmg = Math.min(1, Math.max(dmg, a)); },
    /** 0..1 greys the picture out when health is low */
    set lowHealth(v) { grade.uniforms.lo.value = v > 0 ? Math.min(1, v) : 0; },
    /** get another scene's materials ready in the background, so the first look at it does not stall */
    warm(s) { const was = renderer.getRenderTarget(), moved = [camera, ...fxParts].map(o => [o, o.parent]); renderer.setRenderTarget(sp.rt); for (const [o] of moved) s.add(o); const who = scene.children.filter(o => { let y = false; o.traverse(q => { if (q.isSkinnedMesh) y = !q.userData.enemy; }); return y; }).slice(0, 12);   // the hero comes along: his materials meet the new lamps too
      try { return Promise.all([renderer.compileAsync(s, camera), ...who.map(o => renderer.compileAsync(o, camera, s))]).catch(() => {}); } finally { for (const [o, p] of moved) p ? p.add(o) : s.remove(o); renderer.setRenderTarget(was); } },
    /** draw another THREE.Scene from now on (a dungeon, an interior), with the same camera and film look; show() goes back to the first one */
    show(s = scene) { RF.rfOn0.value = 0; if (shown === s) return; shown = s; sp.s = s; gtao.scene = s; s.add(camera); for (const o of fxParts) s.add(o); frame = 0; },
    get shown() { return shown; },
    /** call every frame. focus = the player's position (keeps shadows and grass around it) */
    update(dt, focus = camera.position) {
      const real = dt; dt = Math.min(dt, .1); G.focus = focus; G.time += dt; sky.material.uniforms.t.value += dt; wind.value += dt; RF.rfTime.value += dt; sky.position.copy(camera.position);
      const g = shadowArea * 2 / sun.shadow.mapSize.x * 8, x = Math.round(focus.x / g) * g, z = Math.round(focus.z / g) * g, y = focus.y || 0; sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(SUN, 95);
      updateGrass(camera.position, level); lodBags(camera.position); fx.update(dt, innerHeight * pr / (2 * Math.tan(camera.fov * Math.PI / 360)));
      dmg = Math.max(0, dmg - dt * 1.5); grade.uniforms.dm.value = dmg; grade.uniforms.t.value = (grade.uniforms.t.value + dt) % 10;
      if (document.hidden || real > .4) { acc = n = 0; return; } acc += real; n++; if (acc < 1.5) return; // two slow spells in a row: ease off the resolution, then the occlusion
      const fps = look.fps = n / acc; acc = n = 0; slow = fps < 50 ? slow + 1 : 0; good = fps > 56 ? good + 1 : 0; if (good > 3 && pr < full && !stay) { good = 0; raised = true; pr = Math.min(full, pr + .15); resize(); } /* sharp again after a stutter (loading); once it proves too much it stays down */ if (slow < 2) return; slow = 0; if (raised) stay = true; if (pr > .7) { pr = Math.max(.7, pr - .15); resize(); } else if (gtao.enabled && fps < 42) gtao.enabled = false;
    },
    render() { const first = frame === 0, odd = frame++ & 1; if (waterLevel !== null && shown === scene && (first || odd)) renderReflection(renderer, scene, camera, [0, .4, .65][level] * pr, waterLevel); renderer.shadowMap.autoUpdate = false; if (first || !odd) renderer.shadowMap.needsUpdate = true; composer.render(); },
  };
  return look;
}

const made = new Map();
// kinds people ask for that are built from another texture, and the natural colour of each kind when none is given (white looks like snow)
const ALIAS = { concrete: 'plaster', brick: 'stone', brickwork: 'stone', cement: 'plaster', planks: 'wood', steel: 'metal', iron: 'metal', grass: 'lawn', fabric: 'canvas' };
const NATURAL = { concrete: 0x77777a, cement: 0x77777a, brick: 0x8a5a48, brickwork: 0x8a5a48, stone: 0xa0957f, plaster: 0xaaa08c, wood: 0x7d6248, planks: 0x7d6248, metal: 0x6d7278, steel: 0x6d7278, iron: 0x4a4c50, rust: 0x7a5238, cobble: 0xb5aa98, dirt: 0x8a7a64, lawn: 0xc9c8a8, grass: 0xc9c8a8, ground: 0x9a9080, roof: 0x8a6a58 };
/** A weathered, textured material for any mesh of your own (see the list of kinds above). Works on scaled boxes: no UV work needed. */
export function realMaterial(kind = 'plain', { color, scale = 1, roughness, metalness } = {}) {
  color ??= NATURAL[kind] ?? 0xffffff; kind = ALIAS[kind] || kind;
  materials(); if (!M[kind]) console.warn(`realMaterial: there is no kind '${kind}', using 'plain'`); const s = M[kind] || M.plain, key = [kind, new THREE.Color(color).getHex(), scale, roughness, metalness].join(); if (made.has(key)) return made.get(key);
  const m = s.clone(); m.vertexColors = false; m.color.set(color); if (roughness !== undefined) m.roughness = roughness; if (metalness !== undefined) m.metalness = metalness;
  if (s.userData.weather) weather(m, { ...s.userData.weather, uvx: (UV[kind] || .5) / scale }); made.set(key, m); return m;
}

/** Detailed scenery. Place everything, then build() once. */
export function createWorld(look) {
  materials(); const scene = look.scene || look, kit = new Kit(), group = new THREE.Group(), paved = [], lamps = [], first = cols.length; group.name = 'world'; scene.add(group);
  const on = fn => (...a) => { const old = props.useKit(kit); try { return fn(...a); } finally { props.useKit(old); } };
  const w = {
    group, kit,
    /** keep grass out of a rectangle (floors inside buildings, yards): call before build() */
    noGrass(x0, x1, z0, z1) { paved.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]); },
    ground(kind = 'lawn', { size = 300, color } = {}) { const n = Math.ceil(size / 48), c = color ?? { lawn: 0xc9c8a8, dirt: 0xc2b6a2, cobble: 0xb5aa98 }[kind] ?? 0x9a9080; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) kit.box(kind, c, (i + .5 - n / 2) * size / n, -.5, (j + .5 - n / 2) * size / n, size / n, 1, size / n); return w; },
    road(x0, x1, z0, z1, { kind = 'cobble', color = 0xb5aa98, y = .02 } = {}) { [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)]; paved.push([x0, x1, z0, z1]); kit.box(kind, color, (x0 + x1) / 2, y - .04 + paved.length * .002, (z0 + z1) / 2, x1 - x0, .08, z1 - z0); return w; },
    /** your own box: kind, colour, centre, size, rotation; blocks the player unless solid is false */
    box(kind, color, x, y, z, sx, sy, sz, ry = 0, solid = true) { solid ? kit.bx(kind, color, x, y, z, sx, sy, sz, ry) : kit.box(kind, color, x, y, z, sx, sy, sz, ry); return w; },
    cylinder(kind, color, x, y, z, rTop, rBottom, height) { kit.cyl(kind, color, x, y, z, rTop, rBottom, height, 20); return w; },
    /** keep grass out of a rectangle (the floor of a walk-in building). Call before build() */
    indoors(x0, x1, z0, z1) { paved.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]); return w; },
    /** an invisible wall */
    block(x, z, sx, sz, ry = 0, height = 3) { addCol(x, z, sx, sz, 0, height, ry); return w; },
    /** pond or river; it mirrors the scene like the puddles do (other heights: createLook({ waterLevel: y })) */
    water(x, z, sx, sz, y = .03) { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2), waterMat('lake')); m.position.set(x, y, z); m.receiveShadow = true; m.userData.water = 1; paved.push([x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2]); group.add(m); return m; },
    lamp(x, z) { on(props.lamp)(x, z); lamps.push([x, z]); return w; },
    build({ grass = null, density = 1, groundAt = null, lampLights = 6, backdrop = 95 } = {}) {
      if (backdrop) { // distant trees and hills hide the empty horizon; backdrop: false for none, or the distance in metres
        on(() => { for (let i = 0; i < 150; i++) { const a = i / 150 * 6.283 + Math.sin(i * 7.3) * .03, r = backdrop + (i * 37 % 41), x = Math.cos(a) * r, z = Math.sin(a) * r; if (paved.some(p => x > p[0] - 3 && x < p[1] + 3 && z > p[2] - 3 && z < p[3] + 3)) continue; i % 7 ? props.tree(x, z, 8 + i % 6, false) : props.poplar(x, z); } })();
        const S = 120, rows = [[1.5, 0], [1.7, .3], [2, .75], [2.4, 1], [2.9, .8]], P = [], I = []; rows.forEach(([r, h]) => { for (let i = 0; i <= S; i++) { const a = i / S * 6.28319, k = .55 + .25 * Math.sin(a * 5 + 1) + .2 * Math.sin(a * 11 + r * 3); P.push(Math.cos(a) * r * backdrop, h * k * backdrop * .3 - .6, Math.sin(a) * r * backdrop); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < S; i++) { const q = j * (S + 1) + i; I.push(q, q + 1, q + S + 1, q + 1, q + S + 2, q + S + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const hills = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4c5a30, roughness: 1, side: THREE.DoubleSide })); hills.name = 'hills'; group.add(hills);
      }
      kit.build(group); buildBags(group); if (grass) buildGrass(group, { area: Array.isArray(grass) ? grass : [-40, 40, -40, 40], paved, groundAt, density });
      for (const [x, z] of lamps.slice(0, lampLights)) { const l = new THREE.PointLight(0xffb060, look.sun && look.sun.intensity < 2 ? 22 : 4, 16, 1.8); l.position.set(x, 3.6, z); group.add(l); }
      const mine = cols.slice(first).filter(c => !c.taken); for (const c of mine) c.taken = true;   // a dungeon built while this world was still open keeps its own walls
      const colliders = mine.map(c => ({ x: c.x, z: c.z, hw: c.hx, hd: c.hz, rot: c.th, y0: c.y0, y1: c.y1 })), hidden = new THREE.MeshBasicMaterial({ visible: false }), bl = new THREE.Group(); bl.name = 'blockers';
      group.userData.boxes = colliders;   // play-tests compare these with the ground
      group.traverse(o => { if (o.isMesh) o.raycast = () => {}; }); // bullets and cameras test the cheap boxes below instead
      for (const c of colliders) { const m = new THREE.Mesh(new THREE.BoxGeometry(c.hw * 2, c.y1 - c.y0, c.hd * 2), hidden); m.position.set(c.x, (c.y0 + c.y1) / 2, c.z); m.rotation.y = c.rot; bl.add(m); }
      bl.add(new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), hidden)); group.add(bl); bl.updateMatrixWorld(true);
      return { colliders, blockers: bl.children, group, groundAt: groundAt || (() => 0) };
    },
  };
  for (const n of ['house', 'tree', 'poplar', 'hedge', 'sandbags', 'crate', 'barrel', 'wall', 'rubble', 'ruinWall', 'hedgehog', 'cart', 'car', 'tent', 'wagon', 'bench', 'cellar']) w[n] = (...a) => { on(props[n])(...a); return w; };
  return w;
}
