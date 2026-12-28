// Configuration specific to the three workstreams of 1.5.
window.Ailam15 = (() => {
 'use strict';
 const id='ailam-1.5-static', rating='4ef89a6d-c098-4bde-9832-5af4988bbe30';
 const planning='Учебно-методическое планирование и организация обучения';
 const preview={mode:'ministry',actor:'minister',mid:'overview',requestedRole:'',onlyVersion:true};
 const titles={'lms-journal':'Электронный журнал',periods:'Учебный календарь и периоды',directories:'Справочник предметов'};
 const school=['lms-schedule','lms-journal','learners','teaching','rooms'];
 const plan=['periods','directories','plans','classes'];
 function catalog(source){
  const c=structuredClone(source);
  c.sections.find(s=>s.id==='s3').name='Основное образование';
  c.sections.find(s=>s.id==='s5').name=planning;
  for(const m of c.modules){
   if(Object.hasOwn(titles,m.id))m.name=titles[m.id];
   if(m.id==='classes')m.sectionId='s5';
   if(m.id==='directories')m.description='Предметы и виды занятий организации.';
  }
  c.modules.splice(c.modules.findIndex(m=>m.id==='rooms'),0,{id:'teaching',name:'Педагоги',sectionId:'s3',description:'Педагогический состав, предметы и связь с расписанием.',archived:false});
  return c;
 }
 function stages(root,c,v,open){
  const modules=new Map(c.modules.map(m=>[m.id,m.name]));
  const targets=[];
  function link(mid,step,label=modules.get(mid),actor='school-director',mode='school'){
   if(!Object.hasOwn(v.items,mid))return '';
   const k=targets.push({...preview,mid,actor,mode,step})-1;
   return '<button data-go15="'+k+'">'+label+' <span aria-hidden="true">↗</span></button>';
  }
  const dash=(label,step)=>link('overview',step,label,'minister','ministry');
  const group=(num,name,desc,buttons)=>'<section><small>'+num+'</small><h2>'+name+'</h2><p>'+desc+'</p><div>'+buttons+'</div></section>';
  root.innerHTML='<div class="steps15"><h1>Айлам 1.5 · Этапы разработки</h1>'+
    group('Этап 1','Дашборд','Министерство и УО сравнивают школы. Можно сохранить отчёт до подключения источника.',
     dash('Конструктор аналитических отчётов','report')+dash('Готовые наборы виджетов','sets')+dash('Персональные дашборды','boards'))+
    group('Этап 2А','Основное образование','Первые источники данных — Цифровой паспорт, импорт и ручной ввод. По мере готовности подключаем журнал и расписание.',
     school.map(m=>link(m,'school')).join('')+link(rating,'ratings','Рейтинги','rankadmin','ministry')+dash('Дашборд','boards'))+
    group('Этап 2Б · Параллельно с 2А','Учебный процесс · Просмотр','Школа проверяет загруженные сведения. Те же справочники понадобятся для ведения учебного процесса.',
     plan.map(m=>link(m,'read')).join(''))+
    group('Этап 3',planning,'Директор, его заместитель и администратор школы могут подготовить изменения. Черновики хранятся в этом браузере отдельно от действующих данных.',
     plan.map(m=>link(m,'draft')).join(''))+'</div>';
  for(const btn of root.querySelectorAll('[data-go15]'))btn.onclick=()=>open(targets[btn.dataset.go15]);
 }
 return {id,preview,catalog,stages};
})();
