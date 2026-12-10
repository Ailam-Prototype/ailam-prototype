(() => {
  'use strict';
  const {art,maps,units}=window.AilamHistoryAtlas;
  const types={portraits:'Портрет и картина',blanks:'Пропуски на карте',point:'Отметка на карте'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const asset=key=>'lesson-art/'+encodeURIComponent(key)+'.webp';
  const external=(url,title)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`;
  function galleryImage(key) {
    const [title,artist,alt,file]=art[key];
    return `<figure><a class="ha-art-link" href="${asset(key)}" target="_blank" rel="noopener" aria-label="${esc('Открыть в полном размере: '+title)}"><img src="${asset(key)}" alt="${esc(alt)}" decoding="async"></a>
      <figcaption><strong>${esc(title)}</strong><span>${esc(artist)}</span>${external('https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file),'Источник изображения')}${key==='stalingrad-1943'?' · '+external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · уменьшенная копия':''}</figcaption></figure>`;
  }
  function mapMarkup(key,mode,task) {
    const map=maps[key],[west,south,east,north]=map.bounds;
    const marks=map.places.map(([id,city,lon,lat,position],i)=>{
      const x=100*(lon-west)/(east-west),y=100*(north-lat)/(north-south);
      const style=`left:${x.toFixed(2)}%;top:${y.toFixed(2)}%`;
      if(mode==='point') return `<label class="ha-point" style="${style}"><input type="radio" name="answer" value="${id}" aria-label="Точка ${id}, ${position}" required><span aria-hidden="true">${id}</span></label>`;
      if(mode==='blanks') {
        const blank=task.blanks[i];
        return `<label class="ha-pin ha-blank" style="${style}"><b aria-hidden="true">${id}</b><input name="blank-${id}" aria-label="${id}. ${esc(blank.label)}, ${esc(position)}" placeholder="${blank.year?'Год':'Город'}" ${blank.year?'inputmode="numeric"':''} maxlength="${blank.year?12:65}" required autocomplete="off"></label>`;
      }
      return `<span class="ha-pin ha-named ${x>71?'ha-west':''}" style="${style}"><i></i><b>${esc(city)}</b></span>`;
    }).join('');
    const description=mode==='study'?'Учебная карта речной сети. '+map.places.map(([,city,,,pos])=>city+' — '+pos).join('. '):'Учебная карта рек с ориентацией на север. Положение каждой точки указано в описании её поля.';
    return `<figure class="ha-map ha-map-${key}"><div class="ha-map-frame" style="aspect-ratio:${map.width}/${map.height}">
      <img src="lesson-art/${map.file}.svg" alt="${esc(description)}">${marks}</div><figcaption>${esc(map.title)} · Современная речная сеть · ${external('https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/','Реки по данным Natural Earth')}</figcaption></figure>`;
  }
  function supplement(b) {
    if(!Object.hasOwn(units,b.atlasUnit))return '';
    const u=units[b.atlasUnit];
    return `<div class="ha-reference">${u.art?`<div class="ha-gallery">${u.art.map(galleryImage).join('')}</div>`:''}
      ${u.map?mapMarkup(u.map,'study'):''}
      ${u.dates?`<table class="ha-dates"><caption>Хронология</caption><thead><tr><th scope="col">Дата</th><th scope="col">Событие</th></tr></thead><tbody>${u.dates.map(([date,event])=>`<tr><th scope="row">${esc(date)}</th><td>${esc(event)}</td></tr>`).join('')}</tbody></table>`:''}
      ${u.dateNote?`<p>${esc(u.dateNote)}</p>`:''}${u.source?`<p>${external(u.source[1],u.source[0])}</p>`:''}</div>`;
  }
  function portraitControls(task) {
    // Display the two banks in different orders, including when revisiting a task.
    const targets=task.pairs.slice(1).concat(task.pairs[0]);
    return `<div class="ha-pairing"><h3>Портреты</h3><div class="ha-bank">${task.pairs.map(p=>`<button type="button" class="ha-card ha-person" data-person="${esc(p.id)}" draggable="true" aria-pressed="false"><img draggable="false" src="${asset(p.portrait)}" alt="${esc(art[p.portrait][2])}"><strong>${esc(p.left.text)}</strong><small>${esc(art[p.portrait][1])}</small></button><input type="hidden" name="match-${esc(p.id)}">`).join('')}</div>
      <h3>Картины</h3><div class="ha-targets">${targets.map(p=>`<button type="button" class="ha-card ha-target" data-painting="${esc(p.id)}"><img draggable="false" src="${asset(p.painting)}" alt="${esc(art[p.painting][2])}"><strong>${esc(p.right.text)}</strong><small>${esc(art[p.painting][1])}</small><span class="ha-slot">Поместить портрет</span></button>`).join('')}</div>
      <p class="ha-live" role="status" aria-live="polite">Сопоставлено 0 из ${task.pairs.length}.</p></div>`;
  }
  function bindPortraits(root,task) {
    let selected='';
    const bank=root.querySelector('.ha-pairing');
    if(!bank)return;
    const people=[...bank.querySelectorAll('[data-person]')],targets=[...bank.querySelectorAll('[data-painting]')];
    const fields=new Map(task.pairs.map(p=>[p.id,root.elements.namedItem('match-'+p.id)]));
    const names=new Map(task.pairs.map(p=>[p.id,p.left.text]));
    const live=bank.querySelector('.ha-live');
    function refresh(message) {
      for(const button of people){
        const id=button.dataset.person;
        button.setAttribute('aria-pressed',String(selected===id));
        button.classList.toggle('ha-assigned',!!fields.get(id).value);
      }
      for(const button of targets) {
        const placed=task.pairs.find(p=>fields.get(p.id).value===button.dataset.painting);
        const slot=button.querySelector('.ha-slot');
        slot.replaceChildren();
        if(placed){
          const img=new Image(); img.src=asset(placed.portrait); img.alt='';slot.append(img,document.createTextNode(placed.left.text));
        }else slot.textContent='Поместить портрет';
        button.classList.toggle('ha-filled',!!placed);
      }
      live.textContent=message+' Сопоставлено '+[...fields.values()].filter(input=>input.value).length+' из '+fields.size+'.';
    }
    function choose(id) {
      selected=id;
      refresh('Выбран портрет «'+names.get(id)+'». Теперь выбери картину.');
    }
    function place(button) {
      if(!fields.has(selected)){live.textContent='Сначала выбери портрет.';return}
      const target=button.dataset.painting;
      for(const input of fields.values())if(input.value===target)input.value='';
      fields.get(selected).value=target; const name=names.get(selected); selected='';
      refresh(name+' — '+button.querySelector('strong').textContent+'.');
    }
    for(const button of people) {
      button.addEventListener('click',()=>choose(button.dataset.person));
      button.addEventListener('dragstart',e=>{choose(button.dataset.person);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',selected)});
    }
    for(const button of targets) {
      button.addEventListener('click',()=>place(button));
      button.addEventListener('dragover',e=>{if(selected){e.preventDefault();e.dataTransfer.dropEffect='move'}});
      button.addEventListener('drop',e=>{if(selected&&e.dataTransfer.getData('text/plain')===selected){e.preventDefault();place(button)}});
    }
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
    if(task.blanks.some(b=>!String(answer.blanks?.[b.key]||'').trim()))throw Error('Заполни все три пропуска на карте.');
    return task.maxScore*task.blanks.filter(b=>correctBlank(b,answer)).length/task.blanks.length;
  }
  function feedback(task,attempt) {
    if(!types[task.historyActivity]||attempt?.status!=='checked'||attempt.score===task.maxScore)return '';
    if(task.historyActivity==='point')return 'Посмотри, где Волга сближается с большой излучиной Дона.';
    const missed=task.historyActivity==='blanks'?task.blanks.filter(b=>!correctBlank(b,attempt.answer)).map(b=>b.key):task.pairs.filter(p=>attempt.answer.pairs[p.id]!==p.id).map(p=>p.left.text);
    return 'Проверь ещё раз: '+missed.join(', ')+'.';
  }
  window.AilamHistoryPractice={types,supplement,controls,bindPortraits,readBlanks,blankPoints,feedback};
})();
