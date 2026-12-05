// One-off checks (GitHub Actions): more Texas cams on Ozolio (Saltwater Recon, Ozolio's public directory)
// and map positions for the Galveston seawall cams. Writes tests/fixtures/probe16/*.
const fs=require("fs");const D="tests/fixtures/probe16";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",Accept:"text/html,*/*"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sum={pages:{},oids:{},geo:{}};
const get=async(n,u,h)=>{try{const r=await fetch(u,{headers:Object.assign({},H,h||{})});const b=Buffer.from(await r.arrayBuffer());if(n)fs.writeFileSync(D+"/"+n,b.subarray(0,600000));return {s:r.status,t:b.toString("utf8"),type:r.headers.get("content-type")};}catch(e){return {s:0,t:"",err:String(e)};}};
const strip=t=>t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ");
(async()=>{
  const start=["https://www.saltwater-recon.com/","https://www.saltwater-recon.com/cams/","https://www.saltwater-recon.com/free-cams/","https://www.saltwater-recon.com/webcams/",
    "https://www.ozolio.com/explore/?s=texas","https://www.ozolio.com/explore/?s=galveston","https://www.ozolio.com/explore/?s=port+aransas","https://www.ozolio.com/explore/?s=surfside","https://www.ozolio.com/explore/?s=padre","https://www.ozolio.com/explore/?s=bolivar","https://www.ozolio.com/explore/?s=corpus+christi"];
  const more=new Set();
  for(const [i,u] of start.entries()){const r=await get(`p${i}.html`,u);const oids=[...new Set([...r.t.matchAll(/((?:EMB|CID)_[A-Z]{4}[0-9A-F]{8})/g)].map(m=>m[1]))];
    const links=[...new Set([...r.t.matchAll(/href="(https:\/\/www\.(?:saltwater-recon|ozolio)\.com\/[^"#?]*(?:cam|explore\/[A-Z]{4}\d+)[^"#?]*)"/gi)].map(m=>m[1]))].slice(0,60);
    sum.pages[u]={s:r.s,oids,links,title:(r.t.match(/<title>([^<]*)/)||[])[1]};links.forEach(l=>more.add(l));oids.forEach(o=>sum.oids[o]=sum.oids[o]||{from:u});await sleep(800);}
  let n=0;for(const u of more){if(n++>40)break;const r=await get(null,u);const oids=[...new Set([...r.t.matchAll(/((?:EMB|CID)_[A-Z]{4}[0-9A-F]{8})/g)].map(m=>m[1]))];
    const txt=strip(r.t);sum.pages[u]={s:r.s,oids,title:(r.t.match(/<title>([^<]*)/)||[])[1],text:txt.slice(0,300)};oids.forEach(o=>sum.oids[o]=sum.oids[o]||{from:u});await sleep(600);}
  for(const o of Object.keys(sum.oids).slice(0,60)){const f=await get(null,`https://relay.ozolio.com/pub.cgi?cmd=iframe&oid=${o}&app_mode=view`);sum.oids[o].name=(f.t.match(/<title>([^<]*)/)||[])[1]||null;
    const s=await get(`snap-${o}.jpg`,`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${o}`);sum.oids[o].snap=s.s+" "+s.type;await sleep(300);}
  for(const q of ["7300 Seawall Boulevard, Galveston, TX","2800 Seawall Boulevard, Galveston, TX","6100 Seawall Boulevard, Galveston, TX","4222 Seawall Boulevard, Galveston, TX","East Beach, Galveston","R. A. Apffel Park, Galveston","2215 Seawall Boulevard, Galveston, TX"]){
    const r=await get(null,"https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=us&q="+encodeURIComponent(q),{"User-Agent":"TexBite (github.com/Risky1313/texbite)"});
    try{sum.geo[q]=JSON.parse(r.t).map(x=>({lat:+x.lat,lng:+x.lon,name:x.display_name.slice(0,120),type:x.type}));}catch(e){sum.geo[q]={err:r.s};}await sleep(1200);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum.oids,null,1).slice(0,5000));
})();
