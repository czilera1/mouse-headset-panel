'use strict';
/* Corsair i HyperX Pulsefire. Strona po zapisie jest zamykana, więc zapisujemy tylko to, co zostaje w pamięci myszki.
   Ustawienia, które żyją tylko razem z programem (podświetlenie na żywo, DPI ustawiane przez Bragi), pokazujemy najwyżej do podglądu. */
{
const vendorCol=(d,test)=>(d.collections||[]).find(c=>c.usagePage>=0xff00&&test(c)),hasId=(list,id)=>!!list?.some(r=>r.reportId===id);
const le=(b,i)=>b[i]|b[i+1]<<8,bits=(m,from=0,to=5)=>{const r=[];for(let i=from;i<to;i++)if(m>>i&1)r.push(i);return r},maskOf=a=>a.reduce((m,i)=>m|1<<i,0);
/* Miejsca w pamięci dla n poziomów: najpierw te już włączone, potem wolne. */
const slotsFor=(on,n,all)=>{const s=on.slice(0,n);for(const i of all)if(s.length<n&&!s.includes(i))s.push(i);return s.sort((a,b)=>a-b)};
const ODD='Myszka podała dane, których nie rozumiem. Niczego nie zmieniam.',ASLEEP='Myszka śpi. Porusz nią i spróbuj ponownie.';
const copy=o=>JSON.parse(JSON.stringify(o));

/* Wspólny zapis. Podklasa ma: load() odczyt obrazu ustawień, decode(obraz) stan dla panelu, edit(obraz,chcę,jest) nowy obraz,
   apply(z,do) wysłanie różnic i commit(obraz,next) utrwalenie. Obraz to zwykłe liczby i tablice. */
class ImageMouse extends MouseDriver{
  async read(){const s=this.decode(await this.load());this.seen=copy(s);return s}
  async write(next){
    if(!this.model.write)return super.write(next);
    const seen=this.seen||await this.read();this.check(next,seen);
    const old=await this.load(),now=this.decode(old),want=copy(now);
    // zmieniamy tylko to, co ktoś zmienił w panelu; reszta zostaje taka, jaka jest teraz w myszce
    for(const k of['stages','active','rate','lod'])if(next[k]!==undefined&&!same(next[k],seen[k]))want[k]=next[k];
    if(next.buttons)want.buttons=now.buttons.map((a,i)=>next.buttons[i]===seen.buttons[i]?a:next.buttons[i]);
    for(const k in next.extra||{})if(!same(next.extra[k],seen.extra?.[k]))want.extra[k]=next.extra[k];
    if(want.stages&&want.active>=want.stages.length)want.active=want.stages.length-1;
    if(want.buttons&&!want.buttons.includes('left'))throw new Error('Zostaw lewe kliknięcie na którymś przycisku.');
    const img=this.edit(copy(old),want,now),blind=this.caps.blind?.some(k=>next[k]!=null);if(same(img,old)&&!blind&&!this.unsaved)return;
    try{
      if(!same(img,old)){await this.apply(old,img);let got=await this.load();
        if(!same(got,img)&&this.unlock){await this.unlock();await this.apply(got,img);got=await this.load()}
        if(!same(got,img))throw new Error('Myszka nie przyjęła ustawień.')}
    }catch(e){
      let back=false;try{const got=await this.load();if(!same(got,old))await this.apply(got,old);back=same(await this.load(),old)}catch{}
      throw new Error(e.message+(back?' Poprzednie ustawienia zostały.':' Nie udało się przywrócić poprzednich ustawień. Podłącz myszkę ponownie i odczytaj je jeszcze raz.'))}
    this.unsaved=true;await this.commit(img,next);this.unsaved=false;this.seen=null}
  check(n,seen){const c=this.caps,bad=t=>{throw new Error(t)};
    if(n.stages&&!same(n.stages,seen.stages)){if(!Array.isArray(n.stages)||!n.stages.length||n.stages.length>c.stages.max)bad('Zła liczba poziomów DPI.');
      for(const v of n.stages)if(!seen.stages.includes(v)&&snap(v,c.stages.ranges)!==v)bad('Złe DPI: '+v+'.')}
    if(n.active!=null&&n.active!==seen.active&&!(Number.isInteger(n.active)&&n.active>=0&&n.active<(n.stages||seen.stages).length))bad('Zły aktywny poziom DPI.');
    if(n.rate!=null&&n.rate!==seen.rate&&!c.rates?.includes(n.rate))bad('Zła częstotliwość.');
    if(n.lod!=null&&n.lod!==seen.lod&&!c.lod?.some(o=>o[0]===n.lod))bad('Zła wysokość odrywania.');
    if(n.buttons){if(n.buttons.length!==c.buttons?.names.length)bad('Zła liczba przycisków.');if(!n.buttons.includes('left'))bad('Zostaw lewe kliknięcie na którymś przycisku.')}
    for(const x of c.extra||[]){const v=n.extra?.[x.key];if(v===undefined||v===seen.extra[x.key])continue;if(x.type==='check'?typeof v!=='boolean':snap(v,[[x.min,x.max,x.step]])!==v)bad('Zła wartość: '+x.label+'.')}}
  async commit(){}
  /* Polecenie zmiany. Brak potwierdzenia nie jest błędem, bo wynik i tak sprawdza odczyt. */
  async put(id,bytes,match,ms=600){try{await this.hid.query(id,bytes,match,{len:this.len,ms})}catch(e){if(!/nie odpowiada/.test(e.message))throw e}}
}

/* ---- Corsair, starszy protokół (0e odczyt, 07 zapis). Bajt 3: 1 = pamięć myszki, 0 = ustawienia bieżące. ---- */
const NXP_PAGE=0xffc2,nxpCol=d=>(d.collections||[]).find(c=>c.usagePage===NXP_PAGE&&hasId(c.outputReports,0)&&(hasId(c.inputReports,0)||hasId(c.featureReports,0)));
const NXP_SLOTS=[1,2,3,4,5]; // miejsce 0 to przycisk snajpera
class CorsairClassic extends ImageMouse{
  constructor(d,m){super(d,m);this.len=64;const max=m.max;
    this.caps={stages:{max:5,min:1,ranges:[[100,max,50]]},lod:[[1,'Niska'],[2,'Dość niska'],[3,'Średnia'],[4,'Dość wysoka'],[5,'Wysoka']],
      extra:[{key:'snap',label:'Prostowanie ruchu',type:'check'},...(m.sniper?[{key:'sniper',label:'DPI przycisku snajpera',type:'range',min:100,max,step:50}]:[])]}}
  async ask(sub,slot){const q=[0x0e,0x13,sub,slot],mine=b=>q.every((x,i)=>b[i]===x);
    if(hasId(nxpCol(this.d)?.inputReports,0))return this.hid.query(0,q,(id,b)=>id===0&&mine(b),{len:64});
    const b=await this.hid.featureQuery(0,q,{len:64,delay:10});if(!mine(b))throw new Error('Myszka nie odpowiada na pytanie o ustawienia.');return b}
  async load(slot=this.model.write?1:0){
    const one=async s=>(await this.ask(s,slot))[4],r={mask:await one(5),cur:await one(2),lift:await one(3),snap:await one(4),dpi:[]};
    for(let i=0;i<6;i++)r.dpi.push([...(await this.ask(0xd0|i,slot)).slice(4,12)]);
    const on=bits(r.mask,1,6);
    if(r.mask>63||r.cur>5||r.lift<1||r.lift>5||r.snap>1||!on.length||[...on,...(this.model.sniper?[0]:[])].some(i=>le(r.dpi[i],1)<50||le(r.dpi[i],1)>this.model.max))throw new Error(ODD);
    return r}
  decode(r){const on=bits(r.mask,1,6),a=on.indexOf(r.cur),extra={snap:!!r.snap};if(this.model.sniper)extra.sniper=le(r.dpi[0],1);
    return{stages:on.map(i=>le(r.dpi[i],1)),active:a<0?null:a,lod:r.lift,extra}}
  edit(r,w,now){const dpi=(i,v)=>{if(le(r.dpi[i],1)!==v)r.dpi[i].splice(0,5,0,v&255,v>>8,v&255,v>>8)};
    let on=bits(r.mask,1,6);if(!same(w.stages,now.stages)){on=slotsFor(on,w.stages.length,NXP_SLOTS);on.forEach((s,i)=>dpi(s,w.stages[i]));r.mask=r.mask&1|maskOf(on)}
    if(w.active!==now.active||w.active!=null&&!on.includes(r.cur))r.cur=on[w.active??0];
    if(w.lod!==now.lod)r.lift=w.lod;if(w.extra.snap!==now.extra.snap)r.snap=+w.extra.snap;if(w.extra.sniper!==now.extra.sniper)dpi(0,w.extra.sniper);return r}
  async apply(a,b,slot=1){const set=async(sub,...v)=>{await this.hid.send(0,[7,0x13,sub,slot,...v],64);await wait(10)};
    for(let i=0;i<6;i++)if(!same(a.dpi[i],b.dpi[i]))await set(0xd0|i,...b.dpi[i]);
    if(a.mask!==b.mask)await set(5,b.mask);if(a.cur!==b.cur)await set(2,b.cur);if(a.lift!==b.lift)await set(3,b.lift);if(a.snap!==b.snap)await set(4,b.snap,5)}
  /* Pamięć już zapisana. To samo od razu w ustawieniach bieżących, żeby nie trzeba było odłączać myszki. */
  async commit(img){try{const live=await this.load(0),b=copy(img);b.dpi=live.dpi.map((x,i)=>same(x.slice(1,5),img.dpi[i].slice(1,5))?x:[...img.dpi[i].slice(0,5),...x.slice(5)]);await this.apply(live,b,0)}catch{}}
}

/* ---- Corsair Bragi: tylko podgląd. Żaden sprawdzony projekt nie pokazuje, że te wartości zostają w pamięci po zamknięciu programu. ---- */
const BRAGI_HZ=[0,125,250,500,1000,2000,4000,8000],bragiCol=d=>(d.collections||[]).find(c=>c.usagePage===0xff42&&hasId(c.outputReports,0)&&hasId(c.inputReports,0));
class CorsairBragi extends MouseDriver{
  constructor(d,m){super(d,m);this.to=m.radio?9:8;this.caps={stages:{max:1,min:1,fixed:true,ranges:[[100,m.max,50]]},rates:BRAGI_HZ.slice(1,5)}}
  /* null, gdy myszka nie zna tej właściwości */
  async get(prop){const b=await this.hid.query(0,[this.to,2,prop,0],(id,b)=>id===0&&b[1]===2,{len:64});return b[2]?null:(b[3]|b[4]<<8|b[5]<<16)}
  async read(){
    const pid=await this.get(0x12),m=pid===null?null:CORSAIR['1b1c:'+hex4(pid&0xffff)];
    if(this.model.shared){if(!m||m.kind!=='bragi'||m.shared)throw new Error('Z tym odbiornikiem nie jest połączona znana myszka.');this.name=m.name}
    else if(!m||m.name!==this.model.name)throw new Error(ODD);
    const x=await this.get(0x21),hz=BRAGI_HZ[await this.get(1)??0],top=BRAGI_HZ[await this.get(0x96)??0]||1000;
    if(x===null||x<50||x>m.max)throw new Error(ODD);
    this.caps.stages.ranges=[[x<100?50:100,m.max,50]];
    if(hz)this.caps.rates=BRAGI_HZ.filter(v=>v&&v<=Math.max(top,hz));else delete this.caps.rates;
    return{stages:[x],active:0,rate:hz||null,extra:{}}}
  async battery(){const v=await this.get(0x0f);if(v===null||v>1000)return null;return{pct:Math.round(v/10),chg:await this.get(0x10)===1}}
}

const CKB='ckb-next',CKB_ORGB='ckb-next, OpenRGB',WH='ckb-next, OpenRGB, whisker',nxp=(name,max,write,o={})=>({name,write,kind:'nxp',max,source:o.src||CKB_ORGB+', corsair-protocol',...o});
const bragi=(name,max,o={})=>({name,write:false,kind:'bragi',max,source:WH,...o});
const CORSAIR={
  /* Zapis do pamięci (hwsave) działa w ckb-next */
  '1b1c:1b12':nxp('M65 RGB',8200,true,{sniper:true}),'1b1c:1b2e':nxp('M65 PRO RGB',12000,true,{sniper:true}),
  '1b1c:1b14':nxp('Sabre RGB (optyczna)',6400,true,{src:CKB}),'1b1c:1b19':nxp('Sabre RGB (laserowa)',8200,true,{src:CKB}),'1b1c:1b2f':nxp('Sabre RGB',10000,true),'1b1c:1b32':nxp('Sabre RGB',6400,true),
  '1b1c:1b1e':nxp('Scimitar RGB',12000,true),'1b1c:1b3c':nxp('Harpoon RGB',6000,true),'1b1c:1b75':nxp('Harpoon RGB PRO',12000,true),'1b1c:1b22':nxp('Katar',8000,true,{src:CKB}),'1b1c:1b74':nxp('Glaive RGB PRO',16000,true),
  /* Pamięć w plikach, której ckb-next nie zapisuje: pokazujemy ustawienia bieżące */
  '1b1c:1b5a':nxp('M65 RGB Elite',18000,false,{sniper:true}),'1b1c:1b34':nxp('Glaive RGB',16000,false),'1b1c:1b3e':nxp('Scimitar PRO RGB',16000,false),'1b1c:1b8b':nxp('Scimitar RGB Elite',18000,false),
  '1b1c:1b5d':nxp('Ironclaw RGB',18000,false),'1b1c:1b5c':nxp('Nightsword RGB',18000,false),
  '1b1c:1b80':bragi('Dark Core RGB PRO',18000),'1b1c:1b81':bragi('Dark Core RGB PRO',18000,{radio:true}),'1b1c:1b7e':bragi('Dark Core RGB PRO SE',18000),'1b1c:1b7f':bragi('Dark Core RGB PRO SE',18000,{radio:true}),
  '1b1c:1b5e':bragi('Harpoon RGB Wireless',10000),'1b1c:1b4c':bragi('Ironclaw RGB Wireless',18000),'1b1c:1b93':bragi('Katar PRO',12400),'1b1c:1bba':bragi('Katar PRO V2',12400,{source:'OpenRGB, whisker'}),'1b1c:1bac':bragi('Katar PRO XT',18000),
  '1b1c:1b70':bragi('M55 RGB PRO',12400,{source:WH+', corsair-m55-control'}),'1b1c:1b9e':bragi('M65 RGB Ultra',26000,{source:'OpenRGB, whisker'}),'1b1c:1bb5':bragi('M65 RGB Ultra Wireless',26000,{source:'OpenRGB, whisker'}),
  '1b1c:1bf0':bragi('M75',26000,{source:'OpenRGB, whisker, m75tool'}),'1b1c:1bf1':bragi('M75 Wireless',26000,{source:'OpenRGB, whisker'}),'1b1c:1be3':bragi('Scimitar RGB Elite (Bragi)',26000),
  '1b1c:1b65':bragi('Odbiornik Slipstream',26000,{radio:true,shared:true}),'1b1c:1b66':bragi('Odbiornik Slipstream',26000,{radio:true,shared:true}),'1b1c:1ba6':bragi('Odbiornik Slipstream',26000,{radio:true,shared:true}),
  '1b1c:1bdc':bragi('Odbiornik Slipstream',26000,{radio:true,shared:true,source:'OpenRGB, whisker, Q-Control'}),
};
addMouseDriver({id:'corsair',brand:'Corsair',vendorIds:[0x1b1c],models:CORSAIR,usable:(d,m)=>!!(m.kind==='nxp'?nxpCol(d):bragiCol(d)),create:(d,m)=>m.kind==='nxp'?new CorsairClassic(d,m):new CorsairBragi(d,m)});

/* ---- HyperX ---- */
const BTN6=['Lewy','Prawy','Środkowy','Wstecz','Dalej','Przycisk DPI'],HOME6=['left','right','middle','back','forward','dpi-cycle'];
const flip=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[String(v),k]));
/* Kod klawisza z działania key:MM:KK. Te myszki przyjmują jeden klawisz bez Ctrl, Shift i Alt. */
function plainKey(a){const[,m,k]=a.split(':').map(x=>parseInt(x,16));if(m||!k)throw new Error('Ta myszka przyjmuje tylko pojedynczy klawisz, bez Ctrl, Shift, Alt i Meta.');return k}
const keyAct=k=>'key:00:'+k.toString(16).padStart(2,'0');

