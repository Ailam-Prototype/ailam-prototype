(function designWorkspace(){
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const modes={ministry:'Министерство',uo:'Управление образования',school:'Школа',kindergarten:'Дошкольное учреждение',college:'СПО',student:'Ученик / студент',parent:'Родитель'};
 const defaultPeople={ministry:[{id:'minister',title:'Министр'}],uo:[{id:'education-head',title:'Руководитель УО'}],school:[{id:'school-director',title:'Директор школы'},{id:'school-deputy',title:'Заместитель директора'},{id:'teacher',title:'Учитель'}],kindergarten:[{id:'rainbow-director',title:'Заведующая ДО'}],college:[{id:'economy-director',title:'Директор СПО'}],student:[{id:'student-school',title:'Ученик школы'},{id:'student-college',title:'Студент СПО'}],parent:[{id:'parent',title:'Родитель'}]};
 let step15='',mode='school',actor='school-director',mid='tasks',onlyVersion=true,requestedRole='',inspector=false,inspect=false,drawerTab='interface',selected=null,people=[],ctx,frame,ready=false,notice='',requestView='',pendingSharedContext=null,studentLoginKey='',studentSignedIn=false;
 const view=m=>m?.id==='assessments'?'control-works':m?.id==='4ef89a6d-c098-4bde-9832-5af4988bbe30'?'rankings':m?.id;
 const mod=()=>ctx.catalog.modules.find(m=>m.id===mid);
 const v=()=>ctx.version;
 const cfg=()=>v().designConfig||(v().designConfig={patches:[],specs:{}});
 const specs=()=>cfg().specs[mid]||(cfg().specs[mid]={});
 const profileList=()=>{
 if(mode==='parent')return defaultPeople.parent;
 const matches=people.filter(p=>mode==='student'?p.role==='student'&&(!v().studentAccessRevision||p.type==='ОО'||p.type==='Школа'||p.id==='student-school'):p.role!=='student'&&p.role!=='parent'&&(mode==='ministry'?p.type==='Министерство'||p.org==='ministry':mode==='uo'?p.type==='Управление образования'||p.org.startsWith('education'):mode==='school'?['Школа','ОО'].includes(p.type)||['1','2','3'].includes(p.org):mode==='kindergarten'?p.type==='ДО':p.type==='СПО'));
 return matches.length?matches:mode==='student'&&ctx?.version?.studentAccessRevision?defaultPeople.student.filter(p=>p.id==='student-school'):defaultPeople[mode];};
 const currentRole=()=>requestedRole||window.AilamAccess.roleKey(profileList().find(p=>p.id===actor)||actor);
 const access=m=>window.AilamAccess.evaluate(v(),m,mode,currentRole(),!onlyVersion);
 const modules=()=>ctx.catalog.modules.filter(m=>(mode!=='parent'||!['true','r15'].includes(frame?.dataset.ratings)||view(m)==='rankings')&&!m.archived&&access(m).available);
 function send(kind,data={}){if(ready&&frame?.contentWindow)frame.contentWindow.postMessage({ailam:true,kind,...data},location.origin)}
 function presentation(){
 const all=ctx.catalog.modules,knownViews=[...new Set(all.map(view).filter(Boolean))],allowed=modules().map(view).filter(Boolean);
 const rightsByView=Object.fromEntries(all.filter(m=>view(m)).map(m=>[view(m),access(m).actions]));
 send('presentation',{actor,mode,role:currentRole(),releaseId:v().id,versionName:ctx.theme==='ali'?'1.4':v().name.replace(/^Айлам\s*/i,''),scope:allowed,releaseViews:all.filter(m=>!m.archived&&window.AilamAccess.evaluate(v(),m,mode,currentRole(),false).available).map(view).filter(Boolean),knownViews,rightsByView,patches:cfg().patches||[]});
 }
 function warn(s){notice=s;const b=$('designNotice');if(b){b.hidden=!s;b.textContent=s;b.parentElement.classList.toggle('is-unavailable',!!s)}}
 const studentEntryScreen='__student_login__';
 function hasStudentLogin(){return mode==='student'&&!!v()?.studentAccessRevision&&(v().id===Ailam15.id||ctx.theme==='ali'||/^(?:Айлам\s*)?1\.4$/i.test(v().name.trim()))}
 function syncStudentLogin(){
  const key=hasStudentLogin()?v().id+'|'+actor:'';
  if(key!==studentLoginKey){studentLoginKey=key;studentSignedIn=false}
  const showing=!!key&&!studentSignedIn;
  window.AilamStudentLogin.setVisible(showing,ctx.theme==='ali');
  const control=$('previewModule');if(control)control.value=showing?studentEntryScreen:mid;
  if(showing&&inspect){inspect=false;send('inspect',{enabled:false})}
  return showing
 }
 function enterStudent(){
  if(!hasStudentLogin()||studentLoginKey!==v().id+'|'+actor||studentSignedIn)return;
  studentSignedIn=true;updateSelectors();chooseView();drawer()
 }
 function chooseView(){
 const m=mod();selected=null;requestView='';
 if(syncStudentLogin()){warn('');presentation();send('inspect',{enabled:false});return}
 if(mode==='parent'&&!['true','r15'].includes(frame?.dataset.ratings)){warn('В Rev26 отдельный интерфейс родителя ещё не реализован. Права можно настроить в разделе «Версии».');return}
 if(requestedRole&&!profileList().some(p=>window.AilamAccess.roleKey(p)===requestedRole)){warn('Для роли «'+(window.AilamAccess.roles[mode]?.[requestedRole]||requestedRole)+'» нет демонстрационного профиля в Rev26.');return}
 if(!m){warn('Нет доступных модулей в выбранной версии и роли. Проверьте раздел «Состав и права».');presentation();return}
 const a=access(m);if(!a.available){warn(a.reason);presentation();return}
 requestView=view(m);if(!requestView){warn('У модуля «'+m.name+'» пока нет экрана в Rev26.');return}
 warn('');presentation();send('context',{actor,view:requestView,step15});if(ready)step15='';send('inspect',{enabled:inspect});
 }
 function updateSelectors(){const list=profileList(),matching=requestedRole?list.find(p=>window.AilamAccess.roleKey(p)===requestedRole):null;
 if(requestedRole&&matching)actor=matching.id;
 else if(!list.some(p=>p.id===actor))actor=list[0]?.id||'';
 $('previewActor').innerHTML=list.map(p=>`<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')+(requestedRole&&!matching?`<option value="__missing__">${esc(window.AilamAccess.roles[mode]?.[requestedRole]||requestedRole)} · нет профиля</option>`:'');
 $('previewActor').value=requestedRole&&!matching?'__missing__':actor;const ms=modules();$('previewModule').innerHTML=(hasStudentLogin()?'<option value="__student_login__">Вход</option>':'')+(ms.length?ms.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}${Object.hasOwn(v().items,m.id)?'':' · вне версии'}</option>`).join(''):'<option value="">Нет модулей</option>');if(!ms.some(m=>m.id===mid))mid=ms[0]?.id||'';$('previewModule').value=hasStudentLogin()&&(!studentSignedIn||studentLoginKey!==v().id+'|'+actor)?studentEntryScreen:mid;$('previewMode').value=mode;$('versionScope').checked=onlyVersion;$('previewMode').disabled=false;if(!mid)warn('Нет доступных модулей. Проверьте состав версии и права роли.');}
 function drawer(){
 const d=$('designDrawer');if(!d)return;d.hidden=!inspector;if(!inspector)return;const m=mod();if(!m){d.innerHTML='<div class="drawer-head">Модуль не выбран <button id="closeInspector">×</button></div>';$('closeInspector').onclick=()=>toggleInspector(false);return}
 const i=v().items[mid];let buttons=`<button id="closeInspector" title="Свернуть">×</button>`;
 const tabs={interface:'Интерфейс',functions:'Функции',data:'Данные',process:'Процессы',roles:'Роли',requirements:'ТЗ'};
 d.innerHTML=`<div class="drawer-head"><div><strong>${esc(m.name)}</strong><small>${esc(v().name)} · ${esc(profileList().find(p=>p.id===actor)?.title||actor)}</small></div>${buttons}</div><div class="drawer-tabs">${Object.entries(tabs).map(([k,n])=>`<button data-designtab="${k}" class="${drawerTab===k?'active':''}">${n}</button>`).join('')}</div><div class="drawer-body" id="drawerBody"></div><div class="drawer-footer">${i?`<button id="openWorkflow" class="primary">Требования / согласование</button>`:`<button id="addToRelease" class="primary" ${ctx.role!=='owner'?'disabled':''}>Добавить в версию</button>`}</div>`;
 $('closeInspector').onclick=()=>toggleInspector(false);d.querySelectorAll('[data-designtab]').forEach(b=>b.onclick=()=>{drawerTab=b.dataset.designtab;inspect=drawerTab==='interface'&&inspect;send('inspect',{enabled:inspect});drawer()});
 if($('addToRelease'))$('addToRelease').onclick=()=>{ctx.add(mid);ctx.save();updateSelectors();drawer();presentation()};
 if($('openWorkflow'))$('openWorkflow').onclick=()=>ctx.openModule(mid);
 const db=$('drawerBody'),edit=ctx.role==='owner'&&(!i||['draft','returned'].includes(i.status));
 if(drawerTab==='roles'){
 const a=access(m);db.innerHTML=`<p class="muted">${esc(window.AilamAccess.modes[mode])} / ${esc(window.AilamAccess.roles[mode]?.[currentRole()]||currentRole())}</p><p><strong>${a.available?'Нет явного запрета на модуль':esc(a.reason)}</strong></p><div class="access-detail-grid">${Object.entries(window.AilamAccess.rights).map(([k,n])=>`<label><span>${esc(n)}</span><strong>${a.actions[k]===true?'Да':a.actions[k]===false?'Нет':'Не задано'}</strong></label>`).join('')}</div><p class="muted">Область данных: ${esc(window.AilamAccess.scopes[a.scope]||a.scope)}</p>${a.notes?`<p>${esc(a.notes)}</p>`:''}<p class="muted">Для изменения используйте «Версии → Состав и права». Прежнее текстовое описание, если оно было, сохраняется отдельно.</p>`;const previous=specs()['roles:'+mode+':'+actor];if(previous)db.innerHTML+=`<details><summary>Предыдущее описание роли</summary><p>${esc(previous)}</p></details>`;
 }else if(drawerTab==='interface'){
 db.innerHTML=`<p class="muted">Нажмите на элемент внутри настоящего Rev26. Изменения хранятся отдельно для версии, профиля и экрана. Это локальные демонстрационные правки, не изменение серверных прав.</p><button id="inspectToggle" ${!edit?'disabled':''} class="${inspect?'primary':''}">${inspect?'Завершить выбор':'Выбрать элемент на экране'}</button>${selected?`<div class="fields"><label>Элемент <small>${esc(selected.tag)} · ${esc(selected.action||'без действия')}</small></label><label>Текст<input id="elementText" value="${esc(selected.text)}" ${!edit?'disabled':''}></label><label><input id="elementHidden" type="checkbox" ${selected.hidden?'checked':''} ${!edit?'disabled':''}> Скрыть в этом профиле</label><label><input id="elementDisabled" type="checkbox" ${selected.disabled?'checked':''} ${!edit?'disabled':''}> Заблокировать действие</label><button class="primary" id="saveElement" ${!edit?'disabled':''}>Применить</button><button id="resetElement" ${!edit?'disabled':''}>Сбросить</button></div>`:'<p class="muted">Элемент пока не выбран.</p>'}<p class="muted">Сложное поведение, новые кнопки и экраны изменяются в исходном коде через ChatGPT и GitHub.</p>`;
 $('inspectToggle').onclick=()=>{inspect=!inspect;send('inspect',{enabled:inspect});drawer()};
 if($('saveElement'))$('saveElement').onclick=()=>{if(!selected.locator)return;let p={actor,view:view(m),locator:selected.locator,text:$('elementText').value,hidden:$('elementHidden').checked,disabled:$('elementDisabled').checked};cfg().patches=cfg().patches.filter(x=>!(x.actor===p.actor&&x.view===p.view&&x.locator===p.locator)).concat(p);ctx.log('Изменён элемент интерфейса',mid,p.locator);ctx.save();inspect=false;send('inspect',{enabled:false});presentation();selected={...selected,...p};drawer()};
 if($('resetElement'))$('resetElement').onclick=()=>{cfg().patches=cfg().patches.filter(x=>!(x.actor===actor&&x.view===view(m)&&x.locator===selected.locator));ctx.save();selected=null;chooseView();drawer()};
 }else{
 const hints={functions:'Действия пользователя, кнопки, проверки и ожидаемые результаты.',data:'Поля, типы данных, источники и связи.',process:'Последовательность действий, переходы и статусы.',roles:'Разграничение прав по режимам и ролям.',requirements:'Функциональные требования, ограничения и критерии приёмки.'};
 const k=drawerTab,roleKey=k==='roles'?k+':'+mode+':'+actor:k;db.innerHTML=`<p class="muted">${hints[k]}</p><textarea id="specText" placeholder="Добавьте описание…" ${!edit?'readonly':''}>${esc(specs()[roleKey]||'')}</textarea><button id="saveSpec" class="primary" ${!edit?'disabled':''}>Сохранить</button>`;$('saveSpec').onclick=()=>{specs()[roleKey]=$('specText').value;ctx.log('Изменено описание: '+tabs[k],mid);ctx.save();drawer()};
 }}
 function toggleInspector(enabled){inspector=enabled;if(!enabled){inspect=false;send('inspect',{enabled:false});selected=null}$('inspectorToggle').setAttribute('aria-expanded',String(enabled));$('inspectorToggle').classList.toggle('active',enabled);drawer()}
 const headerPref='ailam.workspace.hide-header.v1';
 function headerHidden(){try{return localStorage.getItem(headerPref)==='1'}catch{return false}}
 function setHeaderHidden(hidden,remember=false){
  document.body.classList.toggle('workspace-chrome-hidden',!!hidden);
  const restore=$('restoreWorkspaceHeader'),hide=$('hideWorkspaceHeader');
  if(restore){restore.hidden=!hidden;restore.setAttribute('aria-expanded',String(!hidden))}
  if(hide)hide.setAttribute('aria-expanded',String(!hidden));
  if(hidden&&inspector&&$('designWorkspace'))toggleInspector(false);
  if(remember){try{localStorage.setItem(headerPref,hidden?'1':'0')}catch{}}
 }
 function applySharedContext(p){step15=p.step||'';mode=p.mode;actor=p.actor;mid=p.mid;onlyVersion=p.onlyVersion;requestedRole=p.requestedRole||'';requestView='';selected=null;inspector=false;inspect=false;}
 function mount(args){
 ctx=args;ctx.theme=document.documentElement.dataset.ailamTheme||'';
 const root=$('content');
 const ratings14=v().id===Ailam15.id?'r15':v().id==='ailam-1.4-ratings-2'?'r2':ctx.theme!=='ali'&&/^((Айлам)\s*)?1\.4$/i.test(v().name.trim());
 if(!$('designWorkspace')||frame?.dataset.theme!==ctx.theme||frame?.dataset.ratings!==String(ratings14)){
 people=[];
 const frameUrl=ratings14==='r15'?'prototype/ratings20.html?v=29&ratings=1.4&release=1.5':ratings14==='r2'?'prototype/ratings20.html?v=28&ratings=1.4'+(new URLSearchParams(location.search).get('sample')==='region'?'&sample=region':''):'prototype/index.html?v=54'+(ratings14?'&ratings=1.4':'')+(ctx.theme==='ali'?'&theme=ali':'');
 $('previewControls').innerHTML=`<select id="previewModule" aria-label="Модуль" title="Модуль"></select><label class="version-scope" title="Показывать только модули, включённые в выбранную версию"><input id="versionScope" type="checkbox"> Состав версии</label><button id="inspectorToggle" aria-expanded="false">Свойства</button><button id="fullPreview" title="Полноэкранный предпросмотр">⛶</button>`;root.innerHTML=`<div id="designWorkspace"><div class="preview-canvas"><iframe id="rev26Frame" title="Интерактивный прототип Айлам Rev26" data-theme="${ctx.theme}" data-ratings="${ratings14}" src="${frameUrl}"></iframe><div id="designNotice" class="design-notice" hidden></div><div id="designDrawer" hidden></div>${window.AilamStudentLogin.markup()}</div></div>`;
 window.AilamStudentLogin.bind(enterStudent);
 ready=false;frame=$('rev26Frame');$('previewModule').onchange=e=>{if(e.target.value===studentEntryScreen&&hasStudentLogin())studentSignedIn=false;else mid=e.target.value;chooseView();drawer()};$('versionScope').onchange=e=>{onlyVersion=e.target.checked;updateSelectors();chooseView();presentation();drawer()};$('inspectorToggle').onclick=()=>toggleInspector(!inspector);$('fullPreview').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();return}await $('designWorkspace').requestFullscreen()}catch{document.body.classList.toggle('preview-full');}};}
 $('previewMode').onchange=e=>{mode=e.target.value;requestedRole='';actor=profileList()[0]?.id||'';if(mode==='student'&&v().studentAccessRevision)mid='my-schedule';else if(!onlyVersion){if(mode==='student')mid='my-schedule';else if(['my-schedule','my-performance'].includes(mid))mid='overview'}updateSelectors();chooseView();drawer()};$('previewActor').onchange=e=>{if(e.target.value==='__missing__')return;requestedRole='';actor=e.target.value;updateSelectors();chooseView();drawer()};updateSelectors();chooseView();drawer();$('inspectorToggle').setAttribute('aria-expanded',String(inspector));
 $('hideWorkspaceHeader').onclick=()=>setHeaderHidden(true,true);$('restoreWorkspaceHeader').onclick=()=>setHeaderHidden(false,true);setHeaderHidden(headerHidden());
 }
 window.addEventListener('message',e=>{if(e.origin!==location.origin||!frame||e.source!==frame.contentWindow||!e.data?.ailam||!$('designWorkspace'))return;const d=e.data;
 if(d.kind==='ready'){people=d.people||[];ready=true;if(pendingSharedContext){applySharedContext(pendingSharedContext);pendingSharedContext=null}updateSelectors();chooseView();drawer();}
 if(d.kind==='pupil-course'){document.body.classList.toggle('pupil-course-open',!!d.open&&mode==='student'&&d.actor===actor);return}
 if(d.kind==='restore-workspace-header'){if(document.body.classList.contains('workspace-chrome-hidden'))setHeaderHidden(false,true);return}
 if(d.kind==='presentation-ready'){presentation();send('inspect',{enabled:inspect&&(!hasStudentLogin()||studentSignedIn)});}
 if(['unavailable','view','element'].includes(d.kind)&&$('studentLogin')&&!$('studentLogin').hidden)return;
 if(d.kind==='unavailable')warn(d.reason||'Экран не подготовлен');
 if(d.kind==='view'){
 if(d.actor&&d.actor!==actor)return;
 if(requestView&&d.view!==requestView)return;
 const found=ctx.catalog.modules.find(m=>view(m)===d.view);
 if(found&&access(found).available){if(mid!==found.id){mid=found.id;selected=null;$('previewModule').value=mid;drawer()}requestView='';warn('');presentation()}
 else if(found){warn(access(found).reason||'Модуль недоступен для этой роли.')}
 }
 if(d.kind==='element'&&inspect){const current=cfg().patches.find(p=>p.actor===actor&&p.view===view(mod())&&p.locator===d.locator);selected={...d,...current};drawer()}
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.body.classList.remove('preview-full');if(document.body.classList.contains('workspace-chrome-hidden'))setHeaderHidden(false,true)}});
 window.AilamDesign={mount,modes,contextSnapshot(){return {mode,actor,mid,onlyVersion,requestedRole}},restoreSharedContext(p){pendingSharedContext={...p};applySharedContext(p)},selectContext(selection){if(Object.hasOwn(modes,selection.mode)){mode=selection.mode;requestedRole=selection.role||'';actor=profileList().find(p=>window.AilamAccess.roleKey(p)===requestedRole)?.id||profileList()[0]?.id||'';}mid=selection.mid||mid;onlyVersion=true;requestView='';selected=null;},leave(){document.body.classList.remove('pupil-course-open');ready=false;frame=null;studentLoginKey='';studentSignedIn=false;document.body.classList.remove('preview-full');setHeaderHidden(false);},snapshot(version,mid){return {patches:(version.designConfig?.patches||[]).filter(p=>p.view===view(ctx?.catalog.modules.find(m=>m.id===mid))),specs:JSON.parse(JSON.stringify(version.designConfig?.specs?.[mid]||{}))}}};
})();
