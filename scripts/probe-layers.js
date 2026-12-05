// One-off checks (GitHub Actions): Texas coast live cams, round 2.
// YouTube channel live tabs (which streams are live now, by title), search snippets (where a cam is),
// Ozolio city cams (embeddable? still pictures?), the NPS Malaquite camera, and map positions (Nominatim).
// Writes tests/fixtures/probe13/*.
const fs=require("fs");const D="tests/fixtures/probe13";fs.mkdirSync(D,{recursive:true});
const UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const H={"User-Agent":UA,Accept:"text/html,application/json,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sum={channels:{},search:{},ozolio:{},nps:{},geo:{},embed:{}};
const get=async(u,save,h)=>{for(let t=0;t<3;t++){try{const r=await fetch(u,{headers:Object.assign({},H,h||{}),redirect:"follow"});const b=Buffer.from(await r.arrayBuffer());
  const info={status:r.status,final:r.url,xfo:r.headers.get("x-frame-options"),csp:(r.headers.get("content-security-policy")||"").match(/frame-ancestors[^;]*/)?.[0]||null,type:r.headers.get("content-type"),lm:r.headers.get("last-modified"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length};
  if(save)fs.writeFileSync(D+"/"+save,b.subarray(0,800000));return {info,t:b.toString("utf8")};}catch(e){await sleep(3000);if(t===2)return {info:{err:String(e)},t:""};}}};
const J=s=>{try{return JSON.parse('"'+s+'"')}catch(e){return s}};
function items(t){const out=[];
  for(const m of t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=t.slice(m.index,m.index+9000);
    const title=(c.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1];const owner=(c.match(/"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1];
    const ch=(c.match(/"browseId":"(UC[\w-]{22})"/)||[])[1];
    const snip=[...((c.match(/"detailedMetadataSnippets":\[\{"snippetText":\{"runs":(\[.*?\])\}/)||[])[1]||"").matchAll(/"text":"((?:[^"\\]|\\.)*)"/g)].map(x=>J(x[1])).join("");
    const desc=(c.match(/"descriptionSnippet":\{"runs":(\[.*?\])\}/)||[])[1];
    const live=/BADGE_STYLE_TYPE_LIVE_NOW|"style":"LIVE"|"label":"LIVE"/.test(c.slice(0,6000));
    out.push({id:m[1],title:title&&J(title),owner:owner&&J(owner),ch,live,snip:snip||(desc?[...desc.matchAll(/"text":"((?:[^"\\]|\\.)*)"/g)].map(x=>J(x[1])).join(""):"")});}
  return out;}
const CH={packery:"UCrxFWEsUjk4f5YPfmahOs8Q",aransasPass:"UCjsinVxslvRLtiZy2Exgmmw",spi:"UC7KUFEpqlSDLWewaBjr6a8w",galvTV:"UCTprn7AEnBMwRwkhs9jUFTg",abc13:"UCDmNmxF3ZVMeGyvWE9tOqPQ",
  surfsideTown:"UCOkHmC8gMrifs24PrPmTumg",spiSurf:"UCDkP5NWUhfHXZNhcGr2G2pQ",vortex:"UCKdN99SVkyefpgIIFIETCKg",surfsideHotel:"UCyCEeUC3SHdsMP_3bLaYv4w",
  cats:"UC7epVHQFZhYpGQ4Uaw9kglQ",spTrips:"UCm3vG2TmU5ZRV1JYRYKdyjg",reeves:"UCsqb_tTzpWSOYgcoTlLiZRg",rockport:"UCoB7yD8Z3N8Hv4YXlacAhMA"};
const SEARCH=["port aransas beach cam","mustang island live cam","bob hall pier live","horace caldwell pier cam","galveston pier cam live","surfside jetty cam","texas surf cam live","port aransas jetty live","seawolf park live cam","rollover pass live cam","matagorda beach live cam","freeport surfside live cam","sargent beach live cam","packery channel live","south padre jetty live","galveston jetty live cam","crystal beach live","port o'connor live","rockport live stream","aransas pass live"];
const GEO={"Courtyard South Padre":"Courtyard by Marriott, South Padre Island, Texas","La Copa Inn":"La Copa Inn Beach Hotel, South Padre Island","Sand Rose":"Sand Rose Beach Resort, South Padre Island","Isla Blanca":"Isla Blanca Park, South Padre Island","Murdochs":"Murdoch's, Seawall Boulevard, Galveston","Babes Beach":"Babe's Beach, Galveston","Packery Channel":"Packery Channel, Corpus Christi","Michael J Ellis Seawall":"14926 Windward Drive, Corpus Christi, TX 78418","Whitecap":"14802 Whitecap Boulevard, Corpus Christi, TX 78418","Longboards":"Longboards Bar and Grill, South Padre Island","Queen Isabella":"Queen Isabella Memorial Bridge","Malaquite":"Malaquite Visitor Center, Padre Island National Seashore","Aransas Pass Harbor":"Conn Brown Harbor, Aransas Pass","Surfside Beach Oceanfront Hotel":"Surfside Beach Oceanfront Hotel, Texas","Rockport Beach":"Rockport Beach, Rockport, Texas","Pleasure Pier":"Galveston Island Historic Pleasure Pier","61st Street Pier":"61st Street Fishing Pier, Galveston","Bob Hall Pier":"Bob Hall Pier, Corpus Christi","Horace Caldwell Pier":"Horace Caldwell Pier, Port Aransas"};
const OZ=["CID_BHYP000002DB","CID_XCLW000002D1"];
(async()=>{
  for(const [k,id] of Object.entries(CH)){const a=await get(`https://www.youtube.com/channel/${id}/streams`,`ch-${k}.html`);
    const meta=(a.t.match(/"channelMetadataRenderer":\{"title":"((?:[^"\\]|\\.)*)","description":"((?:[^"\\]|\\.)*)"/)||[]);
    const country=(a.t.match(/"country":\{"simpleText":"([^"]+)"/)||[])[1]||null;
    const vids=[];for(const m of a.t.matchAll(/"videoId":"([\w-]{11})"/g)){const c=a.t.slice(Math.max(0,m.index-50),m.index+5000);if(!/"title":/.test(c))continue;
      const title=(c.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1];if(!title)continue;
      if(vids.some(v=>v.id===m[1]))continue;vids.push({id:m[1],title:J(title),live:/"style":"LIVE"|LIVE_NOW|"label":"LIVE"/.test(c.slice(0,4000)),views:(c.match(/"viewCountText":\{"(?:simpleText|runs)":[^}]*?"(?:simpleText|text)":"([^"]+)"/)||[])[1]||null});}
    sum.channels[k]={id,status:a.info.status,title:meta[1]&&J(meta[1]),desc:meta[2]&&J(meta[2]).slice(0,600),country,vids:vids.slice(0,25)};await sleep(1500);}
  for(const q of SEARCH){const a=await get("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp=EgJAAQ%253D%253D");
    sum.search[q]={status:a.info.status,items:items(a.t).slice(0,12)};await sleep(2000);}
  const ids=new Set();Object.values(sum.channels).forEach(c=>c.vids.filter(v=>v.live).forEach(v=>ids.add(v.id)));
  for(const id of ids){const o=await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
    const e=await get(`https://www.youtube-nocookie.com/embed/${id}`);sum.embed[id]={oembed:o.info.status,title:(()=>{try{return JSON.parse(o.t).title}catch(e){return null}})(),embedPage:e.info.status,xfo:e.info.xfo};await sleep(500);}
  for(const oid of OZ){const r={};
    const f=await get(`https://relay.ozolio.com/pub.cgi?cmd=iframe&oid=${oid}&app_mode=view`,`oz-${oid}.html`);r.iframe=f.info;
    for(const cmd of ["snapshot","snap","image","jpeg","poster"]){const s=await get(`https://relay.ozolio.com/pub.cgi?cmd=${cmd}&oid=${oid}`,`oz-${oid}-${cmd}.bin`);r[cmd]=s.info;}
    r.urls=[...new Set([...f.t.matchAll(/(https?:\/\/[^"'\s]+)/g)].map(x=>x[1]))].slice(0,40);sum.ozolio[oid]=r;}
  const n=await get("https://www.nps.gov/webcams-pais/camera.jpg","nps-camera.jpg");sum.nps.camera=n.info;
  const np=await get("https://www.nps.gov/pais/learn/photosmultimedia/webcams.htm");sum.nps.text=np.t.replace(/<script[\s\S]*?<\/script>/g," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").match(/.{0,600}camera\.jpg.{0,600}|Webcam.{0,1200}/)?.[0]||null;
  for(const [k,q] of Object.entries(GEO)){const g=await get("https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=us&q="+encodeURIComponent(q),null,{"User-Agent":"TexBite (github.com/Risky1313/texbite)"});
    try{sum.geo[k]=JSON.parse(g.t).map(x=>({lat:+x.lat,lng:+x.lon,name:x.display_name.slice(0,140),type:x.type}));}catch(e){sum.geo[k]={err:g.info.status};}await sleep(1200);}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));
  for(const [k,c] of Object.entries(sum.channels))console.log(k,c.status,c.title,c.country,c.vids.filter(v=>v.live).map(v=>v.id+" "+v.title).join(" || ").slice(0,600));
})();
