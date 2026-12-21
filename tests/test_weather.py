"""Checks for the cloud and wind builder's own arithmetic (no network). Skipped where numpy or Pillow is not installed."""
import importlib.util, os, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
try:
    import numpy as np
    spec = importlib.util.spec_from_file_location('build_weather', os.path.join(ROOT, 'tools', 'build_weather.py'))
    bw = importlib.util.module_from_spec(spec); spec.loader.exec_module(bw)
except ImportError:
    bw = None


@unittest.skipIf(bw is None, 'numpy and Pillow are needed for the weather builder')
class Weather(unittest.TestCase):
    def test_cloud_is_bright_and_colourless(self):
        base = np.full((64, 128, 3), 0.2, np.float32)
        img = base.copy()
        img[:, :32] = 0.95                 # white: cloud
        img[:, 32:64] = [0.9, 0.5, 0.1]    # bright but coloured: desert, not cloud
        img[:, 96:] = 0                    # black: a gap between orbits
        c, seen = bw.cloud_cover(img, base)
        self.assertGreater(c[32, 16], 0.8); self.assertLess(c[32, 48], 0.05); self.assertLess(c[32, 80], 0.05)
        self.assertGreater(seen[32, 16], 0.9); self.assertLess(seen[32, 120], 0.1)

    def test_smoothing_keeps_broad_wind_and_removes_fine_detail(self):
        la, lo = np.deg2rad(np.linspace(90, -90, 181))[:, None], np.deg2rad(np.arange(360))[None]
        u = 20 * np.cos(la) * np.ones_like(lo); v = np.zeros_like(u)            # the air turning with the globe's own shape: nothing to smooth
        U, V = bw.smooth_wind(u, v)
        self.assertLess(np.abs(U - u).max(), 1.0); self.assertLess(np.abs(V).max(), 0.01)
        cu, cv = -20 * np.sin(lo) * np.ones_like(la), -20 * np.sin(la) * np.cos(lo)   # a steady wind straight across the pole
        U, V = bw.smooth_wind(cu, cv)
        self.assertGreater(np.hypot(U, V)[1].min(), 18)                           # still crosses it, though east and north flip there
        jag = 20 * np.sin(4 * lo * 45 / 2) * np.ones_like(la)                     # eastward and westward every two degrees
        U, V = bw.smooth_wind(jag, v)
        self.assertLess(np.abs(U[90]).max(), 0.5)

    def test_newer_day_wins_and_gaps_keep_the_previous_picture(self):
        base = np.full((64, 128, 3), 0.2, np.float32)
        old = base.copy(); old[:, :64] = 0.95                      # yesterday: cloud on the left half
        new = base.copy(); new[:, 96:] = 0                         # today: clear, with a gap on the right
        prev = np.full((64, 128), 1.0, np.float32)
        c, covered, shares = bw.merge_days([old, new], base, prev)
        self.assertAlmostEqual(shares[0], 0.25, delta=0.06); self.assertAlmostEqual(shares[1], 0.75, delta=0.06)   # yesterday fills today's gap
        self.assertLess(c[32, 16], 0.05)                           # today saw clear sky where yesterday had cloud
        self.assertGreater(covered, 0.9)

    def test_wind_bytes(self):
        img = bw.encode_wind(np.array([[0.0, 10.0, -200.0]]), np.array([[-5.0, 0.0, 200.0]]))
        self.assertEqual(img[0].tolist(), [[128, 118, 0], [148, 128, 0], [0, 255, 0]])


if __name__ == '__main__':
    unittest.main()
