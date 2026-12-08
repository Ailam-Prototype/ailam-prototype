(() => {
  'use strict';

  const ASSETS = 'ali-assets/';
  const root = document.documentElement;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const icon = name => '<img class="ali-icon" src="' + ASSETS + name + '.svg" alt="">';
  const navIcons = {
    overview: 'insertChart', passport: 'gridView', documents: 'moveToInbox', events: 'calendarMonth1',
    tasks: 'checklistRtl', worktasks: 'checkBox', messenger: 'forum', conferences: 'displayGroup',
    'lms-schedule': 'contract2', 'my-schedule': 'contract2', rankings: 'insertChart1'
  };
  let mountedSidebar;
  let scheduled = false;
  let collapsed = false;
  const dismissed = new Set();

  function makeButton(className, label, content) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = content;
    return button;
  }

  function buildSidebar(sidebar, actor) {
    const brand = sidebar.querySelector('.brand');
    const header = document.createElement('div');
    header.className = 'ali-brand-row';
    brand.before(header);
    brand.innerHTML = '<img src="' + ASSETS + 'wordmark.svg" alt="Айлам">';
    brand.title = 'Айлам';
    const fold = makeButton('ali-fold', 'Свернуть меню', icon('leftPanelClose'));
    fold.addEventListener('click', () => {
      if (matchMedia('(max-width: 980px)').matches) {
        sidebar.parentElement.querySelector('.mobile-toggle')?.click();
        return;
      }
      collapsed = !collapsed;
      updateFold();
    });
    header.append(brand, fold);
    updateFold();

    const organization = window.AilamPortal.D.orgs[actor.org];
    const context = sidebar.querySelector('.p-context-label');
    context.innerHTML = '<span class="ali-org-icon">' + icon('school') + '</span><span><strong>' +
      escape(organization?.short || organization?.name) + '</strong><small>' + escape(actor.title) + '</small></span>';
    context.title = [organization?.name, actor.title].filter(Boolean).join(' · ');

    const nav = sidebar.querySelector('nav');
    const quick = nav.querySelector('.p-nav-quick');
    if (quick) quick.insertAdjacentHTML('afterbegin', '<h2 class="p-nav-heading">Основные</h2>');
    const study = ['lms-schedule', 'rankings'].map(id => nav.querySelector('[data-view="' + id + '"]')).filter(Boolean);
    if (study.length) {
      const group = document.createElement('section');
      group.className = 'p-nav-group';
      group.innerHTML = '<h2 class="p-nav-heading">Обучение</h2><div class="p-nav-links"></div>';
      const original = nav.querySelector('[data-view="conferences"]')?.closest('.p-nav-group') || quick;
      if (original) original.after(group); else nav.append(group);
      for (const item of study) group.lastElementChild.append(item);
    }
    for (const link of nav.querySelectorAll('.nav-item')) {
      link.title = link.textContent.trim();
      const asset = navIcons[link.dataset.view];
      if (asset) link.querySelector('svg')?.replaceWith(newImage(asset));
    }
  }

  function newImage(asset) {
    const image = document.createElement('img');
    image.className = 'ali-icon';
    image.src = ASSETS + asset + '.svg';
    image.alt = '';
    return image;
  }

  function updateFold() {
    root.classList.toggle('ali-rail', collapsed);
    const fold = document.querySelector('.ali-fold');
    if (!fold) return;
    const mobile = matchMedia('(max-width: 980px)').matches;
    const label = mobile ? 'Закрыть меню' : collapsed ? 'Развернуть меню' : 'Свернуть меню';
    fold.title = label;
    fold.setAttribute('aria-label', label);
    fold.setAttribute('aria-expanded', String(mobile || !collapsed));
  }

  function buildHeader(header) {
    const crumbs = document.createElement('div');
    crumbs.className = 'ali-crumbs';
    crumbs.innerHTML = '<span>Платформа</span><span aria-hidden="true">›</span><strong></strong>';
    header.querySelector('.mobile-toggle').after(crumbs);
    const calendar = header.querySelector('[data-id="my-calendar"]');
    if (calendar) calendar.innerHTML = icon('calendarMonth');
    const bell = header.querySelector('[data-p="notifications"]');
    if (bell) bell.innerHTML = icon('notifications');
    header.querySelector('.p-search > svg')?.replaceWith(newImage('magnifyingGlass'));
    const input = header.querySelector('#p-global-search');
    if (input) input.placeholder = 'Поиск';
    const ai = makeButton('ali-ai-button', 'Открыть ИИ-помощник', icon('ailamAi2') + '<span>Ailam Ai</span>');
    ai.dataset.p = 'assistant-toggle';
    header.querySelector('.p-top-actions').append(ai);
  }

  function syncShell() {
    scheduled = false;
    const sidebar = document.querySelector('.p-sidebar');
    const actor = window.AilamPortal?.actor();
    if (!sidebar || !actor) return;
    const header = document.querySelector('.p-workspace .p-topbar');
    if (sidebar !== mountedSidebar && header) {
      mountedSidebar = sidebar;
      buildSidebar(sidebar, actor);
      buildHeader(header);
    }
    const crumb = header?.querySelector('.ali-crumbs strong');
    const text = sidebar.querySelector('.nav-item.active')?.textContent.trim() || document.title.replace(/^Айлам\s*[—·-]\s*/, '');
    if (crumb && crumb.textContent !== text) crumb.textContent = text;
    const assistant = header?.querySelector('.ali-ai-button');
    const expanded = !!document.querySelector('.p-assistant-panel');
    if (assistant) assistant.setAttribute('aria-expanded', String(expanded));
  }

  function schedule() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(syncShell);
    }
  }
  new MutationObserver(schedule).observe(document.body, {childList: true, subtree: true});
  matchMedia('(max-width: 980px)').addEventListener('change', updateFold);
  schedule();

  const display = (value, digits = 0) => Number(value).toLocaleString('ru-RU', {maximumFractionDigits: digits});
  const shortDate = date => date ? date.slice(0, 10).split('-').reverse().slice(0, 2).join('.') : '';
  const metrics = [
    ['Качество знаний', 'good', 'marks', 100, 'trophy', 'green'],
    ['Средний балл', 'sum', 'marks', 1, 'star', 'blue'],
    ['Общая посещаемость', 'present', 'known', 100, 'backpack', 'violet'],
    ['Общая успеваемость', 'passed', 'marks', 100, 'alarm', 'amber']
  ];

  function metricValue(rows, numerator, denominator, scale) {
    const total = rows.reduce((v, row) => v + row[denominator], 0);
    return total ? rows.reduce((v, row) => v + row[numerator], 0) / total * scale : null;
  }

  function sparkline(values, tone) {
    if (values.length < 2) return '';
    const low = Math.min(...values), high = Math.max(...values);
    const points = values.map((value, index) => [4 + 104 * index / (values.length - 1), high === low ? 38 : 56 - (value - low) * 43]);
    const line = points.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const [x, y] = points.at(-1);
    return '<svg class="ali-trend" aria-hidden="true" viewBox="0 0 114 64"><defs><linearGradient id="ali-fill-' + tone +
      '" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="4,64 ' + line + ' 108,64" fill="url(#ali-fill-' + tone + ')"/><polyline points="' + line +
      '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="' + x + '" cy="' + y + '" r="4" fill="currentColor"/></svg>';
  }

  function headlineMetrics(ratings, dates) {
    if (!ratings?.school.length) return '';
    const days = Object.keys(ratings.days).sort();
    return '<div class="ali-metrics">' + metrics.map(([label, a, b, scale, symbol, tone]) => {
      const value = metricValue(ratings.school, a, b, scale);
      const history = days.map(day => metricValue(ratings.days[day], a, b, scale)).filter(v => v !== null);
      const formatted = value === null ? '—' : display(value, scale === 1 ? 2 : 1) + (scale === 100 ? '%' : '');
      return '<button type="button" class="ali-metric ali-' + tone + '" data-mg="goto" data-mg-value="rankings"><span>' + label +
        '</span>' + icon(symbol) + '<strong>' + formatted + '</strong><small>' + (value === null ? 'Нет данных за период' : shortDate(dates.from) + ' — ' + shortDate(dates.to)) +
        '</small>' + sparkline(history, tone) + '</button>';
    }).join('') + '</div>';
  }

  function passportBanner(actor, org) {
    if (dismissed.has(actor.id + '|' + org)) return '';
    const percent = window.AilamPassport?.completion(org);
    const editable = window.AilamPreviewPermissions?.allowed('passport', 'edit') !== false && window.AilamPortal.canEdit(org);
    return '<section class="ali-banner"><div class="ali-banner-copy"><small>' + icon('logo') + 'Цифровой паспорт</small>' +
      '<h2>Вся управленческая картина — в одном месте</h2><p>Проверьте сведения об организации.</p>' +
      '<button type="button" data-mg="pass-org" data-mg-value="' + escape(org) + '">' + (editable ? 'Продолжить заполнение' : 'Открыть паспорт') + '</button></div>' +
      (percent == null ? '' : '<div class="ali-completion"><label>Заполнение паспорта <b>' + percent +
        '%</b></label><progress max="100" value="' + percent + '" aria-label="Заполнение паспорта"></progress></div>') +
      '<button class="ali-dismiss" type="button" data-ali-dismiss="' + escape(actor.id + '|' + org) + '" aria-label="Скрыть баннер">' + icon('x') + '</button></section>';
  }

  const counters = {
    passport: ['Цифровой паспорт', 'Полей не заполнено', 'person'],
    documents: ['Канцелярия', 'Письма в работе', 'mail'],
    assignments: ['Поручения', 'Поручения в работе', 'help'],
    tasks: ['Задачи', 'Задачи в работе', 'contract']
  };

  function workSummary(stats, events) {
    const countersHtml = stats.filter(([, , key]) => counters[key]).map(([, count, key]) => {
      const [title, caption, symbol] = counters[key];
      return '<button class="ali-counter" type="button" data-mg="dash-section" data-mg-value="' + key + '"><span>' +
        title + '</span>' + icon('arrowOutward') + '<strong>' + display(count) + '</strong><small>' + caption +
        '</small><i>' + icon(symbol) + '</i></button>';
    }).join('');
    const eventStat = stats.find(([, , key]) => key === 'events');
    const eventList = [...events].sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title, 'ru')).slice(0, 3);
    const eventsHtml = !eventStat ? '' : '<section class="ali-events"><button class="ali-events-head" type="button" data-mg="goto" data-mg-value="events"><b>' +
      display(eventStat[1]) + '</b><span>События<small>Предстоящие</small></span>' + icon('arrowOutward') + '</button>' +
      (eventList.length ? eventList.map(r => '<button class="ali-event" type="button" data-mg="record" data-mg-value="' + escape(r.key) + '"><i>' +
        icon('contract1') + '</i><span>' + escape(r.title) + '<small>' + escape(r.sub) + '</small></span><time>' +
        shortDate(r.due) + '</time></button>').join('') : '<p class="ali-empty">Предстоящих событий нет</p>') + '</section>';
    return countersHtml || eventsHtml ? '<div class="ali-summary"><div class="ali-counters">' + countersHtml + '</div>' + eventsHtml + '</div>' : '';
  }

  function dashboard({p, org, stats, ratings, dates, section, events}) {
    const firstName = (p.name || '').trim().split(/\s+/)[0];
    const heading = '<div class="ali-welcome"><div><small>Ваше рабочее пространство</small><h1>Добрый день' +
      (firstName ? ', ' + escape(firstName) : '') + '!</h1><p>Поручения, документы и события — всё перед вами.</p></div><button type="button" data-p="view" data-id="my-settings" title="Мои настройки" aria-label="Мои настройки">' +
      icon('gear') + '</button></div>';
    if (section !== 'all') return heading;
    return '<div class="ali-overview">' + heading + (stats.some(([, , k]) => k === 'passport') ? passportBanner(p, org) : '') +
      headlineMetrics(ratings, dates) + workSummary(stats, events) + '</div>';
  }

  document.addEventListener('click', e => {
    const button = e.target.closest?.('[data-ali-dismiss]');
    if (button) {
      dismissed.add(button.dataset.aliDismiss);
      button.closest('.ali-banner')?.remove();
    }
  });
  window.AilamAli = {dashboard};
})();
