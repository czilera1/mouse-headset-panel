'use strict';
/* Roccat: ustawienia w raportach feature. Fakty o protokole: libratbag (MIT), roccat-tools i rockcat-swarm (GPL), hid-roccat (jądro Linuksa).
   Raport 4 wybiera profil i rodzaj danych, a przy odczycie zwraca stan: 1 gotowe, 2 odrzucone, 3 zajęte. 5: aktywny profil, 6: ustawienia, 7: przyciski.
   Pozycje bajtów liczone są razem z numerem raportu, tak jak w źródłach. */
{
const STATUS=4,PROFILE=5,SETTINGS=6,BUTTONS=7,SELECT={6:0x80,7:0x90},RATE=[125,250,500,1000];
const PAUSE=150,POLL=50,TRIES=60; // Swarm czeka 150 ms przed pierwszym pytaniem o stan
const sum=(b,n)=>{let s=0;for(let i=0;i<n;i++)s+=b[i];return s&0xffff};
const sumOk=(b,at)=>sum(b,at)===(b[at]|b[at+1]<<8);
const seal=(b,at)=>{if(at){const s=sum(b,at);b[at]=s&255;b[at+1]=s>>8}return b};

/* Działania po 3 bajty: [rodzaj, modyfikatory, klawisz] */
const ACT3={left:1,right:2,middle:3,double:4,off:6,forward:7,back:8,'scroll-left':9,'scroll-right':10,'scroll-up':13,'scroll-down':14,'profile-cycle':16,'profile-up':17,'profile-down':18,
  'dpi-cycle':20,'dpi-up':21,'dpi-down':22,prev:33,next:34,play:35,stop:36,mute:37,'vol-up':38,'vol-down':39,'easy-shift':65};
/* Działania po 4 bajty: [0, 0, kod, grupa]. Klawisz: [0, klawisz, modyfikatory HID, 6] */
const ACT4={off:[0,0],left:[1,1],right:[2,1],middle:[3,1],double:[4,1],forward:[5,1],back:[6,1],'scroll-left':[7,1],'scroll-right':[8,1],'scroll-up':[9,1],'scroll-down':[10,1],
  'dpi-cycle':[1,2],'dpi-up':[2,2],'dpi-down':[3,2],'vol-up':[7,3],'vol-down':[8,3],'profile-cycle':[1,8],'profile-up':[2,8],'profile-down':[3,8],'easy-shift':[1,10]};
const MODS=[[1,4],[2,2],[4,8],[8,16]]; // [bit HID, bit Roccat]: Ctrl, Shift, Alt, Meta
const h2=n=>n.toString(16).padStart(2,'0');
/* Prawe modyfikatory zapisujemy jako lewe, bo Roccat zna tylko jeden rodzaj. */
function parseKey(a){const m=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a);if(!m)return null;const v=parseInt(m[1],16),k=parseInt(m[2],16);return k?[(v|v>>4)&15,k]:null}
function decodeButton(b){
  if(b.length===3){
    if(b[0]===5&&b[2]&&!(b[1]&~30))return'key:'+h2(MODS.reduce((n,[h,r])=>b[1]&r?n|h:n,0))+':'+h2(b[2]);
    if(!b[1]&&!b[2]){if(!b[0])return'off';const a=Object.keys(ACT3).find(k=>ACT3[k]===b[0]);if(a)return a}
  }else if(!b[0]){
    if(b[3]===6&&b[1])return'key:'+h2(b[2])+':'+h2(b[1]);
    const a=!b[1]&&Object.keys(ACT4).find(k=>same(ACT4[k],[b[2],b[3]]));if(a)return a}
  return'raw:'+hex(b)}
function encodeButton(a,M){
  const k=parseKey(a);
  if(!k&&!M.acts.includes(a))throw new Error('Tego działania nie da się ustawić w tej myszce.');
  if(M.bw===4)return k?[0,k[1],k[0],6]:[0,0,...ACT4[a]];
  if(k)return[5,MODS.reduce((n,[h,r])=>k[0]&h?n|r:n,0),k[1]];
  return[a==='off'&&M.off!==undefined?M.off:ACT3[a],0,0]}

