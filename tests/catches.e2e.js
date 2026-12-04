// Catch log screens on a phone, device-only mode, with recorded NOAA/Open-Meteo responses.
// Run from the repo root: node tests/catches.e2e.js   (screenshots in tests/shots/catches/)
const {chromium,devices}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FIX=path.join(__dirname,"fixtures"),OUT=path.join(__dirname,"shots","catches");fs.mkdirSync(OUT,{recursive:true});
// Tide fixtures cover one recorded day: move them so their midday lands 2 hours ago (local time), so the
// catch logged "2 hours ago" is always inside the curve, whatever time the tests run
// and run the app at the time the live readings were recorded, so "latest reading" checks don't go stale
const NOW=Date.parse(JSON.parse(fs.readFileSync(path.join(FIX,"noaa-wind.json"),"utf8")).fetched)+5*60e3||Date.now();
const shiftDays=body=>{const m=String(body).match(/"t"\s*:\s*"(\d{4}-\d{2}-\d{2})/);if(!m)return body;
  const loc=new Date(new Date(NOW-2*3600e3).toLocaleString("en-US",{timeZone:"America/Chicago"}));
  const target=Date.UTC(loc.getFullYear(),loc.getMonth(),loc.getDate(),loc.getHours(),loc.getMinutes()),noon=Date.parse(m[1]+"T12:00Z");
  const k=Math.round((target-noon)/18e5)*18e5;
  return String(body).replace(/"t"\s*:\s*"(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/g,(x,d,h)=>'"t":"'+new Date(Date.parse(d+"T"+h+"Z")+k).toISOString().slice(0,16).replace("T"," "));};
const fx=n=>{const f=JSON.parse(fs.readFileSync(path.join(FIX,n+".json"),"utf8"));return {status:f.status,body:/noaa-pred/.test(n)?shiftDays(typeof f.body==="string"?f.body:JSON.stringify(f.body)):f.body,contentType:"application/json",headers:{"access-control-allow-origin":"*"}};};
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end("window.FIREBASE_CONFIG=null;");}
  let f=path.join(ROOT,p);if(p==="/data/places.json")f=path.join(FIX,"places-sample.json");
  if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".css":"text/css",".svg":"image/svg+xml"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8770);
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{
  const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"]});
  const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:2,timezoneId:"America/Chicago",geolocation:{latitude:27.84,longitude:-97.07},permissions:["geolocation"]});
  await c.clock.setSystemTime(new Date(NOW));
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
  const calls={};
  await p.route(/gstatic|fonts\.googleapis/,r=>r.abort());
  await p.route(/server\.arcgisonline\.com|tile\.openstreetmap\.org|basemap\.nationalmap|mesonet\.agron|tpwd\.texas\.gov/,r=>r.fulfill({body:PNG,contentType:"image/png"}));
  await p.route(/gis\.charttools\.noaa\.gov/,r=>{calls.depth=(calls.depth||0)+1;r.fulfill({body:PNG,contentType:"image/png"});});
  await p.route(/tiles\.openfreemap\.org/,r=>r.fulfill({status:404,body:""}));
  await p.route(/gis\.ngdc\.noaa\.gov|api\.inaturalist\.org/,r=>r.fulfill(/identify|inaturalist/.test(r.request().url())?{status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:/inaturalist/.test(r.request().url())?'{"results":[]}':'{"value":"-2.1"}'}:{body:PNG,contentType:"image/png",headers:{"access-control-allow-origin":"*"}}));
  await p.route(/api\.tidesandcurrents\.noaa\.gov/,r=>{const u=r.request().url();const k=/interval=hilo/.test(u)?"noaa-predictions-hilo":/product=predictions/.test(u)?"noaa-predictions-30":/water_level/.test(u)?"noaa-water-level":/product=wind/.test(u)?"noaa-wind":/water_temperature/.test(u)?"noaa-water-temp":"noaa-pressure";calls[k]=(calls[k]||0)+1;r.fulfill(fx(k));});
  await p.route(/marine-api\.open-meteo\.com/,r=>{calls.marine=1;r.fulfill(fx("openmeteo-marine"));});
  await p.route(/\/\/api\.open-meteo\.com/,r=>{calls.forecast=1;r.fulfill(fx("openmeteo-forecast"));});
  await p.route(/api\.weather\.gov/,r=>{calls.alerts=1;r.fulfill(fx("nws-alerts"));});
  await p.route(/api\.waterdata\.usgs\.gov.*latest-continuous/,r=>{calls.usgs=1;r.fulfill(fx("usgs-ogc-latest"));});
  await p.route(/api\.waterdata\.usgs\.gov.*monitoring-locations/,r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({properties:{monitoring_location_name:"Colorado Rv at Lago Vista"}})}));

  p.on("dialog",d=>d.accept());
  const U="http://127.0.0.1:8770/";
  const img=await p.screenshot({type:"jpeg"});fs.writeFileSync(OUT+"/fish.jpg",img);
  await p.goto(U+"#catches");await p.waitForTimeout(600);
  ok(/No catches yet/.test(await p.textContent("#p-catches")),"empty catch log explains what to do");
  await p.click("#cAdd");await p.waitForSelector("#kForm");await p.waitForTimeout(1200);
  ok(/mi from|At |Near|GPS/.test(await p.textContent("#kWhereNote")),"new catch starts at your GPS location");
  await p.screenshot({path:OUT+"/log-empty.png",fullPage:true});
  await p.click("#kForm button[type=submit]");
  ok(/Pick the species/.test(await p.textContent("#kErr")),"species is required, with a clear message");
  await p.selectOption("#kSpecies","Red drum (redfish)");
  await p.fill("#kLen","18");await p.waitForTimeout(400);
  ok(/Under the 20 in minimum/.test(await p.textContent("#kLimit")),"catch form: warns a 18 in red drum is under the TPWD minimum");
  await p.fill("#kLen","30");await p.waitForTimeout(300);
  ok(/Over the 28 in maximum/.test(await p.textContent("#kLimit")),"catch form: warns a 30 in red drum is over the slot");
  await p.fill("#kLen","24.5");await p.fill("#kBait","Live shrimp");
  await p.waitForTimeout(300);ok(/Within the statewide length limits/.test(await p.textContent("#kLimit")),"catch form: 24.5 in red drum is legal");
  await p.setInputFiles("#kFile",OUT+"/fish.jpg");await p.waitForTimeout(800);
  ok(await p.isVisible("#kThumb"),"photo preview shows");
  await p.screenshot({path:OUT+"/log-filled.png",fullPage:true});
  await p.click("#kForm button[type=submit]");await p.waitForTimeout(300);
  ok(/#catch-/.test(p.url()),"saving opens the catch");
  await p.waitForFunction(()=>S.catches[0]&&S.catches[0].cond&&S.catches[0].cond.wind!=null,null,{timeout:8000}).catch(()=>{});
  const k1=await p.evaluate(()=>S.catches[0]);
  ok(k1.species==="Red drum (redfish)"&&k1.len===24.5&&k1.bait==="Live shrimp"&&k1.n===1&&!k1.kept,"catch saved with species, length, bait, released");
  ok(k1.thumb&&k1.thumb.length<50000&&k1.photo,"small thumbnail plus full photo stored");
  ok(k1.cond&&k1.cond.wind!=null&&k1.cond.moon,"wind and moon filled in automatically");

  await p.goto(U+"#catch-"+k1.id);await p.waitForTimeout(800);
  await p.screenshot({path:OUT+"/detail.png",fullPage:true});
  const det=await p.textContent("#p-catch");
  await p.waitForSelector("#kLimits .placerow");ok(/Keep 3 a day · 20 to 28 in/.test(await p.textContent("#kLimits")),"detail page: TPWD limits for the fish");
  ok(/Red drum/.test(det)&&/24\.5 in/.test(det)&&/Released/.test(det)&&/Live shrimp/.test(det),"detail page shows the catch");
  ok(/Wind/.test(det)&&/moon|Moon|crescent|gibbous|quarter/.test(det),"detail page shows conditions then");
  ok(/TPWD/.test(det),"links to TPWD size and bag limits");
  // second catch: several fish, kept, earlier today, from the recent-species chip flow
  await p.goto(U+"#catches");await p.click("#cAdd");await p.waitForSelector("#kForm");
  ok(await p.locator("#kRecent .pick").count()===1,"recent species chips");
  ok(await p.locator("#kBaits .pick").count()===1,"recent bait chips");
  await p.selectOption("#kSpecies","Black drum");await p.click("#kPlus");await p.click("#kPlus");await p.click("#kKept [data-v='1']");
  await p.click("#kBaits .pick");
  const earlier=await p.evaluate(()=>{const d=new Date(Date.now()-2*3600e3),z=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;});
  await p.fill("#kAt",earlier);
  const opts=await p.$$eval("#kWhere option",o=>o.map(x=>x.value));const pl=opts.find(v=>v.startsWith("p:"));if(pl)await p.selectOption("#kWhere",pl);
  await p.click("#kForm button[type=submit]");await p.waitForTimeout(1500);
  const k2=await p.evaluate(()=>S.catches.find(x=>x.species==="Black drum"));
  ok(k2&&k2.n===3&&k2.kept&&k2.bait==="Live shrimp"&&k2.place,"several kept fish at a nearby place");
  ok(k2&&k2.cond&&k2.cond.stage&&k2.cond.tide!=null,"tide stage and height filled in for that time");
  // list, filters, stats
  await p.goto(U+"#catches");await p.waitForTimeout(500);
  await p.screenshot({path:OUT+"/list.png",fullPage:true});
  ok(await p.locator("#p-catches .catchcard").count()===2,"both catches listed");
  ok(/[134] fish/.test(await p.textContent("#p-catches .dayhead")),"day header totals the fish");
  await p.selectOption("#cSp","Black drum");await p.waitForTimeout(200);
  ok(await p.locator("#p-catches .catchcard").count()===1,"species filter works");
  await p.selectOption("#cSp","");await p.fill("#cQ","shrimp");await p.waitForTimeout(500);
  ok(await p.locator("#p-catches .catchcard").count()===2,"search works");
  await p.fill("#cQ","");await p.waitForTimeout(400);
  await p.click("#cView [data-v=stats]");await p.waitForTimeout(300);
  await p.screenshot({path:OUT+"/stats.png",fullPage:true});
  const st=await p.textContent("#p-catches");
  ok(/Personal bests/.test(st)&&/Red drum/.test(st)&&/24\.5 in/.test(st),"personal bests");
  ok(/Top baits/.test(st)&&/Live shrimp/.test(st),"top baits");
  ok(/Released/.test(st)&&/25%/.test(st),"released share counts fish (1 of 4)");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#cCsv")]);
  const csv=fs.readFileSync(await dl.path(),"utf8");
  ok(/^Date,Time,Species/.test(csv)&&/Red drum/.test(csv)&&/Black drum/.test(csv),"spreadsheet download");
  await p.click("#cView [data-v=log]");
  // edit
  await p.goto(U+"#catch-"+k1.id);await p.waitForTimeout(400);await p.click("#kEdit");await p.waitForSelector("#kForm");
  ok(await p.inputValue("#kLen")==="24.5"&&await p.inputValue("#kBait")==="Live shrimp","edit form keeps the details");
  await p.fill("#kLen","25");await p.click("#kForm button[type=submit]");await p.waitForTimeout(500);
  ok(await p.evaluate(id=>S.catches.find(x=>x.id===id).len===25,k1.id),"edit saves");
  ok(await p.evaluate(id=>!!S.catches.find(x=>x.id===id).cond.wind,k1.id),"edit keeps the conditions");
  // map and spot page
  await p.evaluate(()=>localStorage.setItem("tb-mapview",JSON.stringify({lat:27.84,lng:-97.07,zoom:12})));
  await p.goto(U+"#map");await p.waitForTimeout(2500);
  await p.waitForFunction(()=>MAP&&MAP.getSource("catches"),null,{timeout:8000}).catch(()=>{});
  ok(await p.evaluate(()=>MAP.querySourceFeatures("catches").length)>=1,"catches show on the map");
  await p.goto(U+"#at-27.84,-97.07");await p.waitForTimeout(1200);
  ok(/fish logged here/.test(await p.textContent("#p-spot")),"spot page lists catches made there");
  await p.click("#spCatch");await p.waitForSelector("#kForm");
  ok(/Near|Jetty|Pier/.test(await p.$eval("#kWhere",s=>s.options[s.selectedIndex].text)),"log a catch here starts at that spot");
  await p.click("#kCancel");
  await p.goto(U+"#today");await p.waitForTimeout(600);
  ok(/Latest catches/.test(await p.textContent("#p-today")),"Today shows latest catches");
  await p.screenshot({path:OUT+"/today.png",fullPage:true});
  // delete
  await p.goto(U+"#catch-"+k2.id);await p.waitForTimeout(400);await p.click("#kDel");await p.waitForTimeout(400);
  ok(await p.evaluate(()=>S.catches.length)===1&&/#catches$/.test(p.url()),"delete removes the catch");
  // reload keeps everything (device-only mode)
  await p.reload();await p.waitForTimeout(800);
  ok(await p.evaluate(id=>S.catches.length===1&&S.catches[0].id===id,k1.id),"catches survive a reload");
  ok(await p.evaluate(id=>BE.getPhoto(S.catches[0]).then(x=>!!x&&x.length>1000)),"full photo survives a reload");
  ok(errs.length===0,"no page errors"+(errs.length?": "+errs.slice(0,3).join(" | "):""));
  await b.close();srv.close();process.exit(fails?1:0);
})();
