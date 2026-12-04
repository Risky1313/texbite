// One-off checks (GitHub Actions): NWS marine forecasts for Texas bays and Gulf waters, for the boat/kayak feature.
// Writes tests/fixtures/probe9/*.
const fs=require("fs");const D="tests/fixtures/probe9";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"application/geo+json,application/ld+json,*/*"};
(async()=>{const sum={};
  const get=async(n,u)=>{try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));return b;}catch(e){sum[n]={err:String(e),url:u};return null;}};
  for(const z of ["GMZ231","GMZ250","GMZ270","GMZ335","GMZ130"])await get(`zone-${z}-forecast.json`,`https://api.weather.gov/zones/forecast/${z}/forecast`);
  await get("zone-GMZ231.json","https://api.weather.gov/zones/forecast/GMZ231");
  await get("zones-marine-tx.json","https://api.weather.gov/zones?type=coastal&area=GM&include_geometry=false");
  for(const o of ["CRP","HGX","BRO","LCH"]){const l=await get(`cwf-${o}-list.json`,"https://api.weather.gov/products/types/CWF/locations/"+o);
    try{const id=JSON.parse(l)["@graph"][0].id;await get(`cwf-${o}.json`,"https://api.weather.gov/products/"+id);}catch(e){sum["cwf-"+o]={err:String(e)};}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1).slice(0,5000));
})();
