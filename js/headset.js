'use strict';
/* Panel słuchawek */
let H=null;
const BOXES={mute:'hmute',st:'hst',sil:'hsil',voice:'hvoice',gate:'hgate'};
function hlog(a,b){$('hlog').textContent=(new Date().toLocaleTimeString('pl')+' '+a+' '+hex(b.subarray(0,20))+'\n'+$('hlog').textContent).slice(0,6000)}
function hdraw(){
  const s=H.s,F=H.F,off=s.link===false,knows=k=>k in F.get||s[k]!==undefined;
  if(!off&&H.wasOff)setTimeout(()=>H&&H.readAll().catch(()=>{}),500);H.wasOff=off;
  stats('hstats',[['Bateria',knows('bat')&&(s.bat===undefined?'?':s.bat+'%')],['Ładowanie',knows('chg')&&({0:'Nie',1:'Tak',2:'Naładowane'}[s.chg]||(s.chg===undefined?'?':'Błąd'))],
    ['Słuchawki',knows('link')&&(s.link===undefined?'?':s.link?'Włączone':'Wyłączone')],['Mikrofon',knows('mute')&&(s.mute===undefined?'?':s.mute?'Wyciszony':'Działa')]].filter(x=>x[1]));
  for(const r of document.querySelectorAll('#hset [data-k]'))r.hidden=!H.can(r.dataset.k);
  $('hset').hidden=!Object.keys(F.set).length;$('hexp').hidden=!!F.verified;
  for(const[k,id]of Object.entries(BOXES)){const blind=F.blind?.includes(k);$(id).disabled=off||(s[k]===undefined&&!blind);if(s[k]!==undefined)$(id).checked=s[k]}
  $('hstn').textContent=F.blind?.includes('st')?'Słuchawki nie podają obecnego stanu, więc po połączeniu pole może się nie zgadzać':'Odsłuch mikrofonu w słuchawkach';
  const[lo,hi]=F.volume||[0,0];$('hv').textContent=s.vol===undefined?'?':s.vol;$('hvm').disabled=off||s.vol===undefined||s.vol<=lo;$('hvp').disabled=off||s.vol===undefined||s.vol>=hi;
  $('hoff').disabled=off||s.off===undefined;if(s.off!==undefined)pick($('hoff'),F.offs,s.off,v=>v?v+' min':'Nigdy');
  if(off)say('hmsg','Słuchawki są wyłączone. Włącz je, a dane pojawią się same.','warn');else if($('hmsg').classList.contains('warn'))say('hmsg')}

async function hconnect(dev){
  if(!dev){
    const l=await navigator.hid.requestDevice({filters:[HP,KINGSTON].map(vendorId=>({vendorId})),exclusionFilters:MICE.flatMap(D=>Object.keys(D.models)).map(k=>k.split(':').map(x=>parseInt(x,16))).filter(([v])=>v===HP||v===KINGSTON).map(([vendorId,productId])=>({vendorId,productId}))});if(!l.length)return;
    dev=l.find(d=>familyOf(d)&&speaks(d,familyOf(d)));
    if(!dev)throw new Error('Nie obsługuję jeszcze tego urządzenia: '+l[0].productName+' ('+hex4(l[0].vendorId)+':'+hex4(l[0].productId)+'). Zgłoś ten numer na GitHubie.')}
  if(!dev.opened)await dev.open();
  $('perm').hidden=true;H?.close();H=new Headset(dev,hdraw,hlog);const h=H;
  $('hh').textContent=h.F.name;$('hbody').hidden=false;$('hcon').hidden=true;$('href').hidden=!Object.keys(h.F.get).length;hdraw();
  await h.readAll();await wait(700);
  if(H===h&&!h.seen&&Object.keys(h.F.get).length)say('hmsg','Odbiornik jest połączony, ale słuchawki nie odpowiadają. Włącz je i kliknij „Odczytaj ponownie”.','bad');
  /* Znany błąd odbiornika: na Linuksie odpowiada tylko na pytanie o połączenie (HyperHeadset, zgłoszenie 36). */
  else if(H===h&&h.F===FAMILIES.c3s&&h.s.link&&h.s.bat===undefined&&/Linux/.test(navigator.userAgent))say('hmsg','Odbiornik Cloud III S nie przekazuje danych na Linuksie. Pomaga jądro 7.1.9 lub nowsze i ta komenda: echo 03f0:02cc:r,03f0:06be:r | sudo tee /sys/module/usbcore/parameters/quirks – potem odłącz odbiornik, odczekaj 5 sekund i podłącz go ponownie.','bad')}
function hgone(dev){
  if(H?.d!==dev)return;H.close();H=null;$('hbody').hidden=true;$('hcon').hidden=false;$('hh').textContent='Słuchawki HyperX';say('hmsg','Słuchawki zostały odłączone.','bad')}
const hfail=e=>say('hmsg',openErr(e),'bad');
$('hcon').onclick=async()=>{say('hmsg','Łączę…');try{await hconnect();if($('hmsg').textContent==='Łączę…')say('hmsg')}catch(e){hfail(e)}};
$('href').onclick=()=>{say('hmsg');H.readAll().catch(hfail)};
for(const[k,id]of Object.entries(BOXES))$(id).onchange=e=>H.change(k,+e.target.checked).catch(hfail);
$('hoff').onchange=e=>H.change('off',+e.target.value).catch(hfail);
$('hvm').onclick=()=>H.change('vol',H.s.vol-1).catch(hfail);$('hvp').onclick=()=>H.change('vol',H.s.vol+1).catch(hfail);
