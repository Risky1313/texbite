// ---------- Boat and kayak: is it safe to launch? ----------
// For people who fish from a kayak or a boat (picked on the Me tab). Uses the NWS Coastal Waters Forecast for
// the nearest bay or Gulf zone (winds in knots, "bay waters choppy", seas in feet), NWS marine alerts (small
// craft advisory, gale, special marine warning, dense fog), and for lakes and rivers the hourly wind forecast.
// Kayak and boat limits differ; both are written out in the Go tab's "What it means" sheet.
const craft=()=>{const b=S&&S.me&&S.me.boat;return b==="kayak"?"kayak":b?"boat":null;};
const CRAFT_NAME={kayak:"Kayak",boat:"Boat"};
const KT=1.15078;
// marine zones by kind (Texas and the Sabine area)
const MZ_BAY=new Set(["GMZ130","GMZ132","GMZ135","GMZ231","GMZ232","GMZ236","GMZ237","GMZ330","GMZ335","GMZ430"]);
const MZ_NEAR=new Set(["GMZ150","GMZ155","GMZ250","GMZ255","GMZ350","GMZ355","GMZ450"]);
const mzOffice=z=>({1:"BRO",2:"CRP",3:"HGX",4:"LCH"})[z.charAt(3)];
const Marine={cache:{},
  async cwf(o){const c=this.cache[o];if(c&&Date.now()-c.at<30*60e3)return c.p;
    const p=(async()=>{const l=await getJ("https://api.weather.gov/products/types/CWF/locations/"+o,10000);const id=l["@graph"]&&l["@graph"][0]&&l["@graph"][0].id;
      if(!id)return null;const pr=await getJ("https://api.weather.gov/products/"+id,10000);return parseCwf(pr.productText||"",Date.parse(pr.issuanceTime),o);})().catch(()=>null);
    this.cache[o]={at:Date.now(),p};return p;},
  // the bay zone (or, for beach, jetty and pier spots, the Gulf zone out 20 miles) nearest the point, within ~12 miles
  async zone(lat,lng,gulf){const Z=await Surf.zonesMap();const kx=Math.cos(lat*Math.PI/180);let best=null;
    for(const [z,g] of Object.entries(Z)){if(!/^GMZ/.test(z)||!(MZ_BAY.has(z)||MZ_NEAR.has(z)))continue;
      let d=inGeom(g,lng,lat)?0:Infinity;if(d){const walk=c=>{if(typeof c[0]==="number"){const e=Math.hypot((c[0]-lng)*kx,c[1]-lat);if(e<d)d=e;}else c.forEach(walk);};walk(g.coordinates);}
      const pref=(gulf?MZ_NEAR.has(z):MZ_BAY.has(z))?0:0.06;if(d>0.18)continue;if(!best||d+pref<best.s)best={z,d,s:d+pref};}
    return best&&best.z;},
  async at(lat,lng,gulf){const z=await this.zone(lat,lng,gulf);if(!z)return null;const f=await this.cwf(mzOffice(z));const seg=f&&f.zones[z];
    return {zone:z,gulf:MZ_NEAR.has(z),name:seg?seg.name:"",seg,issued:f&&f.issued,heads:seg?seg.heads:[]};}};
