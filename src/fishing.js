// ---------- Fishing know-how: depth, warnings, bite outlook, what's caught, TPWD limits, offline ----------
const getJ=(u,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||12000);return fetch(u,{signal:c.signal}).then(r=>{clearTimeout(t);if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});};
const memo=(fn)=>{let p=null;return()=>p||(p=fn().catch(e=>{p=null;throw e;}));};

// ---------- TPWD limits and fish pictures (refreshed weekly by a GitHub Action) ----------
const Refs={regs:memo(()=>getJ("data/regs.json").catch(()=>null)),fish:memo(()=>getJ("data/fish.json").catch(()=>({species:{}})))};
// Which TPWD entry covers each fish in the species list
// (TPWD names saltwater entries "Group: species", e.g. "Drum: Red drum", "Mackerel: King"). No entry = no guess.
const REG_MAP=[[/^Red drum/,/^Drum: Red drum/],[/^Black drum/,/^Drum: Black drum/],[/^Spotted seatrout/,/^Seatrout: Spotted/],[/flounder/i,/^Flounder/],
  [/^Sheepshead/,/^Sheepshead/],[/^Gafftopsail/,/^Catfish: Gafftopsail/],[/^Spanish mackerel/,/^Mackerel: Spanish/],[/^King mackerel/,/^Mackerel: King/],[/^Tarpon/,/^Tarpon/],
  [/^Snook/,/^Snook/],[/^Cobia/,/^Cobia/],[/^Tripletail/,/^Tripletail/],[/^Shark$/,/^Shark: Blacktip/],
  [/^Largemouth/,/^Largemouth/],[/^Smallmouth/,/^Smallmouth/],[/^(Spotted|Guadalupe) bass/,/^Spotted, Guadalupe/],[/^White bass/,/^White bass/],[/^(Striped|Hybrid striped) bass/,/^Striped & Hybrid|^Bass: Striped/],
  [/^Yellow bass/,/^Yellow bass/],[/^Crappie/,/^Crappie/],[/^(Channel|Blue) catfish/,/^Catfish: Channel/],[/^Flathead/,/^Catfish: Flathead/],[/sunfish|^Bluegill/i,/^Sunfish/],
  [/^Rainbow trout/,/^Trout: Rainbow/],[/^Walleye/,/^Walleye/],[/^Alligator gar/,/^Gar: (Alligator|Gar, alligator)/],[/^Red snapper/,/^Red snapper/]];
function regFor(R,name){
  if(!R||!R.species)return null;const fresh=(GUIDE[name]&&GUIDE[name].w==="fresh")||SPECIES.fresh.includes(name);
  const m=REG_MAP.find(([a])=>a.test(name));
  const hit=m&&(R.species.find(s=>m[1].test(s.name)&&s.water===(fresh?"fresh":"salt"))||R.species.find(s=>m[1].test(s.name)));
  if(hit)return hit;
  // Fish TPWD doesn't list have no statewide limit; TPWD says so in its own words, which we quote.
  // Only for fish on our list (a typed-in fish could be a listed one under another name), and never red snapper (own rules).
  if(NO_LIMIT_OK.test(name)||!(SPECIES.salt.includes(name)||SPECIES.fresh.includes(name)))return null;
  const quote=fresh?R.noLimitFresh:R.noLimitSalt;if(!quote)return null;
  return {name:"Not listed by TPWD",water:fresh?"fresh":"salt",bag:"No limit",min:"None",max:"",other:{},noLimit:true,
    notes:[quote].concat(fresh?[]:["These are Texas rules, which cover state waters out to 9 nautical miles. Federal waters farther out have their own rules."]),
    url:fresh?R.freshIndex:R.saltIndex};
}
const NO_LIMIT_OK=/^Red snapper|^Shark/;
const inches=s=>{const m=String(s||"").match(/(\d+(?:\.\d+)?)\s*(?:inch|-?\s*in\b)/);return m?+m[1]:null;};
function bagShort(b){b=String(b||"").trim();if(!b)return "";if(/^0\b/.test(b))return "Catch and release only";if(/^no limit/i.test(b))return "No daily limit";
  const n=b.match(/^(\d+)/);return n?`Keep ${n[1]} a day${/combination/i.test(b)?" (combined)":""}`:b;}
