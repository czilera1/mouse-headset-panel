'use strict';
{
const T0='corsair-hyperx: ',D=key=>MICE.find(x=>x.models[key]);
const mk=(key,sim)=>{const m=D(key).models[key];ok(D(key).usable(sim,m),key+' nieprzyjęte');return D(key).create(sim,m)};
const ids=key=>key.split(':').map(x=>parseInt(x,16)),clone=o=>structuredClone(o);
const readOk=async r=>{const s=await r.read();checkCaps(r.caps,r.name);checkState(s,r.caps,r.name);return s};

/* ---- Corsair, starszy protokół ---- */
/* mode 'in': odpowiedź raportem wejściowym, 'feature': starszy firmware, tylko raport feature */
function nxpSim(key='1b1c:1b2e',{mode='in'}={}){
  const io=[[0,64]],d=new SimDevice(...ids(key),'x',[],[],{usagePage:0xffc2,usage:3,more:[{usagePage:0xffc2,usage:4,out:io,input:mode==='in'?io:[],feature:mode==='in'?[]:io}]});
  const slot=()=>({1:[1],2:[2],3:[3],4:[0],5:[0x0f],d:[400,800,1600,3000,6000,9000].map((v,i)=>[0,v&255,v>>8,v&255,v>>8,i,2,3])});
  d.mem=[slot(),slot()];d.writes=[];let last=new Uint8Array(64);
  const cmd=b=>{const s=d.mem[b[3]];
    if(b[0]===0x0e&&b[1]===0x13){const r=new Uint8Array(64).fill(0x55);r.set(b.slice(0,4));r.set(b[2]>=0xd0?s.d[b[2]&15]:s[b[2]],4);last=r;return r}
    if(b[0]===7&&b[1]===0x13){d.writes.push([...b.slice(0,12)]);if(d.stuck?.(b))return;if(b[2]>=0xd0)s.d[b[2]&15]=[...b.slice(4,12)];else s[b[2]]=[b[4]]}else d.bad=[...b]};
  d.handle=(id,b)=>{const r=cmd(b);if(r&&mode==='in')d.emit(0,r)};d.featureIn=(id,b)=>cmd(b);d.featureOut=()=>last;return d}
const queriesOnly=(d,f)=>ok(d.sent.every(([id,b])=>f(b,id)),'odczyt wysłał coś poza pytaniem');

for(const mode of['in','feature'])test(T0+'Corsair czyta pamięć samymi pytaniami ('+mode+')',async()=>{const d=nxpSim(undefined,{mode}),r=mk('1b1c:1b2e',d),s=await readOk(r);
  eq(s,{stages:[800,1600,3000],active:1,lod:3,extra:{snap:false,sniper:400}});queriesOnly(d,b=>b[0]===0x0e&&b[1]===0x13&&b[3]===1);eq(d.writes,[])});
test(T0+'Corsair bez zmian niczego nie zapisuje',async()=>{const d=nxpSim(),r=mk('1b1c:1b2e',d);await r.write(await r.read());eq(d.writes,[])});
test(T0+'Corsair zmienia tylko jeden poziom, w pamięci i bieżąco',async()=>{const d=nxpSim(),r=mk('1b1c:1b2e',d),s=await r.read(),n=clone(s);n.stages[1]=2000;await r.write(n);
  eq(d.writes,[[7,0x13,0xd2,1,0,0xd0,7,0xd0,7,2,2,3],[7,0x13,0xd2,0,0,0xd0,7,0xd0,7,2,2,3]]);eq(await r.read(),n);eq(d.bad,undefined)});
test(T0+'Corsair dodaje i usuwa poziomy, zostawia snajpera',async()=>{const d=nxpSim(),r=mk('1b1c:1b2e',d);let n=await r.read();n.stages=[500,1000,1500,2000,2500];n.active=4;await r.write(n);eq(await r.read(),n);eq([d.mem[1][5],d.mem[1][2]],[[63],[5]]);
  n=await r.read();n.stages=[700];n.active=0;n.lod=5;n.extra.snap=true;n.extra.sniper=300;await r.write(n);eq(await r.read(),n);eq(d.mem[1][5],[3]);eq(d.mem[1].d[0],[0,44,1,44,1,0,2,3])});
test(T0+'Corsair przywraca stan, gdy myszka zapisze co innego',async()=>{const d=nxpSim(),r=mk('1b1c:1b2e',d),was=clone(d.mem),n=await r.read();n.stages[0]=900;n.lod=1;d.stuck=b=>b[2]===3;
  await rejects(()=>r.write(n),/nie przyjęła.*Poprzednie ustawienia zostały/);eq(d.mem,was)});
test(T0+'Corsair odrzuca dziwne dane i złe DPI',async()=>{let d=nxpSim();d.mem[1].d[1]=[0,255,255,255,255,0,0,0];await rejects(()=>mk('1b1c:1b2e',d).read(),/nie rozumiem/);
  d=nxpSim();const r=mk('1b1c:1b2e',d),s=await r.read();for(const v of[[13000],[825],[],[1,2,3,4,5,6]])await rejects(()=>r.write({...clone(s),stages:v,active:0}));eq(d.writes,[])});
test(T0+'Corsair z pamięcią w plikach: tylko podgląd ustawień bieżących',async()=>{const d=nxpSim('1b1c:1b34'),r=mk('1b1c:1b34',d),s=await readOk(r);queriesOnly(d,b=>b[0]===0x0e&&b[3]===0);s.stages[0]=900;await rejects(()=>r.write(s),/nie da się/);eq(d.writes,[])});

/* ---- Bragi ---- */
function bragiSim(key,{to=8,pid=ids(key)[1],prop={}}={}){const d=new SimDevice(...ids(key),'x',[[0,64]],[],{usagePage:0xff42,usage:1});
  d.prop={1:4,0x12:pid,0x21:1600,0x96:5,0x0f:734,0x10:1,...prop};d.handle=(id,b)=>{if(b[0]!==to)return;if(b[1]!==2){d.bad=[...b];return}const v=d.prop[b[2]];d.emit(0,v==null?[0,2,5]:[0,2,0,v&255,v>>8&255,v>>16,0])};return d}
test(T0+'Bragi: podgląd DPI, Hz i baterii bez zmiany trybu',async()=>{const d=bragiSim('1b1c:1bb5'),r=mk('1b1c:1bb5',d),s=await readOk(r);eq(s,{stages:[1600],active:0,rate:1000,extra:{}});eq(await r.battery(),{pct:73,chg:true});
  queriesOnly(d,b=>b[0]===8&&b[1]===2);s.stages=[800];await rejects(()=>r.write(s),/nie da się/);eq(d.bad,undefined)});
test(T0+'Bragi: odbiornik rozpoznaje myszkę, a klawiatury nie dotyka',async()=>{const d=bragiSim('1b1c:1bdc',{to:9,pid:0x1bf1}),r=mk('1b1c:1bdc',d);await readOk(r);eq(r.name,'M75 Wireless');
  await rejects(()=>mk('1b1c:1bdc',bragiSim('1b1c:1bdc',{to:9,pid:0x1b99})).read(),/znana myszka/);await rejects(()=>mk('1b1c:1bf0',bragiSim('1b1c:1bf0',{prop:{0x21:65000}})).read(),/nie rozumiem/)});
test(T0+'Bragi: brak danych o Hz i baterii nie psuje odczytu',async()=>{const r=mk('1b1c:1b93',bragiSim('1b1c:1b93',{prop:{1:null,0x96:null,0x0f:null}}));eq((await readOk(r)).rate,null);eq(await r.battery(),null)});

/* ---- HyperX, nowszy protokół ---- */
const UOUT=[0x20,0x32,0x36,0x50,0x52],UIN=[0x21,0x33,0x37,0x51,0x53,0xff];
function uniSim(key='03f0:0f98'){const f=l=>l.map(i=>[i,63]),d=new SimDevice(...ids(key),'x',[],[],{usagePage:0xff00,usage:1,more:[{usagePage:0xff00,usage:2,out:f(UOUT),input:f(UIN)}]});
  const p=()=>({t:[8,7,1,...[800,1600,3200,6400,12800].flatMap((v,i)=>[(v/50-1)&255,(v/50-1)>>8,i,7,9])],s:[1,2,1,0,1],b:[[2,8,4,0]]});
  d.mem=[p(),p()];d.on=1;d.locked=false;d.writes=[];let head;
  d.handle=(id,b)=>{const m=d.mem[b[1]],say=(...x)=>d.emit(id+1,[...x,...Array(63-x.length).fill(0)]),ack=()=>{const x=Array(63).fill(0);x[0]=1;x[13]=id;x[14]=b[0];d.emit(0xff,x)};
    if(id===0x52&&b[0]===1)return say(1,d.on);if(!d.on)return ack();
    if(id===0x50&&b[0]===2)return say(2,64,0);if(id===0x32&&b[0]===2)return say(2,...m.t);if(id===0x36&&b[0]===2)return say(2,...m.s);
    if(id===0x20&&b[0]===3)return say(3,m.b.length?1:0,m.b.length);if(id===0x20&&b[0]===4)return say(4,0,0,...m.b.flat());
    d.writes.push([id,...b.slice(0,8)]);ack();
    if(id===0x20&&b[0]===5){m.b=[];if(b[1]===0)d.locked=false;return}
    if(id===0x20&&b[0]===1){head=[b[1],b[5]];return}
    if(id===0x20&&b[0]===2){d.mem[head[0]].b=Array.from({length:head[1]},(_,i)=>[...b.slice(3+i*4,7+i*4)]);d.emit(0x21,[2,...Array(62).fill(0)]);return}
    if(d.locked||d.stuck?.(id,b))return;if(id===0x32&&b[0]===1)m.t=[...b.slice(3,31)];else if(id===0x36&&b[0]===1)m.s=[...b.slice(3,8)];else d.bad=[id,...b]};return d}
const HOME=['left','right','middle','key:00:04','forward','dpi-cycle'];
test(T0+'Haste 2 czyta profil z pamięci samymi pytaniami',async()=>{const d=uniSim(),r=mk('03f0:0f98',d);eq(await readOk(r),{stages:[800,1600,3200],active:1,rate:1000,lod:0,extra:{},buttons:HOME});eq(await r.battery(),{pct:64,chg:false});eq(d.writes,[]);
  queriesOnly(d,(b,id)=>id===0x52||id===0x50||b[0]===2&&id!==0x20||id===0x20&&(b[0]===3||b[0]===4))});
test(T0+'Haste 2 bez zmian niczego nie zapisuje',async()=>{const d=uniSim(),r=mk('03f0:0f98',d);await r.write(await r.read());eq(d.writes,[])});
test(T0+'Haste 2 zmienia tylko bajty jednego pola',async()=>{const d=uniSim(),r=mk('03f0:0f98',d),was=clone(d.mem[1]),n=await r.read();n.stages[0]=1000;await r.write(n);was.t[3]=19;eq(d.mem,[was,was]);eq(d.writes.map(w=>w.slice(0,3)),[[0x32,1,1],[0x32,1,0]]);eq(await r.read(),n);
  n.lod=2;await r.write(n);was.s[3]=2;eq(d.mem,[was,was]);eq(d.bad,undefined)});
test(T0+'Haste 2 zapisuje przyciski i Hz, a domyślne usuwa z listy',async()=>{const d=uniSim(),r=mk('03f0:0f98',d),n=await r.read();n.rate=500;n.stages=[400,800,1600,3200,26000];n.active=4;n.buttons=['left','right','mute','back','key:00:1d','off'];await r.write(n);eq(await r.read(),n);
  eq(d.mem[1].b,[[3,4,226,0],[2,16,29,0],[4,32,0,0]]);eq(d.mem[0],d.mem[1]);n.buttons=['left','right','middle','back','forward','dpi-cycle'];await r.write(n);eq(d.mem[1].b,[]);eq(await r.read(),n)});
test(T0+'Haste 2 ponawia zapis, który myszka pominęła, i nie gubi przycisków',async()=>{const d=uniSim(),r=mk('03f0:0f98',d),n=await r.read();d.locked=true;n.stages[2]=5000;await r.write(n);eq(await r.read(),n);eq(d.mem[0].b,[[2,8,4,0]])});
test(T0+'Haste 2 cofa zmiany, gdy zapis się nie uda',async()=>{const d=uniSim(),r=mk('03f0:0f98',d),was=clone(d.mem),n=await r.read();n.stages[0]=1000;n.lod=2;n.buttons[3]='back';d.stuck=id=>id===0x36;await rejects(()=>r.write(n),/Poprzednie ustawienia zostały/);eq(d.mem,was)});
test(T0+'Haste 2 odmawia: sen, dziwne dane, brak lewego, skrót z Ctrl',async()=>{const d=uniSim(),r=mk('03f0:0f98',d),n=await r.read();
  await rejects(()=>r.write({...n,buttons:['off',...n.buttons.slice(1)]}),/lewe/);await rejects(()=>r.write({...n,buttons:['left','right','middle','key:01:04','forward','off']}),/pojedynczy/);await rejects(()=>r.write({...n,rate:8000}),/częstotliwość/);
  d.on=0;await rejects(()=>r.read(),/śpi/);eq(await r.battery(),null);d.on=1;d.mem[1].t[1]=0;await rejects(()=>r.read(),/nie rozumiem/);d.mem[1].t[1]=7;d.mem[1].b=[[1,3,1,1]];await rejects(()=>r.read(),/nie rozumiem/);eq(d.writes,[])});
test(T0+'Haste 2 zostawia nieznane działanie i nie przenosi go na inny przycisk',async()=>{const d=uniSim(),r=mk('03f0:0f98',d);d.mem[1].b=[[5,8,1,2]];const n=await r.read();eq(n.buttons[3],'raw:050102');n.buttons[4]='off';await r.write(n);eq(d.mem[1].b,[[5,8,1,2],[4,16,0,0]]);n.buttons[4]='raw:050102';await rejects(()=>r.write(n),/nie da się przypisać/)});
test(T0+'Saga Pro: tylko bateria',async()=>{const d=uniSim('03f0:06bf'),r=mk('03f0:06bf',d);await readOk(r);eq(d.sent.length,0);eq(await r.battery(),{pct:64,chg:false});await rejects(()=>r.write({extra:{}}),/nie da się/);eq(d.writes,[])});

/* ---- HyperX, starszy protokół. ram działa od razu, rom zostaje po odłączeniu. ---- */
function oldSim(key){const haste=['03f0:028e','03f0:048e'].includes(key),u=haste?100:50,d=new SimDevice(...ids(key),'x',[[0,64]],[],{usagePage:0xff00,usage:1});
  d.ram={mask:7,act:1,dpi:[800,1600,3200,6400,8000],lod:1,rate:3,b:[[1,1,1],[1,2,1],[1,3,1],[1,4,1],[4,9,1],[7,8,1]]};d.rom=clone(d.ram);d.on=1;d.writes=[];d.saves=0;
  d.handle=(id,b)=>{const m=d.ram,r=new Uint8Array(64);r[0]=b[0];const out=()=>d.emit(0,r);
    if(b[0]===0x46){r[3]=1;r[4]=d.on;return out()}if(!d.on){if(!haste){r.set([0,2,0xec],1);out()}return}
    if(b[0]===0x51){r[4]=55;r[5]=1;return out()}
    if(b[0]===0x53){r[3]=0x21;r[4]=m.act;r[5]=m.mask;m.dpi.forEach((v,i)=>{const x=m.mask>>i&1||haste?v/u:0;r[12+i*2]=x&255;r[13+i*2]=x>>8});r[37]=m.lod;return out()}
    if(b[0]===0x54){r[3]=18;r.set(m.b.flat(),4);return out()}if(b[0]===0x50&&b[1]===3){r[1]=3;r[3]=0x31;r[53]=m.rate;return out()}
    d.writes.push([...b.slice(0,6)]);if(b[0]===0xde&&b[1]===0xff){if(d.nosave)return;d.rom=clone(m);d.saves++}
    else if(!d.stuck?.(b)){if(b[0]===0xd0)m.rate=b[4];else if(b[0]===0xd3&&b[1]===0)m.act=b[4];else if(b[0]===0xd3&&b[1]===1)m.mask=b[4];else if(b[0]===0xd3&&b[1]===2){if(m.mask>>b[2]&1)m.dpi[b[2]]=(b[4]|b[5]<<8)*u}
      else if(b[0]===0xd3&&b[1]===5)m.lod=b[4];else if(b[0]===0xd4)m.b[b[1]]=[b[2],b[4],1];else d.bad=[...b]}
    r.set([0xb1,0xb2,2,0xec,0xac],1);if(!d.mute)out()};return d}
const OLDQ=b=>[0x46,0x50,0x51,0x53,0x54].includes(b[0]);
test(T0+'Haste Wireless czyta stan samymi pytaniami',async()=>{const d=oldSim('03f0:028e'),r=mk('03f0:028e',d);eq(await readOk(r),{stages:[800,1600,3200],active:1,rate:1000,extra:{},lod:1,buttons:['left','right','middle','back','raw:0409','dpi-cycle']});eq(await r.battery(),{pct:55,chg:true});queriesOnly(d,OLDQ);
  await r.write(await r.read());eq(d.writes,[])});
test(T0+'Haste Wireless zmienia jedno pole i dopiero potem utrwala',async()=>{const d=oldSim('03f0:028e'),r=mk('03f0:028e',d),was=clone(d.ram),n=await r.read();n.stages[1]=2000;await r.write(n);was.dpi[1]=2000;eq(d.rom,was);eq(d.writes,[[0xd3,2,1,2,20,0],[0xde,0xff,0,0,0,0]])});
test(T0+'Haste Wireless zapisuje wszystko naraz',async()=>{const d=oldSim('03f0:048e'),r=mk('03f0:048e',d),n=await r.read();Object.assign(n,{stages:[200,400,600,800,16000],active:4,rate:250,lod:2,buttons:['left','right','mute','key:00:04','raw:0409','off']});await r.write(n);eq(await r.read(),n);eq(d.rom,d.ram);
  n.stages=[600];n.active=0;await r.write(n);eq(await r.read(),n);eq(d.rom.mask,1);eq(d.bad,undefined)});
test(T0+'Haste Wireless: zła zmiana jest cofnięta i nieutrwalona',async()=>{const d=oldSim('03f0:028e'),r=mk('03f0:028e',d),was=clone(d.ram),n=await r.read();n.stages[0]=900;n.rate=125;d.stuck=b=>b[0]===0xd0;await rejects(()=>r.write(n),/Poprzednie ustawienia zostały/);eq([d.ram,d.rom,d.saves],[was,was,0])});
test(T0+'Haste Wireless: brak potwierdzenia pamięci jest zgłoszony, a ponowny zapis ją utrwala',async()=>{const d=oldSim('03f0:028e'),r=mk('03f0:028e',d),n=await r.read();n.lod=2;d.nosave=true;await rejects(()=>r.write(n),/nie potwierdziła zapisu/);eq(d.rom.lod,1);d.nosave=false;await r.write(n);eq(d.rom.lod,2)});
test(T0+'Dart: Hz nie da się odczytać, więc idzie tylko po wybraniu',async()=>{const d=oldSim('0951:16e1'),r=mk('0951:16e1',d),n=await readOk(r);eq(n,{stages:[800,1600,3200],active:1,rate:null,extra:{}});await r.write(n);eq(d.writes,[]);
  n.stages=[850,1600,3200,5000];await r.write(n);ok(!d.writes.some(w=>w[0]===0xd0),'wysłano Hz');eq(await r.read(),n);n.rate=500;await r.write(n);eq(d.rom.rate,2);eq(d.rom.dpi.slice(0,4),n.stages)});
test(T0+'Dart i Haste: sen i dziwne dane',async()=>{for(const key of['0951:16e1','03f0:028e']){const d=oldSim(key),r=mk(key,d),n=await r.read();n.stages[0]=1000;d.on=0;await rejects(()=>r.read(),/śpi/);await rejects(()=>r.write(n),/śpi/);eq(await r.battery(),null);d.on=1;d.ram.act=4;await rejects(()=>r.read(),/nie rozumiem/);eq(d.writes,[])}
  const r=mk('03f0:028e',oldSim('03f0:028e')),n=await r.read();n.buttons[0]='off';await rejects(()=>r.write(n),/lewe/)});
}
