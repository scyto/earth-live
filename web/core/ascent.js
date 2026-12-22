// The path of a rocket launch, worked out from what is public: the pad, the moment, the orbit and where the booster landed.
// No source publishes the flown path, so this is a simulation: a typical two-stage climb along the right direction. The
// direction is exact once the payload has been catalogued (its orbit plane at launch time holds the pad, see sat-worker.js);
// before that it follows from the kind of orbit, where that fixes it. Plain numbers only, so the tests can run it under Node.
const D = Math.PI / 180, RE = 6371;
// seconds after liftoff, kilometres downrange, kilometres up: a typical medium rocket. Booster cut-off is at SEP seconds.
const CLIMB = [[0, 0, 0], [30, 0.5, 4], [60, 5, 11], [90, 20, 27], [120, 48, 46], [150, 92, 70], [200, 230, 105], [260, 440, 140], [330, 750, 165], [400, 1120, 180], [460, 1500, 188], [520, 1930, 192]];
const SEP = 150, END = 520, COAST = 1500, KMS = 7.6;   // then on along the orbit until COAST, at about this many km a second over the ground
export const BOOSTER_DOWN = { sea: 510, land: 470 };   // seconds after liftoff at which a booster is back down

const unit = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D)];   // the scene's axes, as llv() in geo.js
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
// The point km kilometres from a place, setting out along azimuth az (degrees from north, clockwise).
export function downrange(lat, lon, az, km) {
  const r = unit(lat, lon), e = [-Math.sin(lon * D), 0, -Math.cos(lon * D)], n = [-Math.sin(lat * D) * Math.cos(lon * D), Math.cos(lat * D), Math.sin(lat * D) * Math.sin(lon * D)];
  const a = km / RE, c = Math.cos(a), s = Math.sin(a); return r.map((x, i) => x * c + (n[i] * Math.cos(az * D) + e[i] * Math.sin(az * D)) * s);
}
function climb(t) {   // [km downrange, km up]
  if (t >= END) return [CLIMB.at(-1)[1] + (t - END) * KMS, CLIMB.at(-1)[2]];
  let i = 1; while (CLIMB[i][0] < t) i++;
  const [t0, d0, h0] = CLIMB[i - 1], [t1, d1, h1] = CLIMB[i], k = (t - t0) / (t1 - t0); return [d0 + (d1 - d0) * k, h0 + (h1 - h0) * k];
}
const lift = (v, km) => v.map(x => x * (1.002 + km / RE));   // a hair above the ground, so the start is not lost in it

// Where the kind of orbit fixes the direction before the payload is catalogued. L: a row of the launches feed. null: not known.
export function guessAzimuth(L) {
  const inc = /\bISS\b|International Space Station/i.test(L.goal) ? 51.64 : /Tiangong|\bCSS\b/i.test(L.goal) ? 41.47 : L.orbit === 'SSO' ? 97.6 : L.orbit === 'PO' ? 90 : /^(GTO|GEO)$/.test(L.orbit) ? Math.abs(L.lat) : null;
  if (inc === null) return null;
  const az = Math.asin(Math.max(-1, Math.min(1, Math.cos(inc * D) / Math.cos(L.lat * D)))) / D;
  return inc > 80 && L.lat < 55 ? 180 - az : (az + 360) % 360;   // polar launches head south, except from the far north; the rest north-east
}
// The climb as [{ t, p }]: seconds after liftoff and a point in the globe's frame (radius 1 = the ground).
export function ascentPath(L, az) {
  const out = []; for (let t = 0; t <= COAST; t += t < END ? 10 : 30) { const [d, h] = climb(t); out.push({ t, p: lift(downrange(L.lat, L.lon, az, d), h) }); } return out;
}
// A booster's way back: from separation in an arc to its landing place. land: { lat, lon, km }; at sea only km is known.
export function boosterPath(L, az, land) {
  const back = land.lat != null && !land.sea, end = back ? unit(land.lat, land.lon) : downrange(L.lat, L.lon, az, land.km || 620), T = back ? BOOSTER_DOWN.land : BOOSTER_DOWN.sea;
  const a = downrange(L.lat, L.lon, az, climb(SEP)[0]), m = back ? downrange(L.lat, L.lon, az, 230) : norm(a.map((x, i) => x + end[i])), out = [];
  for (let k = 0; k <= 36; k++) {
    const u = k / 36, p = norm(a.map((x, i) => x * (1 - u) ** 2 + 2 * m[i] * u * (1 - u) + end[i] * u * u));
    out.push({ t: SEP + (T - SEP) * u, p: lift(p, climb(SEP)[1] * (1 - u) + 4 * 75 * u * (1 - u)) });
  }
  return out;
}
