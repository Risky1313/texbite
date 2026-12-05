// One-off checks (GitHub Actions): live surf and beach cams on the Texas coast.
// Saves the pages that list cams, pulls out embeds (YouTube, HDOnTap, Ozolio, Skyline, Windy, still pictures),
// searches YouTube for Texas coast streams that are live now, and checks which ones allow embedding.
// Writes tests/fixtures/probe12/*.
const fs=require("fs");const D="tests/fixtures/probe12";fs.mkdirSync(D,{recursive:true});
const UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const H={"User-Agent":UA,Accept:"text/html,application/json,*/*","Accept-Language":"en-US,en;q=0.9",Cookie:"CONSENT=YES+1; SOCS=CAI"};
const sum={pages:{},embeds:{},yt:{},search:{}};
const get=async(u,save)=>{try{const r=await fetch(u,{headers:H,redirect:"follow"});const t=await r.text();
  const info={status:r.status,final:r.url,xfo:r.headers.get("x-frame-options"),csp:(r.headers.get("content-security-policy")||"").match(/frame-ancestors[^;]*/)?.[0]||null,type:r.headers.get("content-type"),bytes:t.length};
  if(save)fs.writeFileSync(D+"/"+save,t.slice(0,600000));return {info,t};}catch(e){return {info:{err:String(e)},t:""};}};
