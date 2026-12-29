'use strict';
/* Lekkie myszki mniejszych marek: Pulsar, Lamzu, VGN, VXE, ATK (wspólny protokół CompX), Keychron i Attack Shark X11. */
{
const FAIL='Myszka zapisała coś innego, niż powinna.',LEFT_GONE='Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.';
const odd=()=>new Error('Dane z myszki wyglądają inaczej, niż oczekuje program. Nic nie zmieniono.');
const copy=x=>structuredClone(x),le=(b,i)=>b[i]|b[i+1]<<8;
/* put(zadanie,'new'|'old') zapisuje i sprawdza. Błąd cofa wszystko, co mogło się już zapisać. */
async function apply(jobs,put){
  const done=[];
  try{for(const j of jobs){done.unshift(j);await put(j,'new')}}
  catch(e){let back=true;for(const j of done)try{await put(j,'old')}catch{back=false}
    throw new Error(e.message+(back?' Przywróciłem poprzednie ustawienia.':' Nie udało się cofnąć zapisu. Odłącz myszkę, podłącz ją i odczytaj ustawienia ponownie.'))}}
/* Wspólne sprawdzenie zmienianych wartości. */
function validate(was,next,c){
  if(c.stages){const s=next.stages,m=c.stages;
    if(!Array.isArray(s)||s.length<(m.min||1)||s.length>m.max||m.fixed&&s.length!==was.stages.length)throw new Error('Zła liczba poziomów DPI.');
    if(s.some(v=>!was.stages.includes(v)&&snap(v,m.ranges)!==v))throw new Error('Tej wartości DPI myszka nie obsługuje.');
    if(!Number.isInteger(next.active)||next.active<0||next.active>=s.length)throw new Error('Wybierz poziom startowy DPI.')}
  if(next.rate!==was.rate&&!c.rates.includes(next.rate))throw new Error('Tej częstotliwości myszka nie obsługuje.');
  if(c.lod&&next.lod!==was.lod&&!c.lod.some(o=>o[0]===next.lod))throw new Error('Nieznana wysokość odrywania.');
  for(const x of c.extra||[]){const v=next.extra?.[x.key];if(same(v,was.extra[x.key]))continue;
    const n=Number(v),good=x.type==='check'?typeof v==='boolean':x.type==='select'?x.options.some(o=>o[0]===v):Number.isFinite(n)&&n>=x.min&&n<=x.max&&!((n-x.min)%(x.step||1));
    if(!good)throw new Error('Zła wartość: '+x.label+'.')}}
const canWrite=(D,next)=>{if(D.locked||!D.model.write)throw new Error(D.locked||'Tego modelu nie da się jeszcze ustawiać.');if(!D.state||!D.raw)throw new Error('Najpierw odczytaj ustawienia myszki.');if(!next)throw new Error('Brak ustawień do zapisania.')};
const CHANGED='Ustawienia zmienił inny program albo przycisk na myszce. Odczytaj je ponownie.';
const check=(key,label,note)=>({key,label,note,type:'check'});
const DEB=['debounce','Czas odbicia przycisku','Krótszy reaguje szybciej, dłuższy chroni przed przypadkowym podwójnym kliknięciem.'];
const MOTION=check('motion','Motion Sync','Wyrównuje odczyty czujnika do odpytywania przez komputer'),SNAP=check('snap','Prostowanie linii'),RIPPLE=check('ripple','Wygładzanie drgań (ripple control)');

/* ======== CompX: Pulsar, Lamzu, VGN, VXE, ATK ========
   Ramka: raport 8, 16 bajtów [polecenie, stan, adres(2), długość, dane(10), suma]. Pamięć to zawsze aktywny profil. */
const ONLINE=3,POWER=4,WRITE=7,READ=8,GETPROF=14,SETPROF=15,WHO=16;
const A={rate:0,count:2,active:4,lod:0x0a,dpi:0x0c,btn:0x60,keys:0x100};
const HZ={1:1000,2:500,4:250,8:125,0x10:2000,0x20:4000,0x40:8000};
const seal=b=>[...b,(0x55-b.reduce((a,x)=>a+x,0))&255];
const sealed=b=>(b.reduce((a,x)=>a+x,0)&255)===0x55;
const rot2=n=>(n<<2|n>>2)&15;
/* Kodowanie DPI zależy od czujnika. decode zwraca DPI osi X. */
const CODEC={
  step50:{at:A.dpi,size:4,ranges:[[50,26000,50]],
    dec:r=>{const n=r[2]&15;return((r[0]|(n>>2&3)<<8)+1)*50*(n&1?2:1)},
    enc:v=>{const c=v/50-1,h=c>>8;return[c&255,c&255,h<<2|h<<6]}},
  crazy:{at:A.dpi,size:4,ranges:[[10,10240,10],[10250,25600,50],[25700,32000,100]],
    dec:r=>{const m=rot2(r[2]&15),c=r[0]+256*(m&3);return[(c+1)*10,NaN,(c+201)*50,(c+201)*100][m>>2]},
    enc:v=>{const[m,c]=v<=10240?[0,v/10-1]:v<=25600?[2,v/50-201]:[3,v/100-201];return[c&255,c&255,rot2(m<<2|c>>8)*0x11]}},
  ultra:{at:A.dpi,size:4,ranges:[[50,10000,10],[10050,30000,50],[30100,42000,100]],
    dec:r=>{const n=r[2]&15,c=r[0]|(n>>2&3)<<8;return(n&2?10050+c*50:(c+1)*10)*(n&1?2:1)},
    enc:v=>{const[c,f]=v<=10000?[v/10-1,0]:v<=30000?[(v-10050)/50,2]:[(v/2-10050)/50,3];return[c&255,c&255,(c>>8<<2|f)*0x11]}},
  noctua:{at:0x1b00,size:6,ranges:[[50,42000,10]],dec:r=>le(r,0)+1,enc:v=>{v--;return[v&255,v>>8,v&255,v>>8,0]}}};
/* Lamzu: znane jest tylko kodowanie z trzecim bajtem równym zero. */
CODEC.low={...CODEC.step50,ranges:[[50,12800,50]],dec:r=>r[2]?NaN:CODEC.step50.dec(r)};

const ACT={off:'000000',left:'010100',right:'010200',middle:'010400',back:'010800',forward:'011000','dpi-cycle':'020100','dpi-up':'020200','dpi-down':'020300','scroll-up':'0b0100','scroll-down':'0b0200','scroll-left':'030100','scroll-right':'030200'};
const NAME=Object.fromEntries(Object.entries(ACT).map(([k,v])=>[v,k]));
const MEDIA={play:0xcd,next:0xb5,prev:0xb6,stop:0xb7,mute:0xe2,'vol-up':0xe9,'vol-down':0xea};
const OFFER=['left','right','middle','back','forward','scroll-up','scroll-down','dpi-cycle','dpi-up','dpi-down',...Object.keys(MEDIA),'off'];
/* Klawisze i multimedia leżą w osobnym rekordzie: liczba zdarzeń, zdarzenia po 3 bajty (wciśnij, puść), suma. */
function shortcut(a){
  if(MEDIA[a])return seal([2,0x82,MEDIA[a],0,0x42,MEDIA[a],0]);
  const k=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a||'');if(!k)return null;
  const m=parseInt(k[1],16),c=parseInt(k[2],16),ev=[...m?[[0,m]]:[],...c?[[1,c]]:[]];
  return ev.length?seal([ev.length*2,...ev.flatMap(([t,v])=>[0x80|t,v,0]),...ev.reverse().flatMap(([t,v])=>[0x40|t,v,0])]):null}
