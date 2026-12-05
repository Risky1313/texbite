// TexBite website adapter: Firebase sign-in (Google or email) + Firestore live sync.
// Built from Luxe Café's web.js, with crews instead of kitchens:
//   users/<uid>   -> { name, color, home, boat, crews:[crewId…], activeCrew }
//   crews/<cid>   -> { name, owner, invite, createdAt, members:{ <uid>:{ name, color, joinedAt, via } } }
// The invite link is the site address + "#join-<crewId>.<invite code>". The owner can reset the
// code (old links stop working) and remove members. Up to 12 members per crew, up to 5 crews each.
// Without a Firebase config the app still runs, saving on this device only.
(function(){
  let resolveReady;
  window.TEXBITE_WEB={ready:new Promise(r=>resolveReady=r)};
  const COLORS=["#C8553D","#2E86AB","#3B8B5A","#D9A21B","#8E5BA8","#4F6D7A"];
  // how you fish: false (shore), "kayak", or true (boat)
  const craftOf=b=>b==="kayak"?"kayak":!!b;
  const MAX_MEMBERS=12, MAX_CREWS=5;

  // Get the newest version: iPhone home-screen apps hold on to old copies
  function checkVersion(){fetch("version.json?"+Date.now(),{cache:"no-store"}).then(r=>r.json()).then(j=>{
    if(j&&j.v&&window.APP_BUILD&&j.v!==window.APP_BUILD){let n=0;try{n=+sessionStorage.getItem("reloadFor"+j.v)||0;sessionStorage.setItem("reloadFor"+j.v,n+1);}catch(e){}
      if(n<3){try{sessionStorage.setItem("tb-updated",j.v)}catch(e){}
        if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{});
        location.replace(location.pathname+"?v="+encodeURIComponent(j.v)+location.hash);}}}).catch(()=>{});}
  // Never reload under someone's thumb: not while typing, or while a form or sheet is open.
  function busy(){const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))||!!document.querySelector(".sheet,#mCard:not([hidden])");}
  function check(){if(navigator.onLine!==false&&document.visibilityState==="visible"&&!busy())checkVersion();}
  checkVersion();document.addEventListener("visibilitychange",check);
  addEventListener("pageshow",check);addEventListener("focus",check);addEventListener("online",check);
  setInterval(check,30000);
  // After an automatic update, say so once
  addEventListener("DOMContentLoaded",()=>{let v=null;try{v=sessionStorage.getItem("tb-updated");sessionStorage.removeItem("tb-updated")}catch(e){}
    if(v&&v===window.APP_BUILD)setTimeout(()=>{if(window.toast)toast("TexBite updated to version "+v);},800);});

  // Offline: cache the app so it opens with no signal (sw.js is written by build.js)
  if("serviceWorker" in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).catch(()=>{}));

  // Remember an invite link even if sign-in takes a few screens
  const parseJoin=h=>{const m=(h||"").match(/^#?join-([A-Za-z0-9]{12,40})\.([A-Za-z0-9]{16,40})$/);return m?{cid:m[1],code:m[2]}:null;};
  let JOIN=parseJoin(location.hash);
  try{if(JOIN)sessionStorage.setItem("tb-join",JOIN.cid+"."+JOIN.code);else JOIN=parseJoin("join-"+(sessionStorage.getItem("tb-join")||""));}catch(e){}
  const clearJoin=()=>{JOIN=null;try{sessionStorage.removeItem("tb-join")}catch(e){} if(/^#join-/.test(location.hash))history.replaceState(null,"",location.pathname+location.search+"#today");};
  const randomCode=()=>{const a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,b=>"abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b%56]).join("")+"Tx";};

  // Only the fields the rules allow, trimmed to size
  function cleanSpot(p,by){return {name:String(p.name||"Spot").slice(0,60),lat:+(+p.lat).toFixed(6),lng:+(+p.lng).toFixed(6),
    type:String(p.type||"other").slice(0,20),water:p.water==="fresh"?"fresh":"salt",notes:String(p.notes||"").slice(0,500),by,at:p.at||Date.now()};}
  window.TEXBITE_CLEAN_SPOT=cleanSpot;
  // Catch fields the rules allow. The full-size photo lives in its own doc (catches/<id>/photo/full)
  // so lists only download the small thumbnail; that doc is what moves to Firebase Storage later.
  const numOrNull=(v,max)=>{v=v===""||v==null?null:+v;return v!=null&&isFinite(v)&&v>0&&v<=max?Math.round(v*100)/100:null;};
  function cleanCatch(p,by){const cond={};if(p.cond&&typeof p.cond==="object")Object.keys(p.cond).slice(0,24).forEach(k=>{const v=p.cond[k];if(v!=null&&(typeof v!=="string"||v.length<=40))cond[k]=v;});
    return {species:String(p.species||"Fish").slice(0,40),len:numOrNull(p.len,200),wt:numOrNull(p.wt,500),n:Math.min(999,Math.max(1,parseInt(p.n,10)||1)),kept:!!p.kept,
      at:+p.at||Date.now(),lat:+(+p.lat).toFixed(6),lng:+(+p.lng).toFixed(6),place:String(p.place||"").slice(0,80),spot:String(p.spot||"").slice(0,80),
      bait:String(p.bait||"").slice(0,60),notes:String(p.notes||"").slice(0,500),thumb:typeof p.thumb==="string"&&p.thumb.length<=60000?p.thumb:"",
      photo:!!p.photo,cond,by,created:p.created||Date.now()};}
  window.TEXBITE_CLEAN_CATCH=cleanCatch;

  document.addEventListener("DOMContentLoaded",start);
  const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function gate(html){let g=document.getElementById("gate");if(!g){g=document.createElement("div");g.id="gate";document.body.appendChild(g);}g.innerHTML=html;g.hidden=false;return g;}
  function hideGate(){const g=document.getElementById("gate");if(g)g.hidden=true;}

  function start(){
    const cfg=window.FIREBASE_CONFIG;
    if(!cfg||!cfg.apiKey||!window.firebase){resolveReady(null);return;}
    firebase.initializeApp(cfg);
    const auth=firebase.auth(), fs=firebase.firestore(), FV=firebase.firestore.FieldValue;
    if(window.TEXBITE_EMULATOR){auth.useEmulator("http://127.0.0.1:9099");fs.useEmulator("127.0.0.1",8085);} // local testing only
    try{fs.settings({experimentalAutoDetectLongPolling:true,merge:true});}catch(e){}
    // Keep a copy on the phone so crew data opens and edits queue up with no signal
    fs.enablePersistence({synchronizeTabs:true}).catch(()=>{});
    let lastKick=0;
    const kick=()=>{if(Date.now()-lastKick<3000)return;lastKick=Date.now();fs.disableNetwork().then(()=>fs.enableNetwork()).catch(()=>{});};
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")kick();});
    addEventListener("online",kick);addEventListener("pageshow",e=>{if(e.persisted)kick();});

    const HEAD=`<div class="glogo" aria-hidden="true"></div>`;
    function showSignIn(err){
      gate(`<form class="gcard" id="gForm">${HEAD}<h2>TexBite</h2><p>${JOIN?"You've been invited to a fishing crew. Sign in to join.":"Texas tides, forecasts and your crew's spots. Sign in to sync between phones."}</p>
        <button type="button" class="ggl" id="gGoogle"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>
        <p class="gor">or use email</p>
        <label class="sr" for="gEmail">Email</label><input id="gEmail" type="email" autocomplete="username" placeholder="Email" required>
        <label class="sr" for="gPass">Password</label><input id="gPass" type="password" autocomplete="current-password" placeholder="Password (6+ characters)" required minlength="6">
        <p class="gerr" id="gErr" ${err?"":"hidden"}>${esc(err||"")}</p>
        <button type="submit" id="gIn">Sign in</button>
        <button type="button" class="gsec" id="gNew">First time here? Create account</button>
        <button type="button" class="gsec" id="gReset">Forgot password</button></form>`);
      const E=()=>document.getElementById("gEmail").value.trim(),P=()=>document.getElementById("gPass").value;
      const fail=e=>{const msg={"auth/invalid-credential":"Wrong email or password.","auth/wrong-password":"Wrong email or password.","auth/user-not-found":"No account with that email. Tap Create account.","auth/email-already-in-use":"That email already has an account. Tap Sign in.","auth/weak-password":"Use at least 6 characters.","auth/invalid-email":"Check the email address.","auth/operation-not-allowed":"That sign-in method isn't turned on in Firebase yet.","auth/unauthorized-domain":"This website isn't on Firebase's authorized domains list yet.","auth/popup-blocked":"The Google window was blocked. Allow pop-ups and try again.","auth/account-exists-with-different-credential":"That email already signs in with a password. Use email below.","auth/network-request-failed":"No connection. Check your signal and try again."}[e.code]||e.message;
        const x=document.getElementById("gErr");x.textContent=msg;x.hidden=false;};
      document.getElementById("gGoogle").onclick=()=>{auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>{if(e.code==="auth/popup-closed-by-user"||e.code==="auth/cancelled-popup-request")return;fail(e);});};
      document.getElementById("gForm").onsubmit=ev=>{ev.preventDefault();auth.signInWithEmailAndPassword(E(),P()).catch(fail);};
      document.getElementById("gNew").onclick=()=>{if(!E()||P().length<6)return fail({message:"Type your email and a password (6+ characters) first."});auth.createUserWithEmailAndPassword(E(),P()).catch(fail);};
      document.getElementById("gReset").onclick=()=>{if(!E())return fail({message:"Type your email first."});auth.sendPasswordResetEmail(E()).then(()=>fail({message:"Check your email for a reset link."})).catch(fail);};
    }
    function showError(msg){gate(`<div class="gcard">${HEAD}<h2>Can't connect</h2><p>${esc(msg)}</p><button id="gRetry">Try again</button><button class="gsec" id="gOut">Sign out</button></div>`);
      document.getElementById("gRetry").onclick=()=>location.reload();document.getElementById("gOut").onclick=()=>auth.signOut().then(()=>location.reload());}
    const friendly=e=>e&&e.code==="permission-denied"?"Firebase blocked the request. Paste firestore.rules into Firestore › Rules and publish, then try again.":(e&&e.message)||"Something went wrong.";
    function notice(title,body){return new Promise(r=>{gate(`<div class="gcard">${HEAD}<h2>${esc(title)}</h2><p>${esc(body)}</p><button id="nOk">Continue</button></div>`);document.getElementById("nOk").onclick=r;});}

    // First visit: name + color
    function askProfile(u,prev){return new Promise(res=>{
      const guess=prev.name||((u.displayName||"").split(" ")[0])||"";let color=prev.color||COLORS[0];
      gate(`<form class="gcard" id="pForm">${HEAD}<h2>Welcome</h2><p>What should the crew call you? Your name and color mark your spots and catches.</p>
        <label class="sr" for="pIn">Your name</label><input id="pIn" type="text" maxlength="30" autocomplete="given-name" placeholder="Your first name" value="${esc(guess)}" required>
        <div class="swatches">${COLORS.map(c=>`<button type="button" class="sw" style="--c:${c}" data-c="${c}" aria-pressed="${c===color}" aria-label="Color ${c}"></button>`).join("")}</div>
        <button type="submit">Continue</button></form>`);
      document.querySelectorAll("#pForm .sw").forEach(b=>b.onclick=()=>{color=b.dataset.c;document.querySelectorAll("#pForm .sw").forEach(x=>x.setAttribute("aria-pressed",x===b));});
      document.getElementById("pForm").onsubmit=ev=>{ev.preventDefault();const n=document.getElementById("pIn").value.trim().slice(0,30);if(n)res({name:n,color});};
    });}

    async function newCrew(uid,me,name){
      const ref=fs.collection("crews").doc();
      await ref.set({name:String(name||"My crew").slice(0,40),owner:uid,invite:randomCode(),createdAt:Date.now(),
        members:{[uid]:{name:me.name,color:me.color,joinedAt:Date.now(),via:"owner"}}});
      return ref.id;
    }

    let unsubs=[], started=false;
    auth.onAuthStateChanged(async u=>{
      unsubs.forEach(f=>f());unsubs=[];
      if(!u){if(started){location.reload();return;}showSignIn();return;}
      started=true;
      gate(`<div class="gcard">${HEAD}<h2>TexBite</h2><p>Opening your crew…</p></div>`);
      try{
        const uref=fs.doc("users/"+u.uid);
        let prof=(await uref.get()).data()||{};
        if(!prof.name){const p=await askProfile(u,prof);prof=Object.assign(prof,p);await uref.set({name:prof.name,color:prof.color},{merge:true});}
        const me={name:prof.name,color:prof.color||COLORS[0]};
        let crews=Array.isArray(prof.crews)?prof.crews.slice():[], active=prof.activeCrew||crews[0]||null;
        if(JOIN&&!crews.includes(JOIN.cid)){
          if(crews.length>=MAX_CREWS){await notice("Too many crews","You're already in "+MAX_CREWS+" crews. Leave one before joining another.");}
          else{
            try{
              await fs.doc("crews/"+JOIN.cid).update({["members."+u.uid]:{name:me.name,color:me.color,joinedAt:Date.now(),via:JOIN.code}});
              crews.push(JOIN.cid);active=JOIN.cid;
              await uref.set({crews,activeCrew:active},{merge:true});
            }catch(e){await notice("That invite didn't work","The link may be old, reset, or the crew is full ("+MAX_MEMBERS+" people). Ask for a fresh invite link.");}
          }
        }
        clearJoin();
        if(!crews.length){active=await newCrew(u.uid,me,me.name+"'s crew");crews=[active];await uref.set({crews,activeCrew:active},{merge:true});}
        if(!crews.includes(active)){active=crews[0];await uref.set({activeCrew:active},{merge:true});}
        hideGate();
        if(document.activeElement)document.activeElement.blur();
        resolveReady(liveBackend(u,prof,crews,active));
      }catch(e){showError(friendly(e));}
    });

    function liveBackend(u,prof,crews0,active0){
      const uid=u.uid,uref=fs.doc("users/"+uid),subs=[];
      let st={mode:"live",email:u.email||"",
        me:{uid,name:prof.name,color:prof.color||COLORS[0],home:prof.home||null,boat:craftOf(prof.boat)},
        crewIds:crews0,crewNames:{},crew:null,spots:[],catches:[],status:"connecting",error:""};
      const emit=()=>subs.forEach(f=>f(st));
      const set=p=>{st=Object.assign({},st,p);emit();};
      const err=e=>set({status:"error",error:e&&e.code==="permission-denied"?"Sync is blocked. Paste firestore.rules into Firestore › Rules and tap Publish.":"Sync stopped. Check your connection; it reconnects by itself."});
      let crewUnsub=null, nameUnsubs=[], crewSpotsUnsub=null, crewCatchUnsub=null, mine=[], shared=[], myCatches=[], crewCatches=[];
      const mergeCatches=()=>set({catches:myCatches.concat(crewCatches).sort((a,b)=>b.at-a.at)});
      const mergeSpots=()=>set({spots:mine.concat(shared)});
      const asSpots=(q,share)=>{const a=[];q.forEach(d=>a.push(Object.assign({id:d.id,share},d.data())));return a;};
      unsubs.push(fs.collection("users/"+uid+"/spots").onSnapshot(q=>{mine=asSpots(q,"me");mergeSpots();},err));
      unsubs.push(fs.collection("users/"+uid+"/catches").onSnapshot(q=>{myCatches=asSpots(q,"me");mergeCatches();},err));
      function watchCrewCatches(cid){if(crewCatchUnsub)crewCatchUnsub();crewCatches=[];mergeCatches();
        crewCatchUnsub=fs.collection("crews/"+cid+"/catches").onSnapshot(q=>{crewCatches=asSpots(q,"crew");mergeCatches();},e=>{if(e&&e.code!=="permission-denied")err(e);});}
      function watchCrewSpots(cid){if(crewSpotsUnsub)crewSpotsUnsub();shared=[];mergeSpots();
        crewSpotsUnsub=fs.collection("crews/"+cid+"/spots").onSnapshot(q=>{shared=asSpots(q,"crew");mergeSpots();},e=>{if(e&&e.code!=="permission-denied")err(e);});}
      function watchCrew(cid){
        if(crewUnsub)crewUnsub();
        watchCrewSpots(cid);watchCrewCatches(cid);
        crewUnsub=fs.doc("crews/"+cid).onSnapshot({includeMetadataChanges:true},d=>{
          if(!d.exists){set({crew:null});return;}
          const c=Object.assign({id:d.id},d.data());
          if(!c.members||!c.members[uid]){ // removed by the owner
            const left=st.crewIds.filter(x=>x!==cid);uref.set({crews:left,activeCrew:left[0]||null},{merge:true}).finally(()=>location.reload());return;}
          set({crew:c,status:d.metadata.fromCache?"offline":"live",error:""});
        },e=>{ // read access ends when the owner removes you; only treat it that way if we could read it before
          if(e&&e.code==="permission-denied"&&st.crew&&st.crew.id===cid){const left=st.crewIds.filter(x=>x!==cid);
            uref.set({crews:left,activeCrew:left[0]||null},{merge:true}).finally(()=>location.reload());return;}
          err(e);});
      }
      function watchNames(ids){nameUnsubs.forEach(f=>f());nameUnsubs=ids.map(id=>fs.doc("crews/"+id).onSnapshot(d=>{if(d.exists)set({crewNames:Object.assign({},st.crewNames,{[id]:d.data().name})});},()=>{}));}
      unsubs.push(uref.onSnapshot(d=>{const p=d.data()||{};
        set({me:Object.assign({},st.me,{name:p.name||st.me.name,color:p.color||st.me.color,home:p.home||null,boat:craftOf(p.boat)}),crewIds:Array.isArray(p.crews)?p.crews:st.crewIds});
        if(p.activeCrew&&(!st.crew||st.crew.id!==p.activeCrew))watchCrew(p.activeCrew);
        watchNames(st.crewIds);},err));
      watchCrew(active0);watchNames(crews0);
      unsubs.push(()=>{if(crewUnsub)crewUnsub();if(crewSpotsUnsub)crewSpotsUnsub();if(crewCatchUnsub)crewCatchUnsub();nameUnsubs.forEach(f=>f());});
      const C=()=>fs.doc("crews/"+st.crew.id);
      const spotRef=sp=>fs.doc((sp.share==="crew"?"crews/"+st.crew.id:"users/"+uid)+"/spots/"+sp.id);
      const catchRef=k=>fs.doc((k.share==="crew"?"crews/"+st.crew.id:"users/"+uid)+"/catches/"+k.id);
      const isOwner=()=>st.crew&&st.crew.owner===uid;
      return{
        subscribe(f){subs.push(f);f(st);},
        updateProfile(p){const v={};
          if(p.name)v.name=String(p.name).slice(0,30);
          if(p.color)v.color=p.color;
          if("home" in p)v.home=p.home||null;
          if("boat" in p)v.boat=craftOf(p.boat);
          uref.set(v,{merge:true}).catch(err);
          if(st.crew&&(v.name||v.color)){const m={};if(v.name)m["members."+uid+".name"]=v.name;if(v.color)m["members."+uid+".color"]=v.color;C().update(m).catch(err);}
        },
        inviteLink:()=>st.crew?location.origin+location.pathname+"#join-"+st.crew.id+"."+st.crew.invite:"",
        resetInvite:()=>isOwner()&&C().update({invite:randomCode()}).catch(err),
        renameCrew:n=>isOwner()&&C().update({name:String(n).slice(0,40)}).catch(err),
        removeMember:m=>isOwner()&&m!==uid&&C().update({["members."+m]:FV.delete()}).catch(err),
        async leaveCrew(){if(!st.crew||isOwner())return;const id=st.crew.id;
          await C().update({["members."+uid]:FV.delete()}).catch(err);
          const left=st.crewIds.filter(x=>x!==id);
          if(!left.length)left.push(await newCrew(uid,st.me,st.me.name+"'s crew"));
          await uref.set({crews:left,activeCrew:left[0]},{merge:true});location.reload();},
        async createCrew(name){if(st.crewIds.length>=MAX_CREWS)return false;
          const id=await newCrew(uid,st.me,name);await uref.set({crews:st.crewIds.concat(id),activeCrew:id},{merge:true});return true;},
        switchCrew:id=>uref.set({activeCrew:id},{merge:true}).catch(err),
        // Spots: "me" lives under users/<uid>/spots, "crew" under crews/<id>/spots.
        addSpot(p){const col=p.share==="crew"&&st.crew?"crews/"+st.crew.id+"/spots":"users/"+uid+"/spots";
          const ref=fs.collection(col).doc();ref.set(cleanSpot(p,uid)).catch(err);return ref.id;},
        updateSpot(sp,p){
          if(p.share&&p.share!==sp.share){const id=this.addSpot(Object.assign({},sp,p));this.deleteSpot(sp);return id;}
          spotRef(sp).set(cleanSpot(Object.assign({},sp,p),sp.by||uid),{merge:false}).catch(err);return sp.id;},
        deleteSpot:sp=>spotRef(sp).delete().catch(err),
        // Catches: same "me"/"crew" split as spots. photo: a data URL to add or replace, null to remove, undefined to keep.
        addCatch(p,photo){const col=p.share==="crew"&&st.crew?"crews/"+st.crew.id+"/catches":"users/"+uid+"/catches";
          const ref=fs.collection(col).doc();ref.set(cleanCatch(Object.assign({},p,{photo:!!photo}),uid)).catch(err);
          if(photo)ref.collection("photo").doc("full").set({d:photo,by:uid}).catch(err);return ref.id;},
        updateCatch(k,p,photo){
          if(p.share&&p.share!==k.share){const self=this;
            return (photo===undefined&&k.photo?self.getPhoto(k):Promise.resolve(photo)).then(ph=>{const id=self.addCatch(Object.assign({},k,p,{created:k.created}),ph||null);self.deleteCatch(k);return id;});}
          const ref=catchRef(k),hasPhoto=photo===undefined?!!k.photo:!!photo;
          ref.set(cleanCatch(Object.assign({},k,p,{photo:hasPhoto}),k.by||uid)).catch(err);
          if(photo)ref.collection("photo").doc("full").set({d:photo,by:k.by||uid}).catch(err);
          else if(photo===null&&k.photo)ref.collection("photo").doc("full").delete().catch(()=>{});
          return Promise.resolve(k.id);},
        deleteCatch(k){const ref=catchRef(k);if(k.photo)ref.collection("photo").doc("full").delete().catch(()=>{});ref.delete().catch(err);},
        getPhoto:k=>k.photo?catchRef(k).collection("photo").doc("full").get().then(d=>d.exists?d.data().d:null).catch(()=>null):Promise.resolve(null),
        signOut:()=>auth.signOut().then(()=>location.replace(location.pathname))};
    }
  }
})();
