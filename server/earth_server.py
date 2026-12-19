#!/usr/bin/env python3
"""Earth, live: local data server.

Serves the app in ../web and keeps its data files fresh by fetching the public feeds on a timer.
Standard library only, so it runs on any Python 3.8+ with nothing to install.

    python3 server/earth_server.py            # then open http://localhost:8000

Fresh copies are kept in server/cache/ and served in place of the snapshot files that ship in web/data.
If a feed fails, the last good copy stays in use and /api/status says what went wrong.
"""
import argparse, json, os, sys, threading, time, traceback, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'earth-live-local-server/1.0 (+https://github.com/scyto/earth-live)'

# name: (url, seconds between fetches, is JSON)
FEEDS = {
    'quakes': ('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', 60, True),
    'aurora': ('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', 300, True),
    'kp':     ('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', 600, True),
    'wind':   ('https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json', 120, True),
    'gdacs':  ('https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP', 900, True),
    # CelesTrak asks clients not to fetch the same group more than once every two hours
    'tle':    ('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle', 4 * 3600, False),
}


def iso(t=None):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t))


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


# ---------------------------------------------------------------- turning raw feeds into the page's live.json
def conv_quakes(q):
    out = []
    for f in q['features']:
        p = f['properties']; lon, lat, dep = f['geometry']['coordinates']
        if p['mag'] is None: continue
        out.append([round(lon, 3), round(lat, 3), round(dep or 0, 1), round(p['mag'], 1), p['time'], p['place'] or '', p.get('alert') or '', p.get('tsunami') or 0])
    out.sort(key=lambda x: -x[4])
    return out, q.get('metadata', {}).get('generated')


def conv_aurora(a):
    grid = [0] * (360 * 181)
    for lon, lat, v in a['coordinates']:
        if 0 <= lon < 360 and -90 <= lat <= 90: grid[(lat + 90) * 360 + lon] = v
    return {'obs': a['Observation Time'], 'fc': a['Forecast Time'], 'grid': grid}


def conv_kp(kp):
    if kp and isinstance(kp[0], list):                     # older shape: a header row, then rows of strings
        head = kp[0]; ti, ki = head.index('time_tag'), head.index('Kp')
        rows = [[r[ti], float(r[ki])] for r in kp[1:]]
    else:
        rows = [[k['time_tag'], float(k['Kp'])] for k in kp]
    return rows[-16:]


def conv_wind(w):
    w = w[0] if isinstance(w, list) else w
    speed = w.get('proton_speed', w.get('WindSpeed'))
    return {'proton_speed': int(round(float(speed))), 'time_tag': w.get('time_tag', w.get('TimeStamp', ''))}


def conv_events(g):
    ev = []
    for f in g['features']:
        p = f['properties']; geo = f['geometry']
        if geo['type'] != 'Point' or p['eventtype'] == 'EQ': continue
        lon, lat = geo['coordinates'][:2]
        ev.append([p['eventtype'], p.get('name', ''), p.get('alertlevel', ''), round(lon, 3), round(lat, 3), p.get('fromdate', ''), p.get('todate', '')])
    return ev


def check_tle(text):
    lines = text.splitlines()
    n = sum(1 for i in range(1, len(lines) - 1) if lines[i][:2] == '1 ' and lines[i + 1][:2] == '2 ')
    if n < 1000: raise ValueError('only %d satellites in the reply' % n)
    return n


