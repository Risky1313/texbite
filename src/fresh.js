// ---------- Lakes and rivers ----------
// Every Texas lake TPWD has a fishing page for (data/fw/, refreshed weekly): its outline, facts, how good each fish
// is, where they hold and how to fish it, the public access points, the lake's own limits, stocking and records.
// Rivers: the river's name (TPWD streams map) and whether a gauge's flow is low, normal or high for the month
// (USGS records for that gauge).
const FW={idxP:null,lake:{},cell:{},flow:{},where:{}};
const fwGet=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
function fwIndex(){return FW.idxP||(FW.idxP=fwGet("data/fw/index.json").then(j=>j&&j.lakes?j:{lakes:[]}));}
function fwLake(id){return FW.lake[id]||(FW.lake[id]=fwGet(`data/fw/lake/${encodeURIComponent(id)}.json`));}
const BANK=0.25; // miles: a tap on the shore (where you'd stand) still counts as the lake
// shortest distance in miles from a point to a set of lines or polygon rings
function lineMiles(lines,lat,lng){let best=1e9;const kx=Math.cos(lat*Math.PI/180)*69.17,ky=69.05;
  for(const r of lines)for(let i=1;i<r.length;i++){const ax=(r[i-1][0]-lng)*kx,ay=(r[i-1][1]-lat)*ky,bx=(r[i][0]-lng)*kx,by=(r[i][1]-lat)*ky;
    const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=t<0?0:t>1?1:t;const d=Math.hypot(ax+t*dx,ay+t*dy);if(d<best)best=d;}
  return best;}
const ringsOf=g=>g.type==="Polygon"?g.coordinates:g.type==="MultiPolygon"?g.coordinates.flat():[];
// the lake at this point (on the water or on its shore), or null
async function lakeAt(lat,lng){const I=await fwIndex(),py=BANK/69,px=py/Math.cos(lat*Math.PI/180);
  const cand=I.lakes.filter(l=>l.b?lng>=l.b[0]-px&&lng<=l.b[2]+px&&lat>=l.b[1]-py&&lat<=l.b[3]+py:Data.miles(lat,lng,l.c[0],l.c[1])<=l.r);
  let best=null;
  for(const row of cand.slice(0,8)){
    if(!row.b){const d=Data.miles(lat,lng,row.c[0],row.c[1]);if(!best||d<best.score)best={row,score:d,approx:true};continue;}
    const L=await fwLake(row.id);if(!L||!L.shape)continue;
    const inside=inGeom(L.shape,lng,lat),e=inside?0:lineMiles(ringsOf(L.shape),lat,lng);
    // a lake with a TPWD page wins over a bare outline; on the water wins over the shore
    if(inside||e<=BANK){const score=(inside?-1:e)+(row.np?0.5:0);if(!best||score<best.score)best={row,L,shore:!inside,score};}}
  if(best&&!best.L)best.L=await fwLake(best.row.id);
  return best&&best.L?best:null;}
const cellKey=(lat,lng)=>`${(Math.floor(lat*2)/2).toFixed(1)}_${(Math.floor(lng*2)/2).toFixed(1)}`;
function fwCell(k){return FW.cell[k]||(FW.cell[k]=fwGet(`data/fw/streams/${k}.json`).then(j=>j||[]));}
// the named river or creek within a few hundred yards
async function streamAt(lat,lng,maxMi){maxMi=maxMi||0.3;const d=maxMi/69+0.001;
  const keys=[...new Set([[lat-d,lng-d],[lat-d,lng+d],[lat+d,lng-d],[lat+d,lng+d]].map(([a,b])=>cellKey(a,b)))];
  let best=null;for(const c of await Promise.all(keys.map(fwCell)))for(const s of c){const m=lineMiles(s.l,lat,lng),sc=m+(s.i?0.08:0);if(m<=maxMi&&(!best||sc<best.sc))best={n:s.n,i:!!s.i,miles:m,sc};}
  return best;}
// what kind of water a point is on: a lake, a river, or neither (memoized per spot)
function fwWhere(lat,lng){const k=lat.toFixed(4)+","+lng.toFixed(4);
  return FW.where[k]||(FW.where[k]=lakeAt(lat,lng).then(async lk=>{if(lk)return {kind:"lake",lk};const s=await streamAt(lat,lng);return s?{kind:"river",s}:null;}).catch(()=>null));}
