#!/usr/bin/env python3
"""Build the cloud picture and the wind field the page uses, from today's public data.

    pip install numpy pillow eccodes
    python3 tools/build_weather.py web

Writes web/tex/clouds_live.jpg, web/tex/wind.png and web/data/weather.json. Run by the publish workflow on a timer.
Each half is independent: if the clouds or the winds cannot be fetched, that file is left as it was and the other
is still built. Exit code 0 unless nothing at all could be built.

Clouds: NASA GIBS, VIIRS (NOAA-20) corrected reflectance, the newest three daily mosaics, each newer day laid over
the older ones. Whatever none of them covers keeps the previous picture.
Winds: NOAA GFS 1 degree, mean of 700 hPa (60%) and 500 hPa (40%), from the newest run on NOMADS, for the current hour,
smoothed so that clouds carried along it for a day keep their shapes (see smooth_wind).
"""
import datetime as dt, io, json, os, sys, urllib.request

import numpy as np
from PIL import Image, ImageFilter

UA = 'weather-build/1.0'          # generic on purpose: names no person or project
W, H = 4096, 2048
GIBS = ('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0'
        '&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&CRS=EPSG:4326&BBOX=-90,-180,90,180'
        '&WIDTH=%d&HEIGHT=%d&FORMAT=image/jpeg&TIME=%s')
NOMADS = ('https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_1p00.pl?dir=%%2Fgfs.%s%%2F%02d%%2Fatmos&file=gfs.t%02dz.pgrb2.1p00.f%03d'
          '&var_UGRD=on&var_VGRD=on&lev_500_mb=on&lev_700_mb=on')


