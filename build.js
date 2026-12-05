// Builds the website from src/: index.html, sw.js (offline cache) and version.json.
// Run: node build.js   (bump APP_V in src/app.js with every change so phones reload)
const fs=require("fs");
const read=f=>fs.readFileSync(f,"utf8");
const css=read("src/styles.css"), body=read("src/body.html");
const js=["src/regions.js","src/vendor-suncalc.js","src/solunar.js","src/data.js","src/app.js","src/spots.js","src/catches.js","src/guide.js","src/map.js","src/depthlines.js","src/fishing.js","src/fresh.js","src/go.js","src/water.js","src/boat.js","src/cams.js","src/boot.js"].map(read).join("\n");
const V=(js.match(/const APP_V="([^"]+)"/)||[])[1]||"0";

// Firebase sign-in loads a helper frame from the project's auth domain.
const cfg=fs.existsSync("firebase-config.js")?read("firebase-config.js"):"";
const authDomain=(cfg.match(/authDomain:\s*"([^"]+)"/)||[])[1];
const FB="https://www.gstatic.com/firebasejs/10.14.1/";
// Live data hosts (Phase 1) are allowed up front so the forecast code needs no CSP change.
const DATA=["https://api.tidesandcurrents.noaa.gov","https://tidesandcurrents.noaa.gov","https://api.open-meteo.com","https://marine-api.open-meteo.com",
  "https://api.weather.gov","https://api.waterdata.usgs.gov","https://waterservices.usgs.gov","https://waterdatafortexas.org",
  "https://relay.ozolio.com"];  // live cams: asks an Ozolio camera if it's streaming before its player opens
// Map tiles: MapLibre fetches them from its worker, so they need connect-src as well as img-src.
const TILES=["https://server.arcgisonline.com","https://tile.openstreetmap.org","https://gis.charttools.noaa.gov","https://tiles.openfreemap.org",
  "https://basemap.nationalmap.gov","https://mesonet.agron.iastate.edu","https://tpwd.texas.gov",
  "https://gis.ngdc.noaa.gov","https://api.inaturalist.org","https://inaturalist-open-data.s3.amazonaws.com","https://static.inaturalist.org"];
const csp=["default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com https://www.google.com",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://www.gstatic.com wss://*.firebaseio.com "+DATA.concat(TILES).join(" "),
  // live cams play in frames from YouTube (privacy-enhanced) and Ozolio; their pictures come from those and the Park Service
  "frame-src "+(authDomain?"https://"+authDomain+" ":"")+"https://accounts.google.com https://apis.google.com https://www.google.com https://www.youtube-nocookie.com https://relay.ozolio.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://www.gstatic.com https://i.ytimg.com https://relay.ozolio.com https://www.nps.gov "+TILES.join(" "),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com","font-src https://fonts.gstatic.com",
  "worker-src 'self' blob:","object-src 'none'","base-uri 'self'","form-action 'self'"].join("; ");
const json=s=>JSON.stringify(s).replace(/</g,"\\u003c");

const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>TexBite</title>
<meta name="description" content="Texas tides, forecasts and fishing spots for our crew.">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="TexBite">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#061117">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" type="image/svg+xml" href="img/logo/icon.svg"><link rel="icon" type="image/png" sizes="64x64" href="favicon-64.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Barlow+Condensed:wght@500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500;1,9..144,600&display=swap">
<script>window.APP_BUILD=${json(V)};</script>
<script src="firebase-config.js"></script>
<script src="${FB}firebase-app-compat.js"></script>
<script src="${FB}firebase-auth-compat.js"></script>
<script src="${FB}firebase-firestore-compat.js"></script>
<script src="web.js"></script>
<style>
${css}</style>
</head><body>
${body}
<script>
${js}</script>
</body></html>
`;

// Service worker: the app opens with no signal. Pages and version.json try the network first
// (so updates land fast) and fall back to the cache; everything else is cache-first.
const shell=["./","index.html","web.js","firebase-config.js","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png","icon-maskable-512.png","favicon-64.png","img/logo/icon.svg","img/logo/mark.svg",
  "vendor/maplibre-gl.js","vendor/maplibre-gl.css","data/noaa-stations.json","data/lakes.json","data/places.json","data/fw/index.json","data/fw/spots.json",
  FB+"firebase-app-compat.js",FB+"firebase-auth-compat.js",FB+"firebase-firestore-compat.js"];
const sw=`// Written by build.js. Do not edit by hand.
const CACHE="texbite-${V}";
const SHELL=${JSON.stringify(shell)};
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("texbite-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);
  const own=u.origin===location.origin, fb=u.href.startsWith(${JSON.stringify(FB)}), font=/fonts\\.(googleapis|gstatic)\\.com$/.test(u.hostname);
  // Map tiles saved for offline use (USGS imagery and NOAA depth): saved copy first, else the network
  if(/basemap\\.nationalmap\\.gov\\/arcgis\\/rest\\/services\\/USGSImageryOnly|gis\\.ngdc\\.noaa\\.gov\\/.*exportImage/.test(u.href)){
    e.respondWith(caches.open("tb-tiles").then(c=>c.match(r.url)).then(m=>m||fetch(r)));return;}
  if(!own&&!fb&&!font)return; // live data and Firebase traffic always go to the network
  const fresh=own&&(r.mode==="navigate"||u.pathname.endsWith("/")||u.pathname.endsWith(".html")||u.pathname.endsWith("version.json")||u.pathname.endsWith("firebase-config.js")||u.pathname.endsWith("web.js")||u.pathname.includes("/data/"));
  if(fresh){e.respondWith(fetch(r).then(res=>{if(res.ok&&!u.pathname.endsWith("version.json")){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));}return res;})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match("index.html"))));return;}
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==="opaque"){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));}return res;})));
});
`;

fs.writeFileSync("index.html",html);
fs.writeFileSync("sw.js",sw);
fs.writeFileSync("version.json",JSON.stringify({v:V})+"\n");
console.log("built index.html, sw.js and version.json for version "+V+(authDomain?"":" (no Firebase config yet: device-only mode)"));
