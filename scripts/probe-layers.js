// One-off checks (GitHub Actions): TWDB lake survey files and NCEI depth colors. Writes tests/fixtures/probe3/*.
const fs=require("fs");const D="tests/fixtures/probe3";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Origin:"https://risky1313.github.io"};
const m=(lat,lng)=>[lng*20037508.34/180,Math.log(Math.tan((90+lat)*Math.PI/360))/(Math.PI/180)*20037508.34/180];
const bb=(lat,lng,r)=>{const [x,y]=m(lat,lng);return [x-r,y-r,x+r,y+r].join(",");};
const NCEI="https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer";
const rr=n=>encodeURIComponent(JSON.stringify({rasterFunction:n}));
const U={
  "twdb-completed.html":"https://www.twdb.texas.gov/surfacewater/surveys/completed/",
  "twdb-travis.html":"https://www.twdb.texas.gov/surfacewater/surveys/completed/files/Travis/2019-11/",
  "twdb-conroe.html":"https://www.twdb.texas.gov/surfacewater/surveys/completed/files/Conroe/2020-10/",
  "twdb-samples.html":"https://www.twdb.texas.gov/surfacewater/surveys/samples/index.asp",
  "ncei-bh-color.png":NCEI+`/exportImage?bbox=${bb(27.58,-97.214,1200)}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image&renderingRule=${rr("ColorHillshade")}`,
  "ncei-pa-color.png":NCEI+`/exportImage?bbox=${bb(27.835,-97.045,2400)}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image&renderingRule=${rr("ColorHillshade")}`,
  "ncei-rf-all.json":NCEI+"/rasterFunctionInfos?f=json",
  "strat-bh.png":`https://imagery.geographic.texas.gov/server/rest/services/Bathymetry/stratmap_bathy_10m/ImageServer/exportImage?bbox=${bb(27.80,-97.10,4000)}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(U)){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),bytes:b.length};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));}catch(e){sum[n]={err:String(e)};}}
  // follow the first lake folder link from the completed page to see what a survey folder holds
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
