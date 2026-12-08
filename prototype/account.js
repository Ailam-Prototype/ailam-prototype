(function accountModule(){
'use strict';
const P=window.AilamPortal,D=P.D,A=P.A;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='ailam.account.preferences.v1';
const NOTIFY={chat:'Чаты',event:'События',meeting:'Конференции',document:'Канцелярия',assignment:'Поручения',task:'Задачи',lesson:'Расписание и занятия',other:'Другие уведомления'};
const INVITE={all:'Все, у кого есть право приглашать',org:'Сотрудники моей организации',manager:'Мой непосредственный руководитель',none:'Никто'};
const defaults=()=>({theme:'light',notifications:Object.fromEntries(Object.keys(NOTIFY).map(k=>[k,true])),invites:{event:'all',chat:'all'}});
let tab='data',tabActor='',message='',error=false,notificationRefs=new Map(),themeBuilt=false,releaseViews=null;
function normalize(raw){
 const d=defaults();if(!raw||typeof raw!=='object')return d;
 if(['light','dark'].includes(raw.theme))d.theme=raw.theme;
 for(const k of Object.keys(NOTIFY))if(typeof raw.notifications?.[k]==='boolean')d.notifications[k]=raw.notifications[k];
 for(const k of ['event','chat'])if(Object.hasOwn(INVITE,raw.invites?.[k]))d.invites[k]=raw.invites[k];
 return d
}
function all(){const data=JSON.parse(localStorage.getItem(KEY)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}
function read(id=P.actor()?.id){try{return normalize(all()[id])}catch{return defaults()}}
function save(id,next){const data=all();data[id]=normalize(next);localStorage.setItem(KEY,JSON.stringify(data));return data[id]}
function person(id){return D.people[id]||window.AilamComms?.person?.(id)||null}
function mayInvite(recipient,sender,kind){
 if(recipient===sender)return true;
 const r=person(recipient),s=person(sender),rule=read(recipient).invites[kind];
 if(rule==='none')return false;if(rule==='all'||!r)return true;
 if(rule==='manager')return !!r.manager&&r.manager===sender;
 if(rule==='org')return !!s&&s.org===r.org&&!['student','parent'].includes(s.role);
 return false
}
function assertChatInvites(members,sender){
 const blocked=members.filter(id=>!mayInvite(id,sender,'chat'));
 if(blocked.length)throw Error('Некоторые участники ограничили приглашения в чаты: '+blocked.map(id=>person(id)?.name||'Пользователь').join(', ')+'. Измените состав участников.')
}
function eventExclusions(ev,old,matches,sender=P.actor()?.id){
 const denied=new Set();
 for(const p of Object.values(D.people)){
 if(p.id===ev.author||!matches({...ev,excludedInvitees:[]},p))continue;
 const oldMember=old&&matches({...old,excludedInvitees:[]},p);
 if(oldMember){if((old.excludedInvitees||[]).includes(p.id))denied.add(p.id)}
 else if(!mayInvite(p.id,sender,'event'))denied.add(p.id)
 }
 return [...denied]
}
function header(p=P.actor()){
 if(!p)return '';
 const initial=String(p.name||'У').trim().slice(0,1).toUpperCase()||'У';
 return `<button type="button" class="acc-top-user ${['profile','my-settings'].includes(state.view)?'acc-current':''}" data-p="view" data-id="profile" title="Моя учётная запись" aria-label="Моя учётная запись — ${esc(p.name)}"><span class="avatar acc-avatar" aria-hidden="true">${esc(initial)}</span><span class="acc-top-identity"><strong>${esc(p.name)}</strong><small>${esc(p.title||'')}</small></span></button>`
}
function contacts(p){
 let t=null,s=null;
 try{if(D.orgs[p.org]?.type){const cat=A.catalog(p.org);t=cat.teachers.find(x=>x.personId===p.id);if(p.studentId)s=cat.students.find(x=>x.id===p.studentId)}}catch{}
 return {phone:p.phone||t?.phone||s?.phone||'',email:p.email||t?.email||s?.email||''}
}
function field(name,v){return `<div class="acc-field"><dt>${esc(name)}</dt><dd class="${v?'':'acc-missing'}">${v?esc(v):'Не указано'}</dd></div>`}
function card(title,body,sub=''){return `<section class="acc-card"><header><h2>${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</header>${body}</section>`}
function settingsMarkup(pref){
 const theme=`<div class="acc-theme-options">${[['light','Светлая'],['dark','Тёмная']].map(([k,n])=>`<label class="acc-theme-choice ${k===pref.theme?'active':''}"><input type="radio" name="acc-theme" value="${k}" ${k===pref.theme?'checked':''}><span class="acc-theme-preview acc-theme-${k}"><i></i><b></b><em></em><em></em></span><strong>${n}</strong></label>`).join('')}</div>`;
 const notify=`<div class="acc-setting-list">${Object.entries(NOTIFY).map(([k,n])=>`<label class="acc-setting-row"><span>${esc(n)}</span><input type="checkbox" class="acc-switch" data-account-notify="${k}" ${pref.notifications[k]?'checked':''} aria-label="Уведомления: ${esc(n)}"></label>`).join('')}</div>`;
 const privacy=`<div class="acc-setting-list">${[['event','Кто может приглашать меня в события'],['chat','Кто может приглашать меня в чаты']].map(([k,n])=>`<label class="acc-setting-row acc-privacy-row"><span>${esc(n)}</span><select data-account-invite="${k}" aria-label="${esc(n)}">${Object.entries(INVITE).map(([id,title])=>`<option value="${id}" ${pref.invites[k]===id?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`).join('')}</div><p class="acc-hint">Ограничения применяются к новым приглашениям в демонстрационных профилях. Существующее участие сохраняется; доступ руководителя к реестрам не меняется.</p>`;
 return card('Внешний вид',theme,'Тема применяется к интерфейсу Айлама сразу.')+card('Настройки уведомлений',notify,'Выберите уведомления, которые будут отображаться внутри платформы.')+card('Приглашения',privacy)
}
function render(forceSettings=false){
 const p=P.actor();if(!p)return '';
 if(tabActor!==p.id){tabActor=p.id;tab='data';message='';error=false}
 if(forceSettings)tab='settings';
 const pref=read(p.id),c=contacts(p);
 const info=card('Основные сведения',`<dl class="acc-fields">${field('ФИО',p.name)}${field('Должность',p.title)}${field('Организация',D.orgs[p.org]?.name)}</dl>`)+card('Контакты',`<dl class="acc-fields">${field('Телефон',c.phone)}${field('Электронная почта',c.email)}</dl>`,'Данные из профиля и справочника сотрудников.');
 return `<section class="acc-root"><header class="acc-heading"><h1>Моя учётная запись</h1></header><nav class="acc-tabs" aria-label="Разделы учётной записи">${[['data','Мои данные'],['settings','Настройки']].map(([k,n])=>`<button type="button" data-account-tab="${k}" aria-pressed="${tab===k}">${n}</button>`).join('')}</nav><div class="acc-content">${tab==='data'?info:settingsMarkup(pref)}</div><p class="acc-feedback ${error?'acc-error':''}" role="status" aria-live="polite">${esc(message)}</p>${tab==='settings'?'<p class="acc-note">Настройки демонстрационного профиля сохраняются в этом браузере. Внешние уведомления и серверные ограничения пока не подключены.</p>':''}</section>`
}
// Convert legacy hard-coded CSS colors into a dark palette, without inverting images.
function convertColor(r,g,b,a,kind){
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),sat=hi?((hi-lo)/hi):0,lum=(r*.2126+g*.7152+b*.0722)/255;
 let base,mix;
 if(kind==='fg'){base=Math.round(191+lum*47);mix=.28*sat}
 else if(kind==='border'){base=Math.round(49+(1-lum)*29);mix=.22*sat}
 else{base=lum>.45?Math.round(26+(1-lum)*32):Math.round(24+lum*27);mix=.30*sat}
 const clamp=n=>Math.max(0,Math.min(255,Math.round(n)));
 return `rgba(${[r,g,b].map(v=>clamp(base+(v-(r+g+b)/3)*mix)).join(',')},${a})`
}
function adaptValue(v,kind){
 if(!v||/url\(/i.test(v))return v;
 return v.replace(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)|#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{4}\b|#[0-9a-f]{3}\b|\b(?:white|black)\b/gi,(m,r,g,b,a)=>{
 if(r!==undefined)return convertColor(+r,+g,+b,a===undefined?1:+a,kind);
 if(m.toLowerCase()==='white')return convertColor(255,255,255,1,kind);
 if(m.toLowerCase()==='black')return convertColor(0,0,0,1,kind);
 let h=m.slice(1);if(h.length===3||h.length===4)h=[...h].map(c=>c+c).join('');
 return convertColor(parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16)/255:1,kind)
 })
}
function scopedSelector(selector){return selector.split(/,(?![^(]*\))/).map(x=>{x=x.trim();if(x.startsWith(':root'))return x.replace(':root',':root[data-ailam-color-scheme="dark"]');if(/^html\b/.test(x))return x.replace(/^html/,'html[data-ailam-color-scheme="dark"]');return ':where(html[data-ailam-color-scheme="dark"]) '+x}).join(',')}
function darkRules(rules){
 let out='';
 for(const rule of rules){
 if(rule.type===1&&rule.style&&rule.selectorText&&!rule.selectorText.includes('data-ailam-color-scheme')){
 let props='';
 for(const prop of rule.style){
 const v=rule.style.getPropertyValue(prop);if(prop.startsWith('--'))continue;
 const kind=/^(color|fill|stroke|caret-color|text-decoration-color)$/.test(prop)?'fg':/^(border|outline)/.test(prop)?'border':/^(background|box-shadow|text-shadow)/.test(prop)?'bg':'';
 if(!kind)continue;const next=adaptValue(v,kind);if(next!==v)props+=prop+':'+next+(rule.style.getPropertyPriority(prop)?' !important':'')+';';
 }
 if(props)out+=scopedSelector(rule.selectorText)+'{'+props+'}\n';
 }else if([4,12].includes(rule.type)&&rule.cssRules){const sub=darkRules(rule.cssRules);if(sub)out+=rule.cssText.slice(0,rule.cssText.indexOf('{'))+'{'+sub+'}\n'}
 }
 return out
}
function prepareTheme(){
 if(themeBuilt)return;themeBuilt=true;
 let css='';for(const sheet of document.styleSheets){try{css+=darkRules(sheet.cssRules)}catch{}}
 const style=document.createElement('style');style.id='acc-dark-adapter';style.textContent=css;document.head.append(style);
 const overrides=document.createElement('style');overrides.id='acc-dark-overrides';overrides.textContent=`html[data-ailam-color-scheme=dark]{color-scheme:dark;--bg:#181b1e;--surface:#22262a;--text:#e5e8eb;--muted:#a0a9b3;--line:#393f45;--p-line:#393f45;--p-muted:#a0a9b3;--p-ink:#e5e8eb;--amber-light:#44371b;--green:#294136;--green-text:#b7d8b8;--red:#462d2d;--red-text:#efb3af;background:#181b1e;color:#e5e8eb}html[data-ailam-color-scheme=dark] body{background:#181b1e;color:#e5e8eb}html[data-ailam-color-scheme=dark] .button.primary,html[data-ailam-color-scheme=dark] .brand-mark,html[data-ailam-color-scheme=dark] .avatar{background:#edb641!important;color:#302713!important;border-color:#edb641!important}html[data-ailam-color-scheme=dark] .acc-top-user.acc-current,html[data-ailam-color-scheme=dark] .acc-tabs button[aria-pressed=true]{background:#343331;color:#f2ca78}html[data-ailam-color-scheme=dark] input.acc-switch:checked{background:#d1a349;border-color:#d1a349}html[data-ailam-color-scheme=dark] .acc-theme-light{background:#f0f2f4!important}html[data-ailam-color-scheme=dark] .acc-theme-dark{background:#20252b!important}html[data-ailam-color-scheme=dark] .p-sidebar .nav-item.active{background:#493b24;color:#f0d195}`;
 document.head.append(overrides)
}
function applyTheme(){if(read().theme==='dark'){prepareTheme();document.documentElement.dataset.ailamColorScheme='dark'}else delete document.documentElement.dataset.ailamColorScheme}
function refresh(){if(['profile','my-settings','notifications'].includes(state.view))window.AilamPortalUI.main()}
function update(fn){
 const p=P.actor();if(!p)return;
 try{const x=read(p.id);fn(x);save(p.id,x);message='Изменения сохранены';error=false;applyTheme()}
 catch{message='Не удалось сохранить настройки в браузере.';error=true}
 refresh()
}
function available(m){return P.allowed(m)&&window.AilamPreviewPermissions?.allowed(m,'view')!==false&&(!Array.isArray(releaseViews)||releaseViews.includes(m))}
function notifications(){
 const p=P.actor();if(!p)return '';const pref=read(p.id).notifications,rows=[],errors=[],refs=notificationRefs=new Map();
 const push=x=>{if(pref[x.kind]&&available(x.view)){rows.push(x);refs.set(x.key,x)}};
 const date=A.today(),end=A.plus(date,7);
 try{const M=window.AilamComms;if(M&&pref.chat&&available('messenger'))for(const t of M.threads()){const count=M.unread(t);if(count)push({key:'chat:'+t.id,kind:'chat',view:'messenger',title:M.threadTitle(t),detail:'Непрочитанных сообщений: '+count,ref:t.id})}}catch(e){errors.push('Чаты: '+e.message)}
 try{const K=window.AilamPersonalCalendar;if(K){const data=K.collect(date,end);errors.push(...data.errors);const map={course:['lesson','courses'],lesson:['lesson',P.student()?'my-schedule':'lms-schedule'],event:['event','events'],meeting:['meeting','conferences'],document:['document','documents'],assignment:['assignment','tasks'],task:['task','worktasks'],procurement:['other','procurement']};for(const e of data.entries){if(e.done||e.cancelled||!map[e.kind]||!e.date)continue;if(e.date>end||!e.deadline&&e.endDate<date)continue;const [kind,view]=map[e.kind];push({key:e.key,kind,view,title:e.title,detail:(e.deadline?(K.overdue(e)?'Просрочено · до ':'Срок до '):'Запланировано · ')+e.date.split('-').reverse().join('.')+(e.start?' · '+e.start:'')+(e.sub?' · '+e.sub:''),ref:e.ref,entry:e,date:e.date})}}}catch(e){errors.push(e.message)}
 rows.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.title.localeCompare(b.title,'ru'));
 return `<section class="acc-root"><header class="acc-heading"><h1>Уведомления</h1><button type="button" class="button secondary" data-p="view" data-id="my-settings">Настройки</button></header><p class="acc-note">Непрочитанные чаты, предстоящие записи на 7 дней и незавершённые сроки. Учитываются настройки уведомлений.</p><section class="acc-card acc-notifications">${rows.map(r=>`<button type="button" class="acc-notification" data-account-notification="${esc(r.key)}"><div><small>${esc(NOTIFY[r.kind])}</small><strong>${esc(r.title)}</strong><span>${esc(r.detail)}</span></div><b>›</b></button>`).join('')||'<p class="acc-empty">Нет уведомлений по выбранным настройкам.</p>'}</section>${errors.length?`<p class="acc-note">Часть данных недоступна: ${esc(errors.join('; '))}</p>`:''}</section>`
}
function openNotice(key){const r=notificationRefs.get(key);if(!r||!available(r.view))return;const UI=window.AilamPortalUI;UI.navigate(r.view);try{if(r.kind==='chat')window.AilamCommsUI.openThread(r.ref);else if(r.kind==='event')window.AilamEvents.open(r.ref);else if(r.kind==='meeting')window.AilamCommsUI.openMeeting(r.ref);else if(r.kind==='document')window.AilamOffice.detail(r.ref);else if(r.kind==='assignment'){if(r.entry?.executionOrg)window.AilamOperations.U.orgId=r.entry.executionOrg;window.AilamWorkflow.core.taskDetail(r.ref)}else if(r.kind==='task')window.AilamOperations.detail(r.ref)}catch{/* The source view is still open. */}}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-account-tab],[data-account-notification]');if(!b)return;if(b.dataset.accountTab){tab=b.dataset.accountTab;message='';error=false;if(state.view==='my-settings'){window.AilamPortalUI.navigate('profile')}else refresh()}else openNotice(b.dataset.accountNotification)});
document.addEventListener('change',e=>{const t=e.target;if(t.name==='acc-theme'&&['light','dark'].includes(t.value))update(p=>p.theme=t.value);else if(Object.hasOwn(NOTIFY,t.dataset?.accountNotify))update(p=>p.notifications[t.dataset.accountNotify]=t.checked);else if(['event','chat'].includes(t.dataset?.accountInvite)&&Object.hasOwn(INVITE,t.value))update(p=>p.invites[t.dataset.accountInvite]=t.value)});
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.ailam&&e.data.kind==='presentation')releaseViews=Array.isArray(e.data.releaseViews)?e.data.releaseViews:null});
window.AilamAccount={render,header,applyTheme,read,save,normalize,mayInvite,assertChatInvites,eventExclusions,notifications,contacts};
if(document.readyState==='complete')applyTheme();else window.addEventListener('load',applyTheme,{once:true});
})();
