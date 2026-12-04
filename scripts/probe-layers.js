// One-off checks (GitHub Actions): TPWD boat ramp types and the GLO Beach and Bay Access layers (names for coastal ramps).
// Writes tests/fixtures/probe11/*.
const fs=require("fs");const D="tests/fixtures/probe11";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"application/json,*/*",Origin:"https://risky1313.github.io"};
(async()=>{const sum={};
  const get=async(n,u)=>{try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length,url:u};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));return b;}catch(e){sum[n]={err:String(e),url:u};return null;}};
  const T="https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/BoatRamps_Public/FeatureServer/0";
  await get("tpwd-types.json",T+"/query?where=1%3D1&outFields=AccessType&returnDistinctValues=true&returnGeometry=false&f=json");
  await get("tpwd-coast.json",T+"/query?where=1%3D1&geometry=-97.8,25.8,-93.5,30.2&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&outSR=4326&f=json&resultRecordCount=400");
  await get("tpwd-layer.json",T+"?f=json");
  for(const [k,u] of [["glo","https://services1.arcgis.com/YWG34dhJxrbxQWdF/arcgis/rest/services/Texas_Beach_and_Bay_Access_(Public)/FeatureServer"],
    ["glo2","https://services1.arcgis.com/YWG34dhJxrbxQWdF/arcgis/rest/services/Texas_Beach_and_Bay_Access/FeatureServer"]]){
    const b=await get(k+"-svc.json",u+"?f=json");let L=[];try{L=JSON.parse(b).layers||[];}catch(e){}
    for(const l of L.slice(0,8)){await get(`${k}-L${l.id}.json`,`${u}/${l.id}?f=json`);
      await get(`${k}-L${l.id}-count.json`,`${u}/${l.id}/query?where=1%3D1&returnCountOnly=true&f=json`);
      await get(`${k}-L${l.id}-sample.json`,`${u}/${l.id}/query?where=1%3D1&outFields=*&resultRecordCount=5&outSR=4326&f=json`);}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1).slice(0,6000));
})();
