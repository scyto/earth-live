// The one place where raw feeds become what the page draws. The page uses it for every copy of a feed, wherever that copy
// came from (the local data server, the source itself, the browser's saved copy), and the tests run it under Node.
// name: where the feed lives (url), how often to fetch it (every, seconds), and how its raw body is converted (conv).
// A converter throws when the body is not the feed it should be.
import { parseOrbits } from './orbits.js';
const r3 = x => Math.round(x * 1000) / 1000;
export const FEEDS = {
  quakes: { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', every: 60,
    conv: d => ({ quakes: d.features.filter(f => f.properties.mag != null).map(f => { const p = f.properties, [lon, lat, dep] = f.geometry.coordinates;
      return [r3(lon), r3(lat), Math.round((dep || 0) * 10) / 10, Math.round(p.mag * 10) / 10, p.time, p.place || '', p.alert || '', p.tsunami || 0, f.id, (p.types || '').includes(',shakemap,') ? 1 : 0]; }).sort((a, b) => b[4] - a[4]),
      quakesFetched: d.metadata && d.metadata.generated }) },
  aurora: { url: 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', every: 300,
    conv: d => { const grid = new Array(360 * 181).fill(0);
      for (const [lon, lat, v] of d.coordinates) if (lon >= 0 && lon < 360 && lat >= -90 && lat <= 90) grid[(lat + 90) * 360 + lon] = v;
      return { aurora: { obs: d['Observation Time'], fc: d['Forecast Time'], grid } }; } },
  kp: { url: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', every: 600,
    conv: d => { let rows;
      if (Array.isArray(d[0])) { const ti = d[0].indexOf('time_tag'), ki = d[0].indexOf('Kp'); rows = d.slice(1).map(r => [r[ti], +r[ki]]); }
      else rows = d.map(k => [k.time_tag, +k.Kp]);
      if (!rows.length || rows.some(r => !isFinite(r[1]))) throw new Error('no Kp values');
      return { kp: rows.slice(-16) }; } },
  wind: { url: 'https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json', every: 120,
    conv: d => { const w = Array.isArray(d) ? d[0] : d, v = +(w.proton_speed ?? w.WindSpeed); if (!isFinite(v)) throw new Error('no wind speed');
      return { wind: { proton_speed: Math.round(v), time_tag: w.time_tag || w.TimeStamp || '' } }; } },
  gdacs: { url: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP', every: 900,
    conv: d => ({ events: d.features.filter(f => f.geometry.type === 'Point' && f.properties.eventtype !== 'EQ').map(f => { const p = f.properties, [lon, lat] = f.geometry.coordinates;
      return [p.eventtype, p.name || '', p.alertlevel || '', r3(lon), r3(lat), p.fromdate || '', p.todate || '']; }) }) },
  // Launches of the last two days and the coming week, with results and booster landings, from Launch Library 2 (The Space Devs).
  // It allows 15 requests an hour without a key; the address changes once an hour, with the hours it asks for.
  launches: { get url() { const d = days => new Date(Math.floor(Date.now() / 36e5) * 36e5 + days * 864e5).toISOString().slice(0, 13) + ':00:00Z';
      return `https://ll.thespacedevs.com/2.3.0/launches/?net__gte=${d(-2)}&net__lte=${d(7)}&ordering=net&mode=detailed&limit=40`; }, every: 3600,
    conv: d => ({ launches: d.results.filter(l => l.pad && isFinite(parseFloat(l.pad.latitude)) && l.net).map(l => { const m = l.mission || {}, num = v => { const x = parseFloat(v); return isFinite(x) ? r3(x) : null; };
      return { id: l.id, name: (l.rocket && l.rocket.configuration && l.rocket.configuration.name) || l.name.split(' | ')[0], goal: m.name || l.name.split(' | ')[1] || '', by: (l.launch_service_provider || {}).name || '',
        t: Date.parse(l.net), rough: /^(DAY|M|Q\d|H\d|Y|FY)$/.test((l.net_precision || {}).abbrev || '') ? 1 : 0, status: (l.status || {}).abbrev || '',
        pad: l.pad.name || '', site: ((l.pad.location || {}).name || '').split(',')[0], lat: num(l.pad.latitude), lon: num(l.pad.longitude),
        orbit: (m.orbit || {}).abbrev || '', cospar: l.launch_designator || '',
        stages: ((l.rocket || {}).launcher_stage || []).map(s => { const a = s.landing || {}, w = a.landing_location || {}, type = (a.type || {}).abbrev || '';
          return { serial: (s.launcher || {}).serial_number || '', tried: a.attempt ? 1 : 0, ok: a.success ?? null, sea: type === 'RTLS' ? 0 : 1, at: w.abbrev || w.name || '', lat: num(w.latitude), lon: num(w.longitude), km: num(a.downrange_distance) }; }) }; }) }) },
  // CSV, not the old three-line format, which has nothing catalogued since July 2026 (see orbits.js).
  // CelesTrak asks for no more than one fetch of a group every two hours; new orbits are used from the next reload
  tle: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv', every: 4 * 3600, text: true,
    conv: t => { const n = parseOrbits(t).length;
      if (n < 1000) throw new Error(`only ${n} satellites in the reply`); return { tleText: t }; } },
};
