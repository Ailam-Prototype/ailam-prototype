(() => {
  'use strict';
  const P = AilamPortal,
    D = P.D,
    A = P.A,
    UI = AilamPortalUI,
    me = P.actor,
    K = 'ailam.ratings.14.2',
    copy = structuredClone,
    uid = () => crypto.randomUUID(),
    date = () => A.today(),
    now = () => new Date().toLocaleString('ru-RU'),
    types = ['Школы', 'Классы', 'Ученики', 'Учителя', 'Директора', 'Свой список'],
    metrics = [
      'Качество знаний',
      'Посещаемость',
      'Успеваемость',
      'Выполнение заданий',
      'Исполнение поручений',
      'Баллы комиссии',
    ],
    states = ['Черновик', 'Действует', 'Приостановлен', 'Завершён', 'Запланирован', 'Архив'],
    schools = ['1', '2', '3'],
    admins = ['rankadmin', 'rankuo', 'rankschool'],
    admin = () => admins.includes(me().id),
    teacher = () => me().role === 'teacher',
    student = () => P.student() || isParent(),
    can = (a) => window.AilamPreviewPermissions?.allowed('rankings', a) !== false,
    create = () => can('create') && (admin() || teacher()),
    own = (x) => x && can('edit') && (admin() || teacher()) && x.owner === me().id;
  for (let [id, org, name, title] of [
    ['rankadmin', 'ministry', 'Демо · Министерство', 'Администратор министерства'],
    ['rankuo', 'education', 'Демо · Управление', 'Администратор УО'],
    ['rankschool', '1', 'Демо · Школа', 'Администратор школы'],
  ])
    D.people[id] = { ...D.people[D.orgs[org].head], lead: false, role: 'admin', id, name, title, org };
  const $ = (q) => document.querySelector('#rr ' + q),
    e = (x) =>
      String(x ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      ),
    num = (x) => (x == null || !Number.isFinite(x) ? '—' : Number(x.toFixed(2)).toLocaleString('ru-RU')),
    round = (x) => Math.round((x + 1e-8) * 100) / 100,
    btn = (a, t, c = '', v = '') =>
      `<button type="button" class="${c}" data-r="${a}" data-v="${e(v)}">${t}</button>`,
    tag = (t, c = '') => `<span class="badge ${c}">${e(t)}</span>`,
    sm = (t) => '<small>' + e(t) + '</small>',
    box = (...s) => '<div class="stack">' + s.filter(Boolean).join('') + '</div>',
    card = (...s) => '<div class="card">' + box(...s) + '</div>',
    row = (...s) => '<div class="flex">' + s.filter(Boolean).join('') + '</div>',
    pair = (...s) => '<div class="pair">' + s.filter(Boolean).join('') + '</div>',
    grid = (...s) => '<div class="grid2">' + s.filter(Boolean).join('') + '</div>',
    info = (t) => '<div class="info">' + t + '</div>',
    input = (k, v = '', attr = '') => `<input data-f="${k}" value="${e(v)}" ${attr}>`,
    field = (t, x) => '<label>' + e(t) + x + '</label>',
    sel = (k, options, v) =>
      `<select data-f="${k}">${options
        .map((o) => {
          let [a, t] = Array.isArray(o) ? o : [o, o];
          return `<option value="${e(a)}" ${a == v ? 'selected' : ''}>${e(t)}</option>`;
        })
        .join('')}</select>`,
    tick = (k, t, on) =>
      `<label class="tick">${input(k, '', 'type="checkbox" ' + (on ? 'checked' : ''))}${e(t)}</label>`,
    table = (h, rows) =>
      '<div class="tbl"><table><thead><tr>' +
      h.map((a) => '<th data-rating-action>' + e(a) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.join('') +
      '</tbody></table></div>',
    tr = (cells, a = '', v = '', c = '') =>
      `<tr class="${c} ${a ? 'linkrow' : ''}" ${a ? 'tabindex="0" data-r="' + a + '" data-v="' + e(v) + '"' : ''}>${cells.map((x) => '<td>' + x + '</td>').join('')}</tr>`,
    stat = (a, v, b = '') => card(sm(a) + '<div class="num">' + e(v) + '</div>' + sm(b)),
    title = (n, t) => '<h2><span class="ic">' + n + '</span>' + t + '</h2>';
  const reg = window.Registry14,
    keys = ['quality', 'attendance', 'pass', 'tasks', 'orders', 'manual'],
    journalKeys = keys.slice(0, 3),
    native = ['1', '2', '3'],
    isParent = () => me()?.id === 'parent';
  const originalStudent = D.people['student-school'];
  D.people.parent = {
    ...originalStudent,
    role: 'parent',
    id: 'parent',
    title: 'Родитель',
    name: 'Демо · Родитель',
    studentId: originalStudent.studentId,
  };
  const allowBase = P.allowed;
  P.allowed = function (v) {
    return isParent() ? v === 'rankings' : allowBase.call(P, v);
  };
  const rawEnter = UI.enter;
  UI.enter = function (id, ...args) {
    if (id !== 'parent') return rawEnter.call(UI, id, ...args);
    window.AilamEntry.startV1(id, { view: 'rankings' });
  };
  const sourceName = (k) =>
    journalKeys.includes(k)
      ? 'Электронный журнал'
      : k === 'tasks'
        ? 'LMS · демо'
        : k === 'orders'
          ? 'Поручения · демо'
          : 'Ручной ввод';
  const definitions = [
    'Доля оценок 4 и 5 среди выставленных',
    'Доля посещённых занятий среди отмеченных',
    'Доля оценок от 3 до 5 среди выставленных',
    'Доля выполненных заданий',
    'Доля поручений, выполненных в срок',
    'Значения из Excel или ручной ввод',
  ];
  function metric(k, w = 100, manual = false) {
    let key = manual ? 'manual' : keys[k];
    return { id: uid(), key, name: metrics[k], min: 0, max: 100, w, dir: 1, source: sourceName(key) };
  }
  function people(t, actor = me()) {
    if (t === 5 || !actor) return [];
    let scope = new Set(reg.scope(actor));
    return reg.list(+t).filter((p) => scope.has(p.org) && (actor.role !== 'teacher' || reg.teacherCan(actor, p)));
  }
  const child = () => reg.get(me().studentId);
  const current = (p) =>
    student() ? p.id === me().studentId || p.id === child()?.classId : p.person === me().id || p.id === me().org;
  function fresh(t = teacher() ? 2 : 0) {
    let subject = teacher() ? reg.assignments(me())[0]?.subjectId || '' : '';
    return {
      id: uid(),
      owner: me().id,
      org: me().org,
      title: '',
      desc: '',
      type: t,
      people: people(t).filter((p) => !teacher() || reg.teacherCan(me(), p, subject)),
      start: A.yearNow() + '-09-01',
      end: A.yearNow() + 1 + '-05-31',
      period: 'Учебный год',
      publishFrom: '',
      publishTo: '',
      subject,
      status: 0,
      vis: 'Все участники',
      miss: 'Без места',
      tie: 'Одинаковое место',
      ms: [metric(t === 5 ? 5 : t === 4 ? 4 : 0)],
      values: {},
      history: [],
    };
  }
  const periodKey = (x) => [x.start, x.end, x.subject || ''].join('|');
  function markData(x) {
    x.dataPeriod = periodKey(x);
  }
  function snapshot(x) {
    return {
      at: x.at,
      ms: copy(x.ms),
      period: period(x),
      miss: x.miss,
      tie: x.tie,
      subject: x.subject,
      source: x.source,
      rows: calc(x).map(({ id, part, score, place, name, sub, vals }) => ({
        id,
        part,
        score,
        place,
        name,
        sub,
        vals,
      })),
    };
  }
  function track(x, old) {
    x.history = [snapshot(old), ...old.history].slice(0, 20);
  }
  let legacy = false,
    activeUser = '',
    db,
    filter,
    edit,
    id,
    panel,
    pid,
    work,
    imp,
    question,
    proposal,
    find = '',
    page = 0,
    hpage = 0,
    hs = 0,
    busy = false,
    loadError = '',
    storage,
    booting = false,
    changed = false;
  function reset() {
    legacy = false;
    find = '';
    page = 0;
    id = edit = panel = pid = imp = work = null;
    filter = { q: '', type: -1, status: -1 };
  }
  reset();
  function directoryStamp() {
    return native.map((o) => window.AilamPassport?.revision(o) || 0).join('|');
  }
  function seed() {
    const owner = D.people.rankadmin;
    let items = [
      [0, 'Образовательные результаты школ', [0, 1]],
      [1, 'Посещаемость классов', [1]],
      [2, 'Успеваемость · 7 А', [2]],
      [3, 'Работа с заданиями', [3]],
      [4, 'Исполнение поручений', [4]],
      [0, 'Качество знаний', [0]],
    ].map(([t, name, idx], i) => {
      let x = fresh(t);
      x.subject = '';
      x.people = people(t, owner).filter((p) => t !== 2 || p.classId === '1-class-0');
      x.owner = owner.id;
      x.org = 'ministry';
      x.id = 'demo' + i;
      x.title = name;
      x.status = 1;
      x.at = 'Предыдущий расчёт';
      x.ms = idx.map((k, j) => metric(k, idx.length > 1 ? [60, 40][j] : 100));
      let stop = A.plus(date(), -1);
      fill(x, stop);
      x.source = 'Пример · демонстрационные данные';
      x.history = [snapshot(x)];
      fill(x, date());
      x.source = 'Пример · демонстрационные данные';
      x.at = now();
      x.day = date();
      return x;
    });
    return { items, fav: {}, rev: 0 };
  }
  function migrate() {
    let data = seed(),
      old = JSON.parse(localStorage.getItem(K) || 'null');
    if (!old?.items) return data;
    data.fav = old.fav || {};
    for (let x of old.items) {
      if (
        /^demo[0-5]$/.test(x.id) &&
        x.history?.length === 1 &&
        x.source === 'Демонстрационные данные' &&
        x.status === 1
      )
        continue;
      data.items = data.items.filter((y) => y.id !== x.id);
      for (let m of x.ms) {
        m.id = uid();
        m.source = 'Перенесено из 1.4';
        m.key = 'manual';
      }
      for (let p of x.people)
        x.values[p.id] = Object.fromEntries(x.ms.map((m) => [m.id, x.values[p.id]?.[m.name] ?? null]));
      markData(x);
      data.items.unshift(x);
    }
    data.items = data.items.filter((x) => !/^demo[0-5]$/.test(x.id) || old.items.some((y) => y.id === x.id));
    return data;
  }
  function boot() {
    if (booting || db || loadError) return;
    booting = true;
    const fail = () => {
      booting = false;
      loadError = 'Нет доступа к локальному хранилищу. Разрешите хранение данных сайта и обновите страницу.';
      paint();
    };
    let r;
    try {
      r = indexedDB.open('ailam.ratings.14.registry', 1);
    } catch {
      return fail();
    }
    r.onupgradeneeded = () => r.result.createObjectStore('records');
    r.onerror = fail;
    r.onsuccess = () => {
      storage = r.result;
      let tx = storage.transaction('records', 'readwrite'),
        st = tx.objectStore('records'),
        req = st.get('db');
      req.onsuccess = () => {
        try {
          db = req.result || migrate();
          if (!req.result) st.put(db, 'db');
        } catch (err) {
          console.error(err);
          tx.abort();
        }
      };
      tx.onabort = () => {
        db = null;
        fail();
      };
      tx.oncomplete = () => {
        booting = false;
        changed = false;
        paint();
        scheduleRefresh();
      };
    };
  }
  const updates = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ailam-ratings-14') : null;
  if (updates)
    updates.onmessage = () => {
      if (edit || panel || busy) {
        changed = true;
        return;
      }
      db = null;
      if (document.querySelector('#rr')) paint();
    };
  function store(next) {
    return new Promise((ok, no) => {
      let tx = storage.transaction('records', 'readwrite'),
        st = tx.objectStore('records'),
        req = st.get('db'),
        conflict = false;
      req.onsuccess = () => {
        if (req.result.rev !== db.rev) {
          conflict = changed = true;
          tx.abort();
          return;
        }
        next.rev = db.rev + 1;
        st.put(next, 'db');
      };
      tx.oncomplete = () => {
        db = next;
        updates?.postMessage(next.rev);
        ok();
      };
      tx.onabort = () =>
        no(
          Error(
            conflict
              ? 'Есть изменения в другой вкладке. Ваши правки не записаны. Обновите страницу и повторите.'
              : 'Хранилище недоступно или переполнено. Изменения не записаны.',
          ),
        );
    });
  }
  const isAuthor = (x) => x?.owner === me().id;
  const leader = () =>
    admin() || ['minister', 'school-director', 'education-head', 'school-deputy', 'deputy'].includes(me().role);
  function lifecycle(x) {
    if ([0, 3, 5].includes(x.status)) return x.status;
    if (x.publishTo && x.publishTo < date()) return 3;
    if (x.status === 2) return 2;
    return (x.publishFrom || x.start) > date() ? 4 : 1;
  }
  function visible(x) {
    if (!can('view')) return false;
    if (isAuthor(x)) return true;
    if ([0, 4].includes(lifecycle(x)) || x.type === 5) return false;
    if (student() || x.vis === 'Только свой результат' || !leader()) return x.people.some(current);
    let scope = reg.scope(me());
    return x.people.some((p) => scope.includes(p.org));
  }
  function shown(x) {
    if (!visible(x)) return [];
    let rows = calc(x),
      scope = reg.scope(me());
    if (isAuthor(x)) return rows;
    if (isParent() || x.vis === 'Только свой результат' || (!leader() && !student() && x.type !== 0))
      return rows.filter(current);
    if (student()) return rows;
    return rows.filter((p) => scope.includes(p.org));
  }
  const get = () => db.items.find((x) => x.id === id && visible(x)),
    fav = () => db.fav[me().id] || [],
    star = (x) => btn('fav', fav().includes(x.id) ? '★' : '☆', 'bare star', x.id),
    status = (x) => tag(states[lifecycle(x)], lifecycle(x) === 1 ? 'good' : ''),
    pretty = (d) => d?.split('-').reverse().join('.') || '—',
    period = (x) => x.period + ' · ' + pretty(x.start) + (x.end ? ' – ' + pretty(x.end) : '');
  const label = (p, i) =>
    isParent()
      ? p.name
      : student()
        ? current(p)
          ? p.classId
            ? 'Вы'
            : 'Ваш класс'
          : 'Участник ' + (i + 1)
        : p.name;
  const origin = (x) => [...new Set(x.ms.map((m) => m.source || sourceName(m.key)))].join(', ');
  function fill(x, day = date(), journal = null) {
    let stop = x.end && x.end < day ? x.end : day;
    for (let p of x.people) {
      let obj = (x.values[p.id] ??= {});
      for (let m of x.ms) {
        if (m.key === 'manual') continue;
        let rec = journal?.get(p.id);
        obj[m.id] =
          rec && journalKeys.includes(m.key) ? rec[m.key] : reg.metric(p, x.type, m.key, x.start, stop, x.subject);
      }
    }
    x.source = origin(x);
    x.day = day;
  }
  const calendarYear = (x) => Number(x.start.slice(0, 4)) - (x.start.slice(5, 7) < '09' ? 1 : 0);
  function signature(x) {
    let y = calendarYear(x);
    return native
      .map((o) =>
        ['lessons', 'calendar']
          .map((k) => {
            try {
              return JSON.parse(localStorage.getItem('ailam.school-' + k + '.v1.' + o + '.' + y))?.revision || 0;
            } catch {
              return 0;
            }
          })
          .join(':'),
      )
      .join('|');
  }
  const journalCache = new Map();
  function readJournal(x) {
    let year = calendarYear(x),
      all = new Map(),
      owner = D.people[x.owner] || me(),
      scope = reg.scope(owner),
      sig = signature(x);
    if (!x.start || year < 2020 || year > 2040 || (x.end && x.end > year + 1 + '-08-31'))
      throw Error('Для журнала выберите даты одного учебного года.');
    for (let org of native.filter((o) => scope.includes(o) && x.people.some((p) => p.org === o && !p.synthetic))) {
      let stamp = [
        org,
        year,
        x.type,
        periodKey(x),
        sig,
        date(),
        directoryStamp(),
        owner.role === 'teacher' ? owner.id : '',
      ].join('/');
      let cache = journalCache.get(stamp);
      if (!cache) {
        let by = new Map(
            reg
              .list(x.type)
              .filter((p) => p.org === org && !p.synthetic)
              .map((p) => [p.id, []]),
          ),
          data = A.read(org, year),
          today = date();
        for (let l of P.lessons(org, year)) {
          if (
            l.date < x.start ||
            l.date > (x.end || today) ||
            l.date > today ||
            (l.date === today && !A.past(l)) ||
            (x.subject && l.subjectId !== x.subject)
          )
            continue;
          let report = A.report(l, data);
          if (!report.conducted) continue;
          for (let r of report.rows) {
            let key = [org, l.classId, r.id, l.teacherId][x.type];
            by.get(key)?.push({ ...r, lesson: l, conducted: true });
          }
        }
        cache = new Map();
        for (let [key, rows] of by) {
          let m = AilamSchoolRecords.metrics(rows);
          cache.set(key, { quality: m.quality, pass: m.pass, attendance: m.attendance });
        }
        if (journalCache.size > 20) journalCache.clear();
        journalCache.set(stamp, cache);
      }
      for (let [key, val] of cache) all.set(key, val);
    }
    x.revJournal = sig;
    return all;
  }
  function refresh(x) {
    delete x.reviewRoster;
    x.directoryRev = directoryStamp();
    delete x.revJournal;
    const live = x.type < 5 && x.ms.some((m) => journalKeys.includes(m.key));
    if (live && x.start > date()) {
      fill(x);
      return;
    }
    let recent = live ? readJournal(x) : null;
    fill(x, date(), recent);
    x.source =
      origin(x) +
      (live
        ? x.people.some((p) => p.synthetic)
          ? ' · для добавленных школ используются демоданные'
          : ' · данные прототипа'
        : '');
  }
  function staleManual(x) {
    return (
      x.dataPeriod &&
      periodKey(x) !== x.dataPeriod &&
      x.ms.some((m) => m.key === 'manual' && x.people.some((p) => x.values[p.id]?.[m.id] != null))
    );
  }
  function validate(x, full = true) {
    if (
      !x.ms.length ||
      x.ms.some(
        (m) =>
          !m.name.trim() ||
          !Number.isFinite(m.w) ||
          m.w <= 0 ||
          !Number.isFinite(m.min) ||
          !Number.isFinite(m.max) ||
          m.min >= m.max,
      ) ||
      new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length
    )
      throw Error(
        'Проверьте названия, веса и диапазоны. Показатели должны быть уникальными, вес положительным, минимум ниже максимума.',
      );
    if (!full) return;
    if (!x.title.trim() || !x.people.length || !x.start || (x.end && x.end < x.start))
      throw Error('Укажите название, участников и корректные даты.');
    if (x.publishTo && x.publishTo < (x.publishFrom || x.start))
      throw Error('Дата снятия с публикации раньше начала показа.');
    if (round(x.ms.reduce((s, m) => s + m.w, 0)) !== 100) throw Error('Сумма весов должна быть равна 100%.');
    for (let p of x.people)
      for (let m of x.ms) {
        let v = x.values[p.id]?.[m.id];
        if (v != null && (!Number.isFinite(v) || v < m.min || v > m.max))
          throw Error(p.name + ' · ' + m.name + ' вне диапазона ' + m.min + '…' + m.max);
      }
    if (x.start > date() && x.ms.some((m) => m.key !== 'manual')) return;
    if (!x.people.some((p) => x.ms.some((m) => x.values[p.id]?.[m.id] != null)) || !calc(x).some((p) => p.place))
      throw Error('Нет результатов. Заполните данные участников или измените правило пропусков.');
  }
  function checkScope(x) {
    if (!own(x)) throw Error('Нет права на изменение.');
    if (x.type !== 5) {
      let ids = new Set(
        people(x.type)
          .filter((p) => !teacher() || reg.teacherCan(me(), p, x.subject))
          .map((p) => p.id),
      );
      if (x.people.some((p) => !ids.has(p.id)))
        throw Error('Состав выходит за пределы ваших полномочий. Выберите участников заново.');
    }
    if (teacher() && (![1, 2].includes(x.type) || !reg.assignments(me()).some((a) => a.subjectId === x.subject)))
      throw Error('Выберите свой предмет и класс.');
  }
  async function save(x, s, record = true) {
    let old = db.items.find((a) => a.id === x.id);
    if (!own(x) || (old && !own(old))) throw Error('Недостаточно прав');
    if (!x.title.trim()) throw Error('Введите название рейтинга');
    if (s === 0 && x.ms.some((m) => ![m.min, m.max, m.w].every(Number.isFinite)))
      throw Error('Заполните числовые поля показателей.');
    if (record && s !== 0) {
      checkScope(x);
      validate(x);
    }
    if (old && old.status && record) track(x, old);
    x.status = s;
    x.status = lifecycle(x);
    if (record || s === 1) {
      x.at = now();
      x.day = date();
    }
    let next = { ...db, items: [x, ...db.items.filter((a) => a.id !== x.id)] };
    await store(next);
    id = x.id;
    edit = panel = null;
    find = '';
    page = 0;
    toast('Рейтинг сохранён');
  }
  let lastViewDay = date();
  function scheduleRefresh() {
    setTimeout(autoUpdate, 100);
  }
  async function autoUpdate() {
    if (!db || busy || edit || panel || !document.querySelector('#rr') || changed) return;
    let today = date();
    if (lastViewDay !== today) {
      lastViewDay = today;
      paint();
    }
    let pending = db.items.filter(
      (x) =>
        own(x) &&
        (lifecycle(x) !== x.status ||
          (x.status === 1 &&
            !x.reviewRoster &&
            ((x.day !== today && x.ms.some((m) => m.key !== 'manual') && (!x.end || x.day < x.end)) ||
              (x.revJournal && x.revJournal !== signature(x)) ||
              (x.dynamic && x.directoryRev !== directoryStamp())))),
    );
    if (!pending.length) return;
    busy = true;
    try {
      let next = { ...db, items: [...db.items] },
        dirty = false;
      for (let old of pending) {
        let x = copy(old);
        x.status = lifecycle(x);
        if (x.status === 1) {
          if (!isAuthor(x)) continue;
          if (x.dynamic) {
            let roster = resolveRoster(x);
            if (roster.map((p) => p.id).join('|') !== x.people.map((p) => p.id).join('|')) {
              if (isAuthor(x) && !old.reviewRoster) {
                x.reviewRoster = true;
                next.items[next.items.indexOf(old)] = x;
                dirty = true;
              }
              continue;
            }
            x.people = roster;
          }
          refresh(x);
          track(x, old);
          x.at = now();
        }
        next.items[next.items.indexOf(old)] = x;
        dirty = true;
      }
      if (dirty) {
        await store(next);
        paint();
      }
    } catch (err) {
      error(err);
    } finally {
      busy = false;
    }
  }
  setInterval(autoUpdate, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleRefresh();
  });

  function calc(x) {
    let rows = x.people.map((p) => {
      let vals = x.ms.map((m) => x.values[p.id]?.[m.id] ?? null),
        part = vals.map((v, j) => {
          let m = x.ms[j];
          return v == null ? null : round((m.w * (m.dir == 1 ? v - m.min : m.max - v)) / (m.max - m.min));
        }),
        score =
          part.includes(null) && x.miss === 'Без места' ? null : round(part.reduce((a, b) => a + (b || 0), 0));
      return { ...p, vals, part, score };
    });
    rows.sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        (x.tie === 'Первый показатель' ? (b.part[0] ?? -1) - (a.part[0] ?? -1) : 0) ||
        a.name.localeCompare(b.name, 'ru'),
    );
    rows.forEach((p, i) => {
      let q = rows[i - 1];
      p.place =
        p.score == null ? null : q && p.score === q.score && x.tie === 'Одинаковое место' ? q.place : i + 1;
    });
    return rows;
  }
  function prev(x, p) {
    return x.history[0]?.rows.find((r) => r.id === p.id);
  }
  function delta(x, p) {
    let q = prev(x, p);
    if (!p.place || !q?.place || p.place === q.place) return '—';
    return p.place < q.place
      ? '<b class="good">↑ ' + (q.place - p.place) + '</b>'
      : '<b class="bad">↓ ' + (p.place - q.place) + '</b>';
  }
  const norm = (v) =>
      String(v ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' '),
    value = (v) =>
      v == null || String(v).trim() === '' ? null : Number(String(v).trim().replace(',', '.').replace(/%$/, ''));
  function equal(x) {
    let v = Math.floor(10000 / x.ms.length) / 100;
    x.ms.forEach((m, j) => (m.w = j === 0 ? round(100 - v * (x.ms.length - 1)) : v));
  }
  function updatePeriod(x) {
    let y = A.yearNow(),
      i = ['Учебный год', 'I четверть', 'II четверть', 'III четверть', 'IV четверть'].indexOf(x.period);
    if (i >= 0) {
      x.start = (i >= 3 ? y + 1 : y) + '-' + ['09-01', '09-01', '11-01', '01-01', '04-01'][i];
      x.end = (i === 1 || i === 2 ? y : y + 1) + '-' + ['05-31', '10-31', '12-31', '03-31', '05-31'][i];
    }
  }
  // Fixed membership stores the selected roster. Dynamic membership stores a scoped rule and exclusions.
  const pickerFields = [
    ['uoId', 'district', 'town', 'schoolType'],
    ['uoId', 'org', 'grade', 'className'],
    ['uoId', 'org', 'grade', 'className'],
    ['uoId', 'org', 'subject', 'category'],
    ['uoId', 'district', 'town', 'org'],
    [],
  ];
  const pickerNames = {
    uoId: 'Управление образования',
    district: 'Район',
    town: 'Населённый пункт',
    schoolType: 'Тип организации',
    org: 'Школа',
    grade: 'Параллель',
    className: 'Класс',
    subject: 'Предмет',
    category: 'Категория',
  };
  const pickerLabels = { uoId: 'uo', org: 'school' };
  const pickerPageSize = 50;
  const pickerNorm = (v) =>
    String(v ?? '')
      .trim()
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ');
  function pickerMatch(p, filters) {
    for (const [k, v] of Object.entries(filters || {})) {
      if (!v) continue;
      if (k === 'subject' && Array.isArray(p.subjects)) {
        if (!p.subjects.includes(v)) return false;
      } else if (String(p[k] ?? '') !== String(v)) return false;
    }
    return true;
  }
  function resolveRoster(x) {
    if (!x.dynamic || x.type === 5 || [3, 5].includes(x.status)) return x.people;
    const actor = D.people[x.owner];
    if (!actor) return [];
    const { filters = {}, exclude = [] } = x.selection || {},
      excluded = new Set(exclude);
    return people(x.type, actor).filter(
      (p) =>
        (actor.role !== 'teacher' || reg.teacherCan(actor, p, x.subject)) &&
        !excluded.has(p.id) &&
        pickerMatch(p, filters),
    );
  }
  function pickerRefresh() {
    const w = work;
    w.matches = w.all.filter((p) => pickerMatch(p, w.filters));
    if (w.dynamic) w.ids = new Set(w.matches.filter((p) => !w.exclude.has(p.id)).map((p) => p.id));
    const terms = pickerNorm(w.search).split(' ').filter(Boolean);
    w.visible = w.matches.filter(
      (p) => (!w.selectedOnly || w.ids.has(p.id)) && terms.every((word) => w.searchKeys.get(p.id).includes(word)),
    );
    w.pages = Math.max(1, Math.ceil(w.visible.length / pickerPageSize));
    w.page = Math.max(0, Math.min(w.page, w.pages - 1));
  }
  function pickerIndex(p, i) {
    work.index.set(p.id, i);
    work.searchKeys.set(
      p.id,
      pickerNorm([p.id, p.name, p.sub, p.school, p.uo, p.className, p.subject, p.town].filter(Boolean).join(' ')),
    );
  }
  function pickerChange(p, on) {
    const w = work;
    if (on) w.ids.add(p.id);
    else w.ids.delete(p.id);
    if (w.dynamic) {
      if (on) w.exclude.delete(p.id);
      else w.exclude.add(p.id);
    }
  }
  function pickerOptions(k) {
    const w = work,
      options = new Map(),
      before = {};
    for (const key of pickerFields[edit.type]) {
      if (key === k) break;
      if (w.filters[key]) before[key] = w.filters[key];
    }
    for (const p of w.all) {
      if (!pickerMatch(p, before)) continue;
      if (k === 'subject' && Array.isArray(p.subjects)) {
        for (const s of p.subjects) options.set(s, s);
        continue;
      }
      const value = String(p[k] ?? '');
      if (value) options.set(value, String(p[pickerLabels[k]] || value));
    }
    if (w.filters[k] && !options.has(w.filters[k])) options.set(w.filters[k], w.filters[k] + ' · нет в реестре');
    const pairs = Array.from(options).sort((a, b) => a[1].localeCompare(b[1], 'ru', { numeric: true }));
    return field(pickerNames[k], sel('pick-' + k, [['', 'Все'], ...pairs], w.filters[k] || ''));
  }
  function pickerRow(p) {
    const w = work,
      i = w.index.get(p.id);
    const details = [
      [p.uo, p.town, p.schoolType],
      [p.school, p.town],
      [p.school, p.className, p.town],
      [p.school, p.subject, p.category],
      [p.school, p.town, p.uo],
      [],
    ][edit.type].filter(Boolean);
    return (
      '<label class="rowline rr-picker-line">' +
      input('p' + i, '', 'type="checkbox" ' + (w.ids.has(p.id) ? 'checked' : '')) +
      '<span><b>' +
      e(p.name) +
      '</b>' +
      sm(details.join(' · ') || p.sub || 'Свой список') +
      '</span>' +
      '<span class="rr-picker-id">ID ' +
      e(p.id) +
      '</span></label>'
    );
  }
  function pickerList() {
    const w = work,
      start = w.page * pickerPageSize,
      end = Math.min(start + pickerPageSize, w.visible.length);
    const items = w.visible.slice(start, end);
    const range = w.visible.length ? start + 1 + '–' + end + ' из ' + w.visible.length : 'Не найдено';
    let empty = 'По этим условиям никого не найдено.';
    if (!w.all.length)
      empty =
        edit.type === 5
          ? 'Добавьте первого участника в свой список.'
          : 'Для вашего профиля нет доступных участников.';
    else if (w.selectedOnly && !w.ids.size)
      empty = 'Выбор пуст. Снимите отметку «Только выбранные», чтобы вернуться к списку.';
    const pages =
      w.pages > 1
        ? row(
            w.page ? btn('pick-page', '← Назад', '', w.page - 1) : '',
            sel(
              'pick-page',
              Array.from({ length: w.pages }, (_, i) => [i, 'Стр. ' + (i + 1)]),
              w.page,
            ),
            w.page + 1 < w.pages ? btn('pick-page', 'Далее →', '', w.page + 1) : '',
          )
        : '';
    return (
      '<div class="rr-picker-result">' +
      pair(
        row(
          btn('all', 'Выбрать найденных · ' + w.visible.length),
          !w.dynamic && w.visible.length && w.visible.length < w.all.length
            ? btn('pick-only', 'Оставить только найденных', 'chosen')
            : '',
          btn('none', 'Снять выбор', 'bare'),
        ),
        tick('pick-selected', 'Только выбранные', w.selectedOnly),
      ) +
      '<div class="choices">' +
      (items.length ? items.map(pickerRow).join('') : info(empty)) +
      '</div>' +
      pair(sm(range), pages) +
      '</div>'
    );
  }
  function pickerFooter() {
    const w = work;
    const summary = w.dynamic
      ? 'По правилу ' + w.matches.length + ' · исключено ' + (w.matches.length - w.ids.size)
      : 'Доступно ' + w.all.length;
    return (
      '<div class="rr-picker-foot">' +
      pair(
        '<div aria-live="polite"><b>Выбрано · ' + w.ids.size + '</b>' + sm(summary) + '</div>',
        row(
          !w.dynamic
            ? btn('pick-clear', 'Очистить выбор', 'bare')
            : btn('pick-restore', 'Снять исключения', 'bare'),
          btn('choose', 'Применить выбор', 'primary'),
        ),
      ) +
      '</div>'
    );
  }
  function pickerUI() {
    const w = work,
      custom = edit.type === 5;
    const controls = custom
      ? row(
          input(
            'custom',
            w.custom || '',
            'placeholder="Имя или организация" maxlength="160" aria-label="Имя или организация"',
          ),
          btn('addperson', '＋ Добавить'),
        )
      : box(
          pair(
            row(
              btn('pick-fixed', 'Фиксированный', w.dynamic ? '' : 'chosen'),
              btn('pick-dynamic', 'Динамический', w.dynamic ? 'chosen' : ''),
            ),
            tag(types[edit.type] + ' · ' + w.all.length),
          ),
          sm(
            w.dynamic
              ? 'Состав обновляется по фильтрам при пересчёте. Снимите галочку, чтобы исключить участника. Поиск только помогает найти строку.'
              : 'Состав фиксируется при сохранении. Фильтры и поиск сужают список без изменения выбора.',
          ),
          '<div class="rr-picker-fields">' + pickerFields[edit.type].map(pickerOptions).join('') + '</div>',
        );
    const search = row(
      input(
        'seek',
        w.search,
        'type="search" placeholder="Поиск по названию, ФИО или ID" aria-label="Найти участника"',
      ),
      btn('pick-reset', 'Сбросить фильтры', 'bare'),
    );
    return '<div class="rr-picker">' + controls + search + pickerList() + pickerFooter() + '</div>';
  }
  function pickerRedraw(keepPosition = false) {
    const el = $('.rr-picker'),
      scroller = $('.rr-picker .choices');
    if (!el) return;
    const active = document.activeElement,
      drawer = el.closest('.drawer');
    const scroll = drawer?.scrollTop || 0,
      listTop = scroller?.scrollTop || 0;
    const key = active?.dataset?.f,
      offset = key === 'seek' ? active.selectionStart : null;
    el.outerHTML = pickerUI();
    if (key) {
      const next = Array.from($('.rr-picker').querySelectorAll('[data-f]')).find((el) => el.dataset.f === key);
      if (next) {
        next.focus({ preventScroll: true });
        if (offset != null) next.setSelectionRange(offset, offset);
      }
    }
    if (drawer) drawer.scrollTop = scroll;
    if (keepPosition) $('.rr-picker .choices').scrollTop = listTop;
  }
  function pickerAct(a, v) {
    if (a === 'people') {
      const all =
        edit.type === 5
          ? copy(edit.people)
          : people(edit.type).filter((p) => !teacher() || reg.teacherCan(me(), p, edit.subject));
      const dynamic = edit.type !== 5 && !!edit.dynamic;
      work = {
        all,
        dynamic,
        index: new Map(),
        searchKeys: new Map(),
        page: 0,
        search: '',
        custom: '',
        selectedOnly: false,
        filters: dynamic ? copy(edit.selection?.filters || {}) : {},
        exclude: new Set(dynamic ? edit.selection?.exclude || [] : []),
        ids: new Set(edit.people.map((p) => p.id)),
      };
      all.forEach(pickerIndex);
      for (const id of work.ids) if (!work.index.has(id)) work.ids.delete(id);
      pickerRefresh();
      panel = 'people';
      return;
    }
    const w = work;
    if (a === 'choose') {
      if (!w.ids.size) throw Error('Выберите хотя бы одного участника.');
      edit.people = w.all.filter((p) => w.ids.has(p.id));
      edit.dynamic = w.dynamic;
      if (w.dynamic) edit.selection = { filters: copy(w.filters), exclude: Array.from(w.exclude) };
      else delete edit.selection;
      panel = null;
      return;
    }
    if (a === 'addperson') {
      const name = w.custom.trim();
      if (!name || w.all.some((p) => pickerNorm(p.name) === pickerNorm(name)))
        throw Error('Введите уникальное имя.');
      const p = { id: uid(), name, org: me().org };
      pickerIndex(p, w.all.length);
      w.all.push(p);
      w.ids.add(p.id);
      w.custom = '';
      w.search = '';
      w.selectedOnly = false;
      w.page = Math.floor((w.all.length - 1) / pickerPageSize);
    } else if (a === 'pick-reset') {
      w.search = '';
      w.filters = {};
      w.selectedOnly = false;
      w.page = 0;
    } else if (a === 'pick-only' && !w.dynamic) {
      w.ids = new Set(w.visible.map((p) => p.id));
      w.page = 0;
    } else if (a === 'pick-clear') {
      w.ids.clear();
      w.page = 0;
      w.selectedOnly = false;
    } else if (a === 'pick-restore') {
      w.exclude.clear();
      w.page = 0;
    } else if (a === 'pick-page') w.page = Number(v);
    else if (a === 'all' || a === 'none') for (const p of w.visible) pickerChange(p, a === 'all');
    else if (a === 'pick-fixed' || a === 'pick-dynamic') {
      const on = a === 'pick-dynamic';
      if (on !== w.dynamic) {
        w.dynamic = on;
        w.exclude.clear();
        w.page = 0;
        w.search = '';
        w.selectedOnly = false;
      }
    } else return false;
    pickerRefresh();
    pickerRedraw();
    if (a === 'addperson') $('.rr-picker [data-f="custom"]')?.focus();
    return false;
  }
  function pickerInput(k, v, el) {
    const w = work;
    const warning = $('#rerror');
    if (warning) warning.textContent = '';
    if (k === 'custom') {
      w.custom = v;
      return;
    }
    if (/^p\d+$/.test(k)) {
      const p = w.all[+k.slice(1)];
      if (!p) return;
      pickerChange(p, v);
      if (!w.selectedOnly) {
        $('.rr-picker-foot').outerHTML = pickerFooter();
        return;
      }
    } else if (k === 'seek') {
      w.search = v;
      w.page = 0;
    } else if (k === 'pick-selected') {
      w.selectedOnly = v;
      w.page = 0;
    } else if (k === 'pick-page') w.page = Number(v);
    else if (k.startsWith('pick-')) {
      const key = k.slice(5),
        keys = pickerFields[edit.type];
      if (!keys.includes(key)) return;
      for (const later of keys.slice(keys.indexOf(key) + 1)) delete w.filters[later];
      if (v) w.filters[key] = v;
      else delete w.filters[key];
      w.page = 0;
      w.selectedOnly = false;
    } else return;
    pickerRefresh();
    pickerRedraw(/^p\d+$/.test(k));
  }

  // Workbook exchange.  IDs remain strings even when Excel displays a short numeric value.
  function fdWrite(rows, file, tab = 'Рейтинг') {
    const book = XLSX.utils.book_new(),
      ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = rows[0].map((h, i) => ({ wch: Math.max(i < 3 ? 34 : 16, Math.min(55, String(h).length + 3)) }));
    if (rows.length > 1) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(book, ws, tab);
    XLSX.writeFile(book, file, { compression: true });
  }
  function excel(x, template) {
    if (!x || student() || !can('export')) throw Error('Для этой роли выгрузка недоступна.');
    const source = template ? x.people : shown(x);
    const headers = ['ID участника', 'Участник', 'Организация', 'Класс', ...x.ms.map((m) => m.name)];
    if (!template) headers.push('Балл', 'Место');
    const rows = source.map((p) => [
      String(p.id),
      p.name,
      p.school || '',
      x.type === 1 ? p.name : p.className || '',
      ...(template ? x.ms.map((m) => x.values[p.id]?.[m.id] ?? null) : p.vals),
      ...(template ? [] : [p.score ?? null, p.place ?? null]),
    ]);
    fdWrite([headers, ...rows], template ? 'Ailam-template.xlsx' : 'Ailam-results.xlsx');
  }
  function fdCheck(x) {
    if (
      !x.ms.length ||
      x.ms.some(
        (m) =>
          !String(m.name || '').trim() ||
          !m.id ||
          !Number.isFinite(m.min) ||
          !Number.isFinite(m.max) ||
          m.min >= m.max,
      ) ||
      new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length
    )
      throw Error(
        'Перед вводом данных проверьте названия и диапазоны показателей. Названия должны быть уникальными.',
      );
  }
  function startFile(auto = false) {
    if (!auto) fdCheck(edit);
    imp = { auto, filename: '', book: null };
    panel = 'import';
  }
  function fdNumber(raw) {
    if (raw == null || String(raw).trim() === '') return null;
    if (typeof raw === 'number') return raw;
    let s = String(raw).trim().replace(/\s*%$/, '').replace(',', '.');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  function fdSheet() {
    imp.rows = null;
    const ws = imp.book.Sheets[imp.sheet],
      range = XLSX.utils.decode_range(ws?.['!fullref'] || ws?.['!ref'] || 'A1');
    if (range.e.r > 10000 || range.e.c >= 100)
      throw Error('На одном листе допускается до 10 000 строк данных и до 100 столбцов.');
    const rows = [];
    for (let i = range.s.r; i <= range.e.r; i++) {
      const r = [];
      for (let j = range.s.c; j <= range.e.c; j++) {
        const c = ws[XLSX.utils.encode_cell({ r: i, c: j })];
        let val = c?.v ?? null;
        if (c?.t === 'e' || (c?.f && val == null)) val = 'Ошибка формулы';
        else if (c?.t === 'n' && c.z?.includes('%')) val = round(val * 100);
        else if (c?.t === 'n' && c.z && XLSX.SSF.is_date(c.z)) val = c.w || 'Дата';
        r.push(val);
      }
      if (r.some((v) => v != null && String(v).trim())) rows.push({ r, n: i + 1 });
    }
    if (rows.length < 2 || range.e.c === range.s.c)
      throw Error('Проверьте лист. Нужна строка заголовков и хотя бы одна строка данных.');
    const h = rows.shift().r.map((v, j) => String(v ?? '').trim() || 'Столбец ' + (j + 1));
    const find = (re) => h.findIndex((v) => re.test(norm(v)));
    let idcol = find(/^(id( участника)?|идентификатор( участника)?|код участника)$/);
    let key = find(
      /^(участник|название|наименование|фио|ф\.и\.о\.?|фамилия имя отчество|ученик|педагог|учитель|директор)$/,
    );
    let orgcol = find(/^(школа|организация|оо|учреждение|id школы)$/),
      classcol = find(/^(класс|id класса)$/);
    if (key < 0 && idcol < 0) key = edit.type === 1 && classcol >= 0 ? classcol : orgcol >= 0 ? orgcol : 0;
    if (orgcol === key) orgcol = -1;
    if (classcol === key) classcol = -1;
    const skip = [key, idcol, orgcol, classcol];
    let ms = edit.ms;
    if (imp.auto) {
      const idx = h
        .map((a, j) => j)
        .filter(
          (j) =>
            !skip.includes(j) &&
            !['балл', 'место', '№'].includes(norm(h[j])) &&
            rows.some((o) => Number.isFinite(fdNumber(o.r[j]))),
        )
        .slice(0, 10);
      if (!idx.length) idx.push(h.findIndex((a, j) => !skip.includes(j)));
      if (idx[0] < 0) throw Error('Не найдено столбцов с показателями.');
      const w = Math.floor(10000 / idx.length) / 100;
      ms = idx.map((j, i) => ({
        id: uid(),
        name: h[j].slice(0, 70),
        key: 'manual',
        source: 'Excel',
        min: 0,
        max: 100,
        dir: 1,
        w: i ? w : round(100 - w * (idx.length - 1)),
      }));
    }
    const map = ms.map((m) => h.findIndex((a, j) => !skip.includes(j) && norm(m.name) === norm(a)));
    Object.assign(imp, { h, rows, idcol, key, orgcol, classcol, ms, map, replacements: new Map(), clear: false });
  }
  function fdInspect() {
    const { idcol, key, orgcol, classcol, ms, map, rows } = imp;
    const errors = [],
      adds = [],
      updates = [],
      choices = [],
      selected = new Set(edit.people.map((p) => String(p.id)));
    const mapped = map.filter((j) => j >= 0),
      columns = [idcol, key, orgcol, classcol, ...mapped].filter((j) => j >= 0);
    const fail = (n, why) => errors.push([n, why]);
    if (key < 0 && idcol < 0) fail(0, 'Выберите столбец ID или участника.');
    if (!mapped.length) fail(0, 'Сопоставьте хотя бы один показатель.');
    if (new Set(columns).size !== columns.length) fail(0, 'Укажите разные столбцы для каждого поля.');
    if (new Set(ms.map((m) => norm(m.name))).size !== ms.length)
      fail(0, 'В листе есть повторяющиеся названия показателей. Исправьте заголовки.');
    const result = { errors, adds, updates, choices, empty: 0, changed: 0, cols: new Set() };
    if (errors.length) return result;
    const pool =
      edit.type === 5
        ? edit.people
        : people(edit.type).filter((p) => !teacher() || reg.teacherCan(me(), p, edit.subject));
    const ids = new Map(),
      names = new Map(),
      seen = new Set(),
      custom = new Map();
    for (let p of pool) {
      ids.set(norm(p.id), p);
      const k = norm(p.name);
      if (!names.has(k)) names.set(k, []);
      names.get(k).push(p);
    }
    for (const { n, r } of rows) {
      const id = norm(r[idcol]),
        name = String(r[key] ?? '').trim(),
        org = norm(r[orgcol]),
        cls = norm(r[classcol]);
      let p;
      if (id) {
        p = ids.get(id);
        if (!p && edit.type !== 5) {
          fail(n, 'ID «' + id + '» отсутствует в доступном реестре.');
          continue;
        }
        if (p && name && norm(name) !== norm(p.name) && imp.replacements.get(n) !== p.id) {
          if (choices.length < 5) choices.push({ n, name, candidates: [p] });
          fail(n, 'Имя отличается от записи с ID ' + id + '. Подтвердите соответствие или исправьте строку.');
          continue;
        }
      }
      if (!p) {
        if (!name || name === 'Ошибка формулы') {
          fail(n, 'Укажите имя или ID участника.');
          continue;
        }
        let candidates = names.get(norm(name)) || [];
        if (edit.type !== 5) {
          if (org) candidates = candidates.filter((t) => norm(t.school) === org || norm(t.org) === org);
          if (cls)
            candidates = candidates.filter(
              (t) =>
                norm(t.className) === cls || norm(t.classId) === cls || (edit.type === 1 && norm(t.name) === cls),
            );
        }
        if (!candidates.length && edit.type === 5) {
          if (!custom.has(norm(name))) custom.set(norm(name), { id: uid(), name, org: edit.org });
          p = custom.get(norm(name));
        } else if (!candidates.length) {
          fail(n, '«' + name + '» не найден в доступном реестре. Проверьте имя, школу и класс.');
          continue;
        } else if (candidates.length > 1) {
          p = candidates.find((t) => t.id === imp.replacements.get(n));
          if (!p && choices.length < 5) choices.push({ n, name, candidates });
          if (!p) {
            fail(n, '«' + name + '» соответствует нескольким записям. Укажите ID или выберите участника.');
            continue;
          }
        } else p = candidates[0];
      }
      if (seen.has(p.id)) {
        fail(n, 'Участник «' + p.name + '» уже встречался в этом листе.');
        continue;
      }
      seen.add(p.id);
      if (!selected.has(String(p.id))) adds.push(p);
      const cells = [];
      for (let k = 0; k < ms.length; k++) {
        if (map[k] < 0) continue;
        const m = ms[k],
          v = fdNumber(r[map[k]]);
        if (v == null) {
          result.empty++;
          if (!imp.clear) continue;
        }
        if (v != null && (!Number.isFinite(v) || v < m.min || v > m.max)) {
          fail(n, p.name + ' · ' + m.name + ' — требуется число от ' + m.min + ' до ' + m.max + '.');
          continue;
        }
        cells.push([m.id, v]);
        result.cols.add(m.id);
        if (v !== (edit.values[p.id]?.[m.id] ?? null)) result.changed++;
      }
      updates.push({ id: p.id, cells });
    }
    return result;
  }
  function importUI() {
    const head = [
      sm(
        'Загрузите XLSX, XLS или CSV (UTF-8). Укажите ID из шаблона либо имя и школу. Повторяющиеся имена уточняются перед применением.',
      ),
      row(
        can('export') && btn('template', '↓ Шаблон Excel'),
        '<input type="file" id="rfile" accept=".xlsx,.xls,.csv">',
      ),
      imp.book && grid(sm(imp.filename), field('Лист', sel('sheet', imp.book.SheetNames, imp.sheet))),
    ];
    if (!imp.rows) return box(...head);
    const result = fdInspect(),
      opts = [[-1, 'Пропустить'], ...imp.h.map((t, j) => [j, XLSX.utils.encode_col(j) + ' · ' + t])];
    const autoCols = imp.ms.filter((m) => result.cols.has(m.id) && m.key !== 'manual');
    const ambiguous = result.choices.filter((t) => !imp.replacements.has(t.n)).slice(0, 5);
    return box(
      ...head,
      grid(
        field('ID участника', sel('idcol', opts, imp.idcol)),
        field('Участник', sel('key', opts, imp.key)),
        field('Организация', sel('orgcol', opts, imp.orgcol)),
        field('Класс', sel('classcol', opts, imp.classcol)),
      ),
      '<b>Показатели</b>',
      grid(...imp.ms.map((m, k) => field(m.name + ' · ' + m.min + '…' + m.max, sel('map' + k, opts, imp.map[k])))),
      tick('fileclear', 'Очищать значения для пустых ячеек', imp.clear),
      sm(
        'Первые ' +
          Math.min(5, imp.rows.length) +
          ' из ' +
          imp.rows.length +
          ' строк. Пропущенные столбцы и отсутствующие строки сохраняют свои значения.',
      ),
      table(
        ['№', ...imp.h],
        imp.rows.slice(0, 5).map(({ r, n }) => tr([n, ...r.map(e)])),
      ),
      ...ambiguous.map((t) =>
        field(
          'Строка ' + t.n + ' · ' + t.name,
          sel(
            'resolve' + t.n,
            [
              ['', 'Выберите участника'],
              ...t.candidates.map((p) => [p.id, p.name + ' · ' + (p.sub || p.school || '') + ' · ' + p.id]),
            ],
            '',
          ),
        ),
      ),
      imp.replacements.size && btn('file-reset', 'Сбросить ручное сопоставление'),
      result.errors.length
        ? box(
            '<div class="err"><b>Ошибок — ' +
              result.errors.length +
              '</b><br>' +
              result.errors
                .slice(0, 5)
                .map(([n, t]) => e((n ? 'Строка ' + n + ' · ' : '') + t))
                .join('<br>') +
              '</div>',
            btn('file-errors', '↓ Отчёт об ошибках'),
          )
        : info(
            'Участников — ' +
              result.updates.length +
              '. Будет добавлено — ' +
              result.adds.length +
              '. Изменится значений — ' +
              result.changed +
              '. Пустых ячеек — ' +
              result.empty +
              '.' +
              (result.adds.length && edit.dynamic ? ' Состав станет фиксированным.' : '') +
              (autoCols.length
                ? ' Источник для всех участников изменится на Excel по показателям «' +
                  e(autoCols.map((m) => m.name).join('», «')) +
                  '». Автообновление этих показателей остановится.'
                : ''),
          ),
      pair(
        btn('close', 'Отмена'),
        result.errors.length
          ? btn('fix', 'К настройке показателей')
          : btn('applyfile', 'Применить к форме', 'primary'),
      ),
    );
  }
  function fdManualHeader() {
    const affected = new Set([...work.dirty.values()].map((item) => item.m.id));
    const names = edit.ms.filter((m) => affected.has(m.id) && m.key !== 'manual').map((m) => m.name);
    return names.length
      ? info(
          'После применения источник «' +
            e(names.join('», «')) +
            '» сменится на ручной ввод для всех участников. Автообновление этих показателей остановится.',
        )
      : sm('Пустая ячейка означает отсутствие данных. Значение 0 учитывается при расчёте.');
  }
  function valuesUI() {
    const found = work.ix,
      offset = work.page * 30,
      idx = found.slice(offset, offset + 30);
    return box(
      pair(
        input('fileSearch', work.search, 'type="search" placeholder="Имя, школа, класс или ID"'),
        row(
          offset > 0 && btn('file-prev', '←'),
          sm(found.length ? offset + 1 + '–' + (offset + idx.length) + ' из ' + found.length : 'Нет совпадений'),
          offset + 30 < found.length && btn('file-next', '→'),
        ),
      ),
      '<div id="filehint">' + fdManualHeader() + '</div>',
      table(
        ['Участник', ...edit.ms.map((m) => m.name + ' · ' + m.min + '…' + m.max)],
        idx.map((i) => {
          const p = edit.people[i];
          return tr([
            '<b>' + e(p.name) + '</b>' + sm([p.sub, p.id].filter(Boolean).join(' · ')),
            ...edit.ms.map((m, j) => {
              let k = 'v' + i + '_' + j,
                raw = work.dirty.get(k)?.raw ?? edit.values[p.id]?.[m.id] ?? '';
              return input(
                k,
                raw,
                'class="score" inputmode="decimal" aria-label="' + e(m.name + ' · ' + p.name) + '"',
              );
            }),
          ]);
        }),
      ),
      pair(btn('close', 'Отмена'), btn('applyvalues', 'Применить к форме', 'primary')),
    );
  }
  function dataAct(a, v) {
    switch (a) {
      case 'values':
        if (!edit.people.length) throw Error('Сначала выберите участников.');
        fdCheck(edit);
        work = { dirty: new Map(), search: '', page: 0, ix: edit.people.map((p, i) => i) };
        panel = 'values';
        break;
      case 'file-next':
        work.page++;
        break;
      case 'file-prev':
        work.page = Math.max(0, work.page - 1);
        break;
      case 'applyvalues': {
        for (const { p, m, raw } of work.dirty.values()) {
          const n = fdNumber(raw);
          if (n != null && (!Number.isFinite(n) || n < m.min || n > m.max))
            throw Error(p.name + ' · ' + (p.sub || p.id) + ' · ' + m.name + ' от ' + m.min + ' до ' + m.max);
        }
        for (const { p, m, raw } of work.dirty.values()) {
          (edit.values[p.id] ??= {})[m.id] = fdNumber(raw);
          m.key = 'manual';
          m.source = 'Ручной ввод';
        }
        if (work.dirty.size) {
          edit.source = 'Ручной ввод · ' + now();
          markData(edit);
          toast('Изменено значений — ' + work.dirty.size);
        }
        panel = null;
        work = null;
        break;
      }
      case 'import':
        startFile();
        break;
      case 'fix':
        panel = null;
        imp = null;
        break;
      case 'file-errors':
        fdWrite([['Строка', 'Причина'], ...fdInspect().errors], 'Ailam-import-errors.xlsx', 'Ошибки');
        return false;
      case 'file-reset':
        imp.replacements.clear();
        break;
      case 'applyfile': {
        const res = fdInspect();
        if (res.errors.length) throw Error(res.errors[0][1]);
        if (res.adds.length) {
          edit.dynamic = false;
          edit.people.push(...res.adds);
        }
        if (imp.auto) edit.ms = imp.ms;
        for (const { id, cells } of res.updates) {
          for (const [mid, v] of cells) (edit.values[id] ??= {})[mid] = v;
        }
        for (const m of edit.ms)
          if (res.cols.has(m.id)) {
            m.key = 'manual';
            m.source = 'Excel';
          }
        if (res.cols.size) {
          edit.source = 'Excel · ' + imp.sheet + ' · ' + now();
          markData(edit);
        }
        toast('Строк загружено — ' + res.updates.length + '. Проверьте форму и сохраните рейтинг.');
        panel = null;
        imp = null;
        break;
      }
      case 'template':
        excel(edit, true);
        return false;
      case 'export':
        excel(get(), false);
        return false;
    }
  }
  function dataInput(k, v, el) {
    if (panel === 'values') {
      if (k === 'fileSearch') {
        work.search = v;
        work.page = 0;
        work.ix = [];
        const term = norm(v);
        edit.people.forEach((p, i) => {
          if (norm([p.name, p.school, p.sub, p.className, p.id].join(' ')).includes(term)) work.ix.push(i);
        });
        paint();
        const f = $('[data-f="fileSearch"]');
        if (f) {
          f.focus();
          f.setSelectionRange(v.length, v.length);
        }
        return;
      }
      const match = /^v(\d+)_(\d+)$/.exec(k);
      if (!match) return;
      const p = edit.people[+match[1]],
        m = edit.ms[+match[2]],
        val = fdNumber(v);
      if (val === (edit.values[p.id]?.[m.id] ?? null)) work.dirty.delete(k);
      else work.dirty.set(k, { p, m, raw: v });
      el.style.borderColor = val != null && (!Number.isFinite(val) || val < m.min || val > m.max) ? '#c33e37' : '';
      const hint = $('#filehint');
      if (hint) hint.innerHTML = fdManualHeader();
      return;
    }
    if (panel !== 'import') return;
    if (k === 'sheet') {
      imp.sheet = v;
      try {
        fdSheet();
      } catch (err) {
        paint();
        throw err;
      }
    } else if (['key', 'classcol', 'idcol', 'orgcol'].includes(k)) {
      imp[k] = +v;
      imp.replacements.clear();
    } else if (k.startsWith('map')) imp.map[+k.slice(3)] = +v;
    else if (k === 'fileclear') imp.clear = el.checked;
    else if (k.startsWith('resolve')) imp.replacements.set(+k.slice(7), v);
    else return;
    paint();
  }
  document.addEventListener('change', async (ev) => {
    if (ev.target.id !== 'rfile' || panel !== 'import' || !ev.target.closest('#rr')) return;
    const f = ev.target.files[0],
      ref = imp;
    if (!f) return;
    try {
      ref.rows = ref.book = null;
      if (f.size > 15000000) throw Error('Файл больше 15 МБ. Разделите его на несколько частей.');
      if (!/\.(xlsx|xls|csv)$/i.test(f.name)) throw Error('Поддерживаются файлы XLSX, XLS и CSV.');
      const data = await f.arrayBuffer();
      if (imp !== ref || panel !== 'import') return;
      imp.filename = f.name;
      imp.book = XLSX.read(data, {
        type: 'array',
        cellNF: true,
        cellHTML: false,
        sheetRows: 10002,
        ...(/\.csv$/i.test(f.name) ? { codepage: 65001, raw: true } : {}),
      });
      imp.sheet = imp.book.SheetNames[0];
      fdSheet();
      paint();
    } catch (err) {
      if (imp === ref && panel === 'import') {
        imp.rows = null;
        paint();
        error(err);
      }
    }
  });

  const plural = (n, forms) =>
    forms[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2];
  function home() {
    let list = db.items.filter(
      (x) =>
        visible(x) &&
        (!filter.mine || x.people.some(current)) &&
        (!filter.author || isAuthor(x)) &&
        (!filter.fav || fav().includes(x.id)) &&
        (filter.type < 0 || x.type == filter.type) &&
        (filter.status < 0 ? lifecycle(x) !== 5 : lifecycle(x) == filter.status) &&
        norm(x.title).includes(norm(filter.q)),
    );
    let scope = reg.scope(me());
    let counts = types.slice(0, 5).map((t, i) => reg.list(i).filter((p) => scope.includes(p.org)).length);
    return box(
      pair(
        '<h1>Рейтинги</h1>',
        row(
          !isParent() && btn('summary', 'Сводка журнала'),
          create()
            ? row(btn('excelnew', 'Импорт Excel'), btn('new', '＋ Создать рейтинг', 'primary'))
            : tag('Просмотр'),
        ),
      ),
      admin() &&
        pair(
          row('<b>Участники</b>', ...counts.map((n, i) => btn('directory', types[i] + ' · ' + num(n), 'bare', i))),
          btn('directory', 'Открыть реестры →', 'bare', 0),
        ),
      isParent() && info('Рейтинги ребёнка · ' + e(child()?.name) + ' · ' + e(child()?.sub)),
      '<div class="tabs">' +
        ['Все', ...types]
          .map((t, j) =>
            (j === 6 && !create()) || (student() && ![0, 2, 3].includes(j))
              ? ''
              : btn('type', t, filter.type == j - 1 ? 'chosen' : '', j - 1),
          )
          .join('') +
        '</div>',
      pair(
        row(
          input('q', filter.q, 'type="search" placeholder="Поиск рейтинга"'),
          sel(
            'status',
            [
              [-1, 'Все статусы'],
              ...states.map((s, i) => [i, s]).filter(([i]) => ![0, 4].includes(i) || create()),
            ],
            filter.status,
          ),
        ),
        row(
          tick('mine', 'Мои рейтинги', filter.mine),
          create() && tick('author', 'Созданные мной', filter.author),
          tick('fav', 'Избранное', filter.fav),
        ),
      ),
      list.length
        ? table(
            ['', 'Рейтинг', 'Объект', create() ? 'Участников' : 'Место', 'Период', 'Статус', ''],
            list.map((x) => {
              let p = !create() && x.people.some(current) ? shown(x).find(current) : null;
              return tr(
                [
                  star(x),
                  '<b>' +
                    e(x.title) +
                    '</b>' +
                    sm(
                      x.ms.length +
                        ' ' +
                        plural(x.ms.length, ['показатель', 'показателя', 'показателей']) +
                        (x.dynamic ? ' · Динамический состав' : '') +
                        (x.reviewRoster && own(x) ? ' · Проверьте состав' : ''),
                    ),
                  types[x.type],
                  create() ? num(x.people.length) : p?.place ? p.place + ' из ' + num(x.people.length) : '—',
                  e(x.period),
                  status(x),
                  '›',
                ],
                'open',
                x.id,
              );
            }),
          )
        : card('Нет подходящих рейтингов', btn('clear', 'Сбросить фильтры')),
      pair(sm('Найдено рейтингов · ' + list.length), sm('Демоданные · сохранение в этом браузере')),
    );
  }
  function pagination(n, i, a, limit = 40) {
    let start = i * limit;
    return pair(
      sm(n ? start + 1 + '–' + Math.min(start + limit, n) + ' из ' + num(n) : 'Нет совпадений'),
      row(i > 0 && btn(a, '← Назад', '', i - 1), start + limit < n && btn(a, 'Далее →', '', i + 1)),
    );
  }
  let dt = 0,
    dq = '',
    dp = 0,
    du = '',
    ds = '';
  function directory() {
    let pool = people(dt),
      schools = people(0).filter((p) => !du || p.uoId === du),
      arr = dirRows();
    return box(
      sm('Демонстрационная база · идентификаторы используются в шаблонах Excel'),
      '<div class="tabs">' +
        types
          .slice(0, 5)
          .map((s, j) => btn('directory', s, j === dt ? 'chosen' : '', j))
          .join('') +
        '</div>',
      row(
        input('dquery', dq, 'type="search" placeholder="Поиск по имени или ID"'),
        sel(
          'du',
          [
            ['', 'Все УО'],
            ...reg.units.filter((u) => pool.some((p) => p.uoId === u.id)).map((u) => [u.id, u.name]),
          ],
          du,
        ),
        dt !== 0 && sel('ds', [['', 'Все школы'], ...schools.map((p) => [p.org, p.name])], ds),
      ),
      table(
        [
          types[dt],
          dt === 0 ? 'УО' : 'Школа',
          dt === 0 ? 'Населённый пункт' : dt === 2 ? 'Класс' : dt === 3 ? 'Предмет' : 'УО',
          'ID участника',
        ],
        arr
          .slice(dp * 40, dp * 40 + 40)
          .map((p) =>
            tr([
              e(p.name),
              e(dt === 0 ? p.uo : p.school),
              e(dt === 0 ? p.town : dt === 2 ? p.className : dt === 3 ? p.subject : p.uo),
              sm(p.id),
            ]),
          ),
      ),
      pagination(arr.length, dp, 'dpage'),
      btn('fromdir', 'Создать рейтинг по выборке', 'primary'),
    );
  }
  const avail = (t) => (t === 5 ? [5] : t === 4 ? [4, 5] : [0, 1, 2, 3, ...(t === 0 || t === 3 ? [4] : []), 5]);
  const periodOptions = ['Учебный год', 'I четверть', 'II четверть', 'III четверть', 'IV четверть', 'Свой период'];
  function subjects(x) {
    let ids = teacher() ? new Set(reg.assignments(me()).map((a) => a.subjectId)) : null;
    return [
      ...(ids ? [] : [['', 'Все предметы']]),
      ...reg.subjects.filter((s) => !ids || ids.has(s.id)).map((s) => [s.id, s.name]),
    ];
  }
  function editor(x) {
    let sum = round(x.ms.reduce((s, m) => s + Number(m.w), 0));
    return box(
      pair(
        row(btn('cancel', '←', 'bare'), '<h1>' + (id ? 'Изменение рейтинга' : 'Создание рейтинга') + '</h1>'),
        btn('ai', '✦ Помощь с настройкой', 'chosen'),
      ),
      grid(
        box(
          card(
            title(1, 'Основная информация'),
            field('Название', input('title', x.title, 'placeholder="Например, качество знаний" maxlength="120"')),
            field('Описание', input('desc', x.desc, 'placeholder="Что сравниваем"')),
            grid(
              field(
                'Объект',
                sel(
                  'type',
                  (teacher() ? [1, 2] : [0, 1, 2, 3, 4, 5]).map((t) => [t, types[t]]),
                  x.type,
                ),
              ),
              field('Период данных', sel('period', periodOptions, x.period)),
            ),
            grid(
              field('Начало периода', input('start', x.start, 'type="date"')),
              field('Конец периода', input('end', x.end, 'type="date"')),
            ),
            x.type < 4 && field('Предмет', sel('subject', subjects(x), x.subject)),
          ),
          card(
            title(2, 'Участники и данные'),
            pair(
              '<b>' + types[x.type] + ' · ' + num(x.people.length) + '</b>',
              btn('people', 'Выбрать участников'),
            ),
            sm(
              x.type === 5
                ? 'Свой список видит только автор.'
                : (x.dynamic ? 'Динамический' : 'Фиксированный') +
                    ' состав · ' +
                    x.people
                      .slice(0, 3)
                      .map((p) => p.name)
                      .join(', ') +
                    (x.people.length > 3 ? ' и ещё ' + num(x.people.length - 3) : ''),
            ),
            row(
              btn('values', 'Ввести данные'),
              btn('import', 'Импорт Excel'),
              can('export') && btn('template', '↓ Шаблон'),
            ),
            x.ms.some((m) => m.key !== 'manual') && btn('journal', 'Обновить из источников'),
            x.people.some((p) => p.synthetic) &&
              x.ms.some((m) => journalKeys.includes(m.key)) &&
              sm('Для трёх исходных школ доступны записи журнала. Для добавленных школ используются демоданные.'),
            sm(x.source || 'Автоматические показатели рассчитываются при просмотре и публикации.'),
            staleManual(x) &&
              info('Период изменился. Для ручных данных потребуется подтвердить перенос значений.'),
          ),
        ),
        box(
          card(
            pair(title(3, 'Показатели'), btn('add', '＋ Добавить')),
            x.ms
              .map(
                (m, i) =>
                  '<div class="rrmetric">' +
                  box(
                    field(
                      'Источник и показатель',
                      sel(
                        'm' + i + 'key',
                        avail(x.type).map((n) => [
                          keys[n],
                          n === 5 ? 'Ручной ввод или Excel' : metrics[n] + ' · ' + sourceName(keys[n]),
                        ]),
                        m.key,
                      ),
                    ),
                    '<div class="metricrow">' +
                      field('Название', input('m' + i + 'name', m.name, 'maxlength="70"')) +
                      field('Вес, %', input('m' + i + 'w', m.w, 'type="number" min="0" max="100" step="0.01"')) +
                      btn('remove', '×', '', i) +
                      '</div>',
                    row(
                      sel(
                        'm' + i + 'dir',
                        [
                          [1, 'Больше — лучше'],
                          [-1, 'Меньше — лучше'],
                        ],
                        m.dir,
                      ),
                      field('От', input('m' + i + 'min', m.min, 'type="number" class="score"')),
                      field('До', input('m' + i + 'max', m.max, 'type="number" class="score"')),
                    ),
                    sm(definitions[keys.indexOf(m.key)]),
                  ) +
                  '</div>',
              )
              .join(''),
            pair(
              btn('equal', 'Распределить поровну', 'bare'),
              '<b id="rsum" class="' + (sum === 100 ? 'good' : 'bad') + '">Итого ' + num(sum) + '%</b>',
            ),
          ),
          card(
            title(4, 'Правила и публикация'),
            grid(
              field('Нет значения', sel('miss', ['Без места', 'Ноль за показатель'], x.miss)),
              field('Равные баллы', sel('tie', ['Одинаковое место', 'Первый показатель', 'По алфавиту'], x.tie)),
            ),
            x.type !== 5 &&
              field(
                'Видимость для других пользователей',
                sel('vis', ['Все участники', 'Только свой результат'], x.vis),
              ),
            grid(
              field('Показать с', input('publishFrom', x.publishFrom, 'type="date"')),
              field('Завершить после', input('publishTo', x.publishTo, 'type="date"')),
            ),
            sm(
              'По умолчанию показ начинается с периода данных и длится до ручного завершения. Даты показа действуют для всех ролей. Автопересчёт выполняется, пока у автора открыт модуль.',
            ),
          ),
        ),
      ),
      '<div class="foot pair">' +
        btn('cancel', 'Отмена') +
        row(
          !id || x.status === 0 ? btn('draft', 'Сохранить черновик') : '',
          btn('preview', 'Предпросмотр'),
          btn('save', id && x.status ? 'Сохранить и пересчитать' : 'Опубликовать', 'primary'),
        ) +
        '</div>',
    );
  }
  function results(x, preview = false) {
    let list = preview ? calc(x) : shown(x),
      ranked = list.filter((p) => p.place),
      first = ranked[0],
      mean = ranked.reduce((s, r) => s + r.score, 0) / ranked.length,
      p = list.find(current),
      personal = p && (student() || !create() || list.length === 1),
      total = x.people.length,
      all = list.length === total;
    let prefix = isParent()
      ? x.type === 1
        ? 'Класс ребёнка'
        : 'Ребёнок'
      : p?.id === me().org
        ? 'Ваша школа'
        : p?.id === child()?.classId
          ? 'Ваш класс'
          : 'Ваш результат';
    let cards = personal
      ? stat(
          prefix,
          p.place ? p.place + ' из ' + num(total) : 'Без места',
          isParent() ? p.name : p.id === me().org ? p.name : 'Место в рейтинге',
        ) + stat('Балл', num(p.score), 'Из 100')
      : stat(
          all ? 'Лидер' : 'Лучший в выборке',
          first?.name || '—',
          first ? 'Место ' + first.place + ' · ' + num(first.score) + ' из 100' : 'Нет результатов',
        ) +
        stat(
          'Средний балл',
          num(ranked.length ? mean : null),
          all ? 'По всем результатам' : 'По доступным результатам',
        );
    let search = preview ? '' : find,
      offset = preview ? 0 : page;
    let rows = list
      .map((p, i) => [p, label(p, i)])
      .filter(([p, n]) => !search || norm(n + (student() ? '' : ' ' + p.sub + ' ' + p.id)).includes(norm(search)));
    return box(
      !preview &&
        pair(
          row(btn('home', '← Реестр', 'bare'), status(x)),
          row(star(x), !student() && can('export') && btn('export', '↓ Excel'), own(x) && btn('actions', '•••')),
        ),
      !preview &&
        pair(
          '<div><h1>' + e(x.title) + '</h1>' + sm(period(x) + ' · ' + x.at) + '</div>',
          own(x) &&
            row(
              lifecycle(x) === 1 && btn('refresh', 'Обновить данные'),
              ![3, 5].includes(lifecycle(x)) && btn('edit', x.status ? 'Редактировать' : 'Продолжить', 'primary'),
            ),
        ),
      !preview &&
        x.status === 4 &&
        lifecycle(x) === 1 &&
        !isAuthor(x) &&
        info('Публикация открыта. Новые данные появятся после пересчёта у автора.'),
      !preview &&
        x.reviewRoster &&
        own(x) &&
        info('Состав реестра изменился. Откройте редактирование и подтвердите новый состав при пересчёте.'),
      !preview && x.desc && sm(x.desc),
      lifecycle(x) === 4 && info('Публикация с ' + pretty(x.publishFrom || x.start)),
      !preview &&
        '<div class="grid3">' +
          cards +
          stat(
            'Участники',
            num(total),
            all ? num(ranked.length) + ' с результатом' : 'Доступно строк · ' + num(list.length),
          ) +
          '</div>',
      !preview &&
        pair(
          input('find', find, 'type="search" placeholder="Найти участника"'),
          row(
            btn('method', 'ⓘ Методика', 'bare'),
            own(x) && btn('history', 'История · ' + x.history.length, 'bare'),
          ),
        ),
      table(
        ['Место', types[x.type], ...x.ms.map((m) => m.name + ' · ' + m.w + '%'), 'Балл ↓', 'Изменение', ''],
        rows
          .slice(offset * 40, offset * 40 + 40)
          .map(([p, n]) =>
            tr(
              [
                p.place && p.place < 4 ? '<span class="ic">' + p.place + '</span>' : p.place || '—',
                '<b>' + e(n) + '</b>' + (!student() && x.type !== 0 ? sm(p.sub) : ''),
                ...p.vals.map(num),
                '<b>' + num(p.score) + '</b>',
                delta(x, p),
                preview ? '' : '›',
              ],
              preview ? '' : 'person',
              p.id,
              current(p) ? 'hl' : '',
            ),
          ),
      ),
      preview
        ? sm(
            'Первые ' +
              Math.min(rows.length, 40) +
              ' из ' +
              num(rows.length) +
              ' · место рассчитано по всему составу',
          )
        : pagination(rows.length, page, 'page'),
      sm('Изменение места относительно предыдущего расчёта · ' + (x.source || origin(x))),
    );
  }
  function historyUI(x) {
    if (!x.history.length) return info('Здесь появятся предыдущие расчёты после обновления.');
    let h = x.history[hs],
      rows = h.rows;
    return box(
      field(
        'Расчёт',
        sel(
          'hs',
          x.history.map((s, i) => [i, s.at + ' · ' + (s.period || 'Демо')]),
          hs,
        ),
      ),
      sm('Видны последние 20 сохранённых расчётов.'),
      sm('Предмет · ' + (reg.subjects.find((s) => s.id === h.subject)?.name || 'Все предметы')),
      sm(
        h.ms
          .map((m) => m.name + ' · ' + m.w + '% ' + (m.dir == 1 ? '↑' : '↓') + ' [' + m.min + '…' + m.max + ']')
          .join(' / '),
      ),
      sm([h.miss, h.tie, h.source].filter(Boolean).join(' · ')),
      table(
        ['Место', 'Участник', ...h.ms.map((m) => m.name), 'Балл'],
        rows
          .slice(hpage * 40, hpage * 40 + 40)
          .map((r) =>
            tr([
              r.place || '—',
              '<b>' + e(r.name || x.people.find((p) => p.id === r.id)?.name || 'Исключён') + '</b>' + sm(r.sub),
              ...h.ms.map((m, j) => num(r.vals?.[j])),
              num(r.score),
            ]),
          ),
      ),
      pagination(rows.length, hpage, 'hpage'),
    );
  }

  function dirRows() {
    return people(dt).filter(
      (p) =>
        (!du || p.uoId === du) &&
        (!ds || p.org === ds) &&
        norm([p.name, p.school, p.sub, p.className, p.id, p.town].join(' ')).includes(norm(dq)),
    );
  }

  let aiOrg = '',
    aiNote = '';
  function suggest() {
    proposal = null;
    aiNote = '';
    let q = norm(question),
      matches = ['качеств', 'посещ', 'успева', 'задани', 'поручен', 'комисси']
        .map((s, k) => [k, q.indexOf(s)])
        .filter((a) => a[1] >= 0)
        .sort((a, b) => a[1] - b[1])
        .map((a) => a[0]);
    let t = /ученик|учениц|учащ|школьник|детей/.test(q)
      ? 2
      : /учител|педагог/.test(q)
        ? 3
        : /директор/.test(q)
          ? 4
          : /класс/.test(q)
            ? 1
            : /школ/.test(q)
              ? 0
              : edit.type;
    let cl = q.match(/(?:^|\s)(1[01]|[1-9])\s*[«"“]?([а-где])[»"”]?(?=\s|$|[.,])/i);
    if (cl && ![1, 2].includes(t)) t = 2;
    if (!matches.length) {
      if (!cl && !/рейтинг|сравн|школ|класс|ученик|педагог|учител|директор/.test(q)) {
        aiNote = 'Уточните объект или показатель. Например, успеваемость или посещаемость.';
        return;
      }
      matches = [t === 4 ? 4 : t === 5 ? 5 : t === 2 ? 2 : 0];
      aiNote = 'Предлагаю показатель «' + metrics[matches[0]] + '». ';
    }
    if (teacher() && ![1, 2].includes(t)) {
      aiNote = 'Для учителя доступны свои классы и ученики.';
      return;
    }
    if (matches.some((k) => !avail(t).includes(k))) {
      aiNote = 'Для этого объекта выбранный показатель недоступен. Уточните запрос.';
      return;
    }
    let x = copy(edit);
    if (t !== x.type) {
      let d = fresh(t);
      Object.assign(x, {
        type: t,
        people: d.people,
        values: {},
        subject: d.subject,
        dynamic: false,
        selection: null,
      });
    }
    let explicit = reg.list(0).find((o) => q.includes(norm(o.name)));
    if (explicit) aiOrg = explicit.org;
    if (t !== 5 && (cl || aiOrg)) {
      x.people = people(t).filter(
        (p) =>
          (!teacher() || reg.teacherCan(me(), p, x.subject)) &&
          (!aiOrg || p.org === aiOrg) &&
          (!cl || norm(p.className).replace(/[^а-я0-9]/g, '') === cl[1] + cl[2]),
      );
      x.dynamic = false;
      delete x.selection;
      if (!x.people.length) {
        aiNote = 'Не нашёл таких участников в доступных школах. Проверьте школу и класс.';
        return;
      }
      if (cl && !aiOrg && new Set(x.people.map((p) => p.org)).size > 1)
        aiNote += 'Нашёл этот класс в нескольких школах. Выберите школу или оставьте все.';
    }
    let quarter = q.match(/(?:^|\s)(iv|iii|ii|i|[1234])(?:-?ю|-?я)?\s*четвер/);
    if (quarter || q.includes('учебный год')) {
      let a = quarter?.[1];
      x.period = a ? (['I', 'II', 'III', 'IV'][+a - 1] || a.toUpperCase()) + ' четверть' : 'Учебный год';
      updatePeriod(x);
    }
    let dates = [...q.matchAll(/(\d\d)\.(\d\d)\.(\d{4})/g)].map((a) => [a[3], a[2], a[1]].join('-'));
    if (dates.length === 2) {
      x.period = 'Свой период';
      [x.start, x.end] = dates;
    }
    let weights = [...q.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((a) => value(a[1]));
    x.ms = matches.map((k) => metric(k));
    equal(x);
    if (weights.length === 1 && matches.length === 2) weights.push(100 - weights[0]);
    if (
      weights.length &&
      (weights.length !== matches.length ||
        weights.some((w) => w <= 0) ||
        round(weights.reduce((a, b) => a + b, 0)) !== 100)
    ) {
      aiNote = 'Проверьте веса. Нужен положительный вес для каждого показателя и сумма 100%.';
      return;
    }
    if (weights.length) x.ms.forEach((m, j) => (m.w = weights[j]));
    else if (matches.length === 2 && q.includes('важн')) {
      x.ms[0].w = 60;
      x.ms[1].w = 40;
    }
    x.title =
      x.title ||
      types[t] +
        (cl ? ' · ' + cl[1] + ' ' + cl[2].toUpperCase() : '') +
        ' · ' +
        x.ms.map((m) => m.name.toLowerCase()).join(' и ');
    x.values = {};
    delete x.dataPeriod;
    x.source = origin(x);
    proposal = x;
  }
  function aiUI() {
    let x = proposal;
    return box(
      sm('Локальный помощник · распознаёт объект, класс, период и веса показателей.'),
      field('Что сравнить?', '<textarea rows="3" data-f="prompt">' + e(question) + '</textarea>'),
      edit.type !== 5 &&
        !teacher() &&
        field(
          'Школа',
          sel('aiOrg', [['', 'Все доступные школы'], ...people(0).map((p) => [p.org, p.name])], aiOrg),
        ),
      btn('suggest', 'Предложить настройки', 'chosen'),
      aiNote && info(e(aiNote)),
      x &&
        card(
          '<b>' + e(types[x.type]) + ' · ' + num(x.people.length) + '</b>',
          sm(period(x)),
          sm(
            x.people
              .slice(0, 3)
              .map((p) => p.name)
              .join(', '),
          ),
          ...x.ms.map((m) => pair(e(m.name), '<b>' + num(m.w) + '%</b>')),
          sm('Показатели в форме будут заменены. Перед публикацией проверьте состав и данные.'),
          btn('applyai', 'Применить к форме', 'primary'),
        ),
    );
  }

  function analysis(x, p) {
    if (
      !/мест|результ|рост|формул|вес|вклад|балл|динамик|улучш|подня|совет|увелич|сниз|почему|измен/.test(
        norm(question),
      )
    )
      return info(
        'Могу объяснить изменение места, показать вклад показателей или подсказать, как улучшить результат.',
      );
    let q = prev(x, p),
      list = shown(x),
      above = list.filter((a) => a.place && a.place < p.place).at(-1),
      idx = x.ms.map((m, j) => j).sort((a, b) => x.ms[b].w - p.part[b] - (x.ms[a].w - p.part[a]))[0],
      parts = [];
    if (p.score == null) return 'Для расчёта не хватает данных. Проверьте показатели без значений.';
    if (q?.score != null) {
      let diff = round(p.score - q.score);
      parts.push(
        'Балл ' +
          (diff > 0 ? 'вырос на ' + num(diff) : diff < 0 ? 'снизился на ' + num(-diff) : 'не изменился') +
          '. Предыдущий результат — ' +
          num(q.score) +
          '.',
      );
      if (
        x.history[0].period === period(x) &&
        x.history[0].subject === x.subject &&
        x.history[0].miss === x.miss &&
        JSON.stringify(x.history[0].ms) === JSON.stringify(x.ms)
      )
        x.ms.forEach((m, j) => {
          let d = round((p.part[j] || 0) - (q.part[j] || 0));
          if (d)
            parts.push(
              e(m.name) + ' ' + (d > 0 ? 'добавил' : 'снизил результат на') + ' ' + num(Math.abs(d)) + ' балла.',
            );
        });
      else parts.push('Период или правила менялись. Сравнение вкладов требует одинаковой методики.');
    } else parts.push('Первый расчёт. Динамика появится после обновления.');
    if (q?.place && p.place !== q.place) parts.unshift('Место изменилось с ' + q.place + ' на ' + p.place + '.');
    if (above) parts.push('До участника на месте ' + above.place + ' — ' + num(above.score - p.score) + ' балла.');
    if (/вес|вклад|формул/.test(norm(question)))
      parts.unshift(
        'Вклады по порядку показателей: ' +
          p.part.map((a) => num(a || 0)).join(' + ') +
          ' = ' +
          num(p.score) +
          '.',
      );
    if (/улучш|подня|рост|совет|увелич/.test(norm(question)) || !q) {
      let m = x.ms[idx];
      parts.unshift(
        'Наибольший резерв по показателю «' +
          e(m.name) +
          '» — ' +
          num(m.w - (p.part[idx] || 0)) +
          ' балла. Целевое значение — ' +
          num(m.dir == 1 ? m.max : m.min) +
          '.',
      );
    }
    return parts.map((a) => '<p>' + a + '</p>').join('');
  }
  function drawer(x) {
    let list = x && pid ? shown(x) : [],
      p = list.find((a) => a.id === pid),
      v = '',
      t = '',
      wide = false,
      close = btn('close', '×', 'bare');
    if (panel === 'actions') {
      t = 'Действия с рейтингом';
      v = box(
        ![3, 5].includes(x.status) && btn('edit', 'Редактировать'),
        create() && btn('copy', 'Создать копию'),
        x.status === 3 && btn('archive', 'В архив'),
        x.status === 5 && btn('restore', 'Вернуть из архива'),
        x.status === 1 && btn('pause', 'Приостановить'),
        x.status === 2 && btn('resume', 'Возобновить'),
        [1, 2].includes(x.status) && btn('finish', 'Завершить и зафиксировать'),
        can('delete') && btn('delete', 'Удалить', 'bad'),
      );
    }
    if (panel === 'delete') {
      t = 'Удалить рейтинг?';
      v = box(
        sm(x.title),
        info('Результаты и история будут удалены из этого браузера.'),
        row(btn('close', 'Отмена'), btn('destroy', 'Удалить навсегда', 'bad')),
      );
    }
    if (panel === 'refresh') {
      t = 'Обновить данные';
      v = box(
        btn('manual', 'Ручной ввод'),
        btn('file', 'Загрузить Excel'),
        x.ms.some((m) => m.key !== 'manual') && btn('sync', 'Обновить из источников'),
        sm('Сначала проверьте значения. Изменения вступят в силу после сохранения.'),
      );
    }
    if (panel === 'method') {
      t = 'Методика';
      v = box(
        info(
          'Балл равен сумме вкладов. Для растущего показателя вклад равен весу × (значение − минимум) / (максимум − минимум). Для обратного направление меняется.',
        ),
        table(
          ['Показатель', 'Диапазон', 'Вес'],
          x.ms.map((m) =>
            tr([e(m.name) + sm(m.source), m.min + '…' + m.max + (m.dir == 1 ? ' ↑' : ' ↓'), m.w + '%']),
          ),
        ),
        sm('Пропуски · ' + x.miss),
        sm('Равенство · ' + x.tie),
        sm('Видимость · ' + x.vis),
        sm(x.source),
      );
    }
    if (panel === 'history') {
      wide = true;
      t = 'История расчётов';
      v = historyUI(x);
    }
    if (panel === 'ai') {
      t = '✦ Ailam AI';
      v = aiUI();
    }
    if (panel === 'directory') {
      wide = true;
      t = 'Реестры участников';
      v = directory();
    }
    if (panel === 'people') {
      wide = true;
      t = 'Выбор участников';
      v = pickerUI();
    }
    if (panel === 'import') {
      wide = true;
      t = 'Импорт Excel';
      v = importUI();
    }
    if (panel === 'values') {
      wide = true;
      t = 'Данные участников';
      v = valuesUI();
    }
    if (panel === 'person' || panel === 'explain') {
      let ai = panel === 'explain';
      t = ai ? '✦ Ailam AI' : label(p, list.indexOf(p));
      v = box(
        ai && sm('Локальный разбор по данным рейтинга'),
        ai && '<div class="bubble">' + e(question) + '</div>',
        grid(stat('Место', p.place || '—', 'Из ' + x.people.length), stat('Балл', num(p.score), 'Из 100')),
        table(
          ['Показатель', 'Значение', 'Вес', 'Вклад'],
          x.ms.map((m, j) => tr([e(m.name), num(p.vals[j]), m.w + '%', num(p.part[j])])),
        ),
        ai
          ? box(
              analysis(x, p),
              sm(
                'Расчёт объясняет изменение балла. Причины изменения исходных данных нужно проверять в источнике.',
              ),
              btn('advice', 'Как улучшить результат?'),
              row(input('ask', '', 'placeholder="Спросите про динамику или рост"'), btn('ask', '↑', 'primary')),
              btn('person', '← К расчёту', '', pid),
            )
          : box(
              sm('Предыдущий балл · ' + num(prev(x, p)?.score)),
              btn('explain', '✦ Разобрать результат с ИИ', 'primary'),
            ),
      );
    }
    if (panel === 'preview') {
      wide = true;
      t = 'Предпросмотр';
      v = results(edit, true);
    }
    return (
      '<div class="shade"><div class="drawer ' +
      (wide ? 'wide' : '') +
      '" role="dialog" aria-modal="true">' +
      box(pair('<h2>' + e(t) + '</h2>', close), '<div id="rerror"></div>', v) +
      '</div></div>'
    );
  }
  function render() {
    if (!db) {
      boot();
      return '<div id="rr" class="rr">' + e(loadError || 'Загружаем рейтинги и участников…') + '</div>';
    }
    let x = get();
    if (id && !x) id = null;
    return (
      '<div id="rr" class="rr">' +
      (edit ? editor(edit) : x ? results(x) : home()) +
      (panel ? drawer(x) : '') +
      '</div>'
    );
  }
  function paint() {
    let root = document.getElementById('rr');
    if (root) {
      if (legacy) UI.main();
      else root.outerHTML = render();
    }
  }
  function error(err) {
    let out = $('#rerror');
    if (!out) {
      out = document.createElement('div');
      out.id = 'rerror';
      document.querySelector('#rr').prepend(out);
    }
    out.innerHTML = '<div class="err">' + e(err.message) + '</div>';
    out.scrollIntoView({ block: 'nearest' });
  }
  const deferred = () => new Promise((r) => setTimeout(r, 25));
  function manualConsent(x) {
    if (!staleManual(x)) return true;
    if (
      !confirm(
        'Сменился период или предмет. Перенести прежние ручные значения, включая те, которые вы не измените?',
      )
    )
      return false;
    markData(x);
    return true;
  }
  async function act(a, v) {
    if (!db || busy) return;
    let x = get();
    if (
      [
        'actions',
        'delete',
        'destroy',
        'copy',
        'edit',
        'refresh',
        'pause',
        'resume',
        'finish',
        'archive',
        'restore',
        'manual',
        'file',
        'sync',
        'history',
      ].includes(a) &&
      !own(x)
    )
      return;
    if (['people', 'choose', 'all', 'none', 'addperson'].includes(a) || a.startsWith('pick-')) {
      if (pickerAct(a, v) !== false) paint();
      return;
    }
    if (
      ['values', 'applyvalues', 'import', 'template', 'export', 'fix', 'applyfile'].includes(a) ||
      a.startsWith('file-')
    ) {
      if (['import', 'values'].includes(a) && !manualConsent(edit)) return;
      if (dataAct(a, v) !== false) paint();
      return;
    }
    switch (a) {
      case 'summary':
        legacy = true;
        UI.main();
        return;
      case 'clear':
        reset();
        break;
      case 'home':
        id = panel = pid = null;
        page = 0;
        find = '';
        break;
      case 'type':
        filter.type = +v;
        break;
      case 'fav': {
        let f = fav();
        await store({
          ...db,
          fav: { ...db.fav, [me().id]: f.includes(v) ? f.filter((i) => i !== v) : [...f, v] },
        });
        break;
      }
      case 'open':
        id = v;
        find = '';
        page = 0;
        break;
      case 'page':
        page = +v;
        break;
      case 'hpage':
        hpage = +v;
        break;
      case 'history':
        hs = hpage = 0;
        panel = a;
        break;
      case 'directory':
        if (!admin()) return;
        panel = a;
        dt = +v;
        dq = ds = '';
        if (!v || !$('.drawer')) du = '';
        dp = 0;
        break;
      case 'dpage':
        dp = +v;
        break;
      case 'fromdir':
        if (!create()) return;
        {
          let pool = dirRows();
          if (!pool.length) throw Error('Выберите участников.');
          edit = fresh(dt);
          edit.people = pool;
          panel = null;
        }
        break;
      case 'new':
      case 'excelnew':
        if (!create()) return;
        edit = fresh(a === 'new' || teacher() ? undefined : 5);
        if (a === 'excelnew') startFile(!teacher());
        break;
      case 'cancel':
        if (confirm('Выйти без сохранения изменений?')) edit = panel = null;
        break;
      case 'close':
        panel = work = imp = null;
        break;
      case 'edit':
        edit = copy(x);
        panel = null;
        break;
      case 'copy':
        if (!create()) return;
        edit = copy(x);
        Object.assign(edit, {
          id: uid(),
          title: x.title + ' · копия',
          status: 0,
          history: [],
          publishFrom: '',
          publishTo: '',
        });
        id = panel = null;
        break;
      case 'destroy':
        if (!can('delete')) return;
        await store({
          ...db,
          items: db.items.filter((t) => t.id !== id),
          fav: Object.fromEntries(Object.entries(db.fav).map(([k, arr]) => [k, arr.filter((i) => i !== id)])),
        });
        reset();
        break;
      case 'pause':
      case 'resume':
      case 'finish':
      case 'archive':
      case 'restore': {
        let y = copy(x);
        if (a === 'resume') {
          if (
            y.dynamic &&
            resolveRoster(y)
              .map((p) => p.id)
              .join('|') !== y.people.map((p) => p.id).join('|')
          )
            throw Error('Состав изменился. Подтвердите изменения в редакторе перед возобновлением.');
          refresh(y);
          track(y, x);
        }
        await save(y, { pause: 2, resume: 1, finish: 3, archive: 5, restore: 3 }[a], false);
        break;
      }
      case 'manual':
      case 'file':
      case 'sync':
        edit = copy(x);
        panel = null;
        paint();
        return act(a === 'manual' ? 'values' : a === 'file' ? 'import' : 'journal');
      case 'person':
        pid = v;
        panel = a;
        break;
      case 'explain':
        question = 'Почему такое место и каков вклад показателей?';
        panel = a;
        break;
      case 'advice':
        question = 'Как улучшить результат?';
        break;
      case 'ask':
        question = $('[data-f=ask]').value;
        break;
      case 'ai':
        question =
          edit.type === 4
            ? 'Исполнение поручений за учебный год'
            : edit.type === 5
              ? 'Баллы комиссии за учебный год'
              : 'Качество знаний 60% и посещаемость 40% за II четверть';
        aiOrg = '';
        suggest();
        panel = a;
        break;
      case 'suggest':
        question = $('[data-f=prompt]').value;
        suggest();
        break;
      case 'applyai':
        if (!proposal) return;
        edit = proposal;
        panel = null;
        break;
      case 'add': {
        let k = avail(edit.type).find((n) => !edit.ms.some((m) => m.key === keys[n])) ?? 5,
          m = metric(k, 0);
        if (edit.ms.some((i) => i.name === m.name)) m.name = 'Показатель ' + (edit.ms.length + 1);
        edit.ms.push(m);
        break;
      }
      case 'remove':
        if (edit.ms.length === 1) throw Error('Нужен хотя бы один показатель.');
        edit.ms.splice(+v, 1);
        break;
      case 'equal':
        equal(edit);
        break;
      case 'journal':
      case 'preview':
      case 'save': {
        let y = copy(edit);
        if (a !== 'journal' && !y.title.trim()) throw Error('Введите название рейтинга.');
        if (!manualConsent(y)) return;
        let pool = resolveRoster(y);
        if (y.dynamic) {
          const before = new Set(y.people.map((p) => p.id)),
            after = new Set(pool.map((p) => p.id));
          const added = pool.filter((p) => !before.has(p.id)),
            removed = y.people.filter((p) => !after.has(p.id));
          const names = (list) =>
            list.length +
            ' ' +
            list
              .slice(0, 3)
              .map((p) => p.name)
              .join(', ') +
            (list.length > 3 ? '…' : '');
          if (
            (added.length || removed.length) &&
            !confirm(
              'Состав изменился. Добавится — ' +
                names(added) +
                '. Выбудет — ' +
                names(removed) +
                '. Пересчитать для ' +
                pool.length +
                ' участников?',
            )
          )
            return;
        }
        y.people = pool;
        checkScope(y);
        validate(y, false);
        if (!y.start || (y.end && y.end < y.start)) throw Error('Проверьте период расчёта.');
        busy = true;
        let el = $('[data-r=' + a + ']'),
          old = el?.textContent;
        if (el) {
          el.disabled = true;
          el.textContent = 'Расчёт…';
        }
        try {
          await deferred();
          if (!edit || edit.id !== y.id || !own(y)) return;
          refresh(y);
          if (a !== 'journal') validate(y);
          if (a === 'save') await save(y, y.status || 1);
          else {
            edit = y;
            if (a === 'preview') panel = a;
            else toast('Значения обновлены. Проверьте предпросмотр.');
          }
        } finally {
          busy = false;
          if (el) {
            el.disabled = false;
            el.textContent = old;
          }
        }
        break;
      }
      case 'draft':
        await save(copy(edit), 0);
        break;
      default:
        panel = a;
    }
    paint();
    if (!panel && !['equal', 'add', 'remove', 'fav'].includes(a)) window.scrollTo(0, 0);
  }
  document.addEventListener('click', (ev) => {
    let el = ev.target.closest('#rr [data-r]');
    if (!el) return;
    act(el.dataset.r, el.dataset.v).catch(error);
  });
  document.addEventListener('keydown', (ev) => {
    if (!document.querySelector('#rr')) return;
    if (ev.key === 'Escape' && panel) act('close').catch(error);
    if (ev.key === 'Enter' && ev.target.matches('#rr tr[data-r]')) ev.target.click();
    if (ev.key === 'Enter' && ev.target.dataset.f === 'ask') act('ask').catch(error);
  });
  function repaintInput(k, el) {
    let n = el.selectionStart;
    paint();
    let f = $('[data-f=' + k + ']');
    if (f && n != null) {
      f.focus();
      f.setSelectionRange(n, n);
    }
  }
  document.addEventListener('input', (ev) => {
    let el = ev.target,
      k = el.dataset.f;
    if (!k || !el.closest('#rr') || busy) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    try {
      if (panel === 'people') return pickerInput(k, v, el);
      if (panel === 'import' || panel === 'values') return dataInput(k, v, el);
      if (panel === 'directory') {
        if (k === 'dquery') dq = v;
        else if (k === 'du') {
          du = v;
          ds = '';
        } else if (k === 'ds') ds = v;
        dp = 0;
        return repaintInput(k, el);
      }
      if (panel === 'history' && k === 'hs') {
        hs = +v;
        hpage = 0;
        return paint();
      }
      if (panel === 'ai') {
        if (k === 'aiOrg') {
          aiOrg = v;
          question = $('[data-f=prompt]').value;
          suggest();
          paint();
        }
        if (k === 'prompt') {
          let b = $('[data-r=applyai]');
          if (b) b.disabled = true;
          proposal = null;
        }
        return;
      }
      if (panel) return;
      if (k === 'find') {
        find = v;
        page = 0;
        return repaintInput(k, el);
      }
      if (!edit) {
        filter[k] = v;
        return repaintInput(k, el);
      }
      let match = k.match(/^m(\d+)(\w+)$/);
      if (match) {
        let m = edit.ms[match[1]],
          key = match[2];
        if (key === 'key') {
          if (v === 'manual') {
            if (!manualConsent(edit)) return paint();
            m.key = v;
            m.source = sourceName(v);
            markData(edit);
          } else {
            let next = metric(keys.indexOf(v), m.w);
            Object.assign(m, next);
          }
          edit.source = origin(edit);
          return paint();
        }
        m[key] = key === 'name' ? v : v === '' ? NaN : +v;
        let s = round(edit.ms.reduce((sum, z) => sum + z.w, 0)),
          out = $('#rsum');
        out.textContent = 'Итого ' + num(s) + '%';
        out.className = s === 100 ? 'good' : 'bad';
        return;
      }
      if (k === 'type') {
        if (!confirm('Сменить объект и заново выбрать участников и показатели?')) return paint();
        let d = fresh(+v);
        Object.assign(edit, {
          type: +v,
          people: d.people,
          subject: d.subject,
          dynamic: false,
          selection: null,
          values: {},
          ms: d.ms,
          source: '',
          dataPeriod: null,
        });
        return paint();
      }
      edit[k] = v;
      if (k === 'period') {
        updatePeriod(edit);
        paint();
      }
      if (k === 'subject') {
        if (teacher()) {
          edit.people = people(edit.type).filter((p) => reg.teacherCan(me(), p, v));
          edit.dynamic = false;
          delete edit.selection;
        }
        paint();
      }
      if (['start', 'end'].includes(k)) {
        edit.period = 'Свой период';
        $('[data-f=period]').value = edit.period;
      }
    } catch (err) {
      error(err);
    }
  });

  const old = window.AilamRankings.render;
  window.AilamRankings.render = function () {
    if (!me() || !can('view') || !['ministry', 'education', 'education-city', '1', '2', '3'].includes(me().org))
      return old();
    if (activeUser !== me().id) {
      reset();
      activeUser = me().id;
      scheduleRefresh();
    }
    if (legacy)
      return '<div class="rr"><button type="button" id="rback">← Реестр рейтингов</button></div>' + old();
    return render();
  };
  document.addEventListener(
    'click',
    (ev) => {
      if (ev.target.closest('#rback')) {
        reset();
        UI.main();
      }
      if (ev.target.closest('[data-view="rankings"]')) reset();
    },
    true,
  );
})();
