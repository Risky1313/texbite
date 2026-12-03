// ---------- Depth lines (like a fishing chart) ----------
// When zoomed in on the coast in Depth mode, the app downloads the raw NOAA NCEI depth grid for
// the area on screen (32-bit numbers, about 5 m apart near the beach) and draws depth lines
// every 1, 2 or 5 ft with the depth written on them, so you can see bars, guts, holes and drop-offs.
// Depths are below average sea level (NAVD88); the tide adds or takes away a foot or two.
const DL={cache:new Map(),busy:false,want:"",z:0};
const NCEI_RAW=(bb)=>`${NCEI}/exportImage?bbox=${bb}&bboxSR=3857&imageSR=3857&size=256,256&format=tiff&compression=None&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image`;
// Read the float TIFF the server sends (uncompressed, 128 px tiles or strips)
function readFloatTiff(ab){
  const dv=new DataView(ab),le=dv.getUint16(0)===0x4949,u16=o=>dv.getUint16(o,le),u32=o=>dv.getUint32(o,le);
  const ifd=u32(4),n=u16(ifd),t={};
  for(let i=0;i<n;i++){const e=ifd+2+i*12,tag=u16(e),type=u16(e+2),cnt=u32(e+4),sz=type===3?2:4,vo=cnt*sz>4?u32(e+8):e+8;
    const v=[];for(let k=0;k<cnt&&k<4096;k++)v.push(type===3?u16(vo+k*2):u32(vo+k*4));t[tag]=v;}
  if((t[259]||[1])[0]!==1||(t[258]||[0])[0]!==32)throw new Error("unexpected tiff");
  const W=t[256][0],H=t[257][0],g=new Float32Array(W*H).fill(NaN);
  if(t[324]){const tw=t[322][0],th=t[323][0],across=Math.ceil(W/tw);
    t[324].forEach((o,i)=>{const ox=(i%across)*tw,oy=Math.floor(i/across)*th;
      for(let y=0;y<th;y++){const Y=oy+y;if(Y>=H)break;for(let x=0;x<tw;x++){const X=ox+x;if(X<W)g[Y*W+X]=dv.getFloat32(o+(y*tw+x)*4,le);}}});}
  else{const rps=(t[278]||[H])[0];t[273].forEach((o,i)=>{for(let k=0;k<rps*W&&i*rps*W+k<W*H;k++)g[i*rps*W+k]=dv.getFloat32(o+k*4,le);});}
  for(let i=0;i<g.length;i++)if(!(g[i]>-12000&&g[i]<9000))g[i]=NaN;
  return {W,H,g};
}
// Marching squares: line pieces where the grid crosses each level, joined into lines
function isolines(G,level){
  const {W,H,g}=G,segs=[];
  const P=(x,y)=>g[y*W+x],lerp=(a,b)=>(level-a)/(b-a);
  for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){
    const a=P(x,y),b=P(x+1,y),c=P(x+1,y+1),d=P(x,y+1);if(a!==a||b!==b||c!==c||d!==d)continue;
    const k=(a>level?8:0)|(b>level?4:0)|(c>level?2:0)|(d>level?1:0);if(k===0||k===15)continue;
    const T=[x+lerp(a,b),y],R=[x+1,y+lerp(b,c)],B=[x+lerp(d,c),y+1],L=[x,y+lerp(a,d)];
    const add=(p,q)=>segs.push([p,q]);
    switch(k){case 1:case 14:add(L,B);break;case 2:case 13:add(B,R);break;case 3:case 12:add(L,R);break;case 4:case 11:add(T,R);break;
      case 5:add(L,T);add(B,R);break;case 6:case 9:add(T,B);break;case 7:case 8:add(L,T);break;case 10:add(T,R);add(L,B);break;}}
  // join pieces end to end
  const key=p=>Math.round(p[0]*1000)+","+Math.round(p[1]*1000),ends=new Map();
  segs.forEach((s,i)=>{[0,1].forEach(j=>{const k=key(s[j]);(ends.get(k)||ends.set(k,[]).get(k)).push(i);});});
  const used=new Uint8Array(segs.length),lines=[];
  for(let i=0;i<segs.length;i++){if(used[i])continue;used[i]=1;const line=[segs[i][0],segs[i][1]];
    for(const dir of [1,0]){for(;;){const tip=dir?line[line.length-1]:line[0],c=(ends.get(key(tip))||[]).find(j=>!used[j]);if(c==null)break;used[c]=1;
      const s=segs[c],nxt=key(s[0])===key(tip)?s[1]:s[0];dir?line.push(nxt):line.unshift(nxt);}}
    if(line.length>=4)lines.push(line);}
  return lines;
}
// Smooth corners a little (Chaikin) so lines look drawn, not pixelated
function smooth(l){if(l.length<3)return l;const o=[l[0]];for(let i=0;i<l.length-1;i++){const [a,b]=[l[i],l[i+1]];o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]);}o.push(l[l.length-1]);return o;}
function depthLevels(z){const all=[1,2,3,4,5,6,7,8,9,10,12,14,16,18,20,25,30,35,40,45,50,60,70,80,90,100,120,150];
  return all.filter(d=>z>=15?true:z>=14?(d<=10?d%2===0:d%5===0):d%5===0);}
