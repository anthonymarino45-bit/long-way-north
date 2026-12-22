// Ember3D · environment.js — sky, sun/lighting, fog, terrain and water, all procedural.
// Usage:
//   import { createSky, createLighting, createTerrain, createWater } from './lib/ember3d/environment.js';
//   const sky = createSky(scene, { top: 0x3a7bd5, horizon: 0xcfe6ff, sunDirection: new THREE.Vector3(0.4, 0.6, 0.3) });
//   const light = createLighting(scene, { sunDirection: sky.sunDirection, shadowSize: 60 });
//   const terrain = createTerrain({ size: 200, segments: 200, height: 18, seed: 3, flatCenter: 25, centerHeight: 2 }); scene.add(terrain.mesh);
//   (flatCenter: radius of a flat spawn area at the origin, at height centerHeight - keep it above the water level)
//   terrain.heightAt(x, z)  -> ground height (use it to place things and to keep players on the ground)
//   const water = createWater({ size: 400, level: 1.5 }); scene.add(water.mesh);  // call water.update(time) each frame
import * as THREE from 'three';
import { createNoise2D, fbm2D } from './noise.js';

// Gradient sky dome with a soft sun glow. Also sets scene.background-free fog that matches the horizon.
export function createSky(scene, {
  top = 0x2f6fd6, horizon = 0xd8ecff, ground = 0x8a8f86, sunColor = 0xfff2d6,
  sunDirection = new THREE.Vector3(0.5, 0.55, 0.3), radius = 900, fog = true, fogNear = 80, fogFar = 600,
} = {}) {
  const dir = sunDirection.clone().normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, ground: { value: new THREE.Color(ground) },
      sunColor: { value: new THREE.Color(sunColor) }, sunDir: { value: dir },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, horizon, ground, sunColor, sunDir; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h,0.0,1.0), 0.55)) : mix(horizon, ground, pow(clamp(-h,0.0,1.0), 0.4));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 40.0) * 0.35);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);
  if (fog) scene.fog = new THREE.Fog(new THREE.Color(horizon), fogNear, fogFar);
  return { mesh, sunDirection: dir, setSun(v) { dir.copy(v).normalize(); } };
}

// Sun (with soft shadows) + sky/ground fill light. Call light.follow(target) each frame in big worlds
// so the shadow area stays around the player.
export function createLighting(scene, {
  sunDirection = new THREE.Vector3(0.5, 0.55, 0.3), sunColor = 0xfff1dc, sunIntensity = 2.6,
  skyColor = 0xbcd8ff, groundColor = 0x6b5a45, fillIntensity = 0.9, shadowSize = 40, shadowMapSize = 2048,
} = {}) {
  const hemi = new THREE.HemisphereLight(skyColor, groundColor, fillIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  const offset = sunDirection.clone().normalize().multiplyScalar(80);
  sun.position.copy(offset);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  const c = sun.shadow.camera;
  c.left = c.bottom = -shadowSize; c.right = c.top = shadowSize; c.near = 1; c.far = 250;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  return {
    sun, hemi,
    follow(target) { sun.target.position.copy(target); sun.position.copy(target).add(offset); },
  };
}

// Recommended renderer settings for good-looking, physically lit scenes.
export function setupRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  return renderer;
}

