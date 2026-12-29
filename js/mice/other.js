'use strict';
/* Pozostałe marki, każda z własnym protokołem: Endgame Gear 8k, Microsoft IntelliMouse, Mars Gaming MM4 i Etekcity Scroll Alpha.
   Wszystkie położenia bajtów liczymy bez numeru raportu. Źródła są przy modelach. */
{
const le16=(b,o)=>b[o]|b[o+1]<<8,hx=n=>hex([n]);
const odd=()=>new Error('Dane z myszki wyglądają inaczej, niż oczekuję. Dla bezpieczeństwa niczego nie zmieniam.');
const inR=(v,R)=>R.some(([a,b,s])=>v>=a&&v<=b&&(v-a)%s===0);
const pickFrom=(v,list,what)=>{if(!list.includes(v))throw new Error('Ta myszka nie przyjmuje takiej wartości: '+what+'.');return v};
const needWrite=m=>{if(!m.write)throw new Error('Tego modelu nie da się jeszcze ustawiać.')};
function checkStages(l,active,C){
  if(!Array.isArray(l)||l.length<(C.min||1)||l.length>C.max||!l.every(v=>inR(v,C.ranges)))throw new Error('Ta myszka nie przyjmuje takich poziomów DPI.');
  if(active!=null&&!(Number.isInteger(active)&&active>=0&&active<l.length))throw new Error('Wybierz poziom startowy z listy.')}
/* need: ile pierwszych przycisków liczy się jako zwykłe (rolka nie wystarczy) */
function checkButtons(l,n,need=n){if(!Array.isArray(l)||l.length!==n)throw new Error('Zła liczba przycisków.');if(!l.slice(0,need).includes('left'))throw new Error('Zostaw lewy klik na którymś przycisku.')}

/* Działania: table to {działanie: bajty}, size to długość wpisu. Nieznane zostają jako raw. */
const actions=(table,size,key)=>{const full=a=>[...a,...Array(size-a.length).fill(0)],T=Object.fromEntries(Object.entries(table).map(([a,b])=>[a,full(b)])),R=Object.fromEntries(Object.entries(T).map(([a,b])=>[hex(b),a]));
  return{names:Object.keys(T),dec:b=>R[hex(b)]||key?.dec(b)||'raw:'+hex(b),
    enc(a){
      if(Object.hasOwn(T,a))return T[a];let m=/^raw:((?:[0-9a-f]{2})+)$/.exec(a);if(m&&m[1].length===size*2)return m[1].match(/../g).map(x=>parseInt(x,16));
      m=key&&/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a);if(m&&parseInt(m[2],16))return full(key.enc(parseInt(m[1],16),parseInt(m[2],16)));
      throw new Error('Ta myszka nie obsługuje działania: '+actionName(a))}}};

/* Wysyła zmienione części i sprawdza je odczytem. Gdy coś się nie zgadza, przywraca poprzednie.
   part: {was,want,put(bajty),get(),view(bajty)}, view wybiera bajty do porównania */
async function commit(parts){
  const ch=parts.filter(p=>!same([...p.was],[...p.want])),is=async(p,k)=>{const v=p.view||(x=>x);return same([...v(await p.get())],[...v(p[k])])};let why='';
  try{for(const p of ch){await p.put(p.want);if(!await is(p,'want')){why='Myszka zapisała coś innego, niż wysłano.';break}}if(!why)return}catch(e){why='Zapis się nie udał. '+e.message}
  let back=true;for(const p of ch)try{await p.put(p.was);if(!await is(p,'was'))back=false}catch{back=false}
  throw new Error(why+(back?' Przywróciłem poprzednie ustawienia.':' Nie udało się przywrócić poprzednich ustawień. Odłącz i podłącz myszkę, a potem sprawdź ją.'))}