// Raw depth grids are kept per tile; lines are drawn for the tide right now (off = feet the water
// stands above NAVD88, the datum of the depth survey), so a line marked 6 is 6 ft deep at this moment.
const GRIDS=new Map();
function depthGrid(x,y,z){const k=z+"/"+x+"/"+y;if(GRIDS.has(k))return GRIDS.get(k);
  const p=fetch(NCEI_RAW(tileBBox(x,y,z))).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.arrayBuffer();}).then(readFloatTiff).catch(()=>{GRIDS.delete(k);return null;});
  GRIDS.set(k,p);if(GRIDS.size>80)GRIDS.delete(GRIDS.keys().next().value);return p;}
async function depthTile(x,y,z,off){off=Math.round((off||0)*10)/10;const k=z+"/"+x+"/"+y+"@"+off;if(DL.cache.has(k))return DL.cache.get(k);
  const p=depthGrid(x,y,z).then(G=>{if(!G)return [];const n=2**z,feats=[];
      const toLL=(px,py)=>{const X=(x+px/G.W)/n,Y=(y+py/G.H)/n;return [+(X*360-180).toFixed(6),+(Math.atan(Math.sinh(Math.PI*(1-2*Y)))*180/Math.PI).toFixed(6)];};
      for(const d of depthLevels(z)){const surv=d-off;if(surv<=0.2)continue;for(const l of isolines(G,-surv*FT))feats.push({type:"Feature",properties:{d,major:d%5===0?1:0},geometry:{type:"LineString",coordinates:smooth(l).map(p=>toLL(p[0],p[1]))}});}
      return feats;});
  DL.cache.set(k,p);if(DL.cache.size>120)DL.cache.delete(DL.cache.keys().next().value);return p;}
// Labels sit on their own copy of the data: if the label font can't load (no signal), the lines still draw
function setDepthLines(fc){MAP.getSource("depthlines").setData(fc);const l=MAP.getSource("depthlabels");if(l)l.setData(fc);}
function updateDepthLines(){
  if(!MAP||!MAP.getSource("depthlines"))return;const p=mapPrefs(),zf=MAP.getZoom();
  if(p.mode!=="depth"||zf<12.5||offlineNow()&&!("caches" in window)){if(DL.want){DL.want="";setDepthLines(EMPTY);Chan.show([],null);}return;}
  const z=Math.max(13,Math.min(16,Math.round(zf))),b=MAP.getBounds(),tx=lng=>Math.floor((lng+180)/360*2**z),
    ty=lat=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z);};
  const tiles=[];for(let x=tx(b.getWest());x<=tx(b.getEast());x++)for(let y=ty(b.getNorth());y<=ty(b.getSouth());y++)tiles.push([x,y]);
  if(tiles.length>30)return;const c=MAP.getCenter();
  Promise.all([Tide.now(c.lat,c.lng),Chan.inView(b)]).then(([t,ch])=>{const off=t?t.off:0;const want=z+":"+tiles.map(t=>t.join(",")).join(";")+"@"+off.toFixed(1)+"#"+ch.map(x=>x.id).join(",");
    DL.tide=t;DL.chan=ch;depthHint();Chan.show(ch,t);if(want===DL.want)return;DL.want=want;
    Promise.all(tiles.map(([x,y])=>depthTile(x,y,z,off))).then(all=>{if(DL.want!==want)return;setDepthLines({type:"FeatureCollection",features:Chan.mask(all.flat(),ch)});});});
}

