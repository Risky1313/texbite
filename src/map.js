// ---------- Map: four simple modes, tap anywhere for a fishing report of that spot ----------
// Fishing: satellite photo with piers, jetties, ramps, parks and catches.
// Depth: water depth in colored bands (feet) with chart soundings when zoomed in.
// Weather: rain radar and NWS warnings. Street: road map.
// Tapping the map opens a card for that point: depth there, active warnings, conditions now,
// a bite outlook, and what's caught there (crew catches, nearby reports, season, baits, TPWD limits).
let MAP=null,markers={},meMarker=null;
function loadMapLib(){
  if(window.maplibregl)return Promise.resolve();
  return new Promise((res,rej)=>{const l=document.createElement("link");l.rel="stylesheet";l.href="vendor/maplibre-gl.css";document.head.appendChild(l);
    const s=document.createElement("script");s.src="vendor/maplibre-gl.js";s.onload=res;s.onerror=()=>rej(new Error("map library didn't load"));document.head.appendChild(s);});
}
const FT=0.3048;
const DEPTH_BANDS=[[0,2,"#D4F1F9"],[2,4,"#B5E5F3"],[4,6,"#96D7EC"],[6,8,"#78C6E3"],[8,10,"#5DB4D9"],[10,15,"#4398C9"],[15,20,"#2F7DB6"],[20,30,"#2063A0"],[30,50,"#164A84"],[50,100,"#0F3466"],[100,10000,"#0A2247"]];
const NCEI="https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer";
const DEPTH_RULE=encodeURIComponent(JSON.stringify({rasterFunction:"Colormap",rasterFunctionArguments:{
  Colormap:DEPTH_BANDS.map((b,i)=>[i+1,...[1,3,5].map(j=>parseInt(b[2].slice(j,j+2),16))]),
  Raster:{rasterFunction:"Remap",rasterFunctionArguments:{InputRanges:DEPTH_BANDS.flatMap(b=>[-b[1]*FT,-b[0]*FT]),OutputValues:DEPTH_BANDS.map((b,i)=>i+1),NoDataRanges:[0,100000],AllowUnmatched:false}}},variableName:"Raster"}));
const DEPTH_TILES=`${NCEI}/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&f=image&renderingRule=${DEPTH_RULE}`;
const USGS_IMG="https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}";
const ENC_PARAMS=encodeURIComponent(JSON.stringify({ECDISParameters:{version:"10.9",DynamicParameters:{Parameter:[
  {name:"DisplayDepthUnits",value:2},{name:"TwoDepthShades",value:2},{name:"SafetyContour",value:2},{name:"ShallowContour",value:1},{name:"DeepContour",value:3},{name:"AreaSymbolizationType",value:2},{name:"DisplayCategory",value:"1,2,4"}]}}}));
const MODES=[["fish","Fishing","🎣"],["depth","Depth","🌊"],["street","Street","🛣"]];
function mapPrefs(){let p=null;try{p=JSON.parse(localStorage.getItem("tb-map"))}catch(e){}
  p=Object.assign({mode:"fish",places:true,cams:true,catches:true,warnings:true,radar:false,chart:false,gauges:false,river:false,topo:false},p||{});
  if(!MODES.some(m=>m[0]===p.mode))p.mode="fish";return p;}
