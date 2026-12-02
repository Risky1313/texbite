// Lake depth lines from Texas Water Development Board lake surveys (GitHub Actions, needs gdal-bin).
// For each surveyed lake that TexBite lists (data/lakes.json), download the newest survey's
// Shapefiles.zip, take the depth contour lines (elevations, in feet above sea level), turn them
// into simplified map lines and save data/lakedepth/<id>.json plus data/lakedepth/index.json.
// The app works out depth = today's lake level (TWDB daily) minus the contour's elevation.
// The zips are large (Travis is 1.8 GB), so each run does a few lakes and picks up where it left off.
// Env: LAKES="Travis,AlanHenry" to do only those, MAX=4 lakes per run, REDO=1 to rebuild done ones.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const BASE="https://www.twdb.texas.gov/surfacewater/surveys/completed/";
const OUT="data/lakedepth",TMP="/tmp/lakedepth";
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sh=(cmd,args,o)=>execFileSync(cmd,args,Object.assign({encoding:"utf8",maxBuffer:1<<28},o||{}));
const norm=s=>s.toLowerCase().replace(/\b(lake|reservoir|res)\b/g,"").replace(/[^a-z]/g,"");
const started=Date.now(),BUDGET=(+process.env.MINUTES||300)*60e3;

async function surveys(){
  const r=await fetch(BASE,{headers:UA});if(!r.ok)throw new Error("TWDB list "+r.status);const html=await r.text();
  const by={};
  for(const m of html.matchAll(/files\/([A-Za-z0-9_]+)\/(\d{4}-\d{2})\/((?:[^"\/]+\/)?)([^"\/]*Shapefiles[^"\/]*\.zip)/g)){
    const [ ,lake,date,sub,zip]=m;if(/recalc/i.test(sub))continue;
    if(!by[lake]||by[lake].date<date)by[lake]={lake,date,url:BASE+"files/"+lake+"/"+date+"/"+sub+zip};}
  return Object.values(by);
}
// Contour shapefiles in a survey zip: "<name>_<n>ftcont..." where n is the spacing in feet (1 to 20).
// Skips land/lidar contours and single-elevation outlines like "Travis19_681ftcont".
function pickContours(list){
  const shp=list.filter(n=>/\.shp$/i.test(n)&&/cont/i.test(n)&&!/land|lidar|_edi_/i.test(n));
  // Newer surveys: "Travis19_3ftcont…"; older ones: "Murvaul_cont_2", "Phantom_cont2", "Medina_cont5" (spacing in feet)
  const withStep=shp.filter(n=>!/poly/i.test(n)).map(n=>{const b=path.basename(n);const m=b.match(/(\d+(?:p\d+)?)ft_?cont/i)||b.match(/cont_?(\d+)(?:\.shp)$/i);return {n,step:m?parseFloat(m[1].replace("p",".")):null};})
    .filter(x=>x.step&&x.step<=20);
  if(!withStep.length)return {files:[],step:null};
  const step=Math.min(...withStep.map(x=>x.step));
  return {files:withStep.filter(x=>x.step===step).map(x=>x.n),step};
}
function elevField(shp){const info=sh("ogrinfo",["-so","-al",shp]);
  const fields=[...info.matchAll(/^(\w+): (Real|Integer|Integer64)/gm)].map(m=>m[1]);
  return fields.find(f=>/^(contour|elev|elevation|elev_ft|cont|z)$/i.test(f))||fields.find(f=>/cont|elev/i.test(f))||null;}

async function doLake(s,lk){
  fs.rmSync(TMP,{recursive:true,force:true});fs.mkdirSync(TMP,{recursive:true});
  const zip=TMP+"/s.zip";console.log("download",s.url);
  sh("curl",["-sSL","--fail","--retry","3","-A",UA["User-Agent"],"-o",zip,s.url],{stdio:"inherit"});
  const list=sh("unzip",["-Z1",zip]).split("\n").filter(Boolean);
  const {files,step}=pickContours(list);
  if(!files.length){console.log("  no contour lines in",s.lake,list.filter(n=>/\.shp$/i.test(n)).join(", "));return {skip:"no contours"};}
  const parts=files.flatMap(f=>{const b=f.replace(/\.shp$/i,"");return list.filter(n=>n.startsWith(b+".")&&/\.(shp|shx|dbf|prj)$/i.test(n));});
  sh("unzip",["-o","-j",zip,...parts,"-d",TMP]);fs.rmSync(zip);
  // Keep a line every 5 or 6 ft or so (every second 3 ft contour) so the map stays readable and small
  let every=step*Math.max(1,Math.round(5/step));
  let field=null;const shps=files.map(f=>TMP+"/"+path.basename(f));
  // Phones load these, so keep each lake under about 2.5 MB: simplify harder, then thin to 10 ft lines if needed
  const build=(tol,ev,minPts)=>{const feats=[];
    for(const shp of shps){field=field||elevField(shp);if(!field){console.log("  no elevation field in",shp);continue;}
      const out=shp.replace(/\.shp$/i,".geojson");fs.rmSync(out,{force:true});
      // Simplify in the survey's own units (State Plane feet), then to WGS84
      sh("ogr2ogr",["-f","GeoJSON","-t_srs","EPSG:4326","-simplify",String(tol),"-select",field,"-lco","COORDINATE_PRECISION=5",out,shp]);
      const gj=JSON.parse(fs.readFileSync(out,"utf8"));fs.rmSync(out);
      for(const x of gj.features){const e=+x.properties[field];if(!isFinite(e)||!x.geometry)continue;
        if(Math.abs((e/ev)-Math.round(e/ev))>0.01)continue;
        const g=x.geometry,lines=g.type==="MultiLineString"?g.coordinates:g.type==="LineString"?[g.coordinates]:[];
        const keep=lines.filter(l=>l.length>=minPts);if(!keep.length)continue;
        feats.push({type:"Feature",properties:{e:Math.round(e*10)/10},geometry:keep.length===1?{type:"LineString",coordinates:keep[0]}:{type:"MultiLineString",coordinates:keep}});}}
    return feats;};
  let feats=[];
  for(const [tol,ev,minPts] of [[15,every,3],[40,every,5],[60,Math.max(every,10),6],[100,Math.max(every,10),8]]){
    feats=build(tol,ev,minPts);const mb=JSON.stringify(feats).length/1e6;console.log(`  try ${tol} ft / every ${ev} ft: ${mb.toFixed(1)} MB`);every=ev;if(mb<=2.5)break;}
  if(!feats.length)return {skip:"no lines kept"};
  let b=[180,90,-180,-90];feats.forEach(f=>(f.geometry.type==="LineString"?[f.geometry.coordinates]:f.geometry.coordinates).forEach(l=>l.forEach(([x,y])=>{b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];})));
  const id=norm(s.lake),file=id+".json";
  fs.writeFileSync(OUT+"/"+file,JSON.stringify({type:"FeatureCollection",features:feats}));
  const mb=fs.statSync(OUT+"/"+file).size/1e6;console.log(`  ${s.lake}: ${feats.length} lines every ${every} ft, ${mb.toFixed(1)} MB`);
  return {entry:{id,lake:lk.name,file,b:b.map(v=>Math.round(v*1e4)/1e4),pool:lk.pool,year:s.date.slice(0,4),step:every,src:s.url}};
}

(async()=>{
  fs.mkdirSync(OUT,{recursive:true});
  let idx={lakes:[],skipped:{}};try{idx=JSON.parse(fs.readFileSync(OUT+"/index.json","utf8"));idx.skipped=idx.skipped||{};}catch(e){}
  const lakes=JSON.parse(fs.readFileSync("data/lakes.json","utf8")).lakes;
  const byNorm={};lakes.forEach(l=>byNorm[norm(l.name)]=l);
  const all=await surveys();console.log("TWDB surveys with shapefiles:",all.length);
  const big=s=>{try{return fs.statSync(OUT+"/"+norm(s.lake)+".json").size>2.6e6}catch(e){return false}};
  const only=(process.env.LAKES||"").split(",").map(s=>s.trim()).filter(Boolean);
  const todo=all.filter(s=>byNorm[norm(s.lake)]).filter(s=>only.length?only.includes(s.lake):true)
    .filter(s=>process.env.REDO==="1"||only.length||big(s)||!(idx.lakes.find(l=>l.id===norm(s.lake)&&l.year===s.date.slice(0,4))||idx.skipped[s.lake]===s.date+"|v2"));
  console.log("matched to TexBite lakes:",all.filter(s=>byNorm[norm(s.lake)]).length,"to do:",todo.length);
  const max=+process.env.MAX||4;let n=0;
  for(const s of todo){if(n>=max||Date.now()-started>BUDGET)break;n++;
    try{const r=await doLake(s,byNorm[norm(s.lake)]);
      if(r.entry){idx.lakes=idx.lakes.filter(l=>l.id!==r.entry.id).concat(r.entry);delete idx.skipped[s.lake];}else idx.skipped[s.lake]=s.date+"|v2";
    }catch(e){console.log("  failed",s.lake,String(e).slice(0,300));}
    idx.updated=new Date().toISOString();idx.source="Texas Water Development Board lake surveys";
    fs.writeFileSync(OUT+"/index.json",JSON.stringify(idx,null,0)+"\n");}
  fs.rmSync(TMP,{recursive:true,force:true});
  console.log("done",n,"lakes this run;",idx.lakes.length,"lakes with depth lines");
})();
