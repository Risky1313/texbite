# TexBite

Our private Texas fishing app: tides, forecasts, spots and catches for the family crew.
Plan: https://claude.ai/artifact/Fdq6iWLUALFArD8bkDyLrb · Site: https://risky1313.github.io/texbite/

Built the same way as Shift Schedule and Luxe Café (GitHub Pages + Firebase), plus a service worker so it opens with no signal.

## Status

Phase 0 (setup): sign-in, crews with invite links, home waters, boat setting, offline shell. The Today, Map and Catches tabs show what Phase 1 and 2 will add.

## How it's put together

| File | What it is |
| --- | --- |
| `src/app.js`, `src/styles.css`, `src/body.html`, `src/regions.js` | The app, split by job. Bump `APP_V` in `src/app.js` with every change so home-screen phones reload. |
| `build.js` | `node build.js` stitches `src/` into `index.html`, and writes `sw.js` (offline cache) and `version.json`. Commit all three. |
| `web.js` | Firebase sign-in (Google or email), crews, invite links, live sync. Without a Firebase config the app runs on the device only. |
| `firebase-config.js` | The Firebase web config (not a secret). |
| `firestore.rules` | Who can read and write what. Paste into Firebase console › Firestore Database › Rules › Publish. |
| `tests/` | Rules tests and an end-to-end crew test against the Firebase emulators: `cd tests && npm install && npm test` (needs Java). |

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
