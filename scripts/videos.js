// Every 2 hours (GitHub Actions, after the cams): today's videos from the Texas coast -> data/videos.json.
// For each stretch of coast in data/video-areas.json it searches YouTube for videos uploaded today and keeps the ones
// whose title names the place and the water (surf, beach, jetty, pier, fishing...), that the owner lets other sites play,
// and that aren't ads for hotels, houses, history and so on. The app shows the newest one at nearby spots, only on the day
// it was posted (Central time). YouTube says when a video was posted, not when it was filmed; a title that names
// another day is left out.
const fs=require("fs");
const UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const H={"User-Agent":UA,Accept:"text/html,application/json,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const J=s=>{try{return JSON.parse('"'+s+'"')}catch(e){return s}};
async function get(u){for(let t=0;t<3;t++){try{const r=await fetch(u,{headers:H});return {s:r.status,t:await r.text()};}catch(e){await sleep(3000);}}return {s:0,t:""};}
// the water, not just the town: "beach" alone is mostly travel vlogs, and "surf" must be its own word (not Surfside)
const WATER=/\bsurf(ing|er|ers)?\b|\bwaves?\b|swell|jett(y|ies)|\bpier\b|wade|wading|fishing|fished|\bfish\b|kayak|redfish|bull reds?|trout|shark|tarpon|flounder|\bdrum\b|sheepshead|pompano|whiting|webcam|\bcam\b|\btides?\b|sand ?bar|\bgut\b|rip current|seaweed|sargassum/i;
const NOT=/hotel|resort|motel|\binn\b|suites|condo|rental|for sale|for rent|realtor|real estate|listing|\bblvd\b|apartment|house tour|home tour|villa|airbnb|vrbo|history|hurricane of|documentary|audiobook|sleep|meditation|asmr|newscast|\bnews\b|church|sermon|ministr|podcast|\bgta\b|gameplay|minecraft|roblox|drama|reaction|unboxing|mortgage|christmas lights|trail of lights|parade|wedding|haunted|ghost|\bcrash\b|police|arrest|shooting|obituar|funeral|restaurant|menu\b/i;
// daily reports put together from stock clips (not footage from that day), and TV news
const NOT_CH={test:by=>/texas sportsman'?s almanac|news|telemundo|univision|\babc ?\d|\bfox ?\d|\bnbc\b|\bcbs\b/i.test(by)||/^[KW][A-Z]{2,3}(\b|\d)/.test(by)};
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
// how long ago from YouTube's "2 hours ago", "2h ago", "40 min ago", "Streamed 3 hours ago"
function agoMs(s){const m=(s||"").match(/(\d+)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|months?|mo|years?|y)\b/i);if(!m)return null;
  const n=+m[1],u=m[2].toLowerCase();const k=/^s/.test(u)?1e3:/^mo/.test(u)?30*864e5:/^m/.test(u)?6e4:/^h/.test(u)?36e5:/^d/.test(u)?864e5:/^w/.test(u)?7*864e5:365*864e5;return n*k;}
const secs=s=>(s||"").split(":").reduce((a,x)=>a*60+(+x||0),0);
const ctDay=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Chicago"});  // 2026-12-05
// a title that names a date other than today or yesterday is old footage
function otherDay(title,now){const days=[ctDay(now),ctDay(now-864e5)].map(d=>d.slice(5).split("-").map(Number));
  const hit=(mo,d)=>days.some(([M,D])=>M===mo&&D===d);
  for(const m of title.matchAll(/\b(\d{1,2})[-\/.](\d{1,2})(?:[-\/.](\d{2,4}))?\b/g)){const mo=+m[1],d=+m[2];if(mo>=1&&mo<=12&&d>=1&&d<=31&&!hit(mo,d))return true;}
  for(const m of title.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(st|nd|rd|th)?\b/gi)){if(!hit(MON[m[1].toLowerCase()],+m[2]))return true;}
  return false;}
(async()=>{
  const areas=JSON.parse(fs.readFileSync("data/video-areas.json","utf8")).areas.map(a=>Object.assign(a,{rx:new RegExp(a.re,"i")}));
  const now=Date.now(),today=ctDay(now),found={},log=[];let ok=0,tried=0;
  const qs=[...new Set(areas.flatMap(a=>a.q))];
  for(const q of qs){tried++;
    // YouTube search, Videos uploaded Today
    const r=await get("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp=EgQIAhAB");if(r.s===200&&/ytInitialData/.test(r.t))ok++;
    for(const m of r.t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=r.t.slice(m.index,m.index+12000);const g=re=>{const x=c.match(re);return x?J(x[1]):null;};
      const v={v:m[1],title:g(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),by:g(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),ago:g(/"publishedTimeText":\{"simpleText":"([^"]*)"/),
        len:g(/"lengthText":\{"accessibility":\{"accessibilityData":\{"label":"[^"]*"\}\},"simpleText":"([^"]*)"/)};
      if(!v.title||!v.ago||found[v.v])continue;const ms=agoMs(v.ago);if(ms==null)continue;
      v.at=new Date(now-ms).toISOString();
      const area=areas.find(a=>a.rx.test(v.title));
      const why=!area?"no place":ctDay(v.at)!==today?"not today":!WATER.test(v.title)?"no water":NOT.test(v.title)?"not fishing or surf":NOT_CH.test(v.by||"")?"channel":
        !(secs(v.len)>=10&&secs(v.len)<=3*3600)?"length":otherDay(v.title,now)?"names another day":null;
      found[v.v]=Object.assign(v,{area:area&&area.id,why,q});}
    await sleep(1800);}
  // only videos their owner lets other sites play
  const keep=Object.values(found).filter(v=>!v.why);
  for(const v of keep){const e=await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${v.v}`);
    if(e.s!==200)v.why="no embedding";else try{const j=JSON.parse(e.t);v.by=j.author_name||v.by;}catch(x){}await sleep(250);}
  for(const v of Object.values(found))log.push(`${v.why?"  skip ("+v.why+")":"KEEP"} ${v.area||"-"} | ${v.ago} | ${v.by} | ${v.title}`);
  console.log(log.sort().join("\n"));console.log("searches ok:",ok,"of",tried);
  let prev=null;try{prev=JSON.parse(fs.readFileSync("data/videos.json","utf8"));}catch(e){}
  if(!ok&&prev){console.log("YouTube search failed, keeping the last list");return;}
  const out=areas.map(a=>({id:a.id,n:a.n,lat:a.lat,lng:a.lng,r:a.r,
    videos:keep.filter(v=>!v.why&&v.area===a.id).sort((x,y)=>Date.parse(y.at)-Date.parse(x.at)).slice(0,3).map(v=>({v:v.v,title:v.title,by:v.by,at:v.at,len:v.len}))}));
  // posted times are estimates ("2 hours ago"), so a video already listed keeps its first time instead of drifting each run
  const was={};if(prev)for(const a of prev.areas||[])for(const v of a.videos||[])was[v.v]=v.at;
  for(const a of out)for(const v of a.videos)if(was[v.v]&&ctDay(was[v.v])===today)v.at=was[v.v];
  const key=x=>JSON.stringify(x.map(a=>a.videos.map(v=>v.v)));
  if(prev&&prev.day===today&&key(prev.areas||[])===key(out)){console.log("no change");return;}
  fs.writeFileSync("data/videos.json",JSON.stringify({updated:new Date(now).toISOString(),day:today,areas:out})+"\n");
  console.log("wrote",out.reduce((n,a)=>n+a.videos.length,0),"videos in",out.filter(a=>a.videos.length).length,"areas");
})();
