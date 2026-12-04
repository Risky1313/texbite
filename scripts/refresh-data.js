// Runs in GitHub Actions (weekly, and when this file changes). Two jobs:
// 1. data/noaa-stations.json: the NOAA tide, water level, wind, water temp and pressure stations on the
//    Texas coast, so each spot can pick its nearest station without a big download on the phone.
// 2. tests/fixtures/*.json: one real response from every live source the app calls, with its CORS header,
//    so the app's parsing is tested against real data shapes.
const fs=require("fs");
const ORIGIN="https://risky1313.github.io";
const UA="TexBite (github.com/Risky1313/texbite)";
async function get(url){
  try{const r=await fetch(url,{headers:{"Origin":ORIGIN,"User-Agent":UA,"Accept":"application/json, text/csv, */*"}});
    const body=await r.text();
    return {url,status:r.status,cors:r.headers.get("access-control-allow-origin"),type:r.headers.get("content-type"),body};}
  catch(e){return {url,status:0,error:String(e)};}
}
const inTexasBox=s=>s.lat>=25.7&&s.lat<=30.3&&s.lng>=-97.9&&s.lng<=-93.4;
(async()=>{
  fs.mkdirSync("data",{recursive:true});fs.mkdirSync("tests/fixtures",{recursive:true});
  // 1. Station list
  const MD="https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=";
  const types={tidepredictions:"tide",waterlevels:"level",met:"met",watertemp:"wtemp"};
  const all={};
  for(const [t,k] of Object.entries(types)){
    const r=await get(MD+t);
    if(r.status!==200){console.log("station list failed",t,r.status,r.error||"");continue;}
    const list=(JSON.parse(r.body).stations||[]);
    for(const s of list){const st={id:String(s.id),name:s.name,lat:+s.lat,lng:+s.lng,state:s.state||""};
      if(!(st.state==="TX"||inTexasBox(st)))continue;
      const e=all[st.id]||(all[st.id]={id:st.id,name:st.name,lat:+st.lat.toFixed(4),lng:+st.lng.toFixed(4),has:[]});
      if(!e.has.includes(k))e.has.push(k);}
  }
  const stations=Object.values(all).sort((a,b)=>a.id.localeCompare(b.id));
  // Tide datums for gauges on the water: how far NAVD88 (the land and seafloor survey datum the depth map uses)
  // and mean sea level sit above MLLW (the datum tide readings use). Lets the app turn map depths into depth right now.
  let oldSt={};try{(JSON.parse(fs.readFileSync("data/noaa-stations.json","utf8")).stations||[]).forEach(s=>oldSt[s.id]=s);}catch(e){}
  for(const st of stations){if(!st.has.includes("level")&&!st.has.includes("tide"))continue;
    const r=await get(`https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/${st.id}/datums.json?units=english`);
    if(r.status!==200){const o=oldSt[st.id];if(o&&o.navd!=null)st.navd=o.navd;if(o&&o.msl!=null)st.msl=o.msl;continue;}
    let j=null;try{j=JSON.parse(r.body)}catch(e){}
    if(st.id==="8775237")fs.writeFileSync("tests/fixtures/noaa-datums.json",r.body);
    const d={};(j&&j.datums||[]).forEach(x=>{if(x&&x.name!=null&&x.value!=null)d[String(x.name).toUpperCase()]=+x.value;});
    const navd=d.NAVD88!=null?d.NAVD88:j&&j.NAVD88!=null&&!isNaN(+j.NAVD88)?+j.NAVD88:null;
    if(d.MLLW!=null&&navd!=null)st.navd=+(navd-d.MLLW).toFixed(3);
    if(d.MLLW!=null&&d.MSL!=null)st.msl=+(d.MSL-d.MLLW).toFixed(3);}
  console.log("stations with NAVD88 tie:",stations.filter(s=>s.navd!=null).length,"with MSL:",stations.filter(s=>s.msl!=null).length);
  if(stations.length>10){fs.writeFileSync("data/noaa-stations.json",JSON.stringify({updated:new Date().toISOString(),source:"NOAA CO-OPS metadata API",stations})+"\n");}
  console.log("Texas NOAA stations:",stations.length);

  // 2. Fixtures: one real response per source (Port Aransas for salt, Lake Travis for fresh)
  // 2. Lake levels: TWDB has no CORS, so the Action copies the daily statewide file for the app.
  const lk=await get("https://waterdatafortexas.org/reservoirs/recent-conditions.json");
  if(lk.status===200){try{const j=JSON.parse(lk.body);const lakes=Object.values(j).filter(l=>l.gauge_location&&l.gauge_location.coordinates).map(l=>({
      name:l.full_name,lat:+l.gauge_location.coordinates[1].toFixed(4),lng:+l.gauge_location.coordinates[0].toFixed(4),
      elev:l.elevation,pool:l.conservation_pool_elevation,pct:l.percent_full,date:l.timestamp}));
    fs.writeFileSync("data/lakes.json",JSON.stringify({updated:new Date().toISOString(),source:"Texas Water Development Board, waterdatafortexas.org",lakes})+"\n");
    console.log("Lakes:",lakes.length);}catch(e){console.log("lakes parse failed",e);}}
  else console.log("lakes fetch failed",lk.status);

  // 3. Source checks
  const ymd=new Date(Date.now()-6*3600e3).toISOString().slice(0,10).replace(/-/g,"");
  const T="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=TexBite&units=english&time_zone=lst_ldt&format=json";
  const salt={lat:27.84,lng:-97.07}, fresh={lat:30.42,lng:-97.92};
  const OM="hourly=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,precipitation_probability,weather_code,cloud_cover&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,weather_code&daily=sunrise,sunset&wind_speed_unit=mph&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=America%2FChicago&forecast_days=7&past_days=1";
  const calls={
    "noaa-predictions-hilo":`${T}&product=predictions&station=8775237&begin_date=${ymd}&range=72&datum=MLLW&interval=hilo`,
    "noaa-predictions-30":T+"&product=predictions&station=8775237&date=today&datum=MLLW&interval=30",
    "noaa-water-level":T+"&product=water_level&station=8775237&range=6&datum=MLLW",
    "noaa-wind":T+"&product=wind&station=8775237&date=latest",
    "noaa-water-temp":T+"&product=water_temperature&station=8775237&date=latest",
    "noaa-pressure":T+"&product=air_pressure&station=8775237&range=6",
    "openmeteo-forecast":`https://api.open-meteo.com/v1/forecast?latitude=${salt.lat}&longitude=${salt.lng}&${OM}`,
    "openmeteo-marine":`https://marine-api.open-meteo.com/v1/marine?latitude=${salt.lat}&longitude=${salt.lng+0.05}&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature&current=wave_height,sea_surface_temperature&length_unit=imperial&timezone=America%2FChicago&forecast_days=3`,
    "nws-alerts":`https://api.weather.gov/alerts/active?point=${salt.lat},${salt.lng}`,
    "usgs-iv-bbox":`https://waterservices.usgs.gov/nwis/iv/?format=json&bBox=${(fresh.lng-0.3).toFixed(2)},${(fresh.lat-0.25).toFixed(2)},${(fresh.lng+0.3).toFixed(2)},${(fresh.lat+0.25).toFixed(2)}&parameterCd=00065,00060,00010,62614&siteStatus=active`,
    "usgs-ogc-latest":`https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&bbox=${(fresh.lng-0.3).toFixed(2)},${(fresh.lat-0.25).toFixed(2)},${(fresh.lng+0.3).toFixed(2)},${(fresh.lat+0.25).toFixed(2)}&limit=50`,
    "twdb-travis-csv":"https://waterdatafortexas.org/reservoirs/individual/travis.csv",
    "twdb-travis-30day":"https://waterdatafortexas.org/reservoirs/individual/travis-30day.csv",
    "twdb-statewide-recent":"https://waterdatafortexas.org/reservoirs/recent-conditions.json"
  };
  const summary={};
  for(const [name,url] of Object.entries(calls)){
    const r=await get(url);
    summary[name]={status:r.status,cors:r.cors||null,type:r.type||null,bytes:r.body?r.body.length:0,error:r.error||null};
    // a failed call is reported in the summary but never replaces the last good test fixture
    if(r.status!==200||!r.body){console.log("keeping the last good fixture for",name,r.status,r.error||"");continue;}
    fs.writeFileSync(`tests/fixtures/${name}.json`,JSON.stringify({fetched:new Date().toISOString(),url,status:r.status,cors:r.cors||null,type:r.type||null,body:(r.body||"").slice(0,150000)},null,1)+"\n");
  }
  fs.writeFileSync("tests/fixtures/_summary.json",JSON.stringify(summary,null,1)+"\n");
  console.log(JSON.stringify(summary,null,1));
})();
