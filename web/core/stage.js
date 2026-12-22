// The stage every part of the page draws on: renderer, scene, cameras, controls, and the mode flags from the address.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
export const DPR = Math.min(devicePixelRatio, 1.75);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.01, 2000);
// Hologram mode (?holo): the Looking Glass library owns the real camera, so drag, zoom, tour and
// fly-to drive a virtual camera instead, and the whole scene (root) is turned and scaled to match.
export const HOLO = new URLSearchParams(location.search).has('holo');
export const QS = new URLSearchParams(location.search), qnum = (k, d) => QS.has(k) ? +QS.get(k) : d;
// Display mode (?display): the picture for a Hololuminescent Display or any second screen. Globe only on a
// solid black background, no panels. It follows a normal page open in another window, which acts as the console.
export const DISPLAY = QS.has('display');
// A Hololuminescent Display blends the picture over its lit box like a multiply layer: white is invisible and
// lets the box show, dark pixels block it. So display mode draws on white by default (?bg=black for other screens).
export const LIGHT = DISPLAY && QS.get('bg') !== 'black';
if (DISPLAY) document.body.classList.add('display');
if (LIGHT) { document.body.classList.add('light'); renderer.setClearColor(QS.get('bg') ? '#' + QS.get('bg').replace(/[^0-9a-f]/gi, '') : 0xffffff, 1); }
export const root = new THREE.Group(); scene.add(root);
export const vcam = HOLO ? new THREE.PerspectiveCamera() : camera;
export const HOLO_DIST = 4.6;                       // virtual-camera distance at which the globe is at its base size
export const controls = new OrbitControls(vcam, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, minDistance: 1.18, maxDistance: 14, enablePan: false, rotateSpeed: 0.45, zoomSpeed: 0.7 });
// Dragging and zooming go by the height above the ground, not by the distance from the Earth's centre: a drag moves the ground about as far
// as the pointer or finger moves, and a step of the wheel or a pinch takes the same share off the height, close up as well as far out.
export function paceControls() {
  const d = vcam.position.length(), h = Math.max(d - 1, 0);
  controls.rotateSpeed = Math.min(0.45, h * Math.tan(camera.fov * Math.PI / 360) / Math.PI);
  controls.zoomSpeed = Math.min(0.7, 1.1 * h / d);
}

export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.35, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());

export const spin = new THREE.Group(); root.add(spin); // Earth-fixed frame, rotated by sidereal time
// Uniforms shared by the globe and the layers on it: Sun direction, cloud and wind settings.
export const U = { sun: { value: new THREE.Vector3(1, 0, 0) }, cOn: { value: 0, target: 1 }, time: { value: 0 }, wT: { value: 0 }, wOn: { value: 1 }, hasWind: { value: 0 }, wind: { value: null } };

// While a hologram is showing, the browser window gets its own ordinary picture of the scene from a second renderer,
// because the Looking Glass library takes over the main canvas for the light field image.
export let mirror = null, mirrorCam = null, holoAim = null;
export const eyeCam = () => (mirror && renderer.xr.isPresenting) ? mirrorCam : camera;   // the camera the browser picture, labels and clicks go by
export const setMirror = v => { mirror = v; };
export const setMirrorCam = v => { mirrorCam = v; };
export const setHoloAim = v => { holoAim = v; };
