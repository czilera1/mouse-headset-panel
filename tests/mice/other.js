'use strict';
{
const mk=async(d)=>{const{D,model}=findDriver(d),r=D.create(d,model);await r.open();return r};
const edit=(s,f)=>{const n=structuredClone(s);f(n);return n};
const diffAt=(a,b)=>[...a].flatMap((x,i)=>x!==b[i]?[i]:[]);

/* ---- Endgame Gear 8k. Dane startowe jak w zrzucie z myszki (akari-tune) i ustawieniach fabrycznych (opengear). ---- */
const eggBlob=()=>{const b=new Uint8Array(1024);b.set([0,0,0,0,0,1,0,0,0,1,0,0,0,2,1,0xff,0xff,0,1,1,0,0,0xff,1,2]);
  b.set([0,0x40,6,0x40,6,0,0x20,3,0x20,3,0,0x40,6,0x40,6,0,0x80,0x0c,0x80,0x0c],0x23);
  b.set([0,1,0,0,0,0,0xf1,0,2,0,0,0,0,0xf1,0,4,0,0,0,0,8,0,0x10,0,0,0,0,8,0,8,0,0,0,0,8,9,0xf1,0,0,0,0,8,1,1,0,0,0,0,8,1,0xff,0,0,0,0,8],0x37);b[900]=0x5a;return b};
const EV={usagePage:0xff01,usage:2};
function egg(pid=0x1964,{short=0,busy=0,as=0}={}){
  const d=new SimDevice(0x3367,pid,'Endgame',[],[[0xa1,63],[0xa0,1040]],EV);d.mem=eggBlob();d.loaded=false;d.corrupt=0;d.stores=0;
  d.featureIn=(id,b)=>{if(id===0xa1&&b[0]===0x12){d.loaded=true;d.busy=busy}else if(id===0xa0&&b[0]===0x11){d.stores++;d.mem=b.slice(15,1039);if(d.corrupt){d.corrupt--;d.mem[0x24]^=0x55}d.loaded=false}else throw new Error('nieznane polecenie')};
  d.featureOut=id=>{if(!d.loaded)return[1,...Array(62).fill(0)];if(d.busy){d.busy--;return[3,...Array(1039).fill(0)]}
    return[...as?[as]:[],1,...Array(14).fill(0),...d.mem].slice(0,1040-short)};
  return d}
const stores=d=>d.sent.filter(([id])=>id===0xa0);
test('other: Endgame Gear czyta ustawienia samymi zapytaniami',async()=>{const d=egg(),r=await mk(d),s=await r.read();
  eq([s.stages,s.active,s.rate,s.lod],[[1600],0,8000,1]);eq(s.buttons,['left','right','middle','forward','back','scroll-up','scroll-down']);
  eq(s.extra,{sync:false,snap:false,slam:false,debl:0xf1,debr:0xf1,ripple:false,jitter:false});checkCaps(r.caps);checkState(s,r.caps);ok(d.sent.every(([id,b])=>id===0xa1&&b[0]===0x12),'coś poza odczytem')});
test('other: Endgame Gear znosi zajętą myszkę, inny numer raportu i krótszą odpowiedź',async()=>{for(const o of[{busy:2},{as:0xa1},{as:0xa0},{short:3}])eq((await(await mk(egg(0x1978,o))).read()).stages,[1600],JSON.stringify(o))});
test('other: Endgame Gear bez końcówki danych nie jest zapisywana',async()=>{const d=egg(0x1978,{short:3}),r=await mk(d);await r.read();await rejects(()=>r.write(edit(r.state,n=>n.rate=2000)),/końcówki/);eq(stores(d).length,0)});
test('other: Endgame Gear bez zmian niczego nie zapisuje',async()=>{const d=egg(),r=await mk(d),s=await r.read();await r.write(structuredClone(s));eq(stores(d).length,0)});
test('other: Endgame Gear zmienia tylko bajty zmienionego pola',async()=>{
  for(const[f,at]of[[n=>n.stages[0]=800,[0x24,0x25,0x26,0x27]],[n=>n.rate=1000,[5]],[n=>n.lod=2,[9]],[n=>n.extra.slam=true,[6]],[n=>n.extra.debr=4,[0x44]],[n=>n.buttons[4]='key:01:06',[0x53,0x54,0x55]],[n=>n.buttons[2]='off',[0x45,0x46]]]){
    const d=egg(),was=d.mem.slice(),r=await mk(d);await r.read();await r.write(edit(r.state,f));eq(diffAt(was,d.mem),at);eq(stores(d).length,1);eq([...stores(d)[0][1].slice(0,15)],[0x11,...Array(14).fill(0)])}});
test('other: Endgame Gear dodaje poziomy i ustawia startowy',async()=>{const d=egg(),r=await mk(d);await r.read();await r.write(edit(r.state,n=>{n.stages=[400,800,3200];n.active=1}));eq([d.mem[0x0d],d.mem[0x0e]],[1,3]);const s=await r.read();eq([s.stages,s.active],[[400,800,3200],1])});
test('other: Endgame Gear cofa uszkodzony zapis',async()=>{const d=egg(),was=hex(d.mem),r=await mk(d);await r.read();d.corrupt=1;await rejects(()=>r.write(edit(r.state,n=>n.rate=2000)),/Przywróciłem/);eq(hex(d.mem),was);
  d.corrupt=9;await rejects(()=>r.write(edit(r.state,n=>n.rate=2000)),/Nie udało się przywrócić/)});
test('other: Endgame Gear odrzuca dziwne dane i niczego nie wysyła',async()=>{for(const f of[m=>m[0x0e]=9,m=>m[5]=3,m=>m.set([1,0],0x24),m=>m.fill(0xff),m=>m[0x38]=4]){const d=egg();f(d.mem);const r=await mk(d);await rejects(()=>r.read(),/inaczej/);eq(stores(d).length,0)}});
test('other: Endgame Gear odmawia złych ustawień',async()=>{const d=egg(),r=await mk(d);await r.read();
  for(const[f,re]of[[n=>n.buttons[0]='right',/lewy klik/],[n=>{n.buttons[0]='right';n.buttons[5]='left'},/lewy klik/],[n=>n.stages=[60],/DPI/],[n=>n.stages=[26050],/DPI/],[n=>n.stages=[],/DPI/],[n=>n.rate=3000,/odświeżanie/],[n=>n.buttons[1]='double',/nie obsługuje/],[n=>n.extra.sync=true,/Motion Sync/]])await rejects(()=>r.write(edit(r.state,f)),re);eq(stores(d).length,0)});
test('other: Endgame Gear v2 ma własne zakresy, a tryb szkła ukrywa wysokość odrywania',async()=>{const d=egg(0x1978),r=await mk(d);await r.read();eq(r.caps.lod.length,11);eq(r.caps.lod[3],[3,'1,0 mm']);
  await r.write(edit(r.state,n=>{n.stages=[810];n.extra.sync=true}));eq((await r.read()).stages,[810]);d.mem[0x6f]=1;checkState(await r.read(),r.caps);ok(!r.caps.lod&&!r.caps.rates,'pola w trybie szkła')});
test('other: Endgame Gear pokazuje 0,7 mm i zapisane 500 Hz, a nieznaną wysokość odrzuca',async()=>{const d=egg();d.mem[9]=0;d.mem[5]=0x10;const r=await mk(d),s=await r.read();eq([s.lod,s.rate],[0,500]);checkCaps(r.caps);checkState(s,r.caps);ok(r.caps.rates.includes(500),'500 Hz');eq(r.caps.lod[0],[0,'0,7 mm']);d.mem[9]=7;await rejects(()=>r.read(),/inaczej/)});
test('other: Endgame Gear w panelu: zmiana DPI trafia do myszki',()=>{const d=egg();return app([d],async({g,fire})=>{
  await until(()=>!g('mbody').hidden&&!g('mcon').disabled,'myszka');eq(g('mh').textContent,'OP1 8k');fire(g('mgen').querySelector('input[type=number]'),'1200');g('gsave').click();await until(()=>/Zapisano/.test(g('mmsg').textContent),'zapis: '+g('mmsg').textContent);eq(d.mem[0x24]|d.mem[0x25]<<8,1200)})});

/* ---- Microsoft IntelliMouse ---- */
function im(pid=0x082a,{talk=true}={}){
  const pro=pid===0x082a,d=new SimDevice(0x045e,pid,'IntelliMouse',[],[[0x24,pro?72:31]],pro?{usagePage:0xff07,usage:0x212}:{usagePage:12,usage:1});
  d.v=pro?{0x96:[0x40,6],0x83:[0],0xb8:[1]}:{0x96:[0,0x40,6]};d.corrupt=0;const set={0x97:0x96,0x84:0x83,0xb6:0xb8};
  d.featureIn=(id,b)=>{const[c,n]=b;if(d.v[c]){d.v[c]=[...b.slice(2,2+n)];if(d.corrupt){d.corrupt--;d.v[c][0]^=2}}else if(set[c]){const x=d.v[set[c]];if(talk)d.emit(0x27,[c,0,x.length,...x,...Array(pro?35:27).fill(0)])}else throw new Error('nieznane polecenie')};return d}
const sets=d=>d.sent.filter(([,b])=>[0x96,0x83,0xb8].includes(b[0])).map(([,b])=>hex(b).replace(/(00)+$/,''));
test('other: IntelliMouse czyta, gdy myszka odpowiada, i pyta tylko o odczyt',async()=>{const d=im(),r=await mk(d),s=await r.read();eq(s,{stages:[1600],rate:1000,lod:3});checkCaps(r.caps);checkState(s,r.caps);eq(sets(d),[]);
  await r.write(structuredClone(s));eq(sets(d),[]);await r.write(edit(s,n=>n.rate=500));eq(sets(d),['830101']);
  const c=await mk(im(0x0823));eq(await c.read(),{stages:[1600]});await c.write({stages:[800]});eq(sets(c.d),['96030020 03'.replace(' ','')])});
test('other: IntelliMouse bez odpowiedzi: pola nieznane, zapis tylko tego, co wybrano',async()=>{const d=im(0x082a,{talk:false}),r=await mk(d),s=await r.read();eq(r.caps.blind,['stages','rate','lod']);checkCaps(r.caps);checkState(s,r.caps);eq(d.sent.length,1,'pytania');
  await r.write(structuredClone(s));eq(sets(d),[]);await r.write(edit(s,n=>n.stages=[800]));eq(sets(d),['96022003']);eq(d.sent.at(-1)[1].length,72)});
test('other: IntelliMouse cofa zły zapis i odrzuca złe wartości',async()=>{const d=im(),r=await mk(d);await r.read();d.corrupt=1;await rejects(()=>r.write(edit(r.state,n=>n.stages=[800])),/Przywróciłem/);eq(d.v[0x96],[0x40,6]);
  const k=sets(d).length;await rejects(()=>r.write(edit(r.state,n=>n.stages=[825])),/DPI/);await rejects(()=>r.write(edit(r.state,n=>n.rate=250)),/wartości/);eq(sets(d).length,k);
  const x=im();x.v[0x83]=[7];await rejects(async()=>(await mk(x)).read(),/inaczej/)});

/* ---- Mars Gaming MM4 ---- */
function mars(){
  const d=new SimDevice(0x04d9,0xfa58,'MM4',[],[[2,15],[3,63],[4,1023]],{usagePage:0xffa0,usage:1});d.cur=1;d.rate=[1,1,2,8,1];d.corrupt=0;let q=null;
  d.res=[0,1,2,3,4].map(p=>{const b=new Uint8Array(63);b.set([3,0x4f,p,0x2a,0,0,0,5,1]);[800,1600,3200,6400,16000].forEach((v,i)=>{const c=v/50;b.set([i<4?1:0,c&255,c>>8,c&255,c>>8,(1<<i)-1],9+i*8)});return b});
  d.btn=[0,1,2,3,4].map(p=>{const b=new Uint8Array(1023);b.set([3,0x90,p,0x4d,0,0,0,19]);for(let i=0;i<19;i++)b.set([[1],[2],[3],[4],[5],[0x0f,1,6],[0x10,0,4],[0x11,2,9],[0x0e,0xe9]][i]||[0x0e],8+i*4);return b});
  d.featureIn=(id,b)=>{const[op,page,p]=b;if(b[5]!==0xfa||b[6]!==0xfa)throw new Error('zły nagłówek');if(op===3){q=[page,p];return}if(op!==2)throw new Error('nieznane polecenie');
    if(id===2&&page===0x43)d.cur=b[7];else if(id===2&&(page>=0x48&&page<=0x4c))d.rate[page&7]=b[7];else if(id===3||id===4){const x=b.slice();x[0]=3;x[5]=x[6]=0;if(d.corrupt){d.corrupt--;x[10]^=1}d[id===3?'res':'btn'][p]=x}else throw new Error('nieznany zapis')};
  d.featureOut=id=>{const[page,p]=q,one=v=>[3,page,p,1,0,0,0,v,...Array(7).fill(0)];return page===0x43?one(d.cur):(page>=0x48&&page<=0x4c)?one(d.rate[page&7]):id===3&&page===0x4f?d.res[p]:id===4&&page===0x90?d.btn[p]:null};
  return d}
const writes=d=>d.sent.filter(([,b])=>b[0]===2);
test('other: Mars Gaming czyta aktywny profil samymi zapytaniami',async()=>{const d=mars(),r=await mk(d),s=await r.read();eq([s.stages,s.active,s.rate,r.caps.profiles.active],[[800,1600,3200,6400],1,1000,1]);
  eq(s.buttons.slice(0,10),['left','right','middle','back','forward','key:01:06','key:00:04','raw:11020900','raw:0ee90000','off']);checkCaps(r.caps);checkState(s,r.caps);eq(writes(d).length,0);await r.write(structuredClone(s));eq(writes(d).length,0)});
test('other: Mars Gaming zmienia tylko bajty zmienionego pola',async()=>{
  for(const[f,res,btn,rate]of[[n=>n.stages[2]=20*50,[26,28],[],1],[n=>n.active=3,[8],[],1],[n=>n.buttons[2]='dpi-cycle',[],[16],1],[n=>n.rate=500,[],[],2]]){const d=mars(),a=d.res[1].slice(),b=d.btn[1].slice(),r=await mk(d);await r.read();await r.write(edit(r.state,f));
    eq(diffAt(a,d.res[1]),res);eq(diffAt(b,d.btn[1]),btn);eq(d.rate,[1,rate,2,8,1]);eq(writes(d).length,1)}});
test('other: Mars Gaming cofa uszkodzony zapis i włącza profil',async()=>{const d=mars(),was=hex(d.res[1]),r=await mk(d);await r.read();d.corrupt=1;await rejects(()=>r.write(edit(r.state,n=>n.stages[0]=400)),/Przywróciłem/);eq(hex(d.res[1]),was);
  await r.useProfile(3);eq(d.cur,3);eq((await r.read()).rate,125);d.cur=0;await rejects(()=>r.write(edit(r.state,n=>n.rate=500)),/inny profil/)});
test('other: Mars Gaming odrzuca dziwne dane i układ bez lewego kliknięcia',async()=>{for(const f of[d=>d.cur=9,d=>d.res[1][1]=0,d=>d.res[1][10]=0,d=>d.rate[1]=0,d=>d.btn[1][8]=2]){const d=mars();f(d);await rejects(async()=>(await mk(d)).read(),/inaczej/)}
  const d=mars(),r=await mk(d);await r.read();await rejects(()=>r.write(edit(r.state,n=>n.buttons[0]='off')),/lewy klik/);await rejects(()=>r.write(edit(r.state,n=>n.stages[0]=825)),/DPI/);eq(writes(d).length,0)});

/* ---- Etekcity Scroll Alpha ---- */
function etek(){
  const d=new SimDevice(0x1ea7,0x4011,'Scroll Alpha',[],[[4,2],[5,2],[6,39],[7,49]],{usagePage:0xff00,usage:1});d.cur=2;d.corrupt=0;let sel=null;
  d.s=[0,1,2,3,4].map(p=>{const b=new Uint8Array(39);b.set([0x28,p,0x0a,0x0a,0b010111]);[8,16,32,64,100,164].forEach((v,i)=>{b[5+i]=v;b[11+i]=v});b[17]=2;b[25]=3;b[30]=1;return b});
  d.k=[0,1,2,3,4].map(p=>{const b=new Uint8Array(49).fill(0x77);b.set([0x32,p]);[1,2,3,7,8,13,16,18].forEach((v,i)=>b[2+i*3]=v);[9,10,6].forEach((v,i)=>b[41+i*3]=v);return b});
  d.featureIn=(id,b)=>{if(id===4)sel=[...b];else if(id===5)d.cur=b[1];else{if(sel?.[1]!==(id===6?0x10:0x20)||sel[0]!==b[1])throw new Error('zła część');const x=b.slice();if(d.corrupt){d.corrupt--;x[5]^=1}d[id===6?'s':'k'][sel[0]]=x}};
  d.featureOut=id=>id===5?[3,d.cur]:id===6&&sel?.[1]===0x10?d.s[sel[0]]:id===7&&sel?.[1]===0x20?d.k[sel[0]]:null;return d}
const ew=d=>d.sent.filter(([id])=>id>4);
test('other: Etekcity czyta aktywny profil samymi zapytaniami',async()=>{const d=etek(),r=await mk(d),s=await r.read();eq([s.stages,s.active,s.rate,r.caps.profiles.active],[[400,800,1600,5000],2,1000,2]);
  eq(s.buttons,['left','right','middle','raw:07','raw:08','dpi-cycle','raw:10','profile-cycle','scroll-up','scroll-down','off']);checkCaps(r.caps);checkState(s,r.caps);eq(ew(d).length,0);await r.write(structuredClone(s));eq(ew(d).length,0)});
test('other: Etekcity zmienia tylko bajty zmienionego pola',async()=>{for(const[f,s,k]of[[n=>n.stages[3]=6000,[9,15],[]],[n=>n.active=3,[17],[]],[n=>n.rate=500,[25],[]],[n=>n.buttons[8]='mute',[],[41]]]){
  const d=etek(),a=d.s[2].slice(),b=d.k[2].slice(),r=await mk(d);await r.read();await r.write(edit(r.state,f));eq(diffAt(a,d.s[2]),s);eq(diffAt(b,d.k[2]),k);eq(ew(d).length,1)}});
test('other: Etekcity cofa uszkodzony zapis, włącza profil i odrzuca złe dane',async()=>{const d=etek(),was=hex(d.s[2]),r=await mk(d);await r.read();d.corrupt=1;await rejects(()=>r.write(edit(r.state,n=>n.rate=500)),/Przywróciłem/);eq(hex(d.s[2]),was);
  const n=ew(d).length;await rejects(()=>r.write(edit(r.state,x=>x.buttons[0]='off')),/lewy klik/);eq(ew(d).length,n);await r.useProfile(0);eq(d.cur,0);
  for(const f of[x=>x.s[2][4]=0,x=>x.s[2][5]=200,x=>x.s[2][1]=4,x=>x.k[2][2]=2,x=>x.cur=7]){const x=etek();f(x);await rejects(async()=>(await mk(x)).read(),/inaczej/);eq(ew(x).length,0)}});
}
