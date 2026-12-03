// Real fish photos and background for each TexBite species, from iNaturalist (GitHub Actions, weekly).
// For every fish in data/fish.json: the iNaturalist taxon, up to 10 openly licensed photos of the real
// fish (with credit), a short Wikipedia summary, and how many research-grade reports Texas has by month.
// Writes data/fish-info.json. The app shows these on each fish's page and as list thumbnails.
const fs=require("fs");
const API="https://api.inaturalist.org/v1/",TX=18; // iNaturalist place 18 = Texas
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function j(u){for(let i=0;i<4;i++){try{const r=await fetch(u,{headers:UA});if(r.ok)return r.json();if(r.status<500&&r.status!==429)return null;}catch(e){}await sleep(3000*(i+1));}return null;}
const strip=s=>String(s||"").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
(async()=>{
  const F=JSON.parse(fs.readFileSync("data/fish.json","utf8")).species;
  let old={species:{}};try{old=JSON.parse(fs.readFileSync("data/fish-info.json","utf8"))}catch(e){}
  let PICKS={};try{PICKS=JSON.parse(fs.readFileSync("data/fish-photo-picks.json","utf8"))}catch(e){}
  const OLD_PH={};Object.entries(old.species||{}).forEach(([n,v])=>OLD_PH[n]=v.photos||[]);const CANDS={};
  const out={updated:new Date().toISOString(),source:"iNaturalist (photos by their authors, openly licensed; summaries from Wikipedia)",species:{}};
  for(const [name,f] of Object.entries(F)){
    try{
      // exact scientific name first (species, or genus for "all species" groups)
      const q=await j(API+"taxa?q="+encodeURIComponent(f.sci)+"&is_active=true&per_page=5");await sleep(1100);
      const hit=(q&&q.results||[]).find(t=>t.name.toLowerCase()===f.sci.toLowerCase())||(q&&q.results||[])[0];
      if(!hit){console.log("no taxon",name);if(old.species[name])out.species[name]=old.species[name];continue;}
      const t=(await j(API+"taxa/"+hit.id))?.results?.[0];await sleep(1100);
      // candidates: the taxon's curated photos plus the best-voted research-grade photos from Texas
      const pid=u=>(String(u).match(/photos\/(\d+)\//)||[])[1];
      const cand=[];const seen=new Set();const add=(p,src)=>{const id=pid(p.m);if(!id||seen.has(id))return;seen.add(id);cand.push(Object.assign({id,src},p));};
      (t&&t.taxon_photos||[]).map(x=>x.photo).filter(p=>p&&p.license_code&&p.medium_url).forEach(p=>add({m:p.medium_url,l:p.large_url||p.medium_url,s:p.square_url,by:strip(p.attribution).slice(0,120),lic:p.license_code},"taxon"));
      for(const place of [TX,""]){if(cand.length>=24)break;
        const o=await j(API+"observations?taxon_id="+hit.id+(place?"&place_id="+place:"")+"&quality_grade=research&photos=true&photo_license=cc0,cc-by,cc-by-nc,cc-by-sa,cc-by-nc-sa&order_by=votes&per_page=20");await sleep(1100);
        for(const ob of (o&&o.results||[])){for(const p of (ob.photos||[]).slice(0,2)){if(!p.license_code||!p.url)continue;add({m:p.url.replace("/square.","/medium."),l:p.url.replace("/square.","/large."),s:p.url,by:strip(p.attribution).slice(0,120),lic:p.license_code},"obs");}}}
      CANDS[name]=cand;
      // hand-checked picks (whole fish, right species, no repeats) win when present
      const pk=PICKS[name];const photos=pk?pk.map(id=>cand.find(c=>c.id===String(id))||(OLD_PH[name]||[]).find(c=>pid(c.m)===String(id))).filter(Boolean).map(({id,src,...p})=>p):cand.slice(0,8).map(({id,src,...p})=>p);
      const h=await j(API+"observations/histogram?taxon_id="+hit.id+"&place_id="+TX+"&interval=month_of_year&quality_grade=research&verifiable=true");await sleep(1100);
      const months=h&&h.results&&h.results.month_of_year?Object.keys(h.results.month_of_year).sort((a,b)=>a-b).map(k=>h.results.month_of_year[k]):null;
      // what hour of the day people report it in Texas, Central time (feeds the "time of day" arc on the fish page)
      // iNaturalist has no hour-of-day histogram, so bucket the local clock time of recent Texas reports
      let hours=Array(24).fill(0),nh=0;
      for(const pg of [1,2]){const o=await j(API+"observations?taxon_id="+hit.id+"&place_id="+TX+"&quality_grade=research&per_page=200&page="+pg+"&order_by=observed_on");await sleep(1100);
        for(const ob of (o&&o.results||[])){const d=new Date(ob.time_observed_at||NaN);if(isNaN(d))continue;
          const hr=+new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",hourCycle:"h23"}).format(d);hours[hr%24]++;nh++;}
        if(!o||(o.results||[]).length<200)break;}
      if(nh<25)hours=null;
      const c=await j(API+"observations?taxon_id="+hit.id+"&place_id="+TX+"&quality_grade=research&per_page=0");await sleep(1100);
      out.species[name]={id:hit.id,sci:hit.name,common:t&&t.preferred_common_name||hit.preferred_common_name||"",photos,
        about:strip(t&&t.wikipedia_summary).slice(0,900),txReports:c?c.total_results:null,txMonths:months,txHours:hours};
      console.log(name,"->",hit.name,hit.id,photos.length,"photos,",c&&c.total_results,"TX reports");
    }catch(e){console.log("failed",name,String(e).slice(0,200));if(old.species[name])out.species[name]=old.species[name];}
  }
  fs.writeFileSync("data/fish-info.json",JSON.stringify(out)+"\n");
  fs.mkdirSync("tests/fixtures",{recursive:true});fs.writeFileSync("tests/fixtures/fish-photo-cands.json",JSON.stringify(CANDS));
  console.log("done",Object.keys(out.species).length);
})();
