(function permissionBridge(){
'use strict';
const origin=location.origin, P=window.AilamPortal;
let scope=null,knownViews=new Set(),rightsByView={},targetActor='',patches=[],versionName='',scheduled=false;
const actor=()=>window.AilamEntry?.userId?.()||'';
const currentView=()=>{try{return state.view}catch{return window.state?.view||''}};
const canonical=v=>v==='assessments'?'control-works':v;
const send=(kind,data={})=>parent.postMessage({ailam:true,kind,...data},origin);
const currentScope=()=>Array.isArray(scope)&&actor()===targetActor;
const inScope=v=>!currentScope()||!knownViews.has(canonical(v))||scope.includes(canonical(v));
const allowed=(view,action)=>inScope(view)&&(!currentScope()||rightsByView[canonical(view)]?.[action]!==false);
if(P?.allowed){const base=P.allowed;P.allowed=function(v){return inScope(v)&&base.call(this,v)}}
const permission=(action,view)=>({action,view:view||currentView()});
const classify=(attr,action,el)=>{
 if(!action)return null;
 const groups={
 'data-office':{view:'documents',create:'new new-template use-template reply forward',edit:'edit register add-files replace-file read work no-reply prepare answer-received delivery awareness ack apply-ai',sign:'signature',send:'dispatch',approve:'resolution',export:'archive-export archive-sample export-document movement-csv report-csv',delete:'delete remove archive-commit'},
 'data-citizen':{view:'documents',create:'new-question reply',edit:'edit edit-question applicant link response',agree:'approval',approve:'close-case',return:'back-close',send:'movement'},
 'data-wf':{create:'new-task task-from new-doc reply forward',edit:'edit-doc register set-status set-task-status move-task add-task-stage apply-ai recommend',agree:'request-approval',approve:'approve',return:'reject',delete:'remove-task-stage',send:'dispatch',sign:'signature'},
 'data-ops':{create:'new from-parent from-stage',edit:'deadline',agree:'review',approve:'accept',return:'return'},
 'data-cc':{create:'new-chat new-meeting direct',edit:'edit-meeting save-message pin',send:'reply',delete:'cancel-meeting confirm-cancel',approve:'finish-call'},
 'data-p':{create:'conference-new course-new procurement-new record-new report-create',edit:'course-edit inventory room-edit finance procurement-status record-edit calendar-settings auto-room choose-room preschool-lesson',export:'export report-download record-download material-download',delete:'delete record-delete',approve:'record-approve'},
 'data-sr':{create:'new-assessment add-work',edit:'details final',delete:'delete-assessment remove-work'},
 'data-sp':{create:'add-load generate',edit:'edit-load save apply'},
 'data-school':{edit:'settings',create:'add-vacation',delete:'remove-vacation'}
 };
 const group=groups[attr];if(!group)return null;
 let view=group.view||currentView();
 if(attr==='data-office'&&action==='assignment')return permission('create','tasks');
 if(attr==='data-citizen'&&['assignment','task'].includes(action))return permission('create',action==='task'?'worktasks':'tasks');
 if(attr==='data-wf'&&['new-task','task-from','move-task','set-task-status','add-task-stage','remove-task-stage'].includes(action))view='tasks';
 if(attr==='data-wf'&&['new-doc','edit-doc','register','set-status','reply','forward','request-approval','approve','reject'].includes(action))view='documents';
 if(attr==='data-ops')view=['from-parent','from-stage','new'].includes(action)?'worktasks':currentView();
 if(attr==='data-cc'){if(['new-chat','direct','reply','save-message','pin'].includes(action))view='messenger';if(['new-meeting','edit-meeting','cancel-meeting','confirm-cancel','finish-call'].includes(action))view='conferences'}
 if(attr==='data-p'&&action==='record-status'){
 const t=el.textContent.toLowerCase();return permission(/утверд|принять/.test(t)?'approve':/согласов/.test(t)?'agree':'edit',view)
 }
 for(const [k,list] of Object.entries(group)){if(k!=='view'&&list.split(' ').includes(action))return permission(k,view)}
 return null;
};
function formRule(f,submitter){
 if(!f)return null;const id=f.id,d=f.dataset,v=submitter?.value||'';
 if(id==='office-document-form'||id==='wf-doc-form')return permission((d.mode==='edit'||d.record||d.editing==='true')?'edit':'create','documents');
 if(id==='office-dispatch-form')return permission('send','documents');
 if(id==='office-signature-form')return permission('sign','documents');
 if(id==='office-resolution-form')return permission('approve','documents');
 if(['office-files-form','office-delivery-form','office-awareness-form','wf-route-form'].includes(id))return permission('edit','documents');
 if(id==='office-template-form')return permission('create','documents');
 if(id==='wf-task-form')return permission('create','tasks');
 if(['wf-result-form','wf-stage-result-form'].includes(id))return permission('edit','tasks');
 if(id==='ops-form')return permission('create','worktasks');
 if(['ops-result-form','ops-comment-form'].includes(id))return permission('edit','worktasks');
 if(id==='ops-execution-form')return permission(v==='accept'?'approve':v==='return'?'return':v==='review'?'agree':'edit','tasks');
 if(id==='cc-create-form')return permission('create','conferences');
 if(id==='cc-message-form')return permission('send','messenger');
 if(['cc-finish-form','cc-summary-form'].includes(id))return permission('edit','conferences');
 if(id==='p-course-form')return permission(d.course?'edit':'create',currentView());
 if(id==='p-simple-form')return permission(d.kind==='record'&&!d.id||d.kind==='conference'||d.kind==='procurement'&&!d.id?'create':'edit',currentView());
 if(['p-settings-form','p-preschool-form','sr-report-form','sr-details-form','sr-final-form','sr-work-form','sp-load-form'].includes(id))return permission('edit',currentView());
 if(id==='sr-assessment-form')return permission(d.srId?'edit':'create',currentView());
 if(id==='m-create-form')return permission('create',d.module);
 if(id==='m-number-form')return permission('edit',d.module);
 if(id==='passport-record-form')return permission(d.record==='new'?'create':'edit','passport');
 if(id==='digital-editor'||id==='integration-form')return permission(d.record?'edit':'create',currentView());
 if(['m-message-form','p-chat-form'].includes(id))return permission('send','messenger');
 if(id.startsWith('citizen-'))return permission(id.includes('reply')?'create':id.includes('approve')?'agree':'edit','documents');
 return null;
}
const attrs=['data-office','data-citizen','data-wf','data-ops','data-cc','data-p','data-sr','data-sp','data-school'];
const controls='button,a,input[type="submit"],[data-ops-move],[data-ops-detail-move],[data-m-task-status],[data-wf-stage],[data-m-create],[data-m-edit-budget],[data-m-edit-indicator],[data-drag-task],[data-ops-drag],[data-m-drag-task]';
function ruleFor(el){
 if(!el)return null;
 if(el.hasAttribute('data-m-create'))return permission('create',el.getAttribute('data-m-create')||currentView());
 if(el.hasAttribute('data-m-edit-budget'))return permission('edit','budget');
 if(el.hasAttribute('data-m-edit-indicator'))return permission('edit',currentView());
 if(el.matches('[data-ops-move],[data-ops-detail-move],[data-ops-drag],[data-m-task-status],[data-m-drag-task]'))return permission('edit','worktasks');
 if(el.matches('[data-drag-task],[data-wf-stage]'))return permission('edit','tasks');
 for(const attr of attrs){const r=classify(attr,el.getAttribute(attr),el);if(r)return r}
 if(el.matches('button[type="submit"],input[type="submit"]')||el.tagName==='BUTTON'&&el.form&&!el.hasAttribute('type'))return formRule(el.form,el);
 return null;
}
const denied=r=>!!r&&!allowed(r.view,r.action);
function guard(e,r){if(!denied(r))return false;e.preventDefault();e.stopImmediatePropagation();send('permission-denied',{view:r.view,action:r.action});return true}
document.addEventListener('click',e=>{if(document.body.classList.contains('ailam-inspect'))return;const el=e.target.closest?.(controls);if(el){if(el.hasAttribute('data-view')&&!inScope(el.dataset.view)){e.preventDefault();e.stopImmediatePropagation();return}guard(e,ruleFor(el))}},true);
document.addEventListener('submit',e=>guard(e,formRule(e.target,e.submitter)),true);
document.addEventListener('change',e=>guard(e,ruleFor(e.target)),true);
document.addEventListener('dragstart',e=>guard(e,ruleFor(e.target.closest?.(controls))),true);
document.addEventListener('drop',e=>{if(e.target.closest?.('[data-ops-drop],[data-drop-status],[data-m-drop-status]'))guard(e,permission('edit',currentView()))},true);
const original=new Map();
function restore(el,orig){if(!el.isConnected)return;if(orig.text!==undefined&&el.textContent!==orig.text)el.textContent=orig.text;el.toggleAttribute('data-workspace-patch-hidden',orig.hidden);if('disabled'in el&&orig.disabled!==undefined)el.disabled=orig.disabled}
function apply(){
 scheduled=false;const app=document.getElementById('app');if(!app)return;
 const view=currentView(),activeActor=actor(),main=document.getElementById('main');
 for(const b of app.querySelectorAll('.sidebar [data-view]')){if(!b.classList.contains('brand'))b.toggleAttribute('data-workspace-hidden',!inScope(b.dataset.view))}
 for(const g of app.querySelectorAll('.sidebar .p-nav-group,.sidebar .p-nav-quick,.sidebar .p-nav-standalone')){const links=[...g.querySelectorAll('[data-view]')];g.toggleAttribute('data-workspace-hidden',currentScope()&&links.length>0&&links.every(x=>x.hasAttribute('data-workspace-hidden')))}
 const switcher=app.querySelector('.sidebar [data-p="picker"]');if(switcher)switcher.setAttribute('data-workspace-hidden','');
 const ver=app.querySelector('.brand-version');if(ver&&versionName&&ver.textContent!==versionName)ver.textContent=versionName;
 if(main)main.toggleAttribute('data-workspace-forbidden-view',!inScope(view));
 const matching=new Map();
 if(currentScope())for(const p of patches){if(p.actor!==activeActor||p.view!==view||!p.locator?.startsWith('#main > '))continue;let el;try{el=document.querySelector(p.locator)}catch{}if(el)matching.set(el,p)}
 for(const [el,orig] of original){if(!matching.has(el)){restore(el,orig);original.delete(el)}}
 for(const [el,p] of matching){
 if(!original.has(el))original.set(el,{text:['BUTTON','A','TH','H1','H2','LABEL'].includes(el.tagName)?el.textContent:undefined,hidden:el.hasAttribute('data-workspace-patch-hidden'),disabled:'disabled'in el?el.disabled:undefined});
 const old=original.get(el);
 if(old.text!==undefined&&typeof p.text==='string'&&p.text!==el.textContent)el.textContent=p.text;
 el.toggleAttribute('data-workspace-patch-hidden',!!p.hidden);
 if('disabled'in el)el.disabled=!!p.disabled||!!old.disabled;
 }
 for(const el of document.querySelectorAll(controls)){const r=ruleFor(el);el.toggleAttribute('data-workspace-action-denied',denied(r))}
}
const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(apply)}};
window.addEventListener('message',e=>{if(e.origin!==origin||e.source!==parent||!e.data?.ailam)return;const d=e.data;if(d.kind==='presentation'){targetActor=String(d.actor||actor());scope=Array.isArray(d.scope)?d.scope.map(canonical):null;knownViews=new Set((d.knownViews||[]).map(canonical));rightsByView=d.rightsByView&&typeof d.rightsByView==='object'?d.rightsByView:{};patches=Array.isArray(d.patches)?d.patches:[];versionName=String(d.versionName||'');schedule()}});
const style=document.createElement('style');style.textContent='[data-workspace-hidden],[data-workspace-patch-hidden],[data-workspace-forbidden-view],[data-workspace-action-denied]{display:none!important}';document.head.append(style);
new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule();window.AilamPreviewPermissions={allowed};send('presentation-ready');
})();