/* ---- Endgame Gear 8k: 0xA1 to polecenia, 0xA0 to cały blok 1024 bajtów ---- */
const E={rate:5,filter:6,lod:9,snap:0x0a,ripple:0x0b,sync:0x0c,active:0x0d,count:0x0e,stage:0x23,btn:0x37,glass:0x6f,end:0x73};
/* Wpis 5 to przycisk DPI pod spodem. Program producenta nie pozwala go zmieniać, więc go nie pokazujemy. */
const ESLOT=[0,1,2,3,4,6,7],ENAMES=['Lewy','Prawy','Środkowy (rolka)','Boczny przedni','Boczny tylny','Rolka w górę','Rolka w dół'];
const EACT=actions({left:[0,1],right:[0,2],middle:[0,4],back:[0,8],forward:[0,16],'scroll-up':[1,1],'scroll-down':[1,0xff],'dpi-cycle':[9,0xf1],
  play:[0x20,0xcd],next:[0x20,0xb5],prev:[0x20,0xb6],mute:[0x20,0xe2],'vol-up':[0x20,0xe9],'vol-down':[0x20,0xea],off:[0xff,0]},6,
  {dec:b=>b[0]===2&&b[2]&&!b[3]&&!b[4]&&!b[5]?'key:'+hx(b[1])+':'+hx(b[2]):null,enc:(m,k)=>[2,m,k]});
const ERATES=[1000,2000,4000,8000],EDEB=[[0xf1,'GX Speed (najszybciej)'],[0xf0,'GX Safe'],...Array.from({length:26},(_,i)=>[i,'Wyłączony, filtr '+i+' ms'])];
const chk=(key,label,off,bit,note)=>({key,label,note,type:'check',off,bit}),deb=(key,label,slot)=>({key,label,type:'select',options:EDEB,off:E.btn+slot*7+6});
const EX=[chk('sync','Motion Sync',E.sync,0,'Równa odczyt sensora z wysyłaniem do komputera'),chk('snap','Prostowanie linii (angle snapping)',E.snap),chk('slam','Filtr Slamclick',E.filter,1,'Pomija kliknięcia od uderzenia myszką o biurko'),
  deb('debl','Tryb lewego przełącznika',0),deb('debr','Tryb prawego przełącznika',1)];