function fromShortcut(r){
  const n=r[0];if(![2,4].includes(n)||!sealed(r.slice(0,n*3+2)))return null;
  const ev=Array.from({length:n/2},(_,i)=>r.slice(1+i*3,4+i*3)),type=t=>ev.find(e=>e[0]===(0x80|t))?.[1]||0;
  const a=type(2)?Object.keys(MEDIA).find(k=>MEDIA[k]===type(2)):'key:'+hex([type(0)])+':'+hex([type(1)]);
  return a&&same(shortcut(a),[...r.slice(0,n*3+2)])?a:null}

/* Modele za wspólnym odbiornikiem rozpoznajemy po numerach, które podaje sama myszka (polecenie 0x10). */
const S50={codec:'step50',lod:1},SE={codec:null,lod:1},id=(o,name,...l)=>Object.fromEntries(l.map(k=>[k,{...o,name}]));
const WHO_VXE={...id(S50,'VGN Dragonfly F1','2,1','2,2','2,3','2,4','2,104','2,105','2,48','2,52'),...id(S50,'VXE Dragonfly R1 Pro','2,7','2,8'),...id(S50,'VXE Dragonfly R1','2,11','2,12'),
  ...id(S50,'VGN Dragonfly F1S','2,19','2,20'),...id(S50,'VXE Dragonfly R1 Pro Max','2,27','2,28','2,34'),...id(SE,'VXE Dragonfly R1 SE','2,29','2,30','2,31','2,32','2,116')};
const WHO_ATK={...id({...S50,btn:5,modes:1},'VXE MAD R','2,49'),...id({...S50,btn:5,modes:1},'VXE MAD R+','2,54'),...id(S50,'VXE Dragonfly R1 Pro','2,8'),...id(SE,'VXE Dragonfly R1 SE+','2,31','2,32'),...id(SE,'VXE R1 NK','2,67'),
  ...id({codec:'ultra'},'ATK A9 Ultimate','1,3'),...id({codec:'ultra'},'ATK A9 Ultra Max 2.0','1,37')};

class CompX extends MouseDriver{
  constructor(d,model){super(d,model);this.gap=180}
  ask(cmd,addr=0,len=0,data=[]){
    const b=[cmd,0,addr>>8,addr&255,len,...data,...Array(10-data.length).fill(0)],mem=cmd===READ||cmd===WRITE;
    const f=[...b,(0x55-8-b.reduce((a,x)=>a+x,0))&255];
    const match=(id,r)=>(id===8||id===9)&&r.length>=15&&r[0]===cmd&&(!mem||r[2]===b[2]&&r[3]===b[3]&&r[4]===len);
    return(async()=>{for(let i=0;;i++)try{const r=await this.hid.query(8,f,match,{ms:700});if(r[1])throw Object.assign(new Error('Myszka odrzuciła polecenie. Porusz nią i spróbuj ponownie.'),{no:1});return r}catch(e){if(e.no||i===2)throw e}})()}
  async mem(addr,n){const out=[];for(let i=0;i<n;i+=10){const k=Math.min(10,n-i);out.push(...(await this.ask(READ,addr+i,k)).slice(5,5+k))}return out}
  async profile(){const p=(await this.ask(GETPROF))[5];if(p>3)throw odd();return p}

