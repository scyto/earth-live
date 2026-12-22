// Turns NASA's detailed Space Station model (96 MB, 2.7 million triangles) into the small one the page loads.
//   npm install @gltf-transform/core @gltf-transform/extensions meshoptimizer draco3dgltf sharp
//   node build_iss_model.mjs "International Space Station (ISS).glb" ../web/models/iss.bin [triangles]
// Source: github.com/nasa/NASA-3D-Resources, "3D Models/International Space Station (ISS) (D) (IGOAL)", free of copyright.
// Handrails and other fine detail are left out, textures become one colour per corner, and the rest is thinned to the triangle count.
// Output, little endian: corners (u32), triangle corners (u32), metres per step (f32), then positions (3 x i16 each, padded to 4 bytes),
// colours (4 x u8 each) and triangles (u16). Axes: +x the way the station flies, +y away from the Earth, +z starboard. See web/layers/craft.js.
import { writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
import draco from 'draco3dgltf';
import sharp from 'sharp';

const [, , src, out, want = '24000'] = process.argv, TRUSS = 108.5;   // metres from end to end of the truss with its arrays
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() });
const root = (await io.read(src)).getRoot(); await S.ready; await E.ready;
const small = new Map();
async function picture(tex) {   // shrunk, so one lookup is the average of an area
  if (!small.has(tex)) small.set(tex, await sharp(tex.getImage()).removeAlpha().resize(128, 128, { fit: 'fill' }).raw().toBuffer());
  return small.get(tex);
}
const pos = [], col = [], idx = [], where = {};
for (const n of root.listNodes()) {
  const me = n.getMesh(); if (!me) continue;
  const M = n.getWorldMatrix(), box = [0, 0, 0, 0];
  const skip = /detail|handrail|logo|GITAI/i.test(n.getName());
  for (const p of me.listPrimitives()) {
    const P = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), m = p.getMaterial(), t = m && m.getBaseColorTexture(), f = m ? m.getBaseColorFactor() : [.7, .7, .7, 1];
    const pic = t && await picture(t), base = pos.length / 3, v = [], w = [];
    for (let i = 0; i < P.getCount(); i++) {
      P.getElement(i, v); const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14];
      box[0] += x; box[1] += y; box[2] += z; box[3]++; if (skip) continue;
      let c = f.slice(0, 3).map(k => 255 * k ** (1 / 2.2));
      if (pic && uv) { uv.getElement(i, w); const a = Math.floor((w[0] - Math.floor(w[0])) * 127.99), b = Math.floor((w[1] - Math.floor(w[1])) * 127.99), k = (b * 128 + a) * 3; c = [pic[k], pic[k + 1], pic[k + 2]]; }
      pos.push(x, y, z); col.push(...c);
    }
    if (!skip) for (let i = 0; i < I.getCount(); i++) idx.push(base + I.getScalar(i));
  }
  where[n.getName()] = box.slice(0, 3).map(x => +(x / box[3]).toFixed(2));
}
console.log(Object.fromEntries(['Node2', 'Zvezda_SM', 'Cupola', 'Z1', 'Truss_P6', 'Truss_S6'].map(k => [k, where[k]])));
// Corners at the same place become one, with the average colour, so that neighbouring parts are thinned together.
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], pos[i]); hi[a] = Math.max(hi[a], pos[i]); }
const scale = TRUSS / (hi[2] - lo[2]), seen = new Map(), P = [], C = [], N = [], map = [];
for (let i = 0; i < pos.length; i += 3) {
  // The file has the forward end at -x and is scaled by a negative number on all three axes, which mirrors it (port and starboard change
  // places). Turning only x round puts the front at +x and undoes the mirroring at once.
  const q = [-1, 1, 1].map((sign, a) => sign * (pos[i + a] - (lo[a] + hi[a]) / 2) * scale), k = q.map(x => Math.round(x * 200)).join();
  let j = seen.get(k); if (j === undefined) { seen.set(k, j = N.length); P.push(...q); C.push(0, 0, 0); N.push(0); }
  for (let a = 0; a < 3; a++) C[j * 3 + a] += col[i + a]; N[j]++; map.push(j);
}
for (let j = 0; j < N.length; j++) for (let a = 0; a < 3; a++) C[j * 3 + a] /= N[j] * 255;
let tri = []; for (let i = 0; i < idx.length; i += 3) { const t = [map[idx[i]], map[idx[i + 1]], map[idx[i + 2]]]; if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tri.push(...t); }
const [less, err] = S.simplifyWithAttributes(new Uint32Array(tri), new Float32Array(P), 3, new Float32Array(C), 3, [.3, .3, .3], null, +want * 3, 1.5, ['ErrorAbsolute', 'Prune', 'Permissive']);
const [order, count] = E.reorderMesh(less, true, true), nv = count;
if (nv > 65535) throw new Error('too many corners for 16 bit numbers: ' + nv);
const step = 1 / 400, p16 = new Int16Array(nv * 4), c8 = new Uint8Array(nv * 4);   // 2.5 mm steps
order.forEach((to, from) => { if (to < nv) { for (let a = 0; a < 3; a++) { p16[to * 4 + a] = Math.round(P[from * 3 + a] / step); c8[to * 4 + a] = Math.round(C[from * 3 + a] * 255); } c8[to * 4 + 3] = 255; } });
const head = Buffer.alloc(12); head.writeUInt32LE(nv, 0); head.writeUInt32LE(less.length, 4); head.writeFloatLE(step, 8);
const all = Buffer.concat([head, Buffer.from(p16.buffer), Buffer.from(c8.buffer), Buffer.from(Uint16Array.from(less).buffer)]);
writeFileSync(out, all); console.log(`${tri.length / 3} triangles to ${less.length / 3}, ${nv} corners, off by up to ${err.toFixed(2)} m, ${(all.length / 1e3).toFixed(0)} kB`);
