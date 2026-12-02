(function mtbModule(){
'use strict';
const P=window.AilamPortal,A=P.A,D=P.D;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x));
const idOf=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const norm=x=>String(x??'').trim();
const by=(list,id)=>list.find(x=>x.id===id);
const num=x=>Number(x).toLocaleString('ru-RU');
const isEquipment=r=>r.type!=='Помещение';
const CATEGORIES=['Компьютерная техника','Мебель','Аудиовизуальное оборудование','Книги и пособия','Учебный инвентарь','Спортивный инвентарь','Сетевое оборудование','Оборудование','Прочее'];
let ctx=null;
const orgId=()=>ctx.id;
const read=()=>P.read();
const roomRows=(data,id)=>data.rooms.filter(r=>r.org===id);
const equipmentRows=(data,id)=>data.resources.filter(r=>r.org===id&&isEquipment(r));
const inRoom=(data,id,number)=>equipmentRows(data,id).filter(r=>r.room===number);
const roomTitle=r=>r.number===r.name?r.name:r.number+' · '+r.name;
const orgOnly=id=>D.orgs[id]?.type==='ОО'?'Школа (без кабинета)':'Организация (без кабинета)';
function responsibleOptions(id){
 const people=Object.values(D.people).filter(p=>p.org===id&&!['student','parent'].includes(p.role));
 const result=people.map(p=>({id:'person:'+p.id,name:p.name,title:p.title}));
 for(const t of A.catalog(id).teachers)if(!t.personId||!people.some(p=>p.id===t.personId))result.push({id:'teacher:'+t.id,name:t.name,title:'Преподаватель'});
 return result;
}
function responsibleId(r,id){
 const opts=responsibleOptions(id);
 return opts.some(x=>x.id===r?.responsibleId)?r.responsibleId:opts.find(x=>x.name===r?.teacher)?.id||'';
}
function responsibleName(r,id){
 const value=responsibleOptions(id).find(p=>p.id===r.responsibleId);
 return value?.name||r.teacher||'Не назначен';
}
const internet=v=>v===true?'Есть':v===false?'Нет':'Не указано';
const triState=v=>v==='yes'?true:v==='no'?false:null;
const internetKey=v=>v===true?'yes':v===false?'no':'';
const internetOptions=[['','Не указано'],['yes','Есть'],['no','Нет']];
function validNumber(x,kind,min,max){
 const raw=norm(x);if(!/^\d+$/.test(raw))throw Error('Укажите целое число: '+kind+'.');
 const n=Number(raw);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Проверьте значение: '+kind+'.');return n;
}
function subjectText(r,id){
 return A.catalog(id).subjects.filter(s=>(r.subjects||[]).includes(s.id)).map(s=>s.name).join(', ');
}
function equipmentLabels(rows){
 const names=new Set();for(const r of rows){
 // Legacy course checking uses these equipment labels, while the register uses full item names.
 if(Number(r.count)<=0||r.actual!=null&&Number(r.actual)<=0||r.status==='На ремонте')continue;
 names.add(r.name);
 if(/компьютер|ноутбук/i.test(r.name))names.add('Компьютеры');
 if(/проектор/i.test(r.name))names.add('Проектор');
 }
 return [...names];
}
function syncEquipment(data,id){
 for(const r of roomRows(data,id))r.equipment=equipmentLabels(inRoom(data,id,r.number))
}
function commit(id,action,mutate){
 const data=read(),original={rooms:data.rooms,resources:data.resources,history:clone(data.history||[])};
 const next={rooms:clone(data.rooms),resources:clone(data.resources),courses:data.courses||[],inventory:data.inventory||[]};
 mutate(next);syncEquipment(next,id);
 data.rooms=next.rooms;data.resources=next.resources;
 try{P.write(action)}catch(e){data.rooms=original.rooms;data.resources=original.resources;data.history=original.history;throw e}
}
function linkedRoom(data,id,number){
 const cat=A.catalog(id);
 if(cat.classes.some(c=>c.room===number))return true;
 if((data.courses||[]).some(c=>c.org===id&&c.room===number))return true;
 // Preserve existing lesson references, including previous academic years.
 const years=new Set([A.yearNow()]);
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('ailam.school-lessons.v1.'+id+'.')){const year=Number(k.split('.').at(-1));if(Number.isInteger(year))years.add(year)}}
 for(const year of years){
 const s=A.read(id,year);
 const has=x=>{if(!x||typeof x!=='object')return false;if(x.room===number)return true;return Object.values(x).some(v=>typeof v==='object'&&has(v))};
 if(has(s.templates)||has(s.snapshots)||has(s.overrides)||has(s.planner))return true;
 }
 return false
}
const btn=(...args)=>ctx.button(...args);
const field=(...args)=>ctx.fieldInput(...args);
const rowsTable=(...args)=>ctx.table(...args);
const can=(action)=>ctx.allowed(action);
const filtered=x=>ctx.rowFilter(x,'ailam');
const optsForRooms=(id)=>[['',orgOnly(id)],...roomRows(read(),id).map(r=>[r.number,roomTitle(r)])];
function roomBody(){
 const id=orgId(),u=ctx.settings(),source=read(),rooms=roomRows(source,id);
 const allSubjects=A.catalog(id).subjects;
 const rows=rooms.filter(r=>filtered(r)&&ctx.searchMatch(r.number,r.name,subjectText(r,id),responsibleName(r,id))).map(r=>({id:r.id,cells:[roomTitle(r),allSubjects.length&&allSubjects.every(s=>(r.subjects||[]).includes(s.id))?'Все предметы':subjectText(r,id),responsibleName(r,id),r.capacity??'',internet(r.wiredInternet),internet(r.wifi),inRoom(source,id,r.number).reduce((n,x)=>n+Number(x.count||0),0)],open:'mtb-room-open',edit:'mtb-room-edit',remove:'mtb-room-delete'}));
 return ctx.search('Поиск кабинета','',can('create')?btn('mtb-room-add','＋ Добавить кабинет','','',true):'')+rowsTable('mtb-rooms',['Кабинет','Предметы','Ответственный','Посадочных мест','Проводной интернет','Wi-Fi','Оборудование, шт.'],rows,true)
}
function equipmentBody(){
 const id=orgId(),u=ctx.settings(),source=read(),items=equipmentRows(source,id),cats=[...new Set(items.map(x=>x.type))].sort((a,b)=>a.localeCompare(b,'ru'));
 const cat=u.mtbCategory||'',place=u.mtbPlace||'';
 const locations=[['','Все места'],['school',orgOnly(id)],...roomRows(source,id).map(r=>['room:'+r.number,roomTitle(r)])];
 const option=(ls,v)=>ls.map(([k,n])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(n)}</option>`).join('');
 const rows=items.filter(r=>filtered(r)&&(!cat||r.type===cat)&&(!place||(place==='school'?!r.room:place==='room:'+r.room))).map(r=>{
 const room=roomRows(source,id).find(x=>x.number===r.room),loc=r.room?room?roomTitle(room):r.room:orgOnly(id);
 return {id:r.id,cells:[r.name,r.type,r.count,loc],open:'mtb-equipment-open',edit:'mtb-equipment-edit',remove:'mtb-equipment-delete'}
 }).filter(r=>ctx.searchMatch(...r.cells));
 const filters=`<select id="pp-mtb-category" aria-label="Категория">${option([['','Все категории'],...cats.map(c=>[c,c])],cat)}</select><select id="pp-mtb-place" aria-label="Местонахождение">${option(locations,place)}</select>${btn('mtb-reset','Сбросить')}`;
 return ctx.search('Поиск оборудования',filters,can('create')?btn('mtb-equipment-add','＋ Добавить оборудование','','',true):'')+rowsTable('mtb-equipment',['Наименование','Категория','Количество, шт.','Местонахождение'],rows,true)
}
function roomDetail(key){
 const id=orgId(),source=read(),r=by(roomRows(source,id),key);if(!r)return;
 const items=inRoom(source,id,r.number);
 ctx.modal(roomTitle(r),ctx.fieldRows([{label:'Предметы',value:subjectText(r,id)},{label:'Ответственный',value:responsibleName(r,id)},{label:'Посадочных мест',value:r.capacity},{label:'Проводной интернет',value:internet(r.wiredInternet)},{label:'Wi-Fi',value:internet(r.wifi)}])+
 `<section class="pp-mtb-detail"><header><h3>Оборудование</h3><div class="pp-inline-actions">${can('create')?btn('mtb-equipment-add-room','＋ Добавить',key):''}${can('edit')?btn('mtb-assign','Закрепить',key):''}</div></header><div class="pp-tablewrap"><table class="mg-table pp-mtb-room-table"><thead><tr><th>Наименование</th><th>Категория</th><th>Количество, шт.</th></tr></thead><tbody>${items.map(x=>`<tr><td><button type="button" class="pp-name-link" data-pp="mtb-equipment-open" data-pp-value="${esc(x.id)}">${esc(x.name)}</button></td><td>${esc(x.type)}</td><td>${esc(num(x.count))}</td></tr>`).join('')||'<tr><td colspan="3" class="pp-empty">Записей нет</td></tr>'}</tbody></table></div></section><div class="pp-inline-actions">${can('edit')?btn('mtb-room-edit','Редактировать',key):''}</div>`)
}
function roomForm(key=''){
 const id=orgId(),source=read(),r=key?by(roomRows(source,id),key):null,action=key?'edit':'create';
 if(!can(action)||key&&!r)return;
 const teachers=responsibleOptions(id),responsible=responsibleId(r,id),sub=A.catalog(id).subjects;
 const preserveTeacher=r?.teacher&&!responsible?r.teacher:'';
 const current=inRoom(source,id,r?.number||'\x00');
 const equip=equipmentRows(source,id).filter(x=>!x.room||r&&x.room===r.number);
 const allowAssignment=can('edit');
 const subjectsMarkup=`<div class="pp-label"><span>Предметы</span><div class="pp-check-grid pp-mtb-checks">${sub.map(s=>`<label><input type="checkbox" name="subjects" value="${esc(s.id)}" ${r?.subjects?.includes(s.id)?'checked':''}> ${esc(s.name)}</label>`).join('')}</div></div>`;
 const equipmentMarkup=allowAssignment?`<div class="pp-label"><span>Оборудование</span><div class="pp-mtb-equip-pick">${equip.map(x=>`<label><input type="checkbox" name="equipment" value="${esc(x.id)}" ${current.some(c=>c.id===x.id)?'checked':''}><span>${esc(x.name)}</span><small>${num(x.count)} шт.</small></label>`).join('')||'<div class="pp-empty">Нет оборудования для закрепления</div>'}</div></div>`:'';
 const responsibleChoices=[['','Не назначен'],...(preserveTeacher?[['legacy',preserveTeacher]]:[]),...teachers.map(t=>[t.id,t.name+' · '+t.title])];
 ctx.modal(key?'Редактировать кабинет':'Добавить кабинет',`<div class="pp-mtb-form-grid">${field('number','Номер / обозначение',r?.number||'','text',true,null,'maxlength="30" '+(r?'readonly':''))}${field('name','Название кабинета',r?.name||'','text',true,null,'maxlength="160"')}</div>`+
 subjectsMarkup+field('responsible','Ответственный',responsible||(preserveTeacher?'legacy':''),'text',false,responsibleChoices)+
 `<div class="pp-mtb-form-grid">${field('capacity','Посадочных мест',r?.capacity??'','number',true,null,'min="0" max="100000" step="1"')}${field('wired','Проводной интернет',internetKey(r?.wiredInternet),'text',false,internetOptions)}${field('wifi','Wi-Fi',internetKey(r?.wifi),'text',false,internetOptions)}</div>`+equipmentMarkup,(fd)=>{
 const number=r?.number||norm(fd.get('number')),name=norm(fd.get('name')),capacity=validNumber(fd.get('capacity'),'Посадочных мест',0,100000);
 if(!number||number.length>30||!name||name.length>160)throw Error('Укажите номер и название кабинета.');
 const responsibleKey=norm(fd.get('responsible')),teacher=teachers.find(t=>t.id===responsibleKey);
 if(responsibleKey&&responsibleKey!=='legacy'&&!teacher)throw Error('Выберите сотрудника организации.');
 const subjectIds=[...new Set(fd.getAll('subjects'))];
 if(subjectIds.some(s=>!sub.some(x=>x.id===s)))throw Error('Выберите предметы из справочника.');
 const equipIds=new Set(allowAssignment?fd.getAll('equipment'):[]);
 const roomId=r?.id||id+'-cab-mtb-'+idOf(),resourceId=r?.resourceId||id+'-room-mtb-'+idOf();
 commit(id,(key?'Параметры кабинета ':'Создан кабинет ')+number,next=>{
 if(roomRows(next,id).some(x=>x.id!==roomId&&norm(x.number).toLowerCase()===number.toLowerCase()))throw Error('Кабинет с таким обозначением уже существует.');
 if(allowAssignment&&[...equipIds].some(k=>!equipmentRows(next,id).some(x=>x.id===k&&(!x.room||x.room===number))))throw Error('Состав оборудования изменился. Откройте форму заново.');
 const row={...(r||{id:roomId,org:id,number,resourceId,classes:A.catalog(id).classes.map(c=>c.id),active:true,equipment:[]}),resourceId,name,capacity,subjects:subjectIds,responsibleId:teacher?.id||'',teacher:teacher?.name||(responsibleKey==='legacy'?preserveTeacher:''),wiredInternet:triState(fd.get('wired')),wifi:triState(fd.get('wifi'))};
 const index=next.rooms.findIndex(x=>x.id===roomId);if(index>=0)next.rooms[index]=row;else next.rooms.push(row);
 const resource=next.resources.find(x=>x.id===resourceId&&x.org===id);
 if(resource){resource.name=name;resource.owner=row.teacher}
 else next.resources.push({id:resourceId,org:id,name,type:'Помещение',room:number,count:1,actual:1,status:'Исправно',use:'Задействовано',owner:row.teacher});
 if(allowAssignment)for(const e of equipmentRows(next,id)){const to=equipIds.has(e.id)?number:e.room===number?'':e.room;if(to!==e.room){e.room=to;e.use=to?'Задействовано':'Резерв'}}
 });return false
 },action)
}
function equipmentDetail(key){
 const id=orgId(),data=read(),x=by(equipmentRows(data,id),key);if(!x)return;
 const room=roomRows(data,id).find(r=>r.number===x.room);
 ctx.modal(x.name,ctx.fieldRows([{label:'Категория',value:x.type},{label:'Количество, шт.',value:x.count},{label:'Местонахождение',value:x.room?room?roomTitle(room):x.room:orgOnly(id)}])+`<div class="pp-inline-actions">${can('edit')?btn('mtb-equipment-edit','Редактировать',key):''}${room?btn('mtb-room-open','Открыть кабинет',room.id):''}</div>`)
}
function equipmentForm(key='',roomKey=''){
 const id=orgId(),source=read(),x=key?by(equipmentRows(source,id),key):null,action=key?'edit':'create';if(!can(action)||key&&!x)return;
 const categories=[...new Set([...CATEGORIES,...equipmentRows(source,id).map(r=>r.type)])];
 const room=roomKey?by(roomRows(source,id),roomKey):null;
 const locations=optsForRooms(id);if(x?.room&&!locations.some(([v])=>v===x.room))locations.push([x.room,x.room]);
 ctx.modal(key?'Редактировать оборудование':'Добавить оборудование',field('type','Категория',x?.type||'','text',true,null,'list="pp-mtb-categories" maxlength="100"')+`<datalist id="pp-mtb-categories">${categories.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>`+field('name','Наименование',x?.name||'','text',true,null,'maxlength="160"')+field('count','Количество, шт.',x?.count??'','number',true,null,'min="1" max="1000000000" step="1"')+field('room','Местонахождение',x?.room||room?.number||'','text',false,locations),(fd)=>{
 const name=norm(fd.get('name')),type=norm(fd.get('type')),count=validNumber(fd.get('count'),'Количество',1,1000000000),location=norm(fd.get('room'));
 if(!name||name.length>160||!type||type.length>100||type.toLowerCase()==='помещение')throw Error('Укажите наименование и категорию оборудования.');
 commit(id,(key?'Изменено оборудование: ':'Добавлено оборудование: ')+name,next=>{
 if(location&&!roomRows(next,id).some(r=>r.number===location)&&location!==x?.room)throw Error('Выбранный кабинет недоступен.');
 const item={...(x||{id:id+'-equipment-'+idOf(),org:id,status:'Исправно',use:'Резерв',owner:''}),name,type,count,room:location};
 // Preserve independent factual inventory values on legacy records.
 if(!x)item.actual=count;else if(x.actual==null)item.actual=count;
 if(!x||location!==x.room)item.use=location?'Задействовано':'Резерв';
 const idx=next.resources.findIndex(r=>r.id===item.id);if(idx>=0)next.resources[idx]=item;else next.resources.push(item)
 });return false
 },action)
}
function assignForm(key){
 if(!can('edit'))return;const id=orgId(),source=read(),r=by(roomRows(source,id),key);if(!r)return;
 const rows=equipmentRows(source,id).filter(x=>!x.room||x.room===r.number);
 ctx.modal('Оборудование · '+roomTitle(r),`<div class="pp-mtb-equip-pick">${rows.map(x=>`<label><input type="checkbox" name="equipment" value="${esc(x.id)}" ${x.room===r.number?'checked':''}><span>${esc(x.name)}</span><small>${num(x.count)} шт.</small></label>`).join('')||'<div class="pp-empty">Нет оборудования для закрепления</div>'}</div>`,fd=>{
 const selected=new Set(fd.getAll('equipment'));
 commit(id,'Изменено оснащение кабинета '+r.number,next=>{
 const available=equipmentRows(next,id).filter(x=>!x.room||x.room===r.number);
 if([...selected].some(k=>!available.some(x=>x.id===k)))throw Error('Состав оборудования изменился. Откройте форму заново.');
 for(const x of available){const to=selected.has(x.id)?r.number:'';if(x.room!==to){x.room=to;x.use=to?'Задействовано':'Резерв'}}
 });return false
 },'edit')
}
function deleteRoom(key){
 if(!can('delete'))return;const id=orgId(),r=by(roomRows(read(),id),key);if(!r)return;
 // Default language rooms are automatically recreated by the old model; do not pretend deletion is permanent.
 if(/^(311|312|313|314|315|316)$/.test(r.number)&&r.id===id+'-cab-'+r.number)throw Error('Кабинет используется исходным расписанием.');
 if(linkedRoom(read(),id,r.number))throw Error('Кабинет связан с расписанием или курсами. Сначала измените эти связи.');
 if(!confirm('Удалить кабинет «'+r.name+'»? Закреплённое оборудование останется за организацией.'))return;
 commit(id,'Удалён кабинет '+r.number,next=>{
 for(const x of inRoom(next,id,r.number)){x.room='';x.use='Резерв'}
 next.rooms=next.rooms.filter(x=>x.id!==key);next.resources=next.resources.filter(x=>x.id!==r.resourceId)
 });ctx.close();ctx.repaint()
}
function deleteEquipment(key){
 if(!can('delete'))return;const id=orgId(),x=by(equipmentRows(read(),id),key);if(!x)return;
 if((read().inventory||[]).some(i=>i.resource===x.id))throw Error('Оборудование связано с записями инвентаризации. Удаление недоступно.');
 if(!confirm('Удалить оборудование «'+x.name+'»?'))return;
 commit(id,'Удалено оборудование: '+x.name,next=>{next.resources=next.resources.filter(r=>r.id!==key)});ctx.close();ctx.repaint()
}
function render(tab,hooks){
 ctx=hooks;syncEquipment(read(),hooks.id);
 return tab==='equipment'?equipmentBody():roomBody()
}
function handle(k,v){
 if(!ctx)return;
 if(k==='mtb-room-add')roomForm();
 else if(k==='mtb-room-edit')roomForm(v);
 else if(k==='mtb-room-open')roomDetail(v);
 else if(k==='mtb-room-delete')deleteRoom(v);
 else if(k==='mtb-equipment-add')equipmentForm();
 else if(k==='mtb-equipment-add-room')equipmentForm('',v);
 else if(k==='mtb-equipment-edit')equipmentForm(v);
 else if(k==='mtb-equipment-open')equipmentDetail(v);
 else if(k==='mtb-equipment-delete')deleteEquipment(v);
 else if(k==='mtb-assign')assignForm(v);
 else if(k==='mtb-reset'){const u=ctx.settings();u.mtbCategory='';u.mtbPlace='';ctx.pu.query='';u.page={};ctx.repaint()}
}
function change(target){
 if(!ctx)return false;
 const k={'pp-mtb-category':'mtbCategory','pp-mtb-place':'mtbPlace'}[target.id];if(!k)return false;
 const u=ctx.settings();u[k]=target.value;u.page={};ctx.repaint();return true
}
window.AilamPassportMTB={render,handle,change,roomRows,equipmentRows,inRoom,syncEquipment,linkedRoom,validNumber,triState};
})();
