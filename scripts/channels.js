// Army Corps of Engineers channel surveys (eHydro) for the Texas coast (GitHub Actions, needs gdal-bin).
// For each surveyed channel area in the Galveston District (all of the Texas coast), take the newest full
// condition survey (CS) or cross-section survey (XC) from the last 3 years, turn its depth contours
// (feet below MLLW) into simplified map lines and save data/channels/<id>.json plus data/channels/index.json.
// The app adds the live tide (above MLLW) to show depth right now, and prefers these lines over the
// general NOAA depth model inside each survey's outline. Zips are big, so each run does a few and resumes.
// Env: MAX=6 channel areas per run, ONLY="CESWG_CC_06_LQB" to do just those, REDO=1 to rebuild.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const SVC="https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/eHydro_Survey_Data/FeatureServer/0/query";
const OUT="data/channels",TMP="/tmp/ehydro",UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sh=(c,a,o)=>execFileSync(c,a,Object.assign({encoding:"utf8",maxBuffer:1<<28},o||{}));
const started=Date.now(),BUDGET=(+process.env.MINUTES||45)*60e3,MAXN=+process.env.MAX||6;
const since=Date.now()-3*365*86400e3;
async function q(params){const u=SVC+"?"+new URLSearchParams(Object.assign({f:"json"},params));for(let i=0;i<4;i++){try{const r=await fetch(u,{headers:UA});if(r.ok)return r.json();}catch(e){}await new Promise(r=>setTimeout(r,3000*(i+1)));}throw new Error("eHydro query failed");}
async function surveys(){const all=[];for(let off=0;;off+=1000){
  const j=await q({where:`usacedistrictcode='CESWG' AND surveydateend>=TIMESTAMP '${new Date(since).toISOString().slice(0,10)} 00:00:00'`,outFields:"surveyjobidpk,channelareaidfk,sdsfeaturename,surveytype,surveydateend,sourcedatalocation",
    returnGeometry:"true",outSR:"4326",maxAllowableOffset:"0.0003",geometryPrecision:"5",orderByFields:"surveydateend DESC",resultOffset:String(off),resultRecordCount:"1000"});
  const f=j.features||[];all.push(...f);if(f.length<1000||!j.exceededTransferLimit&&f.length<1000)break;}
  return all;}
function pick(all){const by={};for(const f of all){const a=f.attributes;if(!a.sourcedatalocation||!a.channelareaidfk)continue;
    const full=/^(CS|XC)$/i.test(a.surveytype);const cur=by[a.channelareaidfk];
    const better=!cur||(full&&!cur.full)||(full===cur.full&&a.surveydateend>cur.a.surveydateend);
    if(better)by[a.channelareaidfk]={a,full,g:f.geometry};}
  return Object.values(by);}
