// One-off check (GitHub Actions), probe20: Texas lakes and rivers, part 2.
// TPWD map layers (Lakes, fish habitat structures, river access, paddling trails, state park public areas),
// lake-specific limits (fishregs2.php), lake records, community fishing lakes, Neighborhood Fishin',
// small-lake stocking list, and a light OpenStreetMap check for Lake Casa Blanca's outline.
const fs=require("fs");const D="tests/fixtures/probe20";fs.mkdirSync(D,{recursive:true});
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sum={};
async function get(n,u,opt){for(let i=0;i<2;i++){try{const r=await fetch(u,Object.assign({headers:UA},opt||{}));const t=await r.text();if(n)fs.writeFileSync(D+"/"+n,t.slice(0,4000000));return {s:r.status,t};}catch(e){await sleep(2000);if(i)return {s:0,t:"",err:String(e)+" "+String(e.cause||"")};}}}
const clean=s=>String(s||"").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
const after=(t,k,n)=>{const i=t.indexOf(k);return i<0?t.slice(-(n||2000)):t.slice(i,i+(n||2000));};
const AG="https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/";
(async()=>{
  // TPWD AGOL layers: fields, count, a sample, and what's around Lake Casa Blanca
  for(const s of ["Lakes","Texas_Fish_Habitat_Structures_20221206","Texas_Paddling_Trails_Feature_Layer","Texas_Paddling_Trails_Waterbodies","Texas_State_Parks_Public_Areas","Texas_State_Parks_Headquarters__Access_Points","Native_Fish_Conservation_Areas_(v2026)"]){
    const m=await get(null,AG+encodeURIComponent(s)+"/FeatureServer?f=json");let j={};try{j=JSON.parse(m.t)}catch(e){}
    sum[s]={s:m.s,layers:(j.layers||[]).map(l=>l.id+" "+l.name)};
    for(const l of (j.layers||[]).slice(0,4)){const b=AG+encodeURIComponent(s)+"/FeatureServer/"+l.id;
      const meta=await get(null,b+"?f=json");let mj={};try{mj=JSON.parse(meta.t)}catch(e){}
      const cnt=await get(null,b+"/query?where=1%3D1&returnCountOnly=true&f=json");
      const smp=await get(`${s.slice(0,30)}-${l.id}-sample.json`,b+"/query?where=1%3D1&outFields=*&resultRecordCount=3&outSR=4326&f=json");
      const near=await get(`${s.slice(0,30)}-${l.id}-laredo.json`,b+"/query?geometry=-99.60,27.40,-99.30,27.65&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json");
      let nn=null;try{nn=JSON.parse(near.t).features.map(f=>f.attributes)}catch(e){}
      sum[s]["layer"+l.id]={name:l.name,geom:mj.geometryType,fields:(mj.fields||[]).map(f=>f.name),count:cnt.t.slice(0,80),sample:smp.t.slice(0,1500),laredo:nn&&nn.slice(0,6)};await sleep(300);}}
  // river access sites (all) and segments count
  const ra=await get("raca-points.json","https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer/0/query?where=1%3D1&outFields=*&f=json");try{const j=JSON.parse(ra.t);sum.raca={n:j.features.length,sample:j.features.slice(0,3).map(f=>f.attributes)};}catch(e){sum.raca={s:ra.s};}
  // lake-specific limits and records for Casa Blanca (0149), Falcon (0278), Amistad (0014), and the CFL list
  for(const [n,u] of [["regs-cb","https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0149"],["regs-falcon","https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0278"],
    ["regs-amistad","https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0014"],["records-cb","https://tpwd.texas.gov/fishboat/fish/action/waterecords.php?WB_code=0149"],
    ["cfl5","https://tpwd.texas.gov/fishboat/fish/recreational/lakes/cfl.phtml?r=5"],["cfl","https://tpwd.texas.gov/fishboat/fish/recreational/lakes/cfl.phtml"],
    ["nf","https://tpwd.texas.gov/fishboat/fish/programs/neighborhood-fishin/"],["stock-small","https://tpwd.texas.gov/fishboat/fish/management/stocking/fishstock_smallwater.phtml"],
    ["stock-major","https://tpwd.texas.gov/fishboat/fish/management/stocking/fishstock_water.phtml"],["regs-statewide","https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/bag-length-limits"],
    ["regs-exc2","https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/exceptions-to-statewide-limits/"],["regs-fw","https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/"],
    ["lake-fork","https://tpwd.texas.gov/fishboat/fish/recreational/lakes/fork/"],["access-fork","https://tpwd.texas.gov/fishboat/fish/recreational/lakes/fork/access.phtml"],["access-falcon","https://tpwd.texas.gov/fishboat/fish/recreational/lakes/falcon/access.phtml"]]){
    const r=await get(n+".html",u);const t=clean(r.t);sum[n]={s:r.s,len:r.t.length,text:after(t,"Español",3500).slice(8),links:[...new Set([...r.t.matchAll(/href="([^"#]+)"/gi)].map(m=>m[1]))].filter(x=>/regs|water=|WB_code|cfl|neighbor|lakes\/[a-z_]+|stock|exception/i.test(x)).slice(0,60)};await sleep(700);}
  // OpenStreetMap: Lake Casa Blanca's outline only (light query)
  const q=`[out:json][timeout:60];(way["natural"="water"](27.50,-99.48,27.58,-99.40);relation["natural"="water"](27.50,-99.48,27.58,-99.40););out tags bb;`;
  for(const ep of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"]){
    const ov=await get(null,ep,{method:"POST",body:"data="+encodeURIComponent(q),headers:Object.assign({"Content-Type":"application/x-www-form-urlencoded"},UA)});
    sum["osm "+ep]={s:ov.s,err:ov.err,t:ov.t.slice(0,1200)};if(ov.s===200)break;}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum).slice(0,2000));
})();
