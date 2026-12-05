// Every 2 hours (GitHub Actions): which Texas coast cams are live right now -> data/cams.json.
// The cams are hand-picked in data/cam-list.json: public cameras whose owners share them for embedding
// (YouTube live streams that allow embedding, Ozolio public players, and still cameras like the National Park Service's).
// YouTube live streams get a new video id whenever the owner restarts them, so this finds the current one
// by channel and title in YouTube's live search, and checks the owner still allows embedding.
const fs=require("fs"),crypto=require("crypto");
const UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const H={"User-Agent":UA,Accept:"text/html,application/json,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const SITE="https://risky1313.github.io/";
const J=s=>{try{return JSON.parse('"'+s+'"')}catch(e){return s}};
async function get(u,bin){for(let t=0;t<3;t++){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
  return {s:r.status,type:r.headers.get("content-type")||"",lm:r.headers.get("last-modified"),b,t:bin?"":b.toString("utf8")};}catch(e){await sleep(3000);}}return {s:0,b:Buffer.alloc(0),t:""};}
// YouTube live search ("Live" filter): video id, title, channel
async function ytSearch(q){const r=await get("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp=EgJAAQ%253D%253D");const out=[];
  for(const m of r.t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=r.t.slice(m.index,m.index+9000);
    const title=(c.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1],ch=(c.match(/"browseId":"(UC[\w-]{22})"/)||[])[1];
    if(title&&ch)out.push({id:m[1],title:J(title),ch});}
  return {ok:r.s===200&&/ytInitialData/.test(r.t),items:out};}
const embeddable=async id=>(await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`)).s===200;
const md5=b=>crypto.createHash("md5").update(b).digest("hex").slice(0,12);
(async()=>{
  const list=JSON.parse(fs.readFileSync("data/cam-list.json","utf8")).cams;
  const old={};try{for(const c of JSON.parse(fs.readFileSync("data/cams.json","utf8")).cams)old[c.id]=c;}catch(e){}
  const now=new Date().toISOString(),out=[],log=[];
  // one search per query, shared by the cams that use it
  const qs={};for(const c of list)if(c.yt)(qs[c.yt.q]=qs[c.yt.q]||[]).push(c);
  const found={};let searchOk=0;
  for(const q of Object.keys(qs)){const r=await ytSearch(q);if(r.ok)searchOk++;for(const it of r.items)found[it.id]=found[it.id]||it;await sleep(2500);}
  for(const c of list){const o=old[c.id]||{};const base={id:c.id,n:c.n,area:c.area,lat:c.lat,lng:c.lng,by:c.by,faces:c.faces||undefined};let r=null;
    try{
    if(c.yt){const re=new RegExp(c.yt.title,"i");const hit=Object.values(found).find(it=>it.ch===c.yt.ch&&re.test(it.title));
      if(hit&&await embeddable(hit.id))r={t:"yt",v:hit.id,live:true};
      else if(hit)r={t:"yt",v:null,live:false,note:"owner turned off embedding"};
      else r={t:"yt",v:o.v||null,live:false};
      if(!searchOk&&o.t)r=Object.assign({},o,{t:"yt"});}  // YouTube search failed this time: keep what we knew
    else if(c.oz){const s=await get(`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${c.oz}`,true);const ok=s.s===200&&/image/.test(s.type)&&s.b.length>5000;
      const h=ok?md5(s.b):null;
      // the player starts with this call: 200 = it will play on our site, 404 = the camera isn't streaming,
      // 403 = the owner only lets it play on their own website (those cams are left out)
      const ses=await get(`https://relay.ozolio.com/ses.api?cmd=init&oid=${c.oz}&ver=5&channel=${c.oz.startsWith("EMB")?-1:0}&control=0&document=${encodeURIComponent(SITE)}`);
      let streams=false;try{streams=ses.s===200&&(JSON.parse(ses.t).outputs||[]).some(x=>x.idle!=="1"&&/M3U8/.test(x.formats||""));}catch(e){}
      if(ses.s===403){log.push(c.id+": owner only lets it play on their own site, left out");continue;}
      // a camera that's down keeps serving the same picture; a working one never repeats two hours apart
      r={t:"oz",oid:c.oz,emb:c.emb||undefined,live:ok&&(streams||ses.s===0)&&!(o.hash&&o.hash===h&&o.hashAt&&Date.now()-Date.parse(o.hashAt)>60*60e3),hash:h,hashAt:o.hash===h?o.hashAt||now:now};
      if(!streams&&ses.s)r.note="not streaming ("+ses.s+")";}
    else if(c.img){const s=await get(c.img,true);const ok=s.s===200&&/image/.test(s.type)&&s.b.length>5000;const age=s.lm?Date.now()-Date.parse(s.lm):null;
      r={t:"img",img:c.img,live:ok&&(age==null||age<3*3600e3),every:c.every||undefined};}
    }catch(e){r=Object.assign({},o);log.push(c.id+" error "+e);}
    const row=Object.assign(base,r);row.since=o.live===row.live&&o.since?o.since:now;out.push(row);log.push(`${c.id}: ${row.live?"live":"offline"}${row.v?" "+row.v:""}${row.note?" ("+row.note+")":""}`);}
  console.log(log.join("\n"));console.log("YouTube searches ok:",searchOk,"of",Object.keys(qs).length);
  // write only when something changed (live or not, the stream, the cam list), so the site isn't redeployed for nothing
  const key=a=>JSON.stringify(a.map(x=>Object.assign({},x,{hash:undefined,hashAt:undefined,since:undefined})));
  let prev=null;try{prev=JSON.parse(fs.readFileSync("data/cams.json","utf8"));}catch(e){}
  const changedHash=prev&&out.some(x=>x.t==="oz"&&old[x.id]&&old[x.id].hash!==x.hash);
  if(prev&&key(prev.cams)===key(out)&&!(changedHash&&Date.now()-Date.parse(prev.updated)>6*3600e3)){console.log("no change");return;}
  fs.writeFileSync("data/cams.json",JSON.stringify({updated:now,cams:out})+"\n");console.log("wrote",out.length,"cams,",out.filter(x=>x.live).length,"live");
})();
