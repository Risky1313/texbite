// Checks firestore.rules against the Firestore emulator. Run: cd tests && npm install && npm test
const {test,before,after,beforeEach}=require("node:test");
const fs=require("fs");
const {initializeTestEnvironment,assertSucceeds,assertFails}=require("@firebase/rules-unit-testing");
const {doc,getDoc,setDoc,updateDoc,deleteDoc,deleteField}=require("firebase/firestore");

let env;
const CODE="abcdefghijkmnpqrstuvTx", CREW="crew1";
const m=(name,via)=>({name,color:"#C8553D",joinedAt:1,via});
before(async()=>{env=await initializeTestEnvironment({projectId:"demo-texbite",firestore:{rules:fs.readFileSync(__dirname+"/../firestore.rules","utf8"),host:"127.0.0.1",port:8085}});});
after(()=>env.cleanup());
beforeEach(async()=>{await env.clearFirestore();
  await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),"crews/"+CREW),{name:"Fam",owner:"own",invite:CODE,createdAt:1,members:{own:m("Dave","owner"),mem:m("Ann",CODE)}}));});
const db=uid=>env.authenticatedContext(uid).firestore();
const crew=uid=>doc(db(uid),"crews/"+CREW);

test("members read their crew; outsiders and signed-out people can't",async()=>{
  await assertSucceeds(getDoc(crew("mem")));
  await assertFails(getDoc(crew("out")));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),"crews/"+CREW)));
});
test("joining needs the current invite code",async()=>{
  await assertFails(updateDoc(crew("new"),{"members.new":m("Bo","wrongcodewrongcode")}));
  await assertSucceeds(updateDoc(crew("new"),{"members.new":m("Bo",CODE)}));
});
test("a joiner can't add someone else or change the crew",async()=>{
  await assertFails(updateDoc(crew("new"),{"members.other":m("Bo",CODE)}));
  await assertFails(updateDoc(crew("new"),{"members.new":m("Bo",CODE),name:"Mine"}));
});
test("crew is capped at 12",async()=>{
  const mem={};for(let i=0;i<12;i++)mem["u"+i]=m("P"+i,CODE);mem.own=m("Dave","owner");
  await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),"crews/"+CREW),{members:mem}));
  await assertFails(updateDoc(crew("new"),{"members.new":m("Bo",CODE)}));
});
test("old links stop working after the owner resets the code",async()=>{
  await assertSucceeds(updateDoc(crew("own"),{invite:"newcodenewcodenewcodeTx"}));
  await assertFails(updateDoc(crew("new"),{"members.new":m("Bo",CODE)}));
});
test("only the owner resets, renames or removes",async()=>{
  await assertFails(updateDoc(crew("mem"),{invite:"newcodenewcodenewcodeTx"}));
  await assertFails(updateDoc(crew("mem"),{name:"Hijack"}));
  await assertFails(updateDoc(crew("mem"),{"members.own":deleteField()}));
  await assertSucceeds(updateDoc(crew("own"),{"members.mem":deleteField()}));
});
test("owner can't add people directly or give the crew away",async()=>{
  await assertFails(updateDoc(crew("own"),{"members.new":m("Bo","owner")}));
  await assertFails(updateDoc(crew("own"),{owner:"mem"}));
});
test("members edit their own entry or leave; the owner can't leave",async()=>{
  await assertSucceeds(updateDoc(crew("mem"),{"members.mem.name":"Annie"}));
  await assertFails(updateDoc(crew("mem"),{"members.mem.via":"forged"}));
  await assertSucceeds(updateDoc(crew("mem"),{"members.mem":deleteField()}));
  await assertFails(updateDoc(crew("own"),{"members.own":deleteField()}));
});
test("creating a crew: owner is you and you are the only member",async()=>{
  const ok={name:"New",owner:"x",invite:CODE,createdAt:1,members:{x:m("X","owner")}};
  await assertSucceeds(setDoc(doc(db("x"),"crews/c2"),ok));
  await assertFails(setDoc(doc(db("x"),"crews/c3"),{...ok,owner:"y"}));
  await assertFails(setDoc(doc(db("x"),"crews/c4"),{...ok,members:{x:m("X","owner"),y:m("Y","owner")}}));
});
test("profiles are private to their owner",async()=>{
  await assertSucceeds(setDoc(doc(db("a"),"users/a"),{name:"A",home:"coastal-bend",boat:false,crews:[CREW],activeCrew:CREW}));
  await assertFails(getDoc(doc(db("b"),"users/a")));
  await assertFails(setDoc(doc(db("b"),"users/a"),{name:"B"}));
  await assertFails(setDoc(doc(db("a"),"users/a"),{name:"A",admin:true}));
});
test("owner deletes a crew only when alone",async()=>{
  await assertFails(deleteDoc(crew("own")));
  await updateDoc(crew("own"),{"members.mem":deleteField()});
  await assertSucceeds(deleteDoc(crew("own")));
});

