(() => {
  'use strict';
  const root = document.documentElement;
  const desktop = matchMedia('(min-width: 981px)');
  let pending = false;
  let selectedCalendar = '';
  let openAgenda = false;

  // Only mirror categories exposed by the current organisation's real passport view.
  function updateCategories() {
    const source = document.querySelector('#main .pp-primary-tabs');
    const link = document.querySelector('.p-sidebar [data-view="passport"].active');
    let menu = document.querySelector('.ali-passport-nav');
    const enabled = desktop.matches && root.dataset.ailamTheme === 'ali' && source && link &&
      !link.hasAttribute('data-workspace-hidden') && !link.closest('[data-workspace-hidden]');

    if (!enabled) {
      source?.classList.remove('ali-in-sidebar');
      menu?.remove();
      return;
    }
    if (!menu || menu.previousElementSibling !== link) {
      menu?.remove();
      menu = document.createElement('div');
      menu.className = 'ali-passport-nav';
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', 'Разделы цифрового паспорта');
      menu.addEventListener('click', event => {
        const item = event.target.closest('button[data-section]');
        if (!item) return;
        const selector = '#main .pp-primary-tabs [data-pp-value="' + CSS.escape(item.dataset.section) + '"]';
        document.querySelector(selector)?.click();
      });
      link.after(menu);
    }

    const available = [...source.querySelectorAll('button[data-pp-value]')].filter(button =>
      !button.hidden && !button.matches('[data-workspace-action-denied], [data-workspace-patch-hidden]'));
    const signature = JSON.stringify(available.map(button => [button.dataset.ppValue, button.textContent.trim()]));
    if (menu.dataset.categories !== signature) {
      menu.dataset.categories = signature;
      menu.replaceChildren(...available.map(original => {
        const item = document.createElement('button');
        item.type = 'button';
        item.dataset.section = original.dataset.ppValue;
        item.textContent = original.textContent.trim();
        return item;
      }));
    }
    available.forEach((original, index) => {
      const item = menu.children[index];
      item.disabled = original.disabled;
      item.setAttribute('aria-pressed', String(original.getAttribute('aria-pressed') === 'true'));
    });
    source.classList.toggle('ali-in-sidebar', available.length > 0);
  }

  function updateCalendar() {
    const layout = document.querySelector('.ev-calendar-layout, .cf-month-layout');
    const kind = layout?.classList.contains('ev-calendar-layout') ? 'events' : layout ? 'conferences' : '';
    if (selectedCalendar !== kind) {
      selectedCalendar = kind;
      openAgenda = false;
    }
    if (!layout || root.dataset.ailamTheme !== 'ali') return;

    layout.dataset.aliAgenda = openAgenda ? 'open' : 'closed';
    const aside = layout.querySelector('.ev-agenda, .cf-day-agenda');
    if (!aside || aside.querySelector('.ali-agenda-close')) return;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ali-agenda-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Закрыть сведения за день');
    close.addEventListener('click', () => {
      openAgenda = false;
      layout.dataset.aliAgenda = 'closed';
      layout.querySelector('.selected .ev-day-number, .selected .cf-day-number')?.focus();
    });
    aside.querySelector('header')?.append(close);

    if (kind === 'events' && window.AilamEvents?.filtered) {
      const records = new Map(window.AilamEvents.filtered().map(event => [String(event.id), event.type]));
      for (const chip of layout.querySelectorAll('.ev-calendar-event:not(.cancelled)')) {
        const type = records.get(chip.dataset.eventId);
        if (type) chip.dataset.aliEventType = type;
      }
    }
  }

  // Open the day's existing agenda when the user selects a date or “more” on a full-width calendar.
  document.addEventListener('click', event => {
    if (!desktop.matches || root.dataset.ailamTheme !== 'ali') return;
    if (event.target.closest('[data-event-action="day"], [data-cc-cal="day"]')) {
      selectedCalendar = event.target.closest('[data-cc-cal]') ? 'conferences' : 'events';
      openAgenda = true;
      schedule();
    }
  }, true);

  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        updateCategories();
        updateCalendar();
        for (const button of document.querySelectorAll('#main > .p-heading .p-actions [data-cc]:not([title])')) {
          button.title = button.textContent.trim();
        }
      });
    }
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {childList: true, subtree: true, attributes: true,
    attributeFilter: ['data-workspace-hidden', 'data-workspace-action-denied', 'data-workspace-patch-hidden']});
  observer.observe(root, {attributes: true, attributeFilter: ['data-ailam-theme']});
  desktop.addEventListener('change', schedule);
  schedule();
})();
