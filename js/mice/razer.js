'use strict';
/* Myszki Razer. Polecenia to raport feature 0 o długości 90 bajtów:
   0 stan, 1 numer transakcji, 5 długość danych, 6 klasa, 7 polecenie (od 0x80 to odczyt), 8–87 dane, 88 suma XOR bajtów 2–87.
   Fakty o protokole: openrazer (GPL-2.0, bez kopiowania kodu) i razerqdhid (MIT). DPI, przyciski i rolka trafiają do profilu 1 w pamięci myszki. */
{
const LEN=90, PROFILE=1, BUSY=1, DONE=2, FAIL=3, ASLEEP=4, UNSUPPORTED=5;
const OPENRAZER='openrazer (driver/razermouse_driver.c)', QDHID=' i razerqdhid (przyciski)';

/* numer: [nazwa, największe DPI, transakcje, czekanie na odpowiedź w ms, cechy]
   transakcje kolejno dla: odczytu i zapisu odświeżania, DPI, poziomów DPI, uśpienia, baterii; F=0xff, 3=0x3f, 1=0x1f, -=brak
   cechy: A baterie bez informacji o ładowaniu, H odświeżanie do 8000 Hz, S przełączana rolka */
const ROWS={
'002f':['Imperator',6400,'FFF---'],
'0032':['Ouroboros',8200,'FFF-FF'],
'0034':['Taipan',8200,'FFF---'],
'0039':['Orochi 2013',6400,'FFF---'],
'003e':['Naga Epic Chroma',8200,'FFF-FF'],
'003f':['Naga Epic Chroma (stacja)',8200,'FFF-FF'],
'0040':['Naga 2014',8200,'FFF---'],
'0043':['DeathAdder Chroma',10000,'FFF---'],
'0044':['Mamba (kabel)',16000,'F3F-FF'],
'0045':['Mamba (odbiornik)',16000,'F3F-FF'],
'0046':['Mamba TE',16000,'--F---'],
'0048':['Orochi Chroma',8200,'FFF-F-'],
'004c':['Diamondback Chroma',16000,'--F---'],
'004f':['DeathAdder 2000',2000,'FFF---'],
'0050':['Naga Hex V2',16000,'333---'],
'0053':['Naga Chroma',16000,'FFF---'],
'0054':['DeathAdder 3500',3500,'FFF---'],
'0059':['Lancehead',16000,'333FF3'],
'005a':['Lancehead (odbiornik)',16000,'333FF3'],
'005b':['Abyssus V2',5000,'FFF---'],
'005c':['DeathAdder Elite',16000,'333---'],
'005e':['Abyssus 2000',2000,'FFF---'],
'005f':['DeathAdder 2000',2000,'FFF---'],
'0060':['Lancehead TE',16000,'333F--'],
'0062':['Atheris (odbiornik)',7200,'111FF1',400,'A'],
'0064':['Basilisk',16000,'333---'],
'0065':['Basilisk Essential',6400,'333F--'],
'0067':['Naga Trinity',16000,'FFF---'],
'006a':['Abyssus Elite D.Va',7200,'FFF---'],
'006b':['Abyssus Essential',7200,'FFF---'],
'006c':['Mamba Elite',16000,'FF1---'],
'006e':['DeathAdder Essential',6400,'FFF---'],
'006f':['Lancehead Wireless (odbiornik)',16000,'333FF1',31],
'0070':['Lancehead Wireless (kabel)',16000,'333FF1',31],
'0071':['DeathAdder Essential White',6400,'FFF---'],
'0072':['Mamba Wireless (odbiornik)',16000,'333-F3',31],
'0073':['Mamba Wireless (kabel)',16000,'333-F3',31],
'0077':['Pro Click (odbiornik)',16000,'1111F1',31],
'0078':['Viper',16000,'FFFF--'],
'007a':['Viper Ultimate (kabel)',20000,'FFFFFF',60],
'007b':['Viper Ultimate (odbiornik)',20000,'FFFFFF',60],
'007c':['DeathAdder V2 Pro (kabel)',20000,'333FF3',60],
'007d':['DeathAdder V2 Pro (odbiornik)',20000,'333FF3',60],
'0080':['Pro Click (kabel)',16000,'1111F1',31],
'0083':['Basilisk X HyperSpeed',16000,'FFFFFF',31,'A'],
'0084':['DeathAdder V2',20000,'333---'],
'0085':['Basilisk V2',20000,'111---'],
'0086':['Basilisk Ultimate (kabel)',20000,'F11-F1',31],
'0088':['Basilisk Ultimate (odbiornik)',20000,'F11-F1',31],
'008a':['Viper Mini',8500,'FFFF--'],
'008c':['DeathAdder V2 Mini',8500,'333F--'],
'008d':['Naga Left Handed 2020',20000,'111---'],
'008f':['Naga Pro (kabel)',20000,'111111'],
'0090':['Naga Pro (odbiornik)',20000,'111111',31],
'0091':['Viper 8K',20000,'11FF--',1,'H'],
'0094':['Orochi V2 (odbiornik)',18000,'1111F1',400,'A'],
'0096':['Naga X',18000,'111F--'],
'0098':['DeathAdder Essential 2021',6400,'FFF---'],
'0099':['Basilisk V3',26000,'111F--',1,'S'],
'009a':['Pro Click Mini (odbiornik)',12000,'111111',31],
'009c':['DeathAdder V2 X HyperSpeed',14000,'111111',31,'A'],
'009e':['Viper Mini SE (kabel)',30000,'111111',60,'H'],
'009f':['Viper Mini SE (odbiornik)',30000,'111111',60,'H'],
'00a1':['DeathAdder V2 Lite',8500,'111F--'],
'00a3':['Cobra',8500,'FFFF--'],
'00a5':['Viper V2 Pro (kabel)',30000,'111111',31],
'00a6':['Viper V2 Pro (odbiornik)',30000,'111111',31],
'00a7':['Naga V2 Pro (kabel)',30000,'111111',31],
'00a8':['Naga V2 Pro (odbiornik)',30000,'111111',31],
'00aa':['Basilisk V3 Pro (kabel)',30000,'111111',31,'S'],
'00ab':['Basilisk V3 Pro (odbiornik)',30000,'111111',31,'S'],
'00af':['Cobra Pro (kabel)',30000,'111111',31],
'00b0':['Cobra Pro (odbiornik)',30000,'111111',31],
'00b2':['DeathAdder V3',30000,'1111--',1,'H'],
'00b3':['HyperPolling Wireless Dongle',30000,'111111',60,'H'],
'00b4':['Naga V2 HyperSpeed (odbiornik)',30000,'111111',31,'A'],
'00b6':['DeathAdder V3 Pro (kabel)',35000,'111111',31],
'00b7':['DeathAdder V3 Pro (odbiornik)',35000,'111111',31],
'00b8':['Viper V3 HyperSpeed',30000,'111111',60,'A'],
'00b9':['Basilisk V3 X HyperSpeed',18000,'111111',31,'A'],
'00be':['DeathAdder V4 Pro (kabel)',45000,'111111',31,'H'],
'00bf':['DeathAdder V4 Pro (odbiornik)',45000,'111111',31,'H'],
'00c0':['Viper V3 Pro (kabel)',35000,'111111',31],
'00c1':['Viper V3 Pro (odbiornik)',35000,'111111',60,'H'],
'00c2':['DeathAdder V3 Pro (kabel)',35000,'111111',31],
'00c3':['DeathAdder V3 Pro (odbiornik HyperPolling)',35000,'111111',31,'H'],
'00c4':['DeathAdder V3 HyperSpeed (kabel)',26000,'111111',31],
'00c5':['DeathAdder V3 HyperSpeed (odbiornik)',26000,'111111',31],
'00c7':['Pro Click V2 Vertical (kabel)',30000,'111111',31],
'00c8':['Pro Click V2 Vertical (odbiornik)',30000,'111111',31],
'00cb':['Basilisk V3 35K',35000,'1111--',1,'S'],
'00cc':['Basilisk V3 Pro 35K (kabel)',35000,'111111',31,'S'],
'00cd':['Basilisk V3 Pro 35K (odbiornik)',35000,'111111',31,'S'],
'00d0':['Pro Click V2 (kabel)',30000,'111111',31],
'00d1':['Pro Click V2 (odbiornik)',30000,'111111',31],
'00d3':['Basilisk Mobile (kabel)',18000,'111111',31,'A'],
'00d4':['Basilisk Mobile (odbiornik)',18000,'111111',31,'A'],
'00da':['Cobra HyperSpeed (kabel)',26000,'111111',31],
'00db':['Cobra HyperSpeed (odbiornik)',26000,'111111',31],
'00de':['Viper V3 Pro SE (kabel)',35000,'111111',31],
'00df':['Viper V3 Pro SE (odbiornik)',35000,'111111',60],
'00e0':['Orochi V2 2026 (odbiornik)',18000,'1111F1',400,'A'],
'00e5':['Viper V4 Pro (kabel)',50000,'111111',60,'H'],
'00e6':['Viper V4 Pro (odbiornik)',50000,'111111',60,'H'],
};
/* Modele rozpoznawane, ale bez ustawień: strona do nich nie sięga albo nie ma opisu protokołu. */
const OLD='Ten starszy model używa innych poleceń, których program nie obsługuje.',NEW='Nie ma jeszcze otwartego opisu protokołu tego modelu.';
const PHANTOM='Przeglądarka nie dosięga ustawień tego modelu. Sprawdził to projekt razerqdhid.';
const NO={
'0013':['Orochi 2011',OLD],'0015':['Naga',OLD],'0016':['DeathAdder 3.5G',OLD],'001f':['Naga Epic',OLD],'0020':['Abyssus 1800',OLD],'0024':['Mamba 2012 (kabel)',OLD],'0025':['Mamba 2012 (odbiornik)',OLD],
'0029':['DeathAdder 3.5G Black',OLD],'002e':['Naga 2012',OLD],'0036':['Naga Hex Red',OLD],'0037':['DeathAdder 2013',OLD],'0038':['DeathAdder 1800',OLD],'0041':['Naga Hex',OLD],'0042':['Abyssus',OLD],
'0095':['Orochi V2 (Bluetooth)','Przez Bluetooth nie da się zmieniać ustawień. Użyj odbiornika USB.'],
'00d6':['Basilisk V3 Pro 35K Phantom Green (kabel)',PHANTOM],'00d7':['Basilisk V3 Pro 35K Phantom Green (odbiornik)',PHANTOM],
'00e2':['Basilisk V4 Pro (kabel)',NEW],'00e3':['Basilisk V4 Pro (odbiornik)',NEW],'00e7':['Naga V3 Pro (kabel)',NEW],'00e8':['Naga V3 Pro (odbiornik)',NEW],'00eb':['Basilisk V4 HyperSpeed',NEW]};

/* Przyciski: numery potwierdzone przez razerqdhid na tych modelach */
const BASILISK=[[1,'Lewy'],[2,'Prawy'],[3,'Środkowy'],[4,'Boczny tylny'],[5,'Boczny przedni'],[15,'Boczny celowniczy'],[9,'Rolka w górę'],[10,'Rolka w dół'],[0x34,'Rolka w lewo'],[0x35,'Rolka w prawo'],[0x6a,'Pod rolką, bliżej rolki'],[0x60,'Pod rolką, dalej od rolki'],[14,'Na spodzie']];
const NAGA=[[1,'Lewy'],[2,'Prawy'],[3,'Środkowy'],[0x34,'Rolka w lewo'],[0x35,'Rolka w prawo'],[9,'Rolka w górę'],[10,'Rolka w dół'],[11,'DPI w górę'],[12,'DPI w dół'],...Array.from({length:12},(_,i)=>[0x40+i,'Kciuk '+(i+1)])];
const BUTTONS={'0099':BASILISK,'00aa':BASILISK,'00ab':BASILISK,'00b4':NAGA};
/* Działanie: [rodzaj, długość danych, dane], zawsze 7 bajtów */
const ACTIONS={left:[1,1,1],right:[1,1,2],middle:[1,1,3],back:[1,1,4],forward:[1,1,5],'scroll-up':[1,1,9],'scroll-down':[1,1,10],'scroll-left':[1,1,0x68],'scroll-right':[1,1,0x69],double:[11,1,1],
  'dpi-up':[6,1,1],'dpi-down':[6,1,2],'dpi-cycle':[6,1,6],'profile-up':[7,1,1],'profile-down':[7,1,2],'profile-cycle':[7,1,4],
  play:[10,2,0,0xcd],next:[10,2,0,0xb5],prev:[10,2,0,0xb6],stop:[10,2,0,0xb7],'vol-up':[10,2,0,0xe9],'vol-down':[10,2,0,0xea],mute:[10,2,0,0xe2],off:[0,0]};
const seven=a=>[...a,0,0,0,0,0,0,0].slice(0,7);
const BYCODE=Object.fromEntries(Object.entries(ACTIONS).map(([k,v])=>[hex(seven(v)),k]));
const decode=b=>BYCODE[hex(b)]||(b[0]===2&&b[1]===2&&!b[4]&&!b[5]&&!b[6]?'key:'+hex([b[2]])+':'+hex([b[3]]):'raw:'+hex(b));
function encode(a){
  if(Object.hasOwn(ACTIONS,a))return seven(ACTIONS[a]);
  const k=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a);if(k)return seven([2,2,parseInt(k[1],16),parseInt(k[2],16)]);
  const r=/^raw:([0-9a-f]{14})$/.exec(a);if(r)return r[1].match(/../g).map(x=>parseInt(x,16));
  throw new Error('Tego działania nie da się przypisać do przycisku.')}

