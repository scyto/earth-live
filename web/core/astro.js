// Where the Sun and Moon are at a given time (low precision, Astronomical Almanac).
import { D2R, R2D, RE, wrap } from './math.js';

export function astro(ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * D2R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  const e = (23.439 - 0.00000036 * d) * D2R;
  const sRa = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), sDec = Math.asin(Math.sin(e) * Math.sin(L));
  const sAU = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const gmst = ((280.46061837 + 360.98564736629 * d) % 360) * D2R;
  // moon, low precision (Astronomical Almanac)
  const T = d / 36525;
  const mL = (218.32 + 481267.881 * T + 6.29 * Math.sin((135.0 + 477198.87 * T) * D2R) - 1.27 * Math.sin((259.3 - 413335.36 * T) * D2R) + 0.66 * Math.sin((235.7 + 890534.22 * T) * D2R) + 0.21 * Math.sin((269.9 + 954397.74 * T) * D2R) - 0.19 * Math.sin((357.5 + 35999.05 * T) * D2R) - 0.11 * Math.sin((186.5 + 966404.03 * T) * D2R)) * D2R;
  const mB = (5.13 * Math.sin((93.3 + 483202.02 * T) * D2R) + 0.28 * Math.sin((228.2 + 960400.89 * T) * D2R) - 0.28 * Math.sin((318.3 + 6003.15 * T) * D2R) - 0.17 * Math.sin((217.6 - 407332.21 * T) * D2R)) * D2R;
  const hp = (0.9508 + 0.0518 * Math.cos((135.0 + 477198.87 * T) * D2R) + 0.0095 * Math.cos((259.3 - 413335.36 * T) * D2R) + 0.0078 * Math.cos((235.7 + 890534.22 * T) * D2R) + 0.0028 * Math.cos((269.9 + 954397.74 * T) * D2R)) * D2R;
  const mDist = RE / Math.sin(hp);
  const lx = Math.cos(mB) * Math.cos(mL), ly = Math.cos(mB) * Math.sin(mL), lz = Math.sin(mB);
  const mx = lx, my = Math.cos(e) * ly - Math.sin(e) * lz, mz = Math.sin(e) * ly + Math.cos(e) * lz;
  const mRa = Math.atan2(my, mx), mDec = Math.asin(mz);
  const elong = Math.acos(Math.cos(mB) * Math.cos(mL - L));
  const waxing = ((mL - L) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) < Math.PI;
  return { d, sRa, sDec, sAU, gmst, mRa, mDec, mDist, illum: (1 - Math.cos(elong)) / 2, waxing,
    subLat: sDec * R2D, subLon: wrap((sRa - gmst) * R2D), moonLat: mDec * R2D, moonLon: wrap((mRa - gmst) * R2D) };
}
export function phaseName(f, wax) {
  if (f < 0.03) return 'New moon'; if (f > 0.97) return 'Full moon';
  if (Math.abs(f - 0.5) < 0.06) return wax ? 'First quarter' : 'Last quarter';
  return (wax ? 'Waxing ' : 'Waning ') + (f < 0.5 ? 'crescent' : 'gibbous');
}
