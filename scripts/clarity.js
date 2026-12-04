// Water clarity along the Texas coast from satellite (GitHub Actions, twice a day).
// NOAA CoastWatch VIIRS Kd490 (NIR-SWIR algorithm, made for murky coastal water), NOAA-20 and NOAA-21,
// 750 m pixels sampled every 1.5 km. Kd490 is how fast light fades in the water: low = clear, high = muddy.
// Clouds hide the water, so each cell keeps its newest clear-sky reading from the last 6 days.
// Writes data/clarity.json: a grid of one character per cell for Kd490 (log scale) and one for its age in days.
const fs=require("fs");
const H={"User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"*/*"};
const ERD="https://coastwatch.noaa.gov/erddap/griddap/";
const SETS=["noaacwN20VIIRSkd490NSWUSDaily","noaacwN21VIIRSkd490NSWUSDaily"];
const N=30.25,S=25.8,W=-97.75,E=-93.5,STRIDE=2,DAYS=6;
const B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const enc=kd=>B64[1+Math.max(0,Math.min(62,Math.round(Math.log(kd/0.02)/Math.log(1.12))))];
(async()=>{
  const now=Date.now(),t0=new Date(now-DAYS*864e5).toISOString().slice(0,10)+"T00:00:00Z";
  const cells=new Map();let lat0=null,lon0=null,step=null,newest=0;const used=[];
  for(const id of SETS){
    let txt=null;
    for(const lat of [`(${N}):${STRIDE}:(${S})`,`(${S}):${STRIDE}:(${N})`]){
      const u=`${ERD}${id}.csv0?kd_490[(${t0}):1:(last)][(0.0)][${lat}][(${W}):${STRIDE}:(${E})]`;
      try{const r=await fetch(u,{headers:H});if(r.ok){txt=await r.text();console.log(id,"ok",txt.length,"bytes");break;}
        console.log(id,r.status,(await r.text()).slice(0,300));}catch(e){console.log(id,"failed",String(e).slice(0,200));}}
    if(!txt)continue;used.push(id);
    const lats=new Set(),lons=new Set(),rows=[];
    for(const line of txt.split("\n")){const p=line.split(",");if(p.length<5)continue;const kd=parseFloat(p[4]);
      const t=Date.parse(p[0]),la=+p[2],lo=+p[3];lats.add(la);lons.add(lo);if(!(kd>0.005&&kd<6.5))continue;rows.push([t,la,lo,kd]);}
    if(lat0==null){const ls=[...lats].sort((a,b)=>b-a),os=[...lons].sort((a,b)=>a-b);lat0=ls[0];lon0=os[0];step=+(os[1]-os[0]).toFixed(6);}
    for(const [t,la,lo,kd] of rows){const r=Math.round((lat0-la)/step),c=Math.round((lo-lon0)/step),k=r+","+c;const o=cells.get(k);
      const day=Math.floor(t/864e5);if(t>newest)newest=t;
      if(!o||day>o.day)cells.set(k,{day,kd,n:1});else if(day===o.day){o.kd=(o.kd*o.n+kd)/(o.n+1);o.n++;}}
  }
  if(!cells.size||!step){console.log("no satellite data; keeping the old file");return;}
  const rows=Math.round((lat0-S)/step)+1,cols=Math.round((E-lon0)/step)+1,today=Math.floor(newest/864e5);
  const kd=Array(rows*cols).fill(" "),age=Array(rows*cols).fill(" ");
  for(const [k,v] of cells){const [r,c]=k.split(",").map(Number);if(r<0||c<0||r>=rows||c>=cols)continue;kd[r*cols+c]=enc(v.kd);age[r*cols+c]=String(Math.min(9,today-v.day));}
  const out={updated:new Date().toISOString(),newest:new Date(newest).toISOString(),src:"NOAA CoastWatch VIIRS Kd490 ("+used.map(x=>/N21/.test(x)?"NOAA-21":"NOAA-20").join(", ")+")",
    note:"kd = 0.02 * 1.12^(index-1) per m, index = position in B64 alphabet; age = days before newest",
    lat0,lon0,step,rows,cols,b64:B64,
    kd:Array.from({length:rows},(_,r)=>kd.slice(r*cols,(r+1)*cols).join("")),age:Array.from({length:rows},(_,r)=>age.slice(r*cols,(r+1)*cols).join(""))};
  fs.writeFileSync("data/clarity.json",JSON.stringify(out));
  console.log("cells",cells.size,"grid",rows,"x",cols,"newest",out.newest,"bytes",fs.statSync("data/clarity.json").size);
})();