// normal flow for this month at a USGS gauge: [p10,p25,p50,p75,p90] in cubic feet per second
async function flowNormal(site){const id=String(site||"").replace(/^USGS-/,"");if(!/^\d{8,15}$/.test(id))return null;const k=id.slice(0,4);
  const g=await (FW.flow[k]||(FW.flow[k]=fwGet(`data/fw/flow/${k}.json`)));const m=new Date().getMonth(),p=g&&g[id]&&g[id][m];return p?{p,month:MONTHS[m]}:null;}
function flowWord(v,p){if(v==null||!p)return null;return v<p[0]?["very low","bad"]:v<p[1]?["low","warn"]:v<=p[3]?["normal","good"]:p[4]==null||v<=p[4]?["high","warn"]:["very high","bad"];}
// fills <span class="floww" data-site data-v> with "low for Dec" once the month's normal flow loads
function fillFlowWords(root){(root||document).querySelectorAll(".floww[data-site]:not(.done)").forEach(el=>{el.classList.add("done");
  flowNormal(el.dataset.site).then(n=>{const w=n&&flowWord(+el.dataset.v,n.p);if(!w)return;el.className="floww done fw-"+w[1];
    el.textContent=`${w[0]} for ${n.month}`;el.title=`Usual for ${n.month}: ${fmt.n(n.p[1])} to ${fmt.n(n.p[3])} cfs (USGS records)`;});});}

// ---------- the lake's own limits ----------
const FW_GROUP=[[/largemouth|smallmouth|spotted bass|guadalupe bass|alabama bass|black bass/i,/^Black bass/i],[/white bass/i,/^White bass/i],[/striped|hybrid|sunshine|palmetto/i,/^Striped/i],
  [/catfish/i,/^Catfish/i],[/crappie/i,/^Crappie/i],[/\bgar\b/i,/^Gar/i],[/trout/i,/^Trout/i],[/sunfish|bluegill|redear|warmouth|longear/i,/^Sunfish/i],[/carp/i,/^Carp/i],[/walleye/i,/^Walleye/i]];
const sentences=t=>String(t||"").match(/[^.!?]+[.!?]?/g)||[];
const tidyLimit=t=>t.replace(/minimum length limit\s*=\s*/gi,"minimum length ").replace(/daily bag limit\s*=\s*/gi,"daily bag ").replace(/\s*=\s*/g," ").replace(/\s+/g," ").trim();
// the sentences that differ from statewide
function specialPart(r){const sw=new Set(sentences(r.sw).map(s=>s.trim()));return sentences(r.t).map(s=>s.trim()).filter(s=>s&&!sw.has(s));}
function statewidePart(r){const lk=new Set(sentences(r.t).map(s=>s.trim()));return sentences(r.sw).map(s=>s.trim()).filter(s=>s&&!lk.has(s));}
// the lake's limit for one fish, when it differs from statewide: "Special here: For largemouth bass, minimum length 18 inches."
function lakeLimitFor(L,name){if(!L||!L.regs)return null;const gm=FW_GROUP.find(([re])=>re.test(name));if(!gm)return null;
  const r=L.regs.find(x=>gm[1].test(x.g));if(!r||!r.x)return null;
  const key=(String(name).toLowerCase().match(/largemouth|smallmouth|spotted|guadalupe|alabama|channel|blue|flathead|white|black|striped|hybrid|alligator|rainbow|brown/)||[])[0];
  const ss=sentences(r.t).map(s=>s.trim()).filter(Boolean);
  const mine=ss.filter(s=>key&&new RegExp("\\b"+key+"\\b","i").test(s)||!/^For /i.test(s)&&!/^No (bag|minimum)/i.test(s));
  return tidyLimit((mine.length?mine:specialPart(r)).join(" "));}

