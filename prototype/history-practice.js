(() => {
  'use strict';
  const {art,maps,units}=window.AilamHistoryAtlas;
  const types={portraits:'Портрет и картина',blanks:'Город на карте',point:'Отметка на карте'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const asset=key=>'lesson-art/'+encodeURIComponent(key)+'.webp';
  const external=(url,title)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`;
  function galleryImage(key) {
    const [title,artist,alt,file]=art[key];
    return `<figure><a class="ha-art-link" href="${asset(key)}" target="_blank" rel="noopener" aria-label="${esc('Открыть в полном размере: '+title)}"><img src="${asset(key)}" alt="${esc(alt)}" decoding="async"></a>
      <figcaption><strong>${esc(title)}</strong><span>${esc(artist)}</span>${external('https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file),'Источник изображения')}${key==='stalingrad-1943'?' · '+external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · уменьшенная копия':''}</figcaption></figure>`;
  }
  function mapMarkup(key,mode,task) {
    const map=maps[key],published=mode==='study';
    const position=(x,y)=>`left:${100*x/map.width}%;top:${100*y/map.height}%`;
    let marks='';
    if(mode==='blanks') {
      const blank=task.blanks[0];
      marks=`<label class="ha-blank" style="${position(...map.label)}"><input name="blank-${esc(blank.key)}" aria-label="${esc(blank.label)}" placeholder="Название города" maxlength="65" required autocomplete="off"></label>`;
    }
    if(mode==='point') {
      marks=map.places.map(([id,,x,y,description])=>
        `<label class="ha-point" style="${position(x,y)}"><input type="radio" name="answer" value="${id}" aria-label="Точка ${id}, ${esc(description)}" required></label>`
      ).join('');
    }
    const label=published?map.alt:map.alt+(mode==='point'?' Шесть мест обозначены пустыми кружками.':' Подпись центрального города закрыта полем ввода.');
    return `<figure class="ha-map"><div class="ha-map-scroll"><div class="ha-map-frame" style="aspect-ratio:${map.width}/${map.height}">
      <img src="${asset(map.file+(published?'-original':'-exercise'))}" alt="${esc(label)}">${marks}</div></div>
      <figcaption><button type="button" class="ha-zoom" aria-pressed="false">Увеличить карту</button><span>${esc(!published&&key==='central'?'Фрагмент губернской карты':map.title)} · ${esc(map.credit)} · ${external(map.url,'Источник')}</span></figcaption></figure>`;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('.ha-zoom');
    if(!button)return;
    const figure=button.closest('.ha-map'),scroller=figure.querySelector('.ha-map-scroll');
    const on=figure.classList.toggle('ha-zoomed');
    button.setAttribute('aria-pressed',String(on));
    button.textContent=on?'Уместить карту':'Увеличить карту';
    if(on)scroller.scrollTo((scroller.scrollWidth-scroller.clientWidth)/2,(scroller.scrollHeight-scroller.clientHeight)/2);
  });
  function supplement(b) {
    if(!Object.hasOwn(units,b.atlasUnit))return '';
    const u=units[b.atlasUnit];
    return `<div class="ha-reference">${u.art?`<div class="ha-gallery">${u.art.map(galleryImage).join('')}</div>`:''}
      ${u.map?`<details><summary>Посмотреть исходную карту с названиями</summary>${mapMarkup(u.map,'study')}</details>`:''}
      ${u.dates?`<table class="ha-dates"><caption>Хронология</caption><thead><tr><th scope="col">Дата</th><th scope="col">Событие</th></tr></thead><tbody>${u.dates.map(([date,event])=>`<tr><th scope="row">${esc(date)}</th><td>${esc(event)}</td></tr>`).join('')}</tbody></table>`:''}
      ${u.dateNote?`<p>${esc(u.dateNote)}</p>`:''}${u.source?`<p>${external(u.source[1],u.source[0])}</p>`:''}</div>`;
  }
  function portraitControls(task) {
    const targets=task.pairs.slice(2).concat(task.pairs.slice(0,2));
    const homes=task.pairs.map(p=>`<div class="ha-home" data-home="${esc(p.id)}">
      <button type="button" class="ha-card ha-person" data-person="${esc(p.id)}" draggable="true" aria-pressed="false">
        <img draggable="false" src="${asset(p.portrait)}" alt="${esc(art[p.portrait][2])}"><strong>${esc(p.left.text)}</strong>
      </button><span class="ha-place-label" aria-hidden="true">Портрет перенесён</span>
      <input type="hidden" name="match-${esc(p.id)}"></div>`).join('');
    const scenes=targets.map(p=>`<article class="ha-scene" data-scene="${esc(p.id)}">
      <button type="button" class="ha-card ha-target" data-painting="${esc(p.id)}" draggable="true" aria-pressed="false">
        <img draggable="false" src="${asset(p.painting)}" alt="${esc(art[p.painting][2])}">
        <strong>${esc(p.right.text)}</strong><small>${esc(art[p.painting][1])}</small></button>
      <div class="ha-pocket"><span>Поместить портрет</span></div></article>`).join('');
    const sources=task.pairs.flatMap(p=>[p.portrait,p.painting]).map(key=>{
      const [title,credit,,file]=art[key];
      return `<li>${esc(title)} · ${esc(credit)} · ${external('https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file),'Репродукция')}</li>`;
    }).join('');
    return `<div class="ha-pairing"><div class="ha-bank-heading"><h3>Портреты правителей</h3><button type="button" class="ha-release" disabled>Вернуть выбранный портрет</button></div>
      <div class="ha-bank">${homes}</div><h3>Картины о событиях</h3><div class="ha-targets">${scenes}</div>
      <p class="ha-live" role="status" aria-live="polite">Сопоставлено 0 из ${task.pairs.length}.</p>
      <details class="ha-sources"><summary>Авторы и источники изображений</summary><ul>${sources}</ul></details></div>`;
  }
  function bindPortraits(root,task,previous) {
    const bank=root.querySelector('.ha-pairing');
    if(!bank)return;
    const people=new Map([...bank.querySelectorAll('[data-person]')].map(el=>[el.dataset.person,el]));
    const homes=new Map([...bank.querySelectorAll('[data-home]')].map(el=>[el.dataset.home,el]));
    const fields=new Map(task.pairs.map(p=>[p.id,root.elements.namedItem('match-'+p.id)]));
    const scenes=new Map([...bank.querySelectorAll('[data-scene]')].map(el=>[el.dataset.scene,el]));
    const release=bank.querySelector('.ha-release'),live=bank.querySelector('.ha-live');
    let selected='',selectedScene='';
    function update(message='') {
      for(const [id,button] of people) {
        button.setAttribute('aria-pressed',String(selected===id));
        homes.get(id).classList.toggle('ha-vacant',!!fields.get(id).value);
      }
      for(const [id,scene] of scenes)scene.querySelector('.ha-target').setAttribute('aria-pressed',String(selectedScene===id));
      release.disabled=!selected||!fields.get(selected).value;
      const count=[...fields.values()].filter(input=>input.value).length;
      live.textContent=(message?message+' ':'')+'Сопоставлено '+count+' из '+fields.size+'.';
    }
    function move(id,to) {
      const field=fields.get(id),from=scenes.get(field.value);
      if(from)from.classList.remove('ha-filled');
      field.value=to;
      if(to){
        const scene=scenes.get(to);
        scene.querySelector('.ha-pocket').append(people.get(id));
        scene.classList.add('ha-filled');
      }else homes.get(id).prepend(people.get(id));
    }
    function choose(id) {
      selected=id;selectedScene='';
      update('Выбран портрет «'+people.get(id).querySelector('strong').textContent+'».');
    }
    function place(to) {
      if(!selected){update('Сначала выбери портрет.');return}
      const id=selected;
      for(const [other,field] of fields)if(to&&other!==id&&field.value===to)move(other,'');
      move(id,to);selected='';selectedScene='';
      update(to?'Портрет помещён к картине.':'Портрет возвращён в верхний ряд.');
      people.get(id).focus({preventScroll:true});
    }
    function chooseScene(id) {
      selected='';selectedScene=id;
      update('Выбрана картина «'+scenes.get(id).querySelector('strong').textContent+'». Выбери портрет.');
    }
    function pairFromScene(id) {
      const target=selectedScene;
      selected=id;place(target);
    }
    function dropZone(element,target) {
      element.addEventListener('dragover',e=>{if(selected){e.preventDefault();e.dataTransfer.dropEffect='move'}});
      element.addEventListener('drop',e=>{
        if(selected&&e.dataTransfer.getData('text/plain')===selected){e.preventDefault();place(target)}
      });
    }
    for(const [id,button] of people) {
      button.addEventListener('click',()=>{if(selectedScene)pairFromScene(id);else choose(id)});
      button.addEventListener('dragover',e=>{if(selectedScene){e.preventDefault();e.dataTransfer.dropEffect='move'}});
      button.addEventListener('drop',e=>{
        if(selectedScene&&e.dataTransfer.getData('text/plain')==='scene-'+selectedScene){e.preventDefault();e.stopPropagation();pairFromScene(id)}
      });
      button.addEventListener('dragstart',e=>{
        choose(id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id);
      });
    }
    for(const [id,scene] of scenes) {
      const painting=scene.querySelector('.ha-target');
      painting.addEventListener('click',()=>{if(selected)place(id);else chooseScene(id)});
      painting.addEventListener('dragstart',e=>{
        chooseScene(id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','scene-'+id);
      });
      scene.querySelector('.ha-pocket').addEventListener('click',e=>{if(!e.target.closest('[data-person]'))place(id)});
      dropZone(scene,id);
    }
    const upper=bank.querySelector('.ha-bank');
    upper.addEventListener('click',e=>{if(selected&&!e.target.closest('[data-person]'))place('')});
    dropZone(upper,'');release.addEventListener('click',()=>place(''));
    if(previous?.pairs)for(const [id,to] of Object.entries(previous.pairs))if(people.has(id)&&scenes.has(to))move(id,to);
    update();
  }
  function controls(task) {
    if(task.historyActivity==='portraits')return portraitControls(task);
    if(task.historyActivity==='blanks')return mapMarkup('central','blanks',task);
    if(task.historyActivity==='point')return mapMarkup('volga','point',task);
    return '';
  }
  function readBlanks(task,form) {
    return {blanks:Object.fromEntries(task.blanks.map(b=>[b.key,String(form.get('blank-'+b.key)||'').trim()]))};
  }
  function normalized(value,year) {
    const text=String(value??'').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ');
    return year?text.replace(/\s*г(?:од)?\.?$/,''):text;
  }
  function correctBlank(blank,answer) {
    return blank.accepted.some(x=>normalized(x,blank.year)===normalized(answer.blanks?.[blank.key],blank.year));
  }
  function blankPoints(task,answer) {
    if(task.blanks.some(b=>!String(answer.blanks?.[b.key]||'').trim()))throw Error('Впиши название города на карте.');
    return task.maxScore*task.blanks.filter(b=>correctBlank(b,answer)).length/task.blanks.length;
  }
  function feedback(task,attempt) {
    if(!types[task.historyActivity]||attempt?.status!=='checked'||attempt.score===task.maxScore)return '';
    if(task.historyActivity==='point')return 'Посмотри, где Волга сближается с большой излучиной Дона.';
    if(task.historyActivity==='blanks')return 'Вспомни, в каком городе на Волге весной 1612 года находился Совет всей земли.';
    const missed=task.pairs.filter(p=>attempt.answer.pairs[p.id]!==p.id).map(p=>p.left.text);
    return 'Проверь ещё раз: '+missed.join(', ')+'.';
  }
  window.AilamHistoryPractice={types,supplement,controls,bindPortraits,readBlanks,blankPoints,feedback};
})();