/* Kody DPI czujnika w Kain 100 i Burst Core: od 200 do 8500 co 100. */
const CODES=[4,6,8,11,13,15,18,20,22,25,27,29,32,34,36,39,41,43,46,48,50,52,55,57,59,62,64,66,69,71,73,76,78,80,83,85,87,90,92,94,97,99,101,104,106,108,111,113,115,118,120,122,125,127,129,132,134,136,139,141,143,146,148,150,153,155,157,160,162,164,167,169,171,173,176,178,180,183,185,188,190,192,195,197].map((c,i)=>[c,200+i*100]);

const L='Lewy',R='Prawy',M3='Środkowy',WU='Kółko w górę',WD='Kółko w dół',TL='Kółko w lewo',TR='Kółko w prawo',FW='Boczny przedni',BK='Boczny tylny';
const KONE12=[L,R,M3,FW,BK,TL,TR,WU,WD,'Plus','Minus','Górny'],PURE=[L,R,M3,FW,BK,WU,WD,'Plus','Minus'];
const KOVA=[L,R,M3,'Lewy Smart Cast','Lewy boczny przedni','Lewy boczny tylny','Prawy Smart Cast','Prawy boczny przedni','Prawy boczny tylny','Górny',WU,WD];
const AIMO=[L,R,M3,TL,TR,WU,WD,FW,BK,'Boczny Easy-Shift','DPI w górę','DPI w dół'];
const NYTH=[L,R,M3,WU,WD,'Górny','Płetwa w lewo','Płetwa w prawo',...Array.from({length:12},(_,i)=>'Boczny '+(i+1))];
const TYON=[L,R,M3,BK,FW,'Pedał pod kciukiem','Manetka w górę','Manetka w dół','Lewy tylny','Lewy przedni','Prawy tylny','Prawy przedni','Płetwa w prawo','Płetwa w lewo',WU,WD];
const EMP=[L,R,M3,FW,BK,TL,TR,WU,WD,'Górny przedni','Górny tylny'],KAIN=[L,R,M3,WU,WD,FW,BK,'Przycisk DPI'];

/* Układ ustawień. size: długość, sum: miejsce sumy (0: brak), mask: włączone poziomy, act: aktywny, x i y: DPI, w: bajtów na DPI,
   unit i add: DPI = bajt*unit+add, codes: tabela kodów zamiast wzoru, rate: częstotliwość, snap: bajty z bitem prostowania ruchu,
   yEq: DPI w pionie zmieniaj tylko, gdy było równe poziomemu,
   btn: [długość raportu 7, miejsce sumy], names: przyciski (dalej te same z Easy-Shift), bw: bajtów na przycisk, sel: długość raportu 4. */