class Store:
    """Raw feeds on disk, the merged live.json, and what happened on each fetch."""

    def __init__(self, web, cache):
        self.web, self.cache = web, cache
        os.makedirs(cache, exist_ok=True)
        self.lock = threading.Lock()
        self.status = {n: {'ok': None, 'at': None, 'error': None, 'every_s': FEEDS[n][1]} for n in FEEDS}
        with open(os.path.join(web, 'data', 'live.json')) as f: self.base = json.load(f)   # the snapshot that ships with the app
        self.parts = {}
        for n in FEEDS:                                    # pick up what an earlier run left in the cache
            p = self.raw_path(n)
            if os.path.exists(p):
                try:
                    self.absorb(n, open(p, 'rb').read(), os.path.getmtime(p))
                except Exception as e:
                    log('cache', n, 'unusable:', e)
        self.write_live()

    def raw_path(self, n):
        return os.path.join(self.cache, 'active.txt' if n == 'tle' else n + '.json')

    def absorb(self, n, body, at):
        """Validate a feed body and keep its converted form. Raises if the body is not what the page needs."""
        if n == 'tle':
            count = check_tle(body.decode('utf-8', 'replace'))
            part = {'count': count}
        else:
            d = json.loads(body)
            if n == 'quakes':
                qs, gen = conv_quakes(d); part = {'quakes': qs, 'quakesFetched': gen}
            elif n == 'aurora': part = {'aurora': conv_aurora(d)}
            elif n == 'kp': part = {'kp': conv_kp(d)}
            elif n == 'wind': part = {'wind': conv_wind(d)}
            elif n == 'gdacs': part = {'events': conv_events(d)}
        with self.lock:
            self.parts[n] = part
            self.status[n].update(ok=True, at=iso(at), error=None)

    def write_live(self):
        with self.lock:
            out = dict(self.base)
            # when the cloud photo and wind field were taken: the page moves clouds by the time since then
            out.setdefault('clouds_time', self.base.get('fetched'))
            for n, part in self.parts.items():
                if n != 'tle': out.update(part)
            times = [s['at'] for s in self.status.values() if s['at']]
            if times: out['fetched'] = max(times)
            out['server'] = {'feeds': {n: {'at': s['at'], 'ok': s['ok']} for n, s in self.status.items()}}
            tmp = os.path.join(self.cache, 'live.json.tmp')
            with open(tmp, 'w') as f: json.dump(out, f, separators=(',', ':'))
            os.replace(tmp, os.path.join(self.cache, 'live.json'))

    def fetch(self, n):
        url = FEEDS[n][0]
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=60) as r: body = r.read()
            self.absorb(n, body, time.time())
            tmp = self.raw_path(n) + '.tmp'
            with open(tmp, 'wb') as f: f.write(body)
            os.replace(tmp, self.raw_path(n))
            self.write_live()
            log('ok  ', n, len(body), 'bytes')
        except Exception as e:
            with self.lock: self.status[n].update(ok=False, error='%s: %s' % (type(e).__name__, e), tried=iso())
            log('FAIL', n, type(e).__name__, e)


def refresher(store, once=False):
    due = {}
    for n in FEEDS:                                        # a cached copy that is still fresh is not fetched again on start
        p = store.raw_path(n)
        age = time.time() - os.path.getmtime(p) if os.path.exists(p) and store.status[n]['ok'] else 1e12
        due[n] = time.time() + max(0, FEEDS[n][1] - age)
    while True:
        now = time.time()
        for n in FEEDS:
            if now >= due[n]:
                store.fetch(n)
                ok = store.status[n]['ok']
                due[n] = time.time() + (FEEDS[n][1] if ok else min(FEEDS[n][1], 300))   # retry a failed feed sooner
        if once: return
        time.sleep(5)


def make_handler(store):
    LIVE = {'/data/live.json': 'live.json', '/data/active.txt': 'active.txt'}

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=store.web, **k)

        def log_message(self, fmt, *args):
            pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

        def send_bytes(self, body, ctype):
            self.send_response(200)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            if self.command != 'HEAD': self.wfile.write(body)

        def do_GET(self):
            path = self.path.split('?', 1)[0]
            if path == '/api/status':
                with store.lock: body = json.dumps({'now': iso(), 'feeds': store.status}, indent=1).encode()
                return self.send_bytes(body, 'application/json')
            if path in LIVE:
                p = os.path.join(store.cache, LIVE[path])
                if os.path.exists(p):
                    with open(p, 'rb') as f: body = f.read()
                    return self.send_bytes(body, 'application/json' if p.endswith('.json') else 'text/plain; charset=utf-8')
            return super().do_GET()

        do_HEAD = do_GET

    return Handler


def main():
    ap = argparse.ArgumentParser(description='Serve Earth, live and keep its data fresh.')
    ap.add_argument('--port', type=int, default=8000)
    ap.add_argument('--bind', default='127.0.0.1', help='address to listen on (default: this computer only)')
    ap.add_argument('--web', default=os.path.join(HERE, '..', 'web'))
    ap.add_argument('--cache', default=os.path.join(HERE, 'cache'))
    ap.add_argument('--once', action='store_true', help='fetch every feed once, print the result and exit')
    ap.add_argument('--offline', action='store_true', help='serve only; fetch nothing')
    a = ap.parse_args()
    store = Store(os.path.abspath(a.web), os.path.abspath(a.cache))
    if a.once:
        for n in FEEDS: store.fetch(n)
        print(json.dumps(store.status, indent=1))
        return 0 if all(s['ok'] for s in store.status.values()) else 1
    if not a.offline:
        threading.Thread(target=refresher, args=(store,), daemon=True).start()
    srv = ThreadingHTTPServer((a.bind, a.port), make_handler(store))
    log('Earth, live at http://%s:%d  (feed status: /api/status)' % ('localhost' if a.bind in ('127.0.0.1', '0.0.0.0') else a.bind, a.port))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == '__main__':
    sys.exit(main())