const EX1=[chk('ripple','Ripple Control (wygładzanie)',E.ripple)],EXJ=chk('jitter','Filtr drgań (motion jitter)',E.filter,0x10);
class Endgame extends MouseDriver{
  constructor(d,m){super(d,m);this.x=[...EX,...m.v2?[]:EX1,...m.jitter?[EXJ]:[]];this.setCaps()}
  setCaps(glass,rate=1000){const m=this.model;
    this.caps={stages:{max:4,min:1,ranges:m.v2?[[10,10000,10],[10000,30000,50]]:[[50,m.max,50]]},buttons:{names:ENAMES,actions:EACT.names,keys:true},extra:this.x.map(({off,bit,...x})=>x)};
    /* W trybie szkła wysokość odrywania ma inne kody, a odświeżanie jest stałe (1000 Hz), więc wtedy ich nie ruszamy. */
    if(!glass){this.caps.rates=ERATES.includes(rate)?ERATES:[rate,...ERATES];this.caps.lod=m.v2?Array.from({length:11},(_,i)=>[i,((7+i)/10).toFixed(1).replace('.',',')+' mm']):[[0,'0,7 mm'],[1,'1 mm'],[2,'2 mm']]}}
  /* Myszka odpowiada raportem 0xA0 albo 0xA1, czasem z numerem na początku. Pierwszy bajt: 1 gotowe, 3 zajęta. */
  frame(b){if([0,0xa0,0xa1].includes(b[0]))b=b.slice(1);if(b[0]!==1||b.length<1015)return null;this.short=b.length<1039;const o=new Uint8Array(1024);o.set(b.slice(15,1039));return o}
  async load(){let seen=false,err;
    for(let r=0;r<3;r++){
      await this.hid.setFeature(0xa1,[0x12],63);await wait(80);
      for(let t=0;t<4;t++){for(const id of[0xa0,0xa1])try{const b=this.frame(await this.hid.getFeature(id));if(b){seen=true;if(this.parse(b))return b}}catch(e){err=e}await wait(60)}}
    throw seen?odd():err||new Error('Myszka nie oddała ustawień. Odłącz ją, podłącz i spróbuj ponownie.')}
  parse(b){
    const n=b[E.count],R=this.model.v2?[10,30000]:[50,this.model.max],rate=8000/b[E.rate],stages=[];
    if(n<1||n>4||b[E.active]>3||![125,250,500,1000,2000,4000,8000].includes(rate))return null;
    for(let i=0;i<4;i++){const o=E.stage+i*5,x=le16(b,o+1),y=le16(b,o+3);if(b[o]>1||i<n&&[x,y].some(v=>v<R[0]||v>R[1]))return null;if(i<n)stages.push(x)}
    const buttons=ESLOT.map(s=>EACT.dec(b.slice(E.btn+s*7,E.btn+s*7+6)));if(!buttons.slice(0,5).includes('left'))return null;
    return{stages,active:Math.min(b[E.active],n-1),lod:b[E.lod],rate,buttons,extra:Object.fromEntries(this.x.map(x=>[x.key,x.type==='select'?b[x.off]:x.bit?!!(b[x.off]&x.bit):b[x.off]===1]))}}
  async read(){const b=await this.load();const s=this.parse(b);this.setCaps(this.model.glass&&b[E.glass]===1,s.rate);if(this.caps.lod&&!this.caps.lod.some(x=>x[0]===s.lod))throw odd();return this.state=s}
  patch(b,s,n){
    const o=b.slice(),c=this.caps;
    if(!same(s.stages,n.stages)||s.active!==n.active){checkStages(n.stages,n.active,c.stages);
      n.stages.forEach((v,i)=>{if(v===s.stages[i])return;const p=E.stage+i*5;o.set([0,v&255,v>>8,v&255,v>>8],p)});
      if(n.stages.length!==s.stages.length)o[E.count]=n.stages.length;if(n.stages.length!==s.stages.length||n.active!==s.active)o[E.active]=n.active??0}
    if(c.rates&&n.rate!==s.rate)o[E.rate]=8000/pickFrom(n.rate,c.rates,'odświeżanie');
    if(c.lod&&n.lod!==s.lod)o[E.lod]=pickFrom(n.lod,c.lod.map(x=>x[0]),'wysokość odrywania');
    if(!same(s.buttons,n.buttons)){checkButtons(n.buttons,7,5);n.buttons.forEach((a,i)=>{if(a!==s.buttons[i])o.set(EACT.enc(a),E.btn+ESLOT[i]*7)})}
    for(const x of this.x){const v=n.extra?.[x.key];if(v===undefined||v===s.extra[x.key])continue;
      if(x.type==='select')o[x.off]=pickFrom(v,EDEB.map(e=>e[0]),x.label);else if(x.bit)o[x.off]=v?o[x.off]|x.bit:o[x.off]&~x.bit;else o[x.off]=v?1:0}
    if(!this.model.v2&&o[E.rate]===1&&o[E.sync]===1&&!(b[E.rate]===1&&b[E.sync]===1))throw new Error('Motion Sync nie działa przy 8000 Hz. Wybierz 4000 Hz albo wyłącz Motion Sync.');
    return o}
  async write(next){
    needWrite(this.model);const s=this.state||await this.read();if(same(s,next))return;
    const was=await this.load(),want=this.patch(was,s,next);
    if(this.short)throw new Error('Myszka podała ustawienia bez końcówki, więc nic nie zapisuję, żeby jej nie wyzerować.');
    await commit([{was,want,view:b=>b.slice(5,E.end),get:()=>this.load(),put:async b=>{await this.hid.setFeature(0xa0,[0x11,...Array(14).fill(0),...b],1040);await wait(300)}}]);
    this.state=this.parse(want)}
}
const EGG='qsxcv/UnofficialEGGWebConfig (AGPL-3.0, tylko opis protokołu)';
addMouseDriver({id:'endgame',brand:'Endgame Gear',vendorIds:[0x3367],models:{
    '3367:1964':{name:'OP1 8k',write:true,max:26000,jitter:true,source:'isleap9/akari-tune (MIT), rm2kdev/OP18K-Mac-Control-Panel (MIT), '+EGG},
    '3367:1966':{name:'XM2 8k',write:true,max:26000,jitter:true,source:EGG},
    '3367:1976':{name:'OP1 8k Purple Frost',write:true,max:30000,glass:true,source:EGG},
    '3367:1978':{name:'OP1 8k v2',write:true,v2:true,glass:true,source:'Betlund/opengear (MIT), '+EGG},
    '3367:1980':{name:'XM2 8k v2',write:true,v2:true,glass:true,source:'lvlanson/Endgame-Gear-XM2-8k-v2-Linux-Configurator (tylko opis protokołu), '+EGG}},
  usable:d=>hasFeature(d,0xa0)&&hasFeature(d,0xa1),create:(d,m)=>new Endgame(d,m)});