/* Odświeżanie: zwykłe w ms, a w modelach H własne kody */
const SLOW={1:1000,2:500,4:250,8:125}, FAST={1:8000,2:4000,4:2000,8:1000,16:500,32:250,64:125};
const codeOf=(T,hz)=>+Object.keys(T).find(k=>T[k]===hz);
const TX={F:0xff,3:0x3f,1:0x1f};
const ODD='Myszka podała dane, których program nie rozumie, więc niczego nie zmienia: ';
const WHEEL=[
  {id:0x14,key:'wheel',label:'Tryb rolki',type:'select',options:[[0,'Ze skokiem'],[1,'Swobodny']]},
  {id:0x16,key:'accel',label:'Przyspieszanie rolki',note:'Szybkie kręcenie przewija więcej',type:'check'},
  {id:0x17,key:'reel',label:'Automatyczny tryb rolki',note:'Rolka kręci się swobodnie, gdy zakręcisz nią szybko',type:'check'}];
const IDLE={key:'idle',label:'Uśpienie po (sekundy)',note:'Po tylu sekundach bez ruchu myszka zasypia',type:'range',min:60,max:900,step:1};

class Razer extends MouseDriver{
  constructor(d,model){
    super(d,model);const pid=hex4(d.productId),r=ROWS[pid];if(!r)return;
    const[,max,tx,ms=1,flags='']=r;this.max=max;this.ms=ms;this.pid=pid;
    [this.tRate,this.tRateSet,this.tDpi,this.tStages,this.tIdle,this.tBat]=[...tx].map(c=>TX[c]);
    this.aa=flags.includes('A');this.fast=flags.includes('H');this.btn=BUTTONS[pid];
    const c=this.caps={stages:this.tStages?{max:5,min:1,ranges:[[100,max,50]]}:{max:1,min:1,fixed:true,ranges:[[100,max,50]]}};
    if(this.tRate)c.rates=this.fast&&pid!=='009e'?[125,500,1000,2000,4000,8000]:[125,500,1000];
    if(this.btn)c.buttons={names:this.btn.map(b=>b[1]),actions:Object.keys(ACTIONS),keys:true};
    const ex=[...(flags.includes('S')?WHEEL:[]),...(this.tIdle?[IDLE]:[])];if(ex.length)c.extra=ex.map(({id,...x})=>x)}

