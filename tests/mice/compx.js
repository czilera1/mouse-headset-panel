'use strict';
{
const t=(n,f)=>test('compx: '+n,f);
const open=async d=>{const f=findDriver(d);ok(f,'brak sterownika');const x=f.D.create(d,f.model);x.gap=x.pause=1;await d.open();await x.open();return{x,s:await x.read()}};
const seal=b=>[...b,(0x55-b.reduce((a,x)=>a+x,0))&255];
const words=h=>h.split(' ').map(x=>parseInt(x,16));

/* ---- CompX: pamięć czterech profili, ramki po 16 bajtów z raportem 8 ---- */
const DPI={step:['07 07 00','0f 0f 00','1f 1f 00','3f 3f 00'],crazy:['27 27 00','4f 4f 00','9f 9f 00','3f 3f 44']};
function simX(vid,pid,{dpi=DPI.step,who,inId=8,n=6,online=1}={}){
  const mk=()=>{const m=new Uint8Array(0x2000),put=(a,b)=>m.set(b,a);
    [[0,1],[2,dpi.length],[4,1],[10,1],[0xa9,4],[0xab,1],[0xad,6],[0xaf,0],[0xb1,0],[0xb5,1],[0xb7,6],[0xb9,1]].forEach(([a,v])=>put(a,seal([v])));
    dpi.forEach((h,i)=>put(12+i*4,seal(words(h))));['01 01 00','01 02 00','01 04 00','01 08 00','01 10 00','02 01 00'].slice(0,n).forEach((h,i)=>put(0x60+i*4,seal(words(h))));return m};
  const d=new SimDevice(vid,pid,'2.4G Mouse',[[8,16],...inId===8?[]:[[inId,16]]],[],{usagePage:0xff02,usage:2});
  Object.assign(d,{p:[mk(),mk(),mk(),mk()],prof:0,writes:[],turns:[],bad:[],corrupt:0,drop:0});
  d.handle=(id,b)=>{const cmd=b[0],a=b[2]<<8|b[3],k=b[4],r=[...b];
    if(id!==8||b.length!==16||((8+b.reduce((x,y)=>x+y,0))&255)!==0x55||k>10||![3,4,7,8,14,15,16].includes(cmd)){d.bad.push(hex(b));return}
    if(d.drop>0){d.drop--;return}
    d.emit(inId,[10,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0]); // samodzielny komunikat myszki
    if(cmd===3)r[5]=online;if(cmd===4)r.splice(5,4,83,1,15,60);if(cmd===14)r[5]=d.prof;if(cmd===16){if(!who)r[1]=255;else r.splice(5,2,...who)}
    if(cmd===15){d.prof=b[5];d.turns.push(b[5])}
    if(cmd===8)r.splice(5,k,...d.p[d.prof].slice(a,a+k));
    if(cmd===7){d.writes.push([a,k]);d.p[d.prof].set(b.slice(5,5+k),a);if(d.corrupt>0){d.corrupt--;d.p[d.prof][a]^=1}}
    d.emit(inId,r)};
  return d}
const f508=o=>simX(0x3554,0xf508,o),was=d=>d.p[0].slice(),diff=(a,b)=>[...a].flatMap((v,i)=>v!==b[i]?[i]:[]);

t('Pulsar: odczyt ustawień, baterii i przycisków',async()=>{const{x,s}=await open(f508());
  eq([s.stages,s.active,s.rate,s.lod],[[400,800,1600,3200],1,1000,1]);eq(s.buttons,['left','right','middle','back','forward','dpi-cycle']);
  eq(s.extra,{debounce:4,motion:true,snap:false,ripple:false,turbo:true,sleep:60});eq(x.caps.profiles,{count:4,active:0});eq(await x.battery(),{pct:83,chg:true});checkCaps(x.caps);checkState(s,x.caps)});
t('odczyt i bateria wysyłają tylko zapytania',async()=>{const d=f508(),{x}=await open(d);await x.battery();eq(d.bad,[]);eq(d.writes,[]);eq(d.turns,[]);ok(d.sent.every(([r,b])=>[3,4,8,14].includes(b[0])),'inne polecenie')});
t('zapis bez zmian niczego nie zapisuje',async()=>{const d=f508(),{x,s}=await open(d);await x.write(s);eq(d.writes,[]);eq(d.turns,[])});
t('jedno DPI rusza tylko swój rekord',async()=>{const d=f508(),a=was(d),{x,s}=await open(d);s.stages[2]=16000;await x.write(s);eq([...d.p[0].slice(0x14,0x18)],seal([0x3f,0x3f,0x44]));ok(diff(a,d.p[0]).every(i=>i>=0x14&&i<0x18),'inne bajty');eq(d.bad,[]);eq((await x.read()).stages,[400,800,16000,3200])});
t('kodowanie CrazyLight zgadza się z zapisanymi przykładami',async()=>{const d=simX(0x3710,0x5406,{dpi:[...DPI.crazy,'7f 7f 88','37 37 22']}),{x,s}=await open(d);eq(s.stages,[400,800,1600,3200,6400,12800]);
  for(const[v,h]of[[25600,'373766'],[32000,'777733'],[10240,'ffffcc'],[10,'000000']]){const n=await x.read();n.stages[0]=v;await x.write(n);eq(hex(d.p[0].slice(12,15)),h);eq((await x.read()).stages[0],v)}});
t('uśpienie CrazyLight trafia w oba miejsca',async()=>{const d=simX(0x3710,0x5406,{dpi:DPI.crazy}),{x,s}=await open(d);s.extra.sleep=300;await x.write(s);eq([d.p[0][0xad],d.p[0][0xb7]],[30,30]);eq(d.writes.map(w=>w[0]),[0xb7,0xad])});
t('Feinmann Noctua trzyma DPI w osobnej tablicy',async()=>{const d=simX(0x3710,0x5504);[400,800,1600,42000].forEach((v,i)=>{v--;d.p[0].set(seal([v&255,v>>8,v&255,v>>8,0]),0x1b00+i*6)});const a=was(d),{x,s}=await open(d);eq(s.stages,[400,800,1600,42000]);
  s.stages[0]=1000;s.lod=6;await x.write(s);eq((await x.read()).stages[0],1000);ok(diff(a,d.p[0]).every(i=>i===10||i===11||i>=0x1b00&&i<0x1b06),'inne bajty')});
t('odbiornik Areson odpowiada raportem 9 i ma pięć przycisków',async()=>{const d=simX(0x25a7,0xfa7c,{inId:9}),{x,s}=await open(d);eq(s.buttons.length,5);eq('turbo'in s.extra||'sleep'in s.extra,false);s.rate=4000;await x.write(s);eq(d.p[0][0],0x20)});
t('usunięcie poziomu przesuwa rekordy razem z osobnym DPI w pionie',async()=>{const d=f508({dpi:['07 07 00','0f 0f 00','1f 2f 00','3f 3f 00']}),{x,s}=await open(d);s.stages.splice(0,1);s.active=0;await x.write(s);
  eq([d.p[0][2],d.p[0][4]],[3,0]);eq([...d.p[0].slice(0x10,0x14)],seal([0x1f,0x2f,0]));eq((await x.read()).stages,[800,1600,3200])});
t('dodanie poziomu zapisuje rekord przed liczbą poziomów',async()=>{const d=simX(0x3710,0x5406,{dpi:DPI.crazy}),{x,s}=await open(d);s.stages.push(5000);s.active=4;await x.write(s);eq(d.writes.map(w=>w[0]),[0x1c,2,4]);eq((await x.read()).stages,[400,800,1600,3200,5000])});
t('klawisz i multimedia: najpierw rekord skrótu, potem przycisk',async()=>{const d=f508(),{x,s}=await open(d);s.buttons[3]='key:01:06';s.buttons[4]='vol-up';s.buttons[5]='off';await x.write(s);
  eq(hex(d.p[0].slice(0x160,0x16e)),'0480010081060041060040010'+'0'+hex([seal(words('04 80 01 00 81 06 00 41 06 00 40 01 00')).at(-1)]));eq(hex(d.p[0].slice(0x180,0x188)),'0282e90042e900bd'.replace(/bd$/,hex([seal(words('02 82 e9 00 42 e9 00')).at(-1)])));
  eq(hex(d.p[0].slice(0x6c,0x70)),'05000050');eq(d.writes[0][0],0x160);eq((await x.read()).buttons.slice(3),['key:01:06','vol-up','off'])});
t('nieznany przycisk zostaje, a nieznanego działania nie da się przypisać',async()=>{const d=f508();d.p[0].set(seal([6,1,0]),0x74);const a=was(d),{x,s}=await open(d);ok(/^raw:06/.test(s.buttons[5]),s.buttons[5]);s.rate=500;await x.write(s);eq(diff(a,d.p[0]),[0,1]);s.buttons[4]='raw:06010000';await rejects(()=>x.write(s),/nie da się przypisać/)});
t('układ bez lewego kliknięcia jest odrzucany',async()=>{const d=f508(),{x,s}=await open(d);s.buttons[0]='right';await rejects(()=>x.write(s),/lewym/);eq(d.writes,[])});
t('uszkodzony zapis jest cofany razem z wcześniejszymi',async()=>{const d=f508(),a=was(d),{x,s}=await open(d);const h=d.handle;let k=0;d.handle=(i,b)=>{if(b[0]===7&&++k===2)d.corrupt=1;h(i,b)};s.stages[0]=1000;s.rate=500;await rejects(()=>x.write(s),/Przywróciłem/);eq(hex(d.p[0]),hex(a))});
t('nieudane cofnięcie jest zgłaszane',async()=>{const d=f508(),{x,s}=await open(d);d.corrupt=9;s.rate=500;await rejects(()=>x.write(s),/Nie udało się cofnąć/)});
t('zgubiona odpowiedź jest ponawiana',async()=>{const d=f508();d.drop=1;eq((await open(d)).s.rate,1000)});
t('nietypowe dane i śpiąca myszka: odmowa',async()=>{for(const[i,v]of[[0,7],[1,0],[2,9],[4,4],[14,1]]){const d=f508();d.p[0][i]=v;await rejects(()=>open(d),/inaczej/,'bajt '+i)}await rejects(()=>open(f508({online:0})),/śpi/)});
t('zmiana z innego programu blokuje zapis, a przycisk DPI nie',async()=>{const d=f508(),{x,s}=await open(d);d.p[0].set(seal([2]),4);s.rate=500;await x.write(s);eq(d.p[0][4],2);const n=await x.read();d.p[0].set(seal([9]),0xa9);n.rate=250;await rejects(()=>x.write(n),/inny program/)});
t('wartości spoza zakresu nie wychodzą',async()=>{const d=f508(),{x,s}=await open(d);for(const f of[n=>n.stages[0]=26050,n=>n.stages[0]=425,n=>n.stages.push(800),n=>n.rate=8000,n=>n.extra.debounce=31,n=>n.active=4,n=>n.lod=3]){const n=structuredClone(s);f(n);await rejects(()=>x.write(n))}eq(d.writes,[])});
t('fabryczny układ przycisków i nieznane kodowanie DPI są ukryte, reszta działa',async()=>{const d=simX(0x3554,0xf50d,{dpi:['0f 0f 00','3f 3f 44']});for(let i=0;i<6;i++)d.p[0].set(seal([0,0,0]),0x60+i*4);const{x,s}=await open(d);eq([x.caps.stages,x.caps.buttons,s.buttons],[undefined,undefined,undefined]);s.rate=250;await x.write(s);eq(d.p[0][0],4)});
t('profil: zmiana, a pusty profil wraca do poprzedniego',async()=>{const d=f508(),{x}=await open(d);await x.useProfile(2);eq([d.prof,x.caps.profiles.active],[2,2]);d.p[1].fill(0);await rejects(()=>x.useProfile(1),/pusty/);eq(d.prof,2);eq(d.writes,[]);await rejects(()=>x.useProfile(4))});
t('VXE MAD R+: rozpoznanie po numerze z myszki i utrwalenie zmianą profilu',async()=>{const d=simX(0x373b,0x1040,{who:[2,54],n:5}),{x,s}=await open(d);eq(x.name,'VXE MAD R+');eq(s.buttons.length,5);eq(s.extra.mode,1);s.stages[0]=1200;s.rate=8000;await x.write(s);eq(d.turns,[1,0]);eq((await x.read()).stages[0],1200)});
t('ATK A9: czujnik Ultra ma własne kodowanie DPI',async()=>{const d=simX(0x373b,0x11fe,{who:[1,37],dpi:DPI.crazy}),{x,s}=await open(d);eq(s.stages,[400,800,1600,3200]);eq(x.caps.lod,undefined);for(const v of[10000,10050,30000,42000]){const n=await x.read();n.stages[3]=v;await x.write(n);eq((await x.read()).stages[3],v)}});
t('czujnik o niepewnym kodowaniu: bez DPI, nieznana myszka: tylko podgląd',async()=>{const{x}=await open(simX(0x373b,0x1085,{who:[2,32]}));eq(x.caps.stages,undefined);const d=simX(0x373b,0x1040,{who:[9,9]}),r=await open(d);r.s.rate=500;await rejects(()=>r.x.write(r.s),/9,9/);eq(d.writes,[])});

/* ---- Keychron ---- */
function simK(pid){
  const fast=pid!==0xd035,d=fast?new SimDevice(0x3434,pid,'Keychron',[[0xb3,63],[0xb4,63],[0xb5,20],[0xb6,20]],[],{usagePage:0xffc1,usage:1}):new SimDevice(0x3434,pid,'Keychron M1',[],[[0x51,20],[0x52,64]]);
  const b=new Uint8Array(fast?63:20);b.set([fast?6:7,0,fast?0x21:0x60,fast?0x21:0x60,0x40,0x90,1,0x20,3,0x40,6,0x80,12,0x88,19,0x35,5,8]);
  if(fast){b[18]=30;b[19]=0x80|85;b.set([1,2,4,8,10],30);b[50]=5;b[52]=1}
  Object.assign(d,{b,writes:[],bad:[],lose:0});let last=0;
  const run=q=>{const c=q[0];if(![0x40,0x41,0x42,0x43,...fast?[0x0a,0x0e]:[]].includes(c)){d.bad.push(c);return}d.writes.push([...q.slice(0,c===0x40?15:c===0x42?11:4)]);if(d.lose>0){d.lose--;return}
    if(c===0x40){for(let i=0;i<3;i++)b[2+i]=b[2+i]&(fast?0xf0:0x30)|q[1+i];b.set(q.slice(4,14),5)}
    if(c===0x41)for(let i=0;i<2;i++)b[2+i]=b[2+i]&15|q[1]<<4;
    if(c===0x42){b[15]=q[1]|(q[2]===1)<<2|(q[3]===1)<<3|(q[4]===1)<<4|(q[6]-1)<<6;if(fast)b[52]=q[8]-1}
    if(c===0x43)b[17]=q[1];if(c===0x0a)b[18]=q[2];if(c===0x0e)b[1]=q[1]};
  if(fast)d.handle=(id,q)=>{if(id===0xb3){if(q[0]===6)d.emit(0xb4,b);else d.bad.push(q[0])}else{run(q);d.emit(0xb6,[0xe4,0,q[0],...Array(17).fill(0)])}};
  else{d.featureIn=(id,q)=>{last=q[0];if([6,7].includes(last)&&q.slice(1).every(v=>!v))return;run(q)};d.featureOut=()=>last===6?[6,1,0,0x34,0x34,0x35,0xd0,0,1,0,100,2,0,0,0,0,0,0,0,0]:[...b]}
  return d}
for(const[n,pid]of[['M1',0xd035],['8K',0xd028]]){
  t('Keychron '+n+': odczyt, bateria i zapis bez zmian',async()=>{const d=simK(pid),{x,s}=await open(d);eq([s.stages,s.active,s.rate],[[400,800,1600,3200,5000],n==='8K'?1:0,1000]);eq([s.extra.ripple,s.extra.snap,s.extra.motion,s.extra.debounce],[true,false,true,8]);
    eq(await x.battery(),n==='8K'?{pct:85,chg:true}:{pct:100,chg:false});await x.write(s);eq([d.writes,d.bad],[[],[]]);checkCaps(x.caps);checkState(s,x.caps)});
  t('Keychron '+n+': każde pole idzie swoim poleceniem',async()=>{const d=simK(pid),{x,s}=await open(d);s.stages[0]=450;s.active=2;await x.write(s);eq(d.writes,[[0x40,2,2,2,0xc2,1,0x20,3,0x40,6,0x80,12,0x88,19,5]]);
    d.writes=[];const m=await x.read();m.extra.snap=true;await x.write(m);eq(d.writes,[[0x42,1,1,1,1,0,1,0,...n==='8K'?[2]:[0],0,0]]);d.writes=[];const r=await x.read();r.rate=500;r.extra.debounce=10;await x.write(r);eq(d.writes.map(w=>w[0]),[0x41,0x43]);eq((await x.read()).rate,500)});
  t('Keychron '+n+': zgubiony zapis jest cofany i zgłaszany',async()=>{const d=simK(pid),{x,s}=await open(d);s.rate=500;s.stages[0]=1000;const h=d.b.slice();d.lose=1;await rejects(()=>x.write(s),/Przywróciłem/);eq([...d.b.slice(5,15)],[...h.slice(5,15)]);s.stages[0]=99;await rejects(()=>x.write(s),/DPI/)})}
t('Keychron: nietypowe dane i zmiana profilu',async()=>{const d=simK(0xd028);d.b[16]=9;await rejects(()=>open(d),/inaczej/);d.b[16]=5;const{x}=await open(d);await x.useProfile(3);eq([d.b[1],x.caps.profiles.active],[3,3])});

/* ---- Attack Shark X11: prawdziwe bloki z testów mousectl ---- */
const XB={4:'04380101000e20201225384b75810000000000000001000002ff000000ff000000ffffff0000ffffff00ffff4000ffffff020f3700000000',5:'050f010003a5ff0000010401ac0000',6:'06090102fd00000000'};
function simA(pid=0xfa60){
  const d=new SimDevice(0x1d57,pid,'2.4G Wireless Device',[],[[4,55],[5,14],[6,8],[0xa0,7]],{usagePage:0x0b,usage:0});let open=0;
  Object.assign(d,{b:Object.fromEntries(Object.entries(XB).map(([k,h])=>[k,Uint8Array.from(h.match(/../g),x=>parseInt(x,16))])),writes:[],lose:0,busy:0});
  d.featureIn=(r,b)=>{if(r===0xa0){open=b[0];return}d.writes.push(r);if(d.lose>0){d.lose--;return}d.b[r].set(b,1)};
  d.featureOut=r=>r===0xa0?[d.busy-->0?0:1,0,0,0,0,0,0]:r===open?[...d.b[r].slice(1)]:null;return d}
t('Attack Shark X11: odczyt prawdziwych danych i zapis bez zmian',async()=>{const d=simA();d.busy=1;const{x,s}=await open(d);eq([s.stages,s.active,s.rate,s.extra],[[1600,2400,3200],0,500,{snap:true,ripple:false,debounce:8}]);await x.write(s);eq(d.writes,[]);checkCaps(x.caps);checkState(s,x.caps)});
t('Attack Shark X11: zmiany ruszają swoje bajty i sumę',async()=>{const d=simA(),a=d.b[4].slice(),{x,s}=await open(d);s.stages[1]=22000;await x.write(s);eq(diff(a,d.b[4]),[6,7,10,18,51]);eq(d.b[4][50]<<8|d.b[4][51],d.b[4].slice(3,50).reduce((p,q)=>p+q,0));eq([d.b[4][10],d.b[4][18]],[0x81,1]);const n=await x.read();eq(n.stages,[1600,22000,3200]);n.rate=1000;n.extra.debounce=12;d.writes=[];await x.write(n);eq(d.writes,[5,6]);eq([d.b[6][3],d.b[6][4],d.b[5][10]],[1,254,6])});
t('Attack Shark X11: kodowanie DPI w obie strony i liczba poziomów',async()=>{const d=simA(),{x}=await open(d);for(const v of[50,350,5000,5050,10000,10100,20000,20200]){const n=await x.read();n.stages[0]=v;await x.write(n);eq((await x.read()).stages[0],v)}const n=await x.read();n.stages.push(800);n.active=3;await x.write(n);const s=await x.read();eq(s.stages,[20200,2400,3200,800]);eq(s.active,3)});
t('Attack Shark X11: zgubiony zapis jest ponawiany, uszkodzony cofany, zła suma odrzucana',async()=>{const d=simA(),{x,s}=await open(d);d.lose=1;s.rate=1000;await x.write(s);eq(d.writes,[6,6]);const n=await x.read();d.lose=4;n.rate=250;await rejects(()=>x.write(n),/Przywróciłem/);eq(d.b[6][3],1);d.b[4][9]^=1;await rejects(()=>open(d),/inaczej/)});
}
