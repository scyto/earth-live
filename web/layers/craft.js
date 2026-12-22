// The space stations and the ships that visit them, as 3D models on their real orbits. At true size a station is a few millionths
// of the globe across, so they are drawn enlarged, and only when the camera is near; from further out the coloured dot stands for them.
import * as THREE from 'three';
import { HOLO, LIGHT, U, root, spin, vcam } from '../core/stage.js';
import { layerOn } from '../core/state.js';
import { craft, flying, satPts, satU, ships, stationIdx } from './satellites.js';
import { cygnus, dragon, progress, shenzhou, soyuz, tiangong, tianzhou } from './craft-shapes.js';

const NEAR = 1.6, SPAN = [108.5, 55.2];   // Earth radii from the camera at which models start to show; metres across
const mat = new THREE.ShaderMaterial({
  uniforms: { sun: U.sun, rs: { value: 1 } }, side: THREE.DoubleSide,
  vertexShader: `attribute vec3 color; varying vec3 vC, vP, vW; void main(){ vC = pow(color, vec3(2.2)); vP = position; vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  // One flat direction per face, found from the model's own coordinates: on the globe's scale the corners are too close together for it.
  fragmentShader: `uniform vec3 sun; uniform float rs; varying vec3 vC, vP, vW; uniform mat4 modelMatrix;
    void main(){
      vec3 n = normalize(mat3(modelMatrix)*normalize(cross(dFdx(vP), dFdy(vP)))), eye = normalize(cameraPosition - vW), up = normalize(vW); if (dot(n, eye) < 0.) n = -n;
      float d = dot(vW, sun), lit = d > 0. ? 1. : smoothstep(.985, 1.01, length(vW - d*sun)/rs), below = max(0., dot(up, sun) + .1);   // lit: 0 in the Earth's shadow; below: how bright the ground underneath is
      vec3 c = vC*(max(0., dot(n, sun))*lit*1.05 + (.5 - .5*dot(n, up))*below*vec3(.28, .34, .42) + vec3(.045, .05, .065));
      c += pow(max(0., dot(reflect(-sun, n), eye)), 40.)*lit*.2;
      gl_FragColor = vec4(min(c, vec3(.9)), 1.);   // below where the glow around bright things begins
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const mesh = g => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; };
const model = () => { const g = new THREE.Group(); g.visible = false; root.add(g); return g; };
export const stations = [model(), model()];   // in the order of STATIONS in orbits.js
const shapes = {};      // each kind of ship's geometry, made when first needed
let iss = null, issAt = 0;

// models/iss.bin, made by tools/build_iss_model.mjs, which describes the format.
function wantISS() {
  if (iss || performance.now() < issAt) return;
  issAt = Infinity;
  fetch('models/iss.bin').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(b => {
    const h = new DataView(b), n = h.getUint32(0, true), k = h.getUint32(4, true), g = new THREE.BufferGeometry(); if (b.byteLength !== 12 + n * 12 + k * 2) throw new Error('unexpected length ' + b.byteLength);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(b, 12, n * 4), 4), 3, 0));
    g.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(b, 12 + n * 8, n * 4), 4), 3, 0, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, 12 + n * 12, k), 1));
    iss = mesh(g); iss.scale.setScalar(h.getFloat32(8, true)); stations[0].add(iss);
  }).catch(e => { issAt = performance.now() + 60000; console.warn('[earth-live] the space station model did not load, trying again in a minute: ' + e.message); });
}

