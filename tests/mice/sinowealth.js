'use strict';
{
const by=h=>Uint8Array.from(h.trim().split(/\s+/).map(x=>parseInt(x,16)));
/* Prawdziwe odpowiedzi myszek ze zgłoszeń libratbag: Glorious Model D V102 (#1636) i Genesis Xenon 770 (#1718). */
const D_CFG=by('04 11 00 00 00 00 00 00 64 06 04 58 00 03 07 0a 12 14 13 14 14 00 00 00 00 00 00 00 00 ff ff 00 00 00 ff ff 00 00 00 ff 00 ff 00 ff ff ff ff 00 00 00 00 00 00 01 42 01 40 00 00 00 43 07 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 42 42 00 ff 00 00 00 ff 00 00 00 ff ff ff 00 00 ff ff ff ff ff fa 00 ff ff 00 00 ff 00 00 ff 00 00 42 ff 00 00 00 ff 00 02 42 02 00 00 00 01 00');
const btns=(...a)=>by('04 12 00 00 00 00 00 00 '+[...a,...Array(20-a.length).fill('50 01 00 00')].join(' '));
const D_BTN=btns('11 01 00 00','11 02 00 00','11 04 00 00','11 08 00 00','11 10 00 00','41 00 00 00');
const X_CFG=by('04 11 00 00 00 00 00 00 64 0e 04 66 c0 07 0b 17 23 2f 3d 00 00');
const X_BTN=btns('11 01 00 00','11 02 00 00','11 04 00 00','41 01 00 00','41 02 00 00','42 04 00 00','11 10 00 00','11 08 00 00','31 01 32 03','21 00 1f 00','21 00 21 00','21 00 1e 00','21 00 20 00','21 00 22 00');
const long=(c,n=131)=>{const r=new Uint8Array(n);r.set(c.subarray(0,n));return r};

/* Udawana myszka: raport 5 to polecenia, raport 4 (albo 6) to bloki. pad: odpowiedź dopełniona zerami. */
function sim(pid,fw,cfg,btn,{vid=0x258a,id=4,len=519,deb=5,pad=false,profile2}={}){
  const d=new SimDevice(vid,pid,'Wired Gaming Mouse',[],[[id,len],[5,5]]);
  const m={[0x11]:cfg.slice(),[0x12]:btn.slice(),...profile2&&{[0x21]:profile2[0].slice(),[0x22]:profile2[1].slice()}};let last=0,prof=1;
  Object.assign(d,{m,deb,corrupt:0,writes:[],bad:[]});
  d.featureIn=(r,b)=>{
    if(r===5){last=b[0];if(![1,2,0x1a,0x11,0x12,0x21,0x22].includes(last))d.bad.push(last);
      if(last===2&&b[1]){prof=b[1];d.writes.push(['profil',b[1]])}if(last===0x1a&&b[1]){d.deb=b[1];d.writes.push(['odbicie',b[1]])}return}
    const old=m[b[0]];if(!old||b.length!==519||b[2]!==old.length-8){d.bad.push('blok');return}
    d.writes.push(['blok',b[0]]);old.set(b.subarray(7,old.length-1),8);if(d.corrupt>0){d.corrupt--;old[13]^=1}};
  d.featureOut=r=>{
    if(r===5)return last===1?[1,...new TextEncoder().encode(fw)]:last===2?[2,prof,0,0,0]:last===0x1a&&d.deb?[0x1a,d.deb,0,0,0]:null;
    const x=m[last];return x&&r===id?[...x.subarray(1),...pad?Array(520-x.length).fill(0):[]]:null};
  return d}
const modelD=o=>sim(0x33,'V102',D_CFG,D_BTN,o);
async function open(d){const f=findDriver(d);ok(f,'brak sterownika');const x=f.D.create(d,f.model);await d.open();await x.open();const s=await x.read();return{x,s}}
const fails=async(p,re)=>{let e;try{await p}catch(x){e=x}ok(e,'przeszło');ok(re.test(e.message),e.message)};
const diff=(a,b)=>[...a].flatMap((v,i)=>v!==b[i]?[i]:[]);
const t=(n,f)=>test('sinowealth: '+n,f);

t('odczyt Glorious Model D',async()=>{const{x,s}=await open(modelD());
  eq(x.name,'Glorious Model D');eq(s.stages,[400,800,1100,1900,2100,2000,2100,2100]);eq([s.active,s.rate,s.lod],[4,1000,1]);eq(s.extra,{debounce:10,light:1});
  eq(s.buttons,['left','right','middle','back','forward','dpi-cycle']);eq(x.caps.stages.ranges,[[100,12000,100]]);eq(x.model.write,true)});
t('odczyt Genesis Xenon 770: nazwa z wersji oprogramowania, nieznane działania zostają',async()=>{const{x,s}=await open(sim(0x27,'3110',long(X_CFG),X_BTN,{deb:6}));
  eq(x.name,'Genesis Xenon 770');eq(s.stages,[800,1200,2400,3600,4800,6200]);eq([s.active,s.rate,s.extra.debounce],[5,1000,12]);eq(s.lod,undefined);
  eq(s.buttons.slice(3,10),['dpi-up','dpi-down','raw:42040000','forward','back','raw:31013203','key:00:1f'])});
t('czujnik PMW3389 liczy DPI bez przesunięcia, a wyłączone poziomy są pomijane',async()=>{const c=long(D_CFG);c[9]=15;c[11]=0x23;c[12]=0xe9;const{s}=await open(sim(0x29,'V127',c,D_BTN));eq(s.stages,[700,1000,2000]);eq(s.active,1)});
t('odczyt wysyła tylko zapytania',async()=>{const d=modelD();await open(d);eq(d.writes,[]);eq(d.bad,[]);ok(d.sent.every(([r,b])=>r===5&&b.length===5&&b.slice(1).every(v=>!v)),'zapis w odczycie')});
t('nieznana wersja oprogramowania: tylko pytanie o wersję i odmowa',async()=>{const d=sim(0x33,'V999',D_CFG,D_BTN);await fails(open(d),/V999/);eq(d.sent.map(([r,b])=>[r,...b]),[[5,1,0,0,0,0]]);
  await fails(open(sim(0x33,'3110',D_CFG,D_BTN)),/3110/)});
t('zapis bez zmian niczego nie wysyła',async()=>{const d=modelD(),{x,s}=await open(d);await x.write(s);eq(d.writes,[]);eq(hex(d.m[0x11]),hex(D_CFG))});
t('jedno DPI zmienia jeden bajt',async()=>{const d=modelD(),{x,s}=await open(d);s.stages[1]=1600;await x.write(s);eq(diff(D_CFG,d.m[0x11]),[14]);eq(d.m[0x11][14],15);eq(d.writes,[['blok',0x11]]);eq(d.bad,[])});
t('częstotliwość, aktywny poziom, wysokość odrywania i podświetlenie ruszają swoje bajty',async()=>{const d=modelD(),{x,s}=await open(d);
  s.rate=500;s.active=0;s.lod=2;s.extra.light=0;await x.write(s);eq(diff(D_CFG,d.m[0x11]),[10,11,0x35,0x81]);eq([d.m[0x11][10],d.m[0x11][11]],[3,0x18])});
t('usunięcie poziomu ze środka wyłącza tylko jego miejsce, dodanie włącza wolne',async()=>{const d=sim(0x27,'3110',long(X_CFG),X_BTN),{x,s}=await open(d);
  s.stages.splice(1,1);s.active=0;await x.write(s);eq(diff(long(X_CFG),d.m[0x11]),[11,12]);eq([d.m[0x11][11],d.m[0x11][12]],[0x15,0xc2]);
  const n=await x.read();n.stages.splice(1,0,1500);await x.write(n);eq([d.m[0x11][11],d.m[0x11][12],d.m[0x11][14]],[0x16,0xc0,14]);eq((await x.read()).stages,[800,1500,2400,3600,4800,6200])});
t('osobne DPI w pionie: niezmieniony poziom zachowuje oba bajty',async()=>{const c=long(X_CFG);c[10]|=0x80;c[11]=0x12;c[12]=0xfc;c.set([7,9,15,20],13);const d=sim(0x27,'3110',c,X_BTN),{x,s}=await open(d);
  eq(s.stages,[800,1600]);s.stages[1]=1000;await x.write(s);eq([...d.m[0x11].slice(13,17)],[7,9,9,9])});
t('przycisk i klawisz zmieniają tylko swoje bajty',async()=>{const d=modelD(),{x,s}=await open(d);s.buttons[3]='play';s.buttons[5]='key:01:06';await x.write(s);
  eq(diff(D_BTN,d.m[0x12]),[20,28,29,30]);eq([...d.m[0x12].slice(28,32)],[0x21,1,6,0]);eq(d.writes,[['blok',0x12]])});
t('czas odbicia: osobne polecenie, tylko dozwolone wartości',async()=>{const d=modelD(),{x,s}=await open(d);s.extra.debounce=4;await x.write(s);eq(d.writes,[['odbicie',2]]);
  s.extra.debounce=2;await fails(x.write(s),/od 4 do 16/);eq(d.deb,2)});
t('uszkodzony zapis jest cofany',async()=>{const d=modelD(),{x,s}=await open(d);s.stages[0]=1000;d.corrupt=1;await fails(x.write(s),/Przywróciłem/);eq(hex(d.m[0x11]),hex(D_CFG))});
t('nieudane cofnięcie jest zgłaszane',async()=>{const d=modelD(),{x,s}=await open(d);s.stages[0]=1000;d.corrupt=2;await fails(x.write(s),/Nie udało się cofnąć/)});
t('błąd przy przyciskach cofa też zapisane DPI',async()=>{const d=modelD(),{x,s}=await open(d),inn=d.featureIn;d.featureIn=(r,b)=>{if(r===4&&b[0]===0x12)return;inn(r,b)};
  s.stages[0]=1000;s.buttons[3]='off';await fails(x.write(s),/Przywróciłem/);eq(hex(d.m[0x11]),hex(D_CFG))});
t('nietypowe dane są odrzucane',async()=>{for(const[i,v]of[[9,0x77],[10,0],[11,0x57],[11,0x98],[13,200],[1,0x12]]){const c=D_CFG.slice();c[i]=v;await fails(open(sim(0x33,'V102',c,D_BTN)),/inaczej/)}
  const b=D_BTN.slice();b[8]=0x99;await fails(open(sim(0x33,'V102',D_CFG,b)),/inaczej/);await fails(open(sim(0x33,'V102',D_CFG.slice(0,123),D_BTN)),/inaczej/)});
t('układ bez lewego kliknięcia i złe wartości są odrzucane przed zapisem',async()=>{const d=modelD(),{x}=await open(d);
  for(const[f,re]of[[s=>s.buttons[0]='off',/lewym/],[s=>s.stages[0]=12100,/100/],[s=>s.stages[0]=850,/100/],[s=>s.stages=[],/poziom/],[s=>s.active=9,/poziomu/],[s=>s.rate=2000,/częstotliwość/],[s=>s.buttons[3]='raw:70010101',/nie zna/],[s=>s.buttons[3]='profile-cycle',/nie zna/],[s=>s.buttons[3]='key:10:04',/lewe/],[s=>s.extra.light=77,/podświetlenia/]]){const s=copyOf(x.state);f(s);await fails(x.write(s),re)}
  eq(d.writes,[])});
const copyOf=x=>JSON.parse(JSON.stringify(x));
t('przycisk DPI wciśnięty po odczycie nie przeszkadza, a zmiana z innego programu tak',async()=>{const d=modelD(),{x,s}=await open(d);d.m[0x11][11]=0x28;s.rate=250;await x.write(s);eq([d.m[0x11][10],d.m[0x11][11]],[2,0x28]);
  const n=await x.read();d.m[0x11][40]^=1;n.rate=1000;await fails(x.write(n),/inny program/)});
t('odpowiedź dopełniona zerami: znany model działa, przy nieznanej długości tylko podgląd',async()=>{const d=modelD({pad:true}),{x,s}=await open(d);s.rate=500;await x.write(s);eq(d.m[0x11][10],3);eq(d.bad,[]);
  const e=sim(0x27,'3106',D_CFG,D_BTN,{pad:true}),o=await open(e);eq(o.x.model.write,false);o.s.rate=500;await fails(o.x.write(o.s),/obejrzeć/);eq(e.writes,[])});
t('inna długość raportu i G-Wolves Hati: tylko podgląd',async()=>{const a=await open(modelD({len:63}));eq(a.x.model.write,false);await fails(a.x.write({...a.s,rate:500}),/długości/);
  const c=long(D_CFG,167);c[0]=6;const d=sim(0x27,'V161',c,D_BTN,{id:6}),h=await open(d);eq(h.x.name,'G-Wolves Hati HT-M');await fails(h.x.write({...h.s,rate:500}),/obejrzeć/);eq(d.writes,[])});
t('dwa profile: pusty jest odrzucany, dobry włączany; krótkie ustawienia bez czasu odbicia',async()=>{
  const c=long(D_CFG,123),e=sim(0x51,'2642',c,btns('11 01 00 00'),{profile2:[new Uint8Array(123),new Uint8Array(88)]}),a=await open(e);eq(a.x.caps.profiles,{count:2,active:0});eq(a.s.extra.debounce,undefined);ok(!e.sent.some(([,b])=>b[0]===0x1a),'pytanie o odbicie');
  await fails(a.x.useProfile(1),/pusty/);eq(e.writes,[]);
  const c2=c.slice(),b2=btns('11 01 00 00');c2[1]=0x21;c2[10]=2;b2[1]=0x22;const g=sim(0x51,'2642',c,btns('11 01 00 00'),{profile2:[c2,b2]}),o=await open(g);await o.x.useProfile(1);const s=await o.x.read();eq(s.rate,250);
  s.rate=500;await o.x.write(s);eq([g.m[0x11][10],g.m[0x21][10]],[4,3]);eq(g.writes,[['profil',2],['blok',0x21]]);eq(g.bad,[])});
t('interfejs bez raportów ustawień jest pomijany',()=>eq(findDriver(new SimDevice(0x258a,0x33,'x',[],[])),null));
t('bezprzewodowy Glorious: tylko bateria',async()=>{const mk=(pid,st)=>{const d=new SimDevice(0x258a,pid,'x',[],[[0,64]]);d.featureOut=()=>{const b=Array(64).fill(0);b[0]=st;b[5]=0x83;b[7]=57;return b};
    d.receiveFeatureReport=async()=>new DataView(Uint8Array.from(d.featureOut()).buffer);return d};
  const d=mk(0x2022,0xa1),{x}=await open(d);eq(await x.battery(),{pct:57,chg:false});eq(d.sent.length,1);eq([...d.sent[0][1].slice(0,7)],[0,0,2,2,0,0x83,0]);await fails(x.write({}),/nie da się/);
  eq(await(await open(mk(0x2011,0xa1))).x.battery(),{pct:57,chg:true});eq(await(await open(mk(0x2022,0xa4))).x.battery(),null)});
}
