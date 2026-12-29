'use strict';
/* Start: urządzenia, na które użytkownik już raz pozwolił, łączą się same. */
if(!navigator.hid){$('nohid').hidden=false;$('mcon').disabled=$('hcon').disabled=true}
else{
  const isHyper=d=>familyOf(d)&&speaks(d,familyOf(d));
  const connect=(l,open)=>mdo('Łączę…',async()=>{let err;for(const x of l){try{await open(x)}catch(e){err=e}if(cur())return''}throw err});
  const auto=l=>{
    const h=l.find(isHyper);if(h&&!H)hconnect(h).catch(hfail);
    return mqueue(async()=>{
      const logi=l.filter(isLogi);
      if(logi.length&&!cur())await connect(logi,mconnect);
      else if(G)for(const d of logi)if(!found.some(x=>x.d===d))try{if(!d.opened)await d.open();const m=await findMice(d);found.push(...m);mpicker()}catch{} // tylko dopisz do listy
      const gen=gadd(l);if(gen.length&&!cur())await connect(gen,gshow)})};
  navigator.hid.addEventListener('disconnect',e=>{mgone(e.device);hgone(e.device)});
  navigator.hid.addEventListener('connect',e=>setTimeout(()=>auto([e.device]),800));
  navigator.hid.getDevices().then(auto);
  setInterval(async()=>{
    if(document.hidden)return;
    try{if(mjob);else if(M){const m=M,b=await m.m.battery();if(M===m){m.battery=b;mhead()}}else if(G?.draft){const g=G,b=await g.e.drv.battery();if(G===g){g.battery=b;ghead()}}}catch{}
    try{if(H)await H.ask('bat','chg')}catch{}
  },60000);
  addEventListener('beforeunload',e=>{if(dirty())e.preventDefault()});
}
$('permcopy').onclick=async()=>{await navigator.clipboard.writeText($('permcmd').textContent);$('permcopy').textContent='Skopiowano'};
if('serviceWorker'in navigator&&window===top&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
