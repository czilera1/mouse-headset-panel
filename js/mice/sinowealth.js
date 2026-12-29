'use strict';
/* Myszki z układem SinoWealth: Glorious Model O/D, Genesis, Dream Machines i pokrewne.
   Protokół: libratbag src/driver-sinowealth.c (MIT), ModelOpe PROTOCOL.md (MIT), bezprzewodowe: mxw (MIT). */
{
const CMD=5,CFG_LEN=519,CFG_MIN=123,CFG_MAX=167,BTN_SIZE=88;
/* Jedyne polecenia, które sterownik umie wysłać. Inne (np. 0x75, tryb aktualizacji) mogą unieruchomić myszkę. */
const FW=1,PROFILE=2,DEBOUNCE=0x1a,CONFIG=[0x11,0x21],BUTTONS=[0x12,0x22],ALLOWED=[FW,PROFILE,DEBOUNCE,...CONFIG,...BUTTONS];
/* Czujnik: [największe DPI, przesunięcie]; bajt w pamięci = DPI/100 − przesunięcie */
const SENSORS={6:[12000,1],8:[7200,0],11:[8000,1],14:[10200,1],15:[16000,0]};
const HZ={1:125,2:250,3:500,4:1000},SLOTS=[0,1,2,3,4,5,6,7];
/* Miejsca w bloku ustawień, licząc z numerem raportu */
const O={sensor:9,rate:10,count:11,off:12,dpi:13,light:0x35,lod:0x81};
const LIGHT={0:'Wyłączone',1:'Kolory tęczy',2:'Jeden kolor',3:'Oddychanie'};
const SIDE=['Lewy','Prawy','Środkowy','Wstecz','Dalej','DPI'];

/* Pod jednym numerem USB jest wiele modeli. Rozpoznaje je wersja oprogramowania, jak w libratbag. size: znana długość ustawień. */
const DEV={
  '258a:0033':{V102:{name:'Glorious Model D',btn:6,names:SIDE,size:131,light:true,lod:true}},
  '258a:0036':{V103:{name:'Glorious Model O/O-',btn:6,names:SIDE,size:131,light:true,lod:true}},
  '3794:a000':{1009:{name:'Glorious Model O Eternal',btn:6,names:SIDE,light:true}},
  '258a:0027':{V102:{name:'Glorious Model O (starsze oprogramowanie)',btn:6,names:SIDE,light:true,lod:true},3106:{name:'Dream Machines DM5 Blink',btn:8,light:true},
    3110:{name:'Genesis Xenon 770',btn:14,size:131,light:true},V161:{name:'G-Wolves Hati HT-M',btn:6,ro:true}},
  '258a:0029':{V127:{name:'Machenike M620',btn:6,size:131,light:true},V287:{name:'Mad Dog GM905',btn:14,size:131,light:true}},
  '258a:0051':{2642:{name:'T-Dagger Imperial T-TGM310',btn:8,size:123,light:true,profiles:2}},
  '258a:1007':{2732:{name:'T-Dagger Lieutenant T-TGM301',btn:7,light:true},9677:{name:'Marvo Scorpion G961',btn:6,size:123,light:true}}
};

const ACT={left:'11010000',right:'11020000',middle:'11040000',back:'11080000',forward:'11100000','scroll-up':'12010000','scroll-down':'12ff0000',
  'dpi-cycle':'41000000','dpi-up':'41010000','dpi-down':'41020000',play:'22080000',next:'22010000',prev:'22020000',stop:'22040000',mute:'22100000','vol-up':'22400000','vol-down':'22800000',off:'50010000'};
const PROFILE_ACT={'profile-cycle':'50060000'},FROM=Object.fromEntries(Object.entries({...ACT,...PROFILE_ACT}).map(([a,h])=>[h,a]));
/* Rodzaje działań znane z libratbag; inny bajt oznacza, że to nie jest układ przycisków. */
const TYPES=[0,0x11,0x12,0x21,0x22,0x31,0x41,0x42,0x50,0x70];
const toAct=h=>FROM[h]||(/^210[0-9a-f](?!00)..00$/.test(h)?'key:'+h.slice(2,4)+':'+h.slice(4,6):'raw:'+h);
function toHex(a,known,profiles){
  const h=ACT[a]||profiles>1&&PROFILE_ACT[a];if(h)return h;
  const k=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a);
  if(k&&parseInt(k[1],16)>15)throw new Error('Ta myszka obsługuje tylko lewe klawisze Ctrl, Shift, Alt i Meta.');
  if(k&&k[2]!=='00')return('21'+k[1]+k[2]+'00').toLowerCase();
  if(a?.startsWith('raw:')&&known.includes(a.slice(4)))return a.slice(4);
  throw new Error('Ta myszka nie zna wybranego działania przycisku.')}

