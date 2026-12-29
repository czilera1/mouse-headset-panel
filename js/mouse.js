'use strict';
/* Panel myszki */
const ACTIONS={'Myszka':{'80010001':'Lewy klik','80010002':'Prawy klik','80010004':'Środkowy klik','80010008':'Wstecz','80010010':'Dalej'},
 'DPI i profile':{'90050000':'Następne DPI (w kółko)','90030000':'DPI w górę','90040000':'DPI w dół','90060000':'Domyślne DPI','900a0000':'Zmień profil','90070000':'DPI, gdy trzymasz','900b0000':'G-Shift'},
 'Multimedia':{'800300cd':'Odtwarzaj / pauza','800300b5':'Następny utwór','800300b6':'Poprzedni utwór','800300e9':'Głośniej','800300ea':'Ciszej','800300e2':'Wycisz dźwięk'},
 'Przechylenie rolki':{'90010000':'W lewo','90020000':'W prawo'},
 'Inne':{'ffffffff':'Wyłączony'}};

const buttonName=(i,n)=>['Lewy','Prawy','Środkowy (rolka)',...(n===5?['Boczny tylny','Boczny przedni']:[])][i]||'Przycisk '+(i+1);

/* M: {m,L,info,sectors,list,active,sel,draft,ranges,rates,onb,hz,dpi,battery,backed}; L===null oznacza tryb bez pamięci */
let M=null, found=[];
const saved=()=>decode(M.sectors.get(M.sel),M.L,M.info.btn), dirty=()=>!!M?.L&&!same(M.draft,saved())||gdirty();
const cur=()=>M?M.m:G?.e; // pokazana myszka: Mouse albo wpis z mouse-generic.js

async function mload(m,keep){
  const old=M?.m===m?M:null,base={m,L:null,battery:await m.battery(),ranges:old?.ranges||await m.dpiRanges(),rates:await m.rates(),hz:await m.rate(),dpi:await m.dpi(),backed:old?.backed};
  let why='Ta myszka nie ma pamięci na ustawienia, więc po wyłączeniu może wrócić do poprzednich.';
  if(await m.has(0x8100)){base.onb=await m.onboard();why=await mmemory(m,base,keep)}
  M=base;G=null;$('mgen').hidden=true;$('mcon').hidden=false;M.why=why;if(M.L)M.draft=saved();$('mbody').hidden=false;$('mcon').textContent='Odczytaj ponownie';mdraw()}

/* Czyta pamięć wbudowaną. Zwraca powód, dla którego nie da się jej edytować, albo ''. */
async function mmemory(m,B,keep){
  const info=await m.info(),L=layoutOf(info);
  if(!L)return'Ta myszka ma format pamięci, którego program nie zna ('+[info.mem,info.fmt,info.macro].join('.')+'), więc jej nie zmieniam.';
  if(!B.ranges.length)return'Nie znam zakresu DPI tej myszki, więc nie zmieniam jej pamięci.';
  const sectors=new Map(),empty='W pamięci myszki nie ma jeszcze własnego profilu. Zapisz go raz w G HUB, a potem da się go tu zmieniać.';
  for(let a=0;a<info.count;a++){say('mmsg','Czytam pamięć myszki… '+Math.round(a/info.count*100)+'%');
    try{sectors.set(a,await m.read(a,info.size))}catch(e){if(typeof e.code!=='number')throw e}}
  const dir=sectors.get(0);if(!dir||!crcOk(dir))return empty;
  const list=[];for(let i=0;i*4+3<info.size-2;i++){const a=dir[i*4]<<8|dir[i*4+1];if(a===0xffff)break;if(dir[i*4+2]&&a&&sectors.has(a)&&crcOk(sectors.get(a)))list.push(a)}
  const ok=list.filter(a=>plausible(decode(sectors.get(a),L,info.btn),B.ranges));
  if(!ok.length)return list.length?'Profil w tej myszce wygląda inaczej, niż program się spodziewa, więc go nie zmieniam.':empty;
  const active=await m.active();
  Object.assign(B,{info,L,sectors,list:ok,active,sel:ok.includes(keep)?keep:ok.includes(active)?active:ok[0]});return''}

