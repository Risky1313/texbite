// One-off check (GitHub Actions), probe21: rivers. TPWD "Streams" layer, state park fishing piers,
// TPWD river fishing pages, and USGS flow statistics (how high or low a river is for the time of year).
const fs=require("fs");const D="tests/fixtures/probe21";fs.mkdirSync(D,{recursive:true});
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sum={};
async function get(n,u,opt){for(let i=0;i<2;i++){try{const r=await fetch(u,Object.assign({headers:UA},opt||{}));const t=await r.text();if(n)fs.writeFileSync(D+"/"+n,t.slice(0,3000000));return {s:r.status,t};}catch(e){await sleep(2000);if(i)return {s:0,t:"",err:String(e)+" "+String(e.cause||"")};}}}
const J=t=>{try{return JSON.parse(t)}catch(e){return null}};
const AG="https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/";
(async()=>{
  // TPWD Streams layer: what is it, how big, does it have river names
  const m=J((await get(null,AG+"Streams/FeatureServer?f=json")).t)||{};sum.streams={layers:(m.layers||[]).map(l=>l.id+" "+l.name)};
  for(const l of (m.layers||[]).slice(0,3)){const b=AG+"Streams/FeatureServer/"+l.id;const mj=J((await get(null,b+"?f=json")).t)||{};
    const cnt=(await get(null,b+"/query?where=1%3D1&returnCountOnly=true&f=json")).t;
    const smp=await get(`streams-${l.id}-sample.json`,b+"/query?where=1%3D1&outFields=*&resultRecordCount=5&outSR=4326&maxAllowableOffset=0.001&f=json");
    const near=J((await get(`streams-${l.id}-laredo.json`,b+"/query?geometry=-99.60,27.40,-99.30,27.65&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json")).t);
    sum.streams["layer"+l.id]={name:l.name,geom:mj.geometryType,fields:(mj.fields||[]).map(f=>f.name+":"+f.type),maxRec:mj.maxRecordCount,count:cnt.slice(0,100),sample:smp.t.slice(0,1200),laredo:near&&near.features&&near.features.slice(0,8).map(f=>f.attributes)};}
  // state park structures and points of interest that are about fishing
  for(const id of [1,4]){const b=AG+"Texas_State_Parks_Public_Areas/FeatureServer/"+id;
    const dv=J((await get(null,b+"/query?where=1%3D1&outFields=Descriptor&returnDistinctValues=true&returnGeometry=false&f=json")).t);
    const mj=J((await get(null,b+"?f=json")).t)||{};
    const fish=J((await get(`parks-${id}-fish.json`,b+"/query?where="+encodeURIComponent("Descriptor LIKE '%Fish%' OR Descriptor LIKE '%Pier%' OR Descriptor LIKE '%Boat%' OR Descriptor LIKE '%Dock%'")+"&outFields=*&outSR=4326&f=json")).t);
    sum["parks"+id]={fields:(mj.fields||[]).map(f=>f.name),descriptors:dv&&dv.features&&dv.features.map(f=>f.attributes.Descriptor),fish:fish&&fish.features&&fish.features.length,fishSample:fish&&fish.features&&fish.features.slice(0,4).map(f=>[f.attributes,f.geometry])};}
  // TPWD river pages
  for(const [n,u] of [["wheretofish","https://tpwd.texas.gov/fishboat/fish/recreational/wheretofish/"],["rivers","https://tpwd.texas.gov/fishboat/fish/recreational/rivers/"],["riverguide","https://tpwd.texas.gov/fishboat/fish/recreational/rivers/riverguide.phtml"]]){
    const r=await get(n+".html",u);sum[n]={s:r.s,len:r.t.length,links:[...new Set([...r.t.matchAll(/href="([^"#]+)"/gi)].map(m=>m[1]))].filter(x=>/river|stream|creek|lakes|fish\/recreational/i.test(x)).slice(0,80)};await sleep(600);}
  // USGS daily flow statistics for all Texas stream gauges (percentiles for each day of the year)
  const st=await get(null,"https://waterservices.usgs.gov/nwis/stat/?format=rdb&stateCd=tx&statReportType=daily&statTypeCd=p10,p25,p50,p75,p90&parameterCd=00060&siteType=ST&siteStatus=active");
  const lines=st.t.split("\n").filter(l=>l&&l[0]!=="#");sum.usgsStat={s:st.s,err:st.err,bytes:st.t.length,lines:lines.length,head:lines.slice(0,4),sites:new Set(lines.slice(2).map(l=>l.split("\t")[1])).size,laredo:lines.filter(l=>/\t08459000\t/.test(l)).slice(0,3),err2:st.s!==200?st.t.slice(0,600):undefined};
  if(st.s!==200){const s2=await get(null,"https://waterservices.usgs.gov/nwis/stat/?format=rdb&sites=08459000,08458995,08167500,08158000&statReportType=daily&statTypeCd=p10,p25,p50,p75,p90&parameterCd=00060");
    sum.usgsStat2={s:s2.s,bytes:s2.t.length,head:s2.t.split("\n").filter(l=>l&&l[0]!=="#").slice(0,4),err:s2.s!==200?s2.t.slice(0,600):undefined};}
  // USGS active Texas stream gauges with flow, and what's near Laredo
  const iv=J((await get(null,"https://waterservices.usgs.gov/nwis/iv/?format=json&stateCd=tx&siteType=ST&parameterCd=00060&siteStatus=active")).t);
  const ts=iv&&iv.value&&iv.value.timeSeries||[];sum.usgsIv={n:ts.length,near:ts.map(t=>({id:t.sourceInfo.siteCode[0].value,n:t.sourceInfo.siteName,g:t.sourceInfo.geoLocation.geogLocation})).filter(x=>Math.abs(x.g.latitude-27.5)<0.6&&Math.abs(x.g.longitude+99.5)<0.6)};
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum).slice(0,3000));
})();
