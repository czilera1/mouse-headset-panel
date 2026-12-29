'use strict';
/* Udawana myszka ASUS: pamięta profile, odpowiada na pakiety 64 B jak firmware. o: dpis, xy, rid, prof (bajty numeru profilu i poziomu). */
{
const B=(c,t=1)=>[c,t],STDBTN=[B(0xf0),B(0xf1),B(0xf2),B(0xe4),B(0xe5),B(0xe6),B(0xe8),B(0xe9)];
function simAsus(pid,{k=4,xy=false,rid=0,at=[10,11],dpi=[7,15,31,63],btn=STDBTN,bat=[80,0],omni,name='ASUS'}={}){
  const d=new SimDevice(0x0b05,parseInt(pid,16),name,omni?[[1,63],[2,63],[3,63]]:[[rid,rid?63:64]],[],{usagePage:0xff01,usage:1});
  const mk=()=>({dpi:dpi.slice(0,k).map(v=>[v,v]),col:Array.from({length:k},(_,i)=>[i*10+1,2,3]),f:{[k]:3,[k+1]:2,[k+2]:0,11:0},btn:btn.map(b=>[...b]),btn2:[0,0,0xea,0xeb,0xec,0xed].map(c=>[c,c?1:0]),lod:0,act:1});
  const m=d.m={prof:0,ps:[mk(),mk(),mk(),mk(),mk()],saves:0,refuse:0,ignore:0,asleep:false,garble:null},n=rid?63:64,put=(b,i,v)=>{b[i]=v&255;b[i+1]=v>>8&255};
  d.sets=()=>d.sent.filter(([id,b])=>id===rid&&(b[0]===0x51||b[0]===0x50)).map(([,b])=>hex(b.slice(0,9)));
  d.handle=(id,b)=>{
    if(omni&&id===1){const r=new Uint8Array(63);r[0]=0xa0;omni.forEach((p,i)=>put(r,4+i*4,p));return d.emit(1,r)}
    if(id!==rid)return;const r=new Uint8Array(n),p=m.ps[m.prof],err=()=>{const e=new Uint8Array(n);e.set([0xff,0xaa]);d.emit(rid,e)};r.set(b.slice(0,3));
    if(m.asleep)return err();
    d.emit(rid,Object.assign(new Uint8Array(n),{0:0x12,1:1}));
    const c=hex(b.slice(0,2));
    if(c==='1200'){r[at[0]]=m.prof;r[at[1]]=p.act;r[18]=k}
    else if(c==='1204'&&b[2]===0){p.dpi.forEach(([x],i)=>put(r,4+i*2,x));for(let i=0;i<3;i++)r[4+k*2+i*2]=p.f[k+i];if(k===4)put(r,18,p.f[11])}
    else if(c==='1204'&&b[2]===2&&xy)p.dpi.forEach(([x,y],i)=>{put(r,4+i*4,x);put(r,6+i*4,y)});
    else if(c==='1204'&&b[2]===3)p.col.forEach((v,i)=>r.set(v,4+i*3));
    else if(c==='1205')(b[2]?p.btn2:p.btn).forEach((v,i)=>r.set(v,4+i*2));
    else if(c==='1206')r[4]=p.lod;
    else if(c==='1207'){r[4]=bat[0];r[9]=bat[1]}
    else if(b[0]===0x51&&m.refuse&&!--m.refuse)return err();
    else if(b[0]===0x51&&m.ignore&&!--m.ignore);
    else if(c==='5131'){const f=b[2];if(f<k){const v=b[4]|b[5]<<8;p.dpi[f]=[v,v];p.col[f]=[...b.slice(6,9)]}else if(f===9)p.act=b[4];else p.f[f]=f===11?b[4]|b[5]<<8:b[4]}
    else if(c==='5121'){const S=[0xf0,0xf1,0xf2,0xe4,0xe5,0xe6,0xe8,0xe9],i=S.indexOf(b[4]);if(i>=0)p.btn[i]=[b[6],b[7]];else p.btn2[b[4]-0xe8]=[b[6],b[7]]}
    else if(c==='5135')p.lod=b[4];
    else if(c==='5002')m.prof=b[2];else if(c==='5003')m.saves++;else return err();
    m.garble?.(c,r,b);d.emit(rid,r)};
  return d}
const go=async d=>{const f=findDriver(d);ok(f,'brak sterownika');const r=f.D.create(d,f.model);await r.open();return[r,await r.read()]};
const AIM=o=>simAsus('1a72',{xy:true,...o}),bytes=m=>JSON.stringify(m.ps);

test('asus: odczyt AimPoint i same zapytania',async()=>{const d=AIM();d.m.ps[0].btn[3]=[0x04,0];d.m.ps[0].btn[4]=[0,0];d.m.ps[0].btn[5]=[0xf6,0];d.m.ps[0].f[11]=0xfffb;const[r,s]=await go(d);
  eq(s,{rate:1000,buttons:['left','right','middle','key:00:04','off','vol-up','scroll-up','scroll-down'],extra:{snap:false,debounce:12,angle:-5},stages:[400,800,1600,3200],active:0});
  eq(await r.battery(),{pct:80,chg:false});eq(d.sent.filter(([,b])=>b[0]!==0x12).length,0,'coś poza zapytaniami');checkCaps(r.caps);checkState(s,r.caps);eq(r.caps.profiles,{count:5,active:0})});
test('asus: każdy model czyta stan zgodny z umową i niczego nie zapisuje',async()=>{const D=MICE.find(x=>x.id==='asus');
  for(const[key,m]of Object.entries(D.models)){const a=m.a;if(a.omni)continue;const btn=a.map.map(c=>c?[c,1]:[0,0]);
    const d=simAsus(key.slice(5),{k:a.k,xy:!!a.xy,rid:a.rid||0,at:a.at,btn,dpi:[3,7,15,31],bat:[3,0]});if(a.act===0)d.m.ps[0].act=0;const[r,s]=await go(d);
    checkCaps(r.caps,key);checkState(s,r.caps,key);eq(s.rate,1000,key);await r.battery();eq(d.sets(),[],key);if(a.f)eq(s.stages[1],8*a.f,key)}});
test('asus: starsze modele z dwoma poziomami i krokiem 100',async()=>{const d=simAsus('1877',{k:2,dpi:[7,15]}),[r,s]=await go(d);eq([s.stages,s.rate,s.extra.debounce],[[800,1600],1000,12]);
  await r.write({...s,stages:[800,3200],rate:500,extra:{snap:true,debounce:16}});eq(d.sets(),['51310100'+'1f00000000','5131020002'+'00000000','5131030003'+'00000000','5131040001'+'00000000','500300000000000000']);eq(r.state.stages,[800,3200])});
test('asus: Strix Carry ma numer profilu o bajt wcześniej, a baterię w czterech stopniach',async()=>{const d=simAsus('18b4',{k:2,at:[9,10]});d.m.prof=2;d.m.ps[2].act=2;d.m.garble=(c,r)=>{if(c==='1207'){r[4]=0;r[6]=3}};
  const[r,s]=await go(d);eq([r.caps.profiles.active,s.active],[2,1]);eq(await r.battery(),{pct:75,chg:false})});
test('asus: gdy źródła podają różny krok DPI, panel go nie pokazuje',async()=>{for(const p of['18e1','1845','1a03','197f']){const m=MICE.find(x=>x.id==='asus').models['0b05:'+p];eq(m.a.f,0,p)}
  const[r,s]=await go(simAsus('18e1'));ok(!r.caps.stages&&!('stages'in s),'DPI widoczne')});
test('asus: zapis bez zmian niczego nie wysyła',async()=>{const d=AIM(),[r,s]=await go(d);d.sent.length=0;await r.write(s);await r.write({});eq(d.sent.length,0)});
test('asus: zmiana jednego pola wysyła jedno polecenie i zachowuje resztę',async()=>{
  const one=async(chg,want,dev=AIM)=>{const d=dev(),[r,s]=await go(d);await r.write(chg(s));eq(d.sets(),[want,'500300000000000000']);eq(d.m.saves,1);return d};
  const d=await one(s=>({...s,stages:[400,1000,1600,3200]}),'513101001300'+'0b0203');eq(d.m.ps[0].col[1],[11,2,3],'kolor poziomu');
  await one(s=>({...s,rate:250}),'513104000100000000');await one(s=>({...s,active:2}),'513109000300000000');await one(s=>({...s,extra:{...s.extra,angle:-5}}),'51310b00fbff000000');
  await one(s=>({...s,buttons:s.buttons.with(3,'key:00:04')}),'51210000e401040000');await one(s=>({...s,buttons:s.buttons.with(4,'off')}),'51210000e501000000');
  await one(s=>({...s,lod:1}),'513500000100000000',()=>simAsus('195c',{}))});
test('asus: przyciski z drugiej grupy w Chakram X',async()=>{const btn=[B(0xf0),B(0xf1),B(0xf2),[0,0],[0,0],B(0xe6),B(0xe8),B(0xe9)],d=simAsus('1a1a',{btn}),[r,s]=await go(d);
  eq(s.buttons.slice(-4),['raw:ea01','raw:eb01','raw:ec01','raw:ed01']);const n={...s,buttons:s.buttons.with(6,'back')};await r.write(n);eq(d.sets()[0],'51210000ea01e40100');await r.write({...n,buttons:s.buttons});eq(d.m.ps[0].btn2[2],[0xea,1],'działanie fabryczne')});
test('asus: zamiana lewego przycisku najpierw daje lewy klik drugiemu',async()=>{const d=AIM(),[r,s]=await go(d);await r.write({...s,buttons:['right','left',...s.buttons.slice(2)]});eq(d.sets().slice(0,2),['51210000f101f00100','51210000f001f10100'])});
test('asus: układ bez lewego kliknięcia i złe wartości są odrzucane przed wysłaniem',async()=>{const d=AIM(),[r,s]=await go(d);d.sent.length=0;
  for(const n of[{buttons:s.buttons.with(0,'right')},{buttons:s.buttons.with(3,'key:01:04')},{buttons:s.buttons.with(3,'raw:c001')},{buttons:s.buttons.with(3,'key:00:32')},{buttons:['left']},{stages:[400,800]},{stages:[410,800,1600,3200]},{stages:[400,800,1600,99999]},{rate:8000},{active:7},{extra:{angle:90}},{extra:{debounce:5}}])
    await rejects(()=>r.write({...s,...n}),null,JSON.stringify(n));eq(d.sent.length,0)});
test('asus: niewykonane polecenie cofa całą zmianę',async()=>{for(const how of['refuse','ignore']){const d=AIM(),[r,s]=await go(d),was=bytes(d.m);d.m[how]=2;
  await rejects(()=>r.write({...s,stages:[600,900,1600,3200],rate:500}),/Przywrócono/);eq(bytes(d.m),was,how)}});
test('asus: nieudane cofanie jest zgłaszane',async()=>{const d=AIM(),[r,s]=await go(d);const h=d.handle;d.handle=(id,b)=>{h(id,b);if(b[0]===0x51)d.m.asleep=true};await rejects(()=>r.write({...s,rate:500}),/Nie udało się przywrócić/)});
test('asus: zmiana profilu lub ustawień poza panelem wstrzymuje zapis',async()=>{const d=AIM(),[r,s]=await go(d);d.m.prof=1;await rejects(()=>r.write({...s,rate:500}),/od odczytu/);d.m.prof=0;d.m.ps[0].f[4]=1;await rejects(()=>r.write({...s,rate:500}),/od odczytu/);eq(d.sets(),[])});
test('asus: przełączenie poziomu przyciskiem nie przeszkadza w zapisie',async()=>{const d=AIM(),[r,s]=await go(d);d.m.ps[0].act=3;await r.write({...s,rate:500});eq(d.m.ps[0].act,3);eq(r.state.active,2)});
test('asus: dane bez sensu są odrzucane',async()=>{
  for(const f of[m=>m.ps[0].dpi[0]=[0xffff,0xffff],m=>m.ps[0].dpi=[[0,0],[0,0],[0,0],[0,0]],m=>m.ps[0].f[4]=7,m=>m.ps[0].f[5]=9,m=>m.ps[0].f[6]=2,m=>m.ps[0].f[11]=90,m=>m.ps[0].btn[2]=[1,7],m=>m.ps[0].btn=STDBTN.map(()=>[0,0]),m=>m.garble=(c,r)=>{if(c==='1200')r[10]=9}]){const d=AIM();f(d.m);await rejects(()=>go(d),/nie rozumie/,String(f));eq(d.sets(),[])}});
test('asus: różne DPI w pionie i poziomie zostają bez zmian',async()=>{const d=AIM();d.m.ps[0].dpi[2]=[31,40];const[r,s]=await go(d);await r.write({...s,stages:s.stages.with(0,500)});eq(d.m.ps[0].dpi[2],[31,40]);await rejects(()=>r.write({...r.state,stages:r.state.stages.with(2,500)}),/pionie/)});
test('asus: uśpiona myszka daje zrozumiały błąd',async()=>{const d=AIM();d.m.asleep=true;await rejects(()=>go(d),/śpi/)});
test('asus: zmiana profilu',async()=>{const d=AIM();d.m.ps[3].f[4]=1;const[r]=await go(d);await r.useProfile(3);eq((await r.read()).rate,250);eq(r.caps.profiles.active,3);await rejects(()=>r.useProfile(5));eq(d.sets(),['500203000000000000'])});
test('asus: odbiornik Omni rozpoznaje myszkę i używa raportu 3',async()=>{const d=simAsus('1ace',{xy:true,rid:3,omni:[0x1a85,0x1ad7]}),[r,s]=await go(d);eq(r.name,'ROG Strix Impact III Wireless');checkCaps(r.caps);eq(s.stages,[400,800,1600,3200]);await r.write({...s,rate:500});eq(d.m.ps[0].f[4],2);
  await rejects(()=>go(simAsus('1ace',{rid:3,omni:[0x1a85]})),/nie jest sparowana/);await rejects(()=>go(simAsus('1ace',{rid:3,omni:[0x1ad7,0x1a94]})),/kilka/)});
test('asus: zły interfejs i Harpe II Extreme są pomijane',()=>{eq(findDriver(new SimDevice(0x0b05,0x1a72,'x',[[0,8]])),null);ok(findDriver(simAsus('1ad0',{rid:3})));eq(findDriver(simAsus('1ad0',{rid:3,name:'ROG HARPE II EXTREME EDITION 20'})),null)});
}
