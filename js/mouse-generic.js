'use strict';
/* Panel myszek innych marek niż Logitech. Pokazuje to, co sterownik wpisał w caps (docs/STEROWNIKI.md). */
const BLIND='Myszka nie podaje obecnej wartości', ISSUES='https://github.com/czilera1/logitech-hyperx-panel/issues/new';
/* G: {e,state,draft,battery}; e to wpis z listy found: {gen,d,D,model,brand,name,id,drv,backed,agreed} albo {gen,unsup,…} */
let G=null;
const gdirty=()=>!!G?.draft&&!same(G.draft,G.state);
const isLogi=d=>d.vendorId===LOGITECH&&hasOut(d,LONG);
const isGeneric=d=>!isLogi(d)&&!familyOf(d)&&!!findDriver(d);

/* Jedno okno wyboru dla wszystkich marek. HP i Kingston to też słuchawki, więc znane słuchawki pomijamy. */
function mouseFilters(){
  const f=[0xff00,0xff43].map(usagePage=>({vendorId:LOGITECH,usagePage}));
  for(const v of new Set(MICE.flatMap(D=>D.vendorIds)))if(v!==LOGITECH)f.push({vendorId:v});
  for(const id of MICE.flatMap(D=>Object.keys(D.models))){const[v,p]=id.split(':').map(x=>parseInt(x,16));if(v===LOGITECH)f.push({vendorId:v,productId:p})}
  const ex=Object.entries(PIDS).flatMap(([v,l])=>Object.keys(l).map(p=>({vendorId:+v,productId:+p}))).filter(x=>f.some(y=>y.vendorId===x.vendorId));
  return ex.length?{filters:f,exclusionFilters:ex}:{filters:f}}

const gentry=d=>{const{D,model}=findDriver(d);return{gen:true,d,D,model,brand:D.brand,name:model.name,id:usbId(d),backed:new Set()}};
/* Dopisuje myszki do listy bez otwierania ich. Inny interfejs tej samej myszki ma ten sam numer, ale inne raporty. */
const shape=d=>JSON.stringify(d.collections?.map(c=>[c.usagePage,c.usage,...['inputReports','outputReports','featureReports'].map(k=>(c[k]||[]).map(r=>r.reportId))]));
function gadd(l){
  const out=[];
  for(const d of l.filter(isGeneric)){
    let e=found.find(x=>x.d===d);
    if(!e){if(found.some(x=>x.gen&&x.id===usbId(d)&&(x.unsup||shape(x.d)!==shape(d))))continue;found.push(e=gentry(d))}
    out.push(e)}
  mpicker();return out}

/* Urządzenie wybrane przez użytkownika: l to wszystkie jego interfejsy. */
async function gconnect(l){
  if(l.some(familyOf))throw new Error('To są słuchawki. Użyj przycisku „Połącz słuchawki”.');
  const d=l.find(x=>isGeneric(x)&&found.some(e=>e.d===x))||l.find(isGeneric);
  if(d){let e=found.find(x=>x.d===d);if(!e)found.push(e=gentry(d));await gshow(e);return''}
  let e=found.find(x=>l.includes(x.d));
  if(!e){const x=l[0],known=MICE.map(D=>D.models[usbId(x)]).find(Boolean);
    found.push(e={gen:true,unsup:true,d:x,all:l.filter(y=>usbId(y)===usbId(x)),known,brand:brandOf(x)||'Nieznana',name:x.productName||known?.name||'Nieznana myszka',id:usbId(x)})}
  await gshow(e);return''}

async function gshow(e){
  try{
    if(e.unsup)gset({e});
    else{
      if(!e.d.opened)await e.d.open();$('perm').hidden=true;
      if(!e.drv){const drv=e.D.create(e.d,e.model);try{await drv.open()}catch(x){drv.close();throw x}e.drv=drv}
      await gload(e)}
  }finally{mpicker()}}
async function gread(e){
  const drv=e.drv,was=drv.state,s=await drv.read();if(drv.state===was)drv.state=structuredClone(s);
  const c=structuredClone(s);if(drv.caps.extra)c.extra??={};return c}
