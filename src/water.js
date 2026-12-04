// ---------- How the water is: waves in fishing words, and how clear it is ----------
// Waves on the Gulf beaches: the National Weather Service Surf Zone Forecast (surf height in feet and rip
// current risk for each stretch of beach), with the Open-Meteo wave model for wave spacing and as a backup.
// Bays, lakes and rivers: chop from the wind. Clarity: NOAA satellite readings (data/clarity.json, refreshed
// twice a day by a GitHub Action); where clouds hide the water, an estimate from recent waves or wind that
// says it's an estimate; lakes: the TPWD lake guide's usual clarity.
const SURF_OFFICES=["BRO","CRP","HGX","LCH"];
const Surf={cache:{},zones:null,
  async zonesMap(){if(!this.zones)this.zones=getJ("data/zones.json",20000).then(j=>{const m={};(j.features||[]).forEach(f=>m[f.properties.id]=f.geometry);return m;}).catch(()=>({}));return this.zones;},
  async office(o){const c=this.cache[o];if(c&&Date.now()-c.at<30*60e3)return c.p;
    const p=(async()=>{const l=await getJ("https://api.weather.gov/products/types/SRF/locations/"+o,10000);const id=l["@graph"]&&l["@graph"][0]&&l["@graph"][0].id;
      if(!id)return null;const pr=await getJ("https://api.weather.gov/products/"+id,10000);return parseSurf(pr.productText||"",Date.parse(pr.issuanceTime),o);})().catch(()=>null);
    this.cache[o]={at:Date.now(),p};return p;},
  // the beach forecast zone this point is in, or the nearest one within about 6 miles
  async at(lat,lng){const [Z,...fs]=await Promise.all([this.zonesMap(),...SURF_OFFICES.map(o=>this.office(o))]);let best=null;
    for(const f of fs){if(!f)continue;for(const [z,seg] of Object.entries(f.zones)){const g=Z[z];if(!g)continue;
      let d=inGeom(g,lng,lat)?0:Infinity;if(d){const kx=Math.cos(lat*Math.PI/180);const walk=c=>{if(typeof c[0]==="number"){const e=Math.hypot((c[0]-lng)*kx,c[1]-lat);if(e<d)d=e;}else c.forEach(walk);};walk(g.coordinates);}
      if(d<0.09&&(!best||d<best.d))best={d,zone:z,seg,issued:f.issued,office:f.office};}}
    return best;}};
// The Surf Zone Forecast is plain text: one block per group of beach zones, then .TODAY... .TONIGHT... .SATURDAY...
function parseSurf(txt,issued,office){const out={issued,office,zones:{}};
  for(const block of txt.split(/\n\$\$/)){const hm=block.match(/^((?:[A-Z]{2}Z\d{3}[->\n]?|\d{3}[->\n]?)+)\d{6}-/m);if(!hm)continue;
    const ids=[];let st="";hm[1].replace(/\n/g,"").split("-").filter(Boolean).forEach(tok=>{tok.split(">").forEach((x,i,arr)=>{const m=x.match(/^([A-Z]{2}Z)?(\d{3})$/);if(!m)return;if(m[1])st=m[1];
      if(i>0){const a=+arr[i-1].slice(-3),b=+m[2];for(let n=a+1;n<=b;n++)ids.push(st+String(n).padStart(3,"0"));}else ids.push(st+m[2]);});});
    const after=block.slice(block.indexOf(hm[0])+hm[0].length).split("\n").map(l=>l.trim()).filter(Boolean),names=(after[0]||"").split("-").map(x=>x.trim()).filter(Boolean);
    const periods=[];const re=/^\.([A-Z][A-Z ]*?)\.\.\.([\s\S]*?)(?=^\.[A-Z][A-Z ]*?\.\.\.|^&&|$(?![\s\S]))/gm;let m;
    while((m=re.exec(block))){const n=m[1].trim();if(n==="EXTENDED")continue;const b=m[2].replace(/\s+/g," ");
      const field=k=>{const x=b.match(new RegExp(k+"\\*{0,2}\\.{2,}\\s*([^.]+(?:\\.\\d[^.]*)?)\\.","i"));return x?x[1].trim():null;};
      const surf=field("Surf Height")||((b.match(/Surf height ([^.]+?)\./i)||[])[1]||null);
      periods.push({name:n,surf,ft:surfFt(surf),rip:field("Rip Current Risk"),water:field("Water Temperature"),winds:field("Winds")||((b.match(/((?:North|South|East|West|Northeast|Northwest|Southeast|Southwest|Variable)[a-z ]*winds?[^.]*)\./i)||[])[1]||null)});}
    ids.forEach((z,i)=>out.zones[z]={name:names[i]||names[0]||"",periods});}
  return out;}
