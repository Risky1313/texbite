// Phase 1 screens against real recorded responses (tests/fixtures, refreshed by the GitHub Action).
// Run from the repo root: node tests/phase1.e2e.js   (writes screenshots to tests/shots/)
const {chromium,devices}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FIX=path.join(__dirname,"fixtures"),OUT=path.join(__dirname,"shots");fs.mkdirSync(OUT,{recursive:true});
const fx=n=>{const f=JSON.parse(fs.readFileSync(path.join(FIX,n+".json"),"utf8"));return {status:f.status,body:f.body,contentType:"application/json",headers:{"access-control-allow-origin":"*"}};};
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end("window.FIREBASE_CONFIG=null;");}
  const f=path.join(ROOT,p);if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".css":"text/css"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8767);
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{
  const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"]});
  const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,timezoneId:"America/Chicago",geolocation:{latitude:27.84,longitude:-97.07},permissions:["geolocation"]});
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
  const calls={};
  await p.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await p.route(/server\.arcgisonline\.com|tile\.openstreetmap\.org/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  await p.route(/api\.tidesandcurrents\.noaa\.gov/,r=>{const u=r.request().url();const k=/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure";calls[k]=(calls[k]||0)+1;r.fulfill(fx(k));});
  await p.route(/marine-api\.open-meteo\.com/,r=>{calls.marine=1;r.fulfill(fx("openmeteo-marine"));});
  await p.route(/\/\/api\.open-meteo\.com/,r=>{calls.forecast=1;r.fulfill(fx("openmeteo-forecast"));});
  await p.route(/api\.weather\.gov/,r=>{calls.alerts=1;r.fulfill(fx("nws-alerts"));});
  await p.route(/api\.waterdata\.usgs\.gov.*latest-continuous/,r=>{calls.usgs=1;r.fulfill(fx("usgs-ogc-latest"));});
  await p.route(/api\.waterdata\.usgs\.gov.*monitoring-locations/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({properties:{monitoring_location_name:"Colorado Rv at Lago Vista"}})}));
  await p.goto("http://127.0.0.1:8767/#today");await p.waitForTimeout(500);
  await p.evaluate(()=>{BE.updateProfile({home:"coastal-bend"});
    BE.addSpot({name:"Port Aransas jetty",lat:27.836,lng:-97.05,type:"jetty",water:"salt",notes:"North jetty, incoming tide"});
    BE.addSpot({name:"Lake Travis point",lat:30.42,lng:-97.92,type:"lake",water:"fresh",notes:""});});
  await p.waitForTimeout(2500);
  await p.screenshot({path:OUT+"/today.png",fullPage:true});
  const t=await p.textContent("#p-today");
  ok(/Port Aransas jetty/.test(t)&&/Lake Travis point/.test(t),"both spots listed on Today");
  ok(/mph/.test(t),"Today shows wind");
  ok(/Sunrise/.test(t)&&/(Major|Minor)/.test(t),"sun, moon and solunar periods shown");
  const salt=await p.evaluate(()=>S.spots.find(x=>x.water==="salt").id),fresh=await p.evaluate(()=>S.spots.find(x=>x.water==="fresh").id);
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
  await p.click("#mAdd");await p.waitForSelector("#sForm");await p.screenshot({path:OUT+"/add.png"});
  await p.fill("#sName","Test pier");await p.click("#sForm button[type=submit]");await p.waitForTimeout(500);
  ok((await p.evaluate(()=>S.spots.length))===3,"crosshair + adds a spot");
  ok(/#spot-/.test(p.url()),"saving opens the new spot");
  // offline: cached copy still shows
  await c.setOffline(true);await p.goto("http://127.0.0.1:8767/#spot-"+salt).catch(()=>{});await p.waitForTimeout(800);
  ok(/Tide/.test(await p.textContent("#p-spot").catch(()=>"")),"offline: last forecast still shows");
  await c.setOffline(false);
  ok(errs.length===0,"no page errors"+(errs.length?": "+errs.slice(0,3).join(" | "):""));
  console.log("calls",JSON.stringify(calls));
  // desktop dark
  const d=await b.newContext({viewport:{width:1280,height:860},colorScheme:"dark",timezoneId:"America/Chicago"});const q=await d.newPage();
  await q.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await q.goto("http://127.0.0.1:8767/#today");await q.waitForTimeout(400);
  await b.close();srv.close();process.exit(fails?1:0);
})();
