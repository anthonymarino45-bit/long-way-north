// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Water: one planar reflection of the live scene, shared by puddles, fountain and river.
import * as THREE from 'three';
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
export const RF = { rfT: { value: black }, rfM: { value: new THREE.Matrix4() }, rfOn0: { value: 0 }, rfY: { value: 0 }, rfTime: { value: 0 } };
export const GL = {
  head: 'uniform sampler2D rfT;uniform mat4 rfM;uniform float rfOn0,rfTime,rfY;\n#define rfOn (rfOn0*step(abs(vW.y-rfY),.4))\nvec2 rip=vec2(0.);',
  mix: `{vec4 rq=rfM*vec4(vW,1.);vec2 ru=rq.xy/rq.w+rip*.045;vec3 rc=texture2D(rfT,clamp(ru,.002,.998)).rgb;float fz=max(dot(normalize(cameraPosition-vW),vec3(0.,1.,0.)),0.);float fr=.035+.965*pow(1.-fz,4.2);outgoingLight=mix(outgoingLight,min(rc,vec3(4.)),clamp(fr*wet*rfOn,0.,.9));}
#include <opaque_fragment>`,
  spec: '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=1.-wet*rfOn;',
  waves: `vec2 wg(vec2 p,float t){vec2 g=vec2(0.);float a=1.,f=1.;for(int i=0;i<5;i++){vec2 d=vec2(cos(float(i)*2.4),sin(float(i)*2.4));g+=d*cos(dot(p,d)*f*3.1+t*(1.1+float(i)*.55)+float(i))*a;f*=1.63;a*=.74;}return g;}`
};
export function waterMat(kind) {
  const m = new THREE.MeshStandardMaterial({ color: kind !== 'fountain' ? 0x24352c : 0x2b423c, roughness: .07, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, RF); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;float wet=1.;\n' + GL.head + GL.waves);
    const fnt = `vec2 c=vW.xz-vec2(0.,-3.);float R=length(c);g=wg(vW.xz*1.6,rfTime*1.6)*.02;float fo=0.;
      if(vW.y<1.){for(int i=0;i<10;i++){float a=float(i)*.62832+.2;vec2 q=c-vec2(cos(a),sin(a))*1.72;float l=length(q)+.001;float e=exp(-l*2.6);g+=q/l*cos(l*34.-rfTime*13.+float(i))*e*.2;fo+=exp(-l*11.)*(.75+.25*sin(rfTime*21.+float(i)*2.));}}else{g+=c/(R+.01)*cos(R*40.-rfTime*15.)*.16;fo+=exp(-abs(R-.45)*9.)*.4;}
      foam=clamp(fo,0.,.85);float ca=pow(abs(sin(vW.x*9.+g.x*9.+rfTime)*sin(vW.z*9.+g.y*9.-rfTime*.8)),3.);diffuseColor.rgb+=vec3(.05,.07,.06)*ca;`;
    const riv = `vec2 p=vec2(vW.x,vW.z-rfTime*.9);g=wg(p*.8,rfTime)*.035+wg(p*2.7+4.,rfTime*1.7)*.018;float bk=smoothstep(6.4,8.2,abs(vW.x-50.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.12,.07),bk*.6);foam=smoothstep(.93,1.,abs(vW.x-50.)/8.)*.25;`;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\nvec2 g=vec2(0.);float foam=0.;{${kind === 'lake' ? 'g=wg(vW.xz*.5,rfTime)*.03+wg(vW.xz*2.1+4.,rfTime*1.5)*.014;' : kind === 'river' ? riv : fnt}}rip=g;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.76,.75),foam);wet=1.-foam*.7;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.6,foam);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(-rip.x,1.,-rip.y,0.)).xyz);').replace('#include <lights_fragment_end>', GL.spec).replace('#include <opaque_fragment>', GL.mix);
    sh.fragmentShader = f;
  }; m.customProgramCacheKey = () => 'water' + kind; return m;
}
/** Falling jets: thin tubes with a scrolling, broken-up alpha. */
export function fountain(scene, cx, cz) {
  const g = new THREE.Group(), add = (r, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), waterMat('fountain')); m.position.set(cx, y, cz); m.receiveShadow = true; m.userData.water = 1; g.add(m); }; add(2.86, .5); add(1.12, 2.36);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: RF.rfTime }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 u;varying vec3 n,v;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}float k(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float s=k(vec2(u.x*9.-t*5.5,u.y*6.))*.6+k(vec2(u.x*26.-t*10.,u.y*10.))*.4;float e=1.-abs(dot(normalize(n),normalize(v)));float a=(.16+.6*smoothstep(.38,.8,s)+e*.25)*mix(1.,.62,u.x);gl_FragColor=vec4(mix(vec3(.42,.5,.52),vec3(.95,1.,1.),smoothstep(.45,.9,s)),a*.72);}' });
  const jet = (a, r0, y0, r1, y1, up, w) => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, r = r0 + (r1 - r0) * t; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y0 + up * 4 * t * (1 - t) + (y1 - y0) * t * t, cz + Math.sin(a) * r)); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, w, 7), mat)); };
  for (let i = 0; i < 10; i++) jet(i * .62832 + .2, 1.16, 2.4, 1.72, .5, .03, .03); for (let i = 0; i < 6; i++) jet(i * 1.0472, .04, 4.25, .5, 2.36, .28, .022); scene.add(g); return g;
}
let rt, cam; const N = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), view = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3(), rot = new THREE.Matrix4(), pl = new THREE.Plane(), cl = new THREE.Vector4(), q = new THREE.Vector4();
export function renderReflection(renderer, scene, c, scale, y) {
  RF.rfOn0.value = 0; RF.rfY.value = y; if (!scale || c.position.y < y + .1) return; const w = Math.max(64, Math.floor(innerWidth * scale)), h = Math.max(64, Math.floor(innerHeight * scale)); if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 }); cam = new THREE.PerspectiveCamera(); } if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  c.updateMatrixWorld(); P.set(0, y, 0); view.subVectors(P, c.position).reflect(N).negate().add(P); rot.extractRotation(c.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(c.position); tgt.subVectors(P, look).reflect(N).negate().add(P); cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N); cam.lookAt(tgt); cam.near = c.near; cam.far = c.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(c.projectionMatrix);
  RF.rfM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  pl.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(cam.matrixWorldInverse); cl.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const p = cam.projectionMatrix, e = p.elements; q.set((Math.sign(cl.x) + e[8]) / e[0], (Math.sign(cl.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cl.multiplyScalar(2 / cl.dot(q)); e[2] = cl.x; e[6] = cl.y; e[10] = cl.z + 1; e[14] = cl.w;
  const hid = []; scene.traverse(o => { if (o.visible && (o.userData.water || o.userData.noRefl)) { o.visible = false; hid.push(o); } }); const sh = renderer.shadowMap.autoUpdate, old = renderer.getRenderTarget(); RF.rfT.value = black; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sh; for (const o of hid) o.visible = true; RF.rfT.value = rt.texture; RF.rfOn0.value = 1;
}
