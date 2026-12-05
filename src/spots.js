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
const PLACE_KINDS={pier:{name:"Pier",color:"#C8553D",type:"pier"},jetty:{name:"Jetty",color:"#6B4E9B",type:"jetty"},fishing:{name:"Fishing spot",color:"#2F7D4F",type:"other"},park:{name:"Park",color:"#3B7A2A",type:"bank"},ramp:{name:"Boat ramp",color:"#2E86AB",type:"ramp"},
  access:{name:"Water access",color:"#9A5B2E",type:"bank"},stocked:{name:"Stocked pond",color:"#B8860B",type:"bank"},attractor:{name:"Fish attractor",color:"#D9480F",type:"other"}};
let PLACES=null,placesP=null;
// Fishing places from OpenStreetMap, with boat ramps from the official Texas lists (TPWD and GLO) when they load
function loadPlaces(){if(PLACES)return Promise.resolve(PLACES);
  const get=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
  // plus TPWD's river access sites, trout ponds, state park piers and fish attractors (data/fw/spots.json)
  if(!placesP)placesP=Promise.all([get("data/places.json"),get("data/ramps.json"),get("data/fw/spots.json")]).then(([j,rj,fw])=>{j=j||{places:[]};let list=j.places||[];
    if(rj&&rj.ramps&&rj.ramps.length)list=list.filter(p=>p.k!=="ramp").concat(rj.ramps);
    if(fw&&fw.spots)list=list.concat(fw.spots.filter(p=>PLACE_KINDS[p.k]&&p.n).map(p=>Object.assign({tpwd:1},p)));
    PLACES=list;PLACES_META=j;return PLACES;});return placesP;}
// Shore anglers see the ramps OpenStreetMap shows; kayak and boat anglers see every public ramp
const placeShown=p=>p.k!=="ramp"||p.osm||!p.src||!!craft();
function rampInfo(p){if(!p||p.k!=="ramp")return [];const o=[];if(p.w&&!new RegExp(p.w.replace(/[^\w ]/g,"."),"i").test(p.n))o.push(p.w);
  if(p.fee)o.push(p.fee==="Free"?"Free ramp":p.fee==="Fee"?"Ramp fee":p.fee+" ramp fee");if(p.park)o.push(p.park==="Free"?"Free parking":p.park+" parking");
  if(p.wc)o.push("Restrooms");if(p.lit)o.push("Lights");if(p.clean)o.push("Fish cleaning");return o;}
