(function enhancements(){
 const origin=location.origin;let patches=[],scope=null,versionName='',scheduled=false;const send=(kind,data={})=>parent.postMessage({ailam:true,kind,...data},origin);
 const apply=()=>{scheduled=false;const app=document.getElementById('app');if(!app)return;const actor=window.AilamEntry?.userId?.();let view=window.state?.view;try{view=state.view}catch{}
 for(const b of app.querySelectorAll('.sidebar [data-view]')){const v=b.dataset.view;const hide=Array.isArray(scope)&&!scope.includes(v);if(b.classList.contains('brand'))continue;b.toggleAttribute('data-workspace-hidden',hide)}
 for(const g of app.querySelectorAll('.sidebar .p-nav-group,.sidebar .p-nav-quick,.sidebar .p-nav-standalone')){const links=[...g.querySelectorAll('[data-view]')];g.toggleAttribute('data-workspace-hidden',Array.isArray(scope)&&links.length>0&&links.every(x=>x.hasAttribute('data-workspace-hidden')))}const switcher=app.querySelector('.sidebar [data-p="picker"]');if(switcher)switcher.setAttribute('data-workspace-hidden','');const ver=app.querySelector('.brand-version');if(ver&&versionName&&ver.textContent!==versionName)ver.textContent=versionName;
 for(const p of patches){if(p.actor!==actor||p.view!==view||!p.locator?.startsWith('#main > '))continue;let e;try{e=document.querySelector(p.locator)}catch{}if(!e)continue;if(typeof p.text==='string'&&p.text!==e.textContent&&['BUTTON','A','TH','H1','H2','LABEL'].includes(e.tagName))e.textContent=p.text;e.toggleAttribute('data-workspace-hidden',!!p.hidden);if('disabled'in e&&e.disabled!==!!p.disabled)e.disabled=!!p.disabled;}
 };
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(apply)}};
 window.addEventListener('message',e=>{if(e.origin!==origin||e.source!==parent||!e.data?.ailam)return;const d=e.data;if(d.kind==='presentation'){scope=Array.isArray(d.scope)?d.scope:null;patches=Array.isArray(d.patches)?d.patches:[];versionName=String(d.versionName||'');schedule();} });
 const style=document.createElement('style');style.textContent='[data-workspace-hidden]{display:none!important}';document.head.append(style);
 new MutationObserver(schedule).observe(document.getElementById('app'),{childList:true,subtree:true});schedule();send('presentation-ready');
})();
