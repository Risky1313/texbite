// ---------- Live cams: public beach, pier and jetty cameras on the coast ----------
// data/cams.json is checked every 2 hours by a GitHub Action (scripts/cams.js) from the hand-picked data/cam-list.json.
// Each cam plays inside the app: YouTube live streams, Ozolio players, or a still picture that refreshes.
let CAMS=null,camsP=null,CAMS_AT=null;
function loadCams(){if(CAMS)return Promise.resolve(CAMS);
  if(!camsP)camsP=fetch("data/cams.json").then(r=>r.ok?r.json():{cams:[]}).catch(()=>({cams:[]})).then(j=>{CAMS=(j.cams||[]).filter(c=>c.t&&c.lat!=null);CAMS_AT=j.updated||null;return CAMS;});
  return camsP;}
const CAM_NEAR=2;      // miles: a spot "has" a cam this close
const CAM_MERGE=0.35;  // miles: a pier, jetty or fishing spot this close shows the camera badge instead of a separate camera
function camsNear(lat,lng,mi){return (CAMS||[]).map(c=>({c,d:Data.miles(lat,lng,c.lat,c.lng)})).filter(x=>x.d<=(mi||CAM_NEAR)).sort((a,b)=>(b.c.live-a.c.live)||(a.d-b.d));}
const camById=id=>(CAMS||[]).find(c=>c.id===id)||null;
// Map icons, drawn on a canvas like the place icons: a red circle with a white video camera; gray when it's offline
function camGlyph(g,x,y,s){g.beginPath();if(g.roundRect)g.roundRect(x-8*s,y-5*s,11*s,10*s,2*s);else g.rect(x-8*s,y-5*s,11*s,10*s);g.fill();
  g.beginPath();g.moveTo(x+3*s,y-1.5*s);g.lineTo(x+8.5*s,y-4.5*s);g.lineTo(x+8.5*s,y+4.5*s);g.lineTo(x+3*s,y+1.5*s);g.closePath();g.fill();}
function camIcon(off){const r=2,S2=40*r,c=document.createElement("canvas");c.width=c.height=S2;const g=c.getContext("2d");g.scale(r,r);
  g.beginPath();g.arc(20,20,17,0,7);g.fillStyle=off?"#7A8691":"#D7263D";g.fill();g.lineWidth=3;g.strokeStyle="#fff";g.stroke();
  g.fillStyle="#fff";camGlyph(g,19.5,20,1.05);return {width:S2,height:S2,data:g.getImageData(0,0,S2,S2).data};}
function camBadge(){const r=2,S2=22*r,c=document.createElement("canvas");c.width=c.height=S2;const g=c.getContext("2d");g.scale(r,r);
  g.beginPath();g.arc(11,11,9.5,0,7);g.fillStyle="#D7263D";g.fill();g.lineWidth=2;g.strokeStyle="#fff";g.stroke();
  g.fillStyle="#fff";camGlyph(g,10.6,11,0.58);return {width:S2,height:S2,data:g.getImageData(0,0,S2,S2).data};}
const camAge=c=>c&&c.since?Data.age(Date.parse(c.since)):"";
function camPoster(c){return c.t==="yt"&&c.v?`https://i.ytimg.com/vi/${c.v}/hqdefault.jpg`:c.t==="oz"?`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${encodeURIComponent(c.oid)}`:c.t==="img"?c.img:"";}
// The player itself. Live streams start muted (phones only autoplay muted video).
function camPlayer(c){
  if(c.t==="yt"&&c.live&&c.v)return `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.v)}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1" title="${esc(c.n)} live camera" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  if(c.t==="oz"&&c.live)return `<iframe src="${c.emb?`https://relay.ozolio.com/pub.api?cmd=embed&oid=${encodeURIComponent(c.emb)}`:`https://relay.ozolio.com/pub.cgi?cmd=iframe&oid=${encodeURIComponent(c.oid)}&app_mode=view`}" title="${esc(c.n)} live camera" allow="autoplay; fullscreen" allowfullscreen style="background-image:url('${camPoster(c)}')"></iframe>`;
  if(c.t==="img"&&c.live)return `<img class="camimg" src="${esc(c.img)}?t=${Math.floor(Date.now()/60000)}" alt="${esc(c.n)} camera picture">`;
  const p=camPoster(c);
  const why=c.down?"The camera isn't sending video right now. This is its last picture.":`TexBite checks this camera every 2 hours${c.since?`. Last live ${esc(camAge(c))}`:""}.`;
  return `<div class="camoff">${p?`<img src="${esc(p)}" alt="" onerror="this.remove()">`:""}<div><b>Offline right now</b><span>${why}</span></div></div>`;}
// Ozolio cams: ask the camera first, with the same call its player starts with. A camera that isn't streaming
// then says so right away, where its player would spin forever. true = streaming, false = not, null = couldn't tell.
function ozCheck(c){const oid=c.emb||c.oid,ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),8000);
  return fetch(`https://relay.ozolio.com/ses.api?cmd=init&oid=${encodeURIComponent(oid)}&ver=5&channel=${/^EMB/.test(oid)?-1:0}&control=0&document=${encodeURIComponent(location.origin+"/")}`,{signal:ctl.signal,cache:"no-store"})
    .then(r=>r.status===403||r.status===404?false:r.ok?r.json().then(j=>(j.outputs||[]).some(x=>x.idle!=="1"&&/M3U8/.test(x.formats||""))):null)
    .catch(()=>null).finally(()=>clearTimeout(t));}