const A3=Object.keys(ACT3),A4=Object.keys(ACT4);
const def=o=>({sum:0,mask:6,act:12,x:7,w:1,unit:50,add:0,rate:19,bw:3,acts:A3,sel:3,...o});
const KONE=def({size:43,sum:41,y:13,btn:[77,75],names:KONE12});
const KPURE=def({size:31,sum:29,y:13,btn:[59,57],names:PURE});
const MIL=def({size:31,y:13,snap:[18],btn:[59,57],names:PURE,range:[100,5000,100]});
const NEW=def({size:41,sum:39,act:17,y:12,unit:100,add:100,rate:18,range:[100,12000,100]});
const LONG=def({mask:5,act:6,y:17,w:2,rate:29,bw:4,acts:A4,sel:4});
const F={
  plus:{...KONE,unit:100,range:[100,6000,100]}, xtd:{...KONE,range:[200,8200,50]},
  xtdo:{...KONE,size:46,sum:44,snap:[41,18],range:[100,6400,100]},
  pure:{...KPURE,range:[200,8200,50]},
  pureo:{...KPURE,y:undefined,act:17,codes:[[16,400],[0,800],[17,1200],[18,1600],[19,2000],[2,3200],[3,4000]]},
  mil:MIL, pure2:{...MIL,snap:undefined,sumAuto:29,range:[200,5000,50]},
  emp:{...NEW,btn:[71,69],names:EMP,off:0}, owl:{...NEW,size:35,sum:33,btn:[59,57],names:PURE}, leadr:{...NEW,size:35,sum:33,btn:[99,0],names:TYON},
  kova:def({size:28,sum:26,rate:13,btn:[75,0],names:KOVA,range:[250,7000,50]}),
  kovaa:def({size:37,sum:35,rate:13,btn:[75,0],names:KOVA,range:[100,7000,50]}),
  nyth:def({size:33,sum:31,act:17,w:2,unit:1,rate:18,btn:[123,0],names:NYTH,range:[200,12000,10]}),
  tyon:def({size:30,sum:28,rate:13,btn:[99,0],names:TYON,range:[200,8200,200]}),
  aimo:def({size:126,sum:124,mask:4,act:5,x:6,y:16,w:2,rate:26,snap:[27],btn:[75,0],names:AIMO,range:[100,16000,50]}),
  aimo1:def({size:105,sum:103,mask:4,act:10,x:5,rate:11,snap:[12],btn:[75,0],names:AIMO,range:[100,12000,50]}),
  kain:{...LONG,size:63,sum:61,btn:[69,67],names:KAIN,range:[50,16000,50]}, kain100:{...LONG,size:63,sum:61,btn:[69,67],names:KAIN,codes:CODES},
  burst:{...LONG,size:63,sum:61,btn:[69,67],names:KAIN,codes:CODES,fixed:true,acts:['left','right','middle','forward','back','scroll-up','scroll-down','dpi-cycle','easy-shift','off']},
  kpro:{...LONG,size:69,sum:67,fixed:true,yEq:true,debounce:true,range:[50,19000,50]}, kxp:{...LONG,size:174,sum:172,fixed:true,range:[50,19000,50]}
};

class Roccat extends MouseDriver{
  constructor(d,model){super(d,model);const M=this.M=F[model.f];this.raw=null;this.index=0;
    this.caps={stages:{max:5,min:1,ranges:M.codes?M.codes.map(c=>[c[1],c[1],1]).sort((a,b)=>a[0]-b[0]):[M.range],...(M.fixed&&{fixed:true})},rates:RATE,profiles:{count:5,active:null},extra:[]};
    if(M.names)this.caps.buttons={names:[...M.names,...M.names.map(n=>'Easy-Shift: '+n)],actions:M.acts,keys:true};
    if(M.snap)this.caps.extra.push({key:'snap',label:'Prostowanie ruchu',note:'Myszka sama wyrównuje linie. W grach lepiej wyłączyć.',type:'check'});
    if(M.debounce)this.caps.extra.push({key:'debounce',label:'Opóźnienie kliknięcia (ms)',note:'Wspólne dla wszystkich profili. Za małe może dawać podwójne kliknięcia.',type:'range',min:0,max:10,step:1})}

  /* Wysyła tyle bajtów, ile podają źródła; b zaczyna się od numeru raportu. Windows odrzuca raport krótszy niż zadeklarowany, więc tam dopełniamy zerami. */
  async put(b){
    const n=reportLen(this.d,'featureReports',b[0],b.length-1);if(n<b.length-1)throw new Error('Myszka ma inny format ustawień, niż znam. Nic nie zapisuję.');
    const out=new Uint8Array(/Windows/.test(navigator.userAgent)?n:b.length-1);out.set(b.slice(1));
    await this.hid.run(()=>this.d.sendFeatureReport(b[0],out));
    if(await this.ready()!==1)throw new Error('Myszka nie potwierdziła zapisu.')}
  /* Czeka, aż myszka skończy. Zwraca ostatni stan. */
  async ready(){
    let s;await wait(PAUSE);
    for(let i=0;i<TRIES;i++){s=(await this.hid.getFeature(STATUS))[0];if(s===1||s===4)return s;if(s===2)throw new Error('Myszka odrzuciła polecenie.');await wait(POLL)}
    throw new Error('Myszka jest zajęta. Spróbuj ponownie za chwilę.')}
  async get(id,n){const b=await this.hid.getFeature(id);if(b.length<n-1)throw new Error('Myszka przysłała za krótką odpowiedź.');return Uint8Array.from([id,...b.subarray(0,n-1)])}
  /* Wybór tylko wskazuje, co odczytać. Stan 4 znaczy, że myszka go nie przyjęła. */
  async fetch(id,p,n){
    for(let i=0;;i++){await this.hid.setFeature(STATUS,[p,SELECT[id]],this.M.sel-1);if(await this.ready()===1)break;if(i===2)throw new Error('Myszka nie przyjęła zapytania.')}
    const b=await this.get(id,n);if(b[1]!==(n&255)||b[2]!==p)throw new Error('Myszka przysłała dane w nieznanym układzie. Nic nie zmieniam.');return b}
  async profile(){const b=await this.get(PROFILE,3);if(b[1]!==3&&b[1]!==4||b[2]>4)throw new Error('Nie rozumiem numeru profilu z myszki.');return b[1]===4?this.get(PROFILE,4):b}