function parseCwf(txt,issued,office){const out={issued,office,zones:{}};
  for(const block of txt.split(/\n\$\$/)){const hm=block.match(/^((?:GMZ\d{3}[->]?(?:\n)?|\d{3}[->]?(?:\n)?)+)\d{6}-\s*$/m);if(!hm)continue;
    const ids=[];let st="GMZ";hm[1].replace(/\n/g,"").split("-").filter(Boolean).forEach(tok=>{tok.split(">").forEach((x,i,arr)=>{const m=x.match(/^(GMZ)?(\d{3})$/);if(!m)return;
      if(i>0){const a=+arr[i-1].slice(-3),b=+m[2];for(let n=a+1;n<=b;n++)ids.push(st+String(n).padStart(3,"0"));}else ids.push(st+m[2]);});});
    const rest=block.slice(block.indexOf(hm[0])+hm[0].length).split("\n");let nm="";for(const l of rest){if(/^\d{3,4} [AP]M /.test(l.trim()))break;nm+=" "+l.trim();}
    const names=nm.split("-").map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
    const heads=(block.match(/^\.\.\.[^\n]+?\.\.\.$/gm)||[]).map(h=>h.replace(/^\.+|\.+$/g,"").trim());
    const periods=[];const re=/^\.([A-Z][A-Z ]*?)\.\.\.([\s\S]*?)(?=^\.[A-Z][A-Z ]*?\.\.\.|^&&|$(?![\s\S]))/gm;let m;
    while((m=re.exec(block))){const n=m[1].trim();if(/SYNOPSIS/.test(n))continue;periods.push(Object.assign({name:n,text:m[2].replace(/\s+/g," ").trim()},cwfRead(m[2])));}
    if(!periods.length)continue;ids.forEach((z,i)=>out.zones[z]={name:names[i]||names[0]||z,periods,heads});}
  return out;}
// pull the numbers out of one forecast period: wind (kt), gusts (kt), bay chop words, seas (ft), fog, storms
const CHOP=[["very rough",5],["rough",4],["slightly choppy",2],["moderate chop",2],["choppy",3],["light chop",1],["smooth",0]];
function cwfRead(t){t=t.replace(/\s+/g," ");const nums=s=>(s.match(/\d+/g)||[]).map(Number);
  const ws=[...t.replace(/gusts (?:up )?to \d+ knots/gi,"").matchAll(/(?:around |up to )?(\d+)(?: to (\d+))? knots/gi)].map(m=>[+m[1],m[2]?+m[2]:+m[1]]);
  const g=[...t.matchAll(/gusts (?:up )?to (\d+) knots/gi)].map(m=>+m[1]),sea=t.match(/Seas ((?:around |less than |)\d+(?: to \d+)?) feet/i);
  // bay chop: the main wording, and the worst it gets ("slightly choppy to occasionally choppy", "increasing to choppy")
  const chops=[];const lc=t.toLowerCase();for(const [w,r] of CHOP){let k=-1;while((k=lc.indexOf(w,k+1))>=0){if(!chops.some(c=>k>=c.at&&k<c.at+c.w.length))chops.push({w,r,at:k});}}
  chops.sort((a,b)=>a.at-b.at);const main=chops[0],worst=chops.reduce((a,c)=>!a||c.r>a.r?c:a,null);
  const tsLvl=/thunderstorm/i.test(t)&&!/no thunderstorms/i.test(t)?(/(slight chance|chance|isolated)[^.]*thunderstorm/i.test(t)?1:2):0;
  return {windKt:ws.length?Math.max(...ws.map(x=>x[1])):null,windLo:ws.length?Math.min(...ws.map(x=>x[0])):null,gustKt:g.length?Math.max(...g):null,
    seas:sea?Math.max(...nums(sea[1])):null,seasTxt:sea?sea[1].replace(/^around /,"about ")+" ft":null,
    bay:main?main.w+(worst&&worst.r>main.r?", at times "+worst.w:""):null,bayRank:main?Math.max(main.r,worst.r-0.5):null,
    fog:/dense fog/i.test(t),storms:tsLvl,rain:/showers likely|rain likely/i.test(t)};}
