'use strict';
/* ASUS ROG i TUF. Pakiet ma 64 bajty: polecenie (2 bajty), numer pola, dane od bajtu 4. Odpowiedź powtarza polecenie, a ff aa oznacza odmowę albo uśpioną myszkę.
   Odczyt: 12 00 profil, 12 04 ustawienia, 12 05 przyciski, 12 06 wysokość, 12 07 bateria. Zapis: 51 31 ustawienie, 51 21 przycisk, 51 35 wysokość, 50 02 wybór profilu, 50 03 zachowanie w pamięci. */
{
const HZ=[125,250,500,1000,2000,4000,8000],BOOST=HZ.slice(1),STD=HZ.slice(0,4),u16=(b,i)=>b[i]|b[i+1]<<8,le=v=>[v&255,v>>8&255];
/* Miejsca przycisków w pamięci: kod fizycznego przycisku, 0 to miejsce nieużywane. */
const MAP=[0xf0,0xf1,0xf2,0xe4,0xe5,0xe6,0xe8,0xe9],MAP_PUGIO=[0xf0,0xf1,0xf2,0xe4,0xe5,0xe6,0,0xe8,0xe9,0xe1,0xe2],MAP_G2=[0xf0,0xf1,0xf2,0xe4,0xe5,0xe6,0xe7,0xe8,0xe9],
  MAP_SPATHA=[...MAP,0xea,0xeb,0xec,0xed,0xee,0xef],MAP_CHX=[0xf0,0xf1,0xf2,0,0,0xe6,0xe8,0xe9],MAP_CHX2=[0,0,0xea,0xeb,0xec,0xed];
const SRC={0xf0:'Lewy',0xf1:'Prawy',0xf2:'Środkowy (kółko)',0xe4:'Boczny tylny',0xe5:'Boczny przedni',0xe6:'Przycisk DPI',0xe7:'Przycisk celowania (DPI)',0xe8:'Kółko w górę',0xe9:'Kółko w dół',0xe1:'Prawy bok, tylny',0xe2:'Prawy bok, przedni',
  0xea:'Boczny A',0xeb:'Boczny B',0xec:'Boczny C',0xed:'Boczny D',0xee:'Boczny E',0xef:'Boczny F'};
/* Działania: [kod, typ]. Typ 1 to myszka, typ 0 klawiatura i multimedia. */
const ACT={left:[0xf0,1],right:[0xf1,1],middle:[0xf2,1],back:[0xe4,1],forward:[0xe5,1],'scroll-up':[0xe8,1],'scroll-down':[0xe9,1],'dpi-cycle':[0xe6,1],'dpi-shift':[0xe7,1],double:[0xe3,1],
  play:[0xf0,0],stop:[0xf1,0],next:[0xf2,0],prev:[0xf3,0],mute:[0xf4,0],'vol-down':[0xf5,0],'vol-up':[0xf6,0],off:[0,0]};
const NAMED=Object.fromEntries(Object.entries(ACT).map(([k,v])=>[hex(v),k]));NAMED.e101='back';NAMED.e201='forward';NAMED.ff01=NAMED.ff00='off';
const KEY_OK=k=>k>=4&&k<=0x30||k>=0x33&&k<=0x38||k>=0x3a&&k<=0x46||k>=0x49&&k<=0x52||k>=0x59&&k<=0x63||k>=0x68&&k<=0x73;
function action([c,t]){const h=hex([c,t]);if(NAMED[h])return NAMED[h];
  if(!t&&c>=0xe0&&c<=0xe7)return'key:'+hex([1<<c-0xe0])+':00';return!t&&KEY_OK(c)?'key:00:'+hex([c]):'raw:'+h}
/* own to kod samego przycisku: jego fabryczne działanie zawsze wolno przywrócić. */
function bytesFor(a,own,offCode){
  if(a==='off')return offCode;if(ACT[a])return ACT[a];if(a==='raw:'+hex([own,1]))return[own,1];
  const m=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a||'');if(!m)throw new Error('Tego działania nie da się przypisać w myszkach ASUS.');
  const mod=parseInt(m[1],16),k=parseInt(m[2],16);
  if(!k&&mod&&!(mod&mod-1))return[0xe0+Math.log2(mod),0];
  if(mod)throw new Error('Myszki ASUS przyjmują pojedynczy klawisz, bez skrótów z Ctrl, Shift i Alt.');
  if(!KEY_OK(k))throw new Error('Tego klawisza nie da się przypisać w myszkach ASUS.');return[k,0]}