/* ---- Microsoft IntelliMouse: raport 0x24 ustawia i pyta, odpowiedź ma numer 0x27 ----
   Otwarte programy pobierają odpowiedź przez GET_REPORT, czego strona nie może zrobić. Czekamy więc chwilę, czy myszka
   wyśle ją sama. Gdy nie wyśle, pole jest w blind i idzie do myszki dopiero, gdy ktoś je ustawi. */
const u16={dec:b=>le16(b,0),enc:v=>[v&255,v>>8],n:2},one=map=>({dec:b=>map.find(x=>x[0]===b[0])?.[1],enc:v=>[map.find(x=>x[1]===v)[0]],n:1});
const PRO={len:72,ranges:[[200,16000,50]],props:{stages:{set:0x96,get:0x97,...u16},rate:{set:0x83,get:0x84,...one([[2,125],[1,500],[0,1000]])},lod:{set:0xb8,get:0xb6,...one([[0,2],[1,3]])}}};
const CLASSIC_IM={len:31,ranges:[[400,3200,200]],props:{stages:{set:0x96,get:0x97,dec:b=>le16(b,1),enc:v=>[0,v&255,v>>8],n:3}}};
class Intelli extends MouseDriver{
  constructor(d,m){super(d,m);this.k=m.kind;this.caps={stages:{max:1,min:1,fixed:true,ranges:this.k.ranges}};if(this.k.props.rate)Object.assign(this.caps,{rates:[125,500,1000],lod:[[2,'2 mm'],[3,'3 mm']]})}
  ask(p){return this.hid.run(async()=>{let on,t;
    try{return await new Promise((ok,no)=>{
      on=e=>{const b=bytesOf(e);if(e.reportId===0x27&&b[0]===p.get&&b[2]>=p.n&&b.length>=3+p.n)ok(p.dec(b.slice(3)))};
      this.d.addEventListener('inputreport',on);t=setTimeout(()=>ok(null),300);this.d.sendFeatureReport(0x24,this.hid.pad('featureReports',0x24,[p.get,1],this.k.len)).catch(no)})}
    finally{clearTimeout(t);this.d.removeEventListener('inputreport',on);await wait(50)}})}
  allowed(k,v){return k==='stages'?inR(v,this.k.ranges):k==='rate'?this.caps.rates.includes(v):this.caps.lod.some(x=>x[0]===v)}
  async read(){
    const s={},blind=[];let silent=false;
    for(const[k,p]of Object.entries(this.k.props)){const v=silent?null:await this.ask(p);if(v===null){if(!blind.length&&k==='stages')silent=true;blind.push(k);s[k]=null;continue}
      if(!this.allowed(k,v))throw odd();s[k]=k==='stages'?[v]:v}
    if(blind.length)this.caps.blind=blind;else delete this.caps.blind;return this.state=s}
  async put(p,v){const b=p.enc(v);await this.hid.setFeature(0x24,[p.set,b.length,...b],this.k.len);await wait(50)}
  async write(next){
    needWrite(this.model);const s=this.state||await this.read(),val=(x,k)=>k==='stages'?x.stages?.[0]:x[k],ch=[];
    if(next.stages)checkStages(next.stages,null,this.caps.stages);
    for(const[k,p]of Object.entries(this.k.props)){const v=val(next,k),was=val(s,k);if(v==null||v===was)continue;if(!this.allowed(k,v))throw new Error('Ta myszka nie przyjmuje takiej wartości.');ch.push({p,v,was})}
    await commit(ch.filter(c=>c.was!=null).map(({p,v,was})=>({was:[was],want:[v],put:b=>this.put(p,b[0]),get:async()=>[await this.ask(p)]})));
    for(const{p,v,was}of ch)if(was==null)await this.put(p,v)}
}
const IM='madsl/Pro-IntelliMouse-Control-Panel (MIT)';
addMouseDriver({id:'intellimouse',brand:'Microsoft',vendorIds:[0x045e],models:{
    '045e:082a':{name:'Pro IntelliMouse',write:true,kind:PRO,source:IM+', badcel/Maus (MIT), lucianofedericopereira/nimouse (MIT)'},
    '045e:0823':{name:'Classic IntelliMouse',write:true,kind:CLASSIC_IM,source:IM}},
  usable:d=>hasFeature(d,0x24),create:(d,m)=>new Intelli(d,m)});

