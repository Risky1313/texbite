// Phase 1 screens against real recorded responses (tests/fixtures, refreshed by the GitHub Action).
// Run from the repo root: node tests/phase1.e2e.js   (writes screenshots to tests/shots/)
const {chromium,devices}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FIX=path.join(__dirname,"fixtures"),OUT=path.join(__dirname,"shots");fs.mkdirSync(OUT,{recursive:true});
const fx=n=>{const f=JSON.parse(fs.readFileSync(path.join(FIX,n+".json"),"utf8"));return {status:f.status,body:f.body,contentType:"application/json",headers:{"access-control-allow-origin":"*"}};};
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  if(p==="/data/videos.json"&&global.VIDS){s.setHeader("content-type","application/json");return s.end(JSON.stringify(global.VIDS));}
  if(p==="/version.json"&&global.VJ){s.setHeader("content-type","application/json");return s.end(JSON.stringify({v:global.VJ}));}
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end("window.FIREBASE_CONFIG=null;");}
  let f=path.join(ROOT,p);if(p==="/data/places.json")f=path.join(FIX,"places-sample.json");
  // lakes and rivers: a recorded slice of data/fw (Lake Casa Blanca, Laredo's stretch of the Rio Grande, a few gauges and spots)
  if(p.startsWith("/data/fw/"))f=path.join(FIX,"fw",p.slice(9));
  if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".css":"text/css",".svg":"image/svg+xml"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8767);
