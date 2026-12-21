"""Checks for the hourly cloud builder's own arithmetic (no network). Skipped where numpy, Pillow or SciPy is not installed."""
import importlib.util, os, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
try:
    import numpy as np
    spec = importlib.util.spec_from_file_location('build_cloud_frames', os.path.join(ROOT, 'tools', 'build_cloud_frames.py'))
    cf = importlib.util.module_from_spec(spec); spec.loader.exec_module(cf)
except ImportError:
    cf = None


@unittest.skipIf(cf is None, 'numpy, Pillow and SciPy are needed for the hourly cloud builder')
class CloudFrames(unittest.TestCase):
    def test_places_keep_their_latitude_and_longitude(self):
        lat = np.degrees(np.arctan(np.sinh(np.linspace(1.88, -1.88, 300))))      # rows closer together away from the equator, as in the files
        d = np.zeros((300, 720), np.float32); d[np.abs(lat - 40) < 2, 600:610] = 200    # 40 N, about 122.5 E, counting from 180 W
        q = cf.regrid(d, lat, 360, 180)
        r, c = np.unravel_index(np.nanargmax(q), q.shape)
        self.assertAlmostEqual(90 - (r + 0.5), 40, delta=2.5); self.assertAlmostEqual(c + 0.5 - 180, 122.5, delta=3)
        self.assertTrue(np.isnan(q[0]).all() and np.isnan(q[-1]).all())           # beyond the mosaic there is nothing

    def test_holes_take_the_nearest_hour(self):
        D = np.stack([np.full((4, 4), v, np.float32) for v in (10, 20, 30)]); D[1, 0, 0] = np.nan; D[2, 1, 1] = np.nan; D[:, 3, 3] = np.nan
        F = cf.fill_gaps(D)
        self.assertIn(F[1, 0, 0], (10, 30)); self.assertEqual(F[2, 1, 1], 20); self.assertTrue((F[:, 3, 3] == 0).all())

    def test_a_long_gap_is_filled_from_both_ends(self):
        D = np.array([10, np.nan, np.nan, np.nan, 50], np.float32).reshape(5, 1, 1)
        F = cf.fill_gaps(D).ravel().tolist()
        self.assertEqual([F[0], F[1], F[3], F[4]], [10, 10, 50, 50]); self.assertIn(F[2], (10, 50))

    def test_night_cooling_is_not_cloud_and_a_cold_top_is(self):
        land = np.zeros((128, 256), bool); land[:, 96:224] = True
        D = np.full((24, 128, 256), 90, np.float32); D[:, land] = 70
        D[12:, land] += 30                                                        # every clear place on land cools at night, together
        D[18, 60:68, 150:158] = 210; D[18, 60:68, 20:28] = 210                    # one high cloud over land, one over the sea
        warm, clear = cf.clear_sky(D, land)
        c = cf.cloud(D[18], clear + cf.shared_cooling(D[18], warm, land))
        self.assertGreater(c[64, 154], 0.7); self.assertGreater(c[64, 24], 0.7)
        self.assertLess(c[20:40, 130:190].max(), 0.1); self.assertLess(c[20:40, 20:60].max(), 0.1)


if __name__ == '__main__':
    unittest.main()