  async load(p){
    const M=this.M,bad=()=>{throw new Error('Dane z myszki mają złą sumę kontrolną. Spróbuj odczytać je ponownie.')},r={s:await this.fetch(SETTINGS,p,M.size)};
    if(M.sum&&!sumOk(r.s,M.sum))bad();
    if(M.btn){r.b=await this.fetch(BUTTONS,p,M.btn[0]);if(M.btn[1]&&!sumOk(r.b,M.btn[1]))bad()}
    if(M.debounce){r.t=await this.get(0x11,13);if(r.t[1]!==13||!sumOk(r.t,11))bad()}
    return r}
  sumAt(s){const M=this.M;return M.sum||(M.sumAuto&&sumOk(s,M.sumAuto)?M.sumAuto:0)}
  dpiAt(s,o){const M=this.M,v=M.w===2?s[o]|s[o+1]<<8:s[o];return M.codes?M.codes.find(c=>c[0]===v)?.[1]:v*M.unit+M.add}
  /* Numery włączonych poziomów (0–4) */
  slots(s){return[0,1,2,3,4].filter(i=>s[this.M.mask]>>i&1)}
  decode(r){
    const M=this.M,{s,b}=r,on=this.slots(s),stages=on.map(i=>this.dpiAt(s,M.x+i*M.w)),R=this.caps.stages.ranges,rate=RATE[s[M.rate]&15];
    if(!on.length||!stages.every(v=>v>=R[0][0]&&v<=R.at(-1)[1])||!rate||s[M.act]>4)throw new Error('Ustawienia w myszce wyglądają inaczej, niż oczekuję. Nic nie zmieniam.');
    const st={stages,active:Math.max(0,on.indexOf(s[M.act])),rate,extra:{}};
    if(b){st.buttons=this.caps.buttons.names.map((_,i)=>decodeButton(b.subarray(3+i*M.bw,3+(i+1)*M.bw)));
      if(!st.buttons.slice(0,M.names.length).includes('left'))throw new Error('W układzie przycisków nie ma lewego kliknięcia. Nic nie zmieniam.')}
    if(M.snap)st.extra.snap=!!(s[M.snap[0]]&1);if(M.debounce)st.extra.debounce=r.t[2];
    return st}
  async read(){
    this.raw=null;const p=(await this.profile())[2],r=await this.load(p),st=this.decode(r);
    this.raw=r;this.index=this.caps.profiles.active=p;this.state=structuredClone(st);return st}

