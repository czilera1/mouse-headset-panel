'use strict';
/* Protokół HID++ 2.0 myszek Logitech. Bez interfejsu, żeby dało się go testować osobno. */
const LOGITECH=0x046d, LONG=0x11, SHORT=0x10;
const RATES=[125,250,500,1000,2000,4000,8000];
const KIND_MOUSE=3, KIND_TRACKBALL=5;

class HidppError extends Error{constructor(msg,code){super(msg);this.code=code}}

class Mouse{
  constructor(d,idx=0xff){this.d=d;this.idx=idx;this.f={};this.q=Promise.resolve();this.sw=0;this.name='Myszka Logitech'}
  get link(){const p=this.d.productId;return p>>8===0xc5?'Bezprzewodowe':p>>12===0xb?'Bluetooth':'Kabel'}

  /* Zapytania idą po kolei: urządzenie odpowiada tylko na jedno naraz. */
  raw(fi,fn,p=[],ms=2500){const run=()=>this.once(fi,fn,p,ms),r=this.q.then(run,run);this.q=r.catch(()=>{});return r}
  once(fi,fn,p,ms){
    this.sw=this.sw%15+1;const tag=fn<<4|this.sw,out=new Uint8Array(19);out.set([this.idx,fi,tag,...p]);
    return new Promise((ok,no)=>{
      const end=()=>{clearTimeout(t);this.d.removeEventListener('inputreport',on)};
      const on=e=>{
        if(e.reportId!==LONG&&e.reportId!==SHORT)return;const b=bytesOf(e);if(b[0]!==this.idx&&!(this.idx===0xff&&b[0]===0))return; // część myszek Bluetooth odpowiada z numerem 0
        if((b[1]===0xff||b[1]===0x8f)&&b[2]===fi&&b[3]===tag){end();no(new HidppError('Myszka odrzuciła polecenie (kod '+b[4]+').',b[4]))}
        else if(b[1]===fi&&b[2]===tag){end();ok(b.slice(3))}};
      const t=setTimeout(()=>{end();no(new HidppError('Myszka nie odpowiada. Porusz nią i spróbuj ponownie.','timeout'))},ms);
      this.d.addEventListener('inputreport',on);this.d.sendReport(LONG,out).catch(e=>{end();no(e)});
    })}

  async has(id){if(!(id in this.f))this.f[id]=(await this.raw(0,0,[id>>8,id&255]))[0];return this.f[id]>0}
  async call(id,fn,p){if(!await this.has(id))throw new Error('Myszka nie ma funkcji 0x'+hex4(id));return this.raw(this.f[id],fn,p)}

  /* Czy pod tym numerem jest urządzenie HID++ 2.0 lub nowsze? 'asleep' to brak odpowiedzi: puste miejsca zgłaszają błąd od razu. */
  async ping(ms=700){
    try{const b=await this.raw(0,1,[0,0,0x5a],ms);return b[2]===0x5a&&b[0]>=2?'yes':'no'}
    catch(e){if(!(e instanceof HidppError))throw e;return e.code==='timeout'?'asleep':'no'}}
  async identify(){
    this.kind=KIND_MOUSE;if(!await this.has(5))return this;
    this.kind=(await this.call(5,2))[0];
    const n=(await this.call(5,0))[0];let s=[];
    while(s.length<n){const part=(await this.call(5,1,[s.length])).slice(0,n-s.length);if(!part.length)break;s.push(...part)}
    this.name=new TextDecoder().decode(new Uint8Array(s)).replace(/\0/g,'').trim()||this.name;return this}

  async battery(){
    if(await this.has(0x1004)){const b=await this.call(0x1004,1);return{pct:b[0]||null,chg:b[2]>=1&&b[2]<=3}}
    if(await this.has(0x1000)){const b=await this.call(0x1000,0);return{pct:b[0]||null,chg:b[2]>=1&&b[2]<=4}}
    if(await this.has(0x1001)){const b=await this.call(0x1001,0);return{pct:volts(b[0]<<8|b[1]),chg:!!(b[2]&0x90),approx:true}}
    return null}

  /* DPI: 0x2202 (nowsze) albo 0x2201 */
  async dpiRanges(){
    let w=[];
    if(await this.has(0x2202)){const by=[];
      for(let p=0;p<12;p++){const r=await this.call(0x2202,2,[0,0,p]);by.push(...r.slice(3));if(ends(by))break}
      w=words(by)}
    else if(await this.has(0x2201))w=words([...(await this.call(0x2201,1,[0])).slice(1)]);
    return ranges(w)}
  async dpi(){
    if(await this.has(0x2202)){const b=await this.call(0x2202,5,[0]);return b[1]<<8|b[2]||b[3]<<8|b[4]}
    if(await this.has(0x2201)){const b=await this.call(0x2201,2,[0]);return b[1]<<8|b[2]||b[3]<<8|b[4]}
    return null}
  async setDpi(v){
    if(await this.has(0x2202)){const b=await this.call(0x2202,5,[0]),y=b[5]|b[6]|b[7]|b[8];
      return this.call(0x2202,6,[0,v>>8,v&255,y?v>>8:0,y?v&255:0,b[9]])}
    return this.call(0x2201,3,[0,v>>8,v&255])}

