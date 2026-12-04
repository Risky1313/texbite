// One-off checks (GitHub Actions): water clarity from satellite (NOAA CoastWatch ERDDAP) and
// the NWS Surf Zone Forecast for the Texas coast. Writes tests/fixtures/probe8/*.
const fs=require("fs");const D="tests/fixtures/probe8";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"*/*"};
const U={
  "pfeg-kd490.json":"https://coastwatch.pfeg.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=60&searchFor=kd490",
  "pfeg-turbidity.json":"https://coastwatch.pfeg.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=60&searchFor=turbidity",
  "cw-kd490.json":"https://coastwatch.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=60&searchFor=kd490",
  "cw-chl-gulf.json":"https://coastwatch.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=60&searchFor=kd490%20daily",
  "aoml-kd.json":"https://cwcgom.aoml.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=60&searchFor=kd490",
  "srf-crp-list.json":"https://api.weather.gov/products/types/SRF/locations/CRP",
  "srf-hgx-list.json":"https://api.weather.gov/products/types/SRF/locations/HGX",
  "srf-bro-list.json":"https://api.weather.gov/products/types/SRF/locations/BRO",
};
(async()=>{const sum={};
  const get=async(n,u)=>{try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));return b;}catch(e){sum[n]={err:String(e),url:u};return null;}};
  for(const [n,u] of Object.entries(U))await get(n,u);
  // newest Surf Zone Forecast text from each Texas office
  for(const o of ["crp","hgx","bro"]){try{const j=JSON.parse(fs.readFileSync(D+`/srf-${o}-list.json`,"utf8"));const id=j["@graph"]&&j["@graph"][0]&&j["@graph"][0].id;
    if(id)await get(`srf-${o}.json`,"https://api.weather.gov/products/"+id);}catch(e){sum["srf-"+o]={err:String(e)};}}
  // first griddap dataset that looks like daily VIIRS kd490: grab its metadata and a small Port Aransas sample
  for(const f of ["pfeg-kd490.json","cw-kd490.json","aoml-kd.json"]){try{const j=JSON.parse(fs.readFileSync(D+"/"+f,"utf8"));const cols=j.table.columnNames,rows=j.table.rows;
    const gi=cols.indexOf("griddap"),ti=cols.indexOf("Title"),di=cols.indexOf("Dataset ID");
    sum[f+":datasets"]=rows.map(r=>[r[di],r[ti],!!r[gi]]);
    const pick=rows.filter(r=>r[gi]&&/kd.?490/i.test(r[ti]+r[di])&&/daily|day/i.test(r[ti]+r[di])).slice(0,3);
    for(const r of pick){const base=r[gi];await get(`${r[di]}-das.txt`,base+".das");}}catch(e){sum[f+":parse"]=String(e);}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1).slice(0,6000));
})();