function saveMapPrefs(p){try{localStorage.setItem("tb-map",JSON.stringify(p))}catch(e){}}
function radarStamp(){return Math.floor(Date.now()/300000);}
const RADAR=()=>"https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t="+radarStamp();
const EMPTY={type:"FeatureCollection",features:[]};
function mapStyleSpec(){
  const esri=s=>`https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`;
  return {version:8,glyphs:"https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources:{
    sat:{type:"raster",tiles:[esri("World_Imagery")],tileSize:256,maxzoom:19,attribution:"Imagery © Esri, Maxar, Earthstar Geographics"},
    satoff:{type:"raster",tiles:[USGS_IMG],tileSize:256,maxzoom:16,attribution:"Imagery: USGS The National Map"},
    labels:{type:"raster",tiles:[esri("Reference/World_Boundaries_and_Places")],tileSize:256,maxzoom:19},
    osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,maxzoom:19,attribution:"© OpenStreetMap contributors"},
    topo:{type:"raster",tiles:["https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}"],tileSize:256,maxzoom:16,attribution:"USGS The National Map"},
    depth:{type:"raster",tiles:[DEPTH_TILES],tileSize:256,minzoom:8,maxzoom:16,attribution:"Depths: NOAA NCEI elevation models"},
    chart:{type:"raster",tiles:[`https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png&transparent=true&f=image&display_params=${ENC_PARAMS}`],tileSize:512,minzoom:12,maxzoom:18,attribution:"Soundings: NOAA charts (not for navigation)"},
    radar:{type:"raster",tiles:[RADAR()],tileSize:256,maxzoom:10,attribution:"Radar: NWS via Iowa Environmental Mesonet"},
    river:{type:"raster",tiles:["https://tpwd.texas.gov/arcgis/rest/services/Inland/River_Access_and_Conservation_Areas/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&transparent=true&f=image"],tileSize:512,minzoom:7,attribution:"River access: TPWD"},
    warnings:{type:"geojson",data:EMPTY},places:{type:"geojson",data:EMPTY},cams:{type:"geojson",data:EMPTY},vids:{type:"geojson",data:EMPTY},stations:{type:"geojson",data:EMPTY},catches:{type:"geojson",data:EMPTY},tap:{type:"geojson",data:EMPTY},lakehl:{type:"geojson",data:EMPTY},range:{type:"geojson",data:EMPTY},rangelabels:{type:"geojson",data:EMPTY},lakedepth:{type:"geojson",data:EMPTY},lakelabels:{type:"geojson",data:EMPTY},depthlines:{type:"geojson",data:EMPTY,tolerance:0.2},depthlabels:{type:"geojson",data:EMPTY,tolerance:0.2},channels:{type:"geojson",data:EMPTY,tolerance:0.2},channellabels:{type:"geojson",data:EMPTY,tolerance:0.2}},
  layers:[
    {id:"sat",type:"raster",source:"sat"},{id:"satoff",type:"raster",source:"satoff",layout:{visibility:"none"}},{id:"osm",type:"raster",source:"osm"},{id:"topo",type:"raster",source:"topo"},
    {id:"depth",type:"raster",source:"depth",paint:{"raster-opacity":0.8}},
    {id:"lakedepth-line",type:"line",source:"lakedepth",minzoom:10,paint:{"line-color":["interpolate",["linear"],["get","d"],0,"#ADE8F4",10,"#3296CD",30,"#114282",80,"#081C42"],"line-width":1.2}},
    {id:"lakedepth-label",type:"symbol",source:"lakelabels",minzoom:13,layout:{"symbol-placement":"line","text-field":["concat",["to-string",["get","d"]]," ft"],"text-font":["Noto Sans Regular"],"text-size":11},paint:{"text-color":"#fff","text-halo-color":"#0C2C60","text-halo-width":1.5}},
    {id:"labels",type:"raster",source:"labels"},
    {id:"depthlines-line",type:"line",source:"depthlines",paint:{"line-color":["case",["==",["get","major"],1],"rgba(10,30,60,.85)","rgba(10,30,60,.55)"],"line-width":["case",["==",["get","major"],1],1.4,0.8]}},
    {id:"depthlines-label",type:"symbol",source:"depthlabels",layout:{"symbol-placement":"line","symbol-spacing":220,"text-field":["to-string",["get","d"]],"text-font":["Noto Sans Regular"],"text-size":["case",["==",["get","major"],1],13,11],"text-keep-upright":true,"text-max-angle":35},paint:{"text-color":"#0A1E3C","text-halo-color":"rgba(255,255,255,.95)","text-halo-width":2}},
    {id:"chan-line",type:"line",source:"channels",paint:{"line-color":["case",["==",["%",["get","c"],5],0],"rgba(0,70,90,.95)","rgba(0,70,90,.6)"],"line-width":["case",["==",["%",["get","c"],5],0],1.5,0.9]}},
    {id:"chan-label",type:"symbol",source:"channellabels",layout:{"symbol-placement":"line","symbol-spacing":200,"text-field":["to-string",["get","c"]],"text-font":["Noto Sans Regular"],"text-size":12,"text-keep-upright":true,"text-max-angle":35},paint:{"text-color":"#003A4A","text-halo-color":"rgba(255,255,255,.95)","text-halo-width":2}},
    {id:"chart",type:"raster",source:"chart",paint:{"raster-opacity":0.9}},
    {id:"river",type:"raster",source:"river"},
    {id:"radar",type:"raster",source:"radar",paint:{"raster-opacity":0.7}},
    {id:"warn-fill",type:"fill",source:"warnings",paint:{"fill-color":["get","c"],"fill-opacity":0.22}},
    {id:"warn-line",type:"line",source:"warnings",paint:{"line-color":["get","c"],"line-width":2}},
    {id:"stations",type:"circle",source:"stations",minzoom:6,paint:{"circle-radius":5,"circle-color":["match",["get","t"],"lake","#1C6E8C","#0B3954"],"circle-stroke-color":"#fff","circle-stroke-width":2}},
    {id:"stations-label",type:"symbol",source:"stations",minzoom:10,layout:{"text-field":["get","n"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.1],"text-anchor":"top","text-optional":true},paint:{"text-color":"#0B3954","text-halo-color":"#fff","text-halo-width":1.5}},
    {id:"catches-dot",type:"circle",source:"catches",paint:{"circle-radius":["interpolate",["linear"],["zoom"],6,3,12,6],"circle-color":["get","c"],"circle-stroke-color":"#fff","circle-stroke-width":2}},
    {id:"catches-label",type:"symbol",source:"catches",minzoom:12,layout:{"text-field":["get","label"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.1],"text-anchor":"top","text-optional":true},paint:{"text-color":"#fff","text-halo-color":"rgba(0,0,0,.85)","text-halo-width":1.5}},
    {id:"lakehl-line",type:"line",source:"lakehl",paint:{"line-color":"#7FD4F5","line-width":2.5,"line-opacity":0.9}},
    {id:"fa-dot",type:"circle",source:"places",minzoom:11.5,filter:["==",["get","k"],"attractor"],paint:{"circle-radius":["interpolate",["linear"],["zoom"],11.5,3,15,6],"circle-color":PLACE_KINDS.attractor.color,"circle-stroke-color":"#fff","circle-stroke-width":1.5}},
    {id:"places-dot",type:"circle",source:"places",maxzoom:9,filter:["!=",["get","k"],"attractor"],paint:{"circle-radius":["interpolate",["linear"],["zoom"],5,2.5,9,4.5],"circle-color":["match",["get","k"],...Object.entries(PLACE_KINDS).flatMap(([k,v])=>[k,v.color]),"#555"],"circle-stroke-color":"#fff","circle-stroke-width":1}},
    {id:"places-icon",type:"symbol",source:"places",minzoom:9,filter:["!=",["get","k"],"attractor"],layout:{"icon-image":["concat","pk-",["get","k"]],"icon-size":["interpolate",["linear"],["zoom"],9,0.6,13,0.9],"icon-allow-overlap":true,"symbol-sort-key":["match",["get","k"],"pier",0,"jetty",1,"fishing",2,"stocked",2,"access",3,"park",3,4]}},
    {id:"places-label",type:"symbol",source:"places",minzoom:11,filter:["!=",["get","k"],"attractor"],layout:{"text-field":["get","n"],"text-font":["Noto Sans Regular"],"text-size":12,"text-offset":[0,1.4],"text-anchor":"top","text-max-width":9,"text-optional":true},paint:{"text-color":"#fff","text-halo-color":"rgba(0,0,0,.85)","text-halo-width":1.6}},
    {id:"places-cam",type:"symbol",source:"places",minzoom:9,filter:["==",["get","cam"],1],layout:{"icon-image":"cambadge","icon-size":["interpolate",["linear"],["zoom"],9,0.6,13,0.9],"icon-offset":[16,-16],"icon-allow-overlap":true,"icon-ignore-placement":true}},
    {id:"vids-icon",type:"symbol",source:"vids",layout:{"icon-image":"vid","icon-size":["interpolate",["linear"],["zoom"],5,0.5,9,0.65,13,0.9],"icon-allow-overlap":true}},
    {id:"cams-icon",type:"symbol",source:"cams",layout:{"icon-image":["case",["get","live"],"cam","cam-off"],"icon-size":["interpolate",["linear"],["zoom"],5,0.5,9,0.65,13,0.9],"icon-allow-overlap":true,"symbol-sort-key":["case",["get","live"],0,1]}},
    {id:"range-ring",type:"line",source:"range",filter:["==",["get","t"],"ring"],paint:{"line-color":"rgba(255,255,255,.85)","line-width":1.3,"line-dasharray":[3,3]}},
    {id:"range-cast",type:"line",source:"range",filter:["==",["get","t"],"cast"],layout:{"line-cap":"round"},paint:{"line-color":"#F0A443","line-width":3}},
    {id:"range-label",type:"symbol",source:"rangelabels",layout:{"text-field":["get","l"],"text-font":["Noto Sans Regular"],"text-size":["case",["==",["get","t"],"cast"],15,11],"text-allow-overlap":true,"text-ignore-placement":true},paint:{"text-color":["case",["==",["get","t"],"cast"],"#1B1205","#fff"],"text-halo-color":["case",["==",["get","t"],"cast"],"#F0A443","rgba(4,13,18,.85)"],"text-halo-width":["case",["==",["get","t"],"cast"],4,2]}},
    {id:"tap-ring",type:"circle",source:"tap",paint:{"circle-radius":11,"circle-color":"rgba(240,164,67,.25)","circle-stroke-color":"#F0A443","circle-stroke-width":3}}]};
}
// Icons drawn on a canvas so they work offline and need no image files: a colored badge with a white symbol.
function placeIcon(kind){
  const r=2,S2=40*r,c=document.createElement("canvas");c.width=c.height=S2;const g=c.getContext("2d");
  g.scale(r,r);g.beginPath();g.arc(20,20,17,0,7);g.fillStyle=PLACE_KINDS[kind].color;g.fill();g.lineWidth=3;g.strokeStyle="#fff";g.stroke();
  g.fillStyle=g.strokeStyle="#fff";g.lineWidth=2.6;g.lineCap="round";g.lineJoin="round";g.beginPath();
  if(kind==="pier"){g.moveTo(9,15);g.lineTo(31,15);g.moveTo(14,15);g.lineTo(14,29);g.moveTo(20,15);g.lineTo(20,29);g.moveTo(26,15);g.lineTo(26,29);g.stroke();
    g.beginPath();g.moveTo(9,29);g.quadraticCurveTo(12,26,15,29);g.quadraticCurveTo(18,32,21,29);g.quadraticCurveTo(24,26,27,29);g.quadraticCurveTo(29,31,31,29);g.lineWidth=1.8;g.stroke();}
  else if(kind==="jetty"){[[12,24,5],[20,21,5.5],[28,18,5]].forEach(([x,y,s])=>{g.moveTo(x+s,y);g.arc(x,y,s,0,7);});g.fill();
    g.beginPath();g.moveTo(8,31);g.quadraticCurveTo(12,28,16,31);g.quadraticCurveTo(20,34,24,31);g.lineWidth=1.8;g.stroke();}
  else if(kind==="ramp"){g.moveTo(8,28);g.lineTo(32,28);g.lineTo(32,14);g.closePath();g.fill();}
  else if(kind==="access"){g.moveTo(20,7);g.lineTo(20,21);g.moveTo(14,15);g.lineTo(20,21);g.lineTo(26,15);g.stroke();
    g.beginPath();g.moveTo(8,28);g.quadraticCurveTo(11,25,14,28);g.quadraticCurveTo(17,31,20,28);g.quadraticCurveTo(23,25,26,28);g.quadraticCurveTo(29,31,32,28);g.lineWidth=2;g.stroke();}
  else if(kind==="attractor"){g.moveTo(20,31);g.lineTo(20,12);g.moveTo(20,22);g.lineTo(12,14);g.moveTo(20,18);g.lineTo(28,11);g.moveTo(14,31);g.lineTo(26,31);g.stroke();}
  else if(kind==="park"){g.moveTo(20,8);g.lineTo(29,21);g.lineTo(24,21);g.lineTo(31,29);g.lineTo(9,29);g.lineTo(16,21);g.lineTo(11,21);g.closePath();g.fill();g.fillRect(18.5,28,3,5);}
  else{g.ellipse(18,20,9,5.5,0,0,7);g.fill();g.beginPath();g.moveTo(26,20);g.lineTo(32,14);g.lineTo(32,26);g.closePath();g.fill();
    g.beginPath();g.arc(14,19,1.4,0,7);g.fillStyle=PLACE_KINDS[kind].color;g.fill();
    if(kind==="stocked"){g.fillStyle="#fff";[[11,10,1.6],[16,8,2.1],[22,10,1.4]].forEach(([x,y,r])=>{g.beginPath();g.arc(x,y,r,0,7);g.fill();});}}
  return {width:S2,height:S2,data:g.getImageData(0,0,S2,S2).data};
}
const offlineNow=()=>navigator.onLine===false;
function applyLayers(){
  if(!MAP||!MAP.getLayer("sat"))return;const p=mapPrefs(),m=p.mode,vis=(id,on)=>{if(MAP.getLayer(id))MAP.setLayoutProperty(id,"visibility",on?"visible":"none");};
  const photo=m==="fish"||m==="depth";
  vis("sat",photo&&!p.topo&&!offlineNow());vis("satoff",photo&&!p.topo&&offlineNow());vis("labels",photo&&!p.topo&&!offlineNow());
  vis("osm",m==="street"&&!p.topo);vis("topo",p.topo);
  vis("depth",m==="depth");vis("chart",m==="depth"&&p.chart);vis("depthlines-line",m==="depth");vis("depthlines-label",m==="depth");vis("chan-line",m==="depth");vis("chan-label",m==="depth");vis("lakedepth-line",m==="depth");vis("lakedepth-label",m==="depth");
  vis("radar",p.radar);
  vis("warn-fill",p.warnings);vis("warn-line",p.warnings);
  ["places-dot","places-icon","places-label","fa-dot"].forEach(l=>vis(l,p.places));
  // live cams: a camera next to a pier or jetty shows as a badge on that place's icon (when places are on)
  vis("cams-icon",p.cams);vis("places-cam",p.cams&&p.places);vis("vids-icon",p.cams);
  if(MAP.getLayer("cams-icon"))MAP.setFilter("cams-icon",p.places?["!=",["get","merged"],1]:null);
  vis("catches-dot",p.catches);vis("catches-label",p.catches);
  vis("stations",p.gauges);vis("stations-label",p.gauges);vis("river",p.river);
  if(MAP.getLayer("depth"))MAP.setPaintProperty("depth","raster-opacity",0.8);
  document.querySelectorAll("#mModes [data-m]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===m));
  // Depth mode has no color key: zoomed in, the lines say the depth in feet
  const lg=$("#mLegend");if(lg){lg.hidden=!(m==="fish"&&p.places);lg.classList.toggle("min",lsGet("tb-legend")!=="open");
    lg.innerHTML=`<b class="lk">Key</b>`+Object.entries(PLACE_KINDS).filter(([k])=>k!=="attractor"||MAP.getZoom()>=11.5).map(([k,v])=>`<span><i style="--c:${v.color}"></i>${v.name}</span>`).join("");}
  const h=$("#mModeHint");if(h)h.textContent=m==="depth"?(MAP.getZoom()<12.5?"":(DL.tide?`Depth in feet right now · tide ${DL.tide.off>=0?"+":"−"}${fmt.n(Math.abs(DL.tide.off),1)} ft (${DL.tide.kind})`:"Depth in feet at average sea level")):"";
}
function setMode(m){const p=mapPrefs();p.mode=m;saveMapPrefs(p);applyLayers();updateDepthLines();Range.draw();}

// ---------- the map page ----------
function renderMap(){
  const el=$("#p-map");
  if(!el.querySelector("#map")){
    el.innerHTML=`<div id="map"></div>
      <button type="button" id="mSearch" class="msearch">Search piers, jetties, parks…</button>
      <div class="mapbtns"><button type="button" id="mMore" class="mbtn" aria-label="More map options">More</button><button type="button" id="mLocate" class="mbtn locbtn" aria-label="Go to my location"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 3.4 3.9 10.3c-.8.3-.7 1.4.1 1.6l6.6 1.5 1.5 6.6c.2.8 1.3.9 1.6.1l6.9-16.7c.2-.5-.3-1-.8-.8z"/></svg></button></div>
      <div class="legend" id="mLegend" hidden></div>
      <div id="mWarn" class="warnchip" hidden></div>
      <div class="modes" id="mModes" role="group" aria-label="Map mode">${MODES.map(([k,n,i])=>`<button type="button" data-m="${k}"><span aria-hidden="true">${i}</span>${n}</button>`).join("")}</div>
      <div class="modehint" id="mModeHint"></div>
      ${lsGet("tb-hint2")?"":`<div class="maphint" id="mHint">Tap anywhere on the map, or on a pier or jetty, to see depth, fish and conditions there</div>`}
      <div class="mcard" id="mCard" hidden></div>`;
    swipeDown($("#mCard"),closeCard,()=>$("#mCard").classList.add("tall"));
    loadMapLib().then(initMap).catch(e=>{el.querySelector("#map").innerHTML=`<div class="card" style="margin:16px"><p class="muted" style="margin:0">The map needs a connection the first time it opens. ${esc(e.message)}</p></div>`;});
  }else if(MAP){MAP.resize();drawMarkers();if(MAP.getSource("places")&&placesData.k!==String(craft()))placesData();}
}
// Places on the map (every public boat ramp shows once you pick Kayak or Boat on the Me tab)
function placesData(){placesData.k=String(craft());
  return Promise.all([loadPlaces(),loadCams()]).then(([list,cams])=>{const shown=list.filter(placeShown);
    // piers, jetties and fishing spots with a camera right there get the camera badge, and that camera hides behind the place's icon
    const merged=new Set(),withCam=new Set();
    // (each pier or jetty takes only its closest camera; other cameras nearby keep their own symbol)
    const pick={};cams.forEach(c=>{let best=null,bd=CAM_MERGE;shown.forEach(p=>{if(p.k!=="pier"&&p.k!=="jetty"&&p.k!=="fishing")return;const d=Data.miles(c.lat,c.lng,p.lat,p.lng);if(d<bd){bd=d;best=p;}});
      if(best&&(!pick[best.id]||pick[best.id].d>bd))pick[best.id]={c,d:bd};});
    Object.entries(pick).forEach(([pid,x])=>{merged.add(x.c.id);withCam.add(pid);});
    const s=MAP&&MAP.getSource("places");if(s)s.setData({type:"FeatureCollection",features:shown.map(p=>({type:"Feature",geometry:{type:"Point",coordinates:[p.lng,p.lat]},properties:{id:p.id,k:p.k,n:p.n,cam:withCam.has(p.id)?1:0}}))});
    const cs=MAP&&MAP.getSource("cams");if(cs)cs.setData({type:"FeatureCollection",features:cams.map(c=>({type:"Feature",geometry:{type:"Point",coordinates:[c.lng,c.lat]},properties:{id:c.id,n:c.n,live:!!c.live,merged:merged.has(c.id)?1:0}}))});});}
// Today's videos: a marker for each stretch of coast with a video posted today
function vidsData(){return loadVids().then(()=>{const s=MAP&&MAP.getSource("vids");
  if(s)s.setData({type:"FeatureCollection",features:vidAreas().map(a=>({type:"Feature",geometry:{type:"Point",coordinates:[a.lng,a.lat]},properties:{id:a.id,n:a.n}}))});});}
function showMe(fly){
  if(!navigator.geolocation){if(fly)toast("Location isn't available");return;}
  // the button pulses while it finds you, then turns solid while the map is centered on you
  const b=$("#mLocate"),done=on=>{if(b){b.classList.remove("busy");b.classList.toggle("on",!!on);}};
  if(b&&fly===true)b.classList.add("busy");
  navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.longitude,p.coords.latitude];if(fly===true)done(true);
    try{localStorage.setItem("tb-here",JSON.stringify({lat:ll[1],lng:ll[0],at:Date.now()}))}catch(e){}
    Range.here(p);Range.watch();
    if(fly)MAP.flyTo({center:ll,zoom:Math.max(MAP.getZoom(),fly===true?14:11)});},()=>{done(false);if(fly===true)toast("Location permission is off");},{enableHighAccuracy:true,timeout:10000});
}
function initMap(){
  let saved=null;try{saved=JSON.parse(localStorage.getItem("tb-mapview"))}catch(e){}
  const start=saved||TX_CENTER;
  MAP=new maplibregl.Map({container:"map",style:mapStyleSpec(),center:[start.lng,start.lat],zoom:start.zoom,maxZoom:19,attributionControl:{compact:true},dragRotate:false,pitchWithRotate:false});
  MAP.touchZoomRotate.disableRotation();
  if(!saved)showMe("first");
  MAP.on("moveend",()=>{const c=MAP.getCenter();try{localStorage.setItem("tb-mapview",JSON.stringify({lat:c.lat,lng:c.lng,zoom:MAP.getZoom()}))}catch(e){}applyLayers();loadLakeDepth();warnChip();updateDepthLines();Range.draw();});
  MAP.on("load",()=>{
    Object.keys(PLACE_KINDS).forEach(k=>{if(!MAP.hasImage("pk-"+k))MAP.addImage("pk-"+k,placeIcon(k),{pixelRatio:2});});
    if(!MAP.hasImage("cam")){MAP.addImage("cam",camIcon(false),{pixelRatio:2});MAP.addImage("cam-off",camIcon(true),{pixelRatio:2});MAP.addImage("cambadge",camBadge(),{pixelRatio:2});MAP.addImage("vid",vidIcon(),{pixelRatio:2});}
    applyLayers();drawMarkers();
    placesData();vidsData();
    Data.refData().then(R=>MAP.getSource("stations").setData({type:"FeatureCollection",features:
      R.stations.map(s=>({type:"Feature",geometry:{type:"Point",coordinates:[s.lng,s.lat]},properties:{n:s.name,t:"noaa"}})).concat(
      R.lakes.map(l=>({type:"Feature",geometry:{type:"Point",coordinates:[l.lng,l.lat]},properties:{n:l.name+(l.pct!=null?" · "+(+l.pct).toFixed(1)+"% full":""),t:"lake"}})))}));
    Warn.load().then(drawWarnings);loadLakeDepth();
  });
  setInterval(()=>{if(page()!=="map")return;const p=mapPrefs();if(p.radar&&MAP.getSource("radar"))MAP.getSource("radar").setTiles([RADAR()]);Warn.load().then(drawWarnings);},300000);
  addEventListener("online",applyLayers);addEventListener("offline",applyLayers);
  // Tap: a catch opens it; anything else (a place or open water) opens the spot card
  MAP.on("click",e=>{
    const f=MAP.queryRenderedFeatures(e.point,{layers:["cams-icon","vids-icon","catches-dot","places-icon","places-dot","fa-dot"].filter(l=>MAP.getLayer(l)&&MAP.getLayoutProperty(l,"visibility")!=="none")});
    const cm=f.find(x=>x.layer.id==="cams-icon");if(cm){camSheet(cm.properties.id);return;}
    const vd=f.find(x=>x.layer.id==="vids-icon");if(vd){vidSheet(vd.properties.id);return;}
    const k=f.find(x=>x.layer.id==="catches-dot");if(k){location.hash="#catch-"+k.properties.id;return;}
    const pl=f.find(x=>x.layer.id.startsWith("places")||x.layer.id==="fa-dot");
    if(pl){const p=(PLACES||[]).find(x=>x.id===pl.properties.id);if(p)return spotCard({lat:p.lat,lng:p.lng,place:p});}
    spotCard({lat:e.lngLat.lat,lng:e.lngLat.lng});});
  ["cams-icon","vids-icon","places-icon","places-dot","fa-dot","catches-dot"].forEach(l=>{MAP.on("mouseenter",l,()=>MAP.getCanvas().style.cursor="pointer");MAP.on("mouseleave",l,()=>MAP.getCanvas().style.cursor="");});
  $("#mModes").onclick=e=>{const b=e.target.closest("[data-m]");if(b){setMode(b.dataset.m);hideHint();}};
  $("#mMore").onclick=moreSheet;$("#mSearch").onclick=searchSheet;$("#mLocate").onclick=()=>showMe(true);MAP.on("dragstart",()=>{const b=$("#mLocate");if(b)b.classList.remove("on");});
  $("#mLegend").onclick=()=>{const l=$("#mLegend");l.classList.toggle("min");try{localStorage.setItem("tb-legend",l.classList.contains("min")?"min":"open")}catch(e){}};
  if(lsGet("tb-legend")!=="open")$("#mLegend").classList.add("min");
  $("#mWarn").onclick=()=>warningsSheet(Warn.inView());
  const hideHint=()=>{const h=$("#mHint");if(h){h.remove();try{localStorage.setItem("tb-hint2","1")}catch(e){}}};
  MAP.once("click",()=>setTimeout(hideHint,300));setTimeout(hideHint,20000);
  drawMarkers();
}
function drawMarkers(){
  if(!MAP)return;
  if(MAP.getSource("catches"))MAP.getSource("catches").setData(catchFeatures());
  const spots=S.spots||[],seen={};
  spots.forEach(sp=>{seen[sp.id]=1;
    const color=sp.share==="crew"?((S.crew&&S.crew.members[sp.by]||{}).color||"#888"):S.me.color;
    let m=markers[sp.id];
    if(!m){const d=document.createElement("button");d.type="button";d.className="pin";
      d.addEventListener("click",e=>{e.stopPropagation();const s=spotById(sp.id);if(s)spotCard({lat:s.lat,lng:s.lng,spot:s});});
      m=markers[sp.id]=new maplibregl.Marker({element:d,anchor:"bottom"}).setLngLat([sp.lng,sp.lat]).addTo(MAP);}
    const el=m.getElement();el.style.setProperty("--c",color);el.dataset.share=sp.share;el.setAttribute("aria-label",sp.name);
    el.innerHTML=`<span>${esc(sp.name)}</span>`;m.setLngLat([sp.lng,sp.lat]);});
  Object.keys(markers).forEach(id=>{if(!seen[id]){markers[id].remove();delete markers[id];}});
}