  async identify(){
    const m=this.model;this.locked=null;this.o={btn:6,max:8,...m};
    if(!m.who)return;
    const r=await this.ask(WHO),k=r[5]+','+r[6],w=m.who[k];
    if(w){Object.assign(this.o,w);this.name=w.name}
    else{this.name=m.name;Object.assign(this.o,{codec:null,lod:0});this.locked='Myszka podała nieznany numer modelu ('+k+'), więc program niczego w niej nie zmienia.'}}
  /* Wszystkie bloki, których używa panel: {adres: bajty} */
  async blocks(){
    const c=CODEC[this.o.codec],head=await this.mem(0,12),n=head[A.count],b={head};
    if(![A.rate,A.count,A.active].every(i=>sealed(head.slice(i,i+2)))||!HZ[head[A.rate]]||n<1||n>8||head[A.active]>=n)throw odd();
    if(c)b.dpi=await this.mem(c.at,c.size*n);
    b.btn=await this.mem(A.btn,this.o.btn*4);b.opt=await this.mem(0xa9,0x12);b.keys={};
    for(let i=0;i<this.o.btn;i++)if(b.btn[i*4]===5)b.keys[i]=await this.mem(A.keys+32*i,16);
    return b}

  async read(){
    this.state=this.raw=null;
    if(!this.model.cable&&(await this.ask(ONLINE))[5]!==1)throw new Error('Myszka śpi albo jest poza zasięgiem. Porusz nią i spróbuj ponownie.');
    await this.identify();
    const prof=await this.profile(),b=await this.blocks(),o=this.o,c=CODEC[o.codec],h=b.head,s={rate:HZ[h[A.rate]],extra:{}},caps={rates:Object.values(HZ).filter(v=>v<=o.hz).sort((x,y)=>x-y),profiles:{count:4,active:prof},extra:[]};
    if(c){
      const rec=Array.from({length:h[A.count]},(_,i)=>b.dpi.slice(i*c.size,(i+1)*c.size));if(!rec.every(sealed))throw odd();
      const v=rec.map(c.dec),hi=c.ranges.at(-1)[1];
      /* Wartość spoza zakresu znaczy, że nie znamy kodowania. Wtedy DPI nie pokazujemy. */
      if(v.every(x=>x>=c.ranges[0][0]&&x<=hi)&&v.length<=o.max){s.stages=v;s.active=h[A.active];caps.stages={max:o.max,min:1,ranges:c.ranges}}}
    if(o.lod&&sealed(h.slice(A.lod,A.lod+2))){const l=o.lod===2?[[3,'0,7 mm'],[1,'1 mm'],[2,'2 mm']]:o.lod===3?Array.from({length:11},(_,i)=>[i+1,((i+7)/10).toFixed(1).replace('.',',')+' mm']):[[1,'1 mm'],[2,'2 mm']];
      if(l.some(x=>x[0]===h[A.lod])){caps.lod=l;s.lod=h[A.lod]}}
    const acts=Array.from({length:o.btn},(_,i)=>{const r=b.btn.slice(i*4,i*4+4);if(!sealed(r))return null;
      const x=hex(r);return NAME[x.slice(0,6)]||(r[0]===5&&fromShortcut(b.keys[i]))||'raw:'+x+(b.keys[i]?hex(b.keys[i]):'')});
    /* Część myszek trzyma w pamięci puste wpisy, dopóki działa układ fabryczny. Takich przycisków nie ruszamy. */
    if(!acts.includes(null)&&acts.includes('left')){s.buttons=acts;caps.buttons={names:['Lewy','Prawy','Kółko','Boczny tylny','Boczny przedni','Przycisk DPI'].slice(0,o.btn),actions:OFFER,keys:true}}
    this.at={};
    const opt=(x,at,get=v=>v===1,put=v=>+v,ok=v=>v<2)=>{const p=b.opt.slice(at[0]-0xa9,at[0]-0xa9+2);if(!sealed(p)||!ok(p[0]))return;s.extra[x.key]=get(p[0]);caps.extra.push(x);this.at[x.key]={at,put}};
    const num=v=>v,[key,label,note]=DEB;
    if(Array.isArray(o.deb))opt({key,label,note,type:'select',options:o.deb.map(v=>[v,v+' ms'])},[0xa9],num,num,v=>v<=30);
    else if(o.deb)opt({key,label:label+' (ms)',note,type:'range',min:0,max:o.deb},[0xa9],num,num,v=>v<=o.deb);
    opt(MOTION,[0xab]);opt(SNAP,[0xaf]);opt(RIPPLE,[0xb1]);
    if(o.turbo)opt(check('turbo','Tryb turbo','Czujnik pracuje na pełnych obrotach i szybciej zużywa baterię'),[0xb5]);
    if(o.sleep)opt({key:'sleep',label:'Uśpienie po (sekundy)',type:'range',min:10,max:o.sleep,step:10},o.sleepAt,v=>v*10,v=>v/10,v=>v>0&&v*10<=o.sleep);
    if(o.modes)opt({key:'mode',label:'Tryb czujnika',note:'Szybszy tryb zużywa więcej baterii',type:'select',options:[[0,'Zwykły'],[1,'Wyczynowy'],[2,'Maksymalny']]},[0xb9],num,num,v=>v<3);
    this.caps=caps;this.raw=b;this.prof=prof;this.state=s;return copy(s)}

