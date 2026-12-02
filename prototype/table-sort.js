(function tableSort(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stored=new Map(),tableStates=new Map();
const view=()=>String(window.AilamEntry?.userId?.()||'')+'|'+(typeof state==='object'?state.view:'');
const collator=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
function value(raw){
 const s=String(raw??'').replace(/\u00a0|\u202f/g,' ').trim();
 if(!s||['—','–','-','Бессрочно','Не указан','Не указано'].includes(s))return {type:0,value:null};
 const d=s.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s|$)/);
 if(d)return {type:1,value:Number(d[3]+d[2]+d[1])};
 const iso=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|T|$)/);
 if(iso)return {type:1,value:Number(iso[1]+iso[2]+iso[3])};
 const ru=s.match(/^(\d{1,2})\s+([а-яё]+)\.?\s+(\d{4})/i),months=['янв','фев','мар','апр','ма','июн','июл','авг','сен','окт','ноя','дек'];
 if(ru){const m=months.findIndex(x=>ru[2].toLowerCase().startsWith(x));if(m>=0)return {type:1,value:Number(ru[3])*10000+(m+1)*100+Number(ru[1])}}
 const hm=s.match(/^(\d{1,2}):(\d{2})(?:\s|$|–|-)/);if(hm)return {type:1,value:Number(hm[1])*60+Number(hm[2])};
 if(/^[+-]?\d[\d ]*(?:[.,]\d+)?\s*(?:%|₽|руб\.?)?$/.test(s)){const v=Number(s.replace(/[\s%₽]/g,'').replace(/руб\.?$/,'').replace(',','.'));if(Number.isFinite(v))return {type:1,value:v}}
 return {type:2,value:s};
}
function cmp(a,b,dir){
 const av=value(a),bv=value(b);if(!av.type||!bv.type)return !av.type&&!bv.type?0:!av.type?1:-1;
 let n=av.type===1&&bv.type===1?av.value-bv.value:collator.compare(String(av.value),String(bv.value));return n*(dir==='asc'?1:-1)
}
function cellText(html){const t=document.createElement('template');t.innerHTML=String(html??'');const first=t.content.querySelector('[data-sort-value]');return (first?.dataset.sortValue??t.content.textContent??'').trim()}
function cellDOM(td){const first=td.querySelector('[data-sort-value]');return (first?.dataset.sortValue??td.textContent??'').trim()}
function regKey(headers){return view()+'|'+headers.map(h=>cellText(h)).join('|')}
function sortedRows(headers,list,cells){
 const k=regKey(headers),sort=stored.get(k);if(!sort)return list;
 return list.map((r,i)=>({r,i,v:cellText(cells(r)[sort.index])})).sort((a,b)=>cmp(a.v,b.v,sort.dir)||a.i-b.i).map(x=>x.r);
}
function headerMarkup(headers){
 const k=regKey(headers),sort=stored.get(k);
 return headers.map((h,i)=>{
 const title=cellText(h);if(!title||/^(действия|открыть|меню)$/i.test(title))return '<th>'+h+'</th>';
 const active=sort?.index===i,dir=active?sort.dir:'none';
 return `<th aria-sort="${dir==='asc'?'ascending':dir==='desc'?'descending':'none'}"><button type="button" class="ailam-sort-header" data-register-sort="${i}" data-register-key="${esc(k)}" aria-label="Сортировать: ${esc(title)}"><span>${h}</span><span class="ailam-sort-arrow" aria-hidden="true">${dir==='asc'?'↑':dir==='desc'?'↓':'↕'}</span></button></th>`;
 }).join('');
}
function changeRegister(key,index){const current=stored.get(key);stored.set(key,{index,dir:current?.index===index&&current.dir==='asc'?'desc':'asc'});}
function resetRegister(){for(const k of stored.keys())if(k.startsWith(view()+'|'))stored.delete(k)}
function domKey(table,idx){return view()+'|dom|'+idx+'|'+[...table.tHead.rows[0].cells].map(th=>th.dataset.sortTitle||th.textContent.trim()).join('|')}
function reorder(table,index,dir){
 const body=table.tBodies[0],rs=[...body.rows];
 const sortable=rs.filter(r=>r.cells.length===table.tHead.rows[0].cells.length&&!r.querySelector('td[colspan]'));
 if(sortable.length<2)return;
 const sorted=sortable.map((r,i)=>({r,i,v:cellDOM(r.cells[index])})).sort((a,b)=>cmp(a.v,b.v,dir)||a.i-b.i).map(x=>x.r);
 if(sorted.some((r,i)=>r!==sortable[i])){const frag=document.createDocumentFragment();sorted.forEach(r=>frag.appendChild(r));body.appendChild(frag)}
}
function decorate(table,idx){
 if(!table.tHead||table.tHead.rows.length!==1||table.tBodies.length!==1||table.closest('form')||table.querySelector('thead [data-register-sort],thead [data-rating-action],thead th[colspan],thead th[rowspan]'))return;
 const cells=[...table.tHead.rows[0].cells];if(!cells.length)return;
 if(cells.some(th=>th.querySelector('button:not(.ailam-sort-header),select,input,a')))return;
 const key=domKey(table,idx);table.dataset.ailamSortKey=key;
 const current=tableStates.get(key);
 cells.forEach((th,i)=>{
 if(!th.hasAttribute('data-sort-title')){
 const title=th.textContent.trim();if(!title||/^(действия|открыть|меню)$/i.test(title))return;
 th.dataset.sortTitle=title;th.innerHTML=`<button type="button" class="ailam-sort-header" data-dom-sort="${i}" aria-label="Сортировать: ${esc(title)}"><span>${esc(title)}</span><span class="ailam-sort-arrow" aria-hidden="true">↕</span></button>`;
 }
 const arrow=th.querySelector('.ailam-sort-arrow');if(!arrow)return;
 const dir=current?.index===i?current.dir:'none',v=dir==='asc'?'↑':dir==='desc'?'↓':'↕',aria=dir==='asc'?'ascending':dir==='desc'?'descending':'none';
 if(arrow.textContent!==v)arrow.textContent=v;if(th.getAttribute('aria-sort')!==aria)th.setAttribute('aria-sort',aria);
 });
 if(current)reorder(table,current.index,current.dir)
}
function apply(){
 const tables=document.querySelectorAll('#main .wf-table,#main .ev-list table,#main .office-table');
 tables.forEach((t,i)=>decorate(t,i));
}
let scheduled=false;
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;apply()})}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-register-sort],[data-dom-sort]');if(!b)return;
 if(document.body.classList.contains('ailam-inspect'))return;
 if(b.hasAttribute('data-register-sort')){changeRegister(b.dataset.registerKey,Number(b.dataset.registerSort));window.AilamPortalUI.ui.page=1;window.AilamPortalUI.main();return}
 const table=b.closest('table'),k=table?.dataset.ailamSortKey;if(!k)return;
 const index=Number(b.dataset.domSort),old=tableStates.get(k);tableStates.set(k,{index,dir:old?.index===index&&old.dir==='asc'?'desc':'asc'});apply();
});
document.addEventListener('change',e=>{if(e.target.id==='p-sort')resetRegister()},true);
if(document.body)new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule();
window.AilamTableSort={sortedRows,headerMarkup,compare:cmp,parse:value,changeRegister,resetRegister};
})();
