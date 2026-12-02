// TPWD lake guides (GitHub Actions, weekly). For each lake TexBite lists (data/lakes.json), TPWD's own
// fisheries page: biologist ratings by fish (poor/fair/good/excellent), the angling write-up, cover and
// structure, tips and tactics, and lake facts. Writes data/lakeguides.json. PROBE=1 saves raw pages.
const fs=require("fs");
const BASE="https://tpwd.texas.gov/fishboat/fish/recreational/lakes/";
const UA={"User-Agent":"TexBite family fishing app (github.com/Risky1313/texbite)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function txt(u){for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:UA});if(r.ok)return r.text();if(r.status===404)return null;}catch(e){}await sleep(2000*(i+1));}return null;}
const clean=s=>String(s||"").replace(/<br\s*\/?>/gi," ").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/&quot;/g,'"').replace(/&#39;|&apos;|&rsquo;/g,"'").replace(/&ndash;|&mdash;/g,"-").replace(/\s+/g," ").trim();
const norm=s=>s.toLowerCase().replace(/\b(lake|reservoir|res)\b/g,"").replace(/[^a-z]/g,"");
function section(h,anchor){const i=h.search(new RegExp(`name="${anchor}"`,"i"));if(i<0)return "";
  const e=/<\/h\d>/ig;e.lastIndex=i;const m=e.exec(h);if(!m||m.index-i>600)return "";
  const rest=h.slice(m.index+m[0].length),k=rest.search(/<h\d|<\/main|<\/article|id="footer"/i);return rest.slice(0,k<0?6000:Math.min(k,6000));}
function parse(h){
  const ratings=[];const t=h.match(/<table id="Ratings"[\s\S]*?<\/table>/i)||[...h.matchAll(/<table[\s\S]*?<\/table>/gi)].map(x=>x[0]).filter(x=>/Poor[\s\S]*Fair[\s\S]*Good[\s\S]*Excellent/i.test(x)).map(x=>[x])[0];
  if(t)for(const row of t[0].split(/<tr/i).slice(2)){const cells=[...row.matchAll(/<t([hd])[^>]*>([\s\S]*?)<\/t[hd]>/gi)];if(cells.length<5)continue;
    const sp=[0,cells[0][2]];const tds=cells.slice(1,5).map(m=>/<img|\bx\b|✓|&#10003;|yes/i.test(m[2]));
    const k=tds.indexOf(true);if(sp&&k>=0)ratings.push({f:clean(sp[1]),r:["Poor","Fair","Good","Excellent"][k]});}
  const opp=section(h,"howgood"),cover=section(h,"cover"),tips=section(h,"tactics");
  const ch=h.match(/Lake Characteristics<\/h6>\s*<p>([\s\S]*?)<\/p>/i),facts={};
  if(ch)clean(ch[1].replace(/<br\s*\/?>/gi,"\n")).split(/(?=Location:|Surface area:|Maximum depth:|Impounded:)/).forEach(x=>{const m=x.match(/^([^:]+):\s*(.*)$/);if(m)facts[m[1].trim()]=m[2].trim();});
  const wc=h.match(/Water Conditions<\/h6>\s*<p>([\s\S]*?)<\/p>/i);if(wc){const w=clean(wc[1].replace(/<!--[\s\S]*?-->/g,""));const f=w.match(/Fluctuation:\s*([^:]+?)(?=Normal Clarity:|$)/),c=w.match(/Normal Clarity:\s*(.+)$/);if(f)facts.Fluctuation=f[1].trim();if(c)facts.Clarity=c[1].trim();}
  return {ratings,angling:clean(opp.replace(/<table[\s\S]*?<\/table>/i,"")).slice(0,1500),cover:clean(cover).slice(0,1500),tips:clean(tips).slice(0,3000),facts};}
(async()=>{
  const lakes=JSON.parse(fs.readFileSync("data/lakes.json","utf8")).lakes;
  let old={lakes:{}};try{old=JSON.parse(fs.readFileSync("data/lakeguides.json","utf8"))}catch(e){}
  // TPWD's own list of lake pages
  const list=await txt(BASE+"lakelist.phtml")||"";const RAW=process.env.PROBE==="1"||!fs.existsSync("tests/fixtures/tpwd/lake-amistad.html");fs.mkdirSync("tests/fixtures/tpwd",{recursive:true});
  const slugs={};for(const m of list.matchAll(/href="(?:\/fishboat\/fish\/recreational\/lakes\/|\.\/)?([a-z0-9_]+)\/(?:index\.phtml)?"[^>]*>([\s\S]*?)<\/a>/gi)){const n=norm(clean(m[2]));if(n&&!slugs[n])slugs[n]=m[1];}
  console.log("TPWD lake pages listed:",Object.keys(slugs).length);
  const out={updated:new Date().toISOString(),source:"Texas Parks and Wildlife Department lake fisheries pages",lakes:{}};
  for(const lk of lakes){const n=norm(lk.name);const cand=[slugs[n],n.replace(/[^a-z]/g,""),lk.name.toLowerCase().replace(/\b(lake|reservoir)\b/g,"").trim().replace(/[^a-z]+/g,"_").replace(/^_|_$/g,"")].filter(Boolean);
    let got=null;for(const s of [...new Set(cand)]){const h=await txt(BASE+s+"/");await sleep(400);if(h&&/id="Ratings"|Angling Opportunities/i.test(h)){got={slug:s,h};break;}}
    if(!got){if(old.lakes[lk.name])out.lakes[lk.name]=old.lakes[lk.name];console.log("  no page",lk.name);continue;}
    if(RAW&&/^(amistad|abilene|choke_canyon|falcon|fork)$/.test(got.slug))fs.writeFileSync("tests/fixtures/tpwd/lake-"+got.slug+".html",got.h);
    const p=parse(got.h);out.lakes[lk.name]=Object.assign({slug:got.slug},p);console.log(lk.name,"->",got.slug,p.ratings.length,"ratings");}
  fs.writeFileSync("data/lakeguides.json",JSON.stringify(out)+"\n");console.log("lakes with guides:",Object.keys(out.lakes).length,"of",lakes.length);
})();