/* Pola modelu:
   p profile (0: źródła różnie podają miejsce numeru profilu, więc bez wyboru), k liczba poziomów DPI, f DPI na jednostkę (0: źródła podają różne, więc DPI ukryte), max, step,
   xy osobne X i Y, col kolory poziomów w pakiecie DPI, cnt liczba poziomów w odpowiedzi o profilu, act pierwszy numer aktywnego poziomu (brak: nie da się przełączyć),
   deb opóźnienie kliknięcia, ang największy obrót czujnika, lod wysokość odrywania, bat 'pct' | 'q' (0-4) | 'carry', map i map2 przyciski, rid numer raportu. */
const L='libratbag (MIT)',P='ratbag-python (MIT)',G='g-helper (GPL, tylko fakty)',W='rogdrv-web (GPL, tylko fakty)',models={};
const add=(ids,name,source,o)=>{for(const id of ids.split(' '))models['0b05:'+id]={name,write:true,source,a:{p:3,k:4,f:50,rates:STD,map:MAP,...o}}};
add('1816','ROG GX860 Buzzard',L,{k:2,max:8200,step:100,deb:1,off:[0xff,1]});
add('1846','ROG Pugio',L+', '+G,{k:2,max:7200,step:100,act:1,map:MAP_PUGIO});
add('1906 1908','ROG Pugio II',P+', '+G,{f:0,deb:1,bat:'q',map:MAP_PUGIO});
add('1845','ROG Gladius II',L+', '+G,{k:2,f:0,deb:1,map:MAP_G2});
add('1877','ROG Gladius II Origin',L+', '+G,{k:2,f:100,max:12000,act:1,deb:1});
add('18cd','ROG Gladius II Origin PNK LTD',L+', '+G,{k:2,f:100,max:12000,act:1,deb:1});
add('18b1','ROG Gladius II Origin COD',G,{p:1,k:2,f:100,max:12000,act:1,deb:1});
add('189e 18a0','ROG Gladius II Wireless',P+', '+G,{k:2,f:100,max:16000,act:1,deb:1,bat:'q'});
add('18dd','ROG Gladius II Core',P+', '+G,{f:100,max:6200,act:1,deb:1});
add('197b','ROG Gladius III',P+', '+G,{p:5,f:0,deb:1});
add('197d 197f','ROG Gladius III Wireless',P+', '+G,{p:5,f:0,deb:1,bat:'pct'});
const AIM={p:5,max:36000,xy:1,col:1,act:1,deb:1,ang:20,bat:'pct'},G3A=['ROG Gladius III Wireless AimPoint',W+', '+P+', '+G,AIM],KA=['ROG Keris Wireless AimPoint',L+', '+G,AIM],HA=['ROG Harpe Ace Aim Lab',L+', '+G,{...AIM,ang:30}];
add('1a70 1a72',...G3A);add('1b0a 1b0c','ROG Gladius III Wireless AimPoint EVA-02',G,AIM);add('1a66 1a68',...KA);add('1a92 1a94',...HA);
add('1b67','ROG Harpe Ace Extreme',G,{...AIM,ang:30,max:42000});
add('18e3 18e5','ROG Chakram',L+', '+G,{p:0,f:100,max:16000,deb:1,bat:'q'});
add('1958','ROG Chakram Core',L+', '+G,{p:0,f:100,max:16000,lod:1});
add('1a18','ROG Chakram X (kabel)',L+', '+G,{p:5,f:0,deb:1,ang:20,bat:'pct',rates:BOOST,map:MAP_CHX,map2:MAP_CHX2});
add('1a1a','ROG Chakram X',L+', '+G,{p:5,f:0,deb:1,ang:20,bat:'pct',rates:STD.slice(1),map:MAP_CHX,map2:MAP_CHX2});
add('195c','ROG Keris',L+', '+G,{f:100,max:16000,deb:1,lod:1});
add('195e 1960','ROG Keris Wireless',L+', '+G,{f:100,max:16000,deb:1,lod:1,bat:'q'});
add('1a57 1a59','ROG Keris Wireless EVA',G,{f:100,max:16000,deb:1,lod:1,bat:'q'});
add('1977 1979','ROG Spatha X',L+', '+G,{p:5,max:19000,col:1,act:1,bat:'pct',rates:STD.slice(1),map:MAP_SPATHA});
add('18b4','ROG Strix Carry',L+', '+G,{k:2,max:7200,step:100,deb:1,bat:'carry',at:[9,10]});
add('1847','ROG Strix Impact',L+', '+G,{p:1,k:2,max:5000,step:100,act:1,deb:1});
add('18e1','ROG Strix Impact II',L+', '+G,{f:0,deb:1});
add('1956 19d2','ROG Strix Impact II (Electro Punk, Moonlight White)',P+', '+G,{f:0,deb:1});
add('1947 1949','ROG Strix Impact II Wireless',L+', '+G,{f:0,deb:1,lod:1,bat:'q'});
add('1a88','ROG Strix Impact III',L+', '+G,{max:12000,act:1});
add('1910','TUF Gaming M3',P+', '+G,{p:1,f:0,deb:1});
add('1a9b','TUF Gaming M3 Gen II',L+', '+G,{max:8000,step:100,col:1,act:0,deb:1});
add('1a03','TUF Gaming M4 Air',L+', '+G,{f:0});
add('19f4 1a8d','TUF Gaming M4 Wireless',G,{f:100,max:12000,act:1,deb:1,bat:'pct'});
add('1af3 1af5','TX Gaming Mini',G,{max:12000,xy:1,act:1,deb:1,bat:'pct'});
add('1c56 1c57','TUF Gaming Mini Miku',L+', '+G,{max:12000,step:100,xy:1,act:1,deb:1,bat:'pct'});
add('1898','TUF Gaming M5',G,{k:2,f:100,max:6200,act:1,deb:1});
const K2={p:5,max:42000,xy:1,col:1,act:1,ang:20,bat:'pct'},K2C={...K2,cnt:1},KII=['ROG Keris II Ace',G,K2],KIIO=['ROG Keris II Origin',G,K2C],HM=['ROG Harpe Ace Mini',G,K2C];
add('1b16',...KII);add('1c0c 1d4c',...KIIO);add('1b63',...HM);
add('1c8f','ROG Harpe Mini Core',G,{p:5,max:12000,col:1,cnt:1,act:1,ang:20});
add('1c69','ROG Harpe II Ace (kabel)',G,{...K2C,rates:HZ});
add('1ad0','ROG Harpe II Ace',G,{...K2C,rates:HZ,rid:3});
/* Wspólny odbiornik Omni: model poznajemy dopiero po numerze sparowanej myszki. */
models['0b05:1ace']={name:'Odbiornik ASUS ROG Omni',write:true,source:L+', '+G,a:{rid:3,omni:1}};
const OMNI={};for(const[ids,[name,source,a]]of[['1a72',G3A],['1a68 1a6a',KA],['1a94',HA],['1b68 1b69',['ROG Harpe Ace Extreme',G,{...AIM,ang:30,max:42000}]],['1b18 1b1a',KII],['1c0e 1d4e',KIIO],['1b65',HM],
  ['1ad7',['ROG Strix Impact III Wireless',L+', '+G,{p:5,max:36000,xy:1,col:1,act:1,ang:20,bat:'pct'}]]])
  for(const id of ids.split(' '))OMNI[id]={name,write:true,source,a:{p:3,k:4,f:50,rates:STD,map:MAP,...a,rid:3}};

