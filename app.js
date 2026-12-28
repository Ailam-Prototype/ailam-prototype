(function workspace(){
const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={draft:'Черновик',review:'На согласовании',returned:'На доработке',approved:'Утверждено',development:'В разработке',testing:'На приёмке',accepted:'Принято'};let catalog,baseCatalog,catalog15,state,sharedSnapshot=null,publishedView=false,publishedSha='',publishedBusy=false,publishedTimer=null,tab='design',vid,role='owner',query='',filter='all',versionPane='access';const tabs={design:'Проектирование',versions:'Версии',review:'Согласование',dev:'Разработка',catalog:'Карта платформы',history:'История'};
const save=()=>{state.activeVersionId=vid;if(!sharedSnapshot){localStorage.setItem('ailam-product-v1',JSON.stringify(state));queuePublication()}};const version=()=>state.versions.find(v=>v.id===vid);const moduleBy=id=>catalog.modules.find(m=>m.id===id);const tag=s=>`<span class="tag ${esc(s)}">${labels[s]||esc(s)}</span>`;const stamp=()=>new Date().toISOString();const log=(action,mid='',note='')=>state.history.unshift({at:stamp(),role,version:vid,module:mid,action,note});
function modal(html){$('modalBody').innerHTML=html;$('modal').showModal()}function close(){ $('modal').close();render() }function act(fn){fn();save();close()}function render(){const v=version();
const is15=v.id===Ailam15.id;
catalog=is15?(catalog15||=Ailam15.catalog(baseCatalog)):baseCatalog;
if(!is15&&tab==='stages')tab='design';
if(isAliRelease(v))document.documentElement.dataset.ailamTheme='ali';else delete document.documentElement.dataset.ailamTheme;document.body.classList.toggle('is-design',tab==='design');$('previewContext').hidden=tab!=='design';$('accessContext').hidden=tab!=='versions'||versionPane!=='access';$('releaseSelect').innerHTML=state.versions.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');$('releaseSelect').value=vid;$('releaseSelect').onchange=e=>{selectVersion(e.target.value)};$('nav').innerHTML=Object.entries(is15?{design:tabs.design,stages:"Этапы 1.5",...tabs}:tabs).map(([k,n])=>`<button data-tab="${k}" class="${tab===k?'active':''}">${n}</button>`).join('');$('versions').innerHTML=state.versions.map(x=>`<button class="version ${x.id===vid?'active':''}" data-version="${esc(x.id)}">${esc(x.name)} <span class="muted">${Object.keys(x.items).length}</span></button>`).join('');$('newVersion').disabled=publishedView;$('newVersion').title=role==='owner'?'Создать версию продукта':'Создание доступно владельцу продукта';if(tab==='design'){window.AilamDesign.mount({catalog,state,version:v,role,save,log,add,openModule});return}window.AilamDesign.leave();
if(is15&&tab==='stages'){
 Ailam15.stages($('content'),catalog,v,p=>{window.AilamDesign.restoreSharedContext(p);tab='design';render()});
 return
}
const versionTabs=tab==='versions'?'<div class="version-tabs" role="group" aria-label="Редактирование версии"><button data-version-pane="access" class="'+(versionPane==='access'?'selected':'')+'">Состав и права</button><button data-version-pane="workflow" class="'+(versionPane==='workflow'?'selected':'')+'">Статусы согласования</button></div>':'';
if(tab==='versions'&&versionPane==='access'){$('content').innerHTML=`<div class="access-page-head"><div><h1>${esc(v.name)} · Редактирование версии</h1><p class="muted">${esc(v.description||'Состав, режимы, роли и разрешённые действия')}</p></div><div class="access-head-actions"><button data-action="settings">Настройки версии</button><button class="primary" data-action="new-version">＋ Версия</button></div></div>${versionTabs}<div id="accessPanel"></div>`;window.AilamAccess.mount({catalog,state,version:v,role,save,log,add,modal,openModule,openDesign(selection){window.AilamDesign.selectContext(selection);tab='design';render()}});return}
let items=Object.entries(v.items), count=s=>items.filter(([,i])=>s.includes(i.status)).length;let head=`<div class="spread"><div><h1>${esc(v.name)} · ${tabs[tab]}</h1><p class="muted">${esc(v.description||'Состав версии и движение требований')}</p></div><div style="display:flex;gap:8px;align-items:center">${tab==='versions'?'<button class="primary" data-action="new-version">＋ Создать версию</button>':''}<button data-action="settings">Настройки версии</button></div></div>`;if(tab==='history'){ $('content').innerHTML=head+`<div class="panel history">${state.history.filter(h=>h.version===vid).map(h=>`<p><b>${esc(h.action)}</b> · ${esc(moduleBy(h.module)?.name||'Версия')}<br><span class="muted">${esc(new Date(h.at).toLocaleString('ru'))} · ${esc(h.role)}</span> ${esc(h.note)}</p>`).join('')||'История пока пуста'}</div>`;return}if(tab==='catalog'){ $('content').innerHTML=head+`<div class="toolbar"><input id="search" placeholder="Поиск по карте" value="${esc(query)}"></div><div class="tablewrap"><table><tr><th>Модуль</th><th>Раздел</th><th>Состав версии</th><th></th></tr>${catalog.modules.filter(m=>!m.archived&&m.name.toLowerCase().includes(query.toLowerCase())).map(m=>`<tr><td>${esc(m.name)}</td><td>${esc(catalog.sections.find(s=>s.id===m.sectionId)?.name||'Общие инструменты')}</td><td>${v.items[m.id]?tag(v.items[m.id].status):'Не включён'}</td><td><button data-module="${esc(m.id)}">${v.items[m.id]?'Открыть':'Подробнее'}</button> ${!v.items[m.id]&&role==='owner'?`<button data-add="${esc(m.id)}">＋ В версию</button>`:''}</td></tr>`).join('')}</table></div>`;return}let shown=items.filter(([id,i])=>(tab==='review'?['review','returned','approved'].includes(i.status):tab==='dev'?['approved','development','testing','accepted'].includes(i.status):true)&&(filter==='all'||i.status===filter)&&(moduleBy(id)?.name||id).toLowerCase().includes(query.toLowerCase()));$('content').innerHTML=head+versionTabs+`<div class="metrics">${[['В составе',items.length],['На согласовании',count(['review'])],['Утверждено и передано',count(['approved','development','testing','accepted'])],['Принято',count(['accepted'])]].map(([n,c])=>`<div class="metric"><span>${n}</span><b>${c}</b></div>`).join('')}</div><div class="toolbar"><input id="search" placeholder="Поиск модуля" value="${esc(query)}"><select id="filter"><option value="all">Все статусы</option>${Object.entries(labels).map(([k,n])=>`<option value="${k}" ${filter===k?'selected':''}>${n}</option>`).join('')}</select>${role==='owner'?'<button class="primary" data-action="add">＋ Добавить модули</button>':''}<a href="https://ailam-design-rev26.clearchub32.chatgpt.site/" target="_blank" rel="noopener noreferrer">Открыть ранее опубликованный прототип Rev26 ↗</a></div><div class="tablewrap"><table><tr><th>Модуль</th><th>Статус</th><th>Редакция</th><th>Утверждённая</th><th>Ответственный</th><th></th></tr>${shown.map(([id,i])=>`<tr><td><b>${esc(moduleBy(id)?.name||id)}</b></td><td>${tag(i.status)}</td><td>r${esc(i.rev)}</td><td>${i.approved?'r'+esc(i.approved.rev):'—'}</td><td>${esc(i.assignee||'—')}</td><td><button data-module="${esc(id)}">Открыть</button></td></tr>`).join('')}</table>${shown.length?'':'<div class="empty">Нет модулей по выбранным условиям</div>'}</div>`;}
function add(id){if(!version().items[id]){if(Object.hasOwn(version().excludedItems||{},id)){version().items[id]=version().excludedItems[id];delete version().excludedItems[id];log('Возвращён в состав версии',id);return}version().items[id]={status:'draft',rev:1,requirements:moduleBy(id)?.description||'',criteria:'',design:'',implementation:'',assignee:'',comments:[]};log('Добавлен в версию',id)}}
function openModule(id){if(publishedView)return showPublishedModule(id);let m=moduleBy(id),i=version().items[id];if(!i){if(!m)return;modal(`<h2>${esc(m.name)}</h2><p>${esc(m.description)}</p><details><summary>Данные публичного каталога</summary><pre>${esc(JSON.stringify(m,null,2))}</pre></details>${role==='owner'?'<button class="primary" id="include">Добавить в версию</button>':''}`);if($('include'))$('include').onclick=()=>act(()=>add(id));return}let editable=role==='owner'&&['draft','returned'].includes(i.status), dev=role==='dev'&&i.status==='development';let actions=[];if(role==='owner'&&['draft','returned'].includes(i.status))actions.push(['review','Передать продакту']);if(role==='pm'&&i.status==='review')actions.push(['approved','Утвердить'],['returned','Вернуть']);if(role==='pm'&&i.status==='approved')actions.push(['development','Передать в разработку']);if(dev)actions.push(['testing','Передать на приёмку']);if(['owner','pm'].includes(role)&&i.status==='testing')actions.push(['accepted','Принять'],['development','Вернуть разработчику']);if(role==='owner'&&['approved','accepted'].includes(i.status))actions.push(['draft','Новая редакция']);modal(`<h2>${esc(m?.name||id)} · r${esc(i.rev)}</h2>${tag(i.status)}<div class="fields"><label>Требования<textarea id="req" ${editable?'':'readonly'}>${esc(i.requirements)}</textarea></label><label>Критерии приёмки<textarea id="criteria" ${editable?'':'readonly'}>${esc(i.criteria)}</textarea></label><label>Ссылка на конкретную редакцию прототипа<input id="design" ${editable?'':'readonly'} value="${esc(i.design)}"></label><label>Ответственный разработчик<input id="assignee" ${role==='pm'&&i.status==='approved'||dev?'':'readonly'} value="${esc(i.assignee)}"></label><label>Ссылка на реализацию / сборку<input id="impl" ${dev?'':'readonly'} value="${esc(i.implementation)}"></label></div>${i.approved?`<details><summary>Зафиксированные требования r${esc(i.approved.rev)}</summary><pre>${esc(JSON.stringify(i.approved,null,2))}</pre></details>`:''}<details><summary>Данные публичного каталога</summary><pre>${esc(JSON.stringify(m,null,2))}</pre></details><div class="history">${i.comments.map(c=>`<p>${esc(c.text)} <span class="muted">${esc(c.role)} · ${esc(c.at)}</span></p>`).join('')}</div><textarea id="comment" placeholder="Комментарий / причина возврата"></textarea><div class="toolbar"><button id="saveModule">Сохранить</button>${actions.map(([s,n])=>`<button class="primary" data-transition="${s}">${n}</button>`).join('')}</div>`);function persist(){if(editable){i.requirements=$('req').value;i.criteria=$('criteria').value;i.design=$('design').value}if(dev)i.implementation=$('impl').value;if(dev||role==='pm'&&i.status==='approved')i.assignee=$('assignee').value;let c=$('comment').value.trim();if(c)i.comments.push({text:c,role,at:stamp()});return c}$('saveModule').onclick=()=>act(()=>{persist();log('Сохранена карточка',id)});$('modalBody').querySelectorAll('[data-transition]').forEach(b=>b.onclick=()=>{let s=b.dataset.transition;if((s==='returned'||s==='development'&&i.status==='testing')&&!$('comment').value.trim())return alert('Укажите причину возврата');if(s==='review'&&(!$('req').value.trim()||!$('criteria').value.trim()||!$('design').value.trim()))return alert('Заполните требования, критерии и ссылку на редакцию');if(s==='testing'&&!$('impl').value.trim())return alert('Укажите ссылку на реализацию');act(()=>{let c=persist();if(s==='review'){i.submittedDesign=window.AilamDesign.snapshot(version(),id);i.submittedAccess=window.AilamAccess.snapshot(version(),m)}if(s==='approved')i.approved={rev:i.rev,requirements:i.requirements,criteria:i.criteria,design:i.design,interfaceSnapshot:i.submittedDesign||window.AilamDesign.snapshot(version(),id),accessSnapshot:i.submittedAccess||window.AilamAccess.snapshot(version(),m),at:stamp()};if(s==='draft'){i.rev++;i.implementation='';delete i.submittedDesign;delete i.submittedAccess}i.status=s;log(labels[s],id,c)})})}
function selectVersion(id){
 if(!state?.versions?.some(v=>v.id===id))return;
 const was15=vid===Ailam15.id;
 vid=id;query='';filter='all';
 if(vid===Ailam15.id||was15)window.AilamDesign.restoreSharedContext(Ailam15.preview);
 if(publishedView){
  $('shareContextNotice').textContent='Статическая демонстрация '+version().name+'. Настройки доступны для просмотра.';
  try{history.replaceState(null,'',staticLink(version()))}catch{}
 }else if(!sharedSnapshot&&requestedRelease()){
  const url=new URL(location.href),key=releaseNumber(version());
  if(key)url.searchParams.set('version',key);else url.searchParams.delete('version');
  url.searchParams.delete('mode');
  try{history.replaceState(null,'',url)}catch{}
 }
 try{save()}catch(e){console.warn('Не удалось сохранить выбранную версию',e)}
 render()
}
function nextVersionName(){
 const numbers=state.versions.map(v=>String(v.name).match(/^(?:Айлам\s+)?(\d+)\.(\d+)$/i)).filter(Boolean).map(m=>[Number(m[1]),Number(m[2])]).sort((a,b)=>b[0]-a[0]||b[1]-a[1]);
 return numbers.length?'Айлам '+numbers[0][0]+'.'+(numbers[0][1]+1):'Айлам 1.1';
}
function newVersion(){
 if(!state?.versions?.length){alert('Каталог ещё загружается. Повторите после загрузки.');return}
 if(role!=='owner'){modal('<h2>Создание версии</h2><p>Создавать версии может владелец продукта. Выберите «Владелец продукта» в поле «Участник» верхней панели. Роль пользователя платформы на это не влияет.</p><button id="dismissVersion">Закрыть</button>');$('dismissVersion').onclick=()=>$('modal').close();return}
 const source=version();
 modal('<h2>Создать версию продукта</h2><form id="versionForm" class="fields"><label>Название версии<input id="vn" required maxlength="100" value="'+esc(nextVersionName())+'" placeholder="Айлам 1.1"></label><label>Основа<select id="versionBase"><option value="empty">Пустая версия</option><option value="copy">Скопировать состав и рабочие настройки '+esc(source.name)+'</option></select></label><p class="muted" id="versionBaseHelp">Добавьте модули из карты платформы после создания.</p><label>Описание (необязательно)<textarea id="vd" placeholder="Что войдёт в эту версию"></textarea></label><p id="versionError" role="alert" style="color:#a33c3c" hidden></p><div class="toolbar"><button type="submit" class="primary" id="create">Создать версию</button><button type="button" id="cancelVersion">Отмена</button></div></form>');
 const err=$('versionError'),showError=message=>{err.textContent=message;err.hidden=false};
 $('versionBase').onchange=e=>{$('versionBaseHelp').textContent=e.target.value==='copy'?'Состав, рабочие требования и настройки интерфейсов будут скопированы. Согласования, исполнители и результаты разработки не переносятся.':'Добавьте модули из карты платформы после создания.'};
 $('cancelVersion').onclick=()=>$('modal').close();
 $('vn').oninput=()=>{err.hidden=true;$('vn').setCustomValidity('')};
 $('versionForm').onsubmit=e=>{
 e.preventDefault();err.hidden=true;
 if(role!=='owner'){showError('Для создания версии выберите участника «Владелец продукта».');return}
 const n=$('vn').value.trim(),desc=$('vd').value.trim();
 if(!n){showError('Введите название версии.');$('vn').focus();return}
 if(state.versions.some(v=>String(v.name).trim().toLocaleLowerCase('ru')===n.toLocaleLowerCase('ru'))){showError('Версия с таким названием уже существует.');$('vn').focus();return}
 const clone=x=>JSON.parse(JSON.stringify(x));
 const id=globalThis.crypto?.randomUUID?.()||'release-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
 const release={id,name:n,description:desc,items:{},designConfig:{patches:[],specs:{}}};
 const copy=$('versionBase').value==='copy';
 if(copy){for(const [mid,item] of Object.entries(source.items||{})){release.items[mid]={status:'draft',rev:1,requirements:item.requirements||'',criteria:item.criteria||'',design:'',implementation:'',assignee:'',comments:[]}}if(source.designConfig)release.designConfig=clone(source.designConfig);if(source.accessConfig)release.accessConfig=clone(source.accessConfig);}
 const next={...state,versions:[...state.versions,release],history:[{at:stamp(),role,version:id,module:'',action:copy?'Создана версия на основе '+source.name:'Создана версия',note:''},...state.history],activeVersionId:id};
 try{if(!sharedSnapshot)localStorage.setItem('ailam-product-v1',JSON.stringify(next))}catch(e){showError('Не удалось сохранить версию в браузере. Проверьте разрешение на локальное хранение и свободное место. Существующие версии не изменены.');return}
 state=next;vid=id;tab='versions';versionPane='access';query='';filter='all';close();
 };
 $('vn').focus();$('vn').select();
}

const Pub=window.AilamPublication;
function createCourseRelease(base, catalog, id) {
 const result=JSON.parse(JSON.stringify(base));
 result.id=id;result.name='Айлам 1.4';result.description='Версия 1.3 и модули дополнительного образования в режиме «Школа».';
 result.items||={};result.designConfig||={patches:[],specs:{}};
 const cfg=result.accessConfig||(result.accessConfig={schema:1,sections:{},modules:{}});
 cfg.modules||={};cfg.sections||={};
 const added=['course-builder','courses','catalog','materials'];
 for(const key of added){
  const module=catalog.modules.find(m=>m.id===key&&!m.archived);
  if(!module)throw Error('Модуль отсутствует в карте платформы: '+key);
  if(!Object.hasOwn(result.items,key)){
   const old=result.excludedItems?.[key];
   result.items[key]=old?JSON.parse(JSON.stringify(old)):{status:'draft',rev:1,requirements:module.description||'',criteria:'',design:'',implementation:'',assignee:'',comments:[]};
   if(old)delete result.excludedItems[key];
  }
  const rule=cfg.modules[key]||(cfg.modules[key]={modes:{},roles:{}});
  rule.modes||={};rule.roles||={};
  for(const mode of ['ministry','uo','school','kindergarten','college','student','parent']){
   rule.modes[mode]={...(rule.modes[mode]||{}),enabled:mode==='school'};
  }
 }
 // Ensure the existing Additional Education section is not disabled in School mode.
 const section=cfg.sections.s4||(cfg.sections.s4={modes:{},roles:{}});
 section.modes||={};section.roles||={};
 section.modes.school={...(section.modes.school||{}),enabled:true};
 return result
}

function excludeStudentModules(v){
 const cfg=v.accessConfig||(v.accessConfig={schema:1,sections:{},modules:{}});
 cfg.modules||={};let changed=v.studentAccessRevision!==3;
 for(const id of ['course-builder','online']){
  const node=cfg.modules[id]||(cfg.modules[id]={});node.modes||={};node.roles||={};node.roles.student||={};
  const role=node.roles.student.student||(node.roles.student.student={});
  if(node.modes.student?.enabled!==false||role.enabled!==false||role.rights?.view!==false)changed=true;
  node.modes.student={...(node.modes.student||{}),enabled:false};role.enabled=false;
  role.rights={...role.rights,view:false,create:false,edit:false,delete:false,agree:false,approve:false,sign:false,send:false,export:false,return:false};
 }
 v.studentAccessRevision=3;return changed
}
function configureStudentRelease(v,catalog){
 if(v.studentAccessRevision)return excludeStudentModules(v);
 const include=['events','4ef89a6d-c098-4bde-9832-5af4988bbe30','my-schedule','courses','catalog','materials','messenger','conferences'];
 const allow=new Set(include),cfg=v.accessConfig||(v.accessConfig={schema:1,sections:{},modules:{}});
 cfg.modules||={};cfg.sections||={};v.items||={};
 for(const id of include){
  if(!Object.hasOwn(v.items,id)){
   const module=catalog.modules.find(m=>m.id===id&&!m.archived);if(!module)throw Error('Missing '+id);
   v.items[id]={status:'draft',rev:1,requirements:module.description||'',criteria:'',design:'',implementation:'',assignee:'',comments:[]};
   if(v.excludedItems)delete v.excludedItems[id];
  }
 }
 for(const m of catalog.modules){
  const node=cfg.modules[m.id]||(cfg.modules[m.id]={modes:{},roles:{}});
  node.modes||={};node.roles||={};
  if(['my-schedule','online'].includes(m.id))for(const mode of ['ministry','uo','school','kindergarten','college','parent'])node.modes[mode]={...(node.modes[mode]||{}),enabled:false};
  node.modes.student={...(node.modes.student||{}),enabled:allow.has(m.id)};
  node.roles.student||={};
  const old=node.roles.student.student||{};
  const rights={view:allow.has(m.id),create:false,edit:false,delete:false,agree:false,approve:false,sign:false,send:false,export:false,return:false};
  if(m.id==='messenger'){rights.send=true;rights.edit=true}
  if(m.id==='materials')rights.export=true;
  node.roles.student.student={...old,enabled:allow.has(m.id),rights};
 }
 for(const s of catalog.sections){
  if(!catalog.modules.some(m=>allow.has(m.id)&&m.sectionId===s.id))continue;
  const node=cfg.sections[s.id]||(cfg.sections[s.id]={modes:{},roles:{}});
  node.modes||={};node.roles||={};node.modes.student={...(node.modes.student||{}),enabled:true};node.roles.student||={};node.roles.student.student={...(node.roles.student.student||{}),enabled:true}
 }
 excludeStudentModules(v);
 return true
}
const aliReleaseId='ailam-1.4-ali';
function isAliRelease(v){return v?.id===aliReleaseId}
function createAliRelease(source){
 const release=JSON.parse(JSON.stringify(source));
 release.id=aliReleaseId;
 release.name='1.4 — Дизайн Али';
 release.description='Вариант Айлама 1.4 с дизайном Али.';
 return release
}
const isRatings2=v=>v?.id==='ailam-1.4-ratings-2';
function isCourseRelease(v){return v?.id===Ailam15.id||isRatings2(v)||isAliRelease(v)||releaseNumber(v)==='1.4'}
const staticReleases={
 '1.0':'published-version-1.0.json',
 '1.3':'published-version.json',
 '1.4':'published-version-1.4.json',
 '1.4-ratings-2':'published-version-1.4-ratings-2.json',
 '1.4-ali':'published-version-1.4-ali.json',
 '1.5':'published-version-1.5.json'
};
function releaseNumber(v){
 if(v?.id===Ailam15.id)return '1.5';
 if(isRatings2(v))return '1.4-ratings-2';
 if(isAliRelease(v))return '1.4-ali';
 const number=String(v?.name||'').trim().replace(/^Айлам\s*/i,'');
 return Object.hasOwn(staticReleases,number)?number:''
}
function requestedRelease(){
 const number=new URL(location.href).searchParams.get('version');
 return Object.hasOwn(staticReleases,number)?number:''
}
function staticLink(v){const link=new URL(Pub.url(location.href));const number=releaseNumber(v);if(number)link.searchParams.set('version',number);return link.href}
async function readStaticRelease(path){const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Не удалось загрузить '+path);const doc=Pub.validate(await r.json());if(!doc.published)throw Error('Версия ещё не опубликована.');return doc}
function readStaticVersions(){return Promise.all(Object.values(staticReleases).map(readStaticRelease))}
async function ensureLocalReleases(){
 let source=state.versions.find(v=>releaseNumber(v)==='1.3');
 let course=state.versions.find(v=>releaseNumber(v)==='1.4');
 let changed=false;
 const full=state.versions.find(v=>releaseNumber(v)==='1.0'||v.id==='ailam-1.0-static');
 const emptyInitial=full?.id==='initial'&&!Object.keys(full.items).length&&!Object.keys(full.excludedItems||{}).length;
 if(!full||emptyInitial){
  const doc=await readStaticRelease(staticReleases['1.0']);
  const published=doc.snapshot.version;
  if(emptyInitial){
   full.items=published.items;
   full.accessConfig??=published.accessConfig;
   if(full.description==='Новая рабочая версия — состав необходимо подтвердить')full.description=published.description;
  }else state.versions.push(published);
  changed=true
 }
 if(!source){
  const doc=await readStaticRelease(staticReleases['1.3']);
  source=doc.snapshot.version;state.versions.push(source);changed=true
 }
 if(!course){
  const id=source.id==='ailam-1.3-static'?'ailam-1.4-static':(globalThis.crypto?.randomUUID?.()||'release-14-'+Date.now().toString(36));
  course=createCourseRelease(source,catalog,id);state.versions.push(course);changed=true
 }
 if(configureStudentRelease(course,catalog))changed=true;
 if(!state.versions.some(isRatings2)){const r2=await readStaticRelease(staticReleases['1.4-ratings-2']);state.versions.push(r2.snapshot.version);changed=true}
 const ali=state.versions.find(isAliRelease);
 if(!ali){state.versions.push(createAliRelease(course));changed=true}
 else if(configureStudentRelease(ali,catalog))changed=true;
 if(!state.versions.some(v=>v.id===Ailam15.id)){
  const doc=await readStaticRelease(staticReleases['1.5']);state.versions.push(doc.snapshot.version);changed=true
 }
 if(changed)try{localStorage.setItem('ailam-product-v1',JSON.stringify(state))}catch(e){console.warn('Не удалось сохранить новые версии локально',e)}
}

let publicationStatus={kind:'local',message:'Изменения локальные',auto:false},publishSession=null;
const publisher=Pub.publisher({onStatus:s=>{publicationStatus=s;updatePublicationStatus()}});
function updatePublicationStatus(){
 const n=$('publicationStatus');if(n){n.textContent=publicationStatus.message;n.dataset.kind=publicationStatus.kind;n.hidden=false}
 const b=$('publishStatus');if(b){b.textContent=publicationStatus.message;b.dataset.kind=publicationStatus.kind}
 const dis=$('stopAutoPublish');if(dis)dis.hidden=!publisher.isConnected();
}
function currentPublication(){
 const p=window.AilamDesign.contextSnapshot();
 if(!state||!version())throw Error('Выберите версию продукта.');
 return Pub.snapshot(version(),p)
}
function queuePublication(){
 if(!state||sharedSnapshot||role!=='owner'||!publisher.isConnected())return;
 try{publisher.queue(currentPublication())}catch(e){publicationStatus={kind:'error',message:e.message};updatePublicationStatus()}
}
async function copyPublishedLink(){
 if(!releaseNumber(version())){alert('Для этой версии пока нет статической демонстрации.');return}
 const link=staticLink(version());
 modal(`<h2>Общая ссылка на ${esc(version().name)}</h2><p class="muted">Открывает зафиксированную демонстрацию этой версии.</p><div class="fields"><input id="publicationLink" readonly aria-label="Общая ссылка"></div><p id="publicationCopyStatus" class="muted" role="status"></p><div class="toolbar"><button type="button" class="primary" id="copyPublicationLink">Скопировать</button><button type="button" id="closePublicationLink">Закрыть</button></div>`);
 const input=$('publicationLink');input.value=link;input.focus();input.select();
 $('copyPublicationLink').onclick=async()=>{try{await navigator.clipboard.writeText(link);$('publicationCopyStatus').textContent='Ссылка скопирована.'}catch{input.focus();input.select();$('publicationCopyStatus').textContent='Нажмите Ctrl+C.'}};
 $('closePublicationLink').onclick=()=>$('modal').close();
}
function publishCurrentVersion(){
 if(sharedSnapshot||role!=='owner'||!state)return;
 let s;try{s=currentPublication()}catch(e){alert(e.message);return}
 modal(`<h2>Опубликовать ${esc(s.version.name)}</h2><p class="muted">В общей версии: ${Object.keys(s.version.items).length} модулей. Все коллеги по одной ссылке увидят опубликованный состав, права, требования и настройки интерфейсов. Репозиторий публичный — публикуйте только демонстрационные сведения.</p><div class="fields"><label>Ключ GitHub<input type="password" id="githubPublishKey" autocomplete="off" spellcheck="false" placeholder="Fine-grained personal access token"></label><p class="muted">Для первой записи в этой сессии: <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">создать ключ GitHub ↗</a>. Выберите только Ailam-Prototype/ailam-prototype, Contents: Read and write. Ключ не сохраняется после закрытия или обновления страницы.</p><label><input id="autoPublish" type="checkbox" checked> Публиковать последующие изменения версии при сохранении</label></div><p id="publishStatus" role="status" class="muted"></p><div class="toolbar"><button type="button" id="commitPublication" class="primary">Опубликовать</button><button type="button" id="downloadPublication">Скачать файл для публикации</button><button type="button" id="publicationLinkButton">Общая ссылка</button></div>`);
 publishSession={versionId:s.version.id};
 $('downloadPublication').onclick=()=>{try{Pub.download(Pub.documentFor(currentPublication()));$('publishStatus').textContent='Передайте файл published-version.json через ChatGPT для публикации в GitHub.'}catch(e){$('publishStatus').textContent=e.message}};
 $('publicationLinkButton').onclick=()=>{$('modal').close();copyPublishedLink()};
 $('commitPublication').onclick=async()=>{
 const b=$('commitPublication'),keyInput=$('githubPublishKey'),feedback=$('publishStatus');
 if(!publishSession||version()?.id!==publishSession.versionId){feedback.textContent='Выбранная версия изменилась. Откройте публикацию заново.';return}
 const key=keyInput.value.trim();if(!key){feedback.textContent='Введите ключ GitHub или скачайте файл для публикации через ChatGPT.';keyInput.focus();return}
 keyInput.value='';b.disabled=true;$('downloadPublication').disabled=true;$('publicationLinkButton').disabled=true;
 try{
 const latest=currentPublication();
 await publisher.connectAndPublish(latest,key,$('autoPublish').checked,doc=>!doc.published||doc.snapshot.version.id===latest.version.id||confirm('Сейчас опубликована '+doc.snapshot.version.name+'. Заменить её на '+latest.version.name+'?'));
 feedback.textContent='Версия опубликована в GitHub.';$('modal').close();copyPublishedLink()
 }catch(e){feedback.textContent=e.message}
 finally{b.disabled=false;const x=$('downloadPublication'),y=$('publicationLinkButton');if(x)x.disabled=false;if(y)y.disabled=false}
 };
 updatePublicationStatus()
}
function showPublishedModule(id){
 const i=version()?.items?.[id],m=moduleBy(id);
 if(!m)return;
 modal(`<h2>${esc(m.name)}</h2><p class="muted">Опубликованная версия · ${esc(version().name)}</p>${i?`<div class="fields"><label>Требования<textarea readonly>${esc(i.requirements||'')}</textarea></label><label>Критерии приёмки<textarea readonly>${esc(i.criteria||'')}</textarea></label></div>`:`<p>${esc(m.description||'')}</p>`}<button type="button" id="publishedModuleClose">Закрыть</button>`);
 $('publishedModuleClose').onclick=()=>$('modal').close()
}
function publishedError(message){
 publicationStatus={kind:'error',message};
 $('content').innerHTML=`<div class="panel" style="padding:24px;max-width:700px;margin:20px auto"><h2>Общая версия Айлама</h2><p>${esc(message)}</p><div class="toolbar"><button id="retryPublication" type="button" class="primary">Повторить</button><button id="openLocalEditor" type="button">Открыть редактор</button></div></div>`;
 $('workspaceHeader').hidden=true;$('retryPublication').onclick=()=>location.reload();$('openLocalEditor').onclick=()=>{location.href=Pub.url(location.href,true)}
}

function applyPublished(docs,initial){
 const number=requestedRelease()||'1.0';
 const doc=docs.find(d=>releaseNumber(d.snapshot.version)===number);
 if(!doc)throw Error('Запрошенная версия отсутствует.');
 const s=doc.snapshot,v=s.version;
 sharedSnapshot=s;publishedView=true;
 state={versions:docs.map(d=>d.snapshot.version),history:[],activeVersionId:v.id};vid=v.id;role='viewer';
 $('role').value='viewer';$('role').disabled=true;
 $('returnLocalVersions').hidden=false;$('returnLocalVersions').textContent='Открыть мой редактор';
 $('import').closest('label').hidden=true;$('import').disabled=true;
 $('shareContextNotice').textContent='Статическая демонстрация '+v.name+'. Настройки доступны для просмотра.';$('shareContextNotice').hidden=false;
 $('publishVersion').hidden=true;$('stopAutoPublish').hidden=true;$('refreshPublished').hidden=true;
 if(initial){tab=v.id===Ailam15.id&&new URL(location.href).searchParams.get('tab')==='stages'?'stages':'design';const preview=new URL(location.href).searchParams.get('mode')==='student'&&isCourseRelease(v)?{mode:'student',actor:'student-school',mid:'my-schedule',requestedRole:'',onlyVersion:true}:s.preview;window.AilamDesign.restoreSharedContext(preview)}
 publicationStatus={kind:'saved',message:'Опубликовано: '+new Date(doc.updatedAt).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})};
 $('workspaceHeader').hidden=false;render();updatePublicationStatus()
}
async function loadPublished(initial=false){
 if(publishedBusy)return;
 publishedBusy=true;
 try{
  const docs=await readStaticVersions();
  if(!initial&&$('modal').open)return;
  applyPublished(docs,initial)
 }catch(e){if(initial)publishedError(e.message);else{publicationStatus={kind:'error',message:'Не удалось обновить общую версию'};updatePublicationStatus()}}
 finally{publishedBusy=false}
}
$('publishVersion').hidden=true;$('publishVersion').onclick=()=>{};
$('shareVersion').onclick=copyPublishedLink;
$('refreshPublished').onclick=()=>loadPublished(false);
$('stopAutoPublish').onclick=()=>{try{publisher.disconnect()}catch(e){alert(e.message)}};
$('returnLocalVersions').onclick=()=>{const u=new URL(Pub.url(location.href,true));if(vid===Ailam15.id)u.searchParams.set('version','1.5');location.href=u.href};
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#share=')||sharedSnapshot&&!publishedView)location.reload()});

$('newVersion').onclick=newVersion;$('role').onchange=e=>{if(publishedView){$('role').value='viewer';return}role=e.target.value;render()};document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b||!state)return;let d=b.dataset;if(d.versionPane){versionPane=d.versionPane;render();return}if(d.tab){tab=d.tab;query='';filter='all';render()}if(d.version)selectVersion(d.version);if(d.action==='new-version')newVersion();if(d.module)openModule(d.module);if(d.add&&role==='owner'){add(d.add);save();render()}if(d.action==='add'){tab='catalog';query='';render()}if(d.action==='settings'){let v=version();modal(`<h2>Настройки версии</h2><div class="fields"><label>Название<input id="vn" value="${esc(v.name)}" ${role==='owner'?'':'readonly'}></label><label>Описание<textarea id="vd" ${role==='owner'?'':'readonly'}>${esc(v.description)}</textarea></label></div>${role==='owner'?'<button id="vs" class="primary">Сохранить</button>':''}`);if($('vs'))$('vs').onclick=()=>act(()=>{v.name=$('vn').value.trim()||v.name;v.description=$('vd').value;log('Изменены настройки')})}});document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;render();$('search').focus();$('search').setSelectionRange(query.length,query.length)}});document.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;render()}});$('export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='ailam-product-state.json';a.click();URL.revokeObjectURL(a.href)};$('import').onchange=async e=>{if(sharedSnapshot){e.target.value='';return}try{let s=JSON.parse(await e.target.files[0].text());if(!Array.isArray(s.versions)||!s.versions.length||!Array.isArray(s.history)||s.versions.some(v=>!v.id||!v.items||typeof v.items!=='object'||Object.values(v.items).some(i=>!i||!Object.hasOwn(labels,i.status)||!Array.isArray(i.comments)||!Number.isInteger(i.rev))))throw Error();if(confirm('Заменить локальное состояние импортом?')){state=s;await ensureLocalReleases();vid=s.versions.some(v=>v.id===s.activeVersionId)?s.activeVersionId:s.versions[0].id;save();render()}}catch{alert('Некорректный файл состояния')}e.target.value=''};

fetch('catalog.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(async d=>{
 catalog=baseCatalog=d.project;
 if(Pub.isPublished(location.href)||(!new URL(location.href).searchParams.has('edit')&&!location.hash.startsWith('#share='))){
  publishedView=true;await loadPublished(true);
  // Static release: load the same committed configuration for every visitor.
  return
 }
 try{sharedSnapshot=window.AilamShare.readHash(location.hash)}catch(e){alert('Не удалось открыть старую ссылку на версию. '+e.message)}
 if(sharedSnapshot){
  const v=sharedSnapshot.version;state={versions:[v],history:[],activeVersionId:v.id};vid=v.id;role=['owner','pm','dev'].includes(sharedSnapshot.role)?sharedSnapshot.role:'owner';$('role').value=role;$('returnLocalVersions').hidden=false;$('import').closest('label').hidden=true;$('import').disabled=true;$('shareContextNotice').textContent='Старый снимок по ссылке, не общая версия.';$('shareContextNotice').hidden=false;$('publishVersion').hidden=true;window.AilamDesign.restoreSharedContext(sharedSnapshot.preview)
 }else{
  try{state=JSON.parse(localStorage.getItem('ailam-product-v1'))}catch{}
  if(!Array.isArray(state?.versions))state={versions:[],history:[]};state.history||=[];
  try{await ensureLocalReleases()}catch(e){console.warn('Не удалось загрузить новую версию',e)}
  if(!state.versions.length)state.versions.push({id:'initial',name:'Айлам 1.0',description:'Новая рабочая версия — состав необходимо подтвердить',items:{}});
  const number=requestedRelease();const requested=number&&state.versions.find(v=>releaseNumber(v)===number);
  vid=requested?.id||(state.versions.some(v=>v.id===state.activeVersionId)?state.activeVersionId:state.versions[0].id);
  if(requested&&isCourseRelease(requested))window.AilamDesign.restoreSharedContext(new URL(location.href).searchParams.get('mode')==='student'?{mode:'student',actor:'student-school',mid:'my-schedule',requestedRole:'',onlyVersion:true}:requested.id===Ailam15.id?Ailam15.preview:{mode:'school',actor:'school-director',mid:isAliRelease(requested)?'overview':'course-builder',requestedRole:'',onlyVersion:true});
  if(requested)try{save()}catch(e){console.warn('Не удалось сохранить выбранную версию',e)}
 }
 render();updatePublicationStatus()
}).catch(e=>{console.error(e);$('content').textContent='Не удалось загрузить рабочее пространство. Проверьте публикацию файлов сайта и обновите страницу.'});
})();
