'use strict';
/* Protokoły słuchawek HyperX. Każda rodzina opisuje: raport, zapytania (get), zmiany (set) i odczyt odpowiedzi (parse).
   Bajty liczone są bez numeru raportu. Rodziny z verified:false nie były sprawdzane przez autorów na prawdziwym sprzęcie. */
const HP=0x03f0, KINGSTON=0x0951;
const NEVER=0x7ac0; // tyle sekund Cloud III S rozumie jako „nigdy”
const on1=v=>v===1, cellTable=[3328,3584,3674,3704,3732,3744,3754,3764,3774,3784,3794,3804,3824,3840,3860,3890,3910,3940,3960,3970];
const flightPct=mv=>{let i=0;while(i<19&&mv>=cellTable[i+1])i++;return(i+1)*5};

const simple=(prefix,cmds)=>Object.fromEntries(Object.entries(cmds).map(([k,c])=>[k,v=>[...prefix,c,...(v===undefined?[]:[v&255])]]));
function parse66(id,b,s){
  if(id!==0x66)return false;const v=b[1];
  switch(b[0]){case 134:case 10:s.mute=on1(v);break;case 130:case 11:s.link=on1(v);break;case 138:case 12:s.chg=v;break;
    case 137:case 13:if(b[1]||b[2])s.bat=b[3];break;case 133:s.off=v;break;case 135:s.sil=on1(v);break;
    case 132:case 9:s.st=on1(v);break;case 136:s.vol=v;break;case 141:s.gate=on1(v);break;default:return false}
  return true}