// The verdict for one day: {v:"go"|"caution"|"stay", label, why[], wind, seas, ...}
function launchCheck(kind,p,alerts,lake){const why=[],warn=[];let lvl=0;const up=(n,t)=>{if(n>lvl)lvl=n;const a=n>0?warn:why;if(!a.includes(t))a.push(t);};
  const K=kind==="kayak"?{wc:10,ws:15,gc:18,gs:20,sc:2,ss:3,bc:2,bs:3}:{wc:15,ws:25,gc:25,gs:35,sc:4,ss:6,bc:3,bs:4};
  if(p.windKt!=null){const w=p.windKt;w>=K.ws?up(2,`wind up to ${w} kt`):w>=K.wc?up(1,`wind up to ${w} kt`):why.push("light wind");}
  if(p.gustKt!=null){p.gustKt>=K.gs?up(2,`gusts to ${p.gustKt} kt`):p.gustKt>=K.gc?up(1,`gusts to ${p.gustKt} kt`):0;}
  if(p.seas!=null){p.seas>=K.ss?up(2,`seas ${p.seasTxt}`):p.seas>=K.sc?up(1,`seas ${p.seasTxt}`):why.push(`seas ${p.seasTxt}`);}
  const br=p.bayRank;if(p.bay){br>=K.bs?up(2,`bay ${p.bay}`):br>=K.bc?up(1,`bay ${p.bay}`):why.push(`bay ${p.bay}`);}
  if(p.storms)up(p.storms>=2?2:1,p.storms>=2?"thunderstorms":"chance of thunderstorms");if(p.fog)up(1,"dense fog");if(p.rain)up(1,"rain likely");
  for(const a of alerts||[]){const e=a.event||a;if(/Special Marine|Gale|Storm Warning|Hurricane|Tropical|Hazardous Seas/.test(e))up(2,e);
    else if(/Small Craft/.test(e))up(kind==="kayak"||(p.gulf)?2:1,e);else if(/Fog/.test(e))up(1,e);}
  const v=["go","caution","stay"][lvl];
  return {v,label:v==="go"?"Good to launch":v==="caution"?"Use caution":"Not safe to launch",why,warn,lake};}
// hourly wind for lakes and rivers (and as a backup when the marine forecast is missing), as knots
function windDay(c,d){const d0=new Date();d0.setHours(0,0,0,0);d0.setDate(d0.getDate()+d);const a=d0.getTime()+7*3600e3,b=d0.getTime()+19*3600e3;
  const hs=((c&&c.forecast&&c.forecast.hourly)||[]).filter(x=>x.t>=Math.max(a,d===0?Date.now()-3600e3:a)&&x.t<=b&&x.wind!=null);if(!hs.length)return null;
  const mx=Math.max(...hs.map(x=>x.wind)),lo=Math.min(...hs.map(x=>x.wind)),gu=Math.max(...hs.map(x=>x.gust||0));
  return {windKt:Math.round(mx/KT),windLo:Math.round(lo/KT),gustKt:gu?Math.round(gu/KT):null,storms:hs.some(x=>x.code>=95)?2:0,fog:hs.some(x=>x.code===45||x.code===48),rain:hs.filter(x=>x.rain>=60).length>=3};}
function cwfPeriod(seg,issued,d){if(!seg)return null;const day=new Date();day.setDate(day.getDate()+d);
  const wd=day.toLocaleDateString("en-US",{weekday:"long",timeZone:"America/Chicago"}).toUpperCase(),ps=seg.periods;
  if(d===0){const iss=new Date(issued).toLocaleDateString("en-US",{weekday:"long",timeZone:"America/Chicago"}).toUpperCase();
    return ps.find(p=>/^(TODAY|THIS AFTERNOON|REST OF TODAY|THIS MORNING)$/.test(p.name))||(iss!==wd?ps.find(p=>p.name===wd):null)||ps.find(p=>/TONIGHT/.test(p.name))||null;}
  return ps.find(p=>p.name===wd)||null;}
