// One-off check (GitHub Actions): does each live cam actually play inside the app's camera sheet?
// Loads every cam's player the way the app does (an iframe on a risky1313.github.io page) in a real browser,
// waits, reads the <video> state in every frame, taps the player, and screenshots. Writes tests/fixtures/probe17/<engine>/*.
// ENGINE: chrome (desktop Chrome), android (Chrome as a Pixel phone), iphone (WebKit as an iPhone, on macOS).
// The chrome run also searches YouTube for surf videos uploaded today / this week along the Texas coast (probe17/videos.json).
const fs=require("fs");const {chromium,webkit,devices}=require("playwright");
const ENGINE=process.env.ENGINE||"chrome";const D="tests/fixtures/probe17/"+ENGINE;fs.mkdirSync(D,{recursive:true});
const cams=JSON.parse(fs.readFileSync("data/cams.json","utf8")).cams;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// same URLs as camPlayer() in src/cams.js
function player(c){
  if(c.t==="yt")return `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.v)}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  if(c.t==="oz")return `<iframe src="${c.emb?`https://relay.ozolio.com/pub.api?cmd=embed&oid=${encodeURIComponent(c.emb)}`:`https://relay.ozolio.com/pub.cgi?cmd=iframe&oid=${encodeURIComponent(c.oid)}&app_mode=view`}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
  return `<img src="${c.img}">`;}
const page=c=>`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#000}iframe,img{display:block;width:100vw;aspect-ratio:16/9;border:0}</style>${player(c)}`;
const videoState=async pg=>{const out=[];for(const f of pg.frames()){try{const v=await f.evaluate(()=>[...document.querySelectorAll("video")].map(v=>({rs:v.readyState,ns:v.networkState,t:+v.currentTime.toFixed(2),paused:v.paused,muted:v.muted,err:v.error&&v.error.code,w:v.videoWidth,src:(v.currentSrc||v.src||"").slice(0,160)})));
  const msg=await f.evaluate(()=>(document.body&&document.body.innerText||"").replace(/\s+/g," ").slice(0,200)).catch(()=>"");
  out.push({frame:f.url().slice(0,160),videos:v,text:msg});}catch(e){out.push({frame:f.url().slice(0,160),err:String(e).slice(0,100)});}}return out;};
async function probe(browser,c){
  const opts=ENGINE==="android"?devices["Pixel 7"]:ENGINE==="iphone"?devices["iPhone 14"]:{viewport:{width:900,height:600}};
  const ctx=await browser.newContext(Object.assign({},opts));const pg=await ctx.newPage();
  const r={id:c.id,t:c.t,req:[],api:[],console:[]};const t0=Date.now();
  await pg.route("https://risky1313.github.io/texbite/camtest/**",rt=>rt.fulfill({status:200,contentType:"text/html",body:page(c)}));
  pg.on("console",m=>{if(r.console.length<60)r.console.push((m.type()+" "+m.text()).slice(0,240));});
  pg.on("requestfailed",q=>{if(r.req.length<500)r.req.push({ms:Date.now()-t0,u:q.url().slice(0,220),fail:(q.failure()||{}).errorText});});
  pg.on("response",async s=>{const u=s.url();if(u.startsWith("data:"))return;const ty=s.headers()["content-type"]||"";
    if(r.req.length<500)r.req.push({ms:Date.now()-t0,u:u.slice(0,220),s:s.status(),ty:ty.slice(0,40),rt:s.request().resourceType()});
    if(/ozolio/.test(u)&&!/image|video|mp2t|octet|font|css/.test(ty)&&!/\.js(\?|$)/.test(u)&&r.api.length<40){try{r.api.push({u:u.slice(0,300),s:s.status(),body:(await s.text()).slice(0,2500)});}catch(e){}}});
  try{await pg.goto("https://risky1313.github.io/texbite/camtest/"+c.id+".html",{waitUntil:"domcontentloaded",timeout:30000});}catch(e){r.gotoErr=String(e).slice(0,200);}
  await sleep(10000);r.at10=await videoState(pg);await sleep(15000);r.at25=await videoState(pg);
  await pg.screenshot({path:`${D}/${c.id}-1.png`}).catch(()=>{});
  // a viewer's tap on the middle of the player
  const box=await pg.locator("iframe,img").first().boundingBox().catch(()=>null);
  if(box){if(ENGINE==="chrome")await pg.mouse.click(box.x+box.width/2,box.y+box.height/2).catch(()=>{});else await pg.touchscreen.tap(box.x+box.width/2,box.y+box.height/2).catch(()=>{});}
  await sleep(12000);r.afterTap=await videoState(pg);await pg.screenshot({path:`${D}/${c.id}-2.png`}).catch(()=>{});
  await ctx.close();return r;}