const FAMILIES={
  c3w:{name:'HyperX Cloud III Wireless',report:0x66,len:61,verified:true,volume:[0,255],offs:[0,5,10,15,20,30,40,60],
    get:simple([],{link:130,st:132,off:133,mute:134,sil:135,vol:136,bat:137,chg:138}),set:simple([],{st:1,off:2,mute:3,sil:4,vol:5}),parse:parse66},
  c2core:{name:'HyperX Cloud II Core Wireless',report:0x66,len:63,volume:[-5,5],offs:[0,5,10,15,20,30,40,60],
    get:simple([],{link:130,st:132,off:133,mute:134,sil:135,vol:136,bat:137,chg:138,gate:141}),set:simple([],{st:1,off:2,mute:3,sil:4,vol:5,gate:15}),
    parse(id,b,s){const ok=parse66(id,b,s);if(ok&&b[0]===136&&s.vol>127)s.vol-=256;return ok}},
  c3s:{name:'HyperX Cloud III S Wireless',report:0x0c,len:63,offs:[0,5,10,20,30,40,60],
    get:simple([2,3,1,0],{link:2,mute:4,bat:6,chg:0x48,st:0x16,off:0x4b,voice:0x14}),
    set:{...simple([2,3,0,0],{mute:1,st:0x0d,voice:0x0b}),off:v=>{const t=v?v*60:NEVER;return[2,3,0,0,0x4a,t>>8,t&255]}},
    parse(id,b,s){
      if(id===5){s.mute=!!(b[0]&2);return true}
      if(id===0x0d){const v=b[4];switch(b[3]){case 1:s.bat=v;break;case 3:s.mute=on1(v);break;case 5:s.st=on1(v);break;case 10:s.chg=v;break;case 12:s.link=on1(v);break;default:return false}return true}
      if(id!==0x0c||b[2]!==1||b[5]===0xff)return false;const v=b[5];
      switch(b[4]){case 2:s.link=v===2;break;case 4:s.mute=on1(v);break;case 6:s.bat=v;break;case 0x14:s.voice=on1(v);break;case 0x16:s.st=on1(v);break;
        case 0x48:s.chg=v;break;case 0x4b:{const t=v<<8|b[6];s.off=t===NEVER?0:Math.round(t/60);break}default:return false}
      return true}},
  alpha:{name:'HyperX Cloud Alpha Wireless',report:0x21,len:63,volume:[0,255],offs:[0,5,10,15,20,30,40,60],
    get:simple([0xbb],{link:3,st:5,vol:6,off:7,voice:9,mute:10,bat:11,chg:12}),set:simple([0xbb],{st:16,vol:17,off:18,voice:19,mute:21}),
    parse(id,b,s){if(id!==0x21||b[0]!==0xbb)return false;const v=b[2];
      switch(b[1]){case 3:case 36:s.link=v===2;break;case 5:case 16:case 34:s.st=on1(v);break;case 6:case 17:s.vol=v;break;case 7:case 18:s.off=v;break;
        case 9:case 19:s.voice=on1(v);break;case 10:case 21:case 35:s.mute=on1(v);break;case 11:case 37:s.bat=v;break;case 12:case 38:s.chg=v;break;default:return false}
      return true}},
  c2dts:{name:'HyperX Cloud II Wireless',report:0x06,len:19,volume:[0,255],offs:[0,5,10,15,20,30,40,60],
    get:simple([0xff,0xbb],{bat:2,chg:3,mute:5,st:6,off:7,vol:11}),set:simple([0xff,0xbb],{mute:32,st:33,off:34,vol:35}),
    parse(id,b,s){if(id!==6||b[0]!==0xff||b[1]!==0xbb)return false;const v=b[3];
      switch(b[2]){case 1:s.link=v===1||v===4;break;case 2:s.bat=b[6];break;case 3:s.chg=v;break;case 5:case 32:s.mute=on1(v);break;case 6:case 33:s.st=on1(v);break;
        case 7:s.off=v;break;case 11:s.vol=v;break;default:return false}
      return true}},
  c2k:{name:'HyperX Cloud II Wireless / Cloud Flight S',report:0x06,len:61,offs:[0,5,10,15,20,30],blind:['st'],
    get:simple([0,2,0,0x9a,0,0,0x68,0x4a,0x8e,0x0a,0,0,0,0xbb],{link:1,bat:2,chg:3,off:26}),
    set:simple([0,2,0,0x9a,0,0,0x68,0x4a,0x8e,0x0a,0,0,0,0xbb],{off:24,st:25}),
    parse(id,b,s){if(id!==0x0b||b[1]!==0xbb)return false;const v=b[3];
      switch(b[2]){case 1:s.link=v===1||v===4;break;case 2:s.bat=b[6];break;case 3:s.chg=v;break;case 8:s.mute=on1(v);break;case 25:s.st=on1(v);break;case 26:s.off=v;break;default:return false}
      return true}},
  flight:{name:'HyperX Cloud Flight',report:0x21,len:19,get:{bat:()=>[0xff,5]},set:{},
    parse(id,b,s){
      if(id===0x65){s.mute=b[0]===4;return true}if(id===0x64){if(b[0]!==1&&b[0]!==3)return false;s.link=true;return true}
      if(id!==0x21||b[0]!==0xff||b[1]!==5)return false;const mv=b[2]<<8|b[3];
      if(mv>=0x1014)s.chg=1;else{s.chg=0;s.bat=flightPct(mv)}return true}},
  c3wired:{name:'HyperX Cloud III',feature:0x20,len:61,get:{},set:{st:v=>[0x86,v]},blind:['st'],parse:()=>false},
};
const PIDS={
  [HP]:{0x05b7:'c3w',0x0c9d:'c3w',0x069f:'c2core',0x0995:'c2core',0x06be:'c3s',0x02cc:'c3s',0x1743:'alpha',0x1765:'alpha',0x098d:'alpha',
    0x1718:'c2dts',0x018b:'c2dts',0x0d93:'c2dts',0x0696:'c2dts',0x0e90:'flight',0x1749:'flight',0x16c4:'flight',0x1723:'flight',0x089d:'c3wired',0x03cc:'c3wired'},
  [KINGSTON]:{0x1718:'c2k',0x0b92:'c2k',0x16ea:'c2k',0x16eb:'c2k',0x0e90:'flight',0x1749:'flight',0x16c4:'flight',0x1723:'flight'},
};
const familyOf=d=>FAMILIES[PIDS[d.vendorId]?.[d.productId]];
const speaks=(d,F)=>F.feature?!!findReport(d,'featureReports',F.feature):hasOut(d,F.report);

class Headset{
  constructor(d,onChange=()=>{},log=()=>{}){
    this.d=d;this.F=familyOf(d);if(!this.F)throw new Error('Nieznany model słuchawek.');this.s={};this.seen=false;this.onChange=onChange;this.log=log;
    this.on=e=>{const b=bytesOf(e);log('← '+e.reportId.toString(16),b);if(this.F.parse(e.reportId,b,this.s)){this.seen=true;this.onChange()}};
    d.addEventListener('inputreport',this.on)}
  close(){this.d.removeEventListener('inputreport',this.on)}
  send(p){
    const F=this.F,id=F.feature??F.report,b=new Uint8Array(Math.max(p.length,reportLen(this.d,F.feature?'featureReports':'outputReports',id,F.len)));
    b.set(p);this.log('→ '+id.toString(16),b);return F.feature?this.d.sendFeatureReport(id,b):this.d.sendReport(id,b)}
  can(k){return k in this.F.set}
  async ask(...keys){for(const k of keys)if(this.F.get[k]){await this.send(this.F.get[k]());await wait(40)}}
  readAll(){return this.ask(...Object.keys(this.F.get))}
  async change(k,v){await this.send(this.F.set[k](v));if(this.F.get[k]){await wait(150);await this.ask(k)}else{this.s[k]=typeof v==='number'&&k!=='off'&&k!=='vol'?v===1:v;this.onChange()}}
}
