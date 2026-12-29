'use strict';
{
/* Udawana myszka Razer: trzyma pamięć i odpowiada jak firmware, łącznie ze stanem „zajęta”. */
const be2=v=>[v>>8,v&255];
const stagesOf=(l,active=1,base=1)=>[1,active,l.length,...l.flatMap(([x,y=x],i)=>[base+i,...be2(x),...be2(y),0,0]),...Array(35-7*l.length).fill(0)];
function simRazer(pid,o={}){
  const d=new SimDevice(0x1532,pid,'Razer',[],[[0,90]],{usagePage:1,usage:2});
  const m=d.m={stages:stagesOf([[800],[1600],[3200,1600]],2),dpi:[0,...be2(1800),...be2(1800),0,0],rate:1,fast:[0,8],bat:200,chg:1,idle:300,wheel:{0x14:1,0x16:0,0x17:1},btn:{},busy:0,asleep:false,no:[],corrupt:0,drop:0,prefix:false,...o};
  for(const[n,v]of[[1,[1,1,1]],[2,[1,1,2]],[3,[1,1,3]],[4,[1,1,4]],[5,[1,1,5]],[9,[1,1,9]],[10,[1,1,10]],[14,[7,1,4]],[15,[6,5,5,1,0x90,1,0x90]],[0x34,[14,3,1,0,200]],[0x35,[2,2,1,6]],[0x60,[6,1,6]],[0x6a,[18,1,1]],[11,[6,1,1]],[12,[6,1,2]]])m.btn[n]??=[...v,0,0,0,0].slice(0,7);
  for(let i=0;i<12;i++)m.btn[0x40+i]??=[2,2,0,30+i,0,0,0];
  d.log=[];let rep=null,wait_=0;
  d.featureIn=(id,b)=>{
    let c=0;for(let i=2;i<88;i++)c^=b[i];ok(id===0&&b.length===90&&b[88]===c&&b[0]===0&&b[89]===0,'zły raport '+hex(b));
    const cls=b[6],cmd=b[7],a=[...b.slice(8,88)],n=b[5],k=cls<<8|cmd;d.log.push({k,t:b[1],n,a:a.slice(0,n)});
    let st=2;const put=x=>x.forEach((v,i)=>a[i]=v);
    if(m.asleep)st=4;else if(m.no.includes(k))st=5;else switch(k){
      case 0x0486:put(m.stages);break;case 0x0406:if(m.drop){m.drop--;break}m.stages=a.slice(0,38);if(m.corrupt){m.corrupt--;m.stages[5]^=1}break;
      case 0x0485:put([a[0],...m.dpi.slice(1)]);break;case 0x0405:m.dpi=a.slice(0,7);break;
      case 0x0085:put([m.rate]);break;case 0x0005:m.rate=a[0];break;case 0x008e:put([1,m.rate]);break;case 0x000e:m.rate=a[1];break;
      case 0x00c0:put([0,m.fast[0]||m.fast[1]]);break;case 0x0040:m.fast[a[0]]=a[1];break;
      case 0x0780:put([0,m.bat]);break;case 0x0784:put([0,m.chg]);break;case 0x0783:put(be2(m.idle));break;case 0x0703:m.idle=a[0]<<8|a[1];break;
      case 0x028c:if(m.btn[a[1]])put([a[0],a[1],a[2],...m.btn[a[1]]]);else st=3;break;case 0x020c:m.btn[a[1]]=a.slice(3,10);break;
      case 0x0294:case 0x0296:case 0x0297:put([a[0],m.wheel[cmd&0x7f]]);break;case 0x0214:case 0x0216:case 0x0217:m.wheel[cmd]=a[1];break;
      default:st=5}
    rep=[st,b[1],0,0,0,n,cls,cmd,...a,0,0];wait_=m.busy};
  d.featureOut=()=>{const r=[...rep];if(wait_>0){wait_--;r[0]=1;r.fill(0,8)}return m.prefix?[0,...r]:r};
  return d}
const make=(pid,o)=>{const d=simRazer(pid,o),f=findDriver(d);ok(f&&f.D.id==='razer','nie rozpoznano');return[d,f.D.create(d,f.model)]};
const isGet=x=>(x.k&0x80)!==0, sets=d=>d.log.filter(x=>!isGet(x));
const fails=async(f,re)=>{let e;try{await f()}catch(x){e=x}ok(e,'przeszło');ok(re.test(e.message),'inny błąd: '+e.message);return e};
const copy=s=>structuredClone(s);

test('razer: odczyt Basilisk V3 daje znany stan i wysyła same zapytania',async()=>{
  const[d,r]=make(0x99);await r.open();const s=await r.read();checkCaps(r.caps,'razer');checkState(s,r.caps,'razer');
  eq(s.stages,[800,1600,3200]);eq(s.active,1);eq(s.rate,1000);eq(s.extra,{wheel:1,accel:false,reel:true});eq(await r.battery(),null);
  eq(s.buttons,['left','right','middle','back','forward','raw:06050501900190','scroll-up','scroll-down','raw:0e030100c80000','key:01:06','raw:12010100000000','dpi-cycle','profile-cycle']);
  eq(sets(d).length,0,'zapisy');eq(d.log.find(x=>x.k===0x0486).t,0xff);eq(d.log.find(x=>x.k===0x028c).t,0x1f)});
test('razer: bateria, ładowanie i uśpienie',async()=>{
  const[d,r]=make(0xa6);const s=await r.read();eq(s.extra,{idle:300});eq(await r.battery(),{pct:78,chg:true});eq(sets(d).length,0);
  const[e,q]=make(0x9c);eq(await q.battery(),{pct:78,chg:false});ok(!e.log.some(x=>x.k===0x0784),'pytanie o ładowanie na bateriach AA')});
test('razer: zapis bez zmian niczego nie zapisuje',async()=>{for(const p of[0x99,0xc1,0x84,0xb4]){const[d,r]=make(p);await r.write(copy(await r.read()));eq(sets(d),[],hex4(p))}});
test('razer: zmiana jednego poziomu DPI rusza tylko jego bajty',async()=>{
  const[d,r]=make(0xa6),was=[...d.m.stages],n=copy(await r.read());n.stages[0]=1200;await r.write(n);
  eq(sets(d).length,1);eq(sets(d)[0].n,38);eq(d.m.stages.flatMap((v,i)=>v!==was[i]?[i]:[]),[4,5,6,7]);eq(d.m.stages.slice(17,24),[3,12,128,6,64,0,0],'osobne DPI w pionie')});
test('razer: dodanie, usunięcie i wybór poziomu',async()=>{
  const[d,r]=make(0x78);let n=copy(await r.read());n.stages=[800,1600,3200,6400];n.active=3;await r.write(n);eq(d.m.stages.slice(0,3),[1,4,4]);eq(d.m.stages.slice(24,31),[4,25,0,25,0,0,0]);
  n=copy(await r.read());n.stages=[1600];n.active=0;await r.write(n);eq(d.m.stages,stagesOf([[1600]],1));eq(d.log[0].t,0xff)});
test('razer: model bez listy poziomów zapisuje jedno DPI',async()=>{
  const[d,r]=make(0x84),s=await r.read();ok(r.caps.stages.fixed,'fixed');eq(s.stages,[1800]);const n=copy(s);n.stages=[2400];await r.write(n);
  eq(sets(d).map(x=>[x.k,x.t,x.a]),[[0x0405,0x3f,[1,9,96,9,96,0,0]]])});
test('razer: odświeżanie zwykłe i HyperPolling',async()=>{
  let[d,r]=make(0xa6),n=copy(await r.read());n.rate=125;await r.write(n);eq(sets(d).map(x=>[x.k,x.a]),[[0x0005,[8]]]);
  [d,r]=make(0xc1);n=copy(await r.read());eq(n.rate,1000);n.rate=8000;await r.write(n);eq(sets(d).map(x=>[x.k,x.t,x.a]),[[0x0040,0x1f,[0,1]],[0x0040,0x1f,[1,1]]]);
  [d,r]=make(0x91);n=copy(await r.read());n.rate=4000;await r.write(n);eq(sets(d).map(x=>x.t),[0x1f,0xff]);
  [d,r]=make(0xa6);n=copy(await r.read());n.rate=8000;await fails(()=>r.write(n),/odświeżania/);eq(sets(d),[])});
test('razer: przyciski, klawisz i rolka zmieniają tylko swoje pola',async()=>{
  const[d,r]=make(0x99),n=copy(await r.read());n.buttons[3]='key:05:04';n.buttons[4]='vol-up';n.extra.accel=true;await r.write(n);
  eq(sets(d).map(x=>[x.k,x.a]),[[0x020c,[1,4,0,2,2,5,4,0,0,0]],[0x020c,[1,5,0,10,2,0,0xe9,0,0,0]],[0x0216,[1,1]]]);eq((await r.read()).buttons.slice(3,5),['key:05:04','vol-up'])});
test('razer: układ bez lewego kliknięcia nie przechodzi, a przeniesienie zapisuje je najpierw',async()=>{
  const[d,r]=make(0xb4),s=await r.read(),n=copy(s);n.buttons[0]='off';await fails(()=>r.write(n),/lewym kliknięciem/);eq(sets(d),[]);
  n.buttons[1]='left';await r.write(n);eq(sets(d).map(x=>x.a[1]),[2,1])});
test('razer: przekłamany zapis jest cofany',async()=>{
  const[d,r]=make(0xa6),was=[...d.m.stages],n=copy(await r.read());d.m.corrupt=1;n.stages[1]=2000;await fails(()=>r.write(n),/Przywrócono/);eq(d.m.stages,was);eq(r.state.stages,[800,1600,3200])});
test('razer: zgubiony zapis jest zgłaszany, a nieudane cofnięcie nazwane',async()=>{
  const[d,r]=make(0xa6),n=copy(await r.read());n.stages[1]=2000;d.m.drop=1;await fails(()=>r.write(n),/inne wartości.*Przywrócono/);d.m.corrupt=2;await fails(()=>r.write(n),/Nie udało się przywrócić/)});
test('razer: odrzucone drugie polecenie cofa pierwsze',async()=>{
  const[d,r]=make(0xa6),was=[...d.m.stages],n=copy(await r.read());n.stages[0]=900;n.rate=500;d.m.no=[0x0005];await fails(()=>r.write(n),/odrzuciła/);eq(d.m.stages,was)});
test('razer: dziwne dane są odrzucane bez zapisu',async()=>{
  for(const o of[{stages:stagesOf([[800]],1).with(2,0)},{stages:stagesOf([[800]],1).with(2,9)},{stages:stagesOf([[800]],3)},{stages:stagesOf([[20]],1)},{stages:stagesOf([[60000]],1)},{rate:77}]){const[d,r]=make(0xa6,o);await fails(()=>r.read(),/nie rozumie/);eq(sets(d),[])}});
test('razer: czeka, gdy myszka jest zajęta, a uśpioną zgłasza',async()=>{
  const[,r]=make(0xa6,{busy:2});eq((await r.read()).stages,[800,1600,3200]);const[,q]=make(0xa6,{asleep:true});await fails(()=>q.read(),/śpi/)});
test('razer: zero na początku odpowiedzi (starsze Chromium na Windows) nie przeszkadza',async()=>{
  const d=simRazer(0xa6,{prefix:true}),f=findDriver(d),r=f.D.create(d,f.model);eq((await r.read()).stages,[800,1600,3200])});
test('razer: brakująca funkcja znika z panelu',async()=>{const[,r]=make(0xa6,{no:[0x0783,0x0780]});const s=await r.read();eq(s.extra,{});eq(r.caps.extra,[]);eq(await r.battery(),null)});
test('razer: tylko interfejs z raportem 90 bajtów, a modele bez dostępu są nazwane',()=>{
  const D=MICE.find(x=>x.id==='razer'),dev=(pid,f,o)=>new SimDevice(0x1532,pid,'x',[],f,o);
  ok(findDriver(dev(0x99,[[0,90]],{usagePage:12,usage:1})),'interfejs 3');ok(!findDriver(dev(0x99,[],{usagePage:1,usage:2})),'bez raportu');ok(!findDriver(dev(0x99,[[0,8]])),'krótki raport');ok(!findDriver(dev(0x99,[[4,90]])),'inny numer');
  ok(!findDriver(dev(0xd6,[[0,90]])),'Phantom Green');for(const[k,m]of Object.entries(D.models))if(!m.write)ok(m.why&&m.why.length>20,k+' bez wyjaśnienia')});
test('razer: żaden model nie wysyła poleceń trybu urządzenia ani kasowania pamięci',async()=>{
  const okSet=[0x0406,0x0405,0x0005,0x000e,0x0040,0x0703,0x020c,0x0214,0x0216,0x0217],D=MICE.find(x=>x.id==='razer');
  await Promise.all(Object.entries(D.models).filter(([k,m])=>m.write&&!['0062','0094','00e0'].includes(k.slice(5))).map(async([k])=>{
    const[d,r]=make(parseInt(k.slice(5),16)),s=await r.read();checkCaps(r.caps,k);checkState(s,r.caps,k);const n=copy(s);n.stages[0]=1000;if(r.caps.rates)n.rate=500;if(r.tIdle)n.extra.idle=600;await r.write(n);ok(sets(d).length,k);for(const x of sets(d))ok(okSet.includes(x.k),k+' '+hex4(x.k))}))});
}
