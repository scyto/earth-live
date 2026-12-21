#!/usr/bin/env python3
"""Make web/data/skynames.json: names for the drawn stars and a map of which constellation each bit of sky is in.

Source: the data folder of d3-celestial (https://github.com/ofrohn/d3-celestial, BSD-3-Clause), the same place
web/data/stars.json came from:

    npm pack d3-celestial && tar xzf d3-celestial-*.tgz
    python3 tools/skynames.py package/data web

- stars: [index into stars.json, proper name or "", designation or ""] for every drawn star that has either
  (designation = Bayer letter or Flamsteed number plus the constellation, such as "α Ori" or "61 Cyg").
- con: [abbreviation, English name] for the 88 constellations.
- grid: for every half degree of sky, the index into con, row by row from declination +90 down, right ascension
  0 to 360, run-length coded as [index, count, index, count, ...]. It is worked out here from the IAU boundaries
  so the page only has to look a cell up.
"""
import json, sys, os

src, web = sys.argv[1], sys.argv[2]
load = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
wrap = lambda d: (d + 180) % 360 - 180

ours = json.load(open(os.path.join(web, 'data', 'stars.json')))
where = {(round(ours[i] % 360, 3), ours[i + 1]): i // 4 for i in range(0, len(ours), 4)}
names = load('starnames.json')
stars, missed = [], 0
for f in load('stars.8.json')['features']:
    n = names.get(str(f['id']))
    if not n or not (n.get('name') or n.get('bayer') or n.get('flam')): continue
    lon, lat = f['geometry']['coordinates']
    i = None   # stars.json holds three decimals; allow for the last one having been rounded the other way
    for dx in (0, -0.001, 0.001):
        for dy in (0, -0.001, 0.001):
            if i is None: i = where.get((round(round(lon % 360, 3) + dx, 3) % 360, round(round(lat, 3) + dy, 3)))
    if i is None:
        missed += f['properties']['mag'] <= 7.0
        continue
    letter = n.get('bayer') or n.get('flam')
    stars.append([i, n.get('name', ''), f"{letter} {n['c']}" if letter and n.get('c') else ''])
stars.sort()

cons = load('constellations.json')['features']
con = []
for c in cons:
    if c['id'] not in [x[0] for x in con]: con.append([c['id'], 'Serpens' if c['id'] == 'Ser' else c['properties']['name'].replace('\u2005', ' ')])   # Serpens comes as two halves
index = {c[0]: k for k, c in enumerate(con)}

polys = []   # (constellation index, ring, holds the north pole)
for f in load('constellations.bounds.json')['features']:
    g = f['geometry']
    for ring in ([g['coordinates'][0]] if g['type'] == 'Polygon' else [p[0] for p in g['coordinates']]):
        turn = sum(wrap(ring[(k + 1) % len(ring)][0] - ring[k][0]) for k in range(len(ring)))
        polys.append((index[f['id']], ring, abs(turn) > 180 and sum(p[1] for p in ring) > 0))

def inside(ring, north, L, B):
    """Count the boundary crossings on the way from the point straight up to the north pole."""
    n = 0
    for k in range(len(ring)):
        (l1, b1), (l2, b2) = ring[k], ring[(k + 1) % len(ring)]
        dl = wrap(l2 - l1); x1 = wrap(l1 - L); x2 = x1 + dl
        if (x1 <= 0 < x2) or (x2 <= 0 < x1):
            n += b1 + (b2 - b1) * (-x1 / dl) > B
    return (n % 2 == 1) != north

def which(L, B):
    for k, ring, north in polys:
        if inside(ring, north, L, B): return k
    return -1

# Check against the catalogue's own constellation for each named star before trusting the map. About one star in a
# hundred differs for a real reason: old designations such as 10 UMa (now inside Lynx) predate the 1930 boundaries.
pos = {str(f['id']): f['geometry']['coordinates'] for f in load('stars.8.json')['features']}
checked = wrong = 0
for hip, n in names.items():
    if hip in pos and n.get('c') in index:
        checked += 1; wrong += con[which(*pos[hip])][0][:3] != n['c'][:3]
print(f'{len(stars)} named stars matched ({missed} bright ones not among the drawn stars); '
      f'constellation map agrees with the catalogue for {checked - wrong} of {checked} stars')
if wrong > checked * 0.02: sys.exit('constellation map disagrees with the catalogue too often')

STEP = 0.5
grid = []
for r in range(int(180 / STEP)):
    B = 90 - (r + 0.5) * STEP; row = []; last = None
    for c in range(int(360 / STEP)):
        k = which((c + 0.5) * STEP, B)
        if k < 0: k = last if last is not None else 0   # a cell exactly on a boundary: take its neighbour
        if row and row[-2] == k: row[-1] += 1
        else: row += [k, 1]
        last = k
    grid.append(row)

out = os.path.join(web, 'data', 'skynames.json')
json.dump({'step': STEP, 'stars': stars, 'con': con, 'grid': grid}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(out, os.path.getsize(out), 'bytes')
