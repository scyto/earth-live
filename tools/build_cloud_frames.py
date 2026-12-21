#!/usr/bin/env python3
"""Build a day of real cloud pictures, one an hour, for the 24-hour replay.

    pip install numpy pillow scipy h5py
    python3 tools/build_cloud_frames.py web

Writes web/tex/cloudframes/*.jpg and lists them, with their times, under "frames" in web/data/weather.json. Run by the publish
workflow after build_weather.py. If the pictures cannot be fetched the list is left empty and the page carries the daily
photo along the wind instead.

Source: NOAA GMGSI longwave infrared, a mosaic of five geostationary satellites (GOES-East, GOES-West, two Meteosats and
Himawari), hourly, about 8 km, from 72.7 S to 72.7 N, public at https://registry.opendata.aws/noaa-gmgsi.

Infrared shows temperature, not cloud: high values are cold. A place counts as cloudy when it is colder than it was at its
warmest in the past day (cloud tops are far colder than the ground). Clear land also cools at night, all of it together, so
the cooling an area shares is taken off first. Low cloud is nearly as warm as the sea and shows faintly or not at all.
"""
import datetime as dt, io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, percentile_filter

UA = 'weather-build/1.0'          # generic on purpose: names no person or project
BUCKET = 'https://noaa-gmgsi-pds.s3.amazonaws.com/'
HOURS = 26                        # a little over a day: the newest picture is already an hour or more old when it is shown
W, H = 2048, 1024                 # the replay's pictures; the newest one, shown for as long as the page is live, is twice as sharp
EDGE = (60.0, 68.0)               # latitudes between which the page fades from these pictures to the daily photo


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def newest(hour):
    """The file for one hour, or None if there is none (yet)."""
    keys = re.findall(r'<Key>([^<]+\.nc)</Key>', get(f'{BUCKET}?list-type=2&prefix=GMGSI_LW/{hour:%Y/%m/%d/%H}/').decode())
    return keys[-1] if keys else None


def read(raw):
    """One file's picture (0..255, high = cold, not-a-number where no satellite looked) and the latitude of each row."""
    import h5py
    with h5py.File(io.BytesIO(raw), 'r') as f:
        d = np.asarray(f['data'][0], dtype=np.float32); bad = np.asarray(f['dqf']).reshape(d.shape) != 0
        lat = np.asarray(f['lat'][:, 0], dtype=np.float64)
    d[bad | (d < 0) | (d > 255)] = np.nan
    return d, lat


def regrid(d, lat, w, h):
    """To the page's map: equal steps of latitude from north to south, longitude from 180 W. Outside the mosaic: not a number."""
    hole = np.isnan(d)
    size = (w, d.shape[0]); box = Image.Resampling.BOX if w < d.shape[1] else Image.Resampling.BILINEAR
    across = np.asarray(Image.fromarray(np.where(hole, 0, d)).resize(size, box)); there = np.asarray(Image.fromarray((~hole).astype(np.float32)).resize(size, box))
    want = 90 - (np.arange(h) + 0.5) * 180 / h
    row = np.interp(-want, -lat, np.arange(len(lat)), left=np.nan, right=np.nan)     # lat runs north to south
    out = np.isnan(row); row = np.nan_to_num(row); i = row.astype(int); j = np.minimum(i + 1, len(lat) - 1); t = (row - i)[:, None].astype(np.float32)
    mix = lambda a: a[i] * (1 - t) + a[j] * t
    seen = mix(there); q = mix(across) / np.maximum(seen, 1e-3)
    q[(seen < 0.5) | out[:, None]] = np.nan
    return q.astype(np.float32)


def fill_gaps(D):
    """Where one hour has a hole, use the nearest hour that saw the place; where none did, call it warm (clear)."""
    seen = ~np.isnan(D)                       # what was really observed: a filled hour is never a source for another
    for k in range(len(D)):
        for off in sorted(range(-len(D) + 1, len(D)), key=abs):
            if not 0 <= k + off < len(D) or off == 0: continue
            hole = np.isnan(D[k])
            if not hole.any(): break
            use = hole & seen[k + off]; D[k][use] = D[k + off][use]
    D[np.isnan(D)] = 0
    return D


