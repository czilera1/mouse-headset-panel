'use strict';
/* Udawane urządzenia HID do testów. Zachowują się jak firmware: odpowiadają na raporty i pamiętają zapisy. */
class SimHid extends EventTarget{
  constructor(){super();this.devices=[];this.granted=[]}
  async getDevices(){return this.granted}
  async requestDevice(){return this.devices}
}
/* Raporty, których Chromium nie daje stronie: wejście i wyjście zwykłej myszki oraz klawiatury, cała strona 7 i FIDO. Raporty feature myszki są dostępne. */
const simBlocked=(c,kind)=>{const p=c.usagePage,u=c.usage;return p===7||p===0xf1d0||p===1&&([1,2,6,7].includes(u)?kind!=='featureReports':u>=0x80&&u<=0x8f||u>=0xa0&&u<=0xb7)};
/* reports i feature to listy [numer, długość]. Opcjonalnie more:[{usagePage,usage,out,input,feature}] dodaje kolejne kolekcje, a usagePage i usage opisują pierwszą. */
class SimDevice extends EventTarget{
  constructor(vendorId,productId,productName,reports,feature=[],{usagePage,usage,more=[]}={}){super();Object.assign(this,{vendorId,productId,productName,opened:false,sent:[]});
    const mk=a=>a.map(([reportId,n])=>({reportId,items:[{reportSize:8,reportCount:n}]}));
    const col=(c,out,input,feature)=>{const r={...c,outputReports:mk(out),inputReports:mk(input),featureReports:mk(feature)};for(const k of['outputReports','inputReports','featureReports'])if(simBlocked(c,k))r[k]=[];return r};
    this.collections=[col(usagePage===undefined?{}:{usagePage,usage},reports,reports,feature),...more.map(m=>col({usagePage:m.usagePage,usage:m.usage},m.out||[],m.input||m.out||[],m.feature||[]))]}
  async open(){this.opened=true}
  async close(){this.opened=false}
  /* Te same odmowy co w Chromium: brak raportów danego rodzaju, zły numer, za długie dane. */
  check(kind,id,len,what){const all=this.collections.flatMap(c=>c[kind]),any=this.collections.flatMap(c=>[...c.outputReports,...c.inputReports,...c.featureReports]);
    if(!all.length||any.some(r=>r.reportId)!==!!id||!all.some(r=>r.reportId===id)||len>Math.max(...all.map(r=>reportLen(this,kind,r.reportId,0))))throw new Error('Failed to '+what+'.')}
  emit(id,bytes){const e=new Event('inputreport');e.reportId=id;e.data=new DataView(Uint8Array.from(bytes).buffer);setTimeout(()=>this.dispatchEvent(e),0)}
  async sendReport(id,data){const b=new Uint8Array(data.buffer?data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength):data);this.check('outputReports',id,b.length,'write the report');this.sent.push([id,b]);this.handle?.(id,b)}
  /* featureIn(id,bajty) dostaje zapis, featureOut(id) zwraca bajty odpowiedzi bez numeru raportu. Numer (tylko niezerowy) dokłada symulator, jak Chromium. */
  async sendFeatureReport(id,data){const b=new Uint8Array(data);this.check('featureReports',id,b.length,'write the feature report');this.sent.push([id,b]);this.featureIn?.(id,b)}
  async receiveFeatureReport(id){this.check('featureReports',id,0,'receive the feature report');const b=this.featureOut?.(id);if(!b)throw new Error('Failed to receive the feature report.');return new DataView(Uint8Array.from(id?[id,...b]:b).buffer)}
}

const simCrc=b=>{let c=0xffff;for(const x of b){c^=x<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xffff:(c<<1)&0xffff}return[c>>8,c&255]};
const seal=s=>{s.set(simCrc(s.subarray(0,-2)),s.length-2);return s};
function simDir(size,n){const s=new Uint8Array(size).fill(255);for(let i=0;i<n;i++)s.set([0,i+1,1,0],i*4);s.set([255,255,0,0],n*4);return seal(s)}
const LEFT=[0x80,1,0,1],RIGHT=[0x80,1,0,2],MID=[0x80,1,0,4],BACK=[0x80,1,0,8],FWD=[0x80,1,0,16],DPI=[0x90,5,0,0],MACRO=[0,2,0,0];
function simClassic(size,{dpi=[400,800,1600,3200],btn=[LEFT,RIGHT,MID,BACK,FWD,DPI]}={}){
  const s=new Uint8Array(size).fill(255);s.set([1,1,0]);s.fill(0,3,13);dpi.forEach((v,i)=>s.set([v&255,v>>8],3+i*2));s.set([60,0,0x2c,1],28);btn.forEach((b,i)=>s.set(b,32+i*4));return seal(s)}
