(function eventModule(){
'use strict';
const P=window.AilamPortal,D=P.D,A=P.A;
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES=['Собрание','Концерт','Экскурсия','Лекция','Праздник','Внеурочное мероприятие','Другое'];
const AUDIENCE={all:'Все пользователи выбранных организаций',roles:'Группы должностей',students:'Обучающиеся',parents:'Родители / законные представители',classes:'Классы / группы'};
const ROLE_NAMES={minister:'Министр',deputy:'Заместитель руководителя','department-head':'Руководитель подразделения','ministry-specialist':'Специалист министерства','education-head':'Руководитель УО','education-specialist':'Специалист УО','school-director':'Руководитель учреждения','school-deputy':'Заместитель директора',teacher:'Педагог',office:'Канцелярия','school-employee':'Специалист учреждения',admin:'Администратор'};
const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const ui={mode:'calendar',month:'',selected:'',query:'',type:'',status:'all',audience:'',mine:false,context:''};
let releaseId='standalone',targetActor='',configuredRights={},records=null,loadedKey='',loadError='',activeDialog=null,coverEditor=null;
const coverUI=window.AilamEventCover;
function disposeCover(){coverEditor?.dispose();coverEditor=null}
const key=()=>`ailam.events.v1.${releaseId}`;
const today=()=>A.today();
const monthOf=d=>d.slice(0,7);
const firstDay=m=>m+'-01';
const addDays=(d,n)=>{let t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const monthMove=(m,n)=>{let t=new Date(firstDay(m)+'T12:00:00Z');t.setUTCMonth(t.getUTCMonth()+n);return monthOf(t.toISOString())};
const dateText=(d,full=false)=>new Date(d+'T12:00:00Z').toLocaleDateString('ru-RU',full?{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}:{day:'numeric',month:'short',timeZone:'UTC'});
const monthText=m=>new Date(firstDay(m)+'T12:00:00Z').toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
const orgName=id=>D.orgs[id]?.short||D.orgs[id]?.name||id;
const personName=id=>D.people[id]?.title||'Организатор';
const actor=()=>P.actor();
const actionValue=k=>actor()?.id===targetActor?configuredRights[k]:null;
const baseAllowed=k=>window.AilamPreviewPermissions?.allowed('events',k)!==false&&actionValue(k)!==false;
const allowedView=()=>!!actor()&&P.allowed('events')&&baseAllowed('view');
const canCreate=()=>allowedView()&&!P.student()&&actor().role!=='parent'&&baseAllowed('create')&&(actionValue('create')===true||P.canEdit(actor().org));
function canManage(event,action){
 const p=actor();return !!p&&!P.student()&&p.role!=='parent'&&allowedView()&&baseAllowed(action)&&canSee(event,p)&&event.org===p.org&&(event.author===p.id||p.lead||actionValue(action)===true);
}
function classRows(orgs){
 return orgs.filter(id=>D.orgs[id]?.type).flatMap(id=>{try{return A.catalog(id).classes.map(c=>({id:c.id,name:c.name,org:id}))}catch{return []}});
}
function roleRows(orgs){
 const keys=[...new Set(Object.values(D.people).filter(p=>orgs.includes(p.org)&&!['student','parent'].includes(p.role)).map(p=>p.role))];
 return keys.map(k=>[k,ROLE_NAMES[k]||Object.values(D.people).find(p=>p.role===k)?.title||k]);
}
function visible(event,p=actor()){
 if(!p||!event)return false;
 if(event.author===p.id)return true;
 if((event.excludedInvitees||[]).includes(p.id))return false;
 if(!event.audience.orgs.includes(p.org))return false;
 const a=event.audience;
 if(a.kind==='all')return true;
 if(a.kind==='roles')return a.roles.includes(p.role);
 if(a.kind==='students')return p.role==='student';
 if(a.kind==='parents')return p.role==='parent';
 if(a.kind==='classes'&&p.role==='student'){
 try{return a.classes.includes(A.catalog(p.org).students.find(s=>s.id===p.studentId)?.classId)}catch{return false}
 }
 return false;
}
function statusOf(e,now=Date.now()){
 if(e.cancelled)return 'cancelled';
 const start=Date.parse(e.date+'T'+e.start+':00+03:00'),end=Date.parse(e.endDate+'T'+e.end+':00+03:00');
 return now>=end?'past':now>=start?'ongoing':'upcoming';
}
const STATUS={upcoming:'Предстоит',ongoing:'Идёт',past:'Завершено',cancelled:'Отменено'};
function statusBadge(e){const k=statusOf(e);return `<span class="ev-status ev-${k}">${STATUS[k]}</span>`}
function seed(){
 const day=today(),rows=[];
 for(const o of Object.values(D.orgs)){
 const school=!!o.type,head=o.head;if(!head||!D.people[head])continue;
 const row=(n,title,type,offset,time,end,place,kind='all',orgs=[o.id],roles=[],classes=[])=>({id:'demo-'+o.id+'-'+n,org:o.id,author:head,title,type,date:addDays(day,offset),endDate:addDays(day,offset),start:time,end,place,description:'Демонстрационное событие для проверки интерфейса и доступности.',audience:{kind,orgs,roles,classes},cancelled:false,updatedAt:day+'T00:00:00Z'});
 if(school){
 rows.push(row(1,'День открытых дверей','Праздник',2,'10:00','12:00','Актовый зал'),row(2,'Родительское собрание','Собрание',5,'17:00','18:00','Актовый зал','parents'),row(3,'Встреча с приглашённым специалистом','Лекция',8,'14:00','15:00','Конференц-зал','students'),row(4,'Методическая встреча педагогов','Собрание',-3,'15:00','16:00','Кабинет руководителя','roles',[o.id],roleRows([o.id]).map(([k])=>k)));
 const cls=classRows([o.id])[0];if(cls)rows.push(row(5,'Познавательная экскурсия · '+cls.name,'Экскурсия',11,'11:00','13:00','Сбор у входа','classes',[o.id],[],[cls.id]));
 }else{
 const network=o.id==='ministry'?Object.keys(D.orgs):[o.id,...Object.values(D.orgs).filter(x=>x.parent===o.id).map(x=>x.id)];
 rows.push(row(1,'Открытая образовательная лекция','Лекция',3,'11:00','12:30','Конференц-зал','all',network),row(2,'Совещание руководителей учреждений','Собрание',7,'10:00','11:00','Зал совещаний','roles',network,roleRows(network).filter(([k])=>['minister','deputy','education-head','school-director','school-deputy'].includes(k)).map(([k])=>k)));
 }
 }
 return rows;
}
function load(){
 if(records&&loadedKey===key())return records;
 loadedKey=key();loadError='';
 try{const raw=localStorage.getItem(loadedKey);if(raw){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.some(e=>!e.id||!e.audience||!Array.isArray(e.audience.orgs)||!Array.isArray(e.audience.roles)||!Array.isArray(e.audience.classes)))throw Error('Некорректное хранилище');records=parsed}else{records=seed();try{localStorage.setItem(loadedKey,JSON.stringify(records))}catch{loadError='Демо-данные показаны, но браузер не разрешил сохранение.'}}}
 catch{records=seed();loadError='Не удалось прочитать локальные события. Изменения заблокированы до восстановления хранилища.'}
 return records;
}
function persist(next){
 if(loadError.startsWith('Не удалось прочитать'))throw Error(loadError);
 try{localStorage.setItem(key(),JSON.stringify(next))}catch{throw Error('Не удалось сохранить событие. Проверьте локальное хранилище браузера.')}
 records=next;loadedKey=key();loadError='';
}

 // Participation is the assigned audience, not verified attendance. The organiser does not rate their own event.
 function inAudience(ev,p){if(!p||!ev||!ev.audience.orgs.includes(p.org)||(ev.excludedInvitees||[]).includes(p.id))return false;
 const a=ev.audience;if(a.kind==='all')return true;if(a.kind==='roles')return a.roles.includes(p.role);if(a.kind==='students')return p.role==='student';if(a.kind==='parents')return p.role==='parent';
 if(a.kind==='classes'&&p.role==='student'){try{return a.classes.includes(A.catalog(p.org).students.find(s=>s.id===p.studentId)?.classId)}catch{return false}}return false;
 }
 function managementVisible(ev,p=actor()){return !!p&&!P.student()&&!!p.lead&&(P.visibleOrg(ev.org)||ev.audience.orgs.some(id=>P.visibleOrg(id)))}
 function canSee(ev,p=actor()){return visible(ev,p)||managementVisible(ev,p)}
 function ratingSummary(ev){const rows=Object.values(ev.ratings||{}).filter(x=>Number.isInteger(x?.score)&&x.score>=1&&x.score<=5);return {count:rows.length,average:rows.length?rows.reduce((n,x)=>n+x.score,0)/rows.length:null}}
 function audienceCounts(ev,scope=null){
 const a=ev.audience,ids=new Set(a.orgs.map(String).filter(id=>!scope||scope.includes(id)));
 const staff=new Set(),students=new Set(),parents=new Set();
 const wantsStudents=['all','students','classes'].includes(a.kind),wantsParents=['all','parents'].includes(a.kind);
 let studentKnown=true,parentKnown=true;
 for(const id of ids){
 const people=Object.values(D.people).filter(p=>String(p.org)===id&&!(ev.excludedInvitees||[]).includes(p.id));
 for(const p of people){if(p.role==='student'||p.role==='parent')continue;if(a.kind==='all'||a.kind==='roles'&&a.roles.includes(p.role))staff.add(p.id)}
 if(wantsStudents&&D.orgs[id]?.type){try{for(const t of A.catalog(id).students)if((a.kind!=='classes'||a.classes.includes(t.classId))&&!Object.values(D.people).some(p=>p.org===id&&p.studentId===t.id&&(ev.excludedInvitees||[]).includes(p.id)))students.add(id+'|'+t.id)}catch{studentKnown=false}}
 if(wantsParents&&D.orgs[id]?.type){const profiles=people.filter(p=>p.role==='parent');if(!profiles.length)parentKnown=false;else profiles.forEach(p=>parents.add(p.id))}
 }
 return {staff:staff.size,students:studentKnown?students.size:null,parents:parentKnown?parents.size:null};
 }
 function canRate(ev){const p=actor();return allowedView()&&!!p&&p.id!==ev.author&&inAudience(ev,p)&&statusOf(ev)==='past'}
 function feedbackMarkup(ev){const st=ratingSummary(ev),mine=ev.ratings?.[actor()?.id]?.score||0;return `<section class="ev-feedback"><h3>Оценка события</h3><div class="ev-feedback-summary">${st.count?`<strong>${st.average.toLocaleString('ru-RU',{maximumFractionDigits:1})} / 5</strong><span>Оценок: ${st.count}</span>`:'<span>Оценок пока нет</span>'}</div>${canRate(ev)?`<div class="ev-stars" role="group" aria-label="Ваша оценка">${[1,2,3,4,5].map(i=>`<button type="button" class="ev-star ${i<=mine?'selected':''}" data-event-action="rate" data-event-id="${esc(ev.id)}" data-event-score="${i}" aria-label="Оценка ${i} из 5" aria-pressed="${i===mine}">★</button>`).join('')}</div><small>${mine?'Ваша оценка сохранена. Её можно изменить.':'Оцените мероприятие после его завершения.'}</small>`:'<small>Оценивать могут пользователи из аудитории завершённого события, кроме организатора.</small>'}</section>`}
 function rateEvent(id,score){const ev=find(id);if(!ev||!canRate(ev)||!Number.isInteger(score)||score<1||score>5)throw Error('Оценивание недоступно.');const p=actor(),ratings={...(ev.ratings||{}),[p.id]:{score,at:new Date().toISOString()}};persist(load().map(x=>x.id===id?{...x,ratings}:x));repaint();if(state.view==='overview')window.AilamPortalUI.main();showDetails(id)}

function relevant(){if(!allowedView())return [];return load().filter(e=>canSee(e)&&(!window.AilamPortalUI?.ui?.scope||e.audience.orgs.includes(window.AilamPortalUI.ui.scope)||e.org===window.AilamPortalUI.ui.scope))}
function filtered(){const q=ui.query.toLocaleLowerCase('ru').trim();return relevant().filter(e=>(!q||[e.title,e.description,e.place,e.type,orgName(e.org)].join(' ').toLocaleLowerCase('ru').includes(q))&&(!ui.type||e.type===ui.type)&&(!ui.audience||e.audience.kind===ui.audience)&&(ui.status==='all'||(ui.status==='active'?['upcoming','ongoing'].includes(statusOf(e)):statusOf(e)===ui.status))&&(!ui.mine||e.author===actor()?.id)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))}
const option=(pairs,value)=>pairs.map(([k,n])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(n)}</option>`).join('');
const options=(xs,value)=>option(xs.map(x=>[x,x]),value);
const btn=(action,label,id='',cls='secondary',extra='')=>`<button type="button" class="button ${cls}" data-event-action="${action}" data-event-id="${esc(id)}" ${extra}>${label}</button>`;
const audienceText=e=>{const a=e.audience;return a.kind==='roles'?a.roles.map(r=>ROLE_NAMES[r]||r).join(', '):a.kind==='classes'?classRows(a.orgs).filter(c=>a.classes.includes(c.id)).map(c=>c.name+(a.orgs.length>1?' · '+orgName(c.org):'')).join(', '):AUDIENCE[a.kind]||'—'};
const interval=e=>e.date===e.endDate?`${dateText(e.date)} · ${e.start}–${e.end}`:`${dateText(e.date)} ${e.start} — ${dateText(e.endDate)} ${e.end}`;
function calendarDays(month){const first=firstDay(month);const d=new Date(first+'T12:00:00Z');const offset=(d.getUTCDay()+6)%7;const last=addDays(firstDay(monthMove(month,1)),-1);const count=Math.ceil((offset+Number(last.slice(8)))/7)*7;return Array.from({length:count},(_,i)=>addDays(first,i-offset))}
function eventCard(e){return `<button class="ev-agenda-card" data-event-action="open" data-event-id="${esc(e.id)}">${coverUI.imageMarkup(e.cover,'ev-agenda-cover',e.title)}<div class="ev-agenda-time">${esc(e.date===e.endDate?e.start+'–'+e.end:interval(e))}</div><strong>${esc(e.title)}</strong><small>${esc(e.type)} · ${esc(e.place||'Место не указано')}</small><div class="ev-agenda-foot">${statusBadge(e)}<small>${esc(orgName(e.org))}</small></div></button>`}
function calendar(list){
 const days=calendarDays(ui.month),selected=list.filter(e=>e.date<=ui.selected&&e.endDate>=ui.selected);
 return `<div class="ev-calendar-head"><div class="ev-month-controls">${btn('prev','‹','','secondary','aria-label="Предыдущий месяц"')}<h2>${esc(monthText(ui.month))}</h2>${btn('next','›','','secondary','aria-label="Следующий месяц"')}${btn('today','Сегодня')}</div><span class="ev-count">${list.filter(e=>e.date<=days.at(-1)&&e.endDate>=days[0]).length} событий в календаре</span></div>
 <div class="ev-calendar-layout"><section class="ev-calendar" aria-label="Календарь событий"><div class="ev-week">${weekdays.map(d=>`<span>${d}</span>`).join('')}</div><div class="ev-days">${days.map(d=>{
 const events=list.filter(e=>e.date<=d&&e.endDate>=d);
 return `<div class="ev-day ${monthOf(d)!==ui.month?'other-month':''} ${d===ui.selected?'selected':''} ${d===today()?'today':''}"><button type="button" class="ev-day-number" data-event-action="day" data-event-id="${d}" aria-label="${esc(dateText(d,true))}" aria-pressed="${d===ui.selected}"><span>${Number(d.slice(8))}</span></button><div class="ev-day-events">${events.slice(0,3).map(e=>`<button type="button" class="ev-calendar-event ${e.cancelled?'cancelled':''}" data-event-action="open" data-event-id="${esc(e.id)}" title="${esc(e.title+' · '+interval(e))}"><i></i><span>${esc(e.start)} ${esc(e.title)}</span></button>`).join('')}${events.length>3?`<button class="ev-more" data-event-action="day" data-event-id="${d}">+ ещё ${events.length-3}</button>`:''}</div></div>`
 }).join('')}</div></section><aside class="ev-agenda"><header><div><h2>${esc(dateText(ui.selected,true))}</h2><p>${selected.length} событий</p></div>${canCreate()?btn('new','＋',ui.selected,'secondary','aria-label="Создать событие на выбранный день"'):''}</header><div class="ev-agenda-list">${selected.map(eventCard).join('')||'<div class="ev-empty">На эту дату нет доступных событий.</div>'}</div></aside></div>`
}
function listView(list){
 return `<div class="ev-list-title"><span>${list.length} событий</span></div><div class="p-table-wrap ev-list"><table class="p-table"><thead><tr><th>Название / тип</th><th>Дата и время (МСК)</th><th>Организатор</th><th>Место</th><th>Аудитория</th><th>Статус</th><th></th></tr></thead><tbody>${list.map(e=>`<tr><td><div class="ev-list-titlecell">${coverUI.imageMarkup(e.cover,'ev-list-cover',e.title)}<div><button class="ev-title-link" data-event-action="open" data-event-id="${esc(e.id)}">${esc(e.title)}</button><small>${esc(e.type)}</small></div></div></td><td>${esc(interval(e))}</td><td>${esc(orgName(e.org))}<small>${esc(personName(e.author))}</small></td><td>${esc(e.place||'—')}</td><td>${esc(audienceText(e))}</td><td>${statusBadge(e)}</td><td>${btn('open','Открыть',e.id)}</td></tr>`).join('')||'<tr><td colspan="7"><div class="ev-empty">Нет событий по выбранным условиям.</div></td></tr>'}</tbody></table></div>`
}
function render(){
 const p=actor();if(!p||!allowedView())return '<div class="p-empty">Модуль недоступен для текущего профиля.</div>';
 const context=releaseId+'|'+p.id;if(ui.context!==context){Object.assign(ui,{context,month:monthOf(today()),selected:today(),query:'',type:'',status:'all',audience:'',mine:false})}
 const list=filtered();
 return `<section id="ev-workspace"><div class="ev-heading"><div><h1>События</h1><p>${esc(D.orgs[p.org]?.name||'')} · Московское время</p></div>${canCreate()?btn('new','＋ Создать событие',ui.selected,'primary'):''}</div><div class="ev-toolbar"><div class="ev-segments">${btn('mode','Календарь','calendar','secondary',`aria-pressed="${ui.mode==='calendar'}"`)}${btn('mode','Список','list','secondary',`aria-pressed="${ui.mode==='list'}"`)}</div><label class="ev-search"><input type="search" id="ev-search" value="${esc(ui.query)}" placeholder="Поиск события" aria-label="Поиск события"></label><select id="ev-type" aria-label="Тип события">${option([['','Все типы'],...TYPES.map(x=>[x,x])],ui.type)}</select><select id="ev-status" aria-label="Статус">${option([['all','Все статусы'],['active','Предстоящие и текущие'],...Object.entries(STATUS)],ui.status)}</select><select id="ev-audience" aria-label="Аудитория">${option([['','Вся аудитория'],...Object.entries(AUDIENCE)],ui.audience)}</select>${!P.student()?`<label class="ev-mine"><input type="checkbox" id="ev-mine" ${ui.mine?'checked':''}> Мои события</label>`:''}${ui.query||ui.type||ui.status!=='all'||ui.audience||ui.mine?btn('clear','Сбросить'):''}</div>${loadError?`<p class="ev-warning">${esc(loadError)}</p>`:''}${ui.mode==='calendar'?calendar(list):listView(list)}<p class="ev-footnote">Демонстрационный режим · события сохраняются в браузере отдельно для каждой версии. Реальные приглашения и уведомления не отправляются.</p></section>`
}
function repaint(){if(window.AilamEntry?.isActive()&&state.view==='events')window.AilamPortalUI.main()}
function dialog(title,body){
 let d=$('ev-dialog');if(!d){d=document.createElement('dialog');d.id='ev-dialog';d.className='p-dialog ev-dialog';document.body.append(d);d.addEventListener('close',()=>{if(!d.open){activeDialog=null;disposeCover()}})}
 d.innerHTML=`<header><div><h2 id="ev-dialog-title">${esc(title)}</h2></div><button type="button" class="button secondary ev-close" data-event-action="close" aria-label="Закрыть">×</button></header><div class="p-dialog-body">${body}</div>`;
 d.setAttribute('aria-labelledby','ev-dialog-title');if(!d.open)d.showModal();
}
function close(){disposeCover();const d=$('ev-dialog');if(d?.open)d.close();activeDialog=null}
function find(id){return allowedView()?load().find(e=>e.id===id&&canSee(e)):undefined}
function showDetails(id){
 const e=find(id);if(!e)return;disposeCover();activeDialog={kind:'detail',id};
 dialog(e.title,`${coverUI.imageMarkup(e.cover,'ev-detail-cover',e.title)}<div class="ev-detail-top">${statusBadge(e)}<span>${esc(e.type)}</span></div><dl class="ev-details"><dt>Дата и время</dt><dd>${esc(interval(e))} · МСК</dd><dt>Место</dt><dd>${esc(e.place||'Не указано')}</dd><dt>Организатор</dt><dd>${esc(orgName(e.org))} · ${esc(personName(e.author))}</dd><dt>Аудитория</dt><dd>${esc(audienceText(e))}</dd><dt>Организации</dt><dd>${esc(e.audience.orgs.map(orgName).join(', '))}</dd></dl>${e.author===actor()?.id&&(e.excludedInvitees||[]).length?`<p class="ev-hint">Не приглашены из-за личных настроек: ${e.excludedInvitees.length} демопрофилей.</p>`:''}<h3>Описание</h3><div class="ev-description">${esc(e.description||'Описание не добавлено')}</div>${feedbackMarkup(e)}<div class="ev-form-actions">${canManage(e,'edit')?btn('edit','Редактировать',e.id)+btn('cancel-event',e.cancelled?'Восстановить':'Отменить событие',e.id):''}${canManage(e,'delete')?btn('delete','Удалить',e.id,'secondary','style="color:#a63a35"'):''}${btn('close','Закрыть')}</div><p id="ev-detail-error" class="ev-error" role="alert"></p>`)
}
function checkboxList(rows,selected,name){return rows.map(([k,n])=>`<label class="ev-check"><input type="checkbox" name="${esc(name)}" value="${esc(k)}" ${selected.includes(k)?'checked':''}><span>${esc(n)}</span></label>`).join('')}
function dynamicAudience(initial={}){
 const f=$('ev-form');if(!f)return;
 const orgs=[...f.querySelectorAll('input[name="orgs"]:checked')].map(e=>e.value),kind=f.elements.audience.value,roles=[...f.querySelectorAll('input[name="roles"]:checked')].map(e=>e.value),classes=[...f.querySelectorAll('input[name="classes"]:checked')].map(e=>e.value);
 let target=$('ev-audience-fields');
 if(kind==='roles')target.innerHTML=`<strong>Выберите должности</strong><div class="ev-checks">${checkboxList(roleRows(orgs),initial.roles||roles,'roles')||'<p class="ev-hint">В выбранных организациях нет демонстрационных должностей.</p>'}</div>`;
 else if(kind==='classes')target.innerHTML=`<strong>Выберите классы / группы</strong><div class="ev-checks">${checkboxList(classRows(orgs).map(c=>[c.id,c.name+' · '+orgName(c.org)]),initial.classes||classes,'classes')||'<p class="ev-hint">Выберите образовательную организацию с классами или группами.</p>'}</div>`;
 else if(kind==='parents')target.innerHTML='<p class="ev-hint">Аудитория сохраняется, но личный кабинет родителя в Rev26 ещё не реализован.</p>';
 else target.innerHTML='';
}
function showForm(id='',day=''){
 const old=id?find(id):null;if(id?(!old||!canManage(old,'edit')):!canCreate())return;
 const p=actor(),orgs=P.scope(),d=day||ui.selected||today(),e=old||{title:'',type:TYPES[0],date:d,endDate:d,start:'10:00',end:'11:00',place:'',description:'',audience:{kind:'all',orgs:[p.org],roles:[],classes:[]}};
 disposeCover();const session=activeDialog={kind:'form',id,releaseId,actor:p.id};
 dialog(id?'Редактировать событие':'Создать событие',`<form id="ev-form"><div class="ev-form-grid"><label class="ev-field ev-full"><span>Название *</span><input name="title" value="${esc(e.title)}" maxlength="160" required placeholder="Название события"></label><label class="ev-field"><span>Тип *</span><select name="type">${options(TYPES,e.type)}</select></label><label class="ev-field"><span>Место *</span><input name="place" value="${esc(e.place)}" required maxlength="160" placeholder="Адрес, кабинет или зал"></label><label class="ev-field"><span>Дата начала *</span><input type="date" name="date" value="${esc(e.date)}" required></label><label class="ev-field"><span>Время начала *</span><input type="time" name="start" value="${esc(e.start)}" required></label><label class="ev-field"><span>Дата окончания *</span><input type="date" name="endDate" value="${esc(e.endDate)}" required></label><label class="ev-field"><span>Время окончания *</span><input type="time" name="end" value="${esc(e.end)}" required></label><label class="ev-field ev-full"><span>Описание</span><textarea name="description" rows="3" maxlength="4000" placeholder="Что будет происходить">${esc(e.description)}</textarea></label></div>${coverUI.markup()}<div class="ev-form-audience"><h3>Кому доступно событие</h3><details ${orgs.length>1?'open':''}><summary>Организации (${orgs.length})</summary><div class="ev-checks">${checkboxList(orgs.map(id=>[id,D.orgs[id]?.name||id]),e.audience.orgs,'orgs')}</div></details><label class="ev-field"><span>Аудитория *</span><select name="audience">${option(Object.entries(AUDIENCE),e.audience.kind)}</select></label><div id="ev-audience-fields"></div></div><p class="ev-hint">Время указано по Москве. Событие увидят выбранные пользователи и организатор. Данные хранятся локально. При использовании ИИ внешнему сервису передаётся только подтверждённый запрос.</p><p id="ev-form-error" class="ev-error" role="alert"></p><div class="ev-form-actions">${btn('close','Отмена')}<button type="submit" class="button primary">${id?'Сохранить изменения':'Создать событие'}</button></div></form>`);
 dynamicAudience(e.audience);
 const f=$('ev-form');coverEditor=coverUI.mount(f,e.cover,()=>activeDialog===session&&session.releaseId===releaseId&&session.actor===actor()?.id&&(id?canManage(find(id)||e,'edit'):canCreate()));f.elements.title.focus();f.elements.date.addEventListener('change',()=>{if(f.elements.endDate.value<f.elements.date.value)f.elements.endDate.value=f.elements.date.value});
}
function validate(data,p=actor()){
 if(data.cover&&!coverUI.validCover(data.cover))throw Error('Некорректная обложка события.');
 if(!p||!data.title||!data.place||!TYPES.includes(data.type))throw Error('Заполните название, тип и место события.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!/^\d{4}-\d{2}-\d{2}$/.test(data.endDate)||!/^\d{2}:\d{2}$/.test(data.start)||!/^\d{2}:\d{2}$/.test(data.end))throw Error('Укажите даты и время.');
 const start=Date.parse(data.date+'T'+data.start+':00+03:00'),end=Date.parse(data.endDate+'T'+data.end+':00+03:00');
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('Окончание события должно быть позже начала.');
 if(!data.audience.orgs.length||data.audience.orgs.some(id=>!P.scope().includes(id)))throw Error('Выберите доступные организации.');
 const a=data.audience;if(!Object.hasOwn(AUDIENCE,a.kind))throw Error('Выберите аудиторию.');
 if(a.kind==='roles'&&(!a.roles.length||a.roles.some(r=>!roleRows(a.orgs).some(([k])=>k===r))))throw Error('Выберите хотя бы одну доступную должность.');
 if(a.kind==='classes'&&(!a.classes.length||a.classes.some(id=>!classRows(a.orgs).some(c=>c.id===id))))throw Error('Выберите хотя бы один доступный класс или группу.');
 if(['students','parents'].includes(a.kind)&&!a.orgs.some(id=>D.orgs[id]?.type))throw Error('Выберите образовательную организацию для этой аудитории.');
 return true;
}
function saveForm(f){
 const session=activeDialog,p=actor();if(!session||session.kind!=='form'||session.releaseId!==releaseId||session.actor!==p?.id)throw Error('Изменился профиль или версия. Откройте форму заново.');
 const old=session.id?find(session.id):null;if(session.id?(!old||!canManage(old,'edit')):!canCreate())throw Error('Нет права на это действие.');
 const fd=new FormData(f),get=k=>String(fd.get(k)||'').trim(),unique=k=>[...new Set(fd.getAll(k).map(String))];
 const kind=get('audience'),a={kind,orgs:unique('orgs'),roles:kind==='roles'?unique('roles'):[],classes:kind==='classes'?unique('classes'):[]};
 const event={...old,id:old?.id||globalThis.crypto?.randomUUID?.()||'event-'+Date.now()+'-'+Math.random().toString(36).slice(2),org:old?.org||p.org,author:old?.author||p.id,title:get('title'),type:get('type'),date:get('date'),endDate:get('endDate'),start:get('start'),end:get('end'),place:get('place'),description:get('description'),cover:coverEditor?coverEditor.getCover():coverUI.validCover(old?.cover),audience:a,cancelled:old?.cancelled||false,updatedAt:new Date().toISOString()};
 validate(event,p);if(window.AilamAccount)event.excludedInvitees=window.AilamAccount.eventExclusions(event,old,inAudience,p.id);const next=load().filter(e=>e.id!==event.id).concat(event);persist(next);ui.month=monthOf(event.date);ui.selected=event.date;close();repaint();showDetails(event.id);
}
function mutation(id,action){
 const event=find(id);if(!event)return;
 try{
 if(action==='delete'){if(!canManage(event,'delete'))throw Error('Удаление запрещено.');if(!confirm('Удалить событие «'+event.title+'»?'))return;persist(load().filter(e=>e.id!==id));close();repaint();return}
 if(!canManage(event,'edit'))throw Error('Редактирование запрещено.');
 persist(load().map(e=>e.id===id?{...e,cancelled:!e.cancelled,updatedAt:new Date().toISOString()}:e));repaint();showDetails(id)
 }catch(e){if($('ev-detail-error'))$('ev-detail-error').textContent=e.message}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-event-action]');if(!b)return;const k=b.dataset.eventAction,id=b.dataset.eventId;
 if(k==='close'){close();return}if(!allowedView())return;
 if(k==='rate'){try{rateEvent(id,Number(b.dataset.eventScore))}catch(err){const box=$('ev-detail-error');if(box)box.textContent=err.message}return}
 if(k==='new')showForm('',id);else if(k==='open')showDetails(id);else if(k==='edit')showForm(id);else if(k==='delete'||k==='cancel-event')mutation(id,k);
 else if(k==='mode'){ui.mode=id==='list'?'list':'calendar';repaint()}
 else if(k==='day'){ui.selected=id;ui.month=monthOf(id);repaint()}
 else if(k==='today'){ui.selected=today();ui.month=monthOf(ui.selected);repaint()}
 else if(k==='prev'||k==='next'){ui.month=monthMove(ui.month,k==='prev'?-1:1);ui.selected=firstDay(ui.month);repaint()}
 else if(k==='clear'){Object.assign(ui,{query:'',type:'',status:'all',audience:'',mine:false});repaint()}
});
document.addEventListener('change',e=>{
 const t=e.target;if(t.closest?.('#ev-form')&&['orgs','audience'].includes(t.name)){dynamicAudience();return}
 const fields={'ev-type':'type','ev-status':'status','ev-audience':'audience','ev-mine':'mine'};if(fields[t.id]){ui[fields[t.id]]=t.id==='ev-mine'?t.checked:t.value;repaint()}
});
document.addEventListener('input',e=>{if(e.target.id!=='ev-search')return;ui.query=e.target.value;const pos=e.target.selectionStart;repaint();const f=$('ev-search');f?.focus();try{f?.setSelectionRange(pos,pos)}catch{}});
document.addEventListener('submit',e=>{if(e.target.id!=='ev-form')return;e.preventDefault();try{saveForm(e.target)}catch(err){const box=$('ev-form-error');if(box)box.textContent=err.message}});
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!e.data?.ailam||e.data.kind!=='presentation')return;
 const d=e.data,newRelease=String(d.releaseId||'standalone'),nextActor=String(d.actor||''),nextRights=d.rightsByView?.events||{};
 const changed=newRelease!==releaseId||nextActor!==targetActor||JSON.stringify(nextRights)!==JSON.stringify(configuredRights);
 if(newRelease!==releaseId||nextActor!==targetActor)close();
 releaseId=newRelease;targetActor=nextActor;configuredRights=nextRights;
 if(changed&&actor()?.id===targetActor&&window.AilamEntry?.isActive()&&state.view==='events')setTimeout(repaint,0);
});
if(!P.studentSections.some(s=>s[2].some(x=>x[0]==='events')))P.studentSections[0][2].push(['events','События']);
window.AilamEvents={render,open:showDetails,visible,canSee,inAudience,ratingSummary,audienceCounts,canRate,statusOf,calendarDays,validate,canCreate,canManage,filtered,load,monthMove,addDays};
})();