/* Nowszy protokół ("universal" w NGENUITY 3): numer raportu to polecenie, odpowiedź ma numer o 1 większy.
   Profil 0 żyje do wyłączenia myszki, profil 1 jest w pamięci. Czytamy i zapisujemy 1, a potem to samo ustawiamy w 0. */
const UNI={left:[1,1,1],right:[1,2,1],middle:[1,4,1],back:[1,8,1],forward:[1,16,1],off:[4,0,0],'dpi-up':[4,1,0],'dpi-down':[4,2,0],'dpi-cycle':[4,3,0],
  next:[3,181,0],prev:[3,182,0],stop:[3,183,0],play:[3,205,0],mute:[3,226,0],'vol-up':[3,233,0],'vol-down':[3,234,0]},UNI_R=flip(UNI);
class HyperXNew extends ImageMouse{
  constructor(d,m){super(d,m);this.len=63;
    this.caps={stages:{max:5,min:1,ranges:[[200,26000,50]]},rates:[125,250,500,1000,2000,4000,8000].filter(v=>v<=m.hz),lod:[[0,'Niska (1 mm)'],[2,'Wysoka (2 mm)']],
      buttons:{names:BTN6,actions:Object.keys(UNI),keys:true}}}
  /* Wynik z numerem raportu na początku, jak w opisach protokołu */
  async ask(cmd,sub,...a){return[cmd+1,...await this.hid.query(cmd,[sub,...a],(id,b)=>id===cmd+1&&b[0]===sub,{len:63})]}
  set(cmd,sub,...a){return this.put(cmd,[sub,...a],(id,b)=>cmd===0x20&&sub===2?id===0x21&&b[0]===2:id===0xff&&b[0]===1&&b[13]===cmd&&b[14]===sub)}
  async awake(){return!this.model.radio||(await this.ask(0x52,1))[2]===1}
  async loadButtons(slot){
    const h=await this.ask(0x20,3,slot,1),b=BTN6.map(()=>[0,0,0]);if(h[2]>1)throw new Error(ODD);let n=0;
    if(h[2]){const p=await this.ask(0x20,4,slot,0);for(let o=4;o+4<=p.length;o+=4){const[t,id,x,y]=p.slice(o,o+4);if(!(t|id|x|y))continue;
      const i=Math.log2(id);if(!t||!Number.isInteger(i)||i>5||b[i][0])throw new Error(ODD);b[i]=[t,x,y];n++}}
    if(n!==h[3])throw new Error(ODD);return b}
  async load(slot=1){
    if(!await this.awake())throw new Error(ASLEEP);
    const t=(await this.ask(0x32,2,slot,0)).slice(2,30),s=(await this.ask(0x36,2,slot,0)).slice(2,7),on=bits(t[1]);
    if(t.length<28||!HZ[t[0]]||t[1]>31||t[2]>4||!on.includes(t[2])||on.some(i=>le(t,3+i*5)>=520))throw new Error(ODD);
    return{t,s,b:await this.loadButtons(slot)}}
  decode({t,s,b}){const on=bits(t[1]),r={stages:on.map(i=>(le(t,3+i*5)+1)*50),active:on.indexOf(t[2]),rate:HZ[t[0]],lod:s[3],extra:{}};
    r.buttons=b.map((x,i)=>!x[0]?HOME6[i]:UNI_R[x]||(x[0]===2&&!x[2]?keyAct(x[1]):'raw:'+hex(x)));return r}
  edit(r,w,now){const{t,s}=r;let on=bits(t[1]);
    if(!same(w.stages,now.stages)){on=slotsFor(on,w.stages.length,[0,1,2,3,4]);on.forEach((p,i)=>{const c=w.stages[i]/50-1;t[3+p*5]=c&255;t[4+p*5]=c>>8});t[1]=maskOf(on)}
    t[2]=on[w.active];if(w.rate!==now.rate)t[0]=8000/w.rate;if(w.lod!==now.lod)s[3]=w.lod;
    r.b=r.b.map((x,i)=>{const a=w.buttons[i];if(a===now.buttons[i])return x;if(a===HOME6[i])return[0,0,0];if(UNI[a])return UNI[a];if(a.startsWith('key:'))return[2,plainKey(a),0];throw new Error('Tego działania nie da się przypisać.')});return r}
  async apply(a,b,slot=1){
    if(!same(a.t,b.t))await this.set(0x32,1,slot,0,...b.t);if(!same(a.s,b.s))await this.set(0x36,1,slot,0,...b.s);
    if(!same(a.b,b.b))await this.sendButtons(b.b,slot);await wait(50)}
  /* Przyciski domyślne nie mają wpisu, więc najpierw powrót do domyślnych, potem lista zmienionych. Makr nie ruszamy. */
  async sendButtons(b,slot){const e=b.flatMap((x,i)=>x[0]?[x[0],1<<i,x[1],x[2]]:[]);await this.set(0x20,5,slot,0,slot);
    if(e.length){await this.set(0x20,1,slot,0,1,1,e.length/4);await this.set(0x20,2,0,0,...e)}}
  /* haste2-control: bez 20 05 myszka czasem potwierdza zapis, ale go pomija. Polecenie zeruje przyciski profilu 0, więc je odtwarzamy. */
  async unlock(){const b=await this.loadButtons(0);await this.sendButtons(b,0)}
  async commit(img){try{await this.apply(await this.load(0),img,0)}catch{}}
  async battery(){if(!this.model.battery||!await this.awake())return null;const r=await this.ask(0x50,2);return r[2]>100?null:{pct:r[2],chg:r[3]===1||r[3]===2}}
}
class HyperXSaga extends MouseDriver{
  async read(){return{extra:{}}}
  async battery(){const r=await this.hid.query(0x50,[2],(id,b)=>id===0x51&&b[0]===2,{len:63});return r[1]>100?null:{pct:r[1],chg:r[2]===1||r[2]===2}}
}
const HZ={0x40:125,0x20:250,0x10:500,8:1000,4:2000,2:4000,1:8000};

