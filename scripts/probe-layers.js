// One-off checks (GitHub Actions): raw NCEI depth values as float TIFF tiles, so the app can draw
// labeled depth lines itself. Writes tests/fixtures/probe5/*.
const fs=require("fs");const D="tests/fixtures/probe5";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Origin:"https://risky1313.github.io",Accept:"*/*"};
const NCEI="https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer";
const tb=(x,y,z)=>{y=2**z-y-1;const r=(2*Math.PI*6378137/256)/2**z,m=(px,py)=>[px*r-Math.PI*6378137,py*r-Math.PI*6378137];const a=m(x*256,y*256),b=m((x+1)*256,(y+1)*256);return [a[0],a[1],b[0],b[1]].join(",");};
const tx=(lng,z)=>Math.floor((lng+180)/360*2**z),ty=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z);};
const tile=(lat,lng,z)=>tb(tx(lng,z),ty(lat,z),z);
const base=(bb,extra)=>`${NCEI}/exportImage?bbox=${bb}&bboxSR=3857&imageSR=3857&size=256,256&pixelType=F32&interpolation=RSP_BilinearInterpolation&${extra}`;
const pa=tile(27.828,-97.062,15),bh=tile(27.59,-97.215,15),jt=tile(27.835,-97.045,16);
const U={
  "glyphs-0-255.pbf":"https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf",
  "pa15-none.tif":base(pa,"format=tiff&compression=None&f=image"),
  "pa15-lz77.tif":base(pa,"format=tiff&compression=LZ77&f=image"),
  "pa15-lerc.lerc":base(pa,"format=lerc&f=image"),
  "pa15-bip.bin":base(pa,"format=bip&f=image"),
  "pa15-json.json":base(pa,"format=tiff&compression=None&f=json"),
  "bh15-none.tif":base(bh,"format=tiff&compression=None&f=image"),
  "jt16-none.tif":base(jt,"format=tiff&compression=None&f=image"),
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(U)){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));}catch(e){sum[n]={err:String(e)};}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
