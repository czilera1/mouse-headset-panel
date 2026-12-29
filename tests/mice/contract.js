'use strict';
/* Wspólna umowa sterowników z docs/STEROWNIKI.md, sprawdzana na wszystkim, co jest w MICE.
   checkCaps, checkState i rejects mogą używać też inne testy. */
const CAP_KEYS=['stages','rates','lod','buttons','profiles','extra','blind'],isInt=Number.isInteger;
const listOk=a=>Array.isArray(a)&&a.length>0,uniq=a=>new Set(a).size===a.length;
const knownAction=a=>Object.hasOwn(ACTION_NAMES,a)||/^key:[0-9a-f]{2}:[0-9a-f]{2}$/i.test(a)||/^raw:./.test(a);
async function rejects(f,re,m='przeszło'){let e;try{await f()}catch(x){e=x}ok(e,m);if(re)ok(re.test(e.message),'inny błąd: '+e.message);return e}

function checkCaps(c,w=''){
  ok(c&&typeof c==='object',w+' brak caps');for(const k in c)ok(CAP_KEYS.includes(k),w+' nieznane pole caps.'+k);
  if(c.stages){const s=c.stages,min=s.min??1;ok(isInt(s.max)&&s.max>=1&&isInt(min)&&min>=1&&min<=s.max,w+' liczba poziomów');
    ok(listOk(s.ranges),w+' brak zakresów DPI');s.ranges.forEach((r,i)=>{const[a,b,k]=r;ok(r.length===3&&r.every(isInt)&&a>0&&a<=b&&k>0&&(b-a)%k===0,w+' zakres DPI '+r);ok(!i||a>=s.ranges[i-1][1],w+' zakresy DPI nie rosną')})}
  if(c.rates)ok(listOk(c.rates)&&uniq(c.rates)&&c.rates.every(r=>isInt(r)&&r>0&&r<=8000),w+' częstotliwości '+c.rates);
  if(c.lod)ok(listOk(c.lod)&&c.lod.every(o=>o.length===2&&typeof o[1]==='string'&&o[1])&&uniq(c.lod.map(o=>o[0])),w+' lod');
  if(c.buttons){const b=c.buttons;ok(listOk(b.names)&&b.names.every(n=>typeof n==='string'&&n),w+' nazwy przycisków');ok(Array.isArray(b.actions)&&uniq(b.actions),w+' lista działań');
    for(const a of b.actions)ok(Object.hasOwn(ACTION_NAMES,a),w+' nieznane działanie '+a);ok(!b.actions.length||b.actions.includes('left'),w+' nie da się wybrać lewego kliknięcia')}
  if(c.profiles)ok(isInt(c.profiles.count)&&c.profiles.count>=1&&(c.profiles.active==null||isInt(c.profiles.active)&&c.profiles.active>=0&&c.profiles.active<c.profiles.count),w+' profile');
  if(c.extra){ok(Array.isArray(c.extra)&&uniq(c.extra.map(x=>x.key)),w+' extra');
    for(const x of c.extra){ok(x.key&&x.label&&['check','select','range'].includes(x.type),w+' extra '+x.key);
      if(x.type==='select')ok(listOk(x.options)&&x.options.every(o=>o.length===2)&&uniq(x.options.map(o=>o[0])),w+' opcje '+x.key);
      if(x.type==='range')ok(x.min<x.max&&(x.step===undefined||x.step>0),w+' zakres '+x.key)}}
  if(c.blind){ok(Array.isArray(c.blind)&&uniq(c.blind),w+' blind');const has={stages:c.stages,active:c.stages,rate:c.rates,lod:c.lod,buttons:c.buttons};
    for(const k of c.blind)ok(has[k]||c.extra?.some(x=>x.key===k),w+' blind bez pola w caps: '+k)}}

/* Stan z read(): pasuje do caps, a pola z blind są puste. */
function checkState(s,c,w=''){
  const blind=k=>c.blind?.includes(k);ok(s&&typeof s==='object',w+' brak stanu');
  for(const k of c.blind||[])ok((k in s?s[k]:s.extra?.[k])==null,w+' pole '+k+' jest w blind, a ma wartość');
  if(c.stages&&!blind('stages')){const m=c.stages;ok(listOk(s.stages)&&s.stages.length>=(m.min??1)&&s.stages.length<=m.max,w+' poziomy '+s.stages);
    for(const v of s.stages)ok(v>=m.ranges[0][0]&&v<=m.ranges.at(-1)[1],w+' DPI '+v);if(!blind('active')&&s.active!=null)ok(isInt(s.active)&&s.active>=0&&s.active<s.stages.length,w+' aktywny poziom '+s.active)}
  if(c.rates&&!blind('rate'))ok(isInt(s.rate)&&s.rate>0,w+' częstotliwość '+s.rate);
  if(c.buttons&&!blind('buttons')){eq(s.buttons?.length,c.buttons.names.length,w+' liczba przycisków');for(const a of s.buttons)ok(knownAction(a),w+' działanie '+a);ok(s.buttons.includes('left'),w+' brak lewego kliknięcia')}
  for(const x of c.extra||[])if(!blind(x.key))ok(s.extra&&x.key in s.extra,w+' brak extra.'+x.key)}

