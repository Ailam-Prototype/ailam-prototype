(() => {
  'use strict';
  const schoolLab = /(?:^|[?&])sample=region(?:&|$)/.test(window.location?.search || '');
  const P = AilamPortal,
    D = P.D,
    A = P.A,
    UI = AilamPortalUI,
    me = P.actor,
    K = 'ailam.ratings.14.edition2' + (schoolLab ? '.region' : ''),
    copy = structuredClone,
    uid = () => crypto.randomUUID(),
    date = () => A.today(),
    now = () => new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }),
    types = ['Школы', 'Классы', 'Ученики', 'Учителя', 'Директора', 'Свой список'],
    states = ['Черновик', 'Действует', 'Приостановлен', 'Завершён', 'Запланирован', 'Архив'],
    schools = ['1', '2', '3'],
    admins = ['rankadmin', 'rankuo', 'rankschool'],
    admin = () => admins.includes(me().id),
    teacher = () => me().role === 'teacher',
    student = () => P.student() || isParent(),
    can = (a) => window.AilamPreviewPermissions?.allowed('rankings', a) !== false,
    create = () => can('create') && admin(),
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
    num = (x) => (x == null || !Number.isFinite(x) ? '—' : round(x).toLocaleString('ru-RU')),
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
    table = (h, rows, readyHeaders = false) =>
      '<div class="tbl"><table><thead><tr>' +
      (readyHeaders ? h : h.map((a) => '<th data-rating-action>' + e(a) + '</th>')).join('') +
      '</tr></thead><tbody>' +
      rows.join('') +
      '</tbody></table></div>',
    tr = (cells, a = '', v = '', c = '') =>
      `<tr class="${c} ${a ? 'linkrow' : ''}" ${a ? 'tabindex="0" data-r="' + a + '" data-v="' + e(v) + '"' : ''}>${cells.map((x) => '<td>' + x + '</td>').join('')}</tr>`,
    stat = (a, v, b = '') => card(sm(a) + '<div class="num">' + e(v) + '</div>' + sm(b));
  const reg = window.Registry14,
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
  // Manual entry and Excel share editable numeric cells. Keep their distinct provenance.
  const sourceNames = { orders: 'Архивные данные поручений', manual: 'Ручной ввод', excel: 'Импорт из таблицы' };
  const availableKinds = ['done', 'share', 'late', 'ontime', 'failed'];
  const orderMeasures = {
    done: ['Исполнено', 'Количество принятых результатов.', 1, 10],
    hours: [
      'Среднее время исполнения, ч',
      'Среднее число часов от назначения до сдачи принятого результата. Если сдача не зафиксирована, учитывается время приёмки.',
      -1,
      168,
    ],
    share: ['Доля исполненных, %', 'Принятые результаты в процентах от всех назначенных поручений.', 1, 100],
    ontime: [
      'Исполнено в срок, %',
      'Доля исполненных в срок от всех поручений, назначенных школе за период.',
      1,
      100,
    ],
    late: [
      'Просрочено',
      'Срок истёк, результат не принят и не ожидает проверки либо принят после опоздания. Учитывается дата сдачи.',
      -1,
      10,
    ],
    returned: ['Возвраты на доработку', 'Количество возвратов, включая повторные по одному поручению.', -1, 10],
    assigned: ['Назначено поручений', 'Все поручения, назначенные участнику за период.', 1, 10],
    review: ['На проверке', 'Количество результатов, переданных на проверку и ожидающих решения.', 1, 10],
    progress: ['В работе', 'Поручения со статусом «В работе».', 1, 10],
    failed: ['Не исполнено', 'Количество поручений с итоговым статусом «Не исполнено».', -1, 10],
  };
  // Parse once per metric. Expressions can read numeric cells only, never JavaScript names.
  function compileRatingFormula(text, count) {
    if (typeof text !== 'string' || !text.trim()) throw Error('Введите формулу, например A / B.');
    if (text.length > 512) throw Error('Сократите формулу до 512 символов.');
    if (!Number.isInteger(count) || count < 1) throw Error('Добавьте исходный показатель A.');
    const tokens =
      text
        .trim()
        .replace(/^=/, '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-')
        .match(/\d+(?:[.,]\d+)?|[.,]\d+|\S/g) || [];
    const used = new Set();
    let pos = 0;
    function factor() {
      const t = tokens[pos++];
      if (t === '+' || t === '-') {
        const operand = factor();
        return t === '+' ? operand : (vals) => -operand(vals);
      }
      if (t === '(') {
        const nested = expression();
        if (tokens[pos++] !== ')') throw Error('Проверьте скобки и знаки действий в формуле.');
        return nested;
      }
      if (/^[A-Za-z]$/.test(t)) {
        const i = t.toUpperCase().charCodeAt(0) - 65;
        if (i >= count)
          throw Error('Для ' + t.toUpperCase() + ' нет источника. Добавьте его или исправьте формулу.');
        used.add(i);
        return (vals) => (Number.isFinite(vals?.[i]) ? vals[i] : NaN);
      }
      if (t && /^[\d.,]/.test(t)) {
        const n = Number(t.replace(',', '.'));
        if (Number.isFinite(n)) return () => n;
      }
      throw Error('В формуле ожидается число, латинская буква или открывающая скобка.');
    }
    function expression(min = 1) {
      let node = factor();
      for (;;) {
        const op = tokens[pos];
        const precedence = op === '+' || op === '-' ? 1 : op === '*' || op === '/' ? 2 : 0;
        if (precedence < min) return node;
        pos++;
        const left = node,
          right = expression(precedence + 1);
        node = (vals) => {
          const a = left(vals),
            b = right(vals);
          if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
          return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b === 0 ? NaN : a / b;
        };
      }
    }
    const root = expression();
    if (pos !== tokens.length) throw Error('Проверьте знаки действий и скобки. Допустимы +, −, × и ÷.');
    if (!used.has(0)) throw Error('Включите в формулу исходный показатель A.');
    const fn = (vals) => {
      const value = root(vals);
      return Number.isFinite(value) ? value : null;
    };
    fn.used = [...used].sort((a, b) => a - b);
    return fn;
  }

  // Only top-level metrics have weights. A is the original column, B..Z are raw inputs.
  const calculationModes = [
    ['absolute', 'Абсолютное значение'],
    ['per', 'В расчёте на одного участника'],
    ['percent', 'Процент от общего количества'],
    ['formula', 'Произвольная формула'],
  ];
  const calculated = (m) => !!m.method && m.method !== 'absolute';
  const letter = (i) => String.fromCharCode(65 + i);
  const argumentsOf = (m) =>
    !calculated(m) ? [] : m.method === 'formula' ? m.args || [] : (m.args || []).slice(0, 1);
  const fieldsOf = (m) => [m, ...argumentsOf(m)];
  const uniqueFields = (fields) => [...new Map(fields.map((m) => [m.id, m])).values()];
  const dataFields = (x) => uniqueFields(x.ms.flatMap(fieldsOf));
  const derivedInputs = (x) => uniqueFields(x.ms.filter(calculated).flatMap(fieldsOf));
  const readyAverage = (m) => !!m.readyAverage && m.key === 'manual' && !calculated(m) && averageGrades(m.name);
  const automaticScale = (m) => (calculated(m) || readyAverage(m)) && !m.fixed;
  const isRaw = (m) => calculated(m) || m.aux || (readyAverage(m) && !m.fixed);
  const multiplier = (m) => (m.method === 'percent' ? 100 : m.method === 'per' ? m.unit || 1 : 1);
  function expressionFor(m) {
    if (m.method === 'formula') return m.expr || '';
    const k = multiplier(m);
    return 'A / B' + (k === 1 ? '' : ' × ' + k);
  }
  function metricLabel(m) {
    if (!calculated(m)) return m.name;
    if (
      m.method === 'per' &&
      !m.output?.trim() &&
      (averageGrades(m.name) || gradeColumn(m.name) === 'grades') &&
      gradeColumn(m.args?.[0]?.name) === 'students'
    ) {
      return multiplier(m) === 1 ? 'Оценок на ученика' : 'Оценок на ' + num(multiplier(m)) + ' учеников';
    }
    return (
      m.output?.trim() ||
      m.name +
        (m.method === 'percent'
          ? ', %'
          : m.method === 'formula'
            ? ' · расчёт'
            : multiplier(m) === 1
              ? ' на одного'
              : ' на ' + multiplier(m))
    );
  }
  function metricPlan(m, strict = false) {
    if (!calculated(m)) return (row) => row?.[m.id] ?? null;
    const fields = fieldsOf(m);
    try {
      if (m.method === 'formula') {
        const fn = compileRatingFormula(m.expr, fields.length);
        return (row) => fn(fields.map((a) => row?.[a.id]));
      }
      if (!fields[1]) throw Error('Выберите делитель.');
      const factor = multiplier(m);
      return (row) => {
        const a = row?.[m.id],
          b = row?.[fields[1].id];
        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return null;
        const v = (a / b) * factor;
        return Number.isFinite(v) ? v : null;
      };
    } catch (err) {
      if (strict) throw Error('«' + m.name + '». ' + err.message);
      return () => null;
    }
  }
  function fitScales(x) {
    if (!x.ms.some(automaticScale)) return;
    // Rebuild per revision so old snapshots and edit previews never share a mutable scale.
    x.ms = copy(x.ms);
    for (const m of x.ms) {
      if (!automaticScale(m)) continue;
      let min = 0,
        max = m.method === 'percent' ? 100 : 0;
      const read = metricPlan(m);
      for (const p of x.people) {
        const value = read(x.values[p.id]);
        if (value != null) {
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
      }
      m.min = min;
      m.max = max > min ? max : 1;
    }
    delete x.epoch;
  }
  const missingReason = (m, raw) => {
    if (!calculated(m) || !raw) return '';
    if (m.method !== 'formula') {
      const b = m.args[0];
      if (raw[b.id] == null) return 'Нет данных для деления';
      if (raw[b.id] <= 0) return 'Делитель должен быть больше нуля';
    }
    if (fieldsOf(m).some((a) => raw[a.id] == null)) return 'Нет исходных данных';
    return 'Результат не определён. Проверьте деление на ноль';
  };
  function equation(m, raw, v) {
    if (!raw) return '';
    if (v == null) return missingReason(m, raw);
    const expr = expressionFor(m)
      .replace(/[A-Za-z]/g, (t) => {
        const f = fieldsOf(m)[t.toUpperCase().charCodeAt(0) - 65];
        const n = raw[f?.id];
        return n < 0 ? '(' + num(n) + ')' : num(n);
      })
      .replace(/^\s*=/, '')
      .replace(/\//g, ' ÷ ')
      .replace(/\*/g, ' × ');
    return expr + ' = ' + num(v) + (m.method === 'percent' ? ' %' : '');
  }
  function methodNote(m) {
    if (!calculated(m)) return '';
    return (
      expressionFor(m) +
      ' · ' +
      fieldsOf(m)
        .map((a, i) => letter(i) + ' — ' + a.name)
        .join(', ')
    );
  }
  function mathDetails(x, p) {
    if (!p.raw) return '';
    return x.ms
      .map((m, i) =>
        calculated(m)
          ? '<div class="rr-arith-detail">' +
            '<b>' +
            e(metricLabel(m)) +
            '</b>' +
            sm(
              fieldsOf(m)
                .map((a) => a.name + ' — ' + num(p.raw[a.id]))
                .join(' · '),
            ) +
            '<strong>' +
            e(equation(m, p.raw, p.vals[i])) +
            '</strong></div>'
          : '',
      )
      .join('');
  }
  function countRule(m) {
    if (m.key === 'orders') return '';
    if (averageGrades(m.name) && !calculated(m)) return 'average';
    if (m.gradeCount || (calculated(m) && gradeColumn(inputTitle(m)) === 'grades')) return 'grades';
    if (m.pupilCount || (m.aux && gradeColumn(m.name) === 'students')) return 'students';
    if (/^(общее )?(число|количество) (оценок|отметок|учеников|учащихся)$/i.test(norm(m.name)))
      return gradeColumn(m.name);
    return '';
  }
  function countError(m, v) {
    if (v == null) return false;
    if (m.key !== 'orders' && m.unit) return m.unit === 'count' && (!Number.isSafeInteger(v) || v < 0);
    const k = countRule(m);
    return k === 'average'
      ? v < 0
      : k === 'students'
        ? !Number.isSafeInteger(v) || v < 1
        : k === 'grades'
          ? !Number.isSafeInteger(v) || v < 0
          : false;
  }
  // Scale endpoints from older versions are retained for rendering their colour
  // thresholds. A manual value is checked against its selected unit throughout.
  const unitRules = {
    number: { min: -Infinity, max: Infinity, label: 'Число', error: 'Введите число.' },
    count: { min: 0, max: Infinity, label: 'Целое от 0', error: 'Введите целое число от нуля.' },
    percent: { min: 0, max: 100, label: '0–100 %', error: 'Введите число от 0 до 100 %.' },
    grade: { min: 1, max: 5, label: 'Оценка 1–5', error: 'Введите число от 1 до 5.' },
  };
  function unitRule(m) {
    if (m.key === 'orders' || isRaw(m)) return null;
    return Object.hasOwn(unitRules, m.unit) ? unitRules[m.unit] : null;
  }
  function valueRange(m) {
    return unitRule(m) || { min: m.min, max: inputMax(m) };
  }
  function rangeLabel(m) {
    return unitRule(m)?.label || (isRaw(m) ? 'Число' : num(m.min) + '…' + num(inputMax(m)));
  }
  function dataError(m, v) {
    if (v == null) return false;
    if (!Number.isFinite(v) || countError(m, v)) return true;
    if (isRaw(m)) return false;
    const { min, max } = valueRange(m);
    return v < min || v > max;
  }
  const entryLabel = (m) => inputTitle(m) + (isRaw(m) ? '' : ' · ' + rangeLabel(m));
  function inputError(m) {
    const rule = unitRule(m);
    if (rule) return rule.error;
    if (countRule(m) === 'students') return 'Число учеников должно быть целым и больше нуля.';
    if (countRule(m) === 'grades') return 'Введите целое число оценок от нуля в пределах шкалы.';
    if (countRule(m) === 'average') return 'Укажите неотрицательное среднее в пределах шкалы.';
    return isRaw(m) ? 'Укажите числовое значение.' : 'Требуется число от ' + m.min + ' до ' + inputMax(m) + '.';
  }

  function validateCalculation(x) {
    const fields = dataFields(x);
    if (fields.some((a) => !a.name?.trim()) || new Set(fields.map((a) => norm(a.name))).size !== fields.length)
      throw Error(
        'Укажите уникальные названия исходных столбцов. Общий делитель можно выбрать из уже добавленных полей.',
      );
    if (new Set(x.ms.map((m) => norm(metricLabel(m)))).size !== x.ms.length)
      throw Error('Дайте показателям в рейтинге разные названия.');
    for (const m of x.ms) metricPlan(m, true);
  }
  // A column with a per-pupil result must never be treated as a count of grades.
  function averageGrades(name) {
    const s = norm(name).replace(/ё/g, 'е');
    return (
      /(?:оцен(?:ок|ки)|отмет(?:ок|ки))/.test(s) &&
      /(?:на|\/)\s*(?:(?:1|одного|каждого)\s+)?(?:ученик|учащ|обучающ|школьник)/.test(s)
    );
  }
  function gradeInputMode(x, m) {
    if (![0, 5].includes(x.type) || m.key === 'orders') return '';
    if (!calculated(m)) return m.readyAverage ? 'ready' : '';
    if (m.method !== 'per' || multiplier(m) !== 1 || !m.args?.[0] || m.args[0].key === 'orders') return '';
    return (gradeColumn(m.name) === 'grades' || averageGrades(m.name)) &&
      gradeColumn(m.args[0].name) === 'students'
      ? 'totals'
      : '';
  }
  const inputTitle = (m) => (m.method === 'per' && averageGrades(m.name) ? 'Количество оценок' : m.name);
  function gradeColumn(name) {
    if (averageGrades(name)) return 'average';
    const s = norm(name).replace(/ё/g, 'е');
    if (/оцен(ок|ки)|отмет(ок|ки)/.test(s) && !/средн|доля|процент|на (одного|1)/.test(s)) return 'grades';
    if (
      /ученик(ов|и)|учащихся|обучающихся|учащиеся|обучающиеся/.test(s) &&
      !/оцен|успев|посещ|на (одного|1)/.test(s)
    )
      return 'students';
    return '';
  }
  const supportedOrders = (t) => [0, 3, 4].includes(t);
  const usesOrders = (x) => dataFields(x).some((m) => m.key === 'orders');
  const sourceOf = (m) =>
    m.key === 'orders'
      ? 'orders'
      : m.pendingImport || ['Excel', sourceNames.excel].includes(m.source)
        ? 'excel'
        : 'manual';
  function orderMetric(kind = 'done', w = 100) {
    const [name, , dir, max] = orderMeasures[kind];
    return { id: uid(), key: 'orders', kind, name, min: 0, max, w, dir, source: sourceNames.orders };
  }
  function manualMetric(name = 'Показатель 1', w = 100, excel = false) {
    return {
      id: uid(),
      key: 'manual',
      name,
      unit: 'number',
      min: 0,
      max: 100,
      w,
      dir: 1,
      source: excel ? sourceNames.excel : sourceNames.manual,
      ...(excel ? { pendingImport: true } : {}),
    };
  }
  const assignmentRows = () =>
    typeof state !== 'undefined' && Array.isArray(state.assignments) ? state.assignments : [];
  // Workflow logs use local Russian timestamps, while seeded rows use Moscow ISO strings.
  function orderStamp(value) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const ru = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d\d?):(\d\d)(?::(\d\d))?)?/);
    const ms = ru
      ? new Date(+ru[3], +ru[2] - 1, +ru[1], +(ru[4] || 0), +(ru[5] || 0), +(ru[6] || 0)).getTime()
      : Date.parse(
          /(?:Z|[+-]\d\d:?\d\d)$/i.test(raw)
            ? raw
            : raw.replace(' ', 'T') + (raw.length === 10 ? 'T00:00' : '') + '+03:00',
        );
    if (!Number.isFinite(ms)) return null;
    return { ms, day: new Date(ms + 10800000).toISOString().slice(0, 10), timed: raw.includes(':') };
  }
  function orderEvents(r) {
    return (r.history || [])
      .map((h) => ({ text: h.text || '', at: orderStamp(h.at) }))
      .filter((e) => e.at)
      .sort((a, b) => b.at.ms - a.at.ms);
  }
  function orderStatus(text) {
    const status = text.match(
      /^Статус:\s*(На проверке|В работе|Исполнено|Не исполнено|Принято|Новое|На доработке)/i,
    );
    if (status) return status[1];
    if (/^(Выполнение принято|Результат учреждения принят)/i.test(text)) return 'Исполнено';
    if (/^Результат .*на проверку/i.test(text)) return 'На проверке';
    if (/^(Возврат:|Возвращено на доработку|Возобновлено исполнение)/i.test(text)) return 'На доработке';
    if (/^(Завершён этап|Сдан результат по этапу|Этап «)/i.test(text)) return 'В работе';
    return '';
  }
  // Track only fields which can affect a calculation. No assignment text or attachments are copied to ratings.
  function orderRevision() {
    const part = (r) => [
      r.executorId,
      r.orgId,
      r.status,
      r.due,
      r.baseDate,
      r.returns,
      r.createdAt,
      r.completedAt,
      r.history?.map((h) => [h.at, orderStatus(h.text || '')]),
    ];
    return JSON.stringify(
      assignmentRows().map((t) => [
        t.id,
        part(t),
        t.stageMode,
        t.stageMode ? t.stages?.map((s) => s.members?.map((m) => [m.executorId, m.completedAt])) : null,
        t.executions?.map(part),
      ]),
    );
  }
  function buildOrderFacts() {
    return assignmentRows().map((t) => {
      const events = orderEvents(t);
      const issued =
        events.find((e) => /^(Поручение (создано|поставлено)|Поставлено поручение)/i.test(e.text))?.at ||
        orderStamp(t.createdAt) ||
        orderStamp(t.baseDate);
      return {
        t,
        issued,
        events,
        branches: (t.executions || []).map((row) => ({ row, events: orderEvents(row) })),
      };
    });
  }
  function orderOutcome(t, r, events, issued, stop, stage = null) {
    const history = events.filter((e) => e.at.day <= stop);
    const statusLog = history.map((e) => ({ at: e.at, status: orderStatus(e.text) })).filter((e) => e.status);
    const later = events.some((e) => e.at.day > stop && orderStatus(e.text));
    const status = later ? statusLog[0]?.status || 'Новое' : r.status;
    const reportedAccepted = ['Исполнено', 'Принято'].includes(status);
    const received = statusLog.find((e) => ['Исполнено', 'Принято'].includes(e.status))?.at;
    const submitted = statusLog.find((e) => ['На проверке', 'На доработке', 'Не исполнено'].includes(e.status));
    const report = submitted?.status === 'На проверке' ? submitted.at : null;
    const completed = stage?.end || report || received || orderStamp(r.completedAt);
    const start = stage?.start || issued;
    const acceptance = received || orderStamp(r.completedAt);
    const accepted =
      reportedAccepted &&
      (acceptance ? acceptance.day <= stop : stop >= date()) &&
      (!completed || completed.day <= stop);
    const finish = accepted && completed?.day <= stop ? completed : null;
    const hours = finish?.timed && start?.timed && finish.ms >= start.ms ? (finish.ms - start.ms) / 3600000 : null;
    const pastDeadline = events.some((e) => e.at.day > stop && /^Срок изменён:/.test(e.text));
    const due = pastDeadline
      ? history.find((e) => /^Срок изменён:/.test(e.text))?.text.match(/\d{4}-\d{2}-\d{2}/)?.[0] || t.due
      : r.due || t.due;
    const returns = statusLog.filter((e) => e.status === 'На доработке').length;
    const late =
      !!due &&
      (accepted
        ? !!finish && finish.day > due
        : status === 'На проверке'
          ? !!report && report.day > due
          : due < stop);
    return {
      status,
      accepted,
      hours,
      late,
      ontime: finish && due ? finish.day <= due : null,
      returns: later ? returns : Math.max(returns, Number(r.returns) || 0),
    };
  }
  function orderTotals(x, stop, facts) {
    const school = x.type === 0;
    const target = (id) => (school ? D.people[id]?.org : id);
    const groups = new Map();
    for (const { t, issued, events, branches } of facts) {
      if (!issued || issued.day > stop) continue;
      // One assignment per participant. An institution's return overrides the common status.
      const byPerson = new Map();
      const add = (id, row, history, stage = null) => {
        if (id && (!stage || stage.start.day <= stop)) byPerson.set(String(id), { row, history, stage });
      };
      if (t.stageMode && t.stages?.length) {
        let start = issued;
        for (const s of t.stages) {
          const members = s.members || [];
          if (!members.length || !start || start.day > stop) break;
          let last = null,
            complete = true;
          for (const m of members) {
            const end = orderStamp(m.completedAt);
            if (!end || end.day > stop) complete = false;
            else if (!last || end.ms > last.ms) last = end;
            const key = target(m.executorId);
            add(key, t, events, school ? null : { start: byPerson.get(key)?.stage?.start || start, end });
          }
          if (!complete) break;
          start = last;
        }
      } else add(target(t.executorId) || (school ? t.organizationId : null), t, events);
      for (const branch of branches)
        add(school ? branch.row.orgId : branch.row.executorId, branch.row, branch.events);
      for (const [id, { row, history, stage }] of byPerson) {
        const assigned = stage?.start || issued;
        if (assigned.day < x.start) continue;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(orderOutcome(t, row, history, issued, stop, stage));
      }
    }
    const result = new Map();
    for (const [id, rows] of groups) {
      const count = (fn) => rows.filter(fn).length;
      const done = count((r) => r.accepted),
        times = rows.filter((r) => r.hours != null);
      result.set(id, {
        assigned: rows.length,
        done,
        share: round((done * 100) / rows.length),
        hours: times.length ? round(times.reduce((sum, r) => sum + r.hours, 0) / times.length) : null,
        ontime: round((100 * count((r) => r.ontime)) / rows.length),
        late: count((r) => r.late),
        returned: rows.reduce((sum, r) => sum + r.returns, 0),
        review: count((r) => r.status === 'На проверке'),
        progress: count((r) => r.status === 'В работе'),
        failed: count((r) => r.status === 'Не исполнено'),
      });
    }
    return result;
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
      includeOverall: false,
      people: people(t).filter((p) => !teacher() || reg.teacherCan(me(), p, subject)),
      start: A.yearNow() + '-09-01',
      end: A.yearNow() + 1 + '-05-31',
      period: 'Учебный год',
      publishFrom: '',
      publishTo: '',
      schedule: { mode: 'daily', dates: [] },
      subject,
      status: 0,
      vis: 'Все участники',
      miss: 'Без места',
      tie: 'Одинаковое место',
      ms: [manualMetric()],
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
      rows: calc(x).map(({ id, part, score, place, name, sub, vals, raw }) => ({
        raw,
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
  let activeUser = '',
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
    sorts = {},
    hs = 0,
    busy = false,
    loadError = '',
    storage,
    booting = false,
    changed = false;
  // Calendar days are Moscow civil dates. UTC arithmetic here only advances ISO calendar labels.
  const dayAfter = (d) => A.plus(d, 1);
  const weekdays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const quarterMonths = ['Первый', 'Второй', 'Третий'];
  // 0 means the last day. A selected 29–31 is capped in shorter months.
  function monthlyDeadline(start, rule) {
    const [year, month] = start.split('-').map(Number);
    const quarterly = rule.mode === 'quarterly';
    const first = quarterly ? Math.floor((month - 1) / 3) * 3 + (rule.month ?? 3) : month;
    const deadline = (m) => {
      const last = new Date(Date.UTC(year, m, 0));
      if (rule.day) last.setUTCDate(Math.min(last.getUTCDate(), rule.day));
      return last.toISOString().slice(0, 10);
    };
    const candidate = deadline(first);
    return candidate >= start ? candidate : deadline(first + (quarterly ? 3 : 1));
  }
  const scheduleEnd = (x) => [x.end, x.publishTo].filter(Boolean).sort()[0];
  function nextFix(x, from = date()) {
    const rule = x.schedule || { mode: localFields(x).length ? 'off' : 'daily' };
    if (rule.mode === 'off') return '';
    const start = [from, x.start, x.publishFrom, rule.since].filter(Boolean).sort().at(-1);
    const end = scheduleEnd(x);
    if (end && start > end) return '';
    let day = start;
    if (rule.mode === 'weekly')
      day = A.plus(start, (7 + (rule.weekday ?? 0) - new Date(start + 'T00:00:00Z').getUTCDay()) % 7);
    else if (['monthly','quarterly'].includes(rule.mode)) day = monthlyDeadline(start, rule);
    else if (rule.mode === 'custom') day = (rule.dates || []).find((d) => d >= start) || '';
    return end && day > end ? '' : day;
  }
  function dueDates(x, today) {
    if (localFields(x).length && (!x.published || !x.schedule || x.schedule.mode === 'off')) return [];
    if (![1, 4].includes(x.status) || !x.captureFrom || x.captureFrom >= today) return [];
    let start = x.captureFrom;
    if (x.latestDay && start < x.latestDay) start = x.latestDay;
    const last = x.frames?.at(-1)?.day;
    if (last && last >= start) start = dayAfter(last);
    const dates = [];
    for (let d = nextFix(x, start); d && d < today; d = nextFix(x, dayAfter(d))) dates.push(d);
    return dates;
  }
  const framePrefix = (id) => 'asof/' + id + '/';
  // Keep the roster and methodology once per revision. Store the frozen numerical
  // rows separately, so opening the list doesn't read every date for every school.
  function framePeriod(x) {
    const { title, desc, type, start, end, period, miss, tie, subject, source, vis, ms } = x;
    return {
      title,
      desc,
      type,
      start,
      end,
      period,
      miss,
      tie,
      subject,
      source,
      vis,
      ms: copy(ms),
      placeMode: byPlace(x),
      // Older editions allowed partially filled rows to rank in individual columns.
      completeRowsOnly: byPlace(x) && (!x._frame || !!x.completeRowsOnly),
      validDays: x.validDays ?? null,
      unitBounds: byPlace(x) && (!x._frame || !!x.unitBounds),
      standard: copy(x.standard || null),
      includeOverall: !!x.includeOverall,
      zones: copy(x.zones),
      zoneOrder: x.zoneOrder || 'asc',
      zoneBasis: x.zoneBasis || 'score',
      creditRule: copy(x.creditRule || null),
      origins: x.origins,
      people: x.people.map(({ id, name, sub, org, school, person, classId, className }) => ({
        id,
        name,
        sub,
        org,
        school,
        person,
        classId,
        className,
      })),
    };
  }
  function saveFrame(bucket, base, day, writes, kind = 'close') {
    if (bucket.frames.at(-1)?.day >= day) return;
    if (bucket.epoch == null) {
      const epoch = framePeriod(base);
      const old = bucket.epochs.at(-1);
      if (!old || JSON.stringify(old) !== JSON.stringify(epoch)) bucket.epochs.push(epoch);
      bucket.epoch = bucket.epochs.length - 1;
    }
    const people = bucket.epochs[bucket.epoch].people;
    const ix = new Map(people.map((p, i) => [p.id, i]));
    const inputs = derivedInputs(base);
    const width = 3 + base.ms.length * 2 + inputs.length;
    const buffer = new Float64Array(people.length * width);
    calc(base.validDays == null ? base : {...base, _asOf:day}).forEach((p, i) => {
      const offset = i * width;
      buffer[offset] = ix.get(p.id);
      buffer[offset + 1] = p.place ?? NaN;
      buffer[offset + 2] = p.score ?? NaN;
      p.vals.forEach((v, j) => {
        buffer[offset + 3 + j * 2] = v ?? NaN;
        buffer[offset + 4 + j * 2] = p.part[j] ?? NaN;
      });
      inputs.forEach((f, j) => {
        buffer[offset + 3 + 2 * base.ms.length + j] = p.raw[f.id] ?? NaN;
      });
    });
    const key = framePrefix(bucket.id) + day;
    writes.push({ key, buffer });
    bucket.frames.push({ day, epoch: bucket.epoch, key, kind });
  }
  function addState(rating, source, day, writes, kind, settings) {
    const bucket = { id: rating.id, frames: [], epochs: rating.epochs };
    saveFrame(bucket, source, day, writes, kind);
    const frame = bucket.frames[0];
    frame.key = writes.at(-1).key = frame.key + '/' + uid();
    frame.dataDay = source.latestDay || source.day;
    if (settings) frame.settings = settings;
    if (kind !== 'scheduled') Object.assign(frame, { at: now(), by: me().id });
    rating.snapshots = [...(rating.snapshots || []), frame];
    return frame;
  }
  function inheritDates(old, next, writes, today = date()) {
    next.snapshots = old?.snapshots?.slice() || [];
    next.frames = old?.frames?.slice() || [];
    next.epochs = old?.epochs?.slice() || [];
    next.epoch = old?.epoch;
    next.captureFrom = today;
    if (!old) return;
    let days = dueDates(old, today);
    if (!days.length) return;
    if (localFields(old).length) {
      // The schedule freezes published facts only, never an open input draft.
      for (const day of days) addState(next, liveResults(old), day, writes, 'scheduled');
      return;
    }
    const auto = usesOrders(old);
    const facts = auto ? buildOrderFacts() : null;
    const example = old.source === 'Пример · демонстрационные данные';
    const frozen = { ...old, values: copy(old.values) };
    let prevStop = null;
    for (const day of days) {
      const stop = auto ? (old.end && day > old.end ? old.end : day) : 'manual';
      if (stop === prevStop) {
        next.frames.push({ ...next.frames.at(-1), day });
        continue;
      }
      if (auto) {
        if (day === old.day) frozen.values = copy(old.values);
        else fill(frozen, day, facts);
        if (frozen.ms.some(calculated)) delete next.epoch;
        frozen.source = old.source;
      }
      saveFrame(next, frozen, day, writes, example ? 'demo' : 'close');
      prevStop = stop;
    }
  }
  // Existing user rankings have no proven day-end state before the upgrade.
  // Provide examples only for the unmodified synthetic sample data.
  function readFrame(live, frame) {
    if (live._overall) return readOverallFrame(frame);
    return new Promise((ok, no) => {
      const request = storage.transaction('records', 'readonly').objectStore('records').get(frame.key);
      request.onerror = () => no(Error('Не удалось прочитать сохранённый рейтинг.'));
      request.onsuccess = () => {
        try {
          const buf = request.result,
            meta = live.epochs[frame.epoch],
            n = meta.ms.length,
            inputs = derivedInputs(meta),
            w = 3 + 2 * n + inputs.length;
          if (!buf || buf.length !== meta.people.length * w) throw Error('Состояние на эту дату недоступно.');
          const value = (v) => (Number.isNaN(v) ? null : v);
          const rows = meta.people.map((_, i) => {
            const k = i * w,
              person = meta.people[buf[k]],
              vals = [],
              part = [];
            for (let j = 0; j < n; j++) {
              vals.push(value(buf[k + 3 + 2 * j]));
              part.push(value(buf[k + 4 + 2 * j]));
            }
            const raw = inputs.length
              ? Object.fromEntries(inputs.map((f, j) => [f.id, value(buf[k + 3 + 2 * n + j])]))
              : undefined;
            return { ...person, place: value(buf[k + 1]), score: value(buf[k + 2]), vals, part, raw };
          });
          if (meta.placeMode) metricPlaces(rows, meta.ms, !!meta.completeRowsOnly);
          const legacyPartial = meta.placeMode && !meta.completeRowsOnly && n > 1 &&
            rows.some((p) => !p.place && p.metricPlaces.some(Number.isFinite));
          ok({ ...dateMeta(live, meta), _rows: rows, _frame: frame,
            _legacyPartial: !!legacyPartial, at: 'На ' + pretty(frame.day) });
        } catch (error) {
          no(error);
        }
      };
    });
  }
  function dateMeta(live, meta) {
    // Historical access can only be as wide as both the saved rules and today's permissions.
    return {
      ...meta,
      id: live.id,
      owner: live.owner,
      org: live.org,
      status: live.status,
      publishFrom: live.publishFrom || live.start,
      publishTo: live.publishTo,
      vis: live.vis === 'Только свой результат' ? live.vis : meta.vis,
    };
  }
  function accessibleFrames(live) {
    if (live._overall) return live.frames;
    if (!visible(live)) return [];
    const scope = (live.epochs || []).map((meta) => visible(dateMeta(live, meta)));
    return (live.frames || []).filter((f) => scope[f.epoch]);
  }
  let windowDates = null,
    updateSession = null;
  const localFields = (x) => x.ms.filter((m) => m.key !== 'orders');
  const canUpdate = (x) =>
    !!x && admin() && own(x) && x.type === 0 && lifecycle(x) === 1 && localFields(x).length > 0;
  const lastDay = (x) => (x.end && x.end < date() ? x.end : date());
  function requireDay(x, d) {
    if (!validDay(d) || d < x.start || d > lastDay(x))
      throw Error('Выберите дату в периоде рейтинга не позднее сегодняшней.');
  }
  function entryFrames(x) {
    return (x.frames || []).filter((f) => f.kind === 'entry');
  }
  function dataDayField(x, d) {
    return field(
      'Данные на дату',
      input('entryDay', d, 'type="date" required min="' + e(x.start) + '" max="' + e(lastDay(x)) + '"'),
    );
  }
  function addEntry(x, source, day, writes, method) {
    const bucket = { id: x.id, frames: [], epochs: x.epochs };
    saveFrame(bucket, source, day, writes, 'entry');
    const f = bucket.frames[0];
    const key = f.key + '/' + uid();
    writes.at(-1).key = key;
    Object.assign(f, { key, method, at: now(), by: me().id });
    const old = x.frames.find((a) => a.day === day);
    if (old?.kind === 'entry') f.revisions = [...(old.revisions || []), { ...old, revisions: undefined }];
    x.frames = x.frames
      .filter((a) => a.day !== day)
      .concat(f)
      .sort((a, b) => a.day.localeCompare(b.day));
    delete x.epoch;
    if (!usesOrders(source)) {
      for (let i = x.frames.indexOf(f) + 1; i < x.frames.length && x.frames[i].kind === 'close'; i++)
        x.frames[i] = { ...x.frames[i], epoch: f.epoch, key: f.key };
    }
    x.latestDay = entryFrames(x).at(-1).day;
  }
  function datePanel() {
    const to = windowDates?.to || (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(asofDay) ? asofDay : date());
    const from = windowDates?.from || to.slice(0, 8) + '01';
    return box(
      grid(
        field('С', input('rangeFrom', from, 'type="date" max="' + date() + '"')),
        field('По', input('rangeTo', to, 'type="date" max="' + date() + '"')),
      ),
      pair(btn('asof-live', 'Сегодня'), btn('range-show', 'Показать', 'primary')),
    );
  }
  function showWindow(from, to) {
    if (!validDay(from) || !validDay(to) || from > to || to > date())
      throw Error('Проверьте начало и конец периода. Будущие даты недоступны.');
    windowDates = { from, to };
    asofDay = to;
    dateView = null;
    panel = pid = null;
    paint();
  }
  // The cut-off selected by the viewer and the day of observation are distinct.
  function r2Automatic(x) {
    return !x._overall && x.ms.length > 0 && x.ms.every((m) => m.key === 'orders');
  }
  function r2Frames(x) {
    const frames = accessibleFrames(x);
    if (x._overall) return frames.filter((f) => f.day <= date());
    if (!visible(x)) return [];
    // The dashboard shows the last effective edition per date. History keeps each change.
    const dated = new Map();
    for (const f of [...frames, ...(x.snapshots || [])]) {
      if (f.noData || f.day > date() || !visible(dateMeta(x, x.epochs[f.epoch]))) continue;
      const before = dated.get(f.day);
      if (!before || (f.rev || 0) >= (before.rev || 0)) dated.set(f.day, f);
    }
    return [...dated.values()].sort((a,b) => a.day.localeCompare(b.day));
  }
  function r2Method(x) {
    if (!x) return '';
    const cols = x.ms
      .map((m) => [
        m.id,
        x._overall || byPlace(x) ? '' : m.name,
        m.key === 'orders' ? m.kind : '',
        m.unit || '',
        m.dir,
        m.min,
        m.max,
        round(m.w),
        m.method || '',
        m._rules || '',
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const gate = x.creditRule;
    const rule = gate && (gate.points || gate.excluded?.length || gate.metric || gate.top != null || gate.full)
      ? [gate, ...(gate.points || gate.excluded?.length ? [x.zoneBasis, x.zoneOrder, x.zones] : [])] : null;
    return JSON.stringify([x.type, x._overall ? '' : x.start, x._overall ? '' : x.end, x.miss, x.tie, cols, rule,
      byPlace(x), x.standard ?? null, !!x._legacyPartial, x.validDays ?? null]);
  }
  function r2Roster(x) {
    return JSON.stringify(
      calc(x)
        .map((p) => [p.id, !!p.place])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    );
  }
  function r2Compare(a, b) {
    const method = !!(a && b && r2Method(a) === r2Method(b));
    const roster = !!(a && b && r2Roster(a) === r2Roster(b));
    return {
      method,
      roster,
      comparable: method && roster,
      reason:
        !a || !b
          ? 'Нет предыдущей версии'
          : !method
            ? 'Изменились правила расчёта'
            : !roster
              ? 'Изменился состав школ с результатами'
              : '',
    };
  }
  function r2Day(x) {
    return x?._frame?.day || x?.latestDay || x?.day || '';
  }
  function r2Attach(x, base) {
    x._base = null;
    if (!base || !r2Day(base) || !r2Day(x)) return;
    if (r2Day(base) === r2Day(x)) {
      x._unchanged = true;
      return;
    }
    const check = r2Compare(x, base);
    x._comparison = check;
    x._compareDay = r2Day(base);
    if (!check.comparable) x._incomparable = true;
    if (check.method) {
      const previous = { ...base, byId: new Map(shown(base).map((p) => [p.id, p])) };
      if (check.roster) x._base = previous;
      else x._matchedBase = previous;
    }
  }
  async function r2ReadCurrent(live, frames) {
    if (live._overall) {
      const sources = await Promise.all((live._inputs || []).map((r) => r2ReadCurrent(r, r2Frames(r))));
      const valid = sources.filter((r) => r.latestDay || calc(r).some((p) => p.place && p.vals.some(Number.isFinite)));
      const result = overallResult(valid, date());
      return { ...live, ...result, latestDay: result.day };
    }
    if (r2Automatic(live)) {
      const current = liveResults(live);
      const day =
        lifecycle(live) === 1 ? (live.end && live.end < date() ? live.end : date()) : current.day || date();
      return { ...current, day, latestDay: day };
    }
    const last = live.latestDay && frameFor(live, live.latestDay);
    if (!last) {
      if (live.latestDay && isAuthor(live)) throw Error('Не найдена последняя версия рейтинга.');
      return {
        ...live,
        _empty: true,
        day: '',
        latestDay: '',
        _rows: live.people.map((p) => ({
          ...p,
          place: null,
          score: null,
          vals: live.ms.map(() => null),
          part: live.ms.map(() => null),
        })),
      };
    }
    const snap = await readFrame(live, last);
    const active = liveResults(live);
    if (live.published) {
      const day = active._asOf || last.day;
      return { ...active, _rows: calc(active), day, latestDay:day, _published: last };
    }
    const x = { ...live, ...snap, ...liveZoneSettings(live, snap), title: live.title,
      standard: live.standard, placeMode: true, includeOverall: live.includeOverall,
      day: last.day, latestDay: last.day, _published: last };
    delete x._frame;
    delete x._rows;
    const values = {};
    for (const p of snap._rows) values[p.id] = Object.fromEntries(snap.ms.map((m,i) => [m.id,p.vals[i]]));
    x.values = values;
    return fullCohort(x);
  }
  function rangeView(live, frames) {
    const today = date(),
      window = windowDates,
      monthly = !window && asofDay.length === 7;
    const month = monthly ? asofDay : null;
    const monthEnd = month
      ? new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10)
      : '';
    const from = window?.from || (month ? month + '-01' : asofDay);
    const to = window?.to || monthEnd || asofDay;
    const current =
      !to || (to >= today && from <= today && lifecycle(live) === 1 && (live._overall || r2Automatic(live)));
    const state = (dateView = { live, actor: me().id, day: asofDay, today, frames, result: null });
    const closing = to && from <= today ? frames.findLast((f) => f.day <= to) : null;
    const single = !from || from === to;
    const load = async () => {
      const x = current ? await r2ReadCurrent(live, frames) : closing ? await readFrame(live, closing) : null;
      if (!x || (to && (x._empty || (x._overall && !x.ms.length)))) {
        return { ...live, _frame: { day: to, kind: 'missing' }, _rows: [], _base: null, latestDay: '', day: '' };
      }
      const d = r2Day(x);
      x.day = x.latestDay = d;
      if (to && !x._frame) x._frame = { day: d, kind: 'live' };
      const start = single ? frames.findLast((f) => f.day < d) : frames.findLast((f) => f.day <= from);
      if (start) {
        if (start.day === d) x._unchanged = true;
        else r2Attach(x, await readFrame(live, start));
      } else if (!single && d) x._noStart = true;
      return x;
    };
    load()
      .then((result) => {
        if (dateView !== state || state.actor !== me()?.id) return;
        state.result = result;
        paint();
      })
      .catch((err) => {
        if (dateView === state) {
          state.problem = err.message;
          paint();
        }
      });
    return null;
  }
  // Entry drafts never replace published results. Stored versions own their schema and per-cell provenance.
  const sourceDate = (x, p, m) =>
    x.origins?.[p.id]?.[m.id]?.day || x._dates?.[x.ms.indexOf(m)] || x._frame?.day || x.latestDay || x.day;
  function ageLimitLabel(x) {
    return x.validDays == null ? 'Без ограничения' : x.validDays === 0 ? 'Только на дату расчёта' :
      'До ' + num(x.validDays) + ' дн. включительно';
  }
  function checkAgeLimit(x) {
    if (x.validDays != null && (!Number.isSafeInteger(x.validDays) || x.validDays < 0))
      throw Error('Укажите целое число дней от нуля или оставьте поле пустым.');
  }
  function expiredOn(x,stamp,day) {
    return x.validDays != null && !!stamp && Date.parse(day) - Date.parse(stamp) > x.validDays * 86400000;
  }
  function expiryHint(x,p,j) {
    if (p.vals[j] != null || x._overall || x.validDays == null) return false;
    return expiredOn(x,x.origins?.[p.id]?.[x.ms[j].id]?.day,x._asOf || r2Day(x));
  }
  const entryMethods = { manual: 'Ручной ввод', excel: 'Импорт из таблицы', same: 'Подтверждение' };
  const readValue = (x, p, m) => x?.values?.[p.id]?.[m.id] ?? null;
  const frameFor = (x, d) => entryFrames(x).find((f) => f.day === d);
  function updateDeadline(x) {
    if (![1,4].includes(lifecycle(x)) || !x.schedule || x.schedule.mode === 'off') return '';
    const from = x.latestDay ? dayAfter(x.latestDay) : x.schedule.since || x.captureFrom || date();
    return nextFix(x, from);
  }
  const reminder = (x) => {
    if (!canUpdate(x)) return '';
    const d = updateDeadline(x);
    if (!d) return '';
    return tag(
      (d < date() ? 'Обновление просрочено · ' : d === date() ? 'Внести сегодня · ' : 'Следующее обновление · ') +
        pretty(d),
      d <= date() ? 'bad' : '',
    );
  };
  function r2Home() {
    return (
      '<div class="rd-board">' +
      pair(
        '<div><h1>Рейтинги</h1>' + sm(D.orgs[me().org]?.name || 'Школы') + '</div>',
        create() && managementMenu(),
      ) +
      '<div class="rd-only">' +
      rdIcon('school') +
      'Школы</div><section class="r2-empty">' +
      '<div class="r2-symbol">' +
      rdIcon('school', 32) +
      '</div><h2>' +
      (create() ? 'Создайте первый рейтинг' : 'Пока нет опубликованных рейтингов') +
      '</h2>' +
      (create()
        ? row(btn('new', '＋ Создать рейтинг', 'primary'), fileAdmin() && btn('rf-files', 'Файлы рейтингов'))
        : '') +
      '</section></div>'
    );
  }
  function selectUpdate(key, fileId = null, day = null) {
    const base = db.items.find((t) => t.id === key && canUpdate(t));
    if (!base) throw Error('Выберите рейтинг с ручным вводом или импортом.');
    const start = day || lastDay(base);
    updateSession = {
      base,
      agenda: panel === 'agenda' ? agenda : updateSession?.agenda,
      listTop: panel === 'rd-list' ? ($('.rd-list-dialog .rd-content')?.scrollTop ?? 0) : updateSession?.listTop,
      day: start,
      mode: defaultMode(base, start),
      fileId,
      reason: '',
      dirty: false,
    };
    panel = 'update';
    paint();
  }
  let attachedFile = null;
  function startFromFile(fileId) {
    if (!fileAdmin() || !fileCatalog().some((r) => r.id === fileId)) return;
    attachedFile = fileId;
    panel = 'r2-pick';
    paint();
  }
  function defaultMode(x, day) {
    return entryFrames(x).some((f) => f.day <= day) ? 'partial' : 'full';
  }
  function updateOptions(s) {
    const f = frameFor(s.base, s.day);
    if (defaultMode(s.base, s.day) === 'full') return '';
    return box(
      f && info('За ' + pretty(f.day) + ' уже есть данные. Исправление сохранится отдельной редакцией.'),
      field(
        'Как обновить данные',
        sel('r2-mode', [
          ['partial', 'Обновить указанные школы'],
          ['full', 'Заменить все данные'],
        ], s.mode),
      ),
      '<small id="r2-mode-help">' + modeHelp(s) + '</small>',
    );
  }
  function modeHelp(s) {
    return s.mode === 'full'
      ? 'У школ без новых значений в этой версии не будет данных.'
      : 'Остальные значения сохранятся с исходными датами.' +
        (s.base.validDays != null ? ' Срок действия — ' + ageLimitLabel(s.base).toLowerCase() + '. Просроченные значения не переносятся.' : '');
  }
  function updatePanel() {
    const s = updateSession,
      x = s.base;
    if (panel === 'update-review') return reviewPanel();
    const prev = x.entryDraft;

    const action = (key, title, sub, visual) =>
      '<button type="button" class="r2-method" data-r="update-start" data-v="' +
      key +
      '"><span>' +
      visual +
      '</span><div><b>' +
      title +
      '</b>' +
      sm(sub) +
      '</div><strong>›</strong></button>';
    return box(
      '<div class="r2-title">' + e(x.title) + '</div>',
      prev &&
        !s.fileId &&
        pair(
          tag('Черновик · ' + pretty(prev.day)),
          row(btn('r2-resume', 'Продолжить'), btn('r2-drop', 'Удалить черновик', 'bare')),
        ),
      dataDayField(x, s.day),
      '<div id="r2-existing">' + updateOptions(s) + '</div>',
      s.fileId
        ? box(
            tag(fileCatalog().find((f) => f.id === s.fileId)?.name || ''),
            btn('update-start', 'Открыть таблицу', 'primary', 'excel'),
          )
        : '<div class="r2-methods">' +
            action('excel', 'Загрузить Excel', 'С компьютера или из файлов рейтингов', rdIcon('download')) +
            action('manual', 'Ввести вручную', 'Ввод или вставка значений в таблицу', '✎') +
            (x.latestDay ? '<div id="r2-repeat"' +
              (s.mode === 'partial' && !frameFor(x, s.day) ? '' : ' hidden') + '>' +
              action('same', 'Подтвердить без изменений', 'Повторить данные предыдущей версии', '✓') + '</div>' : '') +
            '</div>',
      pair(
        can('export') && btn('update-template', '↓ Пустой шаблон Excel', 'bare'),
        x.latestDay && btn('r2-history', 'История версий', 'bare'),
      ),
    );
  }
  function schemaCopy(base) {
    const { epochs, frames, snapshots, history, published, entryDraft, ...rest } = base;
    return { ...copy(rest), values: {}, origins: {}, pendingFiles: [], history: [] };
  }
  async function entryStart(s) {
    const x = s.base,
      day = s.day,
      all = entryFrames(x),
      exact = frameFor(x, day);
    if (!exact && !(day < x.latestDay)) requireDay(x, day);
    const baseline = all.findLast((f) => f.day < day);
    const prior = exact || baseline;
    // A correction must use the rules of the selected date, even after a later edit.
    const historical = exact || (day < x.latestDay ? baseline || all[0] : null);
    const draft = schemaCopy(x);
    if (historical)
      Object.assign(draft, { zoneOrder: 'asc', zoneBasis: 'score', creditRule: null, standard: null, placeMode: false }, copy(x.epochs[historical.epoch]), { origins: {}, values: {} });
    draft.title = x.title;
    draft.day = day;
    requireDay(draft, day);
    const before = prior ? await readFrame(x, prior) : null;
    const previous = before ? new Map(shown(before).map((p) => [p.id, p])) : new Map();
    const cols = new Map(before?.ms.map((m, i) => [m.id, i]));
    const more = exact && baseline ? await readFrame(x, baseline) : null;
    const orig = {};
    const oldDays = {};
    s.expired = 0;
    for (const p of draft.people) {
      const row = previous.get(p.id);
      if (!row) continue;
      for (const m of localFields(draft)) {
        const idx = cols.get(m.id),
          v = row.vals[idx];
        if (v == null || before.ms[idx].unit !== m.unit) continue;
        const stamp = before.origins?.[p.id]?.[m.id] || { day: prior.day, label: 'Предыдущая версия' };
        (orig[p.id] ??= {})[m.id] = v;
        (oldDays[p.id] ??= {})[m.id] = stamp.day || prior.day;
        if (s.mode === 'partial' && s.method !== 'same' && expiredOn(draft,stamp.day || prior.day,day)) {
          s.expired++;
          continue;
        }
        if (s.mode === 'partial' || s.method === 'same') {
          (draft.values[p.id] ??= {})[m.id] = v;
          rememberSource(
            draft,
            p,
            m,
            s.method === 'same'
              ? {
                  ...stamp,
                  day,
                  at: now(),
                  by: me().id,
                  label: 'Подтверждено',
                  confirmedFrom: stamp.day || prior.day,
                }
              : copy(stamp),
          );
        }
      }
    }
    if (
      !s.resume &&
      s.method === 'same' &&
      (!before ||
        exact ||
        !r2Compare({ ...draft, values: orig, validDays:before.validDays }, before).method ||
        draft.people.length !== previous.size ||
        draft.people.some((p) => !previous.has(p.id)))
    )
      throw Error(
        exact
          ? 'Данные за эту дату уже опубликованы. Для исправления выберите ввод или импорт.'
          : 'Нет предыдущей версии с такими же показателями и школами.',
      );
    Object.assign(s, { exact, prior, before, compareTo: exact ? more : before, orig, oldDays });
    return draft;
  }
  async function beginUpdate(method, resume = false) {
    const s = updateSession;
    if (!s || !canUpdate(s.base)) return;
    if (!resume) s.day = $('[data-f=entryDay]').value;
    s.method = method;
    if (!resume && (!s.choseMode || defaultMode(s.base, s.day) === 'full')) s.mode = defaultMode(s.base, s.day);
    const draft = await entryStart(s);
    if (updateSession !== s || panel !== 'update') return;
    edit = draft;
    if (resume) {
      const d = s.base.entryDraft;
      if (!matchesEntrySchema(d.schema, edit)) {
        edit = null;
        throw Error('Для черновика изменились показатели или состав школ.');
      }
      if (
        d.dependency !== (s.prior?.key || '') &&
        !await confirmAction('Исходные данные обновлены. Открыть черновик для проверки?')
      ) {
        edit = null;
        return;
      }
      Object.assign(edit, copy(d.input));
      s.fileRef = d.fileRef;
      s.reason = d.reason || '';
      s.dirty = true;
    }
    if (method === 'excel' && !resume) {
      startFile();
      paint();
      if (s.fileId) await fileAction('rf-use', s.fileId);
    } else {
      openGrid();
      if (method === 'same' && !resume) prepareReview();
      else paint();
    }
  }
  const entrySchema = (x) => JSON.stringify([x.people.map((p) => p.id), x.ms, x.start, x.end, x.miss]);
  const inputSignature = (ms) => JSON.stringify(ms.map((m) =>
    [m.id, m.key, m.kind, m.unit, m.min, m.max, m.method, m.expr, m.args?.map((a) => a.id)]));
  const sameMeasures = (a,b) => a.start === b.start && a.end === b.end &&
    inputSignature(a.ms) === inputSignature(b.ms);
  const sameInputs = (a,b) => sameMeasures(a,b) && (a.includeOverall ||
      JSON.stringify(a.people.map((p) => p.id)) === JSON.stringify(b.people.map((p) => p.id)));
  const firstEntry = (x) => !x.published && !x.latestDay && !entryFrames(x).length;
  function matchesEntrySchema(schema, x) {
    const current = entrySchema(x);
    if (schema === current) return true;
    // Earlier drafts appended colour thresholds, which never affect the entered values.
    const saved = JSON.parse(schema || 'null');
    if (!Array.isArray(saved) || !Array.isArray(saved[1])) return false;
    return sameInputs(x, { people: saved[0].map((id) => ({ id })), ms: saved[1], start: saved[2], end: saved[3] });
  }
  function openGrid() {
    work = { fields: localFields(edit), dirty: new Map(), search: '', ix: edit.people.map((_, i) => i) };
    panel = 'values';
  }
  function deltaText(v, old, stamp) {
    if (dataInvalidNumber(v)) return 'Ошибка';
    if (v == null) return '—';
    if (stamp?.day && stamp.day !== updateSession.day)
      return '<span class="r2-old">' + pretty(stamp.day) + '</span>';
    return old == null ? 'Новое' : rdSigned(round(v - old));
  }
  const dataInvalidNumber = (v) => v != null && !Number.isFinite(v);
  function r2Grid() {
    const s = updateSession;
    const heads = ['Школа', ...work.fields.flatMap((m) => ['Было', entryLabel(m), 'Изменение'])];
    const rows = edit.people.map((p, i) => {
      const cells = work.fields.flatMap((m, j) => {
        const k = 'v' + i + '_' + j,
          old = s.orig[p.id]?.[m.id],
          v = readValue(edit, p, m),
          stamp = edit.origins?.[p.id]?.[m.id];
        const raw = work.dirty.get(k)?.raw ?? v ?? '';
        return [
          num(old) + (old != null ? sm(pretty(s.oldDays[p.id][m.id])) : ''),
          input(
            k,
            raw,
            'class="score" inputmode="decimal" autocomplete="off" aria-label="' +
              e(m.name + ' · ' + p.name) +
              '" aria-invalid="' +
              dataError(m, fdNumber(raw)) +
              '"',
          ),
          '<span id="r2-' + k + '">' + deltaText(fdNumber(raw), old, stamp) + '</span>',
        ];
      });
      return tr(['<b>' + e(p.name) + '</b>' + sm(p.id), ...cells]);
    });
    return box(
      r2EntryTitle(),
      pair(
        input(
          'fileSearch',
          work.search,
          'type="search" placeholder="Поиск школы или ID" aria-label="Поиск школы"',
        ),
        s.method === 'excel' && btn('r2-reimport', 'Выбрать другой файл'),
      ),
      '<div class="r2-grid">' + table(heads, rows) + '</div>',
      pair(
        btn('r2-cancel', 'Назад', 'bare'),
        row(btn('r2-draft', 'Сохранить черновик'), btn('applyvalues', 'Проверить →', 'primary')),
      ),
    );
  }
  function r2EntryTitle() {
    const s = updateSession;
    return pair(
      '<b>' + e(s.base.title) + ' · ' + pretty(s.day) + '</b>',
      tag(
        s.exact
          ? 'Исправление'
          : s.method === 'same'
            ? 'Подтверждение'
            : !s.prior
              ? 'Первые данные'
              : s.mode === 'full' ? 'Замена всех данных' : 'Частичное обновление',
      ),
    );
  }
  function gridInput(k, v, el) {
    if (k === 'fileSearch') {
      work.search = v;
      const term = norm(v);
      work.ix = [];
      document.querySelectorAll('#rr .r2-grid tbody tr').forEach((r, i) => {
        const p = edit.people[i];
        r.hidden = !norm([p.id, p.name, p.sub].join(' ')).includes(term);
        if (!r.hidden) work.ix.push(i);
      });
      return;
    }
    const match = /^v(\d+)_(\d+)$/.exec(k);
    if (!match) return;
    const p = edit.people[+match[1]],
      m = work.fields[+match[2]],
      val = fdNumber(v);
    updateSession.dirty = true;
    work.dirty.set(k, { p, m, raw: v });
    el.setAttribute('aria-invalid', String((v.includes('%') && m.unit !== 'percent') || dataError(m, val)));
    $('#r2-' + k).innerHTML = deltaText(val, updateSession.orig[p.id]?.[m.id]);
  }
  document.addEventListener('paste', (ev) => {
    if (!updateSession || panel !== 'values' || busy) return;
    const key = /^v(\d+)_(\d+)$/.exec(ev.target.dataset.f || '');
    if (!key) return;
    const data = ev.clipboardData?.getData('text/plain') || '';
    if (!/[\t\n\r]/.test(data)) return;
    ev.preventDefault();
    const start = work.ix.indexOf(+key[1]),
      j = +key[2],
      rows = data
        .replace(/\r/g, '')
        .replace(/\n$/, '')
        .split('\n')
        .map((r) => r.split('\t'));
    if (start < 0 || rows.length + start > work.ix.length || rows.some((r) => r.length + j > work.fields.length))
      return error(Error('Диапазон больше доступной таблицы. Вставьте только значения показателей.'));
    rows.forEach((r, i) =>
      r.forEach((raw, col) => {
        const k = 'v' + work.ix[start + i] + '_' + (j + col),
          el = $('[data-f="' + k + '"]');
        el.value = raw;
        gridInput(k, raw, el);
      }),
    );
  });
  function flushGrid() {
    for (const { p, m, raw } of work.dirty.values())
      if ((String(raw).includes('%') && m.unit !== 'percent') || dataError(m, fdNumber(raw)))
        throw Error(p.name + ' · ' + m.name + ' · ' + inputError(m));
    if (work.dirty.size && updateSession.method !== 'manual') updateSession.manual = true;
    for (const { p, m, raw } of work.dirty.values()) {
      const val = fdNumber(raw);
      (edit.values[p.id] ??= {})[m.id] = val;
      rememberSource(edit, p, m, { label: 'Ручной ввод', day: updateSession.day, at: now(), by: me().id });
    }
    work.dirty.clear();
  }
  function prepareReview() {
    const s = updateSession;
    flushGrid();
    fill(edit, s.day);
    validate(edit);
    panel = 'update-review';
    paint();
  }
  function proposedEntry(s) {
    if (s.base.latestDay && s.day < s.base.latestDay) return s.base;
    return {
      ...s.base,
      latestDay: s.day,
      published: { ...framePeriod(edit), day: s.day, values: edit.values },
    };
  }
  function publicationWarnings(s, impact) {
    const lost = s.before && changeOfPlaces(shown(s.before), calc(edit)).lost;
    const warnings = lost && lost !== impact?.lost ? [lossMessage(lost, false)] : [];
    const fields = localFields(edit);
    const carried = edit.people.filter((p) => fields.some((m) =>
      readValue(edit, p, m) != null && edit.origins?.[p.id]?.[m.id]?.day < s.day
    )).length;
    if (carried) warnings.push(
      'Школ с данными за прошлые даты — ' + carried +
      '. В полных строках они войдут в расчёт. Чтобы исключить старые значения, очистите их при вводе или выберите «Заменить все данные».'
    );
    return warnings;
  }
  function publicationPreview(s, results, impact) {
    const before = s.before ? shown(s.before) : [];
    const changes = changeOfPlaces(before, results);
    const received = results.filter((p) => localFields(edit).some((m) => {
      const stamp = edit.origins?.[p.id]?.[m.id];
      if (stamp?.day !== s.day || readValue(edit, p, m) == null) return false;
      return !s.exact || readValue(edit, p, m) !== s.orig[p.id]?.[m.id] ||
        stamp.at !== s.before.origins?.[p.id]?.[m.id]?.at;
    })).length;
    const stats = [
      ['Получат данные', received],
      ['Изменится результат', changes.changed],
      ['Получат место', changes.gained],
      ['Потеряют место', changes.lost],
    ];
    return '<section class="r2-consequences"><b>После публикации</b><div class="r2-effect-list">' +
      stats.map(([title, n]) => '<span>' + title + ' <b>' + n + '</b></span>').join('') +
      '</div>' + impactPanel(impact, publicationWarnings(s, impact)) +
      (!impact ? sm('Общий рейтинг не изменится') : '') + '</section>';
  }
  function approvePublication(s) {
    const impact = overallImpact(proposedEntry(s));
    return approveImpact(impact, 'Опубликовать данные?', publicationWarnings(s, impact));
  }
  function reviewPanel() {
    const s = updateSession,
      results = calc(edit),
      local = localFields(edit);
    let no = 0,
      partial = 0,
      fresh = 0,
      carried = 0;
    const prev = new Map((s.compareTo ? shown(s.compareTo) : []).map((r) => [r.id, r]));
    const compare = s.compareTo && r2Compare(edit, s.compareTo);
    const rows = results.map((p) => {
      const stamps = local.map((m) =>
        readValue(edit, p, m) == null ? '' : edit.origins?.[p.id]?.[m.id]?.day || s.day,
      );
      const n = p.vals.filter((v) => v != null).length,
        old = stamps.filter((d) => d && d !== s.day).sort()[0];
      if (!n) no++;
      else if (n < p.vals.length) partial++;
      else if (old) carried++;
      else fresh++;
      const q = prev.get(p.id);
      const move = compare?.comparable && p.place && q?.place ? q.place - p.place : null;
      return tr([
        num(p.place),
        '<b>' + e(p.name) + '</b>',
        ...p.vals.map(
          (v, i) =>
            num(v) +
            (v != null && edit.origins[p.id]?.[edit.ms[i].id]?.day < s.day
              ? sm('от ' + pretty(edit.origins[p.id][edit.ms[i].id].day))
              : ''),
        ),
        edit.includeOverall && byPlace(edit) ? decisionLabel(countedPlace(edit,p)) : zoneScore(edit, p),
        rdMove(move),
      ]);
    });
    const impact = overallImpact(proposedEntry(s));
    const details = [
      ['Актуальные', fresh],
      ['Перенесены', carried],
      ['Неполные', partial],
      ['Нет данных', no],
    ];
    return box(
      r2EntryTitle(),
      s.expired && info('Значений за пределами срока действия — ' + s.expired + '. Они не перенесены.'),
      '<div class="r2-stats">' +
        details.map(([title, n]) => '<div>' + sm(title) + '<b>' + n + '</b></div>').join('') +
        '</div>',
      publicationPreview(s, results, impact),
      s.exact &&
        field(
          'Причина исправления',
          input('r2-reason', s.reason, 'maxlength="240" required placeholder="Что изменилось"'),
        ),
      !byPlace(edit) && edit.miss !== 'Без места' &&
        no + partial > 0 &&
        info('Пропуски получат 0 баллов · школ — ' + (no + partial)),
      compare && !compare.comparable && sm(compare.reason || 'Состав или правила изменились'),
      table(['Место', 'Школа', ...edit.ms.map(metricLabel), edit.includeOverall && byPlace(edit) ? 'Для общего расчёта' : resultTitle(edit), 'Динамика'], rows),
      pair(
        btn('update-back', '← Назад', 'bare'),
        row(
          btn('r2-draft', 'Сохранить черновик'),
          btn('update-save', s.exact ? 'Опубликовать исправление' : 'Опубликовать', 'primary'),
        ),
      ),
    );
  }
  async function saveDraft(drop = false) {
    const s = updateSession,
      x = s.base;
    if (!canUpdate(x) || !db.items.includes(x)) throw Error('Рейтинг изменился. Откройте его заново.');
    const y = { ...x };
    if (drop) {
      if (!await confirmAction('Удалить черновик данных?')) return;
      delete y.entryDraft;
    } else {
      if (panel === 'values') flushGrid();
      if (x.entryDraft && !s.resume && !await confirmAction('Заменить черновик за ' + pretty(x.entryDraft.day) + '?')) return;
      const { values, origins, pendingFiles, importScheme } = edit;
      // A unit selected during the first import belongs to the draft until publication.
      const newUnits = firstEntry(x) && entrySchema(edit) !== entrySchema(x);
      y.entryDraft = {
        fileRef: s.fileRef,
        day: s.day,
        method: s.method,
        mode: s.mode,
        manual: s.manual,
        reason: s.reason,
        schema: entrySchema(newUnits ? x : edit),
        dependency: s.prior?.key || '',
        input: copy({ values, origins, pendingFiles, importScheme, ...(newUnits ? { ms: edit.ms } : {}) }),
      };
    }
    busy = true;
    try {
      await store({ ...db, items: db.items.map((t) => (t === x ? y : t)) });
    } finally {
      busy = false;
    }
    reset();
    if (s.agenda) restoreAgenda(s.agenda);
    else {
      id = y.id;
      paint();
    }
    toast(drop ? 'Черновик удалён' : 'Черновик сохранён');
  }
  async function commitUpdate() {
    const s = updateSession,
      x = s?.base;
    if (panel !== 'update-review' || !canUpdate(x) || !edit || x.id !== edit.id || !db.items.includes(x))
      throw Error('Обновите страницу.');
    if (
      x.entryDraft?.day === s.day &&
      !s.resume &&
      !await confirmAction('Публикация заменит черновик за эту дату. Продолжить?')
    )
      return;
    if (s.exact && !s.reason.trim()) throw Error('Укажите причину исправления.');
    requireDay(edit, s.day);
    checkScope(edit);
    validate(edit);
    if (!await approvePublication(s)) return;
    const writes = [],
      y = copy(x),
      frozen = copy(edit);
    compactInput(frozen);
    markData(frozen);
    if (firstEntry(x)) y.ms = copy(frozen.ms);
    inheritDates(x, y, writes);
    addEntry(
      y,
      frozen,
      s.day,
      writes,
      s.manual && s.method !== 'manual' ? entryMethods[s.method] + ' и правки' : entryMethods[s.method],
    );
    const f = frameFor(y, s.day);
    y.lastUpdateKey = f.key;
    f.reason = s.reason.trim();
    f.fileIds = [
      ...new Set([...(s.fileRef ? [s.fileRef] : []), ...(frozen.pendingFiles || []).map((t) => t.meta.id)]),
    ];
    f.total = frozen.people.length;
    f.complete = calc(frozen).filter((p) => p.vals.every((v) => v != null)).length;
    if (s.day === y.latestDay) {
      y.published = { ...framePeriod(frozen), values: copy(frozen.values), day: s.day };
      y.nextMethod = !sameInputs(y, y.published);
      y.day = s.day;
      y.origins = copy(frozen.origins);
      y.values = copy(frozen.values);
      y.at = now();
      y.dataPeriod = frozen.dataPeriod;
    }
    if (s.resume || y.entryDraft?.day === s.day) delete y.entryDraft;
    y.importScheme = edit.importScheme || x.importScheme;
    y.pendingFiles = frozen.pendingFiles;
    const next = { ...db, items: db.items.map((t) => (t === x ? y : t)) };
    recordFiles(y, next, writes);
    busy = true;
    try {
      await store(next, writes, '', null, 'data');
    } finally {
      busy = false;
    }
    if (updateSession !== s) return;
    reset();
    if (s.agenda) restoreAgenda(s.agenda);
    else {
      id = y.id;
      if (s.day !== y.latestDay) showWindow(s.day, s.day);
      else paint();
    }
    toast('Опубликовано за ' + pretty(s.day));
  }
  function versionDialog(x, title, action, content, detail = false) {
    return `<div class="shade rd-overlay rd-card-shade">
      <section class="drawer rd-modal rd-card r2-history-dialog${detail ? ' r2-history-detail' : ''}" role="dialog" aria-modal="true" aria-labelledby="r2-history-heading">
        <header class="rd-modal-header">
          <div class="rd-identity">
            <span class="rd-symbol">${rdIcon('history', 23)}</span>
            <div class="r2-history-name">
              <h2 id="r2-history-heading" tabindex="-1">${e(title)}</h2>
              <small>Рейтинг «${e(x.title)}»</small>
            </div>
            ${action || ''}
            <button type="button" class="bare" data-r="close" aria-label="Закрыть">${rdIcon('close', 19)}</button>
          </div>
        </header>
        <div class="rd-content"><div id="rerror" role="alert"></div>${content}</div>
      </section>
    </div>`;
  }
  function versionByline(f) {
    return `<div class="r2-byline">
      <span>${rdIcon('author', 15)}${e(D.people[f.by]?.name || 'Администратор')}</span>
      <span>${rdIcon('clock', 15)}${e(f.at)}</span>
    </div>`;
  }
  function versionCoverage(f) {
    if (!Number.isFinite(f.complete) || !f.total) return '';
    const share = Math.min(100, Math.max(0, (100 * f.complete) / f.total));
    return `<div class="r2-coverage">
      <span><b>${num(f.complete)}</b> из ${num(f.total)} ${plural(f.total, ['школы', 'школ', 'школ'])}</span>
      <div aria-hidden="true"><i class="${share === 100 ? 'full' : ''}" style="width:${share}%"></i></div>
    </div>`;
  }
  function versionFiles(x, f, catalog) {
    if (!catalog.size) return '';
    const ids = new Set(f.fileIds || []);
    for (const row of Object.values(x.epochs[f.epoch]?.origins || {}))
      for (const value of Object.values(row)) if (value?.file) ids.add(value.file);
    const links = [...ids]
      .map((id) => catalog.get(id))
      .filter(Boolean)
      .map((file) =>
        btn('r2-file', rdIcon('download', 15) + '<span>' + e(file.name) + '</span>', 'bare', file.id),
      );
    return links.length ? '<div class="r2-history-files">' + links.join('') + '</div>' : '';
  }
  function versionRevisions(f) {
    if (!f.revisions?.length) return '';
    const rows = [...f.revisions, f];
    return `<details data-day="${e(f.day)}">
      <summary>${rdIcon('chevron', 16)}Редакции <span>${rows.length}</span></summary>
      <div class="r2-change-list">${rows
        .map(
          (r, i) => `<div class="r2-change">
        ${btn('r2-version', 'Редакция ' + (i + 1) + rdIcon('chevron', 14), 'bare', f.day + '|' + i)}
        <div>${versionByline(r)}${r.reason ? '<p>' + e(r.reason) + '</p>' : ''}</div>
      </div>`,
        )
        .reverse()
        .join('')}</div>
    </details>`;
  }
  function lastUpdate(x) {
    const frames = entryFrames(x);
    // Older ratings predate the explicit publication key. Prefer the most recent action.
    const ordering = (f) => {
      const m = /^(\d\d)\.(\d\d)\.(\d{4}),?\s+(\d\d:\d\d:\d\d)/.exec(f.at || '');
      return m ? m[3] + '-' + m[2] + '-' + m[1] + ' ' + m[4] : f.day;
    };
    const last = x.lastUpdateKey === undefined
      ? frames.reduce((prev, item) => !prev || ordering(prev) <= ordering(item) ? item : prev, null)
      : frames.find((f) => f.key === x.lastUpdateKey);
    return last && (last.revisions?.length || frames.length > 1) ? last : null;
  }
  function cancelledHistory(x) {
    if (!x.cancelledEntries?.length) return '';
    return '<details class="r2-undo-log" data-day="cancelled"><summary>Отменённые обновления · ' +
      x.cancelledEntries.length + '</summary>' + x.cancelledEntries.map((a, i) =>
        '<div class="r2-change">' + btn('r2-version', pretty(a.entry.day) + rdIcon('chevron', 14), 'bare', 'cancelled|' + i) +
        '<div>' + versionByline(a) + '<p>' + e(a.description) + '</p></div></div>'
      ).reverse().join('') + '</details>';
  }
  async function undoLatest(x, key) {
    if (panel !== 'r2-history' || !canUpdate(x) || !db.items.includes(x)) return;
    const last = lastUpdate(x);
    if (!last || key !== last.key) throw Error('Обновите историю версий.');
    const revisions = last.revisions || [];
    const prior = revisions.at(-1);
    const restored = prior && { ...prior, revisions: revisions.slice(0, -1) };
    const y = { ...x, frames: x.frames.flatMap((f) => f !== last ? [f] : restored ? [restored] : []) };
    const active = entryFrames(y).at(-1);
    const description = restored
      ? 'Восстановлена редакция ' + revisions.length + ' за ' + pretty(last.day)
      : 'Отменена публикация за ' + pretty(last.day) + '. Актуальная версия — ' + pretty(active.day);
    const question = restored
      ? 'Восстановить редакцию ' + revisions.length + ' за ' + pretty(last.day) + '?'
      : 'Отменить публикацию за ' + pretty(last.day) + '? Актуальной будет версия за ' + pretty(active.day) + '.';
    busy = true;
    try {
      if (last.day === x.latestDay) {
        const previous = await readFrame(x, active);
        checkScope(previous);
        // The archived snapshot already has the facts and rules for this date.
        // Rehydrate the current view without querying live assignments or reimporting a file.
        const values = {};
        for (const row of previous._rows) {
          const cells = { ...row.raw };
          previous.ms.forEach((m, j) => {
            if (!calculated(m) && row.vals[j] != null) cells[m.id] = row.vals[j];
          });
          values[row.id] = cells;
        }
        y.latestDay = y.day = active.day;
        y.published = { ...x.epochs[active.epoch], day: active.day, values };
        y.values = copy(values);
        y.origins = copy(y.published.origins || {});
        y.nextMethod = !sameInputs(y, y.published);
        y.dataPeriod = periodKey(y.published);
      }
      if (panel !== 'r2-history' || get() !== x || !canUpdate(x)) return;
      const impact = overallImpact(y);
      if (impact?.blocked) throw Error(impact.warning);
      if (!await confirmAction([question, impact?.summary, impact?.warning, 'Отменённые данные останутся в истории.']
        .filter(Boolean).join('\n\n'))) return;
      const { revisions: omitted, ...entry } = last;
      y.at = now();
      y.lastUpdateKey = null;
      y.cancelledEntries = [...(x.cancelledEntries || []), {
        entry, by: me().id, at: y.at, description, restoredKey: (restored || active).key,
      }];
      await store({ ...db, items: db.items.map((item) => item === x ? y : item) }, [], '', null, 'undo');
      if (id !== y.id || !canUpdate(y)) return;
      clearDay();
      panel = null;
      paint();
      toast(description);
    } finally {
      busy = false;
    }
  }
  function versionsPanel(x) {
    if (!x || !visible(x)) return '';
    const frames = accessibleFrames(x)
      .filter((f) => f.kind === 'entry')
      .reverse();
    const owner = canUpdate(x);
    const last = owner && lastUpdate(x);
    const catalog = new Map(
      owner && fileAdmin() && can('export') ? fileCatalog().map((file) => [file.id, file]) : [],
    );
    const items = frames
      .map(
        (f) => `<article>
      <div class="r2-date-row">
        <div class="r2-date-info">
          <div class="r2-date-heading">
            ${btn('entry-show', pretty(f.day), 'r2-link', f.day)}
            ${f.day === x.latestDay ? '<span class="r2-latest">Актуальная</span>' : ''}
          </div>
          <small>${e(f.method)}</small>
        </div>
        ${versionCoverage(f)}
        <div class="r2-version-actions">
          ${owner ? btn('r2-correct', rdIcon('edit', 15) + 'Исправить', '', f.day) : ''}
          ${btn('entry-show', 'Открыть' + rdIcon('chevron', 15), '', f.day)}
        </div>
      </div>
      ${
        owner
          ? versionFiles(x, f, catalog) +
            '<div class="r2-date-footer">' +
            versionByline(f) +
            versionRevisions(f) +
            '</div>'
          : ''
      }
    </article>`,
      )
      .join('');
    return versionDialog(
      x,
      'История версий',
      owner && btn('update', rdIcon('plus', 17) + 'Внести данные', 'primary'),
      items ? '<div class="r2-versions">' +
        (last ? '<div class="r2-undo-tools">' + btn('r2-undo', 'Отменить последнее обновление', '', last.key) +
          sm(pretty(last.day) + ' · ' + last.method) + '</div>' : '') +
        items + (owner ? cancelledHistory(x) : '') + '</div>' : sm('Нет опубликованных версий.'),
    );
  }
  let r2Revision = null;
  async function revisionPanel(key) {
    const x = get(),
      [d, k] = key.split('|');
    if (!canUpdate(x) || panel !== 'r2-history') return;
    const cancelled = d === 'cancelled' && x.cancelledEntries?.[+k];
    const f = frameFor(x, d);
    if (!cancelled && !f?.revisions?.length) return;
    const r = cancelled ? cancelled.entry : [...f.revisions, f][+k];
    if (!r) return;
    const old = await readFrame(x, r);
    if (panel !== 'r2-history' || x !== get() || !canUpdate(x)) return;
    const content =
      `<div class="r2-detail-meta">
      <div class="r2-detail-title"><b>${pretty(r.day)} · ${cancelled ? 'Отменено' : 'Редакция ' + (+k + 1)}</b>${versionByline(r)}</div>
      ${cancelled ? '<p>' + e(cancelled.description) + '</p>' + versionByline(cancelled) : ''}
      ${r.reason ? '<p>' + e(r.reason) + '</p>' : ''}
      </div>` +
      table(
        ['Школа', ...old.ms.map(metricLabel), resultTitle(old), 'Место'],
        shown(old).map((p) => tr([e(p.name), ...p.vals.map(num), num(p.score), num(p.place)])),
      );
    r2Revision = {
      owner: me().id,
      id: x.id,
      key,
      content,
      top: $('.r2-history-dialog .rd-content')?.scrollTop || 0,
      opened: [...document.querySelectorAll('#rr .r2-versions details[open]')].map((el) => el.dataset.day),
    };
    panel = 'r2-version';
    paint();
    $('#r2-history-heading')?.focus({ preventScroll: true });
  }
  function showVersions() {
    const previous = panel === 'r2-version' ? r2Revision : null;
    if (updateSession?.base && updateSession.base.id !== id) rdOpen(updateSession.base.id);
    updateSession = null;
    r2Revision = null;
    panel = 'r2-history';
    paint();
    if (previous && previous.id === id && previous.owner === me().id) {
      const content = $('.r2-history-dialog .rd-content');
      if (!content) return;
      for (const entry of content.querySelectorAll('details'))
        entry.open = previous.opened.includes(entry.dataset.day);
      content.scrollTop = previous.top;
      content
        .querySelector('[data-r="r2-version"][data-v="' + previous.key + '"]')
        ?.focus({ preventScroll: true });
    } else $('#r2-history-heading')?.focus({ preventScroll: true });
  }
  async function cancelEntry(back = false) {
    const s = updateSession;
    if ((s.dirty || panel === 'update-review' || imp?.book) && !await confirmAction('Выйти без сохранения введённых данных?'))
      return;
    edit = imp = work = null;
    if (back || panel !== 'update') {
      selectUpdate(s.base.id, s.fileId, s.day);
      return;
    }
    updateSession = null;
    if (s.agenda) return restoreAgenda(s.agenda);
    panel = s.listTop != null ? 'rd-list' : null;
    paint();
    if (panel === 'rd-list') focusRatingList('rd-entry', s.base.id, s.listTop);
  }
  let asofDay = '',
    dateView = null;
  function clearDay() {
    sorts = {};
    windowDates = null;
    asofDay = '';
    dateView = null;
  }
  function viewAt(live) {
    if (!live || edit || !live.status) return live;
    if (
      dateView?.live === live &&
      dateView.day === asofDay &&
      dateView.actor === me().id &&
      dateView.today === date()
    )
      return dateView.result;
    return rangeView(live, r2Frames(live));
  }

  const fixModes = [
    ['daily', 'В конце каждого дня'],
    ['weekly', 'В конце недели (воскресенье)'],
    ['monthly', 'В последний день месяца'],
    ['custom', 'Произвольные даты'],
  ];
  function fixStart(x) {
    return [x.publishFrom, x.start, date()].filter(Boolean).sort().at(-1);
  }
  function fixIssue(x, day) {
    if (!validDay(day)) return 'Укажите дату.';
    if (day < fixStart(x)) return 'Выберите дату не раньше ' + pretty(fixStart(x)) + '.';
    const end = scheduleEnd(x);
    if (end && day > end) return 'Выберите дату не позже ' + pretty(end) + '.';
    return '';
  }
  const wizardModes = (x) =>
    localFields(x).length
      ? [
          ['off', 'Без расписания'],
          ['daily', 'Каждый день'],
          ['weekly', 'Еженедельно'],
          ['monthly', 'Ежемесячно'],
          ['quarterly', 'Ежеквартально'],
          ['custom', 'Выбрать даты'],
        ]
      : fixModes;
  function scheduleText(rule, full = false) {
    const day = rule?.day ? rule.day + '-го числа' : 'в последний день';
    switch (rule?.mode) {
      case 'daily': return 'Каждый день';
      case 'weekly': return 'Еженедельно, ' + weekdays[rule.weekday ?? 0].toLowerCase();
      case 'monthly': return rule.day ? 'Ежемесячно, ' + day : 'В последний день месяца';
      case 'quarterly': return (rule.month ?? 3) === 3 && !rule.day ? 'В последний день квартала'
        : quarterMonths[(rule.month ?? 3) - 1] + ' месяц квартала, ' + day;
      case 'custom': return full ? rule.dates.map(pretty).join(', ') : 'По выбранным датам';
      default: return 'Без расписания';
    }
  }
  function scheduleRule(s) {
    const rule = { mode: s.mode, dates: s.mode === 'custom' ? [...(s.dates || [])].sort() : [] };
    const read = (key, min, max, fallback) => {
      const n = s[key] ?? fallback;
      if (!Number.isInteger(n) || n < min || n > max) throw Error('Проверьте график обновления.');
      rule[key] = n;
    };
    if (s.mode === 'weekly') read('weekday', 0, 6, 0);
    if (s.mode === 'quarterly') read('month', 1, 3, 3);
    if (s.mode === 'monthly' || s.mode === 'quarterly') read('day', 0, 31, 0);
    return rule;
  }
  function validateSchedule(x, old) {
    const choices = wizardModes(x);
    const mode = x.schedule?.mode || choices[0][0];
    if (!choices.some(([key]) => key === mode)) throw Error('Выберите расписание.');
    const rule = scheduleRule(x.schedule || {mode});
    const { dates } = rule;
    if (mode === 'custom' && !dates.length) throw Error('Добавьте хотя бы одну дату.');
    if (new Set(dates).size !== dates.length) throw Error('Удалите повторяющиеся даты.');
    const kept = new Set(old?.status && old.schedule?.mode === 'custom' ? old.schedule.dates : []);
    for (const d of dates) {
      if (d < date() && kept.has(d) && d >= x.start && (!x.end || d <= x.end)) continue;
      const issue = fixIssue(x, d);
      if (issue) throw Error(issue);
    }
    // Saving a different field must not shift a missed deadline. A newly
    // configured cadence starts today, never in the middle of past data.
    if (mode !== 'off') {
      const same = old?.status && old.schedule && (
        (mode === 'custom' && old.schedule.mode === 'custom') ||
        JSON.stringify(scheduleRule(old.schedule)) === JSON.stringify(rule));
      if (!same) rule.since = date();
      else if (old.schedule.since) rule.since = old.schedule.since;
      else if (!old.latestDay) rule.since = old.captureFrom || date();
    }
    x.schedule = rule;
  }
  function scheduleUI(x) {
    const modes = wizardModes(x);
    const schedule = x.schedule || { mode: modes[0][0], dates: [] };
    const custom = schedule.mode === 'custom';
    const dates = schedule.dates || [];
    const repeat = schedule.mode === 'weekly'
      ? field('День недели', sel('fix-weekday', [1,2,3,4,5,6,0].map(n => [n,weekdays[n]]), schedule.weekday ?? 0))
      : ['monthly','quarterly'].includes(schedule.mode) && box(
          schedule.mode === 'quarterly' && field('Месяц квартала',
            sel('fix-month', quarterMonths.map((label,i) => [i+1,label]), schedule.month ?? 3)),
          field('Число месяца', sel('fix-day', [[0,'Последний день'],
            ...Array.from({ length: 31 }, (_,i) => [i+1, String(i+1)])], schedule.day ?? 0)),
        );
    const add =
      custom &&
      '<div class="rr-fix-add">' +
        input(
          'fix-date',
          '',
          'type="date" aria-label="Дата" min="' +
            e(fixStart(x)) +
            '"' +
            (scheduleEnd(x) ? ' max="' + e(scheduleEnd(x)) + '"' : ''),
        ) +
        btn('fix-add', '＋ Добавить') +
        '<small class="bad" role="alert"></small></div>';
    const list =
      custom &&
      dates.length > 0 &&
      '<div class="rr-fix-dates">' +
        dates
          .map((day) => {
            const shown = e(pretty(day));
            return (
              '<span>' +
              shown +
              '<button type="button" class="bare" data-r="fix-remove" data-v="' +
              e(day) +
              '" aria-label="Убрать дату ' +
              shown +
              '">×</button></span>'
            );
          })
          .join('') +
        '</div>';
    return (
      '<div class="rr-fix-card">' +
      box(field('График обновления', sel('fix-mode', modes, schedule.mode)), repeat, add, list) +
      '</div>'
    );
  }
  function refreshScheduleUI() {
    const block = $('.rr-fix-card');
    if (block && edit) block.outerHTML = scheduleUI(edit);
  }
  function scheduleInput(k, v, el) {
    if (k === 'fix-mode') {
      edit.schedule = { dates: [], ...edit.schedule, mode: v };
      refreshScheduleUI();
      $('[data-f=fix-mode]')?.focus({ preventScroll: true });
    } else if (['fix-weekday','fix-day','fix-month'].includes(k)) {
      edit.schedule[k.slice(4)] = Number(v);
    } else if (k === 'fix-date') {
      el.removeAttribute('aria-invalid');
      $('.rr-fix-add [role=alert]').textContent = '';
    }
  }
  function scheduleAct(a, v) {
    if (edit.schedule?.mode !== 'custom') return;
    const dates = edit.schedule.dates;
    let addedDay;
    if (a === 'fix-add') {
      const el = $('[data-f=fix-date]');
      const day = el.value;
      const issue = fixIssue(edit, day) || (dates.includes(day) ? 'Эта дата уже добавлена.' : '');
      if (issue) {
        $('.rr-fix-add [role=alert]').textContent = issue;
        el.setAttribute('aria-invalid', 'true');
        el.focus();
        return;
      }
      addedDay = day;
      dates.push(day);
      dates.sort();
    } else if (a === 'fix-remove') {
      edit.schedule.dates = dates.filter((day) => day !== v);
    } else return;
    refreshScheduleUI();
    const el = $('[data-f=fix-date]');
    el?.focus({ preventScroll: true });
    if (a === 'fix-add') $('.rr-fix-dates [data-v="' + addedDay + '"]')?.scrollIntoView({ block: 'nearest' });
  }

  const calendarIcon =
    '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2M8 17h2"/></svg>';
  const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  function monthlyFrames(frames) {
    const last = new Map();
    for (const f of frames) last.set(f.day.slice(0, 7), f);
    return [...last.values()];
  }
  const monthKey = (day) => day.slice(0, 7);
  function monthText(day) {
    const name = monthName.format(new Date(day.slice(0, 7) + '-01T00:00:00Z')).replace(/\s*г\.$/, '');
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  function schoolMonths(frames) {
    const framesByMonth = new Map(monthlyFrames(frames).map((f) => [monthKey(f.day), f.day]));
    const year = date().slice(0, 4);
    const older = [...framesByMonth]
      .filter(([key]) => key.slice(0, 4) !== year)
      .sort(([a], [b]) => b.localeCompare(a));
    return Array.from({ length: 12 }, (_, i) => {
      const month = year + '-' + String(i + 1).padStart(2, '0');
      return [month, framesByMonth.get(month)];
    }).concat(older);
  }
  function schoolPeriodSelect(x) {
    if (!x.status) return '';
    const live = get(),
      frames = r2Frames(live);
    const versions = frames.slice().reverse();
    const selected = windowDates ? '' : monthKey(asofDay || '');
    const current = [3, 5].includes(lifecycle(x))
      ? 'Итоговый рейтинг'
      : lifecycle(x) === 2
        ? 'До паузы'
        : 'Актуальное состояние';
    const options = schoolMonths(frames)
      .map(([m]) => {
        const day = frames.findLast((f) => monthKey(f.day) <= m)?.day;
        const title =
          m > monthKey(date()) ? 'Будущий период' : day ? 'Данные на ' + pretty(day) : 'Нет сохранённых данных';
        return (
          '<option value="' +
          m +
          '"' +
          (selected === m ? ' selected' : '') +
          (m > monthKey(date()) ? ' disabled' : '') +
          ' title="' +
          e(title) +
          '">' +
          e(m.slice(0, 4) === date().slice(0, 4) ? monthText(m).split(' ')[0] : monthText(m)) +
          '</option>'
        );
      })
      .join('');
    const exact =
      windowDates && windowDates.from === windowDates.to && versions.some((f) => f.day === windowDates.to);
    return (
      '<label class="rd-period' +
      (windowDates && windowDates.from !== windowDates.to ? ' r2period-long' : '') +
      '">' +
      calendarIcon +
      '<select aria-label="Период рейтинга" data-f="rd-month"><option value="">' +
      e(current) +
      '</option>' +
      (windowDates && !exact
        ? '<option selected value="chosen">' +
          pretty(windowDates.from) +
          (windowDates.to !== windowDates.from ? ' – ' + pretty(windowDates.to) : '') +
          '</option>'
        : '') +
      '<option value="one-day">Выбрать дату…</option><option value="range">Диапазон дат…</option>' +
      (versions.length
        ? '<optgroup label="Версии">' +
          versions
            .map(
              (f) =>
                '<option value="' +
                f.day +
                '"' +
                (exact && f.day === windowDates.to ? ' selected' : '') +
                '>' +
                pretty(f.day) +
                '</option>',
            )
            .join('') +
          '</optgroup>'
        : '') +
      options +
      '</select></label>'
    );
  }
  function dateControl(x) {
    if (!x.status) return '';
    const day = x._frame?.day,
      expanded = panel === 'asof',
      months = monthlyFrames(dateView?.frames || []).reverse();
    const todayLabel = 'Сегодня, ' + pretty(date());
    const name = day
      ? monthText(day)
      : [3, 5].includes(lifecycle(x))
        ? 'Итоговый рейтинг'
        : lifecycle(x) === 2
          ? 'До паузы'
          : todayLabel;
    const trigger =
      '<button type="button" class="rr-date-trigger ' +
      (day || expanded ? 'chosen' : '') +
      '" data-r="asof" aria-label="Период рейтинга. ' +
      e(name) +
      '" aria-expanded="' +
      expanded +
      '" aria-haspopup="dialog">' +
      calendarIcon +
      e(name) +
      '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>';
    let popup = '';
    if (expanded) {
      const current = [3, 5].includes(lifecycle(x))
        ? 'Итоговый рейтинг'
        : lifecycle(x) === 2
          ? 'До паузы'
          : todayLabel;
      popup =
        '<div class="rr-date-scrim" data-r="close"></div><div class="rr-date-menu" role="dialog" aria-label="Период рейтинга">' +
        pair('<b>Период рейтинга</b>', btn('close', '×', 'bare rr-date-x')) +
        btn(
          'asof-live',
          calendarIcon + current + (!day ? '<span>✓</span>' : ''),
          'rr-date-item' + (!day ? ' chosen' : ''),
        ) +
        (months.length
          ? '<div class="rr-date-list">' +
            months
              .map((f) => {
                const selected = day === f.day;
                return btn(
                  'asof-pick',
                  'range-show',
                  '<b>' + e(monthText(f.day)) + '</b>' + sm(pretty(f.day)) + (selected ? '<span>✓</span>' : ''),
                  'rr-date-item' + (selected ? ' chosen' : ''),
                  f.day,
                );
              })
              .join('') +
            '</div>'
          : sm('Нет фиксаций')) +
        '</div>';
    }
    return '<div class="rr-date-wrap">' + trigger + popup + '</div>';
  }

  function comparisonLabel(x) {
    if (x._base) return 'Изменение места с ' + pretty(x._base._frame.day);
    return 'Нет предыдущей фиксации для сравнения';
  }
  function chooseDate(day) {
    const x = get();
    if (!x) return;
    if (day && day.length === 7) {
      if (!schoolMonths(r2Frames(x)).some(([m]) => m === day)) throw Error('Этот месяц недоступен.');
    } else if (day) {
      if (!r2Frames(x).some((f) => f.day === day)) throw Error('Эта дата недоступна.');
      return showWindow(day, day);
    }
    windowDates = null;
    asofDay = day;
    dateView = null;
    panel = pid = null;
    paint();
  }
  function dateBanner(x) {
    const f = x._frame,
      notes = [];
    if (f) {
      notes.push(f.kind === 'missing' ? 'Нет данных' : 'Данные на ' + pretty(f.day));
      if (f.kind !== 'missing') notes.push('Только просмотр');
    }
    if (x._unchanged) notes.push('За период нет новых версий');
    if (x._noStart) notes.push('Нет версии на начало периода');
    if (x._comparison?.reason) notes.push(x._comparison.reason);
    if (!notes.length) return '';
    const text = '<span>' + e(notes.join(' · ')) + '</span>';
    return f
      ? '<div class="rr-frozen">' +
          pair(text, btn('asof-live', [3, 5].includes(lifecycle(x)) ? 'К итоговому рейтингу' : 'Сегодня')) +
          '</div>'
      : '<div class="r2-hist-note">' + text + '</div>';
  }

  // Computed views never enter the list of source ratings.
  const overallId = 'overall';
  const overallTitle = 'Общий рейтинг';
  // Only the ministry can include sources. Public results and their composition are shared.
  const overallScope = (r) => r.type === 0 && r.vis === 'Все участники';
  const common = overallScope;
  const includedOn = (r, day) =>
    r.membership?.findLast((rule) => rule.day <= day)?.on ?? r.includeOverall ?? r.org === 'ministry';
  function trackMembership(x, old) {
    if (!old?.status || includedOn(old, date()) === x.includeOverall) return;
    const day = date();
    const before = old.membership || [{ day: '', on: includedOn(old, day) }];
    const history = before.filter((rule) => rule.day < day);
    if (history.at(-1)?.on !== x.includeOverall) history.push({ day, on: x.includeOverall });
    x.membership = history;
  }
  const availableOn = (r, day) =>
    r.availability?.findLast((rule) => rule.day <= day)?.on ?? (r.availability ? true : r.status !== 2);
  const membershipDates = (r) =>
    [...(r.membership || []), ...(r.availability || []).filter((rule) => includedOn(r, rule.day))]
      .filter((rule) => rule.day && rule.day <= date())
      .map((rule) => rule.day);

  // Reserved shares stay in the denominator. They never enter a school's
  // results as a place, a missing value or a reason to restrict visibility.
  function reservedShares(items, day, weights, participating, historical = false) {
    const active = new Set(participating.map((r) => r.id));
    const reserved = [];
    for (const r of items) {
      if (!r.status || !canJoinOverall(r) || !includedOn(r,day) || active.has(r.id) ||
        (r.retiredOn && r.retiredOn <= day)) continue;
      const paused = historical ? !availableOn(r, day) : lifecycle(r) === 2;
      const planned = r.allocatedFrom && r.allocatedFrom <= day;
      if (!paused && !planned) continue;
      if (paused && !planned && !r.latestDay && localFields(r).length) continue;
      const factor = weights[r.id] ?? 1;
      if (factor > 0) reserved.push({ id:r.id, name:r.title, factor, paused });
    }
    const total = reserved.reduce((n,r) => n + r.factor, 0) +
      participating.reduce((n,r) => n + (weights[r.id] ?? 1),0);
    return reserved.map((r) => ({...r, share:100 * r.factor / total}));
  }
  function reservedText(rows) {
    return (rows || []).map((r) => '«' + r.name + '» · ' + (r.paused ? 'на паузе' : 'до первых данных') +
      ' · вес ' + num(r.share) + '% · вклад 0').join('. ');
  }
  const activeSchools = (items = db.items) =>
    items
      .filter(
        (r) => canJoinOverall(r) && includedOn(r, date()) && lifecycle(r) === 1 && (r.latestDay || !localFields(r).length),
      )
      .map(liveResults);
  const hasScores = (r) => calc(r).some((p) => p.place && p.vals.some(Number.isFinite));
  function changeOfPlaces(before, after) {
    const previous = before.filter((p) => p.place);
    const next = new Map(after.filter((p) => p.place).map((p) => [p.id, p]));
    const lost = previous.filter((p) => !next.has(p.id)).length;
    const gained = next.size - (previous.length - lost);
    const changed = previous.filter((p) => next.has(p.id) && next.get(p.id).score !== p.score).length;
    const moved = previous.filter((p) => next.has(p.id) && next.get(p.id).place !== p.place).length;
    return { before: previous.length, totalBefore: before.length, after: next.size, total: after.length, lost, gained, changed, moved };
  }
  function lossMessage(count, overall = true) {
    return count + ' ' + plural(count, ['школа потеряет', 'школы потеряют', 'школ потеряют']) +
      ' место в ' + (overall ? 'общем' : 'этом') + ' рейтинге.';
  }
  // Use the same scores, missing-value rule, visibility and weights as the live dashboard.
  function overallImpact(x, weights = weightBook(date())) {
    const current = overallLive();
    const items = [x, ...db.items.filter((r) => r.id !== x.id)];
    const sources = activeSchools(items).filter((r) => r.latestDay || hasScores(r));
    const on = sources.some((r) => r.id === x.id && (weights[r.id] ?? 1) > 0);
    if (!on && !current.ms.some((m) => m.id === x.id) &&
      !current._reserved.some((r) => r.id === x.id) && !(x.includeOverall && x.allocatedFrom)) return null;
    const projected = overallResult(sources, date(), null, weights, items);
    const change = changeOfPlaces(shown(current), shown(projected));
    change.blocked = on && !change.after && (change.before > 0 || projected.ms.length > 1);
    change.summary = 'Общий рейтинг · школ с местом ' + change.before + ' из ' + change.totalBefore +
      ' → ' + change.after + ' из ' + change.total;
    const effects = [];
    if (change.changed) effects.push('Изменится результат у ' + change.changed);
    if (change.moved) effects.push('Сменят место ' + change.moved);
    if (change.gained) effects.push('Получат место ' + change.gained);
    change.effects = effects.join(' · ');
    if (current.ms.length !== projected.ms.length || reservedText(current._reserved) !== reservedText(projected._reserved) ||
        current.ms.some((m) => !projected.ms.some((n) => n.id === m.id && Math.abs(m.w - n.w) < 1e-8))) {
      change.shares = projected.ms.length
        ? 'Новые доли в общем рейтинге — ' + projected.ms.map((m) => m.name + ' ' + num(m.w) + '%').join(', ') + '.'
        : 'В общем рейтинге не останется активных рейтингов с данными.';
      if (projected._reserved.length) change.shares += ' ' + reservedText(projected._reserved) + '.';
    }
    change.warning = change.blocked
      ? 'Ни у одной школы не будет места в общем рейтинге. Проверьте состав школ и данные или измените состав в разделе «Настройка рейтинга».'
      : change.lost ? lossMessage(change.lost) : '';
    return change;
  }
  function impactPanel(impact, extra = []) {
    if (!impact && !extra.length) return '';
    const messages = [impact?.warning, impact?.shares, ...extra].filter(Boolean);
    return '<div class="r2-impact' + (messages.length ? ' warn' : '') + '" role="status">' +
      (impact ? '<b>' + e(impact.summary) + '</b>' : '') +
      (impact?.effects ? '<div>' + e(impact.effects) + '</div>' : '') +
      messages.map((t) => '<div>' + e(t) + '</div>').join('') + '</div>';
  }
  function approveImpact(impact, action, extra = []) {
    if (impact?.blocked) throw Error(impact.warning);
    const messages = [impact?.warning, impact?.shares, ...extra].filter(Boolean);
    if (!messages.length) return true;
    return confirmAction([impact?.summary, impact?.effects, ...messages, action].filter(Boolean).join('\n\n'));
  }
  function previewCoverage(x) {
    const old = db.items.find((r) => r.id === x.id);
    const candidate = { ...x, status: x.status === 2 ? 2 : 1 };
    if (lifecycle(candidate) !== 1) return '';
    if (x.includeOverall && localFields(x).length && !x.latestDay)
      return info('До первой публикации данных доля этого рейтинга сохранится. Его вклад для всех школ будет равен нулю.');
    if (localFields(x).length) candidate.published = old?.published;
    trackMembership(candidate, old);
    const weights = allocation(x)?.weights || weightBook(date());
    return impactPanel(overallImpact(candidate, weights));
  }
  const canSetWeights = () => me().id === 'rankadmin' && can('edit');
  const canSeeWeights = () => leader() && !schools.includes(me().org);
  const weightBook = (day) => (db.schoolWeights || []).findLast((entry) => entry.day <= day)?.values || {};
  function weightedSchools(ratings, day, saved = weightBook(day)) {
    return ratings.map((r) => ({ id: r.id, title: r.title, weight: saved[r.id] ?? 1 }));
  }
  const configurableSchools = () => db.items.filter((r) =>
    canJoinOverall(r) && (lifecycle(r) === 1 || (lifecycle(r) === 2 && includedOn(r,date())) ||
      (lifecycle(r) === 4 && r.allocatedFrom && includedOn(r,date()))) &&
    (r.latestDay || r.allocatedFrom || (!localFields(r).length && hasScores(liveResults(r)))));
  // Round cumulative percentages, keeping the sum exactly 100 even for thirds.
  function percentages(values, budget = 100) {
    const total = values.reduce((n, v) => n + v, 0);
    let sum = 0;
    return values.map((v) => {
      if (!total) return 0;
      const before = round(budget * sum / total);
      sum += v;
      return round(round(budget * sum / total) - before);
    });
  }
  function settingsRows() {
    const rows = configurableSchools(), saved = weightBook(date());
    const factors = rows.map((r) => includedOn(r, date()) ? saved[r.id] ?? 1 : 0);
    const weights = percentages(factors);
    const total = factors.reduce((a,b) => a+b, 0);
    return rows.map((r, i) => ({ id: r.id, title: r.title, weight: weights[i],
      paused: lifecycle(r) === 2, pending: !r.latestDay && !!r.allocatedFrom,
      rounded: total > 0 && Math.abs(weights[i] - 100 * factors[i] / total) > 1e-10 }));
  }
  // The wizard keeps a local proposal. No other rating changes until the final save.
  function allocation(x) {
    if (!canJoinOverall(x) || !canSetWeights()) return null;
    const saved = db.items.find((r) => r.id === x.id);
    const wasIncluded = !!(saved?.status && includedOn(saved,date()));
    if (wasIncluded === !!x.includeOverall) return null;
    const others = settingsRows().filter((r) => r.id !== x.id && r.weight > 0);
    if (!x.includeOverall) {
      const unlocked = others.filter((r) => !r.paused);
      const free = 100 - others.reduce((n,r) => n + (r.paused ? r.weight : 0),0);
      percentages(unlocked.map((r) => r.weight),free).forEach((v,i) => unlocked[i].weight = v);
    }
    const rows = x.includeOverall ? [{ id:x.id, title:x.title, weight:others.length ? '' : 100 }, ...others] : others;
    const raw = rows.map((r) => r.paused ? r.weight : x.shareDraft?.[r.id] ?? r.weight);
    const numbers = raw.map((v) => typeof v === 'number' ? v :
      /^\d+(?:[.,]\d{1,2})?$/.test(v) ? Number(v.replace(',', '.')) : NaN);
    const valid = numbers.every((v) => v > 0 && v <= 100 && v === round(v));
    const total = round(numbers.reduce((s,n) => s+(Number.isFinite(n) ? n : 0),0));
    const remaining = round(100-total);
    const message = !rows.length ? '' : !valid ? 'Укажите вес каждого рейтинга больше нуля с точностью до сотых.' :
      remaining > 0 ? 'Осталось распределить ' + num(remaining) + '%.' :
      remaining < 0 ? 'Уменьшите доли на ' + num(-remaining) + '%.' : '';
    const weights = {...weightBook(date()), [x.id]:0};
    rows.forEach((r,j) => weights[r.id] = numbers[j]);
    return {rows, raw, numbers, total, message, weights};
  }
  function allocationEditor(x, plan = allocation(x)) {
    if (!plan?.rows.length) return '';
    const spread = plan.rows.some((r) => !r.paused && r.id !== x.id);
    return '<div class="pr-allocation">' +
      '<h3>Веса в общем рейтинге</h3>' +
      plan.rows.map((r,j) => '<label class="pr-share"><span>' + e(r.title) +
        (r.paused ? ' · На паузе' : '') + '</span><span>' +
        input('pr-weight',plan.raw[j], 'type="text" inputmode="decimal" autocomplete="off" required data-share="' +
          e(r.id) + '" aria-label="Вес в общем рейтинге · ' + e(r.title) + '"' + (r.paused ? ' readonly' : '')) +
        ' %</span></label>').join('') +
      pair(spread && btn('pr-spread','Распределить остаток','bare'),
        '<b id="pr-total" role="status" class="' + totalStyle(plan) + '">Итого ' + num(plan.total) + '%</b>') + '</div>';
  }
  function totalStyle(plan) {
    return plan.raw.includes('') ? '' : plan.message ? 'bad' : 'good';
  }
  function spreadShares() {
    const plan = allocation(edit);
    if (!plan) return;
    const rest = plan.rows.filter((r) => !r.paused && r.id !== edit.id);
    const assigned = plan.rows.reduce((n,r,j) => n + (r.paused || r.id === edit.id ? plan.numbers[j] : 0),0);
    if (edit.includeOverall && !(plan.numbers[0] > 0 && plan.numbers[0] === round(plan.numbers[0])))
      throw Error('Сначала укажите вес этого рейтинга.');
    const shares = percentages(rest.map((r) => r.weight), round(100-assigned));
    if (shares.some((v) => v <= 0)) throw Error('Оставьте положительную долю для каждого действующего рейтинга.');
    edit.shareDraft ??= {};
    rest.forEach((r,i) => edit.shareDraft[r.id] = shares[i]);
    $('.pr-allocation').outerHTML = allocationEditor(edit);
  }
  function shareInput(el) {
    const key = el.dataset.share;
    if (!allocation(edit)?.rows.some((r) => r.id === key && !r.paused)) return;
    (edit.shareDraft ??= {})[key] = el.value.trim();
    const plan = allocation(edit);
    const total = $('#pr-total');
    total.className = totalStyle(plan);
    total.textContent = 'Итого ' + num(plan.total) + '%';
  }
  let weightRows = null;
  async function commitWeights() {
    if (!canSetWeights() || panel !== 'weights' || !weightRows || asofDay) return;
    const numbers = weightsRead();
    const available = configurableSchools().map((r) => r.id);
    if (
      numbers.length !== weightRows.length ||
      available.length !== numbers.length ||
      weightRows.some((r) => !available.includes(r.id))
    )
      throw Error('Список рейтингов изменился. Откройте настройки заново.');
    if (weightRows.some((r,i) => r.paused && numbers[i] !== r.weight))
      throw Error('Вес приостановленного рейтинга сохраняется до возобновления.');
    // Saving a rounded view of a ratio (e.g. 35/101) must not change the
    // underlying ratio, break ties or create a spurious historical edition.
    if (numbers.every((v, j) => v === weightRows[j].weight)) {
      weightRows = null;
      panel = pid = null;
      paint();
      toast('Доли не изменились.');
      return;
    }
    const day = date(),
      values = { ...weightBook(day) };
    weightRows.forEach((r, j) => {
      values[r.id] = numbers[j];
    });
    const history = (db.schoolWeights || []).filter((rule) => rule.day < day);
    history.push({ day, values });
    busy = true;
    try {
      const items = db.items.map((r) => {
        if (!available.includes(r.id) || includedOn(r, day) === (values[r.id] > 0)) return r;
        const next = fullCohort({ ...r, includeOverall: values[r.id] > 0 });
        if (next.published && !next.nextMethod && sameMeasures(next, next.published))
          next.published = { ...next.published, people: copy(next.people) };
        trackMembership(next, r);
        return next;
      });
      await store({ ...db, items, schoolWeights: history }, [], '', null, 'weights');
      weightRows = null;
      panel = pid = null;
      dateView = null;
      paint();
      toast('Настройки сохранены. Общий рейтинг пересчитан.');
    } finally {
      busy = false;
    }
  }
  function overallColumns(sources, day, weights, reserved = []) {
    const included = weightedSchools(sources, day, weights).filter((x) => x.weight > 0);
    const total = included.reduce((sum, r) => sum + r.weight, 0) + reserved.reduce((n,r) => n+r.factor,0);
    return included.map((r) => ({
      id: r.id,
      name: r.title,
      key: 'rating',
      source: 'Балл рейтинга',
      dir: 1,
      min: 0,
      max: 100,
      w: (100 * r.weight) / total,
      factor: r.weight,
    }));
  }
  function overallResult(sources, day, frame, weights = weightBook(day), items = db.items) {
    const reserved = frame ? frame.reserved || [] : reservedShares(items, day, weights, sources);
    const ms = overallColumns(sources, day, weights, reserved);
    const included = new Set(ms.map((m) => m.id));
    const input = sources.filter((r) => included.has(r.id));
    const participants = new Map(),
      allowed = new Set(),
      restricted = new Set();
    const places = [];
    const placeMode = !frame || input.some((r) => r.placeMode);
    const credits = placeMode || input.some((r) => r.creditRule) ? [] : null;
    const indexes = input.map((r) => {
      const all = calc(r),
        view = shown({ ...r, _rows: all });
      const visibleIds = new Set(view.map((p) => p.id));
      for (const row of r.people) {
        participants.set(row.id, row);
        if (visibleIds.has(row.id)) allowed.add(row.id);
        else restricted.add(row.id);
      }
      places.push(new Map(all.map((p) => [p.id, p.place])));
      if (credits) credits.push(new Map(all.map((p) => [p.id, placeMode ? p : archivedCredit(r, p)])));
      return new Map(all.map((p) => [p.id, placeMode ? p.place : p.score]));
    });
    for (const key of restricted) allowed.delete(key);
    const roster = [...participants.values()];
    const sum = ms.reduce((n, m) => n + m.factor, 0);
    const units = ms.map((m) => Math.round(m.factor * 100));
    const denominator = units.reduce((a,b) => a+b, 0) +
      reserved.reduce((n,r) => n + Math.round(100 * r.factor),0);
    const rows = roster.map((p) => {
      const vals = indexes.map((index) => index.get(p.id) ?? null);
      if (placeMode) {
        const decisions = input.map((r,j) => countedPlace(r, credits[j].get(p.id), roster.length));
        const weighted = decisions.map((d,j) => d.value * units[j]);
        const score = weighted.reduce((a,b) => a+b, 0) / denominator;
        return { ...p, vals, decisions, positions: vals, part: weighted.map((v) => v / denominator), score };
      }
      const decisions = credits?.map((index) => index.get(p.id) || null);
      // Round the accumulated contribution, not each component of the final score.
      let points = 0;
      const part = vals.map((v, j) => {
        if (v == null) return null;
        const before = round(points / sum);
        points += (decisions ? decisions[j].value : v) * ms[j].factor;
        return round(round(points / sum) - before);
      });
      return {
        ...p,
        vals,
        decisions,
        positions: places.map((index) => index.get(p.id) ?? null),
        part,
        score: vals.includes(null) ? null : round(points / sum),
      };
    });
    const dates = input.map((r) => r._frame?.dataDay || r._asOf || r2Day(r) || day);
    const origins = {};
    input.forEach((source, j) => {
      if (placeMode) Object.assign(ms[j], { source: 'Место в рейтинге', min: 1, max: roster.length + 1,
        dir: -1, standardText: normText(source) });
      ms[j]._rules = r2Method(source);
      ms[j].metrics = source.ms.map(({ name, w }) => ({ name, w }));
      for (const row of calc(source)) {
        const used = source.ms.flatMap((m, i) =>
          row.vals[i] == null ? [] : [source.origins?.[row.id]?.[m.id]?.day || dates[j]],
        );
        if (used.length) (origins[row.id] ??= {})[source.id] = { day: used.sort()[0] };
      }
    });
    const dataDay =
      frame?.day ||
      [
        ...dates,
        ...input.map((r) => r.snapshots?.at(-1)?.day),
        (db.schoolWeights || []).findLast((w) => w.day <= day)?.day,
        ...db.items
          .filter((r) => common(r) && (r.latestDay || !localFields(r).length) && r.status)
          .flatMap(membershipDates),
        ...(db.retired || []).filter((r) => common(r) && includedOn(r, r.retiredOn)).map((r) => r.retiredOn),
      ]
        .filter((d) => d && d <= day)
        .sort()
        .at(-1) ||
      '';

    const x = {
      id: overallId,
      title: overallTitle,
      type: 0,
      status: 1,
      owner: null,
      org: 'ministry',
      period: 'Общий рейтинг',
      start: day,
      end: day,
      day: dataDay,
      latestDay: dataDay,
      origins,
      at: pretty(dataDay),
      placeMode,
      source: placeMode ? 'Места с учётом весов' : 'Баллы рейтингов школ',
      vis: 'Все участники',
      miss: 'Без места',
      tie: 'Одинаковое место',
      ms,
      people: roster,
      _overall: true,
      _frame: frame,
      _reserved: reserved,
      _legacyPartial: input.some((r) => r._legacyPartial),
      _allowed: allowed,
      _dates: dates,
    };
    x._rows = rankRows(x, rows);
    return x;
  }

  // Keep a dated composite only when a source, its availability or a weight changes.
  function overallHistory(live, book = db) {
    const events = new Map();
    const event = (day) => {
      if (!events.has(day)) events.set(day, []);
      return events.get(day);
    };
    const sources = [...book.items, ...(book.retired || [])];
    const order = new Map(sources.map((source, index) => [source.id, index]));
    for (const record of sources) {
      // Only a published snapshot from before the pause may contribute to a past composite.
      // Keep regular scope checks and apply the dated availability rule when choosing links.
      const source = record.status === 2 && record.availability ? { ...record, status: 1 } : record;
      if (
        !source.status ||
        !overallScope(source) ||
        !visible(source) ||
        (!includedOn(source, date()) && !source.membership?.some((r) => r.on))
      )
        continue;
      for (const day of membershipDates(source)) event(day);
      for (const frame of r2Frames(source)) {
        const meta = source.epochs[frame.epoch];
        if (meta.type !== 0 || meta.vis !== 'Все участники' || source.vis === 'Только свой результат') continue;
        event(frame.day).push({ source, frame, meta: dateMeta(source, meta) });
      }
      if (source.retiredOn && source.retiredOn <= date()) event(source.retiredOn);
    }
    for (const rule of book.schoolWeights || []) if (rule.day <= date()) event(rule.day);
    live.frames = [];
    live.epochs = [];
    const recent = new Map();
    let previous = '';
    for (const day of [...events.keys()].sort()) {
      for (const link of events.get(day)) {
        if (link.frame.kind === 'no-orders') recent.delete(link.source.id);
        else recent.set(link.source.id, link);
      }
      const links = [...recent.values()].filter(
        (l) =>
          availableOn(l.source, day) &&
          includedOn(l.source, day) &&
          (!l.source.retiredOn || l.source.retiredOn > day),
      );
      // Retain the same column order for current and historical results with staggered first submissions.
      links.sort((a, b) => order.get(a.source.id) - order.get(b.source.id));
      const weights = (book.schoolWeights || []).findLast((w) => w.day <= day)?.values || {};
      const metas = links.map((l) => l.meta);
      const reserved = reservedShares(sources, day, weights, metas, true);
      const ms = overallColumns(metas, day, weights, reserved);
      const ids = new Set(ms.map((m) => m.id)),
        parts = links.filter((l) => ids.has(l.source.id));
      for (const [j, l] of parts.entries()) ms[j]._rules = r2Method(l.meta);
      const signature = JSON.stringify([parts.map((l, i) => [l.source.id, l.frame.day, l.frame.key, ms[i].factor]), reserved]);
      if (signature === previous || (!parts.length && !previous)) continue;
      previous = signature;
      const epoch = live.epochs.length;
      live.epochs.push({ type: 0, ms, period: overallTitle, start: day, end: day, _overall: true,
        placeMode: parts.some((l) => l.meta.placeMode) });
      const kind = parts.some((l) => l.frame.kind === 'demo') ? 'demo' : 'overall';
      live.frames.push({ day, epoch, key: 'overall/' + day, kind, parts, weights, reserved });
    }
    return live;
  }
  async function readOverallFrame(frame) {
    const inputs = await Promise.all(frame.parts.map((link) => readFrame(link.source, link.frame)));
    if (inputs.some((r) => !visible(r))) throw Error('Состав доступных рейтингов изменился.');
    // A composite may use an earlier publication. Apply the limit as it stood
    // on that composite date, never against today's date when opening history.
    const dated = inputs.map((x) => {
      if (x.validDays == null || !byPlace(x) || x._frame.day >= frame.day) return x;
      const values = Object.fromEntries(x._rows.map((p) => [p.id,
        Object.fromEntries(x.ms.map((m,j) => [m.id,p.vals[j]]))]));
      return {...x, values, _asOf:frame.day, _rows:null};
    });
    return overallResult(dated, frame.day, frame, frame.weights);
  }
  let overallCache;
  function overallLive() {
    if (student()) return;
    const actor = me().id,
      day = date(),
      rev = orderRevision();
    if (
      overallCache?.db === db &&
      overallCache.actor === actor &&
      overallCache.day === day &&
      overallCache.rev === rev
    )
      return overallCache.live;
    const candidates = activeSchools();
    const sources = candidates.filter((r) => r.latestDay || hasScores(r));
    const live = overallHistory(overallResult(sources, day));
    live._inputs = candidates;
    overallCache = { db, actor, day, rev, live };
    return live;
  }
  function overallInfo(x) {
    return box(
      byPlace(x) && sm(ruleExplanation(x)),
      x._reserved?.length && sm(reservedText(x._reserved)),
      table(
        ['Рейтинг', 'Вес', 'Доля', 'Данные на'],
        x.ms.map((m, i) => tr([e(m.name) + (m.standardText ? sm(m.standardText) : ''), num(m.factor), weightPercent(m.w), pretty(x._dates[i])])),
      ),
    );
  }
  function weightsState(values) {
    const valid = values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100 && v === round(v));
    const total = valid ? round(values.reduce((a, b) => a + b, 0)) : null;
    const message = !valid
      ? 'Для каждого выбранного рейтинга укажите долю больше 0 и до 100% с точностью до сотых.'
      : total !== 100 ? 'Сумма долей должна составлять 100%.' : '';
    return { shares: values, total, message };
  }
  function weightPercent(share) {
    if (share > 0 && share < 0.005) return '&lt;0,01%';
    return num(share) + '%';
  }
  function weightsDialog(rows) {
    const { shares, total, message } = weightsState(rows.map((r) => r.weight));
    const content = rows
      .map(
        (r, i) =>
          `<div class="rw-row">
        <label class="tick"><input type="checkbox" data-f="weight-enabled" ${r.weight ? 'checked' : ''} ${r.paused ? 'disabled' : ''}>${e(r.title)}${r.paused ? ' · на паузе, вклад 0' : r.pending ? ' · до первых данных' : ''}</label>
        ${input('weight-value', r.weight || '', 'aria-label="Доля · ' + e(r.title) + '" id="rw-' + i + '" type="number" inputmode="decimal" min="0.01" max="100" step="0.01" required ' + (r.paused ? 'readonly' : r.weight ? '' : 'disabled'))}
        <div class="rw-share" style="--rw-size:${shares[i]}%">
          <i aria-hidden="true"></i><output for="rw-${i}">${message ? '—' : weightPercent(shares[i])}</output>
        </div>
      </div>`,
      )
      .join('');
    return `<div class="shade rd-overlay"><section class="drawer rd-modal rw-dialog" role="dialog" aria-modal="true" aria-labelledby="rw-title">
      <div class="rd-modal-header">${pair(
        '<h2 id="rw-title">Настройка рейтинга</h2>',
        '<button type="button" class="bare" data-r="close" aria-label="Закрыть">×</button>',
      )}</div>
      <div class="rd-content">
        <p id="rw-hint">Задайте веса рейтингов. Участвуют все школы. При невыполнении норматива или отсутствии данных учитывается число школ плюс один.</p>
        ${rows.some((r) => r.rounded) ? sm('Доли показаны с округлением до сотых. Пока вы их не меняете, сохраняются точные пропорции.') : ''}
        <div class="rw-list">
          <div class="rw-row rw-head"><span>В общем рейтинге</span><span>Доля, %</span><span>Вес рейтинга</span></div>
          ${content}
          <div class="rw-row rw-total"><strong>Итого</strong><strong>${num(total)}%</strong></div>
        </div>
      </div>
      <div class="rw-foot">
        <div id="rerror" role="alert"></div>
        <div class="rw-note" role="status">${e(message)}</div>
        ${pair(
          btn('weights-equal', 'Поровну', 'bare'),
          row(btn('close', 'Отмена'), btn('weights-save', 'Сохранить', 'primary')),
        )}
      </div>
    </section></div>`;
  }
  function weightFields() {
    return Array.from(document.querySelectorAll('#rr .rw-dialog [data-f="weight-value"]'));
  }
  function selectedWeights() {
    return weightFields().map((el) => el.disabled ? 0 : el.valueAsNumber > 0 ? el.valueAsNumber : NaN);
  }
  function weightsRead() {
    const values = selectedWeights();
    const { message } = weightsState(values);
    if (message) throw Error(message);
    return values;
  }
  function weightsRecalc() {
    const root = $('.rw-dialog');
    if (!root) return;
    const { shares, total, message } = weightsState(selectedWeights());
    root.querySelector('#rerror').replaceChildren();
    root.querySelector('.rw-note').textContent = message;
    root.querySelector('.rw-total strong:last-child').textContent = total == null ? '—' : num(total) + '%';
    weightFields().forEach((field, i) => {
      field.setAttribute('aria-invalid', String(!field.validity.valid));
      const share = field.nextElementSibling;
      share.style.setProperty('--rw-size', (Math.min(shares[i], 100) || 0) + '%');
      share.querySelector('output').innerHTML = field.validity.valid ? weightPercent(shares[i]) : '—';
    });
  }
  function weightsEqual() {
    const enabled = weightFields().filter((el) => !el.disabled);
    const fields = enabled.filter((el) => !el.readOnly);
    const available = 100 - enabled.reduce((n,el) => n+(el.readOnly ? el.valueAsNumber : 0),0);
    percentages(fields.map(() => 1),available).forEach((v, i) => { fields[i].value = String(v); });
    weightsRecalc();
  }

  // Rankings dashboard. The source of positions and permissions is always the selected ranking.
  let rdInList = false,
    rdReturn = null,
    rdFilters = {},
    rdPending = {},
    rdTab = 'overview',
    rdSizes;
  function rdIcon(key, size = 17) {
    const paths = {
      school: 'M3 21V10l9-5 9 5v11H3Zm6 0v-6h6v6M12 5V2h5v2h-5M6 12v1m12-1v1M6 16v1m12-1v1M12 9v2',
      cup: 'M7 3h10v6a5 5 0 1 1-10 0V3ZM7 5H3c0 6 2 7 5 7m9-7h4c0 6-2 7-5 7M12 14v4m-5 3h10M9 21l1-3h4l1 3',
      medal: 'm5 3 4 7m10-7-4 7M9 3l3 5 3-5M6 15a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm6-2v4m-2-2h4',
      group:
        'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1m0-16c4 1 4 7 0 8m2 2c3 1 4 3 4 6',
      avg: 'M10 3a9 9 0 1 0 11 11H10V3Zm4-1v8h8a9 9 0 0 0-8-8Z',
      up: 'm2 17 7-7 4 4 8-9m-6 0h6v6',
      down: 'm2 7 7 7 4-4 8 9m-6 0h6v-6',
      diff: 'M3 12h4l3-7 4 14 3-7h4',
      low: 'M20 6a9 9 0 1 0 1 10m-9-9v7m-3-3 3 3 3-3m-3 6h.01',
      history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
      clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
      trash: 'M3 6h18M9 6V3h6v3m-10 0 1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1L19 6M10 10v7m4-7v7',
      lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
      folder: 'M3 5h7l2 2h9v12H3zM3 10h18',
      entry: 'M4 3h16v18H4zM4 9h16M4 15h16M10 9v12',
      author: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1',
      plus: 'M5 12h14M12 5v14',
      chevron: 'm9 6 6 6-6 6',
      close: 'M6 6l12 12M18 6 6 18',
      filter: 'M3 6h18M6 12h12m-9 6h6',
      columns: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16m6-16v16',
      download: 'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12m-5-5 5 5 5-5',
      search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
      list: 'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
      settings:
        'M3 7h3m5 0h10M3 17h10m5 0h3M6 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm7 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
      edit: 'm4 15 12-12 5 5L9 20l-6 1zm10-10 5 5',
      refresh: 'M3 11a9 9 0 0 1 15-6l3 3m0-5v5h-5M21 13a9 9 0 0 1-15 6l-3-3m0 5v-5h5',
      ai: 'M10 3c1 7 2 8 9 9-7 1-8 2-9 9-1-7-2-8-9-9 7-1 8-2 9-9Zm9-1v6m-3-3h6m-2 11v4m-2-2h4',
    };
    return (
      '<svg class="rd-icon" aria-hidden="true" width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[key] +
      '"/></svg>'
    );
  }
  function rdLandscape() {
    // All three illustrations share the same school silhouette and inherit the podium colours.
    const windows = (start, count, y) =>
      Array.from({ length: count }, (_, i) => '<path d="M' + (start + 12 * i) + ' ' + y + 'h7v13h-7z"/>').join('');
    const tree = (x, y, s) =>
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') scale(' +
      s +
      ')"><path fill="var(--middle)" d="M-11 0Q-16-18 0-44Q16-18 11 0Z"/><path d="M0-29V1m0-12-7-8m7 4 6-6" fill="none" stroke="var(--dark)" stroke-width="1.8"/></g>';
    return (
      '<svg class="rd-art" viewBox="0 0 252 156" aria-hidden="true">' +
      '<circle cx="181" cy="83" r="73" fill="var(--pale)"/><circle cx="203" cy="43" r="24" fill="#fff" opacity=".65"/>' +
      '<path fill="var(--middle)" opacity=".21" d="M42 133 102 74l18 11 38-42 21 21 29-34 47 53v73H42Z"/>' +
      '<path fill="#fff" opacity=".64" d="m138 65 20-22 16 17-11-3-5 6-5-6ZM186 56l22-26 22 25-16-9-5 7-6-5Z"/>' +
      '<path d="M56 70q7-3 12 3 3-8 12-8m-4-10q4-1 7 2 2-5 8-5M221 21q6-2 9 3 3-7 10-7" stroke="var(--dark)" stroke-width="1.7" fill="none" opacity=".65"/>' +
      tree(242, 152, 1.8) +
      tree(61, 155, 1.18) +
      '<path fill="var(--paper)" d="M73 87h148v68H73z"/><path fill="var(--middle)" d="m221 87 18 10v58h-18Z"/>' +
      '<path fill="var(--dark)" d="M68 90 84 78h131l27 17-21-5Z"/>' +
      '<path fill="var(--middle)" d="M73 110h148v4H73zm0 26h148v4H73z"/>' +
      '<g fill="var(--dark)">' +
      windows(80, 3, 94) +
      windows(80, 3, 118) +
      windows(185, 3, 94) +
      windows(185, 3, 118) +
      '</g>' +
      '<path fill="var(--dark)" d="M147 55V18h2v37Z"/><path d="M149 19c12-8 16 7 31-2v15c-11 8-20-5-31 2Z" fill="#f3a827"/>' +
      '<path d="M111 77 148 53 185 77v78h-74Z" fill="var(--paper)"/><path d="m105 79 43-30 43 30h-10l-33-22-33 22Z" fill="var(--dark)"/>' +
      '<path d="m118 80 30-20 30 20Zm-5 4h70v4h-70Zm5 7h60v34h-60Z" fill="var(--middle)"/>' +
      '<circle cx="148" cy="72" r="7" stroke="var(--dark)" fill="#fff" stroke-width="1.6"/><path d="M148 68v4l4 2" fill="none" stroke="var(--dark)" stroke-width="1.5"/>' +
      '<path d="M122 91h6v33h-6Zm16 0h6v33h-6Zm15 0h6v33h-6Zm15 0h6v33h-6Z" fill="var(--paper)"/>' +
      '<path fill="var(--dark)" d="M112 123h72v5h-72Zm18 7h36v22h-36Zm-14 20h64v3h-64Zm-8 4h80v2h-80Z"/>' +
      '<path fill="var(--paper)" d="M147 130h2v20h-2Z"/>' +
      tree(80, 155, 0.9) +
      tree(43, 155, 0.72) +
      tree(216, 155, 1) +
      tree(235, 155, 0.7) +
      '<path fill="var(--dark)" d="M10 156q8-11 23-8 7-16 21-4 7-8 15 0 16-11 22 3 13-2 18 9Zm177 0q4-12 16-10 8-13 22-4 19-9 29 6v8Z"/></svg>'
    );
  }
  function rdSigned(n) {
    return !Number.isFinite(n) ? '—' : (round(n) > 0 ? '+' : '') + num(round(n) || 0);
  }
  // The number keeps its arithmetic sign. The colour reflects improvement.
  const resultDirection = (x) => !byPlace(x) ? 1 : singleMeasure(x) ? x.ms[0].dir : -1;
  function rdChange(n, direction = 1, relativeToMean = false) {
    const trend = Number.isFinite(n) ? Math.sign(round(n) * direction) : 0;
    const labels = relativeToMean ? ['Хуже среднего', 'На уровне среднего', 'Лучше среднего'] :
      ['Ухудшение', 'Без изменений', 'Улучшение'];
    const label = !Number.isFinite(n) ? 'Нет сравнения' : labels[trend + 1];
    return (
      '<span class="' +
      (!trend ? 'rd-flat' : trend > 0 ? 'rd-up' : 'rd-down') +
      '" title="' + label + '">' +
      rdSigned(n) +
      '</span>'
    );
  }
  function rdMove(n) {
    if (n === null || n === undefined) return '<span class="rd-flat" title="Нет предыдущего места">—</span>';
    return n === 0
      ? '<span class="rd-flat" title="Место не изменилось">→ 0</span>'
      : '<span class="' +
          (n > 0 ? 'rd-up' : 'rd-down') +
          '">' +
          (n > 0 ? '↑ ' : '↓ ') +
          num(Math.abs(n)) +
          '</span>';
  }
  function rdSchool(p) {
    const stamp = directoryStamp();
    if (rdSizes?.stamp !== stamp) {
      const counts = new Map();
      for (const pupil of reg.list(2)) counts.set(pupil.org, (counts.get(pupil.org) || 0) + 1);
      rdSizes = { counts, stamp };
    }
    const o = reg.get(p.org || p.id) || {};
    return {
      town: o.town || p.town || '',
      schoolType: o.schoolType || p.schoolType || '',
      size: db?.demoRoll?.[p.id] ?? rdSizes.counts.get(o.org) ?? o.demoEnrollment ?? null,
      headName: reg.get(o.head)?.name || '',
      district: o.district || '',
      uo: o.uo || '',
    };
  }
  const schoolOrdersId = 'demo4';
  function rdRatings() {
    if (student()) return [];
    const choices = db.items.filter((x) => x.type === 0 && visible(x) && ![2, 5].includes(lifecycle(x)));
    // Keep the default and the first dropdown option in sync without reordering saved ratings.
    const activeOrders = (x) => lifecycle(x) === 1 && usesOrders(x);
    const preferred =
      choices.find((x) => x.id === schoolOrdersId && activeOrders(x)) || choices.find(activeOrders);
    if (preferred && choices[0] !== preferred) return [preferred, ...choices.filter((x) => x !== preferred)];
    return choices;
  }
  function rdFirst() {
    const choices = rdRatings();
    return choices.find((x) => lifecycle(x) === 1) || choices.find((x) => x.status !== 0) || choices[0];
  }
  function rdOpen(key) {
    const target =
      key === overallId ? overallLive() : db.items.find((t) => t.id === key && visible(t) && lifecycle(t) !== 2);
    if (!target) return;
    const selectedDay = asofDay,
      selectedRange = windowDates;
    scheduleRefresh();
    clearDay();
    if (selectedDay && target.type === 0 && target.status) {
      asofDay = selectedDay;
      windowDates = selectedRange;
    }
    rdInList = false;
    rdReturn = null;
    rdFilters = {};
    find = '';
    panel = pid = null;
    id = target.id;
  }
  function rdMatch(x, p) {
    const s = rdSchool(p),
      f = rdFilters,
      d = placeChange(x, p);
    return (
      (!find || norm([p.name, s.town, p.id, s.district, s.uo, s.headName].join(' ')).includes(norm(find))) &&
      (!f.uo || s.uo === f.uo) &&
      (!f.town || s.town === f.town) &&
      (!f.sizeFrom || (s.size != null && s.size >= +f.sizeFrom)) &&
      (!f.sizeTo || (s.size != null && s.size <= +f.sizeTo)) &&
      (!f.trend || (d != null && String(Math.sign(d)) === f.trend)) &&
      (!f.min || (p.score != null && p.score >= +f.min)) &&
      (!f.max || (p.score != null && p.score <= +f.max))
    );
  }
  function rdBounds(title, from, to, f) {
    const score = from === 'min';
    const bound = (key, label) => {
      const attrs = score
        ? 'type="number" step="any" placeholder="—"'
        : 'type="text" inputmode="numeric" autocomplete="off"';
      const name = (score ? title + ' ' : 'Учеников ') + label.toLowerCase();
      return (
        '<label><span>' +
        label +
        '</span>' +
        input('rd-' + key, f[key] ?? '', attrs + ' aria-label="' + name + '"') +
        '</label>'
      );
    };
    return (
      '<div class="rd-bounds" role="group" aria-label="' +
      title +
      '"><span>' +
      title +
      '</span>' +
      bound(from, 'От') +
      bound(to, 'До') +
      '</div>'
    );
  }
  function pupilBound(key) {
    const control = $('[data-f="rd-' + key + '"]');
    const raw = control.value.trim();
    if (!raw) return '';
    const n = Number(raw.replace(/\s/g, ''));
    if (!/^\d+(?:\s\d{3})*$/.test(raw) || !Number.isSafeInteger(n)) {
      control.focus();
      throw Error('Количество учеников должно быть целым числом от нуля.');
    }
    return String(n);
  }
  const rdTrendOpts = [
    ['1', 'Рост'],
    ['-1', 'Снижение'],
    ['0', 'Без изменений'],
  ];
  function rdFilterPanel(x) {
    const all = shown(x).map(rdSchool),
      f = rdPending;
    const options = (k) => [
      ['', 'Все'],
      ...[...new Set(all.map((s) => s[k]).filter(Boolean))].sort(nameOrder.compare).map((t) => [t, t]),
    ];
    return box(
      grid(
        field('Управление образования', sel('rd-uo', options('uo'), f.uo)),
        field('Населённый пункт', sel('rd-town', options('town'), f.town)),
      ),
      field('Динамика места', sel('rd-trend', [['', 'Любая'], ...rdTrendOpts], f.trend)),
      rdBounds(resultTitle(x), 'min', 'max', f),
      rdBounds('Количество учеников', 'sizeFrom', 'sizeTo', f),
      pair(btn('rd-reset', 'Сбросить'), btn('rd-apply', 'Показать', 'primary')),
    );
  }
  function rdChips() {
    const f = rdFilters;
    const items = [
      ['uo', f.uo],
      ['town', f.town],
      ['sizeFrom', 'От ' + f.sizeFrom + ' учеников'],
      ['sizeTo', 'До ' + f.sizeTo + ' учеников'],
      ['trend', rdTrendOpts.find((o) => o[0] === f.trend)?.[1]],
      ['min', 'От ' + f.min],
      ['max', 'До ' + f.max],
    ];
    return items
      .filter(([key]) => f[key])
      .map(([key, title]) => btn('rd-unset', e(title) + ' ×', 'rd-chip', key))
      .join('');
  }
  function rdMean(rows) {
    let n = 0,
      s = 0;
    for (const p of rows)
      if (p.place && Number.isFinite(p.score)) {
        s += p.score;
        n++;
      }
    return n ? s / n : null;
  }
  function rdSchoolName(p, s) {
    const suffix = ' · ' + s.town;
    return s.town && p.name.endsWith(suffix) ? p.name.slice(0, -suffix.length) : p.name;
  }
  function rdLeader(x, p, i) {
    const s = rdSchool(p);
    return btn(
      'person',
      rdLandscape() +
        '<span class="rd-place">' +
        rdIcon(p.place === 1 ? 'cup' : 'medal', 16) +
        num(p.place) +
        ' место</span>' +
        '<span class="rd-shift">' +
        rdMove(placeChange(x, p)) +
        '</span><strong title="' +
        e(p.name) +
        '">' +
        e(rdSchoolName(p, s)) +
        '</strong>' +
        '<span class="rd-town">' +
        e(s.town) +
        '</span><span class="rd-points">' +
        zoneScore(x, p) +
        (byPlace(x) ? '</span>' : ' <small>/ 100</small></span>'),
      'rd-lead rd-color-' + i,
      p.id,
    );
  }
  const rdKpi = (icon, title, value, extra = '') =>
    '<div class="rd-kpi"><div class="rd-mark">' +
    rdIcon(icon, 19) +
    '</div><div>' +
    sm(title) +
    '<b>' +
    value +
    '</b>' +
    (extra ? '<small class="r2-hint">' + e(extra) + '</small>' : '') +
    '</div></div>';
  function rdDirectorSummary(x, p) {
    if (!p) return '';
    // Use the entire cohort when comparing the director's school.
    const all = calc(x).filter((r) => r.place && Number.isFinite(r.score));
    const unit = reg.get(p.org || p.id)?.uoId;
    const local = unit ? all.filter((r) => reg.get(r.org || r.id)?.uoId === unit) : [];
    const higher = all.filter((r) => r.place < p.place);
    const localPlace = p.place && local.length ? 1 + local.filter((r) => r.place < p.place).length : null;
    const gap = p.place && higher.length ? round(Math.min(...higher.map((r) => Math.abs(r.score - p.score)))) : null;
    const previous = (x._base || x._matchedBase)?.byId.get(p.id);
    const diff = rdHDiff(p.score, previous?.score);
    const shift = placeChange(x, p);
    const school = rdSchool(p);
    const rank = (place, count) => (place ? num(place) + ' из ' + num(count) : '—');
    const card = btn(
      'person',
      rdLandscape() +
        '<span class="rd-place">' + rdIcon('school', 16) + 'Моя школа</span>' +
        '<strong title="' + e(p.name) + '">' + e(rdSchoolName(p, school)) + '</strong>' +
        '<span class="rd-town">' + e(school.town) + '</span>' +
        '<span class="rd-own-numbers">' +
          '<span>Результат школы<span class="rd-points">' + zoneScore(x, p) + '</span></span>' +
          '<span>Изменение результата<span class="rd-points">' + rdChange(diff, resultDirection(x)) + '</span></span>' +
        '</span>',
      'rd-lead rd-color-0', p.id,
    );
    return '<section class="rd-director" aria-label="Результаты школы">' + card +
      '<div class="rd-stats">' +
      rdKpi('medal', x.org === 'ministry' ? 'Место в республике' : 'Место в рейтинге', rank(p.place, all.length)) +
      rdKpi('school', 'Место в УО', rank(localPlace, local.length)) +
      rdKpi('diff', 'Изменение места', rdMove(shift), diff != null ? 'С ' + pretty(x._compareDay) : '') +
      rdKpi('up', 'До следующего места', gap != null
        ? byPlace(x) ? resultValue(x,{score:gap}) : num(gap) + ' ' + (Number.isInteger(gap) ? plural(gap, ['балл', 'балла', 'баллов']) : 'балла')
        : p.place === 1 ? 'Первое место' : '—') +
      '</div></section>';
  }
  function rdStrip(x, list, filtered) {
    const ranked = list.filter((p) => p.place && Number.isFinite(p.score)),
      mean = rdMean(ranked),
      base = x._base || x._matchedBase;
    const matched = base ? ranked.filter((p) => base.byId.get(p.id)?.place) : [];
    const before = matched.map((p) => base.byId.get(p.id)),
      diff = matched.length ? round(rdMean(matched) - rdMean(before)) : null;
    const day = r2Day(x);
    let stale = 0,
      partial = 0,
      missing = 0;
    for (const p of list) {
      if (!p.vals.some(Number.isFinite)) missing++;
      else if (p.vals.some((v) => !Number.isFinite(v))) partial++;
      if (
        x.ms.some(
          (m, j) =>
            Number.isFinite(p.vals[j]) && x.origins?.[p.id]?.[m.id]?.day && x.origins[p.id][m.id].day < day,
        )
      )
        stale++;
    }
    const schoolView = schools.includes(me().org),
      changes = schoolView ? ranked.map((p) => placeChange(x, p)).filter(Number.isFinite) : [];
    const coverage = [missing ? 'Без данных · ' + num(missing) : '', partial ? 'Частично · ' + num(partial) : '']
      .filter(Boolean)
      .join(' / ');
    const caption = matched.length
      ? 'С ' +
        pretty(x._compareDay) +
        ' · ' +
        num(matched.length) +
        ' ' +
        plural(matched.length, ['школа', 'школы', 'школ'])
      : '';
    return (
      '<div class="rd-stats' +
      (schoolView ? ' rd-stats-school' : '') +
      '">' +
      rdKpi('group', 'Школ с данными', num(list.length - missing) + ' из ' + num(list.length), coverage) +
      rdKpi('avg', byPlace(x) && !singleMeasure(x) ? 'Среднее по местам' : 'Среднее значение', resultValue(x,{score:mean}), stale ? 'С прошлыми данными · ' + num(stale) : '') +
      rdKpi('diff', 'Изменение среднего', rdChange(diff, resultDirection(x)), caption) +
      (schoolView
        ? rdKpi('up', 'Поднялись', changes.length ? num(changes.filter((v) => v > 0).length) : '—') +
          rdKpi('down', 'Опустились', changes.length ? num(changes.filter((v) => v < 0).length) : '—')
        : '') +
      (x.standard?.value != null
        ? rdKpi('low', 'Выполнили норматив', num(ranked.filter((p) => countedPlace(x,p).passed).length))
        : rdKpi('low', 'Без полных данных', num(missing + partial))) +
      '</div>'
    );
  }
  // View preferences are local to the viewer and shared by all dates of this rating.
  const rdColumnPrefs = new Map();
  const rdColumnKey = (x) => K + '.columns.' + me().id + '.' + x.id;
  function rdHiddenColumns(x) {
    const key = rdColumnKey(x);
    if (!rdColumnPrefs.has(key)) {
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem(key));
      } catch {}
      const hidden = new Set(Array.isArray(saved) ? saved : []);
      hidden.delete('name');
      rdColumnPrefs.set(key, hidden);
    }
    return rdColumnPrefs.get(key);
  }
  function rdColumnMenu(x) {
    const hidden = rdHiddenColumns(x);
    const cols = rankingColumns(x, 'results');
    const changed = cols.some(([key]) => hidden.has(key));
    return (
      '<button type="button" class="rd-column-toggle' +
      (changed ? ' chosen' : '') +
      '" data-r="rd-columns" aria-controls="rd-columns-popup" aria-expanded="false" popovertarget="rd-columns-popup">' +
      rdIcon('columns') +
      'Столбцы</button>' +
      '<section id="rd-columns-popup" popover="auto" aria-labelledby="rd-columns-heading">' +
      '<h3 id="rd-columns-heading">Столбцы таблицы</h3>' +
      '<div class="rd-column-options">' +
      cols
        .map(
          ([key, title]) =>
            '<label class="tick">' +
            '<input type="checkbox" data-f="rd-column" value="' +
            e(key) +
            '"' +
            (hidden.has(key) ? '' : ' checked') +
            (key === 'name' ? ' disabled' : '') +
            '>' +
            '<span>' +
            e(title) +
            '</span></label>',
        )
        .join('') +
      '</div><div class="rd-column-actions">' +
      '<button type="button" data-r="rd-columns-all" class="bare"' +
      (changed ? '' : ' disabled') +
      '>Показать все</button>' +
      '<button type="button" class="primary" popovertarget="rd-columns-popup" popovertargetaction="hide">Готово</button></div></section>'
    );
  }
  function positionColumns(menu) {
    if (!menu) return;
    menu.classList.add('rd-columns-compact');
    Object.assign(menu.style, {
      width: Math.min(365, document.documentElement.clientWidth - 24) + 'px',
      left: '50%', top: '50%', maxHeight: Math.max(0, innerHeight - 24) + 'px',
    });
  }
  document.addEventListener(
    'beforetoggle',
    (ev) => {
      if (ev.target.id !== 'rd-columns-popup') return;
      const open = ev.newState === 'open';
      $('[data-r="rd-columns"]')?.setAttribute('aria-expanded', String(open));
      if (open) positionColumns(ev.target);
    },
    true,
  );
  function repositionColumns(ev) {
    const menu = document.getElementById('rd-columns-popup');
    if (!menu || !menu.matches(':popover-open') || (ev.target instanceof Node && menu.contains(ev.target))) return;
    const rect = $('[data-r="rd-columns"]').getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight) menu.hidePopover();
    else positionColumns(menu);
  }
  window.addEventListener('resize', repositionColumns);
  document.addEventListener('scroll', repositionColumns, true);
  function changeColumns(control) {
    const x = viewAt(get());
    const menu = $('#rd-columns-popup');
    if (!x || !menu) return;
    const hidden = rdHiddenColumns(x);
    if (control) {
      if (control.disabled || control.value === 'name') return;
      if (control.checked) hidden.delete(control.value);
      else hidden.add(control.value);
    } else {
      hidden.clear();
      for (const field of menu.querySelectorAll('input')) field.checked = true;
    }
    const key = rdColumnKey(x);
    try {
      if (hidden.size) localStorage.setItem(key, JSON.stringify([...hidden]));
      else localStorage.removeItem(key);
    } catch {
      toast('Настройки столбцов действуют до перезагрузки страницы.');
    }
    const changed = !!menu.querySelector('input:not(:checked)');
    $('[data-r="rd-columns"]').classList.toggle('chosen', changed);
    menu.querySelector('[data-r="rd-columns-all"]').disabled = !changed;
    if (hidden.has(sorts.results?.key)) delete sorts.results;
    const table = $('.rd-table .tbl');
    if (!table) return;
    const { scrollTop, scrollLeft } = table;
    table.outerHTML = rdResultsTable(x, rdRows(x));
    const updated = $('.rd-table .tbl');
    updated.scrollTop = scrollTop;
    updated.scrollLeft = scrollLeft;
  }
  function rdResultsTable(x, rows) {
    const hidden = rdHiddenColumns(x);
    return rankingTable(x, rows, 'results', ([p], mask) => rdTableRow(x, p, mask), hidden);
  }
  const legacyPartialNote = 'В этой архивной версии школы с неполными данными участвовали в сравнении по заполненным показателям.';
  function ruleExplanation(x) {
    if (!byPlace(x)) return '';
    const n = x.people.length + 1;
    if (x._overall) return 'Умножаем места на веса рейтингов и складываем. Чем меньше сумма, тем выше школа. Если норматив не выполнен или нет данных, за этот рейтинг учитывается ' + n + '-е место.' +
      (x._legacyPartial ? ' ' + legacyPartialNote : '');
    const rank = singleMeasure(x) ? (x.ms[0].dir === -1 ? 'Меньше — лучше.' : 'Больше — лучше.') :
      'Места по показателям учитываются с их весами. Меньшее среднее место лучше.';
    const has = x.standard?.value != null;
    const cohort = x._legacyPartial ? ' ' + legacyPartialNote : !singleMeasure(x) && (!x._frame || x.completeRowsOnly)
      ? ' По всем показателям сравниваются только школы с полными данными.' : '';
    return rank + cohort + (has ? ' Норматив — ' + normText(x) + '.' : '') + (x.includeOverall ?
      ' ' + (has ? 'При невыполнении норматива или отсутствии данных' : 'Без данных') +
      ' в общем расчёте учитывается ' + n + '-е место.' : '');
  }
  function decisionLabel(d) {
    if (!d) return '—';
    return '<strong' + (!d.passed ? ' class="pr-fail"' : '') + '>' + d.value + '-е</strong>' +
      (d.reason !== 'Фактическое место' ? sm(d.reason) : '');
  }
  function sourceCell(x, p) {
    if (singleMeasure(x)) {
      if (x.includeOverall) return decisionLabel(countedPlace(x,p));
      const z = zoneAt(x,p);
      return z == null ? '—' : zoneDot(z) + e(zoneNames[z]) +
        (x.standard?.value != null ? sm(countedPlace(x,p).reason) : '');
    }
    const label = '<b>' + zoneScore(x,p) + '</b>';
    if (x._overall) return label;
    const d = countedPlace(x,p);
    return label + (x.includeOverall && !d.passed ? sm('В общий расчёт · ' + d.value + '-е') : '');
  }
  // Дату источника показываем только в подробном расчёте школы.
  function sourceDateDetail(x,p,j) {
    if (expiryHint(x,p,j)) return '<small class="pr-prior">Истёк срок · ' + pretty(sourceDate(x,p,x.ms[j])) + '</small>';
    if (p.vals[j] == null) return '';
    const observed = sourceDate(x,p,x.ms[j]);
    return observed && observed < r2Day(x)
      ? '<small class="pr-prior">Данные от ' + pretty(observed) + '</small>' : '';
  }
  function expiryStatus(x,p,j) {
    return expiryHint(x,p,j) ? '<small class="pr-prior">Истёк срок</small>' : '';
  }
  function metricCell(x,p,j) {
    if (!x._overall) {
      const z = singleMeasure(x) ? zoneAt(x,p) : null;
      return (x.includeOverall && z != null ? zoneDot(z) : '') + metricValue(x.ms[j],p.vals[j]) + expiryStatus(x,p,j);
    }
    const d = p.decisions[j];
    return '<span title="' + e(d.reason) + '">' + (p.positions[j] ? p.positions[j] + '-е' : '—') + '</span>' +
      (d.passed ? '' : '<small class="pr-fail">В расчёт · ' + d.value + '-е</small>');
  }
  function placeBreakdown(x,p,details) {
    const overall = x._overall;
    const head = overall ? ['Рейтинг','Место','В расчёте','Вес','Вклад'] :
      ['Показатель','Значение','Место',...(singleMeasure(x) ? [] : ['Вес','Вклад'])];
    const rows = x.ms.map((m,j) => {
      const name = '<b>' + e(metricLabel(m)) + '</b>' + (details ? sm(overall ?
        m.standardText : (m.dir === -1 ? 'Меньше — лучше' : 'Больше — лучше')) + sourceDateDetail(x,p,j) : expiryStatus(x,p,j));
      const weight = [weightPercent(m.w),num(p.part[j])];
      return tr(overall ? [name,num(p.positions[j]),decisionLabel(p.decisions[j]),...weight] :
        [name,metricValue(m,p.vals[j]),num(p.metricPlaces?.[j] ?? (singleMeasure(x) ? p.place : null)),...(singleMeasure(x) ? [] : weight)]);
    });
    const calculation = !singleMeasure(x) && p.place && details ?
      sm(x.ms.map((m,j) => num(overall ? p.decisions[j].value : p.metricPlaces?.[j]) + ' × ' + weightPercent(m.w)).join(' + ') +
        ' ≈ ' + resultValue(x,p) + '. Место в рейтинге — ' + num(p.place) + '.') : '';
    const incomplete = !overall && !singleMeasure(x) && !p.place && p.vals.some(Number.isFinite) &&
      (!x._frame || x.completeRowsOnly);
    return box(details && sm(ruleExplanation(x)), table(head,rows), calculation,
      x._reserved?.length && sm(reservedText(x._reserved)),
      incomplete && sm('Данные неполные. Места по показателям будут рассчитаны после заполнения всех значений.'),
      !overall && x.includeOverall && pair('Для общего расчёта',decisionLabel(countedPlace(x,p))),
      !overall && !x.includeOverall && x.standard?.value != null && sm(countedPlace(x,p).reason));
  }

  function rdTableRow(x, p, mask) {
    const s = rdSchool(p),
      c = p.place && p.place <= 3 ? ' rd-color-' + (p.place - 1) : '',
      n = p.score,
      z = zoneAt(x, p);
    const mark = byPlace(x) ? sourceCell(x,p) :
      n == null
        ? '—'
        : '<div class="rd-score" title="' +
          zoneTitle(x, p, z) +
          '"><b>' +
          num(n) +
          '</b><i><span ' +
          (n === 0 ? 'class="sz-zero" ' : '') +
          'style="width:' +
          Math.min(100, Math.max(0, n)) +
          '%;background:' +
          (zoneColors[z] || '#b8bec2') +
          '"></span></i></div>';
    return tr(
      [
        '<span class="rd-rank' + c + '">' + num(p.place) + '</span>',
        '<div class="rd-school"><span class="rd-badge' +
          c +
          '">' +
          rdIcon('school', 16) +
          '</span><div><b title="' +
          e(p.name) +
          '">' +
          e(rdSchoolName(p, s)) +
          '</b>' +
          sm(s.town) +
          '</div></div>',
        mark + (x._frame && x.creditRule ? creditNote(archivedCredit(x, p)) : ''),
        rdMove(placeChange(x, p)),
        ...p.vals.map(
          (v, j) =>
            byPlace(x) ? metricCell(x,p,j) : (x._overall && p.positions?.[j]
              ? '<span class="r2-component-place" title="Место в рейтинге">№' + p.positions[j] + '</span> '
              : '') +
            num(v) +
            (v != null &&
            (x.ms[j].unit === 'percent' ||
              x.ms[j].method === 'percent' ||
              ['share', 'ontime'].includes(x.ms[j].kind))
              ? ' %'
              : '') +
            (x._overall ? creditNote(p.decisions?.[j]) : ''),
        ),
        '<span class="rd-more">›</span>',
      ].filter((cell, index) => !mask.has(index)),
      'person',
      p.id,
      current(p) ? 'hl' : '',
    );
  }
  function rdRows(x) {
    return shown(x)
      .filter((p) => rdMatch(x, p))
      .map((p) => [p, p.name]);
  }
  function rdExport(x) {
    if (!x || !can('export') || student()) return;
    const rows = rdRows(x);
    if (!rows.length) throw Error('Для выгрузки нет школ. Измените поиск или фильтры.');
    rankingOrder(x, rows, 'results');
    const inputs = derivedInputs(x);
    const header = [
      'Место',
      'Школа',
      'Населённый пункт',
      ...(!singleMeasure(x) ? [resultTitle(x)] : []),
      ...(!x._overall && byPlace(x) ? ['Норматив','Статус','Место для общего расчёта'] : []),
      'Динамика места',
      ...x.ms.flatMap((m) =>
        byPlace(x) && x._overall ? ['Место','В расчёте','Норматив','Основание','Вес, %','Вклад'].map((key) => key + ' · ' + metricLabel(m)) :
          x._overall ? ['Место · ' + metricLabel(m), 'Балл · ' + metricLabel(m)] :
            byPlace(x) && !singleMeasure(x) ? [metricLabel(m), 'Место · ' + m.name, 'Вес, % · ' + m.name] : [metricLabel(m)],
      ),
      'Тип организации',
      'Число учеников',
      'ID участника',
      ...inputs.map(inputTitle),
      'Рейтинг',
      'Дата',
      'Сравнение с',
      'УО',
      'Период с',
      'Период по',
      ...x.ms.map((m) => 'Данные на · ' + metricLabel(m)),
      ...(x._reserved || []).flatMap((r) => ['Сохранённый вес, % · ' + r.name, 'Вклад · ' + r.name, 'Статус · ' + r.name]),
    ];
    const values = rows.map(([p]) => {
      const s = rdSchool(p);
      return [
        p.place,
        p.name,
        s.town,
        ...(!singleMeasure(x) ? [p.score] : []),
        ...(!x._overall && byPlace(x) ? [normText(x),countedPlace(x,p).reason,x.includeOverall ? countedPlace(x,p).value : null] : []),
        placeChange(x, p),
        ...p.vals.flatMap((v,j) => byPlace(x) && x._overall ?
          [v,p.decisions[j].value,x.ms[j].standardText,p.decisions[j].reason,x.ms[j].w,p.part[j]] :
          x._overall ? [p.positions?.[j] ?? null,v] : byPlace(x) && !singleMeasure(x) ?
            [v,p.metricPlaces?.[j] ?? null,x.ms[j].w] : [v]),
        s.schoolType,
        s.size,
        p.id,
        ...inputs.map((m) => p.raw?.[m.id] ?? null),
        (schoolLab ? 'Учебный пример · ' : '') + x.title,
        pretty(x._frame?.day || x.day || date()),
        x._compareDay ? pretty(x._compareDay) : '',
        s.uo,
        windowDates ? pretty(windowDates.from) : '',
        windowDates ? pretty(windowDates.to) : '',
        ...x.ms.map((m, i) => (p.vals[i] == null ? '' : pretty(sourceDate(x, p, m) || x.day || date()))),
        ...(x._reserved || []).flatMap((r) => [r.share, 0, r.paused ? 'На паузе' : 'До первых данных']),
      ];
    });
    fdWrite([header, ...values], (schoolLab ? 'Ailam-DEMO-' : 'Ailam-Schools-') + (x._frame?.day || x.day || date()) + '.xlsx', 'Рейтинг школ');
  }
  // Originals are kept separately from the compact ranking record. Only commit
  // an accepted import in the same IndexedDB transaction as its saved rating.
  const fileAdmin = () => admin() && can('view');
  function mayReadFile(record) {
    return fileAdmin() && record && record.org === me().org;
  }
  function sourceSummary(x, m) {
    if (m.key === 'orders') return sourceNames.orders;
    const sources = new Set();
    for (const p of x.people || []) {
      const label = x.origins?.[p.id]?.[m.id]?.label;
      if (label) sources.add(label);
      else if (x.values?.[p.id]?.[m.id] != null) sources.add(provenance(x, p, m));
    }
    return [...sources].join(', ') || (m.sampleKey ? 'Демонстрационные данные' : sourceNames[sourceOf(m)]);
  }
  function provenance(x, p, m) {
    if (m.key === 'orders') return sourceNames.orders;
    return (
      x.origins?.[p.id]?.[m.id]?.label || (m.sampleKey ? 'Демонстрационные данные' : sourceNames[sourceOf(m)])
    );
  }
  function rememberSource(x, p, m, stamp) {
    const row = ((x.origins ??= {})[p.id] ??= {});
    row[m.id] = stamp;
  }
  function preserveOrigins(x, fields) {
    for (const m of fields) {
      for (const p of x.people)
        if (x.values[p.id]?.[m.id] != null && !x.origins?.[p.id]?.[m.id]) {
          rememberSource(x, p, m, { label: provenance(x, p, m) });
        }
    }
  }
  function compactInput(x) {
    const ids = new Set(x.people.map((p) => p.id)),
      fields = dataFields(x),
      keys = new Set(fields.map((m) => m.id));
    const values = {},
      origins = {};
    for (const [key, row] of Object.entries(x.values)) {
      if (!ids.has(key)) continue;
      for (const [mid, value] of Object.entries(row)) {
        if (!keys.has(mid) || value == null) continue;
        (values[key] ??= {})[mid] = value;
        const stamp = x.origins?.[key]?.[mid];
        if (stamp && fields.find((m) => m.id === mid)?.key !== 'orders') (origins[key] ??= {})[mid] = stamp;
      }
    }
    x.values = values;
    x.origins = origins;
  }
  function recordFiles(x, next, writes) {
    const files = [...(db.ratingFiles || [])];
    for (const { meta, blob } of x.pendingFiles || []) {
      if (meta.rating !== x.id || meta.owner !== me().id) continue;
      files.push({ ...meta, title: x.title });
      writes.push({ key: 'original/' + meta.id, buffer: blob });
    }
    delete x.pendingFiles;
    next.ratingFiles = files;
  }
  function addOriginal(x, imported, res) {
    const day = updateSession.day;
    const at = now();
    const file = imported.savedId || uid();
    if (imported.savedId) {
      if (!fileCatalog().some((f) => f.id === file)) throw Error('Таблица недоступна.');
    } else {
      if (!imported.blob) throw Error('Выберите таблицу.');
      const meta = {
        id: file,
        owner: me().id,
        org: me().org,
        actor: me().name,
        rating: x.id,
        title: x.title,
        at,
        day,
        name: imported.filename,
        bytes: imported.blob.size,
        sheet: imported.sheet,
        rows: res.updates.filter((r) => r.cells.length).length,
        columns: imported.ms.filter((m) => res.cols.has(m.id)).map((m) => m.name),
      };
      (x.pendingFiles ??= []).push({ meta, blob: imported.blob });
    }
    return { file, label: sourceNames.excel, at, by: me().id, sheet: imported.sheet, day };
  }
  function fileCatalog() {
    return (db.ratingFiles || []).filter(mayReadFile).slice().reverse();
  }
  function fileLinks() {
    const links = new Map();
    for (const x of db.items) {
      if (!mayReadFile(x)) continue;
      for (const f of [...entryFrames(x), ...(x.cancelledEntries || []).map((a) => a.entry)])
        for (const r of [f, ...(f.revisions || [])])
          for (const key of r.fileIds || []) {
            if (!links.has(key)) links.set(key, new Set());
            links.get(key).add(x.title + ' · ' + pretty(f.day));
          }
      for (const meta of [x, ...(x.epochs || [])])
        for (const row of Object.values(meta.origins || {}))
          for (const stamp of Object.values(row)) {
            if (!stamp?.file) continue;
            if (!links.has(stamp.file)) links.set(stamp.file, new Set());
            links.get(stamp.file).add(x.title + (stamp.day ? ' · ' + pretty(stamp.day) : ''));
          }
    }
    return links;
  }
  function fileLibrary() {
    const items = fileCatalog(),
      links = fileLinks();
    return (
      '<div class="rf">' +
      '<div class="rf-intro"><div><h3>Исходные таблицы</h3>' +
      '</div>' +
      '<input type="file" id="rf-upload" accept=".xlsx,.xls,.csv" hidden>' +
      btn('rf-upload', '＋ Загрузить таблицу', 'primary') +
      '</div>' +
      (items.length
        ? '<div class="rf-tools">' +
          input(
            'rf-search',
            '',
            'type="search" placeholder="Поиск по файлу, столбцу или рейтингу" aria-label="Поиск файлов"',
          ) +
          sel(
            'rf-kind',
            [
              ['', 'Все форматы'],
              ['xlsx', 'XLSX'],
              ['xls', 'XLS'],
              ['csv', 'CSV'],
            ],
            '',
          ) +
          '</div>'
        : '') +
      '<div class="rf-list">' +
      items
        .map((f) => {
          const format = f.name.split('.').pop().toLowerCase(),
            used = [...(links.get(f.id) || [])];
          const info = ['Загружен ' + f.at, f.actor, Math.max(1, Math.ceil(f.bytes / 1024)) + ' КБ']
            .filter(Boolean)
            .join(' · ');
          return (
            '<div class="rf-row" data-kind="' +
            e(format) +
            '"><div class="rf-main">' +
            '<div class="rf-filename"><span class="rf-tag">' +
            e(format.toUpperCase()) +
            '</span><b>' +
            e(f.name) +
            '</b></div>' +
            sm(info) +
            sm(
              [f.sheet, 'Строк — ' + f.rows, ...(f.columns || []).slice(0, 5), f.columns?.length > 5 ? '…' : '']
                .filter(Boolean)
                .join(' · '),
            ) +
            sm(
              used.length
                ? 'Данные для рейтингов — ' + used.join('   /   ')
                : f.title
                  ? 'Загружен для «' + f.title + '» · Сейчас не используется'
                  : 'Пока не используется',
            ) +
            '</div>' +
            row(
              btn('rf-preview', 'Просмотр', '', f.id),
              can('export') && btn('rf-download', rdIcon('download') + 'Скачать', '', f.id),
              db.items.some(canUpdate) && btn('rf-attach', 'Прикрепить к рейтингу', 'primary', f.id),
            ) +
            '</div>'
          );
        })
        .join('') +
      '</div><div id="rf-empty" ' +
      (items.length ? 'hidden' : '') +
      '>' +
      (items.length ? 'Нет подходящих файлов' : 'Нет загруженных таблиц') +
      '</div>' +
      '</div>'
    );
  }
  function filterFiles() {
    const q = norm($('[data-f=rf-search]').value),
      kind = $('[data-f=rf-kind]').value;
    let count = 0;
    for (const r of document.querySelectorAll('#rr .rf-row')) {
      r.hidden = !!(kind && kind !== r.dataset.kind) || !norm(r.textContent).includes(q);
      if (!r.hidden) count++;
    }
    $('#rf-empty').hidden = !!count;
  }
  function savedSelector() {
    if (!fileAdmin()) return '';
    const links = fileLinks();
    const options = fileCatalog().map((f) => [
      f.id,
      [f.name, ...(links.get(f.id) || []), 'загружен ' + f.at].join(' · '),
    ]);
    if (!options.length) return '';
    return field(
      'Из файлов рейтингов',
      sel('source-table', [['', 'Выберите сохранённую таблицу'], ...options], imp.savedId || ''),
    );
  }
  async function loadWorkbook(blob, name) {
    if (blob.size > 15000000) throw Error('Файл больше 15 МБ. Разделите его на несколько частей.');
    if (!/\.(xlsx|xls|csv)$/i.test(name)) throw Error('Поддерживаются файлы XLSX, XLS и CSV.');
    let source = await blob.arrayBuffer();
    const csv = /\.csv$/i.test(name);
    if (csv) {
      const b = new Uint8Array(source, 0, Math.min(2, source.byteLength));
      const charset =
        b[0] === 255 && b[1] === 254 ? 'utf-16le' : b[0] === 254 && b[1] === 255 ? 'utf-16be' : 'utf-8';
      try {
        source = new TextDecoder(charset, { fatal: true }).decode(source);
      } catch {
        source = new TextDecoder('windows-1251').decode(source);
      }
    }
    const book = XLSX.read(source, {
      type: csv ? 'string' : 'array',
      raw: csv,
      cellNF: true,
      sheetStubs: true,
      cellFormula: true,
      cellHTML: false,
      sheetRows: 10002,
    });
    if (!book.SheetNames.length) throw Error('В таблице нет листов.');
    return book;
  }
  function inspectSource(book, sheet) {
    const ws = book.Sheets[sheet],
      ref = ws?.['!fullref'] || ws?.['!ref'];
    if (!ref) throw Error('Пустой лист.');
    const range = XLSX.utils.decode_range(ref);
    if (range.e.r > 10000 || range.e.c >= 100)
      throw Error('Допустимо до 10 000 строк данных и 100 столбцов на листе.');
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false });
    if (rows.length < 2 || range.e.c === range.s.c)
      throw Error('Нужны заголовки и хотя бы одна строка с участником и показателем.');
    return {
      sheet,
      rows: rows.length - 1,
      columns: rows[0].map((c, i) => String(c || 'Столбец ' + (i + 1)).slice(0, 100)),
      preview: rows.slice(0, 21),
    };
  }
  function firstSource(book, preferred) {
    let last;
    for (const sheet of new Set([preferred, ...book.SheetNames].filter(Boolean))) {
      try {
        return inspectSource(book, sheet);
      } catch (err) {
        last = err;
      }
    }
    throw last || Error('Не найден лист с данными.');
  }
  async function uploadSource(file) {
    if (!fileAdmin() || panel !== 'rf-files' || busy || !file) return;
    const owner = me().id,
      org = me().org,
      actor = me().name;
    busy = true;
    const button = $('[data-r=rf-upload]');
    try {
      if (button) {
        button.disabled = true;
        button.textContent = 'Загрузка…';
      }
      const book = await loadWorkbook(file, file.name);
      const { sheet, rows, columns } = firstSource(book);
      if (!fileAdmin() || me().id !== owner || panel !== 'rf-files') return;
      const meta = {
        id: uid(),
        owner,
        org,
        actor,
        name: file.name,
        bytes: file.size,
        at: now(),
        rows,
        columns,
        sheet,
      };
      await store({ ...db, ratingFiles: [...(db.ratingFiles || []), meta] }, [
        { key: 'original/' + meta.id, buffer: file },
      ]);
      toast('Таблица сохранена');
    } finally {
      busy = false;
      paint();
    }
  }
  let filePreview = '';
  async function fileAction(action, key) {
    const fromImport = action === 'rf-use',
      expected = fromImport
        ? 'import'
        : panel === 'r2-history' && action === 'rf-download'
          ? 'r2-history'
          : 'rf-files';
    if (!fileAdmin() || panel !== expected || (action === 'rf-download' && !can('export'))) return;
    const f = fileCatalog().find((f) => f.id === key);
    if (!f) throw Error('Таблица недоступна.');
    const actor = me().id,
      ref = imp;
    if (fromImport) {
      if (!edit || !ref) return;
      ref.request = key;
    }
    const valid = () =>
      fileAdmin() &&
      me().id === actor &&
      panel === expected &&
      (!fromImport || (ref === imp && ref.request === key));
    const blob = await new Promise((ok, no) => {
      const req = storage
        .transaction('records')
        .objectStore('records')
        .get('original/' + key);
      req.onsuccess = () => ok(req.result);
      req.onerror = () => no(Error('Не удалось прочитать файл.'));
    });
    if (!valid()) return;
    if (!blob) throw Error('Файл недоступен в этом браузере.');
    if (action === 'rf-download') {
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return;
    }
    const book = await loadWorkbook(blob, f.name);
    if (!valid()) return;
    const { sheet, preview } = firstSource(book, f.sheet);
    if (action === 'rf-preview') {
      filePreview = box(
        btn('rf-files', '← Все файлы', 'bare'),
        '<b>' + e(f.name) + '</b>',
        sm(sheet),
        table(
          preview[0],
          preview.slice(1).map((r) => tr(r.map((n) => e(n)))),
        ),
      );
      panel = 'rf-view';
      paint();
      return;
    }
    if (!fromImport || !updateSession) return;
    Object.assign(imp, { savedId: key, filename: f.name, blob, book, sheet, rows: null });
    try {
      fdSheet();
    } finally {
      paint();
    }
  }
  const historyTypes = {
    entry: 'Публикация данных', settings: 'Настройки', weights: 'Состав и доли',
    scheduled: 'По расписанию', status: 'Изменение статуса', undo: 'Восстановление',
    cancelled: 'Отменённая версия', overall: 'Общий расчёт', removed: 'Удаление',
    close: 'Фиксация', demo: 'Демонстрационные данные', data: 'Обновление данных',
  };
  let archive = null;
  const mayBrowseHistory = () => can('view') && (canManageRatings() || canSeeWeights());
  function historyItems() {
    const records = [...db.items, ...(db.retired || [])].filter((r) =>
      r.type === 0 && (own(r) || visible(r)));
    const sources = new Map(records.map((r) => [r.id, r]));
    const all = [];
    const snapshots = db.composites || freezeComposites(db);
    const allowed = snapshots.filter((item) => item.parts.every((part) => {
      const r = sources.get(part.id);
      return r && r.epochs?.[part.epoch] && visible(dateMeta(r, r.epochs[part.epoch]));
    }));
    for (const edition of allowed) {
      const parts = edition.parts.map((f) => ({ source: sources.get(f.id), frame: f }));
      const weights = Object.fromEntries(edition.parts.map((p) => [p.id, p.factor]));
      const ms = parts.map(({source, frame}) => {
        const meta = source.epochs[frame.epoch];
        return { id: source.id, name: meta.title, w: frame.share, metrics: meta.ms };
      });
      all.push({ ...edition, id: overallId, title: overallTitle, kind: edition.kind || 'overall',
        ms, frame: { day: edition.day, parts, weights, reserved:edition.reserved, kind: 'overall' } });
    }
    for (const r of records) {
      const append = (f, kind) => {
        const meta = r.epochs[f.epoch];
        if (!meta || !visible(dateMeta(r, meta))) return;
        const day = f.day;
        const saved = allowed.find((s) => s.day === day && s.parts.some((p) => p.key === f.key));
        const latest = saved || allowed.reduce((last, s) =>
          s.day <= day && (!last || s.day > last.day) ? s : last, null);
        const share = f.share ?? latest?.parts.find((m) => m.id === r.id)?.share ?? 0;
        all.push({ ...f, day, id: r.id, title: meta.title, kind: kind || f.kind,
          ms: meta.ms, share, source: r, frame: f });
      };
      for (const f of r.frames || []) {
        for (const v of f.revisions || []) append(v);
        append(f);
      }
      for (const f of r.snapshots || []) append(f);
      for (const c of r.cancelledEntries || []) append(c.entry, 'cancelled');
    }
    all.reverse().sort((a,b) => b.day.localeCompare(a.day) || (b.rev || 0) - (a.rev || 0));
    return { all, sources };
  }
  function openArchive(rating) {
    if (!mayBrowseHistory() || edit || (panel && panel !== 'rd-list')) return;
    const items = historyItems();
    if (rating && rating !== overallId && !items.sources.has(rating)) return;
    archive = { ...items, rating, from: '', to: '', kind: '', detail: null,
      fromList: panel === 'rd-list', listTop: $('.rd-list-dialog .rd-content')?.scrollTop || 0 };
    panel = 'archive';
    paint();
    $('#archive-title')?.focus({preventScroll:true});
  }
  function historyWeights(ms) {
    return ms.map((m) => '<div class="r2-weight-line"><span>' + e(m.name) + '</span><b>' +
      weightPercent(m.w) + '</b></div>').join('');
  }
  function historyList() {
    const {all, rating, from, to, kind} = archive;
    if (from && to && from > to) return info('Дата начала позже даты окончания.');
    const rows = [];
    all.forEach((v, i) => {
      if ((rating && rating !== v.id) || (from && v.day < from) || (to && v.day > to) || (kind && kind !== v.kind)) return;
      rows.push(tr([
        '<b>' + pretty(v.day) + '</b>' + sm(historyTypes[v.kind] || 'Версия') +
          (v.at ? sm(v.at) : '') + (v.rev ? sm('Версия № ' + v.rev) : ''),
        '<b>' + e(v.title) + '</b>' + (v.source?.retiredOn ? sm('Удалён') : ''),
        (historyWeights(v.ms) || '—') + (v.reserved?.length ? sm(reservedText(v.reserved)) : ''),
        v.id === overallId ? '—' : archiveShare(v),
        rdIcon('chevron', 16),
      ], 'archive-detail', i));
    });
    return rows.length
      ? table(['Дата и версия', 'Рейтинг', 'Показатели или рейтинги и их веса', 'Доля в общем', ''], rows)
      : info('Нет сохранённых версий по выбранным условиям.');
  }
  function archiveShare(v) {
    if (v.heldShare) return '0% ' + sm((v.heldShare.paused ? 'На паузе' : 'До первых данных') +
      ' · сохранено ' + num(v.heldShare.share) + '%');
    return v.share ? weightPercent(v.share) : 'Не включён';
  }
  function historicalResults(v, x) {
    const overall = v.id === overallId;
    const weights = overall ? v.ms.map((m) =>
      '<section class="r2-method">' + pair('<b>' + e(m.name) + '</b>', '<b>' + weightPercent(m.w) + '</b>') +
      historyWeights(m.metrics) + (byPlace(x) ? sm(x.ms.find((r) => r.id === m.id)?.standardText || '') : '') + '</section>').join('') :
      box(pair('<b>Доля в общем рейтинге</b>', '<b>' + archiveShare(v) + '</b>'),
        historyWeights(x.ms), byPlace(x) && sm(normText(x)),
        x.validDays != null && sm('Срок действия данных — ' + ageLimitLabel(x)), zoneBar(x), x.creditRule && gateDescription(x),
        v.settings?.length && box('<b>Для следующей публикации</b>', historyWeights(v.settings)));
    const rows = shown(x);
    const headers = byPlace(x) ?
      (overall ? ['Место','Школа',resultTitle(x),...x.ms.map((m) => m.name + ' · вклад')] :
        ['Место','Школа',...x.ms.map(metricLabel),...(singleMeasure(x) ? [] : [resultTitle(x)]),'Для общего расчёта']) : overall
      ? ['Место', 'Школа', 'Балл', ...x.ms.map((m) => m.name + ' · вклад')]
      : ['Место', 'Школа', 'Балл', ...x.ms.map(metricLabel), ...(x.creditRule ? ['Зачёт'] : []), 'Вклад'];
    const values = rows.map((p) => {
      if (byPlace(x)) return tr([num(p.place),e(p.name),...(overall ?
        [resultValue(x,p),...p.part.map((v,j) => '<b>' + num(v) + '</b>' + sm('Место ' + num(p.positions[j]) +
          ' · в расчёте ' + num(p.decisions[j].value) + ' · ' + p.decisions[j].reason))] :
        [...p.vals.map((v,j) => metricValue(x.ms[j],v) + expiryStatus(x,p,j)),...(singleMeasure(x) ? [] : [resultValue(x,p)]),
          v.share ? decisionLabel(countedPlace(x,p)) : '—'])], '', '', current(p) ? 'hl' : '');
      const cells = [num(p.place), e(p.name), num(p.score)];
      if (overall) {
        p.part.forEach((part, j) => {
          const d = p.decisions?.[j];
          cells.push('<b>' + num(part) + '</b>' + sm('Место ' + num(p.positions[j]) + ' · балл ' + num(p.vals[j])) +
            (d?.passed === false ? sm('Не зачтено · ' + d.reason) : d?.base != null ? sm(d.reason) : ''));
        });
      } else {
        const decision = archivedCredit(x, p);
        cells.push(...p.vals.map(num), ...(x.creditRule ? [e(decision.passed === false ? 'Нет · ' + decision.reason : decision.reason)] : []),
          v.share && decision.value != null ? num(round(decision.value * v.share / 100)) : '—');
      }
      return tr(cells, '', '', current(p) ? 'hl' : '');
    });
    return box('<h3>' + e(v.title) + ' · ' + pretty(v.day) + '</h3>',
      sm([historyTypes[v.kind], v.at, v.by && D.people[v.by]?.title, v.rev && 'Версия № ' + v.rev].filter(Boolean).join(' · ')),
      v.dataDay && v.dataDay !== v.day && sm('Данные на ' + pretty(v.dataDay)),
      x._legacyPartial && info(legacyPartialNote),
      x._reserved?.length && info(e(reservedText(x._reserved))),
      v.reason && sm(v.reason), weights, v.noData || !values.length ? info('Нет опубликованных данных.') : table(headers, values));
  }
  async function openEdition(i) {
    const state = archive, v = state?.all[i];
    if (!v || !mayBrowseHistory() || panel !== 'archive') return;
    const x = v.source ? await readFrame(v.source, v.frame) : await readOverallFrame(v.frame);
    if (panel !== 'archive' || state !== archive || !mayBrowseHistory() || !visible(x)) return;
    state.top = $('.r2-archive .rd-content')?.scrollTop || 0;
    state.scroll = $('.r2-archive .tbl')?.scrollTop || 0;
    state.detail = historicalResults(v, x);
    panel = 'archive-detail';
    paint();
    $('#archive-title')?.focus({preventScroll:true});
  }
  function archiveDialog() {
    if (!archive || !mayBrowseHistory()) return '';
    const { sources, all, rating, from, to, kind, detail } = archive;
    const ratings = [['', 'Все рейтинги'], [overallId, overallTitle], ...[...sources.values()].map((r) => [r.id, r.title])];
    const kinds = [...new Set(all.map((v) => v.kind))].map((k) => [k, historyTypes[k] || 'Версия']);
    const filters = '<div class="r2-archive-filters">' +
      field('Рейтинг', sel('archive-rating', ratings, rating)) +
      field('Изменение', sel('archive-kind', [['','Все изменения'], ...kinds], kind)) +
      field('С', input('archive-from', from, 'type="date"')) +
      field('По', input('archive-to', to, 'type="date"')) +
      btn('archive-clear','Сбросить','bare') + '</div>';
    return `<div class="shade rd-overlay"><section class="drawer rd-modal r2-archive" role="dialog" aria-modal="true" aria-labelledby="archive-title">
      <header class="rd-modal-header">${detail || archive.fromList ? btn('archive-back','← Назад','bare') : ''}
        <h2 tabindex="-1" id="archive-title">${detail ? 'Версия рейтинга' : 'История рейтингов'}</h2>
        <button type="button" class="bare" data-r="close" aria-label="Закрыть">×</button></header>
      <div class="rd-content"><div id="rerror" role="alert"></div>
        ${detail || filters + '<div id="archive-table">' + historyList() + '</div>'}
      </div></section></div>`;
  }

  let agenda = null;
  const agendaStatuses = [
    ['', 'Все сроки'], ['late', 'Просрочено'], ['today', 'Сегодня'], ['upcoming', 'Предстоящие'],
    ['off', 'Без расписания'], ['paused', 'На паузе'], ['done', 'Нет следующих дат'],
  ];
  function agendaItem(x) {
    const state = lifecycle(x);
    const due = updateDeadline(x);
    const status = state === 2 ? 'paused' : !x.schedule || x.schedule.mode === 'off' ? 'off' :
      !due ? 'done' : due < date() ? 'late' : due === date() ? 'today' : 'upcoming';
    return { x, due, status };
  }
  function agendaList() {
    const q = norm(agenda.query);
    const rows = db.items.filter(x => x.type === 0 && !x._overall && [1,2,4].includes(lifecycle(x))
      && localFields(x).length && (own(x) || visible(x)) && norm(x.title).includes(q))
      .map(agendaItem).filter(r => !agenda.status || r.status === agenda.status)
      .sort((a,b) => (a.due || 'z').localeCompare(b.due || 'z') || a.x.title.localeCompare(b.x.title,'ru'));
    if (!rows.length) return '<div class="rd-blank">' +
      (q || agenda.status ? 'Рейтинги не найдены' : 'Нет рейтингов для обновления') + '</div>';
    const withActions = rows.some(({x}) => own(x) && canManageRatings());
    const render = ({x, due, status}) => {
      const editable = own(x) && canManageRatings();
      const cadence = x.schedule?.mode === 'custom'
        ? '<details><summary>По выбранным датам</summary>' + e(scheduleText(x.schedule, true)) + '</details>'
        : e(scheduleText(x.schedule));
      const badge = status === 'late' ? tag('Просрочено','bad') :
        status === 'today' ? tag('Сегодня','rd-due-now') : status === 'paused' ? tag('На паузе') :
        status === 'done' ? 'Нет следующих дат' : '';
      const tools = editable ? '<div class="rd-agenda-actions">' +
        (canUpdate(x) ? btn('agenda-entry','Внести данные','',x.id) : '') +
        '<button type="button" class="bare" data-r="agenda-edit" data-v="' + e(x.id) +
        '" aria-label="Изменить график «' + e(x.title) + '»">' + rdIcon('edit',16) + '</button></div>' : '';
      return tr([
        '<b>' + e(x.title) + '</b>', cadence, e(pretty(x.latestDay)),
        '<div class="rd-due">' + (due ? pretty(due) : badge ? '' : '—') + badge + '</div>',
        ...(withActions ? [tools] : []),
      ]);
    };
    return table(['Рейтинг','Периодичность','Данные за','Срок обновления', ...(withActions ? ['Действия'] : [])], rows.map(render));
  }
  function agendaDialog() {
    if (!mayBrowseHistory() || !agenda) return '';
    agenda.day = date();
    return '<div class="shade rd-overlay rd-card-shade"><section class="drawer rd-modal rd-list-dialog rd-agenda" role="dialog" aria-modal="true" aria-labelledby="rd-agenda-title">' +
      '<header class="rd-modal-header"><span class="rd-symbol">' + calendarIcon + '</span>' +
      '<h2 tabindex="-1" id="rd-agenda-title">График обновления</h2>' +
      '<button type="button" class="bare" data-r="close" aria-label="Закрыть">' + rdIcon('close',19) + '</button></header>' +
      '<div class="rd-content"><div id="rerror" role="alert"></div><div class="rd-agenda-filters">' +
      input('agenda-query', agenda.query, 'type="search" aria-label="Поиск рейтинга" placeholder="Поиск рейтинга"') +
      sel('agenda-status', agendaStatuses, agenda.status).replace('<select ', '<select aria-label="Срок обновления" ') +
      '</div><div id="rd-agenda-list">' + agendaList() + '</div></div></section></div>';
  }
  function restoreAgenda(state) {
    agenda = state;
    panel = 'agenda';
    id = state.origin;
    paint();
  }
  function focusAgenda() {
    const content = $('.rd-agenda .rd-content');
    if (!content || !agenda) return;
    if (agenda.top) content.scrollTop = agenda.top;
    const table = content.querySelector('.tbl');
    if (table) table.scrollTop = agenda.scroll || 0;
    const target = Array.from(content.querySelectorAll('button[data-v]')).find(el =>
      el.dataset.r === agenda.action && el.dataset.v === agenda.key);
    (target || $('#rd-agenda-title'))?.focus({ preventScroll: true });
  }

  function managementMenu() {
    const manage = canManageRatings();
    const weights = canSeeWeights() && configurableSchools().length;
    if (!manage && !weights && !mayBrowseHistory()) return '';
    const option = (action, icon, text) => btn(action, rdIcon(icon, 16) + text);
    return (
      '<div class="rd-manage"><button type="button" class="primary" data-r="manage" aria-expanded="false" aria-controls="rd-actions">Управление рейтингами' +
      rdIcon('chevron', 16) +
      '</button>' +
      '<div id="rd-actions" hidden>' +
      (create() ? option('new', 'plus', 'Создать') : '') +
      (manage ? option('rd-list', 'list', 'Список рейтингов') : '') +
      (mayBrowseHistory() ? btn('agenda', calendarIcon + 'График') : '') +
      (mayBrowseHistory() ? option('show-archive', 'history', 'История рейтингов') : '') +
      (weights
        ? option('weights', 'settings', 'Настройка рейтинга')
        : canSetWeights()
          ? '<button type="button" disabled title="Нет активных рейтингов с данными">' +
            rdIcon('settings', 16) +
            'Настройка рейтинга</button>'
          : '') +
      (fileAdmin() ? option('rf-files', 'folder', 'Файлы рейтингов') : '') +
      '</div></div>'
    );
  }
  const canManageRatings = () => admin() && (can('create') || can('edit') || can('delete'));
  let listRemoval = '',
    listEditing = false;

  function ratingListDialog() {
    if (!canManageRatings()) return '';
    const rows = db.items.filter((r) => r.type === 0 && (own(r) || visible(r)));
    const batch = manageable('rd-delete').length > 1;
    const renderRow = (r) => {
      const state = lifecycle(r),
        on = state === 1,
        allowed = own(r);
      const editable = allowed && ![3, 5].includes(state);
      const removable = allowed && can('delete');
      const switching = allowed && [1, 2].includes(state);
      const title = e(r.title),
        key = e(r.id);
      const toggle = switching
        ? `<button type="button" class="rd-switch" role="switch" aria-checked="${on}" aria-label="Активность рейтинга «${title}»" title="${on ? 'Приостановить' : 'Возобновить'}" data-r="rd-toggle" data-v="${key}">
          <i aria-hidden="true"></i><span>${on ? 'Активен' : 'Приостановлен'}</span>
        </button>`
        : `<span class="rd-list-status">${e(states[state])}</span>`;
      const control = (action, icon, label) =>
        `<button type="button" data-r="${action}" data-v="${key}" aria-label="${label} «${title}»" title="${label}">${rdIcon(icon, 16)}<span>${label}</span></button>`;
      const ask = removable && listRemoval === r.id;
      const tools = ask
        ? `<div class="rd-list-ask"><strong>Удалить рейтинг?</strong>${batch ? btn('rd-delete', 'Выбрать несколько', 'bare', r.id) : ''}${btn('rd-keep', 'Отмена', '', r.id)}${btn('rd-destroy', 'Удалить', '', r.id)}</div>`
        : toggle +
          '<div class="rd-list-tools">' +
          (canUpdate(r) ? control('rd-entry', 'entry', 'Внести данные') : '') +
          (editable ? control('rd-target', 'edit', 'Редактировать') : '') +
          (removable ? control('rd-remove', 'trash', 'Удалить') : '') +
          (!editable && !removable ? rdIcon('lock', 16) : '') +
          '</div>';
      return `<div class="rd-list-row" role="listitem" tabindex="0" data-r="show-archive" data-v="${key}" aria-label="История · ${title}"><b>${title}</b>${tools}</div>`;
    };
    return `<div class="shade rd-overlay rd-card-shade"><section class="drawer rd-modal rd-list-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-list-title">
      <header class="rd-modal-header"><span class="rd-symbol">${rdIcon('list', 21)}</span>
        <h2 tabindex="-1" id="rd-list-title">Список рейтингов</h2>
        <button type="button" class="bare" data-r="close" aria-label="Закрыть">${rdIcon('close', 19)}</button>
      </header>
      <div class="rd-content">
        <div id="rerror" role="alert"></div>
        <div class="rd-list-items" role="list">
          <div class="rd-list-row rd-list-main" role="listitem" tabindex="0" data-r="show-archive" data-v="overall" aria-label="История общего рейтинга"><b>${overallTitle}</b><span>${rdIcon('lock', 15)}По умолчанию</span></div>
          ${rows.map(renderRow).join('')}
        </div>
      </div>
    </section></div>`;
  }
  function focusRatingList(action, key, top = 0) {
    const content = $('.rd-list-dialog .rd-content');
    if (!content) return;
    content.scrollTop = top;
    const target = [...content.querySelectorAll('button')].find(
      (b) => b.dataset.r === action && b.dataset.v === key,
    );
    (target || $('#rd-list-title'))?.focus({ preventScroll: true });
  }
  function redrawRatingList(action, key) {
    const dialog = $('.rd-list-dialog');
    if (!dialog) return;
    const top = dialog.querySelector('.rd-content').scrollTop;
    dialog.parentElement.outerHTML = ratingListDialog();
    focusRatingList(action, key, top);
  }
  async function toggleRating(key) {
    const source = db.items.find((r) => r.id === key && r.type === 0 && own(r));
    if (!source || !canManageRatings() || ![1, 2].includes(lifecycle(source))) return;
    const day = date(),
      enable = lifecycle(source) === 2;
    const updated = copy(source),
      writes = [];
    inheritDates(source, updated, writes, day);
    delete updated.epoch;
    updated.status = enable ? 1 : 2;
    if (enable && updated.schedule && updated.schedule.mode !== 'off') updated.schedule.since = day;
    // Activation is independent of the administrator's inclusion checkbox and stored weight.
    const history = (source.availability || (enable ? [{ day: '', on: false }] : [])).filter(
      (rule) => rule.day < day,
    );
    if ((history.at(-1)?.on ?? true) !== enable) history.push({ day, on: enable });
    updated.availability = history;
    if (enable && r2Automatic(updated)) {
      refresh(updated);
      updated.at = now();
    }
    if (!await approveImpact(overallImpact(updated), enable ? 'Возобновить рейтинг?' : 'Приостановить рейтинг?')) return;
    busy = true;
    try {
      await store({ ...db, items: db.items.map((r) => (r === source ? updated : r)) }, writes, [], key, 'status');
    } finally {
      busy = false;
    }
    if (panel === 'actions') {
      reset();
      paint();
      return;
    }
    if (panel !== 'rd-list' || !own(updated)) return;
    if (id === key && !enable) {
      id = overallId;
      rdFilters = {};
      find = '';
      clearDay();
    }
    listRemoval = '';
    redrawRatingList('rd-toggle', key);
    paint();
  }
  let marked = new Set();
  function manageable(action) {
    return db.items.filter(
      (r) => r.type === 0 && own(r) && (action === 'rd-edit' ? ![3, 5].includes(lifecycle(r)) : can('delete')),
    );
  }
  function toggleManagement(open) {
    const button = document.querySelector('#rr [data-r=manage]');
    if (!button) return;
    const menu = document.getElementById('rd-actions');
    const show = open ?? menu.hidden;
    menu.hidden = !show;
    button.setAttribute('aria-expanded', String(show));
  }
  function rdDashboard(x) {
    const writable = own(x) && !x._frame,
      active = lifecycle(x),
      list = rdRows(x),
      matched = list.map((a) => a[0]),
      leaders = matched.filter((p) => p.place).slice(0, 3),
      chips = rdChips(),
      filtered = !!(chips || find),
      ratings = rdRatings();
    if (x.id !== overallId && !ratings.some((t) => t.id === x.id)) ratings.push(get());
    const favorites = new Set(fav());
    ratings.sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));
    ratings.unshift({ id: overallId, title: overallTitle, status: 1 });
    const selectRating =
      '<label class="rd-select">' +
      sel(
        'rd-rating',
        ratings.map((t) => [
          t.id,
          (favorites.has(t.id) ? '★ ' : '') + t.title + (lifecycle(t) === 1 ? '' : ' · ' + states[lifecycle(t)]),
        ]),
        x.id,
      ).replace('<select ', '<select aria-label="Выбрать рейтинг школ" ') +
      '</label>';
    const heading = pair(
      '<div><h1>Рейтинги</h1>' + sm(D.orgs[me().org]?.name || D.orgs[me().org]?.short || 'Школы') + '</div>',
      !x._frame && managementMenu(),
    );
    const sub = pair(
      '<span class="rd-only">' + rdIcon('school') + 'Школы</span>',
      row(
        writable && !x.status && btn('edit', 'Продолжить', 'primary'),
        !x._frame && x.status && x.day && tag((x._overall ? 'Расчёт на ' : 'Данные на ') + pretty(x.day)),
        writable && x.nextMethod && sm('Новые настройки применятся со следующей версии'),
        writable && reminder(get()),
        !x._frame &&
          !x._overall &&
          (canUpdate(get()) || (x.latestDay && localFields(x).length)) &&
          btn('r2-history', 'История версий'),
        writable && x.entryDraft && tag('Черновик · ' + pretty(x.entryDraft.day)),
      ),
    );
    const controls = row(
      '<h2>Таблица рейтинга</h2>',
      selectRating,
      schoolPeriodSelect(x),
      ratings.some((t) => favorites.has(t.id)) && btn('rd-favorites', '★ Избранное'),
    );
    const toolbar =
      '<div class="rd-tools">' +
      controls +
      row(
        '<div class="rd-search">' +
          rdIcon('search') +
          input('find', find, 'type="search" aria-label="Поиск школы" placeholder="Поиск школы"') +
          '</div>',
        btn(
          'rd-filters',
          rdIcon('filter') + 'Фильтры' + (chips ? ' · ' + Object.values(rdFilters).filter(Boolean).length : ''),
          chips ? 'chosen' : '',
        ),
        rdColumnMenu(x),
        can('export') && btn('export', rdIcon('download') + 'Excel'),
      ) +
      '</div>';
    if (!x._frame && x._empty && x.status === 1 && canUpdate(get()))
      return (
        '<div class="rd-board">' +
        heading +
        sub +
        '<section class="rd-table">' +
        toolbar +
        '<div class="r2-empty"><div class="r2-symbol">' +
        rdIcon('school', 32) +
        '</div><h2>Пока нет данных</h2>' +
        sm('Школ в рейтинге · ' + x.people.length) +
        row(can('export') && btn('r2-template', '↓ Шаблон Excel')) +
        '</div></section></div>'
      );
    if (x._frame?.kind === 'missing') {
      return (
        '<div class="rd-board" data-view="' +
        e(x.id) +
        '">' +
        heading +
        sub +
        dateBanner(x) +
        '<section class="rd-table"><div class="rd-tools">' +
        controls +
        '</div>' +
        '<div class="rd-blank">Нет сохранённых данных на выбранную дату.</div></section></div>'
      );
    }
    const board =
      '<section class="rd-table">' +
      toolbar +
      (byPlace(x) && (x._overall || x.standard?.value != null || x.ms.length > 1)
        ? '<div class="pr-rule">' + e(ruleExplanation(x)) + '</div>' : '') +
      (filtered ? '<div class="rd-chips">' + chips + btn('rd-reset', 'Сбросить всё', 'bare') + '</div>' : '') +
      (list.length
        ? rdResultsTable(x, list)
        : '<div class="rd-blank">' +
          box(
            '<b>' +
              (filtered
                ? 'Школы не найдены'
                : x._overall && !x.ms.length
                  ? 'Нет включённых рейтингов с результатами'
                  : 'В рейтинге пока нет доступных школ') +
              '</b>',
            filtered && btn('rd-reset', 'Сбросить фильтры и поиск'),
          ) +
          '</div>') +
      '<div class="rd-foot">' +
      row(
        btn('method', 'Методика', 'bare'),
        !schoolLab && '<a class="r2-lab-link" href="' + exampleLink +
          '&amp;sample=region" target="_blank" rel="noopener">Примеры рейтингов на 150 школах ↗</a>',
        writable && !localFields(x).length && btn('history', 'История расчётов', 'bare'),
        !x._overall && star(x),
      ) +
      '</div></section>';
    const summary = me().role === 'school-director'
      ? rdDirectorSummary(x, matched.find(current))
      : (leaders.length
        ? '<div class="rd-leaders">' + leaders.map((p, i) => rdLeader(x, p, i)).join('') + '</div>'
        : matched.length
          ? info(
              x._overall
                ? 'Нет школ с результатами по всем включённым рейтингам.'
                : x._frame?.kind === 'no-orders'
                  ? 'На эту дату нет данных об исполнении поручений.'
                  : usesOrders(x)
                    ? 'Нет результатов.'
                    : 'Пока нет данных для распределения мест.',
            )
          : '') +
      '<div class="rd-strip">' +
      rdStrip(x, matched, filtered) +
      '</div>';
    return (
      '<div class="rd-board" data-view="' +
      e(x.id) +
      '">' +
      heading +
      sub +
      schoolExamples(x) +
      (dateBanner(x) || '') +
      (x._reserved?.length ? info(e(reservedText(x._reserved))) : '') +
      (x.reviewRoster && writable
        ? info('Состав реестра изменился. В расчёте сохранён прежний список школ.')
        : '') +
      (active === 4 ? info('Публикация с ' + pretty(x.publishFrom || x.start)) : '') +
      summary +
      board +
      '</div>'
    );
  }
  function rdCard(x, p, list) {
    const school = x.type === 0,
      s = school ? rdSchool(p) : null,
      rows = list.filter((r) => r.place),
      full = list.length === x.people.length,
      old = prev(x, p),
      mean = rdMean(rows),
      town = school && s.town ? rows.filter((r) => rdSchool(r).town === s.town) : [],
      townPlace = p.place && town.length ? 1 + town.filter((r) => r.place < p.place).length : null,
      change = (a, b) => (a == null || b == null ? null : round(a - b)),
      kpi = (name, value, note) =>
        '<div>' + sm(name) + '<strong>' + value + '</strong><small>' + note + '</small></div>';
    const title = label(p, list.indexOf(p)),
      location = s?.town && !title.toLowerCase().includes(s.town.toLowerCase()) ? ' · ' + s.town : '';
    const meta = [
      s?.headName ? 'Директор ' + s.headName : '',
      s?.size != null ? num(s.size) + ' ' + plural(s.size, ['ученик', 'ученика', 'учеников']) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const tabs = [
      ['overview', 'Обзор'],
      ['accrual', byPlace(x) ? 'Расчёт места' : 'Начисления'],
      ['history', 'История'],
    ];
    const shift = change(p.score, old?.score);
    const overview = () =>
      '<div class="rd-kpis">' +
      kpi(resultTitle(x), zoneScore(x, p), shift == null ? '—' : rdChange(shift, resultDirection(x)) + ' к прошлому результату') +
      kpi(
        school && x.org === 'ministry' ? 'В республике' : 'Место',
        p.place ? '№' + num(p.place) : '—',
        full
          ? 'из ' +
              num(rows.length) +
              ' ' +
              (school
                ? plural(rows.length, ['школы', 'школ', 'школ'])
                : plural(rows.length, ['участника', 'участников', 'участников']))
          : 'В общем рейтинге',
      ) +
      (school && s?.town && full
        ? kpi(e(s.town), townPlace ? '№' + num(townPlace) : '—', 'из ' + num(town.length))
        : '') +
      (full || rows.length > 1
        ? kpi(
            full ? 'Средний результат' : 'Среднее по доступным',
            num(mean),
            mean == null || p.score == null ? '—' : rdChange(p.score - mean, resultDirection(x), true) + ' к среднему',
          )
        : kpi(
            'Динамика места',
            rdMove(placeChange(x, p)),
            old?.place && p.place ? 'С ' + pretty(x._base._frame.day) : '—',
          )) +
      '</div><div class="rd-duo"><section><h3>Динамика места</h3>' +
      rdTrend(x, p) +
      '</section><section><h3>Профиль результатов</h3>' +
      rdProfile(x, p, list) +
      '</section></div>';
    return (
      '<div class="shade rd-overlay rd-card-shade"><section class="drawer rd-modal rd-card" role="dialog" aria-modal="true" aria-labelledby="rd-title">' +
      '<div class="rd-modal-header"><div class="rd-identity"><span class="rd-symbol">' +
      rdIcon(school ? 'school' : 'medal', 22) +
      '</span><div><h2 id="rd-title">' +
      e(title + location) +
      '</h2>' +
      (meta ? sm(meta) : '') +
      '</div>' +
      btn('explain', rdIcon('ai') + 'Помощник') +
      '<button type="button" data-r="close" class="bare" aria-label="Закрыть">×</button></div>' +
      '<div class="rd-tabs">' +
      tabs
        .map(
          ([key, name]) =>
            '<button type="button" data-r="rd-tab" data-v="' +
            key +
            '" aria-pressed="' +
            (rdTab === key) +
            '">' +
            name +
            '</button>',
        )
        .join('') +
      '</div></div><div class="rd-content"><div id="rerror"></div><div class="rd-meta"><b>' +
      e(x.title) +
      '</b>' +
      (x._frame ? sm(pretty(x._frame.day)) : '') +
      '</div>' +
      (rdTab === 'history' ? rdHistory(x, p) : rdTab === 'accrual' ? rdAccrual(x, p) : overview()) +
      '</div></section></div>'
    );
  }

  // Cache only the selected participant's results. A rating, date or actor
  // switch creates a fresh dateView, even when its live object is unchanged.
  const rdHCache = new WeakMap();
  const rdHDiff = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? round(a - b) : null);
  const rdHPlace = (p) => (p?.place ? '№' + num(p.place) : '—');
  const rdHDelta = (n, direction = 1) => (Number.isFinite(n) ? rdChange(n, direction) : '—');
  const rdHKey = (f) => f.epoch + '|' + f.key;
  function rdHSeries(x, p, all) {
    const view = dateView,
      actor = me()?.id,
      person = p.id;
    if (!view || view.result !== x || view.actor !== actor || !visible(x)) return [];
    const live = view.live;
    let state = rdHCache.get(view);
    if (!state || state.person !== person) {
      const frames = view.frames,
        last = frames.at(-1);
      const final =
        !x._frame &&
        last &&
        [3, 5].includes(lifecycle(live)) &&
        (last.kind === 'finish' || last.day === live.publishTo);
      const end = r2Day(x) || date();
      const rows = new Map();
      const signatures = new Map();
      if (x._base) {
        const key = rdHKey(x._base._frame);
        rows.set(key, x._base.byId.get(person) || null);
        signatures.set(key, componentSignature(x._base));
      }
      state = {
        person,
        signatures,
        rows,
        end,
        final,
        pending: false,
        all: false,
        frames: frames.filter((f) => f.day < end && live.epochs[f.epoch]?.type === x.type),
      };
      rdHCache.set(view, state);
    }
    const selected = () => (all ? state.frames : state.frames.slice(-8));
    const valid = () =>
      dateView === view &&
      rdHCache.get(view) === state &&
      panel === 'person' &&
      pid === person &&
      me()?.id === actor &&
      view.result === x;
    const frames = selected();
    if (frames.some((f) => !state.rows.has(rdHKey(f)))) {
      if (!state.pending) {
        state.pending = true;
        // A series of unchanged days can share a single stored buffer.
        const queue = [
          ...new Map(frames.filter((f) => !state.rows.has(rdHKey(f))).map((f) => [rdHKey(f), f])).values(),
        ].reverse();
        (async () => {
          for (let i = 0; i < queue.length && valid(); i += 3) {
            await Promise.all(
              queue.slice(i, i + 3).map(async (frame) => {
                let point;
                try {
                  const previous = await readFrame(live, frame);
                  state.signatures.set(rdHKey(frame), componentSignature(previous));
                  if (!valid()) return;
                  point = shown(previous).find((r) => r.id === person) || null;
                } catch {
                  point = { unavailable: true };
                }
                state.rows.set(rdHKey(frame), point);
              }),
            );
          }
          state.pending = false;
          if (!valid()) return;
          const root = $('.rd-modal'),
            top = root?.scrollTop || 0;
          const loading = $('.rd-h-loading');
          if (!loading) return;
          paint();
          const restored = $('.rd-modal');
          if (restored) restored.scrollTop = top;
        })();
      }
      return null;
    }
    return [
      ...frames.map((f) => ({
        day: f.day,
        kind: f.kind,
        meta: live.epochs[f.epoch],
        signature: state.signatures.get(rdHKey(f)),
        row: state.rows.get(rdHKey(f)),
      })),
      {
        day: state.end,
        kind: x._frame?.kind || (state.final ? 'finish' : r2Automatic(x) ? 'current' : 'entry'),
        meta: x,
        signature: componentSignature(x),
        row: p,
      },
    ];
  }
  function componentSignature(a) {
    return JSON.stringify([r2Method(a), r2Roster(a)]);
  }
  function comparablePoints(a, b) {
    return !!(a && b && a.signature && a.signature === b.signature);
  }
  function rdHParts(point, before) {
    const prevIndex = new Map((before?.meta.ms || []).map((m, i) => [m.id, i]));
    return point.meta.ms.map((m, i) => {
      const part = point.row?.part?.[i],
        j = prevIndex.get(m.id);
      const delta = j != null && m.id ? rdHDiff(part, before.row?.part?.[j]) : null;
      return { name: metricLabel(m), part, delta };
    });
  }
  function rdHLabel(point) {
    const day = pretty(point.day);
    if (point.kind === 'current') return 'Сейчас';
    if (point.kind === 'demo') return day + ' · демо';
    if (point.kind === 'finish') return day + ' · итог';
    return day;
  }
  function rdHChart(series) {
    const last = series.length - 1,
      places = series.map((a) => a.row?.place).filter(Number.isFinite);
    if (!places.length) return '<div class="rd-h-empty">Место ещё не рассчитано</div>';
    const max = Math.max(2, ...places),
      min = Math.max(1, Math.min(...places) - 1);
    const X = (i) => (last ? round(34 + (292 * i) / last) : 180);
    const Y = (v) => round(27 + (104 * (v - min)) / (max - min));
    const grid = [27, 79, 131]
      .map((y) => '<line x1="25" x2="335" y1="' + y + '" y2="' + y + '" stroke="#e4e7ec" stroke-dasharray="3 4"/>')
      .join('');
    const path = series
      .map((point, i) => {
        const rank = point.row?.place;
        if (!rank) return '';
        return (
          (series[i - 1]?.row?.place && comparablePoints(series[i], series[i - 1]) ? 'L' : 'M') +
          X(i) +
          ' ' +
          Y(rank)
        );
      })
      .join(' ');
    const labels = series
      .map((point, i) => {
        const rank = point.row?.place,
          x = X(i),
          y = rank ? Y(rank) : 112;
        const title = rdHLabel(point) + ' · место ' + rdHPlace(point.row) + ' · результат ' + num(point.row?.score);
        const show =
          i === last || (i % Math.ceil(series.length / 5) === 0 && last - i >= Math.ceil(series.length / 5));
        const tick = point.kind === 'current' ? 'Сейчас' : pretty(point.day).slice(0, 5);
        return (
          '<g><title>' +
          e(title) +
          '</title>' +
          (rank
            ? '<circle cx="' +
              x +
              '" cy="' +
              y +
              '" r="' +
              (i === last ? 6 : 4.5) +
              '" stroke="#b87b00" stroke-width="2" fill="' +
              (i === last ? '#ffbb16' : '#fff') +
              '"/>'
            : '') +
          (show
            ? '<text x="' +
              x +
              '" y="' +
              (y - 12) +
              '" fill="#253244" font-size="12" font-weight="600">' +
              rdHPlace(point.row) +
              '</text><text x="' +
              x +
              '" y="154" fill="#667085" font-size="11">' +
              e(tick) +
              '</text>'
            : '') +
          '</g>'
        );
      })
      .join('');
    const desc = series.map((point) => rdHLabel(point) + ' ' + rdHPlace(point.row)).join(', ');
    return (
      '<svg class="rd-h-chart" viewBox="0 0 360 165" role="img" aria-label="' +
      e('Место по датам. ' + desc) +
      '" text-anchor="middle">' +
      grid +
      '<path d="' +
      path +
      '" stroke="#efa900" stroke-width="2.6" stroke-linejoin="round" fill="none"/>' +
      labels +
      '</svg>'
    );
  }
  function rdTrend(x, p) {
    const series = rdHSeries(x, p, false);
    if (!series) return '<small class="rd-h-loading" role="status">Загружаем динамику…</small>';
    if (!series.length) return sm('Данные недоступны.');
    const point = series.at(-1),
      before = comparablePoints(point, series.at(-2)) ? series.at(-2) : null;
    const chart =
      !before && p.place
        ? '<div class="rd-single">' +
          rdIcon('medal', 21) +
          '<b>' +
          rdHPlace(p) +
          '</b> ' +
          (r2Day(x) ? 'На ' + pretty(r2Day(x)) : 'Сейчас') +
          '</div>'
        : rdHChart(series);
    return '<div class="rd-h-trend">' + chart + '</div>';
  }
  function rdHistory(x, p) {
    const series = rdHSeries(x, p, true);
    if (!series) return '<small class="rd-h-loading" role="status">Загружаем сохранённые результаты…</small>';
    if (!series.length) return sm('Данные недоступны.');
    const entries = series
      .map((point, i) => {
        const before = comparablePoints(point, series[i - 1]) ? series[i - 1] : null,
          r = point.row;
        const place = rdHDiff(before?.row?.place, r?.place),
          delta = rdHDiff(r?.score, before?.row?.score);
        const dateLabel = point.kind === 'current' ? 'Сейчас · ' + pretty(point.day) : rdHLabel(point);
        if (!r || r.unavailable)
          return (
            '<div class="rd-h-entry rd-h-missing"><b>' +
            e(dateLabel) +
            '</b>' +
            sm(r?.unavailable ? 'Не удалось прочитать результат.' : 'Нет доступного результата участника.') +
            '</div>'
          );
        const heading =
          '<summary><b>' +
          e(dateLabel) +
          '</b><span>Место ' +
          rdHPlace(r) +
          (place != null ? '　' + rdHDelta(place) : '') +
          '</span><span>Результат ' +
          num(r.score) +
          (delta != null ? '　' + rdHDelta(delta, resultDirection(point.meta)) : '') +
          '</span></summary>';
        const parts = rdHParts(point, before);
        const detail = parts
          .map(
            (a) =>
              '<div class="rd-h-item"><span>' +
              e(a.name) +
              '</span><b>' +
              num(a.part) +
              '</b><span>' +
              rdHDelta(a.delta, byPlace(point.meta) ? -1 : 1) +
              '</span></div>',
          )
          .join('');
        return (
          '<details class="rd-h-entry" ' +
          (i === series.length - 1 ? 'open' : '') +
          '>' +
          heading +
          '<div class="rd-h-content">' +
          '<div class="rd-h-item rd-h-titles"><span>Показатель</span><span>Вклад</span><span>Изменение</span></div>' +
          detail +
          '</div></details>'
        );
      })
      .reverse();
    return '<div class="rd-h-list">' + entries.join('') + '</div>';
  }

  // Scores are normalised using the scale saved for this date. Take weighted
  // contributions from the ranking row itself so the displayed totals reconcile.
  function rdPScore(m, row, j) {
    const value = row.vals?.[j];
    if (!Number.isFinite(value) || !(m.max > m.min)) return null;
    const ratio = (value - m.min) / (m.max - m.min);
    return 100 * Math.max(0, Math.min(1, m.dir == 1 ? ratio : 1 - ratio));
  }
  function rdPStats(x, p) {
    return x.ms.map((m, j) => {
      const score = rdPScore(m, p, j);
      const credit = p.part?.[j] ?? (x.miss === 'Ноль за показатель' ? 0 : null);
      const reserve = Number.isFinite(credit) ? Math.max(0, round(m.w - credit)) : null;
      return { m, j, name: metricLabel(m), score, credit, reserve };
    });
  }
  function rdPBar(value, compare = false) {
    const width = Number.isFinite(value) ? round(Math.min(100, Math.max(value, 0))) : 0;
    return (
      '<div class="rd-p-bar' +
      (compare ? ' rd-p-compare' : '') +
      '" aria-hidden="true"><i style="width:' +
      width +
      '%"></i></div>'
    );
  }
  function rdPRadar(items) {
    const point = (i, radius) => {
      const a = (i * 2 * Math.PI) / items.length;
      return [round(140 + Math.sin(a) * radius), round(112 - Math.cos(a) * radius)];
    };
    const poly = (kind, read) =>
      '<polygon class="rd-p-' +
      kind +
      '" points="' +
      items.map((item, i) => point(i, read(item) * 0.86).join(',')).join(' ') +
      '"/>';
    const axes = items
      .map((item, i) => {
        const [x, y] = point(i, 86),
          [tx, ty] = point(i, 102);
        return (
          '<path d="M140 112L' +
          x +
          ' ' +
          y +
          '"/><text x="' +
          tx +
          '" y="' +
          (ty + 4) +
          '">' +
          (i + 1) +
          '</text>'
        );
      })
      .join('');
    const dots = items
      .map((item, i) => {
        const [x, y] = point(i, 0.86 * item.score);
        return (
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="3"><title>' +
          e(item.name + ' · ' + num(item.score) + ' из 100 · среднее ' + num(item.mean)) +
          '</title></circle>'
        );
      })
      .join('');
    return (
      '<svg class="rd-p-radar" viewBox="0 0 280 224" role="img" aria-label="Сравнение баллов по показателям от 0 до 100">' +
      [25, 50, 75, 100].map((level) => poly('grid', () => level)).join('') +
      axes +
      poly('group', (item) => item.mean) +
      poly('own', (item) => item.score) +
      dots +
      '</svg>'
    );
  }
  function rdProfile(x, p, list) {
    if (byPlace(x)) return placeBreakdown(x,p,false);
    const items = rdPStats(x, p);
    if (!items.length) return sm('Для сравнения нет показателей.');
    for (const item of items) {
      let count = 0,
        sum = 0;
      for (const participant of list) {
        const value = rdPScore(item.m, participant, item.j);
        if (!Number.isFinite(value)) continue;
        count++;
        sum += value;
      }
      item.mean = count ? sum / count : null;
    }
    const radar =
      items.length >= 3 &&
      items.length <= 8 &&
      items.every((item) => Number.isFinite(item.score) && Number.isFinite(item.mean));
    const legend =
      '<div class="rd-p-legend"><span>' +
      (x.type === 0 ? 'Школа' : 'Участник') +
      '</span><span>Среднее по доступным данным</span></div>';
    if (list.length < 2)
      return (
        '<div class="rd-p-profile">' +
        items
          .map((item) =>
            pair(
              e(metricLabel(item.m)),
              (x._overall && p.positions?.[item.j] ? '№' + p.positions[item.j] + ' · ' : '') + num(item.score),
            ),
          )
          .join('') +
        '</div>'
      );
    return (
      '<div class="rd-p-profile">' +
      (radar ? rdPRadar(items) : '') +
      legend +
      items
        .map(
          ({ name, score, mean }, i) =>
            '<div class="rd-p-metric">' +
            '<div class="rd-p-row"><span><i>' +
            (i + 1) +
            '</i>' +
            e(name) +
            '</span><b>' +
            (x._overall && p.positions?.[i] ? '№' + p.positions[i] + ' · ' : '') +
            num(score) +
            '<small> / ' +
            num(mean) +
            '</small></b></div>' +
            (radar ? '' : rdPBar(score) + rdPBar(mean, true)) +
            '</div>',
        )
        .join('') +
      '</div>'
    );
  }
  function rdAccrual(x, p) {
    if (byPlace(x)) return placeBreakdown(x,p,true);
    const source = (f) => (f.key === 'rating' ? 'Балл рейтинга' : provenance(x, p, f));
    const items = rdPStats(x, p).map(({ m, j, name, score, credit }) => {
      const v = p.vals?.[j],
        valueText =
          num(v) +
          ((m.unit === 'percent' || m.method === 'percent' || ['share', 'ontime'].includes(m.kind)) &&
          Number.isFinite(v)
            ? ' %'
            : '');

      const raw = calculated(m) && p.raw;
      const formula = raw
        ? '<div class="rd-p-formula">' +
          (m.method === 'formula' ? sm('Формула · ' + expressionFor(m)) : '') +
          '<b>' +
          e(equation(m, raw, v).replace(/ {2,}/g, ' ')) +
          '</b></div>'
        : '';
      const entries = raw
        ? table(
            ['Исходные данные', 'Источник', 'Значение'],
            fieldsOf(m).map((field, i) =>
              tr([
                (m.method === 'formula' ? letter(i) + ' · ' : '') + e(inputTitle(field)),
                e(source(field)),
                num(raw[field.id]),
              ]),
            ),
          )
        : '';
      const result = x._overall
        ? table(['Рейтинг', 'Место', 'Балл', 'Доля', 'Вклад'], [
          tr([e(name), num(p.positions?.[j]), num(score), weightPercent(m.w), num(credit)]),
        ]) + (p.decisions?.[j] ? sm(p.decisions[j].reason) : '')
        : table(['Показатель', 'Значение', 'Балл'], [tr([e(name), valueText, num(score)])]);
      return (
        '<details class="rd-p-detail"' +
        (j === 0 ? ' open' : '') +
        '><summary><b>' +
        e(name) +
        '</b> · ' +
        num(score) +
        (Number.isFinite(score) ? ' из 100' : '') +
        ' · вклад ' +
        num(credit) +
        '</summary>' +
        '<div class="rd-p-inner">' +
        rdPBar(score) +
        entries +
        formula +
        result +
        '</div></details>'
      );
    });
    const award = x._frame && x.creditRule ? archivedCredit(x, p) : null;
    return (
      '<div class="rd-p-accrual">' +
      (award && (x.creditRule?.points || award.passed === false) ?
        '<div class="rd-p-note"><b>В зачёт до применения веса · ' + num(award.value) +
        '</b>' + sm(award.reason) + '</div>' : '') +
      items.join('') +
      '<div class="rd-p-note"><b>' + (x._overall ? 'Общий балл' : 'Балл рейтинга') + ' · ' +
      num(p.score) +
      '</b>' +
      '</div></div>'
    );
  }

  function reset() {
    agenda = null;
    archive = null;
    r2Revision = null;
    listRemoval = '';
    listEditing = false;
    updateSession = null;
    filePreview = '';
    rdInList = false;
    rdReturn = null;
    rdFilters = {};
    rdTab = 'overview';
    clearDay();
    find = '';
    id = edit = panel = pid = imp = work = null;
    filter = { q: '', type: -1, status: -1 };
  }
  reset();
  function directoryStamp() {
    return native.map((o) => window.AilamPassport?.revision(o) || 0).join('|');
  }
  // A separate IndexedDB database and channel keep scenario edits out of ordinary work.
  // Only for the first load of a demonstration. Never change a saved schedule.
  function exampleSchedule(key) {
    const rules = {
      attendance: { mode: 'weekly', weekday: 1 },
      orders: { mode: 'monthly', day: 0 },
      marks: { mode: 'weekly', weekday: 5 },
      frequency: { mode: 'weekly', weekday: 5 },
      delay: { mode: 'daily' },
      progress: { mode: 'quarterly', month: 3, day: 0 },
      support: { mode: 'monthly', day: 15 },
      grade: { mode: 'monthly', day: 0 },
      olympiad: { mode: 'custom', dates: ['2027-01-15', '2027-03-15', '2027-05-15'] },
    };
    return { mode: 'off', dates: [], since: date(), ...rules[key] };
  }
  function seedSchoolExamples(book, store) {
    if (book.regionSeed) return false;
    const { catalog, dates, schoolNo, enrollment, values } = window.AilamRatingExamples;
    const owner = D.people.rankadmin, roster = people(0, owner);
    if (!roster.length || !roster.every((p) => Number.isInteger(schoolNo(p))))
      throw Error('Не удалось получить реестр школ для примера.');
    const data = dates.map((_,t) => roster.map((p) => values(schoolNo(p),t)));
    const writes = [], weights = {};
    book.demoRoll = Object.fromEntries(roster.map((p) => [p.id, enrollment(schoolNo(p))]));
    for (const def of catalog) {
      const ms = def.ms.map((field) => {
        const m = wzUnit(manualMetric(field.name, field.w), field.unit);
        m.dir = field.dir;
        m.id = 'example-' + field.key;
        return m;
      });
      const byPosition = ms.length > 1;
      const x = {
        id: 'example-' + def.id, owner: owner.id, org: owner.org, title: def.title,
        desc: 'Учебный пример. ' + def.usage, type: 0, status: 1, people: copy(roster),
        period: 'Учебный год', start: '2026-09-01', end: '2027-05-31', publishFrom: '', publishTo: '',
        captureFrom: dates[0], schedule: exampleSchedule(def.id), subject: '', dynamic: false,
        vis: 'Все участники', miss: 'Без места', tie: 'Одинаковое место', ms, source: 'Учебные данные',
        includeOverall: def.weight > 0, placeMode: true, nextMethod: false, history: [], epochs: [], frames: [],
        standard: def.threshold == null ? null : { id: ms[0].id, value: def.threshold },
        zones: [...def.cuts], zoneBasis: byPosition ? 'place' : 'metric',
        zoneOrder: byPosition || ms[0].dir === -1 ? 'desc' : 'asc',
      };
      x.zoneDomain = zoneAxis(x);
      weights[x.id] = def.weight;
      markData(x);
      dates.forEach((day,t) => {
        x.day = day;
        x.at = pretty(day) + ' 17:00:00';
        x.values = {};
        x.origins = {};
        let complete = 0;
        roster.forEach((p,i) => {
          const raw = data[t][i], row = {}, origins = {};
          def.ms.forEach((field,j) => {
            const v = raw[field.key];
            if (v == null) return;
            if (dataError(ms[j],v)) throw Error('Проверьте пример «' + def.title + '».');
            const carried = field.key === 'delay' && schoolNo(p) === 14 && t === dates.length - 1;
            const sourceDay = carried ? dates[t-1] : day;
            row[ms[j].id] = v;
            origins[ms[j].id] = { day: sourceDay, at: pretty(sourceDay) + ' 17:00:00', by: owner.id,
              label: 'Учебный пример · ' + def.source };
          });
          if (Object.keys(row).length === ms.length) complete++;
          x.values[p.id] = row;
          x.origins[p.id] = origins;
        });
        addEntry(x, x, day, writes, 'Учебные данные');
        Object.assign(x.frames.at(-1), { by: owner.id, at: x.at, total: roster.length, complete, reason: '', fileIds: [] });
      });
      x.published = { ...framePeriod(x), day: x.day, values: copy(x.values) };
      book.items.push(x);
    }
    for (const { key, buffer } of writes) store.add(buffer,key);
    book.schoolWeights = [{day: dates[0], values: weights}];
    book.regionSeed = 1;
    book.rev++;
    return true;
  }
  const exampleLink = '../?published=1&version=1.4-ratings-2';
  function schoolExamples(x) {
    if (!schoolLab) return '';
    const { catalog } = window.AilamRatingExamples;
    const original = catalog.find((d) => 'example-' + d.id === x.id);
    const available = rdRatings();
    const jump = (r) => '<button data-r="rd-select" data-v="' + e(r.id) + '" type="button">' +
      e(r.title) + '<span aria-hidden="true">→</span></button>';
    const links = (included) => available.filter((r) => r.id !== x.id &&
      !!r.includeOverall === included && catalog.some((d) => 'example-' + d.id === r.id)).map(jump).join('');
    const overall = {id: overallId, title: overallTitle};
    const copyText = original ? '<p><b>Источник · ' + e(original.source) + '</b><br>' + e(original.usage) +
      '</p><p><b>Пример за декабрь</b><br>' + e(original.example) + '</p>' :
      '<p><b>Как проверить расчёт</b><br>Выберите декабрь и сравните школы № 4 и № 5. Откройте строку школы и вкладку «Расчёт места». Из четырёх исходных рейтингов они различаются только посещаемостью.</p>' +
      '<p><b>Что смотреть отдельно</b><br>Сопоставьте число участников олимпиад с охватом в школах № 31 и № 32. Для планирования закупок откройте обеспеченность компьютерами.</p>';
    return '<details class="r2-lab"><summary><strong>Учебный пример</strong><span>Данные вымышлены</span>' +
      '<b>Как использовать рейтинги</b></summary><div class="r2-lab-content"><div>' + copyText +
      sm('Примеры относятся к исходным данным от 23.12.2026. Численность школ, нормативы и веса условные. Изменения хранятся отдельно в этом браузере.') +
      '<a href="' + exampleLink + '" target="_top">К основным рейтингам →</a></div>' +
      '<div><b>Общий расчёт</b>' + (x._overall ? '' : jump(overall)) + links(true) + '</div>' +
      '<div><b>Для анализа</b>' + links(false) + '</div></div></details>';
  }

  function seedRatings30(db, store) {
    if (db.seededRatings30 || !me()?.id || !reg || !D.people.rankadmin) return false;
    const owner = D.people.rankadmin;
    const roster = people(0, owner).slice(0, 30);
    if (roster.length !== 30 || new Set(roster.map((p) => p.id)).size !== 30) return false;
    const dates = ['2026-09-30', '2026-10-31', '2026-11-30', '2026-12-23'];
    const label = 'Демонстрационные данные';
    const samples = [
      {
        id: 'demo30-orders',
        title: 'Исполнение поручений',
        metric: 'Доля поручений, исполненных в срок',
        unit: 'percent',
        max: 100,
        zones: [75, 90],
        values: [
          [
            90.91, 96.3, 82.61, 69.23, 100, 79.17, 93.1, 78.26, 85.71, 74.07, 89.29, 61.54, 95.83, 91.3, 80, 68,
            96.43, 82.14, 70.83, 86.96, 76, 84.62, 92.59, 77.78, 60.87, 87.5, 88.46, 75, 72.73, 83.33,
          ],
          [
            92.16, 96.23, 85.11, 72.55, 98.15, 80.85, 94.55, 76.6, 83.64, 77.36, 90.91, 65.38, 94.12, 89.36, 82,
            72, 96.49, 83.93, 73.47, 89.13, 74, 86.54, 92.73, 81.48, 63.04, 86, 90.38, 76.47, 70.45, 80.85,
          ],
          [
            90.79, 97.5, 83.1, 75.32, 98.77, 84.51, 95.18, 78.87, 85.37, 76.25, 92.68, 68.35, 96.1, 90.14, 80.26,
            74.67, 95.35, 86.9, 71.62, 91.43, 77.63, 84.81, 93.98, 82.72, 66.67, 87.34, 89.87, 79.22, 72.73, 83.1,
          ],
          [
            92.08, 97.14, 86.17, 74.51, 99.07, 83.16, 95.45, 81.91, 86.24, 78.3, 93.58, 70.48, 96.12, 89.36, 82.18,
            76.24, 96.49, 86.61, 72.45, 92.47, 79.21, 86.67, 94.55, 85.19, 65.59, 88.57, 91.43, 77.67, 74.16,
            84.04,
          ],
        ],
      },
      {
        id: 'demo30-attendance',
        title: 'Посещаемость занятий',
        metric: 'Посещаемость занятий',
        unit: 'percent',
        max: 100,
        zones: [88, 94],
        values: [
          [
            96.4, 97.7, 91.2, 88.9, 94.5, 93.3, 96.9, 89.4, 93.7, 95.4, 94.6, 86.2, 98.2, 94.1, 89.2, 88.4, 97.1,
            92.7, 87.6, 96.2, 91.5, 94.8, 95.9, 93.8, 84.7, 90.5, 95.3, 87.1, 87.9, 92.1,
          ],
          [
            95.3, 97.9, 92.6, 86.5, 93.1, 94.7, 96.2, 90.1, 92.8, 93.5, 95.6, 84.7, 98.5, 92.7, 90.4, 86.9, 96.4,
            93.2, 88.1, 96.5, 89.6, 93.7, 95.8, 92.4, 85.3, 91.2, 95.1, 88.5, 86.8, 90.7,
          ],
          [
            94.1, 96.2, 91.8, 85.3, 92.7, 93.1, 94.9, 88.9, 91.1, 92.8, 95.2, 83.6, 97.1, 91.5, 88.6, 87.3, 96.6,
            91.9, 86.7, 95.6, 90.3, 91.7, 96.1, 91.4, 83.4, 90.2, 94.6, 87.6, 85.4, 92.4,
          ],
          [
            95.2, 97.3, 91.5, 87.8, 94.2, 92.4, 96.3, 89.7, 93.8, 95.1, 94.6, 84.7, 98.1, 93.1, 89.4, 88.5, 96.8,
            94.4, 85.9, 96.1, 90.8, 92.5, 95.7, 93.4, 82.5, 91.7, 95.4, 89.2, 86.3, 91.2,
          ],
        ],
      },
      {
        id: 'demo30-marks',
        title: 'Количество оценок на занятие',
        metric: 'Оценок в среднем за занятие',
        unit: 'number',
        max: 10,
        zones: [45, 70],
        values: [
          [
            6.45, 7.72, 5.35, 4.12, 7.25, 4.86, 8.67, 5.74, 6.35, 4.58, 7.84, 3.17, 7.48, 6.71, 5.15, 4.27, 8.15,
            5.68, 3.86, 7.84, 4.87, 5.91, 7.27, 6.26, 3.65, 5.74, 6.84, 4.13, 5.24, 6.42,
          ],
          [
            6.82, 7.95, 5.46, 4.78, 7.02, 5.15, 8.41, 5.92, 6.11, 4.33, 7.65, 3.52, 7.61, 6.84, 5.34, 4.61, 8.29,
            6.06, 3.92, 7.67, 4.96, 6.22, 7.58, 6.73, 3.79, 5.47, 6.61, 4.52, 5.13, 6.23,
          ],
          [
            6.64, 8.16, 5.37, 5.02, 7.35, 5.57, 8.73, 5.88, 6.34, 4.16, 7.83, 3.89, 7.95, 6.68, 5.04, 4.86, 8.58,
            6.22, 4.23, 7.96, 5.14, 6.03, 7.66, 6.47, 3.48, 5.63, 6.97, 4.72, 5.53, 6.54,
          ],
          [
            7.03, 8.32, 5.86, 4.73, 7.64, 5.43, 8.91, 6.31, 6.72, 4.58, 7.95, 4.06, 8.14, 6.53, 5.29, 5.06, 8.48,
            6.76, 4.17, 7.72, 5.56, 6.27, 8.07, 6.35, 3.71, 5.48, 7.22, 4.37, 5.74, 6.18,
          ],
        ],
      },
    ];
    const writes = [],
      added = [];
    const known = new Set([...db.items, ...(db.retired || [])].map((x) => x.id));
    const titles = new Set(db.items.map((x) => norm(x.title)));
    for (const sample of samples) {
      if (known.has(sample.id)) continue;
      let title = sample.title;
      for (let k = 1; titles.has(norm(title)); k++) title = sample.title + (k === 1 ? ' · Демо' : ' · Демо ' + k);
      const m = {
        ...manualMetric(sample.metric),
        id: sample.id + '-value',
        unit: sample.unit,
        max: sample.max,
        fixed: true,
      };
      const x = {
        id: sample.id,
        demo30: true,
        includeOverall: true,
        owner: owner.id,
        org: owner.org,
        title,
        desc: '',
        type: 0,
        people: copy(roster),
        dynamic: false,
        start: '2026-09-01',
        end: '2027-05-31',
        period: 'Учебный год',
        publishFrom: '',
        publishTo: '',
        captureFrom: dates[0],
        schedule: exampleSchedule(sample.id.slice('demo30-'.length)),
        subject: '',
        status: 1,
        vis: 'Все участники',
        miss: 'Без места',
        tie: 'Одинаковое место',
        ms: [m],
        zones: sample.zones,
        source: label,
        history: [],
        epochs: [],
        frames: [],
        nextMethod: false,
      };
      alignZones(x);
      markData(x);
      dates.forEach((day, i) => {
        x.day = day;
        x.at = pretty(day) + ' 18:0' + (added.length + 1) + ':00';
        x.values = {};
        x.origins = {};
        const stamp = { day, at: x.at, by: owner.id, label };
        x.people.forEach((school, j) => {
          x.values[school.id] = { [m.id]: sample.values[i][j] };
          x.origins[school.id] = { [m.id]: stamp };
        });
        addEntry(x, x, day, writes, label);
        Object.assign(x.frames.at(-1), {
          by: owner.id,
          at: x.at,
          total: roster.length,
          complete: roster.length,
          reason: '',
          fileIds: [],
        });
      });
      x.published = { ...framePeriod(x), day: x.day, values: copy(x.values) };
      added.push(x);
    }
    for (const { key, buffer } of writes) store.add(buffer, key);
    // Preserve user-created ratings as separate sources until explicitly selected.
    for (const item of db.items) item.includeOverall ??= false;
    db.items.unshift(...added);
    db.seededRatings30 = true;
    db.rev = (db.rev || 0) + 1;
    return true;
  }

  async function boot() {
    if (booting || db || loadError) return;
    if (schoolLab && !window.AilamRatingExamples) {
      loadError = 'Не удалось загрузить учебные примеры. Обновите страницу.';
      return;
    }
    booting = true;
    if ((await window.RatingOrdersReady) === false)
      orderWarning = 'Не удалось открыть хранилище поручений. Изменения доступны только в текущем сеансе.';
    const fail = () => {
      booting = false;
      loadError = 'Нет доступа к локальному хранилищу. Разрешите хранение данных сайта и обновите страницу.';
      paint();
    };
    let r;
    try {
      r = indexedDB.open(K, 1);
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
          db = req.result || { items: [], fav: {}, rev: 0, ratingFiles: [] };
          const seed = schoolLab ? seedSchoolExamples : seedRatings30;
          if (seed(db, st) || !req.result) st.put(db, 'db');
          db.items = db.items.map((r) => fullCohort(currentScale(r)));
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
  const updates =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ailam-ratings-14-edition2' + (schoolLab ? '-region' : '')) : null;
  if (updates)
    updates.onmessage = ({ data }) => {
      if (
        data?.activation &&
        !edit &&
        !busy &&
        (id === data.activation || id === overallId) &&
        ['person', 'explain', 'rd-filters', 'rd-favorites', 'method', 'r2-history', 'history', 'weights'].includes(
          panel,
        )
      ) {
        panel = pid = null;
        dateView = null;
      }
      if (edit || panel || busy) {
        changed = true;
        if (edit) toast('Изменения в другой вкладке. Перед сохранением проверьте актуальность данных.');
        return;
      }
      db = null;
      if (document.querySelector('#rr')) paint();
    };
  // Keep the exact source keys and coefficients behind each aggregate edition.
  // Referencing immutable numerical records avoids duplicating every school on a weight edit.
  function freezeComposites(book) {
    const timeline = overallHistory({}, book);
    return timeline.frames.map((f) => {
      const ms = timeline.epochs[f.epoch].ms;
      const parts = f.parts.map(({source, frame}, i) => ({
        id: source.id, epoch: frame.epoch, key: frame.key, day: frame.day,
        dataDay: frame.dataDay, factor: ms[i].factor, share: ms[i].w,
      }));
      return { day: f.day, parts, ...(f.reserved?.length ? { reserved:f.reserved } : {}) };
    });
  }
  function recordChanges(next, writes, kind) {
    if (!kind) return;
    const day = date(), rev = db.rev + 1;
    const previous = new Map(db.items.map((r) => [r.id, r]));
    const changed = [];
    const before = db.composites || freezeComposites(db);
    next.items = next.items.map((item) => {
      const old = previous.get(item.id);
      if (!item.status || item.type !== 0) return item;
      const reweighted = old === item && kind === 'settings' && next.schoolWeights !== db.schoolWeights &&
        canJoinOverall(item) && lifecycle(item) === 1 && includedOn(item,day);
      if (kind === 'weights') {
        if (!common(item) || lifecycle(item) !== 1 || (!includedOn(item, day) && !includedOn(old, day))) return item;
      } else if (old === item && !reweighted) return item;
      const r = { ...item, epochs: [...(item.epochs || [])] };
      if (reweighted || kind === 'weights' || kind === 'undo') inheritDates(kind === 'undo' ? old : item, r, writes);
      if (kind === 'undo') r.frames = item.frames;
      if (kind === 'data') {
        const f = r.frames.find((f) => f.key === r.lastUpdateKey);
        if (f) { f.rev = rev; changed.push([r, f]); }
      } else if (kind !== 'scheduled' && kind !== 'removed') {
        const effective = liveResults(r);
        const pending = r.nextMethod ? r.ms.map(({name,w}) => ({name,w})) : null;
        const f = addState(r, effective, day, writes, reweighted ? 'weights' : kind, pending);
        if (!r.published && localFields(r).length) f.noData = true;
        f.rev = rev;
        changed.push([r, f]);
      }
      return r;
    });
    const dates = freezeComposites(next);
    for (const [r,f] of changed) {
      const edition = dates.findLast((d) => d.day <= f.day);
      f.share = edition?.parts.find((m) => m.id === r.id)?.share || 0;
      const heldShare = edition?.reserved?.find((m) => m.id === r.id);
      if (heldShare) f.heldShare = heldShare;
    }
    const latest = new Map(before.map((edition) => [edition.day, edition]));
    const appended = dates.filter((edition) =>
      JSON.stringify(edition.parts) !== JSON.stringify(latest.get(edition.day)?.parts) ||
      JSON.stringify(edition.reserved) !== JSON.stringify(latest.get(edition.day)?.reserved)
    ).map((edition) => ({ ...edition, rev, kind, at: now() }));
    next.composites = [...before, ...appended];
  }
  function store(next, writes = [], remove = '', activation = null, kind = '') {
    recordChanges(next, writes, kind);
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
        try {
          for (const { key, buffer } of writes) st.add(buffer, key);
          for (const deleted of [remove].flat().filter(Boolean)) {
            const prefix = framePrefix(deleted);
            st.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'));
          }
          st.put(next, 'db');
        } catch {
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        db = next;
        updates?.postMessage(activation ? { rev: next.rev, activation } : next.rev);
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
    if (!can('view') || x.type !== 0) return false;
    if (isAuthor(x)) return true;
    if (!x._overall && x.frames && !x.latestDay && localFields(x).length && !x.retiredOn) return false;
    if ([0, 2, 4].includes(lifecycle(x)) || x.type === 5) return false;
    // Published school ratings marked for all participants are readable across the
    // entire ranked cohort. Organisation scope is for management, not for viewing.
    if (x.vis === 'Только свой результат') return x.people.some(current);
    return true;
  }
  function shown(x) {
    if (!visible(x)) return [];
    const rows = calc(x);
    if (x._overall) return rows.filter((p) => x._allowed.has(p.id));
    if (isAuthor(x)) return rows;
    if (x.vis === 'Только свой результат') return rows.filter(current);
    // A public school rating shows every participant to every authorised viewer.
    return rows;
  }
  const get = () => (id === overallId ? overallLive() : db.items.find((x) => x.id === id && visible(x))),
    fav = () => db.fav[me().id] || [],
    star = (x) => btn('fav', fav().includes(x.id) ? '★' : '☆', 'bare star', x.id),
    status = (x) => tag(states[lifecycle(x)], lifecycle(x) === 1 ? 'good' : ''),
    pretty = (d) => d?.split('-').reverse().join('.') || '—',
    period = (x) =>
      x._overall
        ? 'Сумма с учётом весов · ' +
          num(x.ms.length) +
          ' ' +
          plural(x.ms.length, ['рейтинг', 'рейтинга', 'рейтингов'])
        : x.period + ' · ' + pretty(x.start) + (x.end ? ' – ' + pretty(x.end) : '');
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
  const origin = (x) => [...new Set(dataFields(x).map((m) => sourceSummary(x, m)))].join(', ');
  function fill(x, day = date(), facts) {
    const stop = x.end && x.end < day ? x.end : day;
    if (usesOrders(x)) {
      const totals = orderTotals(x, stop, facts || buildOrderFacts()),
        inputs = dataFields(x);
      for (const p of x.people) {
        const row = totals.get(String(x.type === 0 ? p.org : p.person || p.id));
        const values = (x.values[p.id] ??= {});
        for (const m of inputs) if (m.key === 'orders') values[m.id] = row?.[m.kind] ?? null;
      }
    }
    fitScales(x);
    x.source = origin(x);
    x.day = day;
  }
  function refresh(x) {
    delete x.reviewRoster;
    x.directoryRev = directoryStamp();
    fill(x);
    if (usesOrders(x)) x.revOrders = orderRevision();
    else delete x.revOrders;
  }
  // An observer sees up-to-date totals without writing to the author's record.
  function liveResults(x) {
    if (x && !x._frame) x = fullCohort(currentScale(x));
    if (x?.published && !x._frame && !x._rows) {
      const current = { ...x, ...x.published, ...liveZoneSettings(x, x.published), title: x.title, day: x.latestDay };
      const compatible = sameMeasures(x, x.published);
      if (compatible) current.ms = x.ms;
      current.standard = compatible ? x.standard : x.published.standard;
      current.includeOverall = x.includeOverall;
      current.validDays = x.validDays ?? null;
      if (current.validDays != null && lifecycle(x) === 1) current._asOf = lastDay(x);
      current.placeMode = true;
      current.miss = 'Без места';
      if (x.includeOverall || compatible && !x.nextMethod) current.people = x.people;
      if (current.zoneBasis === 'place') alignZones(current);
      return current;
    }
    if (x && localFields(x).length) return x;
    if (!x || !usesOrders(x) || lifecycle(x) !== 1 || x.reviewRoster || x._frame) return x;
    if (x.day === date() && x.revOrders === orderRevision()) return x;
    const updated = { ...x, values: copy(x.values) };
    fill(updated);
    updated.at = now();
    return updated;
  }
  function staleManual(x) {
    return (
      x.dataPeriod &&
      periodKey(x) !== x.dataPeriod &&
      dataFields(x).some((m) => m.key === 'manual' && x.people.some((p) => x.values[p.id]?.[m.id] != null))
    );
  }
  function validDay(d) {
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d
    );
  }
  function checkDates(x) {
    if (x.period === 'Свой период' && (!x.start || !x.end)) throw Error('Укажите начало и конец периода.');
    if (!validDay(x.start) || (x.end && (!validDay(x.end) || x.end < x.start)))
      throw Error('Проверьте даты начала и конца периода.');
  }
  function checkPublication(x) {
    if ((x.publishFrom && !validDay(x.publishFrom)) || (x.publishTo && !validDay(x.publishTo)))
      throw Error('Проверьте даты публикации.');
    if (x.publishTo && x.publishTo < date())
      throw Error('Срок публикации уже истёк. Выберите сегодняшнюю или более позднюю дату завершения.');
  }
  function uniqueTitle(x) {
    if (
      norm(x.title) === norm(overallTitle) ||
      db.items.some((y) => y.id !== x.id && norm(y.title) === norm(x.title) && (y.owner === x.owner || visible(y)))
    )
      throw Error('Такой рейтинг уже существует. Уточните название, например добавьте период.');
  }
  function validate(x, full = true) {
    validateCalculation(x);
    if (dataFields(x).some((m) => m.pendingImport))
      throw Error('Загрузите таблицу и сопоставьте все выбранные для импорта показатели.');
    if (usesOrders(x) && !supportedOrders(x.type))
      throw Error('Поручения доступны для школ, учителей и директоров.');
    if (
      !x.ms.length ||
      x.ms.some(
        (m) =>
          !m.name.trim() ||
          !Number.isFinite(m.w) ||
          m.w <= 0 ||
          (!unitRule(m) && (!Number.isFinite(m.min) || !Number.isFinite(m.max) || m.min >= m.max)),
      ) ||
      new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length
    )
      throw Error(
        'Проверьте названия и веса. Показатели должны быть уникальными, вес положительным.',
      );
    if (!full) return;
    checkDates(x);
    checkPublication(x);
    if (!x.title.trim() || !x.people.length || !x.start || (x.end && x.end < x.start))
      throw Error('Укажите название, участников и корректные даты.');
    if (x.publishTo && x.publishTo < (x.publishFrom || x.start))
      throw Error('Дата снятия с публикации раньше начала показа.');
    if (round(x.ms.reduce((s, m) => s + m.w, 0)) !== 100) throw Error('Сумма весов должна быть равна 100%.');
    const inputs = dataFields(x);
    for (let p of x.people)
      for (let m of inputs) {
        let v = x.values[p.id]?.[m.id];
        if (m.key === 'orders' ? v != null && !Number.isFinite(v) : dataError(m, v))
          throw Error(p.name + ' · ' + m.name + ' · ' + inputError(m));
      }
    if (inputs.every((m) => m.key === 'orders')) {
      if (x.start <= date() && !calc(x).some((p) => p.place && p.vals.some(Number.isFinite)))
        throw Error(
          'Нет результатов по поручениям. Проверьте период, состав и показатели или сохраните черновик.',
        );
      return;
    }
    if (x.start > date() && usesOrders(x)) return;
    if (!calc(x).some((p) => p.place && p.vals.some(Number.isFinite)))
      throw Error(
        'Для публикации нужен хотя бы один рассчитанный результат. Проверьте данные и состав участников.',
      );
    if (x.ms.some(calculated) && !calc(x).some((p) => p.vals.some((v) => v != null)))
      throw Error('Нет результатов. Проверьте исходные данные, делители и формулу.');
    if (!x.people.some((p) => inputs.some((m) => x.values[p.id]?.[m.id] != null)) || !calc(x).some((p) => p.place))
      throw Error(
        usesOrders(x)
          ? 'Для расчёта не хватает данных. Проверьте период, исполнителей и правило пропусков. Время определяется только по принятым результатам.'
          : 'Нет результатов. Заполните данные участников или измените правило пропусков.',
      );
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
    const old = db.items.find((t) => t.id === x.id);
    if (x.includeOverall && (!canJoinOverall(x) || !old?.includeOverall && !canSetWeights()))
      throw Error('Включать рейтинги в общий расчёт может администратор министерства.');
    x = fullCohort(x);
    singleWeight(x);
    if (!own(x) || (old && !own(old))) throw Error('Недостаточно прав');
    if (!x.title.trim()) throw Error('Введите название рейтинга.');
    uniqueTitle(x);
    if (old?.status && s === 0) throw Error('Нельзя заменить опубликованный рейтинг черновиком.');
    const local = localFields(x).length > 0;
    if (s !== 0) {
      checkAgeLimit(x);
      checkScope(x);
      checkDates(x);
      validateSchedule(x, old);
      validate(x, false);
      if (normProblem(x)) throw Error(normProblem(x));
      if (!x.people.length || zoneError(x) || round(x.ms.reduce((sum, m) => sum + m.w, 0)) !== 100)
        throw Error(zoneError(x) || 'Проверьте участников и веса.');
      if (old?.entryDraft && !sameInputs(x, old))
        throw Error('Сначала опубликуйте или удалите черновик данных.');
    }
    if (old?.status === 2 && !!x.includeOverall !== !!old.includeOverall)
      throw Error('Сначала возобновите рейтинг.');
    const plan = s === 1 || s === 2 ? allocation(x) : null;
    if (plan?.message) throw Error(plan.message);
    if (s !== 0) delete x.shareDraft;
    if (plan && x.includeOverall && !x.latestDay && local) {
      x.allocatedFrom = date();
      if (!old?.status) x.membership = [{day:'',on:false},{day:date(),on:true}];
    }
    const writes = [];
    inheritDates(old, x, writes);
    delete x.epoch;
    x.status = s;
    x.status = lifecycle(x);
    x.at = now();
    if (local) {
      if (old?.status && !localFields(old).length && !old.published && !old.latestDay) {
        const previous = liveResults(old);
        const day = previous.day || lastDay(old);
        addEntry(x, previous, day, writes, 'Последний автоматический расчёт');
        x.published = { ...framePeriod(previous), day, values: copy(previous.values) };
        x.values = copy(previous.values);
        x.day = day;
        x.nextMethod = true;
      } else {
        x.published = old?.published;
        x.latestDay = old?.latestDay;
        x.values = copy(old?.values || {});
        x.origins = copy(old?.origins || {});
        x.day = x.latestDay || '';
        x.entryDraft = old?.entryDraft;
        const rosterUnchanged = old?.includeOverall && !old.nextMethod &&
          old.people.length === x.people.length && x.people.every((p,i) => p.id === old.people[i].id);
        if (old?.published && (x.includeOverall || rosterUnchanged) && sameMeasures(x, old.published))
          x.published = { ...old.published, people: copy(x.people) };
        x.nextMethod = !!x.published && !sameInputs(x, x.published);
      }
    } else if (s !== 0) {
      x.values = {};
      refresh(x);
    }
    delete x.entryDay;
    trackMembership(x, old);
    const next = { ...db, items: old ? db.items.map((r) => (r.id === x.id ? x : r)) : [x, ...db.items] };
    if (plan) {
      next.schoolWeights = [
        ...(db.schoolWeights || []).filter((r) => r.day < date()),
        { day: date(), values: plan.weights },
      ];
    }
    if (s !== 0 && record &&
      !await approveImpact(overallImpact(x, next.schoolWeights?.findLast((r) => r.day <= date())?.values), 'Сохранить настройки?'))
      return;
    busy = true;
    try {
      await store(next, writes, '', null, s ? 'settings' : '');
    } finally {
      busy = false;
    }
    const backToAgenda = listEditing === 'agenda' && agenda;
    const backToList = listEditing || x.status === 2;
    const previous = rdReturn;
    reset();
    if (!old?.status && canUpdate(x)) {
      id = x.id;
      return selectUpdate(x.id);
    }
    if (backToAgenda) {
      restoreAgenda(backToAgenda);
      toast('Настройки сохранены');
      return;
    }
    if (backToList) {
      id = previous && previous !== x.id ? previous : overallId;
      panel = 'rd-list';
    } else id = x.id;
    paint();
    toast(s === 0 ? 'Черновик сохранён' : old?.status ? 'Настройки сохранены' : 'Рейтинг создан');
  }
  let orderWarning = '';
  window.addEventListener('ailam:orders-updated', ({ detail }) => {
    if (detail.failed) orderWarning = 'Не удалось сохранить поручения в браузере.';
    else if (detail.conflict)
      orderWarning = 'Поручение уже изменено в другой вкладке. Используется первая сохранённая версия.';
    dateView = null;
    scheduleRefresh();
    if (detail.remote && db && !busy && !edit && !panel && document.querySelector('#rr')) paint();
  });
  let lastViewDay = date();
  let refreshTimer;
  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(autoUpdate, 100);
  }
  async function autoUpdate() {
    if (panel === 'agenda' && agenda && agenda.day !== date() && $('#rd-agenda-list')) {
      agenda.day = date();
      $('#rd-agenda-list').innerHTML = agendaList();
    }
    if (!db || busy || edit || panel || !document.querySelector('#rr') || changed) return;
    let today = date();
    if (lastViewDay !== today) {
      lastViewDay = today;
      paint();
    }
    const revision = orderRevision();
    let pending = db.items.filter(
      (x) =>
        x.type === 0 &&
        own(x) &&
        (lifecycle(x) !== x.status ||
          dueDates(x, today).length > 0 ||
          (x.status === 1 &&
            !localFields(x).length &&
            !x.reviewRoster &&
            ((x.day !== today && usesOrders(x) && (!x.end || x.day < x.end)) ||
              (usesOrders(x) && x.revOrders !== revision) ||
              (x.dynamic && x.directoryRev !== directoryStamp())))),
    );
    if (!pending.length) return;
    busy = true;
    try {
      const writes = [];
      let next = { ...db, items: [...db.items] },
        dirty = false;
      for (let old of pending) {
        let x = { ...old, values: copy(old.values) };
        inheritDates(old, x, writes, today);
        x.status = lifecycle(x);
        next.items[next.items.indexOf(old)] = x;
        dirty = true;
        if (x.status === 3 && x.publishTo && [1, 4].includes(old.status)) {
          // A missed closing date must not leave the live final result on an earlier day.
          if (usesOrders(x)) fill(x, x.publishTo);
          x.day = x.publishTo;
          x.at = 'На конец дня ' + pretty(x.publishTo);
          track(x, old);
        } else if (x.status === 1 && !x.reviewRoster) {
          if (!isAuthor(x)) continue;
          if (x.dynamic) {
            let roster = resolveRoster(x);
            if (roster.map((p) => p.id).join('|') !== x.people.map((p) => p.id).join('|')) {
              x.reviewRoster = true;
              continue;
            }
            x.people = roster;
          }
          if (usesOrders(x) || x.dynamic) {
            refresh(x);
            track(x, old);
            x.at = now();
            delete x.epoch;
          }
        }
      }
      if (dirty) {
        await store(next, writes, '', null, 'scheduled');
        paint();
      }
    } catch (err) {
      error(err);
    } finally {
      busy = false;
    }
  }
  // A browser may suspend timers overnight. Also check on focus, re-entry and before edits are saved.
  function watchMidnight() {
    const remaining = Date.parse(dayAfter(date()) + 'T00:00:00+03:00') - Date.now();
    setTimeout(
      () => {
        scheduleRefresh();
        watchMidnight();
      },
      Math.max(1000, Math.min(86400000, remaining + 150)),
    );
  }
  watchMidnight();
  setInterval(autoUpdate, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleRefresh();
  });

  // Old snapshots keep their original scores. Current school ratings use ordered places.
  const byPlace = (x) => !!x && x.type === 0 && (x.placeMode ?? !x._frame);
  const singleMeasure = (x) => byPlace(x) && !x._overall && x.ms.length === 1;
  const resultTitle = (x) => !byPlace(x) ? 'Балл' : singleMeasure(x) ? 'Значение' : 'Средневзвешенное место';
  const unitOf = (m) => m?.unit === 'percent' ? ' %' : m?.unit === 'count' ? ' шт.' : '';
  const metricValue = (m, n) => !Number.isFinite(n) ? '—' : zoneNumber(n) + unitOf(m);
  const resultValue = (x, p) => singleMeasure(x) ? metricValue(x.ms[0], p?.score) :
    byPlace(x) && Number.isFinite(p?.score) ? p.score.toLocaleString('ru-RU',{maximumFractionDigits:4}) : num(p?.score);
  const allSchools = () => reg.list(0);
  const canJoinOverall = (x) => x.type === 0 && x.org === 'ministry' && x.vis === 'Все участники';
  function fullCohort(x) {
    if (!canJoinOverall(x) || !x.includeOverall || x._frame) return x;
    const schools = allSchools();
    if (x.people.length === schools.length && x.people.every((p,i) => p.id === schools[i].id)) return x;
    const next = { ...x, people: copy(schools), dynamic: false, selection: null };
    if (next.zoneBasis === 'place') alignZones(next);
    return next;
  }
  const normMetric = (x) => x.ms.find((m) => m.id === x.standard?.id);
  const thresholdLabel = (m) => m.dir === -1 ? 'Не более' : 'Не менее';
  function normProblem(x) {
    const rule = x.standard;
    if (!rule || rule.value == null) return '';
    const m = normMetric(x);
    if (!m) return 'Выберите показатель для норматива заново.';
    if (dataError(m, rule.value)) return inputError(m);
    return '';
  }
  function normText(x) {
    const m = normMetric(x);
    return m && x.standard.value != null
      ? m.name + ' · ' + thresholdLabel(m).toLowerCase() + ' ' + metricValue(m, x.standard.value)
      : 'Без норматива';
  }
  function countedPlace(x, p, n = x.people.length) {
    const rule = x.standard;
    if (!p?.place) return { value: n + 1, passed: false, missing: true,
      reason: p && x.ms.some((m,j) => expiryHint(x,p,j)) ? 'Истёк срок данных' : 'Нет данных' };
    if (rule?.value != null) {
      const j = x.ms.findIndex((m) => m.id === rule.id);
      const actual = p.vals[j];
      if (!Number.isFinite(actual)) return { value: n + 1, passed: false, missing: true, reason: 'Нет данных' };
      if ((actual - rule.value) * x.ms[j].dir < 0)
        return { value: n + 1, passed: false, reason: 'Норматив не выполнен' };
    }
    return { value: p.place, passed: true, reason: rule?.value != null ? 'Норматив выполнен' : 'Фактическое место' };
  }
  // Competition ranking. Equal results share their place, e.g. 1, 1, 3.
  function metricPlaces(rows, ms, completeRowsOnly = true) {
    for (const p of rows) p.metricPlaces = ms.map(() => null);
    // Keep missing rows visible, but use the same participants in each subranking.
    const eligible = completeRowsOnly ? rows.filter((p) => p.vals.every(Number.isFinite)) : rows;
    ms.forEach((m, j) => {
      const sorted = eligible.filter((p) => Number.isFinite(p.vals[j]))
        .sort((a,b) => m.dir * (b.vals[j] - a.vals[j]));
      let place = 0;
      sorted.forEach((p, i) => {
        if (!i || p.vals[j] !== sorted[i-1].vals[j]) place = i + 1;
        p.metricPlaces[j] = place;
      });
    });
  }
  function sourcePlaces(x) {
    const plans = x.ms.map((m) => metricPlan(m)), inputs = derivedInputs(x);
    const rows = x.people.map((school) => {
      const row = x.values?.[school.id];
      const raw = inputs.length ? Object.fromEntries(inputs.map((a) => [a.id, row?.[a.id] ?? null])) : undefined;
      const vals = plans.map((fn,j) => {
        if (x.validDays != null && expiredOn(x, x.origins?.[school.id]?.[x.ms[j].id]?.day,
          x._asOf || x.day || x.latestDay || date())) return null;
        return fn(row);
      });
      return { ...school, vals, raw };
    });
    metricPlaces(rows, x.ms);
    const weights = x.ms.map((m) => Math.round(m.w * 100));
    const total = weights.reduce((s,w) => s+w, 0);
    for (const p of rows) {
      const complete = p.metricPlaces.every(Number.isFinite) && total > 0;
      p.part = p.metricPlaces.map((r,j) => r == null || !total ? null : r * weights[j] / total);
      p.score = !complete ? null : x.ms.length === 1 ? p.vals[0] :
        p.metricPlaces.reduce((s,r,j) => s + r * weights[j], 0) / total;
    }
    return rankRows(x, rows);
  }
  function orderByResult(x, rows) {
    const dir = singleMeasure(x) ? x.ms[0].dir : -1;
    rows.sort((a,b) => Number(a.score == null) - Number(b.score == null) ||
      dir * (b.score - a.score) || nameOrder.compare(a.name, b.name));
    rows.forEach((p,i) => {
      p.place = p.score == null ? null : i && p.score === rows[i-1].score ? rows[i-1].place : i + 1;
    });
    return rows;
  }

  function calc(x) {
    if (x._rows) return x._rows;
    if (byPlace(x)) return sourcePlaces(x);
    const plans = x.ms.map((m) => metricPlan(m)),
      inputs = derivedInputs(x);
    let rows = x.people.map((p) => {
      const row = x.values[p.id],
        raw = inputs.length ? Object.fromEntries(inputs.map((a) => [a.id, row?.[a.id] ?? null])) : undefined;
      let total = 0;
      let vals = plans.map((fn) => fn(row)),
        part = vals.map((v, j) => {
          let m = x.ms[j];
          if (v == null) return null;
          const val = m.key === 'orders' || calculated(m) ? Math.max(m.min, Math.min(m.max, v)) : v;
          const before = round(total);
          total += (m.w * (m.dir == 1 ? val - m.min : m.max - val)) / (m.max - m.min);
          return round(round(total) - before);
        }),
        score = part.includes(null) && x.miss === 'Без места' ? null : round(total);
      return { ...p, vals, part, score, raw };
    });
    return rankRows(x, rows);
  }
  function rankRows(x, rows) {
    if (byPlace(x)) return orderByResult(x, rows);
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
    return x._base?.byId.get(p.id);
  }
  function delta(x, p) {
    let q = prev(x, p);
    if (!p.place || !x._base) return '—';
    if (!q?.place) return sm('Впервые');
    if (p.place === q.place) return '0';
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
  const customDates = new WeakMap();
  function updatePeriod(x) {
    if (x.period === 'Учебный год') {
      const y = A.yearNow();
      x.start = y + '-09-01';
      x.end = y + 1 + '-05-31';
    } else if (customDates.has(x)) {
      [x.start, x.end] = customDates.get(x);
    }
  }
  // Fixed membership stores the selected roster. Dynamic membership stores a scoped rule and exclusions.
  const pickerFields = [
    ['uoId', 'district', 'town'],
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
    const w = work, items = w.visible;
    const range = items.length ? 'Найдено · ' + num(items.length) : 'Не найдено';
    let empty = 'По этим условиям никого не найдено.';
    if (!w.all.length)
      empty =
        edit.type === 5
          ? 'Добавьте первого участника в свой список.'
          : 'Для вашего профиля нет доступных участников.';
    else if (w.selectedOnly && !w.ids.size)
      empty = 'Выбор пуст. Снимите отметку «Только выбранные», чтобы вернуться к списку.';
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
      sm(range) +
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
      : box('<div class="rr-picker-fields">' + pickerFields[edit.type].map(pickerOptions).join('') + '</div>');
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
  async function pickerAct(a, v) {
    if (a === 'people' && edit.includeOverall) return true;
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
      if (
        edit.people.some(
          (p) => !w.ids.has(p.id) && Object.values(edit.values[p.id] || {}).some((v) => v != null),
        ) &&
        !await confirmAction('Значения исключённых участников будут убраны из текущего расчёта. Продолжить?')
      )
        return;
      for (const p of edit.people)
        if (!w.ids.has(p.id)) {
          delete edit.values[p.id];
          if (edit.origins) delete edit.origins[p.id];
        }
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
    } else if (a === 'pick-reset') {
      w.search = '';
      w.filters = {};
      w.selectedOnly = false;
    } else if (a === 'pick-only' && !w.dynamic) {
      w.ids = new Set(w.visible.map((p) => p.id));
    } else if (a === 'pick-clear') {
      w.ids.clear();
      w.selectedOnly = false;
    } else if (a === 'pick-restore') {
      w.exclude.clear();
    } else if (a === 'all' || a === 'none') for (const p of w.visible) pickerChange(p, a === 'all');
    else if (a === 'pick-fixed' || a === 'pick-dynamic') {
      const on = a === 'pick-dynamic';
      if (on !== w.dynamic) {
        w.dynamic = on;
        w.exclude.clear();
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
    } else if (k === 'pick-selected') {
      w.selectedOnly = v;
    } else if (k.startsWith('pick-')) {
      const key = k.slice(5),
        keys = pickerFields[edit.type];
      if (!keys.includes(key)) return;
      for (const later of keys.slice(keys.indexOf(key) + 1)) delete w.filters[later];
      if (v) w.filters[key] = v;
      else delete w.filters[key];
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
    const inputs = template ? localFields(x) : derivedInputs(x);
    const headers = template
      ? ['ID школы', 'Школа', ...inputs.map(inputTitle)]
      : [
          'ID участника',
          'Участник',
          'Организация',
          'Класс',
          ...inputs.map(inputTitle),
          ...(template ? [] : x.ms.map(metricLabel)),
        ];
    if (!template) headers.push(resultTitle(x), 'Место');
    const rows = source.map((p) => [
      String(p.id),
      p.name,
      ...(template ? [] : [p.school || '', x.type === 1 ? p.name : p.className || '']),
      ...inputs.map((m) => (template ? null : (p.raw?.[m.id] ?? null))),
      ...(template ? [] : p.vals),
      ...(template ? [] : [p.score ?? null, p.place ?? null]),
    ]);
    fdWrite(
      [headers, ...rows],
      template
        ? 'Ailam-template.xlsx'
        : x._frame
          ? 'Ailam-results-' + x._frame.day + '.xlsx'
          : 'Ailam-results.xlsx',
    );
  }
  function inputMax(m) {
    return m.key === 'orders' && m.max === orderMeasures[m.kind]?.[3] && m.max < 100 && !m.customMax ? 100 : m.max;
  }
  function fdCheck(x) {
    x = { ms: dataFields(x) };
    if (
      !x.ms.length ||
      x.ms.some(
        (m) =>
          !String(m.name || '').trim() ||
          !m.id ||
          (!unitRule(m) && (!Number.isFinite(m.min) || !Number.isFinite(m.max) || m.min >= m.max)),
      ) ||
      new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length
    )
      throw Error(
        'Перед вводом данных проверьте показатели. Названия должны быть уникальными.',
      );
  }
  function startFile() {
    if (!updateSession || !edit || !localFields(edit).length) throw Error('Нет показателей для импорта.');
    fdCheck(edit);
    imp = { filename: '', book: null };
    panel = 'import';
  }
  function fdNumber(raw) {
    if (raw == null || String(raw).trim() === '') return null;
    if (typeof raw === 'number') return raw;
    const s = String(raw).trim().replace(/\s*%$/, '').replace(',', '.');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  function fdSheet() {
    imp.rows = null;
    const ws = imp.book.Sheets[imp.sheet];
    const range = XLSX.utils.decode_range(ws?.['!fullref'] || ws?.['!ref'] || 'A1');
    if (range.e.r > 10000 || range.e.c >= 100)
      throw Error('На одном листе допускается до 10 000 строк данных и до 100 столбцов.');
    const rows = [];
    for (let i = range.s.r; i <= range.e.r; i++) {
      const r = [],
        errors = {},
        percent = new Set(),
        formulas = new Set();
      for (let j = range.s.c; j <= range.e.c; j++) {
        const key = XLSX.utils.encode_cell({ r: i, c: j }),
          k = j - range.s.c,
          c = ws[key];
        let val = c?.t === 'z' ? null : (c?.v ?? null);
        if (
          c?.t === 'e' ||
          (c?.f && (val == null || val === '')) ||
          (typeof val === 'string' && val.trim().startsWith('='))
        ) {
          errors[k] = key + ' · Нет результата формулы. Сохраните файл с рассчитанными значениями.';
          val = 'Ошибка формулы';
        } else if (c?.t === 'n' && c.z && XLSX.SSF.is_date(c.z)) {
          errors[k] = key + ' · Вместо числа указана дата.';
          val = c.w || 'Дата';
        } else if (c?.t === 'n' && c.z?.includes('%')) {
          percent.add(k);
          val = Number((val * 100).toPrecision(15));
        } else if (typeof val === 'string' && val.trim().endsWith('%')) percent.add(k);
        if (c?.f) formulas.add(k);
        r.push(val);
      }
      if (r.some((v) => v != null && String(v).trim())) rows.push({ r, n: i + 1, errors, percent, formulas });
    }
    if (rows.length < 2 || range.e.c === range.s.c) throw Error('Нужны заголовки и хотя бы одна строка данных.');
    const header = rows.shift(),
      h = header.r.map((v, j) => String(v ?? '').trim() || 'Столбец ' + XLSX.utils.encode_col(j + range.s.c));
    const hs = h.map(norm),
      find = (re) => hs.findIndex((t) => re.test(t));
    const duplicate = hs.filter((t, j) => hs.indexOf(t) !== j);
    const idFound = find(/^(?:id|ид|код|идентификатор)(?:[ _-]+(?:участника|школы|оо|организации|учреждения))?$/);
    let nameFound = find(
      /^(?:школа|участник|название школы|наименование школы|название участника|наименование организации|название организации)$/,
    );
    if (nameFound < 0) nameFound = find(/^(организация|оо|учреждение|название|наименование)$/);
    const ms = localFields(edit),
      saved = edit.importScheme;
    const signature = JSON.stringify(hs.slice().sort());
    const reuse = saved?.signature === signature;
    let idcol = idFound,
      key = nameFound;
    if (reuse) {
      if (idcol < 0 && saved.idcol) idcol = hs.indexOf(saved.idcol);
      if (key < 0 && saved.key) key = hs.indexOf(saved.key);
    }
    const map = ms.map((m) => {
      const known = reuse && saved.columns?.find((a) => a.id === m.id);
      if (known) return known.header ? hs.indexOf(known.header) : -1;
      const label = norm(m.name);
      const idx = hs.findIndex((a, k) => k !== key && k !== idcol && a === label);
      if (idx >= 0 || m.unit !== 'percent') return idx;
      const plain = (t) => t.replace(/\s*(?:[,·]\s*)?\(?%\)?$/, '');
      const matches = hs
        .map((a, k) => (k !== key && k !== idcol && plain(a) === plain(label) ? k : -1))
        .filter((k) => k >= 0);
      return matches.length === 1 ? matches[0] : -1;
    });
    const fractions = new Set();
    if (ms.some((m) => m.unit === 'percent')) {
      for (let j = 0; j < h.length; j++) {
        let eligible = true,
          positive = false;
        for (const row of rows) {
          const n = fdNumber(row.r[j]);
          if (n == null) continue;
          if (row.percent.has(j) || !Number.isFinite(n) || n < 0 || n > 1) {
            eligible = false;
            break;
          }
          if (n > 0) positive = true;
        }
        if (eligible && positive) fractions.add(j);
      }
    }
    Object.assign(imp, {
      h,
      hs,
      rows,
      idcol,
      key,
      idFound,
      nameFound,
      ms,
      map,
      replacements: new Map(),
      clear: false,
      fractions,
      asFraction: new Set(),
      asNumber: new Set(),
      duplicate: [...new Set(duplicate)],
      header,
      signature,
      reuse,
      offset: range.s.c,
    });
  }
  function fdCheckValue(m, v, isPercent) {
    if (v == null) return '';
    if (!Number.isFinite(v)) return 'Введите число.';
    if (isPercent && m.unit && m.unit !== 'percent') return 'Для этого показателя проценты недопустимы.';
    return dataError(m,v) ? inputError(m) : '';
  }
  function fdMetrics() {
    return imp.ms.map((m, k) =>
      imp.asNumber.has(k) ? wzUnit({ ...m, explicitUnit: true }, 'number', false) : m,
    );
  }
  function fdInspect() {
    const { idcol, key, map, rows, offset } = imp;
    const ms = fdMetrics();
    const errors = [],
      updates = [],
      choices = [],
      mapped = map.filter((j) => j >= 0),
      columns = [idcol, key, ...mapped].filter((j) => j >= 0);
    const details = [], decimals = new Map();
    const fail = (n, t, decimalField) => {
      const error = [n, t];
      errors.push(error);
      if (decimalField != null) decimals.set(decimalField, (decimals.get(decimalField) || 0) + 1);
      else if (details.length < 5) details.push(error);
    };
    const result = { errors, details, updates, choices, ms, decimals, empty: 0, changed: 0, cols: new Set(), filled: 0, formulas: 0 };
    for (const err of Object.values(imp.header.errors)) fail(imp.header.n, err);
    for (const t of imp.duplicate)
      fail(imp.header.n, 'Заголовок «' + t + '» повторяется. Укажите разные названия столбцов.');
    if (key < 0 && idcol < 0) fail(0, 'Выберите столбец с ID или названием школы.');
    if ((imp.idFound >= 0 && idcol !== imp.idFound) || (imp.nameFound >= 0 && key !== imp.nameFound))
      fail(0, 'Сопоставьте ID и название школы с одноимёнными столбцами.');
    if (!mapped.length) fail(0, 'Выберите хотя бы один столбец с показателем.');
    if (new Set(columns).size !== columns.length) fail(0, 'Выберите разные столбцы для каждого поля.');
    if (errors.length) return result;
    const ids = new Map(),
      names = new Map(),
      seen = new Map(),
      sourceIds = new Map();
    for (const p of edit.people) {
      ids.set(norm(p.id), p);
      const name = norm(p.name);
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(p);
    }
    for (const { n, r, errors: cellError, percent, formulas } of rows) {
      if (!columns.some((k) => norm(r[k]))) continue;
      let bad = false;
      for (const k of columns) {
        if (cellError[k]) {
          fail(n, cellError[k]);
          bad = true;
        }
        if (formulas.has(k)) result.formulas++;
      }
      if (bad) continue;
      const id = norm(r[idcol]),
        name = String(r[key] ?? '').trim(),
        known = id ? ids.get(id) : null;
      const candidates = name ? names.get(norm(name)) || [] : [];
      let p = known,
        why = '';
      if (!id && !name) {
        fail(n, 'Не указаны ID и название школы.');
        continue;
      }
      if (id && sourceIds.has(id)) {
        fail(n, 'ID «' + id + '» повторяется в строках ' + sourceIds.get(id) + ' и ' + n + '.');
        continue;
      }
      if (id) sourceIds.set(id, n);
      if (id && !known) why = 'ID «' + id + '» не найден среди участников.';
      else if (known && name && norm(known.name) !== norm(name))
        why = 'ID ' + id + ' — «' + known.name + '», в файле — «' + name + '».';
      else if (!id) {
        if (candidates.length === 1) p = candidates[0];
        else
          why = candidates.length
            ? 'Несколько школ с названием «' + name + '».'
            : '«' + name + '» нет в списке участников.';
      }
      if (why) {
        const selected = ids.get(norm(imp.replacements.get(n)));
        if (!selected) {
          if (choices.length < 5) choices.push({ n, why, name, id, known, candidates });
          fail(n, why + ' Выберите школу или исправьте файл.');
          continue;
        }
        p = selected;
      }
      if (seen.has(p.id)) {
        fail(n, '«' + p.name + '» уже указана в строке ' + seen.get(p.id) + '.');
        continue;
      }
      seen.set(p.id, n);
      const cells = [];
      for (let k = 0; k < ms.length; k++) {
        const j = map[k];
        if (j < 0) continue;
        const m = ms[k];
        let v = fdNumber(r[j]);
        if (v != null && m.unit === 'percent' && imp.fractions.has(j) && imp.asFraction.has(k))
          v = Number((v * 100).toPrecision(15));
        if (v == null) {
          result.empty++;
          if (!imp.clear) continue;
        }
        const problem = fdCheckValue(m, v, percent.has(j));
        if (problem) {
          const decimal = m.unit === 'count' && !percent.has(j) && Number.isFinite(v) && v >= 0 && !Number.isInteger(v);
          fail(n, XLSX.utils.encode_col(offset + j) + n + ' · ' + p.name + ' · ' + m.name + ' · ' + problem, decimal ? k : null);
          continue;
        }
        cells.push([m.id, v, j]);
        result.cols.add(m.id);
        if (v != null) result.filled++;
        if (v !== (edit.values[p.id]?.[m.id] ?? null)) result.changed++;
      }
      updates.push({ id: p.id, cells, n });
    }
    if (!errors.length && !result.filled && !result.changed) fail(0, 'Нет значений для импорта.');
    return result;
  }
  function fdUnitChoice(result, k) {
    if (imp.asNumber.has(k)) return row(btn('file-count', 'Вернуть «Количество, шт.»', 'bare', k));
    if (!result.decimals.has(k)) return '';
    const column = XLSX.utils.encode_col(imp.offset + imp.map[k]);
    const message = 'В столбце ' + column + ' есть дробные значения (' + result.decimals.get(k) +
      '). «Количество, шт.» принимает только целые числа.';
    if (firstEntry(updateSession.base) && !updateSession.base.entryDraft)
      return info(pair(message, btn('file-number', 'Использовать «Число»', '', k)));
    return info(message + (updateSession.exact || updateSession.day < updateSession.base.latestDay
      ? ' Для этой версии выберите столбец с целыми значениями.'
      : ' Для дробных значений выберите «Число» в настройках показателя.'));
  }
  function fdPreview(value, n, j) {
    if (!Number.isFinite(value) || Number.isInteger(value)) return e(value);
    const cell = imp.book.Sheets[imp.sheet][XLSX.utils.encode_cell({ r: n - 1, c: imp.offset + j })];
    if (!/^0\.0+$/.test(cell?.z) || !cell.w || Number.isInteger(Number(cell.w))) return e(value);
    return '<span title="' + e(value) + '">' + e(cell.w.replace('.', ',')) + '</span>';
  }
  function importUI() {
    const head = [
      pair('<strong>' + e(edit.title) + '</strong>', tag(pretty(updateSession.day))),
      savedSelector(),
      row(
        can('export') && btn('template', '↓ Шаблон Excel'),
        '<input type="file" id="rfile" accept=".xlsx,.xls,.csv">',
      ),
      imp.book && grid(sm(imp.filename), field('Лист', sel('sheet', imp.book.SheetNames, imp.sheet))),
    ];
    if (!imp.rows) return box(...head);
    const result = fdInspect(),
      opts = [[-1, 'Пропустить'], ...imp.h.map((t, j) => [j, XLSX.utils.encode_col(imp.offset + j) + ' · ' + t])];
    const label = (m) => m.name + ' · ' + rangeLabel(m);
    const unmatched = edit.people.length - result.updates.length;
    return box(
      ...head,
      pair('<b>Столбцы файла</b>', imp.reuse && tag('Сохранённое сопоставление')),
      grid(field('ID школы', sel('idcol', opts, imp.idcol)), field('Название школы', sel('key', opts, imp.key))),
      grid(
        ...result.ms.map((m, k) =>
          box(
            field(label(m), sel('map' + k, opts, imp.map[k])),
            fdUnitChoice(result, k),
            m.unit === 'percent' &&
              imp.fractions.has(imp.map[k]) &&
              tick('fractions' + k, 'В столбце доли от 0 до 1 (0,94 = 94%)', imp.asFraction.has(k)),
          ),
        ),
      ),
      updateSession.mode !== 'full' && tick('fileclear', 'Очищать значения для пустых ячеек', imp.clear),
      imp.rows.length > 5 && sm('Первые 5 строк из ' + imp.rows.length),
      table(
        ['№', ...imp.h],
        imp.rows.slice(0, 5).map(({ r, n }) => tr([n, ...r.map((v, j) => fdPreview(v, n, j))])),
      ),
      ...result.choices.map(({ n, why, name, id, known, candidates }) => {
        const list = [...new Set([known, ...candidates, ...edit.people].filter(Boolean))];
        return field(
          'Строка ' + n + ' · ' + why + (!known && id && name ? ' ' + name : ''),
          sel(
            'resolve' + n,
            [
              ['', 'Выберите школу'],
              ...list.map((p) => [p.id, [p.name, p.sub, 'ID ' + p.id].filter(Boolean).join(' · ')]),
            ],
            '',
          ),
        );
      }),
      imp.replacements.size &&
        box(
          pair(sm('Сопоставлено вручную — ' + imp.replacements.size), btn('file-reset', 'Сбросить сопоставление')),
          ...[...imp.replacements]
            .slice(-5)
            .map(([n, id]) =>
              sm(
                'Строка ' + n + ' → ' + (edit.people.find((p) => String(p.id) === id)?.name || '') + ' · ID ' + id,
              ),
            ),
        ),
      result.errors.length
        ? box(
            result.details.length > 0 && '<div class="err"><b>Ошибок — ' +
              result.errors.length +
              '</b><br>' +
              result.details
                .map(([n, t]) => e((n ? 'Строка ' + n + ' · ' : '') + t))
                .join('<br>') +
              '</div>',
            btn('file-errors', '↓ Отчёт об ошибках'),
          )
        : box(
            info(
              'Сопоставлено школ — ' +
                result.updates.length +
                ' из ' +
                edit.people.length +
                '. Значений — ' +
                result.filled +
                '. Изменится — ' +
                result.changed +
                '. Пустых ячеек — ' +
                result.empty +
                '.',
            ),
            unmatched > 0 &&
              sm(
                'Вне файла — ' +
                  unmatched +
                  ' ' +
                  (updateSession.mode === 'partial' ? '· прежние данные сохранены' : '· без новых значений'),
              ),
            result.formulas > 0 && sm('Использованы сохранённые результаты формул — ' + result.formulas),
          ),
      pair(btn('close', 'Отмена'), !result.errors.length && btn('applyfile', 'Применить', 'primary')),
    );
  }
  function dataAct(a, v) {
    switch (a) {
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
      case 'file-number':
      case 'file-count': {
        const x = updateSession?.base;
        if (panel !== 'import' || !imp?.rows || !canUpdate(x) || !firstEntry(x) || x.entryDraft) return false;
        if (a === 'file-count') imp.asNumber.delete(+v);
        else if (fdInspect().decimals.has(+v)) imp.asNumber.add(+v);
        break;
      }
      case 'applyfile': {
        if (!updateSession || !imp?.rows || panel !== 'import' || !edit) throw Error('Выберите файл.');
        const res = fdInspect();
        if (res.errors.length) throw Error(res.errors[0][1]);
        if (!res.cols.size) throw Error('Нет значений для импорта.');
        const stamp = addOriginal(edit, imp, res);
        for (const k of imp.asNumber) Object.assign(imp.ms[k], res.ms[k]);
        updateSession.fileRef = stamp.file;
        edit.importScheme = {
          signature: imp.signature,
          idcol: imp.hs[imp.idcol],
          key: imp.hs[imp.key],
          columns: imp.ms.map((m, k) => ({ id: m.id, name: norm(m.name), header: imp.hs[imp.map[k]] })),
        };
        for (const { id, cells, n } of res.updates) {
          for (const [mid, v, j] of cells) {
            (edit.values[id] ??= {})[mid] = v;
            if (v == null) {
              if (edit.origins?.[id]) delete edit.origins[id][mid];
            } else {
              ((edit.origins ??= {})[id] ??= {})[mid] = {
                ...stamp,
                cell: XLSX.utils.encode_col(imp.offset + j) + n,
              };
            }
          }
        }
        updateSession.method = 'excel';
        updateSession.dirty = true;
        panel = null;
        imp = null;
        break;
      }
      case 'template':
        excel(edit, true);
        return false;
      case 'export':
        {
          const chosen = viewAt(get());
          if (chosen?.type === 0 && !student()) rdExport(chosen);
          else excel(chosen, false);
        }
        return false;
    }
  }
  function dataInput(k, v, el) {
    if (panel !== 'import') return;
    if (el.closest('.simple-options')) imp.columnsOpen = true;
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
    } else if (k.startsWith('map')) {
      const column = +k.slice(3);
      imp.map[column] = +v;
      imp.asFraction.delete(column);
      imp.asNumber.delete(column);
    } else if (k.startsWith('fractions')) {
      const column = +k.slice(9);
      if (el.checked) imp.asFraction.add(column);
      else imp.asFraction.delete(column);
    } else if (k === 'fileclear') imp.clear = el.checked;
    else if (k.startsWith('resolve')) {
      const n = +k.slice(7);
      if (v) imp.replacements.set(n, v);
      else imp.replacements.delete(n);
    } else return;
    paint();
  }
  document.addEventListener('change', async (ev) => {
    if (ev.target.id === 'rf-upload' && ev.target.closest('#rr')) {
      try {
        await uploadSource(ev.target.files[0]);
      } catch (err) {
        error(err);
      }
      return;
    }
    if (ev.target.id !== 'rfile' || panel !== 'import' || !ev.target.closest('#rr')) return;
    const f = ev.target.files[0],
      ref = imp;
    if (!f) return;
    const request = uid();
    try {
      ref.rows = ref.book = ref.savedId = null;
      ref.request = request;
      const book = await loadWorkbook(f, f.name);
      if (imp !== ref || panel !== 'import' || ref.request !== request) return;
      imp.blob = f;
      imp.filename = f.name;
      imp.book = book;
      imp.sheet = firstSource(book).sheet;
      fdSheet();
      paint();
    } catch (err) {
      if (imp === ref && panel === 'import' && ref.request === request) {
        imp.rows = null;
        paint();
        error(err);
      }
    }
  });

  const plural = (n, forms) =>
    forms[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2];
  function home() {
    return r2Home();
  }
  let dt = 0,
    dq = '',
    du = '',
    ds = '';
  function directory() {
    const scope = new Set(reg.scope(me()));
    const counts = types
      .slice(0, 5)
      .map((_, i) => reg.list(i).filter((p) => scope.has(p.org) && (!du || p.uoId === du)).length);
    let pool = people(dt),
      schools = people(0).filter((p) => !du || p.uoId === du),
      arr = dirRows();
    return box(
      '<div class="tabs">' +
        types
          .slice(0, 1)
          .map((s, j) => btn('directory', s + ' · ' + num(counts[j]), j === dt ? 'chosen' : '', j))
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
          .map((p) =>
            tr([
              e(p.name),
              e(dt === 0 ? p.uo : p.school),
              e(dt === 0 ? p.town : dt === 2 ? p.className : dt === 3 ? p.subject : p.uo),
              sm(p.id),
            ]),
          ),
      ),
      btn('fromdir', 'Создать рейтинг по выборке', 'primary'),
    );
  }
  function sourceFields(x, m, i) {
    return tag(sourceNames[sourceOf(m)]);
  }
  const wzUnits = [
    ['percent', 'Проценты, %'],
    ['grade', 'Средняя оценка, 1–5'],
    ['count', 'Количество, шт.'],
    ['number', 'Число'],
  ];
  const wzPatterns = [
    ['Посещаемость', 'percent', /посещ/],
    [
      'Средняя оценка',
      'grade',
      /средн[а-яё]*\s+(?:школьн[а-яё]*\s+)?(?:оцен|отмет|балл)|(?:оцен|отмет)[а-яё]*\s+в среднем/,
    ],
    ['Заполнение цифрового паспорта', 'percent', /паспорт/],
    ['Качество знаний', 'percent', /качеств[а-яё]*\s+знан/],
    ['Успеваемость', 'percent', /успева/],
    ['Оценок на ученика', 'number', /(?:оценок|отметок) на (?:одного |1 )?(?:учен|учащ)/],
    ['Количество оценок', 'count', /(?:число|количеств[а-яё]*) (?:выставленных )?(?:оцен|отмет)/],
    ['Выполнение заданий', 'percent', /задани/],
    ['Баллы комиссии', 'number', /комисси/],
  ];
  function wzUnit(m, u, reset = true) {
    m.unit = u;
    if (reset) {
      m.min = u === 'grade' ? 1 : 0;
      m.max = u === 'grade' ? 5 : 100;
    }
    m.fixed = true;
    delete m.pendingImport;
    return m;
  }
  function wzMetric(m) {
    if (m.key === 'orders') return wzUnit(m, ['share', 'ontime'].includes(m.kind) ? 'percent' : 'count', false);
    if (!wzUnits.some(([k]) => k === m.unit)) {
      return wzUnit(m, 'number', false);
    }
    return wzUnit(m, m.unit, false);
  }
  function singleWeight(x) {
    if (x.type === 0 && x.ms.length === 1) x.ms[0].w = 100;
  }
  function wzSwitch(x, wasLocal) {
    singleWeight(x);
    const local = !!localFields(x).length && !x.chooseSource;
    if (wasLocal !== local || !x.schedule || (!local && x.schedule.mode === 'off'))
      x.schedule = { mode: local ? 'off' : 'daily', dates: [] };
    x.ms.forEach(wzMetric);
    x.source = origin(x);
  }
  function proposedMetrics(q, t) {
    const excel = /excel|эксел|xlsx?|csv|таблиц|импорт/.test(q);
    const matches = [];
    for (const [name, u, re] of wzPatterns) {
      const offset = q.search(re);
      if (offset >= 0 && !(u === 'count' && /оценок на (?:одного |1 )?учен/.test(q)))
        matches.push([offset, wzUnit(manualMetric(name, 100, excel), u)]);
    }
    const rules = [
      ['share', /(?:дол[яюие]|процент) (?:выполн|исполн)/],
      ['ontime', /в срок|своеврем|соблюдени[а-яё]* срок/],
      ['late', /просроч|опоздан/],
      ['failed', /не исполнен|невыполн|не выполнен/],
      ['done', /(?:количеств[а-яё]*|число) (?:исполн|выполн)|(?:^|[^а-яё])(?:исполнено|выполнено) поручен/],
    ];
    const orderPicks = rules
      .map(([k, re]) => [k, q.search(re)])
      .filter(([k, i]) => i >= 0 && !(k === 'done' && /не (?:исполнено|выполнено) поручен/.test(q)));
    if (!orderPicks.length && q.includes('поручен')) orderPicks.push(['done', q.indexOf('поручен')]);
    for (const [k, i] of orderPicks) {
      const auto = wzMetric(orderMetric(k));
      const m = wzUnit(manualMetric(auto.name, 100, excel), auto.unit);
      m.dir = auto.dir;
      matches.push([i, m]);
    }
    if (!matches.length) aiNote = 'Уточните показатель, например «Посещаемость» или «Средняя оценка учеников».';
    return matches.sort((a, b) => a[0] - b[0]).map(([, m]) => m);
  }
  const periodOptions = ['Учебный год', 'Свой период'];
  function subjects(x) {
    let ids = teacher() ? new Set(reg.assignments(me()).map((a) => a.subjectId)) : null;
    return [
      ...(ids ? [] : [['', 'Все предметы']]),
      ...reg.subjects.filter((s) => !ids || ids.has(s.id)).map((s) => [s.id, s.name]),
    ];
  }
  const wizardSteps = [
    ['Основное', 'Основная информация'],
    ['Участники', 'Участники'],
    ['Источники', 'Источники данных'],
    ['Показатели', 'Показатели'],
    ['Оценивание', 'Система оценивания'],
    ['Проверка', 'Проверка настроек'],
  ];
  let wStep = 1,
    wReached = 1;
  function startWizard(step = 1, ready = false) {
    if (edit) {
      edit = fullCohort(currentScale(edit));
      edit.zones ??= [...defaultZones[3]];
      // Preserve the last known values and IDs when editing a legacy automatic source.
      for (const m of edit.ms.filter((m) => m.key === 'orders')) {
        wzMetric(m);
        m.key = 'manual';
        m.source = sourceNames.manual;
        delete m.kind;
      }
    }
    if (edit && !periodOptions.includes(edit.period)) edit.period = 'Свой период';
    if (edit)
      Object.assign(edit, {
        dynamic: false,
        selection: null,
        tie: 'Одинаковое место',
        vis: 'Все участники',
        publishFrom: '',
        publishTo: '',
      });
    step = Math.max(1, Math.min(6, step));
    wStep = step;
    wReached = ready ? 6 : step;
    if (edit) wzSwitch(edit, !!localFields(edit).length);
    delete sorts.preview;
  }
  function wizardNav() {
    return (
      '<nav class="wz-nav" aria-label="Шаги настройки рейтинга">' +
      wizardSteps
        .map(([short, title], i) => {
          const n = i + 1,
            active = wStep === n,
            done = n < wStep;
          return (
            '<button type="button" class="wz-step ' +
            (done ? 'done' : '') +
            '" data-r="w-step" data-v="' +
            n +
            '" aria-label="Шаг ' +
            n +
            '. ' +
            title +
            '"' +
            (active ? ' aria-current="step"' : '') +
            (n > wReached ? ' disabled' : '') +
            '><span aria-hidden="true">' +
            (done ? '✓' : n) +
            '</span><b>' +
            short +
            '</b></button>'
          );
        })
        .join('') +
      '</nav>'
    );
  }
  function wizardBasics(x) {
    const dateAttrs = x.period === 'Учебный год' ? 'type="date" disabled' : 'type="date" required';
    return box(
      field('Название рейтинга', input('title', x.title, 'maxlength="120" required')),
      field('Описание · необязательно', input('desc', x.desc, 'placeholder="Что показывает этот рейтинг"')),
      grid(
        field('Кого сравниваем', sel('type', [[0, types[0]]], 0)),
        field('Период данных', sel('period', periodOptions, x.period)),
      ),
      grid(
        field('Начало периода', input('start', x.start, dateAttrs)),
        field('Конец периода', input('end', x.end, dateAttrs)),
      ),
    );
  }
  function wizardRoster(x) {
    if (x.includeOverall) return box('<h3>Все школы · ' + x.people.length + '</h3>',
      sm('В общем расчёте участвуют все школы. Чтобы выбрать отдельные школы, снимите галочку на шаге «Оценивание».'));
    const size = x.people.length;
    const people = size
      ? x.people
          .slice(0, 3)
          .map((p) => p.name)
          .join(', ') + (size > 3 ? ' и ещё ' + num(size - 3) : '')
      : 'Школы не выбраны';
    return box(
      pair('<div><b>Выбрано школ — ' + size + '</b>' + sm(people) + '</div>', btn('people', 'Выбрать школы')),
    );
  }
  function wizardSources(x) {
    const choices = [
      ['manual', '<path d="m15 5 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"/>'],
      ['excel', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 9v11"/>'],
    ];
    const current = new Set(x.chooseSource ? [] : x.ms.map(sourceOf));
    return box(
      '<div class="wz-options" role="group" aria-label="Источники данных">' +
        choices
          .map(
            ([key, icon]) =>
              '<button type="button" data-r="w-source" data-v="' +
              key +
              '" aria-pressed="' +
              current.has(key) +
              '">' +
              '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              icon +
              '</svg>' +
              '<strong>' +
              sourceNames[key] +
              '</strong>' +
              '</button>',
          )
          .join('') +
        '</div>',
    );
  }
  const weightSum = (x) => round(x.ms.reduce((sum, m) => sum + m.w, 0));
  function wzScale(m, i) {
    const unitPicker = sel('m' + i + 'unit', wzUnits, m.unit);
    return (
      '<div class="wz-scale" id="wz-scale-' +
      i +
      '">' +
      field(
        'Единица измерения',
        m.key === 'orders' ? unitPicker.replace('<select', '<select disabled') : unitPicker,
      ) +
      field(
        'Лучший результат',
        sel(
          'm' + i + 'dir',
          [
            [1, 'Больше — лучше'],
            [-1, 'Меньше — лучше'],
          ],
          m.dir,
        ),
      ) +
      '</div>'
    );
  }
  function wizardMetrics(x) {
    singleWeight(x);
    const sum = weightSum(x),
      many = x.ms.length > 1;
    const sources = [...new Set(x.ms.map(sourceOf))];
    return box(
      ...x.ms.map((m, i) => {
        wzMetric(m);
        return (
          '<div class="wz-metric">' +
          box(
            many && pair('<h3>Показатель ' + (i + 1) + '</h3>', btn('remove', 'Удалить', 'bare', i)),
            sourceFields(x, m, i),
            '<div class="wz-name">' +
              field('Название показателя', input('m' + i + 'name', m.name, 'maxlength="70" required')) +
              (many ? field(
                'Вес, %',
                input('m' + i + 'w', Number.isFinite(m.w) ? m.w : '',
                  'type="number" min="0.01" max="100" step="0.01"'),
              ) : '') +
              '</div>',
            wzScale(m, i),
          ) +
          '</div>'
        );
      }),
      many &&
        pair(
          btn('equal', 'Распределить поровну', 'bare'),
          '<b id="rsum" class="' + (sum === 100 ? 'good' : 'bad') + '">Итого ' + num(sum) + '%</b>',
        ),
      row(
        ...sources
          .filter((s) => s !== 'orders')
          .map((s) => btn('add', '＋ Добавить показатель' + (sources.length > 1 ? ' · ' + sourceNames[s] : ''), '', s)),
      ),
    );
  }
  const palettes = {
    1: [4],
    2: [0, 4],
    3: [0, 2, 4],
    4: [0, 1, 2, 4],
    5: [0, 1, 2, 3, 4],
  };
  const defaultZones = { 1: [], 2: [75], 3: [50, 75], 4: [40, 60, 80], 5: [20, 40, 60, 80] };
  const zoneNames = ['Красная', 'Оранжевая', 'Жёлтая', 'Светло-зелёная', 'Зелёная'];
  const zoneColors = ['#d84a46', '#e88731', '#dfab19', '#8ab948', '#218461'];
  const scoreAxis = { min: 0, max: 100, reversed: false };
  const metricZones = (x) => x.zoneBasis === 'metric' && x.ms.length === 1;
  const zoneUnit = (m) => m.unit === 'percent' ? ' %' : m.unit === 'count' ? ' шт.' : '';
  const zoneNumber = (n) => n.toLocaleString('ru-RU', { useGrouping: false, maximumFractionDigits: 8 });
  // Finite reference scales are used only to suggest the initial colour cuts
  // or convert older percentage-based cuts. They never cap entered values.
  function zoneAxis(x) {
    if (x.zoneBasis === 'place') return { min: 0, max: Math.max(x.people.length, 1), reversed: true };
    if (!metricZones(x)) return scoreAxis;
    const { min, max, dir } = x.ms[0];
    return { min, max, reversed: dir === -1 };
  }
  function zoneBounds(x) {
    if (metricZones(x) && byPlace(x) && (!x._frame || x.unitBounds) && unitRule(x.ms[0]))
      return valueRange(x.ms[0]);
    return zoneAxis(x);
  }
  function zoneInterval(x, from, to) {
    if (x.zoneBasis === 'place') return 'от ' + zoneNumber(from + 1) + ' до ' + zoneNumber(to);
    if (!Number.isFinite(from) && !Number.isFinite(to)) return 'Все значения';
    const reverse = zoneAxis(x).reversed;
    if (!Number.isFinite(from)) return (reverse ? 'не более ' : 'меньше ') + zoneNumber(to);
    if (!Number.isFinite(to)) return (reverse ? 'больше ' : 'от ') + zoneNumber(from);
    return 'от ' + zoneNumber(from) + ' до ' + zoneNumber(to);
  }
  function currentScale(x) {
    if (x.type !== 0 || x._frame) return x;
    const active = { ...x, placeMode: true, miss: 'Без места', creditRule: null };
    if (active.ms?.length === 1 && active.ms[0].w !== 100) active.ms = [{ ...active.ms[0], w: 100 }];
    if (active.includeOverall && !canJoinOverall(x)) active.includeOverall = false;
    if (active.ms?.length && active.people?.length) alignZones(active);
    return active;
  }
  function liveZoneSettings(live, data) {
    // A changed single metric only takes effect when the new inputs are published.
    const useSaved = !sameMeasures(live, data);
    const settings = currentScale(useSaved ? data : live);
    return { creditRule: null, zones: settings.zones, zoneOrder: settings.zoneOrder,
      zoneBasis: settings.zoneBasis, zoneDomain: settings.zoneDomain };
  }
  function alignZones(x, basis, count) {
    const previous = x.zoneDomain || zoneAxis(x);
    const preferred = basis || x.zoneBasis;
    const place = preferred === 'place' || x.ms.length !== 1;
    const switchScale = place !== (x.zoneBasis === 'place');
    x.zoneBasis = place ? 'place' : 'metric';
    if (place) {
      const size = Math.max(1, x.people.length);
      const n = Math.min(size, count || Math.max(2, limits(x).length + 1));
      if (switchScale || count || previous.max !== size || limits(x).length !== n - 1) {
        x.zones = Array.from({length: n - 1}, (_, i) => Math.round(size * (i + 1) / n));
        if (switchScale) x.zoneOrder = 'desc';
      }
      x.zoneDomain = zoneAxis(x);
      return;
    }
    if (!limits(x).length) count ||= 3;
    if (switchScale) {
      x.zoneOrder = x.ms[0].dir === -1 ? 'desc' : 'asc';
      count ||= limits(x).length + 1;
    }
    const axis = zoneAxis(x);
    // Keep absolute cuts intact on an open-ended scale when reversing the direction.
    if (!count && !Number.isFinite(zoneBounds(x).max) && previous.min === axis.min &&
        previous.max === axis.max && previous.reversed !== axis.reversed) {
      x.zoneOrder = x.zoneOrder === 'desc' ? 'asc' : 'desc';
      x.zoneDomain = axis;
      return;
    }
    if (!count && previous.min === axis.min && previous.max === axis.max && previous.reversed === axis.reversed)
      return;
    const fresh = count || !limits(x).every(Number.isFinite);
    const from = fresh ? scoreAxis : previous;
    const cuts = fresh ? defaultZones[count || limits(x).length + 1] : limits(x);
    const flip = from.reversed !== axis.reversed;
    if (!switchScale && previous.reversed !== axis.reversed) x.zoneOrder = x.zoneOrder === 'desc' ? 'asc' : 'desc';
    x.zones = cuts.map((cut) => {
      const ratio = (cut - from.min) / (from.max - from.min);
      return +(axis.min + (flip ? 1 - ratio : ratio) * (axis.max - axis.min)).toFixed(8);
    });
    if (flip) x.zones.reverse();
    x.zoneDomain = axis;
  }
  function limits(x) {
    return x.zones || defaultZones[3];
  }
  function zonePalette(x) {
    const colors = palettes[limits(x).length + 1];
    return x.zoneOrder === 'desc' ? [...colors].reverse() : colors;
  }
  function zoneAt(x, p) {
    if (x._overall) return null;
    const n = x.zoneBasis === 'place' ? p.place : metricZones(x) ? p.vals[0] : p.score;
    if (!Number.isFinite(n)) return null;
    // Include a boundary on the same side when switching from a lower-is-better metric to points.
    const reverse = zoneAxis(x).reversed;
    return zonePalette(x)[limits(x).filter((v) => reverse ? n > v : n >= v).length];
  }
  function zoneTitle(x, p, z) {
    if (z == null) return 'Нет значения показателя';
    return zoneNames[z] + ' зона' + (metricZones(x) ? ' · ' + num(p.vals[0]) + zoneUnit(x.ms[0])
      : x.zoneBasis === 'place' ? ' · место ' + num(p.place) : '');
  }

  // Compatibility for dated results created with the short-lived award rules.
  function pointsFor(x, p, z) {
    const rule = x.creditRule, range = rule.points[z];
    if (!range || !p.vals.some(Number.isFinite))
      return { value: 0, passed: false, reason: 'Нет данных для начисления' };
    const [low, high] = range;
    const label = zoneNames[z] + ' зона';
    if (high === 0) return { value: 0, passed: false, base: 0, bonus: 0, reason: label + ' · 0 баллов' };
    const place = x.zoneBasis === 'place';
    const { min, max, reversed } = zoneAxis(x);
    const i = zonePalette(x).indexOf(z), cuts = limits(x);
    const start = (cuts[i - 1] ?? min) + (place ? 1 : 0), end = cuts[i] ?? max;
    const result = place ? p.place : metricZones(x) ? p.vals[0] : p.score;
    const position = end === start ? 1 : (reversed ? end - result : result - start) / (end - start);
    const base = round(low + (high - low) * Math.max(0, Math.min(1, position)));
    const bonus = rule.bonus?.[p.place - 1] || 0;
    const total = round(base + bonus);
    const value = Math.min(100, total);
    const reason = label + ' · ' + num(base) + (bonus ? ' + ' + num(bonus) + ' за ' + p.place +
      '-е место' + (total > 100 ? ' → 100 (максимум)' : ' = ' + num(value)) : '');
    return { value, base, bonus, passed: true, reason };
  }
  function creditNote(d) {
    if (!d || d.value == null) return '';
    const failed = d.passed === false;
    if (!failed && d.base == null && d.reason !== 'Полная доля') return '';
    return '<small class="' + (failed ? 'r2-fail' : 'r2-award') + '" title="' + e(d.reason) + '">' +
      (failed ? 'Не зачтено · 0' : 'В зачёт · ' + num(d.value) +
        (d.bonus ? ' (' + num(d.base) + ' + ' + num(d.bonus) + (round(d.base + d.bonus) > 100 ? ', макс. 100' : '') + ')' : '')) + '</small>';
  }
  function archivedCredit(x, p) {
    if (p.score == null) return { value: null, reason: 'Нет результата' };
    if (!x._frame || !x.creditRule) return { value: p.score, passed: true, reason: 'Пропорционально баллу' };
    const rule = x.creditRule;
    const z = zoneAt(x, p);
    const reasons = [];
    if (rule.excluded?.includes(z)) reasons.push(zoneNames[z] + ' зона');
    if (rule.top != null && (!p.place || p.place > rule.top)) reasons.push('Место ниже ' + rule.top);
    if (rule.metric) {
      const i = x.ms.findIndex((m) => m.id === rule.metric);
      const actual = p.vals[i];
      if (!Number.isFinite(actual)) reasons.push('Нет значения целевого показателя');
      else if ((actual - rule.target) * x.ms[i].dir < 0) reasons.push(goalLabel(x));
    }
    if (reasons.length) return { value: 0, passed: false, reason: reasons.join(' · ') };
    if (rule.points) return pointsFor(x, p, z);
    return { value: rule.full ? 100 : p.score, passed: true, reason: rule.full ? 'Полная доля' : 'Пропорционально баллу' };
  }
  function goalLabel(x) {
    const rule = x.creditRule, metric = x.ms.find((m) => m.id === rule?.metric);
    return metric ? metric.name + (metric.dir === 1 ? ' ≥ ' : ' ≤ ') + num(rule.target) + zoneUnit(metric) : '';
  }
  function gateDescription(x) {
    const rule = x.creditRule || {};
    const conditions = [
      rule.excluded?.length && 'Зачётные зоны · ' + zonePalette(x).filter((z) => !rule.excluded.includes(z)).map((z) => zoneNames[z]).join(', '),
      rule.top != null && 'Место до ' + rule.top + ' включительно',
      rule.metric && goalLabel(x),
    ].filter(Boolean);
    if (rule.points) {
      const awards = rule.bonus ? 'Премия за место · ' +
        rule.bonus.map((v, i) => (i + 1) + '-е +' + num(v)).join(', ') : 'Без премии за место';
      return sm([...conditions, awards, 'Максимум 100 баллов до применения веса'].join(' · '));
    }
    return sm([...conditions, rule.full ? 'Начисляется полная доля' : 'Начисление пропорционально баллу'].join(' · '));
  }
  function zoneScore(x, p) {
    if (p.score == null) return '—';
    const z = zoneAt(x, p);
    if (z == null) return resultValue(x,p);
    return (
      '<span class="sz-dot" style="background:' +
      zoneColors[z] +
      '" title="' +
      zoneTitle(x, p, z) +
      '"></span>' +
      resultValue(x,p)
    );
  }
  function zoneProblem(x) {
    const cuts = limits(x), { min, max } = zoneBounds(x);
    for (const [i, n] of cuts.entries()) {
      if (n === '' || n == null) return { index: i, message: 'Заполните границу между зонами.' };
      if (!Number.isFinite(n))
        return { index: i, message: 'Введите числовую границу зоны.' };
      if (x.zoneBasis === 'place' && !Number.isInteger(n)) return { index: i, message: 'Укажите целое место.' };
      const includeZero = metricZones(x) && x.ms[0].unit === 'count' && x.ms[0].dir === -1;
      if (n < min || (!includeZero && n === min))
        return { index: i, message: 'Граница должна быть ' + (includeZero ? 'не меньше ' : 'больше ') + zoneNumber(min) + '.' };
      if (n >= max) return { index: i, message: 'Граница должна быть меньше ' + zoneNumber(max) + '.' };
      if (i && n <= cuts[i - 1]) return { row: i, message: 'Верхняя граница зоны должна быть больше нижней.' };
    }
    return null;
  }
  function zoneError(x) {
    return zoneProblem(x)?.message || '';
  }
  function zoneBar(x, legend = true) {
    const cuts = limits(x), { min, max } = zoneBounds(x),
      points = [min, ...cuts, max];
    const problem = zoneProblem(x)?.message;
    if (problem) return '<div class="bad" role="alert">' + problem + '</div>';
    const palette = zonePalette(x);
    const bar =
      '<div class="sz-bar" aria-hidden="true">' +
      palette
        .map(
          (z, i) =>
            '<span style="background:' +
            zoneColors[z] +
            ';width:' +
            (Number.isFinite(max - min) ? round(100 * (points[i + 1] - points[i]) / (max - min)) :
              100 / palette.length) +
            '%"></span>',
        )
        .join('') +
      '</div>';
    if (!legend) return bar;
    return (
      sm(metricZones(x) ? 'По значению показателя · ' + metricLabel(x.ms[0]) + zoneUnit(x.ms[0]) : x.zoneBasis === 'place' ? 'По месту в рейтинге' : 'По итоговому баллу') +
      bar +
      '<div class="sz-key">' +
      palette
        .map(
          (z, i) =>
            '<span>' +
            zoneDot(z) +
            zoneNames[z] +
            ' · ' + zoneInterval(x, points[i], points[i+1]) +
            (x.creditRule?.points?.[z] ? ' → ' + [...new Set(x.creditRule.points[z])].map(num).join('–') + ' б.' : '') +
            '</span>',
        )
        .join('') +
      '</div>'
    );
  }
  function zoneDot(z) {
    return '<i class="sz-dot" aria-hidden="true" style="background:' + zoneColors[z] + '"></i>';
  }
  function invalidZoneField(problem, cut, row) {
    return problem?.index === cut || problem?.row === row;
  }
  function wizardZones(x) {
    alignZones(x);
    const cuts = limits(x),
      palette = zonePalette(x),
      { min, max } = zoneBounds(x),
      points = [min, ...cuts, max],
      problem = zoneProblem(x);
    const place = x.zoneBasis === 'place';
    const scale = field('Как определять зону', sel('zoneBasis', [
      ...(x.ms.length === 1 ? [['metric', 'По значению показателя']] : []),
      ['place', 'По месту в рейтинге'],
    ], x.zoneBasis));
    const unit = metricZones(x) ? zoneUnit(x.ms[0]) : '';
    const order = (value, first) =>
      `<button type="button" data-r="zone-order" data-v="${value}" aria-pressed="${first === palette[0]}">${zoneDot(first)}Сначала ${zoneNames[first].toLowerCase()}</button>`;
    const bound = (i, lower) => {
      const j = lower ? i : i + 1;
      const fixed = j === 0 || j === points.length - 1;
      const value = place && lower && Number.isFinite(points[j]) ? points[j] + 1 : points[j];
      const label = zoneNames[palette[i]] + ' зона, ' + (lower ? 'от' : 'до');
      return input(
        (lower ? 'zoneFrom' : 'zone') + i,
        fixed && !Number.isFinite(value) ? 'Без границы' : Number.isFinite(value) ? zoneNumber(value) : (value ?? ''),
        'type="text" inputmode="decimal" autocomplete="off" aria-label="' +
          label +
          '" ' +
          (fixed
            ? 'disabled'
            : 'required data-lower="' + Number(lower) + '" data-cut="' + (j - 1) + '" aria-invalid="' + invalidZoneField(problem, j - 1, i) + '"'),
      );
    };
    return `<div class="sz-editor">
        ${scale}
        <div class="sz-settings">
          ${field('Количество зон', sel('zoneCount', place && max === 1 ? [1] : [2, 3, 4, 5].filter((n) => !place || n <= max), palette.length))}
          <div class="sz-order" role="group" aria-labelledby="sz-order-label">
            <span id="sz-order-label">Порядок зон</span>
            <div>${order('asc', 0)}${order('desc', 4)}</div>
          </div>
        </div>
        <div id="sz-preview" aria-live="polite">${zoneBar(x, false)}</div>
        <div class="sz-ranges">
          <div class="sz-range-head"><span>Зона</span><span>От${unit}</span><span>До${unit}</span></div>
          ${palette
            .map(
              (z, i) =>
                `<div class="sz-range" data-zone="${i}"><span>${zoneDot(z)}${zoneNames[z]}</span>${bound(i, true)}${bound(i, false)}
                </div>`,
            )
            .join('')}
        </div>
      </div>`;
  }
  function changeZoneBound(el) {
    // Adjacent zones share a single threshold in the selected units.
    const index = Number(el.dataset.cut),
      raw = el.value.trim();
    const value = /^-?\d+(?:[.,]\d{1,8})?$/.test(raw) ? Number(raw.replace(',', '.')) : raw;
    const place = edit.zoneBasis === 'place';
    const cut = place && Number.isFinite(value) ? value - Number(el.dataset.lower) : value;
    edit.zones[index] = cut;
    const problem = zoneProblem(edit);
    for (const peer of document.querySelectorAll('#rr .sz-editor [data-cut]')) {
      if (peer !== el && +peer.dataset.cut === index) peer.value = place && Number.isFinite(cut) ? cut + Number(peer.dataset.lower) : el.value;
      peer.setAttribute(
        'aria-invalid',
        String(invalidZoneField(problem, +peer.dataset.cut, +peer.parentElement.dataset.zone)),
      );
    }
    $('#sz-preview').innerHTML = zoneBar(edit, false);
  }
  document.addEventListener('change', ({ target }) => {
    if (!edit || !target.matches('#rr .sz-editor [data-cut]')) return;
    const value = edit.zones[+target.dataset.cut];
    const { min, max } = zoneBounds(edit);
    if (!Number.isFinite(value) || value <= min || value >= max) return;
    for (const field of target.closest('.sz-editor').querySelectorAll('[data-cut]'))
      if (field.dataset.cut === target.dataset.cut) field.value = zoneNumber(value + (edit.zoneBasis === 'place' ? Number(field.dataset.lower) : 0));
  });
  function refreshZones(focus) {
    $('.sz-editor').outerHTML = wizardZones(edit);
    if ($('.pr-dots')) $('.pr-dots').innerHTML = zoneDots(edit);
    $(focus)?.focus({ preventScroll: true });
  }
  const beforeOverall = new WeakMap();
  function standardFields(x) {
    const m = normMetric(x) || x.ms[0];
    const value = x.standard?.value;
    const metric = x.ms.length > 1
      ? sel('normMetric', x.ms.map((f) => [f.id, f.name]), m.id)
      : '<input readonly value="' + e(m.name) + '">';
    const unit = unitOf(m).trim();
    const label = 'Норматив' + (unit ? ', ' + unit : '') + ' (' + thresholdLabel(m).toLowerCase() + ')';
    const problem = normProblem(x);
    return '<div class="pr-inputs">' + grid(
      field('Показатель для норматива', metric),
      field(label, input('normValue', Number.isFinite(value) ? zoneNumber(value) : value ?? '',
        'type="text" inputmode="decimal" autocomplete="off" placeholder="Без норматива" aria-invalid="' +
        !!problem + '" aria-label="' + e(label) + '" aria-describedby="pr-norm-error"') +
        '<span class="bad" role="alert" id="pr-norm-error">' + e(problem) + '</span>'),
    ) + '</div>';
  }
  function participation(x) {
    const editable = canSetWeights() && canJoinOverall(x) && x.status !== 2;
    if (!editable && !x.includeOverall) return '';
    const plan = allocation(x);
    const current = !plan && x.includeOverall && canSeeWeights() && settingsRows().find((r) => r.id === x.id);
    return pair(editable ? tick('includeOverall','Применяется для расчёта общего рейтинга', x.includeOverall)
      : '<span>Входит в общий рейтинг</span>',
      current && '<span>Вес ' + num(current.weight) + '%' + (current.paused ? ' · На паузе' : '') + '</span>') +
      allocationEditor(x, plan);
  }
  const zoneDots = (x) => zonePalette(x).map(zoneDot).join('');
  function wizardAssessment(x) {
    alignZones(x);
    return box(
      '<div class="pr-overall">' + participation(x) + '</div>',
      standardFields(x),
      grid(
        field('Срок действия данных, дней', input('validDays', x.validDays ?? '',
          'type="number" step="1" min="0" placeholder="Без ограничения"')),
        scheduleUI(x),
      ),
      '<details class="pr-zones"' + (zoneProblem(x) ? ' open' : '') +
        '><summary>Цветовые зоны<span class="pr-dots">' + zoneDots(x) + '</span></summary>' +
        wizardZones(x) + '</details>',
    );
  }
  function standardInput(k, v, el) {
    if (k === 'includeOverall') {
      if (!canSetWeights() || !canJoinOverall(edit)) return;
      if (v) {
        beforeOverall.set(edit, edit.people);
        edit.people = copy(allSchools());
      } else if (beforeOverall.has(edit)) edit.people = beforeOverall.get(edit);
      edit.includeOverall = v;
      delete edit.shareDraft;
      $('.pr-overall').innerHTML = participation(edit);
      $('[data-f=includeOverall]')?.focus({preventScroll:true});
      refreshZones('[data-f=includeOverall]');
      if (v) $('[data-f=pr-weight]')?.focus({preventScroll:true});
    } else if (k === 'normMetric') {
      if (!edit.ms.some((m) => m.id === v)) return;
      edit.standard = { id: v, value: null };
      $('.pr-inputs').outerHTML = standardFields(edit);
      $('[data-f=normValue]')?.focus({preventScroll:true});
    } else {
      const raw = v.trim();
      const value = !raw ? null : /^-?\d+(?:[.,]\d{1,8})?$/.test(raw) ? Number(raw.replace(',', '.')) : raw;
      edit.standard = { id: (normMetric(edit) || edit.ms[0]).id, value };
      const error = normProblem(edit);
      el.setAttribute('aria-invalid', String(!!error));
      $('#pr-norm-error').textContent = error;
    }
  }
  async function releaseStandard(metrics) {
    const selected = metrics.find((m) => m.id === edit.standard?.id);
    if (!selected) return true;
    if (edit.standard.value != null && !await confirmAction('Показатель «' + selected.name +
        '» используется для норматива. Удалить его вместе с нормативом?')) return false;
    edit.standard = null;
    return true;
  }

  function wizardReview(x) {
    const plan = allocation(x);
    return box(
      '<div class="wz-summary">' +
        box(
          pair('<h3>' + e(x.title) + '</h3>', btn('w-step', 'Изменить', 'bare', 1)),
          x.desc && sm(x.desc),
          pair('Учитывается в общем рейтинге', '<b>' + (x.includeOverall ? 'Да' : 'Нет') + '</b>'),
          plan && plan.rows.map((r,j) => pair(e(r.title) + (r.paused ? ' · на паузе' : ''), '<b>' + num(plan.numbers[j]) + '%</b>')).join(''),
          previewCoverage(x),
          pair(pretty(x.start) + ' – ' + pretty(x.end), btn('w-step', 'Участники · ' + x.people.length, 'bare', 2)),
        ) +
        '</div>',
      pair('<h3>Показатели</h3>', btn('w-step', 'Изменить', 'bare', 4)),
      ...x.ms.map((m) =>
        pair(
          '<div><b>' +
            e(m.name) +
            '</b>' +
            sm(
              sourceNames[sourceOf(m)] +
                ' · ' +
                wzUnits.find(([u]) => u === m.unit)[1] +
                ' · ' +
                (m.dir === 1 ? 'Больше — лучше' : 'Меньше — лучше'),
            ) +
            '</div>',
          x.ms.length > 1 ? '<b>' + num(m.w) + '%</b>' : '',
        ),
      ),
      pair('<h3>Система оценивания</h3>', btn('w-step', 'Изменить', 'bare', 5)),
      zoneBar(x),
      pair('Норматив', '<b>' + e(normText(x)) + '</b>'),
      pair('Срок действия данных','<b>' + e(ageLimitLabel(x)) + '</b>'),
      x.includeOverall && sm('Если нет данных или норматив не выполнен, в общем расчёте учитывается ' + (x.people.length + 1) + '-е место.'),
      pair('График обновления', '<b>' + e(scheduleText(x.schedule, true)) + '</b>'),
      !localFields(x).length && results(x, true),
    );
  }
  function editor(x) {
    const screens = [wizardBasics, wizardRoster, wizardSources, wizardMetrics, wizardAssessment, wizardReview];
    const [, heading] = wizardSteps[wStep - 1];
    return (
      '<div class="wz" data-step="' +
      wStep +
      '">' +
      pair(
        row(
          '<button type="button" class="bare wz-exit" data-r="cancel" aria-label="Выйти из настройки">←</button>',
          '<h1>' + (id ? 'Изменение рейтинга' : 'Создание рейтинга') + '</h1>',
        ),
        btn('ai', '✦ ИИ-помощник', 'chosen'),
      ) +
      '<div class="wz-card">' +
      wizardNav() +
      '<section class="wz-body" aria-labelledby="wz-heading"><header><h2 tabindex="-1" id="wz-heading">' +
      heading +
      '</h2></header>' +
      '<div id="wz-error" role="alert"></div>' +
      screens[wStep - 1](x) +
      '</section>' +
      '<div class="wz-footer">' +
      (wStep === 1 ? btn('cancel', 'Отмена', 'bare') : btn('w-back', '← Назад', 'bare')) +
      (!id || x.status === 0 ? btn('draft', 'Сохранить черновик') : '') +
      (wStep === 6
        ? btn('save', id && x.status ? 'Сохранить настройки' :
            localFields(x).length && x.start <= date() ? 'Создать и внести данные' : 'Создать рейтинг', 'primary')
        : btn('w-next', wStep === 5 ? 'Проверить →' : 'Далее →', 'primary')) +
      '</div></div></div>'
    );
  }

  function revealStep(n) {
    wStep = n;
    wReached = Math.max(n, wReached);
    paint();
    window.scrollTo(0, 0);
    $('#wz-heading')?.focus({ preventScroll: true });
  }
  function checkStep(x, n) {
    if (n === 1) {
      if (!x.title.trim()) throw Error('Введите название рейтинга.');
      checkDates(x);
      uniqueTitle(x);
    }
    if (n === 2) {
      if (!x.people.length) throw Error('Выберите хотя бы одну школу.');
      checkScope(x);
    }
    if (n === 3 || n === 4) {
      if (x.chooseSource || !x.ms.length) throw Error('Выберите источник данных.');
      if (usesOrders(x)) throw Error('Выберите ручной ввод или импорт из таблицы.');
    }
    if (n === 4) {
      singleWeight(x);
      if (x.ms.some((m) => m.key === 'orders' && !availableKinds.includes(m.kind)) || x.ms.some(calculated))
        throw Error('Проверьте показатели рейтинга.');
      if (x.ms.some((m) => !m.name.trim())) throw Error('Укажите название для каждого показателя.');
      if (new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length)
        throw Error('Дайте показателям разные названия.');
      if (x.ms.some((m) => !Number.isFinite(m.w) || m.w <= 0) || weightSum(x) !== 100)
        throw Error('Задайте каждому показателю положительный вес. Сумма весов должна быть равна 100%.');
      for (const m of x.ms) {
        wzMetric(m);
        if (![1, -1].includes(m.dir)) throw Error('Укажите лучший результат.');
      }
      validate(x, false);
      alignZones(x);
    }
    if (n === 5) {
      checkAgeLimit(x);
      const plan = allocation(x);
      if (plan?.message) throw Error(plan.message);
      if (normProblem(x)) throw Error(normProblem(x));
      if (zoneError(x)) throw Error(zoneError(x));
      checkPublication(x);
      validateSchedule(
        x,
        db.items.find((item) => item.id === x.id),
      );
    }
  }
  async function goWizard(target) {
    if (
      !edit ||
      !Number.isInteger(target) ||
      target < 1 ||
      target > 6 ||
      target === wStep ||
      target > Math.max(wStep + 1, wReached)
    )
      return;
    if (target > wStep) {
      for (let i = 1; i < target; i++) {
        try {
          checkStep(edit, i);
        } catch (err) {
          if (wStep !== i) revealStep(i);
          throw err;
        }
      }
      if (target === 6) return act('preview');
    }
    revealStep(target);
  }
  function autoWeights(x) {
    const weights = x.ms.map((m) => m.w);
    return weightSum(x) === 100 && Math.max(...weights) - Math.min(...weights) < 0.01 * x.ms.length;
  }

  // Only order the displayed rows. Rank, tie-breaking, visible aliases and
  // comparisons with the previous date all come from the original ranking.
  const nameOrder = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
  function placeChange(x, p) {
    const previous = prev(x, p)?.place;
    return previous && p.place ? previous - p.place : null;
  }
  function rankingColumns(x, scope) {
    const history = scope === 'history';
    const cols = [
      ['place', 'Место', ([p]) => p.place],
      ['name', history ? 'Участник' : types[x.type], ([, name]) => name],
      ...x.ms.map((m, i) => ['metric-' + (m.id ?? i), metricLabel(m), ([p]) => p.vals?.[i]]),
      ['score', resultTitle(x), ([p]) => p.score],
    ];
    if (!history) cols.push(['change', 'Изменение', ([p]) => placeChange(x, p)]);
    if (scope === 'results' && x.type === 0 && !student()) {
      const [score, delta] = cols.splice(-2);
      cols[1][1] = 'Школа';
      if (singleMeasure(x)) {
        score[1] = x.includeOverall ? 'Для общего расчёта' : 'Зона';
        score[2] = ([p]) => x.includeOverall ? countedPlace(x,p).value : zoneAt(x,p);
      }
      delta[1] = 'Динамика';
      cols.splice(2, 0, score, delta);
    }
    return cols;
  }
  function rankingOrder(x, rows, scope) {
    const history = scope === 'history';
    const cols = rankingColumns(x, scope);
    const order = sorts[scope];
    const column = cols.find(([key]) => order?.key === key);
    const active = column ? order : { key: 'place', asc: true };
    if (column) {
      const read = column[2];
      rows.sort((a, b) => {
        const u = read(a),
          v = read(b);
        if (u == null || v == null) return Number(u == null) - Number(v == null);
        const cmp = active.key === 'name' ? nameOrder.compare(u, v) : u - v;
        return active.asc ? cmp : -cmp;
      });
    }
    return { cols, active, history };
  }
  function rankingTable(x, rows, scope, draw, hidden) {
    const { cols, active, history } = rankingOrder(x, rows, scope);
    // Match body cells to the very same column indices as their headers, leaving the row opener intact.
    const mask = new Set();
    if (hidden)
      cols.forEach(([key], j) => {
        if (hidden.has(key)) mask.add(j);
      });
    const headings = cols
      .filter((col, j) => !mask.has(j))
      .map(([key, title]) => {
        const selected = key === active.key;
        const asc = selected ? !active.asc : key === 'place' || key === 'name';
        const text = 'Сортировать по ' + (asc ? 'возрастанию' : 'убыванию');
        const aria = selected ? ' aria-sort="' + (active.asc ? 'ascending' : 'descending') + '"' : '';
        const path = selected
          ? active.asc
            ? 'M7 12V2m-4 4 4-4 4 4'
            : 'M7 2v10m-4-4 4 4 4-4'
          : 'M4 5l3-3 3 3M4 9l3 3 3-3';
        return (
          '<th data-rating-action scope="col" class="rr-sort"' +
          aria +
          '>' +
          '<button type="button" data-r="sort" data-v="' +
          e(key) +
          '" data-scope="' +
          scope +
          '" data-asc="' +
          +asc +
          '" title="' +
          text +
          '">' +
          e(title) +
          '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' +
          path +
          '"/></svg></button></th>'
        );
      });
    if (!history) headings.push('<th data-rating-action></th>');
    return table(
      headings,
      rows.map((row) => draw(row, mask)),
      true,
    );
  }
  function sortRows(button) {
    const { scope, v: key, asc } = button.dataset;
    const tableBox = button.closest('.tbl');
    const left = tableBox.scrollLeft;
    const drawer = button.closest('.drawer');
    const top = drawer?.scrollTop;
    sorts[scope] = { key, asc: asc === '1' };
    paint();
    const active = $('th[aria-sort] button[data-r=sort][data-scope="' + scope + '"]');
    if (!active) return;
    if (drawer) active.closest('.drawer').scrollTop = top;
    active.closest('.tbl').scrollLeft = left;
    active.focus({ preventScroll: true });
  }
  function results(x, preview = false) {
    const writable = own(x) && !x._frame;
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
    const search = preview ? '' : find;
    let rows = list
      .map((p, i) => [p, label(p, i)])
      .filter(([p, n]) => !search || norm(n + (student() ? '' : ' ' + p.sub + ' ' + p.id)).includes(norm(search)));
    return box(
      !preview &&
        pair(
          row(btn('home', '← Реестр', 'bare'), x._frame ? '' : status(x), dateControl(x)),
          row(star(x), !student() && can('export') && btn('export', '↓ Excel'), writable && btn('actions', '•••')),
        ),
      !preview &&
        pair(
          '<div><h1>' + e(x.title) + '</h1>' + '</div>',
          writable &&
            row(
              lifecycle(x) === 1 && btn('refresh', 'Обновить данные'),
              ![3, 5].includes(lifecycle(x)) && btn('edit', x.status ? 'Редактировать' : 'Продолжить', 'primary'),
            ),
        ),
      !preview && dateBanner(x),
      !preview &&
        x.status === 4 &&
        lifecycle(x) === 1 &&
        !isAuthor(x) &&
        info('Публикация открыта. Новые данные появятся после пересчёта у автора.'),
      !preview &&
        x.reviewRoster &&
        writable &&
        info('Состав реестра изменился. Откройте редактирование и подтвердите новый состав при пересчёте.'),
      !preview && x.desc && sm(x.desc),
      usesOrders(x) && !ranked.length && info('Нет результатов.'),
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
          row(input('find', find, 'type="search" placeholder="Найти участника"')),
          row(
            btn('method', 'ⓘ Методика', 'bare'),
            writable && btn('history', 'История · ' + x.history.length, 'bare'),
          ),
        ),
      rankingTable(x, rows, preview ? 'preview' : 'results', ([p, n]) =>
        tr(
          [
            p.place && p.place < 4 ? '<span class="ic">' + p.place + '</span>' : p.place || '—',
            '<b>' + e(n) + '</b>' + (!student() && x.type !== 0 ? sm(p.sub) : ''),
            ...p.vals.map(
              (v, j) =>
                num(v) +
                (v != null && (x.ms[j].method === 'percent' || ['share', 'ontime'].includes(x.ms[j].kind))
                  ? ' %'
                  : ''),
            ),
            '<b>' + num(p.score) + '</b>',
            delta(x, p),
            preview ? '' : '›',
          ],
          preview ? '' : 'person',
          p.id,
          current(p) ? 'hl' : '',
        ),
      ),
    );
  }
  function historyUI(x) {
    if (!x.history.length) return info('Нет предыдущих расчётов.');
    let h = x.history[hs],
      rows = h.rows.map((r) => [r, r.name || x.people.find((p) => p.id === r.id)?.name || 'Исключён']);
    return box(
      field(
        'Расчёт',
        sel(
          'hs',
          x.history.map((s, i) => [i, s.at]),
          hs,
        ),
      ),
      h.subject && sm('Предмет · ' + (reg.subjects.find((s) => s.id === h.subject)?.name || 'Все предметы')),
      sm(
        h.ms
          .map(
            (m) =>
              metricLabel(m) + ' · ' + m.w + '% ' + (m.dir == 1 ? '↑' : '↓') + ' [' + rangeLabel(m) + ']',
          )
          .join(' / '),
      ),
      sm([h.miss, h.tie, h.source].filter(Boolean).join(' · ')),
      rankingTable(h, rows, 'history', ([r, name]) =>
        tr([
          r.place || '—',
          '<b>' + e(name) + '</b>' + sm(r.sub),
          ...h.ms.map((m, j) => num(r.vals?.[j])),
          num(r.score),
        ]),
      ),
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
    let q = norm(question);
    const t = 0,
      cl = null;
    if (!q) {
      aiNote = 'Укажите, кого и по каким показателям сравнить.';
      return;
    }
    const proposed = proposedMetrics(q, t);
    if (!proposed.length) return;
    if (teacher() && ![1, 2].includes(t)) {
      aiNote = 'Для учителя доступны свои классы и ученики.';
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
    if (q.includes('учебный год')) {
      x.period = 'Учебный год';
      updatePeriod(x);
    }
    let dates = [...q.matchAll(/(\d\d)\.(\d\d)\.(\d{4})/g)].map((a) => [a[3], a[2], a[1]].join('-'));
    if (q.includes('четверт') && !dates.length) {
      aiNote = 'Укажите даты начала и конца четверти для своего периода.';
      return;
    }
    const monthNames = [
      'январ',
      'феврал',
      'март',
      'апрел',
      'ма(?:й|я|е)',
      'июн',
      'июл',
      'август',
      'сентябр',
      'октябр',
      'ноябр',
      'декабр',
    ];
    const months = monthNames.flatMap((m, i) =>
      new RegExp('(?:^|[^а-я])' + m + '[а-я]*(?=$|[^а-я])', 'i').test(q) ? [i] : [],
    );
    if (
      dates.length === 1 ||
      dates.length > 2 ||
      dates.some((d) => !validDay(d)) ||
      (dates.length === 2 && dates[1] < dates[0])
    ) {
      aiNote = 'Укажите две существующие даты по порядку, например 01.12.2026 и 31.12.2026.';
      return;
    }
    if (!dates.length && months.length > 1) {
      aiNote = 'Для нескольких месяцев укажите даты начала и конца периода.';
      return;
    }
    if (!dates.length && months.length === 1) {
      const m = months[0],
        year = Number(q.match(/(?:19|20)\d{2}/)?.[0] || date().slice(0, 4));
      x.start = new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 10);
      x.end = new Date(Date.UTC(year, m + 1, 0)).toISOString().slice(0, 10);
      x.period = 'Свой период';
    }
    if (dates.length === 2) {
      x.period = 'Свой период';
      [x.start, x.end] = dates;
    }
    let weights = [...q.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((a) => value(a[1]));
    x.ms = proposed;
    delete x.chooseSource;
    wzSwitch(x, !!localFields(edit).length && !edit.chooseSource);
    equal(x);
    if (weights.length === 1 && proposed.length === 2) weights.push(100 - weights[0]);
    if (
      weights.length &&
      (weights.length !== proposed.length ||
        weights.some((w) => w <= 0) ||
        round(weights.reduce((a, b) => a + b, 0)) !== 100)
    ) {
      aiNote = 'Проверьте веса. Нужен положительный вес для каждого показателя и сумма 100%.';
      return;
    }
    if (weights.length) x.ms.forEach((m, j) => (m.w = weights[j]));
    else if (proposed.length === 2 && q.includes('важн')) {
      x.ms[0].w = 60;
      x.ms[1].w = 40;
    }
    x.title =
      x.title ||
      types[t] +
        (cl ? ' · ' + cl[1] + ' ' + cl[2].toUpperCase() : '') +
        ' · ' +
        x.ms.map((m) => metricLabel(m).toLowerCase()).join(' и ');
    if (edit.status) {
      // A settings change does not revise an existing dated observation.
      const prior = edit.ms;
      for (const field of x.ms) {
        const saved = prior.find(
          (m) =>
            m.key === field.key &&
            (m.key === 'orders'
              ? m.kind === field.kind
              : norm(m.name) === norm(field.name) && m.unit === field.unit),
        );
        if (saved) field.id = saved.id;
      }
      proposal = x;
      return;
    }
    const kept = {};
    let lost = 0;
    const oldFields = dataFields(edit),
      newFields = dataFields(x);
    const compatible = edit.type === x.type && periodKey(edit) === periodKey(x);
    const pool = new Set(x.people.map((p) => p.id));
    for (const p of edit.people)
      for (const m of oldFields) {
        const value = edit.values[p.id]?.[m.id];
        if (value == null || m.key === 'orders') continue;
        const col =
          compatible &&
          pool.has(p.id) &&
          newFields.find(
            (a) =>
              norm(inputTitle(a)) === norm(inputTitle(m)) &&
              a.key !== 'orders' &&
              countRule(m) === countRule(a) &&
              !dataError(a, value),
          );
        if (!col) {
          lost++;
          continue;
        }
        (kept[p.id] ??= {})[col.id] = value;
        col.source = m.source;
        delete col.pendingImport;
        if (m.sampleKey) col.sampleKey = m.sampleKey;
        const oldOrigin = edit.origins?.[p.id]?.[m.id];
        if (oldOrigin) ((x.origins ??= {})[p.id] ??= {})[col.id] = oldOrigin;
      }
    x.values = kept;
    x.lostCount = lost;
    if (lost) aiNote += ' Не перенесутся значения: ' + lost + '.';
    delete x.dataPeriod;
    x.source = origin(x);
    proposal = x;
  }
  function aiUI() {
    let x = proposal;
    return box(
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

          sm(
            x.people
              .slice(0, 3)
              .map((p) => p.name)
              .join(', '),
          ),
          ...x.ms.map((m) =>
            pair(
              '<div>' +
                e(metricLabel(m)) +
                sm(sourceNames[sourceOf(m)] + ' · ' + wzUnits.find(([key]) => key === m.unit)[1]) +
                '</div>',
              '<b>' + num(m.w) + '%</b>',
            ),
          ),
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
    if (byPlace(x)) {
      const effective = !x._overall && x.includeOverall ? countedPlace(x,p) : null;
      return 'Место школы — ' + p.place + '. ' + resultTitle(x) + ' — ' + resultValue(x,p) + '. ' +
        (effective ? effective.reason + '. Для общего расчёта — ' + effective.value + '-е место. ' : '') +
        ruleExplanation(x);
    }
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
        period(x._base) === period(x) &&
        x._base.subject === x.subject &&
        x._base.miss === x.miss &&
        JSON.stringify(x._base.ms) === JSON.stringify(x.ms)
      )
        x.ms.forEach((m, j) => {
          let d = round((p.part[j] || 0) - (q.part[j] || 0));
          if (d)
            parts.push(
              'Изменение вклада показателя «' +
                e(metricLabel(m)) +
                '» составило ' +
                (d > 0 ? '+' : '') +
                num(d) +
                '.',
            );
        });
      else parts.push('Период или правила менялись. Сравнение вкладов требует одинаковой методики.');
    } else parts.push('Нет предыдущего зафиксированного результата для сравнения.');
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
          e(metricLabel(m)) +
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
    if (fileAdmin() && ['rf-files', 'rf-view'].includes(panel)) {
      wide = true;
      t = 'Файлы рейтингов';
      v = panel === 'rf-files' ? fileLibrary() : filePreview;
    }
    if (panel === 'agenda') return agendaDialog();
    if (panel === 'rd-list') return ratingListDialog();
    if (panel === 'archive' || panel === 'archive-detail') return archiveDialog();
    if (panel === 'weights') {
      if (canSetWeights()) return weightsDialog(weightRows);
      t = 'Настройка рейтинга';
      const weights = weightsState(weightRows.map((r) => r.weight));
      v = box(
        table(
          ['Рейтинг', 'В общем рейтинге', 'Доля'],
          weightRows.map((r, j) => tr([e(r.title), r.paused ? 'На паузе · вклад 0' : r.weight ? 'Да' : 'Нет', weightPercent(weights.shares[j])])),
        ),
      );
    }
    if (panel === 'rd-favorites') {
      t = 'Избранные рейтинги';
      v =
        '<div class="rd-names">' +
        rdRatings()
          .filter((r) => fav().includes(r.id))
          .map((r) => btn('rd-select', e(r.title), '', r.id))
          .join('') +
        '</div>';
    }
    if (panel === 'r2-date') {
      t = 'Состояние на дату';
      v = box(
        field('Дата', input('oneDay', windowDates?.to || date(), 'type="date" max="' + date() + '" required')),
        pair(btn('asof-live', 'Сегодня'), btn('r2-show-date', 'Показать', 'primary')),
      );
    }
    if (panel === 'range') {
      t = 'Период рейтинга';
      v = datePanel();
    }
    if (panel === 'update' || panel === 'update-review') {
      t = panel === 'update' ? (updateSession.base.latestDay ? 'Обновить показатели' : 'Внести данные') : 'Проверка данных';
      wide = panel === 'update-review';
      v = updatePanel();
    }
    if (panel === 'r2-history') return versionsPanel(get());
    if (panel === 'r2-version') {
      if (!r2Revision || r2Revision.id !== id || r2Revision.owner !== me().id || !canUpdate(get()))
        return versionsPanel(get());
      return versionDialog(
        get(),
        r2Revision.key.startsWith('cancelled|') ? 'Отменённое обновление' : 'Опубликованная редакция',
        btn('r2-history', rdIcon('chevron', 16) + 'К версиям', 'r2-version-back'),
        r2Revision.content,
        true,
      );
    }
    if (panel === 'r2-pick') {
      t = 'Выберите рейтинг';
      v = db.items.some(canUpdate)
        ? box(...db.items.filter(canUpdate).map((t) => btn('r2-attach', e(t.title), '', t.id)))
        : box(
            sm('Сначала создайте рейтинг с ручным вводом или импортом.'),
            btn('new', 'Создать рейтинг', 'primary'),
          );
    }
    if (panel === 'rd-filters') {
      t = 'Фильтры';
      v = rdFilterPanel(x);
    }
    if (['person', 'explain'].includes(panel) && !p) {
      t = 'Участник недоступен';
      v = sm('Перейдите к доступным результатам.');
    }
    if (panel === 'person' && p && !student()) return rdCard(x, p, list);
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
    if (panel === 'rd-delete' || panel === 'rd-confirm') {
      const confirm = panel === 'rd-confirm',
        choices = manageable('rd-delete').filter((r) => !confirm || marked.has(r.id));
      t = confirm ? 'Удалить выбранные рейтинги?' : 'Удаление рейтингов';
      v = choices.length
        ? box(
            ...choices.map((r) =>
              confirm
                ? '<b>' + e(r.title) + '</b>'
                : tick(
                    'mark-' + r.id,
                    r.title +
                      (choices.filter((a) => norm(a.title) === norm(r.title)).length > 1
                        ? ' · ' + r.id.slice(-6)
                        : ''),
                    marked.has(r.id),
                  ),
            ),
            confirm &&
              sm(
                'Рейтинги будут исключены из текущего расчёта. Прошлые фиксации общего рейтинга и исходные файлы сохранятся.',
              ),
            row(
              btn(confirm ? 'rd-backdelete' : 'rd-canceldelete', confirm ? 'Назад' : 'Отмена'),
              '<button type="button" class="bad" data-r="' +
                (confirm ? 'rd-destroy' : 'rd-nextdelete') +
                '" ' +
                (!marked.size ? 'disabled' : '') +
                '>Удалить (' +
                marked.size +
                ')</button>',
            ),
          )
        : sm('Нет доступных рейтингов.');
    }
    if (panel === 'delete') {
      if (!x) return '';
      t = 'Удалить рейтинг?';
      v = box(
        sm(x.title),
        info(
          'Рейтинг будет убран из списка и текущего расчёта. Прошлые фиксации общего рейтинга и сохранённые файлы останутся.',
        ),
        row(btn('close', 'Отмена'), btn('destroy', 'Удалить рейтинг', 'bad')),
      );
    }
    if (panel === 'refresh') {
      t = 'Обновить данные';
      v = box(
        btn('manual', 'Ручной ввод'),
        btn('file', 'Загрузить Excel'),
        usesOrders(x) && btn('sync', 'Обновить из поручений'),
      );
    }
    if (panel === 'method') {
      t = 'Методика';
      v = x._overall
        ? overallInfo(x)
        : box(
            table(
              ['Показатель', 'Допустимые значения', ...(x.ms.length > 1 ? ['Вес'] : [])],
              x.ms.map((m) =>
                tr([
                  e(metricLabel(m)) +
                    sm([...new Set(fieldsOf(m).map((f) => sourceSummary(x, f)))].join(', ')) +
                    (calculated(m) ? sm(methodNote(m)) : ''),
                  (byPlace(x) ? rangeLabel(m) : num(m.min) + '…' + num(m.max)) + (m.dir == 1 ? ' ↑' : ' ↓'),
                  ...(x.ms.length > 1 ? [num(m.w) + '%'] : []),
                ]),
              ),
            ),
            byPlace(x) && sm(ruleExplanation(x)),
      x._reserved?.length && sm(reservedText(x._reserved)),
            zoneBar(x),
            x._frame && x.creditRule && gateDescription(x),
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
      t = 'Импорт данных из таблицы';
      v = importUI();
    }
    if (panel === 'values') {
      wide = true;
      t = 'Внести данные';
      v = r2Grid();
    }
    if (p && (panel === 'person' || panel === 'explain')) {
      let ai = panel === 'explain';
      t = ai ? '✦ Ailam AI' : label(p, list.indexOf(p));
      v = box(
        x._frame && sm('Рейтинг на ' + pretty(x._frame.day)),
        ai && '<div class="bubble">' + e(question) + '</div>',
        grid(stat('Место', p.place || '—', 'Из ' + x.people.length), stat('Балл', num(p.score), 'Из 100')),
        table(
          ['Показатель', 'Значение', 'Вес', 'Вклад'],
          x.ms.map((m, j) =>
            tr([
              e(metricLabel(m)),
              num(p.vals[j]) + (m.method === 'percent' && p.vals[j] != null ? ' %' : ''),
              num(m.w) + '%',
              num(p.part[j]),
            ]),
          ),
        ),
        mathDetails(x, p),
        ai
          ? box(
              analysis(x, p),
              btn('advice', 'Как улучшить результат?'),
              row(input('ask', '', 'placeholder="Спросите про динамику или рост"'), btn('ask', '↑', 'primary')),
              btn('person', '← К расчёту', '', pid),
            )
          : box(
              x._base &&
                sm(
                  'Предыдущее место · ' +
                    (prev(x, p)?.place || '—') +
                    '    Предыдущий балл · ' +
                    num(prev(x, p)?.score),
                ),
              btn('explain', '✦ Разобрать результат с ИИ', 'primary'),
            ),
      );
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
    if (!edit && !id && !rdInList) id = student() ? rdFirst()?.id || null : overallId;
    let x = get();
    if (id && (!x || (!edit && lifecycle(x) === 2))) {
      reset();
      id = student() ? rdFirst()?.id || null : overallId;
      x = get();
    }
    if (x && !edit) {
      x = viewAt(x);
      if (!x)
        return (
          '<div id="rr" class="rr">' +
          (dateView?.problem
            ? box(info(e(dateView.problem)), btn('home', '← Реестр'))
            : sm('Открываем результаты…')) +
          '</div>'
        );
    }
    return (
      '<div id="rr" class="rr" data-screen="' + e(edit && !updateSession ? 'edit-' + wStep : [id,asofDay].join('/')) +
      '" data-dialog="' + e([panel,pid,rdTab].join('/')) + '">' +
      (orderWarning ? info(e(orderWarning)) : '') +
      (edit && !updateSession
        ? editor(edit)
        : x
          ? x.type === 0 && !student()
            ? rdDashboard(x)
            : results(x)
          : home()) +
      (panel && panel !== 'asof' ? drawer(x) : '') +
      '</div>'
    );
  }
  function paint() {
    if (changed && !panel && !edit && !busy) {
      db = null;
      changed = false;
      dateView = null;
    }
    let root = document.getElementById('rr');
    if (root) {
      const list = panel === 'rd-list' && root.querySelector('.rd-list-dialog');
      const focus = list && list.contains(document.activeElement) ? document.activeElement.dataset : null;
      const listTop = list ? list.querySelector('.rd-content').scrollTop : 0;
      // Keep the dialog in place while the underlying ranking is recalculated.
      const pendingView = list && db && !edit && get();
      if (pendingView && !viewAt(pendingView) && !dateView?.problem) return;
      const oldBoard = root.querySelector('.rd-board');
      const table = oldBoard?.querySelector('.rd-table .tbl');
      const keep = table && (panel || root.querySelector('.shade'));
      const [top, left] = keep ? [table.scrollTop, table.scrollLeft] : [0, 0];
      const previous = root.dataset;
      root.outerHTML = render();
      const mounted = document.getElementById('rr');
      if (mounted && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const drawer = mounted.querySelector('.drawer');
        const target = drawer
          ? previous.dialog !== mounted.dataset.dialog && drawer
          : previous.screen !== mounted.dataset.screen && mounted.querySelector('.wz-body,.rd-board');
        if (target) target.animate([{opacity: 0.35, translate:'0 5px'}, {opacity:1, translate:'0 0'}],
          {duration:185, easing:'ease-out'});
      }
      if (panel === 'rd-list') focusRatingList(focus?.r, focus?.v, listTop);
      if (panel === 'agenda') focusAgenda();
      if (keep && oldBoard.dataset.view === $('.rd-board')?.dataset.view) {
        const currentTable = $('.rd-table .tbl');
        if (currentTable) {
          currentTable.scrollTop = top;
          currentTable.scrollLeft = left;
        }
      }
    }
  }
  function error(err) {
    const invalidNorm = $('[data-f="normValue"][aria-invalid="true"]');
    if (invalidNorm && edit && !panel && err.message === normProblem(edit)) {
      invalidNorm.focus();
      return;
    }
    const invalidBound = $('.sz-editor [aria-invalid="true"]');
    if (invalidBound && edit && !panel && err.message === zoneError(edit)) {
      invalidBound.focus();
      return;
    }
    let out = $('#rerror') || $('#wz-error');
    if (!out) {
      out = document.createElement('div');
      out.id = 'rerror';
      document.querySelector('#rr').prepend(out);
    }
    out.innerHTML = '<div class="err">' + e(err.message) + '</div>';
    out.scrollIntoView({ block: 'nearest' });
  }
  const deferred = () => new Promise((r) => setTimeout(r, 25));
  function confirmAction(message) {
    return new Promise((resolve) => {
      const dialog = document.createElement('dialog');
      dialog.className = 'rr r2-confirm';
      dialog.setAttribute('aria-labelledby', 'r2-question');
      dialog.innerHTML = '<form method="dialog"><h3 id="r2-question">Подтвердите действие</h3>' +
        '<p>' + e(message) + '</p><div class="flex"><button value="cancel" autofocus>Отмена</button>' +
        '<button class="primary" value="ok">Продолжить</button></div></form>';
      dialog.addEventListener('close', () => {
        dialog.remove();
        resolve(dialog.returnValue === 'ok');
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  async function act(a, v) {
    if (!db || busy) return;
    let x = get();

    if (
      asofDay &&
      ![
        'home',
        'fav',
        'asof',
        'asof-live',
        'asof-pick',
        'range-show',
        'r2-show-date',
        'rd-favorites',
        'rd-filters',
        'rd-tab',
        'rd-apply',
        'rd-reset',
        'rd-unset',
        'rd-select',
        'method',
        'person',
        'explain',
        'close',
        'ask',
        'advice',
        'export',
      ].includes(a)
    )
      return;
    if (edit && ['grades', 'arg-add', 'arg-remove', 'pick-dynamic'].includes(a)) return;
    if (edit && a.startsWith('fix-')) return scheduleAct(a, v);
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
      if (await pickerAct(a, v) !== false) paint();
      return;
    }
    if (
      ['values', 'applyvalues', 'import', 'template', 'export', 'fix', 'applyfile'].includes(a) ||
      a.startsWith('file-')
    ) {
      if (['import', 'values'].includes(a)) return;
      if (updateSession && a === 'applyvalues') return prepareReview();
      if (dataAct(a, v) !== false) {
        if (updateSession && a === 'applyfile') {
          updateSession.dirty = true;
          openGrid();
        }
        if (updateSession && a === 'fix') return cancelEntry(true);
        paint();
      }
      return;
    }
    switch (a) {
      case 'clear':
        filter = { q: '', type: -1, status: -1 };
        rdInList = true;
        break;
      case 'weights':
        if (!canSeeWeights() || edit || !x) return;
        weightRows = settingsRows();
        if (!weightRows.length) return;
        panel = 'weights';
        break;
      case 'weights-save':
        return commitWeights();
      case 'pr-spread':
        if (edit && wStep === 5 && !panel) spreadShares();
        return;
      case 'weights-equal':
        if (panel === 'weights' && canSetWeights()) weightsEqual();
        return;
      case 'asof':
        panel = panel === 'asof' ? null : 'asof';
        break;
      case 'asof-pick':
        return chooseDate(v);
      case 'asof-live':
        return chooseDate('');
      case 'rd-tab':
        if (panel === 'person' && ['overview', 'accrual', 'history'].includes(v)) {
          rdTab = v;
          paint();
          $('[data-r=rd-tab][data-v=' + v + ']')?.focus({ preventScroll: true });
        }
        return;
      case 'r2-show-date': {
        const d = $('[data-f=oneDay]').value;
        return showWindow(d, d);
      }
      case 'range-show':
        return showWindow($('[data-f=rangeFrom]').value, $('[data-f=rangeTo]').value);
      case 'update':
        return selectUpdate(get()?.id);
      case 'entry-show': {
        const key = updateSession?.base.id || get()?.id;
        updateSession = null;
        rdOpen(key);
        return showWindow(v, v);
      }
      case 'r2-correct':
        return selectUpdate(get()?.id, null, v);
      case 'r2-history':
        return showVersions();
      case 'r2-undo':
        return undoLatest(x, v);
      case 'r2-version':
        return revisionPanel(v);
      case 'r2-file':
        return fileAction('rf-download', v);
      case 'r2-template':
        if (canUpdate(x)) excel(x, true);
        return;
      case 'update-template': {
        const s = updateSession;
        if (!s || !canUpdate(s.base)) return;
        const f =
          frameFor(s.base, s.day) ||
          (s.day < s.base.latestDay
            ? entryFrames(s.base).findLast((f) => f.day < s.day) || entryFrames(s.base)[0]
            : null);
        excel(f ? { ...s.base, ...s.base.epochs[f.epoch] } : s.base, true);
        return;
      }
      case 'update-start':
        return beginUpdate(v);
      case 'r2-resume': {
        const s = updateSession,
          d = s.base.entryDraft;
        Object.assign(s, {
          day: d.day,
          method: d.method,
          mode: d.mode,
          manual: d.manual,
          resume: true,
          choseMode: true,
        });
        return beginUpdate(d.method, true);
      }
      case 'r2-reimport': {
        const s = updateSession;
        if (!await confirmAction('Заменить введённые данные другой таблицей?')) return;
        const clean = await entryStart(s);
        if (s !== updateSession) return;
        clean.importScheme = edit.importScheme;
        s.fileId = s.fileRef = null;
        s.manual = false;
        s.dirty = false;
        edit = clean;
        startFile();
        break;
      }
      case 'r2-draft':
        return saveDraft();
      case 'r2-drop':
        return saveDraft(true);
      case 'update-save':
        return commitUpdate();
      case 'r2-cancel':
        return cancelEntry(true);
      case 'update-back':
        openGrid();
        break;
      case 'rd-filters':
        rdPending = { ...rdFilters };
        panel = 'rd-filters';
        break;
      case 'rd-reset':
        rdFilters = {};
        find = '';
        panel = null;
        paint();
        return;
      case 'rd-unset':
        delete rdFilters[v];
        paint();
        return;
      case 'rd-apply': {
        const lo = $('[data-f=rd-min]'),
          hi = $('[data-f=rd-max]');
        if (!lo.validity.valid || !hi.validity.valid || (lo.value && hi.value && +lo.value > +hi.value))
          throw Error('Проверьте диапазон. Верхняя граница не может быть меньше нижней.');
        const sizeFrom = pupilBound('sizeFrom'),
          sizeTo = pupilBound('sizeTo');
        if (sizeFrom && sizeTo && +sizeFrom > +sizeTo) {
          $('[data-f=rd-sizeTo]').focus();
          throw Error('Для количества учеников значение «До» должно быть не меньше значения «От».');
        }
        rdFilters = { ...rdPending, min: lo.value, max: hi.value, sizeFrom, sizeTo };
        panel = null;
        paint();
        return;
      }
      case 'rf-files':
        if (!fileAdmin()) return;
        filePreview = '';
        panel = a;
        break;
      case 'rf-upload':
        if (fileAdmin() && panel === 'rf-files') $('#rf-upload')?.click();
        return;
      case 'rf-attach':
        return startFromFile(v);
      case 'r2-attach':
        return selectUpdate(v, attachedFile);
      case 'rf-download':
      case 'rf-preview':
        return fileAction(a, v);
      case 'manage':
        return toggleManagement();
      case 'agenda':
        if (!mayBrowseHistory() || edit || panel) return;
        return restoreAgenda({ query: '', status: '', origin: id });
      case 'agenda-entry':
      case 'agenda-edit': {
        if (panel !== 'agenda' || !agenda || !mayBrowseHistory() || !canManageRatings()) return;
        const target = db.items.find(r => r.id === v && r.type === 0 && own(r) && localFields(r).length);
        if (!target || ![1,2,4].includes(lifecycle(target))) return;
        Object.assign(agenda, { key: v, action: a, top: $('.rd-agenda .rd-content')?.scrollTop || 0,
          scroll: $('#rd-agenda-list .tbl')?.scrollTop || 0 });
        if (a === 'agenda-entry') return canUpdate(target) && selectUpdate(v);
        listEditing = 'agenda';
        id = v;
        edit = copy(target);
        startWizard(5, true);
        panel = null;
        paint();
        $('[data-f=fix-mode]')?.focus();
        return;
      }
      case 'show-archive':
        return openArchive(v || '');
      case 'archive-detail':
        return openEdition(+v);
      case 'archive-clear':
        if (panel !== 'archive') return;
        Object.assign(archive, { rating: '', from: '', to: '', kind: '' });
        break;
      case 'archive-back':
        if (panel === 'archive-detail') {
          archive.detail = null;
          panel = 'archive';
          paint();
          $('.r2-archive .rd-content').scrollTop = archive.top;
          if ($('.r2-archive .tbl')) $('.r2-archive .tbl').scrollTop = archive.scroll;
        } else if (panel === 'archive' && archive.fromList) {
          panel = 'rd-list';
          paint();
          focusRatingList(null, null, archive.listTop);
        }
        return;
      case 'rd-list':
        if (!canManageRatings() || edit || panel) return;
        listRemoval = '';
        panel = 'rd-list';
        paint();
        focusRatingList();
        return;
      case 'rd-toggle':
        if (panel === 'rd-list') return toggleRating(v);
        return;
      case 'rd-remove':
      case 'rd-keep':
        if (panel !== 'rd-list' || !manageable('rd-delete').some((r) => r.id === v)) return;
        listRemoval = a === 'rd-remove' ? v : '';
        return redrawRatingList(listRemoval ? 'rd-keep' : 'rd-remove', v);
      case 'rd-entry':
        if (panel !== 'rd-list' || !canManageRatings() || !db.items.some((r) => r.id === v && canUpdate(r)))
          return;
        listRemoval = '';
        return selectUpdate(v);
      case 'rd-target': {
        if (panel !== 'rd-list' || !manageable('rd-edit').some((r) => r.id === v)) return;
        listEditing = 'rd-list';
        listRemoval = '';
        rdReturn = id;
        id = v;
        return act('edit');
      }
      case 'rd-select':
        rdOpen(v);
        break;
      case 'home':
        rdInList = true;
        rdReturn = null;
        rdFilters = {};
        scheduleRefresh();
        clearDay();
        id = panel = pid = null;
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
        rdOpen(v);
        break;
      case 'history':
        hs = 0;
        panel = a;
        break;
      case 'directory':
        if (!admin()) return;
        panel = a;
        dt = 0;
        dq = ds = '';
        if (!v || !$('.drawer')) du = '';
        break;
      case 'fromdir':
        if (!create()) return;
        {
          let pool = dirRows();
          if (!pool.length) throw Error('Выберите участников.');
          rdReturn = id;
          id = null;
          edit = fresh(0);
          edit.chooseSource = true;
          startWizard();
          edit.people = pool;
          panel = null;
        }
        break;
      case 'new':
        if (!create()) return;
        panel = null;
        rdReturn = id;
        id = null;
        edit = fresh(0);
        edit.chooseSource = true;
        startWizard();
        break;
      case 'cancel':
        if (await confirmAction('Выйти без сохранения изменений?')) {
          edit = panel = null;
          if (listEditing === 'agenda') {
            listEditing = false;
            return restoreAgenda(agenda);
          }
          if (listEditing) {
            listEditing = false;
            panel = 'rd-list';
          }
          if (rdReturn) {
            id = rdReturn;
            rdReturn = null;
          }
          scheduleRefresh();
        }
        break;
      case 'close':
        if (panel === 'agenda') {
          agenda = panel = null;
          paint();
          $('[data-r="manage"]')?.focus({ preventScroll: true });
          scheduleRefresh();
          return;
        }
        if (panel === 'rd-list') {
          if (listRemoval) {
            const key = listRemoval;
            listRemoval = '';
            return redrawRatingList('rd-remove', key);
          }
          panel = null;
          paint();
          $('[data-r="manage"]')?.focus({ preventScroll: true });
          scheduleRefresh();
          return;
        }
        if (panel === 'r2-history' || panel === 'r2-version') {
          panel = pid = r2Revision = null;
          paint();
          $('[data-r="r2-history"]')?.focus({ preventScroll: true });
          scheduleRefresh();
          return;
        }
        if (updateSession) return cancelEntry();
        if (panel === 'import' && imp?.direct) {
          id = rdReturn;
          rdReturn = null;
          edit = imp = null;
          panel = 'rf-files';
          break;
        }
        scheduleRefresh();
        panel = work = imp = null;
        break;
      case 'edit':
        edit = copy(x);
        startWizard(x.status ? 1 : Math.min(5, Math.max(1, Number(x.wizardStep) || 1)), !!x.status);
        panel = null;
        break;
      case 'copy':
        if (!create()) return;
        edit = copy(x);
        startWizard(1, true);
        delete edit.wizardStep;
        edit.values = {};
        edit.origins = {};
        delete edit.latestDay;
        delete edit.published;
        delete edit.entryDraft;
        delete edit.lastUpdateKey;
        delete edit.cancelledEntries;
        edit.includeOverall = false;
        delete edit.shareDraft;
        delete edit.allocatedFrom;
        delete edit.membership;
        delete edit.availability;
        delete edit.demo30;
        delete edit.day;
        delete edit.dataPeriod;
        delete edit.entryDay;
        delete edit.frames;
        delete edit.snapshots;
        delete edit.epochs;
        delete edit.captureFrom;
        delete edit.epoch;
        if (edit.schedule?.mode === 'custom')
          edit.schedule.dates = edit.schedule.dates.filter((day) => day >= date());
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
      case 'rd-delete':
        if (panel !== 'rd-list' || listRemoval !== v || !manageable('rd-delete').some((r) => r.id === v)) return;
        marked.clear();
        marked.add(v);
        listRemoval = '';
        panel = a;
        break;
      case 'rd-canceldelete':
        if (panel !== 'rd-delete') return;
        marked.clear();
        panel = 'rd-list';
        break;
      case 'rd-backdelete':
        panel = 'rd-delete';
        break;
      case 'rd-nextdelete':
        if (panel !== 'rd-delete' || !marked.size) return;
        panel = 'rd-confirm';
        break;
      case 'rd-destroy':
      case 'destroy': {
        if (!can('delete')) return;
        const batch = a === 'rd-destroy';
        const single = batch && panel === 'rd-list' && listRemoval && listRemoval === v;
        if (!single && (batch ? panel !== 'rd-confirm' : panel !== 'delete')) return;
        const keys = single ? new Set([v]) : batch ? marked : new Set([x.id]),
          targets = manageable('rd-delete').filter((r) => keys.has(r.id));
        if (!targets.length || targets.length !== keys.size) return;
        const writes = [],
          retired = [...(db.retired || [])],
          remove = [];
        for (const target of targets) {
          const kept = { ...target };
          inheritDates(target, kept, writes);
          if (kept.frames.length && target.type === 0) {
            const { values, history, origins, ...archive } = kept;
            retired.push({ ...archive, status: 3, retiredOn: date() });
          } else remove.push(target.id);
        }
        await store(
          {
            ...db,
            retired,
            items: db.items.filter((t) => !keys.has(t.id)),
            fav: Object.fromEntries(
              Object.entries(db.fav).map(([k, arr]) => [k, arr.filter((i) => !keys.has(i))]),
            ),
          },
          writes,
          remove, null, 'removed',
        );
        marked.clear();
        if (single) {
          listRemoval = '';
          if (keys.has(id)) {
            id = overallId;
            rdFilters = {};
            find = '';
            clearDay();
          }
          redrawRatingList();
          paint();
          return;
        }
        reset();
        break;
      }
      case 'pause':
      case 'resume':
        if (panel === 'actions' && lifecycle(x) === (a === 'pause' ? 1 : 2)) return toggleRating(x.id);
        return;
      case 'finish':
      case 'archive':
      case 'restore': {
        await save(copy(x), { finish: 3, archive: 5, restore: 3 }[a], false);
        break;
      }
      case 'manual':
      case 'file':
      case 'sync':
        edit = copy(x);
        startWizard(4, true);
        panel = null;
        paint();
        return act(a === 'manual' ? 'values' : a === 'file' ? 'import' : 'journal');
      case 'person':
        if (panel !== 'explain' || pid !== v) rdTab = 'overview';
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
        question = 'Посещаемость 60% и успеваемость 40% за учебный год вручную';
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
        if (
          proposal.lostCount &&
          !await confirmAction('Будет удалено значений из формы: ' + proposal.lostCount + '. Применить настройки?')
        )
          return;
        delete proposal.lostCount;
        edit = proposal;
        delete edit.chooseSource;
        startWizard();
        panel = null;
        break;
      case 'zone-order':
        if (!edit || wStep !== 5 || panel || !['asc', 'desc'].includes(v)) return;
        edit.zoneOrder = v;
        return refreshZones('[data-r="zone-order"][data-v="' + v + '"]');
      case 'w-step':
        if (+v <= wReached) return goWizard(+v);
        return;
      case 'w-next':
        return goWizard(wStep + 1);
      case 'w-back':
        return goWizard(wStep - 1);
      case 'w-source':
      case 'add': {
        const wasLocal = !!localFields(edit).length && !edit.chooseSource;
        if (!edit || !['manual', 'excel'].includes(v)) return;
        if (edit.chooseSource) {
          edit.ms = [];
          delete edit.chooseSource;
        }
        const same = edit.ms.filter((m) => sourceOf(m) === v);
        if (a === 'w-source' && same.length) {
          if (
            same.some((m) => m.key !== 'orders' && edit.people.some((p) => edit.values[p.id]?.[m.id] != null)) &&
            !await confirmAction('Убрать источник и его показатели из новых настроек? Сохранённые версии останутся в истории.')
          )
            return;
          if (!await releaseStandard(same)) return;
          edit.ms = edit.ms.filter((m) => sourceOf(m) !== v);
          if (!edit.ms.length) {
            edit.chooseSource = true;
            edit.ms = [manualMetric()];
          }
        } else {
          let n = 1;
          while (edit.ms.some((m) => m.name === 'Показатель ' + n)) n++;
          edit.ms.push(manualMetric('Показатель ' + n, 100, v === 'excel'));
        }
        equal(edit);
        wzSwitch(edit, wasLocal);
        break;
      }
      case 'remove':
        if (edit.ms.length === 1) throw Error('Нужен хотя бы один показатель.');
        {
          const auto = autoWeights(edit),
            wasLocal = !!localFields(edit).length;
          if (!await releaseStandard([edit.ms[+v]])) return;
          edit.ms.splice(+v, 1);
          if (auto || edit.ms.length === 1) equal(edit);
          wzSwitch(edit, wasLocal);
        }
        break;
      case 'equal':
        equal(edit);
        break;
      case 'journal':
      case 'preview':
      case 'save': {
        const y = copy(edit);
        if (!own(y)) return;
        if (a !== 'journal') {
          for (let i = 1; i <= 5; i++) {
            try {
              checkStep(y, i);
            } catch (err) {
              if (wStep !== i) revealStep(i);
              throw err;
            }
          }
        }
        busy = true;
        const el = a === 'preview' ? $('[data-r=w-next]') : $('[data-r=' + a + ']');
        if (el) el.disabled = true;
        try {
          await deferred();
          if (!edit || edit.id !== y.id || !own(y)) return;
          if (!localFields(y).length) refresh(y);
          else y.source = origin(y);
          if (a === 'save') {
            delete y.wizardStep;
            delete y.carriedValues;
            delete y.entryDay;
            delete y.chooseSource;
            await save(y, y.status === 2 ? 2 : 1);
          } else if (a === 'preview') {
            panel = null;
            // Do not replace the live edit model with stale values during review.
            if (!localFields(y).length) edit = y;
            wStep = wReached = 6;
          } else edit = y;
        } finally {
          busy = false;
          if (el) el.disabled = false;
        }
        break;
      }
      case 'draft':
        if (edit.chooseSource && wReached > 2) throw Error('Выберите источник перед сохранением черновика.');
        if (!edit.title.trim()) {
          if (wStep !== 1) revealStep(1);
          throw Error('Введите название для черновика.');
        }
        await save({ ...copy(edit), wizardStep: Math.min(wStep, 5) }, 0);
        break;
      default:
        panel = a;
    }
    paint();
    if (edit && !panel && ['preview', 'new', 'edit', 'fromdir', 'copy', 'applyai'].includes(a)) {
      window.scrollTo(0, 0);
      $('#wz-heading')?.focus({ preventScroll: true });
    } else if (!panel && !['equal', 'add', 'remove', 'fav', 'journal', 'close'].includes(a)) window.scrollTo(0, 0);
  }
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('#rr [data-r=manage]')) toggleManagement(false);
    if (ev.target.matches?.('#rr .shade')) {
      act('close').catch(error);
      return;
    }
    let el = ev.target.closest('#rr [data-r]');
    if (!el) return;
    if (el.dataset.r === 'rd-columns') return;
    if (el.dataset.r === 'rd-columns-all') return changeColumns();
    if (el.dataset.r === 'sort') {
      if (db && !busy) sortRows(el);
      return;
    }
    act(el.dataset.r, el.dataset.v).catch(error);
  });
  document.addEventListener('keydown', (ev) => {
    if (!document.querySelector('#rr') || document.querySelector('.r2-confirm[open]')) return;
    if (
      ev.key === 'Enter' &&
      edit &&
      !panel &&
      ev.target.matches('#rr .wz input[data-f=title],#rr .wz input[data-f=desc]')
    ) {
      ev.preventDefault();
      act('w-next').catch(error);
      return;
    }
    if (ev.key === 'Enter' && ev.target.dataset.f === 'fix-date') {
      ev.preventDefault();
      act('fix-add').catch(error);
      return;
    }
    if (panel === 'weights' && ev.key === 'Enter' && ev.target.dataset.f === 'weight-value') {
      ev.preventDefault();
      act('weights-save').catch(error);
      return;
    }
    if (panel === 'rd-filters' && ev.key === 'Enter' && ev.target.matches('input')) {
      ev.preventDefault();
      act('rd-apply').catch(error);
      return;
    }
    if (ev.key === 'Escape' && document.querySelector('#rr #rd-actions:not([hidden])')) {
      toggleManagement(false);
      document.querySelector('#rr [data-r=manage]').focus();
      return;
    }
    if (ev.key === 'Tab' && panel) {
      const dialog = $('.drawer');
      if (dialog) {
        const focusable = [...dialog.querySelectorAll('button:not(:disabled),summary,input:not(:disabled),select:not(:disabled),textarea,[tabindex="0"]')].filter(
          (el) => el.getClientRects().length,
        );
        const first = focusable[0],
          last = focusable.at(-1);
        if (
          first &&
          ((ev.shiftKey &&
            (ev.target === first || ev.target.id === 'r2-history-heading' || ev.target.id === 'rd-list-title' || ev.target.id === 'rd-agenda-title')) ||
            (!ev.shiftKey && ev.target === last))
        ) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        }
      }
    }
    if (ev.key === 'Escape' && panel) act(panel === 'archive-detail' ? 'archive-back' : 'close').catch(error);
    if (ev.key === 'Enter' && ev.target.matches('#rr tr[data-r], #rr .rd-list-row[data-r]')) ev.target.click();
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
  document.addEventListener('input', async (ev) => {
    let el = ev.target,
      k = el.dataset.f;
    if (!k || !el.closest('#rr') || busy) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    try {
      if (panel === 'agenda' && ['agenda-query','agenda-status'].includes(k)) {
        agenda[k.slice(7)] = v;
        $('#rd-agenda-list').innerHTML = agendaList();
        return;
      }
      if (panel === 'archive' && ['archive-rating','archive-kind','archive-from','archive-to'].includes(k)) {
        archive[k.slice(8)] = v;
        $('#archive-table').innerHTML = historyList();
        return;
      }
      if (k === 'rd-column' && el.closest('#rd-columns-popup')) return changeColumns(el);
      if (panel === 'update' && k === 'r2-mode') {
        updateSession.mode = v;
        updateSession.choseMode = true;
        $('#r2-mode-help').textContent = modeHelp(updateSession);
        const repeat = $('#r2-repeat');
        if (repeat) repeat.hidden = v !== 'partial' || !!frameFor(updateSession.base, updateSession.day);
        return;
      }
      if (panel === 'update-review' && k === 'r2-reason') {
        updateSession.reason = v;
        return;
      }
      if (panel === 'update' && k === 'entryDay') {
        updateSession.day = v;
        updateSession.choseMode = false;
        updateSession.mode = defaultMode(updateSession.base, v);
        $('#r2-existing').innerHTML = updateOptions(updateSession);
        const repeat = $('#r2-repeat');
        if (repeat) repeat.hidden = updateSession.mode !== 'partial' || !!frameFor(updateSession.base, v);
        return;
      }
      if (panel === 'import' && k === 'source-table' && fileAdmin()) {
        imp.savedId = imp.book = imp.rows = imp.blob = imp.request = null;
        if (!v) return paint();
        paint();
        fileAction('rf-use', v).catch(error);
        return;
      }
      if (panel === 'import' && k === 'source-type' && imp.direct && fileAdmin()) {
        edit.type = +v;
        edit.people = [];
        try {
          fdSheet();
        } finally {
          paint();
        }
        return;
      }
      if (panel === 'rd-delete' && k.startsWith('mark-')) {
        const key = k.slice(5);
        if (!manageable('rd-delete').some((r) => r.id === key)) return;
        if (v) marked.add(key);
        else marked.delete(key);
        const b = $('[data-r=rd-nextdelete]');
        b.disabled = !marked.size;
        b.textContent = 'Удалить (' + marked.size + ')';
        return;
      }
      if (panel === 'rf-files' && k.startsWith('rf-')) return filterFiles();
      if (panel === 'rd-filters' && k.startsWith('rd-')) {
        rdPending[k.slice(3)] = v;
        $('#rerror')?.replaceChildren();
        return;
      }
      if (!panel && !edit && k === 'rd-month') {
        if (v === 'one-day') {
          panel = 'r2-date';
          paint();
          return;
        }
        if (v === 'range') {
          panel = 'range';
          paint();
          return;
        }
        if (v === 'chosen') return;
        if (v.length === 10) return showWindow(v, v);
        chooseDate(v);
        return;
      }
      if (!panel && !edit && k === 'rd-rating') {
        act('rd-select', v).catch(error);
        return;
      }
      if (!panel && !edit && k === 'rd-kind-list') {
        filter.type = +v;
        paint();
        return;
      }
      if (panel === 'weights' && k === 'weight-enabled') {
        const number = el.closest('.rw-row').querySelector('[data-f="weight-value"]');
        number.disabled = !v;
        if (v) number.focus();
        return weightsRecalc();
      }
      if (panel === 'weights' && k === 'weight-value') return weightsRecalc();
      if (panel === 'people') return pickerInput(k, v, el);
      if (panel === 'values') return gridInput(k, v, el);
      if (panel === 'import') return dataInput(k, v, el);
      if (panel === 'directory') {
        if (k === 'dquery') dq = v;
        else if (k === 'du') {
          du = v;
          ds = '';
        } else if (k === 'ds') ds = v;
        return repaintInput(k, el);
      }
      if (panel === 'history' && k === 'hs') {
        hs = +v;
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
        return repaintInput(k, el);
      }
      if (!edit) {
        filter[k] = v;
        return repaintInput(k, el);
      }
      const notice = $('#wz-error');
      if (notice?.firstChild) notice.replaceChildren();
      if (k === 'validDays') {
        edit.validDays = !v && !el.validity.badInput ? null : el.valueAsNumber;
        el.setAttribute('aria-invalid', String(!el.validity.valid));
        return;
      }
      if (k === 'pr-weight') return shareInput(el);
      if (['includeOverall','normMetric','normValue'].includes(k)) return standardInput(k, v, el);
      if (k === 'zoneBasis') {
        alignZones(edit, v);
        return refreshZones('[data-f="zoneBasis"]');
      }
      if (k === 'zoneCount') {
        alignZones(edit, edit.zoneBasis, +v);
        return refreshZones('[data-f="zoneCount"]');
      }
      if (el.hasAttribute('data-cut')) return changeZoneBound(el);
      if (k.startsWith('fix-')) return scheduleInput(k, v, el);
      let match = k.match(/^m(\d+)(\w+)$/);
      if (match) {
        let m = edit.ms[match[1]],
          key = match[2];
        if (key === 'key' || key === 'kind') return;
        if (key === 'unit') {
          if (m.key !== 'orders' && wzUnits.some(([u]) => u === v)) {
            const changedUnit = m.unit !== v;
            wzUnit(m, v);
            if (changedUnit && metricZones(edit) && zoneProblem(edit)) {
              alignZones(edit, 'metric', limits(edit).length + 1);
            }
            m.explicitUnit = true;
            const block = $('#wz-scale-' + match[1]);
            if (block) block.outerHTML = wzScale(m, +match[1]);
          }
          return;
        }
        if (key === 'dir') {
          m.dir = +v;
          return paint();
        }
        if (key !== 'name' && key !== 'w') return;
        m[key] = key === 'name' ? v : v === '' ? NaN : +v;
        let s = round(edit.ms.reduce((sum, z) => sum + z.w, 0)),
          out = $('#rsum');
        if (!out) return;
        out.textContent = 'Итого ' + num(s) + '%';
        out.className = s === 100 ? 'good' : 'bad';
        return;
      }
      if (k === 'type') {
        if (
          (id ||
            wReached > 1 ||
            edit.selection ||
            edit.ms.length > 1 ||
            Object.keys(edit.values).length ||
            calculated(edit.ms[0])) &&
          !await confirmAction('При смене типа нужно заново выбрать участников и показатели. Продолжить?')
        )
          return paint();
        wReached = 1;
        let d = fresh(+v);
        Object.assign(edit, {
          type: +v,
          people: d.people,
          subject: d.subject,
          dynamic: false,
          selection: null,
          origins: {},
          pendingFiles: [],
          values: {},
          ms: d.ms,
          source: '',
          dataPeriod: null,
        });
        return paint();
      }
      if (k === 'period' && edit.period === 'Свой период') customDates.set(edit, [edit.start, edit.end]);
      edit[k] = v;
      if (['start', 'publishFrom', 'publishTo'].includes(k)) refreshScheduleUI();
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
    // The prototype's module selector also opens this view without a sidebar click.
    if (activeUser !== me().id || (!edit && !document.querySelector('#rr'))) {
      reset();
      activeUser = me().id;
    }
    scheduleRefresh();
    return render();
  };
  document.addEventListener(
    'click',
    (ev) => {
      if (ev.target.closest('[data-view="rankings"]')) reset();
    },
    true,
  );
})();