  /* Odpowiedź bez numeru raportu. Starsze Chromium na Windows zostawia zero na początku, więc szukamy powtórzonego polecenia. */
  async answer(cls,id){
    const v=await this.d.receiveFeatureReport(0),b=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
    const o=[0,1].find(o=>b.length>=o+LEN&&b[o+6]===cls&&b[o+7]===id);return o===undefined?null:b.slice(o,o+LEN)}
  /* Jedno polecenie. echo: tyle pierwszych bajtów danych musi wrócić bez zmian, żeby nie pomylić odpowiedzi. */
  ask(t,cls,id,args,size=args.length,echo=0){return this.hid.run(async()=>{
    const out=new Uint8Array(LEN);out.set([0,t,0,0,0,size,cls,id,...args]);for(let i=2;i<88;i++)out[88]^=out[i];
    let st;
    for(let n=0;n<3;n++){
      if(n)await wait(50);
      await this.d.sendFeatureReport(0,this.hid.pad('featureReports',0,out));st=undefined;
      for(let i=0;i<8;i++){
        await wait(i?Math.min(100,this.ms+10*i):this.ms);const b=await this.answer(cls,id);
        if(!b||echo&&!same([...b.slice(8,8+echo)],args.slice(0,echo)))continue;
        st=b[0];if(st===DONE)return{size:b[5],a:b.slice(8,88)};if(st!==BUSY&&st!==0)break}
      if(st===FAIL||st===UNSUPPORTED)throw Object.assign(new Error('Myszka odrzuciła polecenie (kod '+st+').'),{unsupported:st===UNSUPPORTED})}
    if(st===BUSY&&id<0x80)return null; // część modeli zgłasza „zajęta”, choć zapis wykonała; sprawdzi to odczyt
    throw new Error(st===ASLEEP?'Myszka śpi albo jest poza zasięgiem. Porusz nią i spróbuj ponownie.':'Myszka nie odpowiada. Porusz nią, zamknij Razer Synapse i spróbuj ponownie.')})}

