(function rankings(){
'use strict';
const P=window.AilamPortal,A=P.A,D=P.D;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES={school:'Школы',class:'Классы',student:'Ученики',teacher:'Учителя'};
const METRICS={
 average:{name:'Средний балл',unit:'',digits:2,description:'Сумма всех числовых текущих оценок из журнала / количество этих оценок. Итоговые отметки не учитываются.'},
 attendance:{name:'Посещаемость',unit:'%',digits:1,description:'Присутствия и опоздания / уроки с известной посещаемостью × 100. Неотмеченные записи и освобождение от посещения исключены.'},
 activity:{name:'Активность на уроках',unit:'%',digits:1,description:'Количество числовых оценок за работу на уроке / количество проведённых ученико-уроков × 100. Домашние и итоговые оценки исключены. Если на одном уроке получено несколько оценок, показатель может превышать 100%.'},
 quality:{name:'Качество знаний',unit:'%',digits:1,description:'Количество текущих оценок «4» и «5» / количество всех текущих числовых оценок × 100.'},
 pass:{name:'Успеваемость по оценкам',unit:'%',digits:1,description:'Количество текущих оценок «3», «4» и «5» / количество всех текущих числовых оценок × 100. Это доля положительных оценок, а не доля аттестованных учеников.'}
};
const CHOICES={school:['average','attendance','quality','pass'],class:['average','attendance','activity'],student:['average','attendance','activity'],teacher:['activity']};
const periodNames={'7':'Последние 7 дней','30':'Последние 30 дней',year:'Учебный год',custom:'Произвольный период'};
const ui={actor:'',dimension:'school',metric:'average',period:'30',start:'',end:'',org:'',classId:'',subject:'',query:'',page:1,sortKey:'metric',sortDir:'desc'};
let cache=null;
const number=new Intl.NumberFormat('ru-RU');
const n=x=>number.format(x);
const format=(v,metric)=>v==null?'—':new Intl.NumberFormat('ru-RU',{minimumFractionDigits:METRICS[metric].digits,maximumFractionDigits:METRICS[metric].digits}).format(v)+(METRICS[metric].unit?' %':'');
const ratio=(a,b)=>b?a/b:null;
const pct=(a,b)=>b?a/b*100:null;
const numericGrade=x=>[2,3,4,5].includes(x);
const mk=(id,name,org,extra={})=>({id,name,org,...extra,lessons:new Set(),learners:new Set(),learnerLessons:0,known:0,present:0,marks:0,sum:0,good:0,passed:0,inClassMarks:0});
function addRow(bucket,r,values){
 const lesson=r.lesson;bucket.lessons.add(lesson.id);bucket.learners.add(r.id);bucket.learnerLessons++;
 if(!['unknown','exempt',null,undefined,''].includes(r.attendance)){bucket.known++;if(['present','late'].includes(r.attendance))bucket.present++}
 for(const grade of values.all){bucket.marks++;bucket.sum+=grade;if(grade>=4)bucket.good++;if(grade>=3)bucket.passed++}
 bucket.inClassMarks+=values.inClass.length;
}
function grades(r){
 const all=[],inClass=[];
 if(r.results){const works=new Map((r.lesson.works||[]).map(w=>[w.id,w]));
 for(const [id,res] of Object.entries(r.results)){if(!numericGrade(res?.grade))continue;all.push(res.grade);const type=works.get(id)?.type;if((type&&type!=='homework')||id==='classwork')inClass.push(res.grade)}
 }else{if(numericGrade(r.grade)){all.push(r.grade);inClass.push(r.grade)}if(r.controlDone&&numericGrade(r.controlGrade)){all.push(r.controlGrade);inClass.push(r.controlGrade)}}
 return {all,inClass};
}
function finish(b){return {...b,lessons:b.lessons.size,learners:b.learners.size,average:ratio(b.sum,b.marks),attendance:pct(b.present,b.known),activity:pct(b.inClassMarks,b.learnerLessons),quality:pct(b.good,b.marks),pass:pct(b.passed,b.marks),coverage:pct(b.known,b.learnerLessons)}}
function aggregate(org,cat,rows,classFilter='',subjectFilter=''){
 const school=mk(org.id,org.name,org.id),classes=new Map(),students=new Map(),teachers=new Map();
 const relevantClasses=cat.classes.filter(c=>!classFilter||c.id===classFilter),classIds=new Set(relevantClasses.map(c=>c.id));
 for(const c of relevantClasses)classes.set(c.id,mk(c.id,c.name,org.id,{className:c.name,grade:c.grade}));
 for(const s of cat.students.filter(s=>classIds.has(s.classId)))students.set(s.id,mk(s.id,s.name,org.id,{classId:s.classId,className:s.className}));
 for(const t of cat.teachers.filter(t=>!subjectFilter||t.subjects.includes(subjectFilter)))teachers.set(t.id,mk(t.id,t.name,org.id,{subjectNames:cat.subjects.filter(s=>t.subjects.includes(s.id)).map(s=>s.name).join(', ')}));
 const seen=new Set();
 for(const r of rows){
 if(!r.conducted||!r.lesson?.id||!r.id||!classIds.has(r.classId)||subjectFilter&&r.lesson.subjectId!==subjectFilter)continue;
 const rowKey=r.lesson.id+'\x1f'+r.id;if(seen.has(rowKey))continue;seen.add(rowKey);
 const values=grades(r);
 for(const b of [school,classes.get(r.classId),students.get(r.id),teachers.get(r.lesson.teacherId)])if(b)addRow(b,r,values);
 }
 return {school:[finish(school)],class:[...classes.values()].map(finish),student:[...students.values()].map(finish),teacher:[...teachers.values()].map(finish)};
}
const rounded=(x,m)=>x==null?null:Math.round((x+Number.EPSILON)*10**METRICS[m].digits)/10**METRICS[m].digits;
function rank(rows,metric){
 const ordered=[...rows].sort((a,b)=>a[metric]==null?(b[metric]==null?a.name.localeCompare(b.name,'ru'):1):b[metric]==null?-1:rounded(b[metric],metric)-rounded(a[metric],metric)||a.name.localeCompare(b.name,'ru')||a.id.localeCompare(b.id));
 let prev=null,place=0;
 return ordered.map((r,i)=>{const value=rounded(r[metric],metric);if(value==null)return {...r,place:null};if(prev===null||prev!==value)place=i+1;prev=value;return {...r,place}});
}
const today=()=>A.today();
const schoolYear=d=>Number(d.slice(0,4))-(d.slice(5,7)<'09'?1:0);
function range(period,start,end,now=today()){
 const year=schoolYear(now);
 if(period==='year')return {start:year+'-09-01',end:now};
 if(period==='custom'){try{A.date(start);A.date(end)}catch{throw Error('Укажите корректные даты периода.')}if(end<start||end>now)throw Error('Проверьте период: окончание не раньше начала и не позже сегодняшнего дня.');if(schoolYear(start)!==schoolYear(end))throw Error('Выберите даты внутри одного учебного года.');return {start,end}}
 const days=period==='7'?7:30;const from=A.plus(now,-days+1),begin=year+'-09-01';
 return {start:from<begin?begin:from,end:now};
}
function availableOrgs(){
 const scope=new Set(P.scope().map(String)),selected=window.AilamPortalUI?.ui?.scope;
 return Object.values(D.orgs).filter(o=>scope.has(String(o.id))&&(o.type==='ОО'||(!o.type&&o.level==='Школа'))&&(!selected||String(o.id)===String(selected)));
}
function getData(orgs,dates,subject,classId){
 const year=schoolYear(dates.start);
 // Only a short-lived memo for filtering/pagination; revision and current minute invalidate edited journal data.
 const sig=JSON.stringify([orgs.map(o=>[o.id,window.AilamPassport?.revision(o.id)||0,localStorage.getItem('ailam.school-lessons.v1.'+o.id+'.'+year),localStorage.getItem('ailam.school-calendar.v1.'+o.id+'.'+year)]),dates,subject,classId,Math.floor(Date.now()/60000)]);
 if(cache?.sig===sig)return cache.data;
 const result={school:[],class:[],student:[],teacher:[],errors:[]};
 for(const o of orgs){
 try{
 const cat=A.catalog(o.id),rows=A.journal(o.id,year,{...(subject?{subjectId:subject}:{}),...(classId?{classId}: {})},dates.start,dates.end);
 const groups=aggregate(o,cat,rows,classId,subject);
 for(const k of Object.keys(TYPES))result[k].push(...groups[k]);
 }catch(e){result.errors.push(o.name+': '+e.message)}
 }
 cache={sig,data:result};return result;
}
const opts=(values,current)=>values.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(current)?'selected':''}>${esc(label)}</option>`).join('');
const button=(action,label,value='',attrs='')=>`<button type="button" class="button secondary" data-rating-action="${action}" data-rating-value="${esc(value)}" ${attrs}>${label}</button>`;
const orgName=id=>D.orgs[id]?.short||D.orgs[id]?.name||id;
const descriptions={
 school:'Сравнение школ в доступной сети. Средние значения рассчитываются по всем записям, а не как среднее рейтингов классов.',
 class:'Сравнение классов по данным всех учеников класса. При делении класса на группы учитываются записи каждого ученика на его уроках.',
 student:'Сравнение учеников по текущим оценкам, посещаемости и активности на уроках.',
 teacher:'Сравнение учителей по числу оценок за работу на уроке на 100 ученико-уроков. Это показатель интенсивности оценивания, не оценка качества работы учителя.'
};
function sortRows(rows,key,dir,metric){
 const field=key==='metric'?metric:key;
 const get=r=>key==='rank'?r.place:r[field];
 return [...rows].sort((a,b)=>{
 const av=get(a),bv=get(b),am=av==null||av==='',bm=bv==null||bv==='';
 if(am||bm)return am&&bm?String(a.name).localeCompare(String(b.name),'ru'):am?1:-1;
 const cmp=typeof av==='number'&&typeof bv==='number'?(field===metric?rounded(av,metric)-rounded(bv,metric):av-bv):String(av).localeCompare(String(bv),'ru',{numeric:true,sensitivity:'base'});
 return cmp*(dir==='asc'?1:-1)||String(a.name).localeCompare(String(b.name),'ru')||String(a.id).localeCompare(String(b.id));
 });
}
function sortHeader(key,title,cls=''){
 const active=ui.sortKey===key,dir=active?ui.sortDir:'none';
 const next=active?(dir==='asc'?'по убыванию':'по возрастанию'):(key==='name'||key==='rank'?'по возрастанию':'по убыванию');
 return '<th class="'+cls+'" aria-sort="'+(dir==='asc'?'ascending':dir==='desc'?'descending':'none')+'"><button type="button" class="rt-sort" data-rating-action="sort" data-rating-value="'+esc(key)+'" title="Сортировать '+esc(title)+' '+next+'"><span>'+esc(title)+'</span><span class="rt-sort-arrow" aria-hidden="true">'+(dir==='asc'?'↑':dir==='desc'?'↓':'↕')+'</span></button></th>';
}
function renderTable(rows,metric,dimension){
 const name={school:'Школа',class:'Класс',student:'Ученик',teacher:'Учитель'}[dimension];
 const pageSize=25,pages=Math.max(1,Math.ceil(rows.length/pageSize));ui.page=Math.max(1,Math.min(ui.page,pages));
 const from=(ui.page-1)*pageSize,shown=rows.slice(from,from+pageSize);
 const context=dimension==='school'?r=>D.orgs[r.org]?.municipality||'':dimension==='student'?r=>orgName(r.org)+' · '+r.className:dimension==='teacher'?r=>orgName(r.org)+(r.subjectNames?' · '+r.subjectNames:''):r=>orgName(r.org);
 const supporting=metric==='attendance'?[['present','Присутствия'],['known','Отмечено']]:metric==='activity'?[['inClassMarks','Оценок на уроках'],['learnerLessons','Ученико-уроков']]:metric==='quality'?[['good','Оценок 4–5'],['marks','Всего оценок']]:metric==='pass'?[['passed','Оценок 3–5'],['marks','Всего оценок']]:[['sum','Сумма оценок'],['marks','Всего оценок']];
 return '<div class="rt-tablewrap"><table class="p-table rt-table"><thead><tr>'+sortHeader('rank','Место','rt-place')+sortHeader('name',name)+sortHeader('metric',METRICS[metric].name,'rt-num rt-active-metric')+supporting.map(([k,h])=>sortHeader(k,h,'rt-num')).join('')+sortHeader('lessons','Уроков','rt-num')+(dimension!=='student'?sortHeader('learners','Учеников','rt-num'):'')+sortHeader('coverage','Учтено посещений','rt-num')+'</tr></thead><tbody>'+shown.map(r=>'<tr><td class="rt-place"><span class="rt-rank '+(r.place===1?'rt-first':'')+'">'+(r.place??'—')+'</span></td><td><strong class="rt-name">'+esc(r.name)+'</strong><small>'+esc(context(r))+'</small></td><td class="rt-num rt-value">'+format(r[metric],metric)+'</td>'+supporting.map(([k])=>'<td class="rt-num">'+n(r[k])+'</td>').join('')+'<td class="rt-num">'+n(r.lessons)+'</td>'+(dimension!=='student'?'<td class="rt-num">'+n(r.learners)+'</td>':'')+'<td class="rt-num">'+format(r.coverage,'attendance')+'</td></tr>').join('')+(shown.length?'':'<tr><td colspan="'+(dimension==='student'?7:8)+'"><div class="rt-empty">Нет записей по выбранным условиям.</div></td></tr>')+'</tbody></table></div><footer class="rt-footer"><span>'+(rows.length?'Записи '+(from+1)+'–'+Math.min(from+pageSize,rows.length)+' из '+rows.length:'Нет совпадений')+'</span><div>'+button('page','←',''+(ui.page-1),ui.page===1?'disabled':'')+'<span>'+ui.page+' / '+pages+'</span>'+button('page','→',''+(ui.page+1),ui.page===pages?'disabled':'')+'</div></footer>';
}
function pupilRankings(){
 const title='<div class="rt-heading"><h1>Мои рейтинги</h1>'+button('refresh','Обновить')+'</div>';
 const empty=msg=>'<div class="rt-empty">'+esc(msg)+'</div>';
 const org=D.orgs[P.actor().org],cat=org&&A.catalog(org.id),pupil=cat?.students.find(s=>s.id===P.actor().studentId);
 if(!pupil?.classId || !cat.classes.some(c=>c.id===pupil.classId))return '<section class="rt-root rt-pupil">'+title+empty('Пока нет рейтингов с вашим участием.')+'</section>';
 const standard=range(ui.period==='custom'?'30':ui.period,'','');
 if(ui.period!=='custom'||!ui.start||!ui.end){ui.start=standard.start;ui.end=standard.end}
 const toolbar=`<div class="rt-toolbar"><label class="rt-field"><span>Период</span><select id="rt-period">${opts(Object.entries(periodNames),ui.period)}</select></label>${ui.period==='custom'?`<label class="rt-field"><span>С</span><input id="rt-start" type="date" value="${esc(ui.start)}" max="${today()}"></label><label class="rt-field"><span>По</span><input id="rt-end" type="date" value="${esc(ui.end)}" max="${today()}"></label>`:''}`;
 let date;
 try{date=range(ui.period,ui.start,ui.end)}catch(err){return `<section class="rt-root rt-pupil">${title}${toolbar}</div><p role="alert">${esc(err.message)}</p></section>`}
 const year=schoolYear(date.start);
 const sig=JSON.stringify(['pupil',org.id,pupil.id,pupil.classId,date,window.AilamPassport?.revision(org.id),localStorage.getItem('ailam.school-lessons.v1.'+org.id+'.'+year),localStorage.getItem('ailam.school-calendar.v1.'+org.id+'.'+year),Math.floor(Date.now()/60000)]);
 if(cache?.sig!==sig){
  const rows=A.journal(org.id,year,{classId:pupil.classId},date.start,date.end).filter(r=>r.conducted&&r.classId===pupil.classId);
  const enrolledSubjects=new Set(rows.filter(r=>r.id===pupil.id).map(r=>r.lesson.subjectId));
  cache={sig,rows,subjects:cat.subjects.filter(s=>enrolledSubjects.has(s.id))};
 }
 if(!cache.subjects.some(s=>s.id===ui.subject))ui.subject='';
 const filters=toolbar+(cache.subjects.length?`<label class="rt-field"><span>Предмет</span><select id="rt-subject">${opts([['','Все мои предметы'],...cache.subjects.map(s=>[s.id,s.name])],ui.subject)}</select></label>`:'')+'</div>';
 // Only compare lessons in which this pupil was on the roster (including subgroups).
 const lessons=new Set(cache.rows.filter(r=>r.id===pupil.id&&(!ui.subject||r.lesson.subjectId===ui.subject)).map(r=>r.lesson.id));
 const classmates=cat.students.filter(s=>s.classId===pupil.classId);
 const buckets=new Map(classmates.map((s,i)=>[s.id,mk(s.id,s.id===pupil.id?'Вы':'Ученик '+(i+1),org.id)]));
 for(const row of cache.rows){const b=buckets.get(row.id);if(b&&lessons.has(row.lesson.id)&&!b.lessons.has(row.lesson.id))addRow(b,row,grades(row))}
 const results=Array.from(buckets.values(),finish),own=results.find(r=>r.id===pupil.id);
 const metrics=CHOICES.student.filter(k=>own&&own[k]!=null);
 if(!metrics.length)return `<section class="rt-root rt-pupil">${title}${filters}${empty('За выбранный период у вас пока нет результатов для рейтинга.')}</section>`;
 if(!metrics.includes(ui.metric))ui.metric=metrics[0];
 const ranked=rank(results.filter(r=>r[ui.metric]!=null),ui.metric),mine=ranked.find(r=>r.id===pupil.id);
 return `<section class="rt-root rt-pupil"><div class="rt-heading"><div><h1>Мои рейтинги</h1></div>${button('refresh','Обновить')}</div>${filters}<div class="rt-metrics" role="group" aria-label="Мои показатели">${metrics.map(k=>button('metric',METRICS[k].name,k,`aria-pressed="${ui.metric===k}"`)).join('')}</div><div class="rt-summary"><div><span>Моё место · ${esc(pupil.className)}</span><b>${mine.place} из ${ranked.length}</b></div><div><span>${esc(METRICS[ui.metric].name)}</span><b>${format(mine[ui.metric],ui.metric)}</b></div></div><div class="rt-method"><details><summary>Как считается показатель</summary><p>${esc(METRICS[ui.metric].description)}</p></details></div><div class="rt-tablewrap"><table class="p-table rt-table"><thead><tr><th>Место</th><th>Участник</th><th>${esc(METRICS[ui.metric].name)}</th></tr></thead><tbody>${ranked.map(r=>`<tr${r.id===pupil.id?' class="rt-own-row"':''}><td>${r.place}</td><td>${esc(r.name)}</td><td>${format(r[ui.metric],ui.metric)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function render(){
 if(!P.actor()||!P.allowed('rankings')||window.AilamPreviewPermissions?.allowed('rankings','view')===false)return '<div class="p-empty">Модуль недоступен для текущего профиля.</div>';
 if(ui.actor!==P.actor().id){Object.assign(ui,{actor:P.actor().id,dimension:P.student()?'student':'school',metric:'average',period:'30',start:'',end:'',org:'',classId:'',subject:'',query:'',page:1,sortKey:'metric',sortDir:'desc'});cache=null}
 if(P.student())return pupilRankings();
 const orgs=availableOrgs();
 if(!orgs.length)return '<section class="rt-root"><h1>Рейтинги</h1><div class="rt-empty">Школьные рейтинги не применяются к этому типу организации. В базовой редакции используются данные общеобразовательных организаций.</div></section>';
 if(ui.org&&!orgs.some(o=>o.id===ui.org)){ui.org='';ui.classId=''}
 if(ui.dimension==='school')ui.classId='';
 const selected=orgs.filter(o=>!ui.org||o.id===ui.org),cat=ui.org?A.catalog(ui.org):null;
 if(ui.classId&&(!cat||!cat.classes.some(c=>c.id===ui.classId)))ui.classId='';
 const subjects=Array.from(new Map(selected.flatMap(o=>A.catalog(o.id).subjects.map(s=>[s.id,s.name]))).entries());
 if(ui.subject&&!subjects.some(([id])=>id===ui.subject))ui.subject='';
 const date=range(ui.period==='custom'?'30':ui.period,'','');if(ui.period!=='custom'){ui.start=date.start;ui.end=date.end;}
 if(!ui.start)ui.start=date.start;if(!ui.end)ui.end=date.end;
 let dates=null,error='';try{dates=range(ui.period,ui.start,ui.end)}catch(e){error=e.message}
 const data=dates?getData(selected,dates,ui.subject,ui.classId):{school:[],class:[],student:[],teacher:[],errors:[]};
 const rawRank=rank(data[ui.dimension],ui.metric);
 const all=rawRank,q=ui.query.toLocaleLowerCase('ru').trim();
 const list=sortRows(all.filter(r=>!q||[r.name,r.className,r.subjectNames,orgName(r.org)].filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(q)),ui.sortKey,ui.sortDir,ui.metric);
 const measured=all.filter(r=>r.place!=null).length,leader=all.find(r=>r.place===1);
 return `<section class="rt-root"><div class="rt-heading"><div><h1>Рейтинги</h1></div>${button('refresh','Обновить')}</div>
 <div class="rt-tabs" role="group" aria-label="Категории рейтинга">${Object.entries(TYPES).map(([k,t])=>button('dimension',t,k,`aria-pressed="${ui.dimension===k}"`)).join('')}</div>
 <div class="rt-metrics" role="group" aria-label="Показатели">${CHOICES[ui.dimension].map(k=>button('metric',METRICS[k].name,k,`aria-pressed="${ui.metric===k}"`)).join('')}</div>
 <div class="rt-toolbar"><label class="rt-field"><span>Период</span><select id="rt-period">${opts(Object.entries(periodNames),ui.period)}</select></label>${ui.period==='custom'?`<label class="rt-field"><span>С</span><input id="rt-start" type="date" value="${esc(ui.start)}" max="${today()}"></label><label class="rt-field"><span>По</span><input id="rt-end" type="date" value="${esc(ui.end)}" max="${today()}"></label>`:''}<label class="rt-field"><span>Школа</span><select id="rt-org">${opts([['','Все доступные школы'],...orgs.map(o=>[o.id,o.name])],ui.org)}</select></label>${cat&&ui.dimension!=='school'?`<label class="rt-field"><span>Класс</span><select id="rt-class">${opts([['','Все классы'],...cat.classes.map(c=>[c.id,c.name])],ui.classId)}</select></label>`:''}<label class="rt-field"><span>Предмет</span><select id="rt-subject">${opts([['','Все предметы'],...subjects],ui.subject)}</select></label><label class="rt-field rt-search"><span>Поиск</span><input id="rt-query" type="text" value="${esc(ui.query)}" placeholder="Название или ФИО"></label></div>
 <div class="rt-summary"><div><span>В рейтинге</span><b>${n(measured)} / ${n(all.length)}</b></div><div><span>Лучший результат</span><b>${leader?format(leader[ui.metric],ui.metric):'—'}</b></div><div><span>Период расчёта</span><b class="rt-date">${dates?esc(dates.start.split('-').reverse().join('.')+' — '+dates.end.split('-').reverse().join('.')):'—'}</b></div></div>
 <div class="rt-method"><details><summary>Как считается показатель</summary><p>${esc(METRICS[ui.metric].description)}</p><p>${esc(descriptions[ui.dimension])}</p><p>Места определяются по отображаемому округлённому значению, одинаковые результаты имеют одинаковое место. При нулевом знаменателе отображается «—», место не присваивается.</p></details>${ui.metric==='activity'?'<span>100 % = в среднем 1 оценка за один ученико-урок</span>':''}</div>
 ${error?`<p class="rt-error" role="alert">${esc(error)}</p>`:''}${data.errors.length?`<p class="rt-error" role="alert">Не удалось получить данные: ${esc(data.errors.join('; '))}. Рейтинг неполный.</p>`:''}${renderTable(list,ui.metric,ui.dimension)}
 <p class="rt-note">Рейтинг построен по демонстрационным записям действующего журнала Rev26, а не по реальной базе «Сетевого города». Все школы, классы и люди в этой таблице — данные прототипа. Неполные данные не заменяются нулями.</p></section>`;
}
function repaint(){if(window.AilamEntry?.isActive()&&state.view==='rankings')window.AilamPortalUI.main()}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-rating-action]');if(!b||b.disabled||window.AilamPreviewPermissions?.allowed('rankings','view')===false)return;
 const k=b.dataset.ratingAction,v=b.dataset.ratingValue;
 if(P.student()&&!['metric','refresh'].includes(k))return;
 if(k==='dimension'&&Object.hasOwn(TYPES,v)){ui.dimension=v;if(!CHOICES[v].includes(ui.metric))ui.metric=CHOICES[v][0];if(v==='school')ui.classId='';ui.sortKey='metric';ui.sortDir='desc';ui.page=1}
 else if(k==='metric'&&CHOICES[ui.dimension].includes(v)){ui.metric=v;ui.sortKey='metric';ui.sortDir='desc';ui.page=1}
 else if(k==='sort'&&['rank','name','metric','present','known','inClassMarks','learnerLessons','good','marks','passed','sum','lessons','learners','coverage'].includes(v)){ui.sortDir=ui.sortKey===v?(ui.sortDir==='asc'?'desc':'asc'):['name','rank'].includes(v)?'asc':'desc';ui.sortKey=v;ui.page=1}
 else if(k==='page'){ui.page=Math.max(1,Number(v)||1)}
 else if(k==='refresh'){cache=null;ui.page=1}
 else return;
 repaint();
});
document.addEventListener('change',e=>{
 const fields={'rt-period':'period','rt-start':'start','rt-end':'end','rt-org':'org','rt-class':'classId','rt-subject':'subject'};
 const k=fields[e.target.id];if(!k||P.student()&&['org','classId'].includes(k))return;
 ui[k]=e.target.value;ui.page=1;if(k==='org')ui.classId='';repaint();
});
document.addEventListener('input',e=>{if(e.target.id!=='rt-query')return;ui.query=e.target.value;ui.page=1;const pos=e.target.selectionStart;repaint();const f=document.getElementById('rt-query');f?.focus();try{f?.setSelectionRange(pos,pos)}catch{}});
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.ailam&&e.data.kind==='presentation'&&window.AilamEntry?.isActive()&&state.view==='rankings'){const p=e.data.rightsByView?.rankings?.view;if(p===false)repaint()}});
window.AilamRankings={render,aggregate,rank,grades,range,sortRows,availableOrgs,METRICS,CHOICES};
})();
