'use strict';
/* Panel ogólny na zmyślonym sterowniku. Marka „Testowa” i jej numery USB nie istnieją. */
{
const V=0x1234, wire=o=>[...new TextEncoder().encode(JSON.stringify(o).padEnd(400))], pack=o=>Uint8Array.from(wire(o)); // raporty mają stałą długość 400 B
/* Udawana myszka: raport feature 7 oddaje cały stan, raport 8 przyjmuje zmianę jednego pola. */
class FakeDriver extends MouseDriver{
  constructor(d,model){super(d,model);this.caps=structuredClone(model.caps)}
  async read(){
    if(this.model.lock){this.locked=this.model.lock;this.model={...this.model,write:false}}
    const s=JSON.parse(new TextDecoder().decode((await this.d.receiveFeatureReport(7)).buffer.slice(1)));
    if(this.caps.profiles)this.caps.profiles.active=s.profile;delete s.profile;this.last=s;return structuredClone(s)}
  async write(n){for(const k of Object.keys(n))if(n[k]!==null&&!same(n[k],this.last[k]))await this.d.sendFeatureReport(8,pack([k,n[k]]))}
  async useProfile(i){await this.d.sendFeatureReport(8,pack(['profile',i]))}
  async battery(){return this.d.bat||null}
  close(){this.closed=this.d.closedDrv=true}
}
const caps={stages:{max:5,min:1,ranges:[[100,16000,50]]},rates:[125,500,1000],lod:[[1,'Niska'],[2,'Wysoka']],
  buttons:{names:['Lewy','Prawy','Środkowy'],actions:['left','right','middle','back','off'],keys:true},
  extra:[{key:'debounce',label:'Opóźnienie kliknięć',note:'W milisekundach',type:'range',min:-4,max:16,step:2},{key:'snapping',label:'Prostowanie ruchu',type:'check'},{key:'light',label:'Światło',type:'select',options:[[0,'Zgaszone'],[1,'Stałe']]}]};
const start=()=>({stages:[800,1600,3200],active:1,rate:1000,lod:1,buttons:['left','right','raw:0102'],extra:{debounce:4,snapping:false,light:1}});
const blindCaps={stages:{max:4,ranges:[[100,8000,100]]},rates:[125,1000],buttons:{names:['Lewy','Prawy'],actions:['left','right','off']},blind:['stages','rate','buttons','snapping'],extra:[{key:'snapping',label:'Prostowanie ruchu',type:'check'}]};
const blindStart=()=>({stages:null,active:null,rate:null,buttons:null,extra:{snapping:null}});
const FAKE={id:'testowa',brand:'Testowa',vendorIds:[V,0x0951],usable:(d,m)=>!m.why&&!!findReport(d,'featureReports',7),create:(d,m)=>new FakeDriver(d,m),models:{
  '1234:0001':{name:'Mysz A',write:true,verified:true,caps},'1234:0002':{name:'Mysz B',write:true,caps},'1234:0003':{name:'Mysz C',write:false,caps},
  '1234:0004':{name:'Mysz ślepa',write:true,verified:true,caps:blindCaps},'1234:0005':{name:'Mysz P',write:true,verified:true,caps:{rates:[125,1000],profiles:{count:3,active:0}}},
  '1234:0007':{name:'Mysz L',write:true,verified:true,caps,lock:'Zły rozmiar.'},'1234:0008':{name:'Mysz W',write:false,why:'Brak opisu protokołu.',caps},
  '1234:0006':{name:'Mysz stała',write:true,verified:true,caps:{stages:{max:2,fixed:true,ranges:[[400,400,1],[800,800,1],[1600,1600,1]]}}}}};
function mouse(pid,mem,o={}){
  const d=new SimDevice(V,pid,'USB Mouse',[],[[7,400],[8,400]]);d.mem=mem;d.forget=o.forget;
  d.featureOut=()=>wire(d.mem);d.featureIn=(id,b)=>{eq(id,8);if(d.fail)throw new Error('Zapis nieudany.');const[k,v]=JSON.parse(new TextDecoder().decode(b));(d.got??=[]).push(k);d.last=v;if(!d.forget)d.mem[k]=v};
  return Object.assign(d,o)}
/* Jak app() z tests.js, ale z naszym sterownikiem i zapisem pytań oraz pobranych plików */
async function gapp(devs,run,{width=1000,agree=true}={}){
  const html=(await fetch('../index.html').then(r=>r.text())).replace('<head>','<head><base href="'+new URL('../',location.href)+'">')
    .replace('<script src="js/common.js">','<script>Object.defineProperty(navigator,"hid",{value:parent.HID,configurable:true});confirm=t=>{parent.ASKED.push(t);return parent.AGREE};HTMLAnchorElement.prototype.click=function(){parent.DOWN.push([this.download,this.href])}</'+'script><script src="js/common.js">')
    .replace('<script src="js/mouse-generic.js">','<script>addMouseDriver(parent.FAKE)</'+'script><script src="js/mouse-generic.js">');
  Object.assign(window,{HID:new SimHid(),DOWN:[],ASKED:[],AGREE:agree,FAKE});HID.granted=devs;
  const f=document.createElement('iframe');f.style.cssText='width:'+width+'px;height:700px;opacity:.01;position:absolute;pointer-events:none';f.srcdoc=html;document.body.append(f);await new Promise(r=>f.onload=r);
  const g=id=>f.contentDocument.getElementById(id),msg=()=>g('mmsg').textContent,fire=(id,v,ev='change')=>{const e=typeof id==='string'?g(id):id;if(v!==undefined)e[e.type==='checkbox'?'checked':'value']=v;e.dispatchEvent(new f.contentWindow.Event(ev))};
  const choose=(id,text)=>{const o=[...g(id).options].find(o=>o.textContent===text);ok(o,'brak opcji '+text+' w '+id);fire(id,o.value)};
  const idle=()=>until(()=>!g('mcon').disabled&&!g('mbody').hidden,'myszka: '+msg()),plug=(t,d)=>{const e=new Event(t);e.device=d;HID.dispatchEvent(e)};
  const save=async re=>{g('gsave').click();await until(()=>re.test(msg()),'komunikat '+re+', jest: '+msg())};
  try{return await run({g,fire,choose,idle,plug,save,msg,picked:id=>g(id).selectedOptions[0].textContent,shown:id=>!!g(id)&&g(id).offsetParent!==null,win:f.contentWindow})}finally{f.remove()}}
const BLINDTEXT=/Myszka nie podaje obecnej wartości/;

test('panel: pokazuje stan z caps, a sam odczyt niczego nie wysyła',()=>{const d=mouse(1,start(),{bat:{pct:64,chg:true}});return gapp([d],async({g,idle,picked,shown})=>{
  await idle();eq(g('mh').textContent,'Mysz A');ok(/Testowa/.test(g('mstats').textContent)&&/64% \(ładuje się\)/.test(g('mstats').textContent),'nagłówek');
  eq([0,1,2].map(i=>+g('gdpi'+i).value),[800,1600,3200]);ok(g('gdef1').checked,'poziom startowy');eq(picked('grate'),'1000 Hz');eq(picked('glod'),'Niska');eq(picked('gb2'),'Inne (zostaw bez zmian)');
  eq(g('gx-debounce').value,'4');eq(g('gx-snapping').checked,false);eq(picked('gx-light'),'Stałe');ok(!shown('mmem')&&!shown('mlive')&&!shown('gprof'),'zbędne pola');ok(g('gsave').disabled,'zapis bez zmian');eq(d.sent.length,0)})});
test('panel: zapis wysyła tylko zmiany, a przed pierwszym pobiera kopię',()=>{const d=mouse(1,start());return gapp([d],async({g,idle,fire,choose,save})=>{
  await idle();fire('gdpi0','1234');fire('gx-debounce','0');fire('gx-snapping',true);choose('gx-light','Zgaszone');choose('gb1','Wstecz');ok(!g('gsave').disabled,'przycisk');await save(/Zapisano i sprawdzono/);
  eq(d.got.sort(),['buttons','extra','stages']);eq(d.mem.stages,[1250,1600,3200]);eq(d.mem.extra,{debounce:0,snapping:true,light:0});eq(d.mem.buttons,['left','back','raw:0102']);
  eq(DOWN.length,1);const o=await(await fetch(DOWN[0][1])).json();eq([o.usbId,o.state],['1234:0001',start()]);eq(ASKED.length,0,'pytania');
  await idle();fire('gdpi0','900');await save(/Zapisano/);eq(DOWN.length,1,'druga kopia');ok(g('gsave').disabled,'czysty stan')})});
test('panel: dodawanie i usuwanie poziomów DPI oraz cofanie',()=>{const d=mouse(1,start());return gapp([d],async({g,idle,fire,save})=>{
  await idle();g('gdel0').click();ok(g('gdef0').checked,'startowy idzie za poziomem');g('gadd').click();fire('gdpi2','5000');g('gundo').click();eq([+g('gdpi0').value,g('gdef1').checked,g('gsave').disabled],[800,true,true]);eq(d.sent.length,0);
  g('gadd').click();g('gadd').click();ok(g('gadd').disabled,'limit');for(let i=0;i<4;i++)g('gdel0').click();ok(g('gdel0').disabled,'ostatni poziom');await save(/Zapisano/);eq([d.mem.stages,d.mem.active],[[3200],0])})});
test('panel: stała liczba poziomów i pojedyncze wartości DPI',()=>gapp([mouse(6,{stages:[400,1600]})],async({g,idle,fire})=>{await idle();ok(!g('gadd')&&!g('gdel0')&&!g('gdef0'),'zbędne pola');fire('gdpi0','700');eq(g('gdpi0').value,'800')}));
test('panel: klawisz z klawiatury i anulowanie',()=>{const d=mouse(1,start());return gapp([d],async({g,idle,fire,picked,save,win})=>{
  await idle();const wait4=()=>[...g('gform').querySelectorAll('button')].find(b=>/Naciśnij/.test(b.textContent));fire('gb1','key');wait4().click();eq(picked('gb1'),'Prawy klik');
  fire('gb1','key');win.dispatchEvent(new win.KeyboardEvent('keydown',{code:'KeyC',ctrlKey:true}));eq(picked('gb1'),'Klawisz: Ctrl + C');await save(/Zapisano/);eq(d.mem.buttons[1],'key:01:06')})});
test('panel: układ bez lewego kliknięcia nie przechodzi',()=>{const d=mouse(1,start());return gapp([d],async({idle,choose,save})=>{await idle();choose('gb0','Wyłączony');await save(/lewym kliknięciem/);eq(d.sent.length,0);eq(DOWN.length,0)})});
test('panel: niesprawdzony model pyta przed zapisem, tylko raz',()=>{const d=mouse(2,start());return gapp([d],async({g,idle,choose,save})=>{
  await idle();ok(/nie sprawdzaliśmy/.test(g('gform').textContent),'uwaga');choose('grate','500 Hz');await save(/Nic nie zapisano/);eq([d.sent.length,DOWN.length,ASKED.length],[0,0,1]);ok(/prawdziwym sprzęcie/.test(ASKED[0]),ASKED[0]);
  window.AGREE=true;await save(/Zapisano/);eq(d.mem.rate,500);await idle();choose('grate','125 Hz');await save(/Zapisano/);eq(ASKED.length,2)},{agree:false})});
test('panel: model bez zapisu to sam podgląd z powodem',()=>gapp([mouse(3,start())],async({g,idle,shown})=>{await idle();ok(/Tylko podgląd/.test(g('gform').textContent),'powód');ok(!shown('gbar'),'zapis');ok([...g('gform').querySelectorAll('button,select,input')].every(x=>x.disabled),'pola aktywne');eq(g('gdpi0').value,'800')}));
test('panel: pola bez odczytu są wysyłane dopiero po ustawieniu',()=>{const d=mouse(4,blindStart(),{forget:true});return gapp([d],async({g,idle,choose,picked,save})=>{
  await idle();const unseen=id=>picked(id)==='Nie zmieniaj'&&BLINDTEXT.test(g(id).labels[0].textContent);ok(unseen('grate')&&unseen('gx-snapping')&&BLINDTEXT.test(g('gadd').parentNode.textContent),'opis');choose('grate','125 Hz');await save(/Wysłano.*odświeżanie/);eq([d.got,d.last],[['rate'],125]);eq(DOWN.length,0,'pusta kopia');
  await idle();ok(unseen('grate'),'po zapisie');g('gadd').click();eq(+g('gdpi0').value,800);g('gnodpi').click();ok(g('gsave').disabled,'rezygnacja');
  g('gbset').click();choose('gb0','Lewy klik');await save(/każdego przycisku/);eq(d.got.length,1);choose('gb1','Prawy klik');await save(/Wysłano.*przyciski/);eq(d.last,['left','right']);eq(d.got,['rate','buttons'])})});
test('panel: błąd zapisu i inne wartości po zapisie są zgłaszane',()=>{const d=mouse(1,start(),{fail:true});return gapp([d],async({g,idle,choose,picked,save})=>{
  await idle();choose('grate','500 Hz');await save(/Zapis nieudany/);eq(picked('grate'),'500 Hz','zmiana zostaje');ok(!g('gsave').disabled,'ponowienie');d.fail=false;d.forget=true;await save(/inne wartości.*odświeżanie/);eq(picked('grate'),'1000 Hz')})});
test('panel: słaba bateria blokuje zapis',()=>{const d=mouse(1,start(),{bat:{pct:5,chg:false}});return gapp([d],async({idle,choose,save})=>{await idle();choose('grate','500 Hz');await save(/Bateria/);eq(d.sent.length,0)})});
test('panel: zmiana profilu',()=>{const d=mouse(5,{rate:1000,profile:0});return gapp([d],async({g,idle,choose,picked,msg})=>{await idle();ok(g('gprofuse').disabled,'aktywny');choose('gprof','Profil 3');eq(d.sent.length,0);g('gprofuse').click();await until(()=>/Włączono profil 3/.test(msg()),'profil');eq(d.mem.profile,2);eq(picked('gprof'),'Profil 3 (aktywny)')})});
test('panel: nieznany model pokazuje numer i link do zgłoszenia',()=>gapp([],async({g,shown,msg})=>{
  const a=new SimDevice(V,0x9999,'Mysz & Ką?t',[[5,8]],[[0x1f,8]]),b=new SimDevice(V,0x9999,'Mysz & Ką?t',[[6,8]]);a.serialNumber='TAJNE';a.collections[0].usagePage=0xff01;HID.devices=[a,b];g('mcon').click();await until(()=>!g('mbody').hidden,'widok '+msg());
  eq(g('mh').textContent,'Mysz & Ką?t');ok(/nieobsługiwana/.test(g('gform').textContent)&&/Testowa/.test(g('mstats').textContent)&&/1234:9999/.test(g('mstats').textContent),'opis');ok(!shown('gbar')&&!shown('mcon')&&shown('madd'),'przyciski');
  const u=new URL(g('gissue').href);eq(u.origin+u.pathname,'https://github.com/czilera1/logitech-hyperx-panel/issues/new');eq([...u.searchParams.keys()],['title','body']);ok(u.searchParams.get('title').includes('Mysz & Ką?t (1234:9999)'),'tytuł');
  const t=u.searchParams.get('body');ok(/0xff01.*0x05.*0x1f/.test(t)&&/0x06/.test(t)&&!/TAJNE/.test(t),t);eq([a.sent.length,b.sent.length,a.opened],[0,0,false])}));
test('panel: powód blokady ze sterownika i z opisu modelu',async()=>{
  await gapp([mouse(7,start())],async({g,idle,shown})=>{await idle();ok(/Zły rozmiar/.test(g('gform').textContent)&&!shown('gbar')&&g('grate').disabled,'blokada po odczycie')});
  await gapp([],async({g})=>{HID.devices=[mouse(8,start())];g('mcon').click();await until(()=>!g('mbody').hidden,'widok');ok(/Brak opisu protokołu/.test(g('gform').textContent)&&/Mysz W/.test(g('gform').textContent),'powód')})});
test('panel: znany model bez interfejsu ustawień',()=>gapp([],async({g})=>{HID.devices=[new SimDevice(V,1,'USB Mouse',[[1,8]])];g('mcon').click();await until(()=>!g('mbody').hidden,'widok');ok(/Znam ten model \(Mysz A\)/.test(g('gform').textContent),'powód')}));
test('panel: jedno okno wyboru z Logitech i innymi markami, bez słuchawek',()=>gapp([],async({g,win,msg})=>{
  const f=win.mouseFilters();ok(f.filters.some(x=>x.vendorId===0x046d&&x.usagePage===0xff00)&&f.filters.some(x=>x.vendorId===V),'filtry');ok(!f.filters.some(x=>x.vendorId===0x046d&&!x.usagePage&&!x.productId),'całe Logitech');
  ok(f.exclusionFilters.some(x=>x.vendorId===0x0951&&x.productId===0x1718),'słuchawki');const h=simHeadset(0x0951,0x1718,'Cloud',[[6,61]],()=>[]);HID.devices=[h];g('mcon').click();await until(()=>/To są słuchawki/.test(msg()),'odmowa');ok(!h.opened&&g('mbody').hidden,'przejęte')}));
test('panel: słuchawki i myszka łączą się same, każde w swojej karcie',()=>{const h=simHeadset(0x0951,0x16c4,'x',[[0x21,19]],()=>[[0x21,[0xff,5,3784>>8,3784&255]]]);return gapp([h,mouse(1,start())],async({g,idle})=>{await idle();eq(g('mh').textContent,'Mysz A');await until(()=>/50%/.test(g('hstats').textContent),'słuchawki');eq(g('mlist').hidden,true)})});
test('panel: kilka myszek, także z Logitech, i odłączenie jednej',()=>{
  const l=simUsb(0xc08b,{255:new SimMouse('MX Test',{...F.dpi2201([200,0xe032,4000],1000)})}),a=mouse(1,start()),b=mouse(2,start()),twin=new SimDevice(V,1,'USB Mouse',[[1,8]],[[7,400]]);
  return gapp([l,a,twin,b],async({g,fire,idle,plug,shown,choose})=>{
    await idle();await until(()=>g('mdev').options.length===3,'lista');eq(g('mh').textContent,'MX Test');eq([...g('mdev').options].map(o=>o.textContent),['MX Test (kabel)','Mysz A (Testowa)','Mysz B (Testowa)']);
    fire('mdev','1');await until(()=>g('mh').textContent==='Mysz A','przejście');await idle();ok(shown('mgen')&&!shown('mlive'),'widok');choose('grate','500 Hz');window.AGREE=false;fire('mdev','0');eq([g('mdev').value,ASKED.length],['1',1]);window.AGREE=true;fire('mdev','0');await until(()=>g('mh').textContent==='MX Test','powrót');await idle();ok(!shown('mgen')&&shown('mlive'),'widok Logitech');
    fire('mdev','1');await until(()=>g('mh').textContent==='Mysz A','drugie przejście');await idle();plug('disconnect',a);ok(a.closedDrv,'close()');await until(()=>/Widzisz teraz: MX Test/.test(g('mmsg').textContent),'następna');eq(g('mdev').options.length,2)})});
test('panel: odłączenie i ponowne podłączenie',()=>{const d=mouse(1,start());return gapp([d],async({g,idle,plug})=>{await idle();plug('disconnect',d);ok(g('mbody').hidden&&/odłączona/.test(g('mmsg').textContent),'odłączenie');plug('connect',d);await idle();eq(g('mh').textContent,'Mysz A')})});
test('panel: wszystkie pola mają nazwy, a na 375 px nic nie wystaje',()=>gapp([mouse(2,{...start(),profile:0})],async({g,idle,win})=>{await idle();
  const bad=[...g('mbody').querySelectorAll('button,select,input')].filter(x=>x.offsetParent&&!(x.labels?.length||x.getAttribute('aria-label')||x.textContent.trim()));eq(bad.map(x=>x.id||x.outerHTML),[]);
  const de=win.document.documentElement;ok(de.scrollWidth<=de.clientWidth,'szerokość '+de.scrollWidth+' > '+de.clientWidth);ok(win.document.title.includes('Panel Logitech i HyperX'),'tytuł');for(const s of g('gform').querySelectorAll('.row')){const[a,b]=[s.firstElementChild,s.lastElementChild].map(x=>x.getBoundingClientRect());ok(s.matches('.stage')||a===b||a.right<=b.left+1,'nachodzi: '+s.textContent)}eq(win.document.querySelector('h1').textContent,'Panel myszek i słuchawek')},{width:375}));
}