def clear_sky(D, land):
    """How cold each place reads without cloud: its warmest hours, but never colder than is usual for land or sea at that latitude."""
    warm = np.percentile(D, 10, axis=0)
    def usual(mask, pct, extra):
        rows = np.where(mask.any(1))[0]
        z = np.array([np.percentile(warm[r][mask[r]], pct) for r in rows])
        return gaussian_filter(np.interp(np.arange(len(warm)), rows, z), 12)[:, None] + extra
    return warm, np.where(land, np.minimum(warm, usual(land, 25, 28)), np.minimum(warm, usual(~land, 20, 8))).astype(np.float32)


def shared_cooling(d, warm, land):
    """How much the clear land around each place has cooled since its warmest: clear land cools together, cloud is colder still."""
    h, w = d.shape; small = lambda a: a.reshape(h // 8, 8, w // 8, 8).mean((1, 3))
    s = small(np.where(land, d - warm, 60).astype(np.float32)); s[small(land.astype(np.float32)) < 0.6] = 60
    s = np.clip(gaussian_filter(percentile_filter(s, 12, size=(9, 13), mode='wrap'), 2, mode=('nearest', 'wrap')), 0, 38)
    return np.asarray(Image.fromarray(s.astype(np.float32)).resize((w, h), Image.Resampling.BICUBIC)) * gaussian_filter(land.astype(np.float32), 1.5)


def cloud(d, clear):
    return np.clip((d - clear - 9) / 95, 0, 1) ** 0.7      # wide enough that high, cold tops still differ from the cloud around them


def build(web, now):
    hour = now.replace(minute=0, second=0, microsecond=0)
    def fetch(back):
        t = hour - dt.timedelta(hours=back)
        try:
            key = newest(t)
            return (t, *read(get(BUCKET + key))) if key else None
        except Exception as e:
            print(f'frames: {t:%Y-%m-%d %H}Z not available ({type(e).__name__}: {e})')
    with ThreadPoolExecutor(4) as pool:
        got = []
        for r in pool.map(fetch, range(HOURS - 1, -1, -1)):      # oldest first
            if r: got.append((r[0], regrid(r[1], r[2], W, H))); last = r
    if len(got) < HOURS // 2: raise RuntimeError(f'only {len(got)} of {HOURS} hourly pictures could be fetched')
    if now - got[-1][0] > dt.timedelta(hours=6): raise RuntimeError(f'the newest picture is from {got[-1][0]:%Y-%m-%d %H}Z')
    spec = Image.open(os.path.join(web, 'tex', 'earth_specular_2048.jpg')).convert('L').resize((W, H))
    land = np.asarray(spec) < 90                                  # the map of shiny water, so dark = land
    D = fill_gaps(np.stack([g[1] for g in got]))
    warm, clear = clear_sky(D, land)
    out = os.path.join(web, 'tex', 'cloudframes'); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if re.fullmatch(r'\d{10}\.jpg', f): os.remove(os.path.join(out, f))
    frames = []
    for k, (t, _) in enumerate(got):
        c = clear + shared_cooling(D[k], warm, land); d = D[k]
        if k == len(got) - 1:
            up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((2 * W, 2 * H), Image.Resampling.BICUBIC))
            fine = regrid(last[1], last[2], 2 * W, 2 * H); c, d = up(c), np.where(np.isnan(fine), up(d), fine)
        name = f'{t:%Y%m%d%H}.jpg'
        Image.fromarray((cloud(d, c) * 255).astype(np.uint8)).save(os.path.join(out, name), quality=75, optimize=True)
        frames.append({'t': t.strftime('%Y-%m-%dT%H:%M:%SZ'), 'file': name})
    size = sum(os.path.getsize(os.path.join(out, f['file'])) for f in frames)
    print(f'frames: {len(frames)} pictures, {frames[0]["t"]} to {frames[-1]["t"]}, {size / 1e6:.1f} MB')
    return frames


def main():
    web = sys.argv[1]; path = os.path.join(web, 'data', 'weather.json')
    try:
        with open(path, encoding='utf-8') as f: info = json.load(f)
    except (OSError, ValueError):
        info = {}
    info.pop('frames', None)
    try:
        info['frames'] = build(web, dt.datetime.now(dt.timezone.utc).replace(tzinfo=None))
    except Exception as e:
        print(f'frames: NOT built, the page will move the daily photo along the wind ({type(e).__name__}: {e})')
    with open(path, 'w', encoding='utf-8') as f: json.dump(info, f, indent=1)
    return 0 if info.get('frames') else 1


if __name__ == '__main__':
    sys.exit(main())
