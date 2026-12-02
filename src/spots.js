// ---------- Spots: Today list, map, spot forecast page, add/edit sheet ----------
const SPOT_TYPES=[["pier","Pier"],["jetty","Jetty"],["surf","Surf / beach"],["wade","Wade flat"],["bank","Bank / shoreline"],["bridge","Bridge"],["dock","Dock"],["ramp","Boat ramp"],["lake","Lake point"],["river","River / creek"],["other","Other"]];
const typeName=t=>(SPOT_TYPES.find(x=>x[0]===t)||[0,"Spot"])[1];
const TX_CENTER={lat:31.0,lng:-99.0,zoom:5};
const fmt={
  time:t=>t?new Date(t).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"–",
  hour:t=>new Date(t).toLocaleTimeString([],{hour:"numeric"}),
  day:t=>new Date(t).toLocaleDateString([],{weekday:"short"}),
  n:(v,d)=>v==null||!isFinite(v)?"–":(+v).toFixed(d==null?0:d),
};
const WX={0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Cloudy",45:"Fog",48:"Fog",51:"Drizzle",53:"Drizzle",55:"Drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",80:"Showers",81:"Showers",82:"Heavy showers",95:"Thunderstorms",96:"Thunderstorms, hail",99:"Thunderstorms, hail"};
const spotById=id=>(S&&S.spots||[]).find(x=>x.id===id)||null;
// Public fishing places (piers, jetties, ramps, parks) from OpenStreetMap, refreshed weekly.
const PLACE_KINDS={pier:{name:"Pier",color:"#C8553D",type:"pier"},jetty:{name:"Jetty",color:"#6B4E9B",type:"jetty"},fishing:{name:"Fishing spot",color:"#2F7D4F",type:"other"},park:{name:"Park",color:"#3B7A2A",type:"bank"},ramp:{name:"Boat ramp",color:"#2E86AB",type:"ramp"}};
let PLACES=null,placesP=null;
function loadPlaces(){if(PLACES)return Promise.resolve(PLACES);if(!placesP)placesP=fetch("data/places.json").then(r=>r.ok?r.json():{places:[]}).catch(()=>({places:[]})).then(j=>{PLACES=j.places||[];PLACES_META=j;return PLACES;});return placesP;}
let PLACES_META=null;
// What the spot page is showing: a saved spot (#spot-id), a public place (#place-id) or a point (#at-lat,lng)
function currentTarget(){
  const h=decodeURIComponent((location.hash||"").slice(1));
  if(h.startsWith("spot-"))return spotById(h.slice(5));
  if(h.startsWith("place-")){const pl=(PLACES||[]).find(x=>x.id===h.slice(6));if(!pl)return PLACES?false:null;
    return {id:"place-"+pl.id,name:pl.n,lat:pl.lat,lng:pl.lng,type:PLACE_KINDS[pl.k].type,share:"place",kind:pl.k,notes:"",fee:pl.fee,access:pl.access};}
  if(h.startsWith("at-")){const [a,b]=h.slice(3).split(",").map(Number);if(!isFinite(a)||!isFinite(b))return false;
    return {id:"at-"+a.toFixed(4)+","+b.toFixed(4),name:nearName(a,b),lat:a,lng:b,type:"other",share:"point",notes:""};}
  return false;
}
// Closest public place to a point, for naming dropped pins and the "near you" list
function nearPlace(lat,lng,maxMi){const n=Data.nearest(PLACES||[],lat,lng);return n&&n.miles<=(maxMi||3)?{p:n.s,miles:n.miles}:null;}
function nearName(lat,lng){const n=nearPlace(lat,lng,5);return n?(n.miles<0.15?n.p.n:"Near "+n.p.n):"Dropped pin";}
function mapsLink(lat,lng){return /iPhone|iPad|Macintosh/.test(navigator.userAgent)?`https://maps.apple.com/?daddr=${lat},${lng}`:`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;}
function showOnMap(lat,lng){try{localStorage.setItem("tb-mapview",JSON.stringify({lat,lng,zoom:15}))}catch(e){}if(MAP)MAP.jumpTo({center:[lng,lat],zoom:15});location.hash="#map";}
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const COND={}; // latest conditions per spot id

// "Source · station · distance · age", amber when it's older than its freshness limit
function srcTag(o,kind){
  if(!o)return "";
  const st=o.station?` · ${esc(o.station.name)} (${fmt.n(o.station.miles,1)} mi)`:"";
  const far=o.station&&o.station.far?` <b class="warnword">station is ${fmt.n(o.station.miles)} mi away</b>`:"";
  const old=Data.stale(o.at,kind||"measured");
  return `<div class="src${old?" stale":""}">${esc(o.src)}${st} · ${old?"stale, ":""}${Data.age(o.at)}${far}</div>`;
}
function arrow(dir){return dir==null?"":`<span class="arrow" style="--d:${(dir+180)%360}deg" aria-label="from ${Data.compass(dir)}">↑</span>`;}

// ---------- Today ----------
function homeCenter(){const sp=(S.spots||[])[0];if(sp)return {lat:sp.lat,lng:sp.lng,name:sp.name};
  let v=null;try{v=JSON.parse(localStorage.getItem("tb-mapview"))}catch(e){}return v?{lat:v.lat,lng:v.lng,name:"map area"}:null;}
function solunarCard(lat,lng,title){
  const d=Solunar.forDay(new Date(),lat,lng),now=Date.now();
  const next=d.periods.find(p=>p.end>now);
  return `<div class="card"><div class="kicker">Sun and moon · ${esc(title)}</div>
    <div class="grid3">
      <div><div class="big">${fmt.time(d.sunrise)}</div><div class="muted small">Sunrise</div></div>
      <div><div class="big">${fmt.time(d.sunset)}</div><div class="muted small">Sunset</div></div>
      <div><div class="big">${Math.round(d.illumination*100)}%</div><div class="muted small">${d.phaseName}</div></div>
    </div>
    <div class="periods">${d.periods.map(p=>`<div class="period ${p.kind}${p.start<=now&&p.end>now?" now":""}${p.end<now?" past":""}">
      <b>${p.kind==="major"?"Major":"Minor"}</b> ${fmt.time(p.start)} to ${fmt.time(p.end)} <span class="muted small">${p.label}${p.prime?" · near sunrise/sunset":""}</span></div>`).join("")||`<p class="muted small">No solunar periods today.</p>`}</div>
    ${next?`<p class="small muted" style="margin:8px 0 0">${next.start<=now?"In a "+next.kind+" period now, until "+fmt.time(next.end):"Next: "+next.kind+" period at "+fmt.time(next.start)}. Computed on your phone.</p>`:""}</div>`;
}
function spotSummary(sp){
  const c=COND[sp.id];
  if(!c)return `<span class="muted small">Loading conditions…</span>`;
  const w=Data.windNow(c),bits=[];
  if(w)bits.push(`${arrow(w.dir)} ${fmt.n(w.speed)} mph ${Data.compass(w.dir)}${w.gust?` (gusts ${fmt.n(w.gust)})`:""}`);
  const nt=Data.nextTides(c,1)[0];if(nt)bits.push(`${nt.type==="H"?"High":"Low"} tide ${fmt.time(nt.t)}`);
  if(c.waterTemp)bits.push(`Water ${fmt.n(c.waterTemp.v)}°F`);
  if(c.lake&&c.lake.pct!=null)bits.push(`${esc(c.lake.name)} ${fmt.n(c.lake.pct,1)}% full`);
  if(c.river&&c.river.flow)bits.push(`River ${fmt.n(c.river.flow.v)} cfs`);
  if(c.alerts&&c.alerts.length)bits.unshift(`<b class="warnword">${esc(c.alerts[0].event)}</b>`);
  return `<span class="small">${bits.join(" · ")||"No data yet"}</span>${w?`<div class="src${Data.stale(w.at,w.measured?"measured":"forecast")?" stale":""}">Wind: ${w.measured?"measured":"forecast"}, ${Data.age(w.at)}</div>`:""}`;
}
function renderToday(){
  const h=new Date().getHours(),hi=h<4?"Late night":h<12?"Morning":h<17?"Afternoon":"Evening";
  const who=S.me.name&&S.me.name!=="You"?", "+esc(S.me.name):"";
  const spots=(S.spots||[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
  const hc=homeCenter();
  $("#p-today").innerHTML=`
    <div class="hello"><div class="kicker">${new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</div><h2>${hi}${who}</h2></div>
    <div class="row" style="align-items:baseline"><h3 class="grow">Your spots</h3><a href="#map" class="x">+ Add on map</a></div>
    ${spots.length?spots.map(sp=>`<a class="card spotcard" href="#spot-${esc(sp.id)}">
        <div class="row" style="align-items:center;gap:8px"><b class="grow">${esc(sp.name)}</b>${shareChip(sp)}</div>
        <div class="muted small">${typeName(sp.type)}</div>
        <div style="margin-top:6px">${spotSummary(sp)}</div></a>`).join("")
      :`<div class="card"><h3>No spots yet</h3><p class="muted">Open the map: tap any pier, jetty, park or ramp, or long-press where you fish. Each spot gets its own live forecast.</p><a class="btn" href="#map">Open the map</a></div>`}
    ${recentCatchesCard()}
    <div id="nearYou"></div>
    ${hc?solunarCard(hc.lat,hc.lng,hc.name):""}`;
  nearYou(spots.length?4:6);
  spots.forEach(sp=>Data.load(sp,c=>{if(c){COND[sp.id]=c;if(page()==="today"){const el=document.querySelector(`a[href="#spot-${CSS.escape(sp.id)}"] > div:last-child`);if(el)el.innerHTML=spotSummary(sp);}}}));
}
function recentCatchesCard(){const ks=(S.catches||[]).slice(0,3);if(!ks.length)return "";
  return `<div class="row" style="align-items:baseline;margin-top:6px"><h3 class="grow">Latest catches</h3><a href="#catches" class="x">All</a></div>${ks.map(catchCard).join("")}`;}
// Closest public fishing places to the person (or to where the map was last left)
function nearYou(n){
  const draw=(lat,lng,where)=>loadPlaces().then(list=>{const el=$("#nearYou");if(!el||!list.length)return;
    const near=list.map(p=>({p,mi:Data.miles(lat,lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,n).filter(x=>x.mi<60);
    if(!near.length)return;
    el.innerHTML=`<div class="row" style="align-items:baseline;margin-top:6px"><h3 class="grow">Places ${where}</h3><a href="#map" class="x">Map</a></div>
      <div class="card" style="padding:4px 14px"><ul class="list">${near.map(({p,mi})=>`<li><a class="placerow" href="#place-${esc(p.id)}"><i style="--c:${PLACE_KINDS[p.k].color}"></i><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${PLACE_KINDS[p.k].name}${p.fee?" · fee":""}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></a></li>`).join("")}</ul></div>`;});
  let v=null;try{v=JSON.parse(localStorage.getItem("tb-here"))}catch(e){}
  if(v&&Date.now()-v.at<30*60e3)return draw(v.lat,v.lng,"near you");
  const mv=homeCenter();if(mv)draw(mv.lat,mv.lng,"near "+(mv.name==="map area"?"the map area":mv.name));
  if(navigator.geolocation&&navigator.permissions)navigator.permissions.query({name:"geolocation"}).then(r=>{if(r.state!=="granted")return;
    navigator.geolocation.getCurrentPosition(p=>{const here={lat:p.coords.latitude,lng:p.coords.longitude,at:Date.now()};try{localStorage.setItem("tb-here",JSON.stringify(here))}catch(e){}if(page()==="today")draw(here.lat,here.lng,"near you");},()=>{},{timeout:8000,maximumAge:600000});}).catch(()=>{});
}
function shareChip(sp){
  if(sp.share==="place")return `<span class="chip">Public ${esc(PLACE_KINDS[sp.kind].name.toLowerCase())}</span>`;
  if(sp.share==="point")return `<span class="chip">Not saved</span>`;
  if(sp.share!=="crew")return `<span class="chip">Only me</span>`;
  const m=S.crew&&S.crew.members&&S.crew.members[sp.by];
  return `<span class="chip crew" style="--c:${esc(m?m.color:"#888")}">Crew${m&&sp.by!==S.me.uid?" · "+esc(m.name):""}</span>`;
}

// ---------- Spot page ----------
let spotTimer=null;
function renderSpot(){
  const el=$("#p-spot"),hash=location.hash;
  if(hash.startsWith("#place-")&&!PLACES){el.innerHTML=`<div class="card"><p class="muted" style="margin:0">Loading…</p></div>`;loadPlaces().then(()=>{if(location.hash===hash)renderSpot();});return;}
  const sp=currentTarget();
  if(!sp){el.innerHTML=`<div class="card"><p class="muted" style="margin:0">${S.spots?"That spot isn't here anymore.":"Loading…"}</p><a href="#today">Back</a></div>`;return;}
  const saved=sp.share==="me"||sp.share==="crew";
  const c=COND[sp.id]||Data.cached(sp.id);
  el.innerHTML=`<div class="row" style="align-items:center"><a href="${saved?"#today":"#map"}" class="x" style="padding-left:0">‹ ${saved?"Today":"Map"}</a><span class="grow"></span>
      <button class="x" id="spRefresh">Refresh</button>${saved?`<button class="x" id="spEdit">Edit</button>`:""}</div>
    <div><h2>${esc(sp.name)}</h2><div class="muted small">${sp.share==="place"?esc(PLACE_KINDS[sp.kind].name):typeName(sp.type)} · ${shareChip(sp)}${sp.fee?" · fee":""}${sp.access?" · access: "+esc(sp.access):""}</div>
      ${sp.notes?`<p class="small" style="margin:6px 0 0">${esc(sp.notes)}</p>`:""}
      <div class="row" style="margin-top:10px;flex-wrap:wrap">${saved?"":`<button class="btn" id="spSave">Save to my spots</button>`}
        <button class="btn ghost" id="spCatch">Log a catch here</button><a class="btn ghost" href="${mapsLink(sp.lat,sp.lng)}" target="_blank" rel="noopener">Directions</a><button class="btn ghost" id="spMap">On map</button></div></div>
    ${spotCatches(sp)}
    <div id="spBody">${c?spotBody(sp,c):`<div class="card"><p class="muted" style="margin:0">Getting live conditions…</p></div>`}</div>`;
  $("#spMap").onclick=()=>showOnMap(sp.lat,sp.lng);
  $("#spCatch").onclick=()=>catchSheet(null,{lat:sp.lat,lng:sp.lng,place:sp.name==="Dropped pin"?"":sp.name,spot:sp.share==="point"?"":sp.id.startsWith("place-")?sp.id:"spot-"+sp.id});
  if(saved)$("#spEdit").onclick=()=>spotSheet(sp);
  else $("#spSave").onclick=()=>spotSheet(null,{lat:sp.lat,lng:sp.lng,name:sp.share==="place"||sp.name!=="Dropped pin"?sp.name:"",type:sp.type});
  $("#spRefresh").onclick=()=>{toast("Refreshing…");load(true);};
  const load=force=>Data.load(sp,(n,fromCache,err)=>{if(n){COND[sp.id]=n;}const b=$("#spBody");if(b&&page()==="spot"&&(currentTarget()||{}).id===sp.id)b.innerHTML=n?spotBody(sp,n):`<div class="card"><p class="muted" style="margin:0">${err==="offline"?"No signal and nothing saved for this spot yet.":"Couldn't reach the data sources. Pull to refresh or try again."}</p></div>`;},force);
  load(false);
  clearInterval(spotTimer);spotTimer=setInterval(()=>{if(page()==="spot"&&document.visibilityState==="visible")load(false);else clearInterval(spotTimer);},30*60e3);
}
// Catches logged at this spot (or within a quarter mile of it)
function spotCatches(sp){const ks=(S.catches||[]).filter(k=>Data.miles(sp.lat,sp.lng,k.lat,k.lng)<0.25);if(!ks.length)return "";
  return `<div class="card" style="margin-top:12px"><div class="kicker">${ks.reduce((a,k)=>a+k.n,0)} fish logged here</div><ul class="list">${ks.slice(0,4).map(k=>`<li><a class="placerow" href="#catch-${esc(k.id)}"><span class="grow"><b>${esc(shortSpecies(k.species))}</b>${k.len?" "+lenTxt(k):""}<br><span class="muted small">${new Date(k.at).toLocaleDateString()} · ${esc(whoK(k).name)}${k.bait?" · "+esc(k.bait):""}</span></span></a></li>`).join("")}</ul>${ks.length>4?`<a href="#catches" class="x" style="padding-left:0">See all catches</a>`:""}</div>`;}
function spotBody(sp,c){
  const out=[],now=Date.now();
  if(c.alerts&&c.alerts.length)out.push(`<div class="banner bad"><b>${c.alerts.map(a=>esc(a.event)).join(", ")}</b><br><span class="small">${esc(c.alerts[0].headline||"")}</span><div class="src">National Weather Service · ${Data.age(c.alertsAt)}</div></div>`);
  // Wind
  const w=Data.windNow(c);
  if(w||c.forecast){
    const hrs=c.forecast?c.forecast.hourly.filter(x=>x.t>=now-30*60e3).slice(0,12):[];
    out.push(`<div class="card"><div class="kicker">Wind</div>
      ${w?`<div class="row" style="align-items:center;gap:14px"><div class="huge">${arrow(w.dir)}${fmt.n(w.speed)}<span class="unit">mph</span></div>
        <div><b>From the ${Data.compass(w.dir)}</b><br><span class="muted small">${w.gust!=null?"Gusts "+fmt.n(w.gust)+" mph":""}</span></div></div>
        ${srcTag(w,w.measured?"measured":"forecast")}`:""}
      ${!w||!w.measured?`<p class="muted small" style="margin:6px 0 0">${c.errors.stationWind?"The nearby wind station didn't answer, so this is the forecast.":"No NOAA wind station within 15 miles, so this is the forecast."}</p>`:""}
      ${hrs.length?`<div class="hours">${hrs.map(x=>`<div><div class="muted small">${fmt.hour(x.t)}</div><div>${arrow(x.dir)}</div><b>${fmt.n(x.wind)}</b><div class="muted small">g${fmt.n(x.gust)}</div></div>`).join("")}</div>${srcTag({src:"Hourly: "+c.forecast.src,at:c.forecast.at},"forecast")}`:""}
    </div>`);
  }
  // Tides
  if(c.tide){
    const off=Data.tideOffset(c),nt=Data.nextTides(c,4);
    out.push(`<div class="card"><div class="kicker">Tide</div>
      ${tideChart(c)}
      <div class="tides">${nt.map(x=>`<div><b>${x.type==="H"?"High":"Low"}</b> ${fmt.time(x.t)} <span class="muted small">${fmt.day(x.t)} · ${fmt.n(x.v,1)} ft</span></div>`).join("")}</div>
      ${srcTag(c.tide,"forecast")}
      ${off?`<p class="small" style="margin:8px 0 0"><b>Measured water is ${fmt.n(Math.abs(off.diff),1)} ft ${off.diff>=0?"above":"below"} the prediction</b>${Math.abs(off.diff)>=0.3?", likely wind pushing water "+(off.diff>=0?"in":"out"):""}.</p>${srcTag(Object.assign({},c.level,{at:off.at}),"measured")}`
        :c.level?`<p class="muted small" style="margin:8px 0 0">Measured water level isn't current right now.</p>`:`<p class="muted small" style="margin:8px 0 0">No measured water level station within 15 miles.</p>`}
    </div>`);
  }else if(c.errors&&c.errors.tide){out.push(`<div class="card"><div class="kicker">Tide</div><p class="muted small" style="margin:0">NOAA tides didn't answer: ${esc(c.errors.tide)}</p></div>`);}
  // Water and air
  const p=Data.pressure(c),rows=[];
  if(c.waterTemp)rows.push(`<div><div class="big">${fmt.n(c.waterTemp.v)}°F</div><div class="muted small">Water</div>${srcTag(c.waterTemp,"measured")}</div>`);
  else if(c.marine&&c.marine.sst!=null)rows.push(`<div><div class="big">${fmt.n(c.marine.sst)}°F</div><div class="muted small">Water (model)</div>${srcTag(c.marine,"forecast")}</div>`);
  else if(c.river&&c.river.wtemp)rows.push(`<div><div class="big">${fmt.n(c.river.wtemp.v*9/5+32)}°F</div><div class="muted small">Water</div>${srcTag({src:c.river.src,at:c.river.wtemp.at,station:{name:c.river.name,miles:c.river.miles}},"river")}</div>`);
  if(c.forecast)rows.push(`<div><div class="big">${fmt.n(c.forecast.now.temp)}°F</div><div class="muted small">Air · ${WX[c.forecast.now.code]||""}</div>${srcTag(c.forecast,"forecast")}</div>`);
  if(p)rows.push(`<div><div class="big">${fmt.n(p.v*Data.HPA2IN,2)}<span class="unit">inHg</span></div><div class="muted small">Pressure ${Data.trend(p.change)}${p.change!=null?` (${p.change>0?"+":""}${fmt.n(p.change*Data.HPA2IN,2)} in 3 hr)`:""}</div>${srcTag(p,p.station?"measured":"forecast")}</div>`);
  if(rows.length)out.push(`<div class="card"><div class="kicker">Water and air</div><div class="grid2">${rows.join("")}</div></div>`);
  // Waves
  if(c.marine&&c.marine.wave!=null)out.push(`<div class="card"><div class="kicker">Waves (offshore model)</div>
    <div class="big">${fmt.n(c.marine.wave,1)} ft <span class="muted small">${c.marine.period!=null?"every "+fmt.n(c.marine.period)+" s ":""}${c.marine.dir!=null?"from the "+Data.compass(c.marine.dir):""}</span></div>
    ${srcTag(c.marine,"forecast")}<p class="muted small" style="margin:6px 0 0">Model grid point ${fmt.n(c.marine.gridMiles,1)} mi away. Bays and surf can differ; not for navigation.</p></div>`);
  // Freshwater
  if(c.lake)out.push(`<div class="card"><div class="kicker">Lake level</div><div class="big">${esc(c.lake.name)}: ${fmt.n(c.lake.pct,1)}% full</div>
    <div class="muted small">${fmt.n(c.lake.elev,2)} ft, ${c.lake.pool!=null?fmt.n(c.lake.elev-c.lake.pool,2)+" ft vs. normal pool":""}</div>${srcTag(Object.assign({},c.lake,{station:{name:"daily reading",miles:c.lake.miles}}),"lake")}</div>`);
  if(c.river)out.push(`<div class="card"><div class="kicker">River gauge</div><div><b>${esc(c.river.name)}</b></div>
    <div class="grid2">${c.river.flow?`<div><div class="big">${fmt.n(c.river.flow.v)}<span class="unit">cfs</span></div><div class="muted small">Flow</div></div>`:""}${c.river.height?`<div><div class="big">${fmt.n(c.river.height.v,2)}<span class="unit">ft</span></div><div class="muted small">Gauge height</div></div>`:""}</div>
    ${srcTag({src:c.river.src,at:(c.river.flow||c.river.height||{}).at,station:{name:c.river.id.replace("USGS-","USGS "),miles:c.river.miles}},"river")}</div>`);
  // Sun and moon
  out.push(solunarCard(sp.lat,sp.lng,sp.name));
  const errs=Object.keys(c.errors||{}).filter(k=>!["stationWind"].includes(k)||!w);
  if(errs.length)out.push(`<p class="muted small">Didn't answer this time: ${errs.map(k=>({tide:"NOAA tides",level:"NOAA water level",stationWind:"NOAA wind",stationPressure:"NOAA pressure",waterTemp:"NOAA water temp",forecast:"Open-Meteo forecast",marine:"Open-Meteo marine",alerts:"NWS alerts",river:"USGS"}[k]||k)).join(", ")}. Older readings stay marked with their age.</p>`);
  out.push(`<p class="muted small">Checked ${Data.age(c.fetchedAt)}. Updates every 30 minutes while open. Planning only, not for navigation.</p>`);
  return out.join("");
}
// Today's predicted tide (line) with measured water level (dots) and a "now" marker.
function tideChart(c){
  const d0=new Date();d0.setHours(0,0,0,0);const t0=d0.getTime(),t1=t0+24*3600e3;
  const pts=c.tide.curve.filter(p=>p.t>=t0&&p.t<=t1&&p.v!=null);if(pts.length<4)return "";
  const obs=(c.level&&c.level.points||[]).filter(p=>p.t>=t0&&p.t<=t1);
  const vs=pts.map(p=>p.v).concat(obs.map(p=>p.v)),lo=Math.min(...vs)-0.2,hi=Math.max(...vs)+0.2;
  const W=340,H=120,X=t=>8+(t-t0)/(t1-t0)*(W-16),Y=v=>H-18-(v-lo)/(hi-lo)*(H-34);
  const line=pts.map((p,i)=>(i?"L":"M")+X(p.t).toFixed(1)+" "+Y(p.v).toFixed(1)).join("");
  const nx=X(Date.now()),hl=c.tide.hilo.filter(p=>p.t>=t0&&p.t<=t1);
  return `<svg class="tidechart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Today's tide curve">
    <path d="${line}L${X(pts.at(-1).t)} ${H-18}L${X(pts[0].t)} ${H-18}Z" class="fill"/><path d="${line}" class="line"/>
    ${obs.filter((p,i)=>i%5===0).map(p=>`<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="2" class="obs"/>`).join("")}
    ${Date.now()<t1?`<line x1="${nx}" x2="${nx}" y1="4" y2="${H-18}" class="now"/>`:""}
    ${hl.map(p=>`<text x="${X(p.t).toFixed(1)}" y="${p.type==="H"?Y(p.v)-6:Y(p.v)+14}" text-anchor="middle" class="lbl">${fmt.time(p.t).replace(":00","")}</text>`).join("")}
    ${[6,12,18].map(h=>`<text x="${X(t0+h*3600e3)}" y="${H-4}" text-anchor="middle" class="ax">${h===12?"noon":h<12?h+"a":(h-12)+"p"}</text>`).join("")}
  </svg><div class="muted small">Line: predicted. ${obs.length?"Dots: measured.":""} Feet above mean lower low water.</div>`;
}

// ---------- Add / edit sheet ----------
async function guessWater(lat,lng){try{const R=await Data.refData();const n=Data.nearest(R.stations,lat,lng,s=>s.has.includes("tide"));return n&&n.miles<=12?"salt":"fresh";}catch(e){return "salt";}}
async function spotSheet(sp,at){
  const isNew=!sp;const live=S.mode==="live"&&S.crew;
  await loadPlaces();
  const np=isNew&&nearPlace(at.lat,at.lng,0.2);
  const d=sp||{name:at.name||"",type:at.type||(np?PLACE_KINDS[np.p.k].type:"other"),notes:"",share:live?"crew":"me",lat:at.lat,lng:at.lng};
  const nn=nearPlace(d.lat,d.lng,5);
  const canEdit=isNew||sp.share==="me"||sp.by===S.me.uid;
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<form class="card" id="sForm"><h3>${isNew?"Save this spot":"Edit spot"}</h3>
    <p class="muted small" style="margin:0 0 10px">${nn?(nn.miles<0.15?"At "+esc(nn.p.n):fmt.n(nn.miles,1)+" mi from "+esc(nn.p.n))+" · ":""}${fmt.n(d.lat,4)}, ${fmt.n(d.lng,4)}</p>
    ${canEdit?`
    <label class="lbl2" for="sName">Name</label><input id="sName" type="text" maxlength="60" required value="${esc(d.name)}" placeholder="${nn?esc(nn.p.n)+", north side":"e.g. Bob Hall Pier, north side"}">
    <label class="lbl2" for="sType">Type</label><select id="sType">${SPOT_TYPES.map(([k,v])=>`<option value="${k}"${k===d.type?" selected":""}>${v}</option>`).join("")}</select>
    <div class="lbl2">Who can see it</div><div class="seg" id="sShare">${[["me","Only me"],["crew","My crew"]].map(([k,v])=>`<button type="button" data-v="${k}" aria-pressed="${d.share===k}"${k==="crew"&&!live?" disabled":""}>${v}</button>`).join("")}</div>
    <label class="lbl2" for="sNotes">Notes</label><input id="sNotes" type="text" maxlength="500" value="${esc(d.notes)}" placeholder="Best tide, bait, parking…">
    <div class="row" style="margin-top:14px"><button class="btn" type="submit">${isNew?"Save spot":"Save changes"}</button><button class="btn ghost" type="button" id="sCancel">Cancel</button></div>
    ${isNew?`<button class="x" type="button" id="sPeek" style="margin-top:6px">Just check the forecast here (don't save)</button>`:""}
    ${!isNew?`<button class="x" type="button" id="sDel" style="color:var(--bad);margin-top:6px">Delete spot</button>`:""}`
    :`<p class="muted">${esc(((S.crew&&S.crew.members[sp.by])||{name:"Another member"}).name)} added this spot, so only they can change it.</p>
      ${S.crew&&S.crew.owner===S.me.uid?`<button class="x" type="button" id="sDel" style="color:var(--bad)">Delete spot (crew owner)</button>`:""}
      <button class="btn ghost block" type="button" id="sCancel">Close</button>`}
  </form>`;
  document.body.appendChild(sh);
  const close=()=>sh.remove();
  sh.addEventListener("click",e=>{if(e.target===sh)close();});
  sh.querySelector("#sCancel").onclick=close;
  sh.querySelectorAll(".seg").forEach(g=>g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));}));
  const pk=sh.querySelector("#sPeek");if(pk)pk.onclick=()=>{close();location.hash="#at-"+d.lat.toFixed(5)+","+d.lng.toFixed(5);};
  const del=sh.querySelector("#sDel");if(del)del.onclick=()=>{if(confirm("Delete "+sp.name+"?")){BE.deleteSpot(sp);close();location.hash="#today";}};
  const f=sh.querySelector("#sForm");
  f.onsubmit=async e=>{e.preventDefault();if(!canEdit)return close();
    const val=g=>sh.querySelector(g+" [aria-pressed=true]").dataset.v;
    const p={name:sh.querySelector("#sName").value.trim(),type:sh.querySelector("#sType").value,share:val("#sShare"),notes:sh.querySelector("#sNotes").value.trim(),lat:d.lat,lng:d.lng};
    if(!p.name)return;
    p.water=d.water||await guessWater(d.lat,d.lng); // stored for later features; the app works it out from the location
    let id;if(isNew)id=BE.addSpot(p);else{id=BE.updateSpot(sp,p);delete COND[sp.id];try{localStorage.removeItem("tb-cond:"+sp.id)}catch(e){}}
    close();toast(isNew?"Spot saved":"Spot updated");if(id)location.hash="#spot-"+id;};
  if(canEdit&&isNew)setTimeout(()=>sh.querySelector("#sName").focus(),50);
}

// ---------- Map ----------
let MAP=null,markers={},meMarker=null;
function loadMapLib(){
  if(window.maplibregl)return Promise.resolve();
  return new Promise((res,rej)=>{const l=document.createElement("link");l.rel="stylesheet";l.href="vendor/maplibre-gl.css";document.head.appendChild(l);
    const s=document.createElement("script");s.src="vendor/maplibre-gl.js";s.onload=res;s.onerror=()=>rej(new Error("map library didn't load"));document.head.appendChild(s);});
}
// Base maps and overlays. Each overlay is a raster or data layer the person turns on or off;
// the choice is remembered on this phone.
const ENC_PARAMS=encodeURIComponent(JSON.stringify({ECDISParameters:{version:"10.9",DynamicParameters:{Parameter:[
  {name:"DisplayDepthUnits",value:2},{name:"TwoDepthShades",value:2},{name:"SafetyContour",value:2},{name:"ShallowContour",value:1},{name:"DeepContour",value:3},{name:"AreaSymbolizationType",value:2},{name:"DisplayCategory",value:"1,2,4"}]}}}));
const BASES=[
  ["sat","Satellite","Photo of the ground and water"],
  ["osm","Street","Roads, parks and place names"],
  ["topo","Topo","USGS topographic map with creeks and contours"],
  ["ocean","Ocean floor","Shaded Gulf sea floor (best zoomed out)"]];
const OVERLAYS=[
  ["places","Fishing places","Piers, jetties, ramps, parks and fishing spots"],
  ["depth","Water depth","NOAA chart soundings and depth contours in feet for bays, channels and the Gulf. Zoom in to see numbers."],
  ["radar","Rain radar","NWS radar, updated every 5 minutes"],
  ["catches","Catches","Where you and your crew caught fish"],
  ["stations","Tide and lake gauges","Where TexBite's measured tide, wind and lake readings come from"],
  ["river","River access","TPWD paddling and fishing access sites on rivers"]];
function layerPrefs(){let p=null;try{p=JSON.parse(localStorage.getItem("tb-layers"))}catch(e){}
  return Object.assign({base:"sat",places:true,catches:true,depth:false,radar:false,stations:false,river:false},p||{});}
function saveLayerPrefs(p){try{localStorage.setItem("tb-layers",JSON.stringify(p))}catch(e){}}
function radarStamp(){return Math.floor(Date.now()/300000);} // new radar tiles every 5 minutes
function mapStyleSpec(){
  const esri=s=>`https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`;
  return {version:8,glyphs:"https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources:{
    sat:{type:"raster",tiles:[esri("World_Imagery")],tileSize:256,maxzoom:19,attribution:"Imagery © Esri, Maxar, Earthstar Geographics"},
    labels:{type:"raster",tiles:[esri("Reference/World_Boundaries_and_Places")],tileSize:256,maxzoom:19},
    osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,maxzoom:19,attribution:"© OpenStreetMap contributors"},
    topo:{type:"raster",tiles:["https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}"],tileSize:256,maxzoom:16,attribution:"USGS The National Map"},
    ocean:{type:"raster",tiles:[esri("Ocean/World_Ocean_Base")],tileSize:256,maxzoom:13,attribution:"Esri, GEBCO, NOAA, Garmin"},
    oceanref:{type:"raster",tiles:[esri("Ocean/World_Ocean_Reference")],tileSize:256,maxzoom:13},
    depth:{type:"raster",tiles:[`https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png&transparent=true&f=image&display_params=${ENC_PARAMS}`],tileSize:512,minzoom:7,maxzoom:18,attribution:"Depths: NOAA nautical charts (not for navigation)"},
    radar:{type:"raster",tiles:["https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t="+radarStamp()],tileSize:256,maxzoom:10,attribution:"Radar: NWS via Iowa Environmental Mesonet"},
    river:{type:"raster",tiles:["https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&transparent=true&f=image"],tileSize:512,minzoom:7,attribution:"River access: TPWD"},
    places:{type:"geojson",data:{type:"FeatureCollection",features:[]}},
    stations:{type:"geojson",data:{type:"FeatureCollection",features:[]}},
    catches:{type:"geojson",data:{type:"FeatureCollection",features:[]}}},
  layers:[
    {id:"sat",type:"raster",source:"sat"},{id:"osm",type:"raster",source:"osm"},{id:"topo",type:"raster",source:"topo"},
    {id:"ocean",type:"raster",source:"ocean"},{id:"oceanref",type:"raster",source:"oceanref"},{id:"labels",type:"raster",source:"labels"},
    {id:"depth",type:"raster",source:"depth",paint:{"raster-opacity":0.85}},
    {id:"river",type:"raster",source:"river"},
    {id:"radar",type:"raster",source:"radar",paint:{"raster-opacity":0.7}},
    {id:"stations",type:"circle",source:"stations",minzoom:6,paint:{"circle-radius":5,"circle-color":["match",["get","t"],"lake","#1C6E8C","#0B3954"],"circle-stroke-color":"#fff","circle-stroke-width":2}},
    {id:"stations-label",type:"symbol",source:"stations",minzoom:10,layout:{"text-field":["get","n"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.1],"text-anchor":"top","text-optional":true},paint:{"text-color":"#0B3954","text-halo-color":"#fff","text-halo-width":1.5}},
    {id:"places-dot",type:"circle",source:"places",maxzoom:9,paint:{"circle-radius":["interpolate",["linear"],["zoom"],5,2.5,9,4.5],"circle-color":["match",["get","k"],...Object.entries(PLACE_KINDS).flatMap(([k,v])=>[k,v.color]),"#555"],"circle-stroke-color":"#fff","circle-stroke-width":1}},
    {id:"places-icon",type:"symbol",source:"places",minzoom:9,layout:{"icon-image":["concat","pk-",["get","k"]],"icon-size":["interpolate",["linear"],["zoom"],9,0.6,13,0.9],"icon-allow-overlap":true,"symbol-sort-key":["match",["get","k"],"pier",0,"jetty",1,"fishing",2,"park",3,4]}},
    {id:"catches-dot",type:"circle",source:"catches",paint:{"circle-radius":["interpolate",["linear"],["zoom"],6,3,12,6],"circle-color":["get","c"],"circle-stroke-color":"#fff","circle-stroke-width":2}},
    {id:"catches-label",type:"symbol",source:"catches",minzoom:12,layout:{"text-field":["get","label"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.1],"text-anchor":"top","text-optional":true},paint:{"text-color":"#fff","text-halo-color":"rgba(0,0,0,.85)","text-halo-width":1.5}},
    {id:"places-label",type:"symbol",source:"places",minzoom:11,layout:{"text-field":["get","n"],"text-font":["Noto Sans Regular"],"text-size":12,"text-offset":[0,1.4],"text-anchor":"top","text-max-width":9,"text-optional":true},paint:{"text-color":"#fff","text-halo-color":"rgba(0,0,0,.85)","text-halo-width":1.6}}]};
}
// Icons drawn on a canvas so they work offline and need no image files: a colored badge with a white symbol.
function placeIcon(kind){
  const r=2,S2=40*r,c=document.createElement("canvas");c.width=c.height=S2;const g=c.getContext("2d");
  g.scale(r,r);g.beginPath();g.arc(20,20,17,0,7);g.fillStyle=PLACE_KINDS[kind].color;g.fill();g.lineWidth=3;g.strokeStyle="#fff";g.stroke();
  g.fillStyle=g.strokeStyle="#fff";g.lineWidth=2.6;g.lineCap="round";g.lineJoin="round";g.beginPath();
  if(kind==="pier"){g.moveTo(9,15);g.lineTo(31,15);g.moveTo(14,15);g.lineTo(14,29);g.moveTo(20,15);g.lineTo(20,29);g.moveTo(26,15);g.lineTo(26,29);g.stroke();
    g.beginPath();g.moveTo(9,29);g.quadraticCurveTo(12,26,15,29);g.quadraticCurveTo(18,32,21,29);g.quadraticCurveTo(24,26,27,29);g.quadraticCurveTo(29,31,31,29);g.lineWidth=1.8;g.stroke();}
  else if(kind==="jetty"){[[12,24,5],[20,21,5.5],[28,18,5]].forEach(([x,y,s])=>{g.moveTo(x+s,y);g.arc(x,y,s,0,7);});g.fill();
    g.beginPath();g.moveTo(8,31);g.quadraticCurveTo(12,28,16,31);g.quadraticCurveTo(20,34,24,31);g.lineWidth=1.8;g.stroke();}
  else if(kind==="ramp"){g.moveTo(8,28);g.lineTo(32,28);g.lineTo(32,14);g.closePath();g.fill();
    g.beginPath();g.moveTo(11,20);g.lineTo(23,20);g.moveTo(17,20);g.lineTo(13,26);g.lineWidth=0;}
  else if(kind==="park"){g.moveTo(20,8);g.lineTo(29,21);g.lineTo(24,21);g.lineTo(31,29);g.lineTo(9,29);g.lineTo(16,21);g.lineTo(11,21);g.closePath();g.fill();
    g.fillRect(18.5,28,3,5);}
  else{ // fishing spot: a fish
    g.ellipse(18,20,9,5.5,0,0,7);g.fill();g.beginPath();g.moveTo(26,20);g.lineTo(32,14);g.lineTo(32,26);g.closePath();g.fill();
    g.beginPath();g.arc(14,19,1.4,0,7);g.fillStyle=PLACE_KINDS.fishing.color;g.fill();}
  return {width:S2,height:S2,data:g.getImageData(0,0,S2,S2).data};
}
function applyLayers(){
  if(!MAP||!MAP.getLayer("sat"))return;const p=layerPrefs(),vis=(id,on)=>{if(MAP.getLayer(id))MAP.setLayoutProperty(id,"visibility",on?"visible":"none");};
  vis("sat",p.base==="sat");vis("labels",p.base==="sat");vis("osm",p.base==="osm");vis("topo",p.base==="topo");vis("ocean",p.base==="ocean");vis("oceanref",p.base==="ocean");
  ["places-dot","places-icon","places-label"].forEach(l=>vis(l,p.places));
  vis("depth",p.depth);vis("radar",p.radar);vis("river",p.river);vis("stations",p.stations);vis("catches-dot",p.catches);vis("catches-label",p.catches);vis("stations-label",p.stations);
  const lg=$("#mLegend");if(lg)lg.innerHTML=p.places?`<b class="lk">Key</b>`+Object.entries(PLACE_KINDS).map(([k,v])=>`<span><i style="--c:${v.color}"></i>${v.name}</span>`).join(""):"";
  if(lg)lg.hidden=!p.places;
}
function layersSheet(){
  const p=layerPrefs(),sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card" role="dialog" aria-label="Map layers"><div class="row" style="align-items:center"><h3 class="grow" style="margin:0">Map layers</h3><button class="x" data-close>Done</button></div>
    <div class="kicker" style="margin-top:12px">Map</div><div class="basegrid">${BASES.map(([k,n,h])=>`<button type="button" class="basebtn" data-base="${k}" aria-pressed="${p.base===k}"><b>${n}</b><span class="muted small">${h}</span></button>`).join("")}</div>
    <div class="kicker" style="margin-top:14px">Show on the map</div>
    ${OVERLAYS.map(([k,n,h])=>`<label class="toggle"><input type="checkbox" data-ov="${k}" ${p[k]?"checked":""}><span>${n}<br><span class="muted small">${h}</span></span></label>`).join("")}
    <p class="muted small" style="margin:10px 0 0">Depths are from NOAA charts and cover the coast, bays and ship channels. Freshwater lakes don't have free depth maps, so lake depth isn't shown. Charts are for planning, not navigation.</p></div>`;
  const close=()=>sh.remove();
  sh.addEventListener("click",e=>{
    if(e.target===sh||e.target.closest("[data-close]"))return close();
    const b=e.target.closest("[data-base]");if(b){const q=layerPrefs();q.base=b.dataset.base;saveLayerPrefs(q);sh.querySelectorAll("[data-base]").forEach(x=>x.setAttribute("aria-pressed",x===b));applyLayers();}});
  sh.querySelectorAll("[data-ov]").forEach(i=>i.onchange=()=>{const q=layerPrefs();q[i.dataset.ov]=i.checked;saveLayerPrefs(q);applyLayers();
    if(i.dataset.ov==="depth"&&i.checked&&MAP.getZoom()<11)toast("Zoom in on a bay to see depths in feet");});
  document.body.appendChild(sh);
}
// Find a place by name; closest matches to the map view first
function searchSheet(){
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card" role="dialog" aria-label="Search places" style="min-height:60vh"><div class="row" style="align-items:center"><input id="qIn" type="search" placeholder="Pier, jetty, park or ramp name" class="grow" autocomplete="off"><button class="x" data-close>Close</button></div><ul class="list" id="qList"></ul></div>`;
  document.body.appendChild(sh);const inp=sh.querySelector("#qIn");inp.focus();
  const c=MAP?MAP.getCenter():{lat:TX_CENTER.lat,lng:TX_CENTER.lng};
  const run=()=>loadPlaces().then(list=>{const q=inp.value.trim().toLowerCase();
    const hits=list.filter(p=>!q||p.n.toLowerCase().includes(q)||PLACE_KINDS[p.k].name.toLowerCase().includes(q)).map(p=>({p,mi:Data.miles(c.lat,c.lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,30);
    sh.querySelector("#qList").innerHTML=hits.length?hits.map(({p,mi})=>`<li><button type="button" class="placerow" data-id="${esc(p.id)}"><i style="--c:${PLACE_KINDS[p.k].color}"></i><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${PLACE_KINDS[p.k].name}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></button></li>`).join(""):`<li class="muted">No places match. Try part of the name, like "pier" or "Galveston".</li>`;});
  inp.oninput=run;run();
  sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))return sh.remove();
    const b=e.target.closest("[data-id]");if(b){const p=PLACES.find(x=>x.id===b.dataset.id);sh.remove();if(MAP)MAP.jumpTo({center:[p.lng,p.lat],zoom:14});location.hash="#place-"+p.id;}});
}
function renderMap(){
  const el=$("#p-map");
  if(!el.querySelector("#map")){
    el.innerHTML=`<div id="map"></div>
      <div class="mapbtns"><button type="button" id="mLayers" class="mbtn" aria-label="Map layers">Layers</button><button type="button" id="mLocate" class="mbtn" aria-label="Show my location">◎</button></div>
      <div class="legend" id="mLegend" hidden></div>
      <button type="button" id="mAdd" class="fab" aria-label="Check or save the spot at the crosshair">+</button><div class="cross" aria-hidden="true"></div>
      <button type="button" id="mSearch" class="msearch">Search piers, jetties, parks…</button>
      ${lsGet("tb-hint")?"":`<div class="maphint" id="mHint">Tap a place, long-press the map, or line up the crosshair and tap +</div>`}`;
    loadMapLib().then(initMap).catch(e=>{el.querySelector("#map").innerHTML=`<div class="card" style="margin:16px"><p class="muted" style="margin:0">The map needs a connection the first time it opens. ${esc(e.message)}</p></div>`;});
  }else if(MAP){MAP.resize();drawMarkers();}
}
function showMe(fly){
  if(!navigator.geolocation){if(fly)toast("Location isn't available");return;}
  navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.longitude,p.coords.latitude];
    if(!meMarker){const d=document.createElement("div");d.className="medot";meMarker=new maplibregl.Marker({element:d}).setLngLat(ll).addTo(MAP);}else meMarker.setLngLat(ll);
    if(fly)MAP.flyTo({center:ll,zoom:Math.max(MAP.getZoom(),fly===true?14:11)});},()=>{if(fly===true)toast("Location permission is off");},{enableHighAccuracy:true,timeout:10000});
}
function initMap(){
  let saved=null;try{saved=JSON.parse(localStorage.getItem("tb-mapview"))}catch(e){}
  const start=saved||TX_CENTER;
  MAP=new maplibregl.Map({container:"map",style:mapStyleSpec(),center:[start.lng,start.lat],zoom:start.zoom,maxZoom:19,attributionControl:{compact:true},dragRotate:false,pitchWithRotate:false});
  MAP.touchZoomRotate.disableRotation();
  if(!saved)showMe("first"); // first visit: start where the person is, if they allow it
  MAP.on("moveend",()=>{const c=MAP.getCenter();try{localStorage.setItem("tb-mapview",JSON.stringify({lat:c.lat,lng:c.lng,zoom:MAP.getZoom()}))}catch(e){}});
  MAP.on("load",()=>{
    Object.keys(PLACE_KINDS).forEach(k=>{if(!MAP.hasImage("pk-"+k))MAP.addImage("pk-"+k,placeIcon(k),{pixelRatio:2});});
    applyLayers();drawMarkers();
    loadPlaces().then(list=>MAP.getSource("places").setData({type:"FeatureCollection",features:list.map(p=>({type:"Feature",geometry:{type:"Point",coordinates:[p.lng,p.lat]},properties:{id:p.id,k:p.k,n:p.n}}))}));
    Data.refData().then(R=>MAP.getSource("stations").setData({type:"FeatureCollection",features:
      R.stations.map(s=>({type:"Feature",geometry:{type:"Point",coordinates:[s.lng,s.lat]},properties:{n:s.name,t:"noaa"}})).concat(
      R.lakes.map(l=>({type:"Feature",geometry:{type:"Point",coordinates:[l.lng,l.lat]},properties:{n:l.name+(l.pct!=null?" · "+(+l.pct).toFixed(1)+"% full":""),t:"lake"}})))}));
  });
  // radar tiles go stale; swap in fresh ones every 5 minutes while it's on
  setInterval(()=>{if(layerPrefs().radar&&MAP.getSource("radar"))MAP.getSource("radar").setTiles(["https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t="+radarStamp()]);},300000);
  const openPlace=e=>{const f=e.features&&e.features[0];if(f)location.hash="#place-"+f.properties.id;};
  MAP.on("click","catches-dot",e=>{const f=e.features&&e.features[0];if(f)location.hash="#catch-"+f.properties.id;});
  ["places-icon","places-dot","catches-dot"].forEach(l=>{MAP.on("click",l,openPlace);MAP.on("mouseenter",l,()=>MAP.getCanvas().style.cursor="pointer");MAP.on("mouseleave",l,()=>MAP.getCanvas().style.cursor="");});
  // long-press on phones, right-click on computers
  let timer=null,start0=null;
  MAP.on("touchstart",e=>{if(e.originalEvent.touches.length!==1)return;start0=e.point;timer=setTimeout(()=>{timer=null;spotSheet(null,{lat:e.lngLat.lat,lng:e.lngLat.lng});},550);});
  MAP.on("touchmove",e=>{if(timer&&start0&&Math.hypot(e.point.x-start0.x,e.point.y-start0.y)>8){clearTimeout(timer);timer=null;}});
  MAP.on("touchend",()=>{if(timer){clearTimeout(timer);timer=null;}});
  MAP.on("contextmenu",e=>spotSheet(null,{lat:e.lngLat.lat,lng:e.lngLat.lng}));
  $("#mAdd").onclick=()=>{const c=MAP.getCenter();spotSheet(null,{lat:c.lat,lng:c.lng});};
  $("#mLayers").onclick=layersSheet;
  $("#mSearch").onclick=searchSheet;
  const hideHint=()=>{const h=$("#mHint");if(h){h.remove();try{localStorage.setItem("tb-hint","1")}catch(e){}}};
  MAP.once("dragstart",()=>setTimeout(hideHint,4000));setTimeout(hideHint,15000);
  $("#mLegend").onclick=()=>{const l=$("#mLegend");l.classList.toggle("min");try{localStorage.setItem("tb-legend",l.classList.contains("min")?"min":"open")}catch(e){}};
  if(lsGet("tb-legend")!=="open")$("#mLegend").classList.add("min");
  $("#mLocate").onclick=()=>showMe(true);
  drawMarkers();
}
function drawMarkers(){
  if(!MAP)return;
  if(MAP.getSource("catches"))MAP.getSource("catches").setData(catchFeatures());
  const spots=S.spots||[],seen={};
  spots.forEach(sp=>{seen[sp.id]=1;
    const color=sp.share==="crew"?((S.crew&&S.crew.members[sp.by]||{}).color||"#888"):S.me.color;
    let m=markers[sp.id];
    if(!m){const d=document.createElement("button");d.type="button";d.className="pin";
      d.addEventListener("click",e=>{e.stopPropagation();location.hash="#spot-"+sp.id;});
      m=markers[sp.id]=new maplibregl.Marker({element:d,anchor:"bottom"}).setLngLat([sp.lng,sp.lat]).addTo(MAP);}
    const el=m.getElement();el.style.setProperty("--c",color);el.dataset.share=sp.share;el.setAttribute("aria-label",sp.name);
    el.innerHTML=`<span>${esc(sp.name)}</span>`;m.setLngLat([sp.lng,sp.lat]);});
  Object.keys(markers).forEach(id=>{if(!seen[id]){markers[id].remove();delete markers[id];}});
}
