// Reading the orbit file. CelesTrak's old three-line format has no room for catalogue numbers above 99999, so everything
// catalogued since July 2026 (every newer crew and cargo ship among it) is only in its CSV format. The page asks for CSV and
// turns each row into the two element lines the orbit library reads. A three-line file (an older saved or shipped copy) still works.
// Used by the satellite worker, the feed converter, the snapshot builder and the tests.

const pad = (s, n) => String(s).padStart(n, ' ');
// 0.00012345 as " 12345-3": a sign, five digits after an implied point, and a power of ten
function expo(v) {
  if (!v) return ' 00000-0';
  let e = Math.floor(Math.log10(Math.abs(v))) + 1, m = Math.round(Math.abs(v) / 10 ** e * 1e5); if (m === 1e5) { m = 1e4; e++; }
  return `${v < 0 ? '-' : ' '}${String(m).padStart(5, '0')}${e < 0 ? '-' : '+'}${Math.min(9, Math.abs(e))}`;
}
function epoch(iso) {   // 2026-12-18T05:21:43.633632 (UTC) as the year's last two digits and the day of the year
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d(?:\.\d+)?)/.exec(iso); if (!m) return null;
  const day = (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(+m[1], 0, 0)) / 864e5 + (+m[4] * 3600 + +m[5] * 60 + +m[6]) / 86400;
  return m[1].slice(2) + day.toFixed(8).padStart(12, '0');
}
const check = l => { let s = 0; for (const c of l) s += c === '-' ? 1 : c >= '0' && c <= '9' ? +c : 0; return l + s % 10; };
const cells = line => line.includes('"') ? [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1] ?? m[2]).replace(/""/g, '"')) : line.split(',');

export function lines(o) {   // one CSV row, by column name, as two element lines
  const ep = epoch(o.EPOCH), num = k => { const v = Number(o[k]); if (o[k] === '' || !isFinite(v)) throw new Error(k); return v; };
  if (!ep) throw new Error('EPOCH');
  const cat = String(+o.NORAD_CAT_ID % 1e5).padStart(5, '0'), dot = num('MEAN_MOTION_DOT');   // the number is only a label here; the real one is kept beside the lines
  const intl = String(o.OBJECT_ID || '').replace(/^\d\d(\d\d)-/, '$1').padEnd(8).slice(0, 8);
  return [
    check(`1 ${cat}U ${intl} ${ep} ${dot < 0 ? '-' : ' '}${Math.abs(dot).toFixed(8).slice(1)} ${expo(num('MEAN_MOTION_DDOT'))} ${expo(num('BSTAR'))} 0  999`),
    check(`2 ${cat} ${pad(num('INCLINATION').toFixed(4), 8)} ${pad(num('RA_OF_ASC_NODE').toFixed(4), 8)} ${num('ECCENTRICITY').toFixed(7).slice(2)} ${pad(num('ARG_OF_PERICENTER').toFixed(4), 8)} ${pad(num('MEAN_ANOMALY').toFixed(4), 8)} ${pad(num('MEAN_MOTION').toFixed(8), 11)}    0`)];
}
// The whole file as [{ name, id, launch, l1, l2 }]; rows that make no sense are left out.
export function parseOrbits(text) {
  const L = text.split(/\r?\n/), out = [];
  if (/^"?OBJECT_NAME"?,/.test(L[0])) {
    const head = cells(L[0]);
    for (let i = 1; i < L.length; i++) {
      if (!L[i]) continue;
      const c = cells(L[i]), o = {}; head.forEach((k, j) => { o[k] = c[j] ?? ''; });
      try { const [l1, l2] = lines(o); out.push({ name: o.OBJECT_NAME.trim(), id: String(+o.NORAD_CAT_ID), launch: launchOf(o.OBJECT_ID || ''), l1, l2 }); } catch (e) {}
    }
    return out;
  }
  for (let i = 0; i + 2 < L.length; i += 3) {
    const l1 = L[i + 1], l2 = L[i + 2]; if (!l1 || !l2 || !l1.startsWith('1 ') || !l2.startsWith('2 ')) continue;
    out.push({ name: L[i].trim(), id: String(+l1.slice(2, 7)), launch: launchOf(l1.slice(9, 17)), l1, l2 });
  }
  return out;
}

// A designator as launch lists write it, whichever way the file does: 98067A and 1998-067A both give 1998-067.
const launchOf = s => { const m = /^(?:(19|20)(\d\d)-|(\d\d))(\d{3})/.exec(s.trim()); if (!m) return ''; return m[3] ? `${+m[3] < 57 ? 20 : 19}${m[3]}-${m[4]}` : `${m[1]}${m[2]}-${m[4]}`; };

export const STATIONS = [{ id: '25544', name: 'ISS' }, { id: '48274', name: 'Tiangong' }];
// Ships that carry people or cargo to and from the stations, and free-flying crewed craft: a readable name, or '' for anything else.
export function craftName(n) {
  if (/\bDEB\b|R\/B|MODULE|OBJECT|TARGET/.test(n)) return '';
  let m;
  if ((m = /^(?:SHENZHOU|SZ)-(\d+)/.exec(n))) return 'Shenzhou-' + m[1];
  if ((m = /^(SOYUZ|PROGRESS)[- ]MS[- ]?0*(\d+)/.exec(n))) return `${m[1] === 'SOYUZ' ? 'Soyuz' : 'Progress'} MS-${m[2]}`;
  if (/^(CREW DRAGON|CARGO DRAGON|DRAGON|CYGNUS|TIANZHOU|MENGZHOU|QINGZHOU|HTV-X\d*|STARLINER|DREAM CHASER|HAVEN)\b/.test(n)) return n.replace(/\s*\(.*$/, '').replace(/[A-Z]+/g, w => /^(CRS|NG|HTV|X)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase());
  return '';
}

// A station's orbit line. SGP4 gives one point every 58 seconds, nearly 4 degrees of the orbit, and straight lines between those show
// as corners to a camera beside the station. So 16 points are laid on a smooth curve (Catmull-Rom) between each two.
export const RING_STEPS = 96, RING_FINE = 16, RING_POINTS = RING_STEPS * RING_FINE + 1;
export function smoothRing(p) {   // p: [x, y, z] for steps -1 to RING_STEPS + 1; the first and last only shape the curve
  const out = new Float32Array(RING_POINTS * 3);
  for (let k = 0; k < RING_POINTS; k++) {
    const i = Math.min(Math.floor(k / RING_FINE), RING_STEPS - 1), t = k / RING_FINE - i, [a, b, c, d] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    for (let n = 0; n < 3; n++) out[k * 3 + n] = b[n] + t / 2 * (c[n] - a[n] + t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n])));
  }
  return out;
}
