// Propagates every satellite with SGP4 off the main thread.
// Positions come back in Earth-fixed km, mapped to the scene's axes: (x, z, -y).
importScripts('lib/satellite.min.js');
let recs = [], issIdx = -1;

function parse(text) {
  const L = text.split(/\r?\n/);
  const names = [], kinds = [];
  for (let i = 0; i + 2 < L.length; i += 3) {
    const n = L[i].trim(), a = L[i + 1], b = L[i + 2];
    if (!a || !b || a[0] !== '1' || b[0] !== '2') continue;
    let rec;
    try { rec = satellite.twoline2satrec(a, b); } catch (e) { continue; }
    if (rec.error) continue;
    const id = a.slice(2, 7).trim();
    let k = 0;
    if (/^STARLINK/.test(n)) k = 1;
    else if (/^ONEWEB/.test(n)) k = 2;
    else if (/^(GPS|NAVSTAR|GALILEO|GLONASS|BEIDOU|COSMOS 2[45]\d\d)/.test(n)) k = 4;
    if (id === '25544' || id === '48274') k = 3; // ISS, Tiangong
    if (id === '25544') issIdx = recs.length;
    recs.push(rec); names.push(n); kinds.push(k);
  }
  return { names, kinds };
}

function geo(posEci, gmst) {
  const g = satellite.eciToGeodetic(posEci, gmst);
  return { lat: satellite.degreesLat(g.latitude), lon: satellite.degreesLong(g.longitude), alt: g.height };
}

onmessage = e => {
  const m = e.data;
  if (m.tle) {
    const r = parse(m.tle);
    postMessage({ init: true, n: recs.length, names: r.names, kinds: r.kinds, iss: issIdx });
    return;
  }
  const t = new Date(m.t), gmst = satellite.gstime(t);
  const pos = new Float32Array(recs.length * 3);
  for (let i = 0; i < recs.length; i++) {
    let pv;
    try { pv = satellite.propagate(recs[i], t); } catch (err) { pv = null; }
    const p = pv && pv.position;
    if (!p || isNaN(p.x)) { pos[i * 3] = pos[i * 3 + 1] = pos[i * 3 + 2] = 0; continue; }
    const f = satellite.eciToEcf(p, gmst);
    pos[i * 3] = f.x / 6371; pos[i * 3 + 1] = f.z / 6371; pos[i * 3 + 2] = -f.y / 6371;
  }
  let iss = null;
  if (issIdx >= 0) {
    const pv = satellite.propagate(recs[issIdx], t);
    if (pv.position) {
      const v = pv.velocity, g = geo(pv.position, gmst);
      g.kmh = Math.hypot(v.x, v.y, v.z) * 3600;
      // orbit ring in the inertial frame for the next ~93 minutes
      const ring = new Float32Array(97 * 3);
      for (let j = 0; j <= 96; j++) {
        const q = satellite.propagate(recs[issIdx], new Date(m.t + j * 58000)).position;
        if (!q) continue;
        ring[j * 3] = q.x / 6371; ring[j * 3 + 1] = q.z / 6371; ring[j * 3 + 2] = -q.y / 6371;
      }
      g.ring = ring;
      iss = g;
    }
  }
  postMessage({ t: m.t, pos, iss }, [pos.buffer]);
};