const eachModel=f=>{for(const D of MICE)for(const[key,m]of Object.entries(D.models))f(D,key,m,D.id+' '+key)};
const bareDevice=key=>new SimDevice(parseInt(key.slice(0,4),16),parseInt(key.slice(5),16),'x',[],[]);
/* Nic nie wysłano i nikt nie ruszył urządzenia. */
const quiet=(d,w)=>eq(d.sent.length,0,w+' wysłane raporty');

test('contract: opis każdej marki jest kompletny',()=>{
  ok(uniq(MICE.map(D=>D.id)),'powtórzone id marki');
  for(const D of MICE){ok(/^[a-z0-9-]+$/.test(D.id),'id '+D.id);ok(typeof D.brand==='string'&&D.brand.trim(),D.id+' brak marki');
    ok(listOk(D.vendorIds)&&D.vendorIds.every(v=>isInt(v)&&v>0&&v<=0xffff),D.id+' vendorIds');ok(typeof D.create==='function'&&typeof D.usable==='function',D.id+' create albo usable');ok(Object.keys(D.models).length,D.id+' brak modeli')}});
test('contract: każdy model ma poprawny numer USB, nazwę i źródło',()=>eachModel((D,key,m,w)=>{
  ok(/^[0-9a-f]{4}:[0-9a-f]{4}$/.test(key),w+' zły numer');ok(D.vendorIds.includes(parseInt(key,16)),w+' producent spoza vendorIds');
  ok(typeof m.name==='string'&&m.name.trim(),w+' brak nazwy');ok(typeof m.write==='boolean',w+' write ma być true albo false');ok(typeof m.source==='string'&&m.source.trim(),w+' brak źródła')}));
test('contract: numery USB się nie powtarzają i nie należą do Logitech ani słuchawek',()=>{const seen={};eachModel((D,key,m,w)=>{
  ok(!seen[key],w+' jest też w '+seen[key]);seen[key]=D.id;const[v,p]=key.split(':').map(x=>parseInt(x,16));ok(v!==LOGITECH,w+' to Logitech');ok(!PIDS[v]?.[p],w+' to słuchawki')})});
test('contract: usable odrzuca urządzenie bez raportów i niczego nie wysyła',()=>eachModel((D,key,m,w)=>{const d=bareDevice(key);ok(!D.usable(d,m),w+' przyjęte');d.collections=[];ok(!D.usable(d,m),w+' przyjęte bez kolekcji');quiet(d,w)}));
test('contract: create daje pełny sterownik bez wysyłania czegokolwiek',async()=>{const all=[];eachModel((D,key,m,w)=>{
  const d=bareDevice(key),r=D.create(d,m);ok(r instanceof MouseDriver,w+' to nie MouseDriver');all.push([d,w]);eq(r.d===d,true,w+' urządzenie');eq(r.name,m.name,w+' nazwa');
  for(const f of['open','read','write','battery','close'])ok(typeof r[f]==='function',w+' brak '+f);if(r.caps.profiles)ok(typeof r.useProfile==='function',w+' brak useProfile');checkCaps(r.caps,w)});
  await wait(50);for(const[d,w]of all)quiet(d,w)});
test('contract: model tylko do podglądu odmawia zapisu i niczego nie wysyła',async()=>{const l=[];eachModel((D,key,m,w)=>m.write||l.push([D,key,m,w]));
  for(const[D,key,m,w]of l){const d=bareDevice(key),r=D.create(d,m);await rejects(()=>r.write({stages:[800],active:0,rate:1000,buttons:['left','right'],extra:{}}),null,w+' zapis przeszedł');quiet(d,w)}});
test('contract: działania mają nazwy, a nieznane nie psują panelu',()=>{for(const a in ACTION_NAMES)ok(actionName(a),a);eq(actionName('key:01:04'),'Klawisz: Ctrl + A');ok(/bez zmian/.test(actionName('raw:0102')),'raw');eq(actionName(undefined),'?');eq(actionName('zzz'),'?')});

/* ---- HidLink ---- */
const link=(rep=[[3,8]],feat=[[4,8]])=>{const d=new SimDevice(0x1234,1,'x',rep,feat);return[d,new HidLink(d)]};
test('contract HidLink: polecenia idą po kolei, także po błędzie',async()=>{const[d,h]=link(),log=[];
  d.handle=(id,b)=>{log.push('>'+b[0]);setTimeout(()=>{log.push('<'+b[0]);d.emit(3,[b[0]])},b[0]===1?60:0)};
  const m=n=>(id,b)=>id===3&&b[0]===n,a=[h.query(3,[1],m(1)),h.run(()=>{log.push('x');throw new Error('zły')}).catch(e=>e.message),h.query(3,[2],m(2))];
  const r=await Promise.all(a);eq([r[0][0],r[1],r[2][0]],[1,'zły',2]);eq(log,['>1','<1','x','>2','<2'])});