// A small craft advisory over the Port Aransas coastal waters zone (NWS sends no shape; the app joins zone ids to data/zones.json)
const zones=JSON.parse(fs.readFileSync(path.join(ROOT,"data/zones.json"),"utf8")).features;
const inRing=(r,x,y)=>{let i=false;for(let a=0,b=r.length-1;a<r.length;b=a++){const [xa,ya]=r[a],[xb,yb]=r[b];if((ya>y)!==(yb>y)&&x<(xb-xa)*(y-ya)/(yb-ya)+xa)i=!i;}return i;};
const zoneAt=(x,y)=>zones.find(f=>/^GMZ/.test(f.properties.id)&&(f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates).some(pg=>inRing(pg[0],x,y)));
const ZJ=zoneAt(-97.04,27.833)||zoneAt(-97.0,27.8);
const ALERT={type:"FeatureCollection",features:[{type:"Feature",geometry:null,properties:{id:"urn:test:sca",event:"Small Craft Advisory",headline:"Small Craft Advisory until 6 PM",description:"Seas 5 to 7 ft.",instruction:"Inexperienced mariners should avoid navigating.",areaDesc:ZJ?ZJ.properties.n:"",affectedZones:ZJ?["https://api.weather.gov/zones/forecast/"+ZJ.properties.id]:[],expires:new Date(Date.now()+6*3600e3).toISOString(),ends:new Date(Date.now()+8*3600e3).toISOString(),senderName:"NWS Corpus Christi TX"}}]};
const INAT={results:[{count:41,taxon:{id:49867,name:"Sciaenops ocellatus",preferred_common_name:"Red Drum"}},{count:12,taxon:{id:50454,name:"Archosargus probatocephalus",preferred_common_name:"Sheepshead"}},{count:3,taxon:{id:1,name:"Mugil cephalus",preferred_common_name:"Striped Mullet"}}]};
const CWF_ID=JSON.parse(JSON.parse(fs.readFileSync(path.join(FIX,"nws-cwf-list.json"),"utf8")).body)["@graph"][0].id;
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{
  const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"]});
  const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,timezoneId:"America/Chicago",geolocation:{latitude:27.84,longitude:-97.07},permissions:["geolocation"]});
  // run the app at the moment the fixtures were recorded, so "latest reading" checks don't go stale between refreshes
  const FIXT=Date.parse(JSON.parse(fs.readFileSync(path.join(FIX,"noaa-wind.json"),"utf8")).fetched)+5*60e3;
  if(FIXT)await c.clock.setSystemTime(new Date(FIXT));
  // today's videos: two from Surfside and one from Port Aransas posted today, and one from Bolivar posted yesterday
  const vat=m=>new Date((FIXT||Date.now())-m*60e3).toISOString();
  global.VIDS={updated:vat(5),areas:[
    {id:"surfside",n:"Surfside and Freeport",lat:28.947,lng:-95.284,r:12,videos:[{v:"AAAAAAAAAA2",title:"Surfside jetty reds this morning",by:"Jetty Rat",at:vat(90),len:"8:43"},{v:"AAAAAAAAAA1",title:"Shark fishing Surfside's rough beach",by:"Test Angler",at:vat(30),len:"11:19"}]},
    {id:"port-aransas",n:"Port Aransas",lat:27.835,lng:-97.047,r:12,videos:[{v:"AAAAAAAAAA3",title:"Port A surf today",by:"Port A Surf",at:vat(20),len:"4:10"}]},
    {id:"bolivar",n:"Bolivar and Crystal Beach",lat:29.457,lng:-94.636,r:16,videos:[{v:"AAAAAAAAAA4",title:"Bolivar beach fishing",by:"Old News",at:vat(36*60),len:"5:00"}]}]};
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
  const calls={},nceiUrls=[];
  await p.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await p.route(/server\.arcgisonline\.com|tile\.openstreetmap\.org|basemap\.nationalmap|mesonet\.agron|tpwd\.texas\.gov/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  await p.route(/gis\.charttools\.noaa\.gov/,r=>{calls.depth=(calls.depth||0)+1;r.fulfill({body:PNG,contentType:"image/png"});});
  await p.route(/tiles\.openfreemap\.org/,r=>r.fulfill({status:404,body:""}));
  // live cams: the players and pictures (YouTube, Ozolio, Park Service) stand in as blank pages and pictures
  await p.route(/youtube-nocookie\.com|relay\.ozolio\.com\/pub\.(api|cgi)\?cmd=(embed|iframe)/,r=>{calls.camframe=(calls.camframe||0)+1;r.fulfill({status:200,contentType:"text/html",body:"<html><body style='margin:0;background:#123'></body></html>"});});
  await p.route(/i\.ytimg\.com|relay\.ozolio\.com\/pub\.cgi\?cmd=snap|nps\.gov\/webcams/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  // Ozolio's "is this camera streaming?" call: Whitecap is, the others aren't (like Ellis Beach on 2026-12-05)
  await p.route(/relay\.ozolio\.com\/ses\.api/,r=>{calls.ozses=(calls.ozses||0)+1;r.fulfill(/CID_XCLW/.test(r.request().url())
    ?{status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({session:{id:"SID_TEST"},outputs:[{id:"1",media:"LIVE",idle:"0",formats:"MJPEG;IMAGE;M3U8;"}]})}
    :{status:404,contentType:"text/html",headers:{"access-control-allow-origin":"*"},body:"<h2>ERROR: 404 Not Found</h2>"});});
  await p.route(/api\.tidesandcurrents\.noaa\.gov/,r=>{const u=r.request().url();const k=/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure";calls[k]=(calls[k]||0)+1;r.fulfill(fx(k));});
  await p.route(/marine-api\.open-meteo\.com/,r=>{calls.marine=1;r.fulfill(fx("openmeteo-marine"));});
  await p.route(/\/\/api\.open-meteo\.com/,r=>{calls.forecast=1;r.fulfill(fx("openmeteo-forecast"));});
  await p.route(/api\.weather\.gov/,r=>{const U=r.request().url();if(/products\/types\/SRF\/locations\/CRP/.test(U)){calls.srf=1;return r.fulfill(fx("nws-srf-list"));}if(/products\/types\/SRF/.test(U))return r.fulfill({status:200,contentType:"application/ld+json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({"@graph":[]})});if(/CWF\/locations\/CRP/.test(U))return r.fulfill(fx("nws-cwf-list"));if(/CWF\/locations/.test(U))return r.fulfill({status:200,contentType:"application/ld+json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({"@graph":[]})});if(U.includes(CWF_ID))return r.fulfill(fx("nws-cwf"));if(/\/products\//.test(U))return r.fulfill(fx("nws-srf"));calls.alerts=1;if(/alerts\/active\?area=GM/.test(r.request().url()))return r.fulfill({status:200,contentType:"application/geo+json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(ALERT)});r.fulfill(fx("nws-alerts"));});
  await p.route(/gis\.ngdc\.noaa\.gov.*identify/,r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:fs.readFileSync(path.join(FIX,"probe2/ncei-id-jetty.json"))}));
  await p.route(/gis\.ngdc\.noaa\.gov.*exportImage.*format=tiff/,r=>{calls.raw=(calls.raw||0)+1;r.fulfill({body:fs.readFileSync(path.join(FIX,"probe5/jt16-none.tif")),contentType:"image/tiff",headers:{"access-control-allow-origin":"*"}});});
  await p.route(/gis\.ngdc\.noaa\.gov.*exportImage(?!.*format=tiff)/,r=>{calls.ncei=(calls.ncei||0)+1;nceiUrls.push(r.request().url());r.fulfill({body:PNG,contentType:"image/png",headers:{"access-control-allow-origin":"*"}});});
  const PH=n=>({m:"http://127.0.0.1:8767/icon-512.png?"+n,s:"http://127.0.0.1:8767/icon-180.png?"+n,by:"(c) Test Person "+n,lic:"cc-by"});
  // a made-up Army Corps channel survey: a box just off the jetty with 20 and 25 ft lines (below MLLW)
  const CB=[-97.047,27.8335,-97.043,27.8365],CH={type:"FeatureCollection",features:[20,25].map((c,i)=>({type:"Feature",properties:{c},geometry:{type:"LineString",coordinates:[...Array(30)].map((_,k)=>[CB[0]+k*(CB[2]-CB[0])/29,27.8345+i*0.001])}}))};
  await p.route(/data\/channels\/index\.json/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({updated:new Date().toISOString(),channels:[{id:"TEST_CH",name:"CORPUS CHRISTI",job:"T1",type:"CS",date:"2026-11-19",file:"TEST_CH.json",b:CB,poly:[[[CB[0],CB[1]],[CB[2],CB[1]],[CB[2],CB[3]],[CB[0],CB[3]],[CB[0],CB[1]]]]}]})}));
  await p.route(/data\/channels\/TEST_CH\.json/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify(CH)}));
  await p.route(/data\/fish-info\.json/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({updated:new Date().toISOString(),species:{"Red drum (redfish)":{id:49867,sci:"Sciaenops ocellatus",photos:[PH(1),PH(2),PH(3)],about:"The red drum is a game fish of the Atlantic coast and Gulf of Mexico.",txReports:5321,txHours:[1,0,0,0,0,2,9,20,18,12,8,6,5,5,6,8,12,15,9,4,2,1,1,0],txMonths:[100,120,300,400,500,450,420,430,600,700,500,200]}}})}));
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
  const sw=await p.textContent("#spWater").catch(()=>"");console.log("water:",sw.replace(/\s+/g," ").slice(0,300));
  ok(/(Flat|Easy surf|Fishable surf|Choppy but fishable|Rough surf|Sloppy surf|Big surf|Too rough to fish)/.test(sw)&&/NWS surf forecast, (Nueces|Kleberg|Aransas) Islands/.test(sw),"salt spot: surf in plain words from the NWS surf forecast");
  ok(/(Clear, blue-green|Green|Sandy green|Murky|Muddy)/.test(sw)&&/Satellite, [A-Z][a-z]+ \d/.test(sw),"salt spot: water clarity from satellite with its date");
  const cb=await p.evaluate(()=>{const b=document.querySelector("#spWater .w-clear .clr,#spWater .w-green .clr,#spWater .w-sandy .clr,#spWater .w-murky .clr,#spWater .w-muddy .clr");if(!b)return null;const k=b.closest(".wrow").className.match(/w-(\w+)/)[1];return {k,n:+b.textContent.split("/")[0],t:b.textContent};});
  ok(cb&&/^\d+\/10$/.test(cb.t)&&cb.n>={clear:9,green:7,sandy:5,murky:3,muddy:1}[cb.k]&&cb.n<={clear:10,green:8,sandy:6,murky:4,muddy:2}[cb.k],"salt spot: clarity rated 1-10 to match its word ("+(cb&&cb.k+" "+cb.t)+")");
  ok(await p.evaluate(()=>[0.05,0.19,0.3,0.6,1.2,2.5].map(k=>kdScore(k)).join())==="10,9,8,6,4,2"&&await p.evaluate(()=>[["Very clear",9],["Clear",8],["Clear to slightly stained",7],["Stained",5],["Turbid",3],["Muddy",2],["Turbid, visibility 1-2 ft.",3],["4-6 ft. visibility",7]].every(([t,n])=>clarityTextScore(t)===n)),
    "clarity 1-10: satellite readings and TPWD's lake words map to the same scale");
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
  ok(await p.evaluate(()=>{const r=$("#mWarn").getBoundingClientRect();return Math.abs(r.left+r.width/2-innerWidth/2)<2;}),"warning chip is centered");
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
  await p.evaluate(()=>{const g=document.querySelector("#fGal");g.scrollLeft=g.clientWidth*2;});await p.waitForTimeout(300);
  ok(await p.textContent("#fCount")==="3 / 4"&&await p.locator("#fDots i.on").count()===1&&/iNaturalist/.test(await p.textContent("#fCap"))&&await p.evaluate(()=>getComputedStyle(document.querySelector(".fhero img")).objectFit)==="contain","fish page: swiping photos updates the counter and credit, whole fish shown (no cropping)");
  await p.evaluate(()=>{document.querySelector("#fGal").scrollLeft=0;});
  ok(await p.locator(".sheet .bc").count()===12&&await p.locator(".sheet .bc.peak").count()>0&&/Best months to catch/.test(sp)&&/(peak|good|slow) month/.test(sp),"fish page: best months chart (peak, good, slow)");
  ok(/How to catch it/.test(sp)&&/Where:/.test(sp)&&await p.locator(".sheet .fsec .chips .pick").count()>2,"fish page: how to catch, in its own section");
  ok(!/When people find it/.test(sp)&&await p.locator(".sheet [data-close]").count()===0,"fish page: no Close button and no duplicate month graph");
  ok(/On the table/.test(sp)&&/Best dish:/.test(sp)&&await p.locator(".sheet .stars").count()===1,"fish page: eating rating and best dish");
  ok(await p.locator(".sheet .rgrid>div").count()===4&&/Season/.test(sp)&&/Open|Closed/.test(await p.textContent(".sheet .rgrid>div:first-child")),"fish page: limits as tiles with the season open or closed");
  ok(await p.locator(".sheet .tod svg .bar").count()===24&&await p.locator(".sheet .tod .bar.hot").count()===3&&/Morning<\/b> is when/.test(await p.innerHTML(".sheet .tod")),"fish page: time of day arc from Texas reports");
  ok(/7<\/b> reports within 25 miles|7 reports within 25 miles/.test(await p.innerHTML(".sheet"))||/7 reports within 25 miles/.test(await p.textContent(".sheet")),"fish page: reports near this spot");
  ok(await p.locator('.sheet a[target="_blank"], .sheet a[href^="http"]').count()===0,"fish page: no links to other websites");
  await p.screenshot({path:OUT+"/species.png"});
  await p.mouse.click(195,40);await p.waitForTimeout(200);
  ok(await p.locator(".sheet").count()===0,"tapping above the fish page closes it");
  // a fish TexBite doesn't list still opens a TexBite page
  await p.click('#mCard [data-inat="1"]');await p.waitForSelector(".fishpage");await p.waitForTimeout(1200);
  ok(/Striped Mullet|Striped mullet/i.test(await p.textContent(".sheet"))&&await p.locator(".sheet .gal figure").count()>=1&&await p.locator('.sheet a[href^="http"]').count()===0,"fish from iNaturalist opens a TexBite fish page with photos");
  await p.screenshot({path:OUT+"/species-inat.png"});
  await p.evaluate(()=>document.querySelectorAll(".sheet").forEach(x=>x.remove()));
  await p.click("#cSave");await p.waitForSelector("#sForm");await p.click("#sForm button[type=submit]");await p.waitForTimeout(600);
  ok((await p.evaluate(()=>S.spots.length))===3&&await p.evaluate(()=>S.spots.some(x=>x.name==="South Jetty"&&x.water==="salt")),"Save spot from the card");
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(1500);
  await p.evaluate(()=>closeCard());
  await p.click("#mModes [data-m=depth]");await p.waitForTimeout(2500);
  ok(await p.evaluate(()=>MAP.getLayoutProperty("depth","visibility")==="visible"&&MAP.getLayoutProperty("places-icon","visibility")==="visible"),"Depth mode: depth colors over the photo");
  ok((calls.ncei||0)>0,"depth colors come from NOAA NCEI");
  ok(await p.locator("#mLegend").isHidden()&&!/Zoom in/.test(await p.textContent("#mModeHint")),"depth mode: no color key and no zoom-in message");
  ok(await p.evaluate(()=>JSON.parse(localStorage.getItem("tb-map")).mode==="depth"),"mode remembered");
  await p.screenshot({path:OUT+"/map-depth.png"});
  const want=await p.evaluate(()=>{const b=MAP.getBounds();return Offline.urls([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],Math.floor(MAP.getZoom()));});
  ok(nceiUrls.length>0&&nceiUrls.some(u=>want.includes(u)),"offline save asks for the same depth pieces the map uses");
  // chart-style depth lines with feet labels when zoomed in
  await p.evaluate(()=>MAP.jumpTo({center:[-97.045,27.835],zoom:15.6}));await p.waitForTimeout(3000);
  const dl=await p.evaluate(()=>{const f=MAP.getSource("depthlines")._data;const fs=(f&&f.features)||[];return {n:fs.length,ds:[...new Set(fs.map(x=>x.properties.d))].sort((a,b)=>a-b),vis:MAP.getLayoutProperty("depthlines-label","visibility")};});
  console.log("depth lines",JSON.stringify(dl).slice(0,200));
  ok((calls.raw||0)>0&&dl.n>10&&dl.ds.length>5&&dl.vis==="visible","depth lines with feet numbers at zoom 15 ("+dl.n+" lines)");
  const hint=await p.textContent("#mModeHint");console.log("hint:",hint);
  ok(/Depth in feet right now · tide/.test(hint),"depth lines follow the tide right now");
  ok(/channel surveyed Nov 19/.test(hint),"hint names the Army Corps channel survey in view");
  const chk=await p.evaluate(()=>{const inBox=([x,y])=>x>-97.047&&x<-97.043&&y>27.8335&&y<27.8365;
    return {chan:MAP.queryRenderedFeatures({layers:["chan-line"]}).length,leak:MAP.getSource("depthlines")._data.features.some(f=>f.geometry.coordinates.some(inBox)),labels:MAP.getSource("channellabels")._data.features.map(f=>f.properties.c)};});
  console.log("channel",JSON.stringify(chk));
  ok(chk.chan>0&&!chk.leak,"Army Corps survey lines replace the general lines inside the channel");
  ok(chk.labels.length===2&&chk.labels[0]>20,"channel numbers include the tide ("+chk.labels.join(", ")+" ft)");
  const dh=await p.evaluate(()=>Depth.at(27.8345,-97.0450).then(d=>d.html));
  ok(/Army Corps channel survey, Nov 19, 2026/.test(dh)&&/now/.test(dh)&&/20 ft at low tide/.test(dh),"card depth in the channel comes from the survey plus the tide");
  const dg=await p.evaluate(()=>Depth.at(27.838,-97.0455).then(d=>d.html));
  ok(/now/.test(dg)&&/at average sea level; water/.test(dg),"card depth elsewhere is adjusted for the tide");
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
  ok(/Live cams/.test(await p.textContent(".sheet")),"live cams can be turned off in More");
  await p.click(".sheet [data-close]");
  await p.click("#mModes [data-m=fish]");
  // Live cams: camera symbols on the map, a badge on piers and jetties that have one, and the feed plays inside the app
  await p.waitForFunction(()=>MAP.getSource("cams")&&MAP.getSource("cams")._data.features&&MAP.getSource("cams")._data.features.length>5,null,{timeout:8000}).catch(()=>{});
  const cm=await p.evaluate(()=>({n:MAP.getSource("cams")._data.features.length,merged:MAP.getSource("cams")._data.features.filter(f=>f.properties.merged).map(f=>f.properties.id),
    badged:MAP.getSource("places")._data.features.filter(f=>f.properties.cam).map(f=>f.properties.n),vis:MAP.getLayoutProperty("cams-icon","visibility"),badge:MAP.getLayoutProperty("places-cam","visibility")}));
  console.log("cams",JSON.stringify(cm));
  ok(cm.n>=8&&cm.vis!=="none","live cams show on the map ("+cm.n+")");
  ok(cm.badged.some(n=>/Packery/.test(n))&&cm.badged.some(n=>/Pleasure Pier/.test(n))&&cm.merged.length===cm.badged.length&&cm.badge!=="none","piers and jetties with a camera get the camera badge");
  await p.evaluate(()=>MAP.jumpTo({center:[-97.207,27.607],zoom:13}));await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>MAP.queryRenderedFeatures({layers:["cams-icon"]}).length)>=2&&await p.evaluate(()=>MAP.queryRenderedFeatures({layers:["places-cam"]}).length)>=1,"camera symbols and the badge are drawn on the map");
  await p.screenshot({path:OUT+"/cam-map.png"});
  await p.evaluate(()=>{MAP.jumpTo({center:[-97.2005,27.6145],zoom:14});spotCard({lat:27.6146,lng:-97.2004});});await p.waitForTimeout(1500);
  ok(/Watch live/.test(await p.textContent("#cCam"))&&/Packery/.test(await p.textContent("#cCam")),"a spot with a camera nearby says Watch live");
  await p.screenshot({path:OUT+"/cam-card.png"});
  await p.click("#cCam .camrow");await p.waitForSelector(".campage iframe");await p.waitForTimeout(600);
  const yt=await p.getAttribute(".campage iframe","src");
  ok(/youtube-nocookie\.com\/embed\/[\w-]{11}\?autoplay=1&mute=1&playsinline=1/.test(yt)&&/Packery Channel/.test(await p.textContent(".campage")),"tapping it plays the live stream inside the app");
  await p.screenshot({path:OUT+"/cam-live.png"});
  await p.evaluate(()=>document.querySelector(".sheet").dispatchEvent(new MouseEvent("click",{bubbles:true})));await p.waitForTimeout(500);
  ok(await p.locator(".campage").count()===0,"the camera closes like any other sheet");
  ok(await p.evaluate(()=>!camById("galv-61")),"cameras whose owner only lets them play on their own site are left out");
  // Ozolio cameras are asked first, so one that isn't streaming says so instead of spinning forever
  await p.evaluate(()=>camSheet(Object.assign({},camById("np-seawall"),{live:true})));await p.waitForSelector(".campage .camoff",{timeout:5000}).catch(()=>{});
  ok(/Offline right now/.test(await p.textContent(".campage"))&&/isn't sending video/.test(await p.textContent(".campage"))&&await p.locator(".campage iframe").count()===0&&/Offline/.test(await p.textContent(".campage .livepill")),"an Ozolio camera that isn't streaming says so instead of spinning");
  await p.waitForTimeout(500);await p.screenshot({path:OUT+"/cam-down.png"});
  await p.click(".campage .camclose");await p.waitForTimeout(500);
  ok(await p.locator(".campage").count()===0,"the X closes the camera");
  await p.evaluate(()=>camSheet(Object.assign({},camById("whitecap"),{live:true})));await p.waitForSelector(".campage iframe",{timeout:5000}).catch(()=>{});
  ok(/relay\.ozolio\.com\/pub\.cgi\?cmd=iframe&oid=CID_XCLW000002D1/.test(await p.getAttribute(".campage iframe","src").catch(()=>""))&&calls.ozses>=2,"an Ozolio camera that's streaming plays");
  // turned sideways, an open camera fills the screen; everything else asks to be turned upright
  const V=devices["iPhone 13"].viewport;await p.setViewportSize({width:V.height+180,height:V.width});await p.waitForTimeout(500);
  const wide=await p.evaluate(()=>{const r=document.querySelector(".campage .camframe").getBoundingClientRect();return {cls:document.documentElement.className,w:r.width,h:r.height,iw:innerWidth,ih:innerHeight,msg:getComputedStyle(document.querySelector(".rotmsg")).display,o:screen.orientation&&screen.orientation.type};});
  console.log("sideways",JSON.stringify(wide));
  ok(/camwide/.test(wide.cls)&&wide.w>=wide.iw-2&&wide.h>=wide.ih-2&&wide.msg==="none","turned sideways, an open camera fills the screen");
  await p.screenshot({path:OUT+"/cam-sideways.png"});
  await p.evaluate(()=>document.querySelector(".sheet").dispatchEvent(new MouseEvent("click",{bubbles:true})));await p.waitForTimeout(500);
  ok(await p.evaluate(()=>getComputedStyle(document.querySelector(".rotmsg")).display)==="flex","the rest of the app asks to be turned upright");
  await p.screenshot({path:OUT+"/sideways.png"});
  await p.setViewportSize(V);await p.waitForTimeout(500);
  ok(await p.evaluate(()=>getComputedStyle(document.querySelector(".rotmsg")).display==="none"&&!/sideways|camwide/.test(document.documentElement.className)),"upright again, the app is back");
  await p.evaluate(()=>camSheet("malaquite"));await p.waitForSelector(".campage .camimg");
  ok(/nps\.gov\/webcams-pais\/camera\.jpg\?t=/.test(await p.getAttribute(".campage .camimg","src"))&&/Photo/.test(await p.textContent(".campage .livepill")),"the Park Service camera shows its latest picture");
  await p.evaluate(()=>document.querySelector(".sheet").remove());await p.waitForTimeout(400);
  await p.evaluate(()=>camSheet(Object.assign({},camById("galv-43"),{live:false,since:new Date(Date.now()-3*3600e3).toISOString()})));await p.waitForSelector(".campage .camoff");
  ok(/Offline right now/.test(await p.textContent(".campage"))&&/Last live 3 hr ago/.test(await p.textContent(".campage"))&&await p.locator(".campage iframe").count()===0,"an offline camera says so, with its last picture");
  await p.waitForTimeout(500);await p.screenshot({path:OUT+"/cam-offline.png"});
  await p.evaluate(()=>document.querySelector(".sheet").remove());await p.waitForTimeout(400);
  await p.goto("http://127.0.0.1:8767/#at-27.61460,-97.20040");await p.waitForTimeout(1500);
  ok(/Watch live/.test(await p.textContent("#spCam")),"the spot page shows the camera too");
  // the page behind an open camera stays put, and is where it was after
  await p.evaluate(()=>scrollTo(0,300));await p.waitForTimeout(200);const y0=await p.evaluate(()=>scrollY);
  await p.click("#spCam .camrow");await p.waitForSelector(".campage");await p.mouse.wheel(0,600);await p.waitForTimeout(400);
  const held=await p.evaluate(()=>({pos:document.body.style.position,top:Math.round(document.body.getBoundingClientRect().top)}));
  await p.click(".campage .camclose");await p.waitForTimeout(500);const y1=await p.evaluate(()=>scrollY);
  ok(y0>100&&held.pos==="fixed"&&held.top===-y0&&Math.abs(y1-y0)<2,"the page behind an open camera doesn't scroll ("+y0+" "+JSON.stringify(held)+" "+y1+")");
  // Today's videos: the newest video posted today from a stretch of coast, on the map and at spots there
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(1200);
  const vf=await p.evaluate(()=>MAP.getSource("vids")._data.features.map(f=>f.properties.id));
  ok(vf.includes("surfside")&&vf.includes("port-aransas")&&!vf.includes("bolivar"),"today's videos show on the map, yesterday's don't ("+vf.join(",")+")");
  await p.evaluate(()=>{closeCard();MAP.jumpTo({center:[-95.29,28.94],zoom:12});});await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>MAP.queryRenderedFeatures({layers:["vids-icon"]}).length)===1,"the video marker is drawn");
  await p.screenshot({path:OUT+"/vid-map.png"});
  await p.evaluate(()=>spotCard({lat:28.93397,lng:-95.29191}));await p.waitForTimeout(1500);
  ok(/Today's video/.test(await p.textContent("#cCam"))&&/Surfside and Freeport · 3\d min ago/.test(await p.textContent("#cCam")),"a spot near Surfside shows today's newest video");
  await p.screenshot({path:OUT+"/vid-card.png"});
  await p.click("#cCam .vidrow");await p.waitForSelector(".vidpage iframe");await p.waitForTimeout(600);
  ok(/youtube-nocookie\.com\/embed\/AAAAAAAAAA1\?autoplay=1&mute=1&playsinline=1/.test(await p.getAttribute(".vidpage iframe","src"))&&/Posted 3\d min ago by Test Angler on YouTube/.test(await p.textContent(".vidpage")),"it plays inside the app and says when it was posted");
  await p.screenshot({path:OUT+"/vid-sheet.png"});
  await p.click('.vidpick[data-k="1"]');await p.waitForTimeout(300);
  ok(/AAAAAAAAAA2/.test(await p.getAttribute(".vidpage iframe","src"))&&/Jetty Rat/.test(await p.textContent(".vidinfo")),"more from today plays the next one");
  await p.click(".vidpage .camclose");await p.waitForTimeout(500);
  await p.evaluate(()=>{closeCard();spotCard({lat:29.46,lng:-94.64});});await p.waitForTimeout(1500);
  ok(!/Today's video/.test(await p.textContent("#cCam")),"yesterday's video doesn't show");
  // a camera that's down offers today's video from that stretch of coast
  await p.evaluate(()=>{closeCard();camSheet({id:"t",t:"yt",n:"Test cam",area:"Port Aransas",lat:27.83,lng:-97.05,by:"Test",live:false});});await p.waitForTimeout(600);
  ok(/Today's video/.test(await p.textContent(".campage .camalt")),"an offline camera offers today's video nearby");
  await p.click(".campage .camalt .vidrow");await p.waitForTimeout(700);
  ok(await p.locator(".sheet .campage").count()===1&&/AAAAAAAAAA3/.test(await p.getAttribute(".vidpage iframe","src")),"and plays it in place of the camera");
  await p.click(".vidpage .camclose");await p.waitForTimeout(500);
  // Lakes and rivers: Lake Casa Blanca (Laredo) and the Rio Grande, from TPWD's lake guide (data/fw)
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(1200);
  await p.evaluate(()=>{closeCard();MAP.jumpTo({center:[-99.43,27.55],zoom:13});spotCard({lat:27.548,lng:-99.43});});await p.waitForTimeout(2500);
  const lk=(await p.textContent("#cLake").catch(()=>"")).replace(/\s+/g," ");console.log("lake card:",lk.slice(0,400));
  ok(await p.textContent("#mCard h3")==="Lake Casa Blanca","tapping a lake names it (Lake Casa Blanca)");
  ok(/On the lake/.test(lk)&&/1,680 acres/.test(lk)&&/Catfish\s*Excellent/.test(lk),"lake card: size, depth and how good each fish is (TPWD)");
  ok(/water turbid 3\/10/.test(lk)&&await p.locator("#cLake .clr.c3").count()===1,"lake card: TPWD clarity with its 1-10 rating (turbid 3/10)");
  ok(/Special limits here/.test(lk)&&/Black bass: For largemouth bass, minimum length 18 inches/.test(lk),"lake card: the lake's own limits that differ from statewide (largemouth 18 in)");
  ok(/Get on the water: Lake Casa Blanca State Park/.test(lk)&&/Stocked in 20\d\d: [\d,]+ /.test(lk),"lake card: where to get on the water and recent stocking");
  ok(await p.evaluate(()=>MAP.getSource("lakehl")._data.geometry&&MAP.getSource("lakehl")._data.geometry.type==="Polygon"),"the lake's outline is drawn on the map");
  ok(/^For largemouth bass, minimum length 18 inches\. Daily bag for all black bass species is 5/.test(await p.evaluate(async()=>lakeLimitFor(await fwLake("casa_blanca"),"Largemouth bass")))
    &&await p.evaluate(async()=>lakeLimitFor(await fwLake("casa_blanca"),"Channel catfish"))===null,"a fish's limit on this lake replaces the statewide one only where it differs");
  const cf=await p.textContent("#cFish").catch(()=>"");ok(!/Largemouth/.test(cf)||/Special here: For largemouth bass, minimum length 18 inches/.test(cf),"what's caught: largemouth shows this lake's limit");
  await p.evaluate(()=>{$("#mCard").classList.add("tall");const el=$("#cLake");$("#mCard").scrollTop=el.offsetTop-70;});await p.waitForTimeout(400);
  await p.screenshot({path:OUT+"/lake-card.png"});
  await p.click("#cLake .lakebtn");await p.waitForSelector(".lakepage");await p.waitForTimeout(700);
  const lp=(await p.textContent(".lakepage")).replace(/\s+/g," ");
  ok(/How the fishing is/.test(lp)&&/Where they hold/.test(lp)&&/How to catch them/.test(lp)&&/rip rap along the dam/.test(lp),"lake page: ratings, cover and tips from TPWD biologists");
  ok(/Black bass: special limit/.test(lp)&&/Statewide: For largemouth and smallmouth bass, minimum length 14 inches/.test(lp)&&/Every other fish: statewide limits/.test(lp),"lake page: special limits next to the statewide ones");
  ok(/Lake records/.test(lp)&&/14\.79 lb/.test(lp)&&/Where to get on the water/.test(lp)&&/ADA-accessible fishing pier/.test(lp),"lake page: records and access points");
  ok(/27\.539/.test(await p.getAttribute(".lakepage .accs a.btn","href")||""),"lake page: directions to the state park");
  await p.screenshot({path:OUT+"/lake-sheet.png"});
  await p.evaluate(()=>document.querySelector(".lakepage").scrollTop=1400);await p.waitForTimeout(300);await p.screenshot({path:OUT+"/lake-sheet2.png"});
  await p.click(".lakepage .camclose");await p.waitForTimeout(500);
  await p.evaluate(()=>{closeCard();spotCard({lat:27.5385,lng:-99.4525});});await p.waitForTimeout(1800);
  ok(await p.textContent("#mCard h3")==="Lake Casa Blanca"&&/Shore of the lake/.test(await p.textContent("#cLake")),"tapping the bank still shows the lake");
  // inland the elevation model gives the water's surface, not its depth: say what we know instead of "dry land"
  const land=r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({name:"Pixel",value:"134.2"})});
  await p.route(/gis\.ngdc\.noaa\.gov.*identify/,land);
  await p.evaluate(()=>{closeCard();spotCard({lat:27.5483,lng:-99.4302});});await p.waitForTimeout(1800);
  const ld=await p.textContent("#cDepth");ok(/Up to 36 ft/.test(ld)&&!/Dry land/.test(ld),"lake depth: deepest spot from TPWD when there's no depth map ("+ld.replace(/\s+/g," ").trim().slice(0,60)+")");
  const rg=await p.evaluate(async()=>{const c=await fwCell("27.5_-99.5");const r=c.find(s=>s.n==="Rio Grande");return r.l[0][Math.floor(r.l[0].length/2)];});
  await p.evaluate(([x,y])=>{closeCard();MAP.jumpTo({center:[x,y],zoom:13});spotCard({lat:y+0.0008,lng:x});},rg);await p.waitForTimeout(1800);
  ok(await p.textContent("#mCard h3")==="Rio Grande"&&/River/.test(await p.textContent("#cLake")),"tapping a river names it (Rio Grande)");
  ok(/River depth isn't mapped/.test(await p.textContent("#cDepth")),"river depth: no false \"dry land\" on a river");
  ok(await p.evaluate(()=>sameRiver("Rio Grande at Laredo, TX","Rio Grande")&&sameRiver("Guadalupe Rv at Comfort, TX","Guadalupe River")&&!sameRiver("Zacate Ck at Laredo, TX","Rio Grande")),"a gauge counts for a river only when it's on that river");
  // a gauge in the recorded flow records: a reading under its usual low for the month, and one at its middle
  const FL=(()=>{const dir=path.join(FIX,"fw/flow");const f=fs.readdirSync(dir)[0],j=JSON.parse(fs.readFileSync(path.join(dir,f),"utf8"));const m=new Date(FIXT||Date.now()).getMonth();
    const [site,rows]=Object.entries(j).find(([k,r])=>r[m]&&r[m][0]>2);return {site,low:rows[m][0]*0.8,mid:rows[m][2]};})();
  const fw=await p.evaluate(async F=>{const d=document.createElement("div");d.innerHTML=`<span class="floww" data-site="USGS-${F.site}" data-v="${F.low}"></span><span class="floww" data-site="USGS-${F.site}" data-v="${F.mid}"></span>`;document.body.appendChild(d);fillFlowWords(d);await new Promise(r=>setTimeout(r,600));const t=[...d.children].map(x=>x.textContent);d.remove();return t;},FL);
  ok(/^(very )?low for [A-Z][a-z]{2}$/.test(fw[0])&&/^normal for [A-Z][a-z]{2}$/.test(fw[1]),"river flow: low, normal or high for the month from USGS records ("+fw.join(" | ")+")");
  await p.screenshot({path:OUT+"/river-card.png"});
  await p.unroute(/gis\.ngdc\.noaa\.gov.*identify/,land);
  // TPWD places: a state park fishing pier, a trout pond with its stocking dates, a fish attractor
  ok(await p.evaluate(()=>(PLACES||[]).some(x=>x.k==="pier"&&/Lake Casa Blanca/.test(x.n))),"state park fishing piers are on the map");
  await p.evaluate(()=>{closeCard();const x=PLACES.find(q=>q.k==="stocked");MAP.jumpTo({center:[x.lng,x.lat],zoom:14});spotCard({lat:x.lat,lng:x.lng,place:x});});await p.waitForTimeout(1500);
  ok(/Rainbow trout stocking: [A-Z][a-z]{2} \d+|Trout stocked/.test(await p.textContent("#mCard .cplace")),"a trout pond shows its stocking dates");
  await p.screenshot({path:OUT+"/trout-card.png"});
  await p.evaluate(()=>{closeCard();const x=PLACES.find(q=>q.k==="attractor");MAP.jumpTo({center:[x.lng,x.lat],zoom:15});});await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>MAP.queryRenderedFeatures({layers:["fa-dot"]}).length)>=1,"fish attractors show as dots when zoomed in");
  await p.evaluate(()=>{const x=PLACES.find(q=>q.k==="attractor");spotCard({lat:x.lat,lng:x.lng,place:x});});await p.waitForTimeout(1200);
  ok(/Fish attractor/.test(await p.textContent("#mCard h3"))&&/Sunk by TPWD/.test(await p.textContent("#mCard .cplace")),"a fish attractor says what it is and who put it there");
  await p.evaluate(()=>closeCard());await p.click("#mSearch");await p.fill("#qIn","casa blanca");await p.waitForTimeout(600);
  ok(await p.locator('#qList [data-lakeid="casa_blanca"]').count()===1,"search finds a lake by name");
  await p.click('#qList [data-lakeid="casa_blanca"]');await p.waitForSelector(".lakepage");await p.waitForTimeout(400);
  ok(/Lake Casa Blanca/.test(await p.textContent(".lakepage h3")),"and opens its page");await p.click(".lakepage .camclose");await p.waitForTimeout(400);
  await p.goto("http://127.0.0.1:8767/#map");await p.waitForTimeout(800);await p.evaluate(()=>{closeCard();MAP.jumpTo({center:[-97.06,27.83],zoom:11});});
  // Should I go? tab replaces Crew
  ok(await p.locator('.tabs a[data-p="go"]').count()===1&&await p.locator('.tabs a[data-p="crew"]').count()===0,"Go tab replaces the Crew tab");
  await p.goto("http://127.0.0.1:8767/#go");await p.waitForTimeout(3000);await p.click('#goDay [data-d="0"]');await p.waitForTimeout(500);
  const go=await p.textContent("#p-go");
  ok(/Should I go\?/.test(go)&&await p.locator("#p-go .gorow").count()===3&&await p.locator("#p-go .verdict.v-go, #p-go .verdict.v-maybe, #p-go .verdict.v-skip").count()===3,"each saved spot gets Go, Maybe or Skip");
  ok(/best \d/.test(go)&&await p.locator("#p-go .chip.water").count()>=3,"each spot shows its best window, the surf or chop in words, and clarity");
  ok(await p.locator("#p-go .chip.water b").count()>=1&&/\d+\/10/.test(await p.textContent("#p-go .chip.water b")),"Go tab: clarity chip shows its 1-10 rating");
  ok(/What's biting now/.test(go)&&await p.locator("#p-go #goBite [data-sp]").count()>3,"what's biting now lists fish");
  await p.screenshot({path:OUT+"/go.png",fullPage:true});
  ok(await p.locator("#goDay [data-d]").count()===7&&await p.locator("#goDay .vdot.v-go, #goDay .vdot.v-maybe, #goDay .vdot.v-skip").count()>=2,"a week of days to pick from, each with its best rating");
  ok(await p.locator("#p-go .chip.tide").count()>=1&&/(Strong incoming|Strong outgoing|Incoming|Outgoing|Slack) tide/.test(await p.textContent("#p-go"))&&await p.locator("#p-go .gotide i").count()>3,"tide in plain words, and tide arrows by hour");
  await p.click("#goHelp");await p.waitForSelector(".goinfo");await p.waitForTimeout(400);
  ok(/Major solunar period/.test(await p.textContent(".goinfo"))&&/Minor solunar period/.test(await p.textContent(".goinfo"))&&/Slack tide/.test(await p.textContent(".goinfo")),"what these mean: solunar, tides, wind, surf");
  await p.screenshot({path:OUT+"/go-help.png"});await p.mouse.click(195,30);await p.waitForTimeout(500);
  await p.click('#goDay [data-d="1"]');await p.waitForTimeout(800);
  ok(await p.getAttribute('#goDay [data-d="1"]',"aria-pressed")==="true"&&await p.locator("#p-go .gorow .verdict.v-go, #p-go .gorow .verdict.v-maybe, #p-go .gorow .verdict.v-skip").count()===3,"tomorrow's ratings");
  await p.goto("http://127.0.0.1:8767/#me");await p.waitForTimeout(500);
  ok(await p.locator('#p-me a[href="#crew"]').count()===1,"crew is still reachable from Me");
  // Boat and kayak
  await p.click('#mCraft [data-k="kayak"]');await p.waitForTimeout(400);
  ok(await p.getAttribute('#mCraft [data-k="kayak"]',"aria-pressed")==="true","Me: pick Kayak");
  await p.screenshot({path:OUT+"/me-kayak.png"});
  await p.goto("http://127.0.0.1:8767/#spot-"+salt);await p.waitForTimeout(3000);
  const kb=await p.textContent("#spBoat").catch(()=>"");console.log("kayak:",kb.replace(/\s+/g," ").slice(0,400));
  ok(/(Good to launch|Use caution|Stay in)/.test(kb)&&/NWS Coastal Waters Forecast/.test(kb)&&/knots|kt/.test(kb),"spot: kayak launch check from the NWS marine forecast");
  ok(/Nearest boat ramps/.test(kb),"spot: nearest boat ramps");
  await p.screenshot({path:OUT+"/spot-kayak.png",fullPage:true});
  await p.click(".launch .placerow");await p.waitForTimeout(1200);
  const rp=await p.textContent("#p-spot");console.log("ramp:",rp.replace(/\s+/g," ").slice(0,200));
  ok(/Boat ramp/.test(rp)&&/(Free|\$\d+) ramp|parking|Restrooms/.test(rp)&&/Kayak: on the water/i.test(rp),"ramp page: fee, parking and the launch check");
  await p.screenshot({path:OUT+"/ramp.png"});
  await p.goto("http://127.0.0.1:8767/#go");await p.waitForTimeout(3000);await p.click('#goDay [data-d="0"]');await p.waitForTimeout(500);
  ok(await p.locator("#goMode [data-m]").count()===2&&await p.getAttribute('#goMode [data-m="kayak"]',"aria-pressed")==="true"&&/Kayak: best launch|Stay in/.test(await p.textContent("#goBest")),"Go: rates the days for the kayak");
  await p.screenshot({path:OUT+"/go-kayak.png",fullPage:true});
  await p.click('#goMode [data-m="shore"]');await p.waitForTimeout(400);
  ok(/Best bet|Rough day/.test(await p.textContent("#goBest")),"Go: switch back to shore");
  await p.goto("http://127.0.0.1:8767/#me");await p.waitForTimeout(400);await p.click('#mCraft [data-k=""]');await p.waitForTimeout(300);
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