const odd=()=>new Error('Ustawienia w myszce wyglądają inaczej, niż oczekuje panel. Nic nie zmieniam.');
const copy=x=>JSON.parse(JSON.stringify(x));

function decodeConfig(c){
  const s=SENSORS[c[O.sensor]],rate=HZ[c[O.rate]&15],slots=SLOTS.filter(i=>!(c[O.off]>>i&1)),step=c[O.rate]&0x80?2:1,active=(c[O.count]>>4)-1;
  if(!s||!rate||!slots.length||slots.length!==(c[O.count]&15)||active<0||active>=slots.length)throw odd();
  const stages=slots.map(i=>(c[O.dpi+i*step]+s[1])*100);
  if(stages.some(v=>v<100||v>s[0]))throw odd();
  return{stages,active,rate,slots,step,sensor:s}}
/* Zmienia tylko te pola, które różnią się od stanu z odczytu. */
function encodeConfig(raw,was,next){
  const c=raw.slice(),d=decodeConfig(raw),st=next.stages;
  if(!same(st,was.stages)){
    if(!Array.isArray(st)||!st.length||st.length>SLOTS.length)throw new Error('Potrzebny jest co najmniej jeden poziom DPI, a najwyżej 8.');
    let slots=d.slots.slice(0,st.length);
    if(st.length<d.slots.length){ // poziom usunięty ze środka: pozostałe zostają na swoich miejscach, razem z kolorami
      const keep=[];d.stages.forEach((v,i)=>{if(v===st[keep.length])keep.push(d.slots[i])});if(keep.length===st.length)slots=keep}
    for(const i of SLOTS)if(slots.length<st.length&&!slots.includes(i))slots.push(i);
    slots.sort((a,b)=>a-b).forEach((slot,i)=>{const v=st[i],o=O.dpi+slot*d.step,at=d.slots.indexOf(slot);
      if(at>=0&&d.stages[at]===v)return;
      if(!Number.isInteger(v)||v%100||v<100||v>d.sensor[0])throw new Error('DPI musi być wielokrotnością 100, od 100 do '+d.sensor[0]+'.');
      c.fill(v/100-d.sensor[1],o,o+d.step)});
    for(const i of SLOTS)c[O.off]=slots.includes(i)?c[O.off]&~(1<<i):c[O.off]|1<<i;
    c[O.count]=c[O.count]&0xf0|st.length}
  if(next.active!==was.active||st.length!==was.stages.length){
    if(!Number.isInteger(next.active)||next.active<0||next.active>=st.length)throw new Error('Nie ma takiego poziomu DPI.');
    c[O.count]=c[O.count]&15|next.active+1<<4}
  if(next.rate!==was.rate){const r=Object.keys(HZ).find(k=>HZ[k]===next.rate);if(!r)throw new Error('Nieznana częstotliwość.');c[O.rate]=c[O.rate]&0xf0|+r}
  if(next.lod!==was.lod){if(![1,2].includes(next.lod))throw new Error('Nieznana wysokość odrywania.');c[O.lod]=next.lod}
  const L=Number(next.extra?.light);
  if(was.extra.light!==undefined&&L!==was.extra.light){if(!LIGHT[L])throw new Error('Nieznany tryb podświetlenia.');c[O.light]=+L}
  return c}

