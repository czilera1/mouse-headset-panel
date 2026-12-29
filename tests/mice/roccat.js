'use strict';
{
const BLUE=[0x14,0,0x48,0xff],sum=b=>b.reduce((a,x)=>a+x,0)&0xffff;
const zero=n=>Array(n).fill(0),bytes=(...a)=>a.flat(),w16=l=>l.flatMap(v=>[v&255,v>>8]);
const fin=(b,at)=>{if(at){const s=sum(b.slice(0,at));b[at]=s&255;b[at+1]=s>>8}return b};
const acts=(n,l)=>[...l,...zero(n-l.length)].flatMap(a=>Array.isArray(a)?a:[a,0,0]);
/* Udawana myszka: osobna pamięć na profil, wybór raportem 4, stan 3 przez chwilę po każdym poleceniu, zła suma daje stan 2. */
const SIMS={
  xtd:{pid:0x2e22,sum:[41,75],p5:3,mem:p=>[fin(bytes(6,43,p,0,6,6,0x1f,[8,16,32,64,164],1,[8,16,32,64,164],0,3,15,0,0,3,2,BLUE,BLUE,BLUE,BLUE,zero(2)),41),fin(bytes(7,77,p,acts(24,[1,2,3,7,0x41,9,10,13,14,21,22,26,8,7,37]),zero(2)),75)]},
  mil:{pid:0x2dbf,sum:[0,57],p5:3,mem:p=>[bytes(6,31,p,1,6,6,0x07,[16,32,64,0,0],1,[16,20,64,0,0],2,3,1,0,0,1,2,20,0,255,72,3,30),fin(bytes(7,59,p,acts(18,[1,2,3,7,8,13,14,21,22]),zero(2)),57)]},
  emp:{pid:0x2e24,sum:[39,69],p5:4,mem:p=>[fin(bytes(6,41,p,0,1,1,0x10,[2,7,11,27,119],[2,7,11,27,119],4,0x13,15,0,1,3,BLUE,BLUE,BLUE,BLUE,zero(2)),39),fin(bytes(7,71,p,acts(22,[1,2,3,7,8,9,10,13,14,17,18]),zero(2)),69)]},
  aimo:{pid:0x2e2c,sum:[124,0],p5:4,mem:p=>[fin(bytes(6,126,p,6,0x1f,4,w16([8,16,24,32,320]),w16([8,16,24,32,320]),3,0,0,8,0xff,7,zero(94)),124),bytes(7,75,p,acts(24,[1,2,3,9,10,13,14,7,8,0x41,21,22,0,0,35,[5,6,4]]))]},
  nyth:{pid:0x2e7c,sum:[31,0],p5:4,mem:p=>[fin(bytes(6,33,p,0,6,6,0x1f,w16([800,1200,1600,3200,12000]),2,3,3,0,1,2,BLUE,BLUE,zero(2)),31),bytes(7,123,p,acts(40,[1,2,3,13,14,20]))]},
  pureo:{pid:0x2db4,sum:[29,57],p5:3,mem:p=>[fin(bytes(6,31,p,0,6,6,0x1f,[16,0,18,2,3],zero(5),1,0,3,1,0,0,1,2,BLUE,zero(2)),29),fin(bytes(7,59,p,acts(18,[1,2,3,7,8,13,14,21,22]),zero(2)),57)]},
  kain:{pid:0x2d5c,sum:[61,67],p5:4,sel:4,mem:p=>[fin(bytes(6,63,p,6,6,0x1f,1,w16([8,16,24,32,320]),w16([8,16,24,32,320]),0,0,3,10,6,255,15,zero(27),0,0),61),fin(bytes(7,69,p,[[0,0,1,1],[0,0,2,1],[0,0,3,1],[0,0,9,1],[0,0,10,1],[0,0,5,1],[0,0x4c,5,6],[0,0,1,2]].flat(),[0,0,1,10],zero(28),zero(2)),67)]},
  burst:{pid:0x2de6,sum:[61,67],p5:4,sel:4,mem:p=>[fin(bytes(6,63,p,6,6,4,2,w16([8,18,27,36,73]),w16([8,18,27,36,73]),0,0,3,1,zero(30),0,0),61),fin(bytes(7,69,p,[[0,0,1,1],[0,0,2,1],[0,0,3,1],[0,0,9,1],[0,0,10,1],[0,0,5,1],[0,0,6,1],[0,0,1,2]].flat(),zero(32),zero(2)),67)]},
  kpro:{pid:0x2c88,sum:[67],p5:4,sel:4,mem:p=>[fin(bytes(6,69,p,6,6,0x1f,1,w16([8,16,24,32,380]),w16([8,16,20,32,380]),0,0,3,10,6,255,zero(34),0,0),67)]}
};
function mouse(name,{active=1}={}){
  const S=SIMS[name],mem=[0,1,2,3,4].map(S.mem),len=mem[0].map(x=>x.length),sel=S.sel||3;
  const d=new SimDevice(0x1e7d,S.pid,'ROCCAT',[],[[4,sel-1],[5,S.p5-1],[6,len[0]-1],...(len[1]?[[7,len[1]-1]]:[]),[17,12]],{usagePage:1,usage:2});
  const st=d.st={mem,active,busy:0,status:1,pick:null,corrupt:0,reject:0,glob:fin([17,13,3,5,5,5,5,5,5,0,30,0,0],11)};
  d.featureIn=(id,b)=>{const f=[id,...b];st.busy=1;st.status=1;
    if(id===4){st.pick=[b[0],b[1]];return}
    if(id===5){st.active=b[1];return}
    if(id===17){if(sum(f.slice(0,11))!==(f[11]|f[12]<<8))st.status=2;else st.glob=f;return}
    const k=id-6,at=S.sum[k];
    if(st.reject>0||f.length!==len[k]||at&&sum(f.slice(0,at))!==(f[at]|f[at+1]<<8)){st.reject--;st.status=2;return}
    if(st.corrupt>0){st.corrupt--;f[8]^=1;if(at)fin(f,at)}
    mem[f[2]][k]=f};
  d.featureOut=id=>{
    if(id===4)return[st.busy-->0?3:st.status,...zero(sel-2)];
    if(id===5)return S.p5===4?[4,st.active,5]:[3,st.active];
    if(id===17)return st.glob.slice(1);
    const[p,req]=st.pick||[];return req===(id===6?0x80:0x90)?mem[p][id-6].slice(1):zero(len[id-6]-1)};
  const f=findDriver(d);if(!f)throw new Error('nie znaleziono sterownika');return[d,f.D.create(d,f.model)]}
const writes=d=>d.sent.filter(([id])=>id!==4),changed=(a,b)=>a.flatMap((x,i)=>x!==b[i]?[i]:[]);
const fails=async(f,re)=>{let e;try{await f()}catch(x){e=x}ok(e,'przeszło');ok(re.test(e.message),'inny błąd: '+e.message)};

const EXPECT={xtd:[[400,800,1600,3200,8200],1],mil:[[800,1600,3200],1],emp:[[12000],0],aimo:[[400,800,1200,1600,16000],4],nyth:[[800,1200,1600,3200,12000],2],pureo:[[400,800,1600,3200,4000],1],kain:[[400,800,1200,1600,16000],1],burst:[[1200],0],kpro:[[400,800,1200,1600,19000],1]};
for(const n in SIMS)test('roccat: '+n+': odczyt wysyła tylko zapytania, a zapis bez zmian niczego nie wysyła',async()=>{
  const[d,r]=mouse(n),was=JSON.stringify(d.st.mem);await r.open();const s=await r.read();eq(await r.battery(),null);
  eq([s.stages,s.active],EXPECT[n]);eq(s.rate,1000);eq(r.caps.profiles,{count:5,active:1});if(s.buttons)eq(s.buttons.length,r.caps.buttons.names.length);
  checkCaps(r.caps,n);checkState(s,r.caps,n);await r.write(structuredClone(s));eq(writes(d),[]);ok(d.sent.every(([,b])=>b[1]===0x80||b[1]===0x90),'obce polecenie');eq(JSON.stringify(d.st.mem),was)});
test('roccat: zmiana DPI i częstotliwości rusza tylko swoje bajty i sumę',async()=>{
  for(const[n,at]of[['xtd',[8,14,19,41]],['aimo',[8,18,26,124,125]],['kain',[9,19,29,61]],['pureo',[8,19,29]],['nyth',[9,10,18,31]]]){
    const[d,r]=mouse(n),s=await r.read(),was=d.st.mem[1][0];s.stages[1]=2000;s.rate=500;await r.write(s);const now=d.st.mem[1][0],c=changed(now,was),sm=SIMS[n].sum[0];
    ok(c.every(i=>at.includes(i)||i===sm||i===sm+1),n+' bajty '+c);ok(at.filter(i=>i<sm).every(i=>c.includes(i)),n+' brakuje zmian: '+c);
    eq(writes(d).map(x=>x[0]),[6],n);eq(d.st.mem[0],SIMS[n].mem(0));const z=await r.read();eq([z.stages[1],z.rate],[2000,500],n)}});
test('roccat: starsza połowa bajtu częstotliwości zostaje (Kone EMP)',async()=>{const[d,r]=mouse('emp'),s=await r.read();s.rate=125;await r.write(s);eq(d.st.mem[1][0][18],0x10)});
test('roccat: przyciski: zwykłe, klawisz, wyłączony i nieznane bez zmian',async()=>{
  const[d,r]=mouse('aimo'),s=await r.read();eq(s.buttons[9],'easy-shift');eq(s.buttons[15],'key:03:04');const was=d.st.mem[1][1];
  s.buttons[7]='key:81:2c';s.buttons[10]='off';s.buttons[13]='vol-up';await r.write(s);const now=d.st.mem[1][1];
  eq(now.slice(24,27),[5,0x14,0x2c]);eq(now.slice(33,36),[6,0,0]);eq(now.slice(42,45),[38,0,0]);eq(changed(now,was),[24,25,26,33,42]);eq(writes(d).map(x=>x[0]),[7])});
test('roccat: przyciski po 4 bajty (Kain) i klawisz z modyfikatorami',async()=>{
  const[d,r]=mouse('kain'),s=await r.read();eq(s.buttons.slice(0,9),['left','right','middle','scroll-up','scroll-down','forward','key:05:4c','dpi-cycle','easy-shift']);
  s.buttons[5]='key:02:04';s.buttons[7]='profile-cycle';await r.write(s);const b=d.st.mem[1][1];eq(b.slice(23,27),[0,4,2,6]);eq(b.slice(31,35),[0,0,1,8]);eq(sum(b.slice(0,67)),b[67]|b[68]<<8)});
test('roccat: usunięcie i dodanie poziomu zachowuje osobne DPI w pionie',async()=>{
  const[d,r]=mouse('mil');let s=await r.read();s.stages=[1600,3200];s.active=1;await r.write(s);let b=d.st.mem[1][0];
  eq(b[6],3);eq(b.slice(7,9),[32,64]);eq(b.slice(13,15),[20,64]);eq(b[12],1);eq(b.slice(29),[3,30],'bajty bez sumy');
  s=await r.read();s.stages.push(5000);await r.write(s);b=d.st.mem[1][0];eq([b[6],b[9],b[15]],[7,100,100])});
test('roccat: poziom wyłączony w środku nie przesuwa pozostałych',async()=>{const[d,r]=mouse('emp');let s=await r.read();s.stages=[800];await r.write(s);const b=d.st.mem[1][0];eq([b[6],b[11],b[16],b[17]],[0x10,7,7,4])});
test('roccat: prostowanie ruchu i opóźnienie kliknięcia',async()=>{
  let[d,r]=mouse('mil'),s=await r.read();eq(s.extra.snap,false);s.extra.snap=true;await r.write(s);eq(d.st.mem[1][0][18],3);
  [d,r]=mouse('kpro');s=await r.read();eq(s.extra.debounce,3);s.extra.debounce=8;s.stages[2]=1250;s.stages[0]=450;await r.write(s);eq(d.st.glob.slice(0,3),[17,13,8]);
  const b=d.st.mem[1][0];eq([b[11],b[21]],[25,20],'różne DPI w pionie');eq([b[7],b[17]],[9,9]);eq(writes(d).map(x=>x[0]),[6,17])});
test('roccat: uszkodzony albo odrzucony zapis jest cofany',async()=>{for(const k of['corrupt','reject']){
  const[d,r]=mouse('xtd'),s=await r.read(),was=JSON.stringify(d.st.mem);s.stages[0]=600;s.buttons[3]='mute';d.st[k]=1;await fails(()=>r.write(s),/Przywróciłem/);eq(JSON.stringify(d.st.mem),was)}});
test('roccat: gdy cofnąć się nie da, błąd mówi o tym',async()=>{const[d,r]=mouse('xtd'),s=await r.read();s.rate=125;d.st.reject=9;await fails(()=>r.write(s),/Nie udało się cofnąć/);await fails(()=>r.write(s),/Najpierw odczytaj/)});
test('roccat: zmiana ustawień poza panelem zatrzymuje zapis',async()=>{const[d,r]=mouse('xtd'),s=await r.read();const b=d.st.mem[1][0];b[12]=3;fin(b,41);s.rate=250;await fails(()=>r.write(s),/zmieniły się/);eq(writes(d),[])});
test('roccat: podejrzane dane są odrzucane',async()=>{
  const bad=async(n,f,re)=>{const[d,r]=mouse(n);f(d.st.mem[1],d.st);await fails(()=>r.read(),re);eq(writes(d),[])};
  await bad('xtd',m=>{m[0][20]^=1},/sumę/);await bad('xtd',m=>{m[1][5]^=1},/sumę/);await bad('xtd',m=>{m[0][6]=0;fin(m[0],41)},/inaczej/);
  await bad('xtd',m=>{m[0][7]=1;fin(m[0],41)},/inaczej/);await bad('mil',m=>{m[0][19]=9},/inaczej/);await bad('burst',m=>{m[0][11]=28;fin(m[0],61)},/inaczej/);
  await bad('mil',m=>{m[0][1]=43},/nieznanym/);await bad('mil',m=>{m[0][2]=3},/nieznanym/);await bad('xtd',(m,st)=>{st.active=9},/profilu/);
  await bad('aimo',m=>{m[1][3]=2},/lewego/)});
test('roccat: układ bez lewego kliknięcia i złe wartości nie wychodzą do myszki',async()=>{
  const[d,r]=mouse('aimo'),s=await r.read(),go=(f,re)=>{const n=structuredClone(s);f(n);return fails(()=>r.write(n),re)};
  await go(n=>{n.buttons[0]='off'},/lewym/);await go(n=>{n.buttons[0]='off';n.buttons[14]='left'},/lewym/);await go(n=>{n.stages[0]=425},/425/);await go(n=>{n.stages[0]=17000},/17000/);
  await go(n=>{n.stages=[]},/liczba/);await go(n=>{n.active=5},/aktywny/);await go(n=>{n.rate=8000},/częstotliwość/);await go(n=>{n.buttons[3]='raw:300000'},/działania/);eq(writes(d),[])});
test('roccat: zmiana profilu',async()=>{for(const n of['xtd','aimo']){const[d,r]=mouse(n);await r.read();await r.useProfile(3);eq(d.st.active,3);eq([...writes(d)[0][1]],n==='xtd'?[3,3]:[4,3,5]);const s=await r.read();eq(r.caps.profiles.active,3);s.rate=125;await r.write(s);eq(d.st.mem[1][0],SIMS[n].mem(1)[0]);await fails(()=>r.useProfile(5),/Nie ma/)}});
test('roccat: interfejs bez raportów ustawień jest pomijany',()=>{ok(!findDriver(new SimDevice(0x1e7d,0x2e22,'x',[],[[4,2]])),'przyjęty')});
}
