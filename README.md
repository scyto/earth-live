# Earth, live

A live, interactive 3D Earth in the browser, built with Three.js.

https://scyto.github.io/earth-live/

- Sun and Moon positions computed from the clock, so the day/night line is accurate
- About 15,000 active satellites propagated live in the browser (SGP4) from CelesTrak orbital elements, with the ISS orbit drawn in
- Both space stations, the ISS and China's Tiangong, each with its orbit, a card and the ships at it; ships flying free are labelled, with their distance to the station they share an orbit with. Orbits are read in CelesTrak's CSV format, because the old three-line format has nothing catalogued since July 2026
- 3D models of both stations and of Dragon, Soyuz, Progress, Cygnus, Shenzhou and Tianzhou, which appear as you zoom in. "See it up close" on a station's card flies along beside it. They are drawn enlarged, a few thousand times, and labelled as not to scale; position, height and direction are real. Which port a ship is at is not in the orbit data, so ships are shown at the ports they usually use
- Double tap or double click to zoom into what is there: a station's close-up, an earthquake, event or launch pad, a ship or a satellite standing clear of others (the camera then follows it), or else the ground, nearer each time.
- Rocket launches of the last two days and the coming week: a mark on each pad, a card with times and results, and after liftoff the climb and each booster's way back to its landing place. Pads, times, results and landing sites are real (Launch Library 2); nobody publishes the flown path, so the path is simulated and labelled so. Its direction is taken from the payload's own orbit once that is catalogued, and before that from the kind of orbit where that fixes it; otherwise only the pad is marked
- Real clouds, one picture an hour for the last day (NOAA GMGSI infrared, five geostationary satellites), so the 24-hour replay shows storms turning and growing as they did. Between two pictures, and from the newest one up to now, the clouds are carried along NOAA GFS winds (simulated, and labelled so on screen). Towards the poles, which those satellites do not see, and wherever the hourly pictures are missing, the clouds are NASA VIIRS (NOAA-20) daily photos carried on the same winds. Close to the ground the clouds get simulated fine structure, because the pictures show nothing smaller than about 8 km; the layer switch for cloud motion turns it off too
- USGS earthquakes with simulated seismic waves
- Aurora curtains driven by the NOAA OVATION forecast and Kp index
- GDACS natural events, Hipparcos stars and constellation lines
- Point at the globe to read it: an earthquake or event icon comes before any satellite passing over it, gets a ring, and the satellites right around it fade; otherwise the nearest satellite, or the place and its local sun time
- Point at the sky to read it: the star under the pointer (name, Bayer or Flamsteed designation, magnitude) and the constellation there. 19,054 stars are drawn, down to magnitude 7.1; 3,469 of them have a name or designation
- A dim Milky Way behind the stars, from NASA's all-sky map of 1.7 billion Gaia stars, placed by true sky coordinates (desktops with a tall screen get a 16384-pixel map, 47 MB, unsoftened, loaded after the globe is showing; other desktops an 8192-pixel one; phones and small graphics cards the 4096-pixel one; `?mwmap=4096`, `8192` or `16384` picks by hand, `?mw=` sets its brightness, 0.22 by default). Stars, the Milky Way and the Sun are placed by direction alone, so the sky is true to the view's 32 degree field at any zoom
- Time controls, a 24-hour replay, a camera tour, and "light up a city"

Anything simulated or estimated is labelled as such on screen. This is not a warning service.


<img width="2233" height="1100" alt="image" src="https://github.com/user-attachments/assets/5e4f26bb-8cdd-4dfe-9e8a-7225b4d53671" />


https://github.com/user-attachments/assets/d89359f1-5b43-4a75-871d-fe8c92a730c3



## Inspiration