function simExtended(size){
  const s=new Uint8Array(size).fill(255);s.set([4,3,1,0]);[800,1600,3200,0,0].forEach((v,i)=>s.set([v&255,v>>8,v&255,v>>8,2],4+i*5));s.set([60,0,0x2c,1],44);[LEFT,RIGHT,MID,BACK,FWD].forEach((b,i)=>s.set(b,48+i*4));return seal(s)}

/* Myszka HID++: feats to {numer funkcji: (fn,p)=>bajty | kod błędu}. */
class SimMouse{
  constructor(name,feats,{kind=3}={}){
    this.name=name;this.awake=true;const t=[...new TextEncoder().encode(name)];
    this.feats={5:(fn,p)=>fn===0?[t.length]:fn===1?t.slice(p[0],p[0]+16):[kind],...feats};this.ids=[0,...Object.keys(this.feats).map(Number)]}
  reply(b){
    const[fi,tag]=[b[1],b[2]],p=b.slice(3),fn=tag>>4;
    const r=fi===0?(fn===0?[Math.max(0,this.ids.indexOf(p[0]<<8|p[1]))]:[4,5,p[2]]):this.feats[this.ids[fi]]?.(fn,p)??5;
    return typeof r==='number'?[0xff,fi,tag,r]:[fi,tag,...r]}
}
function simMemory(m,{fmt,size,count=6,btn,sectors,sleepy,corrupt}){
  const mem=new Map(sectors.map((s,i)=>[i,s]));let act=1,mode=1,w=null;const st={mem,get act(){return act},set mode(v){mode=v},corruptNext:0};m.st=st;
  m.feats[0x8100]=(fn,p)=>{const a=p[0]<<8|p[1];switch(fn){
    case 0:return[1,fmt,1,sectors.length-1,1,btn,count,size>>8,size&255,0];case 1:mode=p[0];return[];case 2:return[mode];case 3:act=a;return[];case 4:return[act>>8,act&255];
    case 5:{const o=p[2]<<8|p[3],s=mem.get(a);if(a>=count||o>size-16)return 2;if(!s)return sleepy?2:Array(16).fill(255);return[...s.subarray(o,o+16)]}
    case 6:w={a,d:[],n:p[4]<<8|p[5]};return[];case 7:w.d.push(...p.slice(0,16));return[];
    case 8:{const s=Uint8Array.from(w.d.slice(0,w.n));if(st.corruptNext>0){st.corruptNext--;s[10]^=1}mem.set(w.a,s);return[]}}};
  m.ids.push(0x8100);return m}
const pad16=a=>[...a,...Array(Math.max(0,16-a.length)).fill(0)];
const be=w=>w.flatMap(v=>[v>>8,v&255]);
const F={
  bat1004:(pct,st=0)=>({0x1004:fn=>fn===1?[pct,8,st]:[]}),bat1000:pct=>({0x1000:()=>[pct,20,0]}),bat1001:mv=>({0x1001:()=>[mv>>8,mv&255,0]}),
  dpi2201(list,v){let cur=v;return{0x2201:(fn,p)=>fn===1?pad16([0,...be(list)]):fn===2?[0,cur>>8,cur&255,3,32]:fn===3?(cur=p[1]<<8|p[2],[]):[1]}},
  dpi2202(list,v){let cur=v,all=[...be(list),0,0];return{0x2202:(fn,p)=>fn===2?[p[0],p[1],p[2],...pad16(all.slice(p[2]*13,p[2]*13+13)).slice(0,13)]:fn===5?[0,cur>>8,cur&255,3,32,cur>>8,cur&255,3,32,2]:fn===6?(cur=p[1]<<8|p[2],[]):[]}},
  rate8060(mask,v){let c=v;return{0x8060:(fn,p)=>fn===0?[mask]:fn===1?[c]:(c=p[0],[])}},
  rate8061(mask,v){let c=v;return{0x8061:(fn,p)=>fn===1?[mask>>8,mask&255]:fn===2?[c]:fn===3?(c=p[0],[]):[]}},
};
/* Odbiornik albo kabel: slots to {numer: SimMouse}. Puste miejsca zgłaszają błąd HID++ 1.0 jak prawdziwy odbiornik. */
function simUsb(pid,slots){
  const d=new SimDevice(0x046d,pid,'USB Receiver',[[0x11,19],[0x10,6]]);
  d.handle=(id,b)=>{const m=slots[b[0]];if(m&&!m.awake)return;
    if(m)d.emit(0x11,pad16([b[0],...m.reply([...b])]).concat(0,0,0).slice(0,19));else d.emit(0x10,[b[0],0x8f,b[1],b[2],b[0]===255?1:8,0])};
  return d}

/* Słuchawki: answer(id,b) zwraca listę [raport, bajty]. */
function simHeadset(vid,pid,name,reports,answer,feature){const d=new SimDevice(vid,pid,name,reports,feature);d.handle=(id,b)=>{for(const[r,x]of answer(id,b)||[])d.emit(r,[...x,...Array(20).fill(0)])};return d}