let PLACES_META=null;
// What the spot page is showing: a saved spot (#spot-id), a public place (#place-id) or a point (#at-lat,lng)
function currentTarget(){
  const h=decodeURIComponent((location.hash||"").slice(1));
  if(h.startsWith("spot-"))return spotById(h.slice(5));
  if(h.startsWith("place-")){const pl=(PLACES||[]).find(x=>x.id===h.slice(6));if(!pl)return PLACES?false:null;
    return {id:"place-"+pl.id,name:pl.n,lat:pl.lat,lng:pl.lng,type:PLACE_KINDS[pl.k].type,share:"place",kind:pl.k,notes:"",fee:pl.fee&&pl.fee!=="Free"&&pl.k!=="ramp"?pl.fee:null,access:pl.access,info:rampInfo(pl).concat(placeLines(pl)),at:pl.at,place:pl};}
  if(h.startsWith("at-")){const [a,b]=h.slice(3).split(",").map(Number);if(!isFinite(a)||!isFinite(b))return false;
    return {id:"at-"+a.toFixed(4)+","+b.toFixed(4),name:nearName(a,b),lat:a,lng:b,type:"other",share:"point",notes:""};}
  return false;
}
// Closest public place to a point, for naming dropped pins and the "near you" list
// names a dropped pin after the nearest fishing landmark (official-list ramps without a local name don't count)
function nearPlace(lat,lng,maxMi){const n=Data.nearest((PLACES||[]).filter(p=>(p.k!=="ramp"||p.osm||!p.src)&&p.k!=="attractor"),lat,lng);return n&&n.miles<=(maxMi||3)?{p:n.s,miles:n.miles}:null;}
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
    const near=list.filter(placeShown).map(p=>({p,mi:Data.miles(lat,lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,n).filter(x=>x.mi<60);
    if(!near.length)return;
    el.innerHTML=`<div class="row" style="align-items:baseline;margin-top:6px"><h3 class="grow">Places ${where}</h3><a href="#map" class="x">Map</a></div>
      <div class="card" style="padding:4px 14px"><ul class="list">${near.map(({p,mi})=>`<li><a class="placerow" href="#place-${esc(p.id)}"><i style="--c:${PLACE_KINDS[p.k].color}"></i><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${PLACE_KINDS[p.k].name}${p.fee&&p.fee!=="Free"?" · fee":""}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></a></li>`).join("")}</ul></div>`;});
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
    <div><h2>${esc(sp.name)}</h2><div class="muted small">${sp.share==="place"?esc(PLACE_KINDS[sp.kind].name):typeName(sp.type)} · ${shareChip(sp)}${sp.fee?" · fee":""}${sp.access?" · access: "+esc(sp.access):""}</div>${sp.at?`<div class="muted small">${esc(sp.at)}</div>`:""}${sp.info&&sp.info.length?`<div class="gochips" style="margin-top:6px">${sp.info.map(x=>`<span class="chip">${esc(x)}</span>`).join("")}</div>`:""}
      ${sp.notes?`<p class="small" style="margin:6px 0 0">${esc(sp.notes)}</p>`:""}${placeMore(sp.place)}
      <div class="row" style="margin-top:10px;flex-wrap:wrap">${saved?"":`<button class="btn" id="spSave">Save to my spots</button>`}
        <button class="btn ghost" id="spCatch">Log a catch here</button><a class="btn ghost" href="${mapsLink(sp.lat,sp.lng)}" target="_blank" rel="noopener">Directions</a><button class="btn ghost" id="spMap">On map</button></div></div>
    <div id="spCam"></div>
    ${spotCatches(sp)}
    <div id="spBody">${c?spotBody(sp,c):`<div class="card"><p class="muted" style="margin:0">Getting live conditions…</p></div>`}</div>
    <div class="card" id="spFish" hidden></div>`;
  let fishDone=false;const fish=n=>{if(fishDone||!n)return;fishDone=true;whatsCaught(sp.lat,sp.lng,!!n.coastal).then(h=>{const f=$("#spFish");if(f&&(currentTarget()||{}).id===sp.id){f.innerHTML=h.replace('style="margin-top:12px"','style="margin:0"');f.hidden=false;}});};
  fish(c);
  Promise.all([loadCams(),loadVids()]).then(()=>{const el=$("#spCam");if(el&&(currentTarget()||{}).id===sp.id)el.innerHTML=nearRows(sp.lat,sp.lng);});
  $("#spMap").onclick=()=>showOnMap(sp.lat,sp.lng);
  $("#spCatch").onclick=()=>catchSheet(null,{lat:sp.lat,lng:sp.lng,place:sp.name==="Dropped pin"?"":sp.name,spot:sp.share==="point"?"":sp.id.startsWith("place-")?sp.id:"spot-"+sp.id});
  if(saved)$("#spEdit").onclick=()=>spotSheet(sp);
  else $("#spSave").onclick=()=>spotSheet(null,{lat:sp.lat,lng:sp.lng,name:sp.share==="place"||sp.name!=="Dropped pin"?sp.name:"",type:sp.type});
  $("#spRefresh").onclick=()=>{toast("Refreshing…");load(true);};
  const load=force=>Data.load(sp,(n,fromCache,err)=>{if(n){COND[sp.id]=n;fish(n);}const b=$("#spBody");if(b&&page()==="spot"&&(currentTarget()||{}).id===sp.id){b.innerHTML=n?spotBody(sp,n):`<div class="card"><p class="muted" style="margin:0">${err==="offline"?"No signal and nothing saved for this spot yet.":"Couldn't reach the data sources. Pull to refresh or try again."}</p></div>`;fillFlowWords(b);}if(n&&b&&page()==="spot"&&(currentTarget()||{}).id===sp.id)(craft()?Promise.all([Launch.at(sp,n,0),Launch.ramps(sp.lat,sp.lng)]).then(([L,R])=>{const el=$("#spBoat");if(!el)return;if(L)el.innerHTML=`<div class="kicker">${CRAFT_NAME[L.kind]}: on the water</div>${launchHtml(L,R)}`;else el.remove();}).catch(()=>{const el=$("#spBoat");if(el)el.remove();}):0);WaterNow.at(sp,n,0).then(w=>{const el=$("#spWater");if(!el)return;const h=waterHtml(w);if(h)el.innerHTML=`<div class="kicker">The water</div>${h}`;else el.remove();}).catch(()=>{const el=$("#spWater");if(el)el.remove();});},force);
  load(false);
  clearInterval(spotTimer);spotTimer=setInterval(()=>{if(page()==="spot"&&document.visibilityState==="visible")load(false);else clearInterval(spotTimer);},30*60e3);
}
// Catches logged at this spot (or within a quarter mile of it)
function spotCatches(sp){const ks=(S.catches||[]).filter(k=>Data.miles(sp.lat,sp.lng,k.lat,k.lng)<0.25);if(!ks.length)return "";
  return `<div class="card" style="margin-top:12px"><div class="kicker">${ks.reduce((a,k)=>a+k.n,0)} fish logged here</div><ul class="list">${ks.slice(0,4).map(k=>`<li><a class="placerow" href="#catch-${esc(k.id)}"><span class="grow"><b>${esc(shortSpecies(k.species))}</b>${k.len?" "+lenTxt(k):""}<br><span class="muted small">${new Date(k.at).toLocaleDateString()} · ${esc(whoK(k).name)}${k.bait?" · "+esc(k.bait):""}</span></span></a></li>`).join("")}</ul>${ks.length>4?`<a href="#catches" class="x" style="padding-left:0">See all catches</a>`:""}</div>`;}
function spotBody(sp,c){
  const out=[],now=Date.now();
  if(c.alerts&&c.alerts.length)out.push(`<div class="banner bad"><b>${c.alerts.map(a=>esc(a.event)).join(", ")}</b><br><span class="small">${esc(c.alerts[0].headline||"")}</span><div class="src">National Weather Service · ${Data.age(c.alertsAt)}</div></div>`);
  // Boat or kayak: safe to launch? (filled in by Launch.at)
  if(craft())out.push(`<div class="card" id="spBoat"><div class="kicker">${CRAFT_NAME[craft()]}: on the water</div><p class="muted small" style="margin:0">Checking the marine forecast…</p></div>`);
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
  // The water: waves in words, clarity (filled in by fillWater)
  out.push(`<div class="card" id="spWater"><div class="kicker">The water</div><p class="muted small" style="margin:0">Checking the surf and clarity…</p></div>`);
  // Waves (model details)
  if(c.marine&&c.marine.wave!=null)out.push(`<div class="card"><div class="kicker">Waves (offshore model)</div>
    <div class="big">${fmt.n(c.marine.wave,1)} ft <span class="muted small">${c.marine.period!=null?"every "+fmt.n(c.marine.period)+" s ":""}${c.marine.dir!=null?"from the "+Data.compass(c.marine.dir):""}</span></div>
    ${srcTag(c.marine,"forecast")}<p class="muted small" style="margin:6px 0 0">Model grid point ${fmt.n(c.marine.gridMiles,1)} mi away. Bays and surf can differ; not for navigation.</p></div>`);
  // Freshwater
  if(c.lake)out.push(`<div class="card"><div class="kicker">Lake level</div><div class="big">${esc(c.lake.name)}: ${fmt.n(c.lake.pct,1)}% full</div>
    <div class="muted small">${fmt.n(c.lake.elev,2)} ft, ${c.lake.pool!=null?fmt.n(c.lake.elev-c.lake.pool,2)+" ft vs. normal pool":""}</div>${srcTag(Object.assign({},c.lake,{station:{name:"daily reading",miles:c.lake.miles}}),"lake")}</div>`);
  if(c.river)out.push(`<div class="card"><div class="kicker">River gauge</div><div><b>${esc(c.river.name)}</b></div>
    <div class="grid2">${c.river.flow?`<div><div class="big">${fmt.n(c.river.flow.v)}<span class="unit">cfs</span></div><div class="muted small">Flow <span class="floww" data-site="${esc(c.river.id)}" data-v="${c.river.flow.v}"></span></div></div>`:""}${c.river.height?`<div><div class="big">${fmt.n(c.river.height.v,2)}<span class="unit">ft</span></div><div class="muted small">Gauge height</div></div>`:""}</div>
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
