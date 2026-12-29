'use strict';
/* Bez parametru strona dzieli testy na 6 części i puszcza je równocześnie w ramkach; ?part=1/6 uruchamia jedną, a ?only=tekst tylko testy z tym tekstem w nazwie. */
const show=(rows)=>{for(const[n,m]of rows)$('out').append(el('li',{textContent:(m?'BŁĄD ':'OK ')+n+(m?': '+m:''),className:m?'bad':''}))};
(async()=>{
  const only=new URLSearchParams(location.search).get('only')?.toLowerCase();
  const part=new URLSearchParams(location.search).get('part')?.split('/').map(Number);
  if(part){const rows=[];for(const[i,[n,f]]of T.entries()){if(i%part[1]!==part[0]-1||only&&!n.toLowerCase().includes(only))continue;let m='';try{await f()}catch(x){m=x.message||String(x)}rows.push([n,m])}
    show(rows);parent.postMessage({rows},location.origin);return}
  const all=[],N=6;await new Promise(done=>{let left=N;
    addEventListener('message',e=>{if(e.origin!==location.origin||!e.data.rows)return;show(e.data.rows);all.push(...e.data.rows);if(!--left)done()});
    for(let i=1;i<=N;i++)document.body.append(el('iframe',{src:'?part='+i+'/'+N+(only?'&only='+encodeURIComponent(only):''),style:'width:1100px;height:800px;position:absolute;opacity:.01;pointer-events:none'}))});
  const want=T.filter(([n])=>!only||n.toLowerCase().includes(only)).length,bad=all.filter(r=>r[1]).length;$('sum').textContent=(want-bad)+' z '+want+' testów przeszło'+(all.length===want?'':' (część się nie wykonała)');
  document.title=(bad||all.length!==want?'BŁĘDY ':'OK ')+$('sum').textContent;window.DONE=true})();
