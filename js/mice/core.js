'use strict';
/* Wspólna podstawa sterowników myszek innych marek niż Logitech. Zasady: docs/STEROWNIKI.md */
const MICE=[];
function addMouseDriver(D){MICE.push(D);return D}
const usbId=d=>hex4(d.vendorId)+':'+hex4(d.productId);

/* Sterownik i opis modelu dla urządzenia albo null. usable(d) wybiera właściwy interfejs USB. */
function findDriver(d){for(const D of MICE){const model=D.models[usbId(d)];if(model&&(!D.usable||D.usable(d,model)))return{D,model}}return null}
/* Marka po numerze producenta, także gdy modelu nie znamy. */
const brandOf=d=>MICE.find(D=>D.vendorIds.includes(d.vendorId))?.brand;

/* Czy strona może użyć raportu feature o tym numerze. Chromium usuwa z opisu raporty zablokowane, więc ich tu nie widać. */
const hasFeature=(d,id)=>!!findReport(d,'featureReports',id);

/* Zapytania HID po kolei, z limitem czasu. Bajty zawsze bez numeru raportu. */
class HidLink{
  constructor(d){this.d=d;this.q=Promise.resolve()}
  run(f){const r=this.q.then(f,f);this.q=r.catch(()=>{});return r}
  pad(kind,id,bytes,len){const n=reportLen(this.d,kind,id,len||bytes.length);if(bytes.length>n)throw new Error('Polecenie jest dłuższe, niż przyjmuje urządzenie.');const b=new Uint8Array(n);b.set(bytes);return b}
  send(id,bytes,len){return this.run(()=>this.d.sendReport(id,this.pad('outputReports',id,bytes,len)))}
  setFeature(id,bytes,len){return this.run(()=>this.d.sendFeatureReport(id,this.pad('featureReports',id,bytes,len)))}
  getFeature(id){return this.run(()=>this.readFeature(id))}
  /* Chromium zostawia numer raportu na początku odpowiedzi, ale tylko niezerowy. Przy raporcie 0 pierwszy bajt to już dane. */
  async readFeature(id){const v=await this.d.receiveFeatureReport(id),b=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);return id&&b[0]===id?b.slice(1):b.slice()}
  /* Wysyła raport feature i odczytuje odpowiedź feature, nie wpuszczając niczego pomiędzy. */
  featureQuery(id,bytes,{len,readId=id,delay=0}={}){return this.run(async()=>{await this.d.sendFeatureReport(id,this.pad('featureReports',id,bytes,len));if(delay)await wait(delay);return this.readFeature(readId)})}
  /* Wysyła raport wyjściowy i czeka na raport wejściowy, który spełnia match(id,bajty). */
  query(id,bytes,match,{len,ms=1500}={}){return this.run(()=>{const out=this.pad('outputReports',id,bytes,len);return new Promise((ok,no)=>{
    const end=()=>{clearTimeout(t);this.d.removeEventListener('inputreport',on)};
    const on=e=>{try{const b=bytesOf(e);if(match(e.reportId,b)){end();ok(b.slice())}}catch(x){end();no(x)}};
    const t=setTimeout(()=>{end();no(new Error('Myszka nie odpowiada. Porusz nią i spróbuj ponownie.'))},ms);
    this.d.addEventListener('inputreport',on);
    this.d.sendReport(id,out).catch(e=>{end();no(e)})})})}
}

/* Podstawa sterownika. Podklasa ustawia caps i pisze read() oraz write(next). */
class MouseDriver{
  constructor(d,model){this.d=d;this.model=model;this.hid=new HidLink(d);this.name=model.name;this.caps={};this.state=null}
  async open(){}
  async read(){throw new Error('Sterownik nie ma odczytu.')}
  async write(next){throw new Error('Tego modelu nie da się jeszcze ustawiać.')}
  async battery(){return null}
  close(){}
}

/* Działania przycisków, wspólne dla marek. Klawisz: key:MM:KK (modyfikatory i kod HID szesnastkowo). Nieznane: raw:bajty. */
const ACTION_NAMES={left:'Lewy klik',right:'Prawy klik',middle:'Środkowy klik',back:'Wstecz',forward:'Dalej','scroll-up':'Przewiń w górę','scroll-down':'Przewiń w dół',
  'scroll-left':'Przewiń w lewo','scroll-right':'Przewiń w prawo','dpi-up':'DPI w górę','dpi-down':'DPI w dół','dpi-cycle':'Następne DPI (w kółko)','dpi-shift':'DPI, gdy trzymasz',
  'profile-cycle':'Zmień profil','profile-up':'Następny profil','profile-down':'Poprzedni profil','play':'Odtwarzaj / pauza','next':'Następny utwór','prev':'Poprzedni utwór','stop':'Zatrzymaj',
  'vol-up':'Głośniej','vol-down':'Ciszej','mute':'Wycisz dźwięk','double':'Podwójny klik','easy-shift':'Easy-Shift (druga warstwa)',off:'Wyłączony'};
function actionName(a){if(ACTION_NAMES[a])return ACTION_NAMES[a];if(a?.startsWith('key:')){const[,m,k]=a.split(':');return'Klawisz: '+keyLabel('0000'+m+k)}return a?.startsWith('raw:')?'Inne (zostaw bez zmian)':'?'}
