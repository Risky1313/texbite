// One-off checks (GitHub Actions): public boat ramp lists for Texas (TPWD and others on ArcGIS Online).
// Writes tests/fixtures/probe10/*.
const fs=require("fs");const D="tests/fixtures/probe10";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"application/json,*/*"};
(async()=>{const sum={};
  const get=async(n,u)=>{try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));return b;}catch(e){sum[n]={err:String(e),url:u};return null;}};
  const qs=["boat ramps texas","tpwd boat ramps","texas boat ramp","boat ramp TPWD","Texas Parks and Wildlife boat ramps","saltwater boat ramps texas"];
  const seen={};
  for(const [i,q] of qs.entries()){const b=await get(`search-${i}.json`,"https://www.arcgis.com/sharing/rest/search?f=json&num=30&q="+encodeURIComponent(q+" type:\"Feature Service\""));
    try{for(const r of JSON.parse(b).results||[])seen[r.id]={title:r.title,owner:r.owner,type:r.type,url:r.url,snippet:(r.snippet||"").slice(0,160),modified:new Date(r.modified).toISOString().slice(0,10)};}catch(e){}}
  sum.found=seen;
  // count features in the most likely ones
  for(const [id,r] of Object.entries(seen)){if(!r.url||!/ramp/i.test(r.title))continue;
    const base=/\/\d+$/.test(r.url)?r.url:r.url+"/0";const b=await get(`count-${id}.json`,base+"/query?where=1%3D1&returnCountOnly=true&f=json");
    await get(`sample-${id}.json`,base+"/query?where=1%3D1&outFields=*&resultRecordCount=3&outSR=4326&f=json");}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum.found,null,1).slice(0,6000));
})();
