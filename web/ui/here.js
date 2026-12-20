// Looking up a city or town anywhere in the world and flying to it.
import { $, esc } from '../core/dom.js';
import { llv } from '../core/geo.js';
import { CITIES } from '../data/places.js';
import { earth } from '../layers/surface.js';
import { addCity } from '../layers/cities.js';
import { flyTo, setTour, tourOn, worldOf } from './tour.js';

$('cityList').innerHTML = CITIES.map(c => `<option value="${esc(c.n)}">`).join('');
// Places outside the built-in list are looked up by name with a public geocoder (OpenStreetMap Nominatim, then
// Open-Meteo as a fallback). Only the text typed in the box is sent, and only when the form is submitted.
export let geoCache = {};
try { geoCache = JSON.parse(localStorage.getItem('earth-geo') || '{}'); } catch (e) { geoCache = {}; }
export const GEO = [
  { name: 'nominatim', url: q => 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en&q=' + encodeURIComponent(q),
    pick: d => { const r = Array.isArray(d) && d[0]; if (!r) return null; const a = r.address || {};
      const n = r.name || a.city || a.town || a.village || a.hamlet || String(r.display_name || '').split(',')[0];
      const region = a.country_code === 'us' || a.country_code === 'ca' || a.country_code === 'au' ? (a.state || a.country) : (a.country || a.state);
      return { n: [n, region].filter((x, i, arr) => x && arr.indexOf(x) === i).join(', '), lat: +r.lat, lon: +r.lon }; } },
  { name: 'open-meteo', url: q => 'https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=' + encodeURIComponent(q.split(',')[0].trim()),
    pick: (d, q) => { const rs = (d && d.results) || []; if (!rs.length) return null;
      // this service searches by name only, so use the rest of what was typed ("WA USA") to choose among same-named places
      const rest = q.split(',').slice(1).join(' ').toLowerCase().split(/[\s,]+/).filter(Boolean);
      const score = r => rest.reduce((t, w) => { const hay = [r.admin1, r.admin2, r.country, r.country_code].filter(Boolean).map(x => x.toLowerCase());
        const ini = (r.admin1 || '').split(/\s+/).map(x => x[0]).join('').toLowerCase();
        return t + (hay.some(h => h === w || (w.length > 2 && h.startsWith(w))) || (w === 'usa' && r.country_code === 'US') || (w === 'uk' && r.country_code === 'GB') || (w.length === 2 && (ini === w || (r.admin1 || '').toLowerCase().startsWith(w[0]) && (r.admin1 || '').toLowerCase().includes(w[1]) && r.country_code === 'US')) ? 1 : 0); }, 0);
      const r = rs.map((r, i) => [score(r) - i * 0.01, r]).sort((x, y) => y[0] - x[0])[0][1];
      return { n: [r.name, r.country_code === 'US' ? r.admin1 : r.country].filter(Boolean).join(', '), lat: +r.latitude, lon: +r.longitude }; } },
];
export async function geocode(q) {
  const key = q.toLowerCase().replace(/\s+/g, ' ');
  if (geoCache[key]) return geoCache[key];
  let found = null, failed = 0;
  for (const g of GEO) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(g.url(q), { signal: ctl.signal }); clearTimeout(to);
      if (!r.ok) { failed++; console.warn(`[earth-live] place lookup (${g.name}) failed: HTTP ${r.status}`); continue; }
      const c = g.pick(await r.json(), q);
      if (c && isFinite(c.lat) && isFinite(c.lon)) { found = c; break; }
    } catch (err) { failed++; console.warn(`[earth-live] place lookup (${g.name}) failed: ${err.name}: ${err.message}`); }
  }
  if (found) { geoCache[key] = found; try { localStorage.setItem('earth-geo', JSON.stringify(geoCache)); } catch (e) {} }
  return found || (failed === GEO.length ? 'offline' : null);
}
export function goCity(c) {
  addCity(c); $('city').value = ''; $('city').placeholder = 'Light up a city';
  if (tourOn) setTour(false);
  flyTo(() => worldOf(llv(c.lat, c.lon)), 2.2);
}
$('here').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('city').value.trim(); if (!v) return;
  const low = v.toLowerCase();
  let c = CITIES.find(x => x.n.toLowerCase() === low);
  const m = v.match(/^(-?\d+(\.\d+)?)\s*,\s*(-?\d+(\.\d+)?)$/);
  if (!c && m) c = { n: `${(+m[1]).toFixed(2)}, ${(+m[3]).toFixed(2)}`, lat: +m[1], lon: +m[3] };
  if (c) return goCity(c);
  $('city').disabled = true; $('city').value = ''; $('city').placeholder = 'Looking up…';
  const r = await geocode(v);
  $('city').disabled = false;
  if (r && r !== 'offline') return goCity(r);
  c = CITIES.find(x => x.n.toLowerCase().startsWith(low));   // lookup failed: fall back to the closest built-in name
  if (c) return goCity(c);
  $('city').placeholder = r === 'offline' ? 'Lookup unavailable, try lat, lon' : 'Place not found';
});