async function gload(e){
  const state=await gread(e);e.name=e.drv.name||e.name;const battery=await e.drv.battery().catch(()=>null);
  if(!found.includes(e))throw new Error('Myszka została odłączona.');
  gset({e,state,draft:structuredClone(state),battery})}
function gset(g){
  G=g;M=null;$('mbody').hidden=$('madd').hidden=false;$('mcon').hidden=!!g.e.unsup;$('mcon').textContent='Odczytaj ponownie';
  for(const id of['mhost','mlive','mmem'])$(id).hidden=true;$('mgen').hidden=false;grender()}
function ghead(){
  const{e,battery}=G,p=e.drv?.caps.profiles;$('mh').textContent=e.name;
  stats('mstats',[['Marka',e.brand],['Bateria',batText(battery)],['Aktywny profil',p?.active!=null?p.active+1:null],['Numer USB',e.id]].filter(x=>x[1]))}

/* ---- widok ---- */
const blind=(k,x)=>{const b=G.e.drv.caps.blind||[];return b.includes(k)||!!x&&(b.includes(x)||b.includes(k+'.'+x))};
function grow(id,label,ctl,...notes){return el('div',{className:'row'},el('label',{htmlFor:id,textContent:label},...notes.filter(Boolean).map(t=>el('small',{textContent:t}))),ctl)}
/* Lista wyboru dowolnych wartości: opts to [[wartość,nazwa],…]. Wartości spoza listy zostają do wyboru. */
function gselect(id,opts,val,orig,set,name=v=>'Inna ('+v+')',none='Nie zmieniaj'){
  const o=[...opts],s=el('select',{id});for(const v of[orig,val])if(v!=null&&!o.some(x=>same(x[0],v)))o.push([v,name(v)]);
  if(orig==null)o.unshift([orig,none]);
  s.append(...o.map(([,n],i)=>el('option',{value:i,textContent:n})));s.value=o.findIndex(x=>same(x[0]??null,val??null));
  s.onchange=()=>set(o[s.value][0]);return s}

function grender(){
  const a=document.activeElement,focus=$('gform').contains(a)?a.id:'';ghead();
  const{e}=G,ro=e.unsup||!e.drv.model.write||!!e.drv.locked,note=t=>el('p',{className:'off',textContent:t});
  $('gbar').hidden=ro;
  if(e.unsup){$('gform').replaceChildren(...gunsup(e));return}
  const caps=e.drv.caps,p=G.draft,out=[];
  if(ro)out.push(note('Tylko podgląd. '+(e.drv.locked||e.drv.model.why||e.model.why||'Nie ma jeszcze pewnego opisu zapisu dla tego modelu, więc program niczego w nim nie zmienia.')));
  else if(!e.model.verified)out.push(note('Tego modelu nie sprawdzaliśmy na prawdziwym sprzęcie. Jeśli coś pokazuje się źle, nie zapisuj i zgłoś to na GitHubie.'));
  if(caps.profiles?.count>1)out.push(...gprofiles(caps.profiles));
  if(caps.stages)out.push(...gstages(caps.stages,p,ro));
  if(caps.lod?.length)out.push(grow('glod','Wysokość odrywania',gselect('glod',caps.lod,p.lod,G.state.lod,v=>{p.lod=v;gstate()}),'Jak wysoko nad podkładką myszka przestaje śledzić ruch',(blind('lod')||G.state.lod==null)&&BLIND));
  if(caps.rates?.length)out.push(el('h3',{textContent:'Częstotliwość odświeżania'}),grow('grate','Odświeżanie',gselect('grate',caps.rates.map(h=>[h,h+' Hz']),p.rate,G.state.rate,v=>{p.rate=v;gstate()},v=>v+' Hz'),(blind('rate')||G.state.rate==null)&&BLIND));
  if(caps.buttons)out.push(...gbuttons(caps.buttons,p,ro));
  if(caps.extra?.length)out.push(el('h3',{textContent:'Pozostałe ustawienia'}),...caps.extra.map(gextra));
  $('gform').replaceChildren(...out);
  if(ro)for(const x of $('gform').querySelectorAll('button,select,input'))x.disabled=true;
  if(focus){const x=$(focus);(x&&!x.disabled?x:$('gadd'))?.focus()}
  gstate()}