  async put({at,new:n,old},k){
    const v=k==='new'?n:old;
    for(let i=0;i<v.length;i+=10){const p=v.slice(i,i+10);await this.ask(WRITE,at+i,p.length,p)}
    if(!same(await this.mem(at,v.length),v))throw new Error(FAIL)}

  async write(next){
    canWrite(this,next);const was=this.state,caps=this.caps,raw=this.raw;validate(was,next,caps);
    if(caps.buttons){if(!next.buttons?.includes('left')||next.buttons.length!==was.buttons.length)throw new Error(LEFT_GONE)}
    if(await this.profile()!==this.prof)throw new Error('Na myszce zmieniono profil. Odczytaj ustawienia ponownie.');
    /* Przycisk DPI zmienia tylko aktywny poziom. Każda inna różnica to zmiana z innego programu. */
    const b=await this.blocks(),plain=x=>({...x,head:x.head.map((v,i)=>i===A.active||i===A.active+1?0:v)});
    if(!same(plain(b),plain(raw)))throw new Error(CHANGED);
    const jobs=[],job=(at,n,old)=>{if(!same(n,old))jobs.push({at,new:n,old})},pair=(at,v,src,o=at)=>{const old=src.slice(o,o+2);if(old[0]!==v&&!sealed(old))throw odd();if(old[0]!==v)job(at,seal([v]),old)};
    if(caps.stages&&(!same(next.stages,was.stages)||next.active!==was.active)){
      const c=CODEC[this.o.codec],z=c.size,rec=i=>raw.dpi.slice(i*z,i*z+z),n=next.stages.length,less=n<was.stages.length;
      if(less)pair(A.active,next.active,b.head);
      /* Miejsca ponad dotychczasową liczbą poziomów czytamy teraz, żeby umieć je przywrócić. */
      const old=n>was.stages.length?await this.mem(c.at,n*z):raw.dpi;
      next.stages.forEach((v,i)=>{if(v===was.stages[i])return;const j=was.stages.indexOf(v);job(c.at+i*z,j<0?seal(c.enc(v)):rec(j),old.slice(i*z,i*z+z))});
      pair(A.count,n,b.head);if(!less)pair(A.active,next.active,b.head)}
    if(next.rate!==was.rate)pair(A.rate,+Object.keys(HZ).find(k=>HZ[k]===next.rate),b.head);
    if(caps.lod)pair(A.lod,next.lod,b.head);
    if(caps.buttons)for(const[i,a]of next.buttons.entries()){
      if(a===was.buttons[i])continue;
      const at=A.btn+i*4,old=raw.btn.slice(i*4,i*4+4),k=shortcut(a);
      if(k){job(A.keys+32*i,k,(b.keys[i]||await this.mem(A.keys+32*i,16)).slice(0,k.length));job(at,seal([5,0,0]),old)}
      else if(ACT[a])job(at,seal(ACT[a].match(/../g).map(x=>parseInt(x,16))),old);
      else throw new Error('Tego działania nie da się przypisać do przycisku.')}
    for(const x of caps.extra)if(next.extra[x.key]!==was.extra[x.key]){const{at,put}=this.at[x.key];for(const a of at)pair(a,put(next.extra[x.key]),b.opt,a-0xa9)}
    if(!jobs.length)return;
    await apply(jobs,(j,k)=>this.put(j,k));
    if(this.model.who)await this.keep();
    await this.read()}

  async turn(i){await this.ask(SETPROF,0,1,[i]);await wait(this.gap);if(await this.profile()!==i)throw new Error('Myszka nie zmieniła profilu.')}
  /* ATK i VXE zapisują profil na stałe dopiero przy zmianie profilu, więc przełączamy na sąsiedni i z powrotem. */
  async keep(){
    try{try{await this.turn(this.prof?0:1)}finally{for(let i=0;;i++)try{await this.turn(this.prof);break}catch(e){if(i===2)throw e}}}
    catch{throw new Error('Ustawienia działają, ale myszka mogła nie zapisać ich na stałe. Sprawdź, który profil jest włączony, i zapisz ponownie.')}}
  async useProfile(i){
    if(!Number.isInteger(i)||i<0||i>3)throw new Error('Nie ma takiego profilu.');
    const was=await this.profile();if(i===was)return;canWrite(this,{});const had=!!this.caps.buttons;await this.turn(i);
    try{await this.read();if(had&&!this.caps.buttons)throw odd()}
    catch{try{await this.turn(was);await this.read()}catch{throw new Error('Ten profil jest pusty albo uszkodzony, a powrót się nie udał. Zmień profil przyciskiem na myszce.')}
      throw new Error('Ten profil jest pusty albo uszkodzony, więc zostawiłem poprzedni.')}}
  async battery(){const r=await this.ask(POWER);return r[5]>100?null:{pct:r[5],chg:r[6]===1}}
}

