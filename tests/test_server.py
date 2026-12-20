"""Checks for the local data server. Standard library only:  python -m unittest discover -s tests -v"""
import importlib.util, json, os, socket, subprocess, sys, time, unittest, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('earth_server', os.path.join(ROOT, 'server', 'earth_server.py'))
es = importlib.util.module_from_spec(spec); spec.loader.exec_module(es)


class Converters(unittest.TestCase):
    def test_rounds_like_the_page(self):
        # the page uses JavaScript's Math.round (half up); these are the cases where Python's round() differed
        self.assertEqual(es.rnd(4.25, 1), 4.3)
        self.assertEqual(es.rnd(6.85, 1), 6.9)
        self.assertEqual(es.rnd(298.5), 299)
        self.assertEqual(es.rnd(-2.5), -2)
        self.assertIsInstance(es.rnd(298.5), int)

    def test_quakes(self):
        raw = {'metadata': {'generated': 1700000000000}, 'features': [
            {'id': 'us1', 'properties': {'mag': 4.25, 'time': 2, 'place': 'A', 'alert': None, 'tsunami': 0, 'types': ',origin,shakemap,'}, 'geometry': {'coordinates': [10.12345, -20.5, 33.33]}},
            {'id': 'us2', 'properties': {'mag': None, 'time': 3, 'place': 'no magnitude', 'types': ''}, 'geometry': {'coordinates': [0, 0, 0]}},
            {'id': 'us3', 'properties': {'mag': 6.85, 'time': 5, 'place': None, 'alert': 'red', 'tsunami': 1, 'types': ',origin,'}, 'geometry': {'coordinates': [1, 2, None]}}]}
        rows, gen = es.conv_quakes(raw)
        self.assertEqual(gen, 1700000000000)
        self.assertEqual(rows, [[1, 2, 0, 6.9, 5, '', 'red', 1, 'us3', 0], [10.123, -20.5, 33.3, 4.3, 2, 'A', '', 0, 'us1', 1]])

    def test_kp_both_shapes(self):
        old = [['time_tag', 'Kp', 'x'], ['t1', '2.33', ''], ['t2', '3.00', '']]
        new = [{'time_tag': 't1', 'Kp': 2.33}, {'time_tag': 't2', 'Kp': 3}]
        self.assertEqual(es.conv_kp(old), [['t1', 2.33], ['t2', 3.0]])
        self.assertEqual(es.conv_kp(new), [['t1', 2.33], ['t2', 3.0]])

    def test_wind_both_shapes(self):
        self.assertEqual(es.conv_wind([{'proton_speed': '298.5', 'time_tag': 't'}]), {'proton_speed': 299, 'time_tag': 't'})
        self.assertEqual(es.conv_wind({'WindSpeed': '412', 'TimeStamp': 't'}), {'proton_speed': 412, 'time_tag': 't'})

    def test_events_skip_quakes_and_areas(self):
        g = {'features': [
            {'properties': {'eventtype': 'TC', 'name': 'Storm', 'alertlevel': 'Orange', 'fromdate': 'a', 'todate': 'b'}, 'geometry': {'type': 'Point', 'coordinates': [1.23456, 2]}},
            {'properties': {'eventtype': 'EQ', 'name': 'quake'}, 'geometry': {'type': 'Point', 'coordinates': [0, 0]}},
            {'properties': {'eventtype': 'FL', 'name': 'area'}, 'geometry': {'type': 'Polygon', 'coordinates': []}}]}
        self.assertEqual(es.conv_events(g), [['TC', 'Storm', 'Orange', 1.235, 2, 'a', 'b']])

    def test_aurora_grid(self):
        a = es.conv_aurora({'Observation Time': 'o', 'Forecast Time': 'f', 'coordinates': [[0, -90, 5], [359, 90, 7], [360, 0, 9]]})
        self.assertEqual(len(a['grid']), 360 * 181)
        self.assertEqual((a['grid'][0], a['grid'][180 * 360 + 359], sum(a['grid'])), (5, 7, 12))

    def test_shipped_snapshot_is_valid(self):
        with open(os.path.join(ROOT, 'web', 'data', 'live.json'), encoding='utf-8') as f: live = json.load(f)
        for key in ('fetched', 'quakes', 'aurora', 'kp', 'wind', 'events'): self.assertIn(key, live)
        self.assertEqual(len(live['aurora']['grid']), 360 * 181)


class Serving(unittest.TestCase):
    """Starts the real server with --offline (it fetches nothing) and asks it for the page's files."""
    @classmethod
    def setUpClass(cls):
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); cls.port = s.getsockname()[1]
        cls.cache = os.path.join(ROOT, 'tests', '.cache-test')
        cls.proc = subprocess.Popen([sys.executable, os.path.join(ROOT, 'server', 'earth_server.py'), '--offline', '--port', str(cls.port), '--cache', cls.cache],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: urllib.request.urlopen(cls.url('/api/status'), timeout=1).close(); break
            except OSError: time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate(); cls.proc.wait(timeout=10)

    @classmethod
    def url(cls, path): return 'http://127.0.0.1:%d%s' % (cls.port, path)

    def get(self, path, method='GET'):
        with urllib.request.urlopen(urllib.request.Request(self.url(path), method=method), timeout=10) as r:
            return r.status, r.headers.get('Content-Type', ''), r.read()

    def test_content_types(self):
        # a browser refuses to run a module script that is not served as JavaScript (Windows can report .js as text/plain)
        for path, want in (('/', 'text/html'), ('/app.js', 'text/javascript'), ('/sat-worker.js', 'text/javascript'),
                           ('/lib/three.module.min.js', 'text/javascript'), ('/data/live.json', 'application/json'),
                           ('/tex/wind.png', 'image/png'), ('/tex/earth_day_4096.jpg', 'image/jpeg'), ('/data/active.txt', 'text/plain')):
            status, ctype, body = self.get(path)
            self.assertEqual(status, 200, path); self.assertTrue(ctype.startswith(want), '%s served as %s' % (path, ctype)); self.assertTrue(body, path)

    def test_status(self):
        status, ctype, body = self.get('/api/status')
        self.assertEqual(set(json.loads(body)['feeds']), set(es.FEEDS))

    def test_version_stub(self):
        status, ctype, body = self.get('/version.json')   # a local copy has no stamp: an empty object, not a 404
        self.assertEqual((status, json.loads(body)), (200, {}))

    def test_head_has_no_body(self):
        for path in ('/app.js', '/api/status', '/data/live.json'):
            status, _, body = self.get(path, 'HEAD')
            self.assertEqual((status, body), (200, b''), path)


if __name__ == '__main__':
    unittest.main()
