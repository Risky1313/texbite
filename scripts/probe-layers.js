// One-off checks (GitHub Actions): Texas coast live cams, round 3: what each stream shows right now
// (YouTube live thumbnails) and map positions for the ones still missing. Writes tests/fixtures/probe14/*.
const fs=require("fs");const D="tests/fixtures/probe14";fs.mkdirSync(D,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const sum={thumbs:{},geo:{}};
const IDS="5s6X2045OTs Mn3vY8bordE dzylsC0KcOE aZ0tx7eeLYU kJ_EXhKsH30 r9PwbZwEFas HkHhXsWci7Q jJwx_ycP5u0 0Y9Du5nVWWA 0FaRaPPTS8M bvL_3W7F4Fk yWMBJHyKp2E Vo4qJmcj5Tw R6mgkdG33Do PMVJd8xOUkE ZMqebn9QBsU".split(" ");
const GEO={"Murdochs":"Murdoch's Bathhouse Galveston","Murdochs2":"2215 Seawall Boulevard, Galveston, TX","Sand Rose":"Sandrose, South Padre Island","Sand Rose2":"Sand Rose Beach Resort","Malaquite":"Malaquite Beach","Malaquite2":"Malaquite Visitor Center","Packery jetty":"Packery Channel Jetty","Whitecap beach":"Whitecap Beach, Corpus Christi","Aransas Pass harbor park":"Harbor Park, Aransas Pass"};
(async()=>{
  for(const id of IDS){for(const n of ["maxresdefault_live","hqdefault_live"]){try{const r=await fetch(`https://i.ytimg.com/vi/${id}/${n}.jpg`);const b=Buffer.from(await r.arrayBuffer());
    sum.thumbs[id+"/"+n]={status:r.status,bytes:b.length,lm:r.headers.get("last-modified"),age:r.headers.get("age")};if(r.ok){fs.writeFileSync(`${D}/${id}-${n}.jpg`,b);break;}}catch(e){sum.thumbs[id+"/"+n]={err:String(e)};}}}
  for(const [k,q] of Object.entries(GEO)){try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=us&q="+encodeURIComponent(q),{headers:{"User-Agent":"TexBite (github.com/Risky1313/texbite)"}});
    sum.geo[k]=(await r.json()).map(x=>({lat:+x.lat,lng:+x.lon,name:x.display_name.slice(0,140),type:x.type}));}catch(e){sum.geo[k]={err:String(e)};}await sleep(1200);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1).slice(0,5000));
})();