const uniq=a=>[...new Set(a)];
function pull(t){const m=(re)=>uniq([...t.matchAll(re)].map(x=>x[1]));
  return {iframes:m(/<iframe[^>]+src=["']([^"']+)["']/gi).slice(0,40),
    yt:m(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|live\/)|youtu\.be\/|"videoId":")([\w-]{11})/g).slice(0,60),
    ytch:m(/(?:youtube\.com\/(?:embed\/live_stream\?channel=|channel\/))(UC[\w-]{22})/g),
    hdontap:m(/hdontap\.com\/(?:s\/embed\/\?stream=|stream\/\d+\/)([\w-]+)/g),
    ozolio:m(/ozolio\.com\/(?:explore\/|public\/view\/\?cam=|embed\/[^"']*?oid=)(\w+)/g),
    m3u8:m(/(https?:[^"'\s]+\.m3u8[^"'\s]*)/g).slice(0,10),
    jpg:m(/(https?:[^"'\s()]+\.(?:jpe?g|webp)(?:\?[^"'\s()]*)?)/gi).filter(x=>/cam|snap|live|current|latest|image/i.test(x)).slice(0,30),
    links:m(/href=["'](https?:[^"']*(?:cam|webcam|live|youtube|hdontap|ozolio|skyline)[^"']*)["']/gi).slice(0,60)};}
const PAGES={
  "cc-city":"https://www.corpuschristitx.gov/department-directory/parks-and-recreation/beaches/gulf-beach-webcams/",
  "cc-visit":"https://www.visitcorpuschristi.com/beaches/beach-cameras/",
  "porta":"https://portaransas.org/plan/webcam",
  "galv":"https://www.galveston.com/webcams/",
  "galv-surf":"https://www.galveston.com/webcams/surfcam/",
  "galv-surfv":"https://www.galveston.com/webcams/surfvideocam/",
  "galv-seawall":"https://www.galveston.com/webcams/seawallvideocam/",
  "nps-pais":"https://www.nps.gov/pais/learn/photosmultimedia/webcams.htm",
  "utmsi":"https://utmsi.utexas.edu/currents-weather/",
  "cbi-014":"https://lighthouse.tamucc.edu/sitevisit/014",
  "spadre-beach":"https://spadre.com/beachcam.htm",
  "spadre-bay":"https://spadre.com/baycam.htm",
  "skyline-tx":"https://www.skylinewebcams.com/en/webcam/united-states/texas.html",
  "skyline-spi":"https://www.skylinewebcams.com/en/webcam/united-states/texas/south-padre-island/beach.html",
  "skyline-npi":"https://www.skylinewebcams.com/webcam/united-states/texas/north-padre-island/beach.html",
  "hdot-518728":"https://hdontap.com/stream/518728/port-aransas-beach-live-webvam/about",
  "hdot-776400":"https://hdontap.com/stream/776400/gulf-shores-port-aransas-live-beach-cam/about",
  "hdot-896845":"https://hdontap.com/stream/896845/sandcastle-condos-port-aransas-live-beach-cam/about",
  "hdot-tos":"https://hdontap.com/terms",
  "ozolio-spi":"https://www.ozolio.com/explore/BIJQ00000061",
  "camstreamer-lacopa":"https://camstreamer.com/live/stream/510072590",
  "webcamtaxi-spi":"https://www.webcamtaxi.com/en/usa/texas/south-padre-island-surf-cam.html",
  "webcamtaxi-tx":"https://www.webcamtaxi.com/en/usa/texas.html",
  "worldcams-spi":"https://worldcams.tv/united-states/south-padre-island/beaches",
  "ksat":"https://www.ksat.com/news/local/2023/07/09/headed-to-the-beach-scope-out-the-crowds-early-with-these-live-videos",
  "brazoria-surfside":"https://brazoria-county.prod-as.govaccess.org/departments/parks-department/surfside-jetty",
  "windfinder-surfside":"https://www.windfinder.com/webcams/surfside_beach_freeport",
  "windy-embed":"https://webcams.windy.com/webcams/public/embed/player/1491171353/day",
};
for(const b of ["Surfside","Galveston","South-Padre-Island","Corpus-Christi","Galveston_Sixtyfirst-Street","Surfside-Jetty_1","Quintana-Jetty","Freeport-Pier","Meacom-Pier","Port-Mansfield-Jetty","Bob-Hall-Pier","Cove","Port-Aransas","Mustang-Island","Packery-Channel","Crystal-Beach"])
  PAGES["sf-"+b]=`https://www.surf-forecast.com/breaks/${b}/webcams/latest`;
const SEARCH=["port aransas live cam","galveston live cam","south padre island live cam","surfside beach texas live","corpus christi beach live cam","padre island live cam","rockport texas live cam","port o'connor live cam","matagorda live cam","crystal beach texas live cam","texas jetty live cam","texas fishing pier live cam","freeport texas live cam","port mansfield live cam","bolivar peninsula live cam","seawolf park live"];
(async()=>{
  const ids=new Set();
  for(const [k,u] of Object.entries(PAGES)){const {info,t}=await get(u,k+".html");const p=pull(t);sum.pages[k]=Object.assign({url:u},info,p);p.yt.forEach(x=>ids.add(x));}
  // YouTube search, "Live" filter
  for(const q of SEARCH){const {info,t}=await get("https://www.youtube.com/results?search_query="+encodeURIComponent(q)+"&sp=EgJAAQ%253D%253D");
    const out=[];for(const m of t.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)){const c=t.slice(m.index,m.index+6000);
      const title=(c.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1];const owner=(c.match(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)||[])[1];
      const ch=(c.match(/"browseId":"(UC[\w-]{22})"/)||[])[1];const live=/LIVE_NOW|"style":"LIVE"|BADGE_STYLE_TYPE_LIVE_NOW/.test(c);
      out.push({id:m[1],title,owner,ch,live});ids.add(m[1]);}
    sum.search[q]={status:info.status,n:out.length,items:out.slice(0,20)};}
  // every YouTube video found: live now? embeddable? where?
  for(const id of [...ids].slice(0,220)){const o=await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
    const w=await get(`https://www.youtube.com/watch?v=${id}`);const t=w.t;
    const g=re=>{const m=t.match(re);return m?m[1]:null;};
    sum.yt[id]={oembed:o.info.status,title:g(/"title":"((?:[^"\\]|\\.)*)","lengthSeconds"/)||g(/<title>([^<]*)<\/title>/),
      channel:g(/"ownerChannelName":"((?:[^"\\]|\\.)*)"/),ch:g(/"channelId":"(UC[\w-]{22})"/),
      liveNow:/"isLiveNow":true/.test(t),liveContent:/"isLiveContent":true/.test(t),embed:/"playableInEmbed":true/.test(t),
      status:g(/"playabilityStatus":\{"status":"(\w+)"/),desc:(g(/"shortDescription":"((?:[^"\\]|\\.)*)"/)||"").slice(0,500),
      start:g(/"startTimestamp":"([^"]+)"/)};}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));
  console.log(JSON.stringify(Object.fromEntries(Object.entries(sum.pages).map(([k,v])=>[k,[v.status,v.bytes,v.xfo,v.yt.length,v.iframes.slice(0,4)]])),null,0).slice(0,8000));
  console.log("yt",Object.values(sum.yt).filter(v=>v.liveNow).length,"live of",Object.keys(sum.yt).length);
})();