const ODD='Myszka ASUS podała dane, których panel nie rozumie. Nic nie zmieniono.';
class Asus extends MouseDriver{
  constructor(d,model){super(d,model);this.setup(model)}
  setup(model){
    this.model=model;this.name=model.name;const a=this.a=model.a;this.rid=a.rid||0;if(a.omni){this.caps={};return}
    this.slots=[[a.map,0],[a.map2||[],1]].flatMap(([m,g])=>m.flatMap((src,i)=>src?[{src,g,i}]:[]));this.off=a.off||[0,0];
    const extra=[{key:'snap',label:'Prostowanie ruchu',note:'Myszka wyrównuje ruch do linii prostej. W grach lepiej wyłączyć.',type:'check'}];
    /* Krótsze czasy niż 12 ms podają tylko projekty z rodziny libratbag i rogdrv. */
    if(a.deb)extra.unshift({key:'debounce',label:'Opóźnienie kliknięcia',note:'Za krótkie może powodować podwójne kliknięcia.',type:'select',options:(/ratbag|rogdrv/.test(model.source)?[4,8]:[]).concat(12,16,20,24,28,32).map(v=>[v,v+' ms'])});
    if(a.ang)extra.push({key:'angle',label:'Obrót czujnika (stopnie)',type:'range',min:-a.ang,max:a.ang,step:1});
    this.caps={rates:a.rates,buttons:{names:this.slots.map(s=>SRC[s.src]),actions:Object.keys(ACT),keys:true},extra};
    if(a.f)this.caps.stages={max:a.k,min:a.cnt?2:a.k,fixed:true,ranges:[[100,a.max,a.step||a.f]]};
    if(a.p>1)this.caps.profiles={count:a.p,active:0};if(a.lod)this.caps.lod=[[0,'Niska'],[1,'Wysoka']]}