// ---------- on the map card: a short lake summary ----------
const RATE_LV={Poor:1,Fair:2,Good:3,Excellent:4};
const rateSp=f=>(RATE_FISH.find(([re])=>re.test(f))||[])[1];
const num=n=>Number(n).toLocaleString("en-US");
const acresTxt=a=>a?num(a)+" acres":"";
// "Channel catfish" -> "channel catfish" mid-sentence; "Lone Star bass" stays
const spLow=n=>/^(Lone Star|Florida|ShareLunker|Guadalupe|Alabama|Rio Grande|Texas)\b/.test(n)?n:n.charAt(0).toLowerCase()+n.slice(1);
function lakeFacts(L){const f=L.facts||{};return [acresTxt(f.acres),f.depth&&"up to "+f.depth.replace(/\s*feet/i," ft")+" deep",f.clarity&&"water "+f.clarity.toLowerCase()].filter(Boolean).join(" · ");}
// the same facts as HTML, with the clarity rating badge
function lakeFactsHtml(L){const f=L.facts||{},n=f.clarity&&clarityTextScore(f.clarity);return esc(lakeFacts(L))+(n?" "+clarityBadge(n):"");}
function lakeCardHtml(w){const L=w.lk.L,row=w.lk.row;
  const top=(L.ratings||[]).slice().sort((a,b)=>RATE_LV[b.r]-RATE_LV[a.r]).slice(0,4);
  const sp=(L.regs||[]).filter(r=>r.x);
  const acc=(L.access||[]).slice(0,3);
  const yr=(L.stock||[]).length?L.stock[0].y:null,st=yr?L.stock.filter(s=>s.y===yr).slice(0,3):[];
  return `<div class="lakebox">
    <div class="kicker">${w.lk.shore?"Shore of the lake":"On the lake"}</div>
    ${lakeFacts(L)?`<div class="small muted">${lakeFactsHtml(L)}</div>`:""}
    ${top.length?`<ul class="list rates">${top.map(x=>{const s=rateSp(x.f);return `<li>${s?`<button type="button" class="placerow" data-sp="${esc(s)}">`:`<div class="placerow">`}<span class="grow"><b>${esc(x.f)}</b></span><span class="rate r${RATE_LV[x.r]}"><i></i><i></i><i></i><i></i></span><span class="small rtxt">${esc(x.r)}</span>${s?"</button>":"</div>"}</li>`;}).join("")}</ul>`:""}
    ${sp.length?`<div class="special"><b>Special limits here</b>${sp.slice(0,3).map(r=>`<div class="small"><b>${esc(r.g)}:</b> ${esc(tidyLimit(specialPart(r).join(" ")))}</div>`).join("")}</div>`:row.np?"":`<div class="small" style="margin-top:6px"><span class="limitok">Statewide limits apply</span> on this lake.</div>`}
    ${acc.length?`<div class="small" style="margin-top:6px"><b>Get on the water:</b> ${acc.map(a=>esc(a.n)).join(" · ")}${(L.access||[]).length>3?` and ${L.access.length-3} more`:""}</div>`:""}
    ${st.length?`<div class="small" style="margin-top:4px"><b>Stocked in ${yr}:</b> ${st.map(s=>`${num(s.n)} ${esc(spLow(s.sp))}`).join(", ")}</div>`:""}
    ${row.np?"":`<button type="button" class="btn block lakebtn" data-lake="${esc(row.id)}">Everything about ${esc(L.n)}</button>`}
  </div>`;}
function riverCardHtml(w,pl){const s=w.s;
  return `<div class="lakebox"><div class="kicker">${s.i?"Creek":"River"}</div>${s.i?`<div class="small">Runs after rain, often dry in summer.</div>`:""}
    <div id="cRiverFlow"></div><div id="cRiverAcc"></div></div>`;}
