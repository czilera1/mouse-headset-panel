'use strict';
const T=[];const test=(n,f)=>T.push([n,f]);
const eq=(a,b,m='')=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(m+' jest '+JSON.stringify(a)+', powinno być '+JSON.stringify(b))};
const ok=(v,m)=>{if(!v)throw new Error(m)};
const until=async(f,m,ms=9000)=>{const t=Date.now();for(;;){const v=f();if(v)return v;if(Date.now()-t>ms)throw new Error('Za długo: '+m);await wait(20)}};

/* ---- same protokoły ---- */
test('listy DPI: zakresy, pojedyncze wartości i zaokrąglanie',()=>{
  eq(ranges([100,0xe032,4000]),[[100,4000,50]]);eq(ranges([400,800,1600]),[[400,400,1],[800,800,1],[1600,1600,1]]);
  eq(ranges([100,0xe001,200,0xe002,500]),[[100,200,1],[200,500,2]]);
  eq(snap(1234,[[100,4000,50]]),1250);eq(snap(99999,[[100,4000,50]]),4000);eq(snap(1300,ranges([400,800,1600])),1600);eq(snap(NaN,[[100,4000,50]]),100)});
test('napięcie ogniwa na procenty',()=>{eq(volts(4300),100);eq(volts(3400),0);eq(volts(3811),50)});
for(const[n,s,L,b]of[['klasyczny 255 B',simClassic(255),CLASSIC,6],['klasyczny 256 B',simClassic(256),CLASSIC,6],['rozszerzony',simExtended(255),EXTENDED,5]])
  test('profil '+n+': odczyt i zapis bez zmian daje te same bajty',()=>eq(hex(encode(s,decode(s,L,b),L)),hex(s)));
test('zmiana DPI rusza tylko swoje bajty i sumę kontrolną',()=>{const s=simClassic(255),p=decode(s,CLASSIC,6);p.stages[1]=1000;const r=encode(s,p,CLASSIC);
  eq([...r].flatMap((x,i)=>x!==s[i]&&i<253?[i]:[]),[5]);ok(crcOk(r),'zła suma')});
test('nie da się zapisać profilu bez lewego kliknięcia',()=>{const s=simClassic(255),p=decode(s,CLASSIC,6);p.btn[0]='80010002';let e;try{encode(s,p,CLASSIC)}catch(x){e=x}ok(e,'przeszło')});
test('nieznane formaty pamięci są odrzucane',()=>{eq(layoutOf({mem:1,fmt:6,macro:1,size:255}),null);eq(layoutOf({mem:2,fmt:3,macro:1,size:255}),null)});
test('raport słuchawek ma długość z opisu urządzenia',async()=>{const d=simHeadset(0x03f0,0x05b7,'x',[[0x66,61]],()=>[]);await new Headset(d).ask('bat');eq(d.sent[0][1].length,61);eq(d.sent[0][1][0],137)});

