'use strict';
/* Start: urządzenia, na które użytkownik już raz pozwolił, łączą się same. */
if(!navigator.hid){$('nohid').hidden=false;$('mcon').disabled=$('hcon').disabled=true}
else{
  const isLogi=d=>d.vendorId===LOGITECH&&hasOut(d,LONG),isHyper=d=>familyOf(d)&&speaks(d,familyOf(d));
  const auto=l=>{
    const mice=l.filter(isLogi),h=l.find(isHyper);
    if(mice.length&&!M)mdo('Łączę…',async()=>{let err;for(const d of mice){try{await mconnect(d)}catch(e){err=e}if(M)return''}throw err});
    if(h&&!H)hconnect(h).catch(hfail)};
  navigator.hid.addEventListener('disconnect',e=>{mgone(e.device);hgone(e.device)});
  navigator.hid.addEventListener('connect',e=>setTimeout(()=>auto([e.device]),800));
  navigator.hid.getDevices().then(auto);
  setInterval(async()=>{
    if(document.hidden)return;
    try{if(M&&!$('mcon').disabled){M.battery=await M.m.battery();mhead()}}catch{}
    try{if(H)await H.ask('bat','chg')}catch{}
  },60000);
  addEventListener('beforeunload',e=>{if(dirty())e.preventDefault()});
}
$('permcopy').onclick=async()=>{await navigator.clipboard.writeText($('permcmd').textContent);$('permcopy').textContent='Skopiowano'};
if('serviceWorker'in navigator&&window===top&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