const batText=b=>b?(b.pct===null?'?':(b.approx?'ok. ':'')+b.pct+'%')+(b.chg?' (ładuje się)':''):null;
function mhead(){
  $('mh').textContent=M.m.name;
  stats('mstats',[['Bateria',batText(M.battery)],['Połączenie',M.m.link],['Teraz działa',M.hz?M.hz+' Hz':null],['DPI',M.dpi||null],
    ['Aktywny profil',M.L?M.list.includes(M.active)?String(M.active):'inny':null]].filter(x=>x[1]))}

function mdraw(){
  mhead();$('mhost').hidden=!M.L||M.onb;$('mmem').hidden=!M.L;$('mlive').hidden=!!M.L;
  if(M.L)mdrawMemory();else mdrawLive()}

/* Zmiany „na żywo” proponujemy tylko, gdy myszka nie prowadzi własnych profili: inaczej i tak by je nadpisała. */
function mdrawLive(){
  $('mlnote').textContent=M.why;const live=!M.onb,R=M.ranges;
  $('mldr').hidden=!live||!M.dpi||!R.length;$('mlrr').hidden=!live||!M.rates.length||!M.hz;
  if(!$('mldr').hidden){const n=$('mldpi');n.min=R[0][0];n.max=R.at(-1)[1];n.value=M.dpi;$('mlrange').textContent='Od '+n.min+' do '+n.max}
  if(!$('mlrr').hidden)pick($('mlrate'),M.rates,M.hz,' Hz')}
$('mldpi').onchange=e=>{const v=snap(+e.target.value,M.ranges);mdo('Zmieniam DPI…',async()=>{await M.m.setDpi(v);M.dpi=await M.m.dpi();mdraw();return M.dpi===v?'Ustawiono '+v+' DPI.':'Myszka nie przyjęła tej wartości.'})};
$('mlrate').onchange=e=>{const v=+e.target.value;mdo('Zmieniam częstotliwość…',async()=>{await M.m.setRate(v);M.hz=await M.m.rate();mdraw();return M.hz===v?'Ustawiono '+v+' Hz.':'Myszka nie przyjęła tej wartości.'})};

/* Wiersz jednego poziomu DPI. start:null chowa pole „Startowy”, remove:null chowa „Usuń”, a false je wyłącza. */
function dpiRow({i,v,R,name,ids,start,set,setStart,remove}){
  const lo=R[0][0],hi=R.at(-1)[1],pos=v=>hi>lo?Math.log(v/lo)/Math.log(hi/lo)*1000:0;
  const n=el('input',{type:'number',min:lo,max:hi,value:v}),r=el('input',{type:'range',min:0,max:1000,value:pos(v)}),k=[];
  n.setAttribute('aria-label','DPI poziomu '+(i+1));r.setAttribute('aria-label','Suwak DPI poziomu '+(i+1));
  const put=x=>{const v=snap(x,R);n.value=v;r.value=pos(v);set(v)};
  n.onchange=()=>put(+n.value);r.oninput=()=>{const x=lo*Math.pow(hi/lo,r.value/1000);put(Math.round(x/50)*50)};
  if(start===null)k.push(el('span',{textContent:'Poziom '+(i+1)}));
  else{const d=el('input',{type:'radio',name,checked:start,onchange:setStart});d.setAttribute('aria-label','Startowy: poziom '+(i+1));if(ids)d.id=ids+'def'+i;k.push(el('label',{className:'in'},d,'Startowy'))}
  k.push(n,r);
  if(remove!==null){const x=el('button',{textContent:'Usuń',disabled:!remove,onclick:remove||null});x.setAttribute('aria-label','Usuń poziom '+(i+1));if(ids)x.id=ids+'del'+i;k.push(x)}
  if(ids){n.id=ids+'dpi'+i;r.id=ids+'sl'+i}
  return el('div',{className:'row stage'},...k)}
/* Zamienia listę wyboru na przycisk, który czeka na klawisz. onKey(modyfikatory, kod HID) */
function captureKey(s,onKey,after){
  const off=()=>removeEventListener('keydown',on,true),b=el('button',{textContent:'Naciśnij klawisz… (kliknij, by anulować)',onclick:()=>{off();after()}});
  const on=e=>{if(!b.offsetParent)return off();e.preventDefault();e.stopPropagation();const k=KEYS[e.code];if(!k)return;
    onKey((e.ctrlKey&&1)|(e.shiftKey&&2)|(e.altKey&&4)|(e.metaKey&&8),k);off();after()};
  s.replaceWith(b);b.focus();addEventListener('keydown',on,true)}

