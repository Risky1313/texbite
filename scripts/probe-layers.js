// One-off check (GitHub Actions): list Texas state map services and test NOAA chart depth
// rendering at fishing zoom. Writes tests/fixtures/layers-probe.json (+ probe-*.png).
const fs=require("fs");
const H={Origin:"https://risky1313.github.io","User-Agent":"TexBite (github.com/Risky1313/texbite)"};
const BB14="-10560000,3418000,-10557550,3420450"; // ~z14 tile, Galveston Bay near Texas City
const BBL="-10770000,3505000,-10767550,3507450"; // Lake Travis-ish? (approx)
const ENC="https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export";
const IMG={
  enc14:`${ENC}?bbox=${BB14}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image`,
  enc14shallow:`${ENC}?bbox=${BB14}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image&display_params=${encodeURIComponent(JSON.stringify({ECDISParameters:{version:"10.9",DynamicParameters:{Parameter:[{name:"DisplayDepthUnits",value:2},{name:"TwoDepthShades",value:2},{name:"SafetyContour",value:2},{name:"ShallowContour",value:1},{name:"DeepContour",value:3},{name:"AreaSymbolizationType",value:2},{name:"DisplayCategory",value:"1,2,4"}]}}}))}`,
  nceiShade14:`https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic_hillshade/ImageServer/exportImage?bbox=${BB14}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
};
const LIST=[
  "https://tpwd.texas.gov/arcgis/rest/services/Inland?f=json",
  "https://tpwd.texas.gov/arcgis/rest/services/Coastal?f=json",
  "https://tpwd.texas.gov/arcgis/rest/services/Hosted?f=json",
  "https://tpwd.texas.gov/arcgis/rest/services/FAMS?f=json",
  "https://services.twdb.texas.gov/arcgis/rest/services/Surface?f=json",
  "https://services.twdb.texas.gov/arcgis/rest/services/Public?f=json",
  "https://services.twdb.texas.gov/arcgis/rest/services/Base?f=json",
  "https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService?f=json",
];
(async()=>{
  const out={at:new Date().toISOString(),img:{},list:{}};
  fs.mkdirSync("tests/fixtures",{recursive:true});
  for(const [k,u] of Object.entries(IMG)){try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    out.img[k]={status:r.status,type:r.headers.get("content-type"),bytes:b.length,txt:/image/.test(r.headers.get("content-type")||"")?undefined:b.toString().slice(0,400)};
    if(/image/.test(r.headers.get("content-type")||""))fs.writeFileSync("tests/fixtures/probe-"+k+".png",b);}catch(e){out.img[k]={err:String(e)};}}
  for(const u of LIST){try{const r=await fetch(u,{headers:H});const j=await r.json();
    out.list[u]=(j.services||[]).map(s=>s.name+" ("+s.type+")").concat(j.folders||[]).concat(j.serviceDescription?[String(j.serviceDescription).slice(0,300)]:[]);}catch(e){out.list[u]=String(e);}}
  fs.writeFileSync("tests/fixtures/layers-probe.json",JSON.stringify(out,null,1));
  console.log(JSON.stringify(out,null,1));
})();