  /* Zmienia tylko bajty pól, które się różnią. */
  encode(r,next){
    const M=this.M,was=this.decode(r),s=r.s.slice(),b=r.b?.slice(),t=r.t?.slice(),on=this.slots(s),bad=m=>{throw new Error(m)};
    if(!same(next.stages,was.stages)){
      const n=next.stages?.length,R=this.caps.stages.ranges;if(!n||n>5||M.fixed&&n!==on.length)bad('Zła liczba poziomów DPI.');
      const to=n===on.length?on:[0,1,2,3,4].slice(0,n),used=new Set(),cell=(o,i)=>r.s.slice(o+i*M.w,o+(i+1)*M.w);
      next.stages.forEach((v,i)=>{
        /* Poziom z niezmienionym DPI zachowuje swoje bajty, także osobne DPI w pionie. */
        const same1=was.stages[i]===v&&!used.has(i)?i:was.stages.findIndex((x,j)=>x===v&&!used.has(j)&&next.stages[j]!==v),o=to[i]*M.w;
        if(same1>=0){used.add(same1);s.set(cell(M.x,on[same1]),M.x+o);if(M.y)s.set(cell(M.y,on[same1]),M.y+o);return}
        if(!Number.isInteger(v)||snap(v,R)!==v)bad('Ta myszka nie obsługuje '+v+' DPI.');
        const c=M.codes?M.codes.find(x=>x[1]===v)[0]:(v-M.add)/M.unit,q=M.w===2?[c&255,c>>8]:[c];const eq2=same([...cell(M.x,to[i])],[...cell(M.y||M.x,to[i])]);s.set(q,M.x+o);if(M.y&&(eq2||!M.yEq))s.set(q,M.y+o)});
      if(n!==on.length)s[M.mask]=s[M.mask]&0xe0|(1<<n)-1}
    const now=this.slots(s);
    if(!Number.isInteger(next.active)||next.active<0||next.active>=now.length)bad('Zły aktywny poziom DPI.');
    if(next.active!==was.active||now.length!==on.length)s[M.act]=now[next.active];
    if(next.rate!==was.rate){const i=RATE.indexOf(next.rate);if(i<0)bad('Nieznana częstotliwość.');s[M.rate]=s[M.rate]&0xf0|i}
    const e=next.extra||{};
    if(M.snap&&e.snap!==undefined&&!!e.snap!==was.extra.snap)for(const o of M.snap)s[o]=s[o]&~1|(e.snap?1:0);
    if(M.debounce&&e.debounce!==undefined&&+e.debounce!==was.extra.debounce){const v=+e.debounce;if(!Number.isInteger(v)||v<0||v>10)bad('Opóźnienie kliknięcia musi być od 0 do 10 ms.');t[2]=v;seal(t,11)}
    if(b&&next.buttons){
      if(next.buttons.length!==was.buttons.length)bad('Zła liczba przycisków.');
      if(!next.buttons.slice(0,M.names.length).includes('left'))bad('Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.');
      next.buttons.forEach((a,i)=>{if(a!==was.buttons[i])b.set(encodeButton(a,M),3+i*M.bw)});
      if(!same([...b],[...r.b]))seal(b,M.btn[1])}
    if(!same([...s],[...r.s]))seal(s,this.sumAt(r.s));
    return{s,b,t}}
  async write(next){
    if(!this.model.write)throw new Error('Tego modelu nie da się jeszcze ustawiać.');
    if(!this.raw)throw new Error('Najpierw odczytaj ustawienia myszki.');
    const diff=(a,b)=>['s','b','t'].filter(k=>a[k]&&!same([...a[k]],[...b[k]])),old=this.raw,want=this.encode(old,next),todo=diff(want,old),p=this.index;
    if(!todo.length)return;
    if(diff(await this.load(p),old).length)throw new Error('Ustawienia w myszce zmieniły się od ostatniego odczytu. Odczytaj je ponownie.');
    try{for(const k of todo)await this.put(want[k]);if(diff(await this.load(p),want).length)throw new Error('Myszka zapisała coś innego, niż powinna.')}
    catch(e){this.raw=null;let back=false;try{for(const k of todo)await this.put(old[k]);back=!diff(await this.load(p),old).length}catch{}
      if(back)this.raw=old;
      throw new Error(e.message+(back?' Przywróciłem poprzednie ustawienia.':' Nie udało się cofnąć zapisu. Odłącz myszkę, podłącz ją i sprawdź ustawienia.'))}
    this.raw=want;this.state=this.decode(want)}
  async useProfile(i){
    if(!this.model.write)throw new Error('W tym modelu profil zmienisz tylko przyciskiem myszki.');
    if(!Number.isInteger(i)||i<0||i>4)throw new Error('Nie ma takiego profilu.');
    const b=await this.profile();if(b[2]!==i){b[2]=i;await this.put(b);if((await this.profile())[2]!==i)throw new Error('Myszka nie zmieniła profilu.')}
    this.raw=null;this.caps.profiles.active=i}
}