function surfFt(s){if(!s)return null;const n=(s.match(/\d+(\.\d+)?/g)||[]).map(Number);if(!n.length)return /flat|calm/i.test(s)?[0,0]:null;
  return /less than|under|or less/i.test(s)?[0,n[0]]:[Math.min(...n),Math.max(...n)];}
// Which forecast period covers day d (0 = today), daytime first
function surfPeriod(seg,issued,d){if(!seg)return null;const day=new Date();day.setDate(day.getDate()+d);
  const wd=day.toLocaleDateString("en-US",{weekday:"long",timeZone:"America/Chicago"}).toUpperCase(),iss=new Date(issued).toLocaleDateString("en-US",{weekday:"long",timeZone:"America/Chicago"}).toUpperCase();
  const ps=seg.periods,night=/NIGHT|TONIGHT|OVERNIGHT/;
  if(d===0){const p=ps.find(p=>/TODAY|THIS AFTERNOON|REST OF TODAY|THIS MORNING/.test(p.name))||(wd===iss?null:ps.find(p=>p.name===wd));return p||ps.find(p=>p.name==="TONIGHT")||null;}
  return ps.find(p=>p.name===wd)||ps.find(p=>p.name===wd+" NIGHT")||null;}

// ---- waves in words ----
function surfWords(ft,period,wind){const h=ft==null?null:ft;if(h==null)return null;
  const chop=(period!=null&&period<=5)||(wind!=null&&wind>=15),clean=period!=null&&period>=8;
  const feel=chop?"short, choppy waves":clean?"clean, rolling waves":"";
  if(h<1)return {k:"flat",label:"Flat",sub:"Barely any waves. Easy wading, and you can see fish in the water.",feel};
  if(h<=2)return {k:"easy",label:"Easy surf",sub:"Small waves. Easy to wade out to the bars.",feel};
  if(h<=3)return {k:"ok",label:chop?"Choppy but fishable":"Fishable surf",sub:"Steady waves. Wade with care and fish the guts between the bars.",feel};
  if(h<=4)return {k:"rough",label:chop?"Sloppy surf":"Rough surf",sub:"Hard to wade. Fish from the beach, a pier or a jetty.",feel};
  if(h<=6)return {k:"big",label:"Big surf",sub:"Too rough to wade. Heavy sinkers from the beach, or try a bay.",feel};
  return {k:"danger",label:"Too rough to fish",sub:"Dangerous surf. Stay off the jetties and out of the water.",feel};}
function chopWords(wind){if(wind==null)return null;
  if(wind<5)return {k:"flat",label:"Glassy",sub:"Flat calm. Great for sight fishing and topwater."};
  if(wind<10)return {k:"easy",label:"Light ripple",sub:"Easy fishing anywhere."};
  if(wind<15)return {k:"ok",label:"Light chop",sub:"Fine from shore. Open water gets bumpy."};
  if(wind<20)return {k:"rough",label:"Choppy",sub:"Whitecaps on open water. Fish a shoreline with the wind at your back."};
  return {k:"big",label:"Rough, whitecaps",sub:"Hard to cast and feel bites. Find a protected cove or shoreline."};}
const ftTxt=r=>r?(r[0]===r[1]?`about ${r[1]} ft`:r[0]===0?`under ${r[1]} ft`:`${r[0]}–${r[1]} ft`):"";