function closedNow(r){const M="JanFebMarAprMayJunJulAugSepOctNovDec";const t=(r.notes||[]).join(" ").match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]*\s*(\d+)\s*[-–]\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]*\s*(\d+)[^.]*closed/i);
  if(!t)return null;const d=new Date(),md=x=>x[0]*100+x[1],a=[M.indexOf(t[1].slice(0,3))/3+1,+t[2]],b=[M.indexOf(t[3].slice(0,3))/3+1,+t[4]],now=(d.getMonth()+1)*100+d.getDate();
  const inside=md(a)<=md(b)?now>=md(a)&&now<=md(b):now>=md(a)||now<=md(b);return {inside,txt:`${t[1]} ${t[2]} to ${t[3]} ${t[4]}`};}
function limitLine(r){if(!r)return "";if(r.noLimit)return "No limit in Texas (TPWD)";const c=closedNow(r);if(c&&c.inside)return `Closed now (${c.txt}): release all`;const mn=inches(r.min),mx=inches(r.max);
  return `${bagShort(r.bag)||"–"}${r.group==="Shark"?" · minimum size depends on the shark":mn||mx?" · "+(mn&&mx?`${mn} to ${mx} in`:mn?`${mn} in or longer`:`${mx} in or shorter`):""}`;}
// Is a fish of this length within the statewide length limits?
function legalCheck(r,len){if(!r)return null;if(r.noLimit)return {ok:true,msg:"No size or bag limit for this fish in Texas."};const cl=closedNow(r);if(cl&&cl.inside)return {ok:false,msg:`Season closed ${cl.txt}. Release it.`};if(!len||r.group==="Shark")return null;const mn=inches(r.min),mx=inches(r.max);
  if(mn&&len<mn)return {ok:false,msg:`Under the ${mn} in minimum. Release it.`};
  if(mx&&len>mx)return {ok:false,msg:`Over the ${mx} in maximum. Release it unless you tag it (see TPWD).`};
  if(mn||mx)return {ok:true,msg:"Within the statewide length limits."};return null;}
function fishPic(F,R,name,cls){const f=F&&F.species&&F.species[name],r=regFor(R,name);
  if(f&&f.img)return `<img class="${cls||"fishpic"}" src="${esc(f.img)}" alt="${esc(name)}" loading="lazy">`;
  if(r&&r.img)return `<img class="${cls||"fishpic"}" src="${esc(r.img)}" alt="${esc(name)}" loading="lazy">`;
  return `<span class="${cls||"fishpic"} none" aria-hidden="true">🐟</span>`;}
