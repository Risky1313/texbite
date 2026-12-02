// Weekly (GitHub Actions): reference data the app reads from this repo.
//  data/regs.json  TPWD statewide bag and length limits, copied word for word from the Outdoor Annual,
//                  with the "Valid ... through ..." dates and the page each came from.
//  data/fish.json  a picture for each species: TPWD's own illustration (linked, credited) and a
//                  public-domain illustration saved in img/fish/ (Wikimedia Commons, mostly USFWS / Duane Raver).
//  data/zones.json NWS forecast, county and Texas marine zone outlines (simplified) so weather
//                  warnings can be drawn on the map. Rebuilt monthly.
const fs=require("fs"),path=require("path"),{execSync}=require("child_process");
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const PROBE=process.env.PROBE==="1";const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const get=async(u,type)=>{for(let i=0;i<4;i++){try{const r=await fetch(u,{headers:UA});if(r.ok)return type==="buf"?Buffer.from(await r.arrayBuffer()):type==="json"?r.json():r.text();
  console.log("HTTP",r.status,u);if(r.status>=400&&r.status<500&&r.status!==429)return null;}catch(e){console.log("fail",u,String(e));}await sleep(4000*(i+1));}return null;};
const unent=s=>s.replace(/&amp;/g,"&").replace(/&nbsp;|&#160;/g," ").replace(/&quot;/g,'"').replace(/&#39;|&rsquo;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&ndash;/g,"–").replace(/&mdash;/g,"—");
const strip=s=>unent(s.replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim();

// ---------- TPWD limits ----------
const OA="https://tpwd.texas.gov/regulations/outdoor-annual/fishing/";
function parseLimits(html,url,water){
  if(PROBE){fs.mkdirSync("tests/fixtures/tpwd",{recursive:true});fs.writeFileSync("tests/fixtures/tpwd/"+url.replace(/\/$/,"").split("/").pop()+".html",html);}
  const main=(html.match(/<main[\s\S]*?<\/main>/)||[html])[0];
  const valid=(strip(main).match(/Valid [A-Z][a-z]{2}\.? \d+, \d{4} through [A-Z][a-z]{2}\.? \d+, \d{4}/)||[""])[0];
  const out=[];
  const parts=main.split(/<h2[^>]*>/).slice(1);
  for(const part of parts){
    const name=strip(part.split("</h2>")[0]);const body=part.split("</h2>").slice(1).join("</h2>");
    if(!name||!/<dl/.test(body))continue;
    const img=(body.match(/<img[^>]+src="([^"]+)"/)||[])[1]||"";
    const dl=(body.match(/<dl[\s\S]*?<\/dl>/)||[""])[0],f={};
    const re=/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g;let mm;while((mm=re.exec(dl)))f[strip(mm[1]).replace(/:$/,"")]=strip(mm[2]);
    const after=body.split("</dl>").slice(1).join(" ").split(/<div class="print-container"|<h2|<h3|Limits and Restrictions|<\/div>/)[0];
    const notes=[...after.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(x=>strip(x[1])).filter(x=>x&&x.length>3&&!/^See .* comparison/.test(x));
    out.push({name,water,bag:f["Daily Bag"]||"",min:f["Min Length"]||f["Minimum Length"]||"",max:f["Max Length"]||f["Maximum Length"]||"",
      other:Object.fromEntries(Object.entries(f).filter(([k])=>!/^(Daily Bag|Min(imum)? Length|Max(imum)? Length)$/.test(k))),
      notes:notes.slice(0,4),img,url:url+(/freshwater/.test(url)?"#"+name.toLowerCase().replace(/[^a-z]+/g,"-"):"")});
  }
  return {valid,list:out};
}
async function regs(){
  const idx=await get(OA+"saltwater-fishing/bag-length-limits/");if(!idx)return null;
  const links=[...new Set([...idx.matchAll(/href="(https:\/\/tpwd\.texas\.gov\/regulations\/outdoor-annual\/fishing\/saltwater-fishing\/bag-length-limits\/[a-z-]+)\/?"/g)].map(m=>m[1]))];
  const species=[];let valid="";
  for(const u of links){const h=await get(u);if(!h)return null;const p=parseLimits(h,u,"salt");valid=valid||p.valid;species.push(...p.list);}
  const fu=OA+"freshwater-fishing/bag-length-limits";const fh=await get(fu);if(!fh)return null;
  const fp=parseLimits(fh,fu,"fresh");species.push(...fp.list);
  if(species.length<30){console.log("too few species parsed, keeping old file",species.length);return null;}
  return {updated:new Date().toISOString(),source:"Texas Parks and Wildlife Department, Outdoor Annual (statewide limits)",
    validSalt:valid,validFresh:fp.valid,exceptions:OA+"freshwater-fishing/exceptions-to-statewide-limits",species};
}

// ---------- fish pictures (public domain, saved here) ----------
const FISH={"Red drum (redfish)":"Sciaenops ocellatus","Spotted seatrout (speckled trout)":"Cynoscion nebulosus","Southern flounder":"Paralichthys lethostigma",
  "Black drum":"Pogonias cromis","Sheepshead":"Archosargus probatocephalus","Gafftopsail catfish":"Bagre marinus","Hardhead catfish":"Ariopsis felis",
  "Atlantic croaker":"Micropogonias undulatus","Sand seatrout (white trout)":"Cynoscion arenarius","Whiting (Gulf kingfish)":"Menticirrhus littoralis",
  "Florida pompano":"Trachinotus carolinus","Spanish mackerel":"Scomberomorus maculatus","King mackerel":"Scomberomorus cavalla","Jack crevalle":"Caranx hippos",
  "Tarpon":"Megalops atlanticus","Snook":"Centropomus undecimalis","Mangrove snapper":"Lutjanus griseus","Red snapper":"Lutjanus campechanus",
  "Cobia":"Rachycentron canadum","Tripletail":"Lobotes surinamensis","Ladyfish":"Elops saurus","Bluefish":"Pomatomus saltatrix","Pinfish":"Lagodon rhomboides",
  "Shark":"Carcharhinus limbatus","Stingray":"Hypanus sabinus",
  "Largemouth bass":"Micropterus salmoides","Guadalupe bass":"Micropterus treculii","Spotted bass":"Micropterus punctulatus","Smallmouth bass":"Micropterus dolomieu",
  "White bass":"Morone chrysops","Striped bass":"Morone saxatilis","Hybrid striped bass":"Morone saxatilis chrysops","Yellow bass":"Morone mississippiensis",
  "Crappie":"Pomoxis annularis","Channel catfish":"Ictalurus punctatus","Blue catfish":"Ictalurus furcatus","Flathead catfish":"Pylodictis olivaris",
  "Bluegill":"Lepomis macrochirus","Redear sunfish":"Lepomis microlophus","Other sunfish":"Lepomis cyanellus","Rainbow trout":"Oncorhynchus mykiss",
  "Walleye":"Sander vitreus","Alligator gar":"Atractosteus spatula","Longnose gar":"Lepisosteus osseus","Freshwater drum":"Aplodinotus grunniens","Common carp":"Cyprinus carpio"};
const slug=s=>s.toLowerCase().replace(/\(.*\)/,"").replace(/[^a-z]+/g,"-").replace(/^-|-$/g,"");
function score(t,em){const a=(em.Artist&&em.Artist.value||"")+" "+t,lic=em.LicenseShortName&&em.LicenseShortName.value||"";
  if(!/public domain|cc0|no restrictions/i.test(lic))return -1;
  if(/FMIB|Coast watch|chart|weight|length| vs|harvest|fisherman|angler|manatee|NFH|hatchery|leucistic|albino|mirror|juvenile|larva|egg|stamp|postage|\(\d{4}\)|map|range|distribution|skeleton|fillet|market|\.pdf|\.svg|\.tif/i.test(t))return -1;
  let s=1;if(/Raver/i.test(a))s+=10;if(/Fish and Wildlife|USFWS|FWS/i.test(a))s+=6;if(/NOAA|SEFSC|NMFS/i.test(a))s+=3;if(/drawing|illustration/i.test(t))s+=2;if(/FDA/i.test(a))s-=2;return s;}
async function fish(old){
  fs.mkdirSync("img/fish",{recursive:true});const out=Object.assign({},old&&old.species||{});
  const cands={};
  for(const [name,sci] of Object.entries(FISH)){await sleep(1500);
    const file="img/fish/"+slug(name)+".jpg";if(out[name]&&fs.existsSync(file))continue;
    const q=async t=>{const j=await get(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${encodeURIComponent(t)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640`,"json");return Object.values(j&&j.query&&j.query.pages||{});};
    const seen=new Set(),all=[...await q('"'+sci.split(" ").slice(0,2).join(" ")+'"'),...(await sleep(1500),await q('"'+name.replace(/\(.*\)/,"").trim()+'" Raver'))].filter(p=>!seen.has(p.title)&&seen.add(p.title));
    const pages=all.map(p=>({p,ii:p.imageinfo&&p.imageinfo[0]})).filter(x=>x.ii&&/\.(jpe?g|png)$/i.test(x.p.title))
      .map(x=>Object.assign(x,{s:score(x.p.title,x.ii.extmetadata||{})})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s);
    if(PROBE){fs.mkdirSync("tests/fixtures/fishcand",{recursive:true});cands[name]=[];
      for(const [i,x] of pages.slice(0,5).entries()){await sleep(800);const b=await get(x.ii.thumburl,"buf");if(!b)continue;
        const fn="tests/fixtures/fishcand/"+slug(name)+"-"+i+".jpg";fs.writeFileSync(fn,b);cands[name].push({fn,t:x.p.title,s:x.s,a:strip((x.ii.extmetadata.Artist||{}).value||"")});}
      continue;}
    const best=pages[0];if(!best){console.log("no public-domain picture for",name);continue;}
    const buf=await get(best.ii.thumburl,"buf");if(!buf)continue;fs.writeFileSync(file,buf);
    const em=best.ii.extmetadata||{};
    out[name]={sci,img:file,credit:strip(em.Artist&&em.Artist.value||"Unknown").slice(0,80),license:strip(em.LicenseShortName&&em.LicenseShortName.value||""),page:best.ii.descriptionurl};
    console.log("picture",name,"->",best.p.title,out[name].credit);
  }
  if(PROBE){fs.writeFileSync("tests/fixtures/fishcand/index.json",JSON.stringify(cands,null,1));return old;}
  return {updated:new Date().toISOString(),note:"Public-domain pictures from Wikimedia Commons",species:out};
}

// ---------- NWS zone outlines ----------
async function zones(){
  const ids=[];
  for(const [t,a] of [["forecast","TX"],["county","TX"],["coastal","GM"],["offshore","GM"]]){
    const j=await get(`https://api.weather.gov/zones?area=${a}&type=${t}`,"json");if(!j)return null;
    j.features.forEach(f=>ids.push({id:f.properties.id,t,name:f.properties.name}));}
  // Texas marine zones only (Gulf zones from Sabine Pass to the Rio Grande)
  const want=ids.filter(z=>z.t==="forecast"||z.t==="county"||/^GMZ(1[3-7]\d|2[3-7]\d|3[3-7]\d|4[3-7]\d)$/.test(z.id));
  const feats=[];let i=0;
  async function worker(){while(i<want.length){const z=want[i++];const t=z.t==="county"?"county":z.t==="forecast"?"forecast":z.t;
    const j=await get(`https://api.weather.gov/zones/${t}/${z.id}`,"json");if(j&&j.geometry)feats.push({type:"Feature",properties:{id:z.id,n:z.name},geometry:j.geometry});}}
  await Promise.all([1,2,3,4,5].map(worker));
  if(feats.length<400){console.log("zones: only",feats.length,"keeping old file");return false;}
  fs.writeFileSync("/tmp/zones.geojson",JSON.stringify({type:"FeatureCollection",features:feats}));
  execSync("npx --yes mapshaper@0.6.100 /tmp/zones.geojson -simplify 4% keep-shapes -o data/zones.json format=geojson precision=0.001",{stdio:"inherit"});
  return true;
}

(async()=>{
  fs.mkdirSync("data",{recursive:true});
  const r=await regs();if(r&&!PROBE){fs.writeFileSync("data/regs.json",JSON.stringify(r)+"\n");console.log("regs",r.species.length,r.validSalt,"|",r.validFresh);}
  let old=null;try{old=JSON.parse(fs.readFileSync("data/fish.json","utf8"))}catch(e){}
  const f=await fish(PROBE?null:old);if(PROBE)return;fs.writeFileSync("data/fish.json",JSON.stringify(f,null,0)+"\n");console.log("fish pictures",Object.keys(f.species).length);
  let zAge=Infinity;try{zAge=Date.now()-fs.statSync("data/zones.json").mtimeMs}catch(e){}
  const forceZones=process.env.ZONES==="1"||!fs.existsSync("data/zones.json")||new Date().getUTCDate()<=7;
  if(forceZones)console.log("zones",await zones());
})();
