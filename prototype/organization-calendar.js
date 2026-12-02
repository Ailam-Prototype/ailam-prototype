(function organizationCalendar(){
'use strict';
const S=window.AilamSchoolCalendar,A=window.AilamAcademic,P=window.AilamPortal,C=window.AilamWorkflow.core;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const clone=x=>JSON.parse(JSON.stringify(x));
const DAYS=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const SHORT=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const TYPES={school:'Рабочий / учебный день',weekend:'Выходной',holiday:'Праздничный день',vacation:'Каникулы',outside:'Вне учебного периода'};
const validTime=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const mins=x=>Number(x.slice(0,2))*60+Number(x.slice(3));
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const length=(start,end)=>validTime(start)&&validTime(end)?mins(end)-mins(start):0;
const duration=n=>n<0?'—':((Math.floor(n/60)?Math.floor(n/60)+' ч ':'')+(n%60||!Math.floor(n/60)?n%60+' мин':'')).trim();
const daysIn=c=>Array.isArray(c.workDays)?[...c.workDays].sort((a,b)=>a-b):Array.from({length:c.week},(_,i)=>i+1);
const timeBounds=bells=>({start:bells.map(b=>b.start).sort()[0]||'09:00',end:bells.map(b=>b.end).sort().at(-1)||'10:00'});
const monthTitle=m=>A.date(m+'-01').toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
const dateText=d=>A.date(d).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthShift=(m,n)=>{const d=A.date(m+'-01');d.setUTCMonth(d.getUTCMonth()+n);return A.iso(d).slice(0,7)};
function normalized(c){
 const next=clone(c);
 next.workDays=daysIn(c);next.week=next.workDays.length;
 next.shiftHours=Object.fromEntries([1,2].map(n=>[n,c.shiftHours?.[n]||timeBounds(c.bells.filter(b=>b.shift===n))]));
 const bounds={start:Object.values(next.shiftHours).map(x=>x.start).sort()[0],end:Object.values(next.shiftHours).map(x=>x.end).sort().at(-1)};
 next.workHours=Object.fromEntries(DAYS.map((_,i)=>[i+1,c.workHours?.[i+1]||{...bounds}]));
 return next
}
function validateConfig(c){
 // Old calendar snapshots remain readable. Extended rules are checked on all new writes/reads.
 if(c.workDays===undefined&&c.workHours===undefined&&c.shiftHours===undefined)return;
 if(!Array.isArray(c.workDays)||!c.workDays.length||c.workDays.length>7||new Set(c.workDays).size!==c.workDays.length||c.workDays.some(d=>!Number.isInteger(d)||d<1||d>7)||c.week!==c.workDays.length)throw Error('Выберите рабочие дни недели.');
 for(const n of [1,2]){
 const s=c.shiftHours?.[n];
 if(!s||!validTime(s.start)||!validTime(s.end)||s.start>=s.end)throw Error('Проверьте начало и окончание '+n+' смены.');
 const bells=c.bells.filter(b=>b.shift===n).sort((a,b)=>a.number-b.number);
 if(!bells.length)throw Error('Добавьте хотя бы один интервал в '+n+' смену.');
 for(const [i,b] of bells.entries()){
 if(!Number.isInteger(b.number)||b.number<1||b.number>8)throw Error('Проверьте номер интервала.');
 if(!validTime(b.start)||!validTime(b.end)||b.start>=b.end||b.start<s.start||b.end>s.end)throw Error(n+' смена, урок '+b.number+': интервал выходит за границы смены или имеет неверную длительность.');
 if(i&&b.start<bells[i-1].end)throw Error(n+' смена: интервалы уроков пересекаются.');
 }
 }
 for(const d of c.workDays){
 const h=c.workHours?.[d];
 if(!h||!validTime(h.start)||!validTime(h.end)||h.start>=h.end)throw Error(DAYS[d-1]+': проверьте время работы школы.');
 if(Object.values(c.shiftHours).some(s=>s.start<h.start||s.end>h.end))throw Error(DAYS[d-1]+': смены должны находиться в пределах времени работы школы.');
 }
}
function generate(start,end,count,lesson,breakLength){
 if(!validTime(start)||!validTime(end)||start>=end)throw Error('Укажите границы смены.');
 if(!Number.isInteger(count)||count<1||count>8||!Number.isInteger(lesson)||lesson<1||lesson>180||!Number.isInteger(breakLength)||breakLength<0||breakLength>180)throw Error('Укажите от 1 до 8 интервалов, длительность урока и перемены в минутах.');
 const a=mins(start),b=mins(end),last=a+count*lesson+(count-1)*breakLength;
 if(last>b)throw Error('Интервалы не помещаются в смену. Измените длительность смены, урока или перемен.');
 return Array.from({length:count},(_,i)=>({number:i+1,start:clock(a+i*(lesson+breakLength)),end:clock(a+i*(lesson+breakLength)+lesson)}))
}
let ctx=null,session=null,calendarUi=new Map();
const canView=id=>!!P.actor()&&!P.student()&&P.visibleOrg(id)&&P.allowed('lms-schedule')&&window.AilamPreviewPermissions?.allowed('lms-schedule','view')!==false;
const canEdit=id=>canView(id)&&S.canEdit(id)&&window.AilamPreviewPermissions?.allowed('lms-schedule','edit')!==false;
const btn=(action,label,val='',extra='',primary=false)=>`<button type="button" class="button ${primary?'primary':'secondary'} oc-btn" data-oc="${action}" data-oc-value="${esc(val)}" ${extra}>${esc(label)}</button>`;
const panel=(title,body,actions='')=>`<section class="oc-panel"><header><h2>${esc(title)}</h2>${actions}</header>${body}</section>`;
const noRows=cols=>`<tr><td class="oc-empty" colspan="${cols}">Записей нет</td></tr>`;
const field=(name,label,value='',type='text',extra='')=>`<label class="oc-label"><span>${esc(label)}</span><input type="${type}" name="${esc(name)}" value="${esc(value)}" ${extra}></label>`;
const options=(items,value)=>items.map(([id,n])=>`<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(n)}</option>`).join('');
const select=(name,label,items,value,extra='')=>`<label class="oc-label"><span>${esc(label)}</span><select name="${esc(name)}" ${extra}>${options(items,value)}</select></label>`;
const refresh=()=>{if(state.view==='lms-schedule')window.AilamPortalUI.main()};
function getUi(id,year,c){
 const key=P.actor().id+'|'+id+'|'+year;
 if(!calendarUi.has(key)){const today=A.today();calendarUi.set(key,{month:(today>=c.start&&today<=c.end?today:c.start).slice(0,7)})}
 const u=calendarUi.get(key);
 if(u.month<c.start.slice(0,7)||u.month>c.end.slice(0,7))u.month=c.start.slice(0,7);
 return u
}
function weekMarkup(c){
 const active=new Set(c.workDays);
 return `<div class="oc-week-table"><table class="oc-table"><thead><tr><th>День недели</th><th>График</th><th>Время работы</th></tr></thead><tbody>${DAYS.map((d,i)=>{const n=i+1,h=c.workHours[n];return `<tr><td>${d}</td><td><span class="${active.has(n)?'oc-work-label':'oc-off-label'}">${active.has(n)?'Рабочий':'Выходной'}</span></td><td>${active.has(n)?esc(h.start+'–'+h.end):'—'}</td></tr>`}).join('')}</tbody></table></div>`
}
function shiftMarkup(c,n){
 const s=c.shiftHours[n],bells=c.bells.filter(b=>b.shift===n).sort((a,b)=>a.number-b.number);
 return `<section class="oc-shift"><div class="oc-shift-head"><h3>${n} смена</h3><span>${esc(s.start+'–'+s.end)} · ${esc(duration(length(s.start,s.end)))}</span></div><div class="oc-scroll"><table class="oc-table"><thead><tr><th>Урок</th><th>Начало</th><th>Окончание</th><th>Длительность</th><th>Перемена после</th></tr></thead><tbody>${bells.map((b,i)=>`<tr><td>${b.number}</td><td>${b.start}</td><td>${b.end}</td><td>${length(b.start,b.end)} мин</td><td>${i===bells.length-1?'—':length(b.end,bells[i+1].start)+' мин'}</td></tr>`).join('')||noRows(5)}</tbody></table></div></section>`
}
function monthGrid(c,u){
 const first=u.month+'-01',start=A.monday(first),last=A.date(first);last.setUTCMonth(last.getUTCMonth()+1,0);
 const lastDate=A.iso(last),count=Math.ceil((Math.round((A.date(lastDate)-A.date(start))/86400000)+1)/7)*7;
 return `<div class="oc-month-head"><div class="oc-month-nav">${btn('prev','‹','','aria-label="Предыдущий месяц" '+(u.month<=c.start.slice(0,7)?'disabled':''))}<strong>${esc(monthTitle(u.month))}</strong>${btn('next','›','','aria-label="Следующий месяц" '+(u.month>=c.end.slice(0,7)?'disabled':''))}${btn('today','Сегодня')}</div><small>${S.schoolDays(c,first<c.start?c.start:first,lastDate>c.end?c.end:lastDate)} учебных дней</small></div><div class="oc-month-grid">${SHORT.map(x=>`<div class="oc-weekday">${x}</div>`).join('')}${Array.from({length:count},(_,i)=>{
 const d=A.plus(start,i),info=S.dayInfo(c,d),other=d.slice(0,7)!==u.month,blocked=d<c.start||d>c.end||other,actual=info.type==='school';
 const work=c.workHours[A.date(d).getUTCDay()||7];
 return `<button type="button" class="oc-date oc-date-${info.type} ${other?'oc-other-month':''} ${d===A.today()?'oc-today':''}" data-oc="day" data-oc-value="${d}" ${blocked?'disabled':''} aria-label="${esc(dateText(d)+', '+info.label)}"><strong>${Number(d.slice(8))}</strong><span>${esc(other?'':actual?'Рабочий':info.label)}</span>${actual&&!other?`<small>${esc(work.start+'–'+work.end)}</small>`:''}${info.exception&&!other?'<i aria-label="Индивидуальное правило">•</i>':''}</button>`
 }).join('')}</div><div class="oc-legend"><span><i class="oc-dot oc-date-school"></i>Рабочий день</span><span><i class="oc-dot oc-date-weekend"></i>Выходной</span><span><i class="oc-dot oc-date-holiday"></i>Праздник</span><span><i class="oc-dot oc-date-vacation"></i>Каникулы</span></div>`
}
function periodsMarkup(c){
 const periodRows=[...c.quarters,...c.vacations].map(x=>`<tr><td>${esc(x.name)}</td><td>${dateText(x.start)} — ${dateText(x.end)}</td></tr>`).join('');
 return `<div class="oc-periods"><div class="oc-period-range"><span>Учебный год</span><strong>${dateText(c.start)} — ${dateText(c.end)}</strong></div><table class="oc-table"><tbody>${periodRows}</tbody></table></div><div class="oc-periods"><h3>Праздничные дни</h3><table class="oc-table"><tbody>${[...c.holidays].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td>${dateText(x.date)}</td><td>${esc(x.name)}</td></tr>`).join('')||noRows(2)}</tbody></table></div><div class="oc-periods"><h3>Изменения отдельных дней</h3><table class="oc-table"><tbody>${Object.entries(c.exceptions).sort(([a],[b])=>a.localeCompare(b)).map(([d,x])=>`<tr><td>${btn('day',dateText(d),d)}</td><td>${esc(TYPES[x.type])}</td></tr>`).join('')||noRows(2)}</tbody></table></div>`
}
function render(u){
 if(session&&(session.id!==u.org||session.year!==u.year||session.actor!==P.actor()?.id))close();
 if(!canView(u.org))return '<div class="oc-empty">Календарь организации недоступен.</div>';
 S.bind(u.org,u.year);const c=normalized(S.read(u.org,u.year)),ui=getUi(u.org,u.year,c),edit=canEdit(u.org);
 ctx={id:u.org,year:u.year,actor:P.actor().id,ui};
 return `<section class="oc-workspace"><div class="oc-top-grid">${panel('График работы',weekMarkup(c),edit?btn('edit','Настроить','','',true):'')}${panel('Смены и интервалы уроков',`<div class="oc-shifts">${[1,2].map(n=>shiftMarkup(c,n)).join('')}</div>`,edit?btn('edit','Настроить интервалы'): '')}</div><div class="oc-bottom-grid">${panel('Календарь',monthGrid(c,ui))}${panel('Учебные периоды',periodsMarkup(c),edit?btn('periods','Редактировать'):'')}</div></section>`
}
function modal(title,body,action,config){
 let d=$('oc-dialog');
 if(!d){d=document.createElement('dialog');d.id='oc-dialog';d.className='oc-dialog';document.body.appendChild(d);d.addEventListener('close',()=>{if(!d.open)session=null})}
 session={...ctx,action,revision:config.revision,config:clone(config)};
 d.innerHTML=`<header><h2>${esc(title)}</h2><button class="oc-close" type="button" data-oc="close" aria-label="Закрыть">×</button></header><form id="oc-form"><div class="oc-modal-body">${body}</div><p id="oc-error" class="oc-error" role="alert"></p><footer>${btn('close',action==='view'?'Закрыть':'Отмена')}${action==='view'?'':'<button type="submit" class="button primary oc-btn">Сохранить</button>'}</footer></form>`;
 if(!d.open)d.showModal()
}
function close(){const d=$('oc-dialog');if(d?.open)d.close();session=null}
function ensure(){
 if(!session||!ctx||session.id!==ctx.id||session.year!==ctx.year||window.AilamAcademicUI.state().org!==session.id||window.AilamAcademicUI.state().year!==session.year||session.actor!==P.actor()?.id||!canEdit(session.id)||state.view!=='lms-schedule'||window.AilamAcademicUI.state().scheduleTab!=='calendar')throw Error('Контекст изменился. Откройте настройки заново.');
}
function workRow(n,c){
 const active=c.workDays.includes(n),h=c.workHours[n];
 return `<tr data-oc-workday="${n}"><td>${DAYS[n-1]}</td><td><label class="oc-check"><input name="workDay" type="checkbox" value="${n}" ${active?'checked':''} data-oc-work-check><span>Рабочий</span></label></td><td><input aria-label="${DAYS[n-1]}: начало работы" name="workStart${n}" type="time" value="${esc(h.start)}" ${active?'required':'disabled'}></td><td><input aria-label="${DAYS[n-1]}: окончание работы" name="workEnd${n}" type="time" value="${esc(h.end)}" ${active?'required':'disabled'}></td></tr>`
}
function bellRow(b,n){
 return `<tr data-oc-bell><td data-oc-number>${b.number}<input type="hidden" name="bellNumber${n}" value="${b.number}"></td><td><input type="time" name="bellStart${n}" required value="${esc(b.start)}" aria-label="Начало урока"></td><td><input type="time" name="bellEnd${n}" required value="${esc(b.end)}" aria-label="Окончание урока"></td><td data-oc-length>${length(b.start,b.end)>0?length(b.start,b.end)+' мин':'—'}</td><td>${btn('bell-remove','×',String(n),'aria-label="Убрать интервал"')}</td></tr>`
}
function shiftEditor(c,n){
 const s=c.shiftHours[n],bells=c.bells.filter(b=>b.shift===n).sort((a,b)=>a.number-b.number);
 const first=bells[0],lesson=first?length(first.start,first.end):45,gap=bells[1]?Math.max(0,length(first.end,bells[1].start)):10;
 return `<section class="oc-edit-shift" data-oc-shift="${n}"><h3>${n} смена</h3><div class="oc-form-grid">${field('shiftStart'+n,'Начало смены',s.start,'time','required')}${field('shiftEnd'+n,'Окончание смены',s.end,'time','required')}<div class="oc-duration"><span>Длительность смены</span><strong data-oc-shift-length>${esc(duration(length(s.start,s.end)))}</strong></div></div><div class="oc-scroll"><table class="oc-table oc-edit-table"><thead><tr><th>Урок</th><th>Начало</th><th>Окончание</th><th>Длительность</th><th></th></tr></thead><tbody id="oc-bells-${n}">${bells.map(b=>bellRow(b,n)).join('')}</tbody></table></div><div class="oc-edit-actions">${btn('bell-add','＋ Интервал',String(n))}<details class="oc-generator"><summary>Заполнить интервалы</summary><div class="oc-form-grid">${field('generateCount'+n,'Количество',bells.length||4,'number','min="1" max="8" step="1"')}${field('generateLesson'+n,'Урок, мин',lesson,'number','min="1" max="180" step="1"')}${field('generateBreak'+n,'Перемена, мин',gap,'number','min="0" max="180" step="1"')}</div>${btn('generate','Заполнить',String(n))}</details></div></section>`
}
function settings(){
 if(!ctx||!canEdit(ctx.id))return;const c=normalized(S.read(ctx.id,ctx.year));
 modal('График работы и интервалы уроков',`<section class="oc-edit-week"><h3>Рабочие дни</h3><div class="oc-scroll"><table class="oc-table oc-edit-table"><thead><tr><th>День недели</th><th>Рабочий день</th><th>Начало работы</th><th>Окончание работы</th></tr></thead><tbody>${DAYS.map((_,i)=>workRow(i+1,c)).join('')}</tbody></table></div></section><div class="oc-shift-editors">${[1,2].map(n=>shiftEditor(c,n)).join('')}</div>`,'settings',c)
}
function vacationRow(x={name:'',start:'',end:''}){
 return `<div class="oc-period-edit" data-oc-period-row>${field('vacName','Название',x.name,'text','required maxlength="80"')}${field('vacStart','Начало',x.start,'date','required')}${field('vacEnd','Окончание',x.end,'date','required')}${btn('remove-period','×','','aria-label="Удалить период"')}</div>`
}
function holidayRow(x={name:'',date:''}){
 return `<div class="oc-period-edit oc-holiday-edit" data-oc-period-row>${field('holName','Название',x.name,'text','required maxlength="100"')}${field('holDate','Дата',x.date,'date','required')}${btn('remove-period','×','','aria-label="Удалить праздничный день"')}</div>`
}
function periods(){
 if(!ctx||!canEdit(ctx.id))return;const c=S.read(ctx.id,ctx.year);
 modal('Учебные периоды',`<div class="oc-form-grid">${field('yearStart','Начало учебного года',c.start,'date','required')}${field('yearEnd','Окончание учебного года',c.end,'date','required')}</div><h3>Четверти</h3>${c.quarters.map(q=>`<div class="oc-period-edit"><strong>${esc(q.name)}</strong>${field('quarterStart','Начало',q.start,'date','required')}${field('quarterEnd','Окончание',q.end,'date','required')}</div>`).join('')}<h3>Каникулы</h3><div id="oc-vacations">${c.vacations.map(vacationRow).join('')}</div>${btn('add-vacation','＋ Добавить период')}<h3>Праздничные дни</h3><div id="oc-holidays">${c.holidays.map(holidayRow).join('')}</div>${btn('add-holiday','＋ Добавить дату')}`,'periods',c)
}
function day(d){
 const c=S.read(ctx.id,ctx.year);A.date(d);if(d<c.start||d>c.end)return;
 const info=S.dayInfo(c,d),current=c.exceptions[d],edit=canEdit(ctx.id);
 modal(dateText(d),`<div class="oc-day-current"><span>Тип дня</span><strong>${esc(TYPES[info.type]||info.label)}</strong>${info.detail?`<small>${esc(info.detail)}</small>`:''}</div>${edit?select('dayType','Тип дня',[['default','По графику'],['school','Рабочий / учебный день'],['weekend','Выходной'],['holiday','Праздничный день'],['vacation','Каникулы']],current?.type||'default')+field('reason','Основание',current?.reason||'','text','maxlength="300"'):''}`,edit?'day':'view',c);
 session.date=d
}
function formElement(name){return $('oc-form')?.elements.namedItem(name)}
function renumber(n){
 const rows=$('oc-bells-'+n)?.querySelectorAll('[data-oc-bell]')||[];
 [...rows].forEach((r,i)=>{
 // Slot numbers remain stable; removing one must not reassign existing lessons.
 const a=r.querySelector('input[name="bellStart'+n+'"]').value,b=r.querySelector('input[name="bellEnd'+n+'"]').value;
 r.querySelector('[data-oc-length]').textContent=length(a,b)>0?length(a,b)+' мин':'—';
 });
 const section=$('oc-dialog')?.querySelector('[data-oc-shift="'+n+'"]'),s=formElement('shiftStart'+n)?.value||'',e=formElement('shiftEnd'+n)?.value||'';
 if(section)section.querySelector('[data-oc-shift-length]').textContent=validTime(s)&&validTime(e)&&s<e?duration(length(s,e)):'—'
}
function addBell(n){
 ensure();const root=$('oc-bells-'+n),rows=[...root.querySelectorAll('[data-oc-bell]')];if(rows.length>=8)throw Error('В смене предусмотрено до 8 интервалов.');
 const from=formElement('shiftStart'+n).value,to=formElement('shiftEnd'+n).value;
 const last=rows.at(-1),start=last?.querySelector('input[name="bellEnd'+n+'"]').value||from;
 const number=1+Math.max(0,...rows.map(r=>Number(r.querySelector('input[name="bellNumber'+n+'"]').value)));if(number>8)throw Error('Доступные номера интервалов: от 1 до 8.');
 let a=validTime(start)?mins(start):0,b=validTime(to)?mins(to):0,begin=a+(last?10:0);
 if(begin>=b)throw Error('Увеличьте длительность смены, чтобы добавить интервал.');
 const nextEnd=Math.min(begin+45,b);
 if(nextEnd<=begin)throw Error('Увеличьте длительность смены, чтобы добавить интервал.');
 root.insertAdjacentHTML('beforeend',bellRow({number,start:clock(begin),end:clock(nextEnd)},n));renumber(n)
}
function generateShift(n){
 ensure();
 const rows=generate(formElement('shiftStart'+n).value,formElement('shiftEnd'+n).value,Number(formElement('generateCount'+n).value),Number(formElement('generateLesson'+n).value),Number(formElement('generateBreak'+n).value));
 $('oc-bells-'+n).innerHTML=rows.map(b=>bellRow(b,n)).join('');renumber(n)
}
function collect(fd,s){
 const c=clone(s.config),value=k=>String(fd.get(k)||'').trim();
 if(s.action==='settings'){
 c.workDays=[...new Set(fd.getAll('workDay').map(Number))].sort((a,b)=>a-b);c.week=c.workDays.length;
 c.workHours=Object.fromEntries(DAYS.map((_,i)=>{const n=i+1;return [n,{start:fd.has('workStart'+n)?value('workStart'+n):c.workHours[n].start,end:fd.has('workEnd'+n)?value('workEnd'+n):c.workHours[n].end}]}));
 c.shiftHours=Object.fromEntries([1,2].map(n=>[n,{start:value('shiftStart'+n),end:value('shiftEnd'+n)}]));
 c.bells=[1,2].flatMap(n=>{const starts=fd.getAll('bellStart'+n),ends=fd.getAll('bellEnd'+n),numbers=fd.getAll('bellNumber'+n).map(Number);if(starts.length!==ends.length||numbers.length!==starts.length||new Set(numbers).size!==numbers.length||starts.length<1||starts.length>8)throw Error('Укажите от 1 до 8 интервалов для каждой смены.');return starts.map((start,i)=>({shift:n,number:numbers[i],start,end:ends[i]})).sort((a,b)=>a.number-b.number)});
 validateConfig(c)
 }else if(s.action==='periods'){
 c.start=value('yearStart');c.end=value('yearEnd');const starts=fd.getAll('quarterStart'),ends=fd.getAll('quarterEnd');if(starts.length!==c.quarters.length||ends.length!==c.quarters.length)throw Error('Заполните границы четвертей.');
 c.quarters=c.quarters.map((q,i)=>({...q,start:starts[i],end:ends[i]}));
 const vn=fd.getAll('vacName'),vs=fd.getAll('vacStart'),ve=fd.getAll('vacEnd'),hn=fd.getAll('holName'),hd=fd.getAll('holDate');
 if(vn.length!==vs.length||vn.length!==ve.length||hn.length!==hd.length)throw Error('Заполните даты.');
 c.vacations=vn.map((name,i)=>({name:name.trim(),start:vs[i],end:ve[i]}));c.holidays=hn.map((name,i)=>({name:name.trim(),date:hd[i]}))
 }else if(s.action==='day'){
 const type=value('dayType');if(type==='default')delete c.exceptions[s.date];else if(['school','weekend','holiday','vacation'].includes(type))c.exceptions[s.date]={type,reason:value('reason')||TYPES[type]};else throw Error('Выберите тип дня.')
 }
 return c
}
function saveCalendar(id,year,c,revision,action,detail){
 // Legacy save freezes lesson data first. Roll back both keys if the calendar write fails.
 const keys=['ailam.school-calendar.v1.'+id+'.'+year,'ailam.school-lessons.v1.'+id+'.'+year],before=keys.map(k=>localStorage.getItem(k));
 try{return S.save(id,year,c,revision,action,detail)}
 catch(e){for(let i=0;i<keys.length;i++){try{if(localStorage.getItem(keys[i])!==before[i]){if(before[i]==null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],before[i])}}catch{}}throw e}
}
function report(err){const d=$('oc-dialog'),box=$('oc-error');if(d?.open&&box)box.textContent=err.message||'Не удалось сохранить изменения.';else C.error(err.message||'Не удалось выполнить действие.')}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-oc]');if(!b||b.disabled||document.body.classList.contains('ailam-inspect'))return;const k=b.dataset.oc,v=b.dataset.ocValue||'';
 if(k==='close'){close();return}
 if(!ctx||state.view!=='lms-schedule'||!canView(ctx.id))return;
 if(window.AilamAcademicUI.state().scheduleTab!=='calendar')return;
 try{
 if(k==='edit')settings();
 else if(k==='periods')periods();
 else if(k==='day')day(v);
 else if(k==='prev'||k==='next'||k==='today'){
 const c=S.read(ctx.id,ctx.year),candidate=k==='today'?A.today().slice(0,7):monthShift(ctx.ui.month,k==='prev'?-1:1);
 ctx.ui.month=candidate<c.start.slice(0,7)?c.start.slice(0,7):candidate>c.end.slice(0,7)?c.end.slice(0,7):candidate;refresh()
 }else{
 ensure();const n=Number(v);
 if(k==='bell-add'&&[1,2].includes(n))addBell(n);
 else if(k==='bell-remove'&&[1,2].includes(n)){b.closest('tr').remove();renumber(n)}
 else if(k==='generate'&&[1,2].includes(n))generateShift(n);
 else if(k==='add-vacation'){const root=$('oc-vacations');if(root.children.length>=20)throw Error('До 20 периодов каникул.');root.insertAdjacentHTML('beforeend',vacationRow())}
 else if(k==='add-holiday'){const root=$('oc-holidays');if(root.children.length>=60)throw Error('До 60 праздничных дней.');root.insertAdjacentHTML('beforeend',holidayRow())}
 else if(k==='remove-period')b.closest('[data-oc-period-row]').remove()
 }
 }catch(err){report(err)}
});
document.addEventListener('change',e=>{
 const t=e.target;if(!t.closest?.('#oc-form'))return;
 if(t.hasAttribute('data-oc-work-check'))for(const i of t.closest('tr').querySelectorAll('input[type="time"]')){i.disabled=!t.checked;i.required=t.checked}
 const n=Number(t.closest('[data-oc-shift]')?.dataset.ocShift);if([1,2].includes(n))renumber(n)
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='oc-form')return;e.preventDefault();
 try{ensure();const s=session,fd=new FormData(e.target),next=collect(fd,s);
 S.validate(next,s.year);
 const action=s.action==='settings'?'Изменён график работы и интервалы уроков':s.action==='periods'?'Изменены учебные периоды':'Изменён день '+s.date;
 const detail=s.action==='settings'?daysIn(next).map(d=>SHORT[d-1]+' '+next.workHours[d].start+'–'+next.workHours[d].end).join(', ')+'; '+[1,2].map(n=>n+' смена '+next.shiftHours[n].start+'–'+next.shiftHours[n].end).join('; '):s.action==='periods'?next.start+' — '+next.end:S.dayInfo(next,s.date).label;
 saveCalendar(s.id,s.year,next,s.revision,action,detail);close();refresh()
 }catch(err){report(err)}
});
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.ailam&&e.data.kind==='presentation'&&session&&e.data.actor!==session.actor)close()});
window.AilamOrgCalendar={render,openSettings:settings,normalized,validateConfig,generate,collect,daysIn,saveCalendar};
})();
