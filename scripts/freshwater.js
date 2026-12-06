// Weekly (GitHub Actions): Texas lakes and rivers -> data/fw/.
// For every lake Texas Parks and Wildlife has a fishing page for: its outline (TPWD's lake outlines, else OpenStreetMap),
// lake facts, how good each fish is (TPWD biologists), where they hold and how to fish it, every public access point,
// the lake's own bag and size limits (marking the ones that differ from statewide), recent stocking and lake records.
// Plus map spots: fish attractors TPWD sank in lakes, river access sites, paddling trail access, state park fishing
// piers, trout stocking ponds (with dates) and Neighborhood Fishin' lakes.
// Writes data/fw/index.json (one light row per lake), data/fw/lake/<id>.json (everything about a lake, with its outline)
// and data/fw/spots.json. A page that can't be fetched this week keeps last week's data.
const fs=require("fs");
const BASE="https://tpwd.texas.gov/fishboat/fish/recreational/lakes/",ACT="https://tpwd.texas.gov/fishboat/fish/action/";
const AG="https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/";
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const OSM={"User-Agent":"TexBite (github.com/Risky1313/texbite)","Accept-Language":"en"};
const OUT="data/fw";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// every request gives up after 40 seconds (a stuck connection would otherwise hang the job)
async function txt(u,h){for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:h||UA,signal:AbortSignal.timeout(40000)});if(r.ok)return await r.text();if(r.status===404)return null;}catch(e){}await sleep(2500*(i+1));}return null;}
async function txt1(u,h){try{const r=await fetch(u,{headers:h||UA,signal:AbortSignal.timeout(40000)});return r.ok?await r.text():null;}catch(e){return null;}}
async function getJSON(u,h){const t=await txt(u,h);try{return t?JSON.parse(t):null;}catch(e){return null;}}
const ent=s=>String(s||"").replace(/&nbsp;/g," ").replace(/&quot;/g,'"').replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g,"'").replace(/&ldquo;|&rdquo;/g,'"').replace(/&ndash;|&mdash;/g,"-").replace(/&deg;/g,"°").replace(/&amp;/g,"&");
const clean=s=>ent(String(s||"").replace(/<!--[\s\S]*?-->/g," ").replace(/<br\s*\/?>/gi," ").replace(/<[^>]+>/g," ")).replace(/\s+/g," ").replace(/\s+([.,;:!?])/g,"$1").trim();
const norm=s=>String(s||"").toLowerCase().replace(/&/g," and ").replace(/\b(lake|lakes|reservoir|res|the|of|o'|international)\b/g," ").replace(/[^a-z0-9]/g,"");
const words=s=>String(s||"").toLowerCase().replace(/&/g," ").split(/[^a-z0-9]+/).filter(w=>w.length>1&&!/^(the|of|at|on|and|lake|ramp|boat|public|area|access|site|point|launch|marina|county|city|park|tx|texas)$/.test(w));
const miles=(a,b,c,d)=>{const R=3958.8,r=Math.PI/180,dl=(c-a)*r,dg=(d-b)*r;const h=Math.sin(dl/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const r5=x=>Math.round(x*1e5)/1e5;
// "Catfish, Channel" -> "Channel catfish"
const spName=s=>{s=clean(s);if(/^Sunfish, Bluegill$/i.test(s))return "Bluegill";const m=s.match(/^([^,]+),\s*(.+)$/);return m?(m[2]+" "+m[1].toLowerCase()).replace(/^./,c=>c.toUpperCase()):s;};

// ---------- one lake's TPWD page ----------
// the HTML under a heading (headings vary: <h6 class="nobottommargin">, <h2 class="h3">, ...)
function under(h,title){const m=h.match(new RegExp(`<h\\d[^>]*>\\s*(?:<a[^>]*>\\s*</a>)?\\s*${title}\\s*</h\\d>([\\s\\S]*?)(?=<h\\d|<!-- InstanceEndEditable|</main)`,"i"));return m?m[1]:"";}
function section(h,anchor){const i=h.search(new RegExp(`name="${anchor}"`,"i"));if(i<0)return "";
  const e=/<\/h\d>/ig;e.lastIndex=i;const m=e.exec(h);if(!m||m.index-i>600)return "";
  const rest=h.slice(m.index+m[0].length),k=rest.search(/<h\d|<!-- InstanceEndEditable|<\/main/i);return rest.slice(0,k<0?8000:Math.min(k,8000));}
const RATE=["Poor","Fair","Good","Excellent"];
function ratings(h){const out=[];
  const t=h.match(/<table id="Ratings"[\s\S]*?<\/table>/i);
  if(t)for(const row of t[0].split(/<tr/i).slice(2)){const cells=[...row.matchAll(/<t([hd])[^>]*>([\s\S]*?)<\/t[hd]>/gi)];if(cells.length<5)continue;
    const k=cells.slice(1,5).findIndex(m=>/<img|\bx\b|✓|&#10003;|\byes\b/i.test(m[2]));if(k>=0)out.push({f:clean(cells[0][2]),r:RATE[k]});}
  if(!out.length){const d=section(h,"howgood").match(/<dl>([\s\S]*?)<\/dl>/i);
    if(d)for(const m of d[1].matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)){const r=RATE.find(x=>new RegExp("^"+x,"i").test(clean(m[2])));if(r)out.push({f:clean(m[1]),r});}}
  return out;}
// lake notes: one of each kind (TPWD repeats the fish-eating advisory in several places)
const EAT_NOTE="Fish-eating advisory: Texas health officials say to limit or skip eating some fish from this lake.";
const noteKey=n=>/consum|fish-eating/i.test(n)?"eat":/golden alga/i.test(n)?"alga":/drought/i.test(n)?"drought":/zebra/i.test(n)?"zebra":n.toLowerCase();
function addNote(L,n){n=String(n||"").trim();if(!n)return;if(/^fish consumption advisory in effect\.?$/i.test(n))n=EAT_NOTE;L.notes=L.notes||[];if(!L.notes.some(x=>noteKey(x)===noteKey(n)))L.notes.push(n);}
function parseLake(h,slug,listName){
  const L={id:slug,n:(clean((h.match(/<title>Fishing\s+([^<]+)<\/title>/i)||[])[1])||listName||slug).replace(/\s+/g," ")};
  const wb=(h.match(/fishregs2\.php\?water=(\w+)/i)||h.match(/WB_code=(\w+)/i)||[])[1];if(wb)L.wb=wb;
  const f={};const ch=under(h,"Lake Characteristics").match(/<p>([\s\S]*?)<\/p>/i);
  if(ch)for(const line of ch[1].split(/<br\s*\/?>/i)){const m=clean(line).match(/^([^:]+):\s*(.+)$/);if(m)f[m[1].trim()]=m[2].trim();}
  const wc=under(h,"Water Conditions").replace(/<!--[\s\S]*?-->/g,"");
  for(const line of wc.split(/<br\s*\/?>/i)){const m=clean(line).match(/^(Conservation Pool Elevation|Fluctuation|Normal Clarity):\s*(.+)$/i);if(m)f[m[1]]=m[2].trim();}
  L.facts={loc:f.Location,acres:f["Surface area"]?+(f["Surface area"].replace(/,/g,"").match(/[\d.]+/)||[])[0]||null:null,depth:f["Maximum depth"],built:f.Impounded,pool:f["Conservation Pool Elevation"],fluct:f.Fluctuation,clarity:f["Normal Clarity"]};
  for(const k in L.facts)if(L.facts[k]==null||L.facts[k]==="")delete L.facts[k];
  // TPWD tacks warnings onto the clarity line; keep clarity to the water itself and move the warnings to notes
  const cx=[];if(L.facts.clarity){let t=L.facts.clarity;
    t=t.replace(/\s*Consumption Advisory in effect\.?/i,()=>{cx.push("Fish-eating advisory: Texas health officials say to limit or skip eating some fish from this lake.");return "";});
    t=t.replace(/\s*Golden alga blooms[\s\S]*$/i,()=>{cx.push("Golden alga blooms can happen in this lake. They're toxic to fish and can hurt the fishing.");return "";});
    t=t.replace(/\s*(This area is prone to drought[\s\S]*)$/i,(m,x)=>{cx.push(x.replace(/\s*It's a good idea to call[\s\S]*$/i,"").trim());return "";});
    t=t.trim().replace(/[\s.,;]+$/,"");if(t)L.facts.clarity=t;else delete L.facts.clarity;}
  const auth=clean(under(h,"Reservoir Controlling Authority"));if(auth)L.auth=auth;
  const veg=clean(under(h,"Aquatic Vegetation"));if(veg&&!/^none$/i.test(veg))L.veg=veg.slice(0,600);
  const sp=under(h,"Predominant Fish Species").match(/<ul>([\s\S]*?)<\/ul>/i);
  if(sp)L.species=[...sp[1].matchAll(/<li>([\s\S]*?)<\/li>/gi)].map(m=>clean(m[1])).filter(Boolean);
  const rules=clean(section(h,"rules")).replace(/\s*See (bag and size limits|limits) for this (lake|reservoir)\.?/i,"").replace(/^This (reservoir|lake) has special regulations on some fish(es)?\.?\s*/i,"").trim();if(rules)L.rules=rules.slice(0,900);
  L.notes=[...h.slice(Math.max(0,h.search(/<h1/i))).matchAll(/<div class="callout[^"]*">([\s\S]*?)<\/div>/gi)].map(m=>clean(m[1])).filter(x=>x&&x.length>20&&!/JavaScript|Screwworm/i.test(x)).map(x=>x.slice(0,500)).slice(0,3);
  for(const n of cx)addNote(L,n);
  if(!L.notes.length)delete L.notes;
  L.ratings=ratings(h);
  const opp=section(h,"howgood").replace(/<table[\s\S]*?<\/table>/gi,"").replace(/<dl>[\s\S]*?<\/dl>/gi,"");
  L.angling=clean(opp).slice(0,1800);L.cover=clean(section(h,"cover")).replace(/\s*Use the Habitat Structure Viewer[^.]*\./i,"").slice(0,1500);L.tips=clean(section(h,"tactics")).slice(0,3000);
  for(const k of ["angling","cover","tips"])if(!L[k])delete L[k];
  L.accessPages=[...new Set([...h.matchAll(/href="((?:\.\/)?access\d*\.phtml)/gi)].map(m=>m[1].replace(/^\.\//,"")))];
  return L;}
// access.phtml: the facilities table (restrooms, parking...) and one block per access point
function parseAccess(pages){const rows=[],sites=[];
  for(const h of pages){
    const t=h.match(/<table id="Access_Facilities"[\s\S]*?<\/table>/i);
    if(t){const trs=t[0].split(/<tr/i).slice(1);const head=[...(trs[0]||"").matchAll(/alt="([^"]+)"/gi)].map(m=>m[1].toLowerCase());
      for(const tr of trs.slice(1)){const th=tr.match(/<th[^>]*>([\s\S]*?)<\/th>/i);if(!th)continue;
        const tds=[...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>/<img|\byes\b/i.test(m[1]));
        const label=clean(th[1]),m=label.match(/^([A-Z]{1,2}\d*)\s*[:.]\s*(.+)$/);
        rows.push({code:m?m[1]:"",n:m?m[2]:label,has:head.filter((x,i)=>tds[i])});}}
    for(const m of h.matchAll(/<h\d[^>]*>\s*<a\s+name="(\w+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)<\/h\d>\s*<ul>([\s\S]*?)<\/ul>/gi)){
      const n=clean(m[2]+" "+m[3]);if(!n||/^(top|maps?)$/i.test(n))continue;
      sites.push({n,anchor:m[1],d:[...m[4].matchAll(/<li>([\s\S]*?)<\/li>/gi)].map(x=>clean(x[1])).filter(Boolean)});}}
  // a table row and a description block are the same place when their names share most words
  const score=(a,b)=>{const A=words(a),B=new Set(words(b));if(!A.length||!B.size)return 0;return A.filter(w=>B.has(w)).length/Math.min(A.length,B.size);};
  const out=sites.map(s=>({n:s.n,d:s.d,has:[]}));
  for(const r of rows){let best=-1,bs=0.6;out.forEach((s,i)=>{const sc=score(r.n,s.n);if(sc>=bs){bs=sc;best=i;}});
    if(best<0){const letter=(r.code.match(/^[A-Z]+/)||[""])[0].toLowerCase();const same=sites.map((s,i)=>i).filter(i=>letter&&new RegExp("(point|area)"+letter+"$","i").test(sites[i].anchor));
      if(same.length===1&&rows.filter(x=>(x.code.match(/^[A-Z]+/)||[""])[0].toLowerCase()===letter).length===1)best=same[0];}
    if(best>=0){out[best].has=[...new Set(out[best].has.concat(r.has))];}else out.push({n:r.n,d:[],has:r.has});}
  return out.map(s=>{const o={n:s.n};if(s.d.length)o.d=s.d.slice(0,8);if(s.has.length)o.has=s.has;return o;});}
// fishregs2.php: one entry per fish group
function parseRegs(h){return [...(h||"").matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)].map(m=>({g:clean(m[1]),t:clean(m[2].replace(/<a [^>]*>(Get details|Report your harvest[^<]*)<\/a>\.?/gi,"")).replace(/\s*\.\s*\./g,".").replace(/^(19|20)\d\d\s+(?=[A-Z])/,"")})).filter(x=>x.g&&x.t);}
function parseStock(h){const rows=[];const t=(h||"").match(/<tbody>([\s\S]*?)<\/tbody>/i);if(!t)return rows;
  for(const tr of t[1].split(/<tr/i).slice(1)){const c=[...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>clean(m[1]));
    if(c.length>=4&&/^\d{4}$/.test(c[1]))rows.push({sp:spName(c[0]),y:+c[1],n:+c[2].replace(/[^\d]/g,"")||0,size:c[3]});}
  // one line per fish per year
  const by={};for(const r of rows){const k=r.sp+"|"+r.y;const b=by[k]||(by[k]={sp:r.sp,y:r.y,n:0,size:new Set()});b.n+=r.n;b.size.add(r.size);}
  return Object.values(by).map(b=>({sp:b.sp,y:b.y,n:b.n,size:[...b.size].join(", ")})).sort((a,b)=>b.y-a.y||b.n-a.n);}
function parseRecords(h){h=h||"";const tables=[...h.matchAll(/<h3>([^<]*)<\/h3>\s*<table[\s\S]*?<\/table>/gi)];const out={w:[],cr:[]};
  const crAt=h.search(/name="cr"/i);
  for(const m of tables){if(!/All[- ]Ages/i.test(m[1]))continue;const isCR=crAt>=0&&m.index>crAt;if(!/Rod &amp; Reel|Rod & Reel/i.test(m[0]))continue;
    for(const tr of m[0].split(/<tr/i).slice(2)){const c=[...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>clean(x[1]));if(c.length<4)continue;
      if(isCR)out.cr.push({sp:spName(c[0]),len:+c[1]||null,d:c[2],bait:c[4]||""});
      else out.w.push({sp:spName(c[0]),lb:+c[1]||null,len:+c[2]||null,d:c[3],bait:c[5]||""});}}
  return out;}

// ---------- outlines ----------
function ringArea(r){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]+r[i][0])*(r[j][1]-r[i][1]);return Math.abs(a/2);}
function acresOf(g){if(!g)return 0;const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];let deg=0,lat=0,n=0;
  for(const p of polys){deg+=ringArea(p[0])-p.slice(1).reduce((s,h)=>s+ringArea(h),0);for(const c of p[0]){lat+=c[1];n++;}}
  lat=n?lat/n:31;return deg*(69.05*69.17*Math.cos(lat*Math.PI/180))*640;}
function bbox(g){let b=[180,90,-180,-90];const walk=c=>{if(typeof c[0]==="number"){b=[Math.min(b[0],c[0]),Math.min(b[1],c[1]),Math.max(b[2],c[0]),Math.max(b[3],c[1])];}else c.forEach(walk);};walk(g.coordinates);return b.map(r5);}
const roundG=g=>{const rr=c=>typeof c[0]==="number"?[r5(c[0]),r5(c[1])]:c.map(rr);return {type:g.type,coordinates:rr(g.coordinates)};};
function merge(gs){const polys=[];for(const g of gs){if(g.type==="Polygon")polys.push(g.coordinates);else if(g.type==="MultiPolygon")polys.push(...g.coordinates);}
  return polys.length===1?{type:"Polygon",coordinates:polys[0]}:{type:"MultiPolygon",coordinates:polys};}
async function tpwdOutlines(){const out={};
  const j=await getJSON(AG+"Lakes/FeatureServer/0/query?where=1%3D1&outFields=Name,AcresCalc&outSR=4326&maxAllowableOffset=0.0004&geometryPrecision=5&f=geojson");
  for(const f of (j&&j.features)||[]){const n=f.properties.Name;if(!n||!f.geometry)continue;const k=norm(n);(out[k]||(out[k]={n,acres:0,g:[]})).g.push(f.geometry);out[k].acres+=f.properties.AcresCalc||0;}
  for(const k in out)out[k].g=merge(out[k].g);
  console.log("TPWD lake outlines:",Object.keys(out).length);return out;}
// OpenStreetMap (Nominatim) for a lake TPWD has no outline for; it must be water, in Texas, in the right county and about the right size
let lastOSM=0;
async function nominatim(q,extra){const wait=1100-(Date.now()-lastOSM);if(wait>0)await sleep(wait);lastOSM=Date.now();
  return await getJSON("https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&limit=6&q="+encodeURIComponent(q)+(extra||""),OSM)||[];}
async function osmOutline(L){const county=((L.facts.loc||"").match(/in ([A-Z][a-z]+(?: [A-Z][a-z]+)?) Count/)||[])[1];
  const names=[...new Set([L.n,/lake|reservoir/i.test(L.n)?null:"Lake "+L.n,L.n.replace(/^Lake /,"")+" Reservoir"].filter(Boolean))];
  for(const q of names){const res=await nominatim(q+", Texas","&polygon_geojson=1&polygon_threshold=0.0004");
    const ok=res.filter(r=>/Texas/.test(r.display_name||"")&&(r.category==="natural"&&r.type==="water"||r.category==="water"||r.type==="reservoir"||r.type==="lake"||r.category==="landuse"&&r.type==="reservoir")&&r.geojson&&/Polygon/.test(r.geojson.type))
      .filter(r=>!county||new RegExp(county+" County","i").test(r.display_name))
      .map(r=>({r,a:acresOf(r.geojson)})).filter(x=>!L.facts.acres||x.a>L.facts.acres*0.25&&x.a<L.facts.acres*4);
    if(ok.length){ok.sort((a,b)=>b.a-a.a);return {g:ok[0].r.geojson,src:"osm"};}}
  return null;}

// ---------- map spots ----------
async function agolAll(path,where,fields){const out=[];for(let off=0;off<20000;off+=1000){
    const j=await getJSON(`${AG}${path}/query?where=${encodeURIComponent(where||"1=1")}&outFields=${fields||"*"}&outSR=4326&resultOffset=${off}&resultRecordCount=1000&f=json`);
    if(!j||!j.features)return off?out:null;out.push(...j.features);if(!j.exceededTransferLimit&&j.features.length<1000)break;}return out;}
const pt=f=>f.geometry&&isFinite(f.geometry.y)?{lat:r5(f.geometry.y),lng:r5(f.geometry.x)}:null;
async function geocodePlace(name,city,cache){const key=("pond|"+name+"|"+city).toLowerCase();if(cache[key])return cache[key];
  const ck="town|"+city.toLowerCase();if(!cache[ck]){const c=(await nominatim(city+", Texas","&featuretype=settlement")).find(r=>/Texas/.test(r.display_name||""));if(c)cache[ck]=[r5(+c.lat),r5(+c.lon)];}
  const ctr=cache[ck];if(!ctr)return null;
  // "Beltmill Parkway North Pond (Saginaw)" -> "Beltmill Parkway North Pond", then the park it's in: "Beltmill Parkway"
  const base=name.replace(/\(([^)]*)\)|\[[^\]]*\]|\*|#\s*\d+/g," ").replace(/\s+/g," ").trim();
  const park=base.replace(/\s+(north|south|east|west|ne|nw|se|sw)?\s*(pond|lake|ponds)(\s*[a-z0-9])?$/i,"").replace(/\s+(pond|lake)\s+\d+$/i,"").trim();
  const d=0.35,vb=`&viewbox=${ctr[1]-d},${ctr[0]+d},${ctr[1]+d},${ctr[0]-d}&bounded=1`;
  for(const q of [...new Set([base,park,park&&park!==base?park+" Park":null].filter(x=>x&&x.length>3))]){
    const res=(await nominatim(q,vb)).filter(r=>/Texas/.test(r.display_name||"")&&miles(ctr[0],ctr[1],+r.lat,+r.lon)<20);
    const pick=res.find(r=>/water|pond|lake|reservoir/.test(r.category+" "+r.type))||res.find(r=>/park|leisure|nature|recreation/.test(r.category+" "+r.type))||null;
    if(pick){cache[key]=[r5(+pick.lat),r5(+pick.lon)];return cache[key];}}
  return null;}
async function spots(old,cache){const S=[];const keep=k=>old.filter(s=>s.k===k);
  // fish attractors (brush piles, rock piles and the like) TPWD placed in lakes
  const fa=await agolAll("Texas_Fish_Habitat_Structures_20221206/FeatureServer/1","1=1","OBJECTID,Site,Type_General,Type_Detail,Waterbody,Installed,LatDD,LongDD");
  if(fa)for(const f of fa){const a=f.attributes,p=pt(f)||(isFinite(a.LatDD)?{lat:r5(a.LatDD),lng:r5(a.LongDD)}:null);if(!p)continue;
    const yr=a.Installed?new Date(typeof a.Installed==="number"?a.Installed:Date.parse(a.Installed)).getFullYear():null;
    S.push(Object.assign({id:"fa"+a.OBJECTID,k:"attractor",n:"Fish attractor",what:clean(a.Type_Detail||a.Type_General||""),w:clean(a.Waterbody)},p,yr&&yr>1980?{y:yr}:{}));}
  else S.push(...keep("attractor"));
  // river access leases (TPWD River Access and Conservation Areas)
  const ra=await getJSON("https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=json");
  if(ra&&ra.features)for(const f of ra.features){const a=f.attributes,p=pt(f)||(isFinite(a.Latitude)?{lat:r5(a.Latitude),lng:r5(a.Longitude)}:null);if(!p)continue;
    if(a.Lease_Status&&!/active|open|current/i.test(a.Lease_Status))continue;
    S.push(Object.assign({id:"ra"+(a.OBJECTID||a.FID),k:"access",n:clean(a.RACA_site_name),w:/river|creek|bayou/i.test(a.River||"")?clean(a.River):clean(a.River)+" River",d:clean(a.Description).slice(0,400),how:/^https?:/i.test(clean(a.Directions))?undefined:clean(a.Directions).slice(0,300)||undefined,raca:1},p));}
  else S.push(...keep("access").filter(s=>s.raca));
  // paddling trail put-ins and take-outs (also a way to reach the bank)
  const pa=await agolAll("Texas_Paddling_Trails_Feature_Layer/FeatureServer/0","1=1","OBJECTID,PaddlingTrailName,Label,Water_Body,Nearest_Town,LATDD,LONGDD");
  if(pa)for(const f of pa){const a=f.attributes,p=pt(f)||(isFinite(a.LATDD)?{lat:r5(a.LATDD),lng:r5(a.LONGDD)}:null);if(!p)continue;
    const lab=clean(a.Label),full=clean(a.PaddlingTrailName);if(!/access/i.test(lab)||/emergency/i.test(lab))continue;
    const m=full.match(/^(.*?Paddling Trail)\b[:\s-]*(.*)$/i)||[null,full,""];
    const site=m[2].replace(/^([A-Za-z' .]+Section\s+)?(Initial |Intial |Alternate )?(Acc?ee?ss|Access)?\s*(Take[- ]?Out)?\s*(Point)?\s*/i,"").replace(/\s*(Initial |Intial |Alternate )?Access( Point)?$/i,"").trim();
    const trail=m[1].replace(/^[^:]*:\s*/,"").trim();
    S.push(Object.assign({id:"pt"+a.OBJECTID,k:"access",n:site||trail+" access",w:clean(a.Water_Body),trail},p));}
  else S.push(...keep("access").filter(s=>s.trail));
  // state park fishing piers (not ones OpenStreetMap already has)
  const osmPiers=(()=>{try{return JSON.parse(fs.readFileSync("data/places.json","utf8")).places.filter(p=>p.k==="pier");}catch(e){return [];}})();
  const pier=await agolAll("Texas_State_Parks_Public_Areas/FeatureServer/1","Descriptor = 'Pier'","OBJECTID,ParkName,Descriptor");
  if(pier)for(const f of pier){const a=f.attributes,p=pt(f);if(!p)continue;if(osmPiers.some(o=>miles(o.lat,o.lng,p.lat,p.lng)<0.1))continue;
    S.push(Object.assign({id:"sp"+a.OBJECTID,k:"pier",n:"Fishing pier, "+clean(a.ParkName)+" State Park",park:clean(a.ParkName)},p));}
  else S.push(...keep("pier").filter(s=>s.park));
  // trout stocking (winter) and Neighborhood Fishin' lakes
  const tr=await txt("https://tpwd.texas.gov/fishboat/fish/management/stocking/trout_stocking.phtml");
  const trout=[];if(tr)for(const row of (tr.match(/<tbody[\s\S]*?<\/tbody>/i)||[""])[0].split(/<tr/i).slice(1)){const c=[...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1]);if(c.length<5)continue;
    const name=clean(c[0]),city=clean(c[1]);if(!name||/total/i.test(name))continue;
    const how=(c[0].match(/data-title='([^']*)'/)||[])[1];
    trout.push({name,city,total:+clean(c[2]).replace(/[^\d]/g,"")||null,dates:clean(c[3]).split(/\s*,\s*/).filter(x=>/\d+\/\d+\/\d{4}/.test(x)).map(x=>{const [m,d,y]=x.split("/").map(Number);return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;}),how:how?clean(how.replace(/^[^:]*:\s*/,"")).slice(0,300):null});}
  console.log("trout stocking sites:",trout.length);
  const nfh=await txt("https://tpwd.texas.gov/fishboat/fish/programs/neighborhood-fishin/");const nf=[];
  if(nfh)for(const m of nfh.matchAll(/href="(https:\/\/www\.google\.com\/maps\/place\/[^"]+)"\s+title="Directions to ([^"]+)"/gi)){const u=decodeURIComponent(m[1]);
    const at=u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);nf.push({name:clean(m[2]),q:u.replace(/^.*\/place\//,"").replace(/\/.*$/,"").replace(/\+/g," "),ll:at?[+at[1],+at[2]]:null});}
  console.log("Neighborhood Fishin' lakes:",nf.length);
  let placed=0;
  for(const t of trout){const ll=await geocodePlace(t.name,t.city,cache);if(!ll){console.log("  trout site not found:",t.name,"|",t.city);continue;}placed++;
    S.push({id:"ts"+norm(t.name+t.city).slice(0,24),k:"stocked",n:t.name.replace(/\s*\([^)]*\)/,""),city:t.city,lat:ll[0],lng:ll[1],trout:{n:t.total,dates:t.dates},how:t.how||undefined});}
  for(const x of nf){let ll=x.ll;if(!ll){const k="nf|"+x.q.toLowerCase();if(!cache[k]){const r=(await nominatim(x.q)).find(r=>/Texas/.test(r.display_name||""));if(r)cache[k]=[r5(+r.lat),r5(+r.lon)];}ll=cache[k];}
    if(!ll)continue;const same=S.find(s=>s.k==="stocked"&&miles(s.lat,s.lng,ll[0],ll[1])<0.6);
    if(same){same.nf=1;same.lat=ll[0];same.lng=ll[1];same.n=x.name;}else S.push({id:"nf"+norm(x.name).slice(0,24),k:"stocked",n:x.name,lat:ll[0],lng:ll[1],nf:1});}
  console.log("trout sites placed:",placed,"of",trout.length);
  if(!trout.length)S.push(...keep("stocked"));
  return S;}

// ---------- rivers ----------
// TPWD's named streams, cut into half-degree squares so the app only loads the piece of map it needs
async function streams(){const feats=[];for(let off=0;off<10000;off+=2000){
    const j=await getJSON(`${AG}Streams/FeatureServer/0/query?where=${encodeURIComponent("Name <> 'N/A' AND Name <> '' AND Type LIKE 'Stream%'")}&outFields=Name,Type&outSR=4326&maxAllowableOffset=0.001&geometryPrecision=4&resultOffset=${off}&resultRecordCount=2000&f=geojson`);
    if(!j||!j.features){if(!off)return null;break;}feats.push(...j.features);if(j.features.length<2000&&!(j.properties&&j.properties.exceededTransferLimit))break;}
  const cells={};const key=(y,x)=>`${(Math.floor(y*2)/2).toFixed(1)}_${(Math.floor(x*2)/2).toFixed(1)}`;
  for(const f of feats){const g=f.geometry;if(!g)continue;const lines=g.type==="LineString"?[g.coordinates]:g.type==="MultiLineString"?g.coordinates:[];
    const n=clean(f.properties.Name),i=/intermittent/i.test(f.properties.Type||"")?1:0;
    for(const ln of lines){// split a line at cell edges (keep the point on each side so segments stay whole)
      let cur=null,ck=null;for(let k=0;k<ln.length;k++){const c=ln[k],kk=key(c[1],c[0]);
        if(kk!==ck){if(cur&&cur.length>1)(cells[ck]||(cells[ck]={}))[n+"|"+i]=((cells[ck]||{})[n+"|"+i]||[]).concat([cur]);cur=k?[ln[k-1],c]:[c];ck=kk;}else cur.push(c);}
      if(cur&&cur.length>1)(cells[ck]||(cells[ck]={}))[n+"|"+i]=((cells[ck]||{})[n+"|"+i]||[]).concat([cur]);}}
  fs.rmSync(OUT+"/streams",{recursive:true,force:true});fs.mkdirSync(OUT+"/streams",{recursive:true});
  for(const [k,v] of Object.entries(cells))fs.writeFileSync(`${OUT}/streams/${k}.json`,JSON.stringify(Object.entries(v).map(([nk,ls])=>{const [n,i]=nk.split("|");const o={n,l:ls};if(+i)o.i=1;return o;}))+"\n");
  console.log("named streams:",feats.length,"in",Object.keys(cells).length,"map squares");return true;}
// how much water a river usually has this time of year: USGS daily flow percentiles for every Texas stream gauge,
// boiled down to one row per month (10th, 25th, 50th, 75th, 90th percentile, cubic feet per second)
async function flowNormals(){const iv=await getJSON("https://waterservices.usgs.gov/nwis/iv/?format=json&stateCd=tx&siteType=ST&parameterCd=00060&siteStatus=active",{"User-Agent":OSM["User-Agent"]});
  const sites=[...new Set(((iv&&iv.value&&iv.value.timeSeries)||[]).map(t=>t.sourceInfo.siteCode[0].value))];console.log("USGS stream gauges with flow:",sites.length);if(sites.length<300)return null;
  const per={};let okCalls=0,calls=0,firstErr=null;
  const read=t=>{const lines=t.split("\n").filter(l=>l&&l[0]!=="#");const h=(lines[0]||"").split("\t");const ix=n=>h.indexOf(n);
    for(const l of lines.slice(2)){const c=l.split("\t");const site=c[ix("site_no")],m=+c[ix("month_nu")];if(!site||!m)continue;
      if(+c[ix("count_nu")]<5)continue;const v=["p10_va","p25_va","p50_va","p75_va","p90_va"].map(k=>ix(k)<0?NaN:parseFloat(c[ix(k)]));if(v.slice(0,4).some(x=>!isFinite(x)))continue;
      const s=per[site]||(per[site]={});(s[m]||(s[m]=[])).push(v);}};
  const stat=async b=>{calls++;const u=`https://waterservices.usgs.gov/nwis/stat/?format=rdb&sites=${b.join(",")}&statReportType=daily&statTypeCd=p10,p25,p50,p75,p90&parameterCd=00060`;
    const t=await txt1(u,{"User-Agent":OSM["User-Agent"]});await sleep(200);if(t&&/agency_cd/.test(t)){okCalls++;if(okCalls===1)console.log("first USGS statistics rows:",JSON.stringify(t.split("\n").filter(l=>l&&l[0]!=="#").slice(0,4)));read(t);return true;}if(!firstErr)firstErr=u;return false;};
  for(let i=0;i<sites.length;i+=10){const b=sites.slice(i,i+10);if(!await stat(b))for(const one of b)await stat([one]);}
  console.log("USGS statistics calls ok:",okCalls,"of",calls,firstErr?"first failure: "+firstErr:"");
  const med=a=>{a=a.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
  const groups={};for(const [site,ms] of Object.entries(per)){const rows=[];for(let m=1;m<=12;m++){const d=ms[m];rows.push(d?[0,1,2,3,4].map(k=>{const xs=d.map(r=>r[k]).filter(isFinite);if(!xs.length)return null;const x=med(xs);return x>=100?Math.round(x):+x.toFixed(1);}):null);}
    if(rows.filter(Boolean).length>=10)(groups[site.slice(0,4)]||(groups[site.slice(0,4)]={}))[site]=rows;}
  fs.rmSync(OUT+"/flow",{recursive:true,force:true});fs.mkdirSync(OUT+"/flow",{recursive:true});
  for(const [k,v] of Object.entries(groups))fs.writeFileSync(`${OUT}/flow/${k}.json`,JSON.stringify(v)+"\n");
  console.log("gauges with normal flows:",Object.values(groups).reduce((n,g)=>n+Object.keys(g).length,0));return true;}

// ---------- everything ----------
async function main(){
  fs.mkdirSync(OUT+"/lake",{recursive:true});
  const oldIdx=(()=>{try{return JSON.parse(fs.readFileSync(OUT+"/index.json","utf8"));}catch(e){return {lakes:[]};}})();
  const oldSpots=(()=>{try{return JSON.parse(fs.readFileSync(OUT+"/spots.json","utf8")).spots;}catch(e){return [];}})();
  const cache=(()=>{try{const c=JSON.parse(fs.readFileSync(OUT+"/geocache.json","utf8"));for(const k in c)if(!/^(town|pond|nf)\|/.test(k)||!c[k])delete c[k];return c;}catch(e){return {};}})();
  const oldLake=id=>{try{return JSON.parse(fs.readFileSync(`${OUT}/lake/${id}.json`,"utf8"));}catch(e){return null;}};
  const list=await txt(BASE+"lakelist.phtml")||"";const slugs={};
  for(const m of list.matchAll(/<a\s+href="(?:\/fishboat\/fish\/recreational\/lakes\/)?([a-z0-9_]+)\/?(?:index\.phtml)?"\s*>\s*([^<]+?)\s*<\/a>/g))if(!slugs[m[1]])slugs[m[1]]=clean(m[2]);
  console.log("TPWD lake pages listed:",Object.keys(slugs).length);
  if(Object.keys(slugs).length<120){console.log("Lake list looks short; keeping last week's data");return;}
  const outlines=await tpwdOutlines();
  const ramps=(()=>{try{return JSON.parse(fs.readFileSync("data/ramps.json","utf8")).ramps;}catch(e){return [];}})();
  const twdb=(()=>{try{return JSON.parse(fs.readFileSync("data/lakes.json","utf8")).lakes;}catch(e){return [];}})();
  const hq=await agolAll("Texas_State_Parks_Headquarters__Access_Points/FeatureServer/0","1=1","Name,DDX,DDY")||[];
  const lakes=[];let failed=0;const t0=Date.now();
  const readLake=async([slug,listName])=>{
    const h=await txt(BASE+slug+"/");await sleep(250);
    if(!h||!/Lake Characteristics|name="howgood"/i.test(h)){const o=oldLake(slug);if(o){lakes.push(o);failed++;}console.log("  no page:",slug);return;}
    const L=parseLake(h,slug,listName);L.url=BASE+slug+"/";
    const pages=[];const seen=new Set();const todo=[...L.accessPages];
    while(todo.length&&seen.size<4){const p=todo.shift();if(seen.has(p))continue;seen.add(p);const a=await txt(BASE+slug+"/"+p);await sleep(250);if(!a)continue;pages.push(a);
      for(const m of a.matchAll(/href="((?:\.\/)?access\d*\.phtml)/gi)){const q=m[1].replace(/^\.\//,"");if(!seen.has(q))todo.push(q);}}
    delete L.accessPages;L.access=parseAccess(pages);
    if(L.wb){const [rg,st,rc]=await Promise.all([txt1(ACT+"fishregs2.php?water="+L.wb),txt(ACT+"stock_bywater.php?WB_code="+L.wb),txt(ACT+"waterecords.php?WB_code="+L.wb)]);await sleep(250);
      const o=oldLake(slug)||{};
      L.regs=rg?parseRegs(rg):(o.regs||[]);if(!L.regs.length&&o.regs)L.regs=o.regs;
      L.stock=st?parseStock(st).filter(x=>x.y>=new Date().getFullYear()-3):(o.stock||[]);
      const rec=rc?parseRecords(rc):{w:o.records||[],cr:o.cr||[]};L.records=rec.w;L.cr=rec.cr;}
    lakes.push(L);if(lakes.length%20===0)console.log(" ",lakes.length,"lakes read,",Math.round((Date.now()-t0)/1000),"s");};
  const queue=Object.entries(slugs);await Promise.all([0,1,2].map(async()=>{while(queue.length)await readLake(queue.shift());}));
  lakes.sort((a,b)=>a.id.localeCompare(b.id));
  // statewide = what most lakes say for a fish group (lakes with only statewide limits have no limits page)
  for(const L of lakes){const nt=(L.regs||[]).filter(r=>/^note/i.test(r.g));if(nt.length){for(const r of nt)addNote(L,r.t);L.regs=L.regs.filter(r=>!/^note/i.test(r.g));}}
  const withRegs=lakes.filter(L=>(L.regs||[]).length);
  const groups={};for(const L of withRegs)for(const r of L.regs){const g=groups[r.g]||(groups[r.g]={n:0,t:{}});g.n++;g.t[r.t]=(g.t[r.t]||0)+1;}
  const statewide={},order=[];for(const [g,c] of Object.entries(groups)){if(c.n<withRegs.length*0.5)continue;const top=Object.entries(c.t).sort((a,b)=>b[1]-a[1])[0];if(top&&top[1]>=Math.max(8,c.n*0.3)){statewide[g]=top[0];order.push(g);}}
  console.log("statewide groups:",order.join(", "));
  for(const L of lakes){
    if(!(L.regs||[]).length&&/statewide regulations/i.test(L.rules||"")&&!L.noPage)L.regs=order.map(g=>({g,t:statewide[g]}));
    for(const r of L.regs||[]){delete r.x;delete r.sw;if(statewide[r.g]){if(r.t!==statewide[r.g]){r.x=1;r.sw=statewide[r.g];}}else r.x=1;}}
  // where each lake is: TPWD outline, else OpenStreetMap, else its ramps or its TWDB gauge
  const used=new Set();let osmN=0,pinN=0;
  const fuzzy=(k)=>{if(k.length<5)return null;const hits=Object.keys(outlines).filter(o=>o.length>=5&&(o.includes(k)||k.includes(o)));return hits.length===1?outlines[hits[0]]:null;};
  for(const L of lakes){const k=norm(L.n),k2=norm(slugs[L.id]||"");let o=outlines[k]||outlines[k2]||fuzzy(k);if(o&&used.has(norm(o.n)))o=outlines[k]||outlines[k2]||null;
    if(o){used.add(norm(o.n));L.shape=roundG(o.g);L.src="tpwd";if(!L.facts.acres&&o.acres)L.facts.acres=Math.round(o.acres);}
    else{const prev=oldLake(L.id);if(prev&&prev.shape&&prev.src==="osm"){L.shape=prev.shape;L.src="osm";}
      else{const g=await osmOutline(L).catch(()=>null);if(g){L.shape=roundG(g.g);L.src="osm";osmN++;}}}
    const tw=twdb.find(t=>norm(t.name)===k||norm(t.name)===k2);if(tw)L.tw=tw.name;
    if(L.shape){const b=bbox(L.shape);L.b=b;L.c=[r5((b[1]+b[3])/2),r5((b[0]+b[2])/2)];}
    else{const rp=ramps.filter(r=>r.w&&(norm(r.w)===k||norm(r.w)===k2));
      if(rp.length){L.c=[r5(rp.reduce((s,r)=>s+r.lat,0)/rp.length),r5(rp.reduce((s,r)=>s+r.lng,0)/rp.length)];pinN++;}
      else if(tw){L.c=[tw.lat,tw.lng];pinN++;}}
    // put a spot on the map for each access point we can place: a state park headquarters, or a named ramp on this lake
    if(L.c)for(const a of L.access||[]){if(/state park/i.test(a.n)){const p=hq.find(x=>{const A=words(a.n.replace(/state park/i,"")),B=new Set(words(x.attributes.Name));return A.length&&A.filter(w=>B.has(w)).length/A.length>=0.6;});
        if(p&&isFinite(p.attributes.DDY)&&miles(L.c[0],L.c[1],p.attributes.DDY,p.attributes.DDX)<25){a.ll=[r5(p.attributes.DDY),r5(p.attributes.DDX)];continue;}}
      const near=ramps.filter(r=>miles(L.c[0],L.c[1],r.lat,r.lng)<20&&r.n&&!/^Ramp on /.test(r.n));const A=words(a.n);
      const sc=near.map(r=>{const B=new Set(words(r.n));return {r,s:A.length&&B.size?A.filter(w=>B.has(w)).length/Math.min(A.length,B.size):0};}).filter(x=>x.s>=0.75).sort((x,y)=>y.s-x.s);
      if(sc.length&&(sc.length===1||sc[0].s>sc[1].s))a.ll=[sc[0].r.lat,sc[0].r.lng];}
    // one ramp on the lake and one access point: it's that one
    if(L.c&&L.access&&L.access.length===1&&!L.access[0].ll&&L.shape){const b=L.b,pad=0.01;const on=ramps.filter(r=>r.lng>=b[0]-pad&&r.lng<=b[2]+pad&&r.lat>=b[1]-pad&&r.lat<=b[3]+pad);if(on.length===1)L.access[0].ll=[on[0].lat,on[0].lng];}}
  console.log("outlines: tpwd",lakes.filter(l=>l.src==="tpwd").length,"osm",lakes.filter(l=>l.src==="osm").length,"(new",osmN+") pin only",pinN,"none",lakes.filter(l=>!l.c).map(l=>l.id).join(" "));
  // lakes TPWD outlines but has no fishing page for
  for(const [k,o] of Object.entries(outlines)){if(used.has(k))continue;const b=bbox(o.g);const tw=twdb.find(t=>norm(t.name)===k);
    lakes.push({id:"o-"+k.slice(0,30),n:o.n,facts:{acres:Math.round(o.acres)||undefined},shape:roundG(o.g),src:"tpwd",b,c:[r5((b[1]+b[3])/2),r5((b[0]+b[2])/2)],tw:tw?tw.name:undefined,regs:[],noPage:1});}
  // write
  const updated=new Date().toISOString();const idx=[];
  for(const L of lakes){if(!L.c)continue;L.updated=updated;
    const row={id:L.id,n:L.n,c:L.c};if(L.b)row.b=L.b;else row.r=+Math.min(12,Math.max(0.5,1.4*Math.sqrt(((L.facts&&L.facts.acres)||300)/640/Math.PI))).toFixed(2);
    if(L.facts&&L.facts.acres)row.a=L.facts.acres;if(L.tw)row.tw=L.tw;if(L.wb)row.wb=L.wb;if((L.regs||[]).some(r=>r.x))row.x=1;if(L.noPage)row.np=1;
    idx.push(row);fs.writeFileSync(`${OUT}/lake/${L.id}.json`,JSON.stringify(L)+"\n");}
  const S=await spots(oldSpots,cache).catch(e=>{console.log("spots failed:",e);return oldSpots;});
  console.log("spots done",Math.round((Date.now()-t0)/1000),"s");
  await streams().catch(e=>console.log("streams failed:",e));
  await flowNormals().catch(e=>console.log("flow normals failed:",e));
  fs.writeFileSync(OUT+"/geocache.json",JSON.stringify(cache)+"\n");
  fs.writeFileSync(OUT+"/spots.json",JSON.stringify({updated,source:"Texas Parks and Wildlife Department; locations of trout ponds © OpenStreetMap contributors",spots:S})+"\n");
  idx.sort((a,b)=>a.n.localeCompare(b.n));
  fs.writeFileSync(OUT+"/index.json",JSON.stringify({updated,source:"Texas Parks and Wildlife Department lake pages and lake outlines; some outlines © OpenStreetMap contributors",statewide,lakes:idx})+"\n");
  const counts={};S.forEach(s=>counts[s.k]=(counts[s.k]||0)+1);
  console.log("lakes written:",idx.length,"(pages kept from last week:",failed+")","special limits:",idx.filter(x=>x.x).length,"spots:",JSON.stringify(counts));
  const cb=lakes.find(l=>l.id==="casa_blanca");if(cb)console.log("Casa Blanca:",JSON.stringify(Object.assign({},cb,{shape:cb.shape&&cb.shape.type})).slice(0,3000));
}
if(require.main===module)main();else module.exports={parseLake,parseAccess,parseRegs,parseStock,parseRecords,ratings,norm};