function mdrawMemory(){
  const p=M.draft;
  $('mprof').replaceChildren(...M.list.map(a=>el('option',{value:a,textContent:'Profil '+a+(a===M.active?' (aktywny)':'')})));$('mprof').value=M.sel;$('muse').disabled=M.sel===M.active;
  const lo=M.ranges[0][0],hi=M.ranges.at(-1)[1];
  $('mstages').replaceChildren(...p.stages.map((v,i)=>dpiRow({i,v,R:M.ranges,name:'def',start:i===p.def,set:v=>{p.stages[i]=v;mstate()},setStart(){p.def=i;mstate()},
    remove:p.stages.length<2?false:()=>{p.stages.splice(i,1);p.src.splice(i,1);for(const k of['def','shift'])if(p[k]>i||p[k]>=p.stages.length)p[k]=Math.max(0,p[k]-1);mdraw()}})),
    el('div',{className:'row'},el('span',{className:'mut',textContent:'Od '+lo+' do '+hi+' DPI. „Startowy” to poziom, od którego myszka zaczyna.'}),el('button',{textContent:'Dodaj poziom',disabled:p.stages.length>4,onclick(){p.stages.push(p.stages.at(-1));p.src.push(p.src.at(-1));mdraw()}})));
  $('mlodr').hidden=$('mrcr').hidden=!M.L.lod;$('mrwl').textContent=M.L.lod?'Bezprzewodowo':'Odświeżanie';$('mrwn').hidden=$('mpow').hidden=!M.battery;
  if(M.L.lod&&![...$('mlod').options].some(o=>+o.value===p.lod))$('mlod').append(el('option',{value:p.lod,textContent:'Inna ('+p.lod+')'}));if(M.L.lod)$('mlod').value=p.lod;
  pick($('mrw'),M.rates.filter(h=>M.L.lod||h<=1000),p.rw,' Hz');if(M.L.lod)pick($('mrc'),M.rates.filter(h=>h<=1000),p.rc,' Hz');
  const t=s=>s<60?s+' s':s%60?Math.floor(s/60)+' min '+s%60+' s':s/60+' min';pick($('mps'),[30,60,120,300],p.ps,t);pick($('mpo'),[60,120,300,600,900,1800],p.po,t);
  $('mbtns').replaceChildren(...p.btn.map((h,i)=>{
    const s=el('select',{id:'b'+i});let known=false;
    for(const[g,o]of Object.entries(ACTIONS)){const G=el('optgroup',{label:g});for(const[c,n]of Object.entries(o)){G.append(el('option',{value:c,textContent:n}));if(c===h)known=true}s.append(G)}
    if(!known)s.append(el('option',{value:h,textContent:h.startsWith('8002')?'Klawisz: '+keyLabel(h):h.startsWith('00')?'Makro':'Inne ('+h+')'}));
    s.append(el('option',{value:'key',textContent:'Klawisz z klawiatury…'}));s.value=h;
    s.onchange=()=>{if(s.value!=='key'){p.btn[i]=s.value;return mstate()}
      captureKey(s,(m,k)=>{p.btn[i]='8002'+hex([m,k])},()=>{mdraw();$('b'+i).focus()})};
    return el('div',{className:'row'},el('label',{htmlFor:'b'+i,textContent:buttonName(i,p.btn.length)}),s)}));
  mstate()}