const RT='roccat-tools 5.9.1 (GPL, tylko fakty)',RS='rockcat-swarm (GPL, tylko fakty)',LR='libratbag (MIT)';
const m=(name,f,write,...src)=>({name,f,write,source:src.join(', ')});
addMouseDriver({id:'roccat',brand:'Roccat',vendorIds:[0x1e7d],models:{
  '1e7d:2d51':m('Roccat Kone[+]','plus',true,RT,RS),
  '1e7d:2e22':m('Roccat Kone XTD','xtd',true,LR,RT,RS),
  '1e7d:2e23':m('Roccat Kone XTD Optical','xtdo',true,RT,RS),
  '1e7d:2dbe':m('Roccat Kone Pure','pure',true,LR,RT,RS),
  '1e7d:2dcb':m('Roccat Kone Pure (2dcb)','pure2',true,LR),
  '1e7d:2db4':m('Roccat Kone Pure Optical','pureo',true,RT,RS),
  '1e7d:2dbf':m('Roccat Kone Pure Military','mil',true,RT,RS),
  '1e7d:2dc2':m('Roccat Kone Pure Optical Black','mil',true,LR,RT,RS),
  '1e7d:2e24':m('Roccat Kone EMP','emp',true,LR,RS),
  '1e7d:2dcd':m('Roccat Kone Pure Owl-Eye','owl',false,RS+': układ z programu producenta, niesprawdzony'),
  '1e7d:2e4c':m('Roccat Leadr','leadr',false,RS+': układ z programu producenta, niesprawdzony'),
  '1e7d:2e4e':m('Roccat Leadr','leadr',false,RS+': układ z programu producenta, niesprawdzony'),
  '1e7d:2cee':m('Roccat Kova 2016','kova',true,RT,RS),'1e7d:2cef':m('Roccat Kova 2016','kova',true,RT,RS),'1e7d:2cf0':m('Roccat Kova 2016','kova',true,RT,RS),
  '1e7d:2cf1':m('Roccat Kova AIMO','kovaa',true,RS),'1e7d:2cf2':m('Roccat Kova AIMO','kovaa',true,RS),'1e7d:2cf3':m('Roccat Kova AIMO','kovaa',true,RS),
  '1e7d:2e7c':m('Roccat Nyth','nyth',true,RT,RS),'1e7d:2e7d':m('Roccat Nyth','nyth',true,RT,RS),
  '1e7d:2e4a':m('Roccat Tyon','tyon',true,RT,RS),'1e7d:2e4b':m('Roccat Tyon','tyon',true,RT,RS),
  '1e7d:2e2c':m('Roccat Kone AIMO Remastered','aimo',true,RS),
  '1e7d:2e27':m('Roccat Kone AIMO','aimo1',false,RS+': układ z programu producenta, niesprawdzony'),
  '1e7d:2d5c':m('Roccat Kain 120 AIMO','kain',true,RS),
  '1e7d:2d00':m('Roccat Kain 100 AIMO','kain100',false,RS+': niesprawdzony na sprzęcie'),
  '1e7d:2de6':m('Roccat Burst Core','burst',true,'Nucs/ROCCATSwarmApi (tylko fakty)',RS),
  '1e7d:2c88':m('Roccat Kone Pro','kpro',true,'Tobbesson/roccat-konepro-linux (tylko fakty)',RS),
  '1e7d:2c8b':m('Roccat Kone XP','kxp',false,RS+': miejsce DPI tylko w przybliżeniu')},
  usable:d=>[STATUS,PROFILE,SETTINGS].every(id=>findReport(d,'featureReports',id)),
  create:(d,model)=>new Roccat(d,model)});
}
