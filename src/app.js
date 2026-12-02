// ---------- Version (bump with every change so home-screen phones reload) ----------
const APP_V="0.1.1";

const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const COLORS=["#C8553D","#2E86AB","#3B8B5A","#D9A21B","#8E5BA8","#4F6D7A"];
const regionById=id=>REGIONS.find(r=>r.id===id)||null;
function toast(msg){const t=document.createElement("div");t.className="toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2600);}

// ---------- Device-only backend (no Firebase config yet, or signed-out preview) ----------
function localBackend(){
  const K="tb-local";let saved={};try{saved=JSON.parse(localStorage.getItem(K))||{}}catch(e){}
  let st={mode:"local",email:"",me:Object.assign({uid:"me",name:"You",color:COLORS[0],home:null,boat:false},saved.me||{}),
    crewIds:[],crewNames:{},crew:null,status:"local",error:""};
  const subs=[],emit=()=>{try{localStorage.setItem(K,JSON.stringify({me:st.me}))}catch(e){}subs.forEach(f=>f(st));};
  return{subscribe(f){subs.push(f);f(st);},
    updateProfile(p){st=Object.assign({},st,{me:Object.assign({},st.me,p)});emit();},
    inviteLink:()=>"",signOut(){}};
}

// ---------- State and routing ----------
let BE=null, S=null;
const PAGES=["today","map","catches","crew","me"];
function route(){let p=(location.hash||"#today").slice(1);if(p.startsWith("join-"))return;if(!PAGES.includes(p))p="today";
  PAGES.forEach(x=>{$("#p-"+x).hidden=x!==p;});
  document.querySelectorAll(".tabs a").forEach(a=>a.setAttribute("aria-current",a.dataset.p===p?"page":"false"));
  render();scrollTo(0,0);}
addEventListener("hashchange",route);

function onState(s){S=s;render();}
function render(){
  if(!S)return;
  const live=S.mode==="live";
  $("#crewName").textContent=live?(S.crew?S.crew.name:"Loading crew…"):"This device only";
  $("#syncDot").className="dot "+(live?S.status:"");
  $("#banner").innerHTML=S.error?`<div class="banner bad">${esc(S.error)}</div>`:(S.status==="offline"?`<div class="banner">No signal. Showing what's saved on this phone; changes sync when you're back online.</div>`:"");
  const p=(location.hash||"#today").slice(1);
  ({today:renderToday,map:renderMap,catches:renderCatches,crew:renderCrew,me:renderMe}[p]||renderToday)();
}

// ---------- Today ----------
function renderToday(){
  const r=regionById(S.me.home);
  const h=new Date().getHours(),hi=h<12?"Morning":h<17?"Afternoon":"Evening";
  $("#p-today").innerHTML=`
    <div class="hello"><div class="kicker">${new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</div>
      <h2>${hi}, ${esc(S.me.name)}</h2></div>
    ${r?`<div class="card"><div class="kicker">Home waters</div><h3>${esc(r.name)}</h3><p class="muted small" style="margin:0">${esc(r.hint)} · ${r.water==="salt"?"Saltwater":"Freshwater"}</p></div>`
       :`<div class="card"><h3>Pick your home waters</h3><p class="muted">TexBite uses it to choose your tide stations, lake gauges and TPWD rules.</p><a class="btn" href="#me">Choose a region</a></div>`}
    <div class="kicker">Coming in Phase 1</div>
    <div class="soon">
      ${[["Tides","Predicted and measured water level from NOAA and Texas coastal gauges"],["Wind","Measured station wind first, then the hourly forecast"],["Solunar","Major and minor feeding times, sun and moon"],["Should I go?","One card per saved spot, with every number's source and age"]]
        .map(([t,d])=>`<div class="card"><span class="tag">Phase 1</span><h3 style="margin-top:8px">${t}</h3><p class="muted small" style="margin:0">${d}</p></div>`).join("")}
    </div>`;
}
function renderMap(){
  const r=regionById(S.me.home);
  $("#p-map").innerHTML=`<div class="card"><span class="tag">Phase 1</span><h3 style="margin-top:8px">Spot map</h3>
    <p class="muted">Satellite and street maps, your saved spots and the crew's shared spots. It will open on ${r?esc(r.name):"your home waters"}.</p>
    <p class="muted small" style="margin:0">Charts and depths are for planning only, not for navigation.</p></div>`;
}
function renderCatches(){
  $("#p-catches").innerHTML=`<div class="card"><span class="tag">Phase 2</span><h3 style="margin-top:8px">Catch log</h3>
    <p class="muted" style="margin:0">Species, length, bait and spot, with the tide, wind and moon at that moment filled in for you, shared with your crew.</p></div>`;
}

// ---------- Crew ----------
function renderCrew(){
  const el=$("#p-crew");
  if(S.mode!=="live"){el.innerHTML=`<div class="card"><h3>Crew sharing is off</h3><p class="muted" style="margin:0">Crews turn on once the Firebase setup in the README is done. Until then TexBite saves on this device only.</p></div>`;return;}
  const c=S.crew;if(!c){el.innerHTML=`<div class="card"><p class="muted" style="margin:0">Loading your crew…</p></div>`;return;}
  const owner=c.owner===S.me.uid;
  const mem=Object.entries(c.members||{}).sort((a,b)=>(a[1].joinedAt||0)-(b[1].joinedAt||0));
  el.innerHTML=`
    <div class="card"><div class="kicker">Your crew</div>
      <div class="row" style="align-items:center"><h3 class="grow" style="margin:0">${esc(c.name)}</h3>${owner?`<button class="x" id="cRename">Rename</button>`:""}</div>
      <p class="muted small" style="margin:6px 0 0">${mem.length} of 12 people. Spots and catches you mark "crew" are shared with everyone here.</p></div>
    <div class="card"><h3>Members</h3><ul class="list">
      ${mem.map(([id,m])=>`<li><span class="avatar" style="--c:${esc(m.color)}">${esc((m.name||"?")[0].toUpperCase())}</span>
        <span class="grow">${esc(m.name)}${id===S.me.uid?" (you)":""}<br><span class="muted small">${id===c.owner?"Crew owner":"Joined "+new Date(m.joinedAt||0).toLocaleDateString()}</span></span>
        ${owner&&id!==S.me.uid?`<button class="x" data-rm="${esc(id)}">Remove</button>`:""}</li>`).join("")}
    </ul></div>
    <div class="card"><h3>Invite someone</h3><p class="muted">Send this link to family or friends. They sign in and land in this crew.</p>
      <div class="row"><button class="btn" id="cShare">Share invite link</button><button class="btn ghost" id="cCopy">Copy link</button></div>
      ${owner?`<button class="x" id="cReset" style="margin-top:6px">Reset link (old links stop working)</button>`:""}</div>
    <div class="card"><h3>Your crews</h3><ul class="list">
      ${S.crewIds.map(id=>`<li><span class="grow">${esc(S.crewNames[id]||"Crew")}</span>${id===c.id?`<span class="tag">Open</span>`:`<button class="x" data-sw="${esc(id)}">Switch</button>`}</li>`).join("")}
    </ul>
      <div class="row" style="margin-top:8px">${S.crewIds.length<5?`<button class="btn ghost" id="cNew">Start a new crew</button>`:""}${owner?"":`<button class="btn danger" id="cLeave">Leave this crew</button>`}</div></div>`;
  const link=BE.inviteLink();
  $("#cCopy").onclick=()=>navigator.clipboard.writeText(link).then(()=>toast("Invite link copied")).catch(()=>prompt("Copy this link",link));
  $("#cShare").onclick=()=>navigator.share?navigator.share({title:"Join my TexBite crew",text:"Join "+c.name+" on TexBite",url:link}).catch(()=>{}):$("#cCopy").click();
  if(owner){
    $("#cRename").onclick=()=>{const n=prompt("Crew name",c.name);if(n&&n.trim())BE.renameCrew(n.trim());};
    $("#cReset").onclick=()=>{if(confirm("Make a new invite link? Anyone holding the old link won't be able to join."))BE.resetInvite().then(()=>toast("New invite link ready"));};
    el.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{const m=c.members[b.dataset.rm];if(confirm("Remove "+m.name+" from "+c.name+"?"))BE.removeMember(b.dataset.rm);});
  }
  el.querySelectorAll("[data-sw]").forEach(b=>b.onclick=()=>BE.switchCrew(b.dataset.sw));
  const nb=$("#cNew");if(nb)nb.onclick=()=>{const n=prompt("Name the new crew","");if(n&&n.trim())BE.createCrew(n.trim());};
  const lb=$("#cLeave");if(lb)lb.onclick=()=>{if(confirm("Leave "+c.name+"? You'll need a new invite to come back."))BE.leaveCrew();};
}

