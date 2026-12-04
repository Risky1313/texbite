// ---------- Fishing know-how: depth, warnings, bite outlook, what's caught, TPWD limits, offline ----------
const getJ=(u,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||12000);return fetch(u,{signal:c.signal}).then(r=>{clearTimeout(t);if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});};
const memo=(fn)=>{let p=null;return()=>p||(p=fn().catch(e=>{p=null;throw e;}));};

// ---------- TPWD limits and fish pictures (refreshed weekly by a GitHub Action) ----------
const Refs={regs:memo(()=>getJ("data/regs.json").catch(()=>null)),fish:memo(()=>Promise.all([getJ("data/fish.json").catch(()=>({species:{}})),getJ("data/fish-info.json").catch(()=>null)]).then(([f,i])=>{f.info=(i&&i.species)||{};return f;}))};
Refs.lakes=memo(()=>getJ("data/lakeguides.json").catch(()=>({lakes:{}})));
// A real photo that fails to load (no signal) falls back to the saved drawing
document.addEventListener("error",e=>{const t=e.target;if(t&&t.tagName==="IMG"&&t.dataset&&t.dataset.fb){const fb=t.dataset.fb;delete t.dataset.fb;t.src=fb;}},true);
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
function fishPic(F,R,name,cls){const f=F&&F.species&&F.species[name],r=regFor(R,name),inf=F&&F.info&&F.info[name],ph=inf&&inf.photos&&inf.photos[0];
  const draw=f&&f.img?f.img:r&&r.img?r.img:"";
  if(ph)return `<img class="${cls||"fishpic"} real" src="${esc(cls==="fishthumb"?ph.s:ph.m)}" ${draw?`data-fb="${esc(draw)}"`:""} alt="${esc(name)}" loading="lazy">`;
  if(draw)return `<img class="${cls||"fishpic"}" src="${esc(draw)}" alt="${esc(name)}" loading="lazy">`;
  return `<span class="${cls||"fishpic"} none" aria-hidden="true">🐟</span>`;}
const MON="JFMAMJJASOND",MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
// iNaturalist details for fish TexBite doesn't list (looked up live, kept a week)
async function inatTaxon(id){const k="tb-taxon:"+id;try{const c=JSON.parse(localStorage.getItem(k));if(c&&Date.now()-c.at<7*86400e3)return c.v;}catch(e){}
  const [t,h]=await Promise.all([getJ("https://api.inaturalist.org/v1/taxa/"+id,10000),getJ(`https://api.inaturalist.org/v1/observations/histogram?taxon_id=${id}&place_id=18&interval=month_of_year&quality_grade=research&verifiable=true`,10000).catch(()=>null)]);
  const x=t.results[0],strip=s=>String(s||"").replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();
  const v={id,sci:x.name,common:x.preferred_common_name||x.name,about:strip(x.wikipedia_summary).slice(0,900),
    photos:(x.taxon_photos||[]).map(p=>p.photo).filter(p=>p&&p.license_code&&p.medium_url).slice(0,10).map(p=>({m:p.medium_url,s:p.square_url,by:String(p.attribution||"").slice(0,120),lic:p.license_code})),
    txMonths:h&&h.results&&h.results.month_of_year?Object.keys(h.results.month_of_year).sort((a,b)=>a-b).map(k=>h.results.month_of_year[k]):null};
  try{localStorage.setItem(k,JSON.stringify({at:Date.now(),v}))}catch(e){}return v;}
// Recent research-grade reports of this fish near a point (iNaturalist)
async function inatRecent(id,lat,lng){const j=await getJ(`https://api.inaturalist.org/v1/observations?taxon_id=${id}&lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}&radius=40&quality_grade=research&order_by=observed_on&order=desc&per_page=5`,10000);
  return {n:j.total_results,list:(j.results||[]).map(o=>({d:o.observed_on,where:o.place_guess||"",img:o.photos&&o.photos[0]&&o.photos[0].url}))};}
