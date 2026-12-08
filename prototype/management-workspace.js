(function managementWorkspace(){
'use strict';
const P=window.AilamPortal,A=P.A,D=P.D,C=window.AilamWorkflow.core;
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>A.today(),orgName=id=>D.orgs[id]?.short||D.orgs[id]?.name||'—',person=id=>D.people[id]?.name||'—';
const fmt=x=>typeof x==='number'?x.toLocaleString('ru-RU'):String(x??'');
const SOURCES={summary:'Сводные',sg:'СГ',ailam:'Айлам',account:'1С',site:'Сайт'};
const tabs={basic:'Основные сведения',structure:'Структура',staff:'Сотрудники',classes:'Классы',students:'Ученики',education:'Образование',assets:'МТБ',docs:'Документы',services:'Доп. услуги',network:'Подведомственные организации'};
let releaseViews=null;
const allowed=m=>!!P.actor()&&P.allowed(m)&&window.AilamPreviewPermissions?.allowed(m,'view')!==false&&(!(typeof state==='object'&&state.view==='overview')||m==='overview'||!Array.isArray(releaseViews)||releaseViews.includes(m));
const blank=v=>v==null||typeof v==='string'&&['','—','не заполнено','нет данных','не указано'].includes(v.trim().toLowerCase());
const F=(id,label,value,source,required=false)=>({id,label,value,source,required});
const field=(id,label,value,source,required=false)=>F(id,label,value,source,required);
const T=(id,title,columns,rows)=>({id,title,columns,rows});
const R=(id,title,cells)=>({id:String(id),title:String(title||''),cells});
const ownStaff=id=>Object.values(D.people).filter(p=>p.org===id&&!['student','parent'].includes(p.role));
const subjectNames=(cat,ids)=>cat.subjects.filter(s=>(ids||[]).includes(s.id)).map(s=>s.name).join(', ');
const dateText=d=>d?String(d).slice(0,10).split('-').reverse().join('.'):'—';
const num=(v,d=0)=>v==null?'—':Number(v).toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
function dataForPassport(id){
 const o=D.orgs[id];if(!o||!P.visibleOrg(id))return null;
 const p=P.actor(),school=!!o.type,cat=school?A.catalog(id):null,data=P.read(),staff=ownStaff(id);
 const main=[
 F('name','Полное наименование',o.name,school?'sg':'ailam',true),F('short','Сокращённое наименование',o.short,school?'sg':'ailam',true),
 F('level','Тип организации',o.type||o.level,school?'sg':'ailam',true),F('parent','Подведомственность',D.orgs[o.parent]?.name,'ailam',!!o.parent),
 F('municipality','Территория',o.municipality,'ailam',school),F('address','Адрес',o.address,'site',true),
 F('head','Руководитель',D.people[o.head]?.name,'ailam',true),F('phone','Телефон',o.phone,'site',true),F('email','Электронная почта',o.email,'site',true),F('website','Официальный сайт',o.website||o.site,'site',true),
 F('inn','ИНН',o.inn,'account',true),F('ogrn','ОГРН',o.ogrn,'account',true),
 ...(school?[F('profile','Образовательный профиль',o.profile,'sg'),F('founded','Год основания',o.founded,'site')]:[])
 ];
 const summary=school?[F('student-count','Обучающихся',cat.students.length,'summary'),F('class-count',o.type==='ОО'?'Классов':'Групп',cat.classes.length,'summary'),F('teacher-count','Педагогов',cat.teachers.length,'summary'),F('rooms-count','Кабинетов',(data.rooms||[]).filter(x=>x.org===id).length,'summary')]:[F('network-count','Подведомственных образовательных организаций',P.visibleEducation().length,'summary'),F('staff-count','Сотрудников в справочнике',staff.length,'summary')];
 const cols=(...xs)=>xs.map(([label,source])=>({label,source}));
 const result={id,name:o.name,school,fields:{basic:[...main,...summary]},tables:{}};
 result.tables.structure=[T('leadership','Руководство и подчинённость',cols(['Должность','ailam'],['ФИО','ailam'],['Непосредственный руководитель','ailam']),staff.map(x=>R(x.id,x.name,[x.title,x.name,person(x.manager)])))];
 const people=staff.filter(x=>!cat?.teachers.some(t=>t.personId===x.id));
 result.tables.staff=[T('employees','Сотрудники организации',cols(['ФИО','ailam'],['Должность','ailam'],['Руководитель','ailam']),people.map(x=>R(x.id,x.name,[x.name,x.title,person(x.manager)])))];
 if(school){
 result.tables.staff.push(T('teachers','Педагоги',cols(['ФИО','sg'],['Предметы','sg'],['Категория','sg'],['Стаж, лет','sg'],['Нагрузка, ч','sg'],['Служебная почта','sg']),cat.teachers.map(t=>R(t.id,t.name,[t.name,subjectNames(cat,t.subjects),t.category,t.experience,t.contractHours,t.email]))));
 result.tables.classes=[T('classes',o.type==='ОО'?'Классы':'Группы',cols(['Класс / группа','sg'],['Кабинет','sg'],['Обучающихся','summary'],['Подгрупп','summary']),cat.classes.map(x=>R(x.id,x.name,[x.name,x.room,cat.students.filter(s=>s.classId===x.id).length,cat.groups.filter(g=>g.classId===x.id).length])))];
 result.tables.students=[T('students','Обучающиеся',cols(['ФИО','sg'],['Класс / группа','sg'],['Подгруппа','sg'],['Контакт представителя','sg']),cat.students.map(x=>R(x.id,x.name,[x.name,x.className,cat.groups.find(g=>g.id===x.groupId)?.name,x.parentStatus])))];
 result.fields.education=[F('education-profile','Профиль',o.profile,'sg'),F('academic-year','Учебный год',A.yearNow()+' / '+(A.yearNow()+1),'sg'),F('subjects','Предметных направлений',cat.subjects.length,'summary')];
 result.tables.education=[T('subjects','Предметы и направления',cols(['Предмет','sg'],['Педагогов','summary']),cat.subjects.map(x=>R(x.id,x.name,[x.name,cat.teachers.filter(t=>t.subjects.includes(x.id)).length]))),T('plans','Учебные планы и рабочие программы',cols(['Наименование','ailam'],['Период','ailam'],['Статус','ailam']), (data.records||[]).filter(x=>x.org===id&&['programs','plans'].includes(x.module)).map(x=>R(x.id,x.title,[x.title,x.period,x.status])))];
 result.tables.assets=[T('resources','Материально-техническая база',cols(['Наименование','ailam'],['Помещение','ailam'],['По учёту','ailam'],['Фактически','ailam'],['Состояние','ailam']), (data.resources||[]).filter(x=>x.org===id).map(x=>R(x.id,x.name,[x.name,x.room,x.count,x.actual,x.status])))];
 result.fields.services=[F('basic-services','Базовые услуги','', 'summary'),F('support-measures','Меры поддержки обучающихся','', 'summary')];
 }
 if(!school){
 result.tables.network=[T('network','Подведомственная сеть',cols(['Организация','ailam'],['Тип','ailam'],['Обучающихся','summary']),P.visibleEducation().map(x=>R(x.id,x.name,[x.name,x.type,A.catalog(x.id).students.length])))];
 }
 result.tables.docs=[T('compliance','Документы и проверки',cols(['Наименование','ailam'],['Реквизиты','ailam'],['Состояние','ailam'],['Примечание','ailam']), (data.compliance||[]).filter(x=>x.org===id).map(x=>R(x.id,x.title,[x.title,x.reference,x.status,x.note])))];
 return result;
}
function missingFields(id){if(window.AilamPassport)return window.AilamPassport.missingFields(id);const p=dataForPassport(id);if(!p)return [];return Object.entries(p.fields).flatMap(([tab,fields])=>fields.filter(f=>blank(f.value)&&(f.required||!['parent','municipality'].includes(f.id))).map(f=>({org:id,tab,field:f.id,label:f.label,source:f.source})))}
const pu={key:'',tab:'basic',sources:new Set(Object.keys(SOURCES)),query:'',pages:{},sort:{},sourceOpen:false,highlight:''};
const du={key:'',section:'all',filters:{},pages:{},rankDim:'class',rankMetric:'average',period:'7',rankPage:1,rankSearch:'',rankSort:'current'};
let release='standalone',permissions='',lastPassport=null,registry=new Map(),tableRegistry=new Map(),refreshTimer=0;
function currentOrg(){const ui=window.AilamPortalUI?.ui;return ui?.scope||P.actor()?.org}
function scopeIds(){const s=window.AilamPortalUI?.ui?.scope;return P.scope().map(String).filter(id=>!s||id===String(s))}
const button=(action,label,val='',extra='')=>`<button type="button" class="button secondary mg-btn" data-mg="${action}" data-mg-value="${esc(val)}" ${extra}>${esc(label)}</button>`;
function sourceFilter(){
 return `<details class="mg-source-menu" ${pu.sourceOpen?'open':''}><summary>Источник <span>${pu.sources.size}/${Object.keys(SOURCES).length}</span> ⌄</summary><div class="mg-source-popover"><strong>Источники сведений</strong>${Object.entries(SOURCES).map(([k,n])=>`<label class="mg-source-option"><input type="checkbox" data-mg-source="${k}" ${pu.sources.has(k)?'checked':''}><span>${n}</span></label>`).join('')}<div class="mg-source-actions">${button('source-all','Все')}${button('source-none','Снять все')}</div></div></details>`
}
function sourceValue(value,source,id=''){return `<span class="mg-field-value${blank(value)?' mg-empty-value':''}" ${id?`id="passport-field-${esc(id)}"`:''} title="Источник в демонстрационной схеме: ${esc(SOURCES[source])}">${blank(value)?'Не заполнено':esc(fmt(value))}</span>`}
function fieldGrid(fields){
 const rows=fields.filter(f=>pu.sources.has(f.source)&&(!pu.query||`${f.label} ${f.value??''}`.toLowerCase().includes(pu.query.toLowerCase())));
 return rows.length?`<dl class="mg-fields">${rows.map(f=>`<div class="mg-field ${pu.highlight===f.id?'mg-highlight':''}"><dt>${esc(f.label)}</dt><dd>${sourceValue(f.value,f.source,f.id)}</dd></div>`).join('')}</dl>`:'<p class="mg-empty">Нет полей по выбранным источникам и поиску.</p>'
}
function passportTable(t){
 const indices=t.columns.map((c,i)=>pu.sources.has(c.source)?i:-1).filter(i=>i>=0);
 if(!indices.length)return '';
 let rows=t.rows.filter(r=>!pu.query||indices.some(i=>fmt(r.cells[i]).toLowerCase().includes(pu.query.toLowerCase())));
 const sort=pu.sort[t.id];if(sort&&indices.includes(sort.i)){rows=[...rows].sort((a,b)=>{const x=a.cells[sort.i],y=b.cells[sort.i];if(blank(x)||blank(y))return blank(x)===blank(y)?0:blank(x)?1:-1;return (typeof x==='number'&&typeof y==='number'?x-y:fmt(x).localeCompare(fmt(y),'ru',{numeric:true}))*(sort.dir==='asc'?1:-1)})}
 const pages=Math.max(1,Math.ceil(rows.length/20)),page=pu.pages[t.id]=Math.max(1,Math.min(pages,pu.pages[t.id]||1));
 tableRegistry.set(t.id,t);
 return `<section class="mg-panel"><header><h2>${esc(t.title)} <small>${rows.length}</small></h2></header><div class="mg-scroll"><table class="mg-table mg-pass-table"><thead><tr>${indices.map(i=>`<th><button type="button" data-mg="pass-sort" data-mg-value="${esc(t.id+'|'+i)}">${esc(t.columns[i].label)} <span>${sort?.i===i?(sort.dir==='asc'?'↑':'↓'):'↕'}</span></button></th>`).join('')}<th></th></tr></thead><tbody>${rows.slice((page-1)*20,page*20).map(r=>`<tr>${indices.map(i=>`<td title="${esc(SOURCES[t.columns[i].source])}">${blank(r.cells[i])?'—':esc(fmt(r.cells[i]))}</td>`).join('')}<td>${button('pass-record','Открыть',t.id+'|'+r.id)}</td></tr>`).join('')||`<tr><td colspan="${indices.length+1}" class="mg-empty">Нет записей</td></tr>`}</tbody></table></div>${pages>1?`<footer class="mg-pager"><span>${(page-1)*20+1}–${Math.min(page*20,rows.length)} из ${rows.length}</span>${button('pass-page','‹',t.id+'|'+(page-1),page<=1?'disabled':'')}<span>${page} / ${pages}</span>${button('pass-page','›',t.id+'|'+(page+1),page>=pages?'disabled':'')}</footer>`:''}</section>`
}
function passport(id){
 if(!allowed('passport'))return '<p class="mg-empty">Цифровой паспорт недоступен.</p>';
 const p=dataForPassport(id);if(!p)return '<p class="mg-empty">Организация недоступна.</p>';
 const key=release+'|'+P.actor().id+'|'+id;
 if(pu.key!==key){Object.assign(pu,{key,tab:'basic',query:'',pages:{},sort:{},highlight:'',pp:null})}
 const order=p.school?['basic','structure','staff','classes','students','education','assets','docs','services']:['basic','structure','staff','network','docs'];
 if(window.AilamPassport){lastPassport=p;tableRegistry.clear();return window.AilamPassport.render(id,{pu,sourceFilter,assets:()=>{const ts=p.tables.assets||[];return `<div class="mg-toolbar"><input id="mg-pass-search" type="search" value="${esc(pu.query)}" placeholder="Поиск по вкладке"></div>`+ts.map(passportTable).join('')+(ts.length?'':'<p class="mg-empty">Сведения по вкладке пока не загружены.</p>')}})}
 if(!order.includes(pu.tab))pu.tab='basic';
 tableRegistry.clear();lastPassport=p;
 const fields=p.fields[pu.tab]||[],tables=p.tables[pu.tab]||[];
 return `<section class="mg-root mg-passport"><header class="mg-heading"><div><h1>Цифровой паспорт</h1></div><div class="mg-actions">${id!==P.actor().org?button('pass-org','Свой паспорт',P.actor().org):''}${sourceFilter()}</div></header>
 <nav class="mg-tabs" aria-label="Вкладки цифрового паспорта">${order.map(k=>button('pass-tab',p.school&&D.orgs[id].type!=='ОО'&&k==='classes'?'Группы':p.school&&D.orgs[id].type!=='ОО'&&k==='students'?'Обучающиеся':tabs[k],k,`aria-pressed="${pu.tab===k}"`)).join('')}</nav>
 <div class="mg-toolbar"><input id="mg-pass-search" type="search" value="${esc(pu.query)}" placeholder="Поиск по вкладке"></div>
 ${fields.length?`<section class="mg-panel"><header><h2>${esc(tabs[pu.tab])}</h2></header>${fieldGrid(fields)}</section>`:''}${tables.map(passportTable).join('')}${!fields.length&&!tables.length?'<p class="mg-empty">Сведения по вкладке пока не загружены.</p>':''}
 ${pu.tab==='services'?'<p class="mg-note">В прототипе нет подтверждённого источника перечня базовых услуг и мер поддержки. Эти сведения оставлены незаполненными.</p>':''}
 <p class="mg-note">Источники указаны по демонстрационной схеме. Значения демонстрационные; СГ, 1С и сайт в реальном времени не подключены. Паспорт не редактирует первичные сведения.</p></section>`;
}
function modal(title,body){let d=$('mg-dialog');if(!d){d=document.createElement('dialog');d.id='mg-dialog';d.className='mg-dialog';document.body.appendChild(d)}d.innerHTML=`<header><h2>${esc(title)}</h2><button type="button" data-mg="close" aria-label="Закрыть">×</button></header><div class="mg-dialog-body">${body}</div>`;if(!d.open)d.showModal()}
function close(){const d=$('mg-dialog');if(d?.open)d.close()}
function openPassport(id,tab='basic',highlight=''){
 if(!allowed('passport')||!P.visibleOrg(id))return;
 close();pu.key=release+'|'+P.actor().id+'|'+id;pu.tab=tab;pu.highlight=highlight;pu.query='';pu.pages={};pu.sources=new Set(Object.keys(SOURCES));
 window.AilamPortalUI.organization(id);
 if(highlight)setTimeout(()=>$('passport-field-'+highlight)?.scrollIntoView({block:'center',behavior:'smooth'}),30)
}
function missingTable(id){
 const rows=missingFields(id);return `<div class="mg-scroll"><table class="mg-table"><thead><tr><th>Поле</th><th>Вкладка</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${sourceValue(r.label,r.source)}</td><td>${esc(tabs[r.tab])}</td><td>${button('pass-field','Перейти',[r.org,r.tab,r.field].join('|'))}</td></tr>`).join('')||'<tr><td colspan="3" class="mg-empty">Все проверяемые поля заполнены.</td></tr>'}</tbody></table></div>`;
}
function returnedTask(t){
 if(t.status==='Готово')return false;
 for(const h of t.history||[]){const tx=String(h.text||h.action||'');if(tx==='Возвращена на доработку')return true;if(tx==='Статус задачи: Готово')return false}
 return false
}
function workflowRows(ids){
 const p=P.actor(),inScope=id=>ids.includes(String(id)),lead=!!p.lead;
 const data={documents:[],assignments:[],tasks:[]};
 if(!C.service())return data;
 if(allowed('documents')){
 const O=window.AilamOffice;
 for(const d of C.docs){if(!inScope(d.orgId))continue;if(!lead&&d.preparedBy!==p.id&&d.executorId!==p.id&&!C.activeApprover(d)&&!(d.awareness||[]).some(a=>a.id===p.id))continue;
 const done=O.finished(d),late=O.late(d),waiting=d.dir==='out'&&!done&&(!!d.dispatch||d.status==='Направлено');
 data.documents.push({key:'doc:'+d.id,ref:d.id,org:String(d.orgId),title:d.title,sub:[d.reg,person(d.executorId),orgName(d.orgId)].filter(Boolean).join(' · '),status:d.status,due:d.due||'',done,late,waiting,returned:!done&&(/Возвращ|доработ/i.test(d.status)||!!d.approval?.rejected),kind:'document'})
 }
 }
 if(allowed('tasks')){
 for(const t of state.assignments.map(C.taskMeta)){
 const authorOrg=D.people[t.authorId]?.org,executorOrg=D.people[t.executorId]?.org,org=inScope(executorOrg)?executorOrg:authorOrg;
 const mainVisible=(inScope(authorOrg)||inScope(executorOrg))&&(lead||t.authorId===p.id||C.taskAssignedTo(t,p.id));
 const closed=C.taskClosed(t);
 if(mainVisible){data.assignments.push({key:'assignment:'+t.id,ref:t.id,org,title:t.title,sub:'ПР-'+t.id+' · '+person(t.executorId)+' · '+orgName(org),status:t.status,due:t.due||'',done:closed,late:!closed&&!!t.due&&t.due<today(),returned:!closed&&t.status==='На доработке',kind:'assignment'})}
 for(const x of t.executions||[]){if(!inScope(x.orgId)||!lead&&t.authorId!==p.id&&x.executorId!==p.id)continue;const done=closed||x.status==='Принято'||x.status==='Не исполнено';
 data.assignments.push({key:'assignment:'+t.id+'|'+x.orgId,ref:t.id,executionOrg:x.orgId,org:x.orgId,title:t.title,sub:'ПР-'+t.id+' · '+orgName(x.orgId)+' · '+person(x.executorId),status:x.status,due:x.due||'',done,late:!done&&!!x.due&&x.due<today(),returned:!done&&x.status==='На доработке',kind:'assignment'})
 }
 }
 }
 if(allowed('worktasks')){
 for(const t of window.AilamOperations.tasks){const executorOrg=D.people[t.executorId]?.org,authorOrg=D.people[t.requesterId]?.org;const participant=[t.executorId,t.requesterId].includes(p.id);
 // Organization-wide task view is for its own leaders; otherwise preserve participation-only access.
 if(!participant&&!(lead&&p.org===executorOrg||lead&&p.org===authorOrg))continue;
 if(!inScope(executorOrg)&&!inScope(authorOrg))continue;
 const done=t.status==='Готово',due=t.dueISO||t.due||'';
 data.tasks.push({key:'task:'+t.id,ref:t.id,org:inScope(executorOrg)?executorOrg:authorOrg,title:t.name,sub:person(t.executorId)+' · '+orgName(executorOrg),status:t.status,due,done,late:!done&&!!due&&due<today(),returned:returnedTask(t),kind:'task'})
 }
 }
 return data;
}
function eventRows(ids){
 const E=window.AilamEvents;if(!allowed('events')||!E)return [];
 return E.load().filter(e=>E.canSee(e)&&(ids.includes(String(e.org))||e.audience.orgs.some(id=>ids.includes(String(id))))).map(e=>{
 const st=E.statusOf(e),r=E.ratingSummary(e),cnt=E.audienceCounts(e,ids);
 return {key:'event:'+e.id,ref:e.id,org:e.org,title:e.title,sub:e.type+' · '+orgName(e.org),type:e.type,status:({upcoming:'Предстоит',ongoing:'Идёт',past:'Завершено',cancelled:'Отменено'})[st],due:e.date,done:st==='past'||st==='cancelled',upcoming:st==='upcoming'||st==='ongoing',low:r.count>0&&r.average<3,rating:r.average,ratingCount:r.count,counts:cnt,kind:'event',cancelled:st==='cancelled'}
 });
}
const metricName={school:'Школы',class:'Классы',student:'Ученики',teacher:'Учителя'};
const academicYear=d=>Number(d.slice(0,4))-(d.slice(5,7)<'09'?1:0);
const trendCache=new Map();
function ratingData(ids,from,to){
 const Rk=window.AilamRankings,orgs=ids.map(id=>D.orgs[id]).filter(o=>o?.type==='ОО');
 const signature=JSON.stringify([orgs.map(o=>[o.id,window.AilamPassport?.revision(o.id)||0,...Array.from({length:academicYear(to)-academicYear(from)+1},(_,i)=>academicYear(from)+i).map(y=>{try{return (localStorage.getItem('ailam.school-lessons.v1.'+o.id+'.'+y)||'')+(localStorage.getItem('ailam.school-calendar.v1.'+o.id+'.'+y)||'')}catch{return ''}})]),from,to,Math.floor(Date.now()/60000)]);
 if(trendCache.has(signature))return trendCache.get(signature);
 const result={school:[],class:[],student:[],teacher:[],errors:[],days:{}};
 for(const o of orgs){try{let rows=[];for(let y=academicYear(from);y<=academicYear(to);y++){const start=from>y+'-09-01'?from:y+'-09-01',end=to<(y+1)+'-08-31'?to:(y+1)+'-08-31';if(start<=end)rows.push(...A.journal(o.id,y,{},start,end))}
 const g=Rk.aggregate(o,A.catalog(o.id),rows);for(const k of Object.keys(metricName))result[k].push(...g[k]);
 if(window.AilamAli&&state.view==='overview'){
   const byDate=new Map();
   for(const row of rows){
     const date=row.lesson?.date;if(!date)continue;
     if(!byDate.has(date))byDate.set(date,[]);
     byDate.get(date).push(row);
   }
   for(const [date,lessons] of byDate){
     (result.days[date]||=[]).push(Rk.aggregate(o,A.catalog(o.id),lessons).school[0]);
   }
 }
 }catch(e){result.errors.push(o.name+': '+e.message)}}
 if(trendCache.size>=8)trendCache.delete(trendCache.keys().next().value);trendCache.set(signature,result);return result
}
function ratingPeriod(period,end=today()){
 const count=period==='30'?30:7,from=A.plus(end,1-count),prevEnd=A.plus(from,-1),prevFrom=A.plus(prevEnd,1-count);
 return {from,to:end,prevFrom,prevEnd};
}
function trendRows(current,previous,dim,metric){
 const Rk=window.AilamRankings,prev=new Map(previous[dim].map(r=>[r.org+'|'+r.id,r]));
 return Rk.rank(current[dim],metric).map(r=>{const before=prev.get(r.org+'|'+r.id)?.[metric]??null,now=r[metric]??null;return {...r,now,before,delta:now==null||before==null?null:now-before}})
}
const metricFormat=(n,m)=>n==null?'—':num(n,window.AilamRankings.METRICS[m].digits)+(m==='average'?'':' %');
function deltaFormat(n,m){return n==null?'—':(n>0?'+':'')+num(n,window.AilamRankings.METRICS[m].digits)+(m==='average'?'':' п.п.')}
function rankingPanel(ids){
 if(!allowed('rankings')||!window.AilamRankings)return '';
 const Rk=window.AilamRankings,dates=ratingPeriod(du.period),cur=ratingData(ids,dates.from,dates.to),prev=ratingData(ids,dates.prevFrom,dates.prevEnd);
 const dim=du.rankDim,metrics=Rk.CHOICES[dim],metric=metrics.includes(du.rankMetric)?du.rankMetric:metrics[0];du.rankMetric=metric;
 const trends=trendRows(cur,prev,dim,metric);
 const mini=(rows,m)=>rows.length?rows.map(r=>`<div class="mg-ranking-mini"><span>${esc(r.name)}${dim!=='school'?`<small>${esc(orgName(r.org))}</small>`:''}</span><b>${metricFormat(r.now,m)}</b><small class="${r.delta==null?'':r.delta<0?'mg-negative':r.delta>0?'mg-positive':''}">${deltaFormat(r.delta,m)}</small></div>`).join(''):'<p class="mg-empty">Нет расчётных данных.</p>';
 const summaries=metrics.map(m=>{const rs=trendRows(cur,prev,dim,m).filter(r=>r.now!=null),top=rs.slice(0,3),bottom=[...rs].reverse().slice(0,3);
 return `<section class="mg-rank-block"><h3>${esc(Rk.METRICS[m].name)}</h3><div class="mg-rank-pair"><div><h4>Лучшие</h4>${mini(top,m)}</div><div><h4>Наименьшие значения</h4>${mini(bottom,m)}</div></div></section>`}).join('');
 const q=du.rankSearch.toLowerCase().trim(),rows=trends.filter(r=>!q||[r.name,orgName(r.org),r.className].filter(Boolean).join(' ').toLowerCase().includes(q));
 const sorted=[...rows].sort((a,b)=>{const key=du.rankSort==='delta'?'delta':'now',x=a[key],y=b[key];if(x==null||y==null)return x==null&&y==null?0:x==null?1:-1;return y-x||a.name.localeCompare(b.name,'ru')});
 const pages=Math.max(1,Math.ceil(sorted.length/15));du.rankPage=Math.max(1,Math.min(pages,du.rankPage));
 return `<section class="mg-panel mg-wide" id="mg-ranking"><header><h2>Рейтинги</h2>${button('goto','Открыть рейтинги','rankings')}</header>
 <div class="mg-panel-tools"><div class="mg-tabs mg-small-tabs">${Object.entries(metricName).map(([k,v])=>button('rank-dim',v,k,`aria-pressed="${dim===k}"`)).join('')}</div><div class="mg-tabs mg-small-tabs">${[['7','Неделя'],['30','Месяц']].map(([k,v])=>button('rank-period',v,k,`aria-pressed="${du.period===k}"`)).join('')}</div></div>
 <p class="mg-note mg-period-note">Текущий период: ${dateText(dates.from)} — ${dateText(dates.to)} · предыдущий: ${dateText(dates.prevFrom)} — ${dateText(dates.prevEnd)}. Изменение в баллах или процентных пунктах.</p>
 ${cur.errors.length||prev.errors.length?`<p class="mg-warning">${esc([...cur.errors,...prev.errors].join('; '))}</p>`:''}
 <div class="mg-rank-blocks">${summaries}</div>
 <h3 class="mg-subheading">Динамика показателей</h3><div class="mg-panel-tools"><select id="mg-rank-metric" aria-label="Показатель динамики">${metrics.map(m=>`<option value="${m}" ${m===metric?'selected':''}>${esc(Rk.METRICS[m].name)}</option>`).join('')}</select><select id="mg-rank-sort" aria-label="Порядок динамики"><option value="current" ${du.rankSort==='current'?'selected':''}>По текущему значению</option><option value="delta" ${du.rankSort==='delta'?'selected':''}>По изменению</option></select><input id="mg-rank-search" type="search" value="${esc(du.rankSearch)}" placeholder="Поиск"></div>
 <div class="mg-scroll"><table class="mg-table"><thead><tr><th>Объект</th><th>Ранее</th><th>Сейчас</th><th>Изменение</th></tr></thead><tbody>${sorted.slice((du.rankPage-1)*15,du.rankPage*15).map(r=>`<tr><td>${esc(r.name)}${dim!=='school'?`<small>${esc(orgName(r.org))}</small>`:''}</td><td>${metricFormat(r.before,metric)}</td><td>${metricFormat(r.now,metric)}</td><td class="${r.delta==null?'':r.delta<0?'mg-negative':r.delta>0?'mg-positive':''}">${deltaFormat(r.delta,metric)}</td></tr>`).join('')||'<tr><td colspan="4" class="mg-empty">Нет записей по выбранным условиям.</td></tr>'}</tbody></table></div><footer class="mg-pager"><span>${sorted.length} записей</span>${button('rank-page','‹',String(du.rankPage-1),du.rankPage<=1?'disabled':'')}<span>${du.rankPage} / ${pages}</span>${button('rank-page','›',String(du.rankPage+1),du.rankPage>=pages?'disabled':'')}</footer><p class="mg-note">Рейтинг использует ту же методику и журнал, что и модуль «Рейтинги». При отсутствии данных изменение не вычисляется.</p></section>`;
}
function listPanel(key,title,rows,opts,view){
 const selected=du.filters[key]||opts[0][0],f=opts.find(o=>o[0]===selected)||opts[0],items=rows.filter(f[2]);
 items.sort((a,b)=>(a.due||'9999-12-31').localeCompare(b.due||'9999-12-31')||String(a.title).localeCompare(String(b.title),'ru'));
 const pages=Math.max(1,Math.ceil(items.length/10)),page=du.pages[key]=Math.max(1,Math.min(pages,du.pages[key]||1));
 rows.forEach(r=>registry.set(r.key,r));
 return `<section class="mg-panel" id="mg-${key}"><header><h2>${esc(title)} <small>${rows.length}</small></h2>${view?button('goto','Открыть',view):''}</header><div class="mg-list-filters">${opts.map(([k,n,test])=>button('dash-filter',n+' · '+rows.filter(test).length,key+'|'+k,`aria-pressed="${f[0]===k}"`)).join('')}</div>
 <div class="mg-list-rows">${items.slice((page-1)*10,page*10).map(r=>`<button type="button" class="mg-row" data-mg="record" data-mg-value="${esc(r.key)}"><div><strong>${esc(r.title)}</strong><small>${esc(r.sub||'')}</small></div><div class="mg-row-tail"><span class="${r.late?'mg-negative':''}">${esc(r.status||'')}</span>${r.due?`<small>${esc(dateText(r.due))}</small>`:''}${r.ratingCount?`<small>Оценка ${num(r.rating,1)} · ${r.ratingCount}</small>`:''}</div><span class="mg-chevron">›</span></button>`).join('')||'<p class="mg-empty">Нет записей по этому условию.</p>'}</div>
 ${pages>1?`<footer class="mg-pager"><span>${items.length} записей</span>${button('dash-page','‹',key+'|'+(page-1),page<=1?'disabled':'')}<span>${page} / ${pages}</span>${button('dash-page','›',key+'|'+(page+1),page>=pages?'disabled':'')}</footer>`:''}</section>`;
}
function eventAudiencePanel(rows){
 const groups=new Map();
 for(const r of rows.filter(r=>!r.cancelled)){if(!groups.has(r.type))groups.set(r.type,{events:0,staff:0,students:0,parents:0});const x=groups.get(r.type);x.events++;for(const k of ['staff','students','parents'])x[k]=x[k]==null||r.counts[k]==null?null:x[k]+r.counts[k]}
 return `<section class="mg-panel"><header><h2>Охват событий по категориям</h2></header><div class="mg-scroll"><table class="mg-table"><thead><tr><th>Категория</th><th>Событий</th><th>Сотрудников</th><th>Обучающихся</th><th>Родителей</th></tr></thead><tbody>${[...groups].map(([k,v])=>`<tr><td>${esc(k)}</td><td>${num(v.events)}</td><td>${num(v.staff)}</td><td>${num(v.students)}</td><td>${num(v.parents)}</td></tr>`).join('')||'<tr><td colspan="5" class="mg-empty">Нет событий.</td></tr>'}</tbody></table></div><p class="mg-note">Назначенная аудитория, а не фактическая явка. Один человек в разных событиях учитывается повторно. «—» — сведений о численности нет.</p></section>`;
}
function passportRows(ids){
 const rows={missing:[],classes:[],students:[],teachers:[]};
 for(const id of ids){const o=D.orgs[id];if(!o)continue;for(const m of missingFields(id))rows.missing.push({key:'missing:'+id+'|'+m.field,title:m.label,sub:orgName(id)+' · '+SOURCES[m.source],status:'Не заполнено',kind:'missing',org:id,tab:m.tab,field:m.field});
 if(!o.type)continue;const cat=A.catalog(id);
 for(const c of cat.classes)rows.classes.push({key:'class:'+id+'|'+c.id,title:c.name,sub:orgName(id),status:cat.students.filter(s=>s.classId===c.id).length+' обучающихся',kind:'passport-record',org:id,tab:'classes',table:'classes',ref:c.id});
 for(const s of cat.students)rows.students.push({key:'student:'+id+'|'+s.id,title:s.name,sub:orgName(id)+' · '+s.className,status:s.parentStatus||'—',kind:'passport-record',org:id,tab:'students',table:'students',ref:s.id});
 for(const t of cat.teachers)rows.teachers.push({key:'teacher:'+id+'|'+t.id,title:t.name,sub:orgName(id)+' · '+subjectNames(cat,t.subjects),status:t.category||'—',kind:'passport-record',org:id,tab:'staff',table:'teachers',ref:t.id});
 }return rows
}
const allTest=()=>true,activeTest=r=>!r.done;
function dashboard(){
 if(!allowed('overview'))return '<p class="mg-empty">Дашборд недоступен.</p>';
 const p=P.actor(),ids=scopeIds(),key=release+'|'+p.id+'|'+ids.join(',');
 if(du.key!==key){Object.assign(du,{key,section:'all',filters:{},pages:{},rankPage:1,rankSearch:''})}
 registry.clear();
 const available=[['all','Обзор'],...(allowed('passport')?[['passport','Цифровой паспорт']]:[]),...(allowed('documents')?[['documents','Канцелярия']]:[]),...(allowed('tasks')?[['assignments','Поручения']]:[]),...(allowed('worktasks')?[['tasks','Задачи']]:[]),...(allowed('events')?[['events','События']]:[]),...(allowed('rankings')?[['rankings','Рейтинги']]:[])];
 if(!available.some(([k])=>k===du.section))du.section='all';
 const show=k=>du.section==='all'||du.section===k;
 const w=workflowRows(ids),cards=[],stats=[];
 function addStat(label,count,section){stats.push([label,count,section])}
 const workOpts=[['active','В работе',activeTest],['late','Просрочено',r=>r.late],['returned','На доработке',r=>r.returned],['all','Все',allTest]];
 if(allowed('passport')){
 const a=passportRows(ids);addStat('Пустые поля',a.missing.length,'passport');
 if(show('passport')){
 cards.push(listPanel('missing','Незаполненные поля паспорта',a.missing,[['all','Все поля',allTest]],'passport'));
 if(a.classes.length||a.students.length||a.teachers.length){cards.push(listPanel('classes','Классы и группы',a.classes,[['all','Все',allTest]],'passport'));cards.push(listPanel('students','Обучающиеся',a.students,[['all','Все',allTest],['contacts','Нет контакта',r=>r.status==='Нет контакта']],'passport'));cards.push(listPanel('teachers','Педагоги',a.teachers,[['all','Все',allTest]],'passport'))}
 }
 }
 if(allowed('documents')){addStat('Письма в работе',w.documents.filter(activeTest).length,'documents');if(show('documents'))cards.push(listPanel('documents','Канцелярия',w.documents,[['active','В работе',activeTest],['late','Просрочено',r=>r.late],['waiting','Ожидают ответа',r=>r.waiting],['returned','На доработке',r=>r.returned],['all','Все',allTest]],'documents'))}
 if(allowed('tasks')){addStat('Поручения в работе',w.assignments.filter(activeTest).length,'assignments');if(show('assignments'))cards.push(listPanel('assignments','Поручения и исполнения',w.assignments,workOpts,'tasks'))}
 if(allowed('worktasks')){addStat('Задачи в работе',w.tasks.filter(activeTest).length,'tasks');if(show('tasks'))cards.push(listPanel('tasks','Задачи',w.tasks,workOpts,'worktasks'))}
 if(allowed('events')){const a=eventRows(ids);addStat('Предстоящие события',a.filter(r=>r.upcoming).length,'events');if(show('events')){cards.push(listPanel('events','События',a,[['upcoming','Предстоящие',r=>r.upcoming],['low','Оценка < 3',r=>r.low],['all','Все',allTest]],'events'));cards.push(eventAudiencePanel(a))}}
 if(allowed('rankings')&&show('rankings'))cards.push(rankingPanel(ids));
 let intro='';
 if(window.AilamAli){
   const dates=ratingPeriod('7');
   const ratings=du.section==='all'&&allowed('rankings')?ratingData(ids,dates.from,dates.to):null;
   intro=window.AilamAli.dashboard({p,org:currentOrg(),orgName,stats,ratings,dates,section:du.section,
     events:allowed('events')&&du.section==='all'?[...registry.values()].filter(r=>r.kind==='event'&&r.upcoming):[]});
 }
 return `<section class="mg-root mg-dashboard">${intro}
 <nav class="mg-tabs">${available.map(([k,n])=>button('dash-section',n,k,`aria-pressed="${du.section===k}"`)).join('')}</nav>
 ${stats.length&&(!window.AilamAli||du.section!=='all')?`<div class="mg-kpis">${stats.map(([n,v,k])=>`<button type="button" data-mg="dash-section" data-mg-value="${k}"><span>${esc(n)}</span><strong>${num(v)}</strong></button>`).join('')}</div>`:''}
 <div class="mg-dashboard-grid ${du.section==='all'?'':'mg-single'}">${cards.join('')||'<p class="mg-empty">В выбранной версии и роли нет доступных источников для этого представления.</p>'}</div>
 <p class="mg-note">Виджеты формируются только из модулей, доступных выбранной версии и роли. Для руководителя — доступная организация, для остальных — записи в пределах полномочий. Поручение и исполнение учреждения учитываются отдельно. Задача на доработке — ранее завершённая задача, возвращённая постановщиком в работу.</p></section>`;
}
function openPassportRecord(org,table,id){
 if(window.AilamPassport&&['classes','students','teachers'].includes(table)&&window.AilamPassport.openRecord(org,table,id))return;
 const p=dataForPassport(org);if(!allowed('passport')||!p)return;
 const t=Object.values(p.tables).flat().find(t=>t.id===table),row=t?.rows.find(x=>x.id===id);if(!row)return;
 if(table==='network'){openPassport(id);return}
 modal(row.title,`<p class="mg-note">${esc(p.name)} · ${esc(t.title)}</p><dl class="mg-fields">${t.columns.map((c,i)=>`<div class="mg-field"><dt>${esc(c.label)}</dt><dd>${sourceValue(row.cells[i],c.source)}</dd></div>`).join('')}</dl>${button('close','Закрыть')}`);
}
function openRecord(key){
 const r=registry.get(key);if(!r)return;
 if(r.kind==='missing'){openPassport(r.org,r.tab,r.field);return}
 if(r.kind==='passport-record'){openPassportRecord(r.org,r.table,r.ref);return}
 try{
 if(r.kind==='document'&&allowed('documents')&&P.visibleOrg(r.org))window.AilamOffice.detail(r.ref);
 if(r.kind==='assignment'&&allowed('tasks')){if(r.executionOrg)window.AilamOperations.U.orgId=r.executionOrg;C.taskDetail(r.ref)}
 if(r.kind==='task'&&allowed('worktasks'))window.AilamOperations.detail(r.ref);
 if(r.kind==='event'&&allowed('events'))window.AilamEvents.open(r.ref);
 }catch(e){modal('Не удалось открыть карточку',`<p class="mg-warning">${esc(e.message)}</p>${button('close','Закрыть')}`)}
}
function repaint(){if(window.AilamEntry?.isActive()&&['overview','passport','registry'].includes(state.view))window.AilamPortalUI.main()}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-mg]');if(!b||b.disabled)return;const k=b.dataset.mg,v=b.dataset.mgValue||'';
 if(k==='close'){close();return}
 if(k==='record'){openRecord(v);return}
 if(k==='goto'){if(allowed(v))window.AilamPortalUI.navigate(v);return}
 if(k==='pass-org'){openPassport(v);return}
 if(k==='pass-field'){const [id,t,f]=v.split('|');openPassport(id,t,f);return}
 if(k==='pass-missing'){if(allowed('passport'))modal('Незаполненные поля',missingTable(v));return}
 if(k==='pass-record'){const [table,id]=v.split('|');if(lastPassport)openPassportRecord(lastPassport.id,table,id);return}
 if(k==='pass-tab'&&Object.hasOwn(tabs,v)){pu.tab=v;pu.query='';pu.highlight=''}
 else if(k==='source-all'){pu.sources=new Set(Object.keys(SOURCES))}
 else if(k==='source-none'){pu.sources.clear()}
 else if(k==='pass-sort'){const [t,i]=v.split('|'),idx=Number(i),prev=pu.sort[t];pu.sort[t]={i:idx,dir:prev?.i===idx&&prev.dir==='asc'?'desc':'asc'};pu.pages[t]=1}
 else if(k==='pass-page'){const [t,n]=v.split('|');pu.pages[t]=Number(n)}
 else if(k==='dash-section'){du.section=v}
 else if(k==='dash-filter'){const [t,f]=v.split('|');du.filters[t]=f;du.pages[t]=1}
 else if(k==='dash-page'){const [t,n]=v.split('|');du.pages[t]=Number(n)}
 else if(k==='rank-dim'&&Object.hasOwn(metricName,v)){du.rankDim=v;du.rankMetric=window.AilamRankings.CHOICES[v][0];du.rankPage=1;du.rankSearch=''}
 else if(k==='rank-period'&&['7','30'].includes(v)){du.period=v;du.rankPage=1}
 else if(k==='rank-page'){du.rankPage=Number(v)}
 else if(k==='refresh'){trendCache.clear()}
 else return;
 repaint()
});
document.addEventListener('change',e=>{
 const t=e.target;if(t.hasAttribute?.('data-mg-source')){if(t.checked)pu.sources.add(t.dataset.mgSource);else pu.sources.delete(t.dataset.mgSource);pu.pages={};repaint()}
 else if(t.id==='mg-rank-metric'){du.rankMetric=t.value;du.rankPage=1;repaint()}
 else if(t.id==='mg-rank-sort'){du.rankSort=t.value;du.rankPage=1;repaint()}
});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='mg-pass-search'){pu.query=t.value;pu.pages={}}else if(t.id==='mg-rank-search'){du.rankSearch=t.value;du.rankPage=1}else return;const pos=t.selectionStart;repaint();const n=$(t.id);n?.focus();try{n?.setSelectionRange(pos,pos)}catch{}});
document.addEventListener('toggle',e=>{if(e.target.matches?.('.mg-source-menu'))pu.sourceOpen=e.target.open},true);
document.addEventListener('close',e=>{if(state.view==='overview'&&e.target.id!=='mg-dialog'){clearTimeout(refreshTimer);refreshTimer=setTimeout(repaint,0)}},true);
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!e.data?.ailam||e.data.kind!=='presentation')return;
 release=String(e.data.releaseId||'standalone');releaseViews=Array.isArray(e.data.releaseViews)?e.data.releaseViews:null;const next=JSON.stringify([release,e.data.actor,e.data.scope,releaseViews,e.data.rightsByView]);if(next!==permissions){permissions=next;close();clearTimeout(refreshTimer);refreshTimer=setTimeout(repaint,0)}
});
window.AilamManagement={passport,dashboard,dataForPassport,missingFields,workflowRows,eventRows,returnedTask,ratingPeriod,trendRows,blank};
})();
