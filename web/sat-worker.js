// Propagates every satellite with SGP4 off the main thread.
// Positions come back in Earth-fixed km, mapped to the scene's axes: (x, z, -y).
import './lib/satellite.min.js';
import { RING_STEPS, STATIONS, craftName, parseOrbits, smoothRing } from './orbits.js';
const satellite = globalThis.satellite;
const BERTHED = 30;   // km: a ship this close to a station is at it. Its orbit is measured apart from the station's, so the two never agree exactly
let recs = [], launch = new Map(), stations = [], craft = [];   // stations: index of each one's main module, or -1. craft: { i, name }

function parse(text) {
  const names = [], kinds = []; stations = STATIONS.map(() => -1); craft = []; recs = []; launch = new Map();
  for (const { name: n, id, launch: from, l1, l2 } of parseOrbits(text)) {
    let rec;
    try { rec = satellite.twoline2satrec(l1, l2); } catch (e) { continue; }
    if (rec.error) continue;
    const st = STATIONS.findIndex(s => s.id === id), ship = craftName(n);
    let k = 0;
    if (/^STARLINK/.test(n)) k = 1;
    else if (/^ONEWEB/.test(n)) k = 2;
    else if (/^(GPS|NAVSTAR|GALILEO|GLONASS|BEIDOU|COSMOS 2[45]\d\d)/.test(n)) k = 4;
    if (st >= 0) { k = 3; stations[st] = recs.length; } else if (ship) { k = 5; craft.push({ i: recs.length, name: ship }); }
    if (from && !launch.has(from)) launch.set(from, recs.length);
    recs.push(rec); names.push(n); kinds.push(k);
  }
  return { names, kinds };
}
const at = (i, t) => { try { const pv = satellite.propagate(recs[i], t); return pv && pv.position && !isNaN(pv.position.x) ? pv : null; } catch (e) { return null; } };
const cross = (a, b) => { const v = [a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x], l = Math.hypot(...v); return v.map(x => x / l); };

function station(i, ms, gmst) {
  const pv = i >= 0 && at(i, new Date(ms)); if (!pv) return null;
  const v = pv.velocity, g = satellite.eciToGeodetic(pv.position, gmst);
  const s = { lat: satellite.degreesLat(g.latitude), lon: satellite.degreesLong(g.longitude), alt: g.height, kmh: Math.hypot(v.x, v.y, v.z) * 3600 };
  // The orbit in the inertial frame, half a turn behind and half ahead: the orbit shifts a little with every turn, so its two ends do
  // not meet, and that gap belongs on the far side of the Earth, not at the station.
  const pts = []; for (let j = -1; j <= RING_STEPS + 1; j++) {
    const q = at(i, new Date(ms + (j - RING_STEPS / 2) * 58000)); if (!q) return s;
    pts.push([q.position.x / 6371, q.position.z / 6371, -q.position.y / 6371]);
  }
  s.ring = smoothRing(pts);
  return s;
}

// The direction a launch left its pad in (degrees from north), from the orbit its payload ended up in: the orbit's plane at the
// moment of launch passes through the pad. Null when it does not, which is so after large manoeuvres.
function heading({ d, t, lat, lon }) {
  const i = launch.get(d), pv = i !== undefined && at(i, new Date(t)); if (!pv) return null;
  const f = satellite.eciToEcf(pv.position, satellite.gstime(new Date(t))), g = satellite.eciToEcf(pv.velocity, satellite.gstime(new Date(t))), D = Math.PI / 180;
  const h = cross(f, g), r = [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
  if (Math.abs(h[0] * r[0] + h[1] * r[1] + h[2] * r[2]) > 0.12) return null;   // the pad is more than 7 degrees out of the plane
  const v = [h[1] * r[2] - h[2] * r[1], h[2] * r[0] - h[0] * r[2], h[0] * r[1] - h[1] * r[0]], turn = 0.0596 * Math.cos(lat * D);   // the ground turns under the orbit at 6 % of its speed at the equator
  const east = -Math.sin(lon * D) * v[0] + Math.cos(lon * D) * v[1] - turn, north = -Math.sin(lat * D) * (Math.cos(lon * D) * v[0] + Math.sin(lon * D) * v[1]) + Math.cos(lat * D) * v[2];
  return (Math.atan2(east, north) / D + 360) % 360;
}

onmessage = e => {
  const m = e.data;
  if (m.planes) { postMessage({ planes: m.planes.map(p => [p.d, heading(p)]).filter(p => p[1] !== null) }); return; }
  if (m.tle) {
    const r = parse(m.tle);
    postMessage({ init: true, n: recs.length, names: r.names, kinds: r.kinds, stations, craft });
    return;
  }
  const t = new Date(m.t), gmst = satellite.gstime(t);
  const pos = new Float32Array(recs.length * 3);
  for (let i = 0; i < recs.length; i++) {
    const pv = at(i, t);
    if (!pv) { pos[i * 3] = pos[i * 3 + 1] = pos[i * 3 + 2] = 0; continue; }
    const f = satellite.eciToEcf(pv.position, gmst);
    pos[i * 3] = f.x / 6371; pos[i * 3 + 1] = f.z / 6371; pos[i * 3 + 2] = -f.y / 6371;
  }
  // Where each ship is: at a station (0), on its way in the same orbit plane (kilometres apart), or on an orbit of its own (at: -1).
  const home = stations.map(i => i >= 0 ? at(i, t) : null);
  const ships = craft.map(c => {
    const pv = at(c.i, t); let best = { at: -1, km: 0 }; if (!pv) return best;
    const n = cross(pv.position, pv.velocity);
    home.forEach((h, s) => {
      if (!h) return;
      const km = Math.hypot(h.position.x - pv.position.x, h.position.y - pv.position.y, h.position.z - pv.position.z), k = cross(h.position, h.velocity);
      if (km > BERTHED && n[0] * k[0] + n[1] * k[1] + n[2] * k[2] < 0.9986) return;   // planes more than 3 degrees apart
      if (best.at < 0 || km < best.km) best = { at: s, km: km <= BERTHED ? 0 : Math.round(km) };
    });
    return best;
  });
  // Which way the stations and ships fly, in the frame the orbits stand still in: [index, x, y, z], for their 3D models.
  const flying = [...stations, ...craft.map(c => c.i)].map(i => { const pv = i >= 0 && at(i, t); return pv ? [i, pv.velocity.x, pv.velocity.z, -pv.velocity.y] : null; }).filter(Boolean);
  postMessage({ t: m.t, pos, flying, stations: stations.map(i => station(i, m.t, gmst)), ships }, [pos.buffer]);
};
