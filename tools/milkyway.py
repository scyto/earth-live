#!/usr/bin/env python3
"""Make web/tex/milkyway_4096.jpg from NASA's all-sky Milky Way map.

Source: NASA Scientific Visualization Studio, "Deep Star Maps 2020" (https://svs.gsfc.nasa.gov/4851),
file milkyway_2020_4k.exr: 1.7 billion Gaia DR2 stars without the bright Hipparcos/Tycho ones, plate carree,
right ascension / declination, centred on 0 h with right ascension growing to the left.

    pip install OpenEXR numpy pillow
    python3 tools/milkyway.py milkyway_2020_4k.exr web/tex/milkyway_4096.jpg

The picture is only re-toned, never moved: a little brighter, the faint all-sky haze of stars taken off so
empty sky stays black, then stored as sRGB. The page dims it further (?mw= sets that).
"""
import sys
import numpy as np
import OpenEXR
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
ch = OpenEXR.File(src).channels()
a = (ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1)).astype(np.float32)
a = np.clip(a * 1.7 - 0.02, 0, 1)
s = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)   # linear light to sRGB
Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype('uint8')).save(out, quality=82, optimize=True, subsampling=1)
