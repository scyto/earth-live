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
- Libraries: three.js (MIT), satellite.js (MIT)

## License

MIT. Third-party data, imagery and textures keep their own terms; see the credits above.