async function speciesSheet(name){
  const [R,F]=await Promise.all([Refs.regs(),Refs.fish()]);const r=regFor(R,name),g=GUIDE[name],f=F.species&&F.species[name];
  const mine=(S.catches||[]).filter(k=>k.species===name),best=mine.reduce((a,k)=>k.len&&(!a||k.len>a.len)?k:a,null);
  const months=g?[...Array(12)].map((_,i)=>`<span class="mo ${g.best.includes(i+1)?"best":g.ok.includes(i+1)?"ok":""}">${"JFMAMJJASOND"[i]}</span>`).join(""):"";
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card" role="dialog" aria-label="${esc(name)}"><div class="row" style="align-items:center"><h3 class="grow" style="margin:0">${esc(shortSpecies(name))}</h3><button class="x" data-close>Close</button></div>
    <div class="fishbig">${fishPic(F,R,name,"fishbigimg")}</div>
    ${f?`<div class="src">Picture: ${esc(f.credit)} (${esc(f.license)}), via Wikimedia Commons</div>`:r&&r.img?`<div class="src">Illustration: Texas Parks and Wildlife Department</div>`:""}
    <div class="kicker" style="margin-top:14px">TPWD limits (statewide)</div>
    ${r&&closedNow(r)&&closedNow(r).inside?`<div class="banner bad" style="margin:6px 0 8px"><b>Season closed now</b> (${esc(closedNow(r).txt)}). Release every one you catch.</div>`:""}
    ${r&&r.group==="Shark"?`<ul class="list small">${R.species.filter(x=>x.group==="Shark").map(x=>`<li><span class="grow">${esc(x.name.replace(/^Shark: /,""))}</span><b>${esc(/^0/.test(x.bag)?"Release":x.min||"–")}</b></li>`).join("")}</ul><p class="small" style="margin:4px 0 0">One shark a day in total, of any allowed kind. Know which shark you have before keeping it.</p>`:""}
    ${r?`<div class="limits"><div><span class="muted small">Daily bag</span><b>${esc(r.bag||"–")}</b></div><div><span class="muted small">Minimum</span><b>${esc(r.min||"None")}</b></div>${r.max?`<div><span class="muted small">Maximum</span><b>${esc(r.max)}</b></div>`:""}</div>
      ${Object.entries(r.other||{}).map(([k,v])=>`<p class="small" style="margin:6px 0 0"><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}
      ${(r.notes||[]).map(n=>`<p class="small" style="margin:6px 0 0">${esc(n)}</p>`).join("")}
      <div class="src">${r.noLimit?"TPWD Outdoor Annual, statewide limits":`TPWD entry "${esc(r.name)}"`} · ${esc(r.water==="fresh"?R.validFresh:R.validSalt)} · checked ${Data.age(Date.parse(R.updated))} · <a href="${esc(r.url)}" target="_blank" rel="noopener">see TPWD</a>${r.water==="fresh"?` · <a href="${esc(R.exceptions)}" target="_blank" rel="noopener">lake exceptions</a>`:""}</div>`
     :`<p class="small" style="margin:4px 0 0">${R?"TexBite doesn't have this fish's limits yet.":"Limits haven't loaded yet."} <a href="https://tpwd.texas.gov/regulations/outdoor-annual/fishing/" target="_blank" rel="noopener">Check the Outdoor Annual</a>.</p>`}
    ${g?`<div class="kicker" style="margin-top:14px">When and how</div><div class="months">${months}</div><div class="muted small">Dark: best months · light: fair</div>
      <p class="small"><b>Where:</b> ${esc(g.where)}</p><p class="small"><b>Baits:</b> ${g.baits.map(esc).join(", ")}</p><p class="small" style="margin-bottom:0">${esc(g.tips)}</p>`:""}
    ${mine.length?`<div class="kicker" style="margin-top:14px">Your crew's log</div><p class="small" style="margin:4px 0 0">${mine.reduce((a,k)=>a+k.n,0)} caught${best?`, longest ${lenTxt(best)}`:""}.</p>`:""}</div>`;
  document.body.appendChild(sh);sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))sh.remove();});
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-sp]");if(b){e.preventDefault();speciesSheet(b.dataset.sp);}});

// ---------- depth at a point ----------
const Depth={cache:{},
  at(lat,lng){const k=lat.toFixed(4)+","+lng.toFixed(4);if(this.cache[k])return Promise.resolve(this.cache[k]);
    const lake=lakeDepthAt(lat,lng);if(lake)return Promise.resolve(lake);
    if(offlineNow())return Promise.resolve({html:`<div class="muted small">Needs a signal.</div>`});
    const u=`${NCEI}/identify?geometry=${encodeURIComponent(JSON.stringify({x:lng,y:lat,spatialReference:{wkid:4326}}))}&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json`;
    return getJ(u,10000).then(j=>{const v=parseFloat(j&&j.value);let html;
      if(!isFinite(v))html=`<div class="muted small">No depth data here.</div>`;
      else if(v<0){const ft=-v/FT;html=`<div><b class="bigdepth">${ft<10?fmt.n(ft,1):fmt.n(ft)} ft</b></div><div class="muted small">at average sea level. The tide moves it up or down; see the forecast.</div><div class="src">NOAA NCEI elevation model</div>`;}
      else html=nearLake(lat,lng)?`<div class="muted small">Lake depth map isn't available for this spot yet.</div>`:`<div class="muted small">Dry land (${fmt.n(v/FT)} ft above sea level).</div>`;
      return this.cache[k]={html};}).catch(()=>({html:`<div class="muted small">Couldn't reach the depth service.</div>`}));}};
