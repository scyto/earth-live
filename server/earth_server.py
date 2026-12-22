#!/usr/bin/env python3
"""Earth, live: local data server.

Serves the app in ../web and keeps its data files fresh by fetching the public feeds on a timer.
Standard library only, so it runs on any Python 3.8+ with nothing to install.

    python3 server/earth_server.py            # then open http://localhost:8000

The last good copy of each feed is kept in server/cache/ exactly as it arrived and served at /feeds/<name>;
the page converts it (one converter, in the page). If a feed fails, the last good copy stays in use and
/api/status says what went wrong.
"""
import argparse, gzip, json, os, zlib, socket, ssl, sys, threading, time, traceback, urllib.error, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'local-data-server/1.0'   # generic on purpose: names no person or project

def launches_url():
    """Launch Library 2, the last two days and the coming week, as in web/feeds.js. 15 requests an hour are allowed without a key."""
    now = time.time() // 3600 * 3600
    d = lambda days: time.strftime('%Y-%m-%dT%H:00:00Z', time.gmtime(now + days * 86400))
    return 'https://ll.thespacedevs.com/2.3.0/launches/?net__gte=%s&net__lte=%s&ordering=net&mode=detailed&limit=40' % (d(-2), d(7))


# name: (url, or a function giving it, seconds between fetches, is JSON)
FEEDS = {
    'quakes': ('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', 60, True),
    'aurora': ('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', 300, True),
    'kp':     ('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', 600, True),
    'wind':   ('https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json', 120, True),
    'gdacs':  ('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP', 900, True),
    'launches': (launches_url, 3600, True),
    # CSV, because the old three-line format has nothing catalogued since July 2026.
    # CelesTrak asks clients not to fetch the same group more than once every two hours
    'tle':    ('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv', 4 * 3600, False),
}


def iso(t=None):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t))


DEBUG = False
TIMEOUT = 20   # seconds a source may take to connect, and between pieces of its reply


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


# ---------------------------------------------------------------- checking a reply is the feed it should be
# The server does not convert feeds. It fetches, keeps the last good copy of each one exactly as it arrived, and reports
# what happened. The page has the one converter (web/feeds.js), so server and page can never disagree on a number.
# These checks only make sure a reply is the feed it should be before it replaces the last good copy.
SHAPE = {
    'quakes': lambda d: isinstance(d['features'], list),
    'aurora': lambda d: isinstance(d['coordinates'], list) and d['Forecast Time'],
    'kp':     lambda d: isinstance(d, list) and len(d) > 0,
    'wind':   lambda d: wind_speed(d) is not None,
    'gdacs':  lambda d: isinstance(d['features'], list),
    'launches': lambda d: isinstance(d['results'], list),
}


def wind_speed(d):
    """The speed in a solar wind reply, read the way the page reads it. Raises when the reply holds no speed."""
    w = d[0] if isinstance(d, list) else d
    v = w.get('proton_speed')
    if v is None: v = w['WindSpeed']
    v = float(v)
    if v != v or v in (float('inf'), float('-inf')): raise ValueError('no wind speed')
    return v


def check_tle(text):
    lines = text.splitlines()   # CSV, or the older three-line format from an earlier run's copy
    csv = bool(lines) and lines[0].replace('"', '').startswith('OBJECT_NAME,')
    n = sum(1 for l in lines[1:] if l.count(',') >= 16) if csv else sum(1 for i in range(1, len(lines) - 1) if lines[i][:2] == '1 ' and lines[i + 1][:2] == '2 ')
    if n < 1000: raise ValueError('only %d satellites in the reply' % n)
    return n