function bboxOf(rings){let b=[180,90,-180,-90];rings.forEach(r=>r.forEach(([x,y])=>{b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];}));return b.map(v=>Math.round(v*1e5)/1e5);}
async function doOne(s){
  fs.rmSync(TMP,{recursive:true,force:true});fs.mkdirSync(TMP,{recursive:true});const zip=TMP+"/s.zip";
  console.log("download",s.a.sourcedatalocation);sh("curl",["-sSL","--fail","--retry","3","-A",UA["User-Agent"],"-o",zip,s.a.sourcedatalocation],{stdio:"inherit"});
  const list=sh("unzip",["-Z1",zip]).split("\n");const gdbs=[...new Set(list.map(n=>(n.match(/^(.*?\.gdb)\//i)||[])[1]).filter(Boolean))];
  if(!gdbs.length)return {skip:"no gdb"};
  sh("unzip",["-qo",zip,...list.filter(n=>n.startsWith(gdbs[0]+"/")),"-d",TMP]);fs.rmSync(zip);const gdb=TMP+"/"+gdbs[0];
  const layers=sh("ogrinfo",["-q","-so",gdb]);const layer=["ElevationContour","ElevationContour_ALL"].find(l=>new RegExp(`: ${l} \\(`).test(layers)&&+(sh("ogrinfo",["-so",gdb,l]).match(/Feature Count: (\d+)/)||[0,0])[1]>0);
  if(!layer)return {skip:"no contours"};
  const build=(tol,step)=>{const out=TMP+"/c.geojson";fs.rmSync(out,{force:true});
    sh("ogr2ogr",["-f","GeoJSON","-t_srs","EPSG:4326","-simplify",String(tol),"-select","contourElevation","-lco","COORDINATE_PRECISION=6",out,gdb,layer]);
    const gj=JSON.parse(fs.readFileSync(out,"utf8"));const feats=[];
    for(const x of gj.features){const e=+x.properties.contourElevation;if(!isFinite(e)||e<=0||!x.geometry)continue;const r=Math.round(e);if(Math.abs(e-r)>0.05||r%step)continue;
      const g=x.geometry,ls=(g.type==="MultiLineString"?g.coordinates:[g.coordinates]).filter(l=>l.length>=3);if(!ls.length)continue;
      feats.push({type:"Feature",properties:{c:r},geometry:ls.length===1?{type:"LineString",coordinates:ls[0]}:{type:"MultiLineString",coordinates:ls}});}
    return feats;};
  let feats=[],step=1;
  for(const [tol,st] of [[2,1],[4,1],[6,2],[10,2],[15,5]]){feats=build(tol,st);step=st;const mb=JSON.stringify(feats).length/1e6;console.log(`  tol ${tol} ft, every ${st} ft: ${feats.length} lines, ${mb.toFixed(2)} MB`);if(mb<=1.5)break;}
  if(!feats.length)return {skip:"no lines"};
  const id=s.a.channelareaidfk,file=id+".json";fs.writeFileSync(OUT+"/"+file,JSON.stringify({type:"FeatureCollection",features:feats}));
  const rings=(s.g&&s.g.rings)||[];
  return {entry:{id,name:s.a.sdsfeaturename,job:s.a.surveyjobidpk,type:s.a.surveytype,date:new Date(s.a.surveydateend).toISOString().slice(0,10),file,step,b:bboxOf(rings),poly:rings}};}
(async()=>{fs.mkdirSync(OUT,{recursive:true});
  let idx={channels:[],skipped:{}};try{idx=JSON.parse(fs.readFileSync(OUT+"/index.json","utf8"));idx.skipped=idx.skipped||{};}catch(e){}
  const all=await surveys();const picks=pick(all);console.log("Texas surveys since",new Date(since).toISOString().slice(0,10),":",all.length,"channel areas:",picks.length);
  const only=(process.env.ONLY||"").split(",").filter(Boolean);
  const todo=picks.filter(s=>only.length?only.includes(s.a.channelareaidfk):true).filter(s=>process.env.REDO==="1"||only.length||
    !(idx.channels.find(c=>c.id===s.a.channelareaidfk&&c.job===s.a.surveyjobidpk)||idx.skipped[s.a.channelareaidfk]===s.a.surveyjobidpk))
    .sort((a,b)=>(b.full-a.full)||(b.a.surveydateend-a.a.surveydateend));
  console.log("to do:",todo.length);let n=0;
  for(const s of todo){if(n>=MAXN||Date.now()-started>BUDGET)break;n++;
    try{const r=await doOne(s);if(r.entry){idx.channels=idx.channels.filter(c=>c.id!==r.entry.id).concat(r.entry);delete idx.skipped[s.a.channelareaidfk];console.log(" ",r.entry.id,r.entry.name,r.entry.date,r.entry.type);}
      else{idx.skipped[s.a.channelareaidfk]=s.a.surveyjobidpk;console.log("  skipped",s.a.channelareaidfk,r.skip);}}
    catch(e){console.log("  failed",s.a.channelareaidfk,String(e).slice(0,300));}
    // drop channel areas whose newest survey is now older than 3 years
    const live=new Set(picks.map(p=>p.a.channelareaidfk));idx.channels=idx.channels.filter(c=>live.has(c.id));
    idx.updated=new Date().toISOString();idx.source="U.S. Army Corps of Engineers, Galveston District, eHydro channel surveys (depths below MLLW)";
    fs.writeFileSync(OUT+"/index.json",JSON.stringify(idx)+"\n");}
  fs.rmSync(TMP,{recursive:true,force:true});console.log("done",n,"this run;",idx.channels.length,"channel areas with lines");
})();
