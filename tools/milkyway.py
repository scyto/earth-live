#!/usr/bin/env python3
"""Make web/tex/milkyway_<width>.jpg from NASA's all-sky Milky Way map.

Source: NASA Scientific Visualization Studio, "Deep Star Maps 2020" (https://svs.gsfc.nasa.gov/4851),
files milkyway_2020_4k.exr and milkyway_2020_8k.exr: 1.7 billion Gaia DR2 stars without the bright Hipparcos/Tycho
ones, plate carree, right ascension / declination, centred on 0 h with right ascension growing to the left.

    pip install OpenEXR numpy pillow
    python3 tools/milkyway.py milkyway_2020_4k.exr web/tex/milkyway_4096.jpg
    python3 tools/milkyway.py milkyway_2020_8k.exr web/tex/milkyway_8192.jpg 0.7 78

The picture is only re-toned, never moved: a little brighter, the faint all-sky haze of stars taken off so
empty sky stays black, then stored as sRGB. The page dims it further (?mw= sets that).

NASA's larger files hold the same starlight spread over more pixels, so each pixel is dimmer by the square of the
width (measured: the 8k file is 4.15 times dimmer than the 4k one); the gain follows the width so every size comes
out equally bright. Fewer stars per pixel also means more grain, so the optional third argument softens the result
by that many pixels (0.7 for the 8k file, which still leaves it sharper than the 4k one). The fourth is JPEG quality.
"""
import sys
import numpy as np
import OpenEXR
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
soften = float(sys.argv[3]) if len(sys.argv) > 3 else 0
quality = int(sys.argv[4]) if len(sys.argv) > 4 else 82
ch = OpenEXR.File(src).channels()
a = (ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1)).astype(np.float32)
a = np.clip(a * 1.7 * (a.shape[1] / 4096) ** 2 - 0.02, 0, 1)
s = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)   # linear light to sRGB
im = Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype('uint8'))
if soften > 0:   # the map wraps left to right, so soften it with its far edge alongside
    w, h, pad = im.width, im.height, 8
    wide = Image.new('RGB', (w + 2 * pad, h))
    wide.paste(im.crop((w - pad, 0, w, h)), (0, 0)); wide.paste(im, (pad, 0)); wide.paste(im.crop((0, 0, pad, h)), (w + pad, 0))
    im = wide.filter(ImageFilter.GaussianBlur(soften)).crop((pad, 0, w + pad, h))
im.save(out, quality=quality, optimize=True, subsampling=1)