function gstate(){if(!G?.draft)return;const d=gdirty();$('gsave').disabled=$('gundo').disabled=!d;$('gdirty').textContent=d?'Masz niezapisane zmiany':''}

function gprofiles(c){
  const s=gselect('gprof',Array.from({length:c.count},(_,i)=>[i,'Profil '+(i+1)+(i===c.active?' (aktywny)':'')]),c.active,c.active,v=>{b.disabled=v==null||v===c.active},v=>'Profil '+(v+1));
  const b=el('button',{id:'gprofuse',textContent:'Włącz ten profil',disabled:true,onclick(){
    const i=+s.value-(c.active==null?1:0),{e}=G;if(gdirty()&&!confirm('Odrzucić niezapisane zmiany?')||!gagree(e))return;
    mdo('Włączam profil…',async()=>{gbackup();await e.drv.useProfile(i);await gload(e);return'Włączono profil '+(i+1)+'.'})}});
  return[el('h3',{textContent:'Profil'}),grow('gprof','Profil myszki',el('span',{className:'ctl'},s,b))]}

function gstages(c,p,ro){
  const R=c.ranges,lo=R[0][0],hi=R.at(-1)[1],h=el('h3',{textContent:'DPI'}),was=G.state.stages;
  if(!p.stages){const t=el('span',{textContent:'Poziomy DPI'},el('small',{textContent:BLIND}));
    return[h,el('div',{className:'row'},t,...(ro?[]:[el('button',{id:'gadd',textContent:'Ustaw poziomy DPI',onclick(){
      const max=c.max||1;p.stages=(c.fixed?Array.from({length:max},(_,i)=>800*(i+1)):[800,1600,3200].slice(0,max)).map(v=>snap(v,R));if(p.active===null)p.active=0;grender()}})]))]}
  const rows=p.stages.map((v,i)=>dpiRow({i,v,R,name:'gdef',ids:'g',start:p.active===undefined?null:i===p.active,
    set:v=>{p.stages[i]=v;gstate()},setStart(){p.active=i;gstate()},
    remove:c.fixed||ro?null:p.stages.length<=(c.min||1)?false:()=>{p.stages.splice(i,1);if(p.active>i||p.active>=p.stages.length)p.active=Math.max(0,p.active-1);grender()}}));
  const foot=el('div',{className:'row'},el('span',{className:'mut',textContent:'Od '+lo+' do '+hi+' DPI.'+(p.active===undefined?'':' „Startowy” to poziom, od którego myszka zaczyna.')+(blind('stages')?' '+BLIND+'.':'')}));
  const ctl=el('span',{className:'ctl'});
  if(!ro&&!was)ctl.append(el('button',{id:'gnodpi',textContent:'Nie zmieniaj DPI',onclick(){p.stages=was;p.active=G.state.active;grender()}}));
  if(!ro&&!c.fixed)ctl.append(el('button',{id:'gadd',textContent:'Dodaj poziom',disabled:p.stages.length>=c.max,onclick(){p.stages.push(p.stages.at(-1));grender()}}));
  if(ctl.children.length)foot.append(ctl);return[h,...rows,foot]}

