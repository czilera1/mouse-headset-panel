'use strict';
/* Panel myszki */
const ACTIONS={'Myszka':{'80010001':'Lewy klik','80010002':'Prawy klik','80010004':'Środkowy klik','80010008':'Wstecz','80010010':'Dalej'},
 'DPI i profile':{'90050000':'Następne DPI (w kółko)','90030000':'DPI w górę','90040000':'DPI w dół','90060000':'Domyślne DPI','900a0000':'Zmień profil','90070000':'DPI, gdy trzymasz','900b0000':'G-Shift'},
 'Multimedia':{'800300cd':'Odtwarzaj / pauza','800300b5':'Następny utwór','800300b6':'Poprzedni utwór','800300e9':'Głośniej','800300ea':'Ciszej','800300e2':'Wycisz dźwięk'},
 'Przechylenie rolki':{'90010000':'W lewo','90020000':'W prawo'},
 'Inne':{'ffffffff':'Wyłączony'}};
const KEYS={Enter:40,Escape:41,Backspace:42,Tab:43,Space:44,Minus:45,Equal:46,BracketLeft:47,BracketRight:48,Backslash:49,Semicolon:51,Quote:52,Backquote:53,Comma:54,Period:55,Slash:56,CapsLock:57,PrintScreen:70,ScrollLock:71,Pause:72,Insert:73,Home:74,PageUp:75,Delete:76,End:77,PageDown:78,ArrowRight:79,ArrowLeft:80,ArrowDown:81,ArrowUp:82,NumLock:83,NumpadDivide:84,NumpadMultiply:85,NumpadSubtract:86,NumpadAdd:87,NumpadEnter:88,Numpad0:98,NumpadDecimal:99,IntlBackslash:100};
for(let i=0;i<26;i++)KEYS['Key'+String.fromCharCode(65+i)]=4+i;for(let i=1;i<10;i++){KEYS['Digit'+i]=29+i;KEYS['Numpad'+i]=88+i}KEYS.Digit0=39;for(let i=1;i<13;i++)KEYS['F'+i]=57+i;for(let i=13;i<25;i++)KEYS['F'+i]=91+i;
const KEYNAME=Object.fromEntries(Object.entries(KEYS).map(([k,v])=>[v,k.replace(/^(Key|Digit)/,'').replace('Numpad','Num ')]));
function keyLabel(h){const m=parseInt(h.slice(4,6),16),k=parseInt(h.slice(6),16);return[m&0x11&&'Ctrl',m&0x22&&'Shift',m&0x44&&'Alt',m&0x88&&'Meta',KEYNAME[k]||(k?'kod '+k:'')].filter(Boolean).join(' + ')}

const buttonName=(i,n)=>['Lewy','Prawy','Środkowy (rolka)',...(n===5?['Boczny tylny','Boczny przedni']:[])][i]||'Przycisk '+(i+1);

/* M: {m,L,info,sectors,list,active,sel,draft,ranges,rates,onb,hz,dpi,battery,backed}; L===null oznacza tryb bez pamięci */
let M=null, found=[];
const saved=()=>decode(M.sectors.get(M.sel),M.L,M.info.btn), dirty=()=>!!M?.L&&!same(M.draft,saved());

async function mload(m,keep){
  const old=M?.m===m?M:null,base={m,L:null,battery:await m.battery(),ranges:old?.ranges||await m.dpiRanges(),rates:await m.rates(),hz:await m.rate(),dpi:await m.dpi(),backed:old?.backed};
  let why='Ta myszka nie ma pamięci na ustawienia, więc po wyłączeniu może wrócić do poprzednich.';
  if(await m.has(0x8100)){base.onb=await m.onboard();why=await mmemory(m,base,keep)}
  M=base;M.why=why;if(M.L)M.draft=saved();$('mbody').hidden=false;$('mcon').textContent='Odczytaj ponownie';mdraw()}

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

function mdrawMemory(){
  const p=M.draft;
  $('mprof').replaceChildren(...M.list.map(a=>el('option',{value:a,textContent:'Profil '+a+(a===M.active?' (aktywny)':'')})));$('mprof').value=M.sel;$('muse').disabled=M.sel===M.active;
  const lo=M.ranges[0][0],hi=M.ranges.at(-1)[1],pos=v=>Math.log(v/lo)/Math.log(hi/lo)*1000;
  $('mstages').replaceChildren(...p.stages.map((v,i)=>{
    const n=el('input',{type:'number',min:lo,max:hi,value:v}),r=el('input',{type:'range',min:0,max:1000,value:pos(v)}),d=el('input',{type:'radio',name:'def',checked:i===p.def});
    n.setAttribute('aria-label','DPI poziomu '+(i+1));r.setAttribute('aria-label','Suwak DPI poziomu '+(i+1));
    const set=x=>{p.stages[i]=snap(x,M.ranges);n.value=p.stages[i];r.value=pos(p.stages[i]);mstate()};
    n.onchange=()=>set(+n.value);r.oninput=()=>{const x=lo*Math.pow(hi/lo,r.value/1000);set(Math.round(x/50)*50)};
    d.onchange=()=>{p.def=i;mstate()};
    const x=el('button',{textContent:'Usuń',disabled:p.stages.length<2,onclick(){p.stages.splice(i,1);p.src.splice(i,1);for(const k of['def','shift'])if(p[k]>i||p[k]>=p.stages.length)p[k]=Math.max(0,p[k]-1);mdraw()}});x.setAttribute('aria-label','Usuń poziom '+(i+1));
    return el('div',{className:'row stage'},el('label',{className:'in'},d,'Startowy'),n,r,x)}),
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
      const b=el('button',{textContent:'Naciśnij klawisz… (kliknij, by anulować)',onclick:()=>{done()}});
      const done=()=>{removeEventListener('keydown',on,true);mdraw();$('b'+i).focus()};
      const on=e=>{e.preventDefault();e.stopPropagation();const k=KEYS[e.code];if(!k)return;p.btn[i]='8002'+hex([(e.ctrlKey&&1)|(e.shiftKey&&2)|(e.altKey&&4)|(e.metaKey&&8),k]);done()};
      s.replaceWith(b);b.focus();addEventListener('keydown',on,true)};
    return el('div',{className:'row'},el('label',{htmlFor:'b'+i,textContent:buttonName(i,p.btn.length)}),s)}));
  mstate()}
