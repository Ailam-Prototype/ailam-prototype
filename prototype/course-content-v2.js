(function courseContent(){
'use strict';
const P=window.AilamPortal;
const historyPractice=window.AilamHistoryPractice;
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const TYPES={theory:'Теория',material:'Дополнительные материалы',photo:'Фото',video:'Видео',task:'Задание'};
const GRADES={points:'Балльная',five:'Пятибалльная',pass:'Зачёт / незачёт',none:'Без оценивания'};
const MAX_FILE=50*1024*1024;
let context=null,active=null,session=null,assetsPromise=null,hydration=0,objectUrls=new Map(),busy=false;
const ui=()=>window.AilamPortalUI;
const getView=()=>typeof state==='object'?state.view:'';
const actor=()=>P.actor();
function activeMode(){
 return !!actor()&&!P.student()&&P.D.orgs[actor().org]?.type==='ОО'&&P.allowed('course-builder')&&(!context||context.mode==='school'&&context.releaseViews?.includes('course-builder'))
}
function studentContentMode(){return !!actor()&&P.student()&&P.D.orgs[actor().org]?.type==='ОО'&&P.allowed('courses')&&(!context||context.mode==='student'&&context.releaseViews?.includes('courses'))}
function allowed(view,action='view'){return !!actor()&&P.allowed(view)&&window.AilamPreviewPermissions?.allowed(view,action)!==false}
function can(c,action='edit'){return activeMode()&&allowed('course-builder',action)&&!!c&&c.org===actor().org&&P.canEdit(c.org)}
function readCourse(id){const c=P.scopedCourse(id);if(!P.visibleOrg(c.org)||P.student()&&!P.myCourses().some(x=>x.id===id))throw Error('Курс недоступен.');return c}
function library(){return ui()?.courseMaterials||[]}

const QUESTION_TYPES={test:'Тест',open:'Открытый ответ',match:'Сопоставление'};
const CHECKS={exact:'По эталонным ответам',ai:'ИИ — по смыслу',teacher:'Преподавателем'};
const defaultGrading=()=>({type:'five',description:'',thresholds:{5:85,4:60,3:40},pass:60,attempts:1,result:'best'});
const totalPoints=blocks=>blocks.filter(b=>b.type==='task').reduce((n,b)=>n+Number(b.maxScore||0),0);
const pointsText=n=>Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:2})+' балл.';
const topicList=m=>m.modules.flatMap(x=>x.topics.map(t=>({...t,moduleId:x.id})));
const findTopic=(m,id)=>topicList(m).find(t=>t.id===id);
const topicsBlocks=(m,id)=>m.blocks.filter(b=>b.topicId===id);
const blockRefs=b=>[b.file,...(b.pairs||[]).flatMap(p=>[p.left?.file,p.right?.file])].filter(Boolean);
const formatScore=n=>Number(n.toFixed(2));
function normalizedGrading(g={}){
 return {...defaultGrading(),...g,thresholds:{...defaultGrading().thresholds,...g.thresholds},attempts:g.attempts===null?null:Number.isInteger(g.attempts)&&g.attempts>0?g.attempts:1,result:g.result==='last'?'last':'best'}
}
function validateGrading(g){
 if(!Object.hasOwn(GRADES,g.type)||typeof g.description!=='string'||g.description.length>40000)throw Error('Проверьте настройки оценивания.');
 if(g.attempts!==null&&(!Number.isInteger(g.attempts)||g.attempts<1||g.attempts>1000))throw Error('Укажите от 1 до 1000 попыток или без ограничений.');
 if(!['best','last'].includes(g.result))throw Error('Выберите правило учёта попыток.');
 if(g.type==='five'){
  const t=[g.thresholds[3],g.thresholds[4],g.thresholds[5]];
  if(t.some(x=>!Number.isFinite(x)||x<=0||x>100)||!(t[0]<t[1]&&t[1]<t[2]))throw Error('Пороги оценок 3, 4 и 5 должны возрастать и находиться в пределах 1–100%.')
 }
 if(g.type==='pass'&&(!Number.isFinite(g.pass)||g.pass<=0||g.pass>100))throw Error('Порог зачёта должен быть от 1 до 100%.');
 return g
}
function finalGrade(g,earned,total){
 if(!total)return {earned:0,total:0,percent:null,grade:'Не рассчитано'};
 const percent=earned/total*100;
 let grade=g.type==='five'?percent>=g.thresholds[5]?5:percent>=g.thresholds[4]?4:percent>=g.thresholds[3]?3:2:g.type==='pass'?percent>=g.pass?'Зачёт':'Незачёт':g.type==='points'?formatScore(earned)+' / '+total:'Без оценки';
 return {earned:formatScore(earned),total,percent:formatScore(percent),grade}
}
function normalizeTask(b){
 const n={...b,questionType:b.questionType||'open',maxScore:Number.isInteger(b.maxScore)&&b.maxScore>0?b.maxScore:Number.isInteger(b.cost)&&b.cost>0?b.cost:1,partial:!!b.partial,checkMode:b.checkMode||'teacher',criteria:b.criteria||''};
 delete n.cost;return n
}
function curriculum(c){
 const v=c.curriculum;
 if(v?.schema===2&&Array.isArray(v.modules)&&Array.isArray(v.blocks))return window.AilamPupilLessons.withLessons(c,{...clone(v),grading:normalizedGrading(v.grading)});
 const legacy=v?.schema===1&&Array.isArray(v.blocks)?clone(v.blocks):(c.materials||[]).filter(id=>library().some(m=>m.id===id)).map(id=>({id:'material-'+id,type:'material',title:library().find(m=>m.id===id).title,source:'library',materialId:id}));
 const m={schema:2,revision:v?.revision||0,grading:normalizedGrading(v?.grading),modules:[],blocks:[]};
 if(legacy.length){
  const module={id:'legacy-module',title:'Модуль 1',topics:[]};m.modules.push(module);let t=null;
  for(const old of legacy){
   if(!t||old.type==='theory'&&m.blocks.some(b=>b.topicId===t.id&&b.type==='theory')){t={id:'legacy-topic-'+(module.topics.length+1),title:old.type==='theory'?old.title:'Тема '+(module.topics.length+1)};module.topics.push(t)}
   const b=old.type==='task'?normalizeTask(old):{...old};b.topicId=t.id;m.blocks.push(b)
  }
 }
 return window.AilamPupilLessons.withLessons(c,m)
}
function validateStructure(m){
 validateGrading(m.grading);
 const ids=new Set(),topicIds=new Set(),blockIds=new Set(),theory=new Set();
 if(m.modules.length>100||m.blocks.length>2000)throw Error('Слишком много элементов курса.');
 for(const x of m.modules){
  if(!x.id||ids.has(x.id)||!x.title?.trim()||!Array.isArray(x.topics))throw Error('Проверьте структуру модулей.');
  ids.add(x.id);
  for(const t of x.topics){if(!t.id||topicIds.has(t.id)||!t.title?.trim())throw Error('Проверьте структуру тем.');topicIds.add(t.id)}
 }
 for(const b of m.blocks){
  if(!b.id||blockIds.has(b.id)||!topicIds.has(b.topicId)||!Object.hasOwn(TYPES,b.type))throw Error('Блок не связан с темой курса.');
  blockIds.add(b.id);
  if(b.type==='theory'){if(theory.has(b.topicId))throw Error('В теме может быть один блок теории.');theory.add(b.topicId)}
 }
 return m
}
function validatePublish(m){
 validateStructure(m);
 if(!m.modules.length||m.modules.some(x=>!x.topics.length))throw Error('Добавьте темы в каждый модуль.');
 if(!m.blocks.length||topicList(m).some(t=>!topicsBlocks(m,t.id).length))throw Error('Добавьте содержание в каждую тему.');
 for(const b of m.blocks.filter(x=>x.type==='task')){
  if(!Number.isInteger(b.maxScore)||b.maxScore<1)throw Error('Укажите максимальный балл каждого задания.');
  if(b.questionType==='test'){const correct=(b.options||[]).filter(o=>o.correct).length;if((b.options||[]).length<2||(b.multiple?correct<2:correct!==1))throw Error('Проверьте варианты ответа: '+b.title)}
  if(b.questionType==='match'&&(b.pairs||[]).length<2)throw Error('Добавьте пары: '+b.title);
  if(b.questionType==='open'&&b.checkMode==='exact'&&!b.accepted?.length)throw Error('Укажите эталонные ответы: '+b.title);
  if(b.questionType==='open'&&b.checkMode==='ai'&&(!b.reference||!b.criteria))throw Error('Укажите эталон и критерии ИИ: '+b.title)
 }
 if(m.grading.type!=='none'&&!totalPoints(m.blocks))throw Error('Для оцениваемого курса добавьте хотя бы одно задание.');
}
function gradeTask(b,answer){
 const max=Number(b.maxScore),full=n=>({status:'checked',score:formatScore(Math.max(0,Math.min(max,n)))});
 if(b.historyActivity==='blanks')return full(historyPractice.blankPoints(b,answer));
 if(b.questionType==='test'){
  const correct=new Set((b.options||[]).filter(o=>o.correct).map(o=>o.id)),chosen=new Set(answer.selected||[]),valid=new Set((b.options||[]).map(o=>o.id));
  if(!chosen.size||[...chosen].some(x=>!valid.has(x))||(!b.multiple&&chosen.size!==1))throw Error('Выберите допустимые варианты ответа.');
  const hits=[...chosen].filter(x=>correct.has(x)).length,errors=chosen.size-hits;
  if(!correct.size)throw Error('Не настроены правильные ответы.');
  if(b.partial&&b.multiple)return full(max*Math.max(0,hits-errors)/correct.size);
  return full(hits===correct.size&&errors===0?max:0)
 }
 if(b.questionType==='match'){
  const pairs=b.pairs||[],values=Object.values(answer.pairs||{});
  if(!pairs.length||values.length!==pairs.length||new Set(values).size!==values.length||values.some(v=>!pairs.some(p=>p.id===v))||pairs.some(p=>!Object.hasOwn(answer.pairs,p.id)))throw Error('Сопоставьте все элементы без повторений.');
  const hits=pairs.filter(p=>answer.pairs[p.id]===p.id).length;return full(b.partial?max*hits/pairs.length:hits===pairs.length?max:0)
 }
 if(!String(answer.text||'').trim())throw Error('Введите ответ.');
 if(b.checkMode==='exact'){
  const norm=x=>{const t=String(x).trim().replace(/\s+/g,' ');return b.ignoreCase?t.toLocaleLowerCase('ru'):t};
  return full((b.accepted||[]).some(a=>norm(a)===norm(answer.text))?max:0)
 }
 return {status:b.checkMode==='ai'?'ai':'teacher',score:null}
}