function gallery(photos,draw,name){
  const seen=new Set(),ph=photos.filter(p=>{const k=(String(p.m).match(/photos\/(\d+)\//)||[])[1]||p.m;if(seen.has(k))return false;seen.add(k);return true;});
  const credit=p=>esc(String(p.by||"").replace(/,?\s*uploaded by.*$/i,"").replace(/,?\s*some rights reserved/i,""));
  const slides=ph.map((p,i)=>({img:p.m,alt:name,cap:credit(p)+" · iNaturalist",eager:i<2}));
  if(draw)slides.push({img:draw.img,alt:name+" drawing",cap:"Drawing: "+esc(draw.credit),drawing:true});
  if(!slides.length)return `<div class="fhero empty"><span>🐟</span></div>`;
  return `<div class="fhero"><div class="gal" id="fGal">${slides.map(s=>`<figure class="${s.drawing?"drawing":""}" data-cap="${s.cap}"><img src="${esc(s.img)}" alt="${esc(s.alt)}" ${s.eager?"":`loading="lazy"`} decoding="async" draggable="false"></figure>`).join("")}</div>
    ${slides.length>1?`<span class="gcount" id="fCount">1 / ${slides.length}</span>`:""}</div>
    <div class="gcap" id="fCap">${slides[0].cap}</div>
    ${slides.length>1?`<div class="galdots" id="fDots">${slides.map((_,i)=>`<i${i?"":` class="on"`}></i>`).join("")}</div>`:""}`;}
// When people report this fish in Texas, by hour, under today's sun arc (first light to last light)
function hourLabel(h){h=(h+24)%24;return h===0?"midnight":h===12?"noon":(h%12)+(h<12?" AM":" PM");}
function timeChart(hours,lat,lng){
  if(!hours||hours.reduce((a,b)=>a+b,0)<25)return "";
  const tot=hours.reduce((a,b)=>a+b,0),mx=Math.max(...hours);
  let bi=0,bs=-1;for(let i=0;i<24;i++){const v=hours[i]+hours[(i+1)%24]+hours[(i+2)%24];if(v>bs){bs=v;bi=i;}}
  const st=SunCalc.getTimes(new Date(),lat||29.5,lng||-97.5),hr=d=>d.getHours()+d.getMinutes()/60,
    rise=isNaN(st.dawn)?6:hr(st.dawn),set=isNaN(st.dusk)?20:hr(st.dusk);
  const W=336,X=h=>8+h*(W-16)/24,B=104,H=58,arc=t=>{const x=X(rise+(set-rise)*t),y=B-6-Math.sin(Math.PI*t)*62;return [x,y];};
  const pk=bi+1.5,dayPk=pk>rise&&pk<set,[sx,sy]=dayPk?arc((pk-rise)/(set-rise)):[X(pk),22];
  const path=Array.from({length:41},(_,i)=>arc(i/40)).map((p,i)=>(i?"L":"M")+p[0].toFixed(1)+" "+p[1].toFixed(1)).join("");
  const word=pk<5?"Night":pk<10?"Morning":pk<14?"Midday":pk<18?"Afternoon":pk<21?"Evening":"Night";
  return `<div class="tod"><svg viewBox="0 0 ${W} 124" role="img" aria-label="Reports by hour of the day. Most between ${hourLabel(bi)} and ${hourLabel(bi+3)}.">
    <rect class="night" x="${X(0)}" y="8" width="${X(rise)-X(0)}" height="${B-8}" rx="8"/><rect class="night" x="${X(set)}" y="8" width="${X(24)-X(set)}" height="${B-8}" rx="8"/>
    <path class="arc" d="${path}"/>
    ${hours.map((v,i)=>`<rect class="bar${i>=bi&&i<bi+3||i+24<bi+3?" hot":""}" x="${(X(i)+1.5).toFixed(1)}" y="${(B-v/mx*H).toFixed(1)}" width="${((W-16)/24-3).toFixed(1)}" height="${(v/mx*H).toFixed(1)}" rx="2"/>`).join("")}
    <line class="base" x1="${X(0)}" x2="${X(24)}" y1="${B}" y2="${B}"/>
    <circle class="${dayPk?"sun":"moon"}" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7"/>
    ${[[0,"12a"],[6,"6a"],[12,"12p"],[18,"6p"]].map(([h,t])=>`<text x="${X(h)+2}" y="119">${t}</text>`).join("")}
    <text class="lt" x="${X(rise)-4}" y="20" text-anchor="end">first light</text><text class="lt" x="${X(set)+4}" y="20">last light</text></svg>
    <p class="small" style="margin:2px 0 0"><b>${word}</b> is when it's reported most, ${hourLabel(bi)} to ${hourLabel(bi+3)} (${Math.round(bs/tot*100)}% of ${fmt.n(tot)} Texas reports).</p></div>`;}
function monthsChart(g){const now=new Date().getMonth()+1,lvl=i=>g.best.includes(i)?"peak":g.ok.includes(i)?"good":"slow",cur=lvl(now);
  return `<div class="bitecal">${MONTHS.map((m,i)=>`<div class="bc ${lvl(i+1)}${i+1===now?" now":""}"><span>${m.slice(0,3)}</span><i></i></div>`).join("")}</div>
    <div class="bclegend"><span><i class="peak"></i>Peak</span><span><i class="good"></i>Good</span><span><i class="slow"></i>Slow</span></div>
    <p class="small" style="margin:8px 0 0"><b>${MONTHS[now-1]} is ${cur==="peak"?"a peak month":cur==="good"?"a good month":"a slow month"}</b> for this fish in Texas.</p>`;}
async function speciesSheet(name,opt){
  opt=opt||{};const [R,F]=await Promise.all([Refs.regs(),Refs.fish()]);
  // a fish from iNaturalist that TexBite knows by its scientific name gets the full page
  if(opt.sci&&!F.species[name]){const k=Object.keys(F.species).find(n=>F.species[n].sci===opt.sci);if(k)name=k;}
  const known=!!F.species[name]||!!GUIDE[name];
  const r=regFor(R,name)||(known?null:looseReg(R,name)),g=GUIDE[name],f=F.species[name];
  let inf=F.info[name]||null;
  const mine=(S.catches||[]).filter(k=>k.species===name),best=mine.reduce((a,k)=>k.len&&(!a||k.len>a.len)?k:a,null);
  const here=CARD||(MAP?{lat:MAP.getCenter().lat,lng:MAP.getCenter().lng}:null)||(()=>{try{return JSON.parse(localStorage.getItem("tb-here"))}catch(e){return null}})();
  const sh=document.createElement("div");sh.className="sheet";
  const draw=f&&f.img?{img:f.img,credit:f.credit}:r&&r.img?{img:r.img,credit:"Texas Parks and Wildlife Department"}:null;
  const render=()=>{const cl=r&&closedNow(r);
  const now=new Date().getMonth()+1,season=g?(g.best.includes(now)?["peak","Peak season now"]:g.ok.includes(now)?["good","Good month"]:["slow","Slow month"]):null,eat=EAT[name];
  sh.innerHTML=`<div class="card fishpage" role="dialog" aria-label="${esc(name)}">
    ${gallery(inf&&inf.photos||[],draw,name)}
    <div class="fhead"><h3>${esc(shortSpecies(name))}</h3>${(inf&&inf.sci)||opt.sci||(f&&f.sci)?`<div class="muted small"><i>${esc((inf&&inf.sci)||opt.sci||f.sci)}</i></div>`:""}
      <div class="ffacts">${r?`<span class="ff">${esc(limitLine(r))}</span>`:""}${season?`<span class="ff ${season[0]}">${season[1]}</span>`:""}${eat?`<span class="ff">${"★".repeat(eat.r)}<i>${"★".repeat(5-eat.r)}</i> eating</span>`:""}</div></div>
    <section class="fsec"><div class="kicker">Texas limits</div>
    ${cl&&cl.inside?`<div class="banner bad" style="margin:6px 0 8px"><b>Season closed now</b> (${esc(cl.txt)}). Release every one you catch.</div>`:""}
    ${r&&r.group==="Shark"?`<ul class="list small">${R.species.filter(x=>x.group==="Shark").map(x=>`<li><span class="grow">${esc(x.name.replace(/^Shark: /,""))}</span><b>${esc(/^0/.test(x.bag)?"Release":x.min||"–")}</b></li>`).join("")}</ul><p class="small" style="margin:4px 0 0">One shark a day in total, of any allowed kind. Know which shark you have before keeping it.</p>`:""}
    ${r&&r.loose?`<p class="small" style="margin:4px 0 6px">TPWD doesn't list this exact fish, but it may fall under: <b>${esc(r.name)}</b>. If it's that fish, these limits apply:</p>`:""}
    ${r?`<div class="limits rgrid">
        <div class="${cl&&cl.inside?"closed":"open"}"><span class="muted small">Season</span><b>${cl&&cl.inside?"Closed":"Open"}</b><em>${cl?(cl.inside?"until "+esc(cl.txt.split(" to ")[1]):"closed "+esc(cl.txt)):"all year"}</em></div>
        <div><span class="muted small">Daily bag</span><b>${esc(r.noLimit?"No limit":r.bag||"–")}</b></div>
        <div><span class="muted small">Minimum</span><b>${esc(r.min||"None")}</b></div>
        <div><span class="muted small">${r.max?"Maximum":"Measured"}</span><b>${r.max?esc(r.max):"Total length"}</b>${r.max?"":`<em>nose to pinched tail</em>`}</div></div>
      ${Object.entries(r.other||{}).map(([k,v])=>`<p class="small" style="margin:6px 0 0"><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}
      ${(r.notes||[]).map(n=>`<p class="small" style="margin:6px 0 0">${esc(n)}</p>`).join("")}
      ${r.water==="fresh"&&!r.noLimit?`<p class="small" style="margin:6px 0 0">A few lakes set their own limits for this fish; TexBite shows the statewide rule.</p>`:""}
      <div class="src">Texas Parks and Wildlife Outdoor Annual${r.noLimit||r.loose?"":` ("${esc(r.name)}")`} · ${esc(r.water==="fresh"?R.validFresh:R.validSalt)} · checked ${Data.age(Date.parse(R.updated))}</div>`
     :R?`<p class="small" style="margin:4px 0 0"><b>No limit in Texas.</b> TPWD doesn't list this fish, and its rule is: "${esc(R.noLimitSalt||"")}"</p><div class="src">Texas Parks and Wildlife Outdoor Annual · checked ${Data.age(Date.parse(R.updated))}</div>`
     :`<p class="small muted" style="margin:4px 0 0">Limits haven't loaded yet. Open this again with a signal.</p>`}</section>
    ${g?`<section class="fsec"><div class="kicker">Best months to catch</div>${monthsChart(g)}</section>`:""}
    ${inf&&inf.txHours&&timeChart(inf.txHours,here&&here.lat,here&&here.lng)?`<section class="fsec"><div class="kicker">Time of day</div>${timeChart(inf.txHours,here&&here.lat,here&&here.lng)}<div class="src">iNaturalist research-grade reports in Texas, by hour · sun arc for today</div></section>`:""}
    ${EAT[name]?`<section class="fsec"><div class="kicker">On the table</div><div class="eat"><span class="stars" aria-label="${EAT[name].r} out of 5">${"★".repeat(EAT[name].r)}<i>${"★".repeat(5-EAT[name].r)}</i></span><b>${["","Poor","Fair","Good","Very good","Excellent"][EAT[name].r]} eating</b></div>
      <p class="small" style="margin:6px 0 0">${esc(EAT[name].taste)}</p><p class="small" style="margin:6px 0 0"><b>Best dish:</b> ${esc(EAT[name].dish)}</p><p class="small muted" style="margin:6px 0 0">${esc(EAT[name].tip)}</p></section>`:""}
    ${g?`<section class="fsec"><div class="kicker">How to catch it</div>
      <p class="small"><b>Where:</b> ${esc(g.where)}</p><div class="chips">${g.baits.map(b=>`<span class="pick">${esc(b)}</span>`).join("")}</div><p class="small" style="margin-bottom:0">${esc(g.tips)}</p></section>`:""}
    <section class="fsec" id="fNear"${here?"":" hidden"}><div class="kicker">Reported near ${CARD?"this spot":"here"}</div><p class="muted small" style="margin:4px 0 0">Looking…</p></section>
    ${inf&&inf.about?`<section class="fsec"><div class="kicker">About this fish</div><p class="small" style="margin:4px 0 0">${esc(inf.about)}</p><div class="src">Wikipedia, via iNaturalist</div></section>`:""}
    ${mine.length?`<section class="fsec"><div class="kicker">Your crew's log</div><p class="small" style="margin:4px 0 0">${mine.reduce((a,k)=>a+k.n,0)} caught${best?`, longest ${lenTxt(best)}`:""}.</p></section>`:""}</div>`;
    const gal=sh.querySelector("#fGal"),dots=sh.querySelectorAll("#fDots i"),caps=[...sh.querySelectorAll("#fGal figure")].map(f=>f.dataset.cap||"");let cur=0;
    if(gal&&dots.length)gal.addEventListener("scroll",()=>{const i=Math.round(gal.scrollLeft/gal.clientWidth);if(i===cur)return;cur=i;
      dots.forEach((d,j)=>d.classList.toggle("on",i===j));const c=sh.querySelector("#fCount");if(c)c.textContent=(i+1)+" / "+dots.length;const cp=sh.querySelector("#fCap");if(cp)cp.textContent=caps[i]||"";},{passive:true});
    const id=(inf&&inf.id)||opt.id;
    if(here&&id&&!offlineNow())inatRecent(id,here.lat,here.lng).then(o=>{const el=sh.querySelector("#fNear");if(!el)return;
      el.innerHTML=`<div class="kicker">Reported near ${CARD?"this spot":"here"}</div>`+(o.n?`<p class="small" style="margin:4px 0 6px"><b>${fmt.n(o.n)}</b> report${o.n>1?"s":""} within 25 miles.</p><ul class="list">${o.list.map(x=>`<li>${x.img?`<img class="fishthumb real" src="${esc(x.img)}" alt="">`:""}<span class="grow small"><b>${x.d?new Date(x.d+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):""}</b><br><span class="muted">${esc(x.where)}</span></span></li>`).join("")}</ul><div class="src">iNaturalist, research grade</div>`
        :`<p class="muted small" style="margin:4px 0 0">No reports within 25 miles yet.</p>`);}).catch(()=>{const el=sh.querySelector("#fNear");if(el)el.hidden=true;});
    else{const el=sh.querySelector("#fNear");if(el)el.hidden=true;}};
  render();document.body.appendChild(sh);sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))sh.remove();});
  // fish TexBite doesn't list: fetch its photos and background live
  if(!inf&&opt.id&&!offlineNow())inatTaxon(opt.id).then(v=>{inf=v;if(sh.isConnected)render();}).catch(()=>{});
}
// For a fish TPWD doesn't name exactly, a TPWD group it may belong to (e.g. any "Snapper", "Grouper", "Shark")
function looseReg(R,name){if(!R)return null;const w=String(name).toLowerCase().split(/[^a-z]+/).filter(x=>x.length>3).pop();if(!w)return null;
  const hit=R.species.find(x=>x.name.toLowerCase().split(/[^a-z]+/).includes(w)||String(x.group||"").toLowerCase()===w);return hit?Object.assign({},hit,{loose:true}):null;}
document.addEventListener("click",e=>{const b=e.target.closest("[data-sp]");if(b){e.preventDefault();speciesSheet(b.dataset.sp,b.dataset.inat?{id:+b.dataset.inat,sci:b.dataset.sci}:{});}});

// ---------- depth at a point ----------
const Depth={cache:{},
  at(lat,lng){const k=lat.toFixed(4)+","+lng.toFixed(4),c=this.cache[k];if(c&&(!c.until||c.until>Date.now()))return Promise.resolve(c);
    const lake=lakeDepthAt(lat,lng);if(lake)return Promise.resolve(lake);
    return Chan.near(lat,lng).then(ch=>{
    if(ch.length){const hit=Chan.at(ch,lat,lng),c0=ch[0];const when=new Date(c0.date+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
      return Tide.now(lat,lng).catch(()=>null).then(t=>({html:hit?`<div><b class="bigdepth">${fmt.n(hit.c+(t?t.mllw:0),1)} ft</b>${t?` <span class="muted small">now</span>`:""}</div><div class="muted small">${fmt.n(hit.c)} ft at low tide (MLLW)${t?`; tide ${fmt.n(t.mllw,1)} ft (NOAA ${esc(t.st)}, ${t.kind})`:""}</div><div class="src">Army Corps channel survey, ${esc(when)}</div>`
        :`<div class="muted small">In the ${esc(c0.name.toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()))} channel. Read the depth off the nearest line.</div><div class="src">Army Corps channel survey, ${esc(when)}</div>`,until:Date.now()+6*60e3}));}
    return this.general(lat,lng,k);});},
  general(lat,lng,k){
    if(offlineNow())return Promise.resolve({html:`<div class="muted small">Needs a signal.</div>`});
    const u=`${NCEI}/identify?geometry=${encodeURIComponent(JSON.stringify({x:lng,y:lat,spatialReference:{wkid:4326}}))}&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json`;
    return getJ(u,10000).then(j=>{const v=parseFloat(j&&j.value);let html;
      if(!isFinite(v))html=`<div class="muted small">No depth data here.</div>`;
      else if(v<0){const ft=-v/FT,F=x=>x<10?fmt.n(x,1):fmt.n(x);
        return Tide.now(lat,lng).catch(()=>null).then(t=>{const now=t?ft+t.off:null;
          html=t&&now>0?`<div><b class="bigdepth">${F(now)} ft</b> <span class="muted small">now</span></div><div class="muted small">${F(ft)} ft at average sea level; ${tideTxt(t)}</div><div class="src">Depth: NOAA NCEI elevation model · tide: NOAA</div>`
            :t&&now<=0?`<div><b class="bigdepth">Dry now</b></div><div class="muted small">${F(ft)} ft at average sea level; ${tideTxt(t)}</div><div class="src">NOAA NCEI elevation model · NOAA tides</div>`
            :`<div><b class="bigdepth">${F(ft)} ft</b></div><div class="muted small">at average sea level. No tide gauge nearby to adjust it.</div><div class="src">NOAA NCEI elevation model</div>`;
          return this.cache[k]={html,until:Date.now()+6*60e3};});}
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
        return g&&{id:p.id,zones:(p.affectedZones||[]).map(u=>u.split("/").pop()),event:p.event,headline:p.headline,desc:p.description,instr:p.instruction,area:p.areaDesc,ends:p.ends?Date.parse(p.ends):null,expires:Date.parse(p.expires),sender:p.senderName,geom:g,bbox:bboxOf(g)};}).filter(Boolean);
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
// TPWD biologists' write-up for the nearest lake: how good each fish is there, plus tips
const RATE_FISH=[[/largemouth/i,"Largemouth bass"],[/guadalupe/i,"Guadalupe bass"],[/white bass/i,"White bass"],[/hybrid/i,"Hybrid striped bass"],[/striped/i,"Striped bass"],[/crappie/i,"Crappie"],[/catfish/i,"Channel catfish"],[/sunfish|bluegill/i,"Bluegill"],[/trout/i,"Rainbow trout"],[/gar/i,"Alligator gar"]];
async function lakeGuideHtml(lat,lng){const [G,RD]=await Promise.all([Refs.lakes(),LAKE_STATE.lakes?null:Data.refData().catch(()=>null)]);const lk=(LAKE_STATE.lakes||(RD&&RD.lakes)||[]).map(l=>({l,d:Data.miles(lat,lng,l.lat,l.lng)})).filter(x=>x.d<8&&G.lakes[x.l.name]).sort((a,b)=>a.d-b.d)[0];
  if(!lk)return "";const g=G.lakes[lk.l.name],lv={Poor:1,Fair:2,Good:3,Excellent:4},f=g.facts||{};
  return `<div class="kicker" style="margin-top:12px">${esc(lk.l.name)}: TPWD fishing guide</div>
    ${g.ratings.length?`<ul class="list rates">${g.ratings.map(x=>{const sp=(RATE_FISH.find(([re])=>re.test(x.f))||[])[1];return `<li>${sp?`<button type="button" class="placerow" data-sp="${esc(sp)}">`:`<div class="placerow">`}<span class="grow"><b>${esc(x.f)}</b></span><span class="rate r${lv[x.r]}"><i></i><i></i><i></i><i></i></span><span class="small rtxt">${esc(x.r)}</span>${sp?"</button>":"</div>"}</li>`;}).join("")}</ul>`:""}
    ${g.angling?`<p class="small" style="margin:8px 0 0">${esc(g.angling)}</p>`:""}
    ${g.cover||g.tips?`<details class="more"><summary>Where they hold and how to fish it</summary>${g.cover?`<p class="small"><b>Cover and structure:</b> ${esc(g.cover)}</p>`:""}${g.tips?`<p class="small"><b>Tips:</b> ${esc(g.tips)}</p>`:""}</details>`:""}
    ${f["Maximum depth"]||f.Clarity?`<p class="small muted" style="margin:6px 0 0">${[f["Surface area"],f["Maximum depth"]&&"max depth "+f["Maximum depth"],f.Clarity&&"water "+f.Clarity.toLowerCase()].filter(Boolean).map(esc).join(" · ")}</p>`:""}
    <div class="src">Texas Parks and Wildlife fisheries biologists · checked ${Data.age(Date.parse(G.updated))}</div>`;}
async function whatsCaught(lat,lng,salt){
  const [R,F,inat]=await Promise.all([Refs.regs(),Refs.fish(),offlineNow()?[]:inatNear(lat,lng).catch(()=>[])]);
  const sci2name={};Object.entries(F.species||{}).forEach(([n,f])=>sci2name[f.sci]=n);
  const row=(name,sub,right)=>`<li><button type="button" class="placerow" data-sp="${esc(name)}">${fishPic(F,R,name,"fishthumb")}<span class="grow"><b>${esc(shortSpecies(name))}</b><br><span class="muted small">${sub}</span></span>${right||""}</button></li>`;
  const lim=name=>{const r=regFor(R,name);return r?esc(limitLine(r)):"Tap for limits";};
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
  const lg=salt?"":await lakeGuideHtml(lat,lng).catch(()=>"");
  return `${lg}<div class="kicker" style="margin-top:12px">What's caught here</div>
    ${crew.length?`<div class="subhead">Your crew, within 3 miles</div><ul class="list">${crew.map(([n,b])=>{const bt=top(b.baits),st=top(b.stages);return row(n,`${b.n} caught${bt?" · best bait: "+esc(bt[0]):""}${st?" · "+esc(st[0])+" tide":""}`,"");}).join("")}</ul>`:""}
    ${rep.length?`<div class="subhead">Reported within 7 miles${inat===rep?"":""} around this time of year</div><ul class="list">${rep.map(x=>x.name?row(x.name,`${x.n} report${x.n>1?"s":""} · ${lim(x.name)}`,"")
      :`<li><button type="button" class="placerow" data-sp="${esc(x.common)}" data-inat="${x.id}" data-sci="${esc(x.sci)}">${x.img?`<img class="fishthumb real" src="${esc(x.img)}" alt="" loading="lazy">`:`<span class="fishthumb none">🐟</span>`}<span class="grow"><b>${esc(x.common)}</b><br><span class="muted small">${x.n} report${x.n>1?"s":""}</span></span></button></li>`).join("")}</ul><div class="src">Sightings and catches people logged on iNaturalist (research grade). Tap any fish for photos, limits, best months and tips.</div>`:""}
    ${season.length?`<div class="subhead">Usually biting in ${esc(mName)} (${salt?"saltwater":"freshwater"})</div><ul class="list">${season.map(x=>row(x.n,`${x.score===2?"Peak season":"In season"} · ${esc(x.g.baits.slice(0,2).join(", "))}<br>${lim(x.n)}`,"")).join("")}</ul>`:""}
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