This project is inspired by [The World Right Now](https://theworldrightnow.live), a 24/7 livestream of the real planet
([YouTube](https://www.youtube.com/watch?v=A85530vqkdc)). That stream is a video; this is an independent, interactive
take on the same idea. It shares no code, assets or branding with the original.

## Run it

There are two ways to run it. Both show the same live data.

| | Local data server | Static site |
|---|---|---|
| Start | `python3 server/earth_server.py` | serve the `web/` folder from any static host |
| Who fetches the feeds | the Python server, every few minutes; the page converts them | the page itself, in the browser |
| Needs | Python 3, no packages | nothing |
| Best for | a machine that runs it all day (kiosk, Looking Glass), exact error codes | hosting it for other people (GitHub Pages, Azure Static Web Apps) |
| Footer reads | "Live data from the local server, ..." | "Live data fetched by this page, ..." |

To check which one you are on, look at the footer, or open `/api/status`: only the local data server answers it.

### With the local data server

1. Install [Python](https://www.python.org/downloads/) 3.8 or newer if you do not have it. Nothing else needs installing or building.
2. Get the code: `git clone https://github.com/scyto/earth-live` (or download the ZIP from GitHub and unpack it), then `cd earth-live`.
3. Start the server:

   | System | Command |
   |---|---|
   | macOS, Linux | `python3 server/earth_server.py` |
   | Windows | `py server\earth_server.py` (or `python server\earth_server.py`) |

4. Open http://localhost:8000 in Chrome, Edge or Firefox. Leave the terminal window open; Ctrl+C stops the server.

If something goes wrong:

- **A blank or black page when opening `index.html` by double-click.** Browsers do not run the page from a `file://` address. Use the server above, or the hosted copy at <https://scyto.github.io/earth-live/>.
- **"Cannot listen on 127.0.0.1:8000".** Another program is using the port. Add `--port 8080` and open http://localhost:8080.
- **`python3` is not found on Windows**, or it opens the Microsoft Store: use `py` or `python`.
- **Every feed fails with `tls`** on a Mac with Python from python.org: run "Install Certificates.command" from the Python folder in Applications once.
- **Feeds fail with `network` or `dns`** behind a company proxy or firewall: the page still shows the shipped snapshot, and the terminal names each address it could not reach.
- A message that is not listed here did not come from this project (it has no "app" to configure, sign in to or build). Please open an issue with the exact text, your system and browser, and what the terminal printed.

The server needs only Python 3 (no packages). It serves the page and keeps the data current in the background: earthquakes every minute, solar wind every 2 minutes, the aurora oval every 5, the Kp index every 10, storms and other events every 15, and satellite orbits every 4 hours. The page picks up new data by itself within a minute (new orbits on the next reload), and the footer shows the time of the last update and names any feed that could not be reached. If a feed is down, the last good copy is kept. Feeds are fetched side by side, each with a 20 second limit, so one slow source does not delay the others, and feed replies are sent compressed to browsers that ask for it. The server keeps each feed exactly as it arrived and hands it to the page at `/feeds/<name>`; the page is the only place feeds are converted, so the server and the hosted site always show the same numbers. If the server has no copy of a feed, or stops answering, the page asks the source itself. `http://localhost:8000/api/status` lists every feed, and `python3 server/earth_server.py --once` fetches everything once and prints the result.

When a source cannot be reached, the server prints what went wrong, with the HTTP status code where there is one, the kind of failure (`http`, `dns`, `timeout`, `tls`, `network`, or `content` when the reply was not the expected data), the URL, how many times in a row it has failed, and which data is being shown instead. The same details are in `/api/status`, in the browser console, and in the tooltip of the footer line, which names the feed and its code. Add `--debug` for a full Python traceback on every failure.

The cloud picture and wind field are rebuilt for the hosted site every 3 hours (see below). A local copy keeps the ones it was cloned with until you run `python3 tools/build_weather.py web` (needs `pip install numpy pillow eccodes`).

### As a static site (no server)

The server is optional. `web/` is a self-contained static site: serve it from any static host (GitHub Pages, Azure Static Web Apps, or `python3 -m http.server` run inside `web/`) and the page fetches the same feeds itself, on the same timers, straight from the sources, all of which allow requests from a web page. The last good copy of each feed is kept in the browser's own storage, so a reload or a source being down still shows the newest data that browser has seen, and the data snapshot in `web/data` is the fallback before that. Fresh satellite orbits are used from the next reload. Failures are reported in the footer and the browser console, and `window.earthFeeds` in the console shows every feed. A browser does not reveal why a cross-site request failed, so for the exact error code of an unreachable source use the server.

This repository publishes itself that way: every change to `web/` on `main` is deployed to GitHub Pages by `.github/workflows/pages.yml`, at <https://scyto.github.io/earth-live/>. In a fork, switch it on once under Settings, Pages, Source: "GitHub Actions".

If the page is embedded somewhere that blocks outside requests, it shows the shipped snapshot and says so.

## Fresh clouds and winds

Every 3 hours the publish workflow runs `tools/build_weather.py`, which fetches the newest three daily VIIRS (NOAA-20) mosaics from NASA GIBS and the newest GFS run from NOAA NOMADS, rebuilds `tex/clouds_live.jpg`, `tex/wind.png` and `data/weather.json`, and publishes the site with them. Nothing is committed back to the repository. If NASA or NOAA does not answer, that file is published as it was, and the on-screen note still says how old the cloud picture is.

The workflow then runs `tools/build_cloud_frames.py`, which fetches the last 25 or so hourly NOAA GMGSI longwave infrared mosaics (public on AWS), turns temperature into cloud and writes them to `tex/cloudframes/` (about 12 MB; the page fetches only the newest, about 1.5 MB, until a replay starts). Infrared barely sees low cloud, because it is almost as warm as the sea, so low decks look faint. To have the hourly clouds in a local copy: `pip install numpy pillow scipy h5py && python3 tools/build_cloud_frames.py web`. They are not kept in the repository, and without them the page carries the daily photo along the wind through the whole replay.

The same workflow runs `tools/build_snapshot.mjs`, which refreshes the data the page starts from (`data/live.json` and the orbit file `data/active.txt`) using the page's own converter in `web/feeds.js`. The page still fetches newer data itself once it is open; the snapshot is what shows in the first second and when a source cannot be reached. `live.json` is only replaced when every one of its feeds answered, so it never mixes new and old data under one time. To refresh a local copy: `node tools/build_snapshot.mjs`.

## Version and performance

The hosted site shows the commit it was built from at the end of the footer, and a page left open says when a newer version has been published. A plain copy of the files has no stamp.

Add `?perf` to the address for an overlay with frames per second, the longest gap between frames, script time per frame, graphics card time per frame (where the browser reports it), draw calls and texture counts. It works together with the other modes, for example `?holo&perf`.

How far the wind has carried the clouds is worked out once, for a half-degree grid, into a small texture, instead of being traced for every pixel of every frame (and, in a hologram, of every view). The cloud photo itself is read directly, so clouds stay as sharp as the photo at any distance. `?cloudmap=0` switches this off and traces every pixel; `?perf` shows the difference.

## Checks

Every pull request, and every publish of the hosted site, runs `.github/workflows/checks.yml`: the server's unit tests on Linux, Windows and macOS, and a headless Chromium run that loads the page in its three modes and fails on any script or shader error. A change that fails is not published. To run them yourself:

```
python3 -m unittest discover -s tests -v
npm install --no-save playwright && npx playwright install chromium && node tests/smoke.cjs && node tests/interact.cjs
```

## Using it

Each side of the screen shows one information card at a time and moves on every few seconds. Hover to pause, use the small pips to jump, or press **All** to see every card. **Replay 24 h** rewinds a day and plays it back up to the present, and the speed buttons set how fast. Time never runs ahead of now, because earthquakes, weather and events cannot be predicted. **Layers** in the control bar chooses what is drawn on the globe.

**Sharper land and city lights when zoomed in**: the shipped maps are about 10 km per pixel. When you zoom in and stop, the page picks the sharpest of four levels (about 4 km, 2 km, 1 km and 500 m per pixel) that the screen can show at that distance, fetches only the NASA tiles (GIBS) that cover what is on screen (a patch of at most 10 by 6), and blends them over the base map: Blue Marble by day, Black Marble 2016 city lights by night, both near the day/night line. On an ordinary screen nothing extra is fetched at the normal view, where the shipped map is already as sharp as the screen; a high-density screen (Retina, 4K) gets the first level straight away. Nothing is fetched while time runs fast, and it can be turned off under Layers.

**Light up a city** takes any city or town in the world (for example `Kirkland, WA`), or `lat, lon`. Names outside the small built-in list are looked up with OpenStreetMap's Nominatim service, with Open-Meteo's geocoder as a fallback, so the text you type is sent to those services. Results are remembered in the browser.

## Kiosk mode (a screen left running)

Add `?kiosk` to the address for a screen nobody is sitting at:

- the tour starts by itself, and starts again two minutes after anyone last touched the page
- the controls and the pointer fade away after 30 seconds without input and come back when the pointer moves
- the browser is asked to keep the screen awake
- the page reloads itself when a newer version or newer data has been published. The hosted site rebuilds its clouds, winds and data snapshot every 3 hours, so a kiosk on it picks those up without anyone touching it. It reloads only while nobody is using it, and only after the version check itself got an answer, so a dropped connection leaves the running page alone. A plain copy of the files has no version stamp and never reloads.

It combines with the other modes: `?kiosk&display` for a second screen (no tour there; the display keeps its own framing) and `?kiosk&holo` for the hologram. A running hologram is never reloaded, because the browser needs a click to start it again; its earthquakes, aurora and other feeds still refresh in the page, and only the cloud picture and winds wait for the next manual reload.

## Display mode (Looking Glass HLD, or any second screen)

`?display` shows the globe alone, framed for the screen it is on, with a soft shadow beneath it. It is made for a
Looking Glass Hololuminescent Display (HLD), which is a normal extended monitor that blends the picture over its lit
box like a multiply layer: white is invisible and lets the box show through, dark pixels block it. So the background
is white by default. Use `?display&bg=black` on an ordinary screen.

1. Serve `web/` as above. Open http://localhost:8000/?display, drag the window to the display and double-click it to go full screen.
2. Open http://localhost:8000/ on your main screen. That page is the console: turning, zooming, time, layers, the tour and city lights all carry over to the display.

With no console open, the display turns slowly by itself.

Framing from the address bar: `?display&fill=0.72` (globe size), `&y=0.05` (move up or down), `&floor=0.9` (shadow height), `&shadow=0` (no shadow), `&bg=f4f4f4` (background colour).

## Looking Glass light field hologram

`?holo` shows the globe as a real 3D hologram on a Looking Glass light field display. It has been tested on a
Looking Glass Go in desktop mode, driven from a Mac with Edge. Other light field models (Portrait, 16", 27", 32", 65")
use the same library and should work, but have not been tried. It is not for the HLD, which has its own mode above.

You need:

- a Looking Glass light field display connected as a monitor (for the Go: the included USB-C cable into a port that carries video, light solid blue)
- [Looking Glass Bridge](https://look.glass/bridge) running
- Chrome or Edge

Steps:

1. Serve `web/` as above and open http://localhost:8000/, then press **Looking Glass** in the control bar (or open http://localhost:8000/?holo directly).
2. Press **Show on Looking Glass**. A window opens on the display. Click it once to make it full screen.
   To have it open full screen by itself, enable `chrome://flags/#fullscreen-popup-windows` (`edge://flags/...` in Edge) and restart the browser.
3. The main window keeps an ordinary view of the same scene and is the console. Drag and scroll there, or on the display's own window: both drive one shared orbit, so the two pictures always match.

What to expect:

- Depth is horizontal only. Moving your head left and right shows new angles; moving up and down does not. That is how the lens on these displays works.
- A light field display is sharp near its focal plane and softer away from it. The defaults put that plane near the front face of the globe and keep the depth gentle.
- Stars, Sun and Moon are drawn on a flat sky backdrop behind the globe that always faces the viewer, because next to a globe this size they are effectively at infinity. Only the half of the sky behind the globe is shown, so the Sun and Moon are hidden when they are on the viewer's side.
- Satellites are dimmed and high orbits are pulled in towards the globe so they stay inside the display's sharp range. The browser view shows them at true height.
- The glow pass is not used in the hologram or in the browser view while a hologram is running.

### Tuning

The `?holo` page has a **Hologram tuning** panel. Every slider applies straight away, **Reset** restores the defaults, and **Copy link** gives an address that reproduces the current look.

| Slider | Address key | Default | What it does |
| --- | --- | --- | --- |
| Focus plane | `focus` | 0.55 | Where the sharpest slice sits, along the line of sight. 0 is the globe centre, 1 its front face. |
| Depth | `depth` | 0.7 | How strongly the scene is stretched front to back. |
| Frame size | `diam` | 4.4 | Height of the frame at the focal plane in globe radii. Smaller makes the globe bigger. |
| Field of view | `fov` | 14 | Camera field of view in degrees. |
| Exposure | `exp` | 0.85 | Overall brightness. |
| Satellite brightness | `sat` | 0.45 | 0 hides the satellites. |
| Satellite pull-in | `pull` | 4 | Higher keeps high orbits closer to the globe. 0 is true scale. |
| Sky field of view | `sky` | 45 | Degrees of sky across the height of the frame. |
| Star backdrop depth | `stars` | 1.5 | How far behind the globe centre the sky backdrop sits. |

Example: `?holo&depth=0.5&focus=0.8&sky=60`. Other keys: `&auto` starts the hologram on load (the browser may still want a click), `&nomirror` turns off the browser view while the hologram runs, which saves one render per frame.

### Troubleshooting

- **"Looking Glass not found"**: Bridge is not running, or the display is not connected as a monitor.
- **The window opens on the wrong screen**: allow the page's "window management" permission when the browser asks, or drag the window to the display.
- **No window at all**: allow pop-ups for localhost.
- **Front of the globe looks soft**: lower Depth or raise Focus plane.

## Layout

- `web/` the app: `index.html`, `app.js`, shared parts in `core/` (numbers, document helpers, globe directions, Sun and Moon positions, the renderer and scene, file loading, the clock), shared settings in `core/state.js`, one file per layer in `layers/` (globe, surface and zoom tiles, sky, satellites, earthquakes, aurora and events, city lights), the panels and controls in `ui/` (labels, time controls, layer switches, rotating cards, tour, pointer readout, city lookup), the second-screen and hologram modes in `modes/`. `app.js` keeps start-up, data loading and the frame loop, the city list in `data/places.js`, `sat-worker.js`, vendored libraries in `lib/`, textures in `tex/`, data snapshots in `data/`
- `server/` the local data server (`earth_server.py`, standard library only); fetched feeds are kept in `server/cache/`
- `tools/` Python scripts that turn raw feeds into the files in `web/data` and `web/tex`

The data in `web/data` is a snapshot, used as the starting point and as the fallback when a feed cannot be reached.

The libraries in `web/lib` are copies, so the page needs no build step and no package manager: three.js 0.187.0 (`three.module.min.js` and `three.core.min.js` are the npm package's two build files minified with esbuild, with the first one's import pointed at the minified second; the files in `jsm/` are the package's `examples/jsm` files unchanged), satellite.js, and the Looking Glass WebXR library.

## Roadmap

1. Rain, snow and temperature layers

## Data and asset credits

- Imagery and clouds: NASA (VIIRS on NOAA-20 via GIBS, Blue Marble)
- Hourly clouds: NOAA GMGSI, the global mosaic of geostationary satellite imagery, through the NOAA Open Data Dissemination program (NOAA does not endorse this project)
- Launches: Launch Library 2 by The Space Devs
- International Space Station model: NASA 3D Resources (IGOAL, free of copyright), thinned from 2.7 million triangles to 16,000 by `tools/build_iss_model.mjs`. Tiangong and the ships are built in `web/layers/craft-shapes.js` from published dimensions
- Orbits: CelesTrak
- Earthquakes and shaking maps (ShakeMap intensity contours): USGS
- Place lookup: OpenStreetMap Nominatim (data © OpenStreetMap contributors), Open-Meteo geocoding (GeoNames)
- Aurora, solar wind, Kp, GFS winds: NOAA
- Natural events: GDACS
- Stars and constellation lines: Hipparcos, via d3-celestial
- Star names and constellation boundaries (`web/data/skynames.json`, made by `tools/skynames.py`): [d3-celestial](https://github.com/ofrohn/d3-celestial) data, BSD-3-Clause; boundaries are the IAU's
- Milky Way: NASA/Goddard Space Flight Center Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851); Gaia DR2: ESA/Gaia/DPAC
- Earth day map: NASA Blue Marble. Night, normal and specular maps: from the three.js examples
- Libraries: three.js (MIT), satellite.js (MIT), Looking Glass WebXR (Apache-2.0, with one small change marked in the file: it asks for a full screen window)

## License

MIT. Third-party data, imagery and textures keep their own terms; see the credits above.