class Store:
    """The last good copy of every feed on disk, exactly as it arrived, and what happened on each fetch."""

    def __init__(self, web, cache):
        self.web, self.cache = web, cache
        os.makedirs(cache, exist_ok=True)
        self.lock = threading.Lock()
        self.status = {n: {'ok': None, 'at': None, 'error': None, 'every_s': FEEDS[n][1]} for n in FEEDS}
        for n in FEEDS:                                    # pick up what an earlier run left in the cache
            p = self.raw_path(n)
            if os.path.exists(p):
                try:
                    with open(p, 'rb') as f: self.absorb(n, f.read(), os.path.getmtime(p))
                except Exception as e:
                    log('cache', n, 'unusable:', e)

    def raw_path(self, n):
        return os.path.join(self.cache, 'active.txt' if n == 'tle' else n + '.json')

    def absorb(self, n, body, at):
        """Check that a body is the feed it should be, and note when it arrived. Raises if it is not."""
        if n == 'tle':
            check_tle(body.decode('utf-8', 'replace'))
        elif not SHAPE[n](json.loads(body)):
            raise ValueError('reply does not look like the %s feed' % n)
        with self.lock:
            self.status[n].update(ok=True, at=iso(at), error=None)

    def fetch(self, n):
        url = FEEDS[n][0]; url = url() if callable(url) else url
        t0 = time.time(); code = None; stage = 'connect'; body = b''
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                code = r.status; stage = 'read'; body = r.read()
            stage = 'parse'
            self.absorb(n, body, time.time())
            tmp = self.raw_path(n) + '.tmp'
            with open(tmp, 'wb') as f: f.write(body)
            os.replace(tmp, self.raw_path(n))
            with self.lock: self.status[n].update(http=code, fails=0, kind=None, tried=None, ms=int((time.time() - t0) * 1000), url=url)
            log('ok  ', n, 'HTTP', code, len(body), 'bytes', '%d ms' % ((time.time() - t0) * 1000))
        except Exception as e:
            kind, code, detail = explain(e, stage, code, body)
            with self.lock:
                st = self.status[n]
                st.update(ok=False, kind=kind, http=code, error=detail, tried=iso(), url=url,
                          fails=st.get('fails', 0) + 1, ms=int((time.time() - t0) * 1000))
                fails, last = st['fails'], st['at']
            log('FAIL', n, '[%s]' % kind, 'HTTP %s' % code if code else 'no HTTP response', '-', detail)
            log('    ', n, 'url:', url)
            log('    ', n, 'failed %d time(s) in a row; %s' % (fails, 'still showing data from ' + last if last else 'no earlier copy, showing the shipped snapshot'))
            if DEBUG: traceback.print_exc()


def explain(e, stage, code, body):
    """Turn an exception into (kind, http code, detail) that says what went wrong and where."""
    if isinstance(e, urllib.error.HTTPError):
        try: snippet = e.read(300).decode('utf-8', 'replace').strip().replace('\n', ' ')
        except Exception: snippet = ''
        return 'http', e.code, 'HTTP %d %s%s' % (e.code, e.reason, (' | server said: ' + snippet[:200]) if snippet else '')
    if isinstance(e, urllib.error.URLError):
        r = e.reason
        if isinstance(r, socket.gaierror): return 'dns', None, 'name lookup failed (errno %s): %s' % (r.errno, r.strerror or r)
        if isinstance(r, ssl.SSLError): return 'tls', None, 'TLS error: %s' % r
        if isinstance(r, (socket.timeout, TimeoutError)): return 'timeout', None, 'timed out connecting'
        if isinstance(r, OSError): return 'network', None, 'connection failed (errno %s): %s' % (r.errno, r.strerror or r)
        return 'network', None, str(r)
    if isinstance(e, (socket.timeout, TimeoutError)): return 'timeout', code, 'timed out during %s' % stage
    if isinstance(e, ssl.SSLError): return 'tls', code, 'TLS error: %s' % e
    if isinstance(e, OSError) and stage != 'parse': return 'network', code, '%s during %s (errno %s): %s' % (type(e).__name__, stage, e.errno, e)
    head = body[:120].decode('utf-8', 'replace').replace('\n', ' ')
    return 'content', code, 'unexpected content (%s: %s); %d bytes, starts: %r' % (type(e).__name__, e, len(body), head)


def refresher(store, once=False, fetch=None):
    """Fetch every feed when it is due. Each feed is fetched on its own thread, so one slow source does not hold up the rest."""
    fetch = fetch or store.fetch
    due = {}; busy = set(); lock = threading.Lock()
    for n in FEEDS:                                        # a cached copy that is still fresh is not fetched again on start
        p = store.raw_path(n)
        age = time.time() - os.path.getmtime(p) if os.path.exists(p) and store.status[n]['ok'] else 1e12
        due[n] = 0 if once else time.time() + max(0, FEEDS[n][1] - age)   # --once always asks every source

    def work(n):
        try:
            fetch(n)
            ok = store.status[n]['ok']
            due[n] = time.time() + (FEEDS[n][1] if ok else min(FEEDS[n][1], 300))   # retry a failed feed sooner
        finally:
            with lock: busy.discard(n)

    while True:
        now = time.time(); started = []
        for n in FEEDS:
            with lock:
                if now < due[n] or n in busy: continue     # never two fetches of the same feed at once
                busy.add(n)
            t = threading.Thread(target=work, args=(n,), daemon=True); t.start(); started.append(t)
        if once:
            for t in started: t.join()
            return
        time.sleep(5)