  async ask(...b){
    const r=await this.hid.query(this.rid,b,(id,x)=>id===this.rid&&x.length>=32&&(x[0]===0xff&&x[1]===0xaa||x[0]===0xaa&&x[1]===0xff||!(x[0]|x[1]|x[2])||x[0]===b[0]&&x[1]===b[1]&&(b[0]!==0x12||b[1]!==4&&b[1]!==0||x[2]===(b[2]||0))),{len:this.rid?63:64});
    if(r[0]!==b[0]||r[1]!==b[1])throw new Error('Myszka odrzuciła polecenie albo śpi. Porusz nią i spróbuj ponownie.');return r}
  async open(){
    if(!this.a.omni)return;
    const r=await this.hid.query(1,[0xa0,0,0],id=>id===1,{len:63}),found=new Set();
    for(let i=4;i+2<r.length;i+=4){const m=OMNI[hex4(u16(r,i))];if(m)found.add(m)}
    if(!found.size)throw new Error('Z odbiornikiem Omni nie jest sparowana myszka, którą panel zna.');
    if(found.size>1)throw new Error('Z odbiornikiem Omni jest sparowanych kilka myszek. Zostaw jedną albo podłącz myszkę kablem.');
    this.setup([...found][0])}

  /* Pełny stan w postaci bajtów, tylko zapytania. */
  async pull(){
    const a=this.a,bad=()=>{throw new Error(ODD)},p=await this.ask(0x12,0),s=await this.ask(0x12,4,0),R={};
    const[pi,di]=a.at||[10,11];R.prof=a.p?a.p>1?p[pi]:0:p[9]<<8|p[10];if(a.p>1&&R.prof>=a.p)bad();
    const n=a.cnt&&p[18]>=2&&p[18]<=4?p[18]:a.k,t=4+a.k*2;
    if(a.f){
      const x=a.xy?await this.ask(0x12,4,2):s,w=a.xy?4:2;R.dpi=[];
      for(let i=0;i<n;i++){const v=u16(x,4+i*w),y=a.xy?u16(x,6+i*w):v,d=(v+1)*a.f;if(d<50||d>a.max||(y+1)*a.f>a.max)bad();R.dpi.push([v,y])}
      if(R.dpi.every(([v,y])=>!v&&!y))bad();
      if(a.col){const c=await this.ask(0x12,4,3);R.col=R.dpi.map((_,i)=>[...c.slice(4+i*3,7+i*3)])}
      const act=p[di]-(a.act??1);R.active=act>=0&&act<n?act:null}
    R.rate=s[t]&7;if(!HZ[R.rate])bad();
    if(a.deb){R.deb=s[t+2];if(R.deb>7)bad()}
    R.snap=s[t+4];if(R.snap>1)bad();
    if(a.ang){R.ang=u16(s,18)<<16>>16;if(Math.abs(R.ang)>a.ang)bad()}
    const g=[await this.ask(0x12,5,0)];if(a.map2)g.push(await this.ask(0x12,5,1));
    R.btn=this.slots.map(({g:q,i})=>[g[q][4+i*2],g[q][5+i*2]]);if(R.btn.some(([,t])=>t>1)||R.btn.every(([c])=>!c))bad();
    if(a.lod){R.lod=(await this.ask(0x12,6))[4];if(R.lod>1)bad()}
    return R}
  decode(R){
    const a=this.a,s={rate:HZ[R.rate],buttons:R.btn.map(action),extra:{snap:!!R.snap}};
    if(a.f){s.stages=R.dpi.map(([v])=>(v+1)*a.f);s.active=R.active}
    if(a.deb)s.extra.debounce=R.deb*4+4;if(a.ang)s.extra.angle=R.ang;if(a.lod)s.lod=R.lod;return s}
  async read(){
    if(this.a.omni)throw new Error('Najpierw trzeba rozpoznać myszkę za odbiornikiem.');
    this.R=await this.pull();this.state=this.decode(this.R);if(this.caps.profiles)this.caps.profiles.active=this.R.prof;return structuredClone(this.state)}