// Height-mapped terrain with vertex colors by height and slope (sand, grass, rock, snow).
export function createTerrain({
  size = 200, segments = 200, height = 16, seed = 1, scale = 0.012, octaves = 5, flatCenter = 0, centerHeight = 0,
  waterLevel = -Infinity, colors = {},
} = {}) {
  const pal = {
    sand: new THREE.Color(colors.sand ?? 0xd8c690), grass: new THREE.Color(colors.grass ?? 0x5d8a3a),
    grass2: new THREE.Color(colors.grass2 ?? 0x7aa04a), rock: new THREE.Color(colors.rock ?? 0x7a736a), snow: new THREE.Color(colors.snow ?? 0xf4f6f8),
  };
  const noise = createNoise2D(seed), detail = createNoise2D(seed + 99);
  const raw = (x, z) => {
    let h = fbm2D(noise, x, z, { octaves, scale });
    h = Math.sign(h) * Math.pow(Math.abs(h), 1.25); // sharper peaks, flatter lowlands
    let y = h * height;
    if (flatCenter > 0) { const d = Math.hypot(x, z) / flatCenter; if (d < 1) y = THREE.MathUtils.lerp(centerHeight, y, THREE.MathUtils.smootherstep(d, 0, 1)); }
    return y;
  };
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, raw(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), slope = 1 - nrm.getY(i), x = pos.getX(i), z = pos.getZ(i);
    const v = detail(x * 0.08, z * 0.08) * 0.5 + 0.5;
    c.copy(pal.grass).lerp(pal.grass2, v);
    if (y < waterLevel + 1.2) c.copy(pal.sand);
    if (y > height * 0.75) c.lerp(pal.snow, THREE.MathUtils.smoothstep(y, height * 0.75, height * 0.9));
    c.lerp(pal.rock, THREE.MathUtils.smoothstep(slope, 0.25, 0.45));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false }));
  mesh.receiveShadow = true;
  // Exact height of the rendered triangles (bilinear over the grid), so objects sit on the visible ground.
  const step = size / segments, half = size / 2;
  function heightAt(x, z) {
    const gx = THREE.MathUtils.clamp((x + half) / step, 0, segments - 1e-6), gz = THREE.MathUtils.clamp((z + half) / step, 0, segments - 1e-6);
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    const idx = (r, cc) => r * (segments + 1) + cc;
    const h00 = pos.getY(idx(iz, ix)), h10 = pos.getY(idx(iz, ix + 1)), h01 = pos.getY(idx(iz + 1, ix)), h11 = pos.getY(idx(iz + 1, ix + 1));
    // PlaneGeometry splits each cell into two triangles along the (ix, iz+1)-(ix+1, iz) diagonal.
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }
  function normalAt(x, z, target = new THREE.Vector3()) {
    const e = 0.5;
    return target.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
  }
  return { mesh, heightAt, normalAt, size };
}

// Animated water surface with waves, fresnel tint and sun glints. Call water.update(elapsedSeconds).
export function createWater({ size = 400, level = 0, color = 0x1f6f8b, deep = 0x0b3a52, sunDirection = new THREE.Vector3(0.5, 0.55, 0.3), opacity = 0.88 } = {}) {
  const uniforms = {
    time: { value: 0 }, shallow: { value: new THREE.Color(color) }, deep: { value: new THREE.Color(deep) },
    sunDir: { value: sunDirection.clone().normalize() }, opacity: { value: opacity },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uniforms]), transparent: true, fog: true,
    vertexShader: `uniform float time; varying vec3 vWorld; varying vec3 vNormal2;
      #include <fog_pars_vertex>
      float wave(vec2 p, vec2 d, float f, float s){ return sin(dot(p, d) * f + time * s); }
      void main(){
        vec3 p = position;
        vec4 w = modelMatrix * vec4(p, 1.0);
        float h = 0.18*wave(w.xz, vec2(1.0,0.3), 0.35, 1.2) + 0.12*wave(w.xz, vec2(-0.4,1.0), 0.55, 1.7) + 0.05*wave(w.xz, vec2(0.7,-0.7), 1.4, 2.6);
        w.y += h;
        float dx = 0.18*0.35*cos(dot(w.xz, vec2(1.0,0.3))*0.35 + time*1.2) + 0.12*0.55*(-0.4)*cos(dot(w.xz, vec2(-0.4,1.0))*0.55 + time*1.7);
        float dz = 0.18*0.35*0.3*cos(dot(w.xz, vec2(1.0,0.3))*0.35 + time*1.2) + 0.12*0.55*cos(dot(w.xz, vec2(-0.4,1.0))*0.55 + time*1.7);
        vNormal2 = normalize(vec3(-dx, 1.0, -dz));
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 shallow, deep, sunDir; uniform float opacity; varying vec3 vWorld; varying vec3 vNormal2;
      #include <fog_pars_fragment>
      void main(){
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vNormal2);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 col = mix(deep, shallow, 0.35 + 0.5 * n.y) + vec3(0.55, 0.7, 0.85) * fres * 0.6;
        vec3 r = reflect(-normalize(sunDir), n);
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, v), 0.0), 120.0) * 1.6;
        gl_FragColor = vec4(col, mix(opacity, 1.0, fres));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry(size, size, 128, 128);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = level;
  return { mesh, update(t) { uniforms.time.value = t; mat.uniforms.time.value = t; } };
}