const PML='pulsar-mouse-linux (packerlschupfer, MIT)',LCFG='lamzu-cfg (LeadSun, MIT/Apache-2.0)',ATKC='atk-control (NasirA1991, MIT)',VCTL='vxe-ctl (Konzumik, MIT)',MADR='madr (dkbednarczyk, Apache-2.0)';
const OTHER='Używa innego protokołu, którego program jeszcze nie obsługuje.';
const seen=(name,source,why=OTHER)=>({name,write:false,why,source});
const pulsar=(name,o)=>({name,write:true,source:PML,codec:'step50',max:4,hz:1000,lod:1,deb:30,turbo:1,sleep:600,sleepAt:[0xb7],...o});
const crazy=(name,o)=>pulsar(name,{codec:'crazy',max:6,lod:2,deb:20,sleep:1800,sleepAt:[0xb7,0xad],...o});
const areson=(name,o)=>pulsar(name,{max:6,btn:5,deb:20,turbo:0,sleep:0,...o});
const lamzu=(name,o)=>({name,write:true,source:LCFG,codec:'low',hz:1000,lod:1,deb:15,...o});
const shared=(name,who,hz,source,o)=>({name,write:true,who,hz,source,deb:[1,2,4,8,15,20],...o});
addMouseDriver({id:'compx',brand:'Pulsar / Lamzu / VGN / VXE / ATK',vendorIds:[0x3554,0x3710,0x373b,0x25a7],
  models:{
    '3554:f507':pulsar('Pulsar Xlite / X2 (kabel)',{cable:1}),'3554:f508':pulsar('Pulsar Xlite / X2'),'3554:f509':pulsar('Pulsar Xlite / X2 (odbiornik 4K)',{hz:4000}),
    '3710:5406':crazy('Pulsar CrazyLight',{hz:8000}),'3710:3414':crazy('Pulsar X2 CrazyLight (kabel)',{cable:1}),'3710:3527':crazy('Pulsar X3 LHD CrazyLight (kabel)',{cable:1}),
    '3710:5504':crazy('Pulsar Feinmann F01 Noctua',{codec:'noctua',hz:8000,lod:3}),'3710:7507':crazy('Pulsar Feinmann F01 Noctua (kabel)',{codec:'noctua',hz:8000,lod:3,cable:1}),
    '25a7:fa7c':areson('Pulsar X2 / VGN F1 (odbiornik Areson)',{hz:8000}),'25a7:fa7b':areson('Pulsar X2 (kabel, Areson)',{cable:1}),
    '3554:f50f':lamzu('Lamzu Atlantis (kabel)',{cable:1}),'3554:f50d':lamzu('Lamzu Atlantis'),'3554:f510':lamzu('Lamzu Atlantis (odbiornik 4K)',{hz:4000}),
    '3554:f58a':shared('VGN / VXE Dragonfly',WHO_VXE,1000,VCTL+', '+ATKC),'3554:f505':shared('VGN / VXE Dragonfly (odbiornik 4K)',WHO_VXE,4000,ATKC),
    ...Object.fromEntries([['f50b',1000],['f58d',4000],['f58e',1000]].map(([p,hz])=>['3554:'+p,shared('VGN / VXE (odbiornik)',WHO_VXE,hz,ATKC,{write:false})])),
    '3554:f58f':shared('VXE Dragonfly R1 SE (kabel)',WHO_VXE,1000,'vxe-r1se-plus-driver-decomp (mAbhishek0, MIT)',{write:false,cable:1}),
    '373b:103f':shared('VXE MAD R (kabel)',WHO_ATK,1000,MADR,{cable:1}),'373b:1040':shared('VXE MAD R / MAD R+',WHO_ATK,8000,MADR+', '+ATKC),'373b:104b':shared('VXE MAD R+',WHO_ATK,1000,ATKC),
    '373b:1085':shared('VXE Dragonfly R1 SE+',WHO_ATK,1000,'vxe-r1se-plus-driver-decomp (mAbhishek0, MIT)'),
    '373b:10c7':shared('VXE R1 NK (kabel)',WHO_ATK,1000,ATKC,{cable:1}),'373b:10c9':shared('VXE R1 NK',WHO_ATK,1000,ATKC),
    '373b:11b6':shared('ATK A9 Ultimate (kabel)',WHO_ATK,1000,ATKC,{cable:1}),'373b:11d9':shared('ATK A9 Ultimate',WHO_ATK,8000,ATKC),'373b:11fe':shared('ATK A9 Ultra Max 2.0',WHO_ATK,8000,ATKC),
    ...Object.fromEntries([['101a',1000],['101b',8000],['11a9',4000],['1278',8000]].map(([p,hz])=>['373b:'+p,shared('ATK / VXE (odbiornik)',WHO_ATK,hz,ATKC,{write:false})])),
    '373b:1119':seen('ATK A9 Ultra (kabel)','atkctl (cobanov, MIT)'),'373b:111a':seen('ATK A9 Ultra','atkctl (cobanov, MIT)'),
    '373b:1216':seen('ATK A9 Plus NK','atkctl (cobanov, MIT)'),'373b:1263':seen('ATK A9 Plus NK','atkctl (cobanov, MIT)'),
    '3554:f57a':seen('Kysona M600','OpenMKey (GPL-3.0, same numery)'),'3554:f57b':seen('Kysona M600 (kabel)','OpenMKey (GPL-3.0, same numery)'),
    ...Object.fromEntries([['1401','Xlite Wired'],['1402','X2 Wired'],['1403','X2H Wired'],['1404','X2A Wired'],['3401','Xlite v4'],['3409','X3 (kabel)'],['3410','X3 LHD (kabel)'],['5402','(odbiornik 1K)'],['5403','(odbiornik 8K)'],['5404','Feinmann F01']].map(([p,n])=>['3710:'+p,seen('Pulsar '+n,PML)]))},
  usable:(d,m)=>!m.why&&reportLen(d,'outputReports',8,0)>=16,
  create:(d,m)=>new CompX(d,m)});