function nearLake(lat,lng){return !!(LAKE_STATE.lakes||[]).find(l=>Data.miles(lat,lng,l.lat,l.lng)<8);}

// ---------- lake depth contours (TWDB lake surveys, built by a GitHub Action) ----------
const LAKE_STATE={index:null,loaded:{},shown:null,lakes:null};
function loadLakeDepth(){
  if(!MAP)return;
  if(!LAKE_STATE.lakes)Data.refData().then(R=>{LAKE_STATE.lakes=R.lakes;});
  if(!LAKE_STATE.index){LAKE_STATE.index="loading";getJ("data/lakedepth/index.json").then(j=>{LAKE_STATE.index=j.lakes||[];loadLakeDepth();}).catch(()=>{LAKE_STATE.index=[];});return;}
  if(LAKE_STATE.index==="loading"||MAP.getZoom()<10)return;
  const b=MAP.getBounds(),c=MAP.getCenter();
  const hit=LAKE_STATE.index.find(l=>l.b[0]<b.getEast()&&l.b[2]>b.getWest()&&l.b[1]<b.getNorth()&&l.b[3]>b.getSouth()&&c.lng>l.b[0]-0.05&&c.lng<l.b[2]+0.05&&c.lat>l.b[1]-0.05&&c.lat<l.b[3]+0.05);
  if(!hit||LAKE_STATE.shown===hit.id)return;
  const go=gj=>{const lk=(LAKE_STATE.lakes||[]).find(x=>x.name===hit.lake);const level=lk&&lk.elev!=null?lk.elev:hit.pool;
    gj.features.forEach(f=>{f.properties.d=Math.max(0,Math.round(level-f.properties.e));});
    gj.features=gj.features.filter(f=>f.properties.d>0);
    LAKE_STATE.shown=hit.id;LAKE_STATE.cur={hit,gj,level,lk};MAP.getSource("lakedepth").setData(gj);const ll=MAP.getSource("lakelabels");if(ll)ll.setData(gj);};
  if(LAKE_STATE.loaded[hit.id])return go(LAKE_STATE.loaded[hit.id]);
  getJ("data/lakedepth/"+hit.file,30000).then(gj=>{LAKE_STATE.loaded[hit.id]=gj;go(gj);}).catch(()=>{});
}
// Depth from the nearest contour line within about 150 m, at today's lake level
function lakeDepthAt(lat,lng){const cur=LAKE_STATE.cur;if(!cur)return null;const b=cur.hit.b;if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3])return null;
  let best=null;const kx=Math.cos(lat*Math.PI/180);
  for(const f of cur.gj.features){const cs=f.geometry.type==="MultiLineString"?f.geometry.coordinates.flat():f.geometry.coordinates;
    for(const [x,y] of cs){const d=Math.hypot((x-lng)*kx,y-lat);if(!best||d<best.d)best={d,f};}}
  if(!best||best.d>0.0015)return null;const ft=best.f.properties.d;
  return {html:`<div><b class="bigdepth">about ${ft} ft</b></div><div class="muted small">at today's lake level${cur.lk?` (${fmt.n(cur.lk.pct,1)}% full)`:""}.</div><div class="src">TWDB lake survey ${esc(cur.hit.year||"")} · level: TWDB daily</div>`};}

