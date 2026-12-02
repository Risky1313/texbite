# TexBite

Our private Texas fishing app: tides, forecasts, spots and catches for the family crew.
Plan: https://claude.ai/artifact/Fdq6iWLUALFArD8bkDyLrb · Site: https://risky1313.github.io/texbite/

Built the same way as Shift Schedule and Luxe Café (GitHub Pages + Firebase), plus a service worker so it opens with no signal.

## Status

- Phase 0 (setup): sign-in, crews with invite links, home waters, boat setting, offline shell.
- Phase 1 (map and forecast): satellite/street map, long-press or crosshair to save spots (only me or crew), and a live card per spot: measured and forecast wind, tide curve with highs and lows, measured vs. predicted water level, water and air temperature, pressure trend, waves, NWS alerts, Texas lake levels, USGS river gauges, and sun, moon and solunar periods. Every number shows its source, station distance and age, and turns amber when stale.
- Map (v0.3): about 680 public piers, jetties, ramps, parks and fishing spots from OpenStreetMap (weekly refresh), search, layers (water depth from NOAA charts, topo, ocean floor, rain radar, gauges, TPWD river access). No area picking: everything follows the map location.
- Catch log (v0.4): species, length, weight, count, kept/released, bait, place, time, photo (full photo in its own doc, small thumbnail in the catch), notes, only me or crew. Tide, wind, water and air temperature, pressure, moon and solunar period are saved with each catch. Bests and patterns, CSV download, catches on the map and on spot pages. **After pulling this, paste firestore.rules into the console and Publish** (catch rules are new).
- Next: bite score, TPWD size and bag limits, alerts on the map, offline maps.

## How it's put together

| File | What it is |
| --- | --- |
| `src/app.js`, `src/spots.js`, `src/styles.css`, `src/body.html`, `src/regions.js` | The app, split by job. Bump `APP_V` in `src/app.js` with every change so home-screen phones reload. |
| `src/data.js` | Live conditions straight from NOAA, Open-Meteo, NWS and USGS, with source, station distance and freshness on every value. |
| `src/solunar.js`, `src/vendor-suncalc.js` | Sun, moon and solunar periods, computed on the phone (SunCalc, BSD license). |
| `vendor/` | MapLibre GL JS (BSD license), served from the site so the map works offline once loaded. |
| `scripts/refresh-data.js`, `.github/workflows/refresh-data.yml` | Daily GitHub Action: Texas NOAA station list (`data/noaa-stations.json`), Texas lake levels from TWDB (`data/lakes.json`, which has no CORS so phones can't fetch it directly), and one recorded response from every source (`tests/fixtures/`). |
| `build.js` | `node build.js` stitches `src/` into `index.html`, and writes `sw.js` (offline cache) and `version.json`. Commit all three. |
| `web.js` | Firebase sign-in (Google or email), crews, invite links, live sync. Without a Firebase config the app runs on the device only. |
| `firebase-config.js` | The Firebase web config (not a secret). |
| `firestore.rules` | Who can read and write what. Paste into Firebase console › Firestore Database › Rules › Publish. |
| `tests/` | Rules tests and a crew test against the Firebase emulators, plus a Phase 1 screen test against the recorded real responses: `cd tests && npm install && npm test` (needs Java and Playwright). |

## Crews

Everyone signs in with their own account. The first time, you get your own crew. The invite link on the Crew tab (`…/#join-<crew id>.<code>`) adds someone to your crew. Up to 12 people per crew, up to 5 crews per person. The owner can rename the crew, remove members, and reset the link so old links stop working.

## One-time setup

1. **GitHub Pages:** repo Settings › Pages › Deploy from a branch › `main` / root.
2. **Firebase project** (separate from the other apps): console.firebase.google.com › Add project `texbite` (Analytics off).
   - Build › Authentication › Get started › turn on **Google** and **Email/Password**.
   - Authentication › Settings › Authorized domains › add `risky1313.github.io`.
   - Build › Firestore Database › Create database (production mode, location `us-central1` or nearest) › Rules › paste `firestore.rules` › Publish.
   - Project settings › Your apps › Web (`</>`) › register `TexBite` › copy the `firebaseConfig` values into `firebase-config.js` as `window.FIREBASE_CONFIG = {…}`.
3. Run `node build.js` and commit.

## Data and credits

NOAA CO-OPS, Texas A&M Conrad Blucher Institute (TCOON), Open-Meteo (CC BY 4.0, non-commercial), NWS, USGS, Texas Water Development Board, Texas Parks and Wildlife, OpenStreetMap. Charts and depths are for planning only, not for navigation. Always check tpwd.texas.gov for current regulations.