class SinoWealth extends MouseDriver{
  /* Najpierw sama wersja oprogramowania. Gdy jej nie znamy, nie wysyłamy już nic więcej. */
  async open(){
    this.cfgId=hasFeature(this.d,4)?4:6;
    const v=String.fromCharCode(...(await this.ask(FW)).slice(1,5)),dev=DEV[usbId(this.d)];
    this.fw=v;this.dev=dev&&Object.hasOwn(dev,v)?dev[v]:null;
    if(!this.dev)throw new Error('Nieznana wersja oprogramowania myszki ('+v.replace(/[^\x20-\x7e]/g,'?')+'). Pod tym numerem USB są różne modele, więc panel nic w niej nie zmienia.');
    this.name=this.dev.name;this.lock('');
    if(this.dev.ro)this.lock('Tego modelu nie da się jeszcze ustawiać, można tylko obejrzeć ustawienia.');
    else if(reportLen(this.d,'featureReports',this.cfgId,0)!==CFG_LEN)this.lock('Myszka przyjmuje dane innej długości, niż oczekuje panel. Można tylko obejrzeć ustawienia.')}
  lock(why){this.locked=why;this.model={...this.model,write:this.model.write&&!why,...why&&{why}}}
  cmd(c,v=0){if(!ALLOWED.includes(c))throw new Error('Niedozwolone polecenie.');return[c,v]}
  async ask(c){const b=await this.hid.featureQuery(CMD,this.cmd(c),{len:5});if(b.length<5||b[0]!==c)throw new Error('Myszka odpowiedziała na inne pytanie. Spróbuj ponownie.');return b}
  /* Blok ustawień albo przycisków z numerem raportu na początku. Część systemów dopełnia odpowiedź zerami. */
  async block(c,size){
    const f=Uint8Array.of(this.cfgId,...await this.hid.featureQuery(CMD,this.cmd(c),{len:5,readId:this.cfgId}));
    if(f[1]!==c||f.length<(size||CFG_MIN))throw odd();
    if(!size){if(f.length>CFG_MAX)this.lock('Nie wiadomo, jak długie są ustawienia tej myszki. Można je tylko obejrzeć.');return f.slice(0,CFG_MAX)}
    if(f.subarray(size).some(x=>x))throw odd();
    return f.slice(0,size)}
  readConfig(p=this.profile){return this.block(CONFIG[p],this.dev.size)}
  async readButtons(p=this.profile){const b=await this.block(BUTTONS[p],BTN_SIZE);for(let i=0;i<this.dev.btn;i++)if(!TYPES.includes(b[8+i*4]))throw odd();return b}
  acts(b){return Array.from({length:this.dev.btn},(_,i)=>toAct(hex(b.subarray(8+i*4,12+i*4))))}
  async activeProfile(){const p=(await this.ask(PROFILE))[1]-1;if(p<0||p>=(this.dev.profiles||1))throw new Error('Myszka działa na profilu, którego panel nie obsługuje. Przełącz ją na pierwszy profil.');return p}

