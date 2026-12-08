(function studentLoginPage(){
'use strict';
const $=id=>document.getElementById(id);
const svg=(body,extra='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
const eye=shown=>svg(shown?'<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.2A10.7 10.7 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.1 3.9M6.5 6.5C3.7 8.5 2 12 2 12s4 7 10 7a10.5 10.5 0 0 0 3.7-.7"/>':'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>','stroke-width="1.7"');
const markup=()=>`<section id="studentLogin" aria-label="Вход в личный кабинет ученика" hidden><div class="sl-art" role="img" aria-label="Учебный остров с дорогой к кубку"></div><div class="sl-panel"><div class="sl-inner"><div class="sl-brand"><svg class="sl-mark" viewBox="0 0 64 64" aria-hidden="true"><path fill="#f3a70c" d="M32 6 55 54H44l-5-12H22l-5 12H7L32 6Zm0 17-6 13h12L32 23Z"/><ellipse cx="32" cy="35" rx="29" ry="11" transform="rotate(-17 32 35)" fill="none" stroke="#f3a70c" stroke-width="4"/><path fill="#f3a70c" d="M12 5l1.5 4.5L18 11l-4.5 1.5L12 17l-1.5-4.5L6 11l4.5-1.5Z"/></svg><span class="sl-brand-name">Ailam</span><span class="sl-brand-caption">Образовательная<br>платформа</span></div><h1>Войти в свой аккаунт</h1><form id="studentLoginForm" class="sl-form" novalidate autocomplete="off"><label class="sl-field">${svg('<circle cx="12" cy="12" r="9"/><path d="M16 12a4 4 0 1 0-4 4c1.7 0 3-1.2 3-3v-4m0 4c0 2.2 3 2.2 4 .3"/>')}<input id="studentLoginName" type="text" placeholder="Логин" aria-label="Логин" autocomplete="off" autocapitalize="none" spellcheck="false"></label><label class="sl-field">${svg('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>')}<input id="studentLoginPassword" type="password" placeholder="Пароль" aria-label="Пароль" autocomplete="off"><button type="button" class="sl-eye" id="studentLoginEye" aria-label="Показать пароль" aria-pressed="false">${eye(false)}</button></label><button type="submit" class="sl-submit">Войти</button></form><p class="sl-demo">Демонстрационный вход — логин и пароль не обязательны.</p></div><div class="sl-footer">Айлам · Личный кабинет ученика</div></div></section>`;
const aliAssets = 'prototype/ali-assets/login/';
function aliContent(){
 return `
  <div class="ali-login-art">
   <div class="ali-login-intro">
    <img src="${aliAssets}mark.svg" width="32" height="32" alt="">
    <h2>Цифровая образовательная вселенная</h2>
    <p>Единое пространство управления, развития и качества образования</p>
   </div>
   <small>2026 Ailam.ru. Все права защищены</small>
  </div>
  <div class="ali-login-panel">
   <img class="ali-login-wordmark" src="${aliAssets}wordmark.svg" alt="Ailam">
   <div class="ali-login-main">
    <h1>Войти в аккаунт</h1>
    <p id="aliLoginHint">Для демонстрационного входа оставьте поля пустыми и нажмите «Продолжить».</p>
    <form id="studentLoginForm" aria-describedby="aliLoginHint" autocomplete="off" novalidate>
     <label for="studentLoginName">Логин ученика</label>
     <div class="ali-login-input">
      <img src="${aliAssets}mail.svg" width="22" height="22" alt="">
      <input id="studentLoginName" type="text" placeholder="Логин" autocomplete="off" autocapitalize="none" spellcheck="false">
     </div>
     <label for="studentLoginPassword">Пароль</label>
     <div class="ali-login-input">
      <img src="${aliAssets}lock.svg" width="22" height="22" alt="">
      <input id="studentLoginPassword" type="password" placeholder="Пароль" autocomplete="off">
      <button type="button" class="ali-login-eye" id="studentLoginEye" aria-label="Показать пароль" aria-pressed="false">${aliEye(false)}</button>
     </div>
     <button class="ali-login-submit" type="submit">Продолжить</button>
    </form>
   </div>
   <div class="ali-login-footer">Айлам · Личный кабинет ученика</div>
  </div>`;
}
function aliEye(shown){
 return shown ? eye(false) : `<img src="${aliAssets}visibilityOff.svg" width="22" height="22" alt="">`;
}
function updateEye(shown){
 const page = $('studentLogin'), toggle = $('studentLoginEye');
 if (!toggle || !page) return;
 toggle.innerHTML = page.classList.contains('ali-login') ? aliEye(shown) : eye(shown);
 toggle.setAttribute('aria-label', shown ? 'Скрыть пароль' : 'Показать пароль');
 toggle.setAttribute('aria-pressed', String(shown));
}
function reset(){
 const form = $('studentLoginForm'), password = $('studentLoginPassword');
 if (form) form.reset();
 if (password) password.type = 'password';
 updateEye(false);
}
function bind(onEnter){
 const page = $('studentLogin');
 if (!page) throw Error('Форма входа не найдена.');
 page.addEventListener('submit', event => {
  if (event.target.id !== 'studentLoginForm') return;
  event.preventDefault();
  event.stopPropagation();
  if (page.hidden) return;
  reset();
  onEnter();
 });
 page.addEventListener('click', event => {
  if (!event.target.closest('#studentLoginEye')) return;
  const password = $('studentLoginPassword');
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  updateEye(show);
 });
}
function setVisible(show, ali = false){
 const page = $('studentLogin'), frame = $('rev26Frame');
 if (!page) return false;
 if (show && page.classList.contains('ali-login') !== ali) {
  const template = document.createElement('template');
  template.innerHTML = ali ? aliContent() : markup();
  const content = ali ? template.content : template.content.firstElementChild;
  page.replaceChildren(...content.childNodes);
  page.classList.toggle('ali-login', ali);
 }
 const changed=page.hidden===!!show;
 if(changed)reset();
 page.hidden=!show;page.parentElement.classList.toggle('sl-active',!!show);
 if(frame){frame.inert=!!show;if(show)frame.setAttribute('aria-hidden','true');else frame.removeAttribute('aria-hidden')}
 return !!show
}
window.AilamStudentLogin={markup,bind,setVisible,reset};
})();
