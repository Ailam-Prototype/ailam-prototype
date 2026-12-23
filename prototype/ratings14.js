(()=>{
'use strict'
const P=AilamPortal,D=P.D,A=P.A,UI=AilamPortalUI,me=P.actor,K='ailam.ratings.14.2',copy=structuredClone,uid=()=>crypto.randomUUID(),date=()=>A.today(),now=()=>new Date().toLocaleString('ru-RU'),types=['Школы','Классы','Ученики','Учителя','Директора','Свой список'],metrics=['Качество знаний','Посещаемость','Успеваемость','Выполнение заданий','Исполнение поручений','Баллы комиссии'],states=['Черновик','Действует','Приостановлен','Завершён'],schools=['1','2','3'],admins=['rankadmin','rankuo','rankschool'],admin=()=>admins.includes(me().id),teacher=()=>me().role==='teacher',student=()=>P.student(),can=a=>window.AilamPreviewPermissions?.allowed('rankings',a)!==false,create=()=>can('create')&&(admin()||teacher()),own=x=>x&&can('edit')&&(admin()||teacher())&&x.owner===me().id
for(let [id,org,name,title] of [['rankadmin','ministry','Демо · Министерство','Администратор министерства'],['rankuo','education','Демо · Управление','Администратор УО'],['rankschool','1','Демо · Школа','Администратор школы']])D.people[id]={...D.people[D.orgs[org].head],lead:false,role:'admin',id,name,title,org}
const $=q=>document.querySelector('#rr '+q),e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=x=>x==null?'—':Number(x.toFixed(2)).toLocaleString('ru-RU'),round=x=>Math.round((x+1e-8)*100)/100,btn=(a,t,c='',v='')=>`<button type="button" class="${c}" data-r="${a}" data-v="${e(v)}">${t}</button>`,tag=(t,c='')=>`<span class="badge ${c}">${e(t)}</span>`,sm=t=>'<small>'+e(t)+'</small>',box=(...s)=>'<div class="stack">'+s.filter(Boolean).join('')+'</div>',card=(...s)=>'<div class="card">'+box(...s)+'</div>',row=(...s)=>'<div class="flex">'+s.join('')+'</div>',pair=(...s)=>'<div class="pair">'+s.join('')+'</div>',grid=(...s)=>'<div class="grid2">'+s.join('')+'</div>',info=t=>'<div class="info">'+t+'</div>',input=(k,v='',attr='')=>`<input data-f="${k}" value="${e(v)}" ${attr}>`,field=(t,x)=>'<label>'+e(t)+x+'</label>',sel=(k,options,v)=>`<select data-f="${k}">${options.map(o=>{let [a,t]=Array.isArray(o)?o:[o,o];return `<option value="${e(a)}" ${a==v?'selected':''}>${e(t)}</option>`}).join('')}</select>`,tick=(k,t,on)=>`<label class="tick">${input(k,'','type="checkbox" '+(on?'checked':''))}${e(t)}</label>`,table=(h,rows)=>'<div class="tbl"><table><thead><tr>'+h.map(a=>'<th>'+e(a)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>',tr=(cells,a='',v='',c='')=>`<tr class="${c} ${a?'linkrow':''}" ${a?'tabindex="0" data-r="'+a+'" data-v="'+e(v)+'"':''}>${cells.map(x=>'<td>'+x+'</td>').join('')}</tr>`,stat=(a,v,b='')=>card(sm(a)+'<div class="num">'+e(v)+'</div>'+sm(b)),title=(n,t)=>'<h2><span class="ic">'+n+'</span>'+t+'</h2>'
function people(t,orgs=schools.filter(o=>P.visibleOrg(o)),seeded=false){
 return orgs.flatMap(o=>{let c=A.catalog(o),org=D.orgs[o],list=t===0?[org]:t===4?[D.people[org.head]]:t===1?c.classes:t===2?c.students:t===3?c.teachers:[]
 return list.filter(p=>seeded||!teacher()||t===1&&p.id===c.classes[0].id||t===2&&p.classId===c.classes[0].id).map(p=>({id:p.id,org:o,name:p.short||p.name,sub:[org.short,p.className].filter(Boolean).join(' · '),person:p.personId||p.id}))})
}
const current=p=>student()?p.id===me().studentId||p.id===P.ownStudent().classId:p.person===me().id||p.id===me().org
function fresh(t=teacher()?2:0){return {id:uid(),owner:me().id,org:me().org,title:'',desc:'',type:t,people:people(t),start:A.yearNow()+'-09-01',end:(A.yearNow()+1)+'-05-31',period:'Учебный год',status:0,vis:'Все участники',miss:'Без места',tie:'Одинаковое место',ms:[{name:metrics[t===5?5:0],w:100,dir:1,min:0,max:100}],values:{},history:[]}}
function calc(x){
 let rows=x.people.map(p=>{let vals=x.ms.map(m=>x.values[p.id]?.[m.name]??null),part=vals.map((v,j)=>{let m=x.ms[j];return v==null?null:round(m.w*(m.dir==1?v-m.min:m.max-v)/(m.max-m.min))}),score=part.includes(null)&&x.miss==='Без места'?null:round(part.reduce((a,b)=>a+(b||0),0));return {...p,vals,part,score}})
 rows.sort((a,b)=>(b.score??-1)-(a.score??-1)||(x.tie==='Первый показатель'?(b.part[0]??-1)-(a.part[0]??-1):0)||a.name.localeCompare(b.name,'ru'))
 rows.forEach((p,i)=>{let q=rows[i-1];p.place=p.score==null?null:q&&p.score===q.score&&x.tie==='Одинаковое место'?q.place:i+1});return rows
}
function snapshot(x){return {at:x.at,ms:copy(x.ms),rows:calc(x).map(({id,part,score,place})=>({id,part,score,place}))}}
function seed(){
 let items=[[0,'Образовательные результаты школ',[0,1]],[1,'Посещаемость классов',[1]],[2,'Успеваемость · 7 А',[2]],[3,'Работа с заданиями',[3]],[4,'Исполнение поручений',[4]],[0,'Качество знаний',[0]]].map(([t,name,idx],i)=>{
 let x=fresh(t);x.people=people(t,t===2||t===3?['1']:schools,true).filter(p=>t!==2||p.id.startsWith('1-class-0-'));x.owner='rankadmin';x.org='ministry';x.id='demo'+i;x.title=name;x.status=1;x.at='Предыдущий расчёт';x.ms=idx.map((k,j)=>({...x.ms[0],name:metrics[k],w:idx.length>1?[60,40][j]:100}))
 x.people.forEach((p,j)=>x.values[p.id]=Object.fromEntries(idx.map(k=>[metrics[k],i===0?[[83,86,74],[97,90,88]][k][j]:70+(j*13+i*5)%31])))
 x.history=[snapshot(x)];x.people.forEach((p,j)=>x.values[p.id][metrics[idx[0]]]=i===0?[79,89,76][j]:Math.min(100,x.values[p.id][metrics[idx[0]]]+(j%5)-2));x.at=now();x.source='Демонстрационные данные';return x})
 return {items,fav:{}}
}
let legacy=false,activeUser='',db,filter,edit,id,panel,pid,work,imp,msg,question,proposal,answer,back,tab
function reset(){legacy=false;db=null;id=edit=panel=msg=pid=imp=work=null;filter={q:'',type:-1,status:-1};tab=0}
reset()
function load(){if(!db){db=JSON.parse(localStorage.getItem(K)||'null');if(!db){db=seed();store()}}}
function store(){try{localStorage.setItem(K,JSON.stringify(db))}catch(err){db=JSON.parse(localStorage.getItem(K)||'null');throw Error('Не удалось сохранить данные. Проверьте свободное место в браузере.')}}
const visible=x=>own(x)||x.status!==0&&x.type!==5&&(student()?x.people.some(current):x.people.some(p=>P.visibleOrg(p.org))&&(x.vis!=='Только свой результат'||x.people.some(current)||admin()||me().role==='minister')&&(admin()||['minister','school-director','education-head','school-deputy'].includes(me().role)||x.people.some(current)))
const get=()=>db.items.find(x=>x.id===id&&visible(x)),fav=()=>db.fav[me().id]??=[],star=x=>btn('fav',fav().includes(x.id)?'★':'☆','bare star',x.id),status=x=>tag(states[x.status],x.status===1?'good':''),period=x=>x.period+' · '+x.start.split('-').reverse().join('.')+(x.end?' – '+x.end.split('-').reverse().join('.'):'')
function shown(x){return calc(x).filter(p=>own(x)||(student()?x.vis!=='Только свой результат'||current(p):P.visibleOrg(p.org)&&(x.vis!=='Только свой результат'||current(p)||admin()||me().role==='minister')))}
const label=(p,i)=>student()?(current(p)?'Вы':'Участник '+(i+1)):p.name
function home(){
 let list=db.items.filter(x=>visible(x)&&(!filter.mine||x.people.some(current))&&(!filter.author||own(x))&&(!filter.fav||fav().includes(x.id))&&(filter.type<0||x.type==filter.type)&&(filter.status<0||x.status==filter.status)&&x.title.toLowerCase().includes(filter.q.toLowerCase()))
 return box(pair('<h1>Рейтинги</h1>',row(btn('summary','Сводка журнала'),create()?row(btn('excelnew','Импорт Excel'),btn('new','＋ Создать рейтинг','primary')):tag('Просмотр'))), '<div class="tabs">'+['Все',...types].map((t,j)=>j===6&&!create()?'':btn('type',t,filter.type==j-1?'chosen':'',j-1)).join('')+'</div>',pair(row(input('q',filter.q,'type="search" placeholder="Поиск рейтинга"'),sel('status',[[-1,'Все статусы'],...states.map((s,i)=>[i,s]).filter(([i])=>i||create())],filter.status)),row(tick('mine','Мои рейтинги',filter.mine),create()?tick('author','Созданные мной',filter.author):'',tick('fav','Избранное',filter.fav))),list.length?table(['','Рейтинг','Объект',create()?'Участников':'Место','Период','Статус',''],list.map(x=>{let p=shown(x).find(current);return tr([star(x),'<b>'+e(x.title)+'</b>'+sm(x.ms.length===1?'Один показатель':x.ms.length+' '+(x.ms.length<5?'показателя':'показателей')),types[x.type],create()?shown(x).length:p?.place?p.place+' из '+x.people.length:'—',e(x.period),status(x),'›'],'open',x.id)})):card('Нет подходящих рейтингов',btn('clear','Сбросить фильтры')),pair(sm('Найдено рейтингов · '+list.length),sm('Данные сохраняются в этом браузере')))
}
function editor(x){
 let sum=x.ms.reduce((s,m)=>s+Number(m.w),0)
 return box(pair(row(btn('cancel','←','bare'),'<h1>'+(id?'Изменение рейтинга':'Создание рейтинга')+'</h1>'),btn('ai','✦ Помощь с настройкой','chosen')),
 grid(box(card(title(1,'Основная информация'),field('Название',input('title',x.title,'placeholder="Например, качество знаний" maxlength="120"')),field('Описание',input('desc',x.desc,'placeholder="Что сравниваем"')),grid(field('Объект',sel('type',(teacher()?[1,2]:[0,1,2,3,4,5]).map(t=>[t,types[t]]),x.type)),field('Период',sel('period',['Учебный год','I четверть','II четверть','III четверть','IV четверть','Свой период'],x.period))),grid(field('Начало',input('start',x.start,'type="date"')),field('Окончание',input('end',x.end,'type="date"')))),
 card(title(2,'Участники и данные'),pair('<b>'+types[x.type]+' · '+x.people.length+'</b>',btn('people','Выбрать участников')),sm(x.type===5?'Свой список доступен только автору.':x.people.slice(0,3).map(p=>p.name).join(', ')+(x.people.length>3?' и ещё '+(x.people.length-3):'')),row(btn('values','Ввести данные'),btn('import','Импорт Excel'),btn('template','↓ Шаблон')),x.type<4?btn('journal','Обновить из журнала'):'',sm(x.source||'Добавьте значения перед публикацией.'))),
 box(card(pair(title(3,'Показатели'),btn('add','＋ Добавить')),x.ms.map((m,i)=>box('<div class="metricrow">'+field('Показатель',input('m'+i+'name',m.name,'list="rmetrics" maxlength="70"'))+field('Вес, %',input('m'+i+'w',m.w,'type="number" min="0" max="100"'))+btn('remove','×','',i)+'</div>',row(sel('m'+i+'dir',[[1,'Больше — лучше'],[-1,'Меньше — лучше']],m.dir),field('От',input('m'+i+'min',m.min,'type="number" class="score"')),field('До',input('m'+i+'max',m.max,'type="number" class="score"'))))).join(''),'<datalist id="rmetrics">'+metrics.map(t=>'<option>'+t+'</option>').join('')+'</datalist>',pair(btn('equal','Распределить поровну','bare'),'<b id="rsum" class="'+(sum===100?'good':'bad')+'">Итого '+num(sum)+'%</b>')),
 card(title(4,'Правила и публикация'),grid(field('Нет значения',sel('miss',['Без места','Ноль за показатель'],x.miss)),field('Равные баллы',sel('tie',['Одинаковое место','Первый показатель','По алфавиту'],x.tie))),field('Видимость',sel('vis',['Все участники','Только свой результат'],x.vis)),sm('Значение приводится к шкале 0–100 по заданному диапазону и умножается на вес.')))),
 '<div class="foot pair">'+btn('cancel','Отмена')+row(!id||x.status===0?btn('draft','Сохранить черновик'):'',btn('preview','Предпросмотр'),btn('save',id&&x.status?'Сохранить и пересчитать':'Опубликовать','primary'))+'</div>')
}
function validate(x,full=true){
 if(x.ms.some(m=>['__proto__','constructor','prototype'].includes(norm(m.name))))throw Error('Выберите другое название показателя.');if(!x.ms.length||x.ms.some(m=>!m.name.trim()||!Number.isFinite(m.w)||m.w<=0||!Number.isFinite(m.min)||!Number.isFinite(m.max)||m.min>=m.max)||new Set(x.ms.map(m=>norm(m.name))).size!==x.ms.length)throw Error('Проверьте названия, веса и диапазоны. Показатели должны быть уникальными, вес положительным, минимум ниже максимума.')
 if(!full)return
 if(!x.title.trim()||!x.people.length||!x.start||x.end&&x.end<x.start)throw Error('Укажите название, участников и корректные даты.')
 if(round(x.ms.reduce((s,m)=>s+m.w,0))!==100)throw Error('Сумма весов должна быть равна 100%.')
 for(let p of x.people)for(let m of x.ms){let v=x.values[p.id]?.[m.name];if(v!=null&&(!Number.isFinite(v)||v<m.min||v>m.max))throw Error(p.name+' · '+m.name+' вне диапазона '+m.min+'…'+m.max)}
 if(!x.people.some(p=>x.ms.some(m=>x.values[p.id]?.[m.name]!=null))||!calc(x).some(p=>p.place))throw Error('Нет результатов. Заполните данные участников или измените правило пропусков.')
}
function save(x,s,record=true){
 let old=db.items.find(a=>a.id===x.id)
 if(!own(x)||old&&!own(old))throw Error('Недостаточно прав')
 if(s===0){if(!x.title.trim())throw Error('Введите название черновика')}else validate(x)
 if(old&&old.status&&record)x.history=[snapshot(old),...old.history].slice(0,20)
 x.status=s;x.at=now();db.items=[copy(x),...db.items.filter(a=>a.id!==x.id)];store();id=x.id;edit=panel=null;toast('Рейтинг сохранён')
}
function prev(x,p){return x.history[0]?.rows.find(r=>r.id===p.id)}
function delta(x,p){let q=prev(x,p);if(!p.place||!q?.place||p.place===q.place)return '—';return p.place<q.place?'<b class="good">↑ '+(q.place-p.place)+'</b>':'<b class="bad">↓ '+(p.place-q.place)+'</b>'}
function results(x,preview=false){
 let list=preview?calc(x):shown(x),ranked=list.filter(p=>p.place),first=ranked[0],mean=ranked.reduce((s,r)=>s+r.score,0)/ranked.length,personal=student()||x.vis==='Только свой результат'&&!own(x)&&!admin(),p=list.find(current)||first
 return box(!preview&&pair(row(btn('home','← Реестр','bare'),status(x)),row(star(x),!student()&&can('export')?btn('export','↓ Excel'):'',own(x)?btn('actions','•••'):'') ),!preview&&pair('<div><h1>'+e(x.title)+'</h1>'+sm(period(x)+' · '+x.at)+'</div>',own(x)?row(x.status===1?btn('refresh','Обновить данные'):'',x.status!==3?btn('edit',x.status?'Редактировать':'Продолжить','primary'):''):''),
 !preview&&x.desc?sm(x.desc):'',
 !preview&&'<div class="grid3">'+(personal?stat('Ваше место',p?.place||'—')+stat('Ваш балл',num(p?.score)):stat('Лидер',first?.name||'—',num(first?.score)+' из 100')+stat('Средний балл',num(ranked.length?mean:null),'По доступным результатам'))+stat('Участники',list.length,ranked.length+' с результатом')+'</div>',
 !preview&&pair(input('find','','type="search" placeholder="Найти участника"'),row(btn('method','ⓘ Методика','bare'),own(x)?btn('history','История · '+x.history.length,'bare'):'')),
 table(['Место',types[x.type],...x.ms.map(m=>m.name+' · '+m.w+'%'),'Балл ↓','Изменение',''],list.map((p,i)=>tr([p.place&&p.place<4?'<span class="ic">'+p.place+'</span>':p.place||'—','<b>'+e(label(p,i))+'</b>'+(!student()&&x.type!==0?sm(p.sub):''),...p.vals.map(num),'<b>'+num(p.score)+'</b>',delta(x,p),preview?'':'›'],preview?'':'person',p.id,current(p)?'hl':''))),sm('Изменение места относительно предыдущего расчёта · '+(x.source||'Нет данных')))
}
const norm=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' '),value=v=>v==null||String(v).trim()===''?null:Number(String(v).trim().replace(',','.').replace(/%$/,''))
function excel(x,template){
 let list=template?calc(x):shown(x),data=[['Участник',...x.ms.map(m=>m.name),...(!template?['Балл','Место']:[])],...list.map(p=>[p.name,...p.vals,...(!template?[p.score,p.place]:[])])]
 let wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(data);ws['!cols']=data[0].map((v,i)=>({wch:i?Math.max(14,v.length+3):38}));XLSX.utils.book_append_sheet(wb,ws,'Рейтинг');XLSX.writeFile(wb,template?'Ailam-template.xlsx':'Ailam-results.xlsx')
}
function equal(x){let v=Math.floor(10000/x.ms.length)/100;x.ms.forEach((m,j)=>m.w=j===0?round(100-v*(x.ms.length-1)):v)}
function sheet(){
 let ws=imp.book.Sheets[imp.sheet],range=XLSX.utils.decode_range(ws['!ref']||'A1');if(range.e.r>5000||range.e.c>100)throw Error('Допустимо до 5000 строк и 100 столбцов')
 let a=XLSX.utils.sheet_to_json(ws,{header:1,blankrows:true,defval:null,raw:true})
 a.forEach((r,i)=>r.forEach((v,j)=>{let cell=ws[XLSX.utils.encode_cell({r:i+range.s.r,c:j+range.s.c})];if(cell?.t==='e'||cell?.f&&cell.v==null)r[j]='Ошибка формулы';else if(typeof v==='number'&&cell?.z?.includes('%'))r[j]=round(v*100)}))
 a=a.filter(r=>r.some(v=>v!=null&&v!==''))
 if(a.length<2||a[0].length<2)throw Error('Нужны заголовки, имена и числовой столбец.')
 imp.h=a.shift().map((t,j)=>String(t??'Столбец '+(j+1)).trim());imp.rows=a;imp.key=Math.max(0,imp.h.findIndex(h=>/участник|название|фио|школа/i.test(h)))
 if(imp.auto){edit.ms=imp.h.filter((h,i)=>i!==imp.key&&!['место','балл'].includes(norm(h))&&a.some(r=>Number.isFinite(value(r[i])))).slice(0,10).map(name=>({name,w:1,min:0,max:100,dir:1}));if(!edit.ms.length)edit.ms=[{name:imp.h[1],w:100,min:0,max:100,dir:1}];equal(edit)}
 imp.map=edit.ms.map(m=>imp.h.findIndex(h=>norm(h)===norm(m.name)))
}
function inspect(){
 let x=copy(edit),errors=[],seen=new Set(),count=0,cols=imp.map.filter(j=>j>=0),added=0
 if(!imp.rows.length)errors.push('Нет строк для загрузки.');if(!cols.length||new Set([imp.key,...cols]).size!==cols.length+1)errors.push('Сопоставьте разные столбцы имени и показателей.')
 for(let [i,r] of imp.rows.entries()){
 let name=String(r[imp.key]??'').trim(),key=norm(name),match=x.people.filter(p=>norm(p.name)===key||norm(p.id)===key)
 if(!key||seen.has(key)||match.length>1){errors.push('Строка '+(i+2)+' · пустое или повторяющееся имя');continue}
 seen.add(key);let p=match[0]
 if(!p&&x.type===5){p={id:uid(),name,org:x.org};x.people.push(p);added++}
 if(!p){errors.push(name+' · участник не найден в выбранном списке');continue}
 let vals=x.values[p.id]??={}
 x.ms.forEach((m,k)=>{let j=imp.map[k];if(j<0)return;let v=value(r[j]);if(v!=null&&(!Number.isFinite(v)||v<m.min||v>m.max))errors.push(name+' · '+m.name+' ожидается '+m.min+'…'+m.max);vals[m.name]=v})
 count++
 }
 return {x,errors,count,added}
}
function importUI(){
 let opts=imp?.h?.map((t,j)=>[j,t]),res=opts?inspect():null
 return box(info('Первая строка — заголовки. В первой колонке укажите имя участника или его ID. Проценты вводите числом от 0 до 100. Пустая ячейка очищает значение, отсутствующие строки сохраняются.'),row(btn('template','↓ Шаблон Excel'),'<input type="file" id="rfile" accept=".xlsx,.xls,.csv">'),imp?.book?box(sm(imp.filename),field('Лист',sel('sheet',imp.book.SheetNames,imp.sheet))):'',opts&&box(field('Участник',sel('key',opts,imp.key)),grid(...edit.ms.map((m,i)=>field(m.name,sel('map'+i,[[-1,'Пропустить'],...opts],imp.map[i])))),sm('Первые пять строк · '+imp.rows.length+' всего'),table(imp.h,imp.rows.slice(0,5).map(r=>tr(r.map(e)))),res.errors.length?'<div class="err">'+e(res.errors.slice(0,4).join(' · '))+'</div>':info('Строк к загрузке — '+res.count+'. Новых участников — '+res.added+'.'),row(btn('close','Отмена'),res.errors.length?btn('fix','Настроить диапазоны'):btn('applyfile','Применить к форме','primary'))))
}
function journal(){
 let x=edit;validate(x,false)
 let ks=x.ms.map(m=>metrics.indexOf(m.name));if(!ks.some(k=>k>=0&&k<3))throw Error('Добавьте «Качество знаний», «Успеваемость» или «Посещаемость».')
 let year=Number(x.start.slice(0,4))-(x.start.slice(5,7)<'09'?1:0),values=copy(x.values),found=0
 if(!x.start||year<2020||year>2040||x.end&&x.end>(year+1)+'-08-31')throw Error('Выберите период в пределах одного учебного года.')
 for(let org of new Set(x.people.map(p=>p.org))){
 let by=new Map(x.people.filter(p=>p.org===org).map(p=>[p.id,[]])),data=A.read(org,year)
 for(let l of P.lessons(org,year)){
 if(l.date<x.start||l.date>(x.end||date())||!A.past(l)||teacher()&&l.subjectId!=='info')continue
 let report=A.report(l,data);if(!report.conducted)continue
 for(let r of report.rows){let key=[org,l.classId,r.id,l.teacherId][x.type];by.get(key)?.push({...r,lesson:l,conducted:true})}}
 for(let [id,rows] of by){let m=AilamSchoolRecords.metrics(rows);ks.forEach((k,j)=>{if(k<0||k>2)return;let val=[m.quality,m.attendance,m.pass][k];if(val!=null)found++;(values[id]??={})[x.ms[j].name]=val})}
 }
 if(!found)throw Error('За этот период в журнале нет данных по выбранным показателям.')
 x.values=values;x.source='Электронный журнал · '+now();toast('Данные загружены. Проверьте предпросмотр.')
}
function suggest(){
 let q=norm(question),matches=['качеств','посещ','успева','задани','поручен','комисси'].map((s,k)=>[k,q.indexOf(s)]).filter(a=>a[1]>=0).sort((a,b)=>a[1]-b[1]).map(a=>a[0])
 if(!matches.length){proposal=null;return}
 let x=copy(edit),weights=[...q.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map(a=>value(a[1]))
 let quarter=q.match(/(?:^|\s)(iv|iii|ii|i|[1234])(?:-?ю|-?я)?\s*четвер/);if(quarter){let a=quarter[1];x.period=(['I','II','III','IV'][+a-1]||a.toUpperCase())+' четверть';updatePeriod(x)}
 x.ms=matches.map(k=>({name:metrics[k],min:0,max:100,dir:1,w:0}));equal(x)
 if(weights.length===1&&matches.length===2)weights.push(100-weights[0])
 if(weights.length===matches.length)x.ms.forEach((m,j)=>m.w=weights[j])
 else if(matches.length===2&&q.includes('важн')){x.ms[0].w=60;x.ms[1].w=40}
 x.title=x.title||x.ms.map((m,i)=>i?m.name.toLowerCase():m.name).join(' и ')+' · '+types[x.type].toLowerCase()
 proposal=x
}
function analysis(x,p){
 if(!/мест|результ|рост|формул|вес|вклад|балл|динамик|улучш|подня|совет|увелич|сниз|почему|измен/.test(norm(question)))return info('Могу объяснить изменение места, показать вклад показателей или подсказать, как улучшить результат.')
 let q=prev(x,p),list=shown(x),above=list.filter(a=>a.place&&a.place<p.place).at(-1),idx=x.ms.map((m,j)=>j).sort((a,b)=>(x.ms[b].w-p.part[b])-(x.ms[a].w-p.part[a]))[0],parts=[]
 if(p.score==null)return 'Для расчёта не хватает данных. Проверьте показатели без значений.'
 if(q?.score!=null){
 let diff=round(p.score-q.score);parts.push('Балл '+(diff>0?'вырос на '+num(diff):diff<0?'снизился на '+num(-diff):'не изменился')+'. Предыдущий результат — '+num(q.score)+'.')
 if(JSON.stringify(x.history[0].ms)===JSON.stringify(x.ms))x.ms.forEach((m,j)=>{let d=round((p.part[j]||0)-(q.part[j]||0));if(d)parts.push(e(m.name)+' '+(d>0?'добавил':'снизил результат на')+' '+num(Math.abs(d))+' балла.')})
 else parts.push('Правила менялись. Сравнение вкладов требует одинаковой методики.')
 }else parts.push('Первый расчёт. Динамика появится после обновления.')
 if(q?.place&&p.place!==q.place)parts.unshift('Место изменилось с '+q.place+' на '+p.place+'.');if(above)parts.push('До участника на месте '+above.place+' — '+num(above.score-p.score)+' балла.')
 if(/вес|вклад|формул/.test(norm(question)))parts.unshift('Вклады по порядку показателей: '+p.part.map(a=>num(a||0)).join(' + ')+' = '+num(p.score)+'.');if(/улучш|подня|рост|совет|увелич/.test(norm(question))||!q){let m=x.ms[idx];parts.unshift('Наибольший резерв по показателю «'+e(m.name)+'» — '+num(m.w-(p.part[idx]||0))+' балла. Целевое значение — '+num(m.dir==1?m.max:m.min)+'.')}
 return parts.map(a=>'<p>'+a+'</p>').join('')
}
function drawer(x){
 let p=x&&shown(x).find(a=>a.id===pid),v='',t='',wide=false,close=btn('close','×','bare')
 if(panel==='actions'){t='Действия с рейтингом';v=box(x.status!==3&&btn('edit','Редактировать'),btn('copy','Создать копию'),x.status===1&&btn('pause','Приостановить'),x.status===2&&btn('resume','Возобновить'),[1,2].includes(x.status)&&btn('finish','Завершить и зафиксировать'),can('delete')&&btn('delete','Удалить','bad'))}
 if(panel==='delete'){t='Удалить рейтинг?';v=box(sm(x.title),info('Результаты и история будут удалены из этого браузера.'),row(btn('close','Отмена'),btn('destroy','Удалить навсегда','bad')))}
 if(panel==='refresh'){t='Обновить данные';v=box(btn('manual','Ручной ввод'),btn('file','Загрузить Excel'),x.type<4&&btn('sync','Пересчитать из журнала'),sm('Сначала проверьте значения. Изменения вступят в силу после сохранения.'))}
 if(panel==='method'){t='Методика';v=box(info('Балл равен сумме вкладов. Для растущего показателя вклад равен весу × (значение − минимум) / (максимум − минимум). Для обратного направление меняется.'),table(['Показатель','Диапазон','Вес'],x.ms.map(m=>tr([e(m.name),m.min+'…'+m.max+(m.dir==1?' ↑':' ↓'),m.w+'%']))),sm('Пропуски · '+x.miss),sm('Равенство · '+x.tie),sm('Видимость · '+x.vis),sm(x.source))}
 if(panel==='history'){t='История расчётов';v=box(sm(x.history.length?'Последние 20 сохранённых расчётов':'После первого обновления здесь появится предыдущий расчёт.'),...x.history.map(h=>'<details><summary>'+e(h.at)+'</summary>'+table(['Место','Участник','Балл'],h.rows.map(r=>tr([r.place||'—',e(x.people.find(p=>p.id===r.id)?.name||'Исключён'),num(r.score)])))+'</details>'))}
 if(panel==='person'||panel==='explain'){
 let ai=panel==='explain';t=ai?'✦ Ailam AI':label(p,shown(x).indexOf(p))
 v=box(ai&&sm('Локальный разбор по данным рейтинга'),ai&&'<div class="bubble">'+e(question)+'</div>',grid(stat('Место',p.place||'—','Из '+x.people.length),stat('Балл',num(p.score),'Из 100')),table(['Показатель','Значение','Вес','Вклад'],x.ms.map((m,j)=>tr([e(m.name),num(p.vals[j]),m.w+'%',num(p.part[j])]))),ai?box(analysis(x,p),sm('Расчёт объясняет изменение балла. Причины изменения исходных данных нужно проверять в источнике.'),btn('advice','Как улучшить результат?'),row(input('ask','','placeholder="Спросите про динамику или рост"'),btn('ask','↑','primary')),btn('person','← К расчёту','',pid)):box(sm('Предыдущий балл · '+num(prev(x,p)?.score)),btn('explain','✦ Разобрать результат с ИИ','primary')))}
 if(panel==='ai'){t='✦ Ailam AI';v=box(sm('Локальный помощник · распознаёт показатели и веса в запросе'),'<textarea data-f="prompt" rows="4">'+e(question)+'</textarea>',btn('suggest','Предложить настройки','primary'),!proposal&&info('Укажите названия показателей. Доступны '+metrics.join(', ').toLowerCase()+'.'),proposal&&box(card('<b>'+e(proposal.title)+'</b>',sm(period(proposal)),table(['Показатель','Вес'],proposal.ms.map(m=>tr([e(m.name),m.w+'%'])))),info('Заменятся показатели и веса. Состав участников сохранится. Проверьте значения до публикации.'),btn('applyai','Заполнить форму','primary')))}
 if(panel==='people'){t='Выбор участников';v=box(edit.type===5?row(input('custom','','placeholder="Имя или организация"'),btn('addperson','Добавить')):sm('Доступные участники · '+work.all.length),input('seek','','placeholder="Найти участника"'),row(btn('all','Выбрать найденных'),btn('none','Снять выбор')), '<div class="choices">'+work.all.map((p,j)=>'<div class="rowline">'+tick('p'+j,p.name+(edit.type!==0&&p.sub?' · '+p.sub:''),work.ids.includes(p.id))+'</div>').join('')+'</div>',btn('choose','Применить выбор','primary'))}
 if(panel==='values'){wide=true;t='Данные участников';v=box(input('find','','type="search" placeholder="Найти участника"'),sm('Пустая ячейка означает отсутствие данных.'),table(['Участник',...edit.ms.map(m=>m.name)],edit.people.map((p,i)=>tr([e(p.name),...edit.ms.map((m,j)=>input('v'+i+'_'+j,work[p.id]?.[m.name]??'','class="score" inputmode="decimal"'))]))),btn('applyvalues','Применить к форме','primary'))}
 if(panel==='preview'){wide=true;t='Предпросмотр';v=results(edit,true)}
 if(panel==='import'){wide=true;t='Импорт Excel';v=box(imp.auto&&sm('Быстрый импорт создаёт личный рейтинг по первым 10 числовым столбцам. Для публикации среди участников платформы выберите «Создать рейтинг» и загрузите файл внутри формы.'),importUI())}
 return '<div class="shade"><div class="drawer '+(wide?'wide':'')+'" role="dialog" aria-modal="true">'+box(pair('<h2>'+e(t)+'</h2>',close),'<div id="rerror"></div>',v)+'</div></div>'
}
function render(){
 load();let x=get();if(id&&!x)id=null
 return '<div id="rr" class="rr">'+(edit?editor(edit):x?results(x):home())+(panel?drawer(x):'')+'</div>'
}
function paint(){let root=document.getElementById('rr');if(root){if(legacy)UI.main();else root.outerHTML=render()}}
function error(err){let out=$('#rerror');if(!out){out=document.createElement('div');out.id='rerror';document.querySelector('#rr').prepend(out)}out.innerHTML='<div class="err">'+e(err.message)+'</div>';out.scrollIntoView({block:'nearest'})}
function startFile(auto=false){validate(edit,false);imp={auto};panel='import'}
function updatePeriod(x){
 let y=A.yearNow(),i=['Учебный год','I четверть','II четверть','III четверть','IV четверть'].indexOf(x.period)
 if(i>=0){x.start=(i>=3?y+1:y)+'-'+['09-01','09-01','11-01','01-01','04-01'][i];x.end=(i===1||i===2?y:y+1)+'-'+['05-31','10-31','12-31','03-31','05-31'][i]}
}
function act(a,v){
 let x=get()
 if(['actions','delete','destroy','copy','edit','refresh','pause','resume','finish','manual','file','sync'].includes(a)&&!own(x))return
 switch(a){
 case 'summary':legacy=true;UI.main();return;case 'clear':case 'home':reset();break
 case 'type':filter.type=+v;break
 case 'fav':{let f=fav();if(f.includes(v))f.splice(f.indexOf(v),1);else f.push(v);store();break}
 case 'open':id=v;break
 case 'new':case 'excelnew':if(!create())return;edit=fresh(a==='new'||teacher()?undefined:5);if(a==='excelnew'){edit.title='Рейтинг из Excel';startFile(!teacher())}break
 case 'cancel':if(confirm('Выйти без сохранения изменений?'))edit=null;break
 case 'close':panel=null;break
 case 'edit':edit=copy(x);panel=null;break
 case 'copy':edit=copy(x);Object.assign(edit,{id:uid(),title:x.title+' · копия',status:0,history:[]});id=panel=null;break
 case 'destroy':if(!can('delete'))return;db.items=db.items.filter(t=>t.id!==id);store();reset();break
 case 'pause':case 'resume':case 'finish':save(copy(x),{pause:2,resume:1,finish:3}[a],false);break
 case 'manual':case 'file':case 'sync':edit=copy(x);panel=null;paint();return act({manual:'values',file:'import',sync:'journal'}[a])
 case 'person':pid=v;panel=a;break
 case 'explain':question='Почему '+label(shown(x).find(p=>p.id===pid),shown(x).findIndex(p=>p.id===pid))+' на этом месте?';panel=a;break
 case 'advice':question='Как улучшить результат?';break
 case 'ask':question=$('[data-f=ask]').value;break
 case 'ai':question='Сравни качество знаний 60% и посещаемость 40%';suggest();panel=a;break
 case 'suggest':question=$('[data-f=prompt]').value;suggest();break
 case 'applyai':edit=proposal;panel=null;break
 case 'people':work={all:edit.type===5?copy(edit.people):people(edit.type),ids:edit.people.map(p=>p.id)};panel=a;break
 case 'addperson':{let name=$('[data-f=custom]').value.trim();if(!name||work.all.some(p=>norm(p.name)===norm(name)))throw Error('Введите уникальное имя');let p={name,id:uid(),org:me().org};work.all.push(p);work.ids.push(p.id);break}
 case 'all':case 'none':document.querySelectorAll('#rr .choices .rowline:not([hidden]) input').forEach(el=>{el.checked=a==='all';el.dispatchEvent(new Event('input',{bubbles:true}))});return
 case 'choose':edit.people=work.all.filter(p=>work.ids.includes(p.id));panel=null;break
 case 'add':edit.ms.push({name:metrics.find(t=>!edit.ms.some(m=>m.name===t))||'Показатель '+(edit.ms.length+1),w:0,min:0,max:100,dir:1});equal(edit);break
 case 'remove':if(edit.ms.length===1)throw Error('Нужен хотя бы один показатель');edit.ms.splice(+v,1);equal(edit);break
 case 'equal':equal(edit);break
 case 'values':validate(edit,false);work=copy(edit.values);panel=a;break
 case 'applyvalues':for(let p of edit.people)for(let m of edit.ms){let n=work[p.id]?.[m.name];if(n!=null&&(!Number.isFinite(n)||n<m.min||n>m.max))throw Error(p.name+' · '+m.name+' от '+m.min+' до '+m.max)}edit.values=work;edit.source='Ручной ввод · '+now();panel=null;break
 case 'import':startFile();break
 case 'fix':panel=null;break
 case 'applyfile':{let res=inspect();if(res.errors.length)throw Error(res.errors[0]);edit=res.x;edit.source='Excel · '+imp.sheet+' · '+now();panel=null;break}
 case 'template':excel(edit,true);return
 case 'export':if(!student()&&can('export'))excel(x,false);return
 case 'journal':{let target=edit,el=$('[data-r=journal]');el.disabled=true;el.textContent='Расчёт по журналу…';setTimeout(()=>{if(target!==edit||!document.querySelector('#rr'))return;try{journal();paint()}catch(err){paint();error(err)}},70);return}
 case 'preview':validate(edit);panel=a;break
 case 'save':save(edit,edit.status||1);break
 case 'draft':save(edit,0);break
 default:panel=a
 }
 paint();if(!panel&&!['equal','add','remove','fav'].includes(a))window.scrollTo(0,0)
}
document.addEventListener('click',ev=>{
 let el=ev.target.closest('#rr [data-r]');if(!el)return
 try{act(el.dataset.r,el.dataset.v)}catch(err){error(err)}
})
document.addEventListener('keydown',ev=>{if(!document.querySelector('#rr'))return;if(ev.key==='Escape'&&panel)act('close');if(ev.key==='Enter'&&ev.target.matches('#rr tr[data-r]'))ev.target.click();if(ev.key==='Enter'&&ev.target.dataset.f==='ask')act('ask')})
document.addEventListener('input',ev=>{
 let el=ev.target,k=el.dataset.f;if(!k||!el.closest('#rr'))return
 let v=el.type==='checkbox'?el.checked:el.value
 try{
 if(k==='seek'||k==='find'){document.querySelectorAll(k==='seek'?'#rr .choices .rowline':'#rr tbody tr').forEach(r=>r.hidden=!norm(r.textContent).includes(norm(v)));return}
 if(panel==='import'){if(k==='sheet'){imp.sheet=v;imp.h=null;sheet()}else if(k==='key')imp.key=+v;else if(k.startsWith('map'))imp.map[+k.slice(3)]=+v;paint();return}
 if(panel==='people'&&/^p\d+$/.test(k)){let z=work.all[+k.slice(1)].id;work.ids=work.ids.filter(i=>i!==z);if(v)work.ids.push(z);return}
 if(panel==='values'){let [i,j]=k.slice(1).split('_');(work[edit.people[i].id]??={})[edit.ms[j].name]=value(v);return}
 if(panel)return
 if(!edit){filter[k]=v;paint();if(k==='q'){let f=$('[data-f=q]');f.focus();f.setSelectionRange(v.length,v.length)}return}
 let match=k.match(/^m(\d+)(\w+)$/)
 if(match){let m=edit.ms[match[1]],key=match[2];m[key]=key==='name'?v:+v;let s=round(edit.ms.reduce((n,m)=>n+m.w,0));$('#rsum').textContent='Итого '+s+'%';$('#rsum').className=s===100?'good':'bad';return}
 if(k==='type'){if(!confirm('Сменить объект и очистить прежний состав и значения?')){el.value=edit.type;return}edit.type=+v;edit.people=people(+v);edit.values={};edit.source='';paint();return}
 edit[k]=v;if(k==='period'){updatePeriod(edit);paint()}if(['start','end'].includes(k)){edit.period='Свой период';$('[data-f=period]').value=edit.period}
 }catch(err){error(err)}
})
document.addEventListener('change',async ev=>{
 if(ev.target.id!=='rfile')return
 let f=ev.target.files[0],ref=imp;if(!f)return
 try{if(f.size>10000000)throw Error('Файл больше 10 МБ');let data=await f.arrayBuffer();if(imp!==ref||panel!=='import')return
 imp.filename=f.name;imp.book=XLSX.read(data,{type:'array',cellNF:true,cellHTML:false,sheetRows:5002});imp.sheet=imp.book.SheetNames[0];imp.h=null;sheet();paint()
 }catch(err){if(imp===ref&&panel==='import'){imp.h=null;paint();error(err)}}
})

const old=window.AilamRankings.render
window.AilamRankings.render=function(){
 if(!me()||!can('view')||!['ministry','education','education-city','1','2','3'].includes(me().org))return old()
 if(activeUser!==me().id){reset();activeUser=me().id}
 if(legacy)return '<div class="rr"><button type="button" id="rback">← Реестр рейтингов</button></div>'+old()
 return render()
}
document.addEventListener('click',ev=>{
 if(ev.target.closest('#rback')){reset();UI.main()}
 if(ev.target.closest('[data-view="rankings"]'))reset()
},true)
})()