  /* Częstotliwość: 0x8061 (do 8000 Hz) albo 0x8060 (do 1000 Hz) */
  async rates(){
    if(await this.has(0x8061)){const b=await this.call(0x8061,1),m=b[0]<<8|b[1];return RATES.filter((_,i)=>m>>i&1)}
    if(await this.has(0x8060)){const m=(await this.call(0x8060,0))[0];return[8,4,2,1].filter(ms=>m>>(ms-1)&1).map(ms=>1000/ms)}
    return[]}
  async rate(){
    if(await this.has(0x8061))return RATES[(await this.call(0x8061,2,[this.link==='Kabel'?0:1]))[0]]; // 0: po kablu, 1: bezprzewodowo
    if(await this.has(0x8060)){const ms=(await this.call(0x8060,1))[0];return ms?Math.round(1000/ms):undefined}}
  async setRate(hz){return await this.has(0x8061)?this.call(0x8061,3,[RATES.indexOf(hz)]):this.call(0x8060,2,[1000/hz])}

  /* Pamięć wbudowana: 0x8100 */
  async info(){const b=await this.call(0x8100,0);return{mem:b[0],fmt:b[1],macro:b[2],btn:Math.min(b[5],16),count:b[6],size:b[7]<<8|b[8]}}
  async onboard(){return(await this.call(0x8100,2))[0]===1}
  useOnboard(){return this.call(0x8100,1,[1])}
  async active(){const b=await this.call(0x8100,4);return b[0]<<8|b[1]}
  use(a){return this.call(0x8100,3,[a>>8,a&255])}
  async read(a,size){const s=new Uint8Array(size);for(let o=0;o<size;o+=16){const at=Math.min(o,size-16);s.set(await this.call(0x8100,5,[a>>8,a&255,at>>8,at&255]),at)}return s}
  async write(a,s){
    await this.call(0x8100,6,[a>>8,a&255,0,0,s.length>>8,s.length&255]);
    for(let o=0;o<s.length;o+=16){const c=new Uint8Array(16).fill(255);c.set(s.subarray(o,o+16));await this.call(0x8100,7,[...c])}
    await this.call(0x8100,8)}
}

/* Szuka myszek za danym urządzeniem USB: bezpośrednio (0xff) albo w odbiorniku (1–6). */
async function findMice(d,onStep=()=>{}){
  const direct=new Mouse(d);if(await direct.ping()==='yes')return[await direct.identify()].filter(isMouse);
  const out=[],scan=async(list,ms)=>{const asleep=[];
    for(const i of list){onStep(i);const m=new Mouse(d,i),r=await m.ping(ms);if(r==='asleep')asleep.push(i);if(r!=='yes')continue;
      try{await m.identify();if(isMouse(m))out.push(m)}catch(e){if(!(e instanceof HidppError))throw e}}
    return asleep};
  const asleep=await scan([1,2,3,4,5,6],700);
  if(!out.length&&asleep.length)await scan(asleep,3000); // myszka budzi się chwilę po pierwszym zapytaniu
  return out}
const isMouse=m=>m.kind===KIND_MOUSE||m.kind===KIND_TRACKBALL;

/* ---- listy DPI ---- */
const words=by=>{const w=[];for(let i=0;i+1<by.length;i+=2){const v=by[i]<<8|by[i+1];if(!v)break;w.push(v)}return w};
const ends=by=>{for(let i=0;i+1<by.length;i+=2)if(!(by[i]|by[i+1]))return true;return false};
/* Wynik: [od, do, krok]. Pojedyncze wartości to zakres o zerowej długości. */
function ranges(w){const R=[];
  for(let i=0;i<w.length;i++){
    if(w[i]>=0xe000){if(R.length&&w[i+1]){const a=R.at(-1)[1];if(R.at(-1)[0]===a)R.pop();R.push([a,w[++i],w[i-1]&0x1fff])}}
    else R.push([w[i],w[i],1])}
  return R}
function snap(v,R){
  v=Math.round(v)||R[0][0];let best=R[0][0];
  for(const[a,b,s]of R){const c=v<=a?a:v>=b?b:Math.min(b,a+Math.round((v-a)/s)*s);if(Math.abs(c-v)<Math.abs(best-v))best=c}
  return best}
/* Napięcie ogniwa litowego na procenty: przybliżenie liniowe między punktami */
const CELL=[[3500,0],[3579,2],[3646,5],[3671,10],[3717,20],[3751,30],[3778,40],[3811,50],[3859,60],[3922,70],[3989,80],[4067,90],[4186,100]];
function volts(mv){
  if(mv<=CELL[0][0])return 0;for(let i=1;i<CELL.length;i++){const[a,p]=CELL[i-1],[b,q]=CELL[i];if(mv<=b)return Math.round(p+(mv-a)/(b-a)*(q-p))}return 100}

