(function studentLoginPage(){
'use strict';
const $=id=>document.getElementById(id);
const svg=(body,extra='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
const eye=shown=>svg(shown?'<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.2A10.7 10.7 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.1 3.9M6.5 6.5C3.7 8.5 2 12 2 12s4 7 10 7a10.5 10.5 0 0 0 3.7-.7"/>':'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>','stroke-width="1.7"');
const markup=()=>`<section id="studentLogin" aria-label="Вход в личный кабинет ученика" hidden><div class="sl-art" role="img" aria-label="Учебный остров с дорогой к кубку"></div><div class="sl-panel"><div class="sl-inner"><div class="sl-brand"><svg class="sl-mark" viewBox="0 0 64 64" aria-hidden="true"><path fill="#f3a70c" d="M32 6 55 54H44l-5-12H22l-5 12H7L32 6Zm0 17-6 13h12L32 23Z"/><ellipse cx="32" cy="35" rx="29" ry="11" transform="rotate(-17 32 35)" fill="none" stroke="#f3a70c" stroke-width="4"/><path fill="#f3a70c" d="M12 5l1.5 4.5L18 11l-4.5 1.5L12 17l-1.5-4.5L6 11l4.5-1.5Z"/></svg><span class="sl-brand-name">Ailam</span><span class="sl-brand-caption">Образовательная<br>платформа</span></div><h1>Войти в свой аккаунт</h1><form id="studentLoginForm" class="sl-form" novalidate autocomplete="off"><label class="sl-field">${svg('<circle cx="12" cy="12" r="9"/><path d="M16 12a4 4 0 1 0-4 4c1.7 0 3-1.2 3-3v-4m0 4c0 2.2 3 2.2 4 .3"/>')}<input id="studentLoginName" type="text" placeholder="Логин или электронный адрес" aria-label="Логин или электронный адрес" autocomplete="off" autocapitalize="none" spellcheck="false"></label><label class="sl-field">${svg('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>')}<input id="studentLoginPassword" type="password" placeholder="Пароль" aria-label="Пароль" autocomplete="off"><button type="button" class="sl-eye" id="studentLoginEye" aria-label="Показать пароль" aria-pressed="false">${eye(false)}</button></label><button type="submit" class="sl-submit">Войти</button></form><p class="sl-demo">Демонстрационный вход — логин и пароль не обязательны.</p></div><div class="sl-footer">Айлам · Личный кабинет ученика</div></div></section>`;
function reset(){
 const form=$('studentLoginForm'),p=$('studentLoginPassword'),b=$('studentLoginEye');
 if(form)form.reset();
 if(p)p.type='password';
 if(b){b.innerHTML=eye(false);b.setAttribute('aria-label','Показать пароль');b.setAttribute('aria-pressed','false')}
}
function bind(onEnter){
 const form=$('studentLoginForm'),b=$('studentLoginEye'),p=$('studentLoginPassword');
 if(!form||!b||!p)throw Error('Форма входа не найдена.');
 form.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();if($('studentLogin').hidden)return;reset();onEnter()});
 b.addEventListener('click',()=>{const show=p.type==='password';p.type=show?'text':'password';b.innerHTML=eye(show);b.setAttribute('aria-label',show?'Скрыть пароль':'Показать пароль');b.setAttribute('aria-pressed',String(show))});
}
function setVisible(show){
 const page=$('studentLogin'),frame=$('rev26Frame');if(!page)return false;
 const changed=page.hidden===!!show;
 if(changed)reset();
 page.hidden=!show;page.parentElement.classList.toggle('sl-active',!!show);
 if(frame){frame.inert=!!show;if(show)frame.setAttribute('aria-hidden','true');else frame.removeAttribute('aria-hidden')}
 return !!show
}
window.AilamStudentLogin={markup,bind,setVisible,reset};
})();