function mstate(){const d=dirty();$('msave').disabled=$('mundo').disabled=!d;$('mdirty').textContent=d?'Masz niezapisane zmiany':''}
let mjob=null,mchain=Promise.resolve();
/* Zadania uruchamiane same (podłączenie, odłączenie) czekają na swoją kolej i na koniec tego, co robi użytkownik. */
const mqueue=fn=>mchain=mchain.then(async()=>{while(mjob)await mjob;return fn()}).catch(()=>{});
async function mdo(text,fn){
  let end;const job=mjob=new Promise(r=>end=r),focus=document.activeElement;
  const c=[...$('mbody').querySelectorAll('button,select,input'),$('mcon'),$('madd'),$('mdev')].filter(x=>!x.disabled);c.forEach(x=>x.disabled=true);say('mmsg',text);
  try{const r=await fn();say('mmsg',r||'')}catch(e){say('mmsg',/^Failed to (write|receive)/.test(e.message)?'Myszka nie przyjęła polecenia. Porusz nią albo podłącz ją ponownie i spróbuj jeszcze raz.':openErr(e),'bad')}finally{c.forEach(x=>x.disabled=false);if(M?.L){$('muse').disabled=M.sel===M.active;mstate()}gstate();
    if(document.activeElement===document.body){const f=focus?.isConnected?focus:focus?.id&&$(focus.id);if(f&&f!==document.body)f.focus()}
    if(mjob===job)mjob=null;end()}}
