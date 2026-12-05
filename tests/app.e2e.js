// End-to-end crew flow in a real browser against the Firebase emulators (local testing only).
// Run from the repo root: tests/node_modules/.bin/firebase emulators:exec --only auth,firestore --project demo-texbite "node tests/app.e2e.js"
const {chromium}=require("playwright");const http=require("http");const fs=require("fs");const path=require("path");
const ROOT=path.join(__dirname,".."),FBDIR=path.join(__dirname,"node_modules/firebase");
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0].split("#")[0]);if(p==="/")p="/index.html";
  if(p==="/firebase-config.js"){s.setHeader("content-type","text/javascript");return s.end('window.FIREBASE_CONFIG={apiKey:"demo",authDomain:"demo-texbite.firebaseapp.com",projectId:"demo-texbite"};window.TEXBITE_EMULATOR=true;');}
  const f=path.join(ROOT,p);if(!fs.existsSync(f)){s.statusCode=404;return s.end();}
  s.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png"}[path.extname(f)]||"text/plain");fs.createReadStream(f).pipe(s);}).listen(8766);
const URL="http://127.0.0.1:8766/";
async function person(b,name,link){
  const c=await b.newContext({bypassCSP:true,viewport:{width:390,height:800}});const p=await c.newPage();
  p.on("pageerror",e=>console.log(name,"pageerror",e.message));
  await p.route(/gstatic\.com\/firebasejs\/[^/]+\/(firebase-[a-z]+-compat\.js)/,(r)=>r.fulfill({path:path.join(FBDIR,r.request().url().split("/").pop()),contentType:"text/javascript"}));
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.goto(link||URL+"#today");
  await p.fill("#gEmail",name.toLowerCase()+"@example.com");await p.fill("#gPass","secret123");await p.click("#gNew");
  await p.waitForSelector("#pIn");await p.fill("#pIn",name);await p.click("#pForm button[type=submit]");
  await p.waitForFunction(()=>window.S&&S.crew||(typeof S!=="undefined"&&S&&S.crew),null,{timeout:15000}).catch(()=>{});
  await p.waitForFunction(()=>typeof S!=="undefined"&&S&&S.crew,null,{timeout:15000});
  return p;
}
const crewOf=p=>p.evaluate(()=>({id:S.crew.id,name:S.crew.name,members:Object.values(S.crew.members).map(m=>m.name).sort()}));
let fails=0;const ok=(c,m)=>{console.log((c?"ok   ":"FAIL ")+m);if(!c)fails++;};
(async()=>{const b=await chromium.launch();
  try{
    const dave=await person(b,"Dave");
    const c1=await crewOf(dave);ok(c1.name==="Dave's crew"&&c1.members.join()==="Dave","new person gets their own crew");
    const link=await dave.evaluate(()=>BE.inviteLink());ok(/#join-[A-Za-z0-9]+\.[A-Za-z0-9]+$/.test(link),"invite link looks right");
    const ann=await person(b,"Ann",link.replace(/^https?:\/\/[^/]+\//,URL));
    const c2=await crewOf(ann);ok(c2.id===c1.id&&c2.members.join()==="Ann,Dave","invited person lands in the same crew");
    await dave.waitForFunction(()=>Object.keys(S.crew.members).length===2,null,{timeout:10000});ok(true,"owner sees the new member live");
    await dave.goto(URL+"#crew");await dave.waitForSelector("#cShare");
    await dave.screenshot({path:path.join(__dirname,"crew.png")});
    await dave.evaluate(()=>BE.resetInvite());
    const bo=await person(b,"Bo",link.replace(/^https?:\/\/[^/]+\//,URL)).catch(e=>null);
    // Bo's old link fails, so Bo sees the notice first
    const ctxs=b.contexts();const boPage=ctxs.at(-1).pages()[0];
    const sawNotice=await boPage.locator("text=That invite didn't work").count();
    ok(sawNotice>0||(bo&&(await crewOf(bo)).id!==c1.id),"old link stops working after reset");
    await dave.evaluate(()=>BE.addSpot({name:"Bob Hall Pier",lat:27.58,lng:-97.22,type:"pier",water:"salt",share:"crew"}));
    await dave.evaluate(()=>BE.addSpot({name:"Secret hole",lat:27.6,lng:-97.3,type:"wade",water:"salt",share:"me"}));
    await ann.waitForFunction(()=>S.spots.some(x=>x.name==="Bob Hall Pier"),null,{timeout:10000}).then(()=>ok(true,"crew spot shows up live for other members")).catch(()=>ok(false,"crew spot shows up live for other members"));
    ok(!(await ann.evaluate(()=>S.spots.some(x=>x.name==="Secret hole"))),"private spot stays private");
    // catches: crew catch with photo reaches Ann; private catch doesn't; Ann can't edit Dave's
    await dave.evaluate(()=>BE.addCatch({species:"Red drum (redfish)",len:26.25,n:1,kept:false,at:Date.now(),lat:27.58,lng:-97.22,place:"Bob Hall Pier",bait:"Live shrimp",share:"crew",thumb:"data:image/jpeg;base64,AAAA",cond:{stage:"rising",wind:9}},"data:image/jpeg;base64,"+"A".repeat(200000)));
    await dave.evaluate(()=>BE.addCatch({species:"Southern flounder",len:17,n:1,kept:true,at:Date.now(),lat:27.6,lng:-97.3,place:"Secret hole",share:"me"}));
    await ann.waitForFunction(()=>S.catches.some(x=>x.species==="Red drum (redfish)"),null,{timeout:10000}).then(()=>ok(true,"crew catch shows up live for other members")).catch(()=>ok(false,"crew catch shows up live for other members"));
    ok(!(await ann.evaluate(()=>S.catches.some(x=>x.species==="Southern flounder"))),"private catch stays private");
    await ann.waitForTimeout(1500);
    const ph=await ann.evaluate(()=>BE.getPhoto(S.catches.find(x=>x.species==="Red drum (redfish)")).then(d=>d&&d.length));
    ok(ph>200000,"crew member can open the full photo");
    await ann.goto(URL+"#catches");await ann.waitForSelector("#p-catches .catchcard");await ann.screenshot({path:path.join(__dirname,"catches-crew.png")});
    ok(/Dave/.test(await ann.textContent("#p-catches")),"catch list shows who caught it");
    const kid=await ann.evaluate(()=>S.catches[0].id);await ann.goto(URL+"#catch-"+kid);await ann.waitForTimeout(800);
    ok((await ann.locator("#kEdit").count())===0,"can't edit someone else's catch");
    const errsBefore=await ann.evaluate(()=>S.error);
    await dave.evaluate(()=>{const k=S.catches.find(x=>x.species==="Red drum (redfish)");BE.updateCatch(k,{len:27});});
    await ann.waitForFunction(()=>S.catches.some(x=>x.len===27),null,{timeout:10000}).then(()=>ok(true,"edits sync to the crew")).catch(()=>ok(false,"edits sync to the crew"));
    await dave.evaluate(()=>{const k=S.catches.find(x=>x.species==="Red drum (redfish)");return BE.updateCatch(k,{share:"me"});});
    await ann.waitForFunction(()=>!S.catches.some(x=>x.species==="Red drum (redfish)"),null,{timeout:10000}).then(()=>ok(true,"making a catch private removes it from the crew")).catch(()=>ok(false,"making a catch private removes it from the crew"));
    await dave.waitForTimeout(1500);
    ok(await dave.evaluate(()=>BE.getPhoto(S.catches.find(x=>x.species==="Red drum (redfish)")).then(d=>!!d&&d.length>200000)),"photo moves with it");
    ok(!(await dave.evaluate(()=>S.error)),"no sync errors"+(await dave.evaluate(()=>S.error)||""));
    await ann.evaluate(()=>BE.updateProfile({boat:true}));
    await ann.waitForFunction(()=>S.me.boat===true,null,{timeout:5000});ok(true,"profile saves");
    // How do you fish: Kayak sticks after the save and after a reload (it used to flip to Boat)
    await ann.evaluate(()=>{location.hash="#me";});await ann.waitForSelector('#mCraft [data-k="kayak"]');await ann.click('#mCraft [data-k="kayak"]');
    await ann.waitForFunction(()=>S.me.boat==="kayak",null,{timeout:5000}).catch(()=>{});await ann.waitForTimeout(300);
    ok(await ann.evaluate(()=>S.me.boat)==="kayak"&&await ann.getAttribute('#mCraft [data-k="kayak"]',"aria-pressed")==="true","Me: Kayak can be picked");
    await ann.reload();await ann.waitForFunction(()=>typeof S!=="undefined"&&S&&S.crew,null,{timeout:15000});await ann.waitForSelector('#mCraft [data-k="kayak"]');
    ok(await ann.evaluate(()=>S.me.boat)==="kayak"&&await ann.getAttribute('#mCraft [data-k="kayak"]',"aria-pressed")==="true","Me: Kayak is still picked after reopening the app");
    await ann.click('#mCraft [data-k=""]');await ann.waitForFunction(()=>S.me.boat===false,null,{timeout:5000}).then(()=>ok(true,"Me: back to From shore")).catch(()=>ok(false,"Me: back to From shore"));
    const annUid=await ann.evaluate(()=>S.me.uid);
    await dave.evaluate(u=>BE.removeMember(u),annUid);
    await ann.waitForFunction(id=>typeof S!=="undefined"&&S&&S.crew&&S.crew.id!==id,c1.id,{timeout:15000});
    ok((await crewOf(ann)).id!==c1.id,"removed member is moved to their own crew");
  }catch(e){console.log("FAIL",e.message);fails++;}
  await b.close();srv.close();process.exit(fails?1:0);})();