// ---------- NWS warnings on the map ----------
const WCOL=e=>/Warning/.test(e)?"#E03C31":/Watch/.test(e)?"#F28C28":/Advisory/.test(e)?"#E0B000":"#7A8B99";
const Warn={zones:null,list:[],at0:0,
  async load(){
    if(Date.now()-this.at0<4*60e3)return this.list;
    if(!this.zones)this.zones=await getJ("data/zones.json",20000).then(j=>{const m={};(j.features||[]).forEach(f=>m[f.properties.id]=f.geometry);return m;}).catch(()=>({}));
    try{const [a,b]=await Promise.all(["TX","GM"].map(x=>getJ("https://api.weather.gov/alerts/active?area="+x,12000).catch(()=>({features:[]}))));
      this.list=a.features.concat(b.features).map(f=>{const p=f.properties;let g=f.geometry;
        if(!g){const polys=(p.affectedZones||[]).map(u=>this.zones[u.split("/").pop()]).filter(Boolean);
          g=polys.length?{type:"MultiPolygon",coordinates:polys.flatMap(x=>x.type==="Polygon"?[x.coordinates]:x.coordinates)}:null;}
        return g&&{id:p.id,event:p.event,headline:p.headline,desc:p.description,instr:p.instruction,area:p.areaDesc,ends:p.ends?Date.parse(p.ends):null,expires:Date.parse(p.expires),sender:p.senderName,geom:g,bbox:bboxOf(g)};}).filter(Boolean);
      this.at0=Date.now();}catch(e){}
    return this.list;},
  at(lat,lng){return this.list.filter(w=>lng>=w.bbox[0]&&lng<=w.bbox[2]&&lat>=w.bbox[1]&&lat<=w.bbox[3]&&inGeom(w.geom,lng,lat));},
  inView(){if(!MAP)return [];const b=MAP.getBounds();return this.list.filter(w=>w.bbox[0]<b.getEast()&&w.bbox[2]>b.getWest()&&w.bbox[1]<b.getNorth()&&w.bbox[3]>b.getSouth());}};
function bboxOf(g){let b=[180,90,-180,-90];const walk=c=>{if(typeof c[0]==="number"){b=[Math.min(b[0],c[0]),Math.min(b[1],c[1]),Math.max(b[2],c[0]),Math.max(b[3],c[1])];}else c.forEach(walk);};walk(g.coordinates);return b;}
function inRing(r,x,y){let i=false;for(let a=0,b=r.length-1;a<r.length;b=a++){const [xa,ya]=r[a],[xb,yb]=r[b];if((ya>y)!==(yb>y)&&x<(xb-xa)*(y-ya)/(yb-ya)+xa)i=!i;}return i;}
function inGeom(g,x,y){const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];return polys.some(p=>inRing(p[0],x,y)&&!p.slice(1).some(h=>inRing(h,x,y)));}
function drawWarnings(){if(!MAP||!MAP.getSource("warnings"))return;
  MAP.getSource("warnings").setData({type:"FeatureCollection",features:Warn.list.map(w=>({type:"Feature",geometry:w.geom,properties:{id:w.id,c:WCOL(w.event)}}))});warnChip();}
function warnChip(){const el=$("#mWarn");if(!el)return;const v=Warn.inView();el.hidden=!v.length;
  if(v.length){const top=v.find(w=>/Warning/.test(w.event))||v[0];el.style.setProperty("--c",WCOL(top.event));el.textContent=`⚠ ${v.length===1?top.event:v.length+" weather alerts here"}`;}}