// ---------- search ----------
function searchSheet(){
  const sh=document.createElement("div");sh.className="sheet";
  sh.innerHTML=`<div class="card" role="dialog" aria-label="Search places" style="min-height:60vh"><div class="row" style="align-items:center"><input id="qIn" type="search" placeholder="Lake, pier, jetty, park or ramp" class="grow" autocomplete="off"><button class="x" data-close>Close</button></div><ul class="list" id="qList"></ul></div>`;
  document.body.appendChild(sh);const inp=sh.querySelector("#qIn");inp.focus();
  const c=MAP?MAP.getCenter():{lat:TX_CENTER.lat,lng:TX_CENTER.lng};
  const run=()=>Promise.all([loadPlaces(),fwIndex()]).then(([list,I])=>{const q=inp.value.trim().toLowerCase();
    const lakes=q.length<3?[]:I.lakes.filter(l=>l.n.toLowerCase().includes(q.replace(/^lake\s+/,""))).map(l=>({l,mi:Data.miles(c.lat,c.lng,l.c[0],l.c[1])})).sort((a,b)=>a.mi-b.mi).slice(0,5);
    const hits=list.filter(p=>p.k!=="attractor"&&(!q||p.n.toLowerCase().includes(q)||PLACE_KINDS[p.k].name.toLowerCase().includes(q))).map(p=>({p,mi:Data.miles(c.lat,c.lng,p.lat,p.lng)})).sort((a,b)=>a.mi-b.mi).slice(0,30);
    sh.querySelector("#qList").innerHTML=lakes.length||hits.length?lakes.map(({l,mi})=>`<li><button type="button" class="placerow" data-lakeid="${esc(l.id)}"><i class="lk" style="--c:#2B8CC4"></i><span class="grow"><b>${esc(l.n)}</b><br><span class="muted small">Lake${l.a?" · "+fmt.n(l.a)+" acres":""}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></button></li>`).join("")
      +hits.map(({p,mi})=>`<li><button type="button" class="placerow" data-id="${esc(p.id)}"><i style="--c:${PLACE_KINDS[p.k].color}"></i><span class="grow"><b>${esc(p.n)}</b><br><span class="muted small">${PLACE_KINDS[p.k].name}</span></span><span class="muted small">${fmt.n(mi,mi<10?1:0)} mi</span></button></li>`).join(""):`<li class="muted">Nothing matches. Try part of the name, like "pier", "Galveston" or "Casa Blanca".</li>`;});
  inp.oninput=run;run();
  sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))return sh.remove();
    const lb=e.target.closest("[data-lakeid]");if(lb){fwIndex().then(I=>{const l=I.lakes.find(x=>x.id===lb.dataset.lakeid);if(!l)return;sh.remove();
      if(MAP){if(l.b)MAP.fitBounds([[l.b[0],l.b[1]],[l.b[2],l.b[3]]],{padding:40,duration:0});else MAP.jumpTo({center:[l.c[1],l.c[0]],zoom:12});lakeSheet(l.id);}else lakeSheet(l.id);});return;}
    const b=e.target.closest("[data-id]");if(b){const p=PLACES.find(x=>x.id===b.dataset.id);sh.remove();if(MAP){MAP.jumpTo({center:[p.lng,p.lat],zoom:15});spotCard({lat:p.lat,lng:p.lng,place:p});}else location.hash="#place-"+p.id;}});
}

