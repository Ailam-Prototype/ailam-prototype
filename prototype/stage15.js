(() => {
 'use strict';
 const P=window.AilamPortal, A=P.A, ui=window.AilamPortalUI, M=window.AilamManagement;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const options=(xs,v)=>xs.map(([k,n])=>'<option value="'+esc(k)+'"'+(String(k)===String(v)?' selected':'')+'>'+esc(n)+'</option>').join('');
 const button=(act,label,value='',css='')=>'<button type="button" class="'+css+'" data-go="'+esc(act)+'" data-arg="'+esc(value)+'">'+esc(label)+'</button>';
 const select=(k,label,xs,v)=>'<label>'+esc(label)+'<select name="'+k+'">'+options(xs,v)+'</select></label>';
 const input=(k,label,v='',attrs='')=>'<label>'+esc(label)+'<input name="'+k+'" value="'+esc(v)+'" '+attrs+'></label>';
 const table=(headers,rows)=>'<div class="sv-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<p>Нет данных</p>')+'</div>';
 const names={teaching:'Педагоги',periods:'Учебный календарь и периоды',directories:'Справочник предметов',plans:'Учебные планы',classes:'Классы и группы'};
 const views=['overview',...Object.keys(names)];
 const schools=()=>P.visibleEducation().filter(o=>(!ui.ui.scope||ui.ui.scope===o.id)&&o.type==='ОО');
 const orgs=()=>P.visibleEducation().filter(o=>!ui.ui.scope||ui.ui.scope===o.id);
 const may=(m,right='view')=>P.allowed(m)&&window.AilamPreviewPermissions?.allowed(m,right)!==false;
 const get=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};
 const save=(k,value)=>{try{localStorage.setItem(k,JSON.stringify(value));return true}catch{alert('Не удалось сохранить изменения в браузере. Проверьте доступное место.');return false}};
 let owner='',page='summary',picked='',edit=false,editing='',board=0,report=null,courseOrg='',view='',query='',pending=null;
 const boardKey=()=>'panels/'+P.actor().id;
 const boards=()=>get(boardKey(),[{name:'Мой дашборд',widgets:[]}]);
 const metrics={
  students:['Обучающиеся','learners','Цифровой паспорт'],
  teachers:['Педагоги','teaching','Цифровой паспорт'],
  rooms:['Кабинеты','rooms','Цифровой паспорт'],
  assignments:['Открытые поручения и исполнения','tasks','Поручения'],
  late:['Просроченные поручения и исполнения','tasks','Поручения'],
  attendance:['Посещаемость','lms-journal','Электронный журнал',1],
  quality:['Доля оценок «4» и «5»','lms-journal','Электронный журнал',1],
  perLesson:['Оценок на занятие','lms-journal','Электронный журнал',1],
  exam:['Средний балл ГИА','gia','ГИА',1]
 };
 const bundles={'Управление школами':['assignments','late','students'],'Ресурсы школ':['teachers','rooms','students'],'Учебные результаты':['attendance','quality','perLesson','exam']};
 const periods=[['7','Последние 7 дней'],['30','Последние 30 дней'],['90','Последние 90 дней']];
 const title=cfg=>cfg.title||metrics[cfg.metric][0];
 function value(o,cfg,cache){
  const k=cfg.metric;
  if(k==='exam')return null;
  if(k==='students'||k==='teachers')return A.catalog(o.id)[k].length;
  if(k==='rooms')return P.stats([o]).rooms;
  if(['late','assignments'].includes(k)){
   const a=cache['w'+o.id]??=M.workflowRows([o.id]).assignments;
   return a.filter(x=>k==='late'?x.late:!x.done).length;
  }
  const end=A.today(),year=A.yearNow(),from=[A.plus(end,1-Number(cfg.days)),year+'-09-01'].sort().pop();
  const data=cache[o.id+'/'+from]??=A.metrics(A.journal(o.id,year,{},from,end));
  if(k==='perLesson')return data.lessons?Number((data.marks/data.lessons).toFixed(2)):null;
  return data[k]===null?null:data[k]+' %';
 }
 function widget(cfg,cache,actions=''){
  const [label,source,origin,period]=metrics[cfg.metric];
  const rows=schools().filter(o=>!cfg.org||o.id===cfg.org);
  const caption=(cfg.title?label+' · ':'')+origin+' · '+(period?periods.find(([k])=>k===cfg.days)?.[1]:'На текущую дату');
  let body='';
  if(cfg.metric==='exam')body='<p class="sv-empty">Нет данных · источник ГИА не подключён</p>';
  else if(!may(source))body='<p>Нет доступа к источнику</p>';
  else if(!rows.length)body='<p>Нет доступных школ</p>';
  else body=rows.map(o=>{
   let n;
   try{n=value(o,cfg,cache)}catch{n='Источник недоступен'}
   return '<div class="sv-value"><span>'+esc(o.short||o.name)+'</span><strong>'+esc(n??'Нет данных')+'</strong></div>';
  }).join('');
  return '<article><h3>'+esc(title(cfg))+'</h3><small>'+esc(caption)+'</small>'+body+actions+'</article>';
 }
 function boardSelect(bs){return select('board','Дашборд',bs.map((x,i)=>[i,x.name]),board)}
 function dashboard(){
  const bs=boards(),cache={};
  if(!bs[board])board=0;
  const tabs=[['summary','Сводка'],['sets','Наборы виджетов'],['boards','Мои дашборды'],['report','Конструктор отчётов']];
  const bar='<div class="sv15 sv-tabs">'+tabs.map(([k,n])=>button('page',n,k,page===k?'sv-active':'')).join('')+'</div>';
  if(page==='summary')return bar+M.dashboard();
  let body='';
  if(page==='sets'){
   body='<h1>Готовые наборы виджетов</h1>'+boardSelect(bs)+'<div class="sv-grid">'+Object.entries(bundles).map(([name,keys])=>'<article><h3>'+esc(name)+'</h3>'+keys.map(k=>'<div class="sv-value">'+esc(metrics[k][0])+'</div>').join('')+button('bundle','Добавить набор',name,'sv-primary')+'</article>').join('')+'</div>';
  }else if(page==='boards'){
   const widgets=bs[board].widgets;
   body='<h1>Персональные дашборды</h1><div class="sv-line">'+boardSelect(bs)+'<form id="sv-board">'+input('name','Новый дашборд','','required maxlength="60"')+'<button>Создать</button></form></div>'+
    '<div class="sv-line">'+button('page','Добавить отчёт','report','sv-primary')+button('page','Выбрать набор','sets')+'</div>'+
    (widgets.length?'<div class="sv-grid">'+widgets.map((cfg,i)=>widget(cfg,cache,'<div class="sv-line">'+(i?button('move','В начало',i):'')+button('remove','Убрать',i)+'</div>')).join('')+'</div>':'<p class="sv-empty">На дашборде пока нет виджетов.</p>');
  }else{
   const cfg=report||{metric:'students',days:'30',org:'',title:''};
   body='<h1>Конструктор аналитических отчётов</h1><div class="sv-split"><form id="sv-report">'+
    input('title','Название отчёта',cfg.title,'maxlength="85" placeholder="По названию показателя"')+
    select('metric','Показатель',Object.entries(metrics).map(([k,[n]])=>[k,n]),cfg.metric)+
    select('org','Школы',[['','Все доступные школы'],...schools().map(o=>[o.id,o.name])],cfg.org)+
    '<div id="sv-days" '+(metrics[cfg.metric][3]?'':'hidden')+'>'+select('days','Период',periods,cfg.days)+'</div>'+
    boardSelect(bs)+'<div class="sv-line"><button>Сформировать</button><button class="sv-primary" value="pin">Сохранить на дашборде</button></div></form>'+
    '<div id="sv-preview">'+widget(cfg,cache)+'</div></div>';
  }
  return bar+'<section class="sv15 sv-body">'+body+'</section>';
 }
 function teachers(){
  const rows=orgs().filter(o=>!courseOrg||o.id===courseOrg).flatMap(o=>{
   const cat=A.catalog(o.id);
   return cat.teachers.map(t=>[t.name,o.short||o.name,t.subjects.map(id=>cat.subjects.find(x=>x.id===id)?.name).filter(Boolean).join(', '),t.category,t.contractHours]);
  });
  return '<h1>Педагоги</h1><div class="sv-line">'+select('teacherOrg','Организация',[['','Все доступные организации'],...orgs().map(o=>[o.id,o.name])],courseOrg)+input('search','Поиск',query,'type="search" placeholder="Фамилия или предмет"')+'</div><p id="sv-count">Всего педагогов · '+rows.length+'</p>'+table(['Педагог','Организация','Предметы','Категория','Ставка, ч/нед.'],rows.map(r=>r.map(esc)));
 }
 function applySearch(){
  let count=0;
  document.querySelectorAll('.sv15 tbody tr').forEach(tr=>{tr.hidden=!tr.textContent.toLowerCase().includes(query.toLowerCase());if(!tr.hidden)count++});
  const t=document.getElementById('sv-count');if(t)t.textContent='Всего педагогов · '+count;
 }
 const allowedDraft=()=>P.actor().org===picked&&P.D.orgs[picked]?.type==='ОО'&&
  ['school-director','school-deputy','admin'].includes(P.actor().role)&&may(view,'edit');
 const draftKey=()=>['plan',A.yearNow(),picked,view].join('/');
 const fmt=x=>String(x).split('-').reverse().join('.');
 function data(){
  const cat=A.catalog(picked),year=A.yearNow();
  if(view==='periods'){
   const cal=window.AilamSchoolCalendar.read(picked,year);
   return [['Период','Начало','Окончание'],[...cal.quarters,...cal.vacations].sort((a,b)=>a.start.localeCompare(b.start)).map(r=>[r.name,r.start,r.end])];
  }
  if(view==='directories')return [['Предмет','Педагогов'],cat.subjects.map(s=>[s.name,cat.teachers.filter(t=>t.subjects.includes(s.id)).length])];
  if(view==='plans')return [['Учебный план','Учебный год','Статус'],P.read().records.filter(r=>r.org===picked&&r.module==='plans').map(r=>[r.title,r.period,r.status])];
  return [['Класс или группа','Тип','Обучающихся'],cat.classes.flatMap(c=>[[c.name,'Класс',cat.students.filter(s=>s.classId===c.id).length],...cat.groups.filter(g=>g.classId===c.id).map(g=>[c.name+' · '+g.name,'Группа',cat.students.filter(s=>s.groupId===g.id).length])])];
 }
 function planning(){
  const os=orgs();
  if(!os.length)return '<h1>'+names[view]+'</h1><p>Нет доступных организаций.</p>';
  if(!os.some(o=>o.id===picked))picked=os[0].id;
  const can=allowedDraft();if(!can)edit=false;
  const [headers,rows]=data(),drafts=get(draftKey(),{});
  const actions=can?button('toggle',edit?'Просмотр':'Подготовить изменения','','sv-primary'):'';
  let form='';
  if(edit&&editing!==''){
   const row=drafts[editing]||rows[editing];
   form='<form id="sv-edit">'+input('name',headers[0],row[0],'required maxlength="125"')+
    (view==='periods'?input('start','Начало',row[1],'type="date" required')+input('end','Окончание',row[2],'type="date" required'):view==='plans'?input('period','Учебный год',row[1],'maxlength="16" required'):'')+
    '<button class="sv-primary">Сохранить черновик</button>'+button('cancel','Отмена')+'</form>';
  }
  return '<h1>'+names[view]+'</h1><div class="sv-line">'+select('orgPick','Организация',os.map(o=>[o.id,o.name]),picked)+
    '<span class="sv-tag">'+(edit?'Черновики · Этап 3':'Только просмотр')+'</span>'+actions+'</div>'+form+
    table(edit?[...headers,'Действия']:headers,rows.map((src,i)=>{
     const draft=edit&&drafts[i],row=draft||src;
     const cells=row.map((v,j)=>esc(view==='periods'&&j?fmt(v):v));
     if(draft)cells[0]+='<small>Черновик</small>';
     if(edit)cells.push(button('change','Изменить',i)+(draft?button('undo','Сбросить',i):''));
     return cells;
    }));
 }
 function render(v){
  if(owner!==P.actor().id){owner=P.actor().id;report=null;page='summary';picked=courseOrg=query=editing='';edit=false;board=0}
  if(v!==view){editing='';query='';view=v}
  if(pending?.actor===owner&&pending.view===v){
   if(['boards','report','sets'].includes(pending.step15))page=pending.step15;
   if(['draft','read'].includes(pending.step15)){edit=pending.step15==='draft';editing=''}
   pending=null;
  }
  if(v==='overview')return dashboard();
  return '<section class="sv15 sv-body">'+(v==='teaching'?teachers():planning())+'</section>';
 }
 function refresh(){ui.main();if(view==='teaching')applySearch()}
 function reportConfig(form){
  const cfg=Object.fromEntries(new FormData(form));cfg.title=cfg.title.trim();return {metric:cfg.metric,title:cfg.title,days:cfg.days,org:cfg.org};
 }
 function pin(items){
  const bs=boards(),b=bs[board];
  for(const item of items)if(!b.widgets.some(w=>w.metric===item.metric&&w.title===item.title&&w.org===item.org&&w.days===item.days))b.widgets.push(item);
  if(save(boardKey(),bs)){page='boards';refresh()}
 }
 window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===parent&&e.data?.ailam&&e.data.kind==='context'&&e.data.step15)pending=e.data;
 });
 document.addEventListener('click',e=>{
  const btn=e.target.closest('.sv15 [data-go]');if(!btn||e.defaultPrevented)return;
  const {go,arg}=btn.dataset;
  if(go==='page'){page=arg;report=null}
  else if(go==='bundle'){pin(bundles[arg].map(metric=>({metric,days:'30',org:'',title:''})));return}
  else if(go==='remove'||go==='move'){
   const bs=boards(),ws=bs[board].widgets;
   const [w]=ws.splice(+arg,1);
   if(go==='move'&&w)ws.unshift(w);
   if(!save(boardKey(),bs))return;
  }else if(go==='toggle'&&allowedDraft()){edit=!edit;editing=''}
  else if(go==='change'&&edit&&allowedDraft()){editing=arg}
  else if(go==='cancel'){editing=''}
  else if(go==='undo'&&edit&&allowedDraft()){
   const d=get(draftKey(),{});delete d[arg];if(!save(draftKey(),d))return;editing='';
  }else return;
  refresh();
  if(go==='change')document.querySelector('#sv-edit input')?.focus();
 });
 document.addEventListener('input',e=>{
  const t=e.target;if(!t.closest('.sv15'))return;
  if(t.name==='search'){query=t.value;applySearch()}
  if(t.form?.id==='sv-report'&&t.name!=='board'){
   document.getElementById('sv-preview').innerHTML='<p>Сформируйте отчёт для просмотра.</p>';
  }
 });
 document.addEventListener('change',e=>{
  const t=e.target;if(!t.closest('.sv15'))return;
  if(t.name==='teacherOrg'){courseOrg=t.value;refresh()}
  if(t.name==='orgPick'){picked=t.value;editing='';edit=false;refresh()}
  if(t.name==='board'){board=Number(t.value);if(page==='boards')refresh()}
  if(t.form?.id==='sv-report'&&t.name==='metric')document.getElementById('sv-days').hidden=!metrics[t.value][3];
 });
 document.addEventListener('submit',e=>{
  const f=e.target;if(!f.closest('.sv15'))return;
  e.preventDefault();
  const values=Object.fromEntries(new FormData(f));
  if(f.id==='sv-report'){
   report=reportConfig(f);board=Number(values.board);
   if(e.submitter?.value==='pin')pin([report]);else refresh();
  }else if(f.id==='sv-board'){
   const bs=boards(),name=values.name.trim();
   if(!name||bs.some(b=>b.name.toLowerCase()===name.toLowerCase()))return alert('Введите уникальное название дашборда.');
   bs.push({name,widgets:[]});if(save(boardKey(),bs)){board=bs.length-1;refresh()}
  }else if(f.id==='sv-edit'&&editing!==''&&edit&&allowedDraft()){
   if(!values.name.trim())return alert('Введите название.');
   const d=get(draftKey(),{}),rows=data()[1],row=[...rows[editing]];
   row[0]=values.name.trim();
   if(rows.some((r,i)=>String(i)!==editing&&(d[i]||r)[0].toLowerCase()===row[0].toLowerCase()))return alert('Название уже используется.');
   if(view==='periods'){
    const cal=window.AilamSchoolCalendar.read(picked,A.yearNow());
    if(values.start>values.end||values.start<cal.start||values.end>cal.end)return alert('Укажите даты в пределах учебного года в правильном порядке.');
    if(rows.some((r,i)=>String(i)!==editing&&(d[i]||r)[1]<=values.end&&(d[i]||r)[2]>=values.start))return alert('Периоды пересекаются.');
    row[1]=values.start;row[2]=values.end;
   }
   if(view==='plans'){if(!values.period.trim())return alert('Укажите учебный год.');row[1]=values.period.trim();row[2]='На подготовке'}
   d[editing]=row;if(save(draftKey(),d)){editing='';refresh()}
  }
 });
 window.Stage15={has:v=>views.includes(v),render};
})();