  async read(){
    if(!this.max)throw new Error(this.model.why||'Tego modelu nie da się odczytać.');
    const s={},raw={},c=this.caps,dpiOk=v=>v>=100&&v<=50000;
    if(this.tStages){
      const{a,size}=await this.ask(this.tStages,4,0x86,[PROFILE],38),n=a[2];
      if(n<1||n>5||size<3+7*n||a[1]<1||a[1]>n)throw new Error(ODD+'poziomy DPI.');
      raw.rows=Array.from({length:n},(_,i)=>[...a.slice(3+7*i,10+7*i)]);raw.stages=[PROFILE,...a.slice(1,38)];
      s.stages=raw.rows.map(r=>r[1]<<8|r[2]);if(!raw.rows.every(r=>dpiOk(r[1]<<8|r[2])&&dpiOk(r[3]<<8|r[4])))throw new Error(ODD+'DPI.');s.active=a[1]-1;
    }else{
      const{a}=await this.ask(this.tDpi,4,0x85,[this.pid==='0039'||this.pid==='002f'?PROFILE:0],7);
      raw.dpi=[PROFILE,...a.slice(1,5),0,0];s.stages=[a[1]<<8|a[2]];if(!dpiOk(s.stages[0])||!dpiOk(a[3]<<8|a[4]))throw new Error(ODD+'DPI.');s.active=0}
    /* Myszka po aktualizacji może mieć wyższe DPI, niż zna openrazer */
    c.stages.ranges[0][1]=Math.max(this.max,...s.stages.map(v=>Math.ceil(v/50)*50));
    s.rate=null;
    if(this.tRate){
      const{a}=await(this.fast?this.ask(this.tRate,0,0xc0,[0],1):this.btn?this.ask(this.tDpi,0,0x8e,[PROFILE],2):this.ask(this.tRate,0,0x85,[],1));
      raw.rate=this.fast||this.btn?a[1]:a[0];s.rate=(this.fast?FAST:SLOW)[raw.rate];if(!s.rate)throw new Error(ODD+'odświeżanie.')}
    if(this.btn){
      raw.buttons=[];for(const[n]of this.btn)raw.buttons.push([...(await this.ask(this.tDpi,2,0x8c,[PROFILE,n,0],10,3)).a.slice(3,10)]);
      s.buttons=raw.buttons.map(decode)}
    s.extra={};
    for(const x of[...(c.extra||[])]){
      try{const{a}=x.key==='idle'?await this.ask(this.tIdle,7,0x83,[],2):await this.ask(TX[1],2,0x80|WHEEL.find(w=>w.key===x.key).id,[PROFILE],2);
        if(x.key!=='idle'&&a[1]>1)throw new Error(ODD+x.label+'.');
        s.extra[x.key]=x.key==='idle'?a[0]<<8|a[1]:x.type==='check'?!!a[1]:a[1]
      }catch(e){if(!e.unsupported)throw e;c.extra=c.extra.filter(y=>y!==x)}}
    this.raw=raw;this.state=structuredClone(s);return s}

