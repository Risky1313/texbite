// Weekly (GitHub Actions): public fishing places in Texas from OpenStreetMap (© OpenStreetMap
// contributors, ODbL) -> data/places.json. Piers, jetties, boat ramps, fishing parks and spots
// people have tagged for fishing. The app draws these on the map; nothing here is private.
const fs=require("fs");
const BBOX="25.80,-106.70,36.55,-93.50"; // Texas (south, west, north, east)
const Q=`[out:json][timeout:240];
(
  nwr["leisure"="fishing"](${BBOX});
  nwr["fishing"~"^(yes|designated)$"](${BBOX});
  nwr["man_made"="pier"]["name"](${BBOX});
  nwr["man_made"~"^(breakwater|groyne)$"](${BBOX});
  nwr["name"~"[Jj]ett(y|ies)"](${BBOX});
  nwr["leisure"="slipway"](${BBOX});
  nwr["leisure"="park"]["name"~"[Ff]ishing|State Park"](${BBOX});
  nwr["boundary"="protected_area"]["name"~"State Park"](${BBOX});
  nwr["leisure"="nature_reserve"]["name"~"State Park"](${BBOX});
);
out center tags;`;
const SERVERS=["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass.private.coffee/api/interpreter"];
function kind(t){
  const n=t.name||"";
  if(/breakwater|groyne/.test(t.man_made||"")||/jett(y|ies)/i.test(n))return "jetty";
  if(t.man_made==="pier")return "pier";
  if(t.leisure==="slipway")return "ramp";
  if(/State Park/.test(n)||(t.leisure==="park"&&/fishing/i.test(n)))return "park";
  if(t.leisure==="fishing"||/^(yes|designated)$/.test(t.fishing||""))return "fishing";
  return null;
}
(async()=>{
  let j=null;
  // Overpass servers are often busy: three rounds over all servers, waiting longer each time
  for(let round=0;round<3&&!j;round++){
  if(round)await new Promise(r=>setTimeout(r,90000*round));
  for(const s of SERVERS){
    try{const r=await fetch(s,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded","User-Agent":"TexBite (github.com/Risky1313/texbite)"},body:"data="+encodeURIComponent(Q)});
      if(!r.ok){console.log(s,"HTTP",r.status);continue;}j=await r.json();console.log("from",s);break;}
    catch(e){console.log(s,String(e));}
  }}
  if(!j||!j.elements){console.log("no data; keeping the old file");return;}
  const seen=new Set(),out=[];
  for(const e of j.elements){
    const t=e.tags||{},k=kind(t);if(!k)continue;
    const lat=e.lat!=null?e.lat:e.center&&e.center.lat,lng=e.lon!=null?e.lon:e.center&&e.center.lon;if(lat==null)continue;
    // unnamed breakwaters and slipways are often private docks or riprap; keep unnamed ones only if tagged for fishing or public access
    if(!t.name&&(k==="jetty"||k==="ramp")&&!/^(yes|designated)$/.test(t.fishing||"")&&!/^(yes|public|permissive)$/.test(t.access||""))continue;
    if(/USCG|Coast Guard|\bPrivate\b|Lantern|Light\b/i.test(t.name||""))continue; // not public fishing access
    // port and industrial piers aren't fishing access ("Pier 11", cargo docks, berths, terminals)
    if((k==="pier"||k==="jetty")&&/^(Pier|Dock|Berth|Wharf|Slip)\s*\d+[A-Z]?$|Berth|Wharf|Terminal|Oil Dock|Cargo|Container|Barge|Ferry Landing|Refinery|Shipyard|Port of/i.test(t.name||"")&&!/^(yes|designated)$/.test(t.fishing||""))continue;
    const name=t.name||{pier:"Pier",jetty:"Jetty",ramp:"Boat ramp",park:"Park",fishing:"Fishing spot"}[k];
    const key=name.toLowerCase()+"|"+lat.toFixed(3)+"|"+lng.toFixed(3);if(seen.has(key))continue;seen.add(key);
    const p={id:e.type[0]+e.id,k,n:name,lat:+lat.toFixed(5),lng:+lng.toFixed(5)};
    if(t.fee==="yes")p.fee=1;
    if(t.access&&!/^(yes|public|permissive|designated)$/.test(t.access))p.access=t.access;
    out.push(p);
  }
  // the same pier is often mapped twice ("Bob Hall" and "Bob Hall Pier"): keep the fuller name
  const close=(a,b)=>Math.abs(a.lat-b.lat)<0.004&&Math.abs(a.lng-b.lng)<0.004;
  out.sort((a,b)=>b.n.length-a.n.length);
  for(let i=out.length-1;i>=0;i--){const a=out[i];
    if(out.some((b,j)=>j<i&&b.k===a.k&&close(a,b)&&(b.n.toLowerCase().includes(a.n.toLowerCase())||a.n===({pier:"Pier",jetty:"Jetty",ramp:"Boat ramp",park:"Park",fishing:"Fishing spot"})[a.k])))out.splice(i,1);}
  out.sort((a,b)=>a.id.localeCompare(b.id));
  const counts={};out.forEach(p=>counts[p.k]=(counts[p.k]||0)+1);
  fs.mkdirSync("data",{recursive:true});
  fs.writeFileSync("data/places.json",JSON.stringify({updated:new Date().toISOString(),source:"© OpenStreetMap contributors (ODbL)",counts,places:out})+"\n");
  console.log("places",out.length,JSON.stringify(counts));
  // Map label font check (OpenFreeMap): the app draws place names with these glyphs.
  try{const r=await fetch("https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf",{headers:{Origin:"https://risky1313.github.io"}});
    console.log("openfreemap fonts",r.status,r.headers.get("access-control-allow-origin"));}catch(e){console.log("fonts check failed",String(e));}
})();