function gbuttons(c,p,ro){
  const h=el('h3',{textContent:'Przyciski'}),was=G.state.buttons;
  if(!p.buttons)return[h,el('div',{className:'row'},el('span',{textContent:'Działania przycisków'},el('small',{textContent:BLIND})),
    ...(ro?[]:[el('button',{id:'gbset',textContent:'Ustaw przyciski',onclick(){p.buttons=c.defaults?[...c.defaults]:c.names.map(()=>null);grender();$('gb0')?.focus()}})]))];
  const box=el('div',{className:'btns'},...p.buttons.map((v,i)=>{
    const id='gb'+i,s=gselect(id,(c.actions||[]).map(a=>[a,actionName(a)]),v,was?.[i],x=>{p.buttons[i]=x;gstate()},actionName,was?undefined:'Wybierz działanie…'),pickOne=s.onchange;
    if(c.keys){s.append(el('option',{value:'key',textContent:'Klawisz z klawiatury…'}));
      s.onchange=()=>s.value!=='key'?pickOne():captureKey(s,(m,k)=>{
        if([1,2,4,8].filter(b=>m&b).length>(c.mods??8)){say('mmsg',c.mods?'Ta myszka mieści w skrócie najwyżej '+c.mods+' klawisze Ctrl, Shift, Alt lub Meta.':'Ta myszka nie przyjmuje skrótów z Ctrl, Shift, Alt ani Meta. Wybierz sam klawisz.','bad');return}
        p.buttons[i]='key:'+hex([m])+':'+hex([k])},()=>{grender();$(id).focus()})}
    return grow(id,c.names?.[i]||'Przycisk '+(i+1),s,was&&was[i]==null&&BLIND)}));
  return[h,box,...(blind('buttons')&&!was&&!ro?[el('div',{className:'row'},el('span',{className:'mut',textContent:c.defaults?BLIND+'. Widzisz układ fabryczny, a zapis zastąpi nim wszystkie przyciski.':BLIND+', więc wybierz działanie każdego przycisku.'}),el('button',{id:'gnob',textContent:'Nie zmieniaj przycisków',onclick(){p.buttons=was;grender();$('gbset').focus()}}))]:[])]}

function gextra(x){
  const D=G.draft.extra,v=D[x.key],was=G.state.extra[x.key],id='gx-'+x.key,set=v=>{D[x.key]=v;gstate()},b=(blind('extra',x.key)||was==null)&&BLIND;
  if(x.type==='select')return grow(id,x.label,gselect(id,x.options,v,was,set),x.note,b);
  if(x.type==='check'){
    if(was==null)return grow(id,x.label,gselect(id,x.options||[[true,'Tak'],[false,'Nie']],v,was,set),x.note,b);
    return grow(id,x.label,el('input',{type:'checkbox',id,checked:!!v,onchange(){set(typeof was==='number'?+this.checked:this.checked)}}),x.note,b)}
  const step=x.step||1,n=el('input',{type:'number',id,min:x.min,max:x.max,step,value:v??''});
  n.onchange=()=>{let r=was;if(n.value!==''){r=Math.min(x.max,Math.max(x.min,+(x.min+Math.round((+n.value-x.min)/step)*step).toFixed(4)))}n.value=r??'';set(r)};
  return grow(id,x.label,n,x.note,'Od '+x.min+' do '+x.max,b)}

/* ---- nieobsługiwane urządzenie ---- */
function greport(e){
  const ids=l=>(l||[]).map(r=>'0x'+hex([r.reportId])).join(' ')||'brak';
  return['Nazwa: '+e.name,'Numer USB: '+e.id,'','Interfejsy:',...e.all.flatMap((d,i)=>(d.collections||[]).map(c=>'- '+(i+1)+': usage page 0x'+hex4(c.usagePage||0)+', wejście '+ids(c.inputReports)+', wyjście '+ids(c.outputReports)+', feature '+ids(c.featureReports)))].join('\n').slice(0,3000)}
function gunsup(e){
  const text=greport(e),q=new URLSearchParams({title:'Nowa myszka: '+e.name+' ('+e.id+')',body:text});
  return[el('p',{className:'off',textContent:'Ta myszka jest jeszcze nieobsługiwana, więc program niczego w niej nie zmienia.'+(e.known?' Znam ten model ('+e.known.name+'), ale '+(e.known.why?'nie da się go tu ustawiać. '+e.known.why:'przeglądarka nie widzi tu interfejsu z ustawieniami. Spróbuj podłączyć myszkę kablem.'):'')}),
    el('p',{},el('a',{id:'gissue',className:'btn',href:ISSUES+'?'+q,target:'_blank',rel:'noopener noreferrer',textContent:'Zgłoś tę myszkę na GitHubie'})),
    el('p',{className:'mut',textContent:'Otworzy się GitHub z wypełnionym formularzem. Zgłoszenie pojawi się dopiero, gdy sam je wyślesz.'}),
    el('details',{},el('summary',{textContent:'Co będzie w zgłoszeniu'}),el('pre',{textContent:text}))]}