  /* Bajty poziomów DPI. Niezmienione poziomy zachowują swoje bajty, także osobne DPI w pionie. */
  stageBytes(l,active){
    const old=this.raw.rows,rows=l.map((v,i)=>{const is=r=>r&&(r[1]<<8|r[2])===v,r=is(old[i])?old[i]:old.find(is);return[old[i]?.[0]??old[0][0]+i,...(r?r.slice(1):[v>>8,v&255,v>>8,v&255,0,0])]}).flat();
    return[PROFILE,active+1,l.length,...rows,...Array(35-rows.length).fill(0)]}
  check(n,s){
    const c=this.caps,bad=m=>{throw new Error(m)},R=c.stages.ranges[0];
    if(!Array.isArray(n.stages)||n.stages.length<1||n.stages.length>c.stages.max||!n.stages.every(v=>Number.isInteger(v)&&v>=R[0]&&v<=R[1]))bad('Nieprawidłowe poziomy DPI.');
    if(!Number.isInteger(n.active)||n.active<0||n.active>=n.stages.length)bad('Nieprawidłowy poziom startowy.');
    if(n.rate!==s.rate&&!c.rates?.includes(n.rate))bad('Myszka nie ma takiego odświeżania.');
    if(this.btn){
      if(n.buttons?.length!==this.btn.length)bad('Nieprawidłowa lista przycisków.');
      if(!n.buttons.includes('left'))bad('Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.');
      if(n.buttons.some(a=>a?.startsWith?.('raw:')&&!s.buttons.includes(a)))bad('Tego działania nie da się przypisać do przycisku.')}
    for(const x of c.extra||[]){const v=n.extra?.[x.key];if(v===s.extra[x.key])continue;
      if(x.type==='check'?typeof v!=='boolean':x.type==='select'?!x.options.some(o=>o[0]===v):!(Number.isInteger(v)&&v>=x.min&&v<=x.max))bad('Nieprawidłowa wartość: '+x.label+'.')}}

