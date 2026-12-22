"""Checks for the local data server. Standard library only:  python -m unittest discover -s tests -v"""
import importlib.util, json, os, socket, subprocess, sys, time, unittest, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('earth_server', os.path.join(ROOT, 'server', 'earth_server.py'))
es = importlib.util.module_from_spec(spec); spec.loader.exec_module(es)


class Checks(unittest.TestCase):
    """The server no longer converts feeds (the page does, see tests/test_feeds.mjs). It only refuses replies that are not the feed."""
    def test_shape_checks(self):
        self.assertTrue(es.SHAPE['quakes']({'features': []}))
        self.assertTrue(es.SHAPE['kp']([['time_tag', 'Kp']]))
        self.assertFalse(es.SHAPE['kp']([]))
        with self.assertRaises(Exception): es.SHAPE['quakes']({'error': 'rate limited'})
        with self.assertRaises(Exception): es.SHAPE['aurora']({'coordinates': []})
        self.assertTrue(es.SHAPE['wind']([{'proton_speed': 412, 'time_tag': 't'}]))
        self.assertTrue(es.SHAPE['wind']({'WindSpeed': '398', 'TimeStamp': 't'}))
        for bad in ({'error': 'temporarily unavailable'}, [], [{'proton_speed': 'n/a'}], {'WindSpeed': None}):
            with self.assertRaises(Exception): es.SHAPE['wind'](bad)

    def test_tle_check(self):
        with open(os.path.join(ROOT, 'web', 'data', 'active.txt'), encoding='utf-8') as f: self.assertGreater(es.check_tle(f.read()), 1000)
        head = 'OBJECT_NAME,OBJECT_ID,EPOCH,' + ','.join('x' * 14); row = 'A,2026-001A,' + ','.join('1' * 15)
        self.assertEqual(es.check_tle('\r\n'.join([head] + [row] * 1200)), 1200)
        with self.assertRaises(ValueError): es.check_tle(head + '\n' + row)
        with self.assertRaises(ValueError): es.check_tle('<html>rate limited</html>')

    def test_shipped_snapshot_is_valid(self):
        with open(os.path.join(ROOT, 'web', 'data', 'live.json'), encoding='utf-8') as f: live = json.load(f)
        for key in ('fetched', 'quakes', 'aurora', 'kp', 'wind', 'events'): self.assertIn(key, live)
        self.assertEqual(len(live['aurora']['grid']), 360 * 181)


class Refresh(unittest.TestCase):
    def test_feeds_are_fetched_side_by_side(self):
        import tempfile, threading
        with tempfile.TemporaryDirectory() as d:
            store = es.Store(os.path.join(ROOT, 'web'), d)
            seen = []; lock = threading.Lock()
            def slow(n):
                time.sleep(0.5)
                with lock: seen.append(n)
            t0 = time.time(); es.refresher(store, once=True, fetch=slow); took = time.time() - t0
            self.assertEqual(sorted(seen), sorted(es.FEEDS))          # every feed once
            self.assertLess(took, 0.5 * len(es.FEEDS) * 0.6, 'feeds were fetched one after another (%.1f s)' % took)

    def test_once_asks_every_source_even_with_fresh_copies(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, 'kp.json'), 'wb') as f: f.write(b'[["time_tag","Kp"],["2026-01-01 00:00:00","2.33"]]')   # fresh and valid
            store = es.Store(os.path.join(ROOT, 'web'), d)
            self.assertTrue(store.status['kp']['ok'])
            seen = []; es.refresher(store, once=True, fetch=seen.append)
            self.assertEqual(sorted(seen), sorted(es.FEEDS))

    def test_timeout_is_short(self):
        self.assertLessEqual(es.TIMEOUT, 30)


