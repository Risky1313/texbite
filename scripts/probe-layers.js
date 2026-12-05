// One-off check (GitHub Actions), probe18:
// 1. Ozolio cams: does the player's session call (ses.api init) work for a page on risky1313.github.io?
//    probe17 showed Ellis Beach answers 404 and the Visit Galveston embeds answer 403 (owner limits them to their own site).
//    Also: can the app itself read that answer (CORS), and how fresh is each camera's snapshot?
// 2. YouTube search for surf videos uploaded today / this week on the Texas coast (probe17's fetch failed).
const fs=require("fs"),crypto=require("crypto");const {chromium}=require("playwright");
const D="tests/fixtures/probe18";fs.mkdirSync(D,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const md5=b=>crypto.createHash("md5").update(b).digest("hex").slice(0,12);
const UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const ORIGIN="https://risky1313.github.io/";
const sum={oz:{},cors:{},yt:{},ytErr:[]};
const OZ=["CID_BHYP000002DB","CID_XCLW000002D1","EMB_HFUJ00000359","EMB_EXSX00000340","EMB_HJLT000010A6","EMB_JITC0000062E"];
const init=oid=>`https://relay.ozolio.com/ses.api?cmd=init&oid=${oid}&ver=5&channel=${oid.startsWith("EMB")?-1:0}&control=0&document=${encodeURIComponent(ORIGIN)}`;
async function get(u,h){try{const r=await fetch(u,{headers:Object.assign({"User-Agent":UA},h||{})});const b=Buffer.from(await r.arrayBuffer());
  return {s:r.status,h:Object.fromEntries([...r.headers].filter(([k])=>/type|modified|date|cache|age|etag|access-control|expires/.test(k))),b};}catch(e){return {s:0,err:String(e)+" "+String(e.cause||""),b:Buffer.alloc(0)};}}
(async()=>{
  // 1a. server side: session + snapshot, twice 75 s apart
  for(const oid of OZ){const a=await get(init(oid),{Referer:ORIGIN,Origin:ORIGIN.slice(0,-1)});const s1=await get(`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${oid}`);
    sum.oz[oid]={init:a.s,initHead:a.h,initBody:a.b.toString("utf8").slice(0,1500),snap1:{s:s1.s,h:s1.h,len:s1.b.length,md5:md5(s1.b)}};
    if(s1.s===200)fs.writeFileSync(`${D}/snap-${oid}.jpg`,s1.b);}
  await sleep(75000);
  for(const oid of OZ){const s2=await get(`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${oid}`);sum.oz[oid].snap2={s:s2.s,h:s2.h,len:s2.b.length,md5:md5(s2.b)};
    sum.oz[oid].snapChanged=sum.oz[oid].snap1.md5!==sum.oz[oid].snap2.md5;
    // the player's poster too, and the same init without our page (what does a bare call say?)
    const bare=await get(`https://relay.ozolio.com/ses.api?cmd=init&oid=${oid}&ver=5&channel=${oid.startsWith("EMB")?-1:0}&control=0`);sum.oz[oid].initBare=bare.s;}
  // 1b. in a browser, from a page on risky1313.github.io: can the app read the session answer itself?
  const br=await chromium.launch({channel:"chrome"});const pg=await br.newPage();
  await pg.route(ORIGIN+"corstest.html",r=>r.fulfill({status:200,contentType:"text/html",body:"<!doctype html><p>cors"}));
  await pg.goto(ORIGIN+"corstest.html");
  for(const oid of OZ)sum.cors[oid]=await pg.evaluate(async u=>{try{const r=await fetch(u);const t=await r.text();return {s:r.status,read:true,body:t.slice(0,200)};}catch(e){return {read:false,err:String(e)};}},init(oid));
  // and the snapshot as an <img> (no CORS needed): loads?
  for(const oid of OZ)sum.cors[oid].img=await pg.evaluate(u=>new Promise(res=>{const i=new Image();i.onload=()=>res(i.naturalWidth);i.onerror=()=>res("error");i.src=u;setTimeout(()=>res("timeout"),15000);}),`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${oid}`);
  await br.close();
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));
  // 2. YouTube: surf videos uploaded today / this week
  const H={"User-Agent":UA,Accept:"text/html,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
  const J=s=>{try{return JSON.parse('"'+s+'"')}catch(e){return s}};
  const qs=["port aransas surf","port aransas beach","mustang island surf","surfside beach texas","bolivar surf","crystal beach texas","galveston surf","galveston beach","south padre surf","corpus christi surf","bob hall pier","packery channel","texas surf report","texas surf","matagorda beach","port aransas fishing report","galveston fishing report","texas surf fishing","jetty fishing texas"];
  for(const q of qs)for(const [k,sp] of [["today","EgQIAhAB"],["week","EgQIAxAB"]]){
    let t="",st=0;for(let a=0;a<3&&!t;a++){try{const r=await fetch("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp="+sp,{headers:H});st=r.status;t=await r.text();}catch(e){sum.ytErr.push(q+" "+String(e)+" "+String(e.cause||""));await sleep(3000);}}
    const items=[];for(const m of t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=t.slice(m.index,m.index+12000);const g=re=>{const x=c.match(re);return x?J(x[1]):null;};
      items.push({id:m[1],title:g(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),ch:g(/"browseId":"(UC[\w-]{22})"/),chName:g(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/),ago:g(/"publishedTimeText":\{"simpleText":"([^"]*)"/),len:g(/"lengthText":\{"accessibility":\{"accessibilityData":\{"label":"[^"]*"\}\},"simpleText":"([^"]*)"/)});}
    sum.yt[q+" | "+k]={s:st,n:items.length,items:items.slice(0,15)};await sleep(2000);}
  const ids=[...new Set(Object.values(sum.yt).flatMap(x=>x.items.filter(i=>i.ago).map(i=>i.id)))].slice(0,150);sum.embed={};
  for(const id of ids){const r=await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);sum.embed[id]=r.s;await sleep(200);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));
  console.log(JSON.stringify(sum.oz,null,1).slice(0,4000));console.log(JSON.stringify(sum.cors));console.log(sum.ytErr.slice(0,5));
})();