const H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",Accept:"text/html,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
const J=s=>{try{return JSON.parse('"'+s+'"')}catch(e){return s}};
async function videos(){const qs=["port aransas surf","port aransas surf report","port aransas beach today","mustang island surf","surfside beach texas surf","surfside beach texas","bolivar surf","crystal beach texas surf","galveston surf","galveston surf report","galveston beach today","south padre surf","south padre surf report","corpus christi surf","bob hall pier","packery channel surf","texas surf report","texas surf","matagorda surf","port aransas fishing report","galveston fishing report","texas surf fishing"];
  const out={};for(const q of qs)for(const [k,sp] of [["today","EgQIAhAB"],["week","EgQIAxAB"]]){
    try{const r=await fetch("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp="+sp,{headers:H});const t=await r.text();const items=[];
      for(const m of t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=t.slice(m.index,m.index+12000);
        const g=re=>{const x=c.match(re);return x?J(x[1]):null;};
        items.push({id:m[1],title:g(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),ch:g(/"browseId":"(UC[\w-]{22})"/),chName:g(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),ago:g(/"publishedTimeText":\{"simpleText":"([^"]*)"/),len:g(/"lengthText":\{"accessibility":\{"accessibilityData":\{"label":"[^"]*"\}\},"simpleText":"([^"]*)"/),views:g(/"viewCountText":\{"simpleText":"([^"]*)"/)});}
      out[q+" | "+k]={s:r.status,items:items.slice(0,20)};}catch(e){out[q+" | "+k]={err:String(e)};}
    await sleep(2000);}
  // which of the channels allow embedding (oEmbed 200)
  const ids=[...new Set(Object.values(out).flatMap(x=>(x.items||[]).filter(i=>i.ago).map(i=>i.id)))].slice(0,120);const emb={};
  for(const id of ids){try{emb[id]=(await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`,{headers:H})).status;}catch(e){emb[id]=0;}await sleep(250);}
  fs.writeFileSync("tests/fixtures/probe17/videos.json",JSON.stringify({at:new Date().toISOString(),searches:out,embed:emb},null,1));}
(async()=>{
  if(ENGINE==="chrome")await videos().catch(e=>console.log("videos",e));
  const browser=ENGINE==="iphone"?await webkit.launch():await chromium.launch({channel:"chrome"});
  const out={engine:ENGINE,ua:null,at:new Date().toISOString(),cams:{}};
  const list=process.env.ONLY?cams.filter(c=>process.env.ONLY.split(",").includes(c.id)):cams;
  for(let i=0;i<list.length;i+=4){const part=await Promise.all(list.slice(i,i+4).map(c=>probe(browser,c).catch(e=>({id:c.id,err:String(e).slice(0,300)}))));
    for(const p of part)out.cams[p.id]=p;}
  await browser.close();fs.writeFileSync(D+"/summary.json",JSON.stringify(out,null,1));
  for(const [id,p] of Object.entries(out.cams)){const v=(p.afterTap||p.at25||[]).flatMap(f=>f.videos||[]);console.log(id,JSON.stringify(v).slice(0,300));}
})();
