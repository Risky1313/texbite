// One-off checks (GitHub Actions): custom depth colors (feet) from NCEI, a TWDB lake survey zip,
// NWS zone lists. Writes tests/fixtures/probe4/*.
const fs=require("fs"),{execSync}=require("child_process");const D="tests/fixtures/probe4";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Origin:"https://risky1313.github.io",Accept:"*/*"};
const m=(lat,lng)=>[lng*20037508.34/180,Math.log(Math.tan((90+lat)*Math.PI/360))/(Math.PI/180)*20037508.34/180];
const bb=(lat,lng,r)=>{const [x,y]=m(lat,lng);return [x-r,y-r,x+r,y+r].join(",");};
const NCEI="https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer";
const FT=0.3048,breaks=[0,3,6,10,15,20,30,50,100,10000];
const ranges=[],outs=[];for(let i=0;i<breaks.length-1;i++){ranges.push(-breaks[i+1]*FT,-breaks[i]*FT);outs.push(i+1);}
const colors=[[173,232,244],[128,208,232],[84,180,220],[50,150,205],[30,118,186],[22,90,160],[17,66,130],[12,44,96],[8,28,66]];
const rule={rasterFunction:"Colormap",rasterFunctionArguments:{Colormap:colors.map((c,i)=>[i+1,...c]),
  Raster:{rasterFunction:"Remap",rasterFunctionArguments:{InputRanges:ranges,OutputValues:outs,NoDataRanges:[0,100000],AllowUnmatched:false}}},variableName:"Raster"};
const U={
  "depth-bh.png":NCEI+`/exportImage?bbox=${bb(27.58,-97.214,1200)}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&f=image&renderingRule=${encodeURIComponent(JSON.stringify(rule))}`,
  "depth-pa.png":NCEI+`/exportImage?bbox=${bb(27.835,-97.045,2400)}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&f=image&renderingRule=${encodeURIComponent(JSON.stringify(rule))}`,
  "depth-bh-err.json":NCEI+`/exportImage?bbox=${bb(27.58,-97.214,1200)}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&f=json&renderingRule=${encodeURIComponent(JSON.stringify(rule))}`,
  "zones-forecast.json":"https://api.weather.gov/zones?area=TX&type=forecast",
  "zones-county.json":"https://api.weather.gov/zones?area=TX&type=county",
  "zones-marine.json":"https://api.weather.gov/zones?type=coastal&area=GM",
  "commons-flounder.json":"https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=Paralichthys%20lethostigma&gsrlimit=10&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600",
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(U)){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),bytes:b.length};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));}catch(e){sum[n]={err:String(e)};}}
  try{const r=await fetch("https://www.twdb.texas.gov/surfacewater/surveys/completed/files/Travis/2019-11/Shapefiles.zip",{headers:H});
    const b=Buffer.from(await r.arrayBuffer());sum.twdbZip={status:r.status,bytes:b.length};fs.writeFileSync("/tmp/t.zip",b);
    sum.twdbList=execSync("unzip -l /tmp/t.zip").toString().slice(0,4000);
    execSync("mkdir -p /tmp/t && cd /tmp/t && unzip -o -q /tmp/t.zip");
    sum.prj=execSync("cat /tmp/t/**/*.prj /tmp/t/*.prj 2>/dev/null | head -c 1500 || true",{shell:"/bin/bash"}).toString();
  }catch(e){sum.twdbErr=String(e);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