// river access points and stocked ponds near a river spot
async function riverAccessHtml(lat,lng,name){const list=(await loadPlaces()).filter(p=>(p.k==="access"||p.k==="stocked")&&Data.miles(lat,lng,p.lat,p.lng)<12)
    .map(p=>({p,mi:Data.miles(lat,lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,3);
  if(!list.length)return "";
  return `<div class="subhead">Public access nearby</div><ul class="list">${list.map(({p,mi})=>`<li><a class="placerow" href="#place-${esc(p.id)}"><i style="--c:${PLACE_KINDS[p.k].color}"></i><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${esc(PLACE_KINDS[p.k].name)}${p.w?" · "+esc(p.w):""}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></a></li>`).join("")}</ul>`;}

// ---------- the whole lake page ----------
async function lakeSheet(id){const L=await fwLake(id);if(!L)return toast("Couldn't load that lake. Check your signal.");
  const RD=await Data.refData().catch(()=>null);const tw=L.tw&&RD&&(RD.lakes||[]).find(x=>x.name===L.tw);
  const f=L.facts||{},sp=(L.regs||[]).filter(r=>r.x),same=(L.regs||[]).filter(r=>!r.x);
  const years=[...new Set((L.stock||[]).map(s=>s.y))].slice(0,3);
  const sh=document.createElement("div");sh.className="sheet";
  const sec=(t,b)=>b?`<div class="fsec"><div class="kicker">${t}</div>${b}</div>`:"";
  const dirs=a=>a.ll?`<a class="btn ghost sm" href="${mapsLink(a.ll[0],a.ll[1])}" target="_blank" rel="noopener">Directions</a>`:"";
  sh.innerHTML=`<div class="card lakepage" role="dialog" aria-label="${esc(L.n)}">
    <div class="camhead"><div class="grow"><h3>${esc(L.n)}</h3>${f.loc?`<div class="muted small">${esc(f.loc)}</div>`:""}</div><button type="button" class="camclose" aria-label="Close">✕</button></div>
    ${tw&&tw.pct!=null?`<div class="lvl"><b>${fmt.n(tw.pct,1)}% full</b><span class="muted small"> · level ${fmt.n(tw.elev,1)} ft${tw.pool?" (full pool "+fmt.n(tw.pool)+")":""} · ${esc(tw.date)} · Texas Water Development Board</span></div>`:""}
    ${(L.notes||[]).map(n=>`<div class="banner" style="margin-top:8px">${esc(n)}</div>`).join("")}
    ${sec("How the fishing is",`${(L.ratings||[]).length?`<ul class="list rates">${L.ratings.map(x=>{const s=rateSp(x.f);return `<li>${s?`<button type="button" class="placerow" data-sp="${esc(s)}">`:`<div class="placerow">`}<span class="grow"><b>${esc(x.f)}</b></span><span class="rate r${RATE_LV[x.r]}"><i></i><i></i><i></i><i></i></span><span class="small rtxt">${esc(x.r)}</span>${s?"</button>":"</div>"}</li>`;}).join("")}</ul>`:""}
      ${L.angling?`<p class="small">${esc(L.angling)}</p>`:""}`)}
    ${sec("Where they hold",L.cover?`<p class="small">${esc(L.cover)}</p>`:"")}
    ${sec("How to catch them",L.tips?`<p class="small">${esc(L.tips)}</p>`:"")}
    ${sec("Limits on this lake",`${sp.map(r=>`<div class="special"><b>${esc(r.g)}: special limit</b><div class="small">${esc(tidyLimit(r.t))}</div><div class="small muted">Statewide: ${esc(tidyLimit(statewidePart(r).join(" ")))}</div></div>`).join("")}
      ${same.length?`<details class="more"${sp.length?"":" open"}><summary>${sp.length?"Every other fish: statewide limits":"Statewide limits apply to every fish here"}</summary>${same.map(r=>`<p class="small"><b>${esc(r.g)}:</b> ${esc(tidyLimit(r.t))}</p>`).join("")}</details>`:""}
      ${L.rules&&!/^This (reservoir|lake) has special/i.test(L.rules)?`<p class="small" style="margin-top:8px">${esc(L.rules)}</p>`:""}`)}
    ${sec("Where to get on the water",(L.access||[]).length?`<ul class="list accs">${L.access.map(a=>`<li><div class="grow"><b>${esc(a.n)}</b>${(a.d||[]).map(x=>`<div class="small">${esc(x)}</div>`).join("")}${(a.has||[]).length?`<div class="gochips" style="margin-top:4px">${a.has.map(x=>`<span class="chip">${esc(x)}</span>`).join("")}</div>`:""}</div>${dirs(a)}</li>`).join("")}</ul>`:"")}
    ${sec("Stocked by TPWD",years.length?years.map(y=>`<div class="small"><b>${y}:</b> ${L.stock.filter(s=>s.y===y).map(s=>`${num(s.n)} ${esc(spLow(s.sp))}${s.size?" ("+esc(s.size.toLowerCase())+")":""}`).join(", ")}</div>`).join(""):"")}
    ${sec("Lake records",(L.records||[]).length?`<ul class="list">${L.records.map(r=>`<li><div class="grow"><b>${esc(r.sp)}</b> ${r.lb?fmt.n(r.lb,2)+" lb":""}${r.len?" · "+fmt.n(r.len,1)+" in":""}<br><span class="muted small">${esc(r.d||"")}${r.bait?" · on "+esc(r.bait):""}</span></div></li>`).join("")}${(L.cr||[]).map(r=>`<li><div class="grow"><b>${esc(r.sp)}</b> ${fmt.n(r.len,1)} in, released<br><span class="muted small">${esc(r.d||"")}${r.bait?" · on "+esc(r.bait):""}</span></div></li>`).join("")}</ul>`:"")}
    ${sec("About the lake",`<div class="small">${[acresTxt(f.acres),f.depth&&"Deepest: "+f.depth,f.built&&"Built "+f.built,f.clarity&&"Water usually "+f.clarity.toLowerCase(),f.fluct&&"Level: "+f.fluct,L.veg&&"Plants: "+L.veg,L.auth&&"Run by "+L.auth].filter(Boolean).map(x=>esc(x)+(f.clarity&&x==="Water usually "+f.clarity.toLowerCase()?" "+clarityBadge(clarityTextScore(f.clarity)):"")).join("<br>")}</div>`)}
    <div class="src">Texas Parks and Wildlife Department lake guide${L.src==="osm"?"; outline © OpenStreetMap contributors":""} · checked ${Data.age(Date.parse(L.updated))}</div>
    <div class="row" style="margin-top:12px"><button class="btn ghost grow" data-close>Close</button></div></div>`;
  document.body.appendChild(sh);
  sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest(".camclose,[data-close]"))return sh.remove();
    const s=e.target.closest("[data-sp]");if(s)speciesSheet(s.dataset.sp);});}
