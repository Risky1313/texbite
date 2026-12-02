// Texas home waters. Each region sets the default map view and, in Phase 1, which tide
// stations, lake gauges and TPWD regulation pages the app checks first.
// lat/lng are rough region centers for the map, not fishing spots.
const REGIONS=[
  {id:"upper-coast",   name:"Upper Coast",        hint:"Sabine Lake, Galveston Bay, Freeport",           water:"salt",  lat:29.30, lng:-94.80, zoom:9},
  {id:"middle-coast",  name:"Middle Coast",       hint:"Matagorda, Port O'Connor, San Antonio Bay",      water:"salt",  lat:28.45, lng:-96.40, zoom:9},
  {id:"coastal-bend",  name:"Coastal Bend",       hint:"Rockport, Port Aransas, Corpus Christi",         water:"salt",  lat:27.80, lng:-97.15, zoom:9},
  {id:"lower-coast",   name:"Lower Coast",        hint:"Baffin Bay, Laguna Madre, South Padre",          water:"salt",  lat:26.60, lng:-97.35, zoom:8},
  {id:"east-texas",    name:"East Texas",         hint:"Toledo Bend, Sam Rayburn, Caddo, Lake Fork",     water:"fresh", lat:31.60, lng:-94.60, zoom:8},
  {id:"north-texas",   name:"North Texas",        hint:"Texoma, Lewisville, Ray Roberts, Tawakoni",      water:"fresh", lat:33.20, lng:-96.80, zoom:8},
  {id:"central-texas", name:"Central and Hill Country", hint:"Highland Lakes, Belton, Canyon Lake, Guadalupe", water:"fresh", lat:30.40, lng:-98.00, zoom:8},
  {id:"south-texas",   name:"South Texas",        hint:"Choke Canyon, Falcon, Calaveras",                water:"fresh", lat:28.30, lng:-98.80, zoom:8},
  {id:"west-texas",    name:"West Texas and Panhandle", hint:"Amistad, O.H. Ivie, Possum Kingdom, Meredith", water:"fresh", lat:31.50, lng:-100.50, zoom:7}
];
