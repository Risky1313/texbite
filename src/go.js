// ---------- "Should I go?": Go / Maybe / Skip for each saved spot, for each day of the coming week ----------
// Weighs what makes a shore trip worth it: wind and gusts, surf height (beach, jetty, pier, wade),
// rain and storms, active NWS warnings, moving tide, solunar periods and sunrise/sunset, and cold water.
// Then "What's biting now": your crew's recent catches and what's in season this month.
const GO={day:0,days:7,mode:null,pick:null};
const WAVY=new Set(["surf","jetty","pier","wade"]);
function goTideMove(hilo,t){if(!hilo||hilo.length<2)return null;const j=hilo.findIndex(x=>x.t>=t);if(j<1)return null;const a=hilo[j-1],b=hilo[j];
  const ph=(t-a.t)/(b.t-a.t);return {move:Math.sin(Math.PI*ph)*Math.abs(b.v-a.v),rising:b.v>a.v};}
// Plain words for what the tide is doing: slack near high/low, strong in the middle of a big swing
function goTideState(tm,maxMove){if(!tm)return null;const r=tm.move/maxMove;
  if(r<0.25)return {k:"slack",txt:"Slack tide",r};const strong=r>=0.66;
  return {k:(strong?"strong-":"")+(tm.rising?"in":"out"),txt:(strong?"Strong ":"")+(strong?(tm.rising?"incoming":"outgoing"):(tm.rising?"Incoming":"Outgoing"))+" tide",r};}