/* ---- Mars Gaming MM4 (Holtek): polecenie [2 zapis | 3 odczyt, strona, profil, długość, 0, fa, fa], dane od bajtu 7 ---- */
const MR=0x4f,MB=0x90,MN=19;
const MACT=actions({left:[1],right:[2],middle:[3],back:[4],forward:[5],'dpi-cycle':[8],'dpi-down':[9],'dpi-up':[0x0a],'profile-cycle':[0x0d],off:[0x0e]},4,
  {dec:b=>b[0]===0x0f&&b[2]&&!b[3]?'key:'+hx(b[1])+':'+hx(b[2]):b[0]===0x10&&!b[1]&&b[2]&&!b[3]?'key:00:'+hx(b[2]):null,enc:(m,k)=>[0x0f,m,k]});
class Mars extends MouseDriver{
  constructor(d,m){super(d,m);this.caps={stages:{max:5,min:1,fixed:true,ranges:[[50,16400,50]]},rates:[125,250,500,1000],buttons:{names:Array.from({length:MN},(_,i)=>'Przycisk '+(i+1)),actions:MACT.names,keys:true},profiles:{count:5,active:null}}}
  cmd(op,page,prof,len,data=[]){return[op,page,prof,len,0,0xfa,0xfa,...data]}
  ask(page,prof,len,readId){return this.hid.featureQuery(2,this.cmd(3,page,prof,len),{len:15,readId,delay:20})}
  async profile(){const p=(await this.ask(0x43,0,1,2))[7];if(!(p<5))throw odd();return p}
  async rateOf(p){return(await this.ask(0x48|p,0,1,2)).slice(7,8)}
  async block(page,p,len,id,size){const b=(await this.ask(page,p,len,id)).slice(0,size);if(b.length<size||b[1]!==page||b[2]!==p)throw odd();return b}
  res(p){return this.block(MR,p,0x2a,3,63)}
  btns(p){return this.block(MB,p,0x4d,4,1023)}
  parse(r,rt,b){
    const src=[],stages=[],n=r[7];if(n<1||n>6||![1,2,4,8].includes(rt[0]))throw odd();
    for(let i=0;i<Math.min(n,5);i++){const o=9+i*8;if(r[o]>1)throw odd();if(!r[o])continue;const v=le16(r,o+1)*50;if(v<50||v>16400)throw odd();src.push(i);stages.push(v)}
    const buttons=Array.from({length:MN},(_,i)=>MACT.dec(b.slice(8+i*4,12+i*4)));if(!stages.length||!buttons.includes('left'))throw odd();
    this.src=src;return{stages,active:Math.max(0,src.indexOf(r[8])),rate:1000/rt[0],buttons}}
  async raw(p){return[await this.res(p),await this.rateOf(p),await this.btns(p)]}
  async read(){const p=await this.profile(),s=this.parse(...await this.raw(p));this.caps.stages.max=s.stages.length;this.caps.profiles.active=p;return this.state=s}
  async write(next){
    needWrite(this.model);const s=this.state||await this.read(),p=this.caps.profiles.active;if(same(s,next))return;
    if(!same(s.stages,next.stages)||s.active!==next.active){checkStages(next.stages,next.active,this.caps.stages);if(next.stages.length!==s.stages.length)throw new Error('Liczby poziomów DPI nie da się tu zmienić.')}
    if(next.rate!==s.rate)pickFrom(next.rate,this.caps.rates,'odświeżanie');checkButtons(next.buttons,MN);
    if(await this.profile()!==p)throw new Error('Myszka ma teraz włączony inny profil. Odczytaj ją ponownie.');
    const src=this.src,[r,rt,b]=await this.raw(p),r2=r.slice(),b2=b.slice();if(!same(this.parse(r,rt,b).stages.length,s.stages.length)||!same(src,this.src))throw odd();
    next.stages.forEach((v,i)=>{if(v===s.stages[i])return;const o=9+src[i]*8,c=v/50;r2.set([c&255,c>>8,c&255,c>>8],o+1)});if(next.active!==s.active)r2[8]=src[next.active];
    next.buttons.forEach((a,i)=>{if(a!==s.buttons[i])b2.set(MACT.enc(a),8+i*4)});
    /* W zapisie całego bloku zmienia się tylko nagłówek: 2 zamiast 3 i dwa bajty fa. */
    const send=id=>async x=>{const o=x.slice();o[0]=2;o[5]=o[6]=0xfa;await this.hid.setFeature(id,o,x.length);await wait(50)},data=x=>x.slice(7);
    await commit([{was:r,want:r2,put:send(3),get:()=>this.res(p),view:data},
      {was:rt,want:next.rate===s.rate?rt:[1000/next.rate],put:async v=>{await this.hid.setFeature(2,this.cmd(2,0x48|p,0,1,v),15);await wait(50)},get:()=>this.rateOf(p)},
      {was:b,want:b2,put:send(4),get:()=>this.btns(p),view:data}]);
    this.state=structuredClone(next)}
  async useProfile(i){needWrite(this.model);if(!(Number.isInteger(i)&&i>=0&&i<5))throw new Error('Nie ma takiego profilu.');
    await this.hid.setFeature(2,this.cmd(2,0x43,0,1,[i]),15);await wait(50);if(await this.profile()!==i)throw new Error('Myszka nie zmieniła profilu.');this.caps.profiles.active=i}
}
addMouseDriver({id:'marsgaming',brand:'Mars Gaming',vendorIds:[0x04d9],models:{'04d9:fa58':{name:'MM4',write:true,source:'libratbag src/driver-marsgaming (MIT)'}},
  usable:d=>[2,3,4].every(id=>hasFeature(d,id)),create:(d,m)=>new Mars(d,m)});