/* ======== Keychron ========
   Dwa sposoby wysyłania, ten sam układ bloku ustawień: M1 przez raport feature 0x51, seria 8K przez raporty 0xB3–0xB6. */
const K={dpi:0x40,rate:0x41,sensor:0x42,debounce:0x43,sleep:0x0a,profile:0x0e};
class Keychron extends MouseDriver{
  constructor(d,model){super(d,model);this.fast=!!model.fast;this.hz=this.fast?[125,500,1000,2000,4000,8000]:[125,500,1000];this.gap=30}
  async block(cmd=this.fast?6:7){
    for(let i=0;;i++)try{
      const b=this.fast?await this.hid.query(0xb3,[cmd],(id,r)=>id===0xb4&&r[0]===cmd,{ms:900}):await this.hid.featureQuery(0x51,[cmd],{len:20,delay:this.gap});
      if(b[0]!==cmd||b.length<(this.fast?56:18))throw odd();return b}catch(e){if(i===2)throw e;await wait(this.gap)}}
  async cmd(cmd,...p){
    if(!this.fast){await this.hid.setFeature(0x51,[cmd,...p],20);await wait(this.gap);return}
    const r=await this.hid.query(0xb5,[cmd,...p],(id,r)=>id===0xb6&&r[0]===0xe4,{len:20});
    if(r[1])throw new Error('Myszka odrzuciła ustawienie.')}
  parse(b){
    const s={stages:Array.from({length:5},(_,i)=>le(b,5+i*2)),active:b[2]&15,rate:this.hz[this.fast?b[2]>>4:b[2]>>4&3]},f=b[15];
    if(s.active>4||!s.rate||b[16]!==5||s.stages.some(v=>v<50||v>26000))throw odd();
    s.extra={ripple:!!(f&4),snap:!!(f&8),motion:!!(f&16),debounce:b[17]};
    if(this.fast)s.extra.sleep=b[18];else if([1,2].includes(f&3))s.lod=f&3;
    return s}
  async read(){
    this.state=this.raw=null;const b=await this.block(),s=this.parse(b),[key,label,note]=DEB,own=[...new Set(b.slice(30,40))].filter(v=>v>0&&v<=50).sort((x,y)=>x-y);
    this.caps={stages:{max:5,min:5,fixed:true,ranges:[[this.fast?50:100,26000,50]]},rates:this.hz,extra:[MOTION,SNAP,RIPPLE]};
    if(s.lod)this.caps.lod=[[1,'1 mm'],[2,'2 mm']];
    /* Seria 8K sama podaje dozwolone czasy odbicia, a w M1 sprawdzono tylko 8–11 ms. */
    if(!this.fast)this.caps.extra.push({key,label:label+' (ms)',note,type:'range',min:8,max:11});else if(own.length)this.caps.extra.push({key,label,note,type:'select',options:own.map(v=>[v,v+' ms'])});
    if(this.fast){if(s.extra.sleep>=1&&s.extra.sleep<=240)this.caps.extra.push({key:'sleep',label:'Uśpienie po (minuty)',type:'range',min:1,max:240});
      if(b[50]>=1&&b[50]<=5&&b[1]<b[50])this.caps.profiles={count:b[50],active:b[1]}}
    this.raw=b;this.state=s;return copy(s)}
  /* Polecenia zapisu dla pól, w których stan a różni się od b. */
  jobs(a,b){
    const x=this.raw,out=[],ex=(s,k)=>s.extra[k],on=v=>v?1:2,j=(name,f)=>out.push({name,new:f(b),old:f(a)});
    if(!same(a.stages,b.stages)||a.active!==b.active)j(K.dpi,s=>[s.active,s.active,s.active,...s.stages.flatMap(v=>[v&255,v>>8]),5]);
    if(a.rate!==b.rate)j(K.rate,s=>{const c=this.hz.indexOf(s.rate);return this.fast?[c,c,0,1,2,3,4,5,6]:[c,c,c,0x7d,0,0xf4,1,0xe8,3]});
    if(a.lod!==b.lod||['ripple','snap','motion'].some(k=>ex(a,k)!==ex(b,k)))j(K.sensor,s=>[this.fast?x[15]&3:s.lod??x[15]&3,on(ex(s,'ripple')),on(ex(s,'snap')),on(ex(s,'motion')),0,(x[15]>>6&1)+1,...this.fast?[0,(x[52]&1)+1,0,0]:[]]);
    if(ex(a,'debounce')!==ex(b,'debounce'))j(K.debounce,s=>[ex(s,'debounce')]);
    if(this.fast&&ex(a,'sleep')!==ex(b,'sleep'))j(K.sleep,s=>[1,ex(s,'sleep')]);
    return out}
  async write(next){
    canWrite(this,next);validate(this.state,next,this.caps);
    const x=this.raw,b=await this.block(),plain=r=>[r[1],r[2]&0x30,...r.slice(5,19)],now=this.parse(b);
    if(!same(plain(b),plain(x)))throw new Error(CHANGED);
    const was={...this.state,active:now.active},want=copy(next);if(next.active===this.state.active)want.active=now.active;
    const jobs=this.jobs(was,want);if(!jobs.length)return;
    /* Po każdym poleceniu cały stan musi być taki, jak po zmianie tylko tego, co wysłaliśmy. */
    const part={[K.dpi]:s=>[s.stages,s.active],[K.rate]:s=>s.rate,[K.sensor]:s=>[s.lod,s.extra.ripple,s.extra.snap,s.extra.motion],[K.debounce]:s=>s.extra.debounce,[K.sleep]:s=>s.extra.sleep};
    await apply(jobs,async(j,k)=>{await this.cmd(j.name,...j[k]);if(!same(part[j.name](this.parse(await this.block())),part[j.name](k==='new'?want:was)))throw new Error(FAIL)});
    await this.read()}
  async useProfile(i){
    const p=this.caps.profiles;canWrite(this,{});if(!p||!Number.isInteger(i)||i<0||i>=p.count)throw new Error('Nie ma takiego profilu.');
    await this.cmd(K.profile,i,p.count);await wait(this.gap);if((await this.block())[1]!==i)throw new Error('Myszka nie zmieniła profilu.');await this.read()}
  async battery(){
    if(this.fast){const v=(await this.block())[19],p=v&127;return p>100?null:{pct:p,chg:v>127}}
    const p=(await this.block(6))[10];return p>100?null:{pct:p,chg:false}}
}
const TG='tailglow (CyberJody, GPL-3.0, same fakty o protokole)',SQ='squeak (Stoica-Mihai, MIT)',M1WHY='Zapis sprawdzono dotąd tylko na modelu M1.';
addMouseDriver({id:'keychron',brand:'Keychron',vendorIds:[0x3434],
  models:{'3434:d028':{name:'Keychron 8K (odbiornik Ultra-Link)',write:true,fast:true,source:SQ},'3434:d049':{name:'Keychron M6 8K (kabel)',write:true,fast:true,source:SQ},'3434:d035':{name:'Keychron M1 (kabel)',write:true,source:TG},
    ...Object.fromEntries([['d030','(odbiornik)'],['d031','(odbiornik)'],['d032','M3'],['d033','M3'],['d036','M3 mini'],['d03e','M3 mini'],['d03b','M2'],['d03d','M2 mini'],['d03f','M6'],['d044','M7']].map(([p,n])=>['3434:'+p,seen('Keychron '+n,TG,M1WHY)]))},
  usable:(d,m)=>!m.why&&(m.fast?reportLen(d,'outputReports',0xb3,0)>=56&&hasOut(d,0xb5):reportLen(d,'featureReports',0x51,0)>=20),
  create:(d,m)=>new Keychron(d,m)});

