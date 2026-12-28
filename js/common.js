'use strict';
const $=id=>document.getElementById(id);
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const hex4=n=>n.toString(16).padStart(4,'0');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bytesOf=e=>new Uint8Array(e.data.buffer,e.data.byteOffset,e.data.byteLength);
function el(t,p={},...k){const e=document.createElement(t);Object.assign(e,p);e.append(...k);return e}
function say(id,text='',kind=''){$(id).textContent=text;$(id).className='msg '+kind}
function stats(id,list){$(id).replaceChildren(...list.map(([a,b])=>el('div',{},el('dt',{textContent:a}),el('dd',{textContent:b}))))}
function pick(sel,opts,val,unit=''){
  const o=[...new Set([...opts,val])].sort((a,b)=>a-b);
  sel.replaceChildren(...o.map(v=>el('option',{value:v,textContent:typeof unit==='function'?unit(v):v+unit})));sel.value=val}
const openErr=e=>/open the device/i.test(e.message)?'Brak dostępu do urządzenia. Na Linuksie uruchom install.sh (dodaje regułę udev), podłącz odbiornik ponownie i spróbuj jeszcze raz.':e.message;

/* Raporty HID opisane przez samo urządzenie */
const findReport=(d,kind,id)=>{for(const c of d.collections||[])for(const r of c[kind]||[])if(r.reportId===id)return r};
const hasOut=(d,id)=>!!findReport(d,'outputReports',id);
function reportLen(d,kind,id,fallback){
  const r=findReport(d,kind,id),bits=(r?.items||[]).reduce((n,i)=>n+(i.reportSize||0)*(i.reportCount||0),0);
  return bits>=8?Math.ceil(bits/8):fallback}
