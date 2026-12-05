// One-off check (GitHub Actions), probe19: what's out there for Texas lakes and rivers?
// TPWD lake pages (all of them, and everything linked from Lake Casa Blanca's), weekly fishing reports,
// stocking (by lake, winter trout, Neighborhood Fishin'), lake-specific limits, TPWD map services,
// TWDB and USGS lake gauges (level, water temperature), and lake outlines from OpenStreetMap.
const fs=require("fs");const D="tests/fixtures/probe19";fs.mkdirSync(D,{recursive:true});
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sum={};
async function get(n,u,opt){for(let i=0;i<2;i++){try{const r=await fetch(u,Object.assign({headers:UA},opt||{}));const t=await r.text();if(n)fs.writeFileSync(D+"/"+n,t.slice(0,3000000));return {s:r.status,t};}catch(e){await sleep(2000);if(i)return {s:0,t:"",err:String(e)+" "+String(e.cause||"")};}}}
const clean=s=>String(s||"").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
const links=(t,base)=>[...new Set([...t.matchAll(/href="([^"#]+)"/gi)].map(m=>{try{return new URL(m[1].replace(/&amp;/g,"&"),base).href}catch(e){return null}}).filter(Boolean))];
const L="https://tpwd.texas.gov/fishboat/fish/recreational/lakes/";
(async()=>{
  // A. TPWD lake list
  const ll=await get("tpwd-lakelist.html",L+"lakelist.phtml");sum.lakelist={s:ll.s,n:(ll.t.match(/\/lakes\/[a-z0-9_]+\//g)||[]).length};
  // B. Lake Casa Blanca and every page it links to under its folder, plus stocking/report/regs links
  const cb=await get("cb-index.html",L+"casa_blanca/");const cbl=links(cb.t,L+"casa_blanca/");sum.cb={s:cb.s,text:clean(cb.t).slice(0,6000),links:cbl};
  let k=0;for(const u of cbl.filter(u=>/casa_blanca|stock|report|regulation|exception|access|ramp/i.test(u)&&/tpwd\.texas\.gov/.test(u)).slice(0,25)){const r=await get(`cb-${k++}.html`,u);sum.cb[u]={s:r.s,text:clean(r.t).slice(0,3000)};await sleep(500);}
  // and two well-known lakes for comparison
  for(const s of ["falcon","amistad"]){const r=await get(`lake-${s}.html`,L+s+"/");sum["lake-"+s]={s:r.s,links:links(r.t,L+s+"/").filter(u=>/stock|report|regul|access|ramp|record|survey/i.test(u))};await sleep(500);}
  // C. weekly fishing reports
  for(const [n,u] of [["rep-form","https://tpwd.texas.gov/fishboat/fish/action/reptform2.php"],["rep-page","https://tpwd.texas.gov/fishboat/fish/recreational/fishreport.phtml"],
    ["rep-cb","https://tpwd.texas.gov/fishboat/fish/action/reptform2.php?lake=CASA+BLANCA&archive=latest&yearcat=current&Submit=Go"],
    ["rep-all","https://tpwd.texas.gov/fishboat/fish/action/reptform2.php?lake=ALL&archive=latest&yearcat=current&Submit=Go"]]){
    const r=await get(n+".html",u);sum[n]={s:r.s,len:r.t.length,text:clean(r.t).slice(0,4000),links:links(r.t,u).filter(x=>/rept|report/i.test(x)).slice(0,40)};await sleep(600);}
  // D. stocking
  for(const [n,u] of [["stock-index","https://tpwd.texas.gov/fishboat/fish/management/stocking/"],["trout","https://tpwd.texas.gov/fishboat/fish/management/stocking/trout_stocking.phtml"],
    ["nf","https://tpwd.texas.gov/fishboat/fish/management/stocking/neighborhood_fishin/"],["nf2","https://tpwd.texas.gov/fishboat/fish/recreational/neighborhood/"],
    ["stock-water","https://tpwd.texas.gov/fishboat/fish/action/stock_bywater.php"],["stock-cb","https://tpwd.texas.gov/fishboat/fish/action/stock_bywater.php?WB_code=0208"]]){
    const r=await get(n+".html",u);sum[n]={s:r.s,len:r.t.length,text:clean(r.t).slice(0,3000),links:links(r.t,u).filter(x=>/stock|trout|neighbor/i.test(x)).slice(0,40)};await sleep(600);}
  // E. lake-specific limits (Outdoor Annual exceptions)
  const ex=await get("regs-exceptions.html","https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/exceptions-to-statewide-limits");
  sum.exceptions={s:ex.s,len:ex.t.length,text:clean(ex.t).slice(0,5000),links:links(ex.t,"https://tpwd.texas.gov/").filter(x=>/outdoor-annual\/fishing/.test(x)).slice(0,80)};
  const cfl=await get("regs-cfl.html","https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/community-fishing-lakes");sum.cfl={s:cfl.s,text:clean(cfl.t).slice(0,3000)};
  // F. TPWD map services
  for(const [n,u] of [["agol-tpwd","https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services?f=json"],["tpwd-ags","https://tpwd.texas.gov/arcgis/rest/services?f=json"],["tpwd-inland","https://tpwd.texas.gov/arcgis/rest/services/Inland?f=json"],
    ["tpwd-river-layers","https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer?f=json"]]){
    const r=await get(n+".json",u);try{const j=JSON.parse(r.t);sum[n]=(j.services||[]).map(s=>s.name+" "+s.type).concat((j.folders||[]).map(f=>"folder "+f),(j.layers||[]).map(l=>"layer "+l.id+" "+l.name));}catch(e){sum[n]={s:r.s};}await sleep(400);}
  const ra=await get("river-access.json","https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer/0/query?where=1%3D1&outFields=*&f=json&resultRecordCount=5");sum.riverAccess0={s:ra.s,t:ra.t.slice(0,3000)};
  // G. TWDB: every reservoir name
  const tw=await get(null,"https://waterdatafortexas.org/reservoirs/recent-conditions.json");try{sum.twdb=Object.values(JSON.parse(tw.t)).map(l=>l.full_name);}catch(e){sum.twdb={s:tw.s};}
  // H. USGS lake gauges in Texas (level and temperature) and the Rio Grande at Laredo
  const us=await get("usgs-lakes.json","https://waterservices.usgs.gov/nwis/iv/?format=json&stateCd=tx&siteType=LK&siteStatus=active");
  try{const j=JSON.parse(us.t);const m={};for(const ts of j.value.timeSeries){const s=ts.sourceInfo.siteCode[0].value;(m[s]=m[s]||{n:ts.sourceInfo.siteName,lat:ts.sourceInfo.geoLocation.geogLocation.latitude,lng:ts.sourceInfo.geoLocation.geogLocation.longitude,p:[]}).p.push(ts.variable.variableCode[0].value+" "+ts.variable.variableName.slice(0,40));}sum.usgsLakes=m;}catch(e){sum.usgsLakes={s:us.s,t:us.t.slice(0,300)};}
  const rg=await get("usgs-laredo.json","https://waterservices.usgs.gov/nwis/iv/?format=json&bBox=-99.7,27.3,-99.2,27.8&siteStatus=active");
  try{const j=JSON.parse(rg.t);sum.usgsLaredo=j.value.timeSeries.map(ts=>ts.sourceInfo.siteCode[0].value+" "+ts.sourceInfo.siteName+" | "+ts.variable.variableName.slice(0,40)+" = "+(ts.values[0].value.slice(-1)[0]||{}).value);}catch(e){sum.usgsLaredo={s:rg.s};}
  // I. lake outlines in OpenStreetMap: every named lake or reservoir in Texas over ~100 acres (center, bounds, size tags)
  const q=`[out:json][timeout:240];area["ISO3166-2"="US-TX"]->.tx;(way["natural"="water"]["name"](area.tx);relation["natural"="water"]["name"](area.tx););out tags center bb;`;
  const ov=await get(null,"https://overpass-api.de/api/interpreter",{method:"POST",body:"data="+encodeURIComponent(q),headers:Object.assign({"Content-Type":"application/x-www-form-urlencoded"},UA)});
  try{const j=JSON.parse(ov.t);const out=j.elements.map(e=>({id:e.type[0]+e.id,n:e.tags.name,w:e.tags.water,c:e.center&&[+e.center.lat.toFixed(4),+e.center.lon.toFixed(4)],b:e.bounds&&[e.bounds.minlon,e.bounds.minlat,e.bounds.maxlon,e.bounds.maxlat].map(x=>+x.toFixed(4))}))
    .filter(x=>x.b&&(x.b[2]-x.b[0])*(x.b[3]-x.b[1])>2e-5);fs.writeFileSync(D+"/osm-lakes.json",JSON.stringify(out));sum.osm={all:j.elements.length,kept:out.length,cb:out.filter(x=>/casa blanca/i.test(x.n))};}catch(e){sum.osm={s:ov.s,t:ov.t.slice(0,300)};}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum).slice(0,3000));
})();
