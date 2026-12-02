(function accessWorkspace(){
'use strict';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x));
const modes={ministry:'Министерство',uo:'Управление образования',school:'Школа',kindergarten:'Дошкольное учреждение',college:'СПО',student:'Ученик / студент',parent:'Родитель'};
const roles={
 ministry:{minister:'Министр',deputy:'Заместитель министра','department-head':'Руководитель подразделения',specialist:'Специалист',office:'Ответственный Канцелярия',admin:'Администратор министерства'},
 uo:{'education-head':'Руководитель УО',deputy:'Заместитель руководителя','department-head':'Руководитель подразделения',specialist:'Специалист',office:'Ответственный Канцелярия',admin:'Администратор УО'},
 school:{director:'Директор школы','school-deputy':'Заместитель директора',teacher:'Педагог',office:'Секретарь / Канцелярия',specialist:'Специалист',admin:'Администратор школы'},
 kindergarten:{director:'Заведующий','school-deputy':'Заместитель заведующего',teacher:'Воспитатель / педагог',office:'Канцелярия',specialist:'Специалист',admin:'Администратор ДО'},
 college:{director:'Директор СПО','school-deputy':'Заместитель директора',teacher:'Преподаватель',office:'Канцелярия',specialist:'Специалист',admin:'Администратор СПО'},
 student:{student:'Обучающийся'},parent:{parent:'Родитель'}
};
const rights={view:'Просмотр',create:'Создание',edit:'Редактирование',agree:'Согласование',approve:'Утверждение / приёмка',delete:'Удаление',sign:'Подписание',send:'Отправка',export:'Экспорт',return:'Возврат на доработку'};
const primary=['view','create','edit','agree','approve','delete'];
const scopes={default:'По правилам модуля',own:'Только собственные записи',assigned:'Назначенные / участие',org:'Своя организация',network:'Подведомственные организации',region:'Регион'};
const roleKey=p=>{const r=typeof p==='string'?p:p?.role||p?.id||'';if(r==='school-director'||/^(college|economy|rainbow|kindergarten|lyceum|kantyshevo)-director$/.test(r))return 'director';if(['ministry-specialist','education-specialist','school-employee','lyceum-employee','kantyshevo-employee'].includes(r))return 'specialist';if(r==='city-head')return 'education-head';if(r==='education-department-head')return 'department-head';if(/-office$/.test(r))return 'office';if(/^student-/.test(r))return 'student';return r};
const moduleView=m=>m?.id==='assessments'?'control-works':m?.id==='4ef89a6d-c098-4bde-9832-5af4988bbe30'?'rankings':m?.id||'';
const own=(o,k)=>!!o&&Object.hasOwn(o,k);
const value=x=>x===true?true:x===false?false:null;
const read=(v,kind,id,mode,role)=>{const entry=v?.accessConfig?.[kind]?.[id];return role?entry?.roles?.[mode]?.[role]||{}:entry?.modes?.[mode]||{}};
function evaluate(v,m,mode,role,ignoreMembership=false){
 const included=own(v?.items,m.id);
 const sm=read(v,'sections',m.sectionId,mode),sr=read(v,'sections',m.sectionId,mode,role),mm=read(v,'modules',m.id,mode),mr=read(v,'modules',m.id,mode,role);
 let reason='';
 if(!included&&!ignoreMembership)reason='Не входит в состав версии';
 else if(m.archived)reason='Модуль в архиве';
 else if(sm.enabled===false)reason='Раздел выключен для режима';
 else if(sr.enabled===false)reason='Раздел выключен для роли';
 else if(mm.enabled===false)reason='Модуль выключен для режима';
 else if(mr.enabled===false)reason='Модуль выключен для роли';
 else if(mr.rights?.view===false)reason='Просмотр запрещён';
 const actions=Object.fromEntries(Object.keys(rights).map(k=>[k,reason?false:value(mr.rights?.[k])]));
 return {included,available:!reason,reason,actions,scope:mr.scope||'default',notes:mr.notes||'',sectionMode:value(sm.enabled),sectionRole:value(sr.enabled),moduleMode:value(mm.enabled),moduleRole:value(mr.enabled)};
}
function ensure(v,kind,id,mode,role){
 const cfg=v.accessConfig||(v.accessConfig={schema:1,sections:{},modules:{}});
 const list=cfg[kind]||(cfg[kind]={});const node=list[id]||(list[id]={modes:{},roles:{}});
 if(!role){node.modes||={};return node.modes[mode]||(node.modes[mode]={})}
 node.roles||={};const perMode=node.roles[mode]||(node.roles[mode]={});return perMode[role]||(perMode[role]={});
}
function snapshot(v,m){
 const copy=x=>clone(x||{});
 return {schema:1,moduleId:m.id,included:own(v.items,m.id),module:copy(v.accessConfig?.modules?.[m.id]),sectionId:m.sectionId,section:copy(v.accessConfig?.sections?.[m.sectionId]),roleNames:copy(roles),modeNames:copy(modes)};
}
let ctx=null,mode='school',role='director',showAll=false,filter='',lastVid='',panel='matrix';
const editable=m=>ctx.role==='owner'&&(!own(ctx.version.items,m.id)||['draft','returned'].includes(ctx.version.items[m.id].status));
const activeModules=()=>ctx.catalog.modules.filter(m=>!m.archived||own(ctx.version.items,m.id));
const sectionId=m=>m.sectionId||'_common';
const sectionKey=m=>m.sectionId||'';
const find=id=>ctx.catalog.modules.find(m=>m.id===id);
const label=id=>ctx.catalog.sections.find(s=>s.id===id)?.name||'Без раздела';
const showMessage=msg=>{const e=$('accessMessage');if(e){e.textContent=msg;e.hidden=!msg}};
const toValue=x=>x==='allow'?true:x==='deny'?false:null;
const toString=x=>x===true?'allow':x===false?'deny':'inherit';
const statusLabels={draft:'Черновик',returned:'На доработке',review:'На согласовании',approved:'Утверждено',development:'В разработке',testing:'На приёмке',accepted:'Принято'};
function transaction(fn,action,mid='',note=''){
 const v=ctx.version,history=ctx.state.history;
 const previous={items:clone(v.items),excludedItems:v.excludedItems===undefined?undefined:clone(v.excludedItems),accessConfig:v.accessConfig===undefined?undefined:clone(v.accessConfig),history:history.slice()};
 try{fn();ctx.log(action,mid,note);ctx.save();return true}catch(e){v.items=previous.items;if(previous.excludedItems===undefined)delete v.excludedItems;else v.excludedItems=previous.excludedItems;if(previous.accessConfig===undefined)delete v.accessConfig;else v.accessConfig=previous.accessConfig;history.splice(0,history.length,...previous.history);showMessage('Не удалось сохранить изменения. Проверьте локальное хранилище браузера.');return false}
}
function include(m,on){
 const v=ctx.version;if(on){if(!own(v.items,m.id)){if(own(v.excludedItems,m.id)){v.items[m.id]=v.excludedItems[m.id];delete v.excludedItems[m.id]}else ctx.add(m.id)}}
 else if(own(v.items,m.id)){v.excludedItems||={};v.excludedItems[m.id]=v.items[m.id];delete v.items[m.id]}
}
function selector(val,attrs,disabled=false,gate=false,caption=''){
 const names=gate?{inherit:'По умолч.',allow:'Включён',deny:'Выключен'}:{inherit:'Не задано',allow:'Да',deny:'Нет'};
 const title=caption?` aria-label="${esc(caption)}" title="${esc(caption)}"`:'';
 return `<select class="access-select ${toString(val)}" ${attrs}${title}${disabled?' disabled':''}>${Object.entries(names).map(([k,n])=>`<option value="${k}" ${toString(val)===k?'selected':''}>${n}</option>`).join('')}</select>`;
}
function controls(){
 const root=$('accessContext');if(!root)return;
 root.innerHTML=`<label class="context-select"><span>Режим</span><select id="accessMode" aria-label="Режим организации">${Object.entries(modes).map(([id,n])=>`<option value="${id}" ${id===mode?'selected':''}>${n}</option>`).join('')}</select></label><label class="context-select"><span>Роль</span><select id="accessRole" aria-label="Роль платформы">${Object.entries(roles[mode]).map(([id,n])=>`<option value="${id}" ${id===role?'selected':''}>${n}</option>`).join('')}</select></label>`;
 $('accessMode').onchange=e=>{mode=e.target.value;role=Object.keys(roles[mode])[0];controls();paint()};
 $('accessRole').onchange=e=>{role=e.target.value;paint()};
}
function paint(){
 const host=$('accessPanel');if(!host||!ctx)return;
 const v=ctx.version,items=activeModules(),included=items.filter(m=>own(v.items,m.id)),available=included.filter(m=>evaluate(v,m,mode,role).available);
 const all=items.filter(m=>(showAll||own(v.items,m.id))&&(!filter||`${m.name} ${label(m.sectionId)}`.toLocaleLowerCase('ru').includes(filter.toLocaleLowerCase('ru'))));
 const groups=[];for(const m of all){let g=groups.find(g=>g.id===sectionId(m));if(!g){g={id:sectionId(m),key:sectionKey(m),name:label(m.sectionId),modules:[]};groups.push(g)}g.modules.push(m)}
 const accessCount=available.filter(m=>read(v,'modules',m.id,mode,role).rights?.view===true).length;
 const stats=`<span><b>${included.length}</b> в составе</span><span><b>${available.length}</b> без явного запрета</span><span><b>${accessCount}</b> с заданным просмотром</span>`;
 host.innerHTML=`<div class="access-summary"><div class="access-stats">${stats}</div><div class="access-switch"><button data-access-list="included" class="${!showAll?'selected':''}">В составе</button><button data-access-list="all" class="${showAll?'selected':''}">Все модули (${items.length})</button></div><input id="accessSearch" type="search" value="${esc(filter)}" placeholder="Поиск раздела или модуля" aria-label="Поиск модуля"></div>
 <div class="access-context-title"><strong>${esc(modes[mode])} / ${esc(roles[mode][role])}</strong><span>Настройки хранятся отдельно для каждой версии. Отключение раздела или режима действует на все вложенные роли.</span></div>
 <p class="access-info">«Не задано» сохраняет исходную логику Rev26, «Да» фиксирует требование, «Нет» — запрет. Запрет просмотра исключает остальные действия. Права на сервере и новые действия, которых нет в прототипе, не реализуются этим экраном.</p><p id="accessMessage" class="access-error" role="alert" hidden></p>
 <div class="access-tablewrap"><table class="access-matrix"><thead><tr><th>Раздел / модуль</th><th>В версии</th><th>Режим<br><small>все роли</small></th><th>Доступ<br><small>этой роли</small></th>${primary.map(k=>`<th>${esc(k==='approve'?'Утверждение':rights[k])}</th>`).join('')}<th>Настройки</th></tr></thead><tbody>${groups.map(g=>{
 const groupAll=items.filter(m=>sectionId(m)===g.id),groupIncluded=groupAll.filter(m=>own(v.items,m.id)),groupLocked=groupIncluded.some(m=>!editable(m)),canGroup=ctx.role==='owner'&&!groupLocked;
 const secMode=read(v,'sections',g.key,mode),secRole=read(v,'sections',g.key,mode,role);
 return `<tr class="access-section"><td><strong>${esc(g.name)}</strong><small> ${groupIncluded.length} / ${groupAll.length}</small></td><td><input type="checkbox" data-access-group="${esc(g.id)}" ${groupIncluded.length===groupAll.length?'checked':''} ${!canGroup?'disabled':''} aria-label="Включить раздел ${esc(g.name)} в версию" data-indeterminate="${groupIncluded.length>0&&groupIncluded.length<groupAll.length}"></td><td>${selector(secMode.enabled,`data-access-section="${esc(g.key)}" data-gate="mode"`,!canGroup,true,'Раздел: доступ режима')}</td><td>${selector(secRole.enabled,`data-access-section="${esc(g.key)}" data-gate="role"`,!canGroup||secMode.enabled===false,true,'Раздел: доступ роли')}</td><td colspan="${primary.length+1}" class="access-section-note">${groupLocked?'Есть модули на согласовании или утверждённые: общие ограничения зафиксированы.':secMode.enabled===false?'Раздел отключён для всех ролей этого режима.':secRole.enabled===false?'Раздел отключён для выбранной роли.':'Ограничения раздела наследуются модулями'}</td></tr>${g.modules.map(m=>{
 const i=v.items[m.id],r=evaluate(v,m,mode,role),mr=read(v,'modules',m.id,mode,role),locked=!editable(m),canEdit=!locked&&r.included;
 const modeDisabled=!canEdit||r.sectionMode===false,roleDisabled=modeDisabled||r.sectionRole===false||r.moduleMode===false;
 const actionDisabled=roleDisabled||r.moduleRole===false;
 return `<tr class="access-module ${!r.included?'outside':''}"><td><strong>${esc(m.name)}</strong><small class="access-module-note">${!r.included?'Не входит в версию':r.reason||statusLabels[i.status]||''}</small></td><td><input type="checkbox" data-access-member="${esc(m.id)}" ${r.included?'checked':''} ${locked?'disabled':''} aria-label="${esc(m.name)} в версии"></td><td>${selector(r.moduleMode,`data-access-module="${esc(m.id)}" data-gate="mode"`,modeDisabled,true,`${m.name}: доступ режима`)}</td><td>${selector(r.moduleRole,`data-access-module="${esc(m.id)}" data-gate="role"`,roleDisabled,true,`${m.name}: доступ роли`)}</td>${primary.map(k=>`<td>${selector(mr.rights?.[k],`data-access-right="${esc(m.id)}" data-right="${k}"`,actionDisabled||(k!=='view'&&mr.rights?.view===false),false,`${m.name}: ${rights[k]}`)}</td>`).join('')}<td><button class="access-more" data-access-detail="${esc(m.id)}" title="Дополнительные права, область данных и сценарий">Настроить</button></td></tr>`
 }).join('')}`}).join('')}</tbody></table>${all.length?'':'<p class="empty">Нет модулей. Переключитесь на «Все модули» или измените поиск.</p>'}</div>
 <div class="access-bottom"><span>Изменения сохраняются в браузере автоматически. На согласовании права фиксируются вместе с редакцией модуля.</span><button data-access-list="all">Добавить модули</button></div>`;
 host.querySelectorAll('[data-indeterminate="true"]').forEach(e=>e.indeterminate=true);
}
function details(id){
 const m=find(id);if(!m)return;
 const v=ctx.version,r=evaluate(v,m,mode,role),raw=read(v,'modules',id,mode,role),edit=editable(m)&&r.included;
 const gate=r.sectionMode===false||r.sectionRole===false||r.moduleMode===false||r.moduleRole===false;
 ctx.modal(`<h2>${esc(m.name)} · права</h2><p class="muted">${esc(v.name)} · ${esc(modes[mode])} · ${esc(roles[mode][role])}</p>${r.reason?`<p class="access-info">${esc(r.reason)}</p>`:''}
 <div class="access-detail-grid">${Object.entries(rights).map(([k,n])=>`<label><span>${n}</span>${selector(raw.rights?.[k],`data-detail-right="${k}"`,!edit||gate||k!=='view'&&raw.rights?.view===false,false,n)}</label>`).join('')}</div>
 <div class="fields"><label>Область доступных данных<select id="accessScope" ${edit?'':'disabled'}>${Object.entries(scopes).map(([k,n])=>`<option value="${k}" ${r.scope===k?'selected':''}>${n}</option>`).join('')}</select></label><label>Условия и ограничения<textarea id="accessNotes" ${edit?'':'readonly'} placeholder="Например: только документы, где сотрудник назначен исполнителем.">${esc(r.notes)}</textarea></label></div>
 <p class="muted">Область данных и дополнительные условия — требования для реализации, не серверные проверки Rev26.</p>
 <div class="toolbar">${edit?'<button id="accessReadonly">Только просмотр</button><button id="accessReset">Сбросить права</button><button id="accessSave" class="primary">Сохранить</button>':''}${r.included?'<button id="accessOpenWorkflow">ТЗ / согласование</button>':''}<button id="accessPreview">Посмотреть интерфейс</button></div><p id="accessDetailError" role="alert" class="access-error" hidden></p>`);
 const root=$('modalBody');const vals=()=>[...root.querySelectorAll('[data-detail-right]')];
 if(edit){
 const updateDisabled=()=>{const denied=vals().find(e=>e.dataset.detailRight==='view')?.value==='deny';for(const e of vals())e.disabled=gate||e.dataset.detailRight!=='view'&&denied};
 const selectView=vals().find(e=>e.dataset.detailRight==='view');if(selectView)selectView.onchange=updateDisabled;
 $('accessReadonly').onclick=()=>{if(gate)return;for(const e of vals())e.value=e.dataset.detailRight==='view'?'allow':'deny';updateDisabled()};
 $('accessReset').onclick=()=>{if(gate)return;for(const e of vals())e.value='inherit';updateDisabled()};
 $('accessSave').onclick=()=>{
 if(!editable(m))return;
 const ok=transaction(()=>{const x=ensure(v,'modules',m.id,mode,role);x.rights=Object.fromEntries(vals().map(e=>[e.dataset.detailRight,toValue(e.value)]));x.scope=$('accessScope').value;x.notes=$('accessNotes').value.trim()},'Изменены права и условия',m.id,`${modes[mode]} / ${roles[mode][role]}`);
 if(ok){$('modal').close();paint()}else{$('accessDetailError').textContent='Не удалось сохранить настройки.';$('accessDetailError').hidden=false}
 };
 }
 $('accessPreview').onclick=()=>{$('modal').close();ctx.openDesign({mode,role,mid:m.id})};
 if($('accessOpenWorkflow'))$('accessOpenWorkflow').onclick=()=>{$('modal').close();ctx.openModule(m.id)};
}
function mount(args){
 ctx=args;const v=ctx.version;
 if(lastVid!==v.id){lastVid=v.id;filter='';showAll=!Object.keys(v.items).length}
 controls();paint();const host=$('accessPanel');
 host.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.accessList){showAll=b.dataset.accessList==='all';paint()}if(b.dataset.accessDetail)details(b.dataset.accessDetail)};
 host.oninput=e=>{if(e.target.id!=='accessSearch')return;filter=e.target.value;const pos=e.target.selectionStart;paint();$('accessSearch').focus();$('accessSearch').setSelectionRange(pos,pos)};
 host.onchange=e=>{
 const t=e.target,d=t.dataset;let ok=false;
 if(d.accessMember!==undefined){const m=find(d.accessMember);if(!m||!editable(m))return;ok=transaction(()=>include(m,t.checked),t.checked?'Включён в состав версии':'Исключён из состава версии',m.id)}
 else if(d.accessGroup!==undefined){const ms=activeModules().filter(m=>sectionId(m)===d.accessGroup);if(ctx.role!=='owner'||ms.some(m=>own(v.items,m.id)&&!editable(m)))return;ok=transaction(()=>ms.forEach(m=>{if(editable(m))include(m,t.checked)}),t.checked?'Добавлен раздел в версию':'Исключён раздел из версии','',label(d.accessGroup))}
 else if(d.accessSection!==undefined){const ms=activeModules().filter(m=>sectionKey(m)===d.accessSection&&own(v.items,m.id));if(ctx.role!=='owner'||ms.some(m=>!editable(m)))return;ok=transaction(()=>{ensure(v,'sections',d.accessSection,mode,d.gate==='role'?role:null).enabled=toValue(t.value)},'Изменена доступность раздела','',`${label(d.accessSection)} / ${modes[mode]}${d.gate==='role'?' / '+roles[mode][role]:''}`)}
 else if(d.accessModule!==undefined){const m=find(d.accessModule);if(!m||!editable(m)||!own(v.items,m.id))return;ok=transaction(()=>{ensure(v,'modules',m.id,mode,d.gate==='role'?role:null).enabled=toValue(t.value)},'Изменена доступность модуля',m.id,`${modes[mode]}${d.gate==='role'?' / '+roles[mode][role]:''}`)}
 else if(d.accessRight!==undefined){const m=find(d.accessRight);if(!m||!editable(m)||!own(v.items,m.id)||!own(rights,d.right))return;ok=transaction(()=>{const r=ensure(v,'modules',m.id,mode,role);r.rights||={};r.rights[d.right]=toValue(t.value)},'Изменено право: '+rights[d.right],m.id,`${modes[mode]} / ${roles[mode][role]} / ${t.value==='allow'?'Да':t.value==='deny'?'Нет':'Не задано'}`)}
 else return;
 if(ok)paint();else{paint();showMessage('Изменение не сохранено. Проверьте локальное хранилище.')}
 };
}
window.AilamAccess={modes,roles,rights,scopes,roleKey,moduleView,evaluate,ensure,snapshot,mount};
})();