/* ---- zapis ---- */
/* Pierwsza zmiana w niesprawdzonym modelu wymaga zgody. */
function gagree(e){
  if(!e.model.verified&&!e.agreed&&!confirm('Modelu '+e.name+' nie sprawdziliśmy na prawdziwym sprzęcie. Zapis może się nie udać albo zmienić coś innego, niż wybierzesz. Zapisać mimo to?'))return false;
  return e.agreed=true}
function gbackup(){
  const{e,state}=G,p=e.drv.caps.profiles?.active??0,known=v=>Array.isArray(v)?v.some(known):v&&typeof v==='object'?Object.values(v).some(known):v!=null;
  if(e.backed.has(p)||!known(state))return;
  saveJson({format:'mouse-panel-backup',version:1,brand:e.brand,deviceName:e.name,usbId:e.id,profile:p,takenAt:new Date().toISOString(),state});e.backed.add(p)}
/* Pola, które różnią się między dwoma stanami: [nazwa, czy myszka ich nie podaje] */
function gdiff(a,b){
  const c=G.e.drv.caps,out=[];
  for(const[k,cap,n]of[['stages','stages','DPI'],['active','stages','poziom startowy'],['lod','lod','wysokość odrywania'],['rate','rates','odświeżanie'],['buttons','buttons','przyciski']])
    if(c[cap]&&!same(a[k]??null,b[k]??null))out.push([n,blind(k)||k==='active'&&blind('stages')||G.state[k]==null]);
  for(const x of c.extra||[])if(!same(a.extra?.[x.key]??null,b.extra?.[x.key]??null))out.push([x.label,blind('extra',x.key)||G.state.extra[x.key]==null]);
  return out}
async function gsave(){
  const g=G,{e,draft}=g,{caps}=e.drv;
  if(caps.buttons&&draft.buttons&&!same(draft.buttons,g.state.buttons)){
    if(!g.state.buttons&&draft.buttons.some(b=>b==null))throw new Error('Wybierz działanie każdego przycisku.');
    if(!draft.buttons.includes('left'))throw new Error('Żaden przycisk nie jest lewym kliknięciem. Przypisz je, bo nie dałoby się klikać.')}
  g.battery=await e.drv.battery().catch(()=>null);const b=g.battery;
  if(b&&b.pct!=null&&b.pct<10&&!b.chg)throw new Error('Bateria myszki ma tylko '+b.pct+'%. Podłącz kabel przed zapisem.');
  gbackup();const unseen=gdiff(g.state,draft).filter(x=>x[1]).map(x=>x[0]);
  try{await e.drv.write(structuredClone(draft))}
  catch(x){ // pokaż, co naprawdę jest w myszce, ale zostaw zmiany użytkownika
    try{const s=await gread(e);if(G===g){g.state=s;grender()}}catch{}
    throw x}
  let s;try{s=await gread(e)}catch(x){throw new Error('Wysłałem ustawienia, ale nie mogę ich odczytać z powrotem. '+x.message)}
  if(G!==g)throw new Error('Myszka została odłączona.');
  const bad=gdiff(draft,s).filter(x=>!x[1]).map(x=>x[0]);g.state=s;g.draft=structuredClone(s);grender();
  if(bad.length)throw new Error('Myszka przyjęła inne wartości, niż wybrano: '+bad.join(', ')+'. Widzisz teraz to, co podała.');
  return unseen.length?'Wysłano. Myszka nie podaje tych ustawień, więc sprawdź, czy działają: '+unseen.join(', ')+'.':'Zapisano i sprawdzono.'}
$('gsave').onclick=()=>{if(!gagree(G.e)){say('mmsg','Nic nie zapisano.');return}mdo('Zapisuję, nie odłączaj myszki…',gsave)};
$('gundo').onclick=()=>{G.draft=structuredClone(G.state);grender();say('mmsg','Cofnięto niezapisane zmiany.');$('mcon').focus()};
