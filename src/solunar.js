// Sun, moon and solunar periods, computed on the phone (works offline, any date).
// Major periods: about 2 hours centered on the moon passing overhead (transit) and underfoot.
// Minor periods: about 1 hour centered on moonrise and moonset.
// This is the classic solunar method; it is a timing guide, not a guarantee.
const Solunar=(function(){
  const S=(typeof SunCalc!=="undefined")?SunCalc:require("./vendor-suncalc.js");
  const HOUR=3600e3;
  // Find when the moon is highest (overhead) and lowest (underfoot) during a local day, by sampling
  // its altitude every 5 minutes and refining around the extremes.
  function transits(day0,lat,lng){
    const step=5*60e3,n=24*12;let best={t:0,a:-9},worst={t:0,a:9};
    for(let i=0;i<=n;i++){const t=day0+i*step,a=S.getMoonPosition(new Date(t),lat,lng).altitude;
      if(a>best.a)best={t,a};if(a<worst.a)worst={t,a};}
    const refine=(c,dir)=>{let b=c;for(let t=c.t-step;t<=c.t+step;t+=30e3){const a=S.getMoonPosition(new Date(t),lat,lng).altitude;if(dir*a>dir*b.a)b={t,a};}return b;};
    const up=refine(best,1),down=refine(worst,-1);
    // an extreme at the very edge of the day is really the neighbouring day's transit
    const inside=x=>x.t>day0+step&&x.t<day0+24*HOUR-step;
    return {over:inside(up)?new Date(up.t):null,under:inside(down)?new Date(down.t):null};
  }
  function forDay(date,lat,lng){
    const d=new Date(date);d.setHours(0,0,0,0);const day0=d.getTime(),noon=new Date(day0+12*HOUR);
    const sun=S.getTimes(noon,lat,lng);
    const moon=S.getMoonTimes(d,lat,lng);
    const ill=S.getMoonIllumination(noon);
    const tr=transits(day0,lat,lng);
    const periods=[];
    const add=(c,len,kind,label)=>{if(c)periods.push({kind,label,start:new Date(c.getTime()-len/2),end:new Date(c.getTime()+len/2),center:c});};
    add(tr.over,2*HOUR,"major","Moon overhead");
    add(tr.under,2*HOUR,"major","Moon underfoot");
    add(moon.rise,HOUR,"minor","Moonrise");
    add(moon.set,HOUR,"minor","Moonset");
    periods.sort((a,b)=>a.start-b.start);
    // A period that overlaps sunrise or sunset is traditionally the strongest of the day.
    periods.forEach(p=>{p.prime=[sun.sunrise,sun.sunset].some(s=>s&&Math.abs(s-p.center)<=90*60e3);});
    return {sunrise:sun.sunrise,sunset:sun.sunset,dawn:sun.dawn,dusk:sun.dusk,
      moonrise:moon.rise||null,moonset:moon.set||null,
      phase:ill.phase,illumination:ill.fraction,phaseName:phaseName(ill.phase),periods};
  }
  function phaseName(p){
    if(p<0.03||p>0.97)return "New moon";if(p<0.22)return "Waxing crescent";if(p<0.28)return "First quarter";
    if(p<0.47)return "Waxing gibbous";if(p<0.53)return "Full moon";if(p<0.72)return "Waning gibbous";
    if(p<0.78)return "Last quarter";return "Waning crescent";
  }
  return {forDay,phaseName};
})();
if(typeof module!=="undefined")module.exports=Solunar;
