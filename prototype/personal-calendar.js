(function personalCalendar(){
'use strict';
const P=window.AilamPortal,A=P.A,D=P.D,C=window.AilamWorkflow.core;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES={lesson:'Уроки',course:'Дополнительные занятия',event:'События',meeting:'Конференции',document:'Канцелярия',assignment:'Поручения',task:'Задачи',procurement:'Закупки'};
const MODULE={lesson:'lms-schedule',course:'courses',event:'events',meeting:'conferences',document:'documents',assignment:'tasks',task:'worktasks',procurement:'procurement'};
const DEADLINES=['document','assignment','task','procurement'];
const ui={context:'',date:'',mode:'grid',span:'month',kinds:new Set(Object.keys(TYPES)),completed:false,query:'',scope:'',notice:'',filtersOpen:false};
let releaseViews=null,releaseId='standalone',permissionsSignature='',lastEntries=[],timer=0;
const dateOnly=v=>{if(typeof v!=='string')return '';const iso=v.match(/^\d{4}-\d{2}-\d{2}(?=$|T| )/)?.[0],parts=v.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);const d=iso||(parts?parts[3]+'-'+parts[2]+'-'+parts[1]:'');try{A.date(d);return d}catch{return ''}};
const today=()=>A.today();
const dayText=(d,full=false)=>new Date(d+'T12:00:00Z').toLocaleDateString('ru-RU',full?{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}:{day:'numeric',month:'short',timeZone:'UTC'});
const monthText=d=>new Date(d.slice(0,7)+'-01T12:00:00Z').toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
const monthShift=(d,n)=>{const t=A.date(d.slice(0,7)+'-01');t.setUTCMonth(t.getUTCMonth()+n);return t.toISOString().slice(0,10)};
const monday=d=>A.plus(d,-((A.date(d).getUTCDay()+6)%7));
const yearOf=d=>Number(d.slice(0,4))-(d.slice(5,7)<'09'?1:0);
const own=(o,k)=>!!o&&Object.hasOwn(o,k);
const orgName=id=>D.orgs[id]?.short||D.orgs[id]?.name||'';
function access(kind){
 let mod=MODULE[kind];if(kind==='lesson'&&P.student())mod='my-schedule';if(!mod)return false;
 return P.allowed(mod)&&window.AilamPreviewPermissions?.allowed(mod,'view')!==false&&(!Array.isArray(releaseViews)||releaseViews.includes(mod));
}
function closedAssignment(t){return C.taskClosed(t)}
function doneStatus(s){return ['Исполнено','Не исполнено','Принято','Готово','Завершено','Завершена','Отменено','Отменена'].includes(s)}
function buildDeadlines(p,src){
 const entries=[],id=p.id;
 const add=(kind,ref,variant,due,title,role,status,done=false,extra={})=>{
 const d=dateOnly(due);
 entries.push({key:kind+':'+String(ref)+':'+variant,kind,ref:String(ref),date:d,endDate:d,start:'',end:'',title:String(title||'Без названия'),sub:role,status:String(status||''),done:!!done,deadline:true,...extra});
 };
 for(const r of src.docs||[]){
 if(!src.visibleOrg(r.orgId))continue;
 const done=src.docFinished(r),prepared=r.preparedBy===id,assigned=r.executorId===id,approval=src.activeApprover(r),queue=src.documentQueue(r);
 const awareness=(r.awareness||[]).some(a=>a.id===id&&!a.at);
 const actions=[];
 if(approval)actions.push('Согласовать документ');
 if(awareness)actions.push('Ознакомиться с документом');
 if(queue==='register')actions.push('Зарегистрировать документ');
 if(queue==='send')actions.push('Зафиксировать отправку');
 if(queue==='sign')actions.push('Зафиксировать внешнюю подпись');
 if(queue==='rework')actions.push('Доработать документ');
 if(r.dir==='in'&&assigned)actions.push('Подготовить ответ / исполнить');
 if(r.dir==='out'&&(assigned||prepared))actions.push(r.dispatch||r.status==='Направлено'?'Контроль получения ответа':'Подготовить исходящее письмо');
 if(r.dir==='internal'&&assigned)actions.push('Исполнить документ');
 if(actions.length)add('document',r.id,'main',r.due,r.title,[...new Set(actions)].join(' · '),r.status,done,{org:r.orgId,number:r.reg||''});
 for(let i=0;i<(r.resolutions||[]).length;i++){
 const x=r.resolutions[i];if(![x.executorId,x.controllerId].includes(id))continue;
 const linked=x.assignmentId?src.taskById(x.assignmentId):null;
 if(linked&&x.executorId===id&&x.controllerId!==id&&src.assignmentVisible)continue;
 add('document',r.id,'resolution-'+i,x.due,x.text||r.title,id===x.controllerId?'Контроль исполнения резолюции':'Исполнить резолюцию',linked?.status||r.status,done||!!linked&&closedAssignment(linked),{org:r.orgId,number:r.reg||'',parentTitle:r.title});
 }
 for(const q of r.appeal?.questions||[]){
 if(q.executorId!==id&&!(q.coexecutors||[]).includes(id))continue;
 const covered=src.questionCovered(r,q);
 add('document',r.id,'question-'+q.id,q.due,q.title,'Подготовить результат по вопросу обращения',covered?'Ответ направлен':q.outcome?'Результат подготовлен':'В работе',done||covered,{org:r.orgId,number:r.reg||'',parentTitle:r.title});
 }
 }
 for(const t of src.assignments||[]){
 const stage=t.stageMode?(t.stages||[]).find(s=>!s.done):null;
 const member=stage?.members?.find(m=>m.executorId===id&&!m.completedAt);
 const assigned=t.stageMode?!!member:t.executorId===id;
 const author=t.authorId===id;
 if(author||assigned){
 let desc=author?(t.status==='На проверке'?'Проверить и принять результат':'Контроль поручения'):'Исполнить поручение';
 if(member&&stage?.title)desc+=' · '+stage.title;
 add('assignment',t.id,'main',member?.due||stage?.due||t.due,t.title,desc,t.status,closedAssignment(t),{number:'ПР-'+t.id,org:p.org});
 }
 for(const x of t.executions||[]){
 const sameOrg=String(x.orgId)===String(p.org),worker=sameOrg&&x.executorId===id;
 const manager=sameOrg&&D.people[x.executorId]?.manager===id;
 if(!author&&!worker&&!manager)continue;
 if(author&&!src.visibleOrg(x.orgId))continue;
 const desc=(author?(x.status==='На проверке'?'Принять исполнение учреждения':'Контроль исполнения учреждения'):worker?'Исполнить поручение учреждения':'Контроль исполнения сотрудником')+' · '+(x.orgName||orgName(x.orgId));
 add('assignment',t.id,'execution-'+x.orgId,x.due,t.title,desc,x.status,closedAssignment(t)||doneStatus(x.status),{org:x.orgId,number:'ПР-'+t.id,executionOrg:x.orgId});
 }
 }
 for(const t of src.tasks||[]){
 if(![t.requesterId,t.executorId].includes(id))continue;
 add('task',t.id,'main',t.dueISO||t.due,t.name,t.executorId===id?'Выполнить задачу':'Контроль задачи',t.status,t.status==='Готово',{org:p.org,number:'ЗД-'+String(t.id).replace(/^wt-?/,'')});
 }
 for(const b of src.procurement||[]){
 if(b.owner!==id||!src.visibleOrg(b.org))continue;
 add('procurement',b.id,'main',b.due,b.title,'Срок по закупке',b.status,b.status==='Завершена',{org:b.org});
 }
 return entries;
}
function collect(start,end){
 const p=P.actor();if(!p)return {entries:[],errors:[]};
 const out=[],errors=[];
 function attempt(name,fn){try{fn()}catch(e){errors.push(name+': '+String(e?.message||e))}}
 const dated=(kind,ref,date,title,extra={})=>{const d=dateOnly(date),last=dateOnly(extra.endDate)||d;if(d&&last>=start&&d<=end)out.push({kind,key:kind+':'+String(ref)+':'+d,ref:String(ref),title:String(title||'Без названия'),date:d,endDate:last,deadline:false,done:false,...extra})};
 if(access('lesson')&&D.orgs[p.org]?.type)attempt('Расписание',()=>{
 const cat=A.catalog(p.org),teachers=cat.teachers.filter(t=>t.personId===p.id).map(t=>t.id);
 const student=P.student()?P.ownStudent():null;
 if(!teachers.length&&!student)return;
 for(let y=yearOf(start);y<=yearOf(end);y++){
 for(const l of P.lessons(p.org,y)){
 if(l.date<start||l.date>end||l.cancelled||l.status==='Отменён'||l.status==='Отменено')continue;
 if(student?!A.roster(l).some(s=>s.id===student.id):!teachers.includes(l.teacherId))continue;
 const name=cat.subjects.find(s=>s.id===l.subjectId)?.name||'Урок',cls=cat.classes.find(c=>c.id===l.classId)?.name||'';
 dated('lesson',l.id,l.date,name,{year:y,org:p.org,start:l.start,end:l.end,sub:[cls,l.room?'Каб. '+l.room:''].filter(Boolean).join(' · '),status:l.topic||'',done:A.past(l)});
 }
 }
 });
 if(access('course'))attempt('Дополнительные занятия',()=>{
 for(const course of P.courses().filter(c=>c.fixed&&c.status==='Опубликован'&&c.org===p.org&&(P.student()?c.students.includes(p.studentId):c.teacher===p.name))){
 for(const d of P.dates(course))dated('course',course.id,d,course.title,{org:course.org,start:course.start,end:course.end,sub:course.format==='online'?'Онлайн-кабинет':'Каб. '+course.room,done:d<today()||d===today()&&course.end<=A.nowTime()});
 }
 });
 if(access('meeting'))attempt('Конференции',()=>{
 for(const m of window.AilamComms.meetings())dated('meeting',m.id,m.date,m.title,{org:m.org,start:m.start,end:m.end,sub:'Видеовстреча',status:m.status,done:['Отменена','Завершена'].includes(m.status),cancelled:m.status==='Отменена'});
 });
 if(access('event'))attempt('События',()=>{
 const E=window.AilamEvents;
 for(const ev of E.load())if(E.visible(ev,p))dated('event',ev.id,ev.date,ev.title,{org:ev.org,start:ev.start,end:ev.end,endDate:dateOnly(ev.endDate)||ev.date,sub:ev.place||ev.type,status:({upcoming:'Предстоит',ongoing:'Идёт',past:'Завершено',cancelled:'Отменено'})[E.statusOf(ev)],done:['past','cancelled'].includes(E.statusOf(ev)),cancelled:ev.cancelled});
 });
 if(!P.student()&&C.service())attempt('Сроки исполнения',()=>{
 const O=window.AilamOffice,B=window.AilamCitizens;
 const src={docs:access('document')?C.docs:[],assignments:access('assignment')?state.assignments.map(C.taskMeta):[],tasks:access('task')?window.AilamOperations.tasks:[],procurement:access('procurement')?P.read().procurement:[],visibleOrg:P.visibleOrg,assignmentVisible:access('assignment'),taskById:C.task,docFinished:r=>O.finished(r),activeApprover:r=>C.activeApprover(r),questionCovered:(r,q)=>B?.isCase(r)&&B.covered(r).has(q.id),documentQueue:r=>{if(!O||O.finished(r))return '';for(const k of ['rework','register'])if(O.queueMatch(r,k))return k;if(C.canEdit(r)&&O.pendingSignature(r))return 'sign';return O.queueMatch(r,'send')?'send':''}};
 out.push(...buildDeadlines(p,src));
 });
 const unique=new Map(out.map(x=>[x.key,x]));
 return {entries:[...unique.values()].sort(compare),errors};
}
function compare(a,b){return (a.date||'9999-12-31').localeCompare(b.date||'9999-12-31')||(a.deadline?1:0)-(b.deadline?1:0)||String(a.start).localeCompare(String(b.start))||a.title.localeCompare(b.title,'ru')}
const overdue=e=>e.deadline&&!e.done&&!!e.date&&e.date<today();
const onDay=(e,d)=>!!e.date&&e.date<=d&&e.endDate>=d;
function daysFor(date,mode){
 if(mode==='day')return [date];const first=date.slice(0,7)+'-01',start=mode==='week'?monday(date):monday(first);
 const last=A.plus(monthShift(first,1),-1);
 const count=mode==='week'?7:Math.ceil((Math.round((A.date(last)-A.date(start))/86400000)+1)/7)*7;
 return Array.from({length:count},(_,i)=>A.plus(start,i));
}
function button(action,label,value='',attrs=''){return `<button type="button" class="button secondary pc-button" data-pcal="${action}" data-pcal-value="${esc(value)}" ${attrs}>${label}</button>`}
function label(e,d){
 if(e.deadline)return 'До '+dayText(e.date);
 if(!e.start)return 'Весь день';
 if(e.date!==e.endDate)return dayText(e.date)+' '+e.start+' — '+dayText(e.endDate)+' '+e.end;
 return e.start+'–'+e.end;
}
function entry(e,mini=false){
 const cls='pc-item pc-'+e.kind+(overdue(e)?' pc-late':'')+(e.cancelled?' pc-cancelled':'')+(e.done?' pc-done':'');
 return `<button type="button" class="${cls}${mini?' pc-mini':''}" data-pcal="open" data-pcal-value="${esc(e.key)}" title="${esc((e.deadline?'Срок · ':'')+e.title)}"><span class="pc-dot" aria-hidden="true"></span><span class="pc-item-body"><small>${esc(e.deadline?(e.date?label(e):'Без срока'):label(e))}${overdue(e)?' · Просрочено':''}</small><strong>${esc(e.title)}</strong>${mini?'':`<span>${esc([TYPES[e.kind],e.number,e.sub,orgName(e.org)].filter(Boolean).join(' · '))}</span>${e.status?`<span class="pc-item-status">${esc(e.status)}</span>`:''}`}</span></button>`
}
function allowedList(rows){const q=ui.query.toLowerCase().trim();return rows.filter(e=>ui.kinds.has(e.kind)&&(ui.completed||!e.done||!e.deadline&&!e.cancelled)&&(!q||[e.title,e.sub,e.number,e.parentTitle].filter(Boolean).join(' ').toLowerCase().includes(q)))}
function calendarGrid(days,rows){
 return `<div class="pc-grid-shell"><div class="pc-weekdays">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')}</div><div class="pc-grid ${ui.span==='week'?'pc-week':''}">${days.map(d=>{
 const items=rows.filter(e=>onDay(e,d)),shown=items.slice(0,ui.span==='week'?8:3);
 return `<div class="pc-day ${d===ui.date?'pc-selected':''} ${d===today()?'pc-today':''} ${d.slice(0,7)!==ui.date.slice(0,7)&&ui.mode!=='week'?'pc-other':''}"><button type="button" class="pc-day-head" data-pcal="open-day" data-pcal-value="${d}" aria-pressed="${d===ui.date}"><span>${Number(d.slice(8))}</span><small>${items.length||''}</small></button>${shown.map(e=>entry(e,true)).join('')}${items.length>shown.length?button('open-day','Ещё '+(items.length-shown.length),d):''}</div>`
 }).join('')}</div></div>`
}
function agenda(rows,day){return `<aside class="pc-agenda"><header><strong>${esc(dayText(day,true))}</strong><small>${rows.length} записей</small></header><div>${rows.map(e=>entry(e)).join('')||'<p class="pc-empty">На эту дату нет записей.</p>'}</div></aside>`}
function listView(rows,days){
 const dates=days.filter(d=>rows.some(e=>onDay(e,d)));
 return `<div class="pc-list">${dates.map(d=>`<section class="pc-date-group"><h3>${esc(dayText(d,true))}</h3>${rows.filter(e=>onDay(e,d)).map(e=>entry(e)).join('')}</section>`).join('')||'<p class="pc-empty">Нет записей в выбранном периоде.</p>'}</div>`
}
function render(compact=false){
 const p=P.actor();if(!p)return '';
 const ctx=releaseId+'|'+p.id;
 if(ui.context!==ctx){ui.context=ctx;ui.date=today();ui.mode='grid';ui.span='month';ui.kinds=new Set(Object.keys(TYPES));ui.query='';ui.completed=false;ui.notice='';ui.filtersOpen=false}
 if(compact){const d=today(),data=collect(d,A.plus(d,6)),rows=data.entries.filter(e=>e.date>=d&&e.date<=A.plus(d,6)&&!e.done).slice(0,4);lastEntries=data.entries;return `<div class="pc-compact">${rows.map(e=>entry(e)).join('')||'<p class="pc-empty">На ближайшую неделю нет записей.</p>'}<button type="button" data-p="view" data-id="my-calendar" class="button secondary">Открыть личный календарь</button></div>`}
 const days=daysFor(ui.date,ui.mode==='list'?'month':ui.span),data=collect(days[0],days.at(-1)),rows=allowedList(data.entries);
 lastEntries=data.entries;
 const late=rows.filter(overdue),undated=rows.filter(e=>e.deadline&&!e.date&&!e.done),period=rows.filter(e=>e.date&&e.endDate>=days[0]&&e.date<=days.at(-1));
 const selected=period.filter(e=>onDay(e,ui.date)).sort(compare);
 const available=Object.keys(TYPES).filter(access),todayEntries=days.includes(today())?data.entries:collect(today(),today()).entries;
 return renderCalendarBody(p,days,data,late,undated,period,selected,available,todayEntries);
}
function renderCalendarBody(p,days,data,late,undated,period,selected,available,todayEntries){
 return `<section class="pc-root pc-v9"><header class="pc-heading"><div><h1>Мой календарь</h1><p>${esc(p.name||p.title)} · Московское время</p></div><div class="pc-segment pc-primary-switch">${[['grid','Календарь'],['list','Список']].map(([k,n])=>button('mode',n,k,`aria-pressed="${ui.mode===k}"`)).join('')}</div></header>
 <div class="pc-filterbar pc-v9-tools"><div class="pc-segment">${button('prev','‹','','aria-label="Предыдущий период"')}<strong>${esc(ui.mode==='grid'&&ui.span==='day'?dayText(ui.date,true):ui.mode==='grid'&&ui.span==='week'?dayText(days[0])+' — '+dayText(days.at(-1),true):monthText(ui.date))}</strong>${button('next','›','','aria-label="Следующий период"')}${button('today','Сегодня')}</div>
 ${ui.mode==='grid'?`<div class="pc-segment pc-secondary-switch">${[['month','Месяц'],['week','Неделя'],['day','День']].map(([k,n])=>button('span',n,k,`aria-pressed="${ui.span===k}"`)).join('')}</div>`:''}
 <input id="pc-query" type="search" value="${esc(ui.query)}" placeholder="Поиск записи" aria-label="Поиск по календарю">${button('refresh','Обновить')}</div>
 <div class="pc-inline-meta"><button type="button" class="pc-meta-btn" data-pcal="today">Сегодня · ${todayEntries.filter(e=>onDay(e,today())&&!e.done).length}</button><button type="button" class="pc-meta-btn ${late.length?'pc-meta-warn':''}" data-pcal="jump-late">Просрочено · ${late.length}</button><button type="button" class="pc-meta-btn" data-pcal="jump-undated">Без срока · ${undated.length}</button><label class="pc-check"><input id="pc-completed" type="checkbox" ${ui.completed?'checked':''}> Завершённые и отменённые</label>
 <details class="pc-filters" ${ui.filtersOpen?'open':''}><summary>Источники · ${available.filter(k=>ui.kinds.has(k)).length}/${available.length}</summary><div>${available.map(k=>`<label class="pc-check"><input type="checkbox" data-pcal-kind="${k}" ${ui.kinds.has(k)?'checked':''}><i class="pc-dot pc-${k}"></i>${esc(TYPES[k])}</label>`).join('')||'<p>Нет доступных источников.</p>'}</div></details></div>
 ${ui.notice?`<p class="pc-warning" role="alert">${esc(ui.notice)}</p>`:''}${data.errors.length?`<p class="pc-warning" role="alert">Часть данных недоступна: ${esc(data.errors.join('; '))}</p>`:''}
 ${ui.mode==='list'?listView(period,days):ui.span==='day'?`<div class="pc-day-layout"><div class="pc-day-time"><h2>По времени</h2>${selected.filter(e=>!e.deadline).map(e=>entry(e)).join('')||'<p class="pc-empty">Нет запланированных событий и занятий.</p>'}</div><div class="pc-day-deadlines"><h2>Крайние сроки</h2>${selected.filter(e=>e.deadline).map(e=>entry(e)).join('')||'<p class="pc-empty">Нет обязательств на этот день.</p>'}</div></div>`:calendarGrid(days,period)}
 <details id="pc-late-list" class="pc-deadline-section"><summary>Просроченные обязательства <small>${late.length}</small></summary>${late.map(e=>entry(e)).join('')||'<p class="pc-empty">Просроченных обязательств нет.</p>'}</details>
 <details id="pc-undated-list" class="pc-deadline-section"><summary>Без установленного срока <small>${undated.length}</small></summary>${undated.map(e=>entry(e)).join('')||'<p class="pc-empty">Нет обязательств без срока.</p>'}</details>
 <p class="pc-note">Записи и сроки из доступных модулей. Нажмите на запись, чтобы открыть исходную карточку. Данные демонстрационные.</p></section>`;
}
function repaint(){if(['my-calendar','profile'].includes(state.view)&&window.AilamEntry?.isActive())window.AilamPortalUI.main()}
function open(key){
 const item=lastEntries.find(e=>e.key===key);if(!item||!access(item.kind))return;
 ui.notice='';
 try{
 if(item.kind==='event'){window.AilamEvents.open(item.ref);return}
 if(item.kind==='meeting'){window.AilamCommsUI.openMeeting(item.ref);return}
 if(item.kind==='course'){window.AilamPortalUI.openCourse(item.ref);return}
 if(item.kind==='lesson'){
 if(P.student()){window.AilamPortalUI.openOwnLesson(item.ref,item.year);return}const u=window.AilamAcademicUI.state();u.org=item.org;u.year=item.year;window.AilamRecordsUI.lesson(item.ref);return
 }
 if(item.kind==='document'){const r=C.record(item.ref);if(!r||!P.visibleOrg(r.orgId))throw Error('Документ недоступен.');window.AilamOffice.detail(item.ref);return}
 if(item.kind==='assignment'){const t=C.task(item.ref);if(!t)throw Error('Поручение не найдено.');if(item.executionOrg)window.AilamOperations.U.orgId=item.executionOrg;C.taskDetail(item.ref);return}
 if(item.kind==='task'){window.AilamOperations.detail(item.ref);return}
 if(item.kind==='procurement'){const b=document.createElement('button');b.type='button';b.dataset.p='procurement-detail';b.dataset.id=item.ref;document.body.append(b);try{b.click()}finally{b.remove()}return}
 }catch(e){ui.notice=e.message||'Не удалось открыть карточку.';repaint()}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-pcal]');if(!b||b.disabled)return;
 const k=b.dataset.pcal,v=b.dataset.pcalValue;
 if(k==='open'){open(v);return}
 if(k==='jump-late'||k==='jump-undated'){const d=document.getElementById(k==='jump-late'?'pc-late-list':'pc-undated-list');if(d){d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'})}return}
 if(k==='mode'&&['grid','list'].includes(v))ui.mode=v;
 else if(k==='span'&&['month','week','day'].includes(v)){ui.span=v;ui.mode='grid'}
 else if(k==='open-day'&&dateOnly(v)){ui.date=v;ui.span='day';ui.mode='grid'}
 else if(k==='day'&&dateOnly(v))ui.date=v;
 else if(k==='today')ui.date=today();
 else if(k==='prev'||k==='next')ui.date=ui.mode==='grid'&&ui.span==='day'?A.plus(ui.date,k==='prev'?-1:1):ui.mode==='grid'&&ui.span==='week'?A.plus(ui.date,k==='prev'?-7:7):monthShift(ui.date,k==='prev'?-1:1);
 else if(k!=='refresh')return;
 ui.notice='';repaint();
});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='pc-completed'){ui.completed=t.checked;repaint()}else if(own(TYPES,t.dataset?.pcalKind)){if(t.checked)ui.kinds.add(t.dataset.pcalKind);else ui.kinds.delete(t.dataset.pcalKind);repaint()}});
document.addEventListener('input',e=>{if(e.target.id!=='pc-query')return;ui.query=e.target.value;const pos=e.target.selectionStart;repaint();const f=document.getElementById('pc-query');f?.focus();try{f?.setSelectionRange(pos,pos)}catch{}});
document.addEventListener('toggle',e=>{if(e.target.matches?.('.pc-filters'))ui.filtersOpen=e.target.open},true);
document.addEventListener('close',()=>{if(['my-calendar','profile'].includes(state.view)){clearTimeout(timer);timer=setTimeout(repaint,0)}},true);
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!e.data?.ailam||e.data.kind!=='presentation')return;
 releaseViews=Array.isArray(e.data.releaseViews)?e.data.releaseViews:null;const signature=JSON.stringify([e.data.releaseId,e.data.actor,e.data.scope,releaseViews,e.data.rightsByView]);releaseId=String(e.data.releaseId||'standalone');
 if(signature!==permissionsSignature){permissionsSignature=signature;if(state.view==='my-calendar'){clearTimeout(timer);timer=setTimeout(repaint,0)}}
});
window.AilamPersonalCalendar={render,collect,buildDeadlines,daysFor,dateOnly,overdue};
})();