  /* Nowy stan w bajtach. Pola, których nie zmieniono, zostają z odczytu. */
  encode(next){
    const a=this.a,c=this.caps,R=structuredClone(this.R),o=this.state,x=next.extra||{},moved=(v,w)=>v!=null&&!same(v,w);
    if(next.buttons){
      if(next.buttons.length!==o.buttons.length)throw new Error('Zła liczba przycisków.');
      if(!next.buttons.includes('left'))throw new Error('Jeden z przycisków musi być lewym kliknięciem.');
      next.buttons.forEach((b,i)=>{if(b!==o.buttons[i])R.btn[i]=[...bytesFor(b,this.slots[i].src,this.off)]})}
    else if(!o.buttons.includes('left'))throw new Error('Jeden z przycisków musi być lewym kliknięciem.');
    if(a.f&&next.stages){
      if(next.stages.length!==o.stages.length)throw new Error('W tej myszce liczba poziomów DPI jest stała.');
      next.stages.forEach((v,i)=>{if(v===o.stages[i])return;
        if(snap(v,c.stages.ranges)!==v)throw new Error('DPI poza zakresem tej myszki.');
        if(R.dpi[i][0]!==R.dpi[i][1])throw new Error('Ten poziom ma różne DPI w pionie i poziomie. Panel go nie zmienia.');
        R.dpi[i]=[v/a.f-1,v/a.f-1]})}
    if(a.f&&moved(next.active,o.active)){
      if(a.act===undefined)throw new Error('W tym modelu poziom DPI przełącza się tylko przyciskiem na myszce.');
      if(!(Number.isInteger(next.active)&&next.active>=0&&next.active<R.dpi.length))throw new Error('Nie ma takiego poziomu DPI.');R.active=next.active}
    if(moved(next.rate,o.rate)){if(!c.rates.includes(next.rate))throw new Error('Ta myszka nie ma takiej częstotliwości.');R.rate=HZ.indexOf(next.rate)}
    if(a.lod&&moved(next.lod,o.lod)){if(next.lod!==0&&next.lod!==1)throw new Error('Zła wysokość odrywania.');R.lod=next.lod}
    if(a.deb&&moved(x.debounce,o.extra.debounce)){const v=+x.debounce;if(!c.extra.find(e=>e.key==='debounce').options.some(e=>e[0]===v))throw new Error('Złe opóźnienie kliknięcia.');R.deb=v/4-1}
    if(moved(x.snap,o.extra.snap))R.snap=x.snap?1:0;
    if(a.ang&&moved(x.angle,o.extra.angle)){const v=+x.angle;if(!Number.isInteger(v)||Math.abs(v)>a.ang)throw new Error('Zły obrót czujnika.');R.ang=v}
    return R}
  /* Polecenia, które zmieniają stan A w B. Przycisk, który dostaje lewe kliknięcie, idzie pierwszy. */
  diff(A,B){
    const a=this.a,set=(i,...v)=>[0x51,0x31,i,0,...v],out=[],isLeft=i=>action(B.btn[i])==='left';
    const ch=B.btn.flatMap((b,i)=>same(b,A.btn[i])?[]:[i]).sort((i,j)=>isLeft(j)-isLeft(i));
    for(const i of ch)out.push([0x51,0x21,0,0,this.slots[i].src,1,...B.btn[i]]);
    if(a.f)B.dpi.forEach((v,i)=>{if(!same(v,A.dpi[i])||a.col&&!same(B.col[i],A.col[i]))out.push(set(i,...le(v[0]),...(a.col?B.col[i]:[])))});
    if(A.rate!==B.rate)out.push(set(a.k,B.rate));if(a.deb&&A.deb!==B.deb)out.push(set(a.k+1,B.deb));if(A.snap!==B.snap)out.push(set(a.k+2,B.snap));
    if(a.f&&a.act!==undefined&&B.active!=null&&A.active!==B.active)out.push(set(9,B.active+a.act));
    if(a.ang&&A.ang!==B.ang)out.push(set(11,...le(B.ang)));
    if(a.lod&&A.lod!==B.lod)out.push([0x51,0x35,0,0,B.lod]);return out}
  /* Aktywny poziom można zmienić przyciskiem w każdej chwili, więc porównujemy go tylko wtedy, gdy panel go ustawiał. */
  view(R,active){return{...R,btn:R.btn.map(action),active:active?R.active:0}}
  async write(next){
    if(!this.model.write)return super.write(next);if(!this.R)throw new Error('Najpierw wczytaj ustawienia myszki.');
    const old=this.R,want=this.encode(next),cmds=this.diff(old,want);if(!cmds.length)return;
    const act=old.active!==want.active,now=await this.pull();
    if(!same(this.view(now),this.view(old)))throw new Error('Ustawienia albo profil myszki zmieniły się od odczytu. Wczytaj je ponownie.');
    let got;
    try{for(const c of cmds)await this.ask(...c);await this.ask(0x50,3);got=await this.pull();if(!same(this.view(got,act),this.view(want,act)))throw new Error('Myszka nie przyjęła wszystkich zmian.')}
    catch(e){
      let back=false;
      try{const cur=await this.pull();if(cur.prof===old.prof){const undo=this.diff(cur,old);for(const c of undo)await this.ask(...c);await this.ask(0x50,3);const r=await this.pull();back=same(this.view(r),this.view(old));if(back)this.R=r}}catch{}
      throw new Error(e.message+(back?' Przywrócono poprzednie ustawienia.':' Nie udało się przywrócić poprzednich ustawień. Wczytaj je ponownie i sprawdź.'))}
    this.R=got;this.state=this.decode(got)}