/* Starszy protokół (NGENUITY 2): raport 0 po 64 bajty. Zmiany działają od razu, a w pamięci zostają dopiero po DE FF.
   Dlatego najpierw sprawdzamy odczytem, a dopiero potem utrwalamy. */
const OLD={left:[1,1],right:[1,2],middle:[1,3],back:[1,4],forward:[1,5],off:[0,0],'dpi-cycle':[7,8],play:[3,0],stop:[3,1],prev:[3,2],next:[3,3],mute:[3,4],'vol-down':[3,5],'vol-up':[3,6]},OLD_R=flip(OLD),OLD_HZ=[125,250,500,1000];
class HyperXOld extends ImageMouse{
  constructor(d,m){super(d,m);this.len=64;this.haste=m.kind==='haste';this.unit=this.haste?100:50;
    this.caps={stages:{max:5,min:1,ranges:[[this.haste?200:50,16000,this.unit]]},rates:OLD_HZ};
    if(this.haste)Object.assign(this.caps,{lod:[[1,'Niska (1 mm)'],[2,'Wysoka (2 mm)']],buttons:{names:BTN6,actions:Object.keys(OLD),keys:true}});else this.caps.blind=['rate']}
  async ask(op,sub=0){const b=await this.hid.query(0,[op,sub],(id,b)=>id===0&&b[0]===op&&(op!==0x50||b[1]===sub),{len:64});if(b[2]===2&&b[3]===0xec||op!==0x46&&b[3]===2&&b[4]===0xec)throw new Error(ASLEEP);return b}
  set(...p){return this.put(0,p,(id,b)=>id===0&&b[0]===p[0],300)}
  async awake(){const b=await this.ask(0x46);return b[3]!==1||b[4]===1}
  async load(){
    if(!await this.awake())throw new Error(ASLEEP);
    const b=await this.ask(0x53),r={mask:b[5],act:b[4]},on=bits(r.mask);
    r.dpi=[0,1,2,3,4].map(i=>on.includes(i)?le(b,12+i*2)*this.unit:0); // wyłączone miejsca pomijamy, bo Dart zwraca w nich zera
    if(b[3]!==0x21||r.mask>31||!on.includes(r.act)||on.some(i=>r.dpi[i]<50||r.dpi[i]>16000))throw new Error(ODD);
    if(this.haste){r.lod=b[37];const k=await this.ask(0x54),s=await this.ask(0x50,3);if(k[3]<18||s[3]!==0x31||s[53]>3||r.lod!==1&&r.lod!==2)throw new Error(ODD);
      r.b=BTN6.map((_,i)=>[k[4+i*3],k[5+i*3]]);r.rate=s[53]}
    return r}
  decode(r){const on=bits(r.mask),s={stages:on.map(i=>r.dpi[i]),active:on.indexOf(r.act),rate:this.haste?OLD_HZ[r.rate]:null,extra:{}};
    if(this.haste){s.lod=r.lod;s.buttons=r.b.map(x=>OLD_R[x]||(x[0]===2&&x[1]?keyAct(x[1]):'raw:'+hex(x)))}return s}
  edit(r,w,now){let on=bits(r.mask);
    if(!same(w.stages,now.stages)){on=slotsFor(on,w.stages.length,[0,1,2,3,4]);r.dpi=r.dpi.map((_,i)=>on.includes(i)?w.stages[on.indexOf(i)]:0);r.mask=maskOf(on)}
    r.act=on[w.active];
    if(this.haste){r.lod=w.lod;r.rate=OLD_HZ.indexOf(w.rate);
      r.b=r.b.map((x,i)=>{const a=w.buttons[i];if(a===now.buttons[i])return x;if(OLD[a])return OLD[a];if(a.startsWith('key:'))return[2,plainKey(a)];throw new Error('Tego działania nie da się przypisać.')})}
    return r}
  async apply(a,b){
    const all=a.mask|b.mask;if(all!==a.mask)await this.set(0xd3,1,0,1,all); // DPI przyjmuje tylko włączone miejsce
    for(const i of bits(b.mask))if(a.dpi[i]!==b.dpi[i]){const v=b.dpi[i]/this.unit;await this.set(0xd3,2,i,2,v&255,v>>8)}
    if(a.act!==b.act)await this.set(0xd3,0,0,1,b.act);if(all!==b.mask)await this.set(0xd3,1,0,1,b.mask);
    if(a.lod!==b.lod)await this.set(0xd3,5,0,1,b.lod,b.lod);
    if(this.haste){for(const i of b.b.keys())if(!same(a.b[i],b.b[i]))await this.set(0xd4,i,b.b[i][0],2,b.b[i][1],0);if(a.rate!==b.rate)await this.set(0xd0,0,0,1,b.rate)}}
  async commit(img,next){
    if(!this.haste){if(next.rate!=null)await this.set(0xd0,0,0,1,OLD_HZ.indexOf(next.rate));await this.set(0xde,0xff);return}
    try{await this.hid.query(0,[0xde,0xff],(id,b)=>id===0&&b[0]===0xde,{len:64})}catch{throw new Error('Ustawienia działają, ale myszka nie potwierdziła zapisu w pamięci. Zapisz jeszcze raz.')}}
  async battery(){if(!await this.awake())return null;const b=await this.ask(0x51);return b[4]>100?null:{pct:b[4],chg:b[5]===1||b[5]===2}}
}