function camPill(c){return c.live?`<span class="livepill">${c.t==="img"?"Photo":"Live"}</span>`:`<span class="livepill off">Offline</span>`;}
function camSheet(id){const c=typeof id==="string"?camById(id):id;if(!c)return;
  const sh=document.createElement("div");sh.className="sheet";
  // name and close button above the video: a finger on the video plays with the video, so this bar is where you drag the sheet down
  sh.innerHTML=`<div class="card campage" role="dialog" aria-label="${esc(c.n)} camera">
    <div class="camhead"><div class="grow"><h3>${esc(c.n)}</h3>
      <div class="muted small">${esc([c.area,c.faces].filter(Boolean).join(" · "))}</div></div>${camPill(c)}<button type="button" class="camclose" aria-label="Close camera">✕</button></div>
    <div class="camframe">${c.t==="oz"&&c.live?`<div class="camwait" style="background-image:url('${esc(camPoster(c))}')"><span>Connecting to the camera…</span></div>`:camPlayer(c)}</div>
    ${c.t==="img"&&c.live?`<p class="small muted" style="margin:6px 0 0">A new picture every few minutes${c.every?` (about every ${esc(c.every)})`:""}. TexBite reloads it while this is open.</p>`:c.live?`<p class="small muted" style="margin:6px 0 0">Tap the video for sound.${isPhone()?" Turn your phone sideways to fill the screen.":" Tap it again for full screen."}</p>`:""}
    <div class="src">Camera: ${esc(c.by)}</div>
    <div class="row" style="margin-top:12px"><button class="btn ghost grow" id="camHere">Tide, wind and water here</button></div></div>`;
  document.body.appendChild(sh);
  if(c.t==="oz"&&c.live)ozCheck(c).then(ok=>{const f=sh.querySelector(".camframe");if(!f||!sh.isConnected)return;
    if(ok===false){const d=Object.assign({},c,{live:false,down:true});f.innerHTML=camPlayer(d);const pl=sh.querySelector(".camhead .livepill");if(pl)pl.outerHTML=camPill(d);
      const h=sh.querySelector(".campage>p");if(h)h.remove();}
    else f.innerHTML=camPlayer(c);});
  let tick=null;if(c.t==="img"&&c.live)tick=setInterval(()=>{if(!sh.isConnected)return clearInterval(tick);const im=sh.querySelector(".camimg");if(im)im.src=c.img+"?t="+Date.now();},60000);
  const close=()=>{clearInterval(tick);const f=sh.querySelector("iframe");if(f)f.src="about:blank";sh.remove();};
  sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest(".camclose"))close();});
  sh.querySelector("#camHere").onclick=()=>{close();location.hash="#at-"+c.lat.toFixed(5)+","+c.lng.toFixed(5);};}
// "Watch live" row for the map card and the spot page: the nearest cam within 2 miles
function camRow(lat,lng){const n=camsNear(lat,lng)[0];if(!n)return "";const c=n.c;
  return `<button type="button" class="camrow${c.live?"":" off"}" data-cam="${esc(c.id)}"><span class="camthumb" aria-hidden="true">${camPoster(c)&&c.live?`<img src="${esc(camPoster(c))}" alt="" loading="lazy" onerror="this.remove()">`:""}<i></i></span>
    <span class="grow"><b>${c.live?(c.t==="img"?"See the camera":"Watch live"):"Camera nearby"}</b><br><span class="muted small">${esc(c.n)} · ${n.d<0.1?"right here":fmt.n(n.d,n.d<10?1:0)+" mi"}</span></span>${camPill(c)}</button>`;}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-cam]");if(b){e.preventDefault();e.stopPropagation();camSheet(b.dataset.cam);}});