// ---------- cast yardage from your GPS ----------
// Rings at 25 to 150 yards around you in Depth mode, and a line with the yardage to any spot you tap,
// so you can judge how far to cast to reach a depth line.
const YD=0.9144;
const Range={me:null,to:null,watching:false,
  here(p){this.me={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,at:Date.now()};
    const ll=[this.me.lng,this.me.lat];
    if(MAP){if(!meMarker){const d=document.createElement("div");d.className="medot";meMarker=new maplibregl.Marker({element:d}).setLngLat(ll).addTo(MAP);}else meMarker.setLngLat(ll);}
    this.draw();},
  watch(){if(this.watching||!navigator.geolocation)return;this.watching=true;
    navigator.geolocation.watchPosition(p=>this.here(p),()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});},
  yards(a,b){return Data.miles(a.lat,a.lng,b.lat,b.lng)*1760;},
  label(yd){return yd<1760?Math.round(yd)+" yd":fmt.n(yd/1760,yd<17600?1:0)+" mi";},
  cast(lat,lng){this.to=lat==null?null:{lat,lng};this.draw();
    if(!this.to||!MAP)return;const c=$("#mCard"),ch=c&&!c.hidden?c.offsetHeight:0,H=MAP.getContainer().offsetHeight;
    const me=this.me&&this.yards(this.me,this.to)<1760?this.me:null;
    if(me){const b=[[Math.min(me.lng,lng),Math.min(me.lat,lat)],[Math.max(me.lng,lng),Math.max(me.lat,lat)]];
      const cam=MAP.cameraForBounds(b,{padding:{top:130,bottom:ch+50,left:60,right:60}});
      if(cam)MAP.easeTo({center:cam.center,zoom:Math.min(cam.zoom,MAP.getZoom()),duration:450});return;}
    const pt=MAP.project([lng,lat]);if(pt.y>H-ch-40){const W=MAP.getContainer().offsetWidth;MAP.easeTo({center:MAP.unproject([W/2+(pt.x-W/2),H/2+(pt.y-(H-ch)/2)]),duration:400});}},
  ring(c,yd){const m=yd*YD,dlat=m/111320,dlng=m/(111320*Math.cos(c.lat*Math.PI/180)),pts=[];
    for(let i=0;i<=72;i++){const a=i/72*2*Math.PI;pts.push([c.lng+dlng*Math.sin(a),c.lat+dlat*Math.cos(a)]);}return pts;},
  draw(){if(!MAP||!MAP.getSource("range"))return;const f=[],l=[],me=this.me;
    const showRings=me&&mapPrefs().mode==="depth"&&MAP.getZoom()>=14.5&&Date.now()-me.at<10*60e3;
    if(showRings)for(const yd of [25,50,75,100,150]){const r=this.ring(me,yd);f.push({type:"Feature",properties:{t:"ring"},geometry:{type:"LineString",coordinates:r}});
      l.push({type:"Feature",properties:{t:"ring",l:yd+" yd"},geometry:{type:"Point",coordinates:r[0]}});}
    let txt=null;
    if(me&&this.to){const yd=this.yards(me,this.to);txt=this.label(yd)+" from you";
      if(yd<1760){f.push({type:"Feature",properties:{t:"cast"},geometry:{type:"LineString",coordinates:[[me.lng,me.lat],[this.to.lng,this.to.lat]]}});
        l.push({type:"Feature",properties:{t:"cast",l:this.label(yd)},geometry:{type:"Point",coordinates:[(me.lng+this.to.lng)/2,(me.lat+this.to.lat)/2]}});}}
    MAP.getSource("range").setData({type:"FeatureCollection",features:f});const s=MAP.getSource("rangelabels");if(s)s.setData({type:"FeatureCollection",features:l});
    const d=$("#cDist");if(d&&this.to)d.textContent=txt?txt+(me.acc>15?` (GPS ±${Math.round(me.acc/YD)} yd)`:""):`${fmt.n(this.to.lat,4)}, ${fmt.n(this.to.lng,4)}`;}};

// ---------- water level right now, against the depth map's datum ----------
// Depth surveys are measured from NAVD88. NOAA gauges report water level above MLLW, and the daily
// Action stores each gauge's NAVD88 (and mean sea level) height above MLLW, so:
// feet of water above NAVD88 now = gauge reading (MLLW) - NAVD88 above MLLW.
const Tide={cache:{},
  async now(lat,lng){if(offlineNow())return null;const R=await Data.refData().catch(()=>null);if(!R)return null;
    let best=null;for(const s of R.stations){if(s.navd==null&&s.msl==null)continue;if(!(s.has.includes("level")||s.has.includes("tide")))continue;
      const d=Data.miles(lat,lng,s.lat,s.lng);if(d<=20&&(!best||d<best.d))best={s,d};}
    if(!best)return null;const s=best.s,k=s.id,c=this.cache[k];if(c&&Date.now()-c.got<6*60e3)return c.v;
    const NO="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=TexBite&units=english&time_zone=lst_ldt&format=json&datum=MLLW&station="+s.id;
    const p=(async()=>{let v=null,kind=null,at=Date.now();
      if(s.has.includes("level")){const j=await getJ(NO+"&product=water_level&date=latest",8000).catch(()=>null);const d=j&&j.data&&j.data.at(-1);
        if(d&&isFinite(parseFloat(d.v))){v=parseFloat(d.v);kind="measured";at=new Date(d.t.replace(" ","T")).getTime();}}
      if(v==null){const j=await getJ(NO+"&product=predictions&date=today&interval=6",8000).catch(()=>null);const ps=(j&&j.predictions||[]).map(x=>({t:new Date(x.t.replace(" ","T")).getTime(),v:parseFloat(x.v)}));
        const n=Date.now();const q=ps.reduce((a,x)=>!a||Math.abs(x.t-n)<Math.abs(a.t-n)?x:a,null);if(q&&Math.abs(q.t-n)<30*60e3){v=q.v;kind="predicted";at=q.t;}}
      if(v==null)return null;const ref=s.navd!=null?"NAVD88":"MSL";
      return {off:+(v-(s.navd!=null?s.navd:s.msl)).toFixed(2),mllw:v,st:s.name,miles:best.d,kind,at,ref};})();
    this.cache[k]={got:Date.now(),v:p};p.then(v=>{if(!v)delete this.cache[k];});return p;}};
