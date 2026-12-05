// Written by build.js. Do not edit by hand.
const CACHE="texbite-0.13.0";
const SHELL=["./","index.html","web.js","firebase-config.js","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png","icon-maskable-512.png","favicon-64.png","img/logo/icon.svg","img/logo/mark.svg","vendor/maplibre-gl.js","vendor/maplibre-gl.css","data/noaa-stations.json","data/lakes.json","data/places.json","data/fw/index.json","data/fw/spots.json","https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js","https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js","https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("texbite-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);
  const own=u.origin===location.origin, fb=u.href.startsWith("https://www.gstatic.com/firebasejs/10.14.1/"), font=/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  // Map tiles saved for offline use (USGS imagery and NOAA depth): saved copy first, else the network
  if(/basemap\.nationalmap\.gov\/arcgis\/rest\/services\/USGSImageryOnly|gis\.ngdc\.noaa\.gov\/.*exportImage/.test(u.href)){
    e.respondWith(caches.open("tb-tiles").then(c=>c.match(r.url)).then(m=>m||fetch(r)));return;}
  if(!own&&!fb&&!font)return; // live data and Firebase traffic always go to the network
  const fresh=own&&(r.mode==="navigate"||u.pathname.endsWith("/")||u.pathname.endsWith(".html")||u.pathname.endsWith("version.json")||u.pathname.endsWith("firebase-config.js")||u.pathname.endsWith("web.js")||u.pathname.includes("/data/"));
  if(fresh){e.respondWith(fetch(r).then(res=>{if(res.ok&&!u.pathname.endsWith("version.json")){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));}return res;})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match("index.html"))));return;}
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==="opaque"){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));}return res;})));
});
