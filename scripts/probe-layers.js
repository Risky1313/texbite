// One-off checks (GitHub Actions): sources for TPWD limits, fish pictures, lake and nearshore depths,
// NWS warning shapes and offline-friendly base maps. Writes tests/fixtures/probe2/*.
const fs=require("fs");const D="tests/fixtures/probe2";fs.mkdirSync(D,{recursive:true});
const H={Origin:"https://risky1313.github.io","User-Agent":"TexBite (github.com/Risky1313/texbite)",Accept:"*/*"};
const m=(lat,lng)=>{const x=lng*20037508.34/180,y=Math.log(Math.tan((90+lat)*Math.PI/360))/(Math.PI/180)*20037508.34/180;return [x,y];};
const bb=(lat,lng,r)=>{const [x,y]=m(lat,lng);return [x-r,y-r,x+r,y+r].join(",");};
const BH=bb(27.580,-97.214,800), TRAV=bb(30.42,-97.92,1500), PA=bb(27.835,-97.045,800);
const STRAT="https://imagery.geographic.texas.gov/server/rest/services/Bathymetry";
const NCEI="https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer";
const J={ // name: url (saved raw)
  "tpwd-salt.html":"https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/",
  "tpwd-drum.html":"https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/drum-bag-length-limits",
  "tpwd-fresh.html":"https://tpwd.texas.gov/regulations/outdoor-annual/fishing/freshwater-fishing/bag-length-limits",
  "tpwd-history.html":"https://tpwd.texas.gov/regulations/outdoor-annual/fishing/history-fishing-updates",
  "fws-channel-bass.html":"https://www.fws.gov/media/channel-bass",
  "strat-root.json":STRAT+"?f=json",
  "strat10.json":STRAT+"/stratmap_bathy_10m/ImageServer?f=json",
  "strat01.json":STRAT+"/stratmap_bathy_01m/ImageServer?f=json",
  "strat10-rf.json":STRAT+"/stratmap_bathy_10m/ImageServer/rasterFunctionInfos?f=json",
  "strat10-id-travis.json":STRAT+"/stratmap_bathy_10m/ImageServer/identify?geometry="+encodeURIComponent(JSON.stringify({x:m(30.42,-97.92)[0],y:m(30.42,-97.92)[1],spatialReference:{wkid:3857}}))+"&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json",
  "ncei.json":NCEI+"?f=json",
  "ncei-rf.json":NCEI+"/rasterFunctionInfos?f=json",
  "ncei-id-bobhall.json":NCEI+"/identify?geometry="+encodeURIComponent(JSON.stringify({x:m(27.58,-97.212)[0],y:m(27.58,-97.212)[1],spatialReference:{wkid:3857}}))+"&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json",
  "ncei-id-jetty.json":NCEI+"/identify?geometry="+encodeURIComponent(JSON.stringify({x:m(27.835,-97.04)[0],y:m(27.835,-97.04)[1],spatialReference:{wkid:3857}}))+"&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json",
  "nws-tx.json":"https://api.weather.gov/alerts/active?area=TX",
  "nws-gm.json":"https://api.weather.gov/alerts/active?area=GM",
  "nws-zone.json":"https://api.weather.gov/zones/forecast/TXZ245",
  "ofm-liberty.json":"https://tiles.openfreemap.org/styles/liberty",
  "commons-reddrum.json":"https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=Sciaenops%20ocellatus%20Raver&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600",
};
const IMG={
  "strat10-travis.png":STRAT+`/stratmap_bathy_10m/ImageServer/exportImage?bbox=${TRAV}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
  "ncei-bobhall.png":NCEI+`/exportImage?bbox=${BH}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
  "ncei-jetty.png":NCEI+`/exportImage?bbox=${PA}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
  "usgs-imagery.jpg":"https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/15/13893/7392",
};
(async()=>{const sum={};
  for(const [n,u] of Object.entries(Object.assign({},J,IMG))){
    try{const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());
      sum[n]={status:r.status,type:r.headers.get("content-type"),acao:r.headers.get("access-control-allow-origin"),bytes:b.length};
      fs.writeFileSync(D+"/"+n,b.length>3e6?b.subarray(0,3e6):b);}catch(e){sum[n]={err:String(e)};}}
  fs.writeFileSync(D+"/summary.json",JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
})();
