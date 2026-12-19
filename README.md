# Earth, live

A live, interactive 3D Earth in the browser, built with Three.js.

- Sun and Moon positions computed from the clock, so the day/night line is accurate
- About 15,000 active satellites propagated live in the browser (SGP4) from CelesTrak orbital elements, with the ISS orbit drawn in
- Clouds from NASA VIIRS (NOAA-20) satellite imagery, drifting on NOAA GFS winds
- USGS earthquakes with simulated seismic waves
- Aurora curtains driven by the NOAA OVATION forecast and Kp index
- GDACS natural events, Hipparcos stars and constellation lines
- Time controls, a 24-hour replay, a camera tour, and "light up a city"

Anything simulated or estimated is labelled as such on screen. This is not a warning service.

## Inspiration

This project is inspired by [The World Right Now](https://theworldrightnow.live), a 24/7 livestream of the real planet
([YouTube](https://www.youtube.com/watch?v=A85530vqkdc)). That stream is a video; this is an independent, interactive
take on the same idea. It shares no code, assets or branding with the original.

## Run it

```
cd web
python3 -m http.server 8000
```

Then open http://localhost:8000 in Chrome, Edge or Firefox.

## Display mode (Looking Glass HLD, or any second screen)

`?display` shows the globe alone, framed for the screen it is on, with a soft shadow beneath it. It is made for a
Looking Glass Hololuminescent Display (HLD), which is a normal extended monitor that blends the picture over its lit
box like a multiply layer: white is invisible and lets the box show through, dark pixels block it. So the background
is white by default. Use `?display&bg=black` on an ordinary screen.

1. Serve `web/` as above. Open http://localhost:8000/?display, drag the window to the display and double-click it to go full screen.
2. Open http://localhost:8000/ on your main screen. That page is the console: turning, zooming, time, layers, the tour and city lights all carry over to the display.

With no console open, the display turns slowly by itself.

Framing from the address bar: `?display&fill=0.72` (globe size), `&y=0.05` (move up or down), `&floor=0.9` (shadow height), `&shadow=0` (no shadow), `&bg=f4f4f4` (background colour).

## Looking Glass light field hologram (experimental, untested)

This mode is for Looking Glass light field displays (Go, Portrait, 16", 27", 32", 65" spatial displays), not the HLD. It has not been tried on real hardware.


Needs a Looking Glass display, [Looking Glass Bridge](https://look.glass/bridge) running, and Chrome, Edge or Firefox in a normal (not full screen) window.

1. Serve `web/` as above and open http://localhost:8000/?holo
2. Click **Show on Looking Glass**. A window opens; drag it to the Looking Glass and double-click it.
3. Drag and scroll on the main page to turn and zoom the globe. The main page is the control console.

Tuning from the address bar: `?holo&diam=4.4&depth=0.7&focus=0.55&fov=14&exp=0.85&sky=45` (frame size, depth strength, focal plane offset towards the viewer in globe radii, field of view, exposure). The same settings, plus satellite and star options, are on a live slider panel on the `?holo` page; its "Copy link" gives a URL that reproduces the current look.
The glow pass and the on-globe labels are not in the hologram yet.

## Layout

- `web/` the app: `index.html`, `app.js`, `sat-worker.js`, vendored libraries in `lib/`, textures in `tex/`, data snapshots in `data/`
- `tools/` Python scripts that turn raw feeds into the files in `web/data` and `web/tex`

The data in `web/data` is a snapshot. A local server that refreshes the feeds on a timer is planned.

## Roadmap

1. Looking Glass 16" portrait hologram support through the Looking Glass WebXR library and Bridge
2. A local server that keeps every feed live
3. Unattended kiosk mode

## Data and asset credits

- Imagery and clouds: NASA (VIIRS on NOAA-20 via GIBS, Blue Marble)
- Orbits: CelesTrak
- Earthquakes: USGS
- Aurora, solar wind, Kp, GFS winds: NOAA
- Natural events: GDACS
- Stars and constellation lines: Hipparcos, via d3-celestial
- Earth day, night, normal and specular maps: from the three.js examples
- Libraries: three.js (MIT), satellite.js (MIT), Looking Glass WebXR (Apache-2.0)

## License

MIT. Third-party data, imagery and textures keep their own terms; see the credits above.
