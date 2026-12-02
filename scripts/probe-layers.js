// One-off check (GitHub Actions): which free map overlay services answer for Texas and allow
// browser use (CORS). Writes tests/fixtures/layers-probe.json. Tile at z12 over Galveston Bay
// (x=963,y=1695) and z11 over Lake Texoma-ish inland areas.
const fs=require("fs");
const T=(z,x,y,u)=>u.replace("{z}",z).replace("{x}",x).replace("{y}",y);
const BB="-10565000,3415000,-10555000,3425000"; // Galveston Bay, EPSG:3857
const C={
  esriOcean:"https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}",
  esriOceanRef:"https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}",
  noaaRncTiles:"https://tileservice.charts.noaa.gov/tiles/50000_1/{z}/{x}/{y}.png",
  noaaEncExport:`https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export?bbox=${BB}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image`,
  noaaEncWms:`https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/WMSServer?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&FORMAT=image/png&TRANSPARENT=true&LAYERS=0,1,2,3,4,5,6,7&CRS=EPSG:3857&STYLES=&WIDTH=256&HEIGHT=256&BBOX=${BB}`,
  nceiHillshade:`https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic_hillshade/ImageServer/exportImage?bbox=${BB}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
  nceiDem:`https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer/exportImage?bbox=${BB}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image`,
  usgsTopo:"https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}",
  usgsHydro:"https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer/tile/{z}/{y}/{x}",
  iemRadar:"https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png",
  rainviewerIdx:"https://api.rainviewer.com/public/weather-maps.json",
  esriHillshade:"https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}",
  openfreemapFonts:"https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf",
  openseamap:"https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png",
  twdbArcgis:"https://services.twdb.texas.gov/arcgis/rest/services?f=json",
  tpwdArcgis:"https://tpwd.texas.gov/arcgis/rest/services?f=json",
};
(async()=>{
  const out={at:new Date().toISOString(),r:{}};
  for(const [k,u0] of Object.entries(C)){
    const u=T(12,963,1695,u0);
    try{const r=await fetch(u,{headers:{Origin:"https://risky1313.github.io","User-Agent":"TexBite (github.com/Risky1313/texbite)"}});
      const b=Buffer.from(await r.arrayBuffer());
      out.r[k]={u,status:r.status,type:r.headers.get("content-type"),acao:r.headers.get("access-control-allow-origin"),bytes:b.length,
        head:/json|text|xml|html/.test(r.headers.get("content-type")||"")?b.toString("utf8").slice(0,600):undefined};
      if(/image/.test(r.headers.get("content-type")||""))fs.writeFileSync("tests/fixtures/probe-"+k+".png",b);
    }catch(e){out.r[k]={u,err:String(e)};}
  }
  fs.mkdirSync("tests/fixtures",{recursive:true});
  fs.writeFileSync("tests/fixtures/layers-probe.json",JSON.stringify(out,null,1));
  console.log(JSON.stringify(out,null,1));
})();
