// One-off checks (GitHub Actions): TPWD weekly fishing reports and stocking pages, GBIF fish records.
// Writes tests/fixtures/probe6/*.
const fs=require("fs");const D="tests/fixtures/probe6";fs.mkdirSync(D,{recursive:true});
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"*/*"};
const U={
  "rep-index.html":"https://tpwd.texas.gov/fishboat/fish/action/reptform2.php",
  "rep-index2.html":"https://tpwd.texas.gov/fishboat/fish/recreational/fishreport.html",
  "rep-index3.html":"https://tpwd.texas.gov/fishboat/fish/action/fishreport.php",
  "rep-travis.html":"https://tpwd.texas.gov/fishboat/fish/action/reptform2.php?lake=TRAVIS&archive=latest&yearcat=current&Submit=Go",
  "rep-corpus.html":"https://tpwd.texas.gov/fishboat/fish/action/reptform2.php?lake=CORPUS+CHRISTI+BAY&archive=latest&yearcat=current&Submit=Go",
  "rep-port.html":"https://tpwd.texas.gov/fishboat/fish/action/reptform2.php?lake=PORT+ARANSAS&archive=latest&yearcat=current&Submit=Go",
  "stock-index.html":"https://tpwd.texas.gov/fishboat/fish/action/stock_bywater.php",
  "lakes-index.html":"https://tpwd.texas.gov/fishboat/fish/recreational/lakes/",
  "lake-travis.html":"https://tpwd.texas.gov/fishboat/fish/recreational/lakes/travis/",
  "gbif-red-drum.json":"https://api.gbif.org/v1/occurrence/search?scientificName=Sciaenops%20ocellatus&stateProvince=Texas&limit=3",
  "gbif-tx-fish-facet.json":"https://api.gbif.org/v1/occurrence/search?classKey=204&stateProvince=Texas&limit=0&facet=datasetKey&facetLimit=25",
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(U)){try{const r=await fetch(u,{headers:H,redirect:"follow"});const b=Buffer.from(await r.arrayBuffer());
    sum[n]={status:r.status,type:r.headers.get("content-type"),cors:r.headers.get("access-control-allow-origin"),bytes:b.length,url:r.url};fs.writeFileSync(D+"/"+n,b.subarray(0,3e6));}catch(e){sum[n]={err:String(e)};}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
