// Looking Glass hologram mode: the light field picture, its controls and the browser mirror view.
import * as THREE from 'three';
import { D2R } from '../core/math.js';
import { DPR, HOLO, HOLO_DIST, camera, composer, controls, mirror, mirrorCam, renderer, scene, setHoloAim, setMirror, setMirrorCam, vcam } from '../core/stage.js';
import { tl } from '../core/loading.js';
import { starU } from '../layers/sky.js';
import { satU } from '../layers/satellites.js';
import { link } from './display.js';

if (HOLO) {
  document.body.classList.add('holo');
  camera.position.set(0, 0, HOLO_DIST); camera.lookAt(0, 0, 0);   // flat preview until the hologram starts
  import('../lib/lookingglass/webxr.js').then(lg => {
    const cfg = lg.LookingGlassConfig, q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d;
    // The focal plane sits near the front face of the globe, so the side facing the viewer is the sharpest.
    // The focus point is pushed from the globe's centre straight towards the viewer, wherever the display's own drag-to-orbit has put them.
    let focus = num('focus', 0.55), fKey = '';
    let diam = num('diam', 4.4), skyFov = num('sky', 45); const sph = new THREE.Spherical();
    const setSky = () => { starU.skyK.value = 0.5 * diam / Math.tan(0.5 * skyFov * D2R); };   // frame half-height over tan(half the sky angle)
    setSky();
    cfg.targetDiam = diam;
    const aim = () => {
      // Dragging or scrolling on the display's own window used to move a second, separate camera, so the hologram and the
      // browser drifted apart. Those gestures are now handed to the one shared orbit, and the library's camera stays put.
      if (cfg.trackballX || cfg.trackballY) {
        sph.setFromVector3(vcam.position);
        sph.theta += cfg.trackballX; sph.phi = Math.min(Math.PI - 0.05, Math.max(0.05, sph.phi - cfg.trackballY));
        vcam.position.setFromSpherical(sph); vcam.lookAt(0, 0, 0);
        cfg.trackballX = 0; cfg.trackballY = 0;
      }
      if (Math.abs(cfg.targetDiam - diam) > 1e-6) {
        const d = Math.min(controls.maxDistance, Math.max(controls.minDistance, vcam.position.length() * cfg.targetDiam / diam));
        vcam.position.setLength(d); cfg.targetDiam = diam;
      }
      const tx = cfg.trackballX, ty = cfg.trackballY, key = focus + '|' + tx + '|' + ty;
      if (key === fKey) return; fKey = key;
      cfg.targetX = focus * Math.cos(ty) * Math.sin(tx); cfg.targetY = focus * Math.sin(ty); cfg.targetZ = focus * Math.cos(ty) * Math.cos(tx);
    };
    aim(); setHoloAim(aim);
    cfg.targetDiam = diam;                // frame height at the focal plane; the globe is 2 units across
    cfg.fovy = num('fov', 14) * D2R;
    cfg.depthiness = num('depth', 0.7);                // gentle depth keeps the whole globe inside the display's sharp range
    renderer.toneMappingExposure = num('exp', 0.85);
    // live tuning panel: every slider applies straight away, and the link below it reproduces the current look
    const tune = [
      ['focus', 'Focus plane', -1, 1.5, 0.01, focus, v => { focus = v; aim(); }, 'Where the sharpest slice sits. 0 is the globe centre, 1 its front face.'],
      ['depth', 'Depth', 0.1, 2, 0.01, cfg.depthiness, v => cfg.depthiness = v, 'How strongly the scene is stretched front to back.'],
      ['diam', 'Frame size', 2, 8, 0.05, cfg.targetDiam, v => { diam = v; cfg.targetDiam = v; setSky(); }, 'Smaller makes the globe bigger.'],
      ['fov', 'Field of view', 5, 40, 0.5, cfg.fovy / D2R, v => cfg.fovy = v * D2R, 'Degrees. Wider gives more perspective.'],
      ['exp', 'Exposure', 0.3, 1.5, 0.01, renderer.toneMappingExposure, v => renderer.toneMappingExposure = v, 'Overall brightness.'],
      ['sat', 'Satellite brightness', 0, 1, 0.01, num('sat', satU.sdim.value), v => satU.sdim.value = v, '0 hides the satellites.'],
      ['pull', 'Satellite pull-in', 0, 12, 0.1, num('pull', satU.pull.value), v => satU.pull.value = v, 'Higher keeps high orbits closer to the globe. 0 is true scale.'],
      ['sky', 'Sky field of view', 15, 120, 1, num('sky', 45), v => { skyFov = v; setSky(); }, 'Degrees of sky across the height of the frame. The normal browser view shows about 32. Wider packs in more stars but distorts the edges.'],
      ['stars', 'Star backdrop depth', 1.1, 6, 0.05, num('stars', 1.5), v => starU.plane.value = v, 'The stars are a flat backdrop. This is how far behind the globe centre it sits.']
    ];
    const panel = document.createElement('div'); panel.id = 'tune';
    const head = document.createElement('div'); head.className = 'th'; head.textContent = 'Hologram tuning'; head.title = 'Click to fold away'; panel.appendChild(head);
    head.addEventListener('click', () => document.body.classList.toggle('tuning'));
    document.body.classList.add('tuning');
    const link = document.createElement('input'); link.readOnly = true; link.className = 'tl';
    const vals = {}, defs = {};
    const refresh = () => { link.value = location.origin + location.pathname + '?holo&' + tune.map(t => t[0] + '=' + vals[t[0]]).join('&'); };
    const rows = tune.map(([k, label, min, max, step, v0, apply, tip]) => {
      const row = document.createElement('label'); row.title = tip;
      const name = document.createElement('span'); name.textContent = label;
      const out = document.createElement('b');
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step;
      const set = v => { v = Math.round(v / step) * step; vals[k] = +v.toFixed(2); r.value = v; out.textContent = vals[k]; apply(v); refresh(); };
      r.addEventListener('input', () => set(+r.value));
      row.append(name, r, out); panel.appendChild(row);
      defs[k] = v0; set(v0);
      return set;
    });
    const foot = document.createElement('div'); foot.className = 'tf';
    const reset = document.createElement('button'); reset.textContent = 'Reset';
    reset.addEventListener('click', () => tune.forEach((t, i) => rows[i](defs[t[0]])));
    const copy = document.createElement('button'); copy.textContent = 'Copy link';
    copy.addEventListener('click', () => { link.select(); navigator.clipboard?.writeText(link.value).then(() => { copy.textContent = 'Copied'; setTimeout(() => copy.textContent = 'Copy link', 1200); }).catch(() => {}); });
    foot.append(reset, copy); panel.append(link, foot);
    document.body.appendChild(panel);
    // view count and quilt size are left to the library, which picks them from the connected display's serial
    new lg.LookingGlassWebXRPolyfill();
    window.lookingGlassConfig = cfg;                  // for tuning from the console
    renderer.xr.enabled = true;
    // three.js chooses how to draw a session by whether the browser has XRWebGLBinding.createProjectionLayer. The Looking
    // Glass library replaces the browser's XRSession and XRWebGLLayer but not that, so three.js would hand a Looking Glass
    // session to the browser's own binding, which refuses it. This page only ever shows Looking Glass sessions, so the
    // browser's method is hidden here and three.js draws through XRWebGLLayer, the one the library provides.
    try { if (typeof XRWebGLBinding !== 'undefined' && 'createProjectionLayer' in XRWebGLBinding.prototype) delete XRWebGLBinding.prototype.createProjectionLayer; } catch (e) {}
    const b = document.createElement('button'); b.id = 'holoBtn'; b.textContent = 'Show on Looking Glass';
    const start = async () => {
      try {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
        await renderer.xr.setSession(session);
        b.textContent = 'Stop hologram';
        // if the browser didn't open the display window fullscreen by itself, one click on it does (the library wants a double click)
        setTimeout(() => { const c = cfg.lkgCanvas; if (c && !c._one) { c._one = true; c.addEventListener('click', () => { if (!c.ownerDocument.fullscreenElement) c.requestFullscreen().catch(() => {}); }); } }, 300);
        if (!mirror && !q.has('nomirror')) {
          setMirror(new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
          mirror.setPixelRatio(DPR); mirror.toneMapping = renderer.toneMapping;
          mirror.domElement.id = 'mirror'; renderer.domElement.after(mirror.domElement);
          setMirrorCam(new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 6000));
          mirrorCam.position.set(0, 0, HOLO_DIST); mirrorCam.lookAt(0, 0, 0); mirrorCam.updateMatrixWorld(true);
        }
        if (mirror) { mirror.setSize(innerWidth, innerHeight); mirror.domElement.style.display = 'block'; }
        session.addEventListener('end', () => {
          b.textContent = 'Show on Looking Glass';
          if (mirror) mirror.domElement.style.display = 'none';
          // The library leaves the main canvas at the display's portrait size, and it and three.js both restore their own
          // state after this event, so the flat picture is put back now and again once they have finished.
          const flat = () => {
            if (renderer.xr.isPresenting) return;
            renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
            camera.position.set(0, 0, HOLO_DIST); camera.lookAt(0, 0, 0); camera.fov = 32; camera.zoom = 1; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
          };
          flat(); requestAnimationFrame(flat); setTimeout(flat, 150); setTimeout(flat, 600);
        });
      } catch (err) { console.error('Could not start the hologram', err); b.textContent = 'Looking Glass not found. Is Bridge running?'; }
    };
    b.addEventListener('click', () => { const s = renderer.xr.getSession(); if (s) s.end(); else start(); });
    document.body.appendChild(b);
    if (q.has('auto')) start();
  }).catch(err => { console.error('Looking Glass library failed to load', err); });
}
