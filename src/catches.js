// ---------- Catch log: log a catch, list, detail page, stats, map layer ----------
// Each catch keeps what was caught, where and when, plus a snapshot of the tide, wind, water,
// pressure, moon and solunar period at that moment, so patterns show up over time.
const SPECIES={
  salt:["Red drum (redfish)","Spotted seatrout (speckled trout)","Southern flounder","Black drum","Sheepshead","Gafftopsail catfish","Hardhead catfish",
    "Atlantic croaker","Sand seatrout (white trout)","Whiting (Gulf kingfish)","Florida pompano","Spanish mackerel","King mackerel","Jack crevalle",
    "Tarpon","Snook","Mangrove snapper","Red snapper","Cobia","Tripletail","Ladyfish","Bluefish","Pinfish","Shark","Stingray"],
  fresh:["Largemouth bass","Guadalupe bass","Spotted bass","Smallmouth bass","White bass","Striped bass","Hybrid striped bass","Yellow bass","Crappie",
    "Channel catfish","Blue catfish","Flathead catfish","Bluegill","Redear sunfish","Other sunfish","Rainbow trout","Walleye","Alligator gar",
    "Longnose gar","Freshwater drum","Common carp"]};
const BAITS=["Live shrimp","Dead shrimp","Popping cork + shrimp","Live croaker","Mullet","Shad / menhaden","Pinfish","Cut bait","Squid","Crab",
  "Soft plastic paddle tail","Topwater","Spoon","Jig","Crankbait","Spinnerbait","Plastic worm","Nightcrawler","Minnow","Chicken liver","Stink bait","Fly"];
const DAYPART={dawn:"Dawn",morning:"Morning",midday:"Midday",afternoon:"Afternoon",dusk:"Dusk",night:"Night"};
let CATCH_UI={view:"log",who:"all",species:"",q:""};
const catchById=id=>(S&&S.catches||[]).find(x=>x.id===id)||null;
const shortSpecies=s=>String(s||"").replace(/\s*\(.*\)$/,"");
const lenTxt=k=>k.len?`${fmt.n(k.len,k.len%1?2:0).replace(/\.?0+$/,"")} in`:"";
const mineK=k=>k.by===S.me.uid||k.share==="me";
const memberOf=uid=>(S.crew&&S.crew.members&&S.crew.members[uid])||null;
function whoK(k){if(mineK(k))return {name:"You",color:S.me.color};const m=memberOf(k.by);return {name:m?m.name:"Former member",color:m?m.color:"#888"};}
function localInput(t){const d=new Date(t),p=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;}

// Photos: resize on the phone so a catch stays small. Full photo up to 1600 px, thumbnail 320 px.
function loadImg(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{res(i);setTimeout(()=>URL.revokeObjectURL(u),1000);};i.onerror=()=>rej(new Error("That file isn't a photo this browser can read"));i.src=u;});}
function shrink(img,max,limit){
  let w=img.naturalWidth,h=img.naturalHeight,s=Math.min(1,max/Math.max(w,h)),q=0.8,out="";
  for(let i=0;i<8;i++){const c=document.createElement("canvas");c.width=Math.round(w*s);c.height=Math.round(h*s);
    c.getContext("2d").drawImage(img,0,0,c.width,c.height);out=c.toDataURL("image/jpeg",q);if(out.length<=limit)return out;
    if(q>0.55)q-=0.1;else s*=0.8;}
  return out.length<=limit?out:"";
}

// ---------- Conditions line ----------
function condBits(c,long){
  if(!c)return [];const b=[];
  if(c.stage)b.push(`${c.stage[0].toUpperCase()+c.stage.slice(1)} tide${c.tide!=null?" "+fmt.n(c.tide,1)+" ft":""}`);
  if(c.wind!=null)b.push(`Wind ${c.wind} mph ${Data.compass(c.wdir)}${long&&c.gust?" (gusts "+c.gust+")":""}${long?c.windM?" measured":" forecast":""}`);
  if(c.water!=null)b.push(`Water ${fmt.n(c.water)}°F${long?c.waterM?" measured":" model":""}`);
  if(c.air!=null&&long)b.push(`Air ${c.air}°F${c.sky!=null&&WX[c.sky]?" · "+WX[c.sky]:""}`);
  if(c.press!=null)b.push(`${fmt.n(c.press,2)} inHg${c.ptrend?" "+c.ptrend:""}`);
  if(c.lake&&long)b.push(`${esc(c.lake)} ${fmt.n(c.lakePct,1)}% full`);
  if(c.flow!=null&&long)b.push(`River ${fmt.n(c.flow)} cfs`);
  if(c.moon)b.push(`${c.moon}${long?" ("+c.ill+"%)":""}`);
  if(c.sol)b.push(`${c.sol==="major"?"Major":"Minor"} solunar period`);
  if(c.part&&long)b.push(DAYPART[c.part]);
  return b;
}

