// Weekly (GitHub Actions): every public boat ramp in Texas -> data/ramps.json.
// Texas Parks and Wildlife's list of public boat ramps (fresh and salt, statewide) plus the Texas General Land
// Office's Beach and Bay Access list (coastal ramps with names, fees, parking and restrooms). Ramps already on
// OpenStreetMap (data/places.json) keep their id and name so saved catches still point at them.
const fs=require("fs");
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"application/json"};
const TPWD="https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/BoatRamps_Public/FeatureServer/0/query";
const GLO="https://services1.arcgis.com/YWG34dhJxrbxQWdF/arcgis/rest/services/Texas_Beach_and_Bay_Access_(Public)/FeatureServer/0/query";
async function all(base,fields){const out=[];
  for(let off=0;off<20000;off+=1000){
    const u=`${base}?where=1%3D1&outFields=${fields}&outSR=4326&orderByFields=OBJECTID&resultOffset=${off}&resultRecordCount=1000&f=json`;
    let j=null;for(let t=0;t<3&&!j;t++){try{const r=await fetch(u,{headers:H});if(r.ok)j=await r.json();}catch(e){}if(!j)await new Promise(r=>setTimeout(r,5000));}
    if(!j||j.error||!j.features)throw new Error("fetch failed: "+u+" "+JSON.stringify(j&&j.error));
    out.push(...j.features);if(!j.exceededTransferLimit&&j.features.length<1000)break;}
  return out;}
const miles=(a,b)=>{const R=3958.8,r=Math.PI/180,dl=(b.lat-a.lat)*r,dg=(b.lng-a.lng)*r;
  const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const SAME=0.16; // about 250 m: the same ramp in two lists
const yes=v=>v!=null&&v!==""&&!/^(no|n\/a|0|none)$/i.test(String(v).trim());
const money=v=>{const m=/\$?\s*(\d+(?:\.\d+)?)/.exec(String(v||""));if(!m)return null;const n=+m[1];return n===0?"Free":"$"+(n%1?n.toFixed(2):n);};
const tidy=s=>String(s||"").replace(/\s+/g," ").trim();
(async()=>{
  const old=fs.existsSync("data/ramps.json")?JSON.parse(fs.readFileSync("data/ramps.json","utf8")):null;
  let tp,gl;
  try{tp=await all(TPWD,"OBJECTID,TPWAID,AccessType,AccessTypeDescription");
    gl=await all(GLO,"OBJECTID,TCAPID,SiteName,AlternateSiteName,SiteType,LocationDescription,AccessType,BoatRamp,BoatRampFee,ParkingAvailable,ParkingFee,Restrooms,Lights,FishCleaning,LastUpdateDate");}
  catch(e){console.log(String(e),"- keeping the old file");return;}
  console.log("TPWD",tp.length,"GLO",gl.length);
  if(tp.length<1500){console.log("TPWD list looks short; keeping the old file");return;}
  const out=[];
  // GLO coastal sites that have a ramp
  for(const f of gl){const a=f.attributes,g=f.geometry;if(!g)continue;
    if(!(/^yes$/i.test(a.BoatRamp||"")||/ramp|launch/i.test(a.SiteType||"")))continue;
    const r={id:"g"+String(a.TCAPID||a.OBJECTID).replace(/[^\w-]/g,""),k:"ramp",n:tidy(a.SiteName)||"Boat ramp",lat:+g.y.toFixed(5),lng:+g.x.toFixed(5),src:"glo"};
    if(!/ramp|launch|landing|marina|park|harbor/i.test(r.n))r.n+=" boat ramp";
    const fee=money(a.BoatRampFee);if(fee)r.fee=fee;
    if(yes(a.ParkingAvailable)){const pf=money(a.ParkingFee);r.park=pf&&pf!=="Free"?pf:"Free";}
    if(yes(a.Restrooms))r.wc=1;if(yes(a.Lights))r.lit=1;if(yes(a.FishCleaning))r.clean=1;
    if(a.LocationDescription&&tidy(a.LocationDescription)!==r.n)r.at=tidy(a.LocationDescription).slice(0,80);
    out.push(r);}
  const glo=out.length;
  // TPWD ramps not already in the GLO list
  for(const f of tp){const a=f.attributes,g=f.geometry;if(!g||!isFinite(g.y))continue;const p={lat:+g.y.toFixed(5),lng:+g.x.toFixed(5)};
    const w=tidy(a.AccessTypeDescription),same=out.find(o=>o.src==="glo"&&miles(o,p)<SAME);
    if(same){if(w&&!same.w)same.w=w;continue;}
    out.push(Object.assign({id:"t"+String(a.TPWAID||a.OBJECTID).replace(/[^\w-]/g,""),k:"ramp",n:w?"Ramp on "+w:"Boat ramp"},p,w?{w}:{},{src:"tpwd",salt:a.AccessType==="Bay/Beach"?1:0}));}
  // OpenStreetMap ramps: keep their id and a real name; ramps only on OpenStreetMap stay too
  const pl=fs.existsSync("data/places.json")?JSON.parse(fs.readFileSync("data/places.json","utf8")).places.filter(p=>p.k==="ramp"):[];let matched=0,osmOnly=0;
  for(const o of pl){let best=null,bd=SAME;for(const r of out){if(r.osm)continue;const d=miles(r,o);if(d<bd){bd=d;best=r;}}
    if(best){matched++;best.id=o.id;best.osm=1;if(best.src==="tpwd"&&o.n&&o.n!=="Boat ramp")best.n=o.n;if(o.fee&&!best.fee)best.fee="Fee";}
    else{osmOnly++;out.push(Object.assign({},o,{src:"osm",osm:1}));}}
  const ids=new Set();for(const r of out){let id=r.id,i=2;while(ids.has(id))id=r.id+"-"+i++;r.id=id;ids.add(id);}
  out.sort((a,b)=>a.id.localeCompare(b.id));
  const counts={tpwd:tp.length,glo,osm:pl.length,osmMatched:matched,osmOnly,total:out.length};
  const body={source:"Texas Parks and Wildlife (public boat ramps), Texas General Land Office (Beach and Bay Access), © OpenStreetMap contributors",counts,ramps:out};
  if(old&&JSON.stringify(old.ramps)===JSON.stringify(out)){console.log("no change",JSON.stringify(counts));return;}
  fs.mkdirSync("data",{recursive:true});
  fs.writeFileSync("data/ramps.json",JSON.stringify(Object.assign({updated:new Date().toISOString()},body))+"\n");
  console.log("ramps",JSON.stringify(counts));
})();
