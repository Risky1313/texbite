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
  const out={updated:new Date().toISOString(),source:"iNaturalist (photos by their authors, openly licensed; summaries from Wikipedia)",species:{}};
  for(const [name,f] of Object.entries(F)){
    try{
      // exact scientific name first (species, or genus for "all species" groups)
      const q=await j(API+"taxa?q="+encodeURIComponent(f.sci)+"&is_active=true&per_page=5");await sleep(1100);
      const hit=(q&&q.results||[]).find(t=>t.name.toLowerCase()===f.sci.toLowerCase())||(q&&q.results||[])[0];
      if(!hit){console.log("no taxon",name);if(old.species[name])out.species[name]=old.species[name];continue;}
      const t=(await j(API+"taxa/"+hit.id))?.results?.[0];await sleep(1100);
      const photos=(t&&t.taxon_photos||[]).map(x=>x.photo).filter(p=>p&&p.license_code&&p.medium_url)
        .slice(0,10).map(p=>({m:p.medium_url,l:(p.large_url||p.medium_url),s:p.square_url,by:strip(p.attribution).slice(0,120),lic:p.license_code}));
      // few taxon photos: add good research-grade photos people took in Texas
      if(photos.length<5){const o=await j(API+"observations?taxon_id="+hit.id+"&place_id="+TX+"&quality_grade=research&photos=true&photo_license=cc0,cc-by,cc-by-nc,cc-by-sa,cc-by-nc-sa&order_by=votes&per_page=10");await sleep(1100);
        for(const ob of (o&&o.results||[])){const p=(ob.photos||[])[0];if(!p||!p.license_code||photos.length>=8)continue;const m=p.url.replace("/square.","/medium.");
          photos.push({m,l:p.url.replace("/square.","/large."),s:p.url,by:strip(p.attribution).slice(0,120),lic:p.license_code});}}
      const h=await j(API+"observations/histogram?taxon_id="+hit.id+"&place_id="+TX+"&interval=month_of_year&quality_grade=research&verifiable=true");await sleep(1100);
      const months=h&&h.results&&h.results.month_of_year?Object.keys(h.results.month_of_year).sort((a,b)=>a-b).map(k=>h.results.month_of_year[k]):null;
      const c=await j(API+"observations?taxon_id="+hit.id+"&place_id="+TX+"&quality_grade=research&per_page=0");await sleep(1100);
      out.species[name]={id:hit.id,sci:hit.name,common:t&&t.preferred_common_name||hit.preferred_common_name||"",photos,
        about:strip(t&&t.wikipedia_summary).slice(0,900),txReports:c?c.total_results:null,txMonths:months};
      console.log(name,"->",hit.name,hit.id,photos.length,"photos,",c&&c.total_results,"TX reports");
    }catch(e){console.log("failed",name,String(e).slice(0,200));if(old.species[name])out.species[name]=old.species[name];}
  }
  fs.writeFileSync("data/fish-info.json",JSON.stringify(out)+"\n");
  console.log("done",Object.keys(out.species).length);
})();