// ---------- More: extras and offline ----------
function moreSheet(){
  const p=mapPrefs(),sh=document.createElement("div");sh.className="sheet";
  const tg=(k,n,h)=>`<label class="toggle"><input type="checkbox" data-k="${k}" ${p[k]?"checked":""}><span>${n}<br><span class="muted small">${h}</span></span></label>`;
  sh.innerHTML=`<div class="card" role="dialog" aria-label="More map options"><div class="row" style="align-items:center"><h3 class="grow" style="margin:0">Map options</h3><button class="x" data-close>Done</button></div>
    <p class="muted small" style="margin:4px 0 8px">Pick Fishing, Depth, Weather or Street at the bottom of the map. These add extra things on top.</p>
    ${tg("places","Fishing places","Piers, jetties, ramps, parks")}${tg("cams","Live cams and today's videos","Beach cameras, and videos posted today from the coast")}${tg("catches","Catches","Where you and your crew caught fish")}
    ${tg("warnings","Weather warnings","NWS warnings and small craft advisories")}${tg("radar","Rain radar","Live NWS radar")}${tg("chart","NOAA chart","Buoys, channels and chart soundings in Depth mode")}${tg("gauges","Tide and lake gauges","Where the measured readings come from")}
    ${tg("river","River access (TPWD)","Paddling and bank access on rivers")}${tg("topo","Topographic map","USGS map with creeks and contour lines instead of the photo")}
    <div class="kicker" style="margin-top:16px">Offline maps</div>
    <p class="muted small" style="margin:4px 0 8px">Save the area on screen to use with no signal: satellite photo and depth colors. Forecasts for your saved spots are kept too.</p>
    <button class="btn block" id="oSave">Save this area for offline</button><div id="oProg" class="small muted" style="margin-top:6px"></div>
    <ul class="list" id="oList"></ul></div>`;
  document.body.appendChild(sh);
  const close=()=>sh.remove();
  sh.addEventListener("click",e=>{if(e.target===sh||e.target.closest("[data-close]"))close();});
  sh.querySelectorAll("[data-k]").forEach(i=>i.onchange=()=>{const q=mapPrefs();q[i.dataset.k]=i.checked;saveMapPrefs(q);applyLayers();});
  const list=()=>{const a=Offline.areas();sh.querySelector("#oList").innerHTML=a.map((x,i)=>`<li><span class="grow"><b>${esc(x.name)}</b><br><span class="muted small">${x.count} map pieces · saved ${new Date(x.at).toLocaleDateString()}</span></span><button class="x" data-go="${i}">Show</button><button class="x" data-del="${i}" style="color:var(--bad)">Delete</button></li>`).join("");};
  list();
  sh.querySelector("#oList").onclick=e=>{const g=e.target.closest("[data-go]"),d=e.target.closest("[data-del]");const a=Offline.areas();
    if(g){const x=a[+g.dataset.go];close();MAP.fitBounds([[x.b[0],x.b[1]],[x.b[2],x.b[3]]]);}
    if(d){Offline.remove(+d.dataset.del).then(list);}};
  sh.querySelector("#oSave").onclick=async()=>{
    const b=MAP.getBounds(),c=MAP.getCenter(),z=Math.floor(MAP.getZoom());
    if(z<10)return toast("Zoom in closer first (to about a bay or a few miles of beach)");
    const btn=sh.querySelector("#oSave"),pr=sh.querySelector("#oProg");btn.disabled=true;
    const name=nearName(c.lat,c.lng).replace(/^Near /,"")||"Saved area";
    const n=await Offline.save(name,[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],z,(d,t)=>{pr.textContent=`Saving… ${d} of ${t}`;});
    btn.disabled=false;pr.textContent=n.ok?`Saved ${n.count} map pieces for ${name}.`:n.msg;list();};
}