// The ships, and the ports each kind normally uses at the ISS and at Tiangong, in the station model's metres: [x, y, z], and the turn
// that points the docking end at the port. The orbits say that a ship is at a station, not at which port.
const H = Math.PI / 2, AHEAD = [0, Math.PI, 0], BELOW = [0, 0, H], ABOVE = [0, 0, -H], BEHIND = [0, 0, 0];
const SHIPS = {
  dragon: { shape: dragon, ports: [[[[17.6, 2, .1], AHEAD], [[12.7, 7.4, .1], ABOVE]], []] },
  soyuz: { shape: soyuz, ports: [[[[-25.9, -16.4, 0], BELOW], [[-11.8, -5, 0], BELOW]], []] },
  progress: { shape: progress, ports: [[[[-39, 2.1, 0], BEHIND], [[-25.8, 8.4, 0], ABOVE]], []] },
  cygnus: { shape: cygnus, ports: [[[[-5.2, -.45, 0], BELOW]], []] },
  shenzhou: { shape: shenzhou, ports: [[], [[[1.75, 0, 0], AHEAD], [[0, -1.75, 0], BELOW]]] },
  tianzhou: { shape: tianzhou, ports: [[], [[[-14.9, 0, 0], BEHIND]]] },
};
const kindOf = name => Object.keys(SHIPS).find(k => name.toLowerCase().includes(k));
const shipModels = new Map();   // index in craft -> { g, kind }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
// Where object k of the orbit file is, in the frame the camera moves in, and which way it flies. False while that is not known.
export function pose(k, out) {
  if (!satPts || !(k >= 0)) return false;
  _a.fromBufferAttribute(satPts.geometry.attributes.position, k); _b.fromBufferAttribute(satPts.geometry.attributes.posB, k); if (_a.lengthSq() < .5 || _b.lengthSq() < .5) return false;
  out.p.lerpVectors(_a, _b, satU.f.value).setLength(_a.length() + (_b.length() - _a.length()) * satU.f.value);
  const way = flying.get(k); if (!way) return false;
  if (HOLO) { const r = out.p.length(), h = r - 1; out.p.multiplyScalar((1 + h / (1 + h * satU.pull.value)) / r); }   // the hologram draws all satellites lower, see satellites.js
  out.p.applyQuaternion(spin.quaternion); _y.copy(out.p).normalize(); _x.fromArray(way); _x.addScaledVector(_y, -_x.dot(_y)).normalize(); _z.crossVectors(_x, _y);
  out.q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); return true;
}
export const newPose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
const poses = [newPose(), newPose()], shipPose = newPose();
export let closeUp = null;   // { k, mix }: the station being visited (ui/visit.js); its model then keeps one size, so that moving closer shows more
export const setCloseUp = v => { closeUp = v; };
export const VISIT_SPAN = [.035, .024];
export const enlarged = k => Math.round(stations[k].scale.x * 6371000 / 100) * 100;   // how many times real size a station is drawn

// How wide something is drawn: about a quarter of the picture's height, but never wider than fits above the ground.
const width = d => Math.min(.07, .15 * d) * (1 - THREE.MathUtils.smoothstep(d, 1, NEAR));

export function drawCraft() {
  const on = layerOn.iss !== false && !LIGHT; mat.uniforms.rs.value = root.scale.x;
  let any = false;
  stations.forEach((g, k) => {
    g.visible = false; if (!on || !pose(stationIdx[k], poses[k])) return;
    const d = vcam.position.distanceTo(poses[k].p), w = closeUp && closeUp.k === k ? THREE.MathUtils.lerp(width(d), VISIT_SPAN[k], closeUp.mix) : width(d); if (w < .002) return;
    any = true; if (k === 0) wantISS(); else if (!g.children.length) g.add(mesh(tiangong()));
    g.position.copy(poses[k].p); g.quaternion.copy(poses[k].q); g.scale.setScalar(w / SPAN[k]); g.visible = g.children.length > 0;
  });
  if (!any && !shipModels.size && !on) return;
  const used = {};   // ports taken, by kind and station
  craft.forEach((c, i) => {
    const kind = kindOf(c.name), s = ships[i]; if (!kind || !s) return;
    let m = shipModels.get(i); const free = s.at < 0 || s.km > 0, port = free ? null : SHIPS[kind].ports[s.at][used[kind + s.at] = (used[kind + s.at] ?? -1) + 1];
    let w = 0; if (on && free && pose(c.i, shipPose)) w = width(vcam.position.distanceTo(shipPose.p)) * .5;
    const show = on && (free ? w >= .002 : !!port && stations[s.at].visible); if (m) m.visible = show; if (!show) return;
    if (!m) { m = mesh(shapes[kind] ??= SHIPS[kind].shape()); shipModels.set(i, m); }
    const home = free ? root : stations[s.at]; if (m.parent !== home) home.add(m);
    if (free) { m.position.copy(shipPose.p); m.quaternion.copy(shipPose.q); m.scale.setScalar(w / 10); }
    else { m.position.set(...port[0]); m.rotation.set(...port[1]); m.scale.setScalar(1); }
  });
}
// For the page tests: which models are on screen.
export const craftShown = () => ({ iss: stations[0].visible, tiangong: stations[1].visible, ships: [...shipModels].filter(([, m]) => m.visible).map(([i]) => craft[i].name), closeUp: closeUp && closeUp.k, times: closeUp ? enlarged(closeUp.k) : 0 });
