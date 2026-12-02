(function covers(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const W=960,H=540,MAX_FILE=12*1024*1024,MAX_DATA=180000,MAX_PIXELS=40000000;
const themes={classic:{name:'Классический',bg:'#19314e',accent:'#f2c65d',text:'#fff',muted:'#cbd9ed'},education:{name:'Образовательный',bg:'#dce9ff',accent:'#264a8a',text:'#172b51',muted:'#3c577e'},nature:{name:'Природный',bg:'#153d37',accent:'#a6dc9d',text:'#fff',muted:'#d7efdc'},festive:{name:'Праздничный',bg:'#6b315e',accent:'#ffd093',text:'#fff',muted:'#f6dcea'}};
const styles={illustration:'Современная иллюстрация',photo:'Фотореализм',minimal:'Минималистичная графика',festive:'Праздничная афиша'};
const validData=x=>typeof x==='string'&&x.length<=MAX_DATA&&/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
function validCover(x){return x&&validData(x.data)&&['upload','template','ai'].includes(x.source)?{data:x.data,source:x.source}:null}
const option=items=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}">${esc(typeof v==='string'?v:v.name)}</option>`).join('');
function markup(){return `<section class="ev-cover-editor" aria-label="Обложка события"><div class="ev-cover-head"><h3>Обложка события <small>необязательно</small></h3><span>16:9</span></div><div class="ev-cover-row"><div id="ev-cover-preview" class="ev-cover-preview"></div><div class="ev-cover-controls"><button type="button" class="button secondary" id="ev-cover-upload">Загрузить изображение</button><input id="ev-cover-file" type="file" accept="image/jpeg,image/png,image/webp" hidden><button type="button" class="button secondary" id="ev-cover-template">Создать афишу</button><button type="button" class="button secondary" id="ev-cover-ai">✦ Создать с ИИ</button><div class="ev-cover-links"><button type="button" id="ev-cover-download" class="ev-cover-link" hidden>Скачать</button><button type="button" id="ev-cover-remove" class="ev-cover-link" hidden>Удалить обложку</button></div></div></div><div id="ev-cover-tools" hidden></div><p id="ev-cover-message" class="ev-cover-message" role="status" aria-live="polite"></p></section>`}
function imageMarkup(cover,cls='ev-cover-image',alt='Обложка события'){const c=validCover(cover);return c?`<img class="${esc(cls)}" src="${esc(c.data)}" alt="${esc(alt)}" loading="lazy">`:''}
function canvas(w=W,h=H){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function encode(c){let current=c;for(let i=0;i<3;i++){for(const q of [.84,.72,.6,.48,.36]){const data=current.toDataURL('image/jpeg',q);if(validData(data))return data}const next=canvas(Math.round(current.width*.78),Math.round(current.height*.78));next.getContext('2d').drawImage(current,0,0,next.width,next.height);current=next}throw Error('Не удалось уменьшить изображение. Выберите менее сложную картинку.')}
async function normalize(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Выберите JPG, PNG или WebP.');
 if(!file.size||file.size>MAX_FILE)throw Error('Размер изображения должен быть не более 12 МБ.');
 const url=URL.createObjectURL(file);
 try{const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Не удалось прочитать изображение.'));i.src=url});const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w*h>MAX_PIXELS)throw Error('Изображение слишком большое. Уменьшите его перед загрузкой.');
 const c=canvas(),g=c.getContext('2d'),factor=Math.max(W/w,H/h),nw=w*factor,nh=h*factor;g.fillStyle='#fff';g.fillRect(0,0,W,H);g.drawImage(img,(W-nw)/2,(H-nh)/2,nw,nh);return encode(c)}finally{URL.revokeObjectURL(url)}
}
const trim=(x,n)=>String(x??'').trim().slice(0,n);
function wrap(g,text,width,maxLines){
 const words=String(text).trim().split(/\s+/).filter(Boolean);let lines=[],line='';
 for(let word of words){if(g.measureText(word).width>width){if(line){lines.push(line);line=''}let part='';for(const ch of Array.from(word)){if(part&&g.measureText(part+ch).width>width){lines.push(part);part=ch}else part+=ch}line=part}else if(line&&g.measureText(line+' '+word).width>width){lines.push(line);line=word}else line+=(line?' ':'')+word}
 if(line)lines.push(line);if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(last&&g.measureText(last+'…').width>width)last=last.slice(0,-1);lines[maxLines-1]=last+'…'}return lines
}
function eventFields(form){const e=form.elements;return {title:trim(e.title?.value,160),type:trim(e.type?.value,80),date:trim(e.date?.value,20),start:trim(e.start?.value,10),place:trim(e.place?.value,160)}}
function dateLabel(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';const t=new Date(date+'T12:00:00Z');return Number.isFinite(t.getTime())?t.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):''}
function poster(fields,themeId,details){
 const theme=themes[themeId]||themes.classic,c=canvas(),g=c.getContext('2d');
 g.fillStyle=theme.bg;g.fillRect(0,0,W,H);
 g.globalAlpha=.12;g.fillStyle=theme.accent;g.beginPath();g.arc(845,130,228,0,Math.PI*2);g.fill();g.beginPath();g.arc(960,510,260,0,Math.PI*2);g.fill();g.globalAlpha=1;
 g.fillStyle=theme.accent;g.fillRect(64,58,51,3);g.font='600 21px system-ui, sans-serif';g.textBaseline='top';g.fillText((fields.type||'Событие').toLocaleUpperCase('ru'),64,78,720);
 g.fillStyle=theme.text;let lines=[],size=62;for(;size>=34;size-=4){g.font='700 '+size+'px system-ui, sans-serif';lines=wrap(g,fields.title||'Новое событие',790,20);if(lines.length*size*1.14<=264)break}
 size=Math.max(size,34);g.font='700 '+size+'px system-ui, sans-serif';lines=wrap(g,fields.title||'Новое событие',790,5);lines.forEach((s,i)=>g.fillText(s,64,134+i*size*1.14,790));
 g.fillStyle=theme.accent;g.fillRect(64,420,790,2);g.fillStyle=theme.muted;
 if(details){g.font='500 23px system-ui, sans-serif';const date=[dateLabel(fields.date),fields.start].filter(Boolean).join(' · ');if(date)g.fillText(date,64,441,790);g.font='400 20px system-ui, sans-serif';if(fields.place)g.fillText(fields.place,64,477,790)}else{g.font='500 22px system-ui, sans-serif';g.fillText('Образовательное мероприятие',64,451,790)}
 return encode(c)
}
function promptFor(fields,style){return ['Создай горизонтальную обложку 16:9 для события образовательной организации.','Тема: '+(fields.title||'образовательное мероприятие')+'.','Тип: '+(fields.type||'мероприятие')+'.','Стиль: '+(styles[style]||styles.illustration)+'.','Чистая выразительная композиция для образовательной аудитории. Без персональных данных, логотипов, водяных знаков и надписей.'].join('\n')}
function endpoint(raw){const s=String(raw||'').trim();if(!s)return '';let u;try{u=new URL(s)}catch{throw Error('Некорректный адрес сервиса.')}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Укажите HTTPS-адрес сервиса без ключей, паролей, параметров и фрагментов.');return u.href}
const ENDPOINT_KEY='ailam.events.image-endpoint.v1';
function readEndpoint(){try{return endpoint(localStorage.getItem(ENDPOINT_KEY))}catch{return ''}}
async function aiImage(url,prompt,signal){const dest=endpoint(url);if(!dest)throw Error('Сервис генерации ещё не подключён.');const r=await fetch(dest,{method:'POST',headers:{'Content-Type':'application/json','Accept':'image/png,image/jpeg,image/webp'},body:JSON.stringify({prompt,aspect_ratio:'16:9'}),credentials:'omit',redirect:'error',signal});if(!r.ok)throw Error('Сервис генерации вернул ошибку '+r.status+'.');if(Number(r.headers.get('content-length'))>MAX_FILE)throw Error('Сервис вернул слишком большое изображение.');return normalize(await r.blob())}
function mount(form,existing,guard=()=>true){
 if(!form||!form.querySelector('.ev-cover-editor'))return null;
 let cover=validCover(existing),busy=false,mode='',alive=true,request=0,controller=null;
 const q=id=>form.querySelector('#'+id),panel=q('ev-cover-tools'),preview=q('ev-cover-preview');
 const current=()=>alive&&form.isConnected&&guard();
 const message=(str,error=false)=>{const box=q('ev-cover-message');if(box){box.textContent=str;box.classList.toggle('error',error)}};
 function show(){preview.innerHTML=cover?imageMarkup(cover,'ev-cover-preview-img'):'<div class="ev-cover-empty"><span aria-hidden="true">▧</span><small>Добавить обложку</small></div>';q('ev-cover-download').hidden=!cover;q('ev-cover-remove').hidden=!cover}
 function set(c){if(!current())return;cover=validCover(c);show()}
 function setBusy(v){busy=v;form.querySelectorAll('.ev-cover-editor button,.ev-cover-editor input[type=file]').forEach(x=>{x.disabled=v});form.querySelectorAll('button[type=submit]').forEach(x=>x.disabled=v);if(!v&&q('ev-cover-generate'))q('ev-cover-generate').disabled=!readEndpoint()}
 async function run(task,source,success){if(!current()||busy)return;const ticket=++request;setBusy(true);message(source==='ai'?'Создаётся изображение…':'Подготовка обложки…');try{const data=await task();if(!current()||ticket!==request)return;if(!validData(data))throw Error('Некорректное изображение.');set({data,source});message(success)}catch(e){if(current()&&ticket===request)message(e.name==='AbortError'?'Генерация отменена или истекло время ожидания.':e.message||'Не удалось подготовить обложку.',true)}finally{if(alive&&ticket===request){setBusy(false);controller=null}}}
 function upload(source='upload'){if(current()){q('ev-cover-file').dataset.source=source;q('ev-cover-file').click()}}
 q('ev-cover-upload').onclick=()=>upload();
 q('ev-cover-file').onchange=e=>{const f=e.target.files?.[0],source=e.target.dataset.source==='ai'?'ai':'upload';e.target.value='';if(f)run(()=>normalize(f),source,'Обложка готова. Сохраните событие.')};
 q('ev-cover-remove').onclick=()=>{set(null);message('Обложка удалена из формы. Сохраните событие.')};
 q('ev-cover-download').onclick=()=>{if(!cover)return;const a=document.createElement('a');a.href=cover.data;a.download='ailam-event-cover.jpg';a.click()};
 function openTools(kind){
 if(!current()||busy)return;if(mode===kind&&!panel.hidden){panel.hidden=true;mode='';return}mode=kind;panel.hidden=false;message('');
 if(kind==='template'){
 panel.innerHTML=`<div class="ev-cover-tools-inner"><h4>Редактор афиши</h4><label class="ev-field"><span>Оформление</span><select id="ev-cover-theme">${option(themes)}</select></label><div class="ev-cover-swatches" aria-hidden="true">${Object.entries(themes).map(([k,t])=>`<span class="ev-cover-swatch" data-theme="${k}" style="background:${t.bg};border-color:${t.accent}"></span>`).join('')}</div><label class="ev-check"><input type="checkbox" id="ev-cover-details" checked> Дата, время и место из карточки</label><p class="ev-hint">Название и тип события берутся из формы. После изменения текста можно пересоздать афишу.</p><button type="button" class="button primary" id="ev-cover-make">Создать / обновить афишу</button></div>`;
 q('ev-cover-make').onclick=()=>run(()=>poster(eventFields(form),q('ev-cover-theme').value,q('ev-cover-details').checked),'template','Афиша создана. Сохраните событие.');
 }else{
 panel.innerHTML=`<div class="ev-cover-tools-inner"><h4>Создать обложку с ИИ</h4><label class="ev-field"><span>Стиль</span><select id="ev-cover-style">${option(styles)}</select></label><label class="ev-field"><span>Запрос для ИИ</span><textarea id="ev-cover-prompt" rows="5" maxlength="4000"></textarea></label><p class="ev-hint">Перед отправкой проверьте запрос: не включайте персональные данные учеников, сотрудников и родителей. Название и тип взяты из карточки; описание, место и аудитория не отправляются автоматически.</p><div class="ev-cover-ai-actions"><button type="button" class="button primary" id="ev-cover-chat">Сгенерировать в ChatGPT ↗</button><button type="button" class="button secondary" id="ev-cover-ai-upload">Загрузить результат</button><button type="button" class="button secondary" id="ev-cover-copy">Копировать запрос</button></div><details class="ev-cover-api"><summary>Генерация прямо в Айламе — подключение сервиса</summary><p class="ev-hint">Для встроенной генерации требуется серверный сервис. В публичной сборке он не подключён. Не вводите API-ключи в браузере. Подключайте только одобренный HTTPS-сервис.</p><label class="ev-field"><span>Адрес сервиса генерации</span><input type="url" id="ev-cover-endpoint" placeholder="https://ваш-сервис/..." autocomplete="off"></label><div class="ev-cover-ai-actions"><button type="button" class="button secondary" id="ev-cover-save-endpoint">Сохранить адрес</button><button type="button" class="button primary" id="ev-cover-generate">Сгенерировать здесь</button></div><p class="ev-hint" id="ev-cover-api-status"></p></details></div>`;
 const prompt=q('ev-cover-prompt'),style=q('ev-cover-style');prompt.value=promptFor(eventFields(form),style.value);style.onchange=()=>{prompt.value=promptFor(eventFields(form),style.value)};
 const copy=async()=>{if(!prompt.value.trim()){message('Введите запрос.',true);return false}try{await navigator.clipboard.writeText(prompt.value);message('Запрос скопирован.');return true}catch{prompt.focus();prompt.select();message('Выделен запрос. Скопируйте его вручную (Ctrl+C).');return false}};
 q('ev-cover-copy').onclick=copy;
 q('ev-cover-chat').onclick=()=>{if(!prompt.value.trim()){message('Введите запрос.',true);return}window.open('https://chatgpt.com/','_blank','noopener,noreferrer');copy().then(ok=>{if(current())message(ok?'В открывшемся ChatGPT вставьте запрос, создайте изображение и загрузите результат сюда.':'Скопируйте выделенный запрос, вставьте его в ChatGPT и затем загрузите изображение.')})};
 q('ev-cover-ai-upload').onclick=()=>upload('ai');
 q('ev-cover-endpoint').value=readEndpoint();
 function syncEndpoint(){const u=readEndpoint();q('ev-cover-generate').disabled=!u||busy;q('ev-cover-api-status').textContent=u?'Адрес сохранён. Работоспособность будет проверена при запросе.':'Сервис не подключён. Используйте ChatGPT и загрузку результата.'}
 syncEndpoint();
 q('ev-cover-save-endpoint').onclick=()=>{try{const u=endpoint(q('ev-cover-endpoint').value);if(u)localStorage.setItem(ENDPOINT_KEY,u);else localStorage.removeItem(ENDPOINT_KEY);syncEndpoint();message(u?'Адрес сохранён в этом браузере.':'Адрес удалён.')}catch(e){message(e.message||'Не удалось сохранить адрес.',true)}};
 q('ev-cover-generate').onclick=()=>{const u=readEndpoint(),p=prompt.value.trim();if(!u||!p){message('Подключите сервис и заполните запрос.',true);return}if(!confirm('Передать только текст запроса на '+new URL(u).origin+' для генерации изображения?'))return;
 controller=new AbortController();const signal=controller.signal;const timer=setTimeout(()=>controller?.abort(),120000);run(()=>aiImage(u,p,signal),'ai','Изображение создано. Сохраните событие.').finally(()=>clearTimeout(timer))};
 }
 }
 q('ev-cover-template').onclick=()=>openTools('template');q('ev-cover-ai').onclick=()=>openTools('ai');show();
 return {getCover(){if(busy)throw Error('Дождитесь подготовки обложки.');return validCover(cover)},dispose(){alive=false;request++;controller?.abort();controller=null}};
}
window.AilamEventCover={markup,imageMarkup,mount,validCover,promptFor,endpoint,wrap,poster};
})();