class Serving(unittest.TestCase):
    """Starts the real server with --offline (it fetches nothing) and asks it for the page's files."""
    @classmethod
    def setUpClass(cls):
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); cls.port = s.getsockname()[1]
        cls.cache = os.path.join(ROOT, 'tests', '.cache-test')
        os.makedirs(cls.cache, exist_ok=True)
        for name in os.listdir(cls.cache): os.remove(os.path.join(cls.cache, name))
        cls.kp = b'[["time_tag","Kp"],["2026-01-01 00:00:00","2.33"]]'      # a copy "left by an earlier run", byte for byte
        with open(os.path.join(cls.cache, 'kp.json'), 'wb') as f: f.write(cls.kp)
        with open(os.path.join(cls.cache, 'quakes.json'), 'wb') as f: f.write(b'<html>not the feed</html>')
        cls.gdacs = json.dumps({'features': [{'properties': {'name': 'Flood %d' % i, 'eventtype': 'FL'}} for i in range(200)]}).encode()
        with open(os.path.join(cls.cache, 'gdacs.json'), 'wb') as f: f.write(cls.gdacs)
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
                           ('/lib/three.module.min.js', 'text/javascript'), ('/feeds.js', 'text/javascript'), ('/data/live.json', 'application/json'),
                           ('/tex/wind.png', 'image/png'), ('/tex/earth_day_4096.jpg', 'image/jpeg'), ('/data/active.txt', 'text/plain')):
            status, ctype, body = self.get(path)
            self.assertEqual(status, 200, path); self.assertTrue(ctype.startswith(want), '%s served as %s' % (path, ctype)); self.assertTrue(body, path)

    def test_status(self):
        status, ctype, body = self.get('/api/status')
        self.assertEqual(set(json.loads(body)['feeds']), set(es.FEEDS))

    def test_version_marks_the_server(self):
        status, ctype, body = self.get('/version.json')   # how the page knows a data server is here; no stamp on a local copy
        self.assertEqual((status, json.loads(body)), (200, {'server': 1}))

    def test_feed_is_served_exactly_as_it_arrived(self):
        with urllib.request.urlopen(self.url('/feeds/kp'), timeout=10) as r:
            self.assertEqual(r.read(), self.kp); self.assertTrue(r.headers.get('X-Feed-Fetched'))
        feeds = json.loads(self.get('/api/status')[2])['feeds']
        self.assertTrue(feeds['kp']['ok']); self.assertTrue(feeds['kp']['at'])

    def test_feed_is_compressed_only_when_asked(self):
        import gzip
        with urllib.request.urlopen(self.url('/feeds/gdacs'), timeout=10) as r:
            self.assertIsNone(r.headers.get('Content-Encoding')); self.assertEqual(r.read(), self.gdacs)
        for _ in range(2):   # the second time comes from the compressed copy the server kept
            req = urllib.request.Request(self.url('/feeds/gdacs'), headers={'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=10) as r:
                self.assertEqual(r.headers.get('Content-Encoding'), 'gzip'); body = r.read()
                self.assertEqual(int(r.headers['Content-Length']), len(body)); self.assertLess(len(body), len(self.gdacs) // 3)
                self.assertEqual(gzip.decompress(body), self.gdacs)
        # the file changes under the same fetch time (as it can for a moment during a fetch): the new bytes must be served, not a kept copy
        newer = self.gdacs.replace(b'Flood 0"', b'Flood zero"')
        with open(os.path.join(self.cache, 'gdacs.json'), 'wb') as f: f.write(newer)
        try:
            req = urllib.request.Request(self.url('/feeds/gdacs'), headers={'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=10) as r: self.assertEqual(gzip.decompress(r.read()), newer)
        finally:
            with open(os.path.join(self.cache, 'gdacs.json'), 'wb') as f: f.write(self.gdacs)
        req = urllib.request.Request(self.url('/feeds/kp'), headers={'Accept-Encoding': 'gzip'})   # too small to be worth it
        with urllib.request.urlopen(req, timeout=10) as r: self.assertIsNone(r.headers.get('Content-Encoding'))

    def test_feed_without_a_good_copy_is_404(self):
        for name in ('aurora', 'quakes', 'nonsense'):      # never fetched; cached copy was not the feed; no such feed
            with self.assertRaises(urllib.error.HTTPError) as e: urllib.request.urlopen(self.url('/feeds/' + name), timeout=10)
            self.assertEqual(e.exception.code, 404, name)

    def test_head_has_no_body(self):
        for path in ('/app.js', '/api/status', '/data/live.json', '/feeds/kp'):
            status, _, body = self.get(path, 'HEAD')
            self.assertEqual((status, body), (200, b''), path)


if __name__ == '__main__':
    unittest.main()
