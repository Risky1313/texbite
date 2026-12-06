// ---------- Version (bump with every change so home-screen phones reload) ----------
const APP_V="0.13.1";

const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const COLORS=["#C8553D","#2E86AB","#3B8B5A","#D9A21B","#8E5BA8","#4F6D7A"];
const regionById=id=>REGIONS.find(r=>r.id===id)||null;
function toast(msg){const t=document.createElement("div");t.className="toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2600);}

// ---------- Device-only backend (no Firebase config yet, or signed-out preview) ----------
function localBackend(){
  const K="tb-local";let saved={};try{saved=JSON.parse(localStorage.getItem(K))||{}}catch(e){}
  let st={mode:"local",email:"",me:Object.assign({uid:"me",name:"You",color:COLORS[0],home:null,boat:false},saved.me||{}),
    crewIds:[],crewNames:{},crew:null,spots:(saved.spots||[]).map(x=>Object.assign(x,{share:"me"})),
    catches:(saved.catches||[]).map(x=>Object.assign(x,{share:"me"})),status:"local",error:""};
  const subs=[],emit=()=>{try{localStorage.setItem(K,JSON.stringify({me:st.me,spots:st.spots,catches:st.catches}))}catch(e){toast("This phone is out of storage space");}subs.forEach(f=>f(st));};
  const cleanK=p=>Object.assign({id:p.id},window.TEXBITE_CLEAN_CATCH?TEXBITE_CLEAN_CATCH(p,"me"):p,{share:"me"});
  const PH=id=>"tb-photo:"+id,putPhoto=(id,ph)=>{try{if(ph)localStorage.setItem(PH(id),ph);else localStorage.removeItem(PH(id));return true}catch(e){toast("Photo too big to keep on this phone without signing in");return false}};
  const sortK=a=>a.sort((x,y)=>y.at-x.at);
  const clean=p=>Object.assign({id:p.id},window.TEXBITE_CLEAN_SPOT?TEXBITE_CLEAN_SPOT(p,"me"):p,{share:"me"});
  return{subscribe(f){subs.push(f);f(st);},
    updateProfile(p){st=Object.assign({},st,{me:Object.assign({},st.me,p)});emit();},
    addSpot(p){const id="L"+Date.now().toString(36);st=Object.assign({},st,{spots:st.spots.concat(clean(Object.assign({},p,{id})))});emit();return id;},
    updateSpot(sp,p){st=Object.assign({},st,{spots:st.spots.map(x=>x.id===sp.id?clean(Object.assign({},x,p,{id:x.id})):x)});emit();return sp.id;},
    deleteSpot(sp){st=Object.assign({},st,{spots:st.spots.filter(x=>x.id!==sp.id)});emit();},
    addCatch(p,photo){const id="K"+Date.now().toString(36);const ok=photo?putPhoto(id,photo):false;
      st=Object.assign({},st,{catches:sortK(st.catches.concat(cleanK(Object.assign({},p,{id,photo:ok}))))});emit();return id;},
    updateCatch(k,p,photo){let has=!!k.photo;if(photo)has=putPhoto(k.id,photo);else if(photo===null){putPhoto(k.id,null);has=false;}
      st=Object.assign({},st,{catches:sortK(st.catches.map(x=>x.id===k.id?cleanK(Object.assign({},x,p,{id:x.id,photo:has,created:x.created})):x))});emit();return Promise.resolve(k.id);},
    deleteCatch(k){putPhoto(k.id,null);st=Object.assign({},st,{catches:st.catches.filter(x=>x.id!==k.id)});emit();},
    getPhoto:k=>{try{return Promise.resolve(localStorage.getItem(PH(k.id)))}catch(e){return Promise.resolve(null)}},
    inviteLink:()=>"",signOut(){}};
}

// ---------- State and routing ----------
let BE=null, S=null;
const PAGES=["today","map","catches","go","crew","me","spot","catch"];
const page=()=>{const h=(location.hash||"#today").slice(1);if(/^(spot|place|at)-/.test(h))return "spot";if(h.startsWith("catch-"))return "catch";return PAGES.includes(h)?h:"today";};
function route(){if((location.hash||"").startsWith("#join-"))return;const p=page();
  const was=document.body.dataset.page;
  PAGES.forEach(x=>{$("#p-"+x).hidden=x!==p;});
  document.body.dataset.page=p;
  // a gentle fade-up when you switch tabs (the map stays put so it never flickers)
  if(was&&was!==p&&p!=="map"){const el=$("#p-"+p);el.classList.remove("page-in");void el.offsetWidth;el.classList.add("page-in");}
  document.querySelectorAll(".tabs a").forEach(a=>a.setAttribute("aria-current",a.dataset.p===(p==="spot"?(/^#spot-/.test(location.hash)?"today":"map"):p==="catch"?"catches":p)?"page":"false"));
  render();if(p!=="map")scrollTo(0,0);}
addEventListener("hashchange",route);

function onState(s){S=s;render();}
function render(){
  if(!S)return;
  const live=S.mode==="live";
  $("#crewName").textContent=live?(S.crew?S.crew.name:"Loading crew…"):"This device only";
  $("#syncDot").className="dot "+(live?S.status:"");
  $("#banner").innerHTML=S.error?`<div class="banner bad">${esc(S.error)}</div>`:(S.status==="offline"?`<div class="banner">No signal. Showing what's saved on this phone; changes sync when you're back online.</div>`:"");
  ({today:renderToday,map:renderMap,catches:renderCatches,go:renderGo,crew:renderCrew,me:renderMe,spot:renderSpot,catch:renderCatch}[page()]||renderToday)();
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
  $("#p-me").innerHTML=`
    <div class="card"><h3>You</h3>
      <label class="sr" for="mName">Name</label><input id="mName" type="text" maxlength="30" value="${esc(me.name)}">
      <div class="swatches" style="margin-top:10px">${COLORS.map(c=>`<button type="button" class="sw" style="--c:${c}" data-c="${c}" aria-pressed="${c===me.color}" aria-label="Color ${c}"></button>`).join("")}</div></div>
    <a class="card spotcard" href="#crew"><div class="row" style="align-items:center;flex-wrap:nowrap"><div class="grow"><h3 style="margin:0">Your crew</h3><div class="muted small">${live&&S.crew?esc(S.crew.name)+" · invite people, see who's in":"Share spots and catches with family"}</div></div><span class="muted">›</span></div></a>
    <div class="card"><h3>How do you fish?</h3>
      <div class="seg" id="mCraft" role="group" aria-label="How do you fish">${[["","From shore"],["kayak","Kayak"],["boat","Boat"]].map(([k,n])=>`<button type="button" data-k="${k}" aria-pressed="${(me.boat==="kayak"?"kayak":me.boat?"boat":"")===k}">${n}</button>`).join("")}</div>
      <p class="muted small" style="margin:8px 0 0">${me.boat?`Every spot and the Go tab now check if it's safe to launch your ${me.boat==="kayak"?"kayak":"boat"}: wind, gusts, bay chop, seas, fog, storms and small craft advisories, plus the nearest boat ramps.`:"Pick Kayak or Boat and every spot shows whether it's safe to launch, from the National Weather Service marine forecast."}</p></div>
    <div class="card"><h3>About</h3>
      <p class="muted small">Data comes from NOAA, Texas A&amp;M Conrad Blucher Institute (TCOON), Open-Meteo (CC BY 4.0), NWS, USGS, the Texas Water Development Board, Texas Parks and Wildlife and the Texas General Land Office (boat ramps). Map data and fishing places © OpenStreetMap contributors (ODbL). Depths from NOAA nautical charts. Charts and depths are for planning only, not for navigation. Always check tpwd.texas.gov for current regulations.</p>
      <p class="muted small" style="margin:0">Version ${APP_V} · ${live?"Signed in as "+esc(S.email)+" · live sync":"Saved on this device only"}</p>
      ${live?`<button class="btn ghost block" id="mOut" style="margin-top:12px">Sign out</button>`:""}</div>`;
  const n=$("#mName");n.onchange=()=>{const v=n.value.trim();if(v)BE.updateProfile({name:v});};
  document.querySelectorAll("#p-me .sw").forEach(b=>b.onclick=()=>BE.updateProfile({color:b.dataset.c}));
  $("#mCraft").onclick=e=>{const b=e.target.closest("[data-k]");if(b)BE.updateProfile({boat:b.dataset.k||false});};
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


// ---------- Bottom sheets feel like iPhone sheets ----------
// Every sheet slides away when it closes instead of vanishing. All sheets close with .remove(),
// so this wraps remove for sheets only: the sheet is renamed (so nothing finds it any more),
// slides down from wherever the finger left it, then goes.
const REDUCED=matchMedia("(prefers-reduced-motion: reduce)");
(()=>{const rm=Element.prototype.remove;Element.prototype.remove=function(){
  if(this.classList&&this.classList.contains("sheet")&&this.isConnected&&!REDUCED.matches){const el=this;
    el.classList.replace("sheet","shx");const f=document.activeElement;if(f&&el.contains(f))f.blur();sheetLock();sideways();setTimeout(()=>rm.call(el),260);return;}
  return rm.call(this);};})();
// While a sheet is open the page behind it stays put. Phones otherwise scroll the page behind
// when you drag on the sheet (or on a video inside it), so the page is pinned where it was and let go after.
let lockY=null;
function sheetLock(){const open=!!document.querySelector(".sheet"),b=document.body.style;
  if(open&&lockY==null){lockY=scrollY;Object.assign(b,{position:"fixed",top:-lockY+"px",left:"0",right:"0"});}
  else if(!open&&lockY!=null){const y=lockY;lockY=null;Object.assign(b,{position:"",top:"",left:"",right:""});scrollTo(0,y);}}
// Drag a sheet (or the map's spot card) down to close it. Pinch and double-tap zoom are off,
// so the app doesn't zoom by accident; the map still pinch-zooms on its own.
function swipeDown(panel,onClose,onUp){
  let y0=null,x0=0,dy=0,t0=0,drag=false;
  // sideways swipes (photo galleries, chip rows) never start a close
  panel.addEventListener("touchstart",e=>{if(e.touches.length!==1||panel.scrollTop>0||e.target.closest("input,textarea,select,.gal,.hscroll"))return;
    y0=e.touches[0].clientY;x0=e.touches[0].clientX;dy=0;t0=Date.now();drag=false;},{passive:true});
  panel.addEventListener("touchmove",e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;const dx=e.touches[0].clientX-x0;
    if(!drag&&Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>8){y0=null;return;}
    if(!drag&&dy>8&&panel.scrollTop<=0){drag=true;panel.style.transition="none";}
    if(drag){if(e.cancelable)e.preventDefault();panel.style.transform=`translateY(${Math.max(0,dy)}px)`;}},{passive:false});
  const end=()=>{if(y0==null)return;const v=dy/Math.max(1,Date.now()-t0);y0=null;
    panel.style.transition="transform .32s cubic-bezier(.22,1,.36,1)";
    // let go far or fast enough: it keeps going from where your finger left it
    if(drag&&(dy>110||(dy>35&&v>0.6))){panel.style.transition="";onClose();setTimeout(()=>{panel.style.transform="";},300);}
    else{panel.style.transform="";if(!drag&&dy<-40&&onUp)onUp();}drag=false;};
  panel.addEventListener("touchend",end);panel.addEventListener("touchcancel",end);
}
new MutationObserver(ms=>{ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType===1&&n.classList.contains("sheet")){const c=n.querySelector(".card,form");
  // closing the same way as tapping outside the sheet, so each sheet's own close logic runs
  if(c)swipeDown(c,()=>n.dispatchEvent(new MouseEvent("click",{bubbles:true})));}}));sheetLock();sideways();}).observe(document.body,{childList:true});
// ---------- Phones stay upright ----------
// TexBite is made for holding the phone upright. Turned sideways it asks you to turn it back, with one exception:
// a camera that's open fills the screen sideways (and a camera in full screen turns with the phone).
// Installed on Android the app is held upright by the manifest; full-screen video lets go of that and takes it back after.
// iPhones can't hold a web app upright, so there the message does the job.
const isPhone=()=>(matchMedia("(pointer:coarse)").matches||navigator.maxTouchPoints>0)&&Math.min(screen.width,screen.height)<560;
function turned(){const o=screen.orientation&&screen.orientation.type;return o?/landscape/.test(o):Math.abs(window.orientation||0)===90||innerWidth>innerHeight*1.2;}
function sideways(){const fs=!!(document.fullscreenElement||document.webkitFullscreenElement),cam=!!document.querySelector(".sheet .campage");
  const land=isPhone()&&turned(),h=document.documentElement.classList;
  h.toggle("sideways",land&&!fs&&!cam);h.toggle("camwide",land&&cam&&!fs);}
document.body.insertAdjacentHTML("beforeend",`<div class="rotmsg" role="alert"><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><rect x="15" y="5" width="18" height="34" rx="4" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 30a16 16 0 0 0 16 13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M5 26l3 5 5-3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <b>Turn your phone upright</b><span>TexBite only goes sideways for a camera.</span></div>`);
// phones report the turn and the new size in either order, so look again a moment later
const turnedNow=()=>{sideways();setTimeout(sideways,300);};
["resize","orientationchange"].forEach(e=>addEventListener(e,turnedNow));if(screen.orientation)screen.orientation.addEventListener("change",turnedNow);
["fullscreenchange","webkitfullscreenchange"].forEach(e=>document.addEventListener(e,()=>{const o=screen.orientation;sideways();
  if(!o||!o.lock)return;if(document.fullscreenElement)o.lock("any").catch(()=>{});else try{o.unlock();}catch(e){}}));
sideways();
document.addEventListener("gesturestart",e=>{if(!e.target.closest||!e.target.closest("#map"))e.preventDefault();});
