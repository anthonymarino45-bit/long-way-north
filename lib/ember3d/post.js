// Ember3D · post.js — post-processing in one call: bloom (glow), vignette and color grading.
// Usage:
//   import { createPost } from './lib/ember3d/post.js';
//   const post = createPost(renderer, scene, camera, { bloom: 0.6, vignette: 0.35 });
//   // in the loop, instead of renderer.render(scene, camera):
//   post.render();
//   // on resize: post.setSize(innerWidth, innerHeight)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.3 }, saturation: { value: 1.05 }, contrast: { value: 1.05 }, tint: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette, saturation, contrast; uniform vec3 tint; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      c.rgb *= tint;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - vignette * smoothstep(0.35, 0.85, d);
      gl_FragColor = c;
    }`,
};

export function createPost(renderer, scene, camera, { bloom = 0.5, bloomRadius = 0.4, bloomThreshold = 0.85, vignette = 0.3, saturation = 1.05, contrast = 1.05, tint = 0xffffff } = {}) {
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  let bloomPass = null;
  if (bloom > 0) { bloomPass = new UnrealBloomPass(size.clone(), bloom, bloomRadius, bloomThreshold); composer.addPass(bloomPass); }
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.vignette.value = vignette; grade.uniforms.saturation.value = saturation; grade.uniforms.contrast.value = contrast;
  grade.uniforms.tint.value = new THREE.Color(tint);
  composer.addPass(new OutputPass()); // tone mapping + sRGB
  composer.addPass(grade);
  return {
    composer, bloomPass, grade,
    render() { composer.render(); },
    setSize(w, h) { composer.setSize(w, h); },
  };
}