  async useProfile(i){
    const c=this.caps.profiles;if(!c||!Number.isInteger(i)||i<0||i>=c.count)throw new Error('Nie ma takiego profilu.');
    await this.ask(0x50,2,i);const p=await this.ask(0x12,0);if(p[(this.a.at||[10])[0]]!==i)throw new Error('Myszka nie zmieniła profilu.');c.active=i;this.R=this.state=null}
  async battery(){
    const k=this.a.bat;if(!k)return null;const b=await this.ask(0x12,7),v=b[k==='carry'?6:4],pct=k==='pct'?v:v*25,chg=b[9]>0;
    return pct>100||!pct&&!chg?null:{pct,chg}}
}
const report=(d,kind,id)=>findReport(d,kind,id)&&reportLen(d,kind,id,0)>=63;
addMouseDriver({id:'asus',brand:'ASUS',vendorIds:[0x0b05],models,
  /* Harpe II Extreme ma ten sam numer co Harpe II Ace, ale inaczej liczy DPI. */
  usable:(d,m)=>{const id=m.a.rid||0;return!!(report(d,'outputReports',id)&&report(d,'inputReports',id)&&(!m.a.omni||hasOut(d,1))&&!(d.productId===0x1ad0&&/extreme/i.test(d.productName||'')))},
  create:(d,m)=>new Asus(d,m)});
}