test('contract HidLink: featureQuery nie wpuszcza niczego między zapis a odczyt',async()=>{const[d,h]=link(),log=[];let last;
  d.featureIn=(id,b)=>{log.push('w'+b[0]);last=b[0]};d.featureOut=()=>{log.push('r'+last);return[last,0,0,0,0,0,0,0]};
  const r=await Promise.all([h.featureQuery(4,[1],{delay:30}),h.featureQuery(4,[2])]);eq(r.map(x=>x[0]),[1,2]);eq(log,['w1','r1','w2','r2'])});
test('contract HidLink: brak odpowiedzi kończy się błędem, a spóźniony raport nie przeszkadza',async()=>{const[d,h]=link();let n=0;const add=d.addEventListener,rem=d.removeEventListener;
  d.addEventListener=function(...a){n++;add.apply(this,a)};d.removeEventListener=function(...a){n--;rem.apply(this,a)};
  await rejects(()=>h.query(3,[1],()=>true,{ms:40}),/nie odpowiada/);eq(n,0,'nasłuchy');d.emit(3,[1]);await wait(10);d.handle=()=>d.emit(3,[7]);eq((await h.query(3,[2],(id,b)=>b[0]===7,{ms:500}))[0],7);eq(n,0,'nasłuchy')});
test('contract HidLink: pomija obce raporty, a błąd w sprawdzaniu zwraca od razu',async()=>{const[d,h]=link();d.handle=()=>{d.emit(3,[9]);d.emit(3,[5])};
  eq((await h.query(3,[1],(id,b)=>b[0]===5))[0],5);await rejects(()=>h.query(3,[1],()=>{throw new Error('zła suma')},{ms:3000}),/zła suma/)});
test('contract HidLink: za długie polecenie nie wychodzi, krótsze jest dopełniane zerami',async()=>{const[d,h]=link(),long=Array(9).fill(1);
  for(const f of[()=>h.send(3,long),()=>h.setFeature(4,long),()=>h.featureQuery(4,long),()=>h.query(3,long,()=>true)])await rejects(f,/dłuższe/);
  await rejects(()=>h.setFeature(4,long,64),/dłuższe/,'len nie może przebić opisu urządzenia');quiet(d,'HidLink');await h.send(3,[1,2]);await h.setFeature(4,[3]);eq(d.sent.map(([i,b])=>[i,[...b]]),[[3,[1,2,0,0,0,0,0,0]],[4,[3,0,0,0,0,0,0,0]]])});
test('contract HidLink: numer raportu znika z odpowiedzi, a przy raporcie 0 zostają wszystkie dane',async()=>{
  const[d,h]=link();d.featureOut=()=>[4,1,2,3,4,5,6,7];eq((await d.receiveFeatureReport(4)).byteLength,9,'surowa odpowiedź');eq([...await h.getFeature(4)],[4,1,2,3,4,5,6,7]);
  const[z,g]=link([],[[0,4]]);z.featureOut=()=>[0,2,0,5];eq((await z.receiveFeatureReport(0)).byteLength,4,'surowa odpowiedź 0');eq([...await g.getFeature(0)],[0,2,0,5])});
test('contract symulator: odmawia tego, czego odmówi Chromium',async()=>{
  const d=new SimDevice(1,1,'x',[[1,8]],[[4,8]],{usagePage:1,usage:2,more:[{usagePage:0xff00,usage:1,out:[[5,8]]}]});
  ok(!hasOut(d,1),'wyjście myszki widoczne');ok(hasFeature(d,4),'feature myszki ukryte');ok(hasOut(d,5),'kolekcja producenta ukryta');
  await rejects(()=>d.sendReport(1,new Uint8Array(8)),/Failed/);await rejects(()=>d.sendReport(0,new Uint8Array(8)),/Failed/);await rejects(()=>d.sendReport(5,new Uint8Array(9)),/Failed/);
  await d.sendReport(5,new Uint8Array(8));await d.sendFeatureReport(4,new Uint8Array(8));ok(!hasFeature(new SimDevice(1,1,'x',[],[[4,8]],{usagePage:7,usage:6}),4),'strona 7')});

/* Bez wpisu w regule Linux nie wpuści przeglądarki do myszki. Reguła wymienia modele, żeby nie otwierać np. klawiatur tych marek. */
test('contract: reguła udev zna każdy model',async()=>{
  const l=(await(await fetch('../udev/70-logitech-hyperx-panel.rules')).text()).split('\n').filter(x=>x&&x[0]!=='#').map(x=>[/idVendor\}=="(\w+)"/.exec(x)[1],/idProduct\}=="([\w|]+)"/.exec(x)?.[1].split('|')]);
  const miss=MICE.flatMap(D=>Object.keys(D.models)).filter(k=>{const[v,p]=k.split(':');return!l.some(([a,b])=>a===v&&(!b||b.includes(p)))});eq(miss,[],'brakuje w udev')});
