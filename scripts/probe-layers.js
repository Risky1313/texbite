// One-off checks (GitHub Actions): Visit Galveston (Galveston Island Park Board) webcams on Ozolio.
// Writes tests/fixtures/probe15/*.
const fs=require("fs");const D="tests/fixtures/probe15";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",Accept:"text/html,*/*"};
const sum={};
const get=async(n,u)=>{try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());sum[n]={status:r.status,type:r.headers.get("content-type"),xfo:r.headers.get("x-frame-options"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,600000));return b.toString("utf8");}catch(e){sum[n]={err:String(e),url:u};return "";}};
(async()=>{
  const idx=await get("vg-index.html","https://www.visitgalveston.com/webcams/");
  const pages=[...new Set([...idx.matchAll(/href="((?:https:\/\/www\.visitgalveston\.com)?\/webcams\/[\w-]+\/?)"/g)].map(m=>m[1].replace(/^\//,"https://www.visitgalveston.com/")))];
  sum.pages=pages;const cams={};
  for(const [i,u] of pages.slice(0,20).entries()){const t=await get(`vg-${i}.html`,u);
    const oids=[...new Set([...t.matchAll(/oid=((?:EMB|CID)_\w+)/g)].map(m=>m[1]))];
    const txt=t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ");
    cams[u]={oids,title:(t.match(/<title>([^<]*)/)||[])[1],live:(txt.match(/Get a live look[^.]*\./)||[])[0]||null,yt:[...new Set([...t.matchAll(/(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/)([\w-]{11})/g)].map(m=>m[1]))],
      img:(t.match(/property="og:image" content="([^"]+)"/)||[])[1]||null,embeds:[...new Set([...t.matchAll(/<iframe[^>]+src="([^"]+)"/g)].map(m=>m[1]))].slice(0,5)};
    for(const oid of oids){await get(`oz-${oid}-iframe.html`,`https://relay.ozolio.com/pub.cgi?cmd=iframe&oid=${oid}&app_mode=view`);
      await get(`oz-${oid}-embed.js`,`https://relay.ozolio.com/pub.api?cmd=embed&oid=${oid}`);await get(`oz-${oid}-snap.jpg`,`https://relay.ozolio.com/pub.cgi?cmd=snap&oid=${oid}`);}}
  sum.cams=cams;fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(cams,null,1).slice(0,6000));
})();