/* ---- profile w pamięci ---- */
function crc16(b){let c=0xffff;for(const x of b){c^=x<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xffff:(c<<1)&0xffff}return c}
const crcOk=s=>crc16(s.subarray(0,-2))===(s.at(-2)<<8|s.at(-1));
/* Dwa znane układy: formaty 1–5 (np. G305, G502, G Pro) i 7 (np. PRO X Superlight 2). */
const CLASSIC={def:1,shift:2,stage:3,step:2,ps:28,po:30,btn:32}, EXTENDED={rw:0,rc:1,def:2,shift:3,stage:4,step:5,ps:44,po:46,btn:48,lod:true};
const layoutOf=i=>i.size<128||i.size>1024?null:i.fmt===7?EXTENDED:i.mem===1&&i.macro===1&&i.fmt>=1&&i.fmt<=5?CLASSIC:null;

function decode(s,L,nbtn){
  const st=[];for(let i=0;i<5;i++){const o=L.stage+i*L.step,v=s[o]|s[o+1]<<8;if(v&&v!==0xffff)st.push({dpi:v,src:i})}
  const p={stages:st.map(x=>x.dpi),src:st.map(x=>x.src),def:Math.max(0,st.findIndex(x=>x.src===s[L.def])),shift:st.findIndex(x=>x.src===s[L.shift]),
    ps:s[L.ps]|s[L.ps+1]<<8,po:s[L.po]|s[L.po+1]<<8,btn:Array.from({length:nbtn},(_,i)=>hex(s.subarray(L.btn+i*4,L.btn+i*4+4)))};
  if(L.lod){p.lod=s[L.stage+4];p.rw=RATES[s[L.rw]];p.rc=RATES[s[L.rc]]}else p.rw=s[0]?Math.round(1000/s[0]):undefined;
  return p}
/* Odmawia pracy na danych, które wyglądają na inny układ niż zakładany. */
function plausible(p,R){const lo=R[0][0],hi=R.at(-1)[1];
  return p.stages.length>0&&p.stages.every(v=>v>=lo&&v<=hi)&&RATES.includes(p.rw)&&(p.lod===undefined||!!p.rc)&&p.btn.some(b=>b==='80010001')}
function encode(s,p,L){
  if(!p.stages.length||p.stages.length>5)throw new Error('Potrzebny jest co najmniej jeden poziom DPI.');
  if(!p.btn.includes('80010001'))throw new Error('Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.');
  const r=s.slice(),ri=h=>{const i=RATES.indexOf(h);if(i<0)throw new Error('Nieznana częstotliwość');return i};
  if(L.lod){r[L.rw]=ri(p.rw);r[L.rc]=ri(p.rc)}else{ri(p.rw);if(p.rw>1000)throw new Error('Nieznana częstotliwość');r[0]=1000/p.rw}
  r[L.def]=p.def;if(p.shift>=0)r[L.shift]=p.shift;else if(r[L.shift]>=p.stages.length&&r[L.shift]<5)r[L.shift]=0;
  /* Poziom, którego DPI się nie zmieniło, zachowuje swoje bajty (np. osobne DPI w pionie i wysokość odrywania). */
  const lodWas=L.lod&&decode(s,L,0).lod;
  for(let i=0;i<5;i++){const v=p.stages[i]||0,o=L.stage+i*L.step,from=L.stage+(v?p.src?.[i]??i:i)*L.step,b=s.slice(from,from+L.step),was=b[0]|b[1]<<8;
    if(v?v!==was:was&&was!==0xffff){b.set([v&255,v>>8]);if(L.lod)b.set([v&255,v>>8],2)}
    if(L.lod&&v&&p.lod!==lodWas)b[4]=p.lod;r.set(b,o)}
  r.set([p.ps&255,p.ps>>8,p.po&255,p.po>>8],L.ps);
  p.btn.forEach((h,i)=>r.set(h.match(/../g).map(x=>parseInt(x,16)),L.btn+i*4));
  const c=crc16(r.subarray(0,-2));r.set([c>>8,c&255],r.length-2);return r}

/* Zapis z kontrolą: odczytuje z powrotem, a przy różnicy przywraca poprzednią zawartość. */
async function putSector(m,a,next){
  const n=next.length,old=await m.read(a,n);if(same([...old],[...next]))return;
  try{await m.write(a,next);if(!same([...await m.read(a,n)],[...next]))throw new Error('Myszka zapisała coś innego, niż powinna.')}
  catch(e){let back=false;try{await m.write(a,old);back=same([...await m.read(a,n)],[...old])}catch{}
    throw new Error(e.message+(back?' Przywróciłem poprzednie ustawienia.':' Nie udało się cofnąć zapisu. Przywróć kopię z pliku.'))}}