// After saving, look up the conditions for the catch's place and time and add them.
function fillConditions(k,quiet){
  const target={id:"at-"+k.lat.toFixed(3)+","+k.lng.toFixed(3),lat:k.lat,lng:k.lng};
  let done=false;
  Data.load(target,(c,fromCache)=>{if(done||!c)return;
    // a cached copy only counts if it was fetched near the catch time
    if(fromCache&&Math.abs(c.fetchedAt-k.at)>HOUR_MS&&Date.now()-c.fetchedAt>10*60e3)return;
    const cur=catchById(k.id)||k,snap=Data.snapshot(c,k.at,k.lat,k.lng);
    if(Object.keys(snap).length<=Object.keys(cur.cond||{}).length)return;
    done=true;BE.updateCatch(cur,{cond:snap});if(!quiet)toast("Conditions added to your catch");},true);
}
const HOUR_MS=3600e3;

// ---------- Log / edit sheet ----------
function recentList(field,n){const seen=new Set(),out=[];(S.catches||[]).filter(mineK).forEach(k=>{const v=k[field];if(v&&!seen.has(v)){seen.add(v);out.push(v);}});return out.slice(0,n);}
async function catchSheet(k,preset){
  const isNew=!k;await loadPlaces();
  const d=k?Object.assign({},k):Object.assign({species:"",len:"",wt:"",n:1,kept:false,at:Date.now(),bait:"",notes:"",share:S.mode==="live"&&S.crew?"crew":"me"},preset||{});
  const live=S.mode==="live"&&S.crew;
  let photo,thumb=d.thumb||"",gps=null;
  const recentS=recentList("species",6),recentB=recentList("bait",5);
  const allS=SPECIES.salt.concat(SPECIES.fresh);
  const custom=d.species&&!allS.includes(d.species);
  // where: preset spot, the person's GPS, a saved spot, a nearby place or the middle of the map
  let here=null;try{here=JSON.parse(localStorage.getItem("tb-here"))}catch(e){}
  const ref=d.lat!=null?{lat:d.lat,lng:d.lng}:here||homeCenter()||TX_CENTER;
  const nearbyOf=r=>(PLACES||[]).map(p=>({p,mi:Data.miles(r.lat,r.lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,12).filter(x=>x.mi<40)
    .map(({p,mi})=>({v:"p:"+p.id,label:`${p.n} (${fmt.n(mi,mi<10?1:0)} mi)`,group:"Nearby places",lat:p.lat,lng:p.lng,place:p.n,spot:"place-"+p.id}));
  let whereOpts=[];
  if(d.lat!=null)whereOpts.push({v:"cur",label:d.place||"This spot",lat:d.lat,lng:d.lng,place:d.place||"",spot:d.spot||""});
  whereOpts.push({v:"gps",label:"My location (GPS)",gps:true});
  (S.spots||[]).forEach(sp=>whereOpts.push({v:"s:"+sp.id,label:sp.name,group:"Your spots",lat:sp.lat,lng:sp.lng,place:sp.name,spot:"spot-"+sp.id}));
  whereOpts=whereOpts.concat(nearbyOf(ref));
  const grp=g=>whereOpts.filter(o=>o.group===g).map(o=>`<option value="${esc(o.v)}">${esc(o.label)}</option>`).join("");
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<form class="card" id="kForm" novalidate><h3>${isNew?"Log a catch":"Edit catch"}</h3>
    <label class="lbl2" for="kSpecies">Species</label>
    ${recentS.length?`<div class="chips" id="kRecent">${recentS.map(s=>`<button type="button" class="pick" data-s="${esc(s)}" aria-pressed="${s===d.species}">${esc(shortSpecies(s))}</button>`).join("")}</div>`:""}
    <select id="kSpecies"><option value="">Choose a fish…</option>
      <optgroup label="Saltwater">${SPECIES.salt.map(s=>`<option${s===d.species?" selected":""}>${s}</option>`).join("")}</optgroup>
      <optgroup label="Freshwater">${SPECIES.fresh.map(s=>`<option${s===d.species?" selected":""}>${s}</option>`).join("")}</optgroup>
      <option value="__other"${custom?" selected":""}>Something else…</option></select>
    <input id="kOther" type="text" maxlength="40" placeholder="What did you catch?" value="${custom?esc(d.species):""}" ${custom?"":"hidden"} style="margin-top:8px">
    <div class="grid2">
      <div><label class="lbl2" for="kLen">Length (inches)</label><input id="kLen" type="number" inputmode="decimal" step="0.25" min="0" max="200" value="${d.len||""}" placeholder="e.g. 22.5"></div>
      <div><label class="lbl2" for="kWt">Weight (lb, optional)</label><input id="kWt" type="number" inputmode="decimal" step="0.01" min="0" max="500" value="${d.wt||""}" placeholder="e.g. 4.2"></div>
    </div>
    <div id="kLimit" class="small" style="margin-top:6px" aria-live="polite"></div>
    <div class="grid2">
      <div><div class="lbl2">How many</div><div class="stepper"><button type="button" id="kMinus" aria-label="One fewer">−</button><output id="kN">${d.n||1}</output><button type="button" id="kPlus" aria-label="One more">+</button></div></div>
      <div><div class="lbl2">Kept or released</div><div class="seg" id="kKept"><button type="button" data-v="0" aria-pressed="${!d.kept}">Released</button><button type="button" data-v="1" aria-pressed="${!!d.kept}">Kept</button></div></div>
    </div>
    <label class="lbl2" for="kBait">Bait or lure</label>
    ${recentB.length?`<div class="chips" id="kBaits">${recentB.map(b=>`<button type="button" class="pick" data-b="${esc(b)}">${esc(b)}</button>`).join("")}</div>`:""}
    <input id="kBait" type="text" maxlength="60" list="kBaitList" value="${esc(d.bait)}" placeholder="Live shrimp, paddle tail…"><datalist id="kBaitList">${BAITS.map(b=>`<option value="${esc(b)}">`).join("")}</datalist>
    <label class="lbl2" for="kWhere">Where</label>
    <select id="kWhere"></select>
    <div class="muted small" id="kWhereNote" style="margin-top:4px"></div>
    <label class="lbl2" for="kAt">When</label><input id="kAt" type="datetime-local" value="${localInput(d.at)}" max="${localInput(Date.now()+60e3)}">
    <div class="lbl2">Photo</div>
    <div class="photoin"><img id="kThumb" alt="" ${thumb?`src="${thumb}"`:"hidden"}><label class="btn ghost" for="kFile">${thumb?"Change photo":"Add photo"}</label><input id="kFile" type="file" accept="image/*" hidden>
      <button type="button" class="x" id="kNoPhoto" ${thumb?"":"hidden"}>Remove</button></div>
    <label class="lbl2" for="kNotes">Notes</label><textarea id="kNotes" maxlength="500" rows="2" placeholder="Depth, structure, how it hit…">${esc(d.notes)}</textarea>
    <div class="lbl2">Who can see it</div><div class="seg" id="kShare">${[["me","Only me"],["crew","My crew"]].map(([v,t])=>`<button type="button" data-v="${v}" aria-pressed="${d.share===v}"${v==="crew"&&!live?" disabled":""}>${t}</button>`).join("")}</div>
    <p class="err small" id="kErr" hidden></p>
    <div class="row" style="margin-top:14px"><button class="btn" type="submit">${isNew?"Save catch":"Save changes"}</button><button class="btn ghost" type="button" id="kCancel">Cancel</button></div>
    <p class="muted small" style="margin:8px 0 0">Tide, wind, water temperature, pressure and moon at that time are added for you.</p>
  </form>`;
  document.body.appendChild(sh);
  const $k=q=>sh.querySelector(q),close=()=>sh.remove();
  sh.addEventListener("click",e=>{if(e.target===sh)close();});
  $k("#kCancel").onclick=close;
  sh.querySelectorAll(".seg").forEach(g=>g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));}));
  const sp=$k("#kSpecies"),other=$k("#kOther");
  sp.onchange=()=>{other.hidden=sp.value!=="__other";if(!other.hidden)other.focus();sh.querySelectorAll("#kRecent .pick").forEach(x=>x.setAttribute("aria-pressed",x.dataset.s===sp.value));};
  sh.querySelectorAll("#kRecent .pick").forEach(b=>b.onclick=()=>{const s=b.dataset.s;if(allS.includes(s)){sp.value=s;other.hidden=true;}else{sp.value="__other";other.hidden=false;other.value=s;}
    sh.querySelectorAll("#kRecent .pick").forEach(x=>x.setAttribute("aria-pressed",x===b));});
  // TPWD statewide limits for the chosen fish, and whether this length is legal to keep
  const limit=()=>{const name=sp.value==="__other"?other.value.trim():sp.value,len=parseFloat($k("#kLen").value),box=$k("#kLimit");if(!box)return;
    if(!name){box.innerHTML="";return;}
    Refs.regs().then(R=>{const r=regFor(R,name);if(!r){box.innerHTML="";return;}const c=legalCheck(r,len);
      box.innerHTML=`<span class="muted">TPWD: ${esc(limitLine(r))}</span>${c?` · <span class="${c.ok?"limitok":"limitbad"}">${esc(c.msg)}</span>`:""} <button type="button" class="x" data-sp="${esc(name)}" style="padding:0 4px;min-height:0;color:var(--accent)">Details</button>`;});};
  sp.addEventListener("change",limit);other.addEventListener("input",limit);$k("#kLen").addEventListener("input",limit);
  sh.querySelectorAll("#kRecent .pick").forEach(b=>b.addEventListener("click",limit));limit();
  sh.querySelectorAll("#kBaits .pick").forEach(b=>b.onclick=()=>{$k("#kBait").value=b.dataset.b;});
  const n=$k("#kN");$k("#kMinus").onclick=()=>{n.value=n.textContent=Math.max(1,+n.textContent-1);};$k("#kPlus").onclick=()=>{n.value=n.textContent=Math.min(999,+n.textContent+1);};
  // where
  const wsel=$k("#kWhere"),note=$k("#kWhereNote");
  const fillWhere=()=>{const v=wsel.value;wsel.innerHTML=whereOpts.filter(o=>!o.group).map(o=>`<option value="${o.v}">${esc(o.label)}</option>`).join("")+
      (grp("Your spots")?`<optgroup label="Your spots">${grp("Your spots")}</optgroup>`:"")+(grp("Nearby places")?`<optgroup label="Nearby places">${grp("Nearby places")}</optgroup>`:"");
    if(v&&whereOpts.some(o=>o.v===v))wsel.value=v;};
  fillWhere();
  const pickWhere=()=>{const o=whereOpts.find(x=>x.v===wsel.value);
    if(o&&o.gps){if(gps){note.textContent=gps.place?"Near "+gps.place:"Your GPS position";return;}
      note.textContent="Finding you…";if(!navigator.geolocation){note.textContent="Location isn't available on this device. Pick a spot instead.";return;}
      navigator.geolocation.getCurrentPosition(p=>{const lat=p.coords.latitude,lng=p.coords.longitude,np=nearPlace(lat,lng,5);
        gps={lat,lng,place:np?(np.miles<0.15?np.p.n:"Near "+np.p.n):"",spot:np&&np.miles<0.15?"place-"+np.p.id:""};
        try{localStorage.setItem("tb-here",JSON.stringify({lat,lng,at:Date.now()}))}catch(e){}
        if(d.lat==null){whereOpts=whereOpts.filter(o=>o.group!=="Nearby places").concat(nearbyOf(gps));fillWhere();}
        if(wsel.value==="gps")note.textContent=np?(np.miles<0.15?"At ":fmt.n(np.miles,1)+" mi from ")+np.p.n:`GPS ${lat.toFixed(4)}, ${lng.toFixed(4)}`;},
        ()=>{note.textContent="Location is off. Pick a spot or place instead.";},{enableHighAccuracy:true,timeout:12000,maximumAge:120000});}
    else note.textContent="";};
  if(d.lat==null){wsel.value="gps";}
  wsel.onchange=pickWhere;pickWhere();
  // photo
  $k("#kFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;$k("#kErr").hidden=true;
    try{const img=await loadImg(f);photo=shrink(img,1600,700000);thumb=shrink(img,320,50000);if(!photo||!thumb)throw new Error("That photo is too large to save");
      $k("#kThumb").src=thumb;$k("#kThumb").hidden=false;$k("#kNoPhoto").hidden=false;$k("label[for=kFile]").textContent="Change photo";}
    catch(err){$k("#kErr").textContent=err.message;$k("#kErr").hidden=false;}};
  $k("#kNoPhoto").onclick=()=>{photo=null;thumb="";$k("#kThumb").hidden=true;$k("#kNoPhoto").hidden=true;$k("#kFile").value="";$k("label[for=kFile]").textContent="Add photo";};
  $k("#kForm").onsubmit=e=>{e.preventDefault();
    const bad=m=>{$k("#kErr").textContent=m;$k("#kErr").hidden=false;$k("#kErr").scrollIntoView({block:"center"});};
    const species=sp.value==="__other"?other.value.trim():sp.value;if(!species)return bad("Pick the species (or \"Something else\" and type it).");
    const len=$k("#kLen").value,wt=$k("#kWt").value;
    if(len&&!(+len>0&&+len<=200))return bad("Length should be in inches, between 0 and 200.");
    if(wt&&!(+wt>0&&+wt<=500))return bad("Weight should be in pounds, between 0 and 500.");
    const at=new Date($k("#kAt").value).getTime();if(!isFinite(at))return bad("Set when you caught it.");
    if(at>Date.now()+5*60e3)return bad("That time is in the future.");
    const o=whereOpts.find(x=>x.v===wsel.value);let w=o&&o.gps?gps:o;
    if(!w||w.lat==null)return bad(o&&o.gps?"Still finding your location. Wait a moment or pick a spot.":"Pick where you caught it.");
    const p={species,len:len||null,wt:wt||null,n:+n.textContent||1,kept:$k("#kKept [aria-pressed=true]").dataset.v==="1",at,bait:$k("#kBait").value.trim(),
      notes:$k("#kNotes").value.trim(),share:$k("#kShare [aria-pressed=true]").dataset.v,lat:w.lat,lng:w.lng,place:w.place||"",spot:w.spot||"",thumb};
    const moved=!isNew&&(Math.abs(p.lat-k.lat)>1e-6||Math.abs(p.lng-k.lng)>1e-6||p.at!==k.at);
    p.cond=isNew||moved?Data.moment(at,p.lat,p.lng):k.cond;
    close();
    if(isNew){const id=BE.addCatch(p,photo||null);toast("Catch saved");location.hash="#catch-"+id;fillConditions(Object.assign({id},p),true);}
    else BE.updateCatch(k,p,photo).then(id=>{toast("Catch updated");if(id&&id!==k.id)location.hash="#catch-"+id;if(moved)fillConditions(Object.assign({},k,p,{id:id||k.id}),true);});
  };
}

// ---------- Catches tab ----------
function filteredCatches(){
  const q=CATCH_UI.q.trim().toLowerCase();
  return (S.catches||[]).filter(k=>(CATCH_UI.who==="all"||(CATCH_UI.who==="mine")===mineK(k))&&(!CATCH_UI.species||k.species===CATCH_UI.species)
    &&(!q||[k.species,k.place,k.bait,k.notes,whoK(k).name].join(" ").toLowerCase().includes(q)));
}
function catchCard(k){const w=whoK(k),crew=S.mode==="live";
  return `<a class="card catchcard" href="#catch-${esc(k.id)}">
    ${k.thumb?`<img class="kthumb" src="${k.thumb}" alt="">`:`<span class="kthumb none" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"/></svg></span>`}
    <span class="grow"><b>${esc(shortSpecies(k.species))}${k.n>1?" ×"+k.n:""}</b>${k.len?` <span class="len">${lenTxt(k)}</span>`:""}${k.wt?` <span class="muted small">${fmt.n(k.wt,1)} lb</span>`:""}
      <br><span class="muted small">${fmt.time(k.at)}${k.place?" · "+esc(k.place):""}${k.bait?" · "+esc(k.bait):""}</span>
      <br><span class="chip${k.kept?" kept":""}">${k.kept?"Kept":"Released"}</span>${crew?` <span class="chip crew" style="--c:${esc(w.color)}">${esc(w.name)}</span>`:""}
      ${k.cond&&k.cond.stage?` <span class="muted small">${esc(k.cond.stage)} tide</span>`:""}</span></a>`;}
function renderCatches(){
  const el=$("#p-catches"),all=S.catches||[],live=S.mode==="live";
  const speciesUsed=[...new Set(all.map(k=>k.species))].sort();
  const tabs=`<div class="seg" id="cView" style="margin-bottom:12px"><button type="button" data-v="log" aria-pressed="${CATCH_UI.view==="log"}">Log</button><button type="button" data-v="stats" aria-pressed="${CATCH_UI.view==="stats"}">Bests and patterns</button></div>`;
  const filters=all.length?`<div class="filters">
      ${live?`<select id="cWho" aria-label="Whose catches"><option value="all">Everyone</option><option value="mine"${CATCH_UI.who==="mine"?" selected":""}>Just mine</option><option value="crew"${CATCH_UI.who==="crew"?" selected":""}>Crew only</option></select>`:""}
      <select id="cSp" aria-label="Species"><option value="">All species</option>${speciesUsed.map(s=>`<option${s===CATCH_UI.species?" selected":""}>${esc(s)}</option>`).join("")}</select>
      ${CATCH_UI.view==="log"?`<input id="cQ" type="search" placeholder="Search place, bait, notes" value="${esc(CATCH_UI.q)}">`:""}</div>`:"";
  const head=`<div class="row" style="align-items:center;margin-bottom:10px"><h2 class="grow" style="margin:0">Catches</h2><button class="btn" id="cAdd" style="flex:0 0 auto">+ Log a catch</button></div>`;
  if(!all.length){el.innerHTML=head+`<div class="card"><h3>No catches yet</h3><p class="muted">Tap <b>Log a catch</b> when you land one. Add the species, length and bait, and TexBite fills in the tide, wind, water temperature and moon for that moment.${live?" Share with your crew to see what everyone is catching.":""}</p><p class="muted small" style="margin:0">Over time, Bests and patterns shows your personal records and what's working: baits, tides, times of day and moon.</p></div>`;
    $("#cAdd").onclick=()=>catchSheet(null);return;}
  const list=filteredCatches();
  let body="";
  if(CATCH_UI.view==="log"){
    if(!list.length)body=`<div class="card"><p class="muted" style="margin:0">No catches match.</p></div>`;
    else{let day="";list.slice(0,300).forEach(k=>{const dd=new Date(k.at).toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric",year:new Date(k.at).getFullYear()!==new Date().getFullYear()?"numeric":undefined});
      if(dd!==day){day=dd;const tot=list.filter(x=>new Date(x.at).toDateString()===new Date(k.at).toDateString()).reduce((a,x)=>a+x.n,0);body+=`<div class="dayhead"><span>${esc(dd)}</span><span class="muted small">${tot} fish</span></div>`;}
      body+=catchCard(k);});}
  }else body=statsHtml(list);
  el.innerHTML=head+tabs+filters+body;
  $("#cAdd").onclick=()=>catchSheet(null);
  $("#cView").onclick=e=>{const b=e.target.closest("[data-v]");if(b){CATCH_UI.view=b.dataset.v;renderCatches();}};
  const w=$("#cWho");if(w)w.onchange=()=>{CATCH_UI.who=w.value;renderCatches();};
  const s=$("#cSp");if(s)s.onchange=()=>{CATCH_UI.species=s.value;renderCatches();};
  const q=$("#cQ");if(q)q.oninput=()=>{CATCH_UI.q=q.value;clearTimeout(q._t);q._t=setTimeout(()=>{renderCatches();const n=$("#cQ");if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}},250);};
  const x=$("#cCsv");if(x)x.onclick=()=>exportCsv(list);
}

// ---------- Bests and patterns ----------
function statsHtml(list){
  if(!list.length)return `<div class="card"><p class="muted" style="margin:0">No catches match.</p></div>`;
  const fish=list.reduce((a,k)=>a+k.n,0),kept=list.filter(k=>k.kept).reduce((a,k)=>a+k.n,0);
  const best={};list.forEach(k=>{if(k.len&&(!best[k.species]||k.len>best[k.species].len))best[k.species]=k;});
  const bests=Object.values(best).sort((a,b)=>b.len-a.len);
  const tally=(fn,label)=>{const m={};list.forEach(k=>{const v=fn(k);if(v)m[v]=(m[v]||0)+k.n;});const rows=Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,6);
    if(!rows.length)return "";const max=rows[0][1];
    return `<div class="card"><div class="kicker">${label}</div>${rows.map(([k,v])=>`<div class="bar"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${Math.max(6,v/max*100)}%"></i></span><b>${v}</b></div>`).join("")}</div>`;};
  const pct=n=>Math.round(n/fish*100);
  const inSol=list.filter(k=>k.cond&&k.cond.sol).reduce((a,k)=>a+k.n,0);
  return `<div class="card"><div class="grid3">
      <div><div class="big">${fish}</div><div class="muted small">Fish</div></div>
      <div><div class="big">${new Set(list.map(k=>k.species)).size}</div><div class="muted small">Species</div></div>
      <div><div class="big">${fish?pct(fish-kept):0}%</div><div class="muted small">Released</div></div></div>
      <p class="muted small" style="margin:10px 0 0">${inSol} of ${fish} came during a solunar period (those periods cover about a quarter of the day).</p></div>
    ${bests.length?`<div class="card"><div class="kicker">Personal bests (longest)</div><ul class="list">${bests.map(k=>`<li><a class="placerow" href="#catch-${esc(k.id)}"><span class="grow"><b>${esc(shortSpecies(k.species))}</b><br><span class="muted small">${esc(whoK(k).name)} · ${new Date(k.at).toLocaleDateString()}${k.place?" · "+esc(k.place):""}</span></span><b class="len">${lenTxt(k)}</b></a></li>`).join("")}</ul></div>`:""}
    ${tally(k=>k.bait,"Top baits and lures")}
    ${tally(k=>k.place,"Top places")}
    ${tally(k=>k.cond&&k.cond.stage&&k.cond.stage[0].toUpperCase()+k.cond.stage.slice(1),"Tide")}
    ${tally(k=>k.cond&&DAYPART[k.cond.part],"Time of day")}
    ${tally(k=>k.cond&&k.cond.moon,"Moon")}
    ${tally(k=>k.cond&&k.cond.ptrend&&"Pressure "+k.cond.ptrend,"Pressure")}
    ${tally(k=>k.cond&&k.cond.wind!=null&&(k.cond.wind<8?"Under 8 mph":k.cond.wind<15?"8 to 14 mph":"15 mph or more"),"Wind")}
    <button class="btn ghost block" id="cCsv">Download these catches (spreadsheet)</button>
    <p class="muted small">Patterns count fish, using the filters above. The more you log, the more they mean.</p>`;
}
function exportCsv(list){
  const cols=["Date","Time","Species","Length (in)","Weight (lb)","Count","Kept","Place","Latitude","Longitude","Bait","Tide","Tide (ft)","Wind (mph)","Wind from","Water (F)","Air (F)","Pressure (inHg)","Pressure trend","Moon","Solunar","Notes","Logged by"];
  const q=v=>{v=v==null?"":String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  const rows=list.map(k=>{const c=k.cond||{},d=new Date(k.at);return [d.toLocaleDateString(),d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}),k.species,k.len,k.wt,k.n,k.kept?"yes":"no",k.place,k.lat,k.lng,k.bait,c.stage,c.tide,c.wind,Data.compass(c.wdir),c.water,c.air,c.press,c.ptrend,c.moon,c.sol,k.notes,whoK(k).name].map(q).join(",");});
  const blob=new Blob([cols.join(",")+"\n"+rows.join("\n")],{type:"text/csv"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download="texbite-catches-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
}

// ---------- One catch ----------
function renderCatch(){
  const el=$("#p-catch"),id=decodeURIComponent(location.hash.slice(7)),k=catchById(id);
  if(!k){el.innerHTML=`<div class="card"><p class="muted" style="margin:0">${S.catches?"That catch isn't here anymore.":"Loading…"}</p><a href="#catches">Back to catches</a></div>`;return;}
  const w=whoK(k),own=mineK(k),canDel=own||(S.crew&&S.crew.owner===S.me.uid&&k.share==="crew");
  const bits=condBits(k.cond,true),recent=Date.now()-k.at<20*HOUR_MS;
  el.innerHTML=`<div class="row" style="align-items:center"><a href="#catches" class="x" style="padding-left:0">‹ Catches</a><span class="grow"></span>${own?`<button class="x" id="kEdit">Edit</button>`:""}</div>
    ${k.thumb?`<div class="kphoto"><img id="kImg" src="${k.thumb}" alt="${esc(k.species)}"></div>`:""}
    <h2 style="margin:12px 0 2px">${esc(shortSpecies(k.species))}${k.n>1?" ×"+k.n:""}</h2>
    <div class="kstats">${k.len?`<span><b>${lenTxt(k)}</b>long</span>`:""}${k.wt?`<span><b>${fmt.n(k.wt,k.wt<10?1:0)} lb</b>weight</span>`:""}<span><b>${k.kept?"Kept":"Released"}</b>${k.n>1?k.n+" fish":"1 fish"}</span></div>
    <div class="card"><ul class="list">
      <li><span class="grow"><span class="muted small">When</span><br>${new Date(k.at).toLocaleString([],{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span></li>
      <li><span class="grow"><span class="muted small">Where</span><br>${esc(k.place||"Dropped pin")}</span><a class="x" href="${mapsLink(k.lat,k.lng)}" target="_blank" rel="noopener">Directions</a><button class="x" id="kMap">Map</button></li>
      ${k.bait?`<li><span class="grow"><span class="muted small">Bait or lure</span><br>${esc(k.bait)}</span></li>`:""}
      <li><span class="grow"><span class="muted small">Caught by</span><br><span class="avatar sm" style="--c:${esc(w.color)}">${esc(w.name[0])}</span> ${esc(w.name)}${k.share==="crew"?" · shared with crew":" · only you"}</span></li>
      ${k.notes?`<li><span class="grow"><span class="muted small">Notes</span><br>${esc(k.notes)}</span></li>`:""}
    </ul></div>
    <div class="card"><div class="kicker">Conditions then</div>
      ${bits.length?`<ul class="condlist">${bits.map(b=>`<li>${b}</li>`).join("")}</ul>`:""}
      ${k.cond&&k.cond.tideSt?`<div class="src">Tide: NOAA predictions, ${esc(k.cond.tideSt)} · weather: ${k.cond.windM?"NOAA station":"Open-Meteo forecast"} for that hour</div>`:""}
      ${!k.cond||k.cond.wind==null?`<p class="muted small" style="margin:8px 0 0">${recent&&own?`Tide and weather aren't filled in yet. <button class="x" id="kFill" style="padding:0;min-height:0;color:var(--accent)">Fill in now</button>`:"Only moon and solunar are available for this time; tide and weather are saved when a catch is logged within about a day."}</p>`:""}</div>
    <div class="card" id="kLimits"><p class="small" style="margin:0">Size and bag limits change. Check the current rules for ${esc(shortSpecies(k.species))} at <a href="https://tpwd.texas.gov/regulations/outdoor-annual/fishing/" target="_blank" rel="noopener">TPWD Outdoor Annual</a>.</p></div>
    <div class="row">${k.place&&k.spot?`<a class="btn ghost" href="#${esc(k.spot)}">Forecast for ${esc(k.place)}</a>`:`<a class="btn ghost" href="#at-${k.lat.toFixed(5)},${k.lng.toFixed(5)}">Forecast here</a>`}
      ${navigator.share?`<button class="btn ghost" id="kShareBtn">Share</button>`:""}</div>
    ${canDel?`<button class="btn danger block" id="kDel" style="margin-top:12px">Delete catch${own?"":" (crew owner)"}</button>`:""}`;
  if(k.photo)BE.getPhoto(k).then(ph=>{const i=$("#kImg");if(ph&&i&&location.hash==="#catch-"+k.id)i.src=ph;});
  $("#kMap").onclick=()=>showOnMap(k.lat,k.lng);
  Promise.all([Refs.regs(),Refs.fish()]).then(([R,F])=>{const r=regFor(R,k.species),box=$("#kLimits");if(!box||location.hash!=="#catch-"+k.id||!r)return;const c=legalCheck(r,k.len);
    box.innerHTML=`<button type="button" class="placerow" data-sp="${esc(k.species)}">${fishPic(F,R,k.species,"fishthumb")}<span class="grow"><span class="kicker">TPWD limits today</span><br><b>${esc(limitLine(r))}</b>${c?`<br><span class="small ${c.ok?"limitok":"limitbad"}">${esc(c.msg)}</span>`:""}<br><span class="muted small">Tap for the full rules, best months and baits</span></span></button>`;});
  const e=$("#kEdit");if(e)e.onclick=()=>catchSheet(k);
  const f=$("#kFill");if(f)f.onclick=()=>{toast("Looking up conditions…");fillConditions(k);};
  const s=$("#kShareBtn");if(s)s.onclick=()=>navigator.share({title:"TexBite catch",text:`${shortSpecies(k.species)}${k.len?" "+lenTxt(k):""}${k.place?" at "+k.place:""}, ${new Date(k.at).toLocaleDateString()}${k.bait?" on "+k.bait:""}`}).catch(()=>{});
  const del=$("#kDel");if(del)del.onclick=()=>{if(confirm("Delete this "+shortSpecies(k.species)+"? This can't be undone.")){BE.deleteCatch(k);location.hash="#catches";toast("Catch deleted");}};
}

// ---------- Map layer data ----------
function catchFeatures(){return {type:"FeatureCollection",features:(S&&S.catches||[]).map(k=>({type:"Feature",geometry:{type:"Point",coordinates:[k.lng,k.lat]},
  properties:{id:k.id,label:shortSpecies(k.species)+(k.len?" "+lenTxt(k):""),c:whoK(k).color}}))};}