// ---- clarity ----
const Clarity={p:null,
  grid(){if(!this.p)this.p=getJ("data/clarity.json",15000).catch(()=>null);return this.p;},
  // newest clear-sky satellite reading at or near the point (within about 3 miles)
  async at(lat,lng){const g=await this.grid();if(!g||!g.kd)return null;
    const r0=Math.round((g.lat0-lat)/g.step),c0=Math.round((lng-g.lon0)/g.step),kx=Math.cos(lat*Math.PI/180);let best=null;
    for(let dr=-3;dr<=3;dr++)for(let dc=-4;dc<=4;dc++){const r=r0+dr,c=c0+dc;if(r<0||c<0||r>=g.rows||c>=g.cols)continue;const ch=g.kd[r][c];if(ch===" ")continue;
      const age=+g.age[r][c],d=Math.hypot(dr,dc*kx)*g.step*69;if(age>5)continue;const score=d+age*0.6;if(!best||score<best.score)best={score,d,age,kd:0.02*Math.pow(1.12,g.b64.indexOf(ch)-1)};}
    if(!best||best.d>3.2)return null;const day=Date.parse(g.newest)-best.age*864e5;return Object.assign(clarityWords(best.kd),{kd:best.kd,miles:best.d,at:day,src:g.src});}};
function clarityWords(kd){
  if(kd<0.2)return {k:"clear",label:"Clear, blue-green",sub:"Clean water. Fish see well, so go lighter on line and use natural baits."};
  if(kd<0.45)return {k:"green",label:"Green",sub:"Good, fishy-looking water."};
  if(kd<0.9)return {k:"sandy",label:"Sandy green",sub:"A little stained. Fine for fishing; bright or noisy lures help."};
  if(kd<1.8)return {k:"murky",label:"Murky",sub:"Stained water. Use scented baits, rattles and darker colors."};
  return {k:"muddy",label:"Muddy",sub:"Fish hunt by smell. Cut bait and fresh shrimp work best."};}
// no satellite reading: judge from the last day and a half of waves (surf) or wind (bays). Says it's an estimate.
function clarityGuess(c,wavy){const now=Date.now(),since=now-36*3600e3;
  if(wavy&&c.marine&&c.marine.hourly){const w=c.marine.hourly.filter(x=>x.t>=since&&x.t<=now&&x.wave!=null).map(x=>x.wave);if(w.length>6){const mx=Math.max(...w);
    return Object.assign(mx<=2?{k:"green",label:"Likely green"}:mx<=3.5?{k:"sandy",label:"Likely sandy green"}:{k:"murky",label:"Likely sandy and murky"},
      {sub:mx<=2?"Small surf for the last day and a half, so the water has had time to clear.":mx<=3.5?"Moderate surf lately keeps some sand stirred up.":"Big surf lately churns up sand and mud near the beach.",guess:`Estimate: waves up to ${fmt.n(mx,1)} ft in the last 36 hours`});}}
  if(c.forecast&&c.forecast.hourly){const w=c.forecast.hourly.filter(x=>x.t>=since&&x.t<=now&&x.wind!=null).map(x=>x.wind);if(w.length>6){const mx=Math.max(...w);
    return Object.assign(mx<=10?{k:"green",label:"Likely clear to slightly stained"}:mx<=18?{k:"sandy",label:"Likely stained"}:{k:"murky",label:"Likely muddy"},
      {sub:mx<=10?"Light winds lately, so shallow water has settled.":mx<=18?"Breezy lately; shallow, open water stirs up.":"Strong wind lately muddies shallow bays and lake arms.",guess:`Estimate: wind up to ${fmt.n(mx)} mph in the last 36 hours`});}}
  return null;}
// TPWD's usual clarity for the nearest guided lake (within 8 miles)
async function lakeClarity(lat,lng){const [G,RD]=await Promise.all([Refs.lakes(),Data.refData().catch(()=>null)]);
  const lk=((typeof LAKE_STATE!=="undefined"&&LAKE_STATE.lakes)||(RD&&RD.lakes)||[]).map(l=>({l,d:Data.miles(lat,lng,l.lat,l.lng)})).filter(x=>x.d<8&&G.lakes&&G.lakes[x.l.name]).sort((a,b)=>a.d-b.d)[0];
  const f=lk&&G.lakes[lk.l.name].facts;if(!f||!f.Clarity)return null;const t=f.Clarity,lc=t.toLowerCase();
  return {k:/turbid|muddy/.test(lc)?"muddy":/^stained|moderately stained/.test(lc)?"murky":/clear/.test(lc)&&!/stain/.test(lc)?"clear":"sandy",label:"Usually "+lc,sub:`${lk.l.name}, from the TPWD lake guide (typical water, not a reading for today). Heavy rain muddies it for a few days.`,guess:"TPWD lake guide"};}