// ---------- tap card ----------
let CARD=null;
function closeCard(){const c=$("#mCard");if(c&&!c.hidden){
    // slide the card down, then clear it (unless a new card opened meanwhile)
    if(REDUCED.matches){c.hidden=true;c.innerHTML="";}
    else{c.classList.add("out");const tok=c.dataset.tok=String(Math.random());setTimeout(()=>{if(c.dataset.tok!==tok)return;c.classList.remove("out");c.hidden=true;c.innerHTML="";},220);}}CARD=null;Range.cast(null);if(MAP&&MAP.getSource("tap"))MAP.getSource("tap").setData(EMPTY);if(MAP&&MAP.getSource("lakehl"))MAP.getSource("lakehl").setData(EMPTY);}
function spotCard(t){
  const c=$("#mCard");if(!c)return;
  const lat=t.lat,lng=t.lng,pl=t.place,sp=t.spot;
  const title=sp?sp.name:pl?pl.n:nearName(lat,lng);
  const target=sp?{id:sp.id,lat,lng}:pl?{id:"place-"+pl.id,lat,lng}:{id:"at-"+lat.toFixed(4)+","+lng.toFixed(4),lat,lng};
  const fhash=sp?"#spot-"+sp.id:pl?"#place-"+pl.id:"#at-"+lat.toFixed(5)+","+lng.toFixed(5);
  CARD={lat,lng,id:target.id};
  if(MAP&&MAP.getSource("tap"))MAP.getSource("tap").setData({type:"FeatureCollection",features:[{type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]},properties:{}}]});
  c.dataset.tok="";c.classList.remove("out");
  c.hidden=false;
  c.innerHTML=`<div class="grab" aria-hidden="true"></div>
    <div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div class="grow"><h3 style="margin:0">${esc(title)}</h3><div class="muted small">${pl?esc(PLACE_KINDS[pl.k].name)+" · ":sp?"Your spot · ":""}<span id="cDist">${fmt.n(lat,4)}, ${fmt.n(lng,4)}</span></div></div></div>
    ${pl&&(placeLines(pl).length||pl.d)?`<div class="cplace small">${placeLines(pl).map(esc).join("<br>")}${placeMore(pl)}</div>`:""}
    <div id="cCam"></div>
    <div class="cardbtns"><a class="btn" href="${fhash}">Full forecast</a>${sp?"":`<button class="btn ghost" id="cSave">Save spot</button>`}<button class="btn ghost" id="cLog">Log catch</button><a class="btn ghost" href="${mapsLink(lat,lng)}" target="_blank" rel="noopener">Directions</a></div>
    <div id="cWarn"></div>
    <div class="cgrid"><div class="cbox" id="cDepth"><div class="kicker">Depth here</div><div class="muted small">Checking…</div></div>
      <div class="cbox" id="cNow"><div class="kicker">Right now</div><div class="muted small">Loading…</div></div></div>
    <div class="cbox clake" id="cLake" hidden></div>
    <div class="cbox cboat" id="cBoat" hidden></div>
    <div class="cbox cwater" id="cWater" hidden></div>
    <div id="cBite"></div><div id="cFish"><div class="kicker" style="margin-top:12px">What's caught here</div><p class="muted small">Looking…</p></div>`;
  c.scrollTop=0;c.classList.remove("tall");Range.cast(lat,lng);
  Promise.all([loadCams(),loadVids()]).then(()=>{const el=$("#cCam");if(el&&CARD&&CARD.id===target.id)el.innerHTML=nearRows(lat,lng);});
  c.querySelector(".grab").onclick=()=>c.classList.toggle("tall");
  const sv=$("#cSave");if(sv)sv.onclick=()=>spotSheet(null,{lat,lng,name:pl?pl.n:"",type:pl?PLACE_KINDS[pl.k].type:undefined});
  $("#cLog").onclick=()=>catchSheet(null,{lat,lng,place:sp?sp.name:pl?pl.n:title.replace(/^Dropped pin$/,"").replace(/^On /,""),spot:sp?"spot-"+sp.id:pl?"place-"+pl.id:""});
  const still=()=>CARD&&CARD.id===target.id&&!$("#mCard").hidden;
  // lake or river: the card takes its name, and shows what TPWD says about it
  if(MAP&&MAP.getSource("lakehl"))MAP.getSource("lakehl").setData(EMPTY);
  const W=fwWhere(lat,lng);
  W.then(w=>{if(!still()||!w)return;const el=$("#cLake");
    if(!sp&&!pl){const h=c.querySelector("h3");if(h)h.textContent=w.kind==="lake"?w.lk.L.n:w.s.n;}
    if(w.kind==="lake"){el.innerHTML=lakeCardHtml(w);el.hidden=false;if(w.lk.L.shape&&MAP&&MAP.getSource("lakehl"))MAP.getSource("lakehl").setData({type:"Feature",geometry:w.lk.L.shape,properties:{}});}
    else{el.innerHTML=riverCardHtml(w);riverAccessHtml(lat,lng,w.s.n).then(h=>{const a=$("#cRiverAcc");if(a&&still()&&h){a.innerHTML=h;el.hidden=false;}});}});
  c.querySelector("#cLake").onclick=e=>{const b=e.target.closest("[data-sp]");if(b)speciesSheet(b.dataset.sp);};
  // warnings at this point
  const ws=Warn.at(lat,lng);$("#cWarn").innerHTML=ws.map(w=>`<button class="banner bad warnrow" data-w="${esc(w.id)}"><b>${esc(w.event)}</b><br><span class="small">until ${fmt.time(w.ends||w.expires)} · tap for details</span></button>`).join("");
  $("#cWarn").onclick=e=>{const b=e.target.closest("[data-w]");if(b)warningsSheet(ws.filter(w=>w.id===b.dataset.w));};
  // depth
  Depth.at(lat,lng).then(d=>{if(!still())return;$("#cDepth").innerHTML=`<div class="kicker">Depth here</div>${d.html}`;});
  // conditions now + bite outlook
  Data.load(target,(cond)=>{if(!still()||!cond)return;
    const w=Data.windNow(cond),nt=Data.nextTides(cond,1)[0],wt=cond.waterTemp||cond.marine;
    W.then(where=>{if(!still())return;
      // a lake's level only when the state measures that lake; a river's flow only from a gauge on that same river
      const lv=cond.lake&&(!where||where.kind!=="lake"||where.lk.L.tw===cond.lake.name)?cond.lake:null;
      const rv=where&&where.kind==="river"&&cond.river&&cond.river.flow&&sameRiver(cond.river.name,where.s.n)?cond.river:null;
      $("#cNow").innerHTML=`<div class="kicker">Right now</div>
      ${w?`<div><b>${fmt.n(w.speed)} mph</b> ${Data.compass(w.dir)}${w.gust?` <span class="muted small">gusts ${fmt.n(w.gust)}</span>`:""}</div>`:""}
      ${nt?`<div class="small">${nt.type==="H"?"High":"Low"} tide ${fmt.time(nt.t)}</div>`:lv?`<div class="small">${esc(lv.name)} ${fmt.n(lv.pct,1)}% full</div>`:rv?`<div class="small">River ${fmt.n(rv.flow.v)} cfs <span class="floww" data-site="${esc(rv.id)}" data-v="${rv.flow.v}"></span></div>`:""}
      ${wt&&(wt.v!=null||wt.sst!=null)?`<div class="small">Water ${fmt.n(wt.v!=null?wt.v:wt.sst)}°F</div>`:""}`;fillFlowWords($("#cNow"));
      const rf=$("#cRiverFlow");if(rf&&rv)$("#cLake").hidden=false;if(rf)rf.innerHTML=rv?`<div class="small" style="margin-top:4px"><b>${fmt.n(rv.flow.v)} cfs</b> at ${esc(rv.name)} <span class="floww" data-site="${esc(rv.id)}" data-v="${rv.flow.v}"></span></div>`:"";if(rf)fillFlowWords(rf);});
    $("#cBite").innerHTML=biteHtml(Bite.outlook(cond,lat,lng));
    if(craft())Launch.at({lat,lng,type:sp?sp.type:pl?PLACE_KINDS[pl.k].type:null},cond,0).then(L=>{const el=$("#cBoat");if(!still()||!el||!L)return;el.hidden=false;el.innerHTML=`<div class="kicker">${CRAFT_NAME[L.kind]}</div>${launchHtml(L,null,true)}`;}).catch(()=>{});
    WaterNow.at({lat,lng,type:sp?sp.type:pl?PLACE_KINDS[pl.k].type:null},cond,0).then(w=>{const el=$("#cWater");if(!still()||!el)return;const h=waterHtml(w,true);el.hidden=!h;el.innerHTML=h?`<div class="kicker">The water</div>${h}`:"";}).catch(()=>{});
    whatsCaught(lat,lng,!!cond.coastal,{lake:false}).then(h=>{if(still())$("#cFish").innerHTML=h;});
  });
}