function mstate(){const d=dirty();$('msave').disabled=$('mundo').disabled=!d;$('mdirty').textContent=d?'Masz niezapisane zmiany':''}
async function mdo(text,fn){const c=[...$('mbody').querySelectorAll('button,select,input'),$('mcon'),$('madd'),$('mdev')].filter(x=>!x.disabled);c.forEach(x=>x.disabled=true);say('mmsg',text);
  try{const r=await fn();say('mmsg',r||'')}catch(e){say('mmsg',openErr(e),'bad')}finally{c.forEach(x=>x.disabled=false);if(M?.L){$('muse').disabled=M.sel===M.active;mstate()}}}
function backup(){const o={format:'logi-web-backup',version:1,deviceName:M.m.name,takenAt:new Date().toISOString(),profileFormat:M.info.fmt,sectorSize:M.info.size,sectors:Object.fromEntries([...M.sectors].map(([a,s])=>[a.toString(16).padStart(4,'0'),hex(s)]))};
  const u=URL.createObjectURL(new Blob([JSON.stringify(o,null,2)],{type:'application/json'}));el('a',{href:u,download:'kopia-myszki-'+o.takenAt.slice(0,19).replace(/:/g,'-')+'.json'}).click();setTimeout(()=>URL.revokeObjectURL(u),5000);M.backed=true}
async function safe(){const b=M.battery=await M.m.battery();if(b&&b.pct!==null&&b.pct<10&&!b.chg)throw new Error('Bateria myszki ma tylko '+b.pct+'%. Podłącz kabel przed zapisem.')}
/* Łączy się z urządzeniem USB i pokazuje myszki, które za nim znajdzie. */
async function mconnect(dev){
  if(!dev){
    const l=await navigator.hid.requestDevice({filters:[0xff00,0xff43].map(usagePage=>({vendorId:LOGITECH,usagePage}))});if(!l.length)return'';
    dev=l.find(d=>hasOut(d,LONG));if(!dev)throw new Error('To urządzenie nie obsługuje protokołu HID++ 2.0, więc nie da się go tu ustawiać.')}
  if(!dev.opened)await dev.open();
  const l=await findMice(dev,i=>say('mmsg','Szukam myszek w odbiorniku… '+i+'/6'));
  if(!l.length)throw new Error('Nie widzę myszki. Porusz nią, żeby się obudziła, i spróbuj ponownie. Bardzo stare modele (HID++ 1.0) nie są obsługiwane.');
  found=[...found.filter(m=>m.d!==dev),...l];await mshow(l[0]);return''}
async function mshow(m){
  try{await mload(m);$('madd').hidden=false}finally{mpicker()}}
function mpicker(){
  $('mlist').hidden=!M||found.length<2;
  $('mdev').replaceChildren(...found.map((x,i)=>el('option',{value:i,textContent:x.name+' ('+x.link.toLowerCase()+')'})));if(M)$('mdev').value=found.indexOf(M.m)}
$('madd').onclick=()=>{if(dirty()&&!confirm('Odrzucić niezapisane zmiany?'))return;mdo('Łączę…',()=>mconnect())};
$('mdev').onchange=e=>{const i=+e.target.value;if(dirty()&&!confirm('Odrzucić niezapisane zmiany?')){e.target.value=found.indexOf(M.m);return}mdo('Czytam…',async()=>{await mshow(found[i]);return''})};
function mgone(dev){
  found=found.filter(m=>m.d!==dev);if(M?.m.d!==dev){mpicker();return}
  M=null;$('mbody').hidden=$('mlist').hidden=$('madd').hidden=true;$('mh').textContent='Myszka Logitech';$('mcon').textContent='Połącz myszkę';say('mmsg','Myszka została odłączona.','bad')}
$('mcon').onclick=()=>{if(M&&dirty()&&!confirm('Odrzucić niezapisane zmiany?'))return;mdo('Łączę…',async()=>M?(await mload(M.m,M.sel),''):mconnect())};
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
