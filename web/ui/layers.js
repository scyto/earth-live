// The Layers panel: one switch per layer.
import { $ } from '../core/dom.js';
import { U } from '../core/stage.js';
import { showLaunches } from '../layers/launches.js';
import { layerOn } from '../core/state.js';
import { DET, clouds } from '../layers/surface.js';
import { constel, milky, setMwWant } from '../layers/sky.js';
import { stationRings, satPts } from '../layers/satellites.js';
import { quakePts, quakes, shakeGroup } from '../layers/quakes.js';
import { aurora, curtains, evPts, events } from '../layers/aurora.js';
import { labels } from './labels.js';

export const LAYERS = [
  ['clouds', 'Clouds (real, last 24 h)', '#ffffff', v => U.cOn.target = +v],
  ['detail', 'Sharper land and city lights when zoomed in', '#8fd0a0', v => { if (!v) DET.target = 0; }],
  ['wind', 'Cloud motion between pictures (simulated)', '#c9b8ff', v => { U.wOn.value = +v; $('wxFlag').style.display = v ? '' : 'none'; }],
  ['sats', 'Satellites', '#9db6ff', v => satPts && (satPts.visible = v)],
  ['iss', 'Space stations and ships', '#ffd479', v => stationRings.forEach(r => { r.visible = v; })],
  ['quakes', 'Earthquakes', '#ff6a4d', v => { quakePts && (quakePts.visible = v); shakeGroup.visible = v; }],
  ['aurora', 'Aurora', '#5dffa8', v => { aurora && (aurora.visible = v); curtains && (curtains.visible = v); }],
  ['launches', 'Rocket launches', '#ffa04d', v => showLaunches(v)],
  ['events', 'Natural events', '#ffb38a', v => evPts && (evPts.visible = v)],
  ['stars', 'Star patterns', '#5d7fa8', v => constel && (constel.visible = v)],
  ['milky', 'Milky Way', '#b9a98f', v => { setMwWant(+v); if (milky) milky.visible = v; }],
  ['labels', 'Labels', '#e9eef5', v => $('labels').style.display = v ? '' : 'none']
];
$('layers').innerHTML = '<span class="lbl">Show</span>' + LAYERS.map(([k, n, c]) => `<button data-l="${k}" aria-pressed="true"><i class="dot" style="background:${c}"></i>${n}</button>`).join('');
$('layers').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
  layerOn[b.dataset.l] = on; LAYERS.find(l => l[0] === b.dataset.l)[3](on);
});