  async write(next){
    if(!this.model.write||!this.max)throw new Error('Tego modelu nie da się jeszcze ustawiać.');
    if(!this.state)await this.read();
    const seen=structuredClone(this.state);if(!same(await this.read(),seen))throw new Error('Ustawienia myszki zmieniły się od ostatniego odczytu. Kliknij „Odczytaj ponownie” i spróbuj jeszcze raz.');
    const s=this.state,raw=this.raw,n={stages:next.stages,active:next.active,rate:next.rate??null,...(this.btn&&{buttons:next.buttons}),extra:Object.fromEntries((this.caps.extra||[]).map(x=>[x.key,next.extra?.[x.key]]))};
    this.check(n,s);
    const jobs=[],add=(f,to,from)=>jobs.push([()=>f(to),()=>f(from)]);
    if(!same([n.stages,n.active],[s.stages,s.active])){
      if(this.tStages)add(b=>this.ask(this.tStages,4,6,b),this.stageBytes(n.stages,n.active),raw.stages);
      else{const v=n.stages[0];add(b=>this.ask(this.tDpi,4,5,b),[PROFILE,v>>8,v&255,v>>8,v&255,0,0],raw.dpi)}}
    if(n.rate!==s.rate)add(v=>this.setRate(v),codeOf(this.fast?FAST:SLOW,n.rate),raw.rate);
    if(this.btn){
      /* Najpierw nowe lewe kliknięcie, żeby ani przez chwilę go nie brakowało */
      const ch=n.buttons.map((a,i)=>[a,i]).filter(([a,i])=>a!==s.buttons[i]).sort((x,y)=>(y[0]==='left')-(x[0]==='left'));
      for(const[a,i]of ch)add(b=>this.ask(this.tDpi,2,0x0c,[PROFILE,this.btn[i][0],0,...b]),encode(a),raw.buttons[i])}
    for(const x of this.caps.extra||[]){const v=n.extra[x.key],o=s.extra[x.key];if(v===o)continue;
      if(x.key==='idle')add(v=>this.ask(this.tIdle,7,3,[v>>8,v&255]),v,o);else add(v=>this.ask(TX[1],2,WHEEL.find(w=>w.key===x.key).id,[PROFILE,+v]),v,o)}
    if(!jobs.length)return;
    let done=0,why='Myszka zapamiętała inne wartości.';
    try{for(const[go]of jobs){done++;await go()}if(same(await this.read(),n))return}catch(e){why=e.message}
    let back=false;
    for(const[,undo]of jobs.slice(0,done).reverse())await undo().catch(()=>{}); // o wyniku decyduje odczyt
    try{back=same(await this.read(),s)}catch{}
    throw new Error('Zapis się nie udał. '+why+(back?' Przywrócono poprzednie ustawienia.':' Nie udało się przywrócić poprzednich ustawień. Odczytaj myszkę ponownie i sprawdź je.'))}
  async setRate(v){
    if(!this.fast)return this.btn?this.ask(this.tDpi,0,0x0e,[PROFILE,v]):this.ask(this.tRateSet,0,5,[v]);
    /* Te modele dostają polecenie dwa razy, z 0 i z 1 na początku */
    await this.ask(this.tRateSet,0,0x40,[0,v]);await this.ask(['0091','00b3','00c3'].includes(this.pid)?0xff:this.tRateSet,0,0x40,[1,v])}

  async battery(){
    if(!this.tBat)return null;
    try{const l=await this.ask(this.tBat,7,0x80,[],2),c=this.aa?null:await this.ask(this.tBat,7,0x84,[],2);return{pct:Math.round(l.a[1]/255*100),chg:!!c?.a[1]}}
    catch(e){if(e.unsupported)return null;throw e}}
}

const models={};
for(const[p,r]of Object.entries(ROWS))models['1532:'+p]={name:'Razer '+r[0],write:true,source:OPENRAZER+(BUTTONS[p]?QDHID:'')};
for(const[p,[n,why]]of Object.entries(NO))models['1532:'+p]={name:'Razer '+n,write:false,why,source:why===NEW?'zgłoszenia openrazer (sam numer USB)':why===PHANTOM?'razerqdhid (PR 6)':OPENRAZER};
/* Interfejs z raportem feature 0 o długości 90 bajtów. W większości modeli to interfejs myszki, w części osobny. */
addMouseDriver({id:'razer',brand:'Razer',vendorIds:[0x1532],models,
  usable:(d,model)=>!model.why&&hasFeature(d,0)&&reportLen(d,'featureReports',0,0)>=LEN,create:(d,model)=>new Razer(d,model)});
}
