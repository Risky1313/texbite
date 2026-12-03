// One-off checks (GitHub Actions): USACE eHydro channel surveys near the Texas coast.
// Writes tests/fixtures/probe7/*.
const fs=require("fs");const {execFileSync}=require("child_process");const D="tests/fixtures/probe7";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"*/*"};
const SVC="https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/eHydro_Survey_Data/FeatureServer/0";
const geo=encodeURIComponent(JSON.stringify({xmin:-97.3,ymin:27.75,xmax:-96.95,ymax:27.95,spatialReference:{wkid:4326}}));
const U={
  "svc.json":SVC+"?f=json",
  "pa-surveys.json":SVC+`/query?where=1%3D1&geometry=${geo}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&orderByFields=surveydateend%20DESC&resultRecordCount=20&f=json`,
  "tx-count.json":SVC+`/query?where=usacedistrictcode%3D%27SWG%27&returnCountOnly=true&f=json`,
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(U)){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));}catch(e){sum[n]={err:String(e)};}}
  // download the newest Port Aransas survey zip and list it
  try{const j=JSON.parse(fs.readFileSync(D+"/pa-surveys.json","utf8"));const f=(j.features||[]).map(x=>x.attributes).find(a=>a.sourcedatalocation||a.SOURCEDATALOCATION);
    const url=f&&(f.sourcedatalocation||f.SOURCEDATALOCATION);sum.zipUrl=url;
    if(url){execFileSync("curl",["-sSL","--fail","-o","/tmp/s.zip",url]);sum.zipBytes=fs.statSync("/tmp/s.zip").size;
      const list=execFileSync("unzip",["-l","/tmp/s.zip"],{encoding:"utf8"});fs.writeFileSync(D+"/zip-list.txt",list);
      try{execFileSync("unzip",["-o","/tmp/s.zip","-d","/tmp/s"]);const gdb=execFileSync("bash",["-c","find /tmp/s -iname '*.gdb' -o -iname '*.shp' -o -iname '*.xyz' -o -iname '*.XYZ' | head -40"],{encoding:"utf8"});fs.writeFileSync(D+"/zip-files.txt",gdb);
        const g=gdb.split("\n").find(x=>/\.gdb$/i.test(x));if(g){fs.writeFileSync(D+"/gdb-info.txt",execFileSync("ogrinfo",["-so",g],{encoding:"utf8"}));
          for(const l of ["ElevationContour_ALL","SurveyPoint","SurveyPointHD"]){try{fs.writeFileSync(D+`/gdb-${l}.txt`,execFileSync("ogrinfo",["-so",g,l],{encoding:"utf8"})+"\n"+execFileSync("ogrinfo",["-fid","1",g,l],{encoding:"utf8"}).slice(0,4000));}catch(e){}}}
      }catch(e){sum.unzipErr=String(e).slice(0,300);}}}catch(e){sum.zipErr=String(e).slice(0,300);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
