(function passportModule(){
'use strict';
const P=window.AilamPortal,A=P.A,D=P.D,S=window.AilamSchoolCalendar;
const KEY='ailam.passport.v2.';
const clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const blank=x=>x==null||typeof x==='string'&&['','—','не указано','не заполнено','нет данных'].includes(x.trim().toLowerCase());
const str=x=>blank(x)?'Не указано':String(x);
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const fullDate=x=>x?String(x).split('-').reverse().join('.'):'—';
const stateByOrg=new Map(),catalogBases=new Map(),seen=new WeakMap();
let context=null,dialogSession=null,releaseViews=null,treeZoom=1,treeFocus='',pan=null;
const categories={
 basic:{name:'Сведения',tabs:{basic:'Информация',req:'Реквизиты',contacts:'Контакты и адреса',bank:'Банк',founders:'Учредители'}},
 structure:{name:'Структура',tabs:{}},
 staff:{name:'Сотрудники',tabs:{leadership:'Руководство',administration:'Администрация',teachers:'Преподаватели',supportstaff:'УВП'}},
 classes:{name:'Классы',tabs:{classes:'Список классов',groups:'Подгруппы',members:'Состав подгрупп',shifts:'Смены классов'}},
 students:{name:'Ученики',tabs:{students:'Список учеников',representatives:'Список представителей',studentdocs:'Документы'}},
 assets:{name:'МТБ',tabs:{rooms:'Кабинеты',equipment:'Оборудование'}}
};
const parentTab=t=>Object.keys(categories).find(k=>k===t||Object.hasOwn(categories[k].tabs,t))||'basic';
const initialTab=k=>Object.keys(categories[k]?.tabs||{})[0]||k;
const data=(id)=>{if(!stateByOrg.has(id)){let d={revision:0,fields:{},catalog:{},departments:[],appointments:[],founders:[],representatives:[],links:[],documents:[],memberships:[]};try{const raw=localStorage.getItem(KEY+id);if(raw){const parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object')d={...d,...parsed}}}catch{}stateByOrg.set(id,d)}return stateByOrg.get(id)};
const sourceOf=x=>x?.passportManual?'ailam':'sg';
function persist(id,d){d.revision=(data(id).revision||0)+1;localStorage.setItem(KEY+id,JSON.stringify(d));stateByOrg.set(id,d);applyOrg(id);if(D.orgs[id]?.type)A.catalog(id)}
function allowed(action='view',org=context?.id){
 const p=P.actor();if(!p||P.student()||!P.visibleOrg(org)||!P.allowed('passport')||window.AilamPreviewPermissions?.allowed('passport','view')===false)return false;
 if(action==='view')return true;
 return p.org===org&&(P.canEdit(org)||p.role==='admin'||/admin$/.test(p.role))&&window.AilamPreviewPermissions?.allowed('passport',action)!==false
}
const accessView=view=>P.allowed(view)&&window.AilamPreviewPermissions?.allowed(view,'view')!==false&&(!Array.isArray(releaseViews)||releaseViews.includes(view));
const names=()=>context?.id?D.orgs[context.id]:null;
const org=id=>D.orgs[id];
const staff=id=>Object.values(D.people).filter(p=>p.org===id&&!['student','parent'].includes(p.role));
const person=(id,personId)=>D.people[personId]?.org===id?D.people[personId]:null;
const cat=id=>A.catalog(id);
const by=(list,id)=>list.find(x=>String(x.id)===String(id));
const catName=(id,k,key)=>by(cat(id)[k],key)?.name||'—';
const teacherName=(id,key)=>catName(id,'teachers',key);
const className=(id,key)=>catName(id,'classes',key);
const studentName=(id,key)=>catName(id,'students',key);
const groupName=(id,key)=>catName(id,'groups',key);
const subjects=(id,ids)=>cat(id).subjects.filter(s=>(ids||[]).includes(s.id)).map(s=>s.name).join(', ');
function groupAt(id,s,date=A.today(),snapshot=data(id)){
 const rows=snapshot.memberships.filter(x=>x.studentId===s.id).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
 const match=rows.filter(x=>(!x.start||x.start<=date)&&(!x.end||x.end>=date)).at(-1);
 if(match)return match.groupId;
 if(rows.some(x=>!x.start||x.start<=date))return '';
 return s.passportBaseGroup??s.groupId??''
}
function hydrateCatalog(id,value){
 id=String(id);if(!value||!value.classes)return value;
 if(!catalogBases.has(id))catalogBases.set(id,clone(value));
 const d=data(id),previous=seen.get(value);
 if(previous===d.revision)return value;
 const seed=catalogBases.get(id);
 for(const k of ['classes','groups','students','teachers']){
  const changes=d.catalog[k]||{},base=seed[k]||[];
  value[k]=base.filter(x=>changes[x.id]!==null).map(x=>({...clone(x),...(changes[x.id]||{})}));
  for(const [key,row] of Object.entries(changes))if(row&&!base.some(x=>x.id===key))value[k].push(clone(row))
 }
 for(const s of value.students){
  s.passportBaseGroup=s.groupId||'';
  s.className=by(value.classes,s.classId)?.name||s.className||'';
  s.groupId=groupAt(id,s)
 }
 seen.set(value,d.revision);return value
}
function seedCatalog(id,value){hydrateCatalog(id,value);return catalogBases.get(String(id))||value}
function applyOrg(id){
 const o=D.orgs[id];if(!o)return;
 const map={name:'name',short:'short',profile:'profile',founded:'founded',phone:'phone',email:'email',website:'website',inn:'inn',ogrn:'ogrn',address:'address',municipality:'municipality',kpp:'kpp'};
 for(const [field,key] of Object.entries(map))if(Object.hasOwn(data(id).fields,field))o[key]=data(id).fields[field]
}
function writeCatalog(id,d,k,row){d.catalog[k]||={};d.catalog[k][row.id]={...row,passportManual:true};}
function removeCatalog(d,k,id){d.catalog[k]||={};d.catalog[k][id]=null}
const infoSchema={
 basic:[['name','Полное наименование','sg'],['short','Сокращённое наименование','sg'],['level','Тип организации','sg'],['parent','Подведомственность','ailam'],['head','Руководитель','ailam'],['profile','Образовательный профиль','sg'],['founded','Год основания','site']],
 req:[['inn','ИНН','account'],['kpp','КПП','account'],['ogrn','ОГРН','account'],['okpo','ОКПО','account'],['okato','ОКАТО','account'],['okogu','ОКОГУ','account'],['okopf','Организационно-правовая форма по ОКОПФ','account'],['okfs','Форма собственности по ОКФС','account'],['okved','Виды деятельности по ОКВЭД','account']],
 contacts:[['addressType','Тип адреса','site'],['postcode','Индекс','site'],['municipality','Район','site'],['street','Улица','site'],['house','Дом','site'],['coordinates','Широта и долгота','site'],['fax','Факс','site'],['address','Адрес','site'],['legalAddress','Юридический адрес','site'],['region','Регион','site'],['locality','Населённый пункт','site'],['postalAddress','Почтовый адрес','site'],['extraAddresses','Дополнительные адреса корпусов','site'],['phone','Телефон','site'],['email','Электронная почта','site'],['website','Официальный сайт','site']],
 bank:[['bankName','Наименование банка','account'],['accountNumber','Расчётный счёт','account'],['correspondentAccount','Корреспондентский счёт','account'],['personalAccount','Лицевой счёт','account'],['bik','БИК','account'],['bankKpp','КПП банка','account'],['bankNote','Примечание к банковским реквизитам','account']],
 founders:[['founder','Учредитель','ailam']]
};
function fieldsFor(id,tab){
 const o=org(id),d=data(id);if(!o)return [];
 return (infoSchema[tab]||[]).filter(([k])=>!(!o.type&&['profile','founded'].includes(k))).map(([k,label,source])=>{
 let value=k==='level'?o.type||o.level:k==='parent'?D.orgs[o.parent]?.name:k==='head'?D.people[o.head]?.name:k==='legalAddress'?o.legalAddress:k==='website'?o.website||o.site:k==='founder'?(o.founder||d.founders.map(f=>f.name).join(', ')):o[k];
 if(Object.hasOwn(d.fields,k)){value=d.fields[k];source='ailam'}
 return {id:k,label,value,source,readonly:['head','parent','level'].includes(k)}
 })
}
function passportFields(id){
 if(!allowed('view',id))return [];
 return Object.keys(infoSchema).flatMap(tab=>fieldsFor(id,tab)
   .filter(f=>f.id!=='parent'||org(id).parent)
   .map(f=>({...f,tab})));
}
function missingFields(id){
 return passportFields(id).filter(f=>blank(f.value)).map(f=>({org:id,tab:f.tab,field:f.id,label:f.label,source:f.source}));
}
function completion(id){
 const fields=passportFields(id);
 return fields.length?Math.round(100*fields.filter(f=>!blank(f.value)).length/fields.length):null;
}
const button=(action,label,value='',attrs='',primary=false)=>`<button type="button" class="button ${primary?'primary':'secondary'} pp-btn" data-pp="${action}" data-pp-value="${esc(value)}" ${attrs}>${esc(label)}</button>`;
const tabs=(values,active,action,style='')=>`<nav class="pp-tabs ${style}">${Object.entries(values).map(([k,n])=>button(action,n,k,`aria-pressed="${active===k}"`)).join('')}</nav>`;
const section=(title,body,actions='')=>`<section class="pp-card"><header><h2>${esc(title)}</h2>${actions}</header>${body}</section>`;
const empty=(msg='Записей нет')=>`<div class="pp-empty">${esc(msg)}</div>`;
const selectedSource=(source)=>context?.pu.sources.has(source);
const rowFilter=(row,source='ailam')=>selectedSource(row.passportManual?'ailam':source);
const searchMatch=(...xs)=>!context.pu.query||xs.join(' ').toLocaleLowerCase('ru').includes(context.pu.query.toLocaleLowerCase('ru').trim());
const search=(placeholder='Поиск',extra='',add='')=>`<div class="pp-tools"><input id="pp-search" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(context.pu.query)}">${extra}<span class="pp-flex"></span>${add}</div>`;
const fieldRows=(fields)=>`<dl class="pp-fields">${fields.map(f=>`<div class="pp-field ${context.pu.highlight===f.id?'pp-highlight':''}"><dt>${esc(f.label)}</dt><dd ${f.id?`id="passport-field-${esc(f.id)}"`:''} ${blank(f.value)?'class="pp-missing"':''}>${esc(str(f.value))}</dd></div>`).join('')}</dl>`;
function infoBody(tab){
 const id=context.id,fields=fieldsFor(id,tab).filter(f=>selectedSource(f.source));
 return section(categories.basic.tabs[tab],fields.length?fieldRows(fields):empty('Нет данных по выбранным источникам'),allowed('edit')?button('info-edit','Редактировать',tab):'')+(tab==='founders'?founderTable():'')
}
function fieldInput(name,label,value='',type='text',required=false,opts=null,extra=''){
 const val=String(value??'');
 let control=opts?`<select name="${name}" ${required?'required':''} ${extra}>${opts.map(([id,n])=>`<option value="${esc(id)}" ${String(id)===val?'selected':''}>${esc(n)}</option>`).join('')}</select>`:type==='textarea'?`<textarea name="${name}" rows="3" ${extra}>${esc(val)}</textarea>`:`<input name="${name}" type="${type}" value="${esc(val)}" ${required?'required':''} ${extra}>`;
 return `<label class="pp-label"><span>${esc(label)}${required?' *':''}</span>${control}</label>`
}
const choose=(name,label,value,rows,required=true)=>fieldInput(name,label,value,'text',required,[['','Не выбрано'],...rows.map(x=>[x.id,x.name])]);
const dates=(name,label,v,required=false)=>fieldInput(name,label,v,'date',required);
const listOptions=(rows,key='name')=>rows.map(x=>[x.id,x[key]]);
function modal(title,body,save=null,action='edit'){
 let dlg=$('pp-dialog');if(!dlg){dlg=document.createElement('dialog');dlg.id='pp-dialog';dlg.className='pp-dialog';document.body.appendChild(dlg);dlg.addEventListener('close',()=>{if(!dlg.open)dialogSession=null})}
 dlg.innerHTML=`<header><h2>${esc(title)}</h2><button class="pp-close" data-pp="close" type="button" aria-label="Закрыть">×</button></header><form id="pp-form"><div class="pp-dialog-body">${body}</div><p class="pp-error" id="pp-error" role="alert"></p><footer>${button('close',save?'Отмена':'Закрыть')}${save?'<button type="submit" class="button primary pp-btn">Сохранить</button>':''}</footer></form>`;
 dialogSession=save?{id:context.id,actor:P.actor().id,revision:data(context.id).revision,action,save}:null;
 if(!dlg.open)dlg.showModal()
}
function close(){const dlg=$('pp-dialog');if(dlg?.open)dlg.close();dialogSession=null}
function editInfo(tab){
 if(!allowed('edit'))return;
 const fs=fieldsFor(context.id,tab);
 modal(categories.basic.tabs[tab],fs.map(f=>fieldInput(f.id,f.label,blank(f.value)?'':f.value,f.id==='bankNote'||f.id==='extraAddresses'?'textarea':'text',false,null,f.readonly?'readonly':'')).join(''),(fd,d)=>{
 for(const f of fs){if(f.readonly)continue;const v=String(fd.get(f.id)||'').trim();if(['name','short'].includes(f.id)&&!v)throw Error('Наименование организации не может быть пустым.');if(v!==String(f.value??'')){d.fields[f.id]=v}}
 })
}
const settings=()=>context.pu.pp||(context.pu.pp={sort:{},page:{},repTab:'people',classId:'',advanced:false,birthFrom:'',birthTo:'',period:A.yearNow()});
function table(key,headers,rows,actions=''){
 const u=settings(),sort=u.sort[key],ordered=[...rows];
 if(sort)ordered.sort((a,b)=>{const x=a.cells[sort.index],y=b.cells[sort.index];if(blank(x)||blank(y))return blank(x)===blank(y)?0:blank(x)?1:-1;const dateVal=v=>{const m=String(v).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);return m?m[3]+m[2]+m[1]:String(v)};const cmp=typeof x==='number'&&typeof y==='number'?x-y:dateVal(x).localeCompare(dateVal(y),'ru',{numeric:true});return cmp*(sort.dir==='asc'?1:-1)});
 const count=ordered.length,pages=Math.max(1,Math.ceil(count/25)),page=u.page[key]=Math.max(1,Math.min(pages,u.page[key]||1));
 return `<div class="pp-tablewrap"><table class="mg-table pp-table"><thead><tr>${headers.map((label,i)=>`<th aria-sort="${sort?.index===i?(sort.dir==='asc'?'ascending':'descending'):'none'}"><button type="button" data-pp="sort" data-pp-value="${key}|${i}">${esc(label)} <span>${sort?.index===i?(sort.dir==='asc'?'↑':'↓'):'↕'}</span></button></th>`).join('')}${actions?'<th></th>':''}</tr></thead><tbody>${ordered.slice((page-1)*25,page*25).map(r=>`<tr>${r.cells.map((c,i)=>`<td>${i===0&&r.open?`<button type="button" class="pp-name-link" data-pp="${esc(r.open)}" data-pp-value="${esc(r.id)}">${esc(blank(c)?'—':c)}</button>`:esc(blank(c)?'—':c)}</td>`).join('')}${actions?`<td class="pp-row-actions">${r.edit&&allowed('edit')?button(r.edit,'Изменить',r.id):''}${r.remove&&allowed('delete')?button(r.remove,'Удалить',r.id):''}</td>`:''}</tr>`).join('')||`<tr><td colspan="${headers.length+(actions?1:0)}" class="pp-empty">Записей нет</td></tr>`}</tbody></table></div>${pages>1?`<footer class="pp-pager"><span>${(page-1)*25+1}–${Math.min(page*25,count)} из ${count}</span>${button('page','‹',key+'|'+(page-1),page<=1?'disabled':'')}<span>${page} / ${pages}</span>${button('page','›',key+'|'+(page+1),page>=pages?'disabled':'')}</footer>`:''}`
}
function recordList(key,headers,items,labels,openAction,addLabel='＋ Добавить'){
 const rows=items.filter(x=>rowFilter(x)&&searchMatch(...labels(x))).map(x=>({id:x.id,cells:labels(x),open:'record-open:'+key,edit:openAction,remove:'delete-record:'+key}));
 return search('Поиск','',allowed('create')?button(openAction,addLabel,'','',true):'')+table(key,headers,rows,true)
}
function founderTable(){const d=data(context.id);return recordList('founders',['Наименование учредителя','ИНН','Адрес','Телефон'],d.founders,x=>[x.name,x.inn,x.address,x.phone],'founder-form')}
const genericFields={
 founders:[['name','Наименование учредителя',true],['inn','ИНН'],['address','Адрес'],['phone','Телефон']],
 representatives:[['name','ФИО представителя',true],['phone','Телефон'],['email','Электронная почта'],['gender','Пол']],
 documents:[['name','Название / основание',true],['number','Номер документа'],['date','Дата документа',true,'date'],['type','Тип',true]]
};
function recordForm(k,key=''){
 const action=key?'edit':'create';if(!allowed(action))return;
 const id=context.id,old=key?by(data(id)[k],key):null;if(key&&!old)return;
 const fields=genericFields[k];
 const title={founders:'Учредитель',representatives:'Представитель',documents:'Документ'}[k];
 modal(title,fields.map(([n,l,req,t])=>n==='gender'?fieldInput(n,l,old?.[n]||'','text',false,[['','Не указано'],['Мужской','Мужской'],['Женский','Женский']]):fieldInput(n,l,old?.[n]||'',t||'text',req)).join(''),(fd,d)=>{
 const x={id:old?.id||uid(),passportManual:true};for(const [n,l,req,t] of fields){x[n]=String(fd.get(n)||'').trim();if(req&&!x[n])throw Error('Заполните поле «'+l+'».');if(t==='date'&&x[n])A.date(x[n])}
 if(old)d[k]=d[k].map(r=>r.id===old.id?x:r);else d[k].push(x)
 },action)
}
function recordOpen(k,key){
 const x=by(data(context.id)[k],key);if(!x)return;
 modal(x.name||'Карточка',fieldRows(genericFields[k].map(([n,l,req,t])=>({label:l,value:t==='date'?fullDate(x[n]):x[n]})))+`<div class="pp-inline-actions">${allowed('edit')?button(({founders:'founder-form',representatives:'representative-form',documents:'document-form'})[k],'Редактировать',key):''}</div>`)
}
function deleteRecord(k,key){
 if(!allowed('delete'))return;
 const d=clone(data(context.id)),x=by(d[k],key);if(!x)return;
 if(k==='representatives'&&d.links.some(l=>l.representativeId===key))throw Error('Сначала удалите связи представителя с учениками.');
 if(!confirm('Удалить запись?'))return;
 d[k]=d[k].filter(r=>r.id!==key);persist(context.id,d);repaint()
}
function staffRows(id,tab){
 const d=data(id),ss=staff(id),ts=org(id).type?cat(id).teachers:[];
 const base=tab==='teachers'?ts.map(t=>({id:'teacher:'+t.id,personId:t.personId,teacherId:t.id,name:t.personId&&D.people[t.personId]?.name||t.name,title:subjects(id,t.subjects),hours:t.contractHours,source:sourceOf(t)})):tab==='leadership'?ss.filter(p=>p.lead||p.id===org(id).head).map(p=>({id:'person:'+p.id,personId:p.id,name:p.name,title:p.title,source:'ailam'})):tab==='administration'?ss.filter(p=>!p.lead&&p.role!=='teacher'&&p.id!==org(id).head).map(p=>({id:'person:'+p.id,personId:p.id,name:p.name,title:p.title,source:'ailam'})):[];
 const custom=d.appointments.filter(x=>x.category===tab);
 return [...base.filter(x=>!custom.some(a=>a.personId&&a.personId===x.personId||a.teacherId&&a.teacherId===x.teacherId)),...custom.map(x=>({...x,name:person(id,x.personId)?.name||(x.teacherId&&by(ts,x.teacherId)?.name)||'—',title:tab==='teachers'?subjects(id,by(ts,x.teacherId)?.subjects||[]):x.title,hours:tab==='teachers'?by(ts,x.teacherId)?.contractHours:undefined,source:'ailam'}))].filter(x=>selectedSource(x.source)&&searchMatch(x.name,x.title,x.description))
}
function staffBody(tab){
 const id=context.id,rs=staffRows(id,tab);
 return search('Поиск','',allowed('create')?button('staff-form','＋ Добавить','','',false):'')+`<div class="pp-staff-list">${rs.map(x=>`<button type="button" class="pp-person-card ${x.personId===org(id).head?'pp-leader':''}" data-pp="staff-open" data-pp-value="${esc(x.id)}"><span class="avatar pp-person-avatar">${esc(x.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase())}</span><div><strong>${esc(x.name)}</strong><small>${esc(str(x.title))}</small>${tab==='teachers'?`<small>${esc(x.hours??'Не указано')} ч/нед.</small>`:x.description?`<small>${esc(x.description)}</small>`:''}</div><b>›</b></button>`).join('')||empty('Записей нет')}</div>`
}
function staffOpen(key){
 const tab=context.pu.tab,id=context.id,x=staffRows(id,tab).find(r=>r.id===key);if(!x)return;
 modal(x.name,fieldRows([{label:tab==='teachers'?'Предметы':'Должность',value:x.title},...(tab==='teachers'?[{label:'Нагрузка, ч/нед.',value:x.hours}]:x.description?[{label:'Обязанности',value:x.description}]:[])])+`<div class="pp-inline-actions">${allowed('edit')?button('staff-form','Редактировать',key):''}${tab!=='teachers'&&allowed('delete')&&data(id).appointments.some(a=>a.id===key)?button('staff-remove','Удалить назначение',key):''}</div>`)
}
function staffForm(key=''){
 const tab=context.pu.tab,id=context.id,edit=!!key,action=edit?'edit':'create';if(!allowed(action))return;
 const old=edit?staffRows(id,tab).find(r=>r.id===key):null;if(edit&&!old)return;
 const ts=org(id).type?cat(id).teachers:[],available=staff(id).map(p=>[p.id,p.name+' · '+p.title]);
 const selected=old?.personId||old?.teacherId&&'catalog:'+old.teacherId||'';
 if(tab==='teachers')for(const t of ts.filter(x=>!x.personId))available.push(['catalog:'+t.id,t.name]);
 const employee=fieldInput('employee','Учётная запись / сотрудник',selected,'text',true,[['','Выберите сотрудника'],...available],edit?'disabled':'');
 const existingTeacher=old?.teacherId?by(ts,old.teacherId):null;
 const body=employee+(tab==='teachers'?`<div class="pp-label"><span>Предметы *</span><div class="pp-check-grid">${cat(id).subjects.map(s=>`<label><input type="checkbox" name="subjects" value="${esc(s.id)}" ${existingTeacher?.subjects?.includes(s.id)?'checked':''}> ${esc(s.name)}</label>`).join('')}</div></div>${fieldInput('hours','Нагрузка, ч/нед.',old?.hours??'','number',false,null,'min="0" max="80" step="0.5"')}`:fieldInput('title','Должность',old?.title||'','text',true)+fieldInput('description','Обязанности',old?.description||'','textarea'));
 modal(edit?'Редактировать назначение':'Добавить сотрудника',body,(fd,d)=>{
 const chosen=edit?selected:String(fd.get('employee')||''),p=chosen.startsWith('catalog:')?null:person(id,chosen);
 if(!p&&!chosen.startsWith('catalog:'))throw Error('Выберите сотрудника организации.');
 if(d.appointments.some(a=>a.id!==old?.id&&a.category===tab&&(p?a.personId===p.id:a.teacherId===chosen.slice(8))))throw Error('Такое назначение уже существует.');
 let x={id:old&&d.appointments.some(a=>a.id===old.id)?old.id:uid(),category:tab,personId:p?.id||null,passportManual:true};
 if(tab==='teachers'){
 const current=chosen.startsWith('catalog:')?by(ts,chosen.slice(8)):ts.find(t=>t.personId===p.id);
 const chosenSubjects=fd.getAll('subjects');if(!chosenSubjects.length)throw Error('Выберите предметы.');
 if(current){const used=referencedLessons(id,'teacherId',current.id);if(used.some(l=>!chosenSubjects.includes(l.subjectId)))throw Error('Нельзя удалить предмет, по которому назначены уроки.');}
 const hours=String(fd.get('hours')||'').trim();const t={...(current||{id:id+'-teacher-pp-'+uid(),name:p.name,personId:p.id}),subjects:chosenSubjects,contractHours:hours===''?null:Number(hours)};
 if(t.contractHours!=null&&(!Number.isFinite(t.contractHours)||t.contractHours<0||t.contractHours>80))throw Error('Проверьте нагрузку.');
 writeCatalog(id,d,'teachers',t);x.teacherId=t.id;x.personId=t.personId
 }else{x.title=String(fd.get('title')||'').trim();x.description=String(fd.get('description')||'').trim();if(!x.title)throw Error('Укажите должность.')}
 d.appointments=d.appointments.filter(a=>a.id!==x.id);d.appointments.push(x)
 },action)
}
const referenceMemo=new Map();
function referencedLessons(id,field,ref){
 const memoKey=id+'|'+field+'|'+ref;if(referenceMemo.has(memoKey))return referenceMemo.get(memoKey);
 const list=[];try{const y=A.yearNow(),read=A.read(id,y);const visit=(x)=>{if(!x||typeof x!=='object')return;if(x[field]===ref&&x.subjectId)list.push(x);for(const v of Object.values(x))if(v&&typeof v==='object')visit(v)};visit(read.templates);visit(read.snapshots);visit(read.overrides);
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('ailam.school-lessons.v1.'+id+'.'))try{visit(JSON.parse(localStorage.getItem(k)))}catch{}}
 }catch{}referenceMemo.set(memoKey,list);return list
}
function classCards(){
 const id=context.id,cl=cat(id).classes.filter(x=>rowFilter(x,'sg')&&searchMatch(x.name,x.profile,teacherName(id,x.leaderId))).sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));
 const groups=new Map();for(const x of cl){const k=org(id).type==='ОО'?x.grade+' класс':org(id).type==='СПО'&&x.course?x.course+' курс':'Группы';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
 return search('Поиск','',allowed('create')?button('class-form','Добавить '+(org(id).type==='ОО'?'класс':'группу'),'','',true):'')+([...groups].map(([label,rows])=>`<div class="pp-class-row"><h3>${esc(label)}</h3><div class="pp-class-cards">${rows.map(c=>{const count=cat(id).students.filter(s=>s.classId===c.id).length;return `<article class="pp-class-card"><strong>${esc(c.name)}</strong><small>${esc(c.profile||c.specialty||'Профиль не указан')}</small><p>${esc(c.leaderId?teacherName(id,c.leaderId):'Не назначен')}</p><div class="pp-class-buttons">${accessView('rankings')||accessView('lms-journal')?button('class-score','Успеваемость',c.id)+button('class-attendance','Посещаемость',c.id):''}${button('class-students',count?count+' учеников':'Ученики не указаны',c.id)}${accessView('lms-schedule')?button('class-schedule','Расписание',c.id):''}</div>${allowed('edit')||allowed('delete')?`<div class="pp-class-footer">${allowed('edit')?button('class-form','Изменить',c.id):''}${allowed('delete')?button('class-delete','Удалить',c.id):''}</div>`:''}</article>`}).join('')}</div></div>`).join('')||empty())
}
function classForm(key=''){
 const id=context.id,c=key?by(cat(id).classes,key):null,action=key?'edit':'create';if(!allowed(action)||key&&!c)return;
 const isSchool=org(id).type==='ОО';
 modal(key?'Изменить '+(isSchool?'класс':'группу'):'Добавить '+(isSchool?'класс':'группу'),fieldInput('name',isSchool?'Название класса':'Название группы',c?.name||'','text',true)+fieldInput('profile','Профиль',c?.profile||c?.specialty||'')+choose('leader','Классный руководитель',c?.leaderId||'',cat(id).teachers,false),(fd,d)=>{
 const name=String(fd.get('name')||'').trim();if(!name)throw Error('Укажите название.');
 if(cat(id).classes.some(x=>x.id!==key&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Такой класс уже существует.');
 const grade=isSchool?Number(name.match(/^\d+/)?.[0]):c?.grade||1;
 if(isSchool&&(!Number.isInteger(grade)||grade<1||grade>11))throw Error('Название должно начинаться с номера параллели от 1 до 11.');
 const leader=String(fd.get('leader')||'');if(leader&&!by(cat(id).teachers,leader))throw Error('Выберите преподавателя.');
 const row={...(c||{id:id+'-class-pp-'+uid(),room:''}),name,grade,profile:String(fd.get('profile')||'').trim(),leaderId:leader,baseName:c?.baseName||c?.name||name};
 writeCatalog(id,d,'classes',row)
 },action)
}
function classDelete(key){
 if(!allowed('delete'))return;
 const id=context.id,c=by(cat(id).classes,key);if(!c)return;
 if(cat(id).students.some(s=>s.classId===key)||cat(id).groups.some(g=>g.classId===key)||referencedLessons(id,'classId',key).length||catalogBases.get(id)?.classes.some(x=>x.id===key))throw Error('Класс связан с учениками, подгруппами или расписанием. Удаление недоступно.');
 if(!confirm('Удалить класс «'+c.name+'»?'))return;const d=clone(data(id));removeCatalog(d,'classes',key);persist(id,d);repaint()
}
function classStudents(key){const id=context.id,c=by(cat(id).classes,key);if(!c)return;context.pu.tab='students';context.pu.query='';settings().classId=key;settings().page={};repaint()}
function classMetric(key,metric){
 const id=context.id,c=by(cat(id).classes,key),R=window.AilamRankings;if(!c||!R||!(accessView('rankings')||accessView('lms-journal')))return;
 const end=A.today(),year=A.yearNow(),start=[A.plus(end,-29),year+'-09-01'].sort().at(-1),rows=A.journal(id,year,{classId:key},start,end),g=R.aggregate(org(id),cat(id),rows,key),value=g.class[0]?.[metric];
 const display=v=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:metric==='average'?2:1})+(metric==='attendance'?' %':'');
 modal(c.name+' · '+(metric==='average'?'Успеваемость':'Посещаемость'),`<div class="pp-metric-summary"><span>${fullDate(start)} — ${fullDate(end)}</span><strong>${display(value)}</strong></div><div class="pp-tablewrap"><table class="mg-table"><thead><tr><th>Ученик</th><th>${metric==='average'?'Средний балл':'Посещаемость'}</th></tr></thead><tbody>${R.rank(g.student,metric).map(s=>`<tr><td>${esc(s.name)}</td><td>${display(s[metric])}</td></tr>`).join('')}</tbody></table></div>`)
}
function groupDetails(id,g){
 if(g.subjectId||g.teacherId)return {subject:catName(id,'subjects',g.subjectId),teacher:teacherName(id,g.teacherId)};
 const ls=referencedLessons(id,'groupId',g.id),subject=[...new Set(ls.map(l=>catName(id,'subjects',l.subjectId)).filter(x=>x!=='—'))].join(', '),teacher=[...new Set(ls.map(l=>teacherName(id,l.teacherId)).filter(x=>x!=='—'))].join(', ');
 return {subject,teacher}
}
function groupsBody(){
 const id=context.id,rows=cat(id).groups.filter(g=>rowFilter(g,'sg')).map(g=>{const a=groupDetails(id,g);return {id:g.id,cells:[g.name,className(id,g.classId),a.subject,a.teacher],open:'group-open',edit:'group-form',remove:'group-delete'}}).filter(r=>searchMatch(...r.cells));
 return search('Поиск','',allowed('create')?button('group-form','＋ Добавить','','',true):'')+table('groups',['Название подгруппы','Класс','Предмет','Преподаватель'],rows,true)
}
function groupForm(key=''){
 const id=context.id,g=key?by(cat(id).groups,key):null,action=key?'edit':'create';if(!allowed(action)||key&&!g)return;
 const existing=key?referencedLessons(id,'groupId',key):[],single=k=>{const vals=[...new Set(existing.map(l=>l[k]).filter(Boolean))];return vals.length===1?vals[0]:''},base={subjectId:single('subjectId'),teacherId:single('teacherId')};
 modal(key?'Изменить подгруппу':'Добавить подгруппу',fieldInput('name','Название подгруппы',g?.name||'','text',true)+choose('class','Класс',g?.classId||'',cat(id).classes)+choose('subject','Предмет',g?.subjectId??base.subjectId??'',cat(id).subjects,false)+choose('teacher','Преподаватель',g?.teacherId??base.teacherId??'',cat(id).teachers,false),(fd,d)=>{
 const name=String(fd.get('name')||'').trim(),classId=String(fd.get('class')||''),subjectId=String(fd.get('subject')||''),teacherId=String(fd.get('teacher')||'');
 if(!name||!by(cat(id).classes,classId))throw Error('Укажите название и класс.');
 if(cat(id).groups.some(x=>x.id!==key&&x.classId===classId&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Такая подгруппа уже существует.');
 if(g&&classId!==g.classId&&(cat(id).students.some(s=>s.groupId===key)||data(id).memberships.some(x=>x.groupId===key)||existing.length))throw Error('Нельзя изменить класс связанной подгруппы.');
 if(teacherId&&subjectId&&!by(cat(id).teachers,teacherId)?.subjects.includes(subjectId))throw Error('Преподаватель не ведёт выбранный предмет.');
 if(existing.length&&((subjectId&&existing.some(l=>l.subjectId!==subjectId))||(teacherId&&existing.some(l=>l.teacherId!==teacherId))))throw Error('Сначала измените связанные назначения в расписании.');
 writeCatalog(id,d,'groups',{...(g||{id:id+'-group-pp-'+uid()}),name,classId,subjectId,teacherId})
 },action)
}
function groupOpen(key){const id=context.id,g=by(cat(id).groups,key);if(!g)return;const a=groupDetails(id,g);modal(g.name,fieldRows([{label:'Класс',value:className(id,g.classId)},{label:'Предмет',value:a.subject},{label:'Преподаватель',value:a.teacher}])+`<div class="pp-inline-actions">${allowed('edit')?button('group-form','Изменить',key):''}</div>`)}
function groupDelete(key){
 if(!allowed('delete'))return;const id=context.id;
 if(cat(id).students.some(s=>s.passportBaseGroup===key||s.groupId===key)||data(id).memberships.some(x=>x.groupId===key)||referencedLessons(id,'groupId',key).length||catalogBases.get(id)?.groups.some(x=>x.id===key))throw Error('Подгруппа связана с учениками или расписанием.');
 if(confirm('Удалить подгруппу?')){const d=clone(data(id));removeCatalog(d,'groups',key);persist(id,d);repaint()}
}
function membershipRows(id){
 const d=data(id),rows=[];
 for(const s of cat(id).students){
 const overrides=d.memberships.filter(m=>m.studentId===s.id).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
 const base=s.passportBaseGroup;
 if(base&&(!overrides.length||overrides[0].start))rows.push({id:'base:'+s.id,studentId:s.id,groupId:base,start:'',end:overrides.length?A.plus(overrides[0].start,-1):'',source:'sg'});
 for(const m of overrides)rows.push({...m,source:'ailam'})
 }return rows
}
function membersBody(){
 const id=context.id,rows=membershipRows(id).filter(m=>selectedSource(m.source)).map(m=>({id:m.id,cells:[groupName(id,m.groupId)+' · '+className(id,by(cat(id).groups,m.groupId)?.classId),studentName(id,m.studentId),fullDate(m.start),fullDate(m.end)],edit:'member-form',remove:m.source==='ailam'?'member-delete':''})).filter(r=>searchMatch(...r.cells));
 return search('Поиск','',allowed('create')?button('member-form','＋ Добавить','','',true):'')+table('members',['Подгруппа','Ученик','Начало','Окончание'],rows,true)
}
function preservePastRoster(id,old,next,studentIds){
 if(typeof A.lessons!=='function')return;
 const year=A.yearNow(),years=new Set([year]);
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('ailam.school-lessons.v1.'+id+'.')){const y=Number(k.split('.').at(-1));if(Number.isInteger(y))years.add(y)}}
 for(const y of years)for(const l of A.lessons(id,y)){
 if(!l.groupId||!A.past(l))continue;
 for(const sid of studentIds){const st=by(cat(id).students,sid);if(st?.classId===l.classId&&(groupAt(id,st,l.date,old)===l.groupId)!==(groupAt(id,st,l.date,next)===l.groupId))throw Error('Нельзя изменить состав уже проведённого занятия. Укажите будущий период или дату после проведённых уроков.')}
 }
}
function memberForm(key=''){
 const id=context.id,m=key?membershipRows(id).find(x=>x.id===key):null,action=key?'edit':'create';if(!allowed(action)||key&&!m)return;
 const groups=cat(id).groups.map(g=>({...g,name:className(id,g.classId)+' · '+g.name}));
 modal(key?'Изменить состав подгруппы':'Добавить ученика в подгруппу',choose('group','Подгруппа',m?.groupId||'',groups)+choose('student','Ученик',m?.studentId||'',cat(id).students)+dates('start','Начало',m?.start||A.today())+dates('end','Окончание',m?.end||''),(fd,d)=>{
 const groupId=String(fd.get('group')||''),studentId=String(fd.get('student')||''),start=String(fd.get('start')||''),end=String(fd.get('end')||'');
 const g=by(cat(id).groups,groupId),s=by(cat(id).students,studentId);
 if(!g||!s||g.classId!==s.classId)throw Error('Ученик должен относиться к классу выбранной подгруппы.');
 if(start)A.date(start);if(end)A.date(end);if(start&&end&&end<start)throw Error('Окончание не может быть раньше начала.');
 if(d.memberships.some(x=>x.id!==key&&x.studentId===studentId&&(!end||!x.start||x.start<=end)&&(!x.end||!start||x.end>=start)))throw Error('У ученика уже есть подгруппа в указанный период.');
 if(s.passportCreatedOn&&(!start||start<s.passportCreatedOn))throw Error('Начало участия не может быть раньше даты добавления ученика.');d.memberships=d.memberships.filter(x=>x.id!==key);d.memberships.push({id:m?.source==='ailam'?m.id:uid(),groupId,studentId,start,end,passportManual:true});preservePastRoster(id,data(id),d,[...new Set([studentId,m?.studentId].filter(Boolean))])
 },action)
}
function shiftsBody(){
 const id=context.id,y=Number(settings().period),cal=S.read(id,y);
 const rows=cat(id).classes.filter(c=>selectedSource('ailam')&&searchMatch(c.name,String(y))).map(c=>({id:c.id,cells:[c.name,y+' / '+(y+1),cal.classShifts[c.name]||cal.classShifts[c.baseName]||1],edit:'shift-form'}));
 return search('Поиск',`<select id="pp-period" aria-label="Учебный период">${[A.yearNow()-1,A.yearNow(),A.yearNow()+1].map(n=>`<option value="${n}" ${y===n?'selected':''}>${n} / ${n+1}</option>`).join('')}</select>`,allowed('edit')&&S.canEdit(id)?button('shift-form','＋ Добавить','','',true):'')+table('shifts',['Класс','Учебный период','Смена'],rows,true)
}
function shiftForm(key=''){
 if(!allowed('edit')||!S.canEdit(context.id))return;
 const id=context.id,y=Number(settings().period),cal=S.read(id,y),cl=key?by(cat(id).classes,key):null;
 modal('Смена класса',choose('class','Класс',key,cat(id).classes)+fieldRows([{label:'Учебный период',value:y+' / '+(y+1)}])+fieldInput('shift','Смена',cl?(cal.classShifts[cl.name]||cal.classShifts[cl.baseName]||1):1,'text',true,[[1,'1'],[2,'2']]),(fd,d)=>{
 const c=by(cat(id).classes,String(fd.get('class')));if(!c)throw Error('Выберите класс.');
 const shift=Number(fd.get('shift'));if(![1,2].includes(shift))throw Error('Выберите смену.');
 const next=clone(cal);next.classShifts[c.name]=shift;S.save(id,y,next,cal.revision,'Изменена смена класса',c.name+' · '+shift);return false;
 },'edit')
}
function studentsBody(){
 const id=context.id,u=settings();
 const cl=cat(id).classes;
 const rows=cat(id).students.filter(s=>rowFilter(s,'sg')&&(!u.classId||s.classId===u.classId)&&searchMatch(s.name)&&(!u.birthFrom||s.birthDate&&s.birthDate>=u.birthFrom)&&(!u.birthTo||s.birthDate&&s.birthDate<=u.birthTo)).map(s=>({id:s.id,cells:[s.name,s.birthDate||'',className(id,s.classId)],open:'student-open',edit:'student-form'}));
 const extra=`<select id="pp-student-class" aria-label="Класс"><option value="">Все классы</option>${cl.map(c=>`<option value="${esc(c.id)}" ${c.id===u.classId?'selected':''}>${esc(c.name)}</option>`).join('')}</select>${button('advanced','Дополнительные фильтры','',`aria-expanded="${u.advanced}"`)}${button('reset-search','Сбросить')}`;
 return search('ФИО',extra,allowed('create')?button('student-form','Добавить ученика','','',true):'')+(u.advanced?`<div class="pp-tools pp-advanced"><label>Дата рождения с <input type="date" id="pp-birth-from" value="${esc(u.birthFrom)}"></label><label>по <input type="date" id="pp-birth-to" value="${esc(u.birthTo)}"></label></div>`:'')+table('students',['ФИО','Дата рождения','Текущий класс'],rows.map(r=>({...r,cells:[r.cells[0],r.cells[1]?fullDate(r.cells[1]):'',r.cells[2]]})),true)
}
function studentForm(key=''){
 const id=context.id,s=key?by(cat(id).students,key):null,action=key?'edit':'create';if(!allowed(action)||key&&!s)return;
 modal(key?'Редактировать ученика':'Добавить ученика',fieldInput('name','ФИО',s?.name||'','text',true)+dates('birth','Дата рождения',s?.birthDate||'')+choose('class','Текущий класс',s?.classId||settings().classId,cat(id).classes),(fd,d)=>{
 const name=String(fd.get('name')||'').trim(),birthDate=String(fd.get('birth')||''),classId=String(fd.get('class')||'');
 if(!name||!by(cat(id).classes,classId))throw Error('Укажите ФИО и класс.');
 if(birthDate){A.date(birthDate);if(birthDate>A.today())throw Error('Дата рождения не может быть в будущем.')}
 if(s&&classId!==s.classId)throw Error('Перевод существующего ученика требует оформления движения обучающегося.');
 const row={...(s||{id:id+'-student-pp-'+uid(),groupId:'',parentStatus:'Нет контакта',demo:true,passportCreatedOn:A.today()}),name,birthDate,classId,className:className(id,classId)};
 row.groupId=s?.passportBaseGroup??s?.groupId??'';delete row.passportBaseGroup;writeCatalog(id,d,'students',row)
 },action)
}
function studentOpen(key){
 const id=context.id,s=by(cat(id).students,key);if(!s)return;
 modal(s.name,fieldRows([{label:'ФИО',value:s.name},{label:'Дата рождения',value:s.birthDate?fullDate(s.birthDate):''},{label:'Текущий класс',value:className(id,s.classId)}])+`<div class="pp-inline-actions">${allowed('edit')?button('student-form','Редактировать',key):''}</div>`)
}
function representativesBody(){
 const u=settings(),id=context.id,d=data(id),nav=tabs({people:'Родители и законные представители',links:'Связи с представителями'},u.repTab,'rep-tab','pp-third-tabs');
 if(u.repTab==='people')return nav+recordList('representatives',['ФИО представителя','Телефон','Электронная почта','Пол'],d.representatives,x=>[x.name,x.phone,x.email,x.gender],'representative-form');
 const rows=d.links.filter(x=>rowFilter(x)).map(x=>({id:x.id,cells:[studentName(id,x.studentId),by(d.representatives,x.representativeId)?.name,x.relation,x.basis],edit:'link-form',remove:'delete-record:links'})).filter(r=>searchMatch(...r.cells));
 return nav+search('Поиск','',allowed('create')?button('link-form','＋ Добавить','','',true):'')+table('links',['Ученик','Представитель','Вид связи','Основание представительства'],rows,true)
}
function linkForm(key=''){
 const id=context.id,d=data(id),x=key?by(d.links,key):null,action=key?'edit':'create';if(!allowed(action)||key&&!x)return;
 modal('Связь с представителем',choose('student','Ученик',x?.studentId||'',cat(id).students)+choose('representative','Представитель',x?.representativeId||'',d.representatives)+fieldInput('relation','Вид связи',x?.relation||'','text',true)+fieldInput('basis','Основание представительства',x?.basis||''),(fd,next)=>{
 const studentId=String(fd.get('student')||''),representativeId=String(fd.get('representative')||''),relation=String(fd.get('relation')||'').trim(),basis=String(fd.get('basis')||'').trim();
 if(!by(cat(id).students,studentId)||!by(next.representatives,representativeId)||!relation)throw Error('Заполните обязательные поля.');
 if(next.links.some(l=>l.id!==key&&l.studentId===studentId&&l.representativeId===representativeId))throw Error('Такая связь уже существует.');
 next.links=next.links.filter(l=>l.id!==key);next.links.push({id:key||uid(),studentId,representativeId,relation,basis,passportManual:true})
 },action)
}
function documentBody(){return recordList('documents',['Название / основание','Номер документа','Дата документа','Тип'],data(context.id).documents,x=>[x.name,x.number,x.date?fullDate(x.date):'',x.type],'document-form')}
const ROOT='root';
function descendants(rows,id){const out=new Set();let pending=[id];while(pending.length){const p=pending.pop();for(const r of rows.filter(x=>x.parentId===p))if(!out.has(r.id)){out.add(r.id);pending.push(r.id)}}return out}
function validParent(rows,id,parent){return (parent===ROOT||!!by(rows,parent))&&parent!==id&&!descendants(rows,id).has(parent)}
function treeLayout(rows){
 const nodes=[],links=[],w=230,h=112,gap=24,level=163;
 function walk(id,depth,x,visited){
 if(visited.has(id))return {width:w,center:x+w/2};
 const next=new Set([...visited,id]),children=rows.filter(n=>n.parentId===id&&!next.has(n.id)),parts=[];
 let total=0;for(const c of children){const p=walk(c.id,depth+1,x+total,next);parts.push(p);total+=p.width+gap}
 if(parts.length)total-=gap;
 const width=Math.max(w,total),center=x+width/2,y=depth*level+24;
 nodes.push({id,x:center-w/2,y,w,h,depth});for(const p of parts)links.push({x1:center,y1:y+h,x2:p.center,y2:y+level});
 return {width,center}
 }
 const result=walk(ROOT,0,24,new Set());return {nodes,links,width:result.width+48,height:Math.max(...nodes.map(n=>n.y+n.h))+24}
}
function structureBody(){
 const id=context.id,rows=data(id).departments,visible=selectedSource('ailam'),layout=treeLayout(visible?rows:[]),lead=person(id,org(id).head);
 if(!visible)return empty('Нет данных по выбранным источникам');
 return `<section class="pp-structure"><div id="pp-tree-viewport" class="pp-tree-viewport"><div class="pp-tree-center"><div id="pp-tree-size" style="width:${layout.width*treeZoom}px;height:${layout.height*treeZoom}px"><div id="pp-tree-stage" style="width:${layout.width}px;height:${layout.height}px;transform:scale(${treeZoom})" data-width="${layout.width}" data-height="${layout.height}"><svg class="pp-tree-links" width="${layout.width}" height="${layout.height}" aria-hidden="true">${layout.links.map(l=>`<path d="M${l.x1} ${l.y1} V${(l.y1+l.y2)/2} H${l.x2} V${l.y2}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`).join('')}</svg>${layout.nodes.map(n=>{
 const root=n.id===ROOT,r=root?null:by(rows,n.id),p=root?lead:person(id,r.headId);
 return `<article class="pp-tree-node ${root?'pp-tree-root':''}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px"><div><strong>${esc(root?'Руководство':r.name)}</strong><span>${esc(p?.name||'Не назначен')}</span><small>${esc(root?p?.title||'Руководитель':r.description||p?.title||'')}</small></div><footer>${allowed('create')?button('department-add','＋',n.id,'title="Добавить подразделение" aria-label="Добавить подразделение"'):''}${button('department-open','ⓘ',n.id,'title="Открыть карточку" aria-label="Открыть карточку"')}</footer></article>`
 }).join('')}</div></div></div><div class="pp-tree-controls">${button('zoom-out','−','','aria-label="Уменьшить масштаб"')}<span id="pp-zoom-label">${Math.round(treeZoom*100)}%</span>${button('zoom-in','＋','','aria-label="Увеличить масштаб"')}${button('zoom-fit','⛶','','title="Уместить структуру" aria-label="Уместить структуру"')}</div></div></section>`
}
function departmentOpen(key){
 const id=context.id,r=key===ROOT?null:by(data(id).departments,key);if(key!==ROOT&&!r)return;
 const p=person(id,r?r.headId:org(id).head);
 modal(r?.name||'Руководство',fieldRows([{label:'Руководитель',value:p?.name},{label:'Должность',value:p?.title},...(r?[{label:'Подчиняется',value:r.parentId===ROOT?'Руководство':by(data(id).departments,r.parentId)?.name},{label:'Описание',value:r.description}]:[])])+`<div class="pp-inline-actions">${allowed('create')?button('department-add','＋ Добавить подразделение',key):''}${r&&allowed('edit')?button('department-edit','Изменить',key):''}${r&&allowed('delete')?button('department-delete','Удалить',key):''}</div>`)
}
function departmentForm(key,parent=ROOT){
 const id=context.id,rows=data(id).departments,r=key?by(rows,key):null,action=key?'edit':'create';if(!allowed(action)||key&&!r)return;
 const options=[{id:ROOT,name:'Руководство'},...rows.filter(x=>validParent(rows,key,x.id))];
 modal(key?'Изменить подразделение':'Добавить подразделение',fieldInput('name','Наименование подразделения',r?.name||'','text',true)+choose('parent','Подчиняется',r?.parentId||parent,options)+choose('head','Руководитель',r?.headId||'',staff(id),false)+fieldInput('description','Описание',r?.description||'','textarea'),(fd,d)=>{
 const name=String(fd.get('name')||'').trim(),parentId=String(fd.get('parent')||''),headId=String(fd.get('head')||''),description=String(fd.get('description')||'').trim(),nodeId=key||uid();
 if(!name||!validParent(d.departments,nodeId,parentId))throw Error('Нельзя подчинить подразделение самому себе или его потомку.');
 if(headId&&!person(id,headId))throw Error('Выберите сотрудника организации.');
 if(d.departments.some(x=>x.id!==key&&x.parentId===parentId&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Такое подразделение уже существует.');
 d.departments=d.departments.filter(x=>x.id!==key);d.departments.push({id:nodeId,name,parentId,headId,description,passportManual:true})
 },action)
}
function departmentDelete(key){if(!allowed('delete'))return;const d=clone(data(context.id));if(d.departments.some(x=>x.parentId===key))throw Error('Сначала переподчините или удалите вложенные подразделения.');if(confirm('Удалить подразделение?')){d.departments=d.departments.filter(x=>x.id!==key);persist(context.id,d);close();repaint()}}
function zoom(value,center=true){
 treeZoom=Math.max(.35,Math.min(1.75,value));const stage=$('pp-tree-stage'),size=$('pp-tree-size'),viewport=$('pp-tree-viewport'),label=$('pp-zoom-label');if(!stage||!size||!viewport)return;
 const cx=viewport.scrollLeft+viewport.clientWidth/2,cy=viewport.scrollTop+viewport.clientHeight/2,old=Number(stage.style.transform.match(/[\d.]+/)?.[0])||1;
 stage.style.transform=`scale(${treeZoom})`;size.style.width=Number(stage.dataset.width)*treeZoom+'px';size.style.height=Number(stage.dataset.height)*treeZoom+'px';label.textContent=Math.round(treeZoom*100)+'%';
 if(center){viewport.scrollLeft=cx*treeZoom/old-viewport.clientWidth/2;viewport.scrollTop=cy*treeZoom/old-viewport.clientHeight/2}
}
function fit(){const s=$('pp-tree-stage'),v=$('pp-tree-viewport');if(!s||!v)return;zoom(Math.min(1,(v.clientWidth-48)/Number(s.dataset.width),(v.clientHeight-55)/Number(s.dataset.height)),false);v.scrollLeft=(v.scrollWidth-v.clientWidth)/2;v.scrollTop=(v.scrollHeight-v.clientHeight)/2}
function render(id,hooks){
 id=String(id);if(!allowed('view',id))return empty('Цифровой паспорт недоступен.');
 applyOrg(id);if(org(id).type)cat(id);
 context={id,...hooks};referenceMemo.clear();
 const p=hooks.pu;
 if(!org(id).type&&p.tab==='teachers')p.tab='leadership';
 if(p.tab==='assets')p.tab='rooms';
 const visibleCategories=Object.fromEntries(Object.entries(categories).filter(([k])=>!!org(id).type||['basic','structure','staff'].includes(k)).map(([k,v])=>[k,v.name]));
 if(!Object.hasOwn(visibleCategories,parentTab(p.tab)))p.tab='basic';
 if(parentTab(p.tab)==='staff'&&p.tab==='staff')p.tab='leadership';
 if(parentTab(p.tab)==='students'&&p.tab==='students')p.tab='students';
 const primary=parentTab(p.tab),sub=categories[primary].tabs,tab=p.tab;
 let body='';
 try{
 if(primary==='basic')body=infoBody(Object.hasOwn(infoSchema,tab)?tab:'basic');
 else if(primary==='structure')body=structureBody();
 else if(primary==='staff')body=staffBody(tab);
 else if(primary==='classes')body=({classes:classCards,groups:groupsBody,members:membersBody,shifts:shiftsBody}[tab]||classCards)();
 else if(primary==='students')body=({students:studentsBody,representatives:representativesBody,studentdocs:documentBody}[tab]||studentsBody)();
 else if(primary==='assets')body=window.AilamPassportMTB?window.AilamPassportMTB.render(tab,{id,pu:p,button,fieldInput,table,search,settings,searchMatch,rowFilter,fieldRows,modal,close,repaint,allowed}):hooks.assets();
 }catch(e){body=`<p class="pp-error" role="alert">${esc(e.message)}</p>`}
 const html=`<section class="mg-root mg-passport pp-root"><header class="mg-heading"><div><h1>Цифровой паспорт</h1></div><div class="mg-actions">${id!==P.actor().org?button('own-passport','Свой паспорт',P.actor().org):''}${accessView('users')&&P.canAdmin?.()?button('accounts','Учётные записи'):''}${hooks.sourceFilter()}</div></header>${tabs(visibleCategories,primary,'primary-tab','pp-primary-tabs')}${Object.keys(sub).length?tabs(org(id).type||primary!=='staff'?sub:Object.fromEntries(Object.entries(sub).filter(([k])=>k!=='teachers')),tab,'secondary-tab','pp-secondary-tabs'):''}${body}</section>`;
 if(primary==='structure'&&treeFocus!==id){treeFocus=id;requestAnimationFrame(fit)}else if(primary!=='structure')treeFocus='';
 return html
}
function repaint(){if(context&&state.view==='passport')window.AilamPortalUI.main()}
function reportError(err){const box=$('pp-error');if(box&&$('pp-dialog')?.open)box.textContent=err.message;else alert(err.message||'Не удалось выполнить действие.')}
function openRecord(id,table,key){
 id=String(id);if(!allowed('view',id))return false;
 // Dashboard links reuse the passport's own cards and registry identifiers.
 const old=context;
 if(!context||context.id!==id||state.view!=='passport'){window.AilamPortalUI.organization(id)}
 if(!context||context.id!==id)return false;
 if(table==='classes'){classStudents(key);return true}
 if(table==='students'){studentOpen(key);return true}
 if(table==='teachers'){context.pu.tab='teachers';context.pu.query='';repaint();const t=by(cat(id).teachers,key);if(t){modal(t.name,fieldRows([{label:'Предметы',value:subjects(id,t.subjects)},{label:'Нагрузка, ч/нед.',value:t.contractHours}]));return true}}
 if(old)context=old;return false
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-pp]');if(!b||b.disabled||!context)return;
 if(document.body.classList.contains('ailam-inspect'))return;
 const k=b.dataset.pp,v=b.dataset.ppValue||'',p=context.pu,id=context.id,u=settings();
 try{
 if(k==='close'){close();return}
 if(!allowed('view',id))return;
 if(k==='primary-tab'){p.tab=initialTab(v);p.query='';p.highlight='';p.pp=null;close();repaint();return}
 if(k==='secondary-tab'){p.tab=v;p.query='';p.highlight='';u.page={};if(v!=='students')u.classId='';close();repaint();return}
 if(k==='own-passport'){close();window.AilamPortalUI.organization(v);return}
 if(k==='accounts'){if(accessView('users')&&P.canAdmin?.())window.AilamPortalUI.navigate('users');return}
 if(k.startsWith('mtb-')){if(parentTab(p.tab)==='assets'&&state.view==='passport')window.AilamPassportMTB?.handle(k,v);return}
 if(k==='info-edit')editInfo(v);
 else if(k==='founder-form')recordForm('founders',v);
 else if(k==='representative-form')recordForm('representatives',v);
 else if(k==='document-form')recordForm('documents',v);
 else if(k.startsWith('delete-record:'))deleteRecord(k.slice(14),v);
 else if(k.startsWith('record-open:'))recordOpen(k.slice(12),v);
 else if(k==='staff-open')staffOpen(v);
 else if(k==='staff-form')staffForm(v);
 else if(k==='staff-remove'){if(allowed('delete')&&confirm('Удалить назначение?')){const d=clone(data(id));d.appointments=d.appointments.filter(x=>x.id!==v);persist(id,d);close();repaint()}}
 else if(k==='class-form')classForm(v);
 else if(k==='class-delete')classDelete(v);
 else if(k==='class-students')classStudents(v);
 else if(k==='class-score')classMetric(v,'average');
 else if(k==='class-attendance')classMetric(v,'attendance');
 else if(k==='class-schedule'){if(accessView('lms-schedule')){const x=document.createElement('button');x.dataset.p='class-schedule';x.dataset.id=id+'|'+v;document.body.append(x);try{x.click()}finally{x.remove()}}}
 else if(k==='group-open')groupOpen(v);
 else if(k==='group-form')groupForm(v);
 else if(k==='group-delete')groupDelete(v);
 else if(k==='member-form')memberForm(v);
 else if(k==='member-delete'){if(allowed('delete')&&confirm('Удалить запись о составе подгруппы?')){const d=clone(data(id)),m=by(d.memberships,v);if(!m)return;d.memberships=d.memberships.filter(x=>x.id!==v);preservePastRoster(id,data(id),d,[m.studentId]);persist(id,d);repaint()}}
 else if(k==='shift-form')shiftForm(v);
 else if(k==='student-open')studentOpen(v);
 else if(k==='student-form')studentForm(v);
 else if(k==='link-form')linkForm(v);
 else if(k==='department-open')departmentOpen(v);
 else if(k==='department-add')departmentForm('',v);
 else if(k==='department-edit')departmentForm(v);
 else if(k==='department-delete')departmentDelete(v);
 else if(k==='zoom-in')zoom(treeZoom+.15);
 else if(k==='zoom-out')zoom(treeZoom-.15);
 else if(k==='zoom-fit')fit();
 else if(k==='rep-tab'){u.repTab=v;p.query='';u.page={};repaint()}
 else if(k==='advanced'){u.advanced=!u.advanced;repaint()}
 else if(k==='reset-search'){p.query='';u.classId='';u.birthFrom='';u.birthTo='';u.page={};repaint()}
 else if(k==='page'){const [table,n]=v.split('|');u.page[table]=Number(n);repaint()}
 else if(k==='sort'){const [table,i]=v.split('|'),idx=Number(i),prev=u.sort[table];u.sort[table]={index:idx,dir:prev?.index===idx&&prev.dir==='asc'?'desc':'asc'};u.page[table]=1;repaint()}
 }catch(err){reportError(err)}
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='pp-form')return;e.preventDefault();
 const s=dialogSession;if(!s)return;
 try{if(!context||s.id!==context.id||s.actor!==P.actor()?.id||!allowed(s.action)||s.revision!==data(s.id).revision)throw Error('Контекст изменился. Откройте форму заново.');
 const next=clone(data(s.id));const saved=s.save(new FormData(e.target),next);if(saved!==false)persist(s.id,next);close();repaint()
 }catch(err){reportError(err)}
});
document.addEventListener('input',e=>{if(e.target.id!=='pp-search'||!context)return;context.pu.query=e.target.value;settings().page={};const pos=e.target.selectionStart;repaint();const input=$('pp-search');input?.focus();try{input?.setSelectionRange(pos,pos)}catch{}});
document.addEventListener('change',e=>{if(!context)return;if(parentTab(context.pu.tab)==='assets'&&state.view==='passport'&&window.AilamPassportMTB?.change(e.target))return;const fields={'pp-period':'period','pp-student-class':'classId','pp-birth-from':'birthFrom','pp-birth-to':'birthTo'},key=fields[e.target.id];if(key){settings()[key]=e.target.value;settings().page={};repaint()}});
document.addEventListener('pointerdown',e=>{const v=e.target.closest?.('#pp-tree-viewport');if(!v||e.target.closest('button,.pp-tree-node,.pp-tree-controls')||e.button!==0)return;pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:v.scrollLeft,top:v.scrollTop};v.setPointerCapture?.(e.pointerId);v.classList.add('pp-panning')});
document.addEventListener('pointermove',e=>{const v=$('pp-tree-viewport');if(!v||!pan||e.pointerId!==pan.id)return;v.scrollLeft=pan.left+pan.x-e.clientX;v.scrollTop=pan.top+pan.y-e.clientY});
for(const k of ['pointerup','pointercancel'])document.addEventListener(k,()=>{pan=null;$('pp-tree-viewport')?.classList.remove('pp-panning')});
let lastActor='';
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||!e.data?.ailam||e.data.kind!=='presentation')return;releaseViews=Array.isArray(e.data.releaseViews)?e.data.releaseViews:null;const next=e.data.actor+'|'+e.data.releaseId;if(lastActor!==next){lastActor=next;close()}});
for(const id of Object.keys(D.orgs))applyOrg(id);
window.AilamPassport={render,openRecord,hydrateCatalog,seedCatalog,groupAt,fieldsFor,missingFields,completion,treeLayout,validParent,data,revision:id=>data(id).revision};
})();