function saveJson(o){const u=URL.createObjectURL(new Blob([JSON.stringify(o,null,2)],{type:'application/json'}));el('a',{href:u,download:'kopia-myszki-'+o.takenAt.slice(0,19).replace(/:/g,'-')+'.json'}).click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
function backup(){const o={format:'logi-web-backup',version:1,deviceName:M.m.name,takenAt:new Date().toISOString(),profileFormat:M.info.fmt,sectorSize:M.info.size,sectors:Object.fromEntries([...M.sectors].map(([a,s])=>[a.toString(16).padStart(4,'0'),hex(s)]))};
  saveJson(o);M.backed=true}
async function safe(){const b=M.battery=await M.m.battery();if(b&&b.pct!==null&&b.pct<10&&!b.chg)throw new Error('Bateria myszki ma tylko '+b.pct+'%. Podłącz kabel przed zapisem.')}
/* Łączy się z urządzeniem USB i pokazuje myszki, które za nim znajdzie. */
async function mconnect(dev){
  if(!dev){
    const l=await navigator.hid.requestDevice(mouseFilters());if(!l.length)return'';
    dev=l.find(isLogi);if(!dev&&(l[0].vendorId!==LOGITECH||l.some(isGeneric)))return gconnect(l);
    if(!dev)throw new Error('To urządzenie nie obsługuje protokołu HID++ 2.0, więc nie da się go tu ustawiać.')}
  if(!dev.opened)await dev.open();$('perm').hidden=true;
  const l=await findMice(dev,i=>say('mmsg','Szukam myszek w odbiorniku… '+i+'/6'));
  if(!l.length)throw new Error('Nie widzę myszki. Porusz nią, żeby się obudziła, i spróbuj ponownie. Bardzo stare modele (HID++ 1.0) nie są obsługiwane.');
  found=[...found.filter(m=>m.d!==dev),...l];await mshow(l[0]);return''}
async function mshow(m){
  try{await mload(m);$('madd').hidden=false}finally{mpicker()}}
const mopen=x=>x.gen?gshow(x):mshow(x);
function mpicker(){
  $('mlist').hidden=!cur()||found.length<2;
  $('mdev').replaceChildren(...found.map((x,i)=>el('option',{value:i,textContent:x.name+' ('+(x.gen?x.brand:x.link.toLowerCase())+')'})));if(cur())$('mdev').value=found.indexOf(cur())}
$('madd').onclick=()=>{if(dirty()&&!confirm('Odrzucić niezapisane zmiany?'))return;mdo('Łączę…',()=>mconnect())};
$('mdev').onchange=e=>{const i=+e.target.value;if(dirty()&&!confirm('Odrzucić niezapisane zmiany?')){e.target.value=found.indexOf(cur());return}mdo('Czytam…',async()=>{await mopen(found[i]);return''})};
function mgone(dev){
  const c=cur();for(const x of found)if(x.d===dev)x.drv?.close();
  found=found.filter(m=>m.d!==dev);if(c?.d!==dev){mpicker();return}
  M=G=null;$('mbody').hidden=$('mlist').hidden=$('madd').hidden=true;$('mcon').hidden=false;$('mh').textContent='Myszka';$('mcon').textContent='Połącz myszkę';say('mmsg','Myszka została odłączona.','bad');
  if(found.length)mqueue(()=>{const x=found[0];if(x&&!cur())return mdo('Łączę…',async()=>{await mopen(x);return'Myszka '+c.name+' została odłączona. Widzisz teraz: '+x.name+'.'})})}
$('mcon').onclick=()=>{if(cur()&&dirty()&&!confirm('Odrzucić niezapisane zmiany?'))return;mdo('Łączę…',async()=>M?(await mload(M.m,M.sel),''):G?(await gshow(G.e),''):mconnect())};
$('mprof').onchange=e=>{if(dirty()&&!confirm('Odrzucić niezapisane zmiany?')){e.target.value=M.sel;return}M.sel=+e.target.value;M.draft=saved();mdraw()};
$('muse').onclick=()=>mdo('Włączam profil…',async()=>{await M.m.use(M.sel);const d=M.draft;await mload(M.m,M.sel);M.draft=d;mdraw();return'Profil '+M.sel+' jest aktywny.'});
$('monb').onclick=()=>mdo('Przełączam…',async()=>{const d=M.draft;await M.m.useOnboard();await mload(M.m,M.sel);if(M.L){M.draft=d;mdraw()}return'Myszka używa teraz własnej pamięci.'});
$('mlod').onchange=e=>{M.draft.lod=+e.target.value;mstate()};$('mrw').onchange=e=>{M.draft.rw=+e.target.value;mstate()};$('mrc').onchange=e=>{M.draft.rc=+e.target.value;mstate()};
$('mps').onchange=e=>{M.draft.ps=+e.target.value;mstate()};$('mpo').onchange=e=>{M.draft.po=+e.target.value;mstate()};
$('mundo').onclick=()=>{M.draft=saved();mdraw()};$('mbak').onclick=()=>{backup();say('mmsg','Kopia zapisana w Pobranych.')};
$('msave').onclick=()=>mdo('Zapisuję, nie wyłączaj myszki…',async()=>{const next=encode(M.sectors.get(M.sel),M.draft,M.L);await safe();if(!M.backed)backup();await putSector(M.m,M.sel,next);if(M.sel===M.active||M.list.length===1)await M.m.use(M.sel);await mload(M.m,M.sel);return'Zapisano i sprawdzono.'+(M.sel===M.active?'':' Ten profil nie jest aktywny, więc zmiany poczujesz po jego włączeniu.')});
$('mres').onclick=()=>$('mfile').click();
$('mfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;await mdo('Sprawdzam plik…',async()=>{
  let o;try{o=JSON.parse(await f.text())}catch{throw new Error('To nie jest plik kopii.')}
  if(o.format!=='logi-web-backup'||o.profileFormat!==M.info.fmt||o.sectorSize!==M.info.size||(o.deviceName&&o.deviceName!==M.m.name&&!M.m.name.endsWith(o.deviceName)))throw new Error('To nie jest kopia pamięci tej myszki.');
  const s=Object.entries(o.sectors).map(([a,h])=>{if(!/^[0-9a-f]+$/.test(h)||h.length!==2*M.info.size)throw new Error('Plik kopii jest uszkodzony.');return[parseInt(a,16),Uint8Array.from(h.match(/../g),x=>parseInt(x,16))]}).filter(([a])=>M.sectors.has(a));
  const ch=s.filter(([a,b])=>hex(b)!==hex(M.sectors.get(a)));if(!ch.length)return'Pamięć myszki jest już taka jak w kopii.';
  const all=new Map(s),dir=all.get(0),bad=()=>{throw new Error('Plik kopii jest uszkodzony.')};
  if(!dir||!crcOk(dir)||ch.some(([a,b])=>!crcOk(b)&&crcOk(M.sectors.get(a))&&b.some(x=>x!==255)))bad();
  for(let i=0;i*4+3<dir.length-2;i++){const a=dir[i*4]<<8|dir[i*4+1];if(a===0xffff)break;if(!dir[i*4+2]||!a||!M.sectors.has(a))continue;
    const b=all.get(a);if(!b||!crcOk(b)||!plausible(decode(b,M.L,M.info.btn),M.ranges))bad()}
  if(!confirm('Nadpisać pamięć myszki kopią z '+new Date(o.takenAt).toLocaleString('pl')+'?'))return'Nic nie zmieniono.';
  await safe();for(const[a,b]of ch)await putSector(M.m,a,b);const a=await M.m.active();if(M.list.includes(a))await M.m.use(a);await mload(M.m);return'Kopia przywrócona.'})};