/* ======== Attack Shark X11 ========
   Bloki to raporty feature 4 (DPI), 5 (światło i czasy) i 6 (odświeżanie). Odczyt trzeba najpierw odblokować raportem 0xA0.
   Bufory mają numer raportu na początku, żeby pozycje zgadzały się z opisem protokołu. */
const X={dpi:4,light:5,rate:6,unlock:0xa0},XLEN={4:0x38,5:0x0f,6:0x09},XMIN={4:52,5:13,6:5},XHZ={8:125,4:250,2:500,1:1000};
/* Kody PAW3311 co 50 DPI to kolejne liczby bez tych, które czujnik pomija. */
const SKIP=new Set([7,13,20,26,33,40,46,53,60,66,73,80,86,93,100,106,113,120,126,133,140,146,153,160,166,173,180,186,193,200,206,213,220,226,233]),STEP3311=Array.from({length:235},(_,i)=>i+1).filter(v=>!SKIP.has(v));
const sum=(b,a,z)=>{let s=0;for(let i=a;i<z;i++)s+=b[i];return s&0xffff};
const XSUM={4:[3,50],5:[3,11]};
const xok=(r,b)=>!XSUM[r]||sum(b,...XSUM[r])===(b[XSUM[r][1]]<<8|b[XSUM[r][1]+1]);
const xdec=(x,y,dbl)=>{const i=STEP3311.indexOf(x);return i<0||y>1?NaN:(i+1)*(y?100:50)*(dbl?2:1)};
const xenc=v=>{const dbl=v>10000,t=dbl?v/2:v;return t>5000&&t%100===0?[STEP3311[t/100-1],1,dbl]:[STEP3311[t/50-1],0,dbl]};
class AttackShark extends MouseDriver{
  constructor(d,model){super(d,model);this.pause=250}
  async block(r){
    let err;
    for(let i=0;i<4;i++)try{
      if(i)await wait(this.pause);
      const ok=await this.hid.featureQuery(X.unlock,[r,XLEN[r],0,1,0,0,0],{delay:this.pause});
      if(ok[0]===1){const b=new Uint8Array([r,...await this.hid.getFeature(r)]);if(b.length<XMIN[r]||!xok(r,b))throw odd();return b}
      err=new Error('Myszka nie odpowiada. Porusz nią i spróbuj ponownie.')}catch(e){err=e}
    throw err}
  async read(){
    this.state=this.raw=null;const b={};for(const r of[X.dpi,X.light,X.rate])b[r]=await this.block(r);
    const d=b[X.dpi],slots=[0,1,2,3,4,5,6,7].filter(i=>d[5]>>i&1),stages=slots.map(i=>xdec(d[8+i],d[16+i],d[6]>>i&1)),active=slots.indexOf(d[24]-1),rate=XHZ[b[X.rate][3]];
    if(!rate||active<0||stages.some(v=>!(v>=50&&v<=26000))||d[3]&14||d[4]&14)throw odd();
    const s={stages,active,rate,extra:{snap:!!(d[3]&1),ripple:!!(d[4]&1)}},[key,label,note]=DEB,deb=b[X.light][10]*2;
    this.caps={stages:{max:8,min:1,ranges:[[50,10000,50],[10100,20000,100],[20200,22000,200]]},rates:[125,250,500,1000],extra:[SNAP,RIPPLE]};
    if(deb>=4&&deb<=50){s.extra.debounce=deb;this.caps.extra.push({key,label:label+' (ms)',note,type:'range',min:4,max:50,step:2})}
    this.slots=slots;this.raw=b;this.state=s;return copy(s)}
  /* Przez odbiornik zapis czasem ginie, dlatego sprawdzamy go i wysyłamy ponownie. */
  async put(r,v){for(let i=0;i<4;i++){if(i)await wait(this.pause);await this.hid.setFeature(r,v.slice(1));if(same([...await this.block(r)],[...v]))return}throw new Error(FAIL)}
  async write(next){
    canWrite(this,next);const was=this.state;validate(was,next,this.caps);
    const jobs=[],now={},plain=(r,b)=>[...b].filter((_,i)=>r!==X.dpi||![24,50,51].includes(i));
    for(const r of[X.dpi,X.light,X.rate]){now[r]=await this.block(r);if(!same(plain(r,now[r]),plain(r,this.raw[r])))throw new Error(CHANGED)}
    const d=now[X.dpi].slice(),l=now[X.light].slice(),q=now[X.rate].slice(),n=next.stages.length,slots=n===this.slots.length?this.slots:Array.from({length:n},(_,i)=>i);
    if(!same(next.stages,was.stages)){
      const o=now[X.dpi];d[5]=slots.reduce((m,i)=>m|1<<i,0);
      next.stages.forEach((v,k)=>{const i=slots[k],j=was.stages[k]===v?k:was.stages.indexOf(v),f=this.slots[j],[x,y,dbl]=j<0?xenc(v):[o[8+f],o[16+f],o[6]>>f&1];
        d[8+i]=x;d[16+i]=y;d[6]=dbl?d[6]|1<<i:d[6]&~(1<<i)});d[7]=d[6]}
    if(next.active!==was.active||slots!==this.slots)d[24]=slots[next.active]+1;
    if(next.extra.snap!==was.extra.snap)d[3]=d[3]&0xf0|+next.extra.snap;
    if(next.extra.ripple!==was.extra.ripple)d[4]=d[4]&0xf0|+next.extra.ripple;
    if(next.extra.debounce!==was.extra.debounce)l[10]=next.extra.debounce/2;
    if(next.rate!==was.rate){q[3]=+Object.keys(XHZ).find(k=>XHZ[k]===next.rate);q[4]=255-q[3]}
    for(const[r,v]of[[X.dpi,d],[X.light,l],[X.rate,q]]){if(same([...v],[...now[r]]))continue;
      if(XSUM[r]){const[a,z]=XSUM[r],s=sum(v,a,z);v[z]=s>>8;v[z+1]=s&255}jobs.push({r,new:v,old:now[r]})}
    if(!jobs.length)return;await apply(jobs,(j,k)=>this.put(j.r,j[k]));await this.read()}
}
const MC='mousectl (D3m0nZOnFire, MIT), attack-shark-x11-driver (HarukaYamamoto0, MIT)';
addMouseDriver({id:'attackshark',brand:'Attack Shark',vendorIds:[0x1d57],
  models:{'1d57:fa60':{name:'Attack Shark X11',write:true,source:MC},'1d57:fa55':{name:'Attack Shark X11 (kabel)',write:true,source:MC}},
  usable:d=>[4,5,6,0xa0].every(r=>hasFeature(d,r)),
  create:(d,m)=>new AttackShark(d,m)});
}
