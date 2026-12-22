// Finer clouds up close. The satellite pictures show nothing smaller than about 8 km, so from low down real cloud edges turn
// into soft blobs. Close up they are given simulated structure from 20 km down to 1 km: a repeating noise picture frays the edges
// and mottles the tops (see fineAt in earth.js). It only shapes cloud that is really there, moves along with it, and is not used
// at all from further out, where a pixel is larger than the detail. The switch for simulated cloud motion turns this off too.
import * as THREE from 'three';
import { HOLO, U, renderer } from '../core/stage.js';
import { cloudFine } from './earth.js';

const N = 512, START = 2.5, FULL = 1.3;   // kilometres of ground per screen pixel at which the detail begins and is complete
// Smooth random hills on a grid that repeats, added up from coarse to fine.
function noise(seed) {
  const sum = new Float32Array(N * N); let weight = 1, all = 0, s = seed;
  for (let cells = 8; cells <= 256; cells *= 2, weight *= .62) {
    const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; g[i] = ((s ^ (s >>> 13)) >>> 0) / 2 ** 32; }
    const at = [], part = []; for (let x = 0; x < N; x++) { const f = x * cells / N, i = Math.floor(f), t = f - i; at.push(i); part.push(t * t * (3 - 2 * t)); }
    for (let y = 0; y < N; y++) { const r0 = at[y] * cells, r1 = (at[y] + 1) % cells * cells, v = part[y];
      for (let x = 0; x < N; x++) { const a = at[x], b = (a + 1) % cells, u = part[x], p = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * u, q = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * u; sum[y * N + x] += (p + (q - p) * v) * weight; } }
    all += weight;
  }
  return sum.map(v => v / all);
}
function make() {   // three separate pictures in one: how far to shift the cloud sideways and up, and how much thicker or thinner to make it
  const parts = [noise(11), noise(47), noise(83)], d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, 128 + (parts[c][i] - .5) * 620));
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  return t;
}
// Call when the view has changed. kmPx: kilometres of ground per screen pixel in the middle of the view.
export function setFine(kmPx) {
  const k = HOLO || U.wOn.value < .5 ? 0 : 1 - THREE.MathUtils.smoothstep(kmPx, FULL, START);
  if (k > 0 && !cloudFine.fineTex.value) cloudFine.fineTex.value = make();   // made when first needed
  cloudFine.fine.value = k;
}