function warningsSheet(list){if(!list.length)return;
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card" role="dialog" aria-label="Weather alerts"><div class="row" style="align-items:center"><h3 class="grow" style="margin:0">Weather alerts</h3><button class="x" data-close>Close</button></div>
    ${list.map(w=>`<div class="walert" style="--c:${WCOL(w.event)}"><b>${esc(w.event)}</b><div class="small muted">${esc(w.area||"").slice(0,160)}</div>
      <p class="small">${esc(w.headline||"")}</p>${w.instr?`<p class="small"><b>What to do:</b> ${esc(w.instr).slice(0,500)}</p>`:""}
      <details><summary class="small">Full text</summary><p class="small" style="white-space:pre-wrap">${esc(w.desc||"")}</p></details>
      <div class="src">${esc(w.sender||"National Weather Service")} · until ${new Date(w.ends||w.expires).toLocaleString([],{weekday:"short",hour:"numeric",minute:"2-digit"})}</div></div>`).join("")}</div>`;
  document.body.appendChild(sh);sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))sh.remove();});}

// ---------- bite outlook: solunar, moving tide, dawn and dusk, pressure, wind ----------
const Bite={
  outlook(c,lat,lng){
    const now=Date.now(),H=3600e3,days=[Solunar.forDay(new Date(),lat,lng),Solunar.forDay(new Date(now+24*H),lat,lng)];
    const periods=days.flatMap(d=>d.periods),suns=days.flatMap(d=>[+d.sunrise,+d.sunset]).filter(Boolean);
    const cv=c&&c.tide&&c.tide.curve,tv=t=>{if(!cv)return null;const j=cv.findIndex(x=>x.t>=t);if(j<1)return null;const a=cv[j-1],b=cv[j];return a.v+(b.v-a.v)*(t-a.t)/(b.t-a.t);};
    const p=Data.pressure(c||{}),falling=p&&p.change!=null&&p.change<-1;
    const hourly=c&&c.forecast&&c.forecast.hourly||[];
    const rates=[];for(let i=0;i<36;i++){const t=now+i*H/2,a=tv(t-H/2),b=tv(t+H/2);rates.push(a!=null&&b!=null?Math.abs(b-a):null);}
    const sorted=rates.filter(x=>x!=null).sort((a,b)=>a-b),hi=sorted[Math.floor(sorted.length*0.66)],mid=sorted[Math.floor(sorted.length*0.33)];
    const at=(i)=>{const t=now+i*H/2;let s=1;const why=[];
      const per=periods.find(x=>x.start<=t&&x.end>=t);if(per){s+=per.kind==="major"?3:2;why.push(per.kind==="major"?"major solunar period":"minor solunar period");}
      const si=suns.findIndex(x=>Math.abs(x-t)<=H);if(si>=0){s+=2;why.push(si%2===0?"around sunrise":"around sunset");}
      const r=rates[i];if(r!=null&&hi!=null){if(r>=hi){s+=2;why.push("strong tide movement");}else if(r>=mid){s+=1;why.push("tide moving");}else why.push("slack tide");}
      if(falling&&i<12){s+=1;why.push("pressure falling");}
      const w=hourly.find(x=>Math.abs(x.t-t)<=H/2);if(w&&w.wind!=null){if(w.wind>20){s-=2;why.push("strong wind");}else if(w.wind>14){s-=1;why.push("breezy");}}
      return {t,s,why};};
    const pts=[...Array(36)].map((_,i)=>at(i));let best=null;
    for(let i=0;i<pts.length-3;i++){const avg=(pts[i].s+pts[i+1].s+pts[i+2].s+pts[i+3].s)/4;if(!best||avg>best.avg)best={avg,start:pts[i].t,end:pts[i].t+2*H,why:[...new Set(pts.slice(i,i+4).flatMap(x=>x.why))].filter(x=>!/slack|breezy|strong wind/.test(x))};}
    const lab=s=>s>=5?"Good":s>=3?"Fair":"Slow";
    return {now:{s:pts[0].s,label:lab(pts[0].s),why:pts[0].why},best:best&&Object.assign(best,{label:lab(best.avg)}),pts};}
};
function biteHtml(o){if(!o)return "";const col={Good:"var(--good)",Fair:"var(--warn)",Slow:"var(--muted)"};
  return `<div class="bite"><div class="kicker">Bite outlook</div>
    <div class="row" style="align-items:baseline;gap:8px"><b class="bitelab" style="color:${col[o.now.label]}">${o.now.label} now</b><span class="small muted">${esc(o.now.why.join(", ")||"no strong signs")}</span></div>
    <div class="bitebar">${o.pts.filter((_,i)=>i%2===0).map(p=>`<i style="height:${Math.max(10,Math.min(100,p.s*14))}%" title="${fmt.time(p.t)}"></i>`).join("")}</div>
    <div class="small muted bitebarlab"><span>now</span><span>+6 h</span><span>+12 h</span><span>+18 h</span></div>
    ${o.best?`<p class="small" style="margin:6px 0 0"><b>Best window:</b> ${fmt.time(o.best.start)} to ${fmt.time(o.best.end)} (${esc(o.best.why.join(", ")||"steady conditions")})</p>`:""}
    <div class="src">A guide from solunar periods, tide movement, sunrise and sunset, pressure and wind. Not a promise.</div></div>`;}

// ---------- what's caught here ----------
async function inatNear(lat,lng){
  const m=new Date().getMonth()+1,ms=[(m+10)%12+1,m,m%12+1].join(","),k="tb-inat:"+lat.toFixed(2)+","+lng.toFixed(2)+":"+m;
  try{const c=JSON.parse(localStorage.getItem(k));if(c&&Date.now()-c.at<7*86400e3)return c.r;}catch(e){}
  const base=`https://api.inaturalist.org/v1/observations/species_counts?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&radius=12&taxon_id=47178,47273&quality_grade=research&per_page=12`;
  let j=await getJ(base+"&month="+ms,10000).catch(()=>null);
  if(j&&(j.results||[]).length<3)j=await getJ(base,10000).catch(()=>j);
  const r=(j&&j.results||[]).map(x=>({n:x.count,sci:x.taxon.name,common:x.taxon.preferred_common_name||x.taxon.name,img:x.taxon.default_photo&&x.taxon.default_photo.square_url,credit:x.taxon.default_photo&&x.taxon.default_photo.attribution,id:x.taxon.id}));
  try{localStorage.setItem(k,JSON.stringify({at:Date.now(),r}))}catch(e){}
  return r;
}
async function whatsCaught(lat,lng,salt){
  const [R,F,inat]=await Promise.all([Refs.regs(),Refs.fish(),offlineNow()?[]:inatNear(lat,lng).catch(()=>[])]);
  const sci2name={};Object.entries(F.species||{}).forEach(([n,f])=>sci2name[f.sci]=n);
  const row=(name,sub,right)=>`<li><button type="button" class="placerow" data-sp="${esc(name)}">${fishPic(F,R,name,"fishthumb")}<span class="grow"><b>${esc(shortSpecies(name))}</b><br><span class="muted small">${sub}</span></span>${right||""}</button></li>`;
  const lim=name=>{const r=regFor(R,name);return r?esc(limitLine(r)):"Check TPWD for limits";};
  // 1) your crew's catches within 3 miles
  const ks=(S.catches||[]).filter(k=>Data.miles(lat,lng,k.lat,k.lng)<=3),by={};
  ks.forEach(k=>{const b=by[k.species]||(by[k.species]={n:0,baits:{},stages:{}});b.n+=k.n;if(k.bait)b.baits[k.bait]=(b.baits[k.bait]||0)+k.n;if(k.cond&&k.cond.stage)b.stages[k.cond.stage]=(b.stages[k.cond.stage]||0)+k.n;});
  const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1])[0];
  const crew=Object.entries(by).sort((a,b)=>b[1].n-a[1].n).slice(0,5);
  // 2) reports near here this season (iNaturalist, research grade)
  const listed=new Set(crew.map(x=>x[0]));
  const rep=inat.map(x=>Object.assign(x,{name:sci2name[x.sci]||null})).slice(0,8);
  rep.forEach(x=>{if(x.name)listed.add(x.name);});
  // 3) what's usually biting this month for this kind of water
  const m=new Date().getMonth()+1,season=guideFor(salt,m).filter(x=>!listed.has(x.n)).slice(0,4);
  const mName=new Date().toLocaleDateString(undefined,{month:"long"});
  return `<div class="kicker" style="margin-top:12px">What's caught here</div>
    ${crew.length?`<div class="subhead">Your crew, within 3 miles</div><ul class="list">${crew.map(([n,b])=>{const bt=top(b.baits),st=top(b.stages);return row(n,`${b.n} caught${bt?" · best bait: "+esc(bt[0]):""}${st?" · "+esc(st[0])+" tide":""}`,"");}).join("")}</ul>`:""}
    ${rep.length?`<div class="subhead">Reported within 7 miles${inat===rep?"":""} around this time of year</div><ul class="list">${rep.map(x=>x.name?row(x.name,`${x.n} report${x.n>1?"s":""} · ${lim(x.name)}`,"")
      :`<li><a class="placerow" href="https://www.inaturalist.org/taxa/${x.id}" target="_blank" rel="noopener">${x.img?`<img class="fishthumb" src="${esc(x.img)}" alt="" loading="lazy">`:`<span class="fishthumb none">🐟</span>`}<span class="grow"><b>${esc(x.common)}</b><br><span class="muted small">${x.n} report${x.n>1?"s":""}</span></span></a></li>`).join("")}</ul><div class="src">Sightings and catches people logged on iNaturalist (research grade). Tap a fish for TPWD limits and tips.</div>`:""}
    ${season.length?`<div class="subhead">Usually biting in ${esc(mName)} (${salt?"saltwater":"freshwater"})</div><ul class="list">${season.map(x=>row(x.n,`${x.score===2?"Peak season":"In season"} · ${esc(x.g.baits.slice(0,2).join(", "))}`,`<span class="muted small">${lim(x.n)}</span>`)).join("")}</ul>`:""}
    ${!crew.length&&!rep.length&&!season.length?`<p class="muted small">Nothing reported here yet.</p>`:""}`;
}

