#!/usr/bin/env python3
"""Make web/tex/milkyway_<width>.jpg from NASA's all-sky Milky Way map.

Source: NASA Scientific Visualization Studio, "Deep Star Maps 2020" (https://svs.gsfc.nasa.gov/4851),
files milkyway_2020_4k.exr, milkyway_2020_8k.exr and milkyway_2020_16k.exr: 1.7 billion Gaia DR2 stars without the bright Hipparcos/Tycho
ones, plate carree, right ascension / declination, centred on 0 h with right ascension growing to the left.

    pip install OpenEXR numpy pillow
    python3 tools/milkyway.py milkyway_2020_4k.exr web/tex/milkyway_4096.jpg
    python3 tools/milkyway.py milkyway_2020_8k.exr web/tex/milkyway_8192.jpg 0.7 78
    python3 tools/milkyway.py milkyway_2020_16k.exr web/tex/milkyway_16384.jpg 0.7 74 halves    (writes _0.jpg and _1.jpg)

The picture is only re-toned, never moved: a little brighter, the faint all-sky haze of stars taken off so
empty sky stays black, then stored as sRGB. The page dims it further (?mw= sets that).

NASA's larger files hold the same starlight spread over more pixels, so each pixel is dimmer by the square of the
width (measured: the 8k file is 4.15 times dimmer than the 4k one); the gain follows the width so every size comes
out equally bright. Fewer stars per pixel also means more grain, so the optional third argument softens the result
by that many pixels (0.7 for the 8k file, which still leaves it sharper than the 4k one). The fourth is JPEG quality,
and a fifth argument "halves" writes the left and right half as two files.
"""
import sys
import numpy as np
import OpenEXR
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
soften = float(sys.argv[3]) if len(sys.argv) > 3 else 0
quality = int(sys.argv[4]) if len(sys.argv) > 4 else 82
halves = len(sys.argv) > 5 and sys.argv[5] == 'halves'
ch = OpenEXR.File(src).channels()
a = ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1)
gain = 1.7 * (a.shape[1] / 4096) ** 2
px = np.empty(a.shape, 'uint8')
for y in range(0, a.shape[0], 512):   # in strips, so the 16k file fits in memory
    t = np.clip(a[y:y + 512].astype(np.float32) * gain - 0.02, 0, 1)
    t = np.where(t <= 0.0031308, t * 12.92, 1.055 * np.power(t, 1 / 2.4) - 0.055)   # linear light to sRGB
    px[y:y + 512] = np.clip(t, 0, 1) * 255 + 0.5
im = Image.fromarray(px)
if soften > 0:   # the map wraps left to right, so soften it with its far edge alongside
    w, h, pad = im.width, im.height, 8
    wide = Image.new('RGB', (w + 2 * pad, h))
    wide.paste(im.crop((w - pad, 0, w, h)), (0, 0)); wide.paste(im, (pad, 0)); wide.paste(im.crop((0, 0, pad, h)), (w + pad, 0))
    im = wide.filter(ImageFilter.GaussianBlur(soften)).crop((pad, 0, w + pad, h))
if halves:   # left and right half as two pictures, for a map wider than a graphics card takes in one piece
    for i in (0, 1):
        im.crop((i * im.width // 2, 0, (i + 1) * im.width // 2, im.height)).save(out.replace('.jpg', f'_{i}.jpg'), quality=quality, optimize=True, subsampling=1)
else:
    im.save(out, quality=quality, optimize=True, subsampling=1)