function goScore(cond,sp,day,ov){
  const H=3600e3,d0=new Date();d0.setHours(0,0,0,0);d0.setDate(d0.getDate()+day);
  const sol=Solunar.forDay(d0,sp.lat,sp.lng),salt=!!cond.coastal,wavy=salt&&WAVY.has(sp.type||"other");
  const fh=(cond.forecast&&cond.forecast.hourly)||[],mh=(cond.marine&&cond.marine.hourly)||[],hilo=cond.tide&&cond.tide.hilo;
  const near=(arr,t)=>{let b=null;for(const x of arr){if(Math.abs(x.t-t)<=H/2+1&&(!b||Math.abs(x.t-t)<Math.abs(b.t-t)))b=x;}return b;};
  const maxMove=Math.max(0.01,...(hilo||[]).slice(1).map((x,i)=>Math.abs(x.v-hilo[i].v)));
  const cold=salt&&cond.marine&&cond.marine.sst!=null&&day===0&&cond.marine.sst<58;
  const hours=[];
  for(let h=5;h<=20;h++){const t=d0.getTime()+h*H;if(day===0&&t<Date.now()-H)continue;
    const w=near(fh,t),tm=salt?goTideMove(hilo,t):null;let m=near(mh,t),s=3;const why=[],bad=[];
    const per=sol.periods.find(p=>+p.start<=t+H/2&&+p.end>=t-H/2);if(per){s+=per.kind==="major"?3:2;why.push(per.kind==="major"?"major solunar":"minor solunar");}
    if([sol.sunrise,sol.sunset].some(x=>x&&Math.abs(+x-t)<=H)){s+=2;why.push(Math.abs(+sol.sunrise-t)<=H?"sunrise":"sunset");}
    const tide=goTideState(tm,maxMove);
    if(tide){if(tide.r>=0.66){s+=2;why.push(tide.txt.toLowerCase());}else if(tide.r>0.33){s+=1;why.push(tide.txt.toLowerCase());}}
    if(w){if(w.wind>20){s-=4;bad.push("too windy");}else if(w.wind>15){s-=2;bad.push("windy");}else if(w.wind<=12)s+=1;
      if(w.gust>30){s-=2;bad.push("strong gusts");}
      if(w.code>=95){s-=6;bad.push("thunderstorms");}else if(w.rain>=60){s-=2;bad.push("rain likely");}}
    // the NWS surf forecast for the beach wins over the offshore wave model when we have it
    if(ov&&ov.wave!=null)m=Object.assign({},m,{wave:ov.wave});
    if(wavy&&m&&m.wave!=null){if(m.wave>5){s-=4;bad.push("big surf");}else if(m.wave>3.5){s-=2;bad.push("rough surf");}else if(m.wave<=2)s+=1;}
    if(cold)s-=1;
    hours.push({t,s,why,bad,tide,wind:w&&w.wind,gust:w&&w.gust,dir:w&&w.dir,rain:w&&w.rain,code:w&&w.code,wave:m&&m.wave});}
  if(!hours.length)return null;
  // past the end of the weather forecast: say so instead of guessing from tide and moon alone
  if(fh.length&&hours[0].t>fh.at(-1).t)return {nofc:true,score:-99,hours:[],why:[],bad:[],facts:[],warns:[]};
  let best=null;for(let i=0;i<hours.length;i++){const seg=hours.slice(i,i+2);const avg=seg.reduce((a,x)=>a+x.s,0)/seg.length;if(!best||avg>best.avg)best={i,avg,seg};}
  const seg=best.seg,avg=(k)=>{const v=seg.map(x=>x[k]).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
  const wind=avg("wind"),wave=avg("wave"),storm=seg.some(x=>x.code>=95);
  const warns=day<=1&&typeof Warn!=="undefined"?Warn.at(sp.lat,sp.lng).filter(x=>/Rip Current|Hurricane|Tropical|Coastal Flood|Gale|Storm|Tornado|Flood Warning/.test(x.event)):[];
  let verdict=best.avg>=6&&(wind==null||wind<=15)&&(!wavy||wave==null||wave<=3.5)?"Go":best.avg>=3.5?"Maybe":"Skip";
  if(storm||(wind!=null&&wind>20)||(wavy&&wave!=null&&wave>5)||warns.some(x=>!/Rip Current/.test(x.event)||WAVY.has(sp.type)))verdict="Skip";
  const facts=[];if(wind!=null){const w0=seg[0];facts.push(`Wind ${Math.round(wind)} mph ${Data.compass(w0.dir)}${w0.gust>wind+7?`, gusts ${Math.round(w0.gust)}`:""}`);}
  if(wavy&&wave!=null)facts.push(`Surf ${fmt.n(wave,1)} ft`);
  if(seg[0].rain!=null&&seg[0].rain>=30)facts.push(`${seg[0].rain}% rain`);
  const tmid=seg[0].tide,turn=tmid&&(hilo||[]).find(x=>x.t>seg[0].t&&(x.type==="H"||x.type==="L"));
  const tideFact=tmid?tmid.txt+(turn?` · ${turn.type==="H"?"high":"low"} ${fmt.time(turn.t)}`:""):null;
  if(cold)facts.push(`Water ${Math.round(cond.marine.sst)}°F (cold)`);
  return {verdict,score:best.avg,start:seg[0].t,end:seg.at(-1).t+H,tide:tideFact,tideK:tmid&&tmid.k,why:[...new Set(seg.flatMap(x=>x.why))],bad:[...new Set(seg.flatMap(x=>x.bad))],facts,warns,hours};}
function goSpots(){const sp=(S.spots||[]).map(s=>({id:s.id,name:s.name,lat:s.lat,lng:s.lng,type:s.type,href:"#spot-"+s.id}));if(sp.length)return Promise.resolve(sp);
  let here=null;try{here=JSON.parse(localStorage.getItem("tb-here"))}catch(e){}
  if(!here)return Promise.resolve([]);
  return loadPlaces().then(pl=>pl.filter(p=>p.k==="pier"||p.k==="jetty"||p.k==="fishing").map(p=>({p,d:Data.miles(here.lat,here.lng,p.lat,p.lng)})).sort((a,b)=>a.d-b.d).slice(0,4)
    .map(({p})=>({id:"place-"+p.id,name:p.n,lat:p.lat,lng:p.lng,type:PLACE_KINDS[p.k].type,href:"#place-"+p.id,near:true}))).catch(()=>[]);}
function goDayName(i,long){const d=new Date();d.setDate(d.getDate()+i);
  return i===0?"Today":i===1?"Tomorrow":d.toLocaleDateString(undefined,{weekday:long?"long":"short"});}
const GO_RANK={Go:3,Maybe:2,Skip:1};
// In kayak or boat mode the rating is "safe to launch?" (Go / Use caution / Stay in shown as Go / Maybe / Skip)
const goBoat=()=>GO.mode&&GO.mode!=="shore";
const vOf=r=>!r?null:goBoat()?(r.launch?{go:"Go",caution:"Maybe",stay:"Skip"}[r.launch.v]:null):r.verdict;
const sOf=r=>!r?-99:goBoat()?(r.launch?({go:20,caution:10,stay:0}[r.launch.v]+(r.score||0)):-50):r.score;
function renderGo(){
  const el=$("#p-go");const N=GO.days;GO.day=Math.min(GO.day,N-1);
  GO.mode=!craft()||GO.pick==="shore"?"shore":craft();
  const cell=i=>{const d=new Date();d.setDate(d.getDate()+i);
    return `<button type="button" data-d="${i}" aria-pressed="${GO.day===i}"><span>${i===0?"Today":d.toLocaleDateString(undefined,{weekday:"short"})}</span><b>${d.getDate()}</b><i class="vdot"></i></button>`;};
  el.innerHTML=`<div class="hello row" style="align-items:flex-end;flex-wrap:nowrap"><div class="grow"><div class="kicker">${new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</div><h2>Should I go?</h2></div>
      <button type="button" class="infobtn" id="goHelp" aria-label="What do these mean?"><span aria-hidden="true">?</span>What it means</button></div>
    ${craft()?`<div class="seg gomode" id="goMode" role="group" aria-label="Rate for">${[["shore","From shore"],[craft(),"By "+craft()]].map(([k,n])=>`<button type="button" data-m="${k}" aria-pressed="${GO.mode===k}">${n}</button>`).join("")}</div>`:""}
    <div class="goweek" id="goDay" role="group" aria-label="Pick a day">${Array.from({length:N},(_,i)=>cell(i)).join("")}</div>
    <div id="goBest"></div><div id="goList" class="golist"><div class="card"><p class="muted" style="margin:0">Checking your spots…</p></div></div>
    <div class="card" id="goBite"><div class="kicker">What's biting now</div><p class="muted small" style="margin:4px 0 0">Loading…</p></div>
    <p class="small muted" style="margin:0 4px">Go means comfortable conditions and a good bite window. It's a guide from forecasts, not a promise. Always check the water and sky yourself.</p>`;
  $("#goHelp").onclick=goHelp;
  Warn.load().catch(()=>{});
  let spots=[];const res={},ok={},lk={};
  const pick=i=>{GO.day=i;document.querySelectorAll("#goDay [data-d]").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.d===i));draw(true);};
  $("#goDay").onclick=e=>{const b=e.target.closest("[data-d]");if(b)pick(+b.dataset.d);};
  const gm=$("#goMode");if(gm)gm.onclick=e=>{const b=e.target.closest("[data-m]");if(!b)return;GO.mode=GO.pick=b.dataset.m;gm.querySelectorAll("[data-m]").forEach(x=>x.setAttribute("aria-pressed",x===b));draw(true);};
  // each day's dot shows the best rating among your spots that day
  const dots=()=>document.querySelectorAll("#goDay [data-d]").forEach(b=>{const d=+b.dataset.d;let top=null;
    spots.forEach(s=>{const r=res[s.id]&&res[s.id][d],v=vOf(r);if(v&&(!top||GO_RANK[v]>GO_RANK[top]))top=v;});
    const i=b.querySelector(".vdot");i.className="vdot"+(top?" v-"+top.toLowerCase():"");b.title=top?top:"";});
  const draw=(fresh)=>{if(!$("#goList"))return;dots();const D=GO.day,dn=goDayName(D,true);
    const rows=spots.map(s=>({s,r:res[s.id]&&res[s.id][D]})).sort((a,b)=>sOf(b.r)-sOf(a.r));
    const top=rows.find(x=>vOf(x.r)&&vOf(x.r)!=="Skip"),done=spots.every(s=>ok[s.id]&&(!goBoat()||lk[s.id]));
    const far=D>=3?`<div class="small muted" style="margin-top:4px">Forecasts this far out can still change. Check again closer to the day.</div>`:"";
    $("#goBest").innerHTML=top?`<div class="card gobest v-${vOf(top.r).toLowerCase()}"><div class="kicker">${goBoat()?(CRAFT_NAME[GO.mode]+": best launch"):"Best bet"} ${D===0?"today":D===1?"tomorrow":"on "+dn}</div><div class="big">${esc(top.s.name)}</div><div>${fmt.time(top.r.start)} to ${fmt.time(top.r.end)}${top.r.why.length?` · ${esc(top.r.why.slice(0,2).join(", "))}`:""}</div>${far}</div>`
      :done&&rows.some(x=>vOf(x.r))?`<div class="card gobest v-skip"><div class="kicker">${esc(dn)}</div><div class="big">${goBoat()?"Stay in "+(D===0?"today":D===1?"tomorrow":"on "+dn):"Rough day at your spots"}</div><div>${esc([...new Set(rows.flatMap(x=>goBoat()?(x.r.launch?x.r.launch.warn:[]):(x.r.bad||[])))].slice(0,3).join(", ")||"Conditions don't line up")}. Look at another day.</div>${far}</div>`:"";
    $("#goList").innerHTML=(spots[0].near?`<div class="kicker" style="margin:0 4px">Closest piers and jetties to you</div>`:"")+rows.map(({s,r})=>{
      const v=vOf(r),L=goBoat()&&r&&r.launch,L0=goBoat()&&lk[s.id]&&r&&!r.launch;
      return `<a class="card gorow" href="${s.href}">
        <div class="row" style="align-items:center;flex-wrap:nowrap;gap:12px"><span class="verdict ${v?"v-"+v.toLowerCase():""}">${v||(r&&(r.nofc||L0)?"–":"…")}</span>
          <div class="grow"><b>${esc(s.name)}</b><div class="small muted">${esc(typeName(s.type))}${v&&L&&L.v==="stay"?" · not safe to launch":v?` · best ${fmt.time(r.start)} to ${fmt.time(r.end)}`:r&&(r.nofc||L0)?" · forecast isn't out yet for this day":""}</div></div></div>
        ${v&&L?`<div class="gochips">${L.warn.map(f=>`<span class="chip bad">${esc(f)}</span>`).join("")}${L.why.map(f=>`<span class="chip good">${esc(f)}</span>`).join("")}${r.tide?`<span class="chip tide t-${r.tideK}"><span aria-hidden="true">${goArrow(r.tideK)}</span> ${esc(r.tide)}</span>`:""}${r.why.filter(f=>!/tide/.test(f)).slice(0,2).map(f=>`<span class="chip good">${esc(f)}</span>`).join("")}</div>`:""}
        ${v&&!L?`<div class="gochips">${r.tide?`<span class="chip tide t-${r.tideK}"><span aria-hidden="true">${goArrow(r.tideK)}</span> ${esc(r.tide)}</span>`:""}${r.water&&r.water.waves?`<span class="chip water w-${r.water.waves.k}">${esc(r.water.waves.label)}${r.water.wavy&&r.water.waves.ft?" · "+esc(r.water.waves.ft):""}</span>`:""}${r.water&&r.water.clarity?`<span class="chip water w-${r.water.clarity.k}">${esc(r.water.clarity.label)} water${r.water.clarity.n?` · <b>${r.water.clarity.n}/10</b>`:""}</span>`:""}${r.facts.filter(f=>!(r.water&&r.water.waves&&r.water.wavy&&/^Surf /.test(f))).map(f=>`<span class="chip">${esc(f)}</span>`).join("")}${r.water&&r.water.rip&&!/^low/i.test(r.water.rip)?`<span class="chip bad">${esc(r.water.rip)} rip risk</span>`:""}${r.why.filter(f=>!/tide/.test(f)).slice(0,3).map(f=>`<span class="chip good">${esc(f)}</span>`).join("")}${r.bad.map(f=>`<span class="chip bad">${esc(f)}</span>`).join("")}${r.warns.map(w=>`<span class="chip bad">${esc(w.event)}</span>`).join("")}</div>
`:""}
        ${v?`<div class="gohours">${r.hours.map(h=>`<i class="${h.s>=6?"g":h.s>=3.5?"m":"s"}${h.t>=r.start&&h.t<r.end?" best":""}" title="${fmt.time(h.t)}"></i>`).join("")}</div>
          ${r.hours.some(h=>h.tide)?`<div class="gotide" aria-label="Tide by hour">${r.hours.map(h=>`<i class="t-${h.tide?h.tide.k:"none"}">${h.tide?goArrow(h.tide.k):""}</i>`).join("")}</div>`:""}
          <div class="gohourlab small muted"><span>${fmt.time(r.hours[0].t)}</span><span>${fmt.time(r.hours[Math.floor(r.hours.length/2)].t)}</span><span>${fmt.time(r.hours.at(-1).t)}</span></div>`
         :r?"":`<p class="small muted" style="margin:8px 0 0">Loading forecast…</p>`}</a>`;}).join("");
    if(fresh){const l=$("#goList");l.classList.remove("page-in");void l.offsetWidth;l.classList.add("page-in");}};
  goSpots().then(sp=>{spots=sp;const list=$("#goList");if(!list)return;
    if(!spots.length){list.innerHTML=`<div class="card"><h3>No spots yet</h3><p class="muted" style="margin:0 0 10px">Save your beaches, jetties and piers from the map, and TexBite rates each one here every day.</p><a class="btn" href="#map">Open the map</a></div>`;return;}
    draw();
    spots.forEach(s=>Data.load({id:s.id,lat:s.lat,lng:s.lng},(cond)=>{ok[s.id]=1;if(!cond){lk[s.id]=1;draw();return;}
      res[s.id]=Array.from({length:N},(_,d)=>goScore(cond,s,d));draw();
      // then the water in words for each day (and the NWS surf height, which re-scores beach spots)
      Promise.all(Array.from({length:N},(_,d)=>WaterNow.at(s,cond,d).catch(()=>null))).then(ws=>{
        res[s.id]=ws.map((w,d)=>{const ft=w&&w.wavy&&w.waves&&w.waves.ftR,old=res[s.id][d];const r=ft?goScore(cond,s,d,{wave:(ft[0]+ft[1])/2}):old;if(r){r.water=w;if(old&&old.launch)r.launch=old.launch;}return r;});draw();});
      // kayak or boat: is it safe to launch each day?
      if(craft())Promise.all(Array.from({length:N},(_,d)=>Launch.at(s,cond,d,craft()).catch(()=>null))).then(ls=>{ls.forEach((L,d)=>{const r=res[s.id][d];if(r&&L)r.launch=L;});lk[s.id]=1;draw();});}));});
  goBite().then(h=>{const b=$("#goBite");if(b)b.innerHTML=h;});
}
function goArrow(k){return /^strong-in/.test(k)?"⇈":/^strong-out/.test(k)?"⇊":k==="in"?"↑":k==="out"?"↓":k==="slack"?"•":"";}
// "What do these mean?": the words on this page in plain English
function goHelp(){
  const sh=document.createElement("div");sh.className="sheet";
  const item=(t,d)=>`<div class="gloss"><b>${t}</b><p>${d}</p></div>`;
  sh.innerHTML=`<div class="card goinfo" role="dialog" aria-label="What these mean"><h3>What these mean</h3>
    <div class="kicker">The rating</div>
    ${item(`<span class="verdict v-go">Go</span> <span class="verdict v-maybe">Maybe</span> <span class="verdict v-skip">Skip</span>`,"TexBite rates every hour from 5 AM to 8 PM and finds the best 2 hours. <b>Go</b> means good bite timing and comfortable weather (wind 15 mph or less, surf 3.5 ft or less). <b>Maybe</b> means fishable but not ideal. <b>Skip</b> means storms, wind over 20 mph, surf over 5 ft, or a warning like a rip current or gale.")}
    ${item(`<span class="gohours demo"><i class="g"></i><i class="g best"></i><i class="g best"></i><i class="m"></i><i class="s"></i></span>`,"Each little bar is one hour: green is good, yellow is fair, red is poor. The outlined bars are the best window.")}
    <div class="kicker">Moon and sun</div>
    ${item("Major solunar period","About 2 hours centered on when the moon is straight overhead or straight underfoot (on the far side of the earth). Solunar theory says fish feed most then. Anglers have used it for nearly 100 years, but the science is mixed, so TexBite gives it a boost, not the final say.")}
    ${item("Minor solunar period","About 1 hour centered on moonrise and moonset. A smaller boost.")}
    ${item("Sunrise and sunset","The hour around each. Low light makes fish bolder, and bait moves shallow.")}
    <div class="kicker">Tide</div>
    ${item(`<span class="tidek">⇈ ↑</span> Incoming tide`,"The water is rising. It pushes clean Gulf water and bait through the passes and into the surf, marsh and flats.")}
    ${item(`<span class="tidek">⇊ ↓</span> Outgoing tide`,"The water is falling. It drains bait out of the marshes and bays, so fish wait at drains, passes and jetty tips.")}
    ${item(`<span class="tidek">⇈ ⇊</span> Strong`,"The middle of a big tide swing, when the current runs hardest. This is usually the best bite.")}
    ${item(`<span class="tidek">•</span> Slack tide`,"Around high or low tide, when the water barely moves. The bite often slows until it turns.")}
    <p class="small muted" style="margin:2px 0 0">Texas tides are small, often 1 to 2 feet, and a strong wind can push the water more than the tide does. Tide times come from the nearest NOAA station.</p>
    <div class="kicker">Weather</div>
    ${item("Wind","12 mph or less is easy fishing. Over 15 mph makes casting and feeling bites hard. Over 20 mph is a Skip, and gusts over 30 mph count against it too.")}
    <div class="kicker">The water</div>
    ${item("Surf words","For beach, jetty, pier and wade spots, from the National Weather Service surf forecast for that beach. <b>Flat</b>: under 1 ft. <b>Easy surf</b>: up to 2 ft, easy wading. <b>Fishable surf</b>: up to 3 ft, wade with care. <b>Rough</b> or <b>Sloppy surf</b>: up to 4 ft, fish from the beach, a pier or jetty. <b>Big surf</b>: up to 6 ft, too rough to wade. <b>Too rough to fish</b>: over 6 ft. \"Choppy\" or \"sloppy\" means short, wind-blown waves close together.")}
    ${item("Bay and lake chop","From the wind. <b>Glassy</b> under 5 mph, <b>Light ripple</b> 5 to 10, <b>Light chop</b> 10 to 15, <b>Choppy</b> 15 to 20, <b>Rough, whitecaps</b> over 20.")}
    ${item("Water clarity","From NOAA satellites, which measure how fast light fades in the water, twice a day. <b>Clear, blue-green</b> and <b>Green</b> are clean water. <b>Sandy green</b> is a little stained. <b>Murky</b> and <b>Muddy</b> mean fish hunt by smell, so use cut bait or scented lures. The number beside it rates the water from <b>1</b> (muddiest) to <b>10</b> (clearest): clear 9–10, green 7–8, sandy green 5–6, murky 3–4, muddy 1–2. Clouds hide the water from the satellite, so when there's no reading in the last few days TexBite says \"Likely\" and estimates from recent waves or wind. Lakes show TPWD's usual clarity for that lake.")}
    ${item("Rain and storms","Thunderstorms always mean Skip: lightning and fishing rods don't mix. Rain likely (60% or more) counts against it.")}
    ${item("Cold water","Gulf water under 58°F makes fish slow and sluggish. TexBite uses today's measured water temperature.")}
    <div class="kicker">Kayak and boat</div>
    ${item("Where it comes from","Pick Kayak or Boat on the Me tab. TexBite reads the National Weather Service marine forecast for the nearest bay, or for the Gulf out 20 miles at beach, jetty and pier spots, plus any marine alerts. Lakes and rivers use the wind forecast. Wind is in knots, like on the water (10 knots is about 12 mph).")}
    ${item(`<span class="verdict v-go">Go</span> Good to launch`,"Kayak: wind under 10 knots, smooth water or a light chop, Gulf seas under 2 ft. Boat: wind under 15 knots, bays no worse than slightly choppy, seas under 4 ft.")}
    ${item(`<span class="verdict v-maybe">Careful</span> Use caution`,"Kayak: wind 10 to 14 knots, gusts 18 or more, slightly choppy bays, seas 2 ft, dense fog or a chance of storms. Boat: wind 15 to 24 knots, gusts 25 or more, choppy bays, seas 4 to 5 ft, dense fog, or a small craft advisory in the bays.")}
    ${item(`<span class="verdict v-skip">Stay in</span>`,"Kayak: wind 15 knots or more, gusts 20 or more, choppy bays, seas 3 ft or more, thunderstorms, or any small craft advisory. Boat: wind 25 knots or more, gusts 35 or more, rough bays, seas 6 ft or more, thunderstorms, a gale or special marine warning, or a small craft advisory in the Gulf.")}
    ${item("Bay chop words","The NWS describes bays from calm to worst as smooth, light chop, slightly choppy (or a moderate chop), choppy, rough and very rough.")}
  </div>`;
  sh.addEventListener("click",e=>{if(e.target===sh)sh.remove();});document.body.appendChild(sh);}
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