  async read(){
    this.profile=await this.activeProfile();
    const c=await this.readConfig(),b=await this.readButtons(),d=decodeConfig(c),n=this.dev.btn,extra={},opts=[];
    let deb=null;
    /* Krótszy blok ustawień oznacza brak regulacji drgań styków; część modeli odpowiada na to błędem. */
    if(c.length>CFG_MIN)try{const v=(await this.ask(DEBOUNCE))[1];if(v>=1&&v<=8)deb=v}catch{}
    if(deb){extra.debounce=deb*2;opts.push({key:'debounce',label:'Czas odbicia przycisku',note:'Krótszy reaguje szybciej, dłuższy chroni przed przypadkowym podwójnym kliknięciem.',type:'select',options:[...deb<2?[[2,'2 ms']]:[],...[4,6,8,10,12,14,16].map(v=>[v,v+' ms'])]})}
    const l=c[O.light];
    if(this.dev.light&&l<=10){extra.light=l;opts.push({key:'light',label:'Podświetlenie',type:'select',options:[...Object.entries(LIGHT).filter(([k])=>+k!==3||c[0x3d]>0||l===3).map(([k,t])=>[+k,t]),...LIGHT[l]?[]:[[l,'Inny efekt']]]})}
    this.caps={stages:{max:Math.max(6,d.stages.length),min:1,ranges:[[100,d.sensor[0],100]]},rates:Object.values(HZ),extra:opts,
      buttons:{names:Array.from({length:n},(_,i)=>(this.dev.names||SIDE.slice(0,3))[i]||'Przycisk '+(i+1)),actions:[...Object.keys(ACT),...this.dev.profiles>1?Object.keys(PROFILE_ACT):[]],keys:true}};
    if(this.dev.profiles>1)this.caps.profiles={count:this.dev.profiles,active:this.profile};
    const s={stages:d.stages,active:d.active,rate:d.rate,buttons:this.acts(b),extra};
    if(this.dev.lod&&[1,2].includes(c[O.lod])){s.lod=c[O.lod];this.caps.lod=[[1,'2 mm'],[2,'3 mm']]}
    this.raw={c,b,deb};this.state=s;return copy(s)}

  /* Pusty profil zostawiłby myszkę bez przycisków, dlatego najpierw sprawdzamy jego zawartość. */
  async useProfile(i){
    if(!Number.isInteger(i)||i<0||i>=(this.dev.profiles||1))throw new Error('Nie ma takiego profilu.');
    if(this.locked)throw new Error(this.locked);
    let ok=false;try{decodeConfig(await this.readConfig(i));ok=this.acts(await this.readButtons(i)).includes('left')}catch{}
    if(!ok)throw new Error('Ten profil jest pusty albo uszkodzony. Po przełączeniu myszka mogłaby przestać klikać.');
    await this.hid.setFeature(CMD,this.cmd(PROFILE,i+1),5);await wait(100);
    if(await this.activeProfile()!==i)throw new Error('Myszka nie zmieniła profilu.');
    this.profile=i;this.state=null;if(this.caps.profiles)this.caps.profiles.active=i}

  async putBlock(v){
    const w=v.slice();w[3]=v.length-8;await this.hid.setFeature(this.cfgId,w.slice(1),CFG_LEN);await wait(100);
    const r=await this.block(v[1],v.length);if(!same([...r.subarray(8)],[...v.subarray(8)]))throw new Error('Myszka zapisała coś innego, niż powinna.')}
  async putDebounce(v){
    await this.hid.setFeature(CMD,this.cmd(DEBOUNCE,v),5);await wait(100);
    if((await this.ask(DEBOUNCE))[1]!==v)throw new Error('Myszka zapisała coś innego, niż powinna.')}