function signature(c){return JSON.stringify([c.status,c.curriculum||null,c.materials||[]])}
function commit(id,expected,mutate,action,permission='edit'){
 const c=readCourse(id);if(!can(c,permission)||!can(c,'edit'))throw Error('Редактирование курса недоступно.');
 if(signature(c)!==expected)throw Error('Курс изменился. Откройте редактор заново.');
 const data=P.read(),previous=clone(c),history=clone(data.history||[]);
 const next=curriculum(c);mutate(next);validateStructure(next);next.revision=(next.revision||0)+1;
 const ids=new Set(next.blocks.filter(b=>b.type==='material'&&b.source==='library').map(b=>b.materialId));
 // Maintain existing catalog/material references, using the same course record.
 c.curriculum=next;c.materials=[...ids];
 try{P.write(action+' · '+c.title)}catch(e){Object.assign(c,previous);if(!Object.hasOwn(previous,'curriculum'))delete c.curriculum;data.history=history;throw e}
 return c
}
function safeUrl(s){
 if(typeof s!=='string'||s.length>2048)return '';
 try{const u=new URL(s.trim());return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function urlInput(s){const result=safeUrl(s);if(!result)throw Error('Укажите корректную ссылку http:// или https://.');return result}
function openAssets(){
 if(!assetsPromise)assetsPromise=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('Хранилище файлов в браузере недоступно. Используйте ссылку.'));return}
  const r=window.indexedDB.open(document.documentElement.dataset.ailamTheme==='ali'?'ailam-course-content-v1-ali':'ailam-course-content-v1',1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('files'))r.result.createObjectStore('files',{keyPath:'id'})};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Не удалось открыть хранилище файлов.'));
 }).catch(e=>{assetsPromise=null;throw e});
 return assetsPromise
}
async function storeFile(file,org,courseId,type){
 if(!file?.size)throw Error('Выберите файл.');
 if(file.size>MAX_FILE)throw Error('Максимальный размер файла — 50 МБ. Для больших файлов используйте ссылку.');
 if(type==='photo'&&!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type))throw Error('Выберите изображение JPG, PNG, WebP, GIF или AVIF.');
 if(type==='video'&&!['video/mp4','video/webm','video/ogg','video/quicktime'].includes(file.type))throw Error('Выберите видео MP4, WebM, Ogg или MOV.');
 const id=uid(),db=await openAssets(),mime=file.type||'application/octet-stream';
 await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put({id,org,courseId,blob:file});tx.oncomplete=resolve;tx.onerror=()=>reject(Error('Не удалось сохранить файл. Проверьте свободное место.'));tx.onabort=()=>reject(Error('Сохранение файла отменено.'))});
 return {id,name:file.name.slice(0,240),mime,size:file.size}
}
async function fileFor(ref,org,courseId){
 const db=await openAssets();
 return new Promise((resolve,reject)=>{const r=db.transaction('files','readonly').objectStore('files').get(ref.id);r.onsuccess=()=>resolve(r.result?.org===org&&r.result.courseId===courseId?r.result.blob:null);r.onerror=()=>reject(Error('Файл недоступен.'))})
}
async function removeFile(ref,org,courseId){
 if(!ref?.id)return;
 try{const db=await openAssets();const blob=await fileFor(ref,org,courseId);if(!blob)return;await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(ref.id);tx.oncomplete=resolve;tx.onerror=reject})}catch{}
}
const btn=(action,label,value='',primary=false,attrs='')=>`<button type="button" class="button ${primary?'primary':'secondary'} cq-btn" data-cq="${esc(action)}" data-cq-value="${esc(value)}" ${attrs}>${esc(label)}</button>`;
const field=(name,label,value='',type='text',attrs='')=>`<label class="cq-field"><span>${esc(label)}</span><input type="${type}" name="${esc(name)}" value="${esc(value)}" ${attrs}></label>`;
const area=(name,label,value='',required=false)=>`<label class="cq-field"><span>${esc(label)}</span><textarea name="${esc(name)}" rows="5" maxlength="40000" ${required?'required':''}>${esc(value)}</textarea></label>`;
const select=(name,label,opts,value)=>`<label class="cq-field"><span>${esc(label)}</span><select name="${esc(name)}">${opts.map(([k,n])=>`<option value="${esc(k)}" ${String(k)===String(value)?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
const note=x=>`<div class="cq-empty">${esc(x)}</div>`;
const gradeText=(g,b)=>g.type==='points'?(b.maxScore==null?'Баллы не заданы':b.maxScore+' баллов'):g.type==='five'?'Оценка 1–5':g.type==='pass'?'Зачёт / незачёт':'Без оценки';
const valueText=b=>b.cost==null?'Не указано':Number(b.cost).toLocaleString('ru-RU',{maximumFractionDigits:2});
function fileSize(n){return n>=1024*1024?(n/1024/1024).toFixed(1)+' МБ':Math.ceil(n/1024)+' КБ'}
function mediaBlock(b,c){
 if(b.type==='photo' && b.source==='lesson'){
  const figure=window.AilamPupilLessons.figure(b.figureKey);
  if(!figure)return note('Иллюстрация недоступна.');
  const url=`lesson-art/${b.figureKey}.webp`;
  return `<figure class="cq-lesson-figure"><a class="cq-image-link" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc('Открыть в полном размере: '+b.title)}"><img src="${esc(url)}" alt="${esc(figure.alt)}" decoding="async"><span>Открыть в полном размере</span></a><figcaption>${b.text?`<p>${esc(b.text)}</p>`:''}${figure.source?`<a href="${esc(figure.source)}" target="_blank" rel="noopener noreferrer">${esc(figure.credit)}</a>`:''}</figcaption></figure>`;
 }
 if(b.source==='library'){
  const m=library().find(m=>m.id===b.materialId);
  return m&&allowed('materials')?`<button type="button" class="button secondary cq-btn" data-p="material" data-id="${esc(m.id)}">Читать материал</button>`:m?`<div class="cq-prose">${esc(m.content||'')}</div>`:note('Материал отсутствует в базе.')
 }
 if(b.source==='file'&&b.file){
  return `<div class="cq-file" data-cq-file="${esc(b.file.id)}" data-cq-course="${esc(c.id)}" data-cq-block="${esc(b.id)}"><span>${esc(b.file.name)} · ${fileSize(b.file.size)}</span><div class="cq-file-target">Загрузка файла…</div></div>`
 }
 const url=safeUrl(b.url);if(!url)return '';
 if(b.type==='photo'&&url.startsWith('https:'))return `<figure class="cq-media"><img loading="lazy" src="${esc(url)}" alt="${esc(b.title)}" referrerpolicy="no-referrer"><figcaption><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Открыть изображение ↗</a></figcaption></figure>`;
 if(b.type==='video'&&url.startsWith('https:')&&/\.(mp4|webm|ogv|ogg)(?:$|[?#])/i.test(url))return `<figure class="cq-media"><video controls preload="metadata" src="${esc(url)}"></video><figcaption><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Открыть видео ↗</a></figcaption></figure>`;
 return `<a class="cq-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${b.type==='video'?'Смотреть видео':'Открыть материал'} ↗</a>`
}
function revokeUrls(all=false){for(const [node,url] of objectUrls)if(all||!node.isConnected){URL.revokeObjectURL(url);objectUrls.delete(node)}}
function hydrate(root=document){
 revokeUrls();
 for(const node of root.querySelectorAll('[data-cq-file]')){
  if(node.dataset.cqLoading==='1'||objectUrls.has(node))continue;node.dataset.cqLoading='1';const target=node.querySelector('.cq-file-target');let c,b;
  try{c=readCourse(node.dataset.cqCourse);const source=curriculum(c).blocks.find(x=>x.id===node.dataset.cqBlock);const ref=source&&blockRefs(source).find(x=>x.id===node.dataset.cqFile);if(!ref)throw Error();b=source.file?.id===ref.id?source:{...source,type:'photo',file:ref}}catch{target.textContent='Файл недоступен.';continue}
  fileFor(b.file,c.org,c.id).then(blob=>{
   if(!node.isConnected)return;
   if(!blob){target.textContent='Файл не найден в этом браузере.';return}
   const url=URL.createObjectURL(blob);objectUrls.set(node,url);
   if(b.type==='photo'){const img=document.createElement('img');img.src=url;img.alt=b.title;img.loading='lazy';target.replaceChildren(img)}
   else if(b.type==='video'){const v=document.createElement('video');v.src=url;v.controls=true;v.preload='metadata';target.replaceChildren(v)}
   else{const a=document.createElement('a');a.href=url;a.download=b.file.name;a.textContent='Скачать файл';a.className='cq-link';target.replaceChildren(a)}
  }).catch(()=>{if(node.isConnected)target.textContent='Файл недоступен.'})
 }
}

const selected=new Map(),attempts=new Map();
const keyFor=c=>(context?.key||'standalone')+'|'+actor()?.id+'|'+c.id;
function selection(c,m){
 const old=selected.get(keyFor(c))||{};
 const t=findTopic(m,old.topicId),module=m.modules.find(x=>x.id===(t?.moduleId||old.moduleId))||m.modules[0];
 if(!module)return {moduleId:'',topicId:''};
 return {moduleId:module.id,topicId:t?.id||(!old.moduleId?module.topics[0]?.id:'')||''}
}
function setChoice(c,moduleId,topicId=''){selected.set(keyFor(c),{moduleId,topicId})}
function choose(c,moduleId,topicId=''){setChoice(c,moduleId,topicId);ui().main()}
const createAllowed=c=>can(c,'create')&&can(c);
const deleteAllowed=c=>can(c,'delete')&&can(c);
function matchElementMarkup(side,b,c){
 return `${side.text?`<span>${esc(side.text)}</span>`:''}${side.file?mediaBlock({id:b.id,title:side.text||'Изображение',type:'photo',source:'file',file:side.file},c):side.url?mediaBlock({id:b.id,title:side.text||'Изображение',type:'photo',source:'url',url:side.url},c):''}`
}
function taskInfo(b,c,reveal=false){
 const extra=b.historyActivity?'Автоматическая проверка':b.questionType==='test'?`${b.multiple?'Несколько ответов':'Один ответ'} · Автоматическая проверка`:b.questionType==='match'?'Автоматическая проверка':CHECKS[b.checkMode]||'Проверка преподавателем';
 let body='';
 if(reveal&&b.questionType==='test')body=`<div class="cq-answer-list">${(b.options||[]).map(o=>`<div>${o.correct?'✓':'○'} ${esc(o.text)}</div>`).join('')}</div>`;
 if(reveal&&b.questionType==='open'&&b.checkMode==='exact')body=`<div class="cq-criteria"><strong>Допустимые ответы</strong><div class="cq-prose">${esc((b.accepted||[]).join('\n'))}</div></div>`;
 if(reveal&&b.questionType==='open'&&b.checkMode==='ai')body=`<div class="cq-criteria"><strong>Эталон ответа</strong><div class="cq-prose">${esc(b.reference||'')}</div></div>`;
 if(reveal&&b.questionType==='match')body=`<div class="cq-pair-preview">${(b.pairs||[]).map(p=>`<div>${matchElementMarkup(p.left,b,c)}</div><span>↔</span><div>${matchElementMarkup(p.right,b,c)}</div>`).join('')}</div>`;
 if(reveal&&b.historyActivity==='blanks')body=`<div class="cq-prose">${b.blanks.map(x=>esc(x.key+' — '+x.accepted.join(' / '))).join('<br>')}</div>`;
 return `<div class="cq-task-meta"><span>${esc(historyPractice.types[b.historyActivity]||QUESTION_TYPES[b.questionType]||'Открытый ответ')}</span><span>${esc(extra)}</span><strong>${esc(pointsText(b.maxScore))}</strong>${b.partial?'<span>Частичные баллы</span>':''}</div>${body}${reveal&&b.criteria?`<div class="cq-criteria"><strong>Критерии оценивания</strong><div class="cq-prose">${esc(b.criteria)}</div></div>`:''}`
}
function contentMarkup(b,c,g,reveal=false){
 if(b.type==='theory')return `<div class="cq-prose">${esc(b.text)}</div>${historyPractice.supplement(b)}`;
 if(b.type==='photo'&&b.source==='lesson')return mediaBlock(b,c);
 return `${b.text?`<div class="cq-prose">${esc(b.text)}</div>`:''}${['material','photo','video'].includes(b.type)?mediaBlock(b,c):''}${b.type==='task'?taskInfo(b,c,reveal):''}`
}
function treeMarkup(c,m,sel){
 const add=createAllowed(c);
 return `<aside class="cq-tree"><div class="cq-pane-title"><strong>Структура курса</strong></div><div class="cq-tree-scroll"><div class="cq-tree-course">${esc(c.title)}</div>${m.modules.map((mod,mi)=>`<details class="cq-module" ${mod.id===sel.moduleId?'open':''}><summary><span class="cq-tree-label">Модуль ${mi+1}. ${esc(mod.title)}</span></summary>${btn('select-module','Настройки модуля',mod.id,false,`aria-pressed="${sel.moduleId===mod.id&&!sel.topicId}"`)}${mod.topics.map((t,ti)=>`<button type="button" class="cq-tree-topic" data-cq="select-topic" data-cq-value="${esc(t.id)}" aria-pressed="${sel.topicId===t.id}"><span>${mi+1}.${ti+1}</span><span>${esc(t.title)}</span><small>${topicsBlocks(m,t.id).filter(b=>b.type==='task').length}</small></button>`).join('')}${add?btn('topic-new','＋ Добавить тему',mod.id):''}</details>`).join('')||note('Модулей пока нет')}</div>${add?`<div class="cq-tree-footer">${btn('module-new','＋ Добавить модуль','',true)}</div>`:''}</aside>`
}
function blockCard(b,c,m,i,list){
 return `<article class="cq-block"><header><div class="cq-block-heading"><div><small>${esc(b.type==='task'?historyPractice.types[b.historyActivity]||QUESTION_TYPES[b.questionType]||'Открытый ответ':TYPES[b.type])}</small><h3>${esc(b.title)}</h3></div></div><div class="cq-actions">${list.length>1?btn('move-up','↑',b.id,false,`aria-label="Выше" ${i===0?'disabled':''}`)+btn('move-down','↓',b.id,false,`aria-label="Ниже" ${i===list.length-1?'disabled':''}`):''}${b.type==='task'?btn('try-task','Проверить',b.id):''}${btn('edit','Изменить',b.id)}${deleteAllowed(c)?btn('remove','Удалить',b.id):''}</div></header><div class="cq-block-body">${contentMarkup(b,c,m.grading,true)}</div></article>`
}
function topicBody(c,m,t,mod){
 if(!mod)return `<section class="cq-topic-work"><div class="cq-pane-title"><strong>Содержание курса</strong></div>${note('Создайте первый модуль.')}${createAllowed(c)?btn('module-new','＋ Добавить модуль','',true):''}</section>`;
 if(!t)return `<section class="cq-topic-work"><div class="cq-pane-title"><h2>${esc(mod.title)}</h2></div>${mod.topics.length?`<div class="cq-topic-list">${mod.topics.map(x=>btn('select-topic',x.title,x.id)).join('')}</div>`:note('Добавьте первую тему модуля.')}${createAllowed(c)?btn('topic-new','＋ Добавить тему',mod.id,true):''}</section>`;
 const all=topicsBlocks(m,t.id),theory=all.filter(b=>b.type==='theory'),materials=all.filter(b=>['material','photo','video'].includes(b.type)),tasks=all.filter(b=>b.type==='task');
 const sec=(title,rows,actions='')=>`<section class="cq-topic-section"><div class="cq-section-title"><h3>${esc(title)}</h3><div class="cq-actions">${actions}</div></div><div class="cq-blocks">${rows.map((b,i)=>blockCard(b,c,m,i,rows)).join('')||note('Пока нет записей')}</div></section>`;
 return `<section class="cq-topic-work"><div class="cq-pane-title"><h2>${esc(t.title)}</h2><span>${pointsText(totalPoints(all))}</span></div>${sec('Теория',theory,!theory.length&&createAllowed(c)?btn('add','＋ Добавить теорию','theory'):'')}${sec('Дополнительные материалы',materials,createAllowed(c)?btn('add','＋ Материал','material')+btn('add','＋ Фото','photo')+btn('add','＋ Видео','video'):'')}${sec('Задания',tasks,createAllowed(c)?btn('add','＋ Добавить задание','task',true):'')}</section>`
}
function properties(c,m,sel,t,mod){
 const g=m.grading,modIndex=m.modules.findIndex(x=>x.id===mod?.id),topicIndex=mod?.topics.findIndex(x=>x.id===t?.id)??-1;
 const scores=previewScores(c,m);
 return `<aside class="cq-properties"><div class="cq-pane-title"><strong>Свойства</strong></div>${t||mod?`<section class="cq-prop-section"><h3>${t?'Тема':'Модуль'}</h3><strong>${esc((t||mod).title)}</strong><small>${t?pointsText(totalPoints(topicsBlocks(m,t.id))):mod.topics.length+' тем · '+pointsText(totalPoints(m.blocks.filter(b=>mod.topics.some(x=>x.id===b.topicId))))}</small><div class="cq-prop-actions">${btn(t?'topic-edit':'module-edit','Переименовать',(t||mod).id)}${btn(t?'topic-up':'module-up','↑ Выше',(t||mod).id,false,(t?topicIndex:modIndex)<=0?'disabled':'')}${btn(t?'topic-down':'module-down','↓ Ниже',(t||mod).id,false,(t?topicIndex>=mod.topics.length-1:modIndex>=m.modules.length-1)?'disabled':'')}${t&&m.modules.length>1?btn('topic-transfer','Переместить в модуль',t.id):''}${deleteAllowed(c)?btn(t?'topic-delete':'module-delete','Удалить',(t||mod).id):''}</div></section>`:''}<section class="cq-prop-section"><h3>Оценивание курса</h3><strong>${esc(GRADES[g.type])}</strong><small>Максимум: ${pointsText(totalPoints(m.blocks))}</small>${g.type==='five'?`<small>5 от ${g.thresholds[5]}%<br>4 от ${g.thresholds[4]}%<br>3 от ${g.thresholds[3]}%</small>`:g.type==='pass'?`<small>Зачёт от ${g.pass}%</small>`:''}<small>Попыток: ${g.attempts===null?'Без ограничений':g.attempts}${g.attempts!==1?' · '+(g.result==='best'?'лучшая':'последняя'):''}</small>${btn('grading','Настроить',c.id)}</section>${scores.attempted?`<section class="cq-prop-section"><h3>Пробное прохождение</h3><strong>${scores.earned} / ${scores.total} баллов</strong><small>${scores.pending?'Есть ответы на проверке':scores.completed?'Итог: '+esc(scores.grade)+' · '+scores.percent+'%':'Выполнено '+scores.completedCount+' из '+scores.taskCount}</small>${btn('reset-attempts','Сбросить результаты')}</section>`:''}</aside>`
}
function editorMarkup(c){
 const m=curriculum(c),sel=selection(c,m),mod=m.modules.find(x=>x.id===sel.moduleId),t=findTopic(m,sel.topicId);
 return `<section class="cq-root cq-hierarchy"><div class="cq-heading"><div>${btn('back','‹ К списку курсов')}<h1>${esc(c.title)}</h1><span class="cq-status">${esc(c.status)}</span></div><div class="cq-actions">${btn('preview','Предпросмотр',c.id)}${btn('card','Параметры курса',c.id)}${c.status!=='Опубликован'&&allowed('course-builder','approve')?btn('publish','Опубликовать',c.id,true):''}</div></div><div class="cq-workspace">${treeMarkup(c,m,sel)}${topicBody(c,m,t,mod)}${properties(c,m,sel,t,mod)}</div></section>`
}
function showContent(c,editable=false,tryable=false){
 const m=curriculum(c);
 return `<section class="cq-detail"><header><h2>Содержание курса</h2>${editable?btn('open-editor','Редактировать содержание',c.id):''}</header><div class="cq-detail-grade">${esc(GRADES[m.grading.type])} · ${pointsText(totalPoints(m.blocks))}${m.grading.description?`<div class="cq-prose">${esc(m.grading.description)}</div>`:''}</div>${m.modules.map((mod,i)=>`<details class="cq-preview-module" open><summary>Модуль ${i+1}. ${esc(mod.title)}</summary>${mod.topics.map((t,j)=>{const blocks=topicsBlocks(m,t.id);return `<details class="cq-preview-topic" open><summary>Тема ${i+1}.${j+1}. ${esc(t.title)} · ${pointsText(totalPoints(blocks))}</summary>${['theory','materials','tasks'].map((section,k)=>{const rows=blocks.filter(b=>k===0?b.type==='theory':k===1?['material','photo','video'].includes(b.type):b.type==='task');return rows.length?`<h3>${['Теория','Дополнительные материалы','Задания'][k]}</h3>${rows.map(b=>`<article class="cq-block cq-read-block"><header><h3>${esc(b.title)}</h3></header><div class="cq-block-body">${contentMarkup(b,c,m.grading,false)}${b.type==='task'&&tryable?btn('try-task','Проверить задание',b.id):''}</div></article>`).join('')}`:''}).join('')}</details>`}).join('')}</details>`).join('')||note('Содержание пока не добавлено.')}</section>`
}

let reader = null;
function signalReader(open) {
 if(parent !== window) parent.postMessage({ailam:true, kind:'pupil-course', open, actor:actor()?.id},location.origin);
}
function closeReader() {
 if(!reader) return;
 const dialog = reader.dialog;
 reader = null;
 close();
 dialog.close(); dialog.remove();
 revokeUrls(); signalReader(false);
}
function readerCourse() {
 if(!reader || reader.actor !== actor()?.id || getView() !== 'courses' || !P.student() || !allowed('courses')) throw Error('Курс недоступен.');
 return readCourse(reader.id);
}
function openReader(id) {
 const c = readCourse(id);
 closeReader();
 const dialog = document.createElement('dialog');
 dialog.className = 'pupil-reader'; dialog.setAttribute('aria-labelledby','reader-title');
 document.body.append(dialog);
 reader = {id:c.id, actor:actor().id, topic:'', dialog};
 dialog.addEventListener('cancel',e => {e.preventDefault(); closeReader()});
 dialog.addEventListener('close',() => {if(reader?.dialog === dialog && !dialog.open) closeReader()});
 try {renderReader(); dialog.showModal(); signalReader(true)} catch(err) {closeReader(); throw err}
 return true;
}
function renderReader() {
 const c = readerCourse(), m = curriculum(c), topics = topicList(m);
 const t = findTopic(m,reader.topic) || topics[0]; reader.topic = t?.id || '';
 const index = topics.findIndex(x => x.id === reader.topic);
 const work = t ? topicsBlocks(m,t.id) : [];
 const scores = previewScores(c,m), attemptsByTask = attemptMap(c,m);
 const outline = m.modules.map(mod => `<section><h3>${esc(mod.title)}</h3>${mod.topics.map(topic => `<button type="button" data-cq="read-topic" data-cq-value="${esc(topic.id)}" aria-current="${topic.id===reader.topic?'step':'false'}">${esc(topic.title)}</button>`).join('')}</section>`).join('');
 const blocks = work.map(b => {
  if(b.type === 'theory') return `<article class="reader-theory">${b.title !== t.title ? `<h3>${esc(b.title)}</h3>` : ''}${contentMarkup(b,c,m.grading)}</article>`;
  if(b.type !== 'task') return `<section class="reader-material"><h3>${esc(b.title)}</h3>${contentMarkup(b,c,m.grading)}</section>`;
  const list = attemptsByTask.get(b.id)||[], last = list.at(-1);
  const result = last ? (last.status==='checked' ? `Последний результат: ${last.score} из ${b.maxScore}` : 'Ответ ожидает проверки') : '';
  const canTry = m.grading.attempts===null || list.length < m.grading.attempts;
  const hint = historyPractice.feedback(b,last);
  const explanation = last?.status==='checked' && (last.score===b.maxScore || !canTry) ? b.explanation : hint;
  const feedback = explanation ? `<p class="cq-lesson-feedback">${esc(explanation)}</p>` : '';
  let exercise=btn('read-task',last ? (canTry?'Попробовать ещё раз':'Посмотреть результат') : 'Выполнить задание',b.id,true);
  if(historyPractice.types[b.historyActivity]&&canTry){
    exercise=`<form class="ha-inline" data-history-task="${esc(b.id)}" aria-label="${esc(b.title)}">${historyPractice.controls(b)}<p class="ha-error" role="alert"></p><button class="button primary cq-btn" type="submit">${last?'Проверить ещё раз':'Проверить ответ'}</button></form>`;
  }
  return `<section class="reader-task" tabindex="-1"><small>${esc(historyPractice.types[b.historyActivity]||'Задание')}</small><h3>${esc(b.title)}</h3><div class="cq-prose">${esc(b.text)}</div>${result?`<strong role="status">${esc(result)}</strong>`:''}${feedback}${exercise}</section>`;
 }).join('');
 const practiceLinks = Object.entries({gallery:'Правители и картины',route:'Город на старой карте',stalingrad:'Найди Сталинград'}).map(([key,title])=>{
   const topic=topics.find(x=>x.id==='history-atlas-'+key);
   return topic?btn('read-topic',title,topic.id):'';
 }).join('');
 const shortcuts=index===0&&practiceLinks?`<nav class="ha-shortcuts" aria-label="Практические задания"><b>Практические задания</b>${practiceLinks}</nav>`:'';
 const dates = P.dates(c);
 reader.dialog.innerHTML = `<header class="reader-bar">${btn('read-back','К моим курсам')}<span>${scores.taskCount?'Выполнено заданий: '+scores.completedCount+' из '+scores.taskCount:''}</span></header>
 <div class="reader-layout"><aside class="reader-outline"><h2>Содержание курса</h2><nav aria-label="Темы курса">${outline}</nav></aside><div class="reader-paper"><header><h1 id="reader-title">${esc(c.title)}</h1><p>${esc(c.description)}</p><details class="reader-info"><summary>О курсе и занятиях</summary><p>${esc([c.teacher,P.D.orgs[c.org]?.short].filter(Boolean).join(' · '))}</p><p>${c.format==='online'?'Онлайн':esc('Очно · кабинет '+(c.room||'не назначен'))}</p>${dates.length?`<ul>${dates.map(d=>`<li>${esc(d.split('-').reverse().join('.'))} · ${esc(c.start)}–${esc(c.end)}</li>`).join('')}</ul>`:'<p>В своём темпе, без фиксированного расписания.</p>'}</details></header>
 ${shortcuts}${t?`<section class="reader-topic"><small>Тема ${index+1} из ${topics.length}</small><h2 tabindex="-1">${esc(t.title)}</h2>${blocks||note('В этой теме пока нет материалов.')}</section>`:note('Содержание курса пока не добавлено.')}
 <footer>${index>0?btn('read-topic','Предыдущая тема',topics[index-1].id):''}${index+1<topics.length?btn('read-topic','Следующая тема',topics[index+1].id,true):btn('read-back','К моим курсам')}</footer></div></div>`;
 for(const form of reader.dialog.querySelectorAll('form[data-history-task]')){
  const task=work.find(b=>b.id===form.dataset.historyTask),previous=attemptsByTask.get(task.id)?.at(-1)?.answer;
  if(task.historyActivity==='portraits')historyPractice.bindPortraits(form,task,previous);
  if(previous?.selected)for(const input of form.querySelectorAll('input[type=radio]'))input.checked=previous.selected.includes(input.value);
  if(previous?.blanks)for(const blank of task.blanks)form.elements.namedItem('blank-'+blank.key).value=previous.blanks[blank.key]||'';
  const expected=signature(c);
  form.addEventListener('submit',e=>{
   e.preventDefault();
   try{
    saveAttempt(readerCourse(),new FormData(form),{taskId:task.id,expected});
    renderReader();
    reader.dialog.querySelector(`form[data-history-task="${CSS.escape(task.id)}"]`)?.closest('.reader-task')?.focus({preventScroll:true});
   }catch(error){form.querySelector('.ha-error').textContent=error.message}
  });
 }
 hydrate(reader.dialog);
}

function onView(view){
 if(reader && (view !== 'courses' || reader.actor !== actor()?.id || !allowed('courses'))) closeReader();
 if(view!=='course-builder'){if(active)close();active=null}
 if(!['course-builder','courses','catalog','materials'].includes(view)){close();hydration++;revokeUrls(true)}
}
function renderEditor(view){
 if(view!=='course-builder'||!active)return null;
 if(!activeMode()||active.actor!==actor()?.id){active=null;return null}
 let c;try{c=readCourse(active.id)}catch{active=null;return null}
 if(!can(c)){active=null;return null}
 requestAnimationFrame(()=>hydrate($('main')||document));
 return editorMarkup(c)
}
function openEditor(id){
 const c=readCourse(id);if(!can(c))return false;
 close();ui().closeCourseDialog?.();
 active={id:c.id,actor:actor().id};if(getView()!=='course-builder')ui().navigate('course-builder');else ui().main();
 return true
}
function showExistingMaterial(c){return !activeMode()&&!studentContentMode()}
function openCourse(id){
 if(P.student() && getView()==='courses' && allowed('courses')) return openReader(id);
 if(!activeMode()||getView()!=='course-builder')return false;
 return openEditor(id)
}

function appendDetail(c,enrolled){
 if(!enrolled||!c||!(activeMode()||studentContentMode()&&P.myCourses().some(x=>x.id===c.id)))return;
 const root=$('p-dialog')?.querySelector('.p-dialog-body');if(!root)return;
 const node=document.createElement('div');node.innerHTML=showContent(c,can(c));root.append(node);hydrate($('p-dialog'))
}
function preview(c){
 modal(c.title,showContent(c,false,true),null);
 hydrate($('cq-dialog'))
}
function libraryExtras(){
 if(!(activeMode()||studentContentMode())||!allowed('materials'))return '';
 const available=P.student()?P.myCourses():P.read().courses.filter(c=>P.visibleOrg(c.org)&&(c.status==='Опубликован'||can(c)));
 const list=available.flatMap(c=>curriculum(c).blocks.filter(b=>['material','photo','video'].includes(b.type)&&b.source!=='library').map(b=>({c,b})));
 if(!list.length)return '';
 return `<section class="cq-library"><h2>Материалы курсов</h2><div class="cq-library-grid">${list.map(({c,b})=>`<article class="cq-block"><header><div><small>${esc(TYPES[b.type])} · ${esc(c.title)}</small><h3>${esc(b.title)}</h3></div></header><div class="cq-block-body">${contentMarkup(b,c,curriculum(c).grading)}</div></article>`).join('')}</div></section>`
}
function modal(title,body,save){
 let dlg=$('cq-dialog');if(!dlg){dlg=document.createElement('dialog');dlg.id='cq-dialog';dlg.className='cq-dialog';document.body.appendChild(dlg);dlg.addEventListener('close',()=>{if(!dlg.open){session=null;busy=false}})}
 session=save;
 dlg.innerHTML=`<header><h2>${esc(title)}</h2>${btn('close','×','',false,'aria-label="Закрыть"')}</header><form id="cq-form"><div class="cq-modal-body">${body}</div><p id="cq-error" class="cq-error" role="alert"></p><footer>${btn('close',save?'Отмена':'Закрыть')}${save?'<button type="submit" class="button primary cq-btn">Сохранить</button>':''}</footer></form>`;
 if(!dlg.open)dlg.showModal()
}
function close(){const dlg=$('cq-dialog');if(dlg?.open)dlg.close();session=null}
function fail(err){const box=$('cq-error');if($('cq-dialog')?.open&&box)box.textContent=err.message;else alert(err.message||'Не удалось выполнить действие.')}

function checked(name,label,yes=false){return `<label class="cq-check"><input type="checkbox" name="${esc(name)}" ${yes?'checked':''}> ${esc(label)}</label>`}
function gradingFields(g,prefix=''){
 const n=k=>prefix+k;
 return `<div class="cq-grading-fields" data-cq-grading="${esc(prefix)}">${select(n('grading'),'Итоговая система оценивания',Object.entries(GRADES),g.type)}<div class="cq-threshold-grid" data-cq-grade-panel="five" ${g.type==='five'?'':'hidden'}>${[5,4,3].map(x=>field(n('threshold'+x),'Оценка '+x+' от, %',g.thresholds[x],'number','min="1" max="100" step="1" '+(g.type==='five'?'required':'disabled'))).join('')}</div><div data-cq-grade-panel="pass" ${g.type==='pass'?'':'hidden'}>${field(n('pass'),'Зачёт от, %',g.pass,'number','min="1" max="100" step="1" '+(g.type==='pass'?'required':'disabled'))}</div>${select(n('attemptMode'),'Количество попыток на задание',[['one','Одна попытка'],['limited','Ограниченное количество'],['unlimited','Без ограничений']],g.attempts===null?'unlimited':g.attempts===1?'one':'limited')}<div data-cq-attempt-panel="limited" ${g.attempts!==null&&g.attempts!==1?'':'hidden'}>${field(n('attempts'),'Количество попыток',g.attempts&&g.attempts>1?g.attempts:3,'number','min="2" max="1000" step="1" '+(g.attempts!==null&&g.attempts!==1?'required':'disabled'))}</div><div data-cq-attempt-panel="result" ${g.attempts===1?'hidden':''}>${select(n('result'),'Учитывать результат',[['best','Лучшая попытка'],['last','Последняя попытка']],g.result)}</div>${area(n('rules'),'Правила оценивания',g.description)}</div>`
}
function parseGrading(fd,old,prefix=''){
 const n=k=>prefix+k,v=k=>value(fd,n(k)),g=normalizedGrading(old);
 g.type=v('grading');g.description=v('rules');const mode=v('attemptMode');
 g.attempts=mode==='unlimited'?null:mode==='one'?1:mode==='limited'?amount(v('attempts'),1000,true):0;
 if(mode==='limited'&&!(g.attempts>=2))throw Error('Укажите количество попыток от 2 до 1000.');
 g.result=g.attempts===1?'best':v('result');
 if(g.type==='five')g.thresholds=Object.fromEntries([5,4,3].map(x=>[x,amount(v('threshold'+x),100,true)]));
 if(g.type==='pass')g.pass=amount(v('pass'),100,true);
 return validateGrading(g)
}
function updateGrading(root){
 const prefix=root.dataset.cqGrading,get=k=>root.querySelector('[name="'+prefix+k+'"]')?.value;
 const grade=get('grading'),mode=get('attemptMode');
 for(const el of root.querySelectorAll('[data-cq-grade-panel],[data-cq-attempt-panel]')){
  el.hidden=el.hasAttribute('data-cq-grade-panel')?el.dataset.cqGradePanel!==grade:el.dataset.cqAttemptPanel==='limited'?mode!=='limited':mode==='one';
  for(const input of el.querySelectorAll('input,select,textarea')){input.disabled=el.hidden;if(input.type==='number')input.required=!el.hidden}
 }
}
function cardSettings(c){
 if(!activeMode()||getView()!=='course-builder')return '';
 return `<fieldset class="cq-card-grading"><legend>Оценивание и прохождение курса</legend>${gradingFields(curriculum(c).grading,'cq_')}</fieldset>`
}
function gradingForm(c){
 if(!can(c))return;const m=curriculum(c);
 modal('Оценивание и прохождение курса',gradingFields(m.grading),{kind:'grading',id:c.id,actor:actor().id,expected:signature(c)})
}

function sourceFields(b,type){
 const opts=[...(type==='photo'&&b.source==='lesson'&&window.AilamPupilLessons.figure(b.figureKey)?[['lesson','Иллюстрация из курса']]:[]),...(type==='material'&&allowed('materials')?[['library','Из базы материалов']]:[]),['file','Загрузить файл'],['url','По ссылке']];
 const source=opts.some(([k])=>k===b.source)?b.source:opts[0][0];
 const libraryOptions=[['','Выберите материал'],...library().map(m=>[m.id,m.title])];
 const accept=type==='photo'?'image/jpeg,image/png,image/webp,image/gif,image/avif':type==='video'?'video/mp4,video/webm,video/ogg,video/quicktime':'';
 return select('source','Источник материала',opts,source)+`<div data-cq-source="library" ${source==='library'?'':'hidden'}>${type==='material'?select('materialId','Материал',libraryOptions,b.materialId||''):''}</div><div data-cq-source="file" ${source==='file'?'':'hidden'}><label class="cq-field"><span>Файл</span><input type="file" name="file" ${accept?`accept="${accept}"`:''}>${b.file?`<small>Текущий файл: ${esc(b.file.name)}</small>`:''}</label></div><div data-cq-source="url" ${source==='url'?'':'hidden'}>${field('url','Ссылка',b.url||'','url','maxlength="2048"')}</div>`
}

function optionRow(o={id:uid(),text:'',correct:false}){
 return `<div class="cq-option-row" data-cq-option><input type="hidden" name="optionId" value="${esc(o.id)}">${field('opt-'+o.id,'Вариант ответа',o.text,'text','maxlength="1000" required')}${checked('correct-'+o.id,'Правильный',o.correct)}${btn('row-remove','×','',false,'aria-label="Удалить вариант"')}</div>`
}
function pairSide(side,id,name){
 const k=name+'-'+id;
 return `<div class="cq-pair-side">${area(k+'-text',name==='left'?'Элемент':'Соответствие',side?.text||'')}${field(k+'-url','Ссылка на изображение',side?.url||'','url','maxlength="2048"')}<label class="cq-field"><span>Изображение</span><input type="file" name="${esc(k+'-file')}" accept="image/jpeg,image/png,image/webp,image/gif,image/avif">${side?.file?`<small>${esc(side.file.name)}</small>`:''}</label>${side?.file?checked(k+'-clear','Удалить изображение'):''}</div>`
}
function pairRow(p={id:uid(),left:{},right:{}}){
 return `<div class="cq-pair-row" data-cq-pair><input type="hidden" name="pairId" value="${esc(p.id)}">${pairSide(p.left,p.id,'left')}<span class="cq-pair-link">↔</span>${pairSide(p.right,p.id,'right')}${btn('row-remove','×','',false,'aria-label="Удалить пару"')}</div>`
}
function questionFields(b){
 const type=b.questionType||'test',mode=b.checkMode||'teacher';
 return select('questionType','Тип задания',Object.entries(QUESTION_TYPES),type)+`<div data-cq-question="test" ${type==='test'?'':'hidden'}>${select('answerMode','Количество правильных ответов',[['single','Один'],['multiple','Несколько']],b.multiple?'multiple':'single')}<div class="cq-question-rows" id="cq-options">${(b.options?.length?b.options:[{id:uid(),text:'',correct:true},{id:uid(),text:'',correct:false}]).map(optionRow).join('')}</div>${btn('option-add','＋ Добавить вариант ответа')}${checked('shuffleOptions','Перемешивать варианты',b.shuffle!==false)}</div><div data-cq-question="open" ${type==='open'?'':'hidden'}>${select('checkMode','Способ проверки',Object.entries(CHECKS),mode)}<div data-cq-check="exact" ${mode==='exact'?'':'hidden'}>${area('accepted','Допустимые ответы (по одному на строку)',(b.accepted||[]).join('\n'))}${checked('ignoreCase','Игнорировать регистр',b.ignoreCase!==false)}</div><div data-cq-check="ai" ${mode==='ai'?'':'hidden'}>${area('reference','Эталонный ответ',b.reference||'')}<small>Проверка по смыслу требует подключения ИИ-сервиса.</small></div></div><div data-cq-question="match" ${type==='match'?'':'hidden'}><div id="cq-pairs" class="cq-question-rows">${(b.pairs?.length?b.pairs:[{id:uid(),left:{},right:{}},{id:uid(),left:{},right:{}}]).map(pairRow).join('')}</div>${btn('pair-add','＋ Добавить пару')}${checked('shufflePairs','Перемешивать элементы',b.shuffle!==false)}</div><div data-cq-partial>${checked('partial','Начислять частичные баллы',b.partial)}</div>${area('criteria','Критерии оценивания',b.criteria||'')}${field('maxScore','Максимальный балл',b.maxScore??1,'number','required min="1" max="1000000" step="1"')}`
}
function updateQuestionForm(root){
 if(!root)return;
 const get=k=>root.querySelector('[name="'+k+'"]')?.value;
 const type=get('questionType');if(!type)return;
 const mode=get('checkMode'),multiple=get('answerMode')==='multiple';
 for(const el of root.querySelectorAll('[data-cq-question]')){
  el.hidden=el.dataset.cqQuestion!==type;
  for(const input of el.querySelectorAll('input,select,textarea'))input.disabled=el.hidden
 }
 for(const el of root.querySelectorAll('[data-cq-check]')){
  el.hidden=type!=='open'||el.dataset.cqCheck!==mode;
  for(const input of el.querySelectorAll('input,textarea'))input.disabled=el.hidden
 }
 const p=root.querySelector('[data-cq-partial]');if(p){p.hidden=type==='test'&&!multiple||type==='open'&&mode==='exact';p.querySelector('input').disabled=p.hidden}
 if(type==='test'&&!multiple){let found=false;for(const input of root.querySelectorAll('#cq-options input[type=checkbox]'))if(input.checked){if(found)input.checked=false;found=true}}
}
function blockForm(c,type,old=null){
 if(!can(c,old?'edit':'create')||!can(c))return;
 const m=curriculum(c),sel=selection(c,m),topicId=old?.topicId||sel.topicId;
 if(!findTopic(m,topicId))throw Error('Сначала выберите тему.');
 if(type==='theory'&&!old&&topicsBlocks(m,topicId).some(b=>b.type==='theory'))throw Error('В теме уже есть теория.');
 const b=old||{type,title:type==='theory'?'Теория':'',text:'',criteria:'',maxScore:1,questionType:'test'};
 let body=field('title','Название',b.title,'text','required maxlength="180"');
 if(type==='theory')body+=area('text','Теория',b.text,true);
 else if(historyPractice.types[b.historyActivity])body+=area('text','Условие задания',b.text,true)+field('maxScore','Максимальный балл',b.maxScore,'number','min="1" max="1000000" step="1" required')+area('criteria','Критерии оценивания',b.criteria)+taskInfo(b,c,true);
 else if(type==='task')body+=area('text','Вопрос / условие задания',b.text,true)+questionFields(b);
 else body+=sourceFields(b,type)+area('text','Описание',b.text);
 modal((old?'Изменить':'Добавить')+' · '+TYPES[type],body,{kind:'block',id:c.id,actor:actor().id,expected:signature(c),type,topicId,old:old?clone(old):null});
 updateQuestionForm($('cq-form'));
 if(type!=='theory'&&type!=='task')for(const el of $('cq-form')?.querySelectorAll('[data-cq-source]')||[])for(const i of el.querySelectorAll('input,select'))i.disabled=el.hidden
}
const value=(fd,k)=>String(fd.get(k)||'').trim();
function amount(raw,max,integer=false){if(raw==='')return null;if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Укажите корректное числовое значение.');const n=Number(raw);if(!Number.isFinite(n)||n<0||n>max||integer&&!Number.isInteger(n))throw Error('Числовое значение вне допустимого диапазона.');return n}
function parseSide(fd,id,name,old){
 const k=name+'-'+id,text=value(fd,k+'-text'),raw=value(fd,k+'-url'),file=fd.get(k+'-file');
 if(text.length>40000)throw Error('Текст слишком длинный.');
 const side={text};
 if(raw)side.url=urlInput(raw);
 if(file?.size){side.upload=file;delete side.url}
 else if(!fd.has(k+'-clear')&&old?.file&&!raw)side.file=old.file;
 if(!text&&!side.url&&!side.file&&!side.upload)throw Error('Заполните обе стороны каждой пары.');
 return side
}
function parseBlock(fd,s,g){
 const type=s.type,b={id:s.old?.id||uid(),topicId:s.topicId,type,title:value(fd,'title'),text:value(fd,'text')};
 if(!b.title||b.title.length>180)throw Error('Укажите название блока.');
 if(b.text.length>40000)throw Error('Текст слишком длинный.');
 if(type==='theory'||type==='task'){if(!b.text)throw Error('Добавьте текст или условие задания.')}
 if(type==='theory'&&s.old?.atlasUnit)b.atlasUnit=s.old.atlasUnit;
 if(historyPractice.types[s.old?.historyActivity]){
  const maxScore=amount(value(fd,'maxScore'),1000000,true);
  if(!maxScore)throw Error('Укажите положительный максимальный балл.');
  return {...s.old,...b,maxScore,criteria:value(fd,'criteria')};
 }
 if(type==='task'){
  if(s.old?.visualBlockId)b.visualBlockId=s.old.visualBlockId;
  b.criteria=value(fd,'criteria');b.maxScore=amount(value(fd,'maxScore'),1000000,true);
  if(!b.maxScore||b.criteria.length>40000)throw Error('Укажите положительный максимальный балл и корректные критерии.');
  b.questionType=value(fd,'questionType');if(!Object.hasOwn(QUESTION_TYPES,b.questionType))throw Error('Выберите тип задания.');
  if(b.questionType==='test'){
   const ids=fd.getAll('optionId');b.multiple=value(fd,'answerMode')==='multiple';b.partial=b.multiple&&fd.has('partial');b.shuffle=fd.has('shuffleOptions');
   if(ids.length<2||ids.length>30||new Set(ids).size!==ids.length)throw Error('Добавьте от 2 до 30 вариантов ответа.');
   b.options=ids.map(id=>({id,text:value(fd,'opt-'+id),correct:fd.has('correct-'+id)}));
   if(b.options.some(o=>!o.text||o.text.length>1000)||new Set(b.options.map(o=>o.text.toLocaleLowerCase('ru'))).size!==ids.length)throw Error('Варианты ответа должны быть заполнены и различаться.');
   const count=b.options.filter(o=>o.correct).length;
   if(b.multiple?count<2:count!==1)throw Error(b.multiple?'Отметьте не менее двух правильных ответов.':'Отметьте ровно один правильный ответ.');
  }else if(b.questionType==='open'){
   b.checkMode=value(fd,'checkMode');if(!Object.hasOwn(CHECKS,b.checkMode))throw Error('Выберите способ проверки.');
   b.partial=b.checkMode!=='exact'&&fd.has('partial');
   if(b.checkMode==='exact'){b.accepted=[...new Set(value(fd,'accepted').split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];b.ignoreCase=fd.has('ignoreCase');if(!b.accepted.length||b.accepted.length>100||b.accepted.some(x=>x.length>2000))throw Error('Укажите допустимые ответы.')}
   if(b.checkMode==='ai'){b.reference=value(fd,'reference');if(!b.reference||!b.criteria)throw Error('Для проверки ИИ укажите эталон и критерии оценивания.')}
  }else{
   const ids=fd.getAll('pairId');if(ids.length<2||ids.length>30||new Set(ids).size!==ids.length)throw Error('Добавьте от 2 до 30 пар.');
   b.partial=fd.has('partial');b.shuffle=fd.has('shufflePairs');
   b.pairs=ids.map(id=>{const old=s.old?.pairs?.find(p=>p.id===id);return {id,left:parseSide(fd,id,'left',old?.left),right:parseSide(fd,id,'right',old?.right)}})
  }
 }else if(type!=='theory'){
  b.source=value(fd,'source');
  if(b.source==='lesson'&&type==='photo'&&s.old?.source==='lesson'&&window.AilamPupilLessons.figure(s.old.figureKey)){b.figureKey=s.old.figureKey;return b}
  if(b.source==='library'&&type==='material'){b.materialId=value(fd,'materialId');if(!allowed('materials')||!library().some(m=>m.id===b.materialId))throw Error('Выберите материал из базы.')}
  else if(b.source==='url')b.url=urlInput(value(fd,'url'));
  else if(b.source==='file'){const file=fd.get('file');if(file?.size)b.upload=file;else if(s.old?.source==='file'&&s.old.file)b.file=s.old.file;else throw Error('Выберите файл.')}
  else throw Error('Выберите источник материала.')
 }
 return b
}
function structureForm(c,kind,id=''){
 const m=curriculum(c),mod=m.modules.find(x=>x.id===id),topic=findTopic(m,id),editing=['module-edit','topic-edit','topic-transfer'].includes(kind);
 if(!can(c,editing?'edit':'create'))return;
 const isModule=kind.startsWith('module'),old=isModule?mod:topic;
 let body;
 if(kind==='topic-transfer'){if(!topic)return;body=select('module','Модуль',m.modules.map(x=>[x.id,x.title]),topic.moduleId)}
 else body=field('title',isModule?'Название модуля':'Название темы',editing?old?.title||'':'','text','required maxlength="180"');
 modal(kind==='topic-transfer'?'Переместить тему':(editing?'Редактировать':'Добавить')+' '+(isModule?'модуль':'тему'),body,{kind:'structure',operation:kind,id:c.id,target:id,actor:actor().id,expected:signature(c)})
}
function saveStructure(c,fd,s){
 let choice;
 commit(c.id,s.expected,m=>{
  const k=s.operation,target=s.target,title=value(fd,'title');
  if(k!=='topic-transfer'&&(!title||title.length>180))throw Error('Укажите название.');
  if(k==='module-new'){const x={id:uid(),title,topics:[]};m.modules.push(x);choice=[x.id,'']}
  else if(k==='module-edit'){const x=m.modules.find(x=>x.id===target);if(!x)throw Error('Модуль не найден.');x.title=title}
  else if(k==='topic-new'){const x=m.modules.find(x=>x.id===target);if(!x)throw Error('Модуль не найден.');const t={id:uid(),title};x.topics.push(t);choice=[x.id,t.id]}
  else {const from=m.modules.find(x=>x.topics.some(t=>t.id===target)),t=from?.topics.find(t=>t.id===target);if(!t)throw Error('Тема не найдена.');
   if(k==='topic-edit')t.title=title;
   else if(k==='topic-transfer'){const to=m.modules.find(x=>x.id===value(fd,'module'));if(!to)throw Error('Модуль не найден.');if(from!==to){from.topics=from.topics.filter(x=>x.id!==target);to.topics.push(t)}choice=[to.id,t.id]}
  }
 },'Изменена структура курса',s.operation.endsWith('-new')?'create':'edit');
 if(choice)setChoice(c,...choice)
}
async function saveForm(fd,s){
 if(s?.kind==='pupil-attempt' && s.actor===actor()?.id && reader?.id===s.id){saveAttempt(readerCourse(),fd,s);return}
 if(!s||s.actor!==actor()?.id||!activeMode()||getView()!=='course-builder')throw Error('Контекст изменился. Откройте форму заново.');
 const c=readCourse(s.id),g=curriculum(c).grading;
 if(!can(c))throw Error('Редактирование курса недоступно.');
 if(s.kind==='grading'){commit(c.id,s.expected,m=>{m.grading=parseGrading(fd,m.grading)},'Изменены параметры оценивания');return}
 if(s.kind==='structure'){saveStructure(c,fd,s);return}
 if(s.kind==='attempt'){saveAttempt(c,fd,s);return}
 if(s.kind==='review'){saveReview(c,fd,s);return}
 const b=parseBlock(fd,s,g),created=[];
 async function saveAsset(x,type){if(x.upload){x.file=await storeFile(x.upload,c.org,c.id,type);created.push(x.file);delete x.upload}}
 try{
  await saveAsset(b,b.type);
  for(const p of b.pairs||[]){await saveAsset(p.left,'photo');await saveAsset(p.right,'photo')}
  if(session!==s||s.actor!==actor()?.id||getView()!=='course-builder')throw Error('Контекст изменился. Откройте форму заново.');
  commit(c.id,s.expected,m=>{if(!findTopic(m,b.topicId))throw Error('Тема не найдена.');if(s.old){const i=m.blocks.findIndex(x=>x.id===s.old.id);if(i<0)throw Error('Блок не найден.');m.blocks[i]=b}else m.blocks.push(b)},s.old?'Изменено содержание':'Добавлен блок',s.old?'edit':'create')
 }catch(e){for(const ref of created)await removeFile(ref,c.org,c.id);throw e}
 const retained=new Set(curriculum(readCourse(c.id)).blocks.flatMap(blockRefs).map(f=>f.id));for(const ref of s.old?blockRefs(s.old):[])if(!retained.has(ref.id))await removeFile(ref,c.org,c.id)
}


function shuffle(list){
 const result=[...list];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result
}
function attemptMap(c,m){
 const prefix=keyFor(c)+'|',key=prefix+m.revision;for(const old of attempts.keys())if(old.startsWith(prefix)&&old!==key)attempts.delete(old);if(!attempts.has(key)){
  let entries=[];
  if(P.student())try{entries=JSON.parse(localStorage.getItem('ailam.course-attempts.'+key)||'[]')}catch{}
  attempts.set(key,new Map(entries));
 }return attempts.get(key)
}
function previewScores(c,m){
 const map=attemptMap(c,m),tasks=m.blocks.filter(b=>b.type==='task');let earned=0,pending=0,completedCount=0,attempted=0;
 for(const b of tasks){const list=map.get(b.id)||[];if(!list.length)continue;attempted++;const checked=list.filter(a=>a.status==='checked');if(list.some(a=>a.status!=='checked'))pending++;
  if(checked.length){const score=m.grading.result==='last'?list.at(-1).score:Math.max(...checked.map(a=>a.score));if(score!=null){earned+=score;completedCount++}}
 }
 const final=finalGrade(m.grading,earned,totalPoints(m.blocks));return {...final,attempted,pending,completed:completedCount===tasks.length&&!pending&&tasks.length>0,completedCount,taskCount:tasks.length}
}
function tryTask(c,id){
 const m=curriculum(c),b=m.blocks.find(x=>x.id===id&&x.type==='task');if(!b)return;
 const list=attemptMap(c,m).get(id)||[],limit=m.grading.attempts,canAttempt=limit===null||list.length<limit;
 let body=`<div class="cq-prose">${esc(b.text)}</div><div class="cq-task-meta">${pointsText(b.maxScore)} · Попытки: ${list.length}${limit===null?' / ∞':' / '+limit}</div>`;
 const visual=b.visualBlockId&&m.blocks.find(x=>x.id===b.visualBlockId&&x.type==='photo');
 if(visual)body+=mediaBlock(visual,c);
 if(list.length)body+=`<div class="cq-attempt-list">${list.map((a,i)=>`<div><span>Попытка ${i+1}</span><strong>${a.status==='checked'?pointsText(a.score)+' / '+b.maxScore:a.status==='ai'?'ИИ не подключён':'Ожидает проверки преподавателем'}</strong>${!P.student()&&a.status!=='checked'?btn('review-attempt','Проверить вручную',id+'|'+i):''}</div>`).join('')}</div>`;
 if(canAttempt){
  if(historyPractice.types[b.historyActivity])body+=historyPractice.controls(b);
  else if(b.questionType==='test')body+=`<div class="cq-answer-list">${(b.shuffle?shuffle(b.options):b.options).map(o=>`<label class="cq-check"><input type="${b.multiple?'checkbox':'radio'}" name="answer" value="${esc(o.id)}"> ${esc(o.text)}</label>`).join('')}</div>`;
  else if(b.questionType==='match'){
   const right=b.shuffle?shuffle(b.pairs):[...b.pairs];
   body+=`<div class="cq-match-attempt"><div class="cq-match-bank"><strong>Элементы для сопоставления</strong>${right.map((p,i)=>`<div><span>${i+1}.</span>${matchElementMarkup(p.right,b,c)}</div>`).join('')}</div><div class="cq-match-left">${b.pairs.map(p=>`<div>${matchElementMarkup(p.left,b,c)}${select('match-'+p.id,'Соответствие',[['','Выберите элемент'],...right.map((x,i)=>[x.id,(i+1)+'. '+(x.right.text||'Изображение')])],'')}</div>`).join('')}</div></div>`
  }else body+=area('answerText','Ваш ответ','',true)
 }else body+=note('Лимит попыток исчерпан.');
 modal(P.student()?b.title:'Пробное прохождение · '+b.title,body,canAttempt?{kind:P.student()?'pupil-attempt':'attempt',id:c.id,taskId:b.id,actor:actor().id,expected:signature(c)}:null);
 if(canAttempt&&b.historyActivity==='portraits')historyPractice.bindPortraits($('cq-form'),b);
 const submit=$('cq-form')?.querySelector('button[type="submit"]');if(submit)submit.textContent='Проверить ответ';hydrate($('cq-dialog'))
}
function saveAttempt(c,fd,s){
 if(signature(c)!==s.expected)throw Error('Курс изменился.');
 const m=curriculum(c),b=m.blocks.find(x=>x.id===s.taskId&&x.type==='task'),map=attemptMap(c,m);
 if(!b)throw Error('Задание не найдено.');
 const list=map.get(b.id)||[];if(m.grading.attempts!==null&&list.length>=m.grading.attempts)throw Error('Лимит попыток исчерпан.');
 const answer=b.historyActivity==='blanks'?historyPractice.readBlanks(b,fd):b.questionType==='test'?{selected:fd.getAll('answer')}:b.questionType==='match'?{pairs:Object.fromEntries(b.pairs.map(p=>[p.id,value(fd,'match-'+p.id)]))}:{text:value(fd,'answerText')};
 const next=[...list,{...gradeTask(b,answer),answer}];
 if(P.student()){
  const updated=new Map(map).set(b.id,next);
  try{localStorage.setItem('ailam.course-attempts.'+keyFor(c)+'|'+m.revision,JSON.stringify([...updated]))}catch{throw Error('Не удалось сохранить ответ в этом браузере.')}
 }
 map.set(b.id,next)
}
function reviewAttempt(c,id,index){
 const m=curriculum(c),b=m.blocks.find(x=>x.id===id),a=attemptMap(c,m).get(id)?.[index];if(!b||!a||a.status==='checked')return;
 modal('Проверка пробного ответа',`<div class="cq-prose">${esc(a.answer.text||'')}</div>${b.reference?`<div class="cq-prose"><strong>Эталон:</strong> ${esc(b.reference)}</div>`:''}${b.criteria?`<div class="cq-prose"><strong>Критерии:</strong> ${esc(b.criteria)}</div>`:''}${field('score','Баллы (максимум '+b.maxScore+')','', 'number','required min="0" max="'+b.maxScore+'" step="0.01"')}`,{kind:'review',id:c.id,taskId:id,index,actor:actor().id,expected:signature(c)})
}
function saveReview(c,fd,s){
 if(signature(c)!==s.expected)throw Error('Курс изменился.');
 const m=curriculum(c),b=m.blocks.find(x=>x.id===s.taskId),a=attemptMap(c,m).get(s.taskId)?.[s.index];if(!b||!a||a.status==='checked')throw Error('Ответ недоступен.');
 const n=amount(value(fd,'score'),b.maxScore);if(n==null||!b.partial&&n!==0&&n!==b.maxScore)throw Error('Укажите допустимый балл. Частичное выполнение отключено.');
 a.status='checked';a.score=n
}
function publish(c){
 if(!can(c)||!allowed('course-builder','approve'))return;
 const model=curriculum(c);validatePublish(model);
 const data=P.read(),old=clone(c),history=clone(data.history||[]),idx=data.courses.indexOf(c);
 try{P.saveCourse({...clone(c),curriculum:model},true)}catch(e){if(idx>=0)data.courses[idx]=old;data.history=history;throw e}
 ui().main()
}
function saveCard(input){
 if(!activeMode()||getView()!=='course-builder')return false;
 const old=input.id?readCourse(input.id):null;
 if(!allowed('course-builder',old?'edit':'create')||!P.canEdit(input.org)||input.org!==actor()?.org)throw Error('Сохранение курса недоступно.');
 const data=P.read(),courses=clone(data.courses),history=clone(data.history||[]);
 const m=curriculum(old||{materials:[]}),form=$('p-course-form');
 if(form){m.grading=parseGrading(new FormData(form),m.grading,'cq_');m.revision++}
 for(const key of Object.keys(input))if(key.startsWith('cq_'))delete input[key];
 input.curriculum=validateStructure(m);let saved;
 try{saved=P.saveCourse(input,old?.status==='Опубликован')}catch(e){data.courses=courses;data.history=history;throw e}
 ui().closeCourseDialog();openEditor(saved.id);return true
}
function handle(k,v){
 if(k==='close'){if(!busy)close();return}
 if(busy)return;
 if(reader && P.student()){
  if(k==='read-back'){closeReader();return}
  const c=readerCourse();
  if(k==='read-topic'&&findTopic(curriculum(c),v)){reader.topic=v;renderReader();reader.dialog.querySelector('.reader-topic h2')?.focus();return}
  if(k==='read-task'&&topicsBlocks(curriculum(c),reader.topic).some(b=>b.type==='task'&&b.id===v))tryTask(c,v);
  return;
 }
 if(!activeMode())return;
 if(k==='open-editor'){openEditor(v);return}
 if(getView()!=='course-builder'||!active||active.actor!==actor().id)return;
 const c=readCourse(active.id);if(!can(c))return;
 const m=curriculum(c),b=m.blocks.find(x=>x.id===v);
 if(k==='back'){active=null;close();ui().main();return}
 if(k==='card'){ui().courseForm(c.id);return}
 if(k==='preview'){preview(c);return}
 if(k==='grading'){gradingForm(c);return}
 if(k==='publish'){publish(c);return}
 if(k==='select-module'){choose(c,v);return}
 if(k==='select-topic'){const t=findTopic(m,v);if(t)choose(c,t.moduleId,t.id);return}
 if(['module-new','module-edit','topic-new','topic-edit','topic-transfer'].includes(k)){structureForm(c,k,v);return}
 if(k==='option-add'||k==='pair-add'){
  if(session?.kind!=='block'||session.type!=='task')return;
  const root=$(k==='option-add'?'cq-options':'cq-pairs');if(!root||root.children.length>=30)return;
  root.insertAdjacentHTML('beforeend',k==='option-add'?optionRow():pairRow());updateQuestionForm($('cq-form'));return
 }
 if(k==='add'){blockForm(c,v);return}
 if(k==='edit'&&b){blockForm(c,b.type,b);return}
 if(k==='try-task'){tryTask(c,v);return}
 if(k==='review-attempt'){const [id,i]=v.split('|');reviewAttempt(c,id,Number(i));return}
 if(k==='reset-attempts'){attemptMap(c,m).clear();ui().main();return}
 if(k==='remove'&&b&&deleteAllowed(c)){
  if(!confirm('Удалить блок «'+b.title+'»?'))return;
  commit(c.id,signature(c),x=>{x.blocks=x.blocks.filter(y=>y.id!==v)},'Удалён блок','delete');for(const f of blockRefs(b))removeFile(f,c.org,c.id);ui().main();return
 }
 if(k==='module-delete'||k==='topic-delete'){
  if(!deleteAllowed(c))return;
  const mod=m.modules.find(x=>x.id===v),t=findTopic(m,v);
  const topicIds=k==='module-delete'?mod?.topics.map(t=>t.id):t?[t.id]:null;if(!topicIds)return;
  if(!confirm('Удалить '+(k==='module-delete'?'модуль':'тему')+' вместе с содержанием?'))return;
  const files=m.blocks.filter(b=>topicIds.includes(b.topicId)).flatMap(blockRefs);
  commit(c.id,signature(c),x=>{x.blocks=x.blocks.filter(b=>!topicIds.includes(b.topicId));if(k==='module-delete')x.modules=x.modules.filter(z=>z.id!==v);else for(const mod of x.modules)mod.topics=mod.topics.filter(t=>t.id!==v)},'Удалён элемент структуры','delete');
  for(const f of files)removeFile(f,c.org,c.id);selected.delete(keyFor(c));ui().main();return
 }
 if(['module-up','module-down','topic-up','topic-down','move-up','move-down'].includes(k)){
  commit(c.id,signature(c),x=>{
   const delta=k.endsWith('up')?-1:1;
   let list=k.startsWith('module')?x.modules:k.startsWith('topic')?x.modules.find(mod=>mod.topics.some(t=>t.id===v))?.topics:null;
   if(list){const i=list.findIndex(y=>y.id===v),j=i+delta;if(i>=0&&j>=0&&j<list.length)[list[i],list[j]]=[list[j],list[i]];return}
   const b=x.blocks.find(b=>b.id===v);if(!b)return;
   const group=x.blocks.filter(y=>y.topicId===b.topicId&&(b.type==='task'?y.type==='task':b.type==='theory'?y.type==='theory':['material','photo','video'].includes(y.type)));
   const i=group.findIndex(y=>y.id===v),j=i+delta;if(j<0||j>=group.length)return;
   const a=x.blocks.findIndex(y=>y.id===v),z=x.blocks.findIndex(y=>y.id===group[j].id);[x.blocks[a],x.blocks[z]]=[x.blocks[z],x.blocks[a]]
  },'Изменён порядок курса');ui().main()
 }
}

document.addEventListener('click',e=>{const b=e.target.closest?.('[data-cq]');if(!b||b.disabled||document.body.classList.contains('ailam-inspect'))return;try{if(b.dataset.cq==='row-remove'&&!busy&&session?.kind==='block'){b.closest('[data-cq-option],[data-cq-pair]')?.remove();return}handle(b.dataset.cq,b.dataset.cqValue||'')}catch(err){fail(err)}});
document.addEventListener('change',e=>{const t=e.target,grading=t.closest?.('[data-cq-grading]');if(grading){updateGrading(grading);return}if(!t.closest?.('#cq-form'))return;const root=$('cq-form');if(t.name==='source')for(const el of root.querySelectorAll('[data-cq-source]')){el.hidden=el.dataset.cqSource!==t.value;for(const i of el.querySelectorAll('input,select'))i.disabled=el.hidden}if(['questionType','answerMode','checkMode'].includes(t.name))updateQuestionForm(root);if(t.name.startsWith('correct-')&&t.checked&&root.querySelector('[name="answerMode"]')?.value==='single'){for(const input of root.querySelectorAll('#cq-options input[type=checkbox]'))if(input!==t)input.checked=false}});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='cq-form')return;e.preventDefault();if(busy||!session)return;
 const s=session,button=e.target.querySelector('button[type="submit"]');busy=true;if(button)button.disabled=true;
 try{await saveForm(new FormData(e.target),s);close();if(s.kind==='pupil-attempt'){renderReader();reader.dialog.querySelector('[data-cq-value="'+CSS.escape(s.taskId)+'"]')?.focus();return}ui().main();if(s.kind==='attempt'||s.kind==='review'){const c=readCourse(s.id);tryTask(c,s.taskId)}}catch(err){fail(err)}finally{busy=false;if(button)button.disabled=false}
});
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!e.data?.ailam||e.data.kind!=='presentation')return;
 const d=e.data,key=d.actor+'|'+d.releaseId+'|'+d.mode;
 if(context?.key!==key){closeReader();active=null;close();revokeUrls(true);attempts.clear()}
 context={key,mode:d.mode,releaseViews:Array.isArray(d.releaseViews)?d.releaseViews:[]};
 if(reader && !d.scope?.includes('courses'))closeReader();
});
window.AilamCourseContent={activeMode,can,showExistingMaterial,renderEditor,onView,openCourse,openEditor,appendDetail,libraryExtras,hydrate,saveCard,cardSettings,curriculum,commit,parseBlock,signature,safeUrl,amount,saveForm,gradeTask,finalGrade,validateGrading,validateStructure,validatePublish,parseGrading,totalPoints,previewScores};
})();
