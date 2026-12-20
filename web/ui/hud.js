// The panels: clocks, Sun and Moon, space weather, earthquakes, events and the data footer.
import { $, ago, esc } from '../core/dom.js';
import { llv } from '../core/geo.js';
import { phaseName } from '../core/astro.js';
import { CLOCKS } from '../data/places.js';
import { U, spin } from '../core/stage.js';
import { live } from '../core/state.js';
import { A, isLive, sim, speed } from '../core/clock.js';
import { issInfo } from '../layers/satellites.js';
import { quakes } from '../layers/quakes.js';
import { issPos, placeName, sunPlace } from './overhead.js';
import { flyTo, setTour, tourOn, worldOf } from './tour.js';

export const magCol = m => m >= 6 ? '#ff4a3a' : m >= 5 ? '#ff7a4d' : m >= 4 ? '#ffa05c' : '#ffc98a';
export const fUTC = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const fHMS = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export const clockFmts = CLOCKS.map(c => new Intl.DateTimeFormat('en-GB', { timeZone: c.z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
export let lastQKey = '';
export const setLastQKey = v => { lastQKey = v; };
export function hud() {
  const [h, m, s] = fHMS.format(sim).split(':');
  $('clk').innerHTML = `${h}:${m}<span>:${s}</span><small>UTC</small>`;
  const live = isLive();
  $('live').className = 'live' + (live ? '' : ' sim');
  const off = (sim - Date.now()) / 36e5;
  $('liveT').textContent = live ? 'Live' : (speed === 0 ? 'Paused' : 'Replay') + (off < -0.02 ? ` (${-off >= 1 ? (-off).toFixed(1) + ' h' : Math.round(-off * 60) + ' min'} ago)` : '');
  $('date').textContent = fUTC.format(sim) + ' · your time ' + new Date(sim).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('clocks').innerHTML = CLOCKS.map((c, i) => { const mu = llv(c.lat, c.lon).applyMatrix4(spin.matrixWorld).dot(U.sun.value); return `<div><i class="dot" style="background:${mu > 0 ? '#ffc266' : mu > -0.1 ? '#c27a5a' : '#3a4a66'}"></i>${c.n}</div><span>${clockFmts[i].format(sim)}</span>`; }).join('');
  $('sunOver').textContent = sunPlace();
  $('moonPh').textContent = `${phaseName(A.illum, A.waxing)}, ${Math.round(A.illum * 100)}% lit`;
  $('moonD').textContent = Math.round(A.mDist).toLocaleString() + ' km';
  $('sunD').textContent = (A.sAU * 149.598).toFixed(2) + ' million km';
  // quakes
  const day = quakes.filter(q => q.t <= sim && sim - q.t < 864e5);
  const key = day.length + ':' + Math.floor(sim / 60000);
  if (key !== lastQKey) {
    lastQKey = key;
    $('qN').textContent = day.length;
    $('qList').innerHTML = day.slice(0, 7).map(q => `<div class="q" data-i="${quakes.indexOf(q)}"><span class="mag" style="background:${magCol(q.mag)}">${q.mag.toFixed(1)}</span><span class="pl">${esc(q.place)}</span><span class="ago">${ago(sim - q.t)}</span></div>`).join('') || '<div class="src">None in the 24 hours before the shown time</div>';
    const st = day.slice().sort((a, b) => b.mag - a.mag)[0];
    $('qStrong').innerHTML = st ? `Strongest: magnitude ${st.mag.toFixed(1)}, ${esc(st.place)}${st.alert ? ` · USGS damage alert ${esc(st.alert)}` : ''}${st.tsunami ? ' · tsunami flag' : ''}` : '';
  }
  if (issInfo) {
    $('issV').innerHTML = `${Math.round(issInfo.kmh).toLocaleString()}<small>km/h</small>`;
    $('issOver').textContent = `${placeName(issInfo.lat, issInfo.lon)} (${Math.abs(issInfo.lat).toFixed(0)}°${issInfo.lat >= 0 ? 'N' : 'S'} ${Math.abs(issInfo.lon).toFixed(0)}°${issInfo.lon >= 0 ? 'E' : 'W'})`;
    $('issAlt').textContent = Math.round(issInfo.alt) + ' km';
    const p = issPos(); if (p) { const d = p.dot(U.sun.value), perp = p.clone().sub(U.sun.value.clone().multiplyScalar(d)).length(); $('issShadow').textContent = d < 0 && perp < 1 ? "In Earth's shadow" : 'In sunlight'; }
  }
}
$('qList').addEventListener('click', e => { const r = e.target.closest('.q'); if (!r) return; const q = quakes[+r.dataset.i]; if (tourOn) setTour(false); flyTo(() => worldOf(q.v), 2.0); });