// Everything about the water for a spot and day: {waves, clarity, rip, src}
const WaterNow={
  wavyType(t){return WAVY.has(t||"");},
  async at(target,c,d){d=d||0;const t0=new Date();t0.setHours(12,0,0,0);t0.setDate(t0.getDate()+d);
    const type=target.type||(target.kind&&PLACE_KINDS[target.kind]&&PLACE_KINDS[target.kind].type)||null;
    const salt=!!(c&&c.coastal),near=(arr,k)=>{let b=null;for(const x of arr||[]){if(x[k]==null)continue;if(!b||Math.abs(x.t-t)<Math.abs(b.t-t))b=x;}return b;},t=d===0?Date.now():t0.getTime();
    const fw=c&&c.forecast?(d===0?Data.windNow(c):null)||near(c.forecast.hourly,"wind"):null,wind=fw?(fw.speed!=null?fw.speed:fw.wind):null;
    const mw=c&&c.marine?near(c.marine.hourly,"wave"):null;
    const sz=salt?await Surf.at(target.lat,target.lng).catch(()=>null):null;
    const wavy=salt&&(type?WAVY.has(type):!!(c.marine&&c.marine.gridMiles<2));
    const out={wavy};
    if(wavy){const per=sz&&surfPeriod(sz.seg,sz.issued,d);
      const range=per&&per.ft,h=range?range[1]:mw?mw.wave:null,period=mw&&mw.period!=null?mw.period:(d===0&&c.marine?c.marine.period:null);
      out.waves=surfWords(h,period,wind);
      if(out.waves){out.waves.ftR=range||null;out.waves.ft=range?ftTxt(range):`about ${fmt.n(h,1)} ft`;out.waves.src=range?`NWS surf forecast, ${esc(sz.seg.name)} · ${Data.age(sz.issued)}`:`Open-Meteo wave model${c.marine.gridMiles!=null?`, ${fmt.n(c.marine.gridMiles,1)} mi out`:""}`;
        if(period!=null&&out.waves.feel)out.waves.feel+=` about ${Math.round(period)} seconds apart`;}
      if(per&&per.rip)out.rip=per.rip.replace(/\.$/,"");}
    else out.waves=chopWords(wind),out.waves&&(out.waves.ft=wind!=null?`wind ${Math.round(wind)} mph`:"",out.waves.src="From the wind: "+(fw&&fw.measured?"measured":"forecast"));
    if(d===0){if(salt){const s=await Clarity.at(target.lat,target.lng).catch(()=>null);
        out.clarity=s?Object.assign(s,{src:`Satellite, ${new Date(s.at).toLocaleDateString(undefined,{month:"short",day:"numeric"})}${s.miles>0.8?`, ${fmt.n(s.miles,1)} mi away`:""} · NOAA VIIRS`}):null;}
      if(!out.clarity&&c&&!salt&&(c.lake||type==="lake"))out.clarity=await lakeClarity(target.lat,target.lng).catch(()=>null);
      if(!out.clarity&&c)out.clarity=clarityGuess(c,wavy);
      if(out.clarity&&!out.clarity.srcTxt)out.clarity.srcTxt=out.clarity.guess||"";}
    return out;}};
// The "Water" box used on the spot page and the map card
function waterHtml(w,compact){if(!w||(!w.waves&&!w.clarity))return "";
  const row=(icon,head,x,extra)=>`<div class="wrow w-${x.k}"><span class="wic" aria-hidden="true">${icon}</span><div class="grow"><div class="whead"><b>${esc(x.label)}</b>${extra?` <span class="muted small">${esc(extra)}</span>`:""}</div>
    ${compact?"":`<div class="small">${esc(x.sub)}${x.feel?` <span class="muted">(${esc(x.feel)})</span>`:""}</div>`}<div class="src">${head}${x.src||x.srcTxt?" · "+(x.src||esc(x.srcTxt)):""}</div></div></div>`;
  return `${w.waves?row("〰",w.wavy?"Surf":"Water",w.waves,w.waves.ft):""}${w.clarity?row("◐","Clarity",w.clarity,""):""}
    ${w.rip&&!/^low/i.test(w.rip)?`<div class="banner bad small" style="margin-top:8px"><b>${esc(w.rip)} rip current risk.</b> Stay out of the water near jetties and piers.</div>`:""}`;}