// ---------- offline map areas ----------
// Saves map pieces (USGS satellite photo and depth colors) for an area into the phone's cache.
// The service worker serves them when there's no signal; the map switches to them on its own.
const Offline={KEY:"tb-offline",
  areas(){try{return JSON.parse(localStorage.getItem(this.KEY))||[]}catch(e){return []}},
  put(a){try{localStorage.setItem(this.KEY,JSON.stringify(a))}catch(e){}},
  urls(b,z0){const out=[],z1=Math.min(16,z0+4);
    const tx=(lng,z)=>Math.floor((lng+180)/360*2**z),ty=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z);};
    for(let z=Math.max(8,z0-1);z<=z1;z++){const x0=tx(b[0],z),x1=tx(b[2],z),y0=ty(b[3],z),y1=ty(b[1],z);
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){out.push(USGS_IMG.replace("{z}",z).replace("{y}",y).replace("{x}",x));
        if(z>=8&&z<=15)out.push(DEPTH_TILES.replace("{bbox-epsg-3857}",tileBBox(x,y,z)));
        if(z>=13&&z<=16)out.push(NCEI_RAW(tileBBox(x,y,z)));}}
    return out;},
  async save(name,b,z,prog){
    if(!("caches" in window))return {ok:false,msg:"This browser can't save maps for offline."};
    const urls=this.urls(b,z);if(urls.length>3000)return {ok:false,msg:"That area is too big. Zoom in a little and try again."};
    const c=await caches.open("tb-tiles");let done=0,i=0,fail=0;
    const worker=async()=>{while(i<urls.length){const u=urls[i++];try{if(!(await c.match(u))){const r=await fetch(u,{mode:"cors"});if(r.ok)await c.put(u,r);else fail++;}}catch(e){fail++;}prog(++done,urls.length);}};
    await Promise.all([1,2,3,4,5,6].map(worker));
    const a=this.areas();a.push({name,b,z,count:urls.length-fail,at:Date.now()});this.put(a);
    return {ok:true,count:urls.length-fail};},
  async remove(i){const a=this.areas(),x=a[i];if(!x)return;a.splice(i,1);this.put(a);
    const keep=new Set(a.flatMap(o=>this.urls(o.b,o.z)));const c=await caches.open("tb-tiles");
    await Promise.all(this.urls(x.b,x.z).filter(u=>!keep.has(u)).map(u=>c.delete(u)));}};
// Same tile box text MapLibre writes for {bbox-epsg-3857}, so saved pieces match what the map asks for
function tileBBox(x,y,z){y=2**z-y-1;const m=(px,py)=>{const r=(2*Math.PI*6378137/256)/2**z;return [px*r-Math.PI*6378137,py*r-Math.PI*6378137];};
  const a=m(x*256,y*256),b=m((x+1)*256,(y+1)*256);return a[0]+","+a[1]+","+b[0]+","+b[1];}
