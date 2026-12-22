// Ember3D shaders: animated effects written in GLSL (no textures needed).
//   const fire = createFire({ height: 1.6 }); scene.add(fire); ... fire.update(dt)
//   const d = dissolve(mesh.material, { edgeColor: 0xff6a00, mesh }); d.progress = 0..1 (0 = solid, 1 = gone; pass mesh so its shadow turns off)
//   const fog = createFogVolume({ size: [20, 3, 20], color: 0x9aa4ad, density: 0.5 }); fog.update(dt)
//   const shield = createForceField({ radius: 1.4, color: 0x44aaff }); shield.hit(worldPoint); shield.update(dt)
//   const sway = windSway(material, { strength: 0.15 }); sway.update(dt)   // leaves, grass, flags, hair
// Every create* returns a THREE.Object3D with update(dt). Call update each frame.
import * as THREE from 'three';

// 3D value noise + fbm in GLSL, shared by the effects
const NOISE = /* glsl */`
float e3hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float e3noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(e3hash(i), e3hash(i + vec3(1,0,0)), f.x), mix(e3hash(i + vec3(0,1,0)), e3hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(e3hash(i + vec3(0,0,1)), e3hash(i + vec3(1,0,1)), f.x), mix(e3hash(i + vec3(0,1,1)), e3hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float e3fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * e3noise(p); p *= 2.03; a *= 0.5; } return s; }
`;

// ---------- fire: crossed billboards with a noise flame shader, plus an optional flickering light
export function createFire({ height = 1.5, width = 0.9, color = 0xff7a1a, core = 0xfff0a0, light = true, lightIntensity = 6, planes = 3, seed = Math.random() * 100 } = {}) {
  const group = new THREE.Group(); group.name = 'fire';
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uCore: { value: new THREE.Color(core) }, uSeed: { value: seed } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `
      uniform float uTime, uSeed; uniform vec3 uColor, uCore; varying vec2 vUv;
      void main() {
        vec2 p = vUv; float t = uTime;
        float n = e3fbm(vec3(p.x * 4.0, p.y * 3.0 - t * 2.2, t * 0.6 + uSeed));
        float shape = 1.0 - smoothstep(0.0, 0.5 * (1.0 - p.y * 0.85), abs(p.x - 0.5 + (n - 0.5) * 0.35 * p.y));
        float flame = shape * smoothstep(1.0, 0.15, p.y + (n - 0.5) * 0.45) * smoothstep(0.0, 0.08, p.y);
        float a = smoothstep(0.08, 0.5, flame * (0.6 + n));
        if (a < 0.01) discard;
        vec3 c = mix(uColor * 1.4, uCore * 2.0, smoothstep(0.55, 1.0, flame * (1.2 - p.y)));
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(width, height); geo.translate(0, height / 2, 0);
  for (let i = 0; i < planes; i++) { const m = new THREE.Mesh(geo, mat); m.rotation.y = (i / planes) * Math.PI; m.renderOrder = 10; group.add(m); }
  let pl = null;
  if (light) { pl = new THREE.PointLight(color, lightIntensity, height * 6, 2); pl.position.y = height * 0.45; group.add(pl); }
  group.userData.dynamic = true;
  group.update = dt => {
    mat.uniforms.uTime.value += dt;
    if (pl) { const t = mat.uniforms.uTime.value; pl.intensity = lightIntensity * (0.8 + 0.2 * Math.sin(t * 13 + seed) * Math.sin(t * 7.3)); }
  };
  group.material = mat; group.light = pl;
  return group;
}

// ---------- dissolve: burns a standard/physical/lambert material away with a glowing edge (works with lights, shadows off while dissolving)
export function dissolve(material, { edgeColor = 0xff6a00, edgeWidth = 0.06, scale = 3.0, mesh = null } = {}) {
  const uniforms = { uProgress: { value: 0 }, uEdge: { value: new THREE.Color(edgeColor) }, uWidth: { value: edgeWidth }, uScale: { value: scale } };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDisPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDisPos; uniform float uProgress, uWidth, uScale; uniform vec3 uEdge;\n' + NOISE)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float dn = e3fbm(vDisPos * uScale);
        float cut = uProgress * (1.0 + uWidth) - uWidth;
        if (dn < cut) discard;
        float edge = 1.0 - smoothstep(0.0, uWidth, dn - cut);
        if (uProgress > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, uEdge * 3.0, edge);`);
  };
  material.customProgramCacheKey = () => 'ember-dissolve';
  material.needsUpdate = true;
  return {
    get progress() { return uniforms.uProgress.value; },
    set progress(v) {
      uniforms.uProgress.value = Math.min(1, Math.max(0, v));
      if (mesh) { mesh.userData.castShadowBase ??= mesh.castShadow; mesh.castShadow = uniforms.uProgress.value === 0 && mesh.userData.castShadowBase; } // shadows can't show holes
    },
    uniforms,
  };
}

