// Phase 1 screens against real recorded responses (tests/fixtures, refreshed by the GitHub Action).
// Run from the repo root: node tests/phase1.e2e.js   (writes screenshots to tests/shots/)
const {chromium,devices}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FIX=path.join(__dirname,"fixtures"),OUT=path.join(__dirname,"shots");fs.mkdirSync(OUT,{recursive:true});
const fx=n=>{const f=JSON.parse(fs.readFileSync(path.join(FIX,n+".json"),"utf8"));return {status:f.status,body:f.body,contentType:"application/json",headers:{"access-control-allow-origin":"*"}};};
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  if(p==="/version.json"&&global.VJ){s.setHeader("content-type","application/json");return s.end(JSON.stringify({v:global.VJ}));}
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end("window.FIREBASE_CONFIG=null;");}
  let f=path.join(ROOT,p);if(p==="/data/places.json")f=path.join(FIX,"places-sample.json");
  if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".css":"text/css",".svg":"image/svg+xml"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8767);
// A small craft advisory over the Port Aransas coastal waters zone (NWS sends no shape; the app joins zone ids to data/zones.json)
const zones=JSON.parse(fs.readFileSync(path.join(ROOT,"data/zones.json"),"utf8")).features;
const inRing=(r,x,y)=>{let i=false;for(let a=0,b=r.length-1;a<r.length;b=a++){const [xa,ya]=r[a],[xb,yb]=r[b];if((ya>y)!==(yb>y)&&x<(xb-xa)*(y-ya)/(yb-ya)+xa)i=!i;}return i;};
const zoneAt=(x,y)=>zones.find(f=>/^GMZ/.test(f.properties.id)&&(f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates).some(pg=>inRing(pg[0],x,y)));
const ZJ=zoneAt(-97.04,27.833)||zoneAt(-97.0,27.8);
const ALERT={type:"FeatureCollection",features:[{type:"Feature",geometry:null,properties:{id:"urn:test:sca",event:"Small Craft Advisory",headline:"Small Craft Advisory until 6 PM",description:"Seas 5 to 7 ft.",instruction:"Inexperienced mariners should avoid navigating.",areaDesc:ZJ?ZJ.properties.n:"",affectedZones:ZJ?["https://api.weather.gov/zones/forecast/"+ZJ.properties.id]:[],expires:new Date(Date.now()+6*3600e3).toISOString(),ends:new Date(Date.now()+8*3600e3).toISOString(),senderName:"NWS Corpus Christi TX"}}]};
const INAT={results:[{count:41,taxon:{id:49867,name:"Sciaenops ocellatus",preferred_common_name:"Red Drum"}},{count:12,taxon:{id:50454,name:"Archosargus probatocephalus",preferred_common_name:"Sheepshead"}},{count:3,taxon:{id:1,name:"Mugil cephalus",preferred_common_name:"Striped Mullet"}}]};
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{
  const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"]});
  const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,timezoneId:"America/Chicago",geolocation:{latitude:27.84,longitude:-97.07},permissions:["geolocation"]});
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
  const calls={},nceiUrls=[];
  await p.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await p.route(/server\.arcgisonline\.com|tile\.openstreetmap\.org|basemap\.nationalmap|mesonet\.agron|tpwd\.texas\.gov/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  await p.route(/gis\.charttools\.noaa\.gov/,r=>{calls.depth=(calls.depth||0)+1;r.fulfill({body:PNG,contentType:"image/png"});});
  await p.route(/tiles\.openfreemap\.org/,r=>r.fulfill({status:404,body:""}));
  await p.route(/api\.tidesandcurrents\.noaa\.gov/,r=>{const u=r.request().url();const k=/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure";calls[k]=(calls[k]||0)+1;r.fulfill(fx(k));});
  await p.route(/marine-api\.open-meteo\.com/,r=>{calls.marine=1;r.fulfill(fx("openmeteo-marine"));});
  await p.route(/\/\/api\.open-meteo\.com/,r=>{calls.forecast=1;r.fulfill(fx("openmeteo-forecast"));});
  await p.route(/api\.weather\.gov/,r=>{calls.alerts=1;if(/alerts\/active\?area=GM/.test(r.request().url()))return r.fulfill({status:200,contentType:"application/geo+json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(ALERT)});r.fulfill(fx("nws-alerts"));});
  await p.route(/gis\.ngdc\.noaa\.gov.*identify/,r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:fs.readFileSync(path.join(FIX,"probe2/ncei-id-jetty.json"))}));
  await p.route(/gis\.ngdc\.noaa\.gov.*exportImage.*format=tiff/,r=>{calls.raw=(calls.raw||0)+1;r.fulfill({body:fs.readFileSync(path.join(FIX,"probe5/jt16-none.tif")),contentType:"image/tiff",headers:{"access-control-allow-origin":"*"}});});
  await p.route(/gis\.ngdc\.noaa\.gov.*exportImage(?!.*format=tiff)/,r=>{calls.ncei=(calls.ncei||0)+1;nceiUrls.push(r.request().url());r.fulfill({body:PNG,contentType:"image/png",headers:{"access-control-allow-origin":"*"}});});
  const PH=n=>({m:"http://127.0.0.1:8767/icon-512.png?"+n,s:"http://127.0.0.1:8767/icon-180.png?"+n,by:"(c) Test Person "+n,lic:"cc-by"});
  await p.route(/data\/fish-info\.json/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({updated:new Date().toISOString(),species:{"Red drum (redfish)":{id:49867,sci:"Sciaenops ocellatus",photos:[PH(1),PH(2),PH(3)],about:"The red drum is a game fish of the Atlantic coast and Gulf of Mexico.",txReports:5321,txMonths:[100,120,300,400,500,450,420,430,600,700,500,200]}}})}));
  await p.route(/api\.inaturalist\.org/,r=>{const u=r.request().url();const J=b=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(b)});
    if(/species_counts/.test(u))return J(INAT);
    if(/\/taxa\/\d+/.test(u))return J({results:[{id:1,name:"Mugil cephalus",preferred_common_name:"Striped Mullet",wikipedia_summary:"The <b>flathead grey mullet</b> is a fish.",taxon_photos:[{photo:{medium_url:"http://127.0.0.1:8767/icon-512.png?m",square_url:"http://127.0.0.1:8767/icon-180.png?m",attribution:"(c) Someone",license_code:"cc-by"}}]}]});
    if(/histogram/.test(u))return J({results:{month_of_year:{1:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9,10:10,11:11,12:12}}});
    if(/observations\?/.test(u))return J({total_results:7,results:[{observed_on:"2026-11-20",place_guess:"Port Aransas, TX",photos:[{url:"http://127.0.0.1:8767/icon-180.png?o"}]}]});
    J({results:[]});});
  await p.route(/api\.waterdata\.usgs\.gov.*latest-continuous/,r=>{calls.usgs=1;r.fulfill(fx("usgs-ogc-latest"));});
  await p.route(/api\.waterdata\.usgs\.gov.*monitoring-locations/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({properties:{monitoring_location_name:"Colorado Rv at Lago Vista"}})}));
  await p.goto("http://127.0.0.1:8767/#today");await p.waitForTimeout(500);
  await p.evaluate(()=>{
    BE.addSpot({name:"Port Aransas jetty",lat:27.836,lng:-97.05,type:"jetty",notes:"North jetty, incoming tide"});
    BE.addSpot({name:"Lake Travis point",lat:30.42,lng:-97.92,type:"lake",notes:""});});
  await p.waitForTimeout(2500);
  await p.screenshot({path:OUT+"/today.png",fullPage:true});
  const t=await p.textContent("#p-today");
  ok(/Port Aransas jetty/.test(t)&&/Lake Travis point/.test(t),"both spots listed on Today");
  ok(/mph/.test(t),"Today shows wind");
  ok(/Sunrise/.test(t)&&/(Major|Minor)/.test(t),"sun, moon and solunar periods shown");
  const salt=await p.evaluate(()=>S.spots.find(x=>/Aransas/.test(x.name)).id),fresh=await p.evaluate(()=>S.spots.find(x=>/Travis/.test(x.name)).id);
  await p.goto("http://127.0.0.1:8767/#spot-"+salt);await p.waitForTimeout(2000);
  await p.screenshot({path:OUT+"/spot-salt.png",fullPage:true});
  const s1=await p.textContent("#p-spot");
  ok(/Tide/.test(s1)&&/(High|Low)/.test(s1),"salt spot: tide times");
  ok(/Port Aransas \(/.test(s1),"salt spot: names the NOAA station and distance");
  ok(/66\.6|67°F/.test(s1)||/Water/.test(s1),"salt spot: water temperature");
  ok(/inHg/.test(s1),"salt spot: pressure with trend");
  ok(/Waves/.test(s1),"salt spot: waves");
  ok(/ago/.test(s1),"every reading shows its age");
  await p.goto("http://127.0.0.1:8767/#spot-"+fresh);await p.waitForTimeout(2000);
  await p.screenshot({path:OUT+"/spot-fresh.png",fullPage:true});
  const s2=await p.textContent("#p-spot");
  ok(/Lake level/.test(s2)&&/Travis/.test(s2),"fresh spot: Lake Travis level from TWDB");
  ok(!/Tide/.test(s2),"fresh spot: no tide card");
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(3000);
  await p.screenshot({path:OUT+"/map.png"});
  ok(await p.locator(".pin").count()>=1,"map shows spot pins");
  await p.waitForFunction(()=>window.MAP&&MAP.loaded()&&MAP.querySourceFeatures("places").length>0,null,{timeout:15000}).catch(()=>{});
  ok(await p.evaluate(()=>["pier","jetty","ramp","park","fishing"].every(k=>MAP.hasImage("pk-"+k))),"a symbol for each kind of place");
  ok(await p.evaluate(()=>MAP.querySourceFeatures("places").length)>=1,"fishing places loaded on the map");
  ok(/Pier/.test(await p.textContent("#mLegend")),"legend names the symbols");
  ok(await p.locator("#mModes [data-m]").count()===3&&await p.locator("#mModes [data-m=weather]").count()===0&&await p.getAttribute("#mModes [data-m=fish]","aria-pressed")==="true","three map modes, Fishing first");
  ok(await p.locator("#mWarn").isVisible(),"warning chip shows the small craft advisory in view");
  await p.evaluate(()=>MAP.jumpTo({center:[-97.035,27.833],zoom:13}));await p.waitForTimeout(1500);
  await p.screenshot({path:OUT+"/map-places.png"});
  const pt=await p.evaluate(()=>{const f=MAP.queryRenderedFeatures({layers:["places-icon"]}).find(x=>x.properties.n==="South Jetty");if(!f)return null;const q=MAP.project(f.geometry.coordinates);return {x:q.x,y:q.y};});
  ok(!!pt,"South Jetty icon drawn when zoomed in");
  const top=await p.evaluate(()=>document.getElementById("map").getBoundingClientRect().top);
  // stand on the beach about 100 yards from the jetty tip
  await p.evaluate(()=>Range.here({coords:{latitude:27.8355,longitude:-97.0465,accuracy:5}}));
  if(pt){await p.mouse.click(pt.x,pt.y+top);await p.waitForTimeout(2500);}
  const dist=await p.textContent("#cDist").catch(()=>"");console.log("distance:",dist);
  ok(/^\d+ yd from you$/.test(dist.trim()),"card: yards from your GPS to the spot ("+dist.trim()+")");
  ok(await p.evaluate(()=>MAP.getSource("range")._data.features.some(f=>f.properties.t==="cast")),"map: cast line from you to the spot");
  ok(await p.locator("#cClose").count()===0,"card has no X button");
  const ratio=await p.evaluate(()=>document.getElementById("mCard").offsetHeight/document.getElementById("p-map").offsetHeight);
  ok(Math.abs(ratio-0.6)<0.02,"card opens at the same height every time ("+ratio.toFixed(2)+")");
  const card=await p.textContent("#mCard").catch(()=>"");
  ok(await p.locator("#mCard").isVisible()&&/South Jetty/.test(card),"tapping a jetty opens its card on the map");
  ok(/51 ft/.test(card),"card: depth at the jetty in feet (NOAA NCEI)");
  ok(/Small Craft Advisory/.test(card),"card: the advisory covering this spot");
  ok(/mph/.test(card)&&/tide/i.test(card),"card: wind and next tide now");
  ok(/Bite outlook/.test(card)&&/(Good|Fair|Slow) now/.test(card),"card: bite outlook");
  ok(/Reported within 7 miles/.test(card)&&/Red drum/.test(card),"card: fish reported nearby (iNaturalist)");
  ok(/Keep 3 a day · 20 to 28 in/.test(card),"card: TPWD limits next to the fish");
  await p.screenshot({path:OUT+"/map-card.png"});
  await p.evaluate(()=>$("#mCard").scrollTop=600);await p.waitForTimeout(300);await p.screenshot({path:OUT+"/map-card2.png"});
  await p.click('#mCard [data-sp="Red drum (redfish)"]');await p.waitForSelector(".fishpage");await p.waitForTimeout(1200);
  const sp=await p.textContent(".sheet");
  ok(/Daily bag/.test(sp)&&/20 inches/.test(sp)&&/28 inches/.test(sp)&&/Valid Sep\. 1, 2026/.test(sp),"fish page: TPWD limits word for word with dates");
  ok(await p.locator(".sheet .gal figure").count()===4&&await p.evaluate(()=>{const i=document.querySelector(".gal img");return i&&i.complete&&i.naturalWidth>0;}),"fish page: real photos to swipe through, plus the drawing");
  ok(await p.locator(".sheet .bc").count()===12&&await p.locator(".sheet .bc.peak").count()>0&&/Best months to catch/.test(sp)&&/(peak|good|slow) month/.test(sp),"fish page: best months chart (peak, good, slow)");
  ok(/How to catch it/.test(sp)&&/Where:/.test(sp)&&await p.locator(".sheet .fsec .chips .pick").count()>2,"fish page: how to catch, in its own section");
  ok(/5,?321/.test(sp)&&await p.locator(".sheet .rbars div").count()===12,"fish page: Texas reports by month");
  ok(/7<\/b> reports within 25 miles|7 reports within 25 miles/.test(await p.innerHTML(".sheet"))||/7 reports within 25 miles/.test(await p.textContent(".sheet")),"fish page: reports near this spot");
  ok(await p.locator('.sheet a[target="_blank"], .sheet a[href^="http"]').count()===0,"fish page: no links to other websites");
  await p.screenshot({path:OUT+"/species.png"});
  await p.click(".sheet [data-close]");
  // a fish TexBite doesn't list still opens a TexBite page
  await p.click('#mCard [data-inat="1"]');await p.waitForSelector(".fishpage");await p.waitForTimeout(1200);
  ok(/Striped Mullet|Striped mullet/i.test(await p.textContent(".sheet"))&&await p.locator(".sheet .gal figure").count()>=1&&await p.locator('.sheet a[href^="http"]').count()===0,"fish from iNaturalist opens a TexBite fish page with photos");
  await p.screenshot({path:OUT+"/species-inat.png"});
  await p.click(".sheet [data-close]");
  await p.click("#cSave");await p.waitForSelector("#sForm");await p.click("#sForm button[type=submit]");await p.waitForTimeout(600);
  ok((await p.evaluate(()=>S.spots.length))===3&&await p.evaluate(()=>S.spots.some(x=>x.name==="South Jetty"&&x.water==="salt")),"Save spot from the card");
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(1500);
  await p.evaluate(()=>closeCard());
  await p.click("#mModes [data-m=depth]");await p.waitForTimeout(2500);
  ok(await p.evaluate(()=>MAP.getLayoutProperty("depth","visibility")==="visible"&&MAP.getLayoutProperty("places-icon","visibility")==="visible"),"Depth mode: depth colors over the photo");
  ok((calls.ncei||0)>0,"depth colors come from NOAA NCEI");
  ok(/Depth \(ft\)/.test(await p.textContent("#mLegend"))&&/100\+/.test(await p.textContent("#mLegend")),"depth legend in feet");
  ok(await p.evaluate(()=>JSON.parse(localStorage.getItem("tb-map")).mode==="depth"),"mode remembered");
  await p.screenshot({path:OUT+"/map-depth.png"});
  const want=await p.evaluate(()=>{const b=MAP.getBounds();return Offline.urls([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],Math.floor(MAP.getZoom()));});
  ok(nceiUrls.length>0&&nceiUrls.some(u=>want.includes(u)),"offline save asks for the same depth pieces the map uses");
  // chart-style depth lines with feet labels when zoomed in
  await p.evaluate(()=>MAP.jumpTo({center:[-97.045,27.835],zoom:15.6}));await p.waitForTimeout(3000);
  const dl=await p.evaluate(()=>{const f=MAP.getSource("depthlines")._data;const fs=(f&&f.features)||[];return {n:fs.length,ds:[...new Set(fs.map(x=>x.properties.d))].sort((a,b)=>a-b),vis:MAP.getLayoutProperty("depthlines-label","visibility")};});
  console.log("depth lines",JSON.stringify(dl).slice(0,200));
  ok((calls.raw||0)>0&&dl.n>10&&dl.ds.length>5&&dl.vis==="visible","depth lines with feet numbers at zoom 15 ("+dl.n+" lines)");
  ok(/feet/.test(await p.textContent("#mModeHint")),"hint says the lines are in feet");
  ok(await p.evaluate(()=>MAP.queryRenderedFeatures({layers:["depthlines-line"]}).length)>10,"depth lines are drawn on the map (even when the label font is not reachable)");
  await p.screenshot({path:OUT+"/map-depthlines.png"});
  await p.click("#mModes [data-m=fish]");await p.waitForTimeout(600);
  ok(await p.evaluate(()=>MAP.getLayoutProperty("depthlines-line","visibility")!=="visible"),"depth lines hide outside Depth mode");
  await p.evaluate(()=>MAP.jumpTo({center:[-97.06,27.83],zoom:11}));
  // radar now lives in More
  await p.click("#mMore");await p.waitForSelector("#oSave");
  ok(/Rain radar/.test(await p.textContent(".sheet")),"rain radar is a toggle in More");
  await p.click(".sheet [data-close]");
  // sheets close with a swipe down
  await p.click("#mMore");await p.waitForSelector(".sheet .card");
  await p.evaluate(()=>{const el=document.querySelector(".sheet .card");const t=(type,y)=>{const e=new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==="touchend"?[]:[new Touch({identifier:1,target:el,clientX:200,clientY:y})],changedTouches:[new Touch({identifier:1,target:el,clientX:200,clientY:y})]});el.dispatchEvent(e);};
    t("touchstart",300);t("touchmove",340);t("touchmove",420);t("touchmove",480);t("touchend",480);});
  await p.waitForTimeout(500);
  ok(await p.locator(".sheet").count()===0,"a sheet closes when swiped down");
  await p.click("#mMore");await p.waitForSelector("#oSave");await p.screenshot({path:OUT+"/map-more.png"});
  await p.click(".sheet [data-close]");
  await p.click("#mModes [data-m=fish]");
  // offline: cached copy still shows
  await c.setOffline(true);await p.goto("http://127.0.0.1:8767/#spot-"+salt).catch(()=>{});await p.waitForTimeout(800);
  ok(/Tide/.test(await p.textContent("#p-spot").catch(()=>"")),"offline: last forecast still shows");
  await c.setOffline(false);
  ok(errs.length===0,"no page errors"+(errs.length?": "+errs.slice(0,3).join(" | "):""));
  console.log("calls",JSON.stringify(calls));
  // auto-update: a new version on the server reloads the app by itself, but never while a sheet is open
  await p.goto("http://127.0.0.1:8767/#today");await p.waitForTimeout(800);
  await p.evaluate(()=>spotSheet(null,{lat:27.8,lng:-97.1}));await p.waitForTimeout(200);
  global.VJ="9.9.9";await p.evaluate(()=>dispatchEvent(new Event("focus")));await p.waitForTimeout(1500);
  ok(!/v=9\.9\.9/.test(p.url()),"auto-update waits while a form is open");
  await p.evaluate(()=>document.querySelectorAll(".sheet").forEach(x=>x.remove()));
  await p.evaluate(()=>dispatchEvent(new Event("focus")));await p.waitForURL(/v=9\.9\.9/,{timeout:5000}).catch(()=>{});
  ok(/v=9\.9\.9/.test(p.url())&&/#today/.test(p.url()),"auto-update reloads to the new version on the same screen");
  global.VJ=null;
  // desktop dark
  const d=await b.newContext({viewport:{width:1280,height:860},colorScheme:"dark",timezoneId:"America/Chicago"});const q=await d.newPage();
  await q.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await q.goto("http://127.0.0.1:8767/#today");await q.waitForTimeout(400);
  await b.close();srv.close();process.exit(fails?1:0);
})();
