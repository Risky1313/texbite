// Live conditions for a spot, straight from the public sources (no server in between).
// Every value carries where it came from (src), when it was measured or issued (at), and for
// station data which station and how far away. The last good copy is kept on the phone for offline.
const Data=(function(){
  const NOAA="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=TexBite&units=english&time_zone=lst_ldt&format=json";
  const MIN=60e3, HOUR=3600e3;
  const LIMITS={measured:30*MIN, river:2*HOUR, forecast:3*HOUR, lake:2*24*HOUR}; // USGS gauges post about hourly // older than this shows as stale
  const FAR=15, TOO_FAR=30; // miles: warn past 15, ignore a station past 30

  function miles(a,b,c,d){const R=3958.8,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
  function nearest(list,lat,lng,ok){let best=null;for(const s of list||[]){if(ok&&!ok(s))continue;const m=miles(lat,lng,s.lat,s.lng);if(!best||m<best.miles)best={s,miles:m};}return best;}
  const pad=n=>String(n).padStart(2,"0");
  const ymd=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
  const localTime=s=>new Date(String(s).replace(" ","T")); // NOAA lst_ldt and Open-Meteo local strings
  const num=v=>{const n=parseFloat(v);return Number.isFinite(n)?n:null;};
  const KT=1.15078, C2F=c=>c*9/5+32, HPA2IN=0.0295300;

  async function getJSON(url,ms){
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),ms||12000);
    try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw new Error("HTTP "+r.status);
      const j=await r.json();if(j&&j.error)throw new Error(j.error.message||"error");return j;}
    finally{clearTimeout(t);}
  }

  // Station list and lake levels come from the repo (refreshed daily by a GitHub Action).
  let ref=null;
  async function refData(){
    if(ref)return ref;
    const [st,lk]=await Promise.all([getJSON("data/noaa-stations.json").catch(()=>({stations:[]})),getJSON("data/lakes.json").catch(()=>({lakes:[]}))]);
    ref={stations:st.stations||[],lakes:lk.lakes||[],lakesUpdated:lk.updated||null};return ref;
  }

  // ---------- individual sources ----------
  async function tides(st,now){
    const begin=new Date(now);begin.setHours(0,0,0,0);
    const [hl,cv]=await Promise.all([
      getJSON(`${NOAA}&product=predictions&station=${st.id}&begin_date=${ymd(begin)}&range=192&datum=MLLW&interval=hilo`),
      getJSON(`${NOAA}&product=predictions&station=${st.id}&begin_date=${ymd(begin)}&range=48&datum=MLLW&interval=30`)]);
    return {hilo:(hl.predictions||[]).map(p=>({t:localTime(p.t).getTime(),v:num(p.v),type:p.type})),
      curve:(cv.predictions||[]).map(p=>({t:localTime(p.t).getTime(),v:num(p.v)}))};
  }
  async function noaaLatest(st,product,extra){
    const j=await getJSON(`${NOAA}&product=${product}&station=${st.id}${extra||"&date=latest"}`);
    return j.data||[];
  }
  async function openMeteo(lat,lng){
    return getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`+
      `&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,precipitation_probability,weather_code`+
      `&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,weather_code,precipitation`+
      `&wind_speed_unit=mph&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=America%2FChicago&forecast_days=7&past_days=1`);
  }
  async function marine(lat,lng){
    return getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`+
      `&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature&current=wave_height,wave_direction,wave_period,sea_surface_temperature`+
      `&length_unit=imperial&timezone=America%2FChicago&forecast_days=7&past_days=2`);
  }
  async function alerts(lat,lng){
    const j=await getJSON(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lng.toFixed(4)}`);
    return (j.features||[]).map(f=>f.properties).map(p=>({event:p.event,headline:p.headline,severity:p.severity,ends:p.ends||p.expires,url:p["@id"]||null}));
  }
  async function river(lat,lng){
    const d=0.25,box=[lng-d,lat-d,lng+d,lat+d].map(x=>x.toFixed(3)).join(",");
    const j=await getJSON(`https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&bbox=${box}&limit=200`);
    const sites={};
    for(const f of j.features||[]){const p=f.properties,c=f.geometry&&f.geometry.coordinates;if(!c)continue;
      const k={"00060":"flow","00065":"height","00010":"wtemp"}[p.parameter_code];if(!k)continue;
      const s=sites[p.monitoring_location_id]||(sites[p.monitoring_location_id]={id:p.monitoring_location_id,lat:c[1],lng:c[0]});
      s[k]={v:num(p.value),unit:p.unit_of_measure,at:Date.parse(p.time)};}
    const n=nearest(Object.values(sites),lat,lng);
    if(!n||n.miles>FAR)return null;
    let name=n.s.id.replace("USGS-","USGS ");
    try{const m=await getJSON(`https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/items/${encodeURIComponent(n.s.id)}?f=json`,8000);
      if(m&&m.properties&&m.properties.monitoring_location_name)name=m.properties.monitoring_location_name;}catch(e){}
    return Object.assign({name,miles:n.miles},n.s);
  }

  // ---------- assemble everything for one spot ----------
  async function conditions(spot){
    const now=Date.now(),{lat,lng}=spot,R=await refData(),out={spot:spot.id,fetchedAt:now,errors:{}};
    const near=kind=>{const n=nearest(R.stations,lat,lng,s=>s.has.includes(kind));return n&&n.miles<=TOO_FAR?{id:n.s.id,name:n.s.name,miles:n.miles,far:n.miles>FAR}:null;};
    // No salt/fresh setting: what applies is worked out from where the spot is.
    // Coastal = a NOAA tide station within 12 miles. Lakes and rivers are checked inland.
    const t0=near("tide"), salt=!!(t0&&t0.miles<=12);out.coastal=salt;
    const jobs=[];
    const job=(name,fn)=>jobs.push(fn().catch(e=>{out.errors[name]=String(e&&e.message||e);}));
    const tideSt=salt?t0:null, lvlSt=salt?near("level"):null, metSt=near("met"), wtSt=salt?near("wtemp"):null;

    if(tideSt)job("tide",async()=>{out.tide=Object.assign({station:tideSt,src:"NOAA tide predictions",at:now},await tides(tideSt,now));});
    if(lvlSt)job("level",async()=>{const d=await noaaLatest(lvlSt,"water_level","&range=3&datum=MLLW");
      out.level={station:lvlSt,src:"NOAA water level (measured)",points:d.map(p=>({t:localTime(p.t).getTime(),v:num(p.v)})).filter(p=>p.v!=null)};
      const last=out.level.points.at(-1);if(last){out.level.v=last.v;out.level.at=last.t;}});
    if(metSt&&!metSt.far)job("stationWind",async()=>{const d=(await noaaLatest(metSt,"wind")).at(-1);
      if(d&&num(d.s)!=null)out.stationWind={station:metSt,src:"NOAA station wind (measured)",at:localTime(d.t).getTime(),
        speed:num(d.s)*KT,gust:num(d.g)!=null?num(d.g)*KT:null,dir:num(d.d),dirName:d.dr};});
    if(metSt&&!metSt.far)job("stationPressure",async()=>{const d=(await noaaLatest(metSt,"air_pressure","&range=3")).map(p=>({t:localTime(p.t).getTime(),v:num(p.v)})).filter(p=>p.v!=null);
      if(d.length)out.stationPressure={station:metSt,src:"NOAA station pressure (measured)",at:d.at(-1).t,v:d.at(-1).v,change:d.length>1?d.at(-1).v-d[0].v:null,hours:d.length>1?(d.at(-1).t-d[0].t)/HOUR:0};});
    if(wtSt&&!wtSt.far)job("waterTemp",async()=>{const d=(await noaaLatest(wtSt,"water_temperature")).at(-1);
      if(d&&num(d.v)!=null)out.waterTemp={station:wtSt,src:"NOAA water temperature (measured)",at:localTime(d.t).getTime(),v:num(d.v)};});
    job("forecast",async()=>{const j=await openMeteo(lat,lng),h=j.hourly||{},c=j.current||{};
      out.forecast={src:"Open-Meteo forecast",at:localTime(c.time).getTime(),
        now:{temp:c.temperature_2m,wind:c.wind_speed_10m,gust:c.wind_gusts_10m,dir:c.wind_direction_10m,pressure:c.pressure_msl,code:c.weather_code},
        hourly:(h.time||[]).map((t,i)=>({t:localTime(t).getTime(),temp:h.temperature_2m[i],wind:h.wind_speed_10m[i],gust:h.wind_gusts_10m[i],dir:h.wind_direction_10m[i],pressure:h.pressure_msl[i],rain:h.precipitation_probability[i],code:h.weather_code[i]}))};});
    if(salt)job("marine",async()=>{const j=await marine(lat,lng),c=j.current||{},h=j.hourly||{};
      if(c.wave_height==null&&c.sea_surface_temperature==null)return;
      out.marine={src:"Open-Meteo marine model",at:localTime(c.time).getTime(),gridMiles:miles(lat,lng,j.latitude,j.longitude),
        wave:c.wave_height,period:c.wave_period,dir:c.wave_direction,sst:c.sea_surface_temperature!=null?C2F(c.sea_surface_temperature):null,
        hourly:(h.time||[]).map((t,i)=>({t:localTime(t).getTime(),wave:h.wave_height[i],period:h.wave_period?h.wave_period[i]:null}))};});
    job("alerts",async()=>{out.alerts=await alerts(lat,lng);out.alertsAt=now;});
    if(!salt)job("river",async()=>{const r=await river(lat,lng);if(r)out.river=Object.assign({src:"USGS stream gauge (measured)"},r);});
    {const n=nearest(R.lakes,lat,lng);if(n&&n.miles<=10)out.lake=Object.assign({src:"Texas Water Development Board",miles:n.miles,at:Date.parse(n.s.date+"T12:00:00")},n.s);}
    await Promise.all(jobs);
    return out;
  }

  // ---------- phone cache: last good copy per spot ----------
  const KEY=id=>"tb-cond:"+id;
  function cached(id){try{return JSON.parse(localStorage.getItem(KEY(id)))}catch(e){return null}}
  function save(c){try{localStorage.setItem(KEY(c.spot),JSON.stringify(c))}catch(e){}}
  const inflight={};
  // Returns the cached copy at once (cb), then the fresh one when it lands (cb again).
  function load(spot,cb,force){
    const c=cached(spot.id);if(c)cb(c,true);
    if(!force&&c&&Date.now()-c.fetchedAt<10*MIN)return;
    if(navigator.onLine===false){if(!c)cb(null,false,"offline");return;}
    if(inflight[spot.id])return;
    inflight[spot.id]=conditions(spot).then(n=>{
      // keep any piece that failed this time from the last good copy, marked with its old time
      if(c)for(const k of ["tide","level","stationWind","stationPressure","waterTemp","forecast","marine","river"])if(!n[k]&&c[k]&&n.errors[k])n[k]=c[k];
      save(n);cb(n,false);}).catch(e=>cb(c,false,String(e))).finally(()=>{delete inflight[spot.id];});
  }

  // ---------- helpers for the screens ----------
  const age=at=>{if(!at)return "";const m=Math.round((Date.now()-at)/MIN);if(m<1)return "just now";if(m<60)return m+" min ago";const h=Math.round(m/60);return h<48?h+" hr ago":Math.round(h/24)+" days ago";};
  const stale=(at,kind)=>!at||Date.now()-at>LIMITS[kind];
  const compass=d=>d==null?"":["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"][Math.round(((d%360)+360)%360/22.5)%16];
  // Pressure trend over the last 3 hours: station first (measured), else the forecast model.
  function pressure(c){
    if(c.stationPressure&&c.stationPressure.change!=null&&c.stationPressure.hours>=2&&!stale(c.stationPressure.at,"measured"))
      return {v:c.stationPressure.v,change:c.stationPressure.change*3/c.stationPressure.hours,src:c.stationPressure.src,at:c.stationPressure.at,station:c.stationPressure.station};
    if(c.forecast){const h=c.forecast.hourly,now=Date.now(),i=h.findIndex(x=>x.t>now)-1;
      if(i>=3)return {v:h[i].pressure,change:h[i].pressure-h[i-3].pressure,src:c.forecast.src,at:c.forecast.at};}
    return null;
  }
  const trend=ch=>ch==null?"":ch>1?"rising":ch<-1?"falling":"steady";
  // Wind now: a fresh nearby station reading beats the model.
  function windNow(c){
    if(c.stationWind&&!stale(c.stationWind.at,"measured"))return {speed:c.stationWind.speed,gust:c.stationWind.gust,dir:c.stationWind.dir,src:c.stationWind.src,at:c.stationWind.at,station:c.stationWind.station,measured:true};
    if(c.forecast)return {speed:c.forecast.now.wind,gust:c.forecast.now.gust,dir:c.forecast.now.dir,src:c.forecast.src,at:c.forecast.at,measured:false};
    return null;
  }
  function nextTides(c,n){if(!c.tide)return [];const now=Date.now();return c.tide.hilo.filter(x=>x.t>now).slice(0,n||4);}
  // Measured minus predicted water level (wind push on Texas bays is often 0.5 ft or more).
  function tideOffset(c){
    if(!c.tide||!c.level||!c.level.points||!c.level.points.length)return null;
    const p=c.level.points.at(-1);if(!p||stale(p.t,"measured"))return null;
    const cv=c.tide.curve;let j=cv.findIndex(x=>x.t>=p.t);if(j<1)return null;
    const a=cv[j-1],b=cv[j],pred=a.v+(b.v-a.v)*(p.t-a.t)/(b.t-a.t);
    return {diff:p.v-pred,at:p.t,station:c.level.station};
  }
  // Conditions at a moment (a catch), from a loaded conditions object. Only fills what the data
  // actually covers for that time: measured readings within 1 hour, forecast hours within 90 minutes,
  // tide predictions inside their 48-hour window. Moon and solunar work for any date (computed here).
  function snapshot(c,t,lat,lng){
    const o={},near=(list,k,win)=>{let b=null;for(const x of list||[]){const d=Math.abs(x.t-t);if(d<=win&&(!b||d<b.d))b={x,d};}return b&&b.x;};
    if(c&&c.tide&&c.tide.curve&&c.tide.curve.length){const cv=c.tide.curve,j=cv.findIndex(x=>x.t>=t);
      if(j>=1){const a=cv[j-1],b=cv[j],v=a.v+(b.v-a.v)*(t-a.t)/(b.t-a.t);o.tide=Math.round(v*100)/100;
        const hl=(c.tide.hilo||[]).find(x=>Math.abs(x.t-t)<=40*MIN);
        o.stage=hl?(hl.type==="H"?"high":"low"):b.v>a.v?"rising":"falling";o.tideSt=c.tide.station.name.slice(0,40);}}
    const sw=c&&c.stationWind,fh=c&&c.forecast&&near(c.forecast.hourly,"t",90*MIN);
    if(sw&&Math.abs(sw.at-t)<=HOUR){o.wind=Math.round(sw.speed);o.gust=sw.gust!=null?Math.round(sw.gust):null;o.wdir=sw.dir;o.windM=true;}
    else if(fh&&fh.wind!=null){o.wind=Math.round(fh.wind);o.gust=fh.gust!=null?Math.round(fh.gust):null;o.wdir=fh.dir;o.windM=false;}
    if(fh&&fh.temp!=null)o.air=Math.round(fh.temp);
    if(fh&&fh.code!=null)o.sky=fh.code;
    if(c&&c.forecast&&fh&&fh.pressure!=null){const h=c.forecast.hourly,i=h.indexOf(fh);o.press=Math.round(fh.pressure*HPA2IN*100)/100;
      if(i>=3)o.ptrend=trend(fh.pressure-h[i-3].pressure);}
    if(c&&c.waterTemp&&Math.abs(c.waterTemp.at-t)<=2*HOUR){o.water=Math.round(c.waterTemp.v*10)/10;o.waterM=true;}
    else if(c&&c.marine&&c.marine.sst!=null&&Math.abs(c.marine.at-t)<=3*HOUR){o.water=Math.round(c.marine.sst*10)/10;o.waterM=false;}
    if(c&&c.lake&&Math.abs(c.lake.at-t)<=3*24*HOUR){o.lake=c.lake.name.slice(0,40);o.lakePct=c.lake.pct;}
    if(c&&c.river&&c.river.flow&&Math.abs((c.river.flow.at||c.river.at||0)-t)<=3*HOUR)o.flow=c.river.flow.v;
    return Object.assign(o,moment(t,lat,lng));
  }
  // Moon, solunar and time of day for any moment: no network needed.
  function moment(t,lat,lng){
    const o={};if(typeof Solunar==="undefined")return o;
    const d=Solunar.forDay(new Date(t),lat,lng);o.moon=d.phaseName;o.ill=Math.round(d.illumination*100);
    const p=d.periods.find(x=>x.start<=t&&x.end>=t);o.sol=p?p.kind:"";
    const sr=+d.sunrise,ss=+d.sunset;
    o.part=!sr||!ss?"":Math.abs(t-sr)<=HOUR?"dawn":Math.abs(t-ss)<=HOUR?"dusk":t<sr||t>ss?"night":t<sr+(ss-sr)/3?"morning":t<sr+2*(ss-sr)/3?"midday":"afternoon";
    return o;
  }
  return {conditions,snapshot,moment,load,cached,refData,miles,nearest,age,stale,compass,pressure,trend,windNow,nextTides,tideOffset,LIMITS,HPA2IN,FAR,
    _test:{ymd,localTime}};
})();
if(typeof module!=="undefined")module.exports=Data;