// ---------- fog volume: a box of drifting, raymarched fog (ground mist, toxic gas, smoke banks)
export function createFogVolume({ size = [10, 2, 10], color = 0xaab4bd, density = 0.6, speed = 0.15, scale = 0.35, steps = 24 } = {}) {
  const [sx, sy, sz] = size;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uDensity: { value: density }, uScale: { value: scale }, uSize: { value: new THREE.Vector3(sx, sy, sz) }, uSpeed: { value: speed } },
    vertexShader: `varying vec3 vLocal; varying vec3 vCam;
      void main() { vLocal = position; vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `
      uniform float uTime, uDensity, uScale, uSpeed; uniform vec3 uColor, uSize; varying vec3 vLocal; varying vec3 vCam;
      void main() {
        // back faces are drawn: march from where the view ray enters the box (or the camera, if inside) to this back face
        vec3 h = uSize * 0.5;
        vec3 toFrag = vLocal - vCam;
        float tExit = length(toFrag);
        vec3 rd = toFrag / tExit;
        vec3 t1 = (-h - vCam) / rd, t2 = (h - vCam) / rd;
        float tEnter = max(max(max(min(t1.x, t2.x), min(t1.y, t2.y)), min(t1.z, t2.z)), 0.0);
        float stepLen = max(tExit - tEnter, 0.0) / float(${steps});
        float acc = 0.0;
        for (int i = 0; i < ${steps}; i++) {
          vec3 p = vCam + rd * (tEnter + (float(i) + 0.5) * stepLen);
          float heightFade = 1.0 - smoothstep(-h.y, h.y, p.y);          // thicker near the bottom
          vec3 edges = vec3(1.0) - smoothstep(h * vec3(0.45, 0.6, 0.45), h, abs(p)); edges *= edges;                    // soft sides
          float n = e3fbm(p * uScale + vec3(uTime * uSpeed, 0.0, uTime * uSpeed * 0.7));
          acc += max(0.0, n - 0.28) * heightFade * edges.x * edges.y * edges.z * stepLen;
          if (acc > 2.0) break;
        }
        float a = min(1.0 - exp(-acc * uDensity * 5.0), 0.92);
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.name = 'fog-volume'; mesh.renderOrder = 5; mesh.userData.dynamic = true;
  mesh.update = dt => { mat.uniforms.uTime.value += dt; };
  return mesh;
}

// ---------- force field: fresnel bubble with scrolling hex pattern and hit ripples
export function createForceField({ radius = 1.5, color = 0x44aaff, opacity = 0.6, segments = 48 } = {}) {
  const MAX = 4;
  const hits = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, -10));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uHits: { value: hits }, uPower: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vView; varying vec3 vLocal;
      void main() { vLocal = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float uTime, uOpacity, uPower; uniform vec3 uColor; uniform vec4 uHits[${MAX}];
      varying vec3 vN; varying vec3 vView; varying vec3 vLocal;
      float hex(vec2 p) { p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.5);
        vec2 sph = vec2(atan(vLocal.z, vLocal.x) * 3.0, vLocal.y * 5.0 + uTime * 0.3);
        float grid = 1.0 - smoothstep(0.0, 0.08, hex(sph * 2.0));
        float ripple = 0.0;
        for (int i = 0; i < ${MAX}; i++) {
          float age = uTime - uHits[i].w;
          if (age < 0.0 || age > 1.2) continue;
          float d = distance(vLocal, normalize(uHits[i].xyz));
          ripple += (1.0 - smoothstep(0.0, 0.12, abs(d - age * 1.6))) * (1.0 - age / 1.2) * 1.5;
        }
        float a = (fres * 0.9 + grid * 0.18 + ripple) * uOpacity * uPower;
        gl_FragColor = vec4(uColor * (1.0 + ripple * 2.0 + fres), clamp(a, 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments / 2), mat);
  mesh.name = 'force-field'; mesh.renderOrder = 6; mesh.userData.dynamic = true;
  let next = 0;
  mesh.update = dt => { mat.uniforms.uTime.value += dt; };
  // worldPoint: where something hit the shield
  mesh.hit = worldPoint => { const local = mesh.worldToLocal(worldPoint.clone()); hits[next].set(local.x, local.y, local.z, mat.uniforms.uTime.value); next = (next + 1) % MAX; };
  // 0..1 strength (fades the bubble, e.g. as shield energy drains)
  mesh.setPower = v => { mat.uniforms.uPower.value = v; };
  return mesh;
}

// ---------- wind sway: bends vertices by height (y above the mesh origin) for foliage, flags, cloth strips
export function windSway(material, { strength = 0.12, speed = 1.6, height = 1.0, direction = [1, 0.4] } = {}) {
  const uniforms = { uWindTime: { value: 0 }, uWindStrength: { value: strength }, uWindSpeed: { value: speed }, uWindHeight: { value: height }, uWindDir: { value: new THREE.Vector2(...direction).normalize() } };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.call(material, shader, r);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime, uWindStrength, uWindSpeed, uWindHeight; uniform vec2 uWindDir;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 wOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          #else
            vec3 wOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          #endif
          float k = clamp(transformed.y / uWindHeight, 0.0, 1.0); k *= k;
          float ph = uWindTime * uWindSpeed + wOrigin.x * 0.35 + wOrigin.z * 0.27;
          float sway = (sin(ph) * 0.7 + sin(ph * 2.3 + 1.7) * 0.3) * uWindStrength * k;
          transformed.xz += uWindDir * sway;
        }`);
  };
  material.customProgramCacheKey = () => 'ember-wind' + (prev ? '+' : '');
  material.needsUpdate = true;
  return { uniforms, update: dt => { uniforms.uWindTime.value += dt; } };
}
