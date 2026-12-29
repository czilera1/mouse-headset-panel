'use strict';
{
const ss=(pid,{len=64,feature=[],page=0xffc0}={})=>{const d=new SimDevice(0x1038,pid,'SteelSeries',[[0,len]],feature,{usagePage:page,usage:1});
  const f=findDriver(d);return[d,f&&f.D.create(d,f.model)]};
const cmds=d=>d.sent.map(([,b])=>hex(b).replace(/(00)+$/,''));
const start=async(pid,o)=>{const[d,m]=ss(pid,o);await m.open();const s=await m.read();return[d,m,s,ch=>m.write({...structuredClone(s),...ch})]};
/* Rival 310 pamięta poziomy i oddaje je na polecenie 0x92, układ jak w libratbag */
const sim310=(vals=[7,15])=>{const[d,m]=ss(0x1720),st={v:[...vals],saved:null,active:1,bad:0};d.handle=(id,b)=>{
  if(b[0]===0x92){const r=Array(64).fill(0);r[1]=st.active;r[2]=st.v[0];r[4]=st.v[1];d.emit(0,r)}
  if(b[0]===0x53){st.v[b[2]-1]=b[3];if(st.bad>0){st.bad--;st.v[b[2]-1]^=1}}if(b[0]===0x59)st.saved=[...st.v]};return[d,m,st]};
/* Myszka radiowa odpowiada na każde polecenie */
const radio=pid=>{const[d,m]=ss(pid);d.handle=(id,b)=>d.emit(0,b[0]===0xd2?[0xd2,0x80|16,...Array(62).fill(0)]:Array(64).fill(0));return[d,m]};

test('steelseries: odczyt modelu bez odczytu nic nie wysyła i daje puste pola',async()=>{const[d,m,s]=await start(0x1710);
  eq(d.sent.length,0);checkCaps(m.caps);checkState(s,m.caps);eq(s.stages,null);ok(m.caps.blind.includes('stages')&&m.caps.blind.includes('buttons'),'blind')});
test('steelseries: caps i stan wszystkich modeli zgodne z umową',async()=>{const D=MICE.find(x=>x.id==='steelseries');
  for(const k in D.models){const p=parseInt(k.slice(5),16);if(p===0x1720||p===0x1722)continue;const[d,m,s]=await start(p,{len:78,feature:[[0,261]]});checkCaps(m.caps,k);checkState(s,m.caps,k);eq(d.sent.length,0,k);
    if(m.caps.buttons){eq(m.caps.buttons.defaults.length,m.caps.buttons.names.length,k);ok(m.caps.buttons.defaults.includes('left'),k)}}});
test('steelseries: każdy model przyjmuje najniższe i najwyższe DPI, częstotliwości, pola i układ fabryczny',async()=>{const D=MICE.find(x=>x.id==='steelseries');
  for(const k in D.models){const[d,m]=ss(parseInt(k.slice(5),16),{len:78,feature:[[0,261]]}),c=m.caps,R=c.stages.ranges,lo=R[0][0],hi=R.at(-1)[1],p={stages:null,active:null,rate:null,lod:null,buttons:null,extra:{}};
    const run=n=>{for(const x of m.plan({...p,...n},p))ok(x.length<=78&&[...x].every(b=>isInt(b)&&b>=0&&b<256),k+' '+JSON.stringify(n)+' '+x)};
    run({stages:[lo,hi],active:0});for(const r of c.rates||[])run({rate:r});for(const[l]of c.lod||[])run({lod:l});if(c.buttons)run({buttons:c.buttons.defaults});
    for(const x of c.extra||[])for(const v of x.type==='range'?[x.min,x.max]:x.options.map(o=>o[0]))run({extra:{[x.key]:v}});eq(d.sent.length,0,k)}});
test('steelseries: zapis bez zmian nic nie wysyła',async()=>{const[d,,,w]=await start(0x1710);await w({});eq(d.sent.length,0);
  const[e,m]=sim310(),s=await m.read();e.sent=[];await m.write(structuredClone(s));eq(e.sent.length,0)});
test('steelseries: jedna zmiana wysyła jedno polecenie i zapis do pamięci',async()=>{const[d,,,w]=await start(0x1710);await w({rate:500});eq(cmds(d),['040002','09']);eq(d.sent[0][0],0);eq(d.sent[0][1].length,64)});
test('steelseries: Rival 300 i Sensei RAW, dwa poziomy DPI',async()=>{
  let[d,,,w]=await start(0x1710);await w({stages:[100,6500]});eq(cmds(d),['030102','030282','09']);
  [d,,,w]=await start(0x1369);await w({stages:[1530,5670]});eq(cmds(d),['030111','03023f','09']);
  [d,,,w]=await start(0x1702);await w({stages:[250,4000]});eq(cmds(d),['030108','030201','09'])});
test('steelseries: bajty poziomów DPI zgodne z przykładami rivalcfg',async()=>{
  for(const[pid,n,want]of[[0x1832,{stages:[200,400,800,18000]},'55000f010400080010006801'],[0x182e,{stages:[400,800],active:1},'6102010800100000'],[0x183a,{stages:[200,400,800,1600,18000]},'2d050002040912d6'],
    [0x1870,{stages:[800,1600]},'34020012122424'],[0x1872,{stages:[800,1600]},'2c020109120000000912'],[0x1830,{stages:[800,1600],active:1},'20020209001200'],[0x1824,{stages:[800,1600]},'0b0002011224'],[0x172b,{stages:[100,12000]},'1501']]){
    const[d,,,w]=await start(pid);await w(n);eq(cmds(d)[0],want.replace(/(00)+$/,''),pid.toString(16))}});
test('steelseries: przyciski, klawisz ze skrótem i multimedia',async()=>{const[d,m,,w]=await start(0x1710);
  await w({buttons:['left','right','key:03:04','vol-up','off','dpi-cycle']});eq(cmds(d),['3100'+'0100000000'+'0200000000'+'51e0e10400'+'61e9000000'+'0000000000'+'30','09']);
  await rejects(()=>w({buttons:['left','right','key:0f:04','back','forward','dpi-cycle']}),/najwyżej 3/);await rejects(()=>w({buttons:['left','right','zzz','back','forward','dpi-cycle']}),/nie obsługuje/)});
test('steelseries: Rival 3 ma dwa bajty na przycisk i nie przyjmuje skrótów',async()=>{const[d,m,,w]=await start(0x1824),b=[...m.caps.buttons.defaults];b[3]='key:00:04';await w({buttons:b});eq(cmds(d)[0],'0700'+'0100'+'0200'+'0300'+'3304'+'0500'+'3000'+'3100'+'32');
  b[3]='key:01:04';await rejects(()=>w({buttons:b}),/pojedynczy klawisz/)});
test('steelseries: Rival 600 wysyła przyciski raportem feature, a bez niego ich nie pokazuje',async()=>{let[d,m,,w]=await start(0x1724,{feature:[[0,261]]});const f=[];d.featureIn=(id,b)=>f.push([id,hex(b.slice(0,8))]);
  await w({buttons:m.caps.buttons.defaults});eq(f,[[0,'3100010000000002']]);[,m]=ss(0x1724);eq(m.caps.buttons,undefined)});
test('steelseries: układ bez lewego kliknięcia i niepełny układ są odrzucane',async()=>{const[d,,,w]=await start(0x1710);
  await rejects(()=>w({buttons:['off','right','middle','back','forward','dpi-cycle']}),/lewy klik/);await rejects(()=>w({buttons:['left',null,'middle','back','forward','dpi-cycle']}),/wszystkie przyciski/);eq(d.sent.length,0)});
test('steelseries: złe wartości są odrzucane przed wysłaniem',async()=>{const[d,,,w]=await start(0x183a);
  for(const n of[{stages:[850]},{stages:[]},{stages:[100,200,300,400,500,600]},{stages:[800],active:1},{rate:333},{extra:{sleep:21}},{extra:{sleep:1.5}},{rate:1000,stages:[50]}])await rejects(()=>w(n));eq(d.sent.length,0);
  const[e,,,v]=await start(0x183a,{len:32});await rejects(()=>v({rate:500,buttons:['left','right','middle','back','forward','dpi-cycle','scroll-up','scroll-down']}),/dłuższe/);eq(e.sent.length,0,'krótki raport')});
test('steelseries: Rival 310 odczytuje DPI samym zapytaniem',async()=>{const[d,m]=sim310(),s=await m.read();eq([s.stages,s.active,s.rate],[[800,1600],undefined,null]);checkCaps(m.caps);checkState(s,m.caps);eq(cmds(d),['92'])});
test('steelseries: Rival 310 zmienia tylko jeden poziom i sprawdza wynik',async()=>{const[d,m,st]=sim310(),s=await m.read();d.sent=[];await m.write({...s,stages:[800,3200]});eq(cmds(d),['5300021f0042','92','59']);eq(st.saved,[7,31])});
test('steelseries: przekłamany zapis DPI jest cofany',async()=>{const[d,m,st]=sim310(),s=await m.read();st.bad=1;await rejects(()=>m.write({...s,stages:[800,3200]}),/Przywróciłem/);eq(st.v,[7,15]);eq(st.saved,[7,15])});
test('steelseries: nieudane cofnięcie jest zgłaszane',async()=>{const[d,m,st]=sim310(),s=await m.read();st.bad=9;await rejects(()=>m.write({...s,stages:[800,3200]}),/nie mogę przywrócić/);eq(st.saved,null)});
test('steelseries: dziwne dane z Rival 310 są odrzucane',async()=>{const[,m]=sim310([200,15]);await rejects(()=>m.read(),/nie rozumiem/);const[,n,st]=sim310();st.active=7;await rejects(()=>n.read(),/nie rozumiem/)});
test('steelseries: Rival 310 bez odpowiedzi działa bez odczytu',async()=>{const[d,m]=ss(0x1720),s=await m.read();eq(s.stages,null);ok(m.caps.blind.includes('stages'),'blind');checkState(s,m.caps)});
test('steelseries: Aerox 3 Wireless przez radio, flaga i bateria',async()=>{const[d,m]=radio(0x1838),s=await m.read();await m.write({...s,rate:1000,stages:[200,400],extra:{...s.extra,sleep:5}});eq(cmds(d),['6d02000204','6b','69e09304','51']);
  eq(await m.battery(),{pct:75,chg:true});eq(cmds(d).at(-1),'d2')});
test('steelseries: brak potwierdzenia przez radio przerywa zapis',async()=>{const[d,,,w]=await start(0x1838);await rejects(()=>w({rate:500,stages:[800]}),/nie udał/);eq(d.sent.length,1)});
test('steelseries: bateria poza zakresem albo bez odpowiedzi daje brak danych',async()=>{const[d,m]=ss(0x183a);d.handle=()=>d.emit(0,[0x92,0x7f]);eq(await m.battery(),null);d.handle=null;eq(await m.battery(),null);
  const[e,n]=ss(0x1830);e.handle=()=>e.emit(0,[88,0,1]);eq(await n.battery(),{pct:88,chg:true});eq(cmds(e),['aa01']);eq(await ss(0x1710)[1].battery(),null)});
test('steelseries: wybór interfejsu',()=>{ok(ss(0x1710)[1],'vendor');eq(ss(0x1710,{page:1})[1]===null||!ss(0x1710,{page:12,len:1})[1],true);ok(!ss(0x1710,{page:12,len:1})[1],'diody');ok(ss(0x1710,{page:12,len:32})[1],'długi raport')});
}