def get(url, timeout=120):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def cloud_cover(img, base):
    """Cloud amount (0..1) and where the satellite actually looked (0..1) for one day's picture.
    Cloud is what is brighter than the bare ground and nearly colourless; black gaps between orbits count as not seen."""
    mx, mn, lum = img.max(2), img.min(2), img.mean(2)
    sat = (mx - mn) / (mx + 1e-3)
    c = np.clip((lum - np.maximum(base.mean(2) * 0.9, 0.10) - 0.10) / 0.75, 0, 1) * np.clip(1 - (sat - 0.10) * 2.5, 0, 1)
    c = np.clip(c * 1.15, 0, 1) ** 1.15
    seen = Image.fromarray(((mx > 0.02) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(10))
    return c, np.asarray(seen, dtype=np.float32) / 255


def merge_days(days, base, previous):
    """days: oldest first. Each newer day covers the older ones where it has data; the previous picture fills the rest.
    Returns the picture, the share of the globe seen at all, and the share of the picture that came from each day."""
    c = previous * 0.85
    covered = np.zeros_like(previous)
    shares = []
    for img in days:
        d, seen = cloud_cover(img, base)
        c = d * seen + c * (1 - seen)
        covered = np.maximum(covered, seen)
        shares = [s * (1 - seen) for s in shares] + [seen]
    return np.clip(c, 0, 1), float(covered.mean()), [float(s.mean()) for s in shares]


def build_clouds(web, now):
    load = lambda p: np.asarray(Image.open(p).convert('RGB').resize((W, H)), dtype=np.float32) / 255
    base = load(os.path.join(web, 'tex', 'earth_day_4096.jpg'))
    out = os.path.join(web, 'tex', 'clouds_live.jpg')
    previous = np.asarray(Image.open(out).convert('L').resize((W, H)), dtype=np.float32) / 255
    days, used = [], []
    for back in (2, 1, 0):                   # oldest first; today's passes are only partly in until late in the day
        day = (now - dt.timedelta(days=back)).strftime('%Y-%m-%d')
        try:
            img = np.asarray(Image.open(io.BytesIO(get(GIBS % (W, H, day)))).convert('RGB'), dtype=np.float32) / 255
        except Exception as e:
            print(f'clouds: {day} not available ({type(e).__name__}: {e})'); continue
        if img.shape[:2] != (H, W) or img.max() < 0.05:
            print(f'clouds: {day} came back empty'); continue
        days.append(img); used.append(day)
    if not days: raise RuntimeError('no VIIRS picture could be fetched')
    c, covered, shares = merge_days(days, base, previous)
    if covered < 0.5: raise RuntimeError(f'only {covered:.0%} of the globe was covered; keeping the previous picture')
    Image.fromarray((c * 255).astype(np.uint8)).save(out, quality=80)
    print(f'clouds: built from {", ".join(used)}; {covered:.0%} of the globe seen in those days')
    # When the photos were taken, not when this ran. The satellite crosses every place at about 13:25 local time, so one
    # day's passes run from about 01:30 UTC that day to 01:30 the next, centred near 13:30 UTC. The picture's time is the
    # average of those centres, weighted by how much of the picture each day supplied; it can never be later than now.
    centre = lambda day: dt.datetime.strptime(day, '%Y-%m-%d') + dt.timedelta(hours=13.5)
    total = sum(shares) or 1
    taken = min(now, dt.datetime.fromtimestamp(sum(centre(d).replace(tzinfo=dt.timezone.utc).timestamp() * s for d, s in zip(used, shares)) / total, dt.timezone.utc).replace(tzinfo=None))
    print('clouds: share of the picture per day: ' + ', '.join(f'{d} {s:.0%}' for d, s in zip(used, shares)) + f'; photo time taken as {taken:%Y-%m-%d %H:%M} UTC')
    return {'clouds_time': taken.strftime('%Y-%m-%dT%H:%M:%SZ'), 'clouds_days': used, 'clouds_covered': round(covered, 3)}


def encode_wind(u, v):
    """Metres per second to bytes: 128 is calm, one step is half a metre per second. Red = eastward, green = northward."""
    enc = lambda a: np.clip(np.round(a * 2 + 128), 0, 255).astype(np.uint8)
    return np.stack([enc(u), enc(v), np.zeros(u.shape, np.uint8)], -1)


def smooth_wind(u, v, deg=6.0):
    """Even out the wind over about `deg` degrees of arc (row 0 = north pole, whole circle of longitudes).
    The page carries a cloud photo along one wind field for up to a day and more. Neighbouring points with different winds
    drift apart, which pulls the clouds into long streaks; with the fine detail taken out they travel together and keep
    their shapes. East and north turn with longitude near a pole, so the average is taken of the wind as a vector in space."""
    nj, ni = u.shape
    la, lo = np.deg2rad(np.linspace(90, -90, nj))[:, None], np.deg2rad(np.arange(ni) * 360 / ni)[None]
    one = np.ones((nj, ni))
    east = np.stack([-np.sin(lo) * one, np.cos(lo) * one, 0 * one])
    north = np.stack([-np.sin(la) * np.cos(lo), -np.sin(la) * np.sin(lo), np.cos(la) * one])
    area = np.cos(la) * one + 1e-4
    rows = np.arange(nj) * 180 / (nj - 1)
    across = np.exp(-0.5 * ((rows[:, None] - rows[None]) / deg) ** 2)          # north to south
    width = np.deg2rad(deg) / np.maximum(np.cos(la), 0.03)                      # east to west, in radians of longitude: wider near a pole
    along = np.exp(-0.5 * (np.arange(ni // 2 + 1)[None] * width) ** 2)
    def blur(q): return np.fft.irfft(np.fft.rfft(across @ q, axis=1) * along, n=ni, axis=1)
    mean = np.stack([blur(q * area) for q in east * u + north * v]) / blur(area)
    return (mean * east).sum(0), (mean * north).sum(0)


def build_wind(web, now):
    import eccodes
    err = None
    for back in range(0, 5):                                         # newest run first; a run appears about four hours after its hour
        run = (now - dt.timedelta(hours=6 * back)).replace(minute=0, second=0, microsecond=0)
        run = run.replace(hour=run.hour // 6 * 6)
        step = int(round((now - run).total_seconds() / 3600 / 3) * 3)   # forecast hour nearest to now, in 3 hour steps
        try:
            raw = get(NOMADS % (run.strftime('%Y%m%d'), run.hour, run.hour, step))
            if raw[:4] != b'GRIB': raise ValueError('not a GRIB file: ' + repr(raw[:60]))
        except Exception as e:
            err = e; print(f'wind: run {run:%Y-%m-%d %H}Z +{step} h not available ({type(e).__name__}: {e})'); continue
        tmp = os.path.join(web, 'tex', 'wind.grib.tmp')
        with open(tmp, 'wb') as f: f.write(raw)
        U, V, north_first = {}, {}, True
        try:
            with open(tmp, 'rb') as f:
                while True:
                    g = eccodes.codes_grib_new_from_file(f)
                    if g is None: break
                    name, lev = eccodes.codes_get(g, 'shortName'), eccodes.codes_get(g, 'level')
                    ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj')
                    north_first = eccodes.codes_get(g, 'latitudeOfFirstGridPointInDegrees') > 0
                    (U if name == 'u' else V)[lev] = eccodes.codes_get_values(g).reshape(nj, ni)
                    eccodes.codes_release(g)
        finally:
            os.remove(tmp)
        u, v = 0.6 * U[700] + 0.4 * U[500], 0.6 * V[700] + 0.4 * V[500]
        if not north_first: u, v = u[::-1], v[::-1]                  # row 0 = north
        u, v = smooth_wind(u, v)
        Image.fromarray(encode_wind(u, v)).save(os.path.join(web, 'tex', 'wind.png'))
        valid = run + dt.timedelta(hours=step)
        print(f'wind: {run:%Y-%m-%d %H}Z run, +{step} h, grid {u.shape[1]}x{u.shape[0]}, strongest {float(np.hypot(u, v).max()):.0f} m/s')
        return {'wind_gfs': f'{run:%H}:00 UTC run, forecast for {valid:%H}:00 UTC, 500-700 hPa, smoothed', 'wind_valid': valid.strftime('%Y-%m-%dT%H:%M:%SZ')}
    raise RuntimeError(f'no GFS run could be fetched (last error: {err})')


def main():
    web = sys.argv[1]
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    path = os.path.join(web, 'data', 'weather.json')
    try:
        with open(path, encoding='utf-8') as f: info = json.load(f)
    except (OSError, ValueError):
        info = {}
    built = 0
    for name, fn in (('clouds', build_clouds), ('wind', build_wind)):
        try:
            info.update(fn(web, now)); built += 1
        except Exception as e:
            print(f'{name}: NOT rebuilt, keeping what is there ({type(e).__name__}: {e})')
    if built:
        info['built'] = now.strftime('%Y-%m-%dT%H:%M:%SZ')
        with open(path, 'w', encoding='utf-8') as f: json.dump(info, f, indent=1)
    return 0 if built else 1


if __name__ == '__main__':
    sys.exit(main())
