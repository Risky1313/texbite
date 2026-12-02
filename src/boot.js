// Start: show the page, then connect (Firebase when configured, else this device only).
route();
(async()=>{let be=null;try{be=window.TEXBITE_WEB?await window.TEXBITE_WEB.ready:null}catch(e){be=null}BE=be||localBackend();BE.subscribe(onState)})();