  async write(next){
    if(this.locked||!this.model.write)throw new Error(this.locked||'Tego modelu nie da się jeszcze ustawiać.');
    const was=this.state,raw=this.raw;if(!was)throw new Error('Najpierw odczytaj ustawienia myszki.');
    if(!next.buttons?.includes('left')||next.buttons.length!==this.dev.btn)throw new Error('Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.');
    /* Przycisk DPI na myszce zmienia tylko aktywny poziom. Każda inna różnica to zmiana z innego programu. */
    const plain=x=>{const y=[...x.subarray(8)];y[O.count-8]&=15;return y};
    if(await this.activeProfile()!==this.profile)throw new Error('Na myszce zmieniono profil. Odczytaj ustawienia ponownie.');
    const c=await this.readConfig(),b=await this.readButtons();
    if(this.locked)throw new Error(this.locked);
    if(!same(plain(c),plain(raw.c))||!same([...b.subarray(8)],[...raw.b.subarray(8)]))throw new Error('Ustawienia zmienił inny program. Odczytaj je ponownie.');
    const c2=encodeConfig(c,was,next),b2=b.slice(),known=Array.from({length:this.dev.btn},(_,i)=>hex(b.subarray(8+i*4,12+i*4)));
    next.buttons.forEach((a,i)=>{if(a!==was.buttons[i])b2.set(toHex(a,known,this.dev.profiles).match(/../g).map(x=>parseInt(x,16)),8+i*4)});
    const jobs=[],put=v=>this.putBlock(v),t=Number(next.extra?.debounce);
    if(!same([...c],[...c2]))jobs.push([put,c,c2]);
    if(!same([...b],[...b2]))jobs.push([put,b,b2]);
    if(raw.deb&&t!==was.extra.debounce){if(![4,6,8,10,12,14,16].includes(t))throw new Error('Czas odbicia musi być parzysty, od 4 do 16 ms.');jobs.push([v=>this.putDebounce(v),raw.deb,t/2])}
    const done=[];
    try{for(const j of jobs){done.unshift(j);await j[0](j[2])}}
    catch(e){let back=true;for(const[f,old]of done)try{await f(old)}catch{back=false}
      throw new Error(e.message+(back?' Przywróciłem poprzednie ustawienia.':' Nie udało się cofnąć zapisu. Odłącz myszkę, podłącz ją i odczytaj ustawienia ponownie.'))}
    if(jobs.length)await this.read()}
}

/* Bezprzewodowe Glorious mają inny protokół i nie pozwalają odczytać ustawień, dlatego pokazujemy tylko baterię. */
class GloriousAir extends MouseDriver{
  constructor(d,model){super(d,model);this.caps={extra:[]}}
  async read(){return this.state={stages:null,active:null,rate:null,buttons:null,extra:{}}}
  async battery(){
    const b=await this.hid.featureQuery(0,[0,0,2,2,0,0x83],{len:64,delay:50});
    if(b[0]!==0xa1||b[5]!==0x83||b[7]>100)return null; // myszka śpi albo się budzi
    return{pct:Math.max(1,b[7]),chg:!!this.model.wired}}
}

const wired=(name,source='libratbag')=>({name,write:true,source}),air=(name,cable)=>({name,write:false,air:true,wired:cable,source:'mxw (korkje/mxw, MIT)'});
addMouseDriver({id:'sinowealth',brand:'SinoWealth',vendorIds:[0x258a,0x3794],
  models:{
    '258a:0033':wired('Glorious Model D'),'258a:0036':wired('Glorious Model O/O-','libratbag, ModelOpe'),'3794:a000':wired('Glorious Model O Eternal'),
    '258a:0027':wired('Myszka SinoWealth (0027)'),'258a:0029':wired('Myszka SinoWealth (0029)'),'258a:0051':wired('Myszka SinoWealth (0051)'),'258a:1007':wired('Myszka SinoWealth (1007)'),
    '258a:2011':air('Glorious Model O Wireless',true),'258a:2022':air('Glorious Model O Wireless'),'258a:2013':air('Glorious Model O- Wireless',true),'258a:2024':air('Glorious Model O- Wireless'),
    '258a:2012':air('Glorious Model D Wireless',true),'258a:2023':air('Glorious Model D Wireless'),'258a:2014':air('Glorious Model D- Wireless',true),'258a:2025':air('Glorious Model D- Wireless'),
    '258a:0012':{name:'Nubwo X7 Spectrum',write:false,why:'Nie pozwala odczytać ustawień, więc nie dałoby się sprawdzić zapisu.',source:'libratbag driver-sinowealth-nubwo.c'}},
  usable:(d,m)=>!m.why&&(m.air?reportLen(d,'featureReports',0,0)===64:reportLen(d,'featureReports',CMD,0)>=5&&(hasFeature(d,4)||hasFeature(d,6))),
  create:(d,m)=>m.air?new GloriousAir(d,m):new SinoWealth(d,m)});
}