document.addEventListener("click",e=>{const b=e.target.closest("[data-lake]");if(b){e.preventDefault();lakeSheet(b.dataset.lake);}});

// ---------- public places from TPWD: river access, stocked ponds, fish attractors ----------
const fmtDay=d=>new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
function placeLines(p){const o=[];if(!p)return o;
  if(p.k==="stocked"&&p.trout&&p.trout.dates&&p.trout.dates.length){const today=new Date().toISOString().slice(0,10),next=p.trout.dates.find(d=>d>=today);
    o.push(next?`Rainbow trout stocking: ${fmtDay(next)}`:`Trout stocked ${p.trout.dates.map(fmtDay).join(", ")}`);
    if(next&&p.trout.dates.length>1)o.push("Also "+p.trout.dates.filter(d=>d!==next).map(fmtDay).join(", "));
    if(p.trout.n)o.push(`${num(p.trout.n)} trout this winter · keep 5 a day`);}
  if(p.k==="stocked"&&p.nf)o.push("Neighborhood Fishin' lake: TPWD stocks it often");
  if(p.k==="stocked"&&p.city)o.push(p.city);
  if(p.k==="attractor")o.push([p.what,p.w].filter(Boolean).join(" · "),`Sunk by TPWD${p.y?" in "+p.y:""} to hold fish: cast right to it`);
  if(p.k==="access"&&p.trail)o.push(`On the ${p.trail}${/trail/i.test(p.trail)?"":" paddling trail"}`);
  if(p.k==="access"&&p.w)o.push(p.w);
  if(p.k==="access"&&p.raca)o.push("TPWD river access site");
  if(p.k==="pier"&&p.park)o.push("In "+p.park+" State Park");
  return o;}
function placeMore(p){if(!p)return "";const t=[p.d,p.how&&"Getting there: "+p.how].filter(Boolean);return t.map(x=>`<p class="small" style="margin:6px 0 0">${esc(x)}</p>`).join("");}
// a USGS gauge name ("Guadalupe Rv at Comfort, TX") is on this river ("Guadalupe River")
function sameRiver(gauge,river){const g=String(gauge||"").toLowerCase().replace(/\brv\b|\br\b/g,"river").replace(/\bck\b|\bcrk\b/g,"creek").replace(/\bbr\b/g,"branch").replace(/\s+/g," ");
  const base=String(river||"").toLowerCase().replace(/\s+(river|creek|bayou|branch|fork)$/,"").trim();return !!base&&g.startsWith(base);}