const dart=radio=>({name:'Pulsefire Dart',write:true,kind:'dart',source:'dartctl (MIT), hyperx_pulsefire_dart_reverse_engineering, OpenRGB'+(radio?'':' (kabel)')}),haste={name:'Pulsefire Haste Wireless',write:true,kind:'haste',source:'haste-control, open-pulsefire-haste'};
const HYPERX={
  '03f0:0f98':{name:'Pulsefire Haste 2 Wireless',write:true,kind:'uni',radio:true,battery:true,hz:1000,source:'ngenuity-linux-cli, haste2-control'},
  '03f0:0b97':{name:'Pulsefire Haste 2',write:true,kind:'uni',hz:8000,source:'HxMouse, haste2ctl, ngenuity-linux-cli'},
  /* Saga Pro: otwarte projekty tylko zapisują DPI, żaden nie pokazuje odczytu, więc nie dałoby się sprawdzić ani cofnąć zmiany. Zostaje bateria. */
  '03f0:06bf':{name:'Pulsefire Saga Pro',write:false,kind:'saga',source:'hyperx-saga-control, PlasmaNGenuity-HyperX'},
  '03f0:04bf':{name:'Pulsefire Saga Pro',write:false,kind:'saga',source:'hyperx-saga-control, PlasmaNGenuity-HyperX'},
  '03f0:028e':haste,'03f0:048e':haste,
  '03f0:068e':dart(true),'0951:16e1':dart(true),'03f0:088e':dart(false),'0951:16e2':dart(false),
};
addMouseDriver({id:'hyperx-mouse',brand:'HyperX',vendorIds:[0x0951,0x03f0],models:HYPERX,
  usable:(d,m)=>!!vendorCol(d,m.kind==='saga'?c=>hasId(c.outputReports,0x50)&&hasId(c.inputReports,0x51):m.kind==='uni'?c=>hasId(c.outputReports,0x32)&&hasId(c.inputReports,0x33):c=>[0xff00,0xff13].includes(c.usagePage)&&hasId(c.outputReports,0)&&hasId(c.inputReports,0)),
  create:(d,m)=>m.kind==='saga'?new HyperXSaga(d,m):m.kind==='uni'?new HyperXNew(d,m):new HyperXOld(d,m)});
}
