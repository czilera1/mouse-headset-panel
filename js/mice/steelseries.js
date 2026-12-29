'use strict';
/* SteelSeries: Rival, Sensei, Aerox, Prime, Kana, Kinzu. Raporty nie mają numerów (numer 0), pierwszy bajt to polecenie.
   Prawie żaden model nie oddaje ustawień, dlatego stan jest pusty (blind), a wysyłamy tylko to, co ktoś ustawił.
   Źródła: rivalcfg (WTFPL) rivalcfg/devices/*.py i libratbag (MIT) src/driver-steelseries.c. */
{
const le=(v,n)=>Array.from({length:n},(_,i)=>v>>>8*i&255),unhex=s=>s.match(/../g).map(x=>parseInt(x,16));
/* Kody czułości dla kolejnych setek DPI: TrueMove Air od 100, TrueMove Core (i PMW3326, ten sam początek) od 200 */
const AIR=unhex('00020304050607090a0b0c0d0e1011121314161718191a1b1d1e1f20212325262728292a2c2d2e2f30323334353638393a3b3c3e3f40414244454647484a4b4c4d4e5051525354565758595a5c5d5e5f60626364656668696a6b6c6e6f70717274757677787a7b7c7d7e8081828384868788898a8c8d8e8f90929394959698999a9b9c9e9fa0a1a2a4a5a6a7a8aaabacadaeb0b1b2b3b4b5b6b7b8b9babbbcbdbfc0c2c3c4c5c6c7c9cacbcccdcfd0d1d2d3d5d6');
const CORE=unhex('0406080b0d0f121416191b1d20222427292b2e30323437393b3e40424547494c4e505355575a5c5e616365686a6c6f717376787a7d7f818486888b8d8f929496999b9da0a2a4a7a9abadb0b2b4b7b9bcbec0c3c5');

/* DPI: ranges i code(dpi) */
const table=(t,from,to)=>({ranges:[[from,to,100]],code:v=>t[(v-from)/100]});
const steps=(from,to,step,add=0)=>({ranges:[[from,to,step]],code:v=>v/step+add});
const list=(...l)=>({ranges:l.map(v=>[v,v,1]),code:v=>l.length-l.indexOf(v)});
const air=table(AIR,100,18000),core=table(CORE,200,8500),pmw=table(CORE,200,7200),fine=steps(50,18000,50),big=steps(100,12000,100,-1),old=list(250,500,1000,1250,1500,1750,2000,4000);
/* Dwa poziomy, każdy osobnym poleceniem */
const two=(dpi,cmd,tail=[])=>({dpi,max:2,one:(i,v)=>[...cmd,i+1,dpi.code(v),...tail]});
/* Do pięciu poziomów jednym poleceniem: liczba, wybrany (liczony od first), wartości */
const many=(dpi,cmd,first,{n=1,flag,xy}={})=>({dpi,max:5,all:(l,a)=>{const c=l.map(v=>le(dpi.code(v),n)),pad=Array(5-l.length).fill([0]);
  return[...cmd,flag?(1<<l.length)-1:l.length,a+first,...(xy==='xyxy'?c.flatMap(x=>[...x,...x]):xy==='xxyy'?[...c,...pad,...c,...pad].flat():c.flat())]}});

const WIRED={1000:1,500:2,250:3,125:4},RADIO={1000:0,500:1,250:2,125:3};
/* rivalcfg i libratbag podają różne bajty dla 125 i 250 Hz, zgadzają się tylko w tych dwóch */
const AGREED={1000:1,500:2};
const rate=(cmd,map)=>({cmd,map});

const KIND={left:1,right:2,middle:3,back:4,forward:5,off:0,'dpi-cycle':0x30,'scroll-up':0x31,'scroll-down':0x32},MEDIA={mute:0xe2,next:0xb5,play:0xcd,prev:0xb6,'vol-up':0xe9,'vol-down':0xea};
const FIVE=['left','right','middle','back','forward'],SIX=[...FIVE,'dpi-cycle'],WHEEL=['scroll-up','scroll-down'],PAGES=['key:00:4e','key:00:4b'];
const NAMES={1:'Lewy',2:'Prawy',3:'Środkowy (rolka)'};
/* size: bajtów na przycisk, key i media: kody rodzaju, mods: ile modyfikatorów mieści klawisz, feature: idzie raportem feature */
const btn=(cmd,def,{size=5,key=0x51,media=0x61,mods=0,feature,nums,more={}}={})=>({cmd,def,size,key,media,mods,feature,kinds:{...KIND,...more},
  names:def.map((a,i)=>{const n=nums?.[i]??i+1;return a==='scroll-up'?'Rolka w górę':a==='scroll-down'?'Rolka w dół':typeof n==='string'?n:(NAMES[n]||'Przycisk '+n)+(a==='dpi-cycle'?' (DPI)':'')})});
function encode(B,l){
  if(!Array.isArray(l)||l.length!==B.def.length||l.some(a=>a==null))throw new Error('Ustaw wszystkie przyciski. Ta myszka przyjmuje tylko cały układ naraz.');
  if(!l.includes('left'))throw new Error('Zostaw lewy klik na którymś przycisku.');
  return[...B.cmd,...l.flatMap(a=>{let c;
    if(Object.hasOwn(B.kinds,a))c=[B.kinds[a]];
    else if(B.media&&Object.hasOwn(MEDIA,a))c=[B.media,MEDIA[a]];
    else if(/^raw:/.test(a)&&B.def.includes(a))c=unhex(a.slice(4));
    else{const m=/^key:([0-9a-f]{2}):([0-9a-f]{2})$/i.exec(a);if(!m||!parseInt(m[2],16))throw new Error('Ta myszka nie obsługuje działania: '+actionName(a));
      const f=parseInt(m[1],16),mods=[0,1,2,3,4,5,6,7].filter(i=>f>>i&1).map(i=>0xe0+i);
      if(mods.length>B.mods)throw new Error(B.mods?'Skrót może mieć najwyżej '+B.mods+' klawisze Ctrl, Shift, Alt lub Meta.':'Ta myszka przyjmuje tylko pojedynczy klawisz, bez Ctrl, Shift, Alt i Meta.');
      c=[B.key,...mods,parseInt(m[2],16)]}
    return[...c,...Array(B.size-c.length).fill(0)]})]}

/* Dodatkowe pola: enc zamienia wartość na całe polecenie */
const range=(key,label,min,max,enc,note)=>({key,label,note,type:'range',min,max,step:1,enc});
const select=(key,label,options,enc,note)=>({key,label,note,type:'select',options,enc});
const light=cmd=>range('brightness','Jasność świateł (%)',0,100,v=>[cmd,v]);
const lamp=(n,key,label)=>select(key,label,[[1,'Wyłączone'],[2,'Słabe'],[3,'Średnie'],[4,'Mocne']],v=>[5,n,v]);
const btn6=select('btn6','Przycisk 6',[[0,'Zmienia DPI'],[1,'Zwykły przycisk']],v=>[0x0b,v]);
const idle=[range('sleep','Uśpienie po (min)',0,20,v=>[0x29,...le(v*60000,3)],'0 wyłącza usypianie.'),range('dim','Przygaszenie świateł po (s)',0,1200,v=>[0x23,0x0f,1,0,0,...le(v*1000,3)],'0 wyłącza przygaszanie.')];

const AEROBAT={cmd:[0x92],n:2,read:b=>({pct:((b[1]&0x7f)-1)*5,chg:!!(b[1]&0x80)})},LEVELBAT={cmd:[0xaa,1],n:3,read:b=>({pct:b[0],chg:!!b[2]})};
/* radio: polecenia z flagą 0x40, a myszka odpowiada na każde z nich */
const wireless=(id,name,src,B)=>{const f={src,stages:many(air,[0x2d],0),rate:rate([0x2b],RADIO),buttons:B&&btn([0x2a],B),extra:idle,save:[0x11,0],bat:AEROBAT};
  return[{...f,ids:id.map(([w,,n=''])=>[w,name+n+' (kabel)'])},{...f,src:src.replace('wired','wireless'),radio:true,ids:id.map(([,r,n=''])=>[r,name+n+' (radio)'])}]};
const A3=[...SIX,...WHEEL],A5=[...SIX,'off','off','off',...WHEEL];
const V1={rate:rate([4,0],WIRED),save:[9,0]},V2={stages:two(big,[0x53,0],[0,0x42]),rate:rate([0x54,0],AGREED),save:[0x59,0]},V3={stages:two(big,[3,0],[0,0x42]),save:[9,0]};
const PRIME={stages:many(fine,[0x61],0,{n:2}),rate:rate([0x5d],WIRED),buttons:btn([0x5b],SIX),extra:[range('brightness','Jasność świateł (0–256)',0,256,v=>[0x5f,...le(v,2)])],save:[0x59]};
const LIB='libratbag driver-steelseries.c';

const FAMILIES=[
  {...V1,src:'kinzuv2',lib:1,stages:two(list(400,800,1600,3200),[3]),ids:[['1366','Kinzu v2 Pro'],['1378','Kinzu v2']]},
  {...V1,lib:1,stages:two(old,[3]),ids:[['1388','Kinzu v3']]},
  {...V1,src:'kanav2',stages:two(list(400,800,1200,1600,2000,2400,3200,4000),[3]),extra:[lamp(1,'lamp1','Światło przy poziomie 1'),lamp(2,'lamp2','Światło przy poziomie 2')],ids:[['137a','Kana v2']]},
  {...V1,src:'rival95',stages:two(old,[3]),extra:[btn6],ids:[['1706','Rival 95'],['1707','Rival 95 MSI'],['1704','Rival 95 PC Bang'],['1708','Rival 100 PC Bang']]},
  {...V1,src:'rival100',lib:1,stages:two(old,[3]),extra:[btn6],ids:[['1702','Rival 100'],['170a','Rival 100 (Dell)'],['170b','Rival 100 Dota 2'],['170c','Rival 100 Dota 2 (Lenovo)'],['1814','Rival 105']]},
  {...V1,src:'rival110',stages:two(pmw,[3]),extra:[btn6],ids:[['1729','Rival 110'],['1816','Rival 106']]},
  {...V1,src:'rival300s',stages:two(pmw,[3]),extra:[btn6],ids:[['1810','Rival 300S']]},
  {...V1,src:'rival300',lib:1,stages:two(steps(50,6500,50),[3]),buttons:btn([0x31,0],SIX,{mods:3}),ids:[['1384','Rival'],['1392','Rival Dota 2'],['1710','Rival 300'],['1712','Rival 300 Fallout 4'],['171c','Rival 300 Evil Geniuses'],['1394','Rival 300 CS:GO Fade'],['171a','Rival 300 CS:GO Hyper Beast'],['1716','Rival 300 CS:GO Fade (stm32)'],['1714','Rival 300 Acer Predator'],['1718','Rival 300 HP OMEN']]},
  {...V1,src:'sensei_raw',lib:['1369'],stages:two(steps(90,5670,90),[3]),buttons:btn([0x31,0],[...FIVE,'key:00:4b','key:00:4e','dpi-cycle'],{size:3,key:0x10,media:0,nums:[1,2,3,4,5,7,6,8]}),extra:[lamp(1,'lamp1','Jasność świateł')],
    ids:[['1369','Sensei RAW'],['1362','Sensei RAW Diablo III'],['136d','Sensei RAW Guild Wars 2'],['136f','Sensei RAW CoD Black Ops II'],['1380','Sensei RAW World of Tanks'],['1390','Sensei RAW Heroes of the Storm']]},
  /* Tylko te dwa oddają poziomy DPI (polecenie 0x92 z libratbag) */
  {...V2,src:'rival310',lib:1,ask:true,buttons:btn([0x31,0],SIX,{mods:3}),ids:[['1720','Rival 310']]},
  {...V2,src:'sensei310',lib:1,ask:true,buttons:btn([0x31,0],[...FIVE,...PAGES,'dpi-cycle'],{mods:3}),ids:[['1722','Sensei 310']]},
  {...V2,src:'rival310',buttons:btn([0x31,0],SIX),ids:[['171e','Rival 310 CS:GO Howl'],['1736','Rival 310 PUBG']]},
  {src:'sensei_ten',stages:many(fine,[0x55,0],1,{n:2,flag:true}),rate:rate([0x54,0],WIRED),buttons:btn([0x31,0],[...FIVE,...PAGES,'dpi-cycle']),save:[0x59,0],ids:[['1832','Sensei TEN'],['1834','Sensei TEN CS:GO Neon Rider']]},
  {...V3,src:'rival500',rate:rate([4,0],WIRED),buttons:btn([0x31,0],[...FIVE,'raw:06','raw:07','off','dpi-cycle','off','off','scroll-left','scroll-right','off','raw:08'],{feature:true,more:{'scroll-left':0x33,'scroll-right':0x34},nums:[1,2,3,4,5,6,7,9,10,11,12,'Rolka w lewo','Rolka w prawo',13,8]}),ids:[['170e','Rival 500']]},
  {...V3,src:'rival600',lib:['1724'],rate:rate([4,0],AGREED),buttons:btn([0x31,0],[...FIVE,'off','dpi-cycle'],{feature:true,mods:3}),ids:[['1724','Rival 600'],['172e','Rival 600 Dota 2']]},
  {...V3,src:'rival700',rate:rate([4,0],WIRED),ids:[['1700','Rival 700'],['1730','Rival 710']]},
  /* Bez częstotliwości: rivalcfg i libratbag umieszczają ją w innym bajcie */
  {src:'rival650',lib:1,stages:two(big,[0x15]),buttons:btn([0x19],[...FIVE,'off','dpi-cycle']),lod:{values:[1,2,3,4,5,6,7,8],enc:v=>[0x20,1,...le([0x7874,0x736f,0x6e6a,0x6965,0x6460,0x5f5b,0x5a56,0x5551][v-1],2)]},
    extra:[range('sleep','Uśpienie po (min)',1,20,v=>[0x2b,1,1,0,0,0,...le(v*60,2)])],save:[9],bat:LEVELBAT,ids:[['172b','Rival 650 Wireless (kabel)'],['1726','Rival 650 Wireless (radio)']]},
  {src:'rival3',stages:many(core,[0x0b,0],1),rate:rate([4,0],WIRED),buttons:btn([7,0],A3,{size:2,key:0x33,media:0x34}),save:[9,0],ids:[['1824','Rival 3'],['184c','Rival 3 (nowsze oprogramowanie)']]},
  {src:'rival3_gen2',stages:many(core,[0x34],0,{xy:'xyxy'}),rate:rate([0x2b],WIRED),buttons:btn([0x2a],A3),extra:[light(0x23)],save:[0x11,0],ids:[['1870','Rival 3 Gen 2']]},
  {src:'rival3_wireless',stages:many(air,[0x20],1,{n:2}),rate:rate([0x17],RADIO),buttons:btn([0x19],SIX),save:[9],bat:LEVELBAT,ids:[['1830','Rival 3 Wireless']]},
  {src:'rival3_wireless_gen2',stages:many(air,[0x2c],1,{xy:'xxyy'}),rate:rate([0x17],RADIO),buttons:btn([0x19],SIX),save:[9],bat:LEVELBAT,ids:[['1872','Rival 3 Wireless Gen 2']]},
  {src:'rival5',stages:many(air,[0x2d],0),rate:rate([0x2b],WIRED),buttons:btn([0x2a],[...FIVE,'off','off','off','dpi-cycle',...WHEEL]),extra:[select('brightness','Jasność świateł',[[0,'Wyłączone'],[12,'25%'],[25,'50%'],[50,'75%'],[100,'100%']],v=>[0x23,v])],save:[0x11,0],ids:[['183c','Rival 5'],['183e','Rival 5 Destiny']]},
  {...PRIME,src:'prime',ids:[['182e','Prime'],['182a','Prime Rainbow Six Siege'],['1856','Prime CS:GO Neo Noir']]},
  {...PRIME,src:'prime_plus',ids:[['182c','Prime+']]},
  {src:'prime_mini',stages:many(fine,[0x2d],0,{n:2}),rate:rate([0x2b],WIRED),buttons:btn([0x2a],A3),save:[0x11,0],ids:[['184d','Prime Mini']]},
  ...wireless([['1842','1840'],['184a','1848',' Mini']],'Prime Wireless','prime_wireless_wired',A3),
  {src:'aerox3',stages:many(core,[0x2d],1),rate:rate([0x2b],WIRED),buttons:btn([0x2a],A3),extra:[light(0x23)],save:[0x11,0],ids:[['1836','Aerox 3']]},
  ...wireless([['183a','1838'],['187a','1878',' CS2 Dragon Lore']],'Aerox 3 Wireless','aerox3_wireless_wired',A3),
  {src:'aerox5',stages:many(air,[0x2d],0),rate:rate([0x2b],WIRED),buttons:btn([0x2a],A5),extra:[light(0x23)],save:[0x11,0],ids:[['1850','Aerox 5']]},
  ...wireless([['1854','1852'],['185e','185c',' Destiny 2'],['1862','1860',' Diablo IV']],'Aerox 5 Wireless','aerox5_wireless_wired',A5),
  ...wireless([['185a','1858'],['1876','1874',' WoW']],'Aerox 9 Wireless','aerox9_wireless_wired'),
];
const models={};
for(const f of FAMILIES)for(const[id,name]of f.ids){const lib=f.lib===1||f.lib?.includes(id);
  models['1038:'+id]={name:'SteelSeries '+name,write:true,source:[f.src&&'rivalcfg devices/'+f.src+'.py',lib&&LIB].filter(Boolean).join(', '),f}}

const inRanges=(v,R)=>Number.isInteger(v)&&R.some(([a,b,s])=>v>=a&&v<=b&&(v-a)%s===0);
class SteelSeries extends MouseDriver{
  constructor(d,model){super(d,model);const f=this.f=model.f,s=f.stages,B=f.buttons;
    const c=this.caps={stages:{max:s.max,min:s.one?2:1,fixed:!!s.one,ranges:s.dpi.ranges}};
    if(f.rate)c.rates=Object.keys(f.rate.map).map(Number);
    if(f.lod)c.lod=f.lod.values.map(v=>[v,'Poziom '+v]);
    /* Raport feature bywa niedostępny, wtedy nie ma jak ustawić przycisków */
    if(B&&(!B.feature||hasFeature(d,0)))c.buttons={names:B.names,actions:[...Object.keys(B.kinds),...B.media?Object.keys(MEDIA):[]],keys:true,mods:B.mods,defaults:B.def};
    if(f.extra)c.extra=f.extra.map(({enc,...x})=>x);
    this.setBlind(!f.ask)}
  setBlind(dpi){const c=this.caps;c.blind=[...dpi?['stages','active']:[],...c.rates?['rate']:[],...c.lod?['lod']:[],...c.buttons?['buttons']:[],...(c.extra||[]).map(x=>x.key)]}
  /* Rival 310 i Sensei 310: aktywny poziom i dwie wartości DPI */
  async ask(){
    const b=await this.hid.query(0,[0x92,0],(id,b)=>id===0&&b.length>=32,{ms:800}),v=[b[2],b[4]];
    if(b[1]<1||b[1]>2||v.some(x=>x>119))throw new Error('Myszka podała ustawienia, których nie rozumiem. Niczego nie zmieniam.');
    return{stages:v.map(x=>(x+1)*100),active:b[1]-1}}
  async read(){
    const s={stages:null,active:null,rate:null,buttons:null,extra:Object.fromEntries((this.caps.extra||[]).map(x=>[x.key,null]))};if(this.caps.lod)s.lod=null;
    if(this.f.ask){let r=null;try{r=await this.ask()}catch(e){if(!/nie odpowiada/.test(e.message))throw e}
      this.setBlind(!r);Object.assign(s,r)}
    if(this.f.stages.one)delete s.active; // poziomu startowego nie da się tu ustawić
    return this.state=s}
  /* Lista poleceń dla pól, które się zmieniły. Puste pola pomijamy. */
  stageCmds(l,a,prev){const S=this.f.stages;
    if(!Array.isArray(l)||l.length>S.max||l.length<(S.one?2:1))throw new Error('Zła liczba poziomów DPI.');
    for(const v of l)if(!inRanges(v,S.dpi.ranges))throw new Error('Ta myszka nie ma takiego DPI: '+v+'.');
    if(S.one)return l.flatMap((v,i)=>v===prev?.[i]?[]:[S.one(i,v)]);
    a=a??0;if(!Number.isInteger(a)||a<0||a>=l.length)throw new Error('Wybrany poziom DPI nie istnieje.');
    return[S.all(l,a)]}
  plan(n,p){const f=this.f,c=this.caps,out=[],set=(v,was)=>v!=null&&!same(v,was);
    if(set(n.stages,p.stages)||f.stages.all&&n.stages&&set(n.active,p.active))out.push(...this.stageCmds(n.stages,n.active,p.stages));
    if(c.rates&&set(n.rate,p.rate)){if(!c.rates.includes(n.rate))throw new Error('Ta myszka nie ma takiej częstotliwości.');out.push([...f.rate.cmd,f.rate.map[n.rate]])}
    if(c.lod&&set(n.lod,p.lod)){if(!f.lod.values.includes(n.lod))throw new Error('Zła wysokość odrywania.');out.push(f.lod.enc(n.lod))}
    for(const x of f.extra||[]){const v=n.extra?.[x.key];if(!set(v,p.extra?.[x.key]))continue;
      if(!(x.type==='range'?Number.isInteger(v)&&v>=x.min&&v<=x.max:x.options.some(o=>o[0]===v)))throw new Error('Zła wartość pola: '+x.label+'.');out.push(x.enc(v))}
    if(c.buttons&&set(n.buttons,p.buttons))out.push(Object.assign(encode(f.buttons,n.buttons),{feature:f.buttons.feature}));
    return out}
  frame(c){return this.f.radio?[c[0]|0x40,...c.slice(1)]:c}
  async tell(c){const b=this.frame(c);
    if(c.feature)await this.hid.setFeature(0,b);
    else if(this.f.radio)await this.hid.query(0,b,id=>id===0,{ms:1000});
    else await this.hid.send(0,b);
    /* Starsze modele zawieszają się, gdy polecenia idą zbyt szybko */
    await wait(50)}
  async write(next){
    if(!this.model.write)throw new Error('Tego modelu nie da się jeszcze ustawiać.');
    const p=this.state||await this.read(),cmds=this.plan(next,p);if(!cmds.length)return;
    /* Najpierw sprawdź, czy wszystko się zmieści, żeby nie przerwać w połowie */
    for(const c of[...cmds,this.f.save])this.hid.pad(c.feature?'featureReports':'outputReports',0,this.frame(c));
    const dpi=p.stages&&next.stages&&!same(next.stages,p.stages);
    try{
      for(const c of cmds)await this.tell(c);
      if(dpi&&!same((await this.ask()).stages,next.stages))throw new Error('Myszka zapamiętała inne DPI.');
      await this.tell(this.f.save)
    }catch(e){
      if(!dpi)throw new Error('Zapis się nie udał, część ustawień mogła się zmienić. Ustaw je jeszcze raz. ('+e.message+')');
      let back=false;try{for(const c of this.stageCmds(p.stages,p.active))await this.tell(c);back=same((await this.ask()).stages,p.stages);if(back)await this.tell(this.f.save)}catch{back=false}
      throw new Error((back?'Zapis się nie udał. Przywróciłem poprzednie DPI.':'Zapis się nie udał i nie mogę przywrócić poprzedniego DPI. Podłącz myszkę ponownie.')+' ('+e.message+')')}
    if(dpi)p.stages=[...next.stages]}
  async battery(){const B=this.f.bat;if(!B)return null;let b;
    try{b=await this.hid.query(0,this.frame(B.cmd),(id,b)=>id===0&&b.length>=B.n,{ms:600})}catch{return null}
    const r=B.read(b);return r.pct>=0&&r.pct<=100?r:null}
}
/* Właściwy interfejs: raport wyjściowy 0 w kolekcji producenta albo na tyle długi, że to nie diody klawiatury */
const usable=d=>(d.collections||[]).some(c=>(c.outputReports||[]).some(r=>r.reportId===0&&(c.usagePage>=0xff00||r.items.reduce((n,i)=>n+(i.reportSize||0)*(i.reportCount||0),0)>=256)));
addMouseDriver({id:'steelseries',brand:'SteelSeries',vendorIds:[0x1038],models,usable,create:(d,model)=>new SteelSeries(d,model)});
}