function tideTxt(t){if(!t)return "";const sign=t.off>=0?"+":"−";return `water ${sign}${fmt.n(Math.abs(t.off),1)} ft vs average (NOAA ${esc(t.st)}, ${t.kind} ${Data.age(t.at)})`;}
function depthHint(){const h=$("#mModeHint");if(!h||mapPrefs().mode!=="depth"||!MAP||MAP.getZoom()<12.5)return;const t=DL.tide;
  const c=(DL.chan||[])[0];h.textContent=(t?`Depth in feet right now · tide ${t.off>=0?"+":"−"}${fmt.n(Math.abs(t.off),1)} ft (${t.kind})`:"Depth in feet at average sea level")+(c?` · channel surveyed ${new Date(c.date+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})}`:"");}

// ---------- Army Corps channel surveys (eHydro, refreshed daily by a GitHub Action) ----------
// Recent surveys of the dredged channels. Inside a survey's outline these lines replace the general
// NOAA depth model. Survey depths are feet below MLLW; adding the tide reading (also MLLW) gives depth now.
const Chan={idx:null,files:{},
  index(){return this.idx||(this.idx=getJ("data/channels/index.json").then(j=>j.channels||[]).catch(()=>{this.idx=null;return [];}));},
  async inView(b){const all=await this.index();const v=[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
    const hit=all.filter(c=>c.b&&c.b[0]<=v[2]&&c.b[2]>=v[0]&&c.b[1]<=v[3]&&c.b[3]>=v[1]).slice(0,6);
    await Promise.all(hit.map(c=>this.files[c.id]||(this.files[c.id]=getJ("data/channels/"+c.file,30000).catch(()=>{delete this.files[c.id];return null;}))));
    const out=[];for(const c of hit){const g=await this.files[c.id];if(g)out.push(Object.assign({gj:g},c));}return out;},
  async near(lat,lng){const all=await this.index();const hit=all.filter(c=>this.inside([c],lng,lat));
    await Promise.all(hit.map(c=>this.files[c.id]||(this.files[c.id]=getJ("data/channels/"+c.file,30000).catch(()=>{delete this.files[c.id];return null;}))));
    const out=[];for(const c of hit){const g=await this.files[c.id];if(g)out.push(Object.assign({gj:g},c));}return out;},
  show(ch,t){if(!MAP||!MAP.getSource("channels"))return;const add=t?t.mllw:0;
    const feats=ch.flatMap(c=>c.gj.features.map(f=>({type:"Feature",properties:{c:Math.round(f.properties.c+add)},geometry:f.geometry})));
    const fc={type:"FeatureCollection",features:feats};MAP.getSource("channels").setData(fc);const l=MAP.getSource("channellabels");if(l)l.setData(fc);},
  inside(ch,x,y){return ch.some(c=>c.b&&x>=c.b[0]&&x<=c.b[2]&&y>=c.b[1]&&y<=c.b[3]&&(c.poly||[]).some(r=>inRing(r,x,y)));},
  // cut the general depth lines where a channel survey covers the water
  mask(feats,ch){if(!ch.length)return feats;const out=[];
    for(const f of feats){let run=[];const flush=()=>{if(run.length>=3)out.push({type:"Feature",properties:f.properties,geometry:{type:"LineString",coordinates:run}});run=[];};
      for(const pt of f.geometry.coordinates){if(this.inside(ch,pt[0],pt[1]))flush();else run.push(pt);}flush();}
    return out;},
  // depth at a point from the nearest survey contour (within about 25 yards)
  at(ch,lat,lng){let best=null;const kx=Math.cos(lat*Math.PI/180);
    for(const c of ch){if(!this.inside([c],lng,lat))continue;for(const f of c.gj.features){const ls=f.geometry.type==="LineString"?[f.geometry.coordinates]:f.geometry.coordinates;
      for(const l of ls)for(const [x,y] of l){const d=Math.hypot((x-lng)*kx,y-lat)*111320;if(!best||d<best.d)best={d,c:f.properties.c,ch:c};}}}
    return best&&best.d<25?best:null;}};
