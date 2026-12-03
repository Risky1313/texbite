// ---------- "Should I go?": Go / Maybe / Skip for each saved spot, today and the next two days ----------
// Weighs what makes a shore trip worth it: wind and gusts, surf height (beach, jetty, pier, wade),
// rain and storms, active NWS warnings, moving tide, solunar periods and sunrise/sunset, and cold water.
// Then "What's biting now": your crew's recent catches and what's in season this month.
const GO={day:0};
const WAVY=new Set(["surf","jetty","pier","wade"]);
function goTideMove(hilo,t){if(!hilo||hilo.length<2)return null;const j=hilo.findIndex(x=>x.t>=t);if(j<1)return null;const a=hilo[j-1],b=hilo[j];
  const ph=(t-a.t)/(b.t-a.t);return {move:Math.sin(Math.PI*ph)*Math.abs(b.v-a.v),rising:b.v>a.v};}
function goScore(cond,sp,day){
  const H=3600e3,d0=new Date();d0.setHours(0,0,0,0);d0.setDate(d0.getDate()+day);
  const sol=Solunar.forDay(d0,sp.lat,sp.lng),salt=!!cond.coastal,wavy=salt&&WAVY.has(sp.type||"other");
  const fh=(cond.forecast&&cond.forecast.hourly)||[],mh=(cond.marine&&cond.marine.hourly)||[],hilo=cond.tide&&cond.tide.hilo;
  const near=(arr,t)=>{let b=null;for(const x of arr){if(Math.abs(x.t-t)<=H/2+1&&(!b||Math.abs(x.t-t)<Math.abs(b.t-t)))b=x;}return b;};
  const maxMove=Math.max(0.01,...(hilo||[]).slice(1).map((x,i)=>Math.abs(x.v-hilo[i].v)));
  const cold=salt&&cond.marine&&cond.marine.sst!=null&&day===0&&cond.marine.sst<58;
  const hours=[];
  for(let h=5;h<=20;h++){const t=d0.getTime()+h*H;if(day===0&&t<Date.now()-H)continue;
    const w=near(fh,t),m=near(mh,t),tm=salt?goTideMove(hilo,t):null;let s=3;const why=[],bad=[];
    const per=sol.periods.find(p=>+p.start<=t+H/2&&+p.end>=t-H/2);if(per){s+=per.kind==="major"?3:2;why.push(per.kind==="major"?"major solunar":"minor solunar");}
    if([sol.sunrise,sol.sunset].some(x=>x&&Math.abs(+x-t)<=H)){s+=2;why.push(Math.abs(+sol.sunrise-t)<=H?"sunrise":"sunset");}
    if(tm){const r=tm.move/maxMove;if(r>0.66){s+=2;why.push(tm.rising?"strong incoming tide":"strong outgoing tide");}else if(r>0.33){s+=1;why.push(tm.rising?"incoming tide":"outgoing tide");}}
    if(w){if(w.wind>20){s-=4;bad.push("too windy");}else if(w.wind>15){s-=2;bad.push("windy");}else if(w.wind<=12)s+=1;
      if(w.gust>30){s-=2;bad.push("strong gusts");}
      if(w.code>=95){s-=6;bad.push("thunderstorms");}else if(w.rain>=60){s-=2;bad.push("rain likely");}}
    if(wavy&&m&&m.wave!=null){if(m.wave>5){s-=4;bad.push("big surf");}else if(m.wave>3.5){s-=2;bad.push("rough surf");}else if(m.wave<=2)s+=1;}
    if(cold)s-=1;
    hours.push({t,s,why,bad,wind:w&&w.wind,gust:w&&w.gust,dir:w&&w.dir,rain:w&&w.rain,code:w&&w.code,wave:m&&m.wave});}
  if(!hours.length)return null;
  let best=null;for(let i=0;i<hours.length;i++){const seg=hours.slice(i,i+2);const avg=seg.reduce((a,x)=>a+x.s,0)/seg.length;if(!best||avg>best.avg)best={i,avg,seg};}
  const seg=best.seg,avg=(k)=>{const v=seg.map(x=>x[k]).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
  const wind=avg("wind"),wave=avg("wave"),storm=seg.some(x=>x.code>=95);
  const warns=day<=1&&typeof Warn!=="undefined"?Warn.at(sp.lat,sp.lng).filter(x=>/Rip Current|Hurricane|Tropical|Coastal Flood|Gale|Storm|Tornado|Flood Warning/.test(x.event)):[];
  let verdict=best.avg>=6&&(wind==null||wind<=15)&&(!wavy||wave==null||wave<=3.5)?"Go":best.avg>=3.5?"Maybe":"Skip";
  if(storm||(wind!=null&&wind>20)||(wavy&&wave!=null&&wave>5)||warns.some(x=>!/Rip Current/.test(x.event)||WAVY.has(sp.type)))verdict="Skip";
  const facts=[];if(wind!=null){const w0=seg[0];facts.push(`Wind ${Math.round(wind)} mph ${Data.compass(w0.dir)}${w0.gust>wind+7?`, gusts ${Math.round(w0.gust)}`:""}`);}
  if(wavy&&wave!=null)facts.push(`Surf ${fmt.n(wave,1)} ft`);
  if(seg[0].rain!=null&&seg[0].rain>=30)facts.push(`${seg[0].rain}% rain`);
  if(cold)facts.push(`Water ${Math.round(cond.marine.sst)}°F (cold)`);
  return {verdict,score:best.avg,start:seg[0].t,end:seg.at(-1).t+H,why:[...new Set(seg.flatMap(x=>x.why))],bad:[...new Set(seg.flatMap(x=>x.bad))],facts,warns,hours};}
function goSpots(){const sp=(S.spots||[]).map(s=>({id:s.id,name:s.name,lat:s.lat,lng:s.lng,type:s.type,href:"#spot-"+s.id}));if(sp.length)return Promise.resolve(sp);
  let here=null;try{here=JSON.parse(localStorage.getItem("tb-here"))}catch(e){}
  if(!here)return Promise.resolve([]);
  return loadPlaces().then(pl=>pl.filter(p=>p.k==="pier"||p.k==="jetty"||p.k==="fishing").map(p=>({p,d:Data.miles(here.lat,here.lng,p.lat,p.lng)})).sort((a,b)=>a.d-b.d).slice(0,4)
    .map(({p})=>({id:"place-"+p.id,name:p.n,lat:p.lat,lng:p.lng,type:PLACE_KINDS[p.k].type,href:"#place-"+p.id,near:true}))).catch(()=>[]);}
function renderGo(){
  const el=$("#p-go");const days=[0,1,2].map(i=>{const d=new Date();d.setDate(d.getDate()+i);return i===0?"Today":i===1?"Tomorrow":d.toLocaleDateString(undefined,{weekday:"long"});});
  el.innerHTML=`<div class="hello"><div class="kicker">${new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</div><h2>Should I go?</h2></div>
    <div class="seg" id="goDay">${days.map((d,i)=>`<button type="button" data-d="${i}" aria-pressed="${GO.day===i}">${d}</button>`).join("")}</div>
    <div id="goBest"></div><div id="goList" class="golist"><div class="card"><p class="muted" style="margin:0">Checking your spots…</p></div></div>
    <div class="card" id="goBite"><div class="kicker">What's biting now</div><p class="muted small" style="margin:4px 0 0">Loading…</p></div>
    <p class="small muted" style="margin:0 4px">Go means comfortable conditions and a good bite window. It's a guide from forecasts, not a promise. Always check the water and sky yourself.</p>`;
  $("#goDay").onclick=e=>{const b=e.target.closest("[data-d]");if(!b)return;GO.day=+b.dataset.d;renderGo();};
  Warn.load().catch(()=>{});
  goSpots().then(spots=>{const list=$("#goList");if(!list)return;
    if(!spots.length){list.innerHTML=`<div class="card"><h3>No spots yet</h3><p class="muted" style="margin:0 0 10px">Save your beaches, jetties and piers from the map, and TexBite rates each one here every day.</p><a class="btn" href="#map">Open the map</a></div>`;return;}
    const res={};const draw=()=>{if(!$("#goList"))return;const rows=spots.map(s=>({s,r:res[s.id]})).sort((a,b)=>(b.r?b.r.score:-99)-(a.r?a.r.score:-99));
      const top=rows.find(x=>x.r&&x.r.verdict!=="Skip");
      $("#goBest").innerHTML=top?`<div class="card gobest v-${top.r.verdict.toLowerCase()}"><div class="kicker">Best bet ${days[GO.day].toLowerCase()==="today"?"today":"on "+days[GO.day]}</div><div class="big">${esc(top.s.name)}</div><div>${fmt.time(top.r.start)} to ${fmt.time(top.r.end)}${top.r.why.length?` · ${esc(top.r.why.slice(0,2).join(", "))}`:""}</div></div>`:rows.every(x=>x.r)?`<div class="card gobest v-skip"><div class="kicker">${esc(days[GO.day])}</div><div class="big">Rough day at your spots</div><div class="small">Check another day above.</div></div>`:"";
      $("#goList").innerHTML=(spots[0].near?`<div class="kicker" style="margin:0 4px">Closest piers and jetties to you</div>`:"")+rows.map(({s,r})=>`<a class="card gorow" href="${s.href}">
        <div class="row" style="align-items:center;flex-wrap:nowrap;gap:12px"><span class="verdict ${r?"v-"+r.verdict.toLowerCase():""}">${r?r.verdict:"…"}</span>
          <div class="grow"><b>${esc(s.name)}</b><div class="small muted">${esc(typeName(s.type))}${r?` · best ${fmt.time(r.start)} to ${fmt.time(r.end)}`:""}</div></div></div>
        ${r?`<div class="gochips">${r.facts.map(f=>`<span class="chip">${esc(f)}</span>`).join("")}${r.why.slice(0,3).map(f=>`<span class="chip good">${esc(f)}</span>`).join("")}${r.bad.map(f=>`<span class="chip bad">${esc(f)}</span>`).join("")}${r.warns.map(w=>`<span class="chip bad">${esc(w.event)}</span>`).join("")}</div>
          <div class="gohours">${r.hours.map(h=>`<i class="${h.s>=6?"g":h.s>=3.5?"m":"s"}${h.t>=r.start&&h.t<r.end?" best":""}" title="${fmt.time(h.t)}"></i>`).join("")}</div>
          <div class="gohourlab small muted"><span>${fmt.time(r.hours[0].t)}</span><span>${fmt.time(r.hours.at(-1).t)}</span></div>`:`<p class="small muted" style="margin:8px 0 0">Loading forecast…</p>`}</a>`).join("");};
    draw();
    spots.forEach(s=>Data.load({id:s.id,lat:s.lat,lng:s.lng},(cond)=>{if(!cond)return;const r=goScore(cond,s,GO.day);if(r){res[s.id]=r;draw();}}));});
  goBite().then(h=>{const b=$("#goBite");if(b)b.innerHTML=h;});
}
async function goBite(){const [R,F]=await Promise.all([Refs.regs(),Refs.fish()]);const m=new Date().getMonth()+1;
  const since=Date.now()-14*86400e3,ks=(S.catches||[]).filter(k=>k.at>=since),by={};
  ks.forEach(k=>{const b=by[k.species]||(by[k.species]={n:0,baits:{}});b.n+=k.n||1;if(k.bait)b.baits[k.bait]=(b.baits[k.bait]||0)+(k.n||1);});
  const crew=Object.entries(by).sort((a,b)=>b[1].n-a[1].n).slice(0,5);
  const salt=(S.spots||[]).length?(S.spots||[]).some(s=>WAVY.has(s.type)||s.water==="salt"):true;
  const lists=[[salt,salt?"On the coast":"In lakes and rivers"],[!salt,!salt?"On the coast":"In lakes and rivers"]];
  const row=(name,sub)=>`<li><button type="button" class="placerow" data-sp="${esc(name)}">${fishPic(F,R,name,"fishthumb")}<span class="grow"><b>${esc(shortSpecies(name))}</b><br><span class="muted small">${sub}</span></span></button></li>`;
  const lim=n=>{const r=regFor(R,n);return r?esc(limitLine(r)):"";};
  return `<div class="kicker">What's biting now</div>
    ${crew.length?`<div class="subhead">Your crew, last 2 weeks</div><ul class="list">${crew.map(([n,b])=>{const bt=Object.entries(b.baits).sort((x,y)=>y[1]-x[1])[0];return row(n,`${b.n} caught${bt?" · best bait: "+esc(bt[0]):""}`);}).join("")}</ul>`:""}
    ${lists.map(([sw,label],i)=>{const g=guideFor(sw,m).slice(0,i===0?5:3);return g.length?`<div class="subhead">${label}, ${new Date().toLocaleDateString(undefined,{month:"long"})}</div><ul class="list">${g.map(x=>row(x.n,`${x.score===2?"Peak season":"In season"} · ${esc(x.g.baits.slice(0,2).join(", "))}${lim(x.n)?"<br>"+lim(x.n):""}`)).join("")}</ul>`:"";}).join("")}
    <div class="src">Season from Texas fishing know-how; tap a fish for photos, limits, months and how to catch it.</div>`;}