/* ---- Etekcity Scroll Alpha: raport 4 wybiera profil i część (0x10 ustawienia, 0x20 przyciski), raporty 6 i 7 ją czytają albo zapisują ---- */
/* Kody 7 i 8 to boczne przyciski, ale źródło podaje je sprzecznie. Zostają jako raw, a wybrać można pewne 36 i 37 (klawisze przeglądarki). */
const TACT=actions({left:[1],right:[2],middle:[3],double:[4],off:[6],'scroll-up':[9],'scroll-down':[10],'scroll-left':[11],'scroll-right':[12],'dpi-cycle':[13],'dpi-up':[14],'dpi-down':[15],
  'profile-cycle':[18],'profile-up':[19],'profile-down':[20],prev:[26],next:[27],play:[28],stop:[29],mute:[30],'vol-up':[31],'vol-down':[32],forward:[36],back:[37]},1);
const TN=11,tslot=i=>2+(i<8?i:i+5)*3,TRATES=[125,250,500,1000];
class Etekcity extends MouseDriver{
  constructor(d,m){super(d,m);this.caps={stages:{max:6,min:1,fixed:true,ranges:[[50,8200,50]]},rates:TRATES,buttons:{names:Array.from({length:TN},(_,i)=>'Przycisk '+(i+1)),actions:TACT.names},profiles:{count:5,active:null}}}
  async profile(){const p=(await this.hid.getFeature(5))[1];if(!(p<5))throw odd();return p}
  async sel(p,part){await this.hid.setFeature(4,[p,part],2);await wait(100)}
  async get(p,part,id,size){await this.sel(p,part);const b=(await this.hid.getFeature(id)).slice(0,size);if(b.length<size||b[1]!==p)throw odd();return b}
  async put(p,part,id,b){await this.sel(p,part);await this.hid.setFeature(id,b,b.length);await wait(100)}
  set6(p){return this.get(p,0x10,6,39)}
  set7(p){return this.get(p,0x20,7,49)}
  parse(a,b){
    const src=[0,1,2,3,4,5].filter(i=>a[4]>>i&1),stages=src.map(i=>a[5+i]*50),rate=TRATES[a[25]],buttons=Array.from({length:TN},(_,i)=>TACT.dec([b[tslot(i)]]));
    if(!stages.length||stages.some(v=>v<50||v>8200)||!rate||a[17]>5||!buttons.includes('left'))throw odd();
    this.src=src;return{stages,active:Math.max(0,src.indexOf(a[17])),rate,buttons}}
  async read(){const p=await this.profile(),s=this.parse(await this.set6(p),await this.set7(p));this.caps.stages.max=s.stages.length;this.caps.profiles.active=p;return this.state=s}
  async write(next){
    needWrite(this.model);const s=this.state||await this.read(),p=this.caps.profiles.active;if(same(s,next))return;
    if(!same(s.stages,next.stages)||s.active!==next.active){checkStages(next.stages,next.active,this.caps.stages);if(next.stages.length!==s.stages.length)throw new Error('Liczby poziomów DPI nie da się tu zmienić.')}
    if(next.rate!==s.rate)pickFrom(next.rate,TRATES,'odświeżanie');checkButtons(next.buttons,TN);
    if(await this.profile()!==p)throw new Error('Myszka ma teraz włączony inny profil. Odczytaj ją ponownie.');
    const src=this.src,a=await this.set6(p),b=await this.set7(p),a2=a.slice(),b2=b.slice();this.parse(a,b);if(!same(src,this.src))throw odd();
    next.stages.forEach((v,i)=>{if(v!==s.stages[i])a2[5+src[i]]=a2[11+src[i]]=v/50});if(next.active!==s.active)a2[17]=src[next.active];if(next.rate!==s.rate)a2[25]=TRATES.indexOf(next.rate);
    next.buttons.forEach((x,i)=>{if(x!==s.buttons[i])b2[tslot(i)]=TACT.enc(x)[0]});
    await commit([{was:a,want:a2,put:x=>this.put(p,0x10,6,x),get:()=>this.set6(p)},{was:b,want:b2,put:x=>this.put(p,0x20,7,x),get:()=>this.set7(p)}]);
    this.state=structuredClone(next)}
  async useProfile(i){needWrite(this.model);if(!(Number.isInteger(i)&&i>=0&&i<5))throw new Error('Nie ma takiego profilu.');
    await this.hid.setFeature(5,[3,i],2);await wait(100);if(await this.profile()!==i)throw new Error('Myszka nie zmieniła profilu.');this.caps.profiles.active=i}
}
addMouseDriver({id:'etekcity',brand:'Etekcity',vendorIds:[0x1ea7],models:{'1ea7:4011':{name:'Scroll Alpha',write:true,source:'libratbag src/driver-etekcity.c (MIT)'}},
  usable:d=>[4,5,6,7].every(id=>hasFeature(d,id)),create:(d,m)=>new Etekcity(d,m)});
}
