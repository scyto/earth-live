// Cloud motion, worked out once instead of for every pixel.
// Moving the clouds means tracing each point back along the wind to where its cloud was in the photo: up to 18 steps per
// sample, and the globe takes two samples per pixel (cloud and its shadow) and the cloud shell a third, every frame and,
// in a hologram, for every one of its dozens of views. But where a place's cloud came from changes smoothly from one place
// to the next, so it is traced for a coarse grid only (half a degree) and kept in a small texture. The globe and the shell
// look the journey up there and then read the photo itself, so the clouds stay as sharp as the photo at any distance.
// The grid is small enough to redraw whenever the shown time moves. ?cloudmap=0 switches it off and every pixel traces the wind.
import * as THREE from 'three';
import { QS, U } from '../core/stage.js';
import { CLOUD_GLSL, WMAX, cloudFrom, cloudMapped, frameU } from './earth.js';

const OFF = QS.get('cloudmap') === '0', W = 720, H = 360;
const STEP_H = 0.001;          // redraw after about four seconds of shown time: far less than one photo pixel of motion
const mat = new THREE.ShaderMaterial({
  uniforms: { wT: U.wT, wOn: { value: 1 }, hasWind: U.hasWind, wind: U.wind, mapped: { value: 0 }, cloudFrom: { value: null }, frOn: frameU.frOn, frT: frameU.frT, frA: { value: null }, frB: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `varying vec2 vUv;
    ${CLOUD_GLSL}
    void main(){ float h = frHours(frT.x);
      gl_FragColor = vec4(cloudOrigin(vUv, wT) - vUv, frOn > 0.5 ? (cloudOrigin(vUv, h) - vUv)/h : vec2(0.)); }`
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam0 = new THREE.Camera(); quad.frustumCulled = false;
const made = new Map();        // one map per renderer: the browser's mirror of a hologram is a renderer of its own

// Call before a renderer draws the scene: brings that renderer's map up to date and points the globe and the cloud shell at it.
export function mapClouds(renderer) {
  let m = made.get(renderer);
  if (!m) {
    // Needs WebGL 2 and drawing to half-float textures. Where that is missing the wind is traced per pixel.
    const gl2 = typeof WebGL2RenderingContext !== 'undefined' && renderer.getContext() instanceof WebGL2RenderingContext;
    const can = !OFF && gl2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
    const rt = can && new THREE.WebGLRenderTarget(W, H, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    made.set(renderer, m = { rt, h: NaN, fr: NaN, key: '' });
  }
  if (!m.rt || U.wOn.value < 0.5) { cloudMapped.value = 0; return; }
  const h = Math.max(-WMAX, Math.min(WMAX, U.wT.value));
  const fr = frameU.frOn.value ? Math.max(1, frameU.frT.value.x) : 0;   // within an hour of a picture the wind of the whole hour is used, so it stays the same
  const key = U.hasWind.value > 0.5 && U.wind.value ? U.wind.value.uuid : 'wind belts';
  if (key !== m.key || !(Math.abs(h - m.h) < STEP_H) || !(Math.abs(fr - m.fr) < STEP_H)) {
    const target = renderer.getRenderTarget(), xr = renderer.xr.enabled;
    renderer.xr.enabled = false;   // a plain flat draw, also in the middle of a hologram frame
    renderer.setRenderTarget(m.rt); renderer.render(quad, cam0); renderer.setRenderTarget(target);
    renderer.xr.enabled = xr;
    m.h = h; m.fr = fr; m.key = key;
  }
  cloudFrom.value = m.rt.texture; cloudMapped.value = 1;
}
