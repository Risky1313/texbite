// Phase 1 screens against real recorded responses (tests/fixtures, refreshed by the GitHub Action).
// Run from the repo root: node tests/phase1.e2e.js   (writes screenshots to tests/shots/)
const {chromium,devices}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FIX=path.join(__dirname,"fixtures"),OUT=path.join(__dirname,"shots","review");fs.mkdirSync(OUT,{recursive:true});
const fx=n=>{const f=JSON.parse(fs.readFileSync(path.join(FIX,n+".json"),"utf8"));return {status:f.status,body:f.body,contentType:"application/json",headers:{"access-control-allow-origin":"*"}};};
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end("window.FIREBASE_CONFIG=null;");}
  let f=path.join(ROOT,p);if(p==="/data/places.json"&&!fs.existsSync(f))f=path.join(FIX,"places-sample.json");
  if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".css":"text/css",".svg":"image/svg+xml"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8768);
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{
  const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"]});
  const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,timezoneId:"America/Chicago",geolocation:{latitude:27.84,longitude:-97.07},permissions:["geolocation"]});await c.clock.setSystemTime(new Date(Date.parse(JSON.parse(fs.readFileSync(path.join(FIX,"noaa-wind.json"),"utf8")).fetched)+5*60e3));
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
  const calls={};
  if(!process.env.FONTS)await p.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await p.route(/server\.arcgisonline\.com|tile\.openstreetmap\.org|basemap\.nationalmap|mesonet\.agron|tpwd\.texas\.gov/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  await p.route(/gis\.charttools\.noaa\.gov/,r=>{calls.depth=(calls.depth||0)+1;r.fulfill({body:PNG,contentType:"image/png"});});
  await p.route(/tiles\.openfreemap\.org/,r=>r.fulfill({status:404,body:""}));
  await p.route(/api\.tidesandcurrents\.noaa\.gov/,r=>{const u=r.request().url();const k=/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure";calls[k]=(calls[k]||0)+1;r.fulfill(fx(k));});
  await p.route(/marine-api\.open-meteo\.com/,r=>{calls.marine=1;r.fulfill(fx("openmeteo-marine"));});
  await p.route(/\/\/api\.open-meteo\.com/,r=>{calls.forecast=1;r.fulfill(fx("openmeteo-forecast"));});
  await p.route(/api\.weather\.gov/,r=>{const U=r.request().url();if(/SRF\/locations\/CRP/.test(U))return r.fulfill(fx("nws-srf-list"));if(/SRF\/locations/.test(U))return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{\"@graph\":[]}"});if(/\/products\//.test(U))return r.fulfill(fx("nws-srf"));calls.alerts=1;r.fulfill(fx("nws-alerts"));});
  await p.route(/api\.waterdata\.usgs\.gov.*latest-continuous/,r=>{calls.usgs=1;r.fulfill(fx("usgs-ogc-latest"));});
  await p.route(/api\.waterdata\.usgs\.gov.*monitoring-locations/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({properties:{monitoring_location_name:"Colorado Rv at Lago Vista"}})}));

  const shot=async(n,full)=>{await p.waitForTimeout(1800);await p.screenshot({path:OUT+"/"+n+".png",fullPage:!!full});};
  const go=async h=>{await p.goto("http://127.0.0.1:8768/"+h);};
  await go("#today");await shot("01-today-empty",true);
  await go("#map");await p.waitForTimeout(2500);await shot("02-map-first");
  await p.evaluate(()=>MAP.jumpTo({center:[-97.1,27.75],zoom:11}));await shot("03-map-z11");
  await p.evaluate(()=>MAP.jumpTo({center:[-97.3,28.2],zoom:8}));await shot("04-map-z8");
  await p.evaluate(()=>MAP.jumpTo({center:[-99,31],zoom:5.5}));await shot("05-map-texas");
  await p.click("#mMore");await p.waitForTimeout(600);await shot("06-sheet",true);
  await p.keyboard.press("Escape");await p.evaluate(()=>document.querySelectorAll(".sheet").forEach(x=>x.remove()));
  const pl=await p.evaluate(()=>loadPlaces().then(l=>l.find(x=>/Bob Hall/.test(x.n)).id));
  await go("#place-"+pl);await shot("07-place",true);
  await go("#at-30.42,-97.92");await shot("08-pin-lake",true);
  await go("#at-31.5,-100.4");await shot("09-pin-dry",true);
  await p.evaluate(()=>{BE.addSpot({name:"Port Aransas jetty",lat:27.836,lng:-97.05,type:"jetty",notes:"North jetty"});});
  await go("#today");await shot("10-today-spot",true);
  await go("#catches");await shot("11-catches",true);
  await go("#crew");await shot("12-crew",true);
  await go("#me");await shot("13-me",true);
  await go("#map");await p.waitForTimeout(1500);await p.evaluate(()=>{MAP.jumpTo({center:[-97.05,27.836],zoom:13});});await p.waitForTimeout(800);await p.mouse.click(195,420);await shot("14-card");
  await p.route(/api\.inaturalist\.org/,r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(/observations\?/.test(r.request().url())?{total_results:23,results:[{observed_on:"2026-11-28",place_guess:"Port Aransas, TX, USA",photos:[]},{observed_on:"2026-11-14",place_guess:"Mustang Island, TX",photos:[]}]}:{results:[]})}));
  await p.evaluate(()=>speciesSheet("Red drum (redfish)"));await p.waitForTimeout(4000);await shot("19-fish-top");
  await p.evaluate(()=>{const c=document.querySelector(".sheet .card");c.scrollTop=c.scrollHeight*0.45;});await shot("20-fish-mid");
  await p.evaluate(()=>{const c=document.querySelector(".sheet .card");c.scrollTop=c.scrollHeight;});await shot("21-fish-end");
  await p.evaluate(()=>document.querySelectorAll(".sheet").forEach(x=>x.remove()));
  ok(await p.locator(".shx").count()===1&&await p.locator(".sheet").count()===0,"closing sheet slides away and is no longer found");await p.waitForTimeout(500);
  ok(await p.locator(".shx").count()===0,"closed sheet is gone after its slide");
  await go("#at-30.42,-97.92");await p.waitForTimeout(2500);await shot("22-lake-spot",true);
  await go("#go");await p.waitForTimeout(3500);await shot("23-go",true);
  await p.click("#goHelp");await p.waitForTimeout(700);await shot("24-go-help");await p.evaluate(()=>{const c=document.querySelector(".sheet .card");c.scrollTop=c.scrollHeight;});await shot("25-go-help-end");
  await p.evaluate(()=>document.querySelectorAll(".sheet").forEach(x=>x.remove()));
  console.log("errors",JSON.stringify(errs));
  const d=await b.newContext({viewport:{width:1280,height:860},colorScheme:"dark",timezoneId:"America/Chicago"});const q=await d.newPage();
  for(const [re,f] of [[/server\.arcgisonline\.com|tile\.openstreetmap\.org|gis\.charttools|basemap|mesonet|tpwd/,r=>r.fulfill({body:PNG,contentType:"image/png"})],[process.env.FONTS?/openfreemap/:/gstatic|fonts\.googleapis|openfreemap/,r=>r.abort()]])await q.route(re,f);
  await q.goto("http://127.0.0.1:8768/#today");await q.waitForTimeout(1500);await q.screenshot({path:OUT+"/15-desktop-dark.png"});
  const m=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,colorScheme:"dark",timezoneId:"America/Chicago"});const r=await m.newPage();
  for(const [re,f] of [[/server\.arcgisonline\.com|tile\.openstreetmap\.org|gis\.|basemap|mesonet|tpwd/,r=>r.fulfill({body:PNG,contentType:"image/png"})],[/openfreemap/,r=>r.abort()],[/api\.tidesandcurrents\.noaa\.gov/,rr=>{const u=rr.request().url();rr.fulfill(fx(/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure"));}],[/marine-api\.open-meteo/,rr=>rr.fulfill(fx("openmeteo-marine"))],[/\/\/api\.open-meteo/,rr=>rr.fulfill(fx("openmeteo-forecast"))],[/api\.weather\.gov/,rr=>rr.fulfill(fx("nws-alerts"))]])await r.route(re,f);
  await r.goto("http://127.0.0.1:8768/#today");await r.evaluate(()=>{BE.addSpot({name:"Port Aransas jetty",lat:27.836,lng:-97.05,type:"jetty",notes:"North jetty"});});await r.waitForTimeout(2500);await r.screenshot({path:OUT+"/17-dark-today.png",fullPage:true});
  await r.goto("http://127.0.0.1:8768/#map");await r.waitForTimeout(2500);await r.screenshot({path:OUT+"/18-dark-map.png"});
  await q.goto("http://127.0.0.1:8768/#map");await q.waitForTimeout(2500);await q.screenshot({path:OUT+"/16-desktop-map.png"});
  await b.close();srv.close();
})();