// ---------- spots ----------
const spot=(by,extra)=>Object.assign({name:"Bob Hall Pier",lat:27.58,lng:-97.22,type:"pier",water:"salt",notes:"",by,at:1},extra||{});
test("private spots are yours only",async()=>{
  await assertSucceeds(setDoc(doc(db("a"),"users/a/spots/s1"),spot("a")));
  await assertFails(getDoc(doc(db("b"),"users/a/spots/s1")));
  await assertFails(setDoc(doc(db("b"),"users/a/spots/s2"),spot("b")));
  await assertFails(setDoc(doc(db("a"),"users/a/spots/s3"),spot("a",{secret:1})));
});
test("crew spots: members read and add, outsiders can't",async()=>{
  await assertSucceeds(setDoc(doc(db("mem"),`crews/${CREW}/spots/p1`),spot("mem")));
  await assertSucceeds(getDoc(doc(db("own"),`crews/${CREW}/spots/p1`)));
  await assertFails(getDoc(doc(db("out"),`crews/${CREW}/spots/p1`)));
  await assertFails(setDoc(doc(db("out"),`crews/${CREW}/spots/p2`),spot("out")));
  await assertFails(setDoc(doc(db("mem"),`crews/${CREW}/spots/p3`),spot("own"))); // can't post as someone else
});
test("crew spots: only the adder edits; the adder or owner deletes",async()=>{
  await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),`crews/${CREW}/spots/p1`),spot("mem")));
  await assertFails(setDoc(doc(db("own"),`crews/${CREW}/spots/p1`),spot("own",{name:"Mine now"})));
  await assertSucceeds(setDoc(doc(db("mem"),`crews/${CREW}/spots/p1`),spot("mem",{name:"Renamed"})));
  await assertSucceeds(deleteDoc(doc(db("own"),`crews/${CREW}/spots/p1`)));
});

// ---------- catches ----------
const fish=(by,extra)=>Object.assign({species:"Red drum (redfish)",len:24.5,wt:null,n:1,kept:false,at:1,lat:27.58,lng:-97.22,place:"Bob Hall Pier",spot:"",bait:"Live shrimp",notes:"",thumb:"data:image/jpeg;base64,AAAA",photo:true,cond:{stage:"rising",wind:8},by,created:1},extra||{});
const pic=(by,size)=>({d:"x".repeat(size||100),by});
test("private catches and photos are yours only",async()=>{
  await assertSucceeds(setDoc(doc(db("a"),"users/a/catches/k1"),fish("a")));
  await assertSucceeds(setDoc(doc(db("a"),"users/a/catches/k1/photo/full"),pic("a")));
  await assertFails(getDoc(doc(db("b"),"users/a/catches/k1")));
  await assertFails(getDoc(doc(db("b"),"users/a/catches/k1/photo/full")));
  await assertFails(setDoc(doc(db("b"),"users/a/catches/k2"),fish("b")));
});
test("catch fields are checked",async()=>{
  const c=(x)=>setDoc(doc(db("a"),"users/a/catches/k"+Math.random()),fish("a",x));
  await assertSucceeds(c({len:null,wt:3.2,n:4,kept:true}));
  await assertFails(c({len:-1}));
  await assertFails(c({len:500}));
  await assertFails(c({n:0}));
  await assertFails(c({n:1.5}));
  await assertFails(c({species:""}));
  await assertFails(c({thumb:"x".repeat(60001)}));
  await assertFails(c({extra:1}));
  await assertFails(c({kept:"yes"}));
  await assertFails(setDoc(doc(db("a"),"users/a/catches/k9/photo/full"),pic("a",750001)));
});
test("crew catches: members see them; only the person who logged one edits it; owner can delete",async()=>{
  await assertSucceeds(setDoc(doc(db("mem"),`crews/${CREW}/catches/c1`),fish("mem")));
  await assertSucceeds(setDoc(doc(db("mem"),`crews/${CREW}/catches/c1/photo/full`),pic("mem")));
  await assertSucceeds(getDoc(doc(db("own"),`crews/${CREW}/catches/c1`)));
  await assertSucceeds(getDoc(doc(db("own"),`crews/${CREW}/catches/c1/photo/full`)));
  await assertFails(getDoc(doc(db("out"),`crews/${CREW}/catches/c1`)));
  await assertFails(getDoc(doc(db("out"),`crews/${CREW}/catches/c1/photo/full`)));
  await assertFails(setDoc(doc(db("mem"),`crews/${CREW}/catches/c2`),fish("own")));
  await assertFails(setDoc(doc(db("own"),`crews/${CREW}/catches/c1`),fish("own",{len:40})));
  await assertFails(setDoc(doc(db("own"),`crews/${CREW}/catches/c1/photo/full`),pic("own")));
  await assertSucceeds(setDoc(doc(db("mem"),`crews/${CREW}/catches/c1`),fish("mem",{len:25})));
  await assertSucceeds(deleteDoc(doc(db("own"),`crews/${CREW}/catches/c1/photo/full`)));
  await assertSucceeds(deleteDoc(doc(db("own"),`crews/${CREW}/catches/c1`)));
});