// Everything for a spot and day
const Launch={
  async at(target,c,d,kind){kind=kind||craft();if(!kind)return null;d=d||0;
    const salt=!!(c&&c.coastal),type=target.type||null,gulf=salt&&WAVY.has(type||"")&&type!=="wade";
    let m=null;if(salt)m=await Marine.at(target.lat,target.lng,gulf).catch(()=>null);
    const per=m&&cwfPeriod(m.seg,m.issued,d),wd=windDay(c,d);
    const p=Object.assign({gulf:m&&m.gulf},per||wd||{});if(!per&&!wd)return null;
    if(!per&&wd&&!salt){const cw=chopWords(wd.windKt*KT);p.bay=null;p.lakeChop=cw;}
    const alerts=d<=1&&typeof Warn!=="undefined"?Warn.list.filter(w=>(m&&w.zones&&w.zones.includes(m.zone))||(!m&&Warn.at(target.lat,target.lng).includes(w))).filter(w=>/Marine|Small Craft|Gale|Storm|Hurricane|Tropical|Fog|Hazardous Seas|Thunderstorm Warning|Tornado/.test(w.event)):[];
    const r=launchCheck(kind,p,alerts,!salt);
    const wt=c&&(c.waterTemp?c.waterTemp.v:c.marine&&c.marine.sst!=null?c.marine.sst:c.river&&c.river.wtemp?c.river.wtemp.v*9/5+32:null);
    if(d===0&&wt!=null&&wt<60)r.tip=`Water is ${Math.round(wt)}°F. A spill this cold is dangerous: wear your life jacket and dress for the water, not the air.`;
    else if(kind==="kayak")r.tip="Wear your life jacket, and tell someone where you're launching and when you'll be back.";
    return Object.assign(r,{kind,p,per,zone:m&&m.zone,zoneName:m&&m.name,issued:m&&m.issued,heads:d===0&&m?m.heads:[],alerts,src:per?`NWS Coastal Waters Forecast, ${m.name}`:"Wind forecast (Open-Meteo)"});},
  async ramps(lat,lng){const pl=await loadPlaces().catch(()=>[]);return pl.filter(p=>p.k==="ramp").map(p=>({p,d:Data.miles(lat,lng,p.lat,p.lng)})).filter(x=>x.d<25).sort((a,b)=>a.d-b.d).slice(0,3);}};
function launchHtml(L,ramps,compact){if(!L)return "";const kt=(lo,hi)=>hi==null?"":lo!=null&&lo!==hi?`${lo}–${hi} kt (${Math.round(lo*KT)}–${Math.round(hi*KT)} mph)`:`${hi} kt (${Math.round(hi*KT)} mph)`;
  const P=L.p,per=L.per;
  return `<div class="launch l-${L.v}"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:12px"><span class="verdict ${({go:"v-go",caution:"v-maybe",stay:"v-skip"})[L.v]}">${L.v==="go"?"Go":L.v==="caution"?"Careful":"Stay in"}</span>
      <div class="grow"><b>${esc(L.label)}</b><div class="small muted">${CRAFT_NAME[L.kind]}${P.windKt!=null?" · wind "+kt(P.windLo,P.windKt):""}</div></div></div>
    <div class="gochips">${L.warn.map(x=>`<span class="chip bad">${esc(x)}</span>`).join("")}${L.why.map(x=>`<span class="chip good">${esc(x)}</span>`).join("")}${P.lakeChop?`<span class="chip water w-${P.lakeChop.k}">${esc(P.lakeChop.label)}</span>`:""}</div>
    ${L.heads&&L.heads.length?`<div class="banner bad small" style="margin-top:8px"><b>${L.heads.map(h=>esc((h.charAt(0)+h.slice(1).toLowerCase()).replace(/\b(cst|cdt|nws)\b/g,m=>m.toUpperCase()))).join(". ")}</b></div>`:""}
    ${!compact&&per?`<p class="small" style="margin:8px 0 0"><b>${esc(per.name.charAt(0)+per.name.slice(1).toLowerCase())}:</b> ${esc(per.text)}</p>`:""}
    <div class="src">${esc(L.src)}${L.issued?" · "+Data.age(L.issued):""}</div>
    ${!compact&&ramps&&ramps.length?`<div class="subhead" style="margin-top:10px">Nearest boat ramps</div><ul class="list">${ramps.map(({p,d})=>`<li><a class="placerow" href="#place-${esc(p.id)}"><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${[fmt.n(d,d<10?1:0)+" mi away"].concat(rampInfo(p).slice(0,3)).map(esc).join(" · ")}</span></span><span class="muted">›</span></a></li>`).join("")}</ul>`:""}
    ${L.tip?`<p class="small" style="margin:8px 0 0">${esc(L.tip)}</p>`:""}</div>`;}