// ---------- Me ----------
function renderMe(){
  const me=S.me,live=S.mode==="live";
  const group=(title,water)=>`<div class="kicker" style="margin-top:6px">${title}</div>`+REGIONS.filter(r=>r.water===water).map(r=>
    `<button class="region" type="button" data-r="${r.id}" aria-pressed="${me.home===r.id}"><span class="rb"></span><span><b>${esc(r.name)}</b><br><span class="muted small">${esc(r.hint)}</span></span></button>`).join("");
  $("#p-me").innerHTML=`
    <div class="card"><h3>You</h3>
      <label class="sr" for="mName">Name</label><input id="mName" type="text" maxlength="30" value="${esc(me.name)}">
      <div class="swatches" style="margin-top:10px">${COLORS.map(c=>`<button type="button" class="sw" style="--c:${c}" data-c="${c}" aria-pressed="${c===me.color}" aria-label="Color ${c}"></button>`).join("")}</div></div>
    <div class="card"><h3>Home waters</h3><p class="muted small">Sets your default map view, tide stations, lake gauges and TPWD rules. Change it any time.</p>
      <div class="regions">${group("Coast · saltwater","salt")}${group("Inland · freshwater","fresh")}</div></div>
    <div class="card"><h3>Boat or kayak</h3>
      <label class="toggle"><input type="checkbox" id="mBoat" ${me.boat?"checked":""}><span>I fish from a boat or kayak<br><span class="muted small">Shows chart layers, small-craft wind and wave limits and launch ramps.</span></span></label></div>
    <div class="card"><h3>About</h3>
      <p class="muted small">Data comes from NOAA, Texas A&amp;M Conrad Blucher Institute (TCOON), Open-Meteo (CC BY 4.0), NWS, USGS, the Texas Water Development Board and Texas Parks and Wildlife. Map data © OpenStreetMap contributors. Charts and depths are for planning only, not for navigation. Always check tpwd.texas.gov for current regulations.</p>
      <p class="muted small" style="margin:0">Version ${APP_V} · ${live?"Signed in as "+esc(S.email)+" · live sync":"Saved on this device only"}</p>
      ${live?`<button class="btn ghost block" id="mOut" style="margin-top:12px">Sign out</button>`:""}</div>`;
  const n=$("#mName");n.onchange=()=>{const v=n.value.trim();if(v)BE.updateProfile({name:v});};
  document.querySelectorAll("#p-me .sw").forEach(b=>b.onclick=()=>BE.updateProfile({color:b.dataset.c}));
  document.querySelectorAll("#p-me .region").forEach(b=>b.onclick=()=>{BE.updateProfile({home:b.dataset.r});toast("Home waters: "+regionById(b.dataset.r).name);});
  $("#mBoat").onchange=e=>BE.updateProfile({boat:e.target.checked});
  const o=$("#mOut");if(o)o.onclick=()=>BE.signOut();
}

// ---------- Crew switcher sheet ----------
$("#crewChip").onclick=()=>{
  if(!S||S.mode!=="live"||S.crewIds.length<2){location.hash="#crew";return;}
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card"><h3>Switch crew</h3><ul class="list">${S.crewIds.map(id=>`<li><button class="x grow" style="text-align:left;color:var(--ink)" data-sw="${esc(id)}">${esc(S.crewNames[id]||"Crew")}</button>${S.crew&&id===S.crew.id?`<span class="tag">Open</span>`:""}</li>`).join("")}</ul></div>`;
  sh.onclick=e=>{const b=e.target.closest("[data-sw]");if(b)BE.switchCrew(b.dataset.sw);if(b||e.target===sh)sh.remove();};
  document.body.appendChild(sh);
};

route();
(async()=>{let be=null;try{be=window.TEXBITE_WEB?await window.TEXBITE_WEB.ready:null}catch(e){be=null}BE=be||localBackend();BE.subscribe(onState)})();
