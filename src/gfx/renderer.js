import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { settings } from '../core/save.js';

export const QUALITY = {
  low: { dpr: 1, shadow: 0, bloom: false, density: 0.45, rain: 500 },
  medium: { dpr: 1.25, shadow: 1024, bloom: true, density: 0.7, rain: 1200 },
  high: { dpr: 1.6, shadow: 2048, bloom: true, density: 1, rain: 2200 },
  ultra: { dpr: 2, shadow: 4096, bloom: true, density: 1.3, rain: 3500 }
};
export const q = () => QUALITY[settings.quality] || QUALITY.high;

const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, stop: { value: 0 }, hurt: { value: 0 }, lens: { value: 0 }, amount: { value: 1 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `
  uniform sampler2D tDiffuse;uniform float time,stop,hurt,lens,amount;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
  void main(){
    vec2 uv=vUv,d=uv-.5;
    if(lens>0.){ // ফার্স্ট-পার্সনে লেন্সে বৃষ্টির ফোঁটা
      vec2 g=uv*vec2(14.,9.),id=floor(g);float r=h(id),life=fract(time*.25+r);
      vec2 p=fract(g)-vec2(.3+r*.4,.3+h(id+3.)*.4);float drop=smoothstep(.16,.05,length(p))*step(.82,r)*(1.-life);
      uv+=p*drop*.08*lens;
    }
    vec2 ca=d*dot(d,d)*.008;
    vec3 c=vec3(texture2D(tDiffuse,uv+ca).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-ca).b);
    float l=dot(c,vec3(.299,.587,.114));
    vec3 graded=mix(c,c*mix(vec3(.9,.98,1.12),vec3(1.08,1.,.92),smoothstep(.1,.7,l)),amount);
    graded=mix(graded,vec3(l)*vec3(.8,.9,1.1),stop*.9);
    graded*=1.-dot(d,d)*.75;
    graded=mix(graded,vec3(.45,0.,0.),hurt*smoothstep(.1,.5,dot(d,d)));
    gl_FragColor=vec4(graded,1.);
  }`
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 900);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.5, 0.85);
  const grade = new ShaderPass(Grade);
  composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(grade);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, q().dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h);
    composer.setPixelRatio(dpr); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function apply() {
    renderer.shadowMap.enabled = settings.shadows && q().shadow > 0;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    bloom.enabled = q().bloom && settings.bloom > 0;
    bloom.strength = 0.55 * settings.bloom;
    grade.uniforms.amount.value = settings.grade;
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
    resize();
  }
  addEventListener('resize', resize);
  apply();
  return { renderer, scene, camera, composer, grade, apply, render: () => composer.render() };
}
