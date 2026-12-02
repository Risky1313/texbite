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
async function depthTile(x,y,z){const k=z+"/"+x+"/"+y;if(DL.cache.has(k))return DL.cache.get(k);
  const p=fetch(NCEI_RAW(tileBBox(x,y,z))).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.arrayBuffer();}).then(readFloatTiff)
    .then(G=>{const n=2**z,feats=[];
      const toLL=(px,py)=>{const X=(x+px/G.W)/n,Y=(y+py/G.H)/n;return [+(X*360-180).toFixed(6),+(Math.atan(Math.sinh(Math.PI*(1-2*Y)))*180/Math.PI).toFixed(6)];};
      for(const d of depthLevels(z))for(const l of isolines(G,-d*FT))feats.push({type:"Feature",properties:{d,major:d%5===0?1:0},geometry:{type:"LineString",coordinates:smooth(l).map(p=>toLL(p[0],p[1]))}});
      return feats;}).catch(()=>{DL.cache.delete(k);return [];});
  DL.cache.set(k,p);if(DL.cache.size>120)DL.cache.delete(DL.cache.keys().next().value);return p;}
// Labels sit on their own copy of the data: if the label font can't load (no signal), the lines still draw
function setDepthLines(fc){MAP.getSource("depthlines").setData(fc);const l=MAP.getSource("depthlabels");if(l)l.setData(fc);}
function updateDepthLines(){
  if(!MAP||!MAP.getSource("depthlines"))return;const p=mapPrefs(),zf=MAP.getZoom();
  if(p.mode!=="depth"||zf<12.5||offlineNow()&&!("caches" in window)){if(DL.want){DL.want="";setDepthLines(EMPTY);}return;}
  const z=Math.max(13,Math.min(16,Math.round(zf))),b=MAP.getBounds(),tx=lng=>Math.floor((lng+180)/360*2**z),
    ty=lat=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z);};
  const tiles=[];for(let x=tx(b.getWest());x<=tx(b.getEast());x++)for(let y=ty(b.getNorth());y<=ty(b.getSouth());y++)tiles.push([x,y]);
  if(tiles.length>30)return;const want=z+":"+tiles.map(t=>t.join(",")).join(";");if(want===DL.want)return;DL.want=want;
  Promise.all(tiles.map(([x,y])=>depthTile(x,y,z))).then(all=>{if(DL.want!==want)return;setDepthLines({type:"FeatureCollection",features:all.flat()});});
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
