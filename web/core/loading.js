// Fetching files and textures with the progress bar on the loading screen.
import * as THREE from 'three';
import { $ } from './dom.js';
import { renderer } from './stage.js';

export const prog = { tex: 0, files: {} };
export function showProg() {
  const f = Object.values(prog.files), got = f.reduce((a, b) => a + b.got, 0), tot = f.reduce((a, b) => a + (b.tot || 1), 0);
  const p = (prog.tex / 4) * 0.4 + (tot ? got / tot : 0) * 0.6;
  $('bar').firstElementChild.style.width = (p * 100).toFixed(0) + '%';
  if (!prog.failed) $('lt').textContent = `Fetching the planet… ${(got / 1048576).toFixed(1)} MB`;
}
// quiet: a file the loading screen does not wait for, so it is left out of the progress bar
export async function getFile(url, type, quiet) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const tot = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = [];
  const p = quiet ? {} : (prog.files[url] = { got: 0, tot }); let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; p.got = got; if (!tot) p.tot = got; if (!quiet) showProg(); }
  const txt = new TextDecoder().decode(await new Blob(parts).arrayBuffer());
  return type === 'json' ? JSON.parse(txt) : txt;
}
export const mgr = new THREE.LoadingManager();
mgr.onProgress = (u, l) => { prog.tex = l; showProg(); };
export const tl = new THREE.TextureLoader(mgr), aniso = renderer.capabilities.getMaxAnisotropy();
export const tex = (f, srgb) => { const t = tl.load('tex/' + f); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
// Files the loading screen does not wait for start downloading only once the first picture's files are in,
// so on a slow connection they do not take bandwidth from the files the screen is waiting for.
export let firstIn; export const afterFirst = new Promise(r => { firstIn = r; });
// A picture the loading screen does not wait for: whatever uses it shows nothing there until it arrives.
export const lateTex = (f, srgb, then) => {
  const t = new THREE.Texture(); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  afterFirst.then(() => new THREE.ImageLoader().load('tex/' + f, img => { t.image = img; t.needsUpdate = true; if (then) then(t); },
    undefined, () => console.warn(`[earth-live] tex/${f} did not load; carrying on without`)));
  return t;
};