/* ---- cała strona w ramce z udawanym sprzętem ---- */
const page=await_=>fetch('../index.html').then(r=>r.text());
async function app(devs,run){
  const html=(await page()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace('<script src="js/common.js">','<script src="tests/sim.js"></'+'script><script>Object.defineProperty(navigator,"hid",{value:parent.HID,configurable:true});confirm=()=>true;HTMLAnchorElement.prototype.click=function(){parent.DOWN.push(this.download)}</'+'script><script src="js/common.js">');
  window.HID=new SimHid();HID.granted=devs;window.DOWN=[];
  const f=document.createElement('iframe');f.style.cssText='width:1000px;height:700px;opacity:.01;position:absolute;pointer-events:none';f.srcdoc=html;document.body.append(f);await new Promise(r=>f.onload=r);
  const g=id=>f.contentDocument.getElementById(id),fire=(id,v,ev='change')=>{const e=typeof id==='string'?g(id):id;if(v!==undefined)e[e.type==='checkbox'?'checked':'value']=v;e.dispatchEvent(new f.contentWindow.Event(ev))};
  const idle=()=>until(()=>!g('mcon').disabled&&!g('mbody').hidden,'myszka: '+g('mmsg').textContent);
  try{return await run({g,fire,idle,shown:id=>g(id).offsetParent!==null,stat:id=>g(id).textContent,win:f.contentWindow})}finally{f.remove()}}

const g305=()=>simMemory(new SimMouse('G305',{...F.bat1001(3859),...F.dpi2201([200,0xe032,12000],800),...F.rate8060(0x8b,1)}),{fmt:2,size:255,btn:6,sectors:[simDir(255,2),simClassic(255),simClassic(255,{dpi:[1000],btn:[LEFT,RIGHT,MID,MACRO,FWD,DPI]})]});
const px2=()=>simMemory(new SimMouse('PRO X 2',{...F.bat1004(80),...F.dpi2202([100,0xe001,200,0xe002,500,0xe005,1000,0xe00a,2000,0xe014,5000,0xe032,32000],1600),...F.rate8061(0x7f,4)}),{fmt:7,size:255,btn:5,sectors:[simDir(255,1),simExtended(255)]});

test('PRO X 2 w odbiorniku: nazwa, bateria i zapis DPI',()=>{const m=px2();return app([simUsb(0xc54d,{1:m})],async({g,idle,fire,stat,shown})=>{
  await idle();eq(g('mh').textContent,'PRO X 2');ok(/80%/.test(stat('mstats')),'bateria');ok(shown('mlodr')&&shown('mrcr'),'pola formatu 7');
  const n=g('mstages').querySelector('input[type=number]');eq(n.max,'32000');fire(n,'1234');ok(!g('msave').disabled,'zapis wyłączony');g('msave').click();
  await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis');const s=m.st.mem.get(1);eq(s[4]|s[5]<<8,1230);eq(DOWN.length,1,'kopia')})});
test('G305: klasyczny układ, jedna częstotliwość, makro i 6 przycisków',()=>{const m=g305();return app([simUsb(0xc53f,{1:m})],async({g,idle,fire,stat,shown})=>{
  await idle();eq(g('mh').textContent,'G305');ok(/ok\. 60%/.test(stat('mstats')),stat('mstats'));ok(!shown('mlodr')&&!shown('mrcr'),'zbędne pola');eq(g('mbtns').children.length,6);
  eq([...g('mrw').options].map(o=>+o.value),[125,250,500,1000]);fire('mrw','500');g('msave').click();await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis: ');eq(m.st.mem.get(1)[0],2);
  fire('mprof','2');ok(/Makro/.test(g('b3').selectedOptions[0].textContent),'makro')})});
test('uszkodzony zapis jest cofany',()=>{const m=g305(),was=hex(m.st.mem.get(1));m.st.corruptNext=1;return app([simUsb(0xc53f,{1:m})],async({g,idle,fire})=>{
  await idle();fire('mrw','500');g('msave').click();await until(()=>/Przywróciłem/.test(g('mmsg').textContent),'cofnięcie');eq(hex(m.st.mem.get(1)),was)})});
test('słaba bateria blokuje zapis',()=>{const m=px2();m.feats[0x1004]=()=>[5,1,0];return app([simUsb(0xc54d,{1:m})],async({g,idle,fire})=>{
  await idle();const was=hex(m.st.mem.get(1));fire('mlod','1');g('msave').click();await until(()=>/Bateria/.test(g('mmsg').textContent),'odmowa');eq(hex(m.st.mem.get(1)),was)})});
test('przewodowa bez baterii (G502): bez pól baterii',()=>app([simUsb(0xc08b,{255:simMemory(new SimMouse('G502 HERO',{...F.dpi2201([100,0xe032,25600],800),...F.rate8060(0x8b,1)}),{fmt:2,size:256,btn:11,sectors:[simDir(256,1),simClassic(256,{btn:[LEFT,RIGHT,MID,BACK,FWD,DPI,DPI,DPI,DPI,DPI,DPI]})]})})],async({g,idle,stat,shown})=>{
  await idle();ok(!/Bateria/.test(stat('mstats')),'bateria');ok(/Kabel/.test(stat('mstats')),'kabel');ok(!shown('mpow'),'oszczędzanie');eq(g('mbtns').children.length,11)}));
test('odbiornik Unifying: pomija klawiaturę, pokazuje dwie myszki, zmienia DPI na żywo',()=>{
  const kb=new SimMouse('K800',{},{kind:0}),mx=new SimMouse('MX Master 3',{...F.bat1000(50),...F.dpi2201([200,0xe032,4000],1000)}),ta=new SimMouse('MX Ergo',{...F.bat1000(90),...F.dpi2201([320,440],440)},{kind:5});
  return app([simUsb(0xc52b,{1:kb,3:mx,5:ta})],async({g,idle,fire,stat,shown})=>{
    await idle();eq([...g('mdev').options].length,2);eq(g('mh').textContent,'MX Master 3');ok(shown('mldr')&&!shown('mlrr')&&!shown('mmem'),'tryb na żywo');
    fire('mldpi','1520');await until(()=>/Ustawiono 1500/.test(g('mmsg').textContent),'DPI');fire('mdev','1');await until(()=>g('mh').textContent==='MX Ergo','zmiana myszki');await idle();ok(/90%/.test(stat('mstats')),'bateria')})});
test('nieznany format pamięci: tylko podgląd, żadnego zapisu',()=>{const m=simMemory(new SimMouse('G Nowa',{...F.dpi2202([100,0xe032,30000],800),...F.rate8061(0xf,3)}),{fmt:9,size:255,btn:5,sectors:[simDir(255,1),simExtended(255)]});const d=simUsb(0xc54d,{1:m});return app([d],async({g,idle,shown})=>{
  await idle();ok(!shown('mmem')&&!shown('mldr'),'pola');ok(/1\.9\.1/.test(g('mlnote').textContent),'powód')})});
test('nietypowe dane w znanym formacie: żadnego zapisu',()=>{const s=simExtended(255);s.set([1,0,1,0],4);seal(s);return app([simUsb(0xc54d,{1:simMemory(new SimMouse('PRO ?',{...F.dpi2202([100,0xe032,30000],800),...F.rate8061(0xf,3)}),{fmt:7,size:255,btn:5,sectors:[simDir(255,1),s]})})],async({g,idle,shown})=>{await idle();ok(!shown('mmem'),'edycja')})});
test('pusta pamięć (G305 prosto z pudełka)',()=>app([simUsb(0xc53f,{1:simMemory(new SimMouse('G305',{...F.dpi2201([200,0xe032,12000],800)}),{fmt:2,size:255,btn:6,sleepy:true,sectors:[]})})],async({g,idle,shown})=>{await idle();ok(!shown('mmem'),'edycja');ok(/G HUB/.test(g('mlnote').textContent),'opis')}));
test('osobne DPI w pionie i wysokość odrywania przetrwają zmianę przycisku i usunięcie poziomu',()=>{
  const s=simExtended(255);s.set([0x20,3,0x90,1,3],4);s.set([0x40,6,0x20,3,1],9);seal(s);const p=decode(s,EXTENDED,5);p.btn[3]='90050000';let r=encode(s,p,EXTENDED);eq(hex(r.slice(4,29)),hex(s.slice(4,29)));
  p.stages.splice(0,1);p.src.splice(0,1);r=encode(s,p,EXTENDED);eq(hex(r.slice(4,9)),hex(s.slice(9,14)))});
test('myszka, która budzi się po sekundzie, zostaje znaleziona',()=>{const m=px2(),d=simUsb(0xc54d,{1:m}),h=d.handle;let first=true;d.handle=(id,b)=>{if(b[0]===1&&first){first=false;return}h(id,b)};return app([d],async({g,idle})=>{await idle();eq(g('mh').textContent,'PRO X 2')})});
test('klawiatura w pierwszym odbiorniku nie blokuje myszki w drugim',()=>app([simUsb(0xc52b,{1:new SimMouse('K800',{},{kind:0})}),simUsb(0xc54d,{1:px2()})],async({g,idle})=>{await idle();eq(g('mh').textContent,'PRO X 2');ok(!g('madd').hidden,'przycisk')}));
test('Cloud III S: „nigdy” to 0x7ac0, a echo cudzego zapisu jest pomijane',()=>{const c=FAMILIES.c3s,s={};eq(c.set.off(0).slice(5),[0x7a,0xc0]);c.parse(0x0c,[2,3,1,0,0x4b,0x7a,0xc0],s);eq(s.off,0);ok(!c.parse(0x0c,[2,3,0,0,6,1],s)&&s.bat===undefined,'echo')});
test('śpiąca myszka: zrozumiały komunikat',()=>{const m=px2();m.awake=false;return app([simUsb(0xc54d,{1:m})],async({g})=>until(()=>/Nie widzę myszki/.test(g('mmsg').textContent),'komunikat'))});
test('odłączenie i ponowne podłączenie',()=>{const d=simUsb(0xc54d,{1:px2()});return app([d],async({g,idle})=>{await idle();const ev=t=>{const e=new Event(t);e.device=d;HID.dispatchEvent(e)};ev('disconnect');ok(g('mbody').hidden,'panel');ev('connect');await idle();eq(g('mh').textContent,'PRO X 2')})});

/* Kopia zapasowa w formacie pliku, który program sam pobiera */
const backupOf=(m,over={})=>JSON.stringify({format:'logi-web-backup',version:1,deviceName:m.name,takenAt:'2026-01-02T03:04:05.000Z',profileFormat:2,sectorSize:255,
  sectors:Object.fromEntries([...m.st.mem].map(([a,s])=>[hex4(a),hex(s)])),...over});
const giveFile=({g,fire,win},text)=>{const d=new win.DataTransfer();d.items.add(new win.File([text],'kopia.json',{type:'application/json'}));g('mfile').files=d.files;fire('mfile')};
test('kopia z pliku: przywraca pamięć sprzed zmian',()=>{const m=g305(),was=[...m.st.mem].map(([a,s])=>hex(s)),copy=backupOf(m);return app([simUsb(0xc53f,{1:m})],async x=>{const{g,idle,fire}=x;
  await idle();fire('mrw','500');g('msave').click();await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis');ok(hex(m.st.mem.get(1))!==was[1],'zapis nic nie zmienił');await idle();
  giveFile(x,copy);await until(()=>/Kopia przywrócona/.test(g('mmsg').textContent),'przywrócenie: '+g('mmsg').textContent);eq([...m.st.mem].map(([a,s])=>hex(s)),was);await idle();eq(g('mrw').value,'1000');
  giveFile(x,copy);await until(()=>/już taka jak w kopii/.test(g('mmsg').textContent),'druga próba')})});
for(const[n,mk,msg]of[
  ['nie JSON',()=>'to nie kopia',/nie jest plik kopii/],
  ['inny program',m=>backupOf(m,{format:'inny'}),/nie jest kopia pamięci tej myszki/],
  ['inny format profilu',m=>backupOf(m,{profileFormat:7}),/nie jest kopia pamięci tej myszki/],
  ['inny rozmiar sektora',m=>backupOf(m,{sectorSize:256}),/nie jest kopia pamięci tej myszki/],
  ['inny model',m=>backupOf(m,{deviceName:'G502 HERO'}),/nie jest kopia pamięci tej myszki/],
  ['ucięty sektor',m=>backupOf(m,{sectors:{'0001':'00ff'}}),/uszkodzony/],
  ['zła suma kontrolna profilu',m=>{const s=m.st.mem.get(1).slice();s[3]^=1;return backupOf(m,{sectors:{'0001':hex(s)}})},/uszkodzony/],
])test('zła kopia ('+n+') jest odrzucana bez zapisu',()=>{const m=g305(),was=[...m.st.mem].map(([a,s])=>hex(s)),file=mk(m);return app([simUsb(0xc53f,{1:m})],async x=>{const{g,idle}=x;
  await idle();giveFile(x,file);await until(()=>g('mmsg').classList.contains('bad')||/przywrócona/.test(g('mmsg').textContent),'odpowiedź');ok(msg.test(g('mmsg').textContent),g('mmsg').textContent);eq([...m.st.mem].map(([a,s])=>hex(s)),was)})});
test('usunięcie poziomu DPI: poziom chwilowy i przycisk G-Shift zostają na swoim miejscu',()=>{
  const m=g305(),s=simClassic(255,{btn:[LEFT,RIGHT,MID,[0x90,7,0,0],[0x90,0x0b,0,0],DPI]});s[2]=2;m.st.mem.set(1,seal(s));return app([simUsb(0xc53f,{1:m})],async({g,idle})=>{
  await idle();ok(/G-Shift/.test(g('b4').selectedOptions[0].textContent),'nazwa G-Shift');g('mstages').querySelector('button').click();g('msave').click();await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis');
  const r=m.st.mem.get(1),dpi=i=>r[3+i*2]|r[4+i*2]<<8;eq([0,1,2,3,4].map(dpi),[800,1600,3200,0,0],'DPI');eq(dpi(r[2]),1600,'poziom chwilowy');eq(dpi(r[1]),800,'poziom startowy');eq(hex(r.subarray(44,52)),'90070000900b0000','przyciski');ok(crcOk(r),'suma')})});
test('usunięcie poziomu, na który wskazuje DPI chwilowe: wskaźnik zostaje w zakresie',()=>{
  const m=g305(),s=simClassic(255);s[2]=3;m.st.mem.set(1,seal(s));return app([simUsb(0xc53f,{1:m})],async({g,idle})=>{
  await idle();[...g('mstages').querySelectorAll('.stage button')].at(-1).click();g('msave').click();await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis');const r=m.st.mem.get(1);ok(r[2]<3,'indeks '+r[2])})});
test('myszką steruje inny program: ostrzeżenie i powrót do pamięci myszki',()=>{const m=g305();let mode=2;const f=m.feats[0x8100];m.feats[0x8100]=(fn,p)=>fn===2?[mode]:fn===1?(mode=p[0],[]):f(fn,p);
  return app([simUsb(0xc53f,{1:m})],async({g,idle,shown})=>{await idle();ok(shown('mhost'),'brak ostrzeżenia');eq(mode,2,'tryb zmieniony bez pytania');
  g('monb').click();await until(()=>/własnej pamięci/.test(g('mmsg').textContent),'przełączenie');await idle();eq(mode,1);ok(!shown('mhost'),'ostrzeżenie zostało')})});

/* Każda rodzina słuchawek: udawane firmware odpowiada w jej formacie */
const Z=n=>Array(n).fill(0);
function fw66(st){const G={130:'link',132:'st',133:'off',134:'mute',135:'sil',136:'vol',138:'chg',141:'gate'},S={1:'st',2:'off',3:'mute',4:'sil',5:'vol',15:'gate'};return(id,b)=>b[0]===137?[[0x66,[137,1,1,st.bat]]]:b[0]in S?(st[S[b[0]]]=b[1],[]):[[0x66,[b[0],st[G[b[0]]]]]]}
const base=()=>({link:1,st:0,off:10,mute:0,sil:0,vol:3,bat:77,chg:0,gate:0,voice:1});
const heads=[
  ['Cloud III Wireless',0x03f0,0x05b7,[[0x66,61]],fw66],['Cloud II Core',0x03f0,0x0995,[[0x66,63]],fw66],
  ['Cloud III S',0x03f0,0x06be,[[0x0c,63]],st=>(id,b)=>{const h=[2,3,1,0,b[4]];if(b[2]===0){({1:()=>st.mute=b[5],0x0d:()=>st.st=b[5],0x0b:()=>st.voice=b[5],0x4a:()=>st.off=(b[5]<<8|b[6])/60})[b[4]]();return[]}
    return[[0x0c,[...h,...({2:[2],4:[st.mute],6:[st.bat],0x48:[st.chg],0x16:[st.st],0x14:[st.voice],0x4b:[st.off*60>>8,st.off*60&255]})[b[4]]]]]}],
  ['Cloud Alpha Wireless',0x03f0,0x098d,[[0x21,63]],st=>(id,b)=>{const S={16:'st',17:'vol',18:'off',19:'voice',21:'mute'};if(S[b[1]]){st[S[b[1]]]=b[2];return[]}return[[0x21,[0xbb,b[1],{3:2,5:st.st,6:st.vol,7:st.off,9:st.voice,10:st.mute,11:st.bat,12:st.chg}[b[1]]]]]}],
  ['Cloud II (HP)',0x03f0,0x0696,[[6,19]],st=>(id,b)=>{const S={32:'mute',33:'st',34:'off',35:'vol'};if(S[b[2]]){st[S[b[2]]]=b[3];return[]}return[[6,[0xff,0xbb,b[2],{2:0,3:st.chg,5:st.mute,6:st.st,7:st.off,11:st.vol}[b[2]],0,0,b[2]===2?st.bat:0]]]}],
  ['Cloud II (Kingston)',0x0951,0x1718,[[6,61]],st=>(id,b)=>{const c=b[14];eq(b[13],0xbb);if(c===24){st.off=b[15];return[]}if(c===25){st.st=b[15];return[]}return[[0x0b,[0,0xbb,c,{1:1,2:0,3:st.chg,26:st.off}[c],0,0,c===2?st.bat:0]]]}],
];
for(const[n,v,p,rep,mk]of heads)test('słuchawki '+n+': bateria, odsłuch i wyłączanie',()=>{const st=base(),d=simHeadset(v,p,n,rep,mk(st));return app([d],async({g,fire,stat})=>{
  await until(()=>/77%/.test(stat('hstats')),'bateria '+stat('hstats'));await until(()=>!g('hst').disabled&&!g('hoff').disabled,'pola');eq(g('hoff').value,'10');
  fire('hst',true);await until(()=>st.st===1,'odsłuch');fire('hoff','20');await until(()=>st.off===20,'wyłączanie');ok(d.sent.every(x=>x[1].length===rep[0][1]),'długość raportu')})});
test('Cloud II Core: głośność schodzi poniżej zera',()=>{const st={...base(),vol:0};return app([simHeadset(0x03f0,0x0995,'x',[[0x66,63]],fw66(st))],async({g})=>{await until(()=>!g('hvm').disabled,'przycisk');g('hvm').click();await until(()=>g('hv').textContent==='-1','głośność')})});
test('Cloud Flight: procent z napięcia, bez ustawień',()=>app([simHeadset(0x0951,0x16c4,'x',[[0x21,19]],()=>[[0x21,[0xff,5,3784>>8,3784&255]]])],async({stat,shown})=>{await until(()=>/50%/.test(stat('hstats')),'bateria');ok(!shown('hset'),'ustawienia')}));
test('Cloud III przewodowe: raport typu feature',()=>{const d=simHeadset(0x03f0,0x089d,'x',[],()=>[],[[0x20,61]]);return app([d],async({g,fire})=>{await until(()=>!g('hbody').hidden,'panel');fire('hst',true);await until(()=>d.sent.length,'wysłanie');eq([d.sent[0][0],...d.sent[0][1].slice(0,2)],[0x20,0x86,1])})});
test('wyłączone słuchawki blokują pola',()=>{const st={...base(),link:0};return app([simHeadset(0x03f0,0x05b7,'x',[[0x66,61]],fw66(st))],async({g})=>{await until(()=>/wyłączone/.test(g('hmsg').textContent),'komunikat');ok(g('hmute').disabled,'pole')})});
test('nieznane urządzenie HP: podaje numer do zgłoszenia',()=>app([],async({g})=>{HID.devices=[new SimDevice(0x03f0,0x9999,'Drukarka',[[1,8]])];g('hcon').click();await until(()=>/03f0:9999/.test(g('hmsg').textContent),'komunikat')}));

/* Bez parametru strona dzieli testy na 4 części i puszcza je równocześnie w ramkach; ?part=1/4 uruchamia jedną. */
const show=(rows)=>{for(const[n,m]of rows)$('out').append(el('li',{textContent:(m?'BŁĄD ':'OK ')+n+(m?': '+m:''),className:m?'bad':''}))};
(async()=>{
  const part=new URLSearchParams(location.search).get('part')?.split('/').map(Number);
  if(part){const rows=[];for(const[i,[n,f]]of T.entries()){if(i%part[1]!==part[0]-1)continue;let m='';try{await f()}catch(x){m=x.message||String(x)}rows.push([n,m])}
    show(rows);parent.postMessage({rows},location.origin);return}
  const all=[],N=4;await new Promise(done=>{let left=N;
    addEventListener('message',e=>{if(e.origin!==location.origin||!e.data.rows)return;show(e.data.rows);all.push(...e.data.rows);if(!--left)done()});
    for(let i=1;i<=N;i++)document.body.append(el('iframe',{src:'?part='+i+'/'+N,style:'width:1100px;height:800px;position:absolute;opacity:.01;pointer-events:none'}))});
  const bad=all.filter(r=>r[1]).length;$('sum').textContent=(T.length-bad)+' z '+T.length+' testów przeszło'+(all.length===T.length?'':' (część się nie wykonała)');
  document.title=(bad||all.length!==T.length?'BŁĘDY ':'OK ')+$('sum').textContent;window.DONE=true})();