def make_handler(store):
    RAW = {'/feeds/' + n: n for n in FEEDS}; RAW['/data/active.txt'] = 'tle'   # the page's own path for orbits gets the fresh copy too

    zcache = {}                                   # feed name -> (fingerprint of the bytes, compressed copy), so a copy is compressed once

    def zipped(n, body):                          # keyed by the bytes actually read, never by a time that can change before the file does
        mark = (len(body), zlib.crc32(body)); hit = zcache.get(n)
        if not hit or hit[0] != mark: hit = zcache[n] = (mark, gzip.compress(body, 5))
        return hit[1]

    class Handler(SimpleHTTPRequestHandler):
        # Fixed types for the page's own files. Left to the system, Windows can serve .js as text/plain
        # (it reads the registry), and browsers then refuse to run the page's scripts.
        extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                          '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
                          '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8',
                          '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
                          '.wasm': 'application/wasm'}

        def __init__(self, *a, **k):
            super().__init__(*a, directory=store.web, **k)

        def log_message(self, fmt, *args):
            pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

        def send_bytes(self, body, ctype, extra=None, zkey=None):
            self.send_response(200)
            self.send_header('Content-Type', ctype)
            for k, v in (extra or {}).items(): self.send_header(k, v)
            if len(body) > 1024 and 'gzip' in self.headers.get('Accept-Encoding', ''):   # feeds are text and shrink to a fraction
                body = zipped(zkey, body) if zkey else gzip.compress(body, 5)
                self.send_header('Content-Encoding', 'gzip'); self.send_header('Vary', 'Accept-Encoding')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            if self.command != 'HEAD': self.wfile.write(body)

        def do_GET(self):
            path = self.path.split('?', 1)[0]
            if path == '/api/status':
                with store.lock: body = json.dumps({'now': iso(), 'feeds': store.status}, indent=1).encode()
                return self.send_bytes(body, 'application/json')
            if path == '/version.json':   # tells the page a data server is here; only the published site carries a version stamp
                v = {}
                try:
                    with open(os.path.join(store.web, 'version.json'), encoding='utf-8') as f: v = json.load(f)
                except (OSError, ValueError): pass
                v['server'] = 1
                return self.send_bytes(json.dumps(v).encode(), 'application/json')
            if path in RAW:                                   # a feed exactly as it arrived; the page converts it
                n = RAW[path]; p = store.raw_path(n)
                with store.lock: st = dict(store.status[n])
                if st['at'] and os.path.exists(p):
                    with open(p, 'rb') as f: body = f.read()
                    return self.send_bytes(body, 'application/json' if FEEDS[n][2] else 'text/plain; charset=utf-8', {'X-Feed-Fetched': st['at']}, zkey=n)
                if path.startswith('/feeds/'): return self.send_error(404, 'no copy of this feed yet')
            return super().do_HEAD() if self.command == 'HEAD' else super().do_GET()   # HEAD gets headers only

        do_HEAD = do_GET

    return Handler


def main():
    ap = argparse.ArgumentParser(description='Serve Earth, live and keep its data fresh.')
    ap.add_argument('--port', type=int, default=8000)
    ap.add_argument('--bind', default='127.0.0.1', help='address to listen on (default: this computer only)')
    ap.add_argument('--web', default=os.path.join(HERE, '..', 'web'))
    ap.add_argument('--cache', default=os.path.join(HERE, 'cache'))
    ap.add_argument('--once', action='store_true', help='fetch every feed once, print the result and exit')
    ap.add_argument('--debug', action='store_true', help='also print a full traceback for every failed fetch')
    ap.add_argument('--offline', action='store_true', help='serve only; fetch nothing')
    a = ap.parse_args()
    global DEBUG; DEBUG = a.debug
    for st in (sys.stdout, sys.stderr):   # a console that cannot show a character (older Windows terminals) must not stop the server
        try: st.reconfigure(errors='replace')
        except Exception: pass
    if not os.path.isfile(os.path.join(a.web, 'index.html')):
        sys.exit(f'Cannot find the page: {os.path.abspath(a.web)} has no index.html. Run this from a full copy of the repository, or pass --web <folder>.')
    store = Store(os.path.abspath(a.web), os.path.abspath(a.cache))
    if a.once:
        refresher(store, once=True, fetch=store.fetch)
        print(json.dumps(store.status, indent=1))
        return 0 if all(s['ok'] for s in store.status.values()) else 1
    if not a.offline:
        threading.Thread(target=refresher, args=(store,), daemon=True).start()
    try:
        srv = ThreadingHTTPServer((a.bind, a.port), make_handler(store))
    except OSError as e:
        sys.exit(f'Cannot listen on {a.bind}:{a.port} ({e}). Something else may be using that port; try --port 8080.')
    log('Earth, live at http://%s:%d  (feed status: /api/status)' % ('localhost' if a.bind in ('127.0.0.1', '0.0.0.0') else a.bind, a.port))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == '__main__':
    sys.exit(main())
