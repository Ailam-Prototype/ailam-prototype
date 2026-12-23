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
    now = () => new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }),
    types = ['Школы', 'Классы', 'Ученики', 'Учителя', 'Директора', 'Свой список'],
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
  const sourceNames = { orders: 'Айлам / Поручения', manual: 'Ручной ввод', excel: 'Импорт из таблицы' };
  const orderMeasures = {
    done: ['Исполнено поручений', 'Количество принятых результатов.', 1, 10],
    hours: [
      'Среднее время исполнения, ч',
      'Среднее число часов от назначения до сдачи принятого результата. Если сдача не зафиксирована, учитывается время приёмки.',
      -1,
      168,
    ],
    share: ['Доля исполненных, %', 'Принятые результаты в процентах от всех назначенных поручений.', 1, 100],
    ontime: [
      'Исполнено в срок, %',
      'Доля сданных вовремя среди принятых поручений с известными сроком и временем исполнения.',
      1,
      100,
    ],
    late: [
      'Просрочено поручений',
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
    const k = countRule(m);
    return k === 'average'
      ? v < 0
      : k === 'students'
        ? !Number.isSafeInteger(v) || v < 1
        : k === 'grades'
          ? !Number.isSafeInteger(v) || v < 0
          : false;
  }
  function dataError(m, v) {
    if (v == null) return false;
    return countError(m, v) || !Number.isFinite(v) || (!isRaw(m) && (v < m.min || v > inputMax(m)));
  }
  const entryLabel = (m) =>
    inputTitle(m) + (isRaw(m) || averageGrades(m.name) ? '' : ' · ' + m.min + '…' + inputMax(m));
  const inputError = (m) =>
    countRule(m) === 'students'
      ? 'Число учеников должно быть целым и больше нуля.'
      : countRule(m) === 'grades'
        ? 'Введите целое число оценок от нуля в пределах шкалы.'
        : countRule(m) === 'average'
          ? 'Укажите неотрицательное среднее в пределах шкалы.'
          : isRaw(m)
            ? 'Укажите числовое значение.'
            : 'Требуется число от ' + m.min + ' до ' + inputMax(m) + '.';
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
    if (!calculated(m)) return averageGrades(m.name) ? 'ready' : '';
    if (m.method !== 'per' || multiplier(m) !== 1 || !m.args?.[0] || m.args[0].key === 'orders') return '';
    return (gradeColumn(m.name) === 'grades' || averageGrades(m.name)) &&
      gradeColumn(m.args[0].name) === 'students'
      ? 'totals'
      : '';
  }
  const inputTitle = (m) => (m.method === 'per' && averageGrades(m.name) ? 'Количество оценок' : m.name);
  // Switching between totals and ready averages must not reinterpret entered values.
  const gradeAlternates = new Map(),
    calculationOpen = new Set();
  function switchGradeInputs(x, index, target) {
    const m = x.ms[index],
      current = m && gradeInputMode(x, m);
    if (!current || target === current || !['ready', 'totals'].includes(target)) return;
    const excel = sourceOf(m) === 'excel';
    let alternate = gradeAlternates.get(m.id);
    if (!alternate || gradeInputMode(x, alternate) !== target) {
      if (target === 'ready') {
        alternate = { ...manualMetric('Оценок на ученика', m.w, excel), readyAverage: true };
      } else {
        const pupils = argumentsOf(m)
          .concat(x.ms.filter((other) => other !== m).flatMap(argumentsOf))
          .find((f) => gradeColumn(f.name) === 'students' && f.key !== 'orders');
        alternate = gradeRatio([
          manualMetric('Количество оценок', m.w, excel),
          pupils || manualMetric('Количество учеников', 0, excel),
        ]);
        if (pupils) alternate.args = [pupils];
      }
    }
    alternate.w = m.w;
    alternate.dir = m.dir;
    gradeAlternates.delete(m.id);
    gradeAlternates.set(alternate.id, m);
    if (wExpanded.has(m.id)) wExpanded.set(alternate.id, wExpanded.get(m.id));
    x.ms[index] = alternate;
    x.source = origin(x);
    paint();
    $('[data-r="grade-mode"][data-v="' + index + ':' + target + '"]')?.focus({ preventScroll: true });
  }
  function setCalculation(x, m, i, value) {
    if (value === 'grade-ready' || value === 'grade-totals') return switchGradeInputs(x, i, value.slice(6));
    if (value === 'per' && gradeInputMode(x, m) === 'ready') return switchGradeInputs(x, i, 'totals');
    const before = gradeInputMode(x, m);
    if (before === 'totals' && value === 'absolute' && averageGrades(m.name)) m.name = 'Количество оценок';
    changeMethod(x, m, value);
    if (before === 'totals' && value === 'absolute') {
      for (const p of x.people) {
        const raw = x.values[p.id]?.[m.id];
        if (raw != null) m.max = Math.max(m.max, raw);
      }
    }
    if (value === 'per' && gradeInputMode(x, m) === 'totals' && !m.output?.trim()) m.output = 'Оценок на ученика';
    if (gradeInputMode(x, m)) calculationOpen.delete(m.id);
    paint();
  }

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
  function gradePair(ms) {
    const a = ms.find((m) => !calculated(m) && gradeColumn(m.name) === 'grades'),
      b = ms.find((m) => !calculated(m) && gradeColumn(m.name) === 'students');
    return a && b ? [a, b] : null;
  }
  function gradeRatio(pair) {
    const [a, b] = pair;
    return {
      ...a,
      method: 'per',
      unit: 1,
      args: [{ ...b, aux: true, w: 0 }],
      output: 'Оценок на ученика',
      w: round(a.w + b.w),
      min: 0,
      max: 100,
      dir: 1,
      fixed: false,
    };
  }
  function gradePreset(x) {
    const items = gradePair(x.ms);
    if (items) {
      const metric = gradeRatio(items);
      x.ms = x.ms.flatMap((m) => (m === items[0] ? [metric] : m === items[1] ? [] : [m]));
    } else {
      const single = x.ms.length === 1 ? x.ms[0] : null;
      const keep = single && !calculated(single) && gradeColumn(single.name) === 'grades';
      const empty =
        single && !calculated(single) && !x.people.some((p) => x.values[p.id]?.[single.id] != null) && !x.status;
      if (x.ms.some((m) => m.output === 'Оценок на ученика')) return;
      const a = keep ? single : manualMetric('Количество оценок', 100);
      const b = manualMetric('Количество учеников', 0);
      const metric = gradeRatio([a, b]);
      if (empty || keep) x.ms = [metric];
      else {
        if (!confirm('Добавить оценки на ученика и распределить вес поровну между всеми показателями?')) return;
        x.ms.push(metric);
        equal(x);
      }
    }
    x.title = x.title || 'Школы · оценки на ученика';
    x.source = origin(x);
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
        times = rows.filter((r) => r.hours != null),
        dated = count((r) => r.ontime != null);
      result.set(id, {
        assigned: rows.length,
        done,
        share: round((done * 100) / rows.length),
        hours: times.length ? round(times.reduce((sum, r) => sum + r.hours, 0) / times.length) : null,
        ontime: dated ? round((100 * count((r) => r.ontime)) / dated) : null,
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
      ms: [supportedOrders(t) ? orderMetric() : manualMetric()],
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
    page = 0,
    sorts = {},
    hpage = 0,
    hs = 0,
    busy = false,
    loadError = '',
    storage,
    booting = false,
    changed = false;
  // Calendar days are Moscow civil dates. UTC arithmetic here only advances ISO calendar labels.
  const dayAfter = (d) => A.plus(d, 1);
  function nextFix(x, from = date()) {
    const first = x.publishFrom || x.start || from;
    const start = from < first ? first : from;
    const rule = x.schedule || { mode: 'daily' };
    let day = start;
    if (rule.mode === 'weekly') {
      const offset = (7 - new Date(start + 'T00:00:00Z').getUTCDay()) % 7;
      day = A.plus(start, offset);
    } else if (rule.mode === 'monthly') {
      const [y, m] = start.split('-').map(Number);
      day = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    } else if (rule.mode === 'custom') {
      day = rule.dates.find((d) => d >= start) || '';
    }
    return x.publishTo && day > x.publishTo ? '' : day;
  }
  function dueDates(x, today) {
    if (![1, 4].includes(x.status) || !x.captureFrom || x.captureFrom >= today) return [];
    let start = x.captureFrom;
    const last = x.frames?.at(-1)?.day;
    if (last && last >= start) start = dayAfter(last);
    if (x.schedule?.mode === 'custom') {
      const first = x.publishFrom || x.start || start;
      return x.schedule.dates.filter(
        (d) => d >= start && d >= first && d < today && (!x.publishTo || d <= x.publishTo),
      );
    }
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
    calc(base).forEach((p, i) => {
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
  function inheritDates(old, next, writes, today = date()) {
    next.frames = old?.frames?.slice() || [];
    next.epochs = old?.epochs?.slice() || [];
    next.epoch = old?.epoch;
    next.captureFrom = today;
    if (!old) return;
    let days = dueDates(old, today);
    if (!days.length) return;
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
        fill(frozen, day, facts);
        if (frozen.ms.some(calculated)) delete next.epoch;
        frozen.source = old.source;
      }
      saveFrame(next, frozen, day, writes, example ? 'demo' : 'close');
      prevStop = stop;
    }
  }
  // Existing user rankings have no proven day-end state before the upgrade.
  // Provide examples only for the unmodified synthetic sample data.
  function initDates(data, store) {
    let dirty = false;
    const today = date();
    for (const x of data.items) {
      if (x.captureFrom) continue;
      dirty = true;
      x.schedule ??= { mode: 'daily', dates: [] };
      x.captureFrom = today;
      x.frames = [];
      x.epochs = [];
      if (!/^demo[0-5]$/.test(x.id) || x.status !== 1 || x.source !== 'Пример · демонстрационные данные') continue;
      const writes = [],
        y = { ...x, values: copy(x.values) };
      for (let n = 3; n >= 1; n--) {
        const d = A.plus(today, -n);
        if (d < x.start) continue;
        fillSample(y, d);
        y.source = x.source;
        saveFrame(x, y, d, writes, 'demo');
      }
      for (const { buffer, key } of writes) store.add(buffer, key);
    }
    return dirty;
  }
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
          ok({ ...dateMeta(live, meta), _rows: rows, _frame: frame, at: 'На ' + pretty(frame.day) });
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
  let asofDay = '',
    dateView = null;
  function clearDay() {
    sorts = {};
    asofDay = '';
    dateView = null;
  }
  function viewAt(live) {
    if (!live || edit) return live;
    if (dateView?.live === live && dateView.day === asofDay && dateView.actor === me().id) return dateView.result;
    let frames = accessibleFrames(live);
    if (asofDay) frames = monthlyFrames(frames);
    let pos = asofDay ? frames.findIndex((f) => f.day === asofDay) : frames.length;
    if (pos < 0) {
      const month = monthKey(asofDay);
      pos = frames.findIndex((f) => monthKey(f.day) === month);
      if (pos < 0 && live.type === 0 && live.status) {
        const result = { ...live, _frame: { day: asofDay, kind: 'missing' }, _rows: [], _base: null };
        dateView = { live, day: asofDay, actor: me().id, frames, result };
        return result;
      }
      if (pos < 0) {
        asofDay = '';
        pos = frames.length;
      } else asofDay = frames[pos].day;
      panel = pid = null;
    }
    const frame = frames[pos];
    const final =
      !frame &&
      [3, 5].includes(lifecycle(live)) &&
      frames.length > 0 &&
      (frames.at(-1).kind === 'finish' || frames.at(-1).day === live.publishTo);
    const prior = frames[pos - (final ? 2 : 1)];
    const state = (dateView = { live, day: asofDay, actor: me().id, frames, result: null });
    if (!frame && !prior) return (state.result = liveResults(live));
    const primary = frame ? readFrame(live, frame) : Promise.resolve({ ...liveResults(live) });
    Promise.all([primary, prior ? readFrame(live, prior) : null])
      .then(([x, prev]) => {
        if (dateView !== state || state.actor !== me()?.id) return;
        if (prev && x._overall) {
          const signature = componentSignature;
          const ids = (a) =>
            a._rows
              .filter((p) => p.place)
              .map((p) => p.id)
              .sort()
              .join('|');
          if (signature(x) !== signature(prev) || ids(x) !== ids(prev)) {
            x._incomparable = true;
            prev = null;
          }
        }
        if (prev && x.type === prev.type) {
          // Never expose a previously hidden row through a delta or an explanation.
          x._base = { ...prev, byId: new Map(shown(prev).map((p) => [p.id, p])) };
        }
        state.result = x;
        paint();
      })
      .catch((err) => {
        if (dateView !== state) return;
        state.problem = err.message;
        paint();
      });
    return null;
  }

  const fixModes = [
    ['daily', 'В конце каждого дня'],
    ['weekly', 'В конце недели (воскресенье)'],
    ['monthly', 'В последний день месяца'],
    ['custom', 'Произвольные даты'],
  ];
  function fixStart(x) {
    const first = x.publishFrom || x.start || '';
    return first > date() ? first : date();
  }
  function fixIssue(x, day) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      return 'Укажите дату фиксации.';
    if (day < fixStart(x)) return 'Выберите дату не раньше ' + pretty(fixStart(x)) + '.';
    if (x.publishTo && day > x.publishTo) return 'Выберите дату не позже ' + pretty(x.publishTo) + '.';
    return '';
  }
  function validateSchedule(x, old) {
    const mode = x.schedule?.mode || 'daily';
    if (!fixModes.some(([key]) => key === mode)) throw Error('Выберите расписание фиксации.');
    const dates = mode === 'custom' ? [...(x.schedule?.dates || [])].sort() : [];
    if (mode === 'custom' && !dates.length) throw Error('Добавьте хотя бы одну дату фиксации.');
    if (new Set(dates).size !== dates.length) throw Error('Удалите повторяющиеся даты фиксации.');
    const kept = new Set(old?.status && old.schedule?.mode === 'custom' ? old.schedule.dates : []);
    for (const day of dates) {
      if (day < date() && kept.has(day)) continue;
      const issue = fixIssue(x, day);
      if (issue) throw Error('Фиксация на ' + pretty(day) + '. ' + issue);
    }
    x.schedule = { mode, dates };
  }
  function scheduleUI(x) {
    const schedule = x.schedule || { mode: 'daily', dates: [] };
    const custom = schedule.mode === 'custom';
    const dates = schedule.dates || [];
    const next = custom && !dates.length ? '' : nextFix({ ...x, schedule });
    const add =
      custom &&
      '<div class="rr-fix-add">' +
        input(
          'fix-date',
          '',
          'type="date" aria-label="Дата фиксации" min="' +
            e(fixStart(x)) +
            '"' +
            (x.publishTo ? ' max="' + e(x.publishTo) + '"' : ''),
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
              '" title="Убрать дату">×</button></span>'
            );
          })
          .join('') +
        '</div>';
    return (
      '<div class="rr-fix-card">' +
      card(
        '<h3>Фиксация результатов</h3>',
        field('Когда сохранять рейтинг', sel('fix-mode', fixModes, schedule.mode)),
        add,
        list,
        '<div class="rr-fix-note" aria-live="polite">' +
          (next
            ? '<b>Ближайшая фиксация — ' + e(pretty(next)) + '</b>'
            : sm(
                custom && !dates.length
                  ? 'Добавьте одну или несколько дат.'
                  : 'В периоде показа нет предстоящих дат фиксации.',
              )) +
          sm(
            'Рейтинг фиксируется в конце дня по Москве. Пропущенные даты появятся, когда автор снова откроет модуль в этом браузере.',
          ) +
          '</div>',
      ) +
      '</div>'
    );
  }
  function refreshScheduleUI() {
    const block = $('.rr-fix-card');
    if (block && edit) block.outerHTML = scheduleUI(edit);
  }
  function scheduleInput(k, v, el) {
    if (k === 'fix-mode') {
      edit.schedule = { mode: v, dates: edit.schedule?.dates || [] };
      refreshScheduleUI();
      $('[data-f=fix-mode]')?.focus({ preventScroll: true });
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
  // Fill gaps only in the original sample period, before its first captured date.
  // Never synthesize user-entered spreadsheets, dates or results for user-created ratings.
  function exampleMonths(data, store) {
    if (data.exampleMonths) return false;
    data.exampleMonths = true;
    const today = date();
    for (const x of data.items) {
      if (x.type !== 0 || x.owner !== 'rankadmin' || x.status !== 1 || x.dataPeriod || !x.start) continue;
      const orders =
        x.id === schoolOrdersId &&
        x.ms.length === 2 &&
        x.ms[0].kind === 'done' &&
        x.ms[1].kind === 'share' &&
        x.ms.every((m) => m.key === 'orders') &&
        x.ms[0].w === 60 &&
        x.ms[1].w === 40;
      const demo =
        ['demo0', 'demo5'].includes(x.id) &&
        x.source === 'Пример · демонстрационные данные' &&
        x.ms.every((m) => m.sampleKey);
      if (!orders && !demo) continue;
      const stop = [today, x.captureFrom, x.frames[0]?.day].filter(Boolean).sort()[0];
      const dates = [];
      for (let d = x.start; d < stop && dates.length < 24; ) {
        const y = +d.slice(0, 4),
          m = +d.slice(5, 7);
        const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
        if (end >= stop || (x.end && end > x.end)) break;
        dates.push(end);
        d = dayAfter(end);
      }
      const yesterday = A.plus(today, -1);
      if (
        orders &&
        yesterday >= x.start &&
        yesterday < stop &&
        yesterday !== dates.at(-1) &&
        (!x.end || yesterday <= x.end)
      )
        dates.push(yesterday);
      if (!dates.length) continue;
      const bucket = { id: x.id, epochs: x.epochs.slice(), frames: [] },
        writes = [];
      const facts = orders ? buildOrderFacts() : null;
      for (const day of dates) {
        const sample = { ...x, ms: copy(x.ms), values: {} };
        if (orders) fill(sample, day, facts);
        else fillSample(sample, day);
        const hasOrders = orders && sample.people.some((p) => sample.values[p.id]?.[sample.ms[0].id] != null);
        delete bucket.epoch;
        saveFrame(bucket, sample, day, writes, orders ? (hasOrders ? 'orders' : 'no-orders') : 'demo');
      }
      x.frames = bucket.frames.concat(x.frames);
      x.epochs = bucket.epochs;
      for (const { key, buffer } of writes) store.add(buffer, key);
    }
    return true;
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
    const selected = monthKey(x._frame?.day || '');
    const current = [3, 5].includes(lifecycle(x))
      ? 'Итоговый рейтинг'
      : lifecycle(x) === 2
        ? 'До паузы'
        : 'Сегодня, ' + pretty(date());
    const options = schoolMonths(dateView?.frames || [])
      .map(
        ([month, day]) =>
          '<option value="' +
          e(month) +
          '"' +
          (selected === month ? ' selected' : '') +
          ' title="' +
          (day ? 'На ' + pretty(day) : 'Нет сохранённых данных') +
          '">' +
          e(month.slice(0, 4) === date().slice(0, 4) ? monthText(month).split(' ')[0] : monthText(month)) +
          '</option>',
      )
      .join('');
    return (
      '<label class="rd-period">' +
      calendarIcon +
      '<select aria-label="Период рейтинга" data-f="rd-month"><option value="">' +
      e(current) +
      '</option>' +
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
                  '<b>' + e(monthText(f.day)) + '</b>' + sm(pretty(f.day)) + (selected ? '<span>✓</span>' : ''),
                  'rr-date-item' + (selected ? ' chosen' : ''),
                  f.day,
                );
              })
              .join('') +
            '</div>' +
            sm('Для каждого месяца показана последняя доступная дата.')
          : sm('Месяцы появятся после первой фиксации рейтинга.')) +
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
    if (day && day.length === 7 && x.type === 0) {
      const match = schoolMonths(accessibleFrames(x)).find(([month]) => month === day);
      if (!match) throw Error('Этот месяц недоступен.');
      day = match[1] || day;
    } else if (day && !accessibleFrames(x).some((f) => f.day === day)) throw Error('Эта дата недоступна.');
    asofDay = day;
    rdFilters = {};
    dateView = null;
    panel = pid = null;
    page = 0;
    find = '';
    paint();
  }
  function dateBanner(x) {
    const frame = x._frame;
    if (!frame) return '';
    const label =
      frame.kind === 'missing'
        ? monthText(frame.day) + ' · Нет сохранённых данных'
        : (frame.kind === 'demo'
            ? 'Демоданные'
            : frame.kind === 'no-orders'
              ? 'Поручений за этот период пока не было'
              : frame.kind === 'orders'
                ? 'По истории поручений'
                : frame.kind === 'overall'
                  ? 'По сохранённым рейтингам'
                  : frame.kind === 'finish'
                    ? 'На момент завершения'
                    : 'Последняя фиксация') +
          ' · ' +
          pretty(frame.day);
    return (
      '<div class="rr-frozen">' +
      pair(
        '<span>' + e(label) + ' · Только просмотр</span>',
        btn('asof-live', [3, 5].includes(lifecycle(x)) ? 'К итоговому рейтингу' : 'Сегодня'),
      ) +
      '</div>'
    );
  }

  // Computed views never enter the list of source ratings.
  const overallId = 'overall';
  const overallTitle = 'Общий рейтинг';
  const common = (r) => r.type === 0 && r.org === 'ministry' && r.vis === 'Все участники';
  const activeSchools = () => db.items.filter((r) => common(r) && lifecycle(r) === 1);
  function coverage(ratings, weights = weightBook(date())) {
    let ids;
    for (const r of ratings) {
      if ((weights[r.id] ?? 1) <= 0) continue;
      const available = new Set(
        calc(liveResults(r))
          .filter((p) => p.place && p.vals.some(Number.isFinite))
          .map((p) => p.id),
      );
      ids = ids ? new Set([...ids].filter((k) => available.has(k))) : available;
    }
    return ids?.size || 0;
  }
  function previewCoverage(x) {
    if (x.type !== 0) return '';
    if (!common(x))
      return sm('Отдельный рейтинг. В общий входят только рейтинги министерства с видимостью «Все участники».');
    if ((x.publishFrom || x.start) > date())
      return sm('Включение в общий рейтинг проверяется на дату публикации.');
    const n = coverage([...activeSchools().filter((r) => r.id !== x.id), x]);
    return n
      ? sm('В общем рейтинге с результатом после публикации — ' + n + ' школ.')
      : info(
          'Нет общих результатов. Рейтинг сохранится отдельно с нулевым весом. Изменить вес можно в разделе «Веса».',
        );
  }
  const canSetWeights = () => me().id === 'rankadmin' && can('edit');
  const canSeeWeights = () => leader() && !schools.includes(me().org);
  const weightBook = (day) => (db.schoolWeights || []).findLast((entry) => entry.day <= day)?.values || {};
  function weightedSchools(ratings, day) {
    const saved = weightBook(day);
    return ratings.map((r) => ({ id: r.id, title: r.title, weight: saved[r.id] ?? 1 }));
  }
  let weightRows = null;
  async function commitWeights() {
    if (!canSetWeights() || panel !== 'weights' || !weightRows || asofDay) return;
    const numbers = weightsRead();
    const available = activeSchools().map((r) => r.id);
    if (
      numbers.length !== weightRows.length ||
      available.length !== numbers.length ||
      weightRows.some((r) => !available.includes(r.id))
    )
      throw Error('Список рейтингов изменился. Откройте настройки заново.');
    const day = date(),
      values = { ...weightBook(day) };
    weightRows.forEach((r, j) => {
      values[r.id] = numbers[j];
    });
    if (!coverage(activeSchools(), values))
      throw Error('Нет школ с результатами по всем выбранным рейтингам. Проверьте веса.');
    const history = (db.schoolWeights || []).filter((rule) => rule.day < day);
    history.push({ day, values });
    busy = true;
    try {
      await store({ ...db, schoolWeights: history });
      weightRows = null;
      panel = pid = null;
      page = 0;
      dateView = null;
      paint();
      toast('Веса сохранены. Общий рейтинг пересчитан.');
    } finally {
      busy = false;
    }
  }
  function overallColumns(sources, day) {
    const included = weightedSchools(sources, day).filter((x) => x.weight > 0);
    const total = included.reduce((sum, r) => sum + r.weight, 0);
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
  function overallResult(sources, day, frame) {
    const ms = overallColumns(sources, day);
    const included = new Set(ms.map((m) => m.id));
    const input = sources.filter((r) => included.has(r.id));
    const participants = new Map(),
      allowed = new Set(),
      restricted = new Set();
    const indexes = input.map((r) => {
      const all = calc(r),
        view = shown({ ...r, _rows: all });
      const visibleIds = new Set(view.map((p) => p.id));
      for (const row of r.people) {
        participants.set(row.id, row);
        if (visibleIds.has(row.id)) allowed.add(row.id);
        else restricted.add(row.id);
      }
      return new Map(all.map((p) => [p.id, p.score]));
    });
    for (const key of restricted) allowed.delete(key);
    const roster = [...participants.values()];
    const sum = ms.reduce((n, m) => n + m.factor, 0);
    const rows = roster.map((p) => {
      const vals = indexes.map((index) => index.get(p.id) ?? null);
      // Round the accumulated contribution, not each component of the final score.
      let points = 0;
      const part = vals.map((v, j) => {
        if (v == null) return null;
        const before = round(points / sum);
        points += v * ms[j].factor;
        return round(round(points / sum) - before);
      });
      return { ...p, vals, part, score: vals.includes(null) ? null : round(points / sum) };
    });
    const dates = input.map((x) => x._frame?.day || day);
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
      day,
      at: pretty(day),
      source: 'Баллы рейтингов школ',
      vis: 'Все участники',
      miss: 'Без места',
      tie: 'Одинаковое место',
      ms,
      people: roster,
      _overall: true,
      _frame: frame,
      _allowed: allowed,
      _dates: dates,
    };
    x._rows = rankRows(x, rows);
    return x;
  }

  // One virtual frame per month. Each component keeps its own archived rules, values and cut-off.
  function overallHistory(live) {
    const months = new Map();
    for (const source of [...db.items, ...(db.retired || [])]) {
      if (!source.status || source.org !== 'ministry' || !visible(source)) continue;
      for (const frame of monthlyFrames(accessibleFrames(source))) {
        const meta = source.epochs[frame.epoch];
        if (
          meta.type !== 0 ||
          meta.vis !== 'Все участники' ||
          source.vis === 'Только свой результат' ||
          frame.kind === 'no-orders'
        )
          continue;
        const month = frame.day.slice(0, 7);
        if (!months.has(month)) months.set(month, []);
        months.get(month).push({ source, frame, meta: dateMeta(source, meta) });
      }
    }
    live.frames = [];
    live.epochs = [];
    for (const month of [...months.keys()].sort()) {
      const links = months.get(month);
      const cut = links
        .map((l) => l.frame.day)
        .sort()
        .at(-1);
      const ms = overallColumns(
        links.map((l) => l.meta),
        cut,
      );
      if (!ms.length) continue;
      const ids = new Set(ms.map((m) => m.id)),
        parts = links.filter((l) => ids.has(l.source.id));
      const day = cut;
      const epoch = live.epochs.length;
      live.epochs.push({ type: 0, ms, period: overallTitle, start: day, end: day, _overall: true });
      const kind = parts.some((l) => l.frame.kind === 'demo') ? 'demo' : 'overall';
      live.frames.push({ day, epoch, key: 'overall/' + month, kind, parts });
    }
    return live;
  }
  async function readOverallFrame(frame) {
    const inputs = await Promise.all(frame.parts.map((link) => readFrame(link.source, link.frame)));
    if (inputs.some((r) => !visible(r))) throw Error('Состав доступных рейтингов изменился.');
    return overallResult(inputs, frame.day, frame);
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
    const sources = activeSchools()
      .map(liveResults)
      .filter((x) => calc(x).some((p) => p.place && p.vals.some(Number.isFinite)));
    if (!sources.length && !(db.retired || []).length && !activeSchools().length) return;
    const live = overallHistory(overallResult(sources, day));
    overallCache = { db, actor, day, rev, live };
    return live;
  }
  function overallInfo(x) {
    return box(
      info(
        'Учитываются общедоступные рейтинги школ министерства с результатами. Общий балл школы — сумма баллов по рейтингам с учётом их долей. Чем больше вес, тем больше доля. При равных весах берётся среднее.',
      ),
      x._frame &&
        sm(
          'За выбранный месяц учитывается последняя доступная фиксация каждого рейтинга. Рейтинги без данных за месяц не входят в расчёт.',
        ),
      table(
        ['Рейтинг', 'Вес', 'Доля', 'Данные на'],
        x.ms.map((m, i) => tr([e(m.name), num(m.factor), weightPercent(m.w), pretty(x._dates[i])])),
      ),
      sm(
        'Рейтинги с нулевым весом не участвуют. Если по одному из включённых рейтингов нет результата, школа остаётся без места.',
      ),
      sm('При одинаковом балле школы делят место. Для расчёта используются неокруглённые доли.'),
    );
  }
  function overallNote(x, p) {
    if (!x._overall || p.score != null) return '';
    const missing = x.ms.filter((m, j) => p.vals[j] == null).map((m) => '«' + m.name + '»');
    return info(
      'Школа пока без места. Нет результата по ' +
        (missing.length === 1 ? 'рейтингу ' : 'рейтингам ') +
        e(missing.join(', ')) +
        '.',
    );
  }

  function weightsState(values) {
    const valid = values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100);
    const total = valid ? values.reduce((a, b) => a + b, 0) : 0;
    const shares = values.map((v) => (total ? (100 * v) / total : 0));
    const message = !valid
      ? 'Введите для каждого рейтинга число от 0 до 100.'
      : !total
        ? 'Укажите вес больше нуля хотя бы у одного рейтинга.'
        : '';
    return { shares, message };
  }
  function weightPercent(share) {
    if (share > 0 && share < 0.005) return '&lt;0,01%';
    return num(share) + '%';
  }
  function weightsDialog(rows) {
    const { shares, message } = weightsState(rows.map((r) => r.weight));
    const content = rows
      .map(
        (r, i) =>
          `<div class="rw-row">
        <label for="rw-${i}">${e(r.title)}</label>
        ${input('weight-value', r.weight, 'id="rw-' + i + '" type="number" inputmode="decimal" min="0" max="100" step="any" required aria-describedby="rw-hint"')}
        <div class="rw-share" style="--rw-size:${shares[i]}%">
          <i aria-hidden="true"></i><output for="rw-${i}">${message ? '—' : weightPercent(shares[i])}</output>
        </div>
      </div>`,
      )
      .join('');
    return `<div class="shade rd-overlay"><section class="drawer rd-modal rw-dialog" role="dialog" aria-modal="true" aria-labelledby="rw-title" aria-describedby="rw-hint">
      <div class="rd-modal-header">${pair(
        '<h2 id="rw-title">Веса рейтингов</h2>',
        '<button type="button" class="bare" data-r="close" aria-label="Закрыть">×</button>',
      )}</div>
      <div class="rd-content">
        <p id="rw-hint">Чем больше вес, тем сильнее рейтинг влияет на общий балл школы. Чтобы исключить рейтинг из расчёта, укажите 0.</p>
        <div class="rw-list">
          <div class="rw-row rw-head"><span>Рейтинг</span><span>Вес</span><span>Доля в балле</span></div>
          ${content}
          <div class="rw-row rw-total"><strong>Итого</strong><strong>${message ? '—' : '100%'}</strong></div>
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
  function weightsRead() {
    const values = weightFields().map((el) => el.valueAsNumber);
    const { message } = weightsState(values);
    if (message) throw Error(message);
    return values;
  }
  function weightsRecalc() {
    const root = $('.rw-dialog');
    if (!root) return;
    const fields = weightFields();
    const { shares, message } = weightsState(fields.map((el) => el.valueAsNumber));
    root.querySelector('#rerror').replaceChildren();
    root.querySelector('.rw-note').textContent = message;
    root.querySelector('.rw-total strong:last-child').textContent = message ? '—' : '100%';
    fields.forEach((field, i) => {
      field.setAttribute('aria-invalid', String(!field.validity.valid));
      const share = field.nextElementSibling;
      share.style.setProperty('--rw-size', shares[i] + '%');
      share.querySelector('output').innerHTML = message ? '—' : weightPercent(shares[i]);
    });
  }
  function weightsEqual() {
    weightFields().forEach((el) => {
      el.value = '1';
    });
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
      filter: 'M3 6h18M6 12h12m-9 6h6',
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
  function rdChange(n) {
    return (
      '<span class="' +
      (!Number.isFinite(n) || !round(n) ? 'rd-flat' : n > 0 ? 'rd-up' : 'rd-down') +
      '">' +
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
      size: rdSizes.counts.get(o.org) ?? null,
      headName: reg.get(o.head)?.name || '',
      district: o.district || '',
      uo: o.uo || '',
    };
  }
  const schoolOrdersId = 'demo4';
  function rdRatings() {
    if (student()) return [];
    const choices = db.items.filter((x) => x.type === 0 && visible(x) && lifecycle(x) !== 5);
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
    const target = key === overallId ? overallLive() : db.items.find((t) => t.id === key && visible(t));
    if (!target) return;
    const selectedDay = asofDay;
    scheduleRefresh();
    clearDay();
    if (selectedDay && target.type === 0 && target.status) asofDay = selectedDay;
    rdInList = false;
    rdReturn = null;
    rdFilters = {};
    find = '';
    page = 0;
    panel = pid = null;
    id = target.id;
  }
  function rdMatch(x, p) {
    const s = rdSchool(p),
      f = rdFilters,
      d = placeChange(x, p);
    return (
      (!find || norm([p.name, s.town, p.id, s.district, s.uo, s.headName].join(' ')).includes(norm(find))) &&
      (!f.town || s.town === f.town) &&
      (!f.kind || s.schoolType === f.kind) &&
      (!f.size || (s.size != null && (s.size < 500 ? 'small' : s.size < 1000 ? 'medium' : 'large') === f.size)) &&
      (!f.trend || (d != null && String(Math.sign(d)) === f.trend)) &&
      (!f.min || (p.score != null && p.score >= +f.min)) &&
      (!f.max || (p.score != null && p.score <= +f.max)) &&
      (!f.low || (p.score != null && p.score < 75))
    );
  }
  const rdSizeOpts = [
    ['small', 'До 500'],
    ['medium', '500–999'],
    ['large', 'От 1 000'],
  ];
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
        field('Населённый пункт', sel('rd-town', options('town'), f.town)),
        field('Тип организации', sel('rd-kind', options('schoolType'), f.kind)),
        field('Количество учеников', sel('rd-size', [['', 'Любое'], ...rdSizeOpts], f.size)),
        field('Динамика места', sel('rd-trend', [['', 'Любая'], ...rdTrendOpts], f.trend)),
        field(
          'Балл от',
          input('rd-min', f.min ?? '', 'type="number" step="any" min="0" max="100" placeholder="0"'),
        ),
        field(
          'Балл до',
          input('rd-max', f.max ?? '', 'type="number" step="any" min="0" max="100" placeholder="100"'),
        ),
      ),
      tick('rd-low', 'Только школы с результатом ниже 75%', f.low),
      sm('Места остаются такими же, как в полном рейтинге. ' + comparisonLabel(x) + '.'),
      pair(btn('rd-reset', 'Сбросить'), btn('rd-apply', 'Показать', 'primary')),
    );
  }
  function rdChips() {
    const f = rdFilters;
    const items = [
      ['town', f.town],
      ['kind', f.kind],
      ['size', rdSizeOpts.find((o) => o[0] === f.size)?.[1] + ' учеников'],
      ['trend', rdTrendOpts.find((o) => o[0] === f.trend)?.[1]],
      ['min', 'От ' + f.min + ' баллов'],
      ['max', 'До ' + f.max + ' баллов'],
      ['low', 'Ниже 75%'],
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
        num(p.score) +
        ' <small>/ 100</small></span>',
      'rd-lead rd-color-' + i,
      p.id,
    );
  }
  function rdStrip(x, list, filtered, note) {
    const ranked = list.filter((p) => p.place && Number.isFinite(p.score)),
      mean = rdMean(ranked),
      base = x._base,
      history = base ? (filtered ? list.map((p) => prev(x, p)).filter(Boolean) : [...base.byId.values()]) : [],
      previous = rdMean(history),
      diff = previous != null && mean != null ? round(mean - previous) : null,
      schoolView = schools.includes(me().org),
      changes = schoolView ? ranked.map((p) => placeChange(x, p)).filter((v) => v != null) : [];
    const kpi = (icon, title, value, extra = '') =>
      '<div class="rd-kpi"><div class="rd-mark">' +
      rdIcon(icon, 19) +
      '</div><div>' +
      sm(title) +
      '<b>' +
      value +
      '</b>' +
      extra +
      '</div></div>';
    return (
      (schoolView ? '<div class="rd-stats rd-stats-school">' : '<div class="rd-stats">') +
      kpi('group', 'Школ', num(list.length)) +
      kpi('avg', 'Средний балл', num(mean)) +
      kpi('diff', 'Изменение среднего', rdChange(diff)) +
      (schoolView
        ? kpi('up', 'Поднялись', changes.length ? num(changes.filter((v) => v > 0).length) : '—') +
          kpi('down', 'Опустились', changes.length ? num(changes.filter((v) => v < 0).length) : '—')
        : '') +
      kpi('low', 'Ниже 75%', num(ranked.filter((p) => p.score < 75).length)) +
      '</div>' +
      '<div class="rd-comparison">' +
      sm(
        (x._incomparable ? 'Изменился состав рейтингов, веса или состав школ. Динамика несопоставима.' : note) +
          (diff == null
            ? ''
            : ' · Средний балл ' +
              num(previous) +
              ' → ' +
              num(mean) +
              (previous > 0 ? ' (' + rdSigned(((mean - previous) * 100) / previous) + '%)' : '')),
      ) +
      sm(
        'С результатом — ' +
          ranked.length +
          ' из ' +
          list.length +
          ' · Без результата — ' +
          num(list.length - ranked.length),
      ) +
      '</div>'
    );
  }
  function rdTableRow(x, p) {
    const s = rdSchool(p),
      c = p.place && p.place <= 3 ? ' rd-color-' + (p.place - 1) : '',
      n = p.score;
    const mark =
      n == null
        ? '—'
        : '<div class="rd-score"><b>' +
          num(n) +
          '</b><i><span style="width:' +
          Math.min(100, Math.max(0, n)) +
          '%;background:' +
          (n >= 85 ? '#369672' : n >= 75 ? '#dca732' : '#db8054') +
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
        mark,
        rdMove(placeChange(x, p)),
        ...p.vals.map((v, j) => num(v) + (v != null && x.ms[j].method === 'percent' ? ' %' : '')),
        '<span class="rd-more">›</span>',
      ],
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
      'Балл',
      'Динамика места',
      ...x.ms.map(metricLabel),
      'Тип организации',
      'Число учеников',
      'ID участника',
      ...inputs.map(inputTitle),
      'Рейтинг',
      'Дата',
      'Сравнение с',
    ];
    const values = rows.map(([p]) => {
      const s = rdSchool(p);
      return [
        p.place,
        p.name,
        s.town,
        p.score,
        placeChange(x, p),
        ...p.vals,
        s.schoolType,
        s.size,
        p.id,
        ...inputs.map((m) => p.raw?.[m.id] ?? null),
        x.title,
        pretty(x._frame?.day || x.day || date()),
        x._base ? pretty(x._base._frame.day) : '',
      ];
    });
    fdWrite([header, ...values], 'Ailam-Schools-' + (x._frame?.day || x.day || date()) + '.xlsx', 'Рейтинг школ');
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
    if (imported.savedId) {
      if (!fileCatalog().some((f) => f.id === imported.savedId)) throw Error('Таблица недоступна.');
      return { file: imported.savedId, label: sourceNames.excel, at: now(), by: me().id, sheet: imported.sheet };
    }
    if (!imported.blob) return;
    const file = uid(),
      meta = {
        id: file,
        owner: me().id,
        org: me().org,
        actor: me().name,
        rating: x.id,
        title: x.title,
        at: now(),
        name: imported.filename,
        bytes: imported.blob.size,
        sheet: imported.sheet,
        rows: res.updates.filter((r) => r.cells.length).length,
        columns: imported.ms.filter((m) => res.cols.has(m.id)).map((m) => m.name),
      };
    (x.pendingFiles ??= []).push({ meta, blob: imported.blob });
    return { file, label: sourceNames.excel, at: meta.at, by: me().id };
  }
  function fileCatalog() {
    return (db.ratingFiles || []).filter(mayReadFile).slice().reverse();
  }
  function fileLinks() {
    const links = new Map();
    for (const x of db.items) {
      if (!mayReadFile(x)) continue;
      for (const row of Object.values(x.origins || {}))
        for (const stamp of Object.values(row)) {
          if (!stamp.file) continue;
          if (!links.has(stamp.file)) links.set(stamp.file, new Set());
          links.get(stamp.file).add(x.title);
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
      sm('Загрузите XLSX, XLS или CSV до 15 МБ. Одну таблицу можно использовать в нескольких рейтингах.') +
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
          const info = [f.at, f.actor, Math.max(1, Math.ceil(f.bytes / 1024)) + ' КБ'].filter(Boolean).join(' · ');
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
                ? 'Используется в рейтингах — ' + used.join(', ')
                : f.title
                  ? 'Загружен для «' + f.title + '» · Сейчас не используется'
                  : 'Пока не используется',
            ) +
            '</div>' +
            row(
              btn('rf-preview', 'Просмотр', '', f.id),
              can('export') && btn('rf-download', rdIcon('download') + 'Скачать', '', f.id),
              create() && btn('rf-create', 'Создать рейтинг', 'primary', f.id),
            ) +
            '</div>'
          );
        })
        .join('') +
      '</div><div id="rf-empty" ' +
      (items.length ? 'hidden' : '') +
      '>' +
      (items.length
        ? 'Нет подходящих файлов'
        : 'Здесь пока нет таблиц. В первой строке укажите названия столбцов, ниже — участников и их показатели.') +
      '</div>' +
      sm(
        'Файлы организации сохраняются в этом браузере. Результаты скачиваются кнопкой Excel в таблице рейтинга.',
      ) +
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
    const options = fileCatalog().map((f) => [f.id, f.name + ' · ' + f.at]);
    if (!options.length) return '';
    return field(
      'Из файлов рейтингов',
      sel('source-table', [['', 'Выберите сохранённую таблицу'], ...options], imp.savedId || ''),
    );
  }
  async function loadWorkbook(blob, name) {
    if (blob.size > 15000000) throw Error('Файл больше 15 МБ. Разделите его на несколько частей.');
    if (!/\.(xlsx|xls|csv)$/i.test(name)) throw Error('Поддерживаются файлы XLSX, XLS и CSV.');
    const book = XLSX.read(await blob.arrayBuffer(), {
      type: 'array',
      cellNF: true,
      cellHTML: false,
      sheetRows: 10002,
      ...(/\.csv$/i.test(name) ? { codepage: 65001, raw: true } : {}),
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
      expected = fromImport ? 'import' : 'rf-files';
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
        sm(sheet + ' · Предпросмотр до 20 строк'),
        table(
          preview[0],
          preview.slice(1).map((r) => tr(r.map((n) => e(n)))),
        ),
      );
      panel = 'rf-view';
      paint();
      return;
    }
    if (!fromImport) {
      if (!create() || edit) return;
      rdReturn = id;
      id = null;
      edit = fresh(0);
      edit.people = [];
      edit.ms = [manualMetric('Показатель 1', 100, true)];
      const name =
        f.name
          .replace(/\.[^.]+$/, '')
          .trim()
          .slice(0, 100) || 'Новый рейтинг';
      edit.title = name;
      for (
        let i = 2;
        norm(edit.title) === norm(overallTitle) ||
        db.items.some((r) => visible(r) && norm(r.title) === norm(edit.title));
        i++
      )
        edit.title = name + ' (' + i + ')';
      startWizard();
      startFile(true);
      imp.keepType = true;
      imp.direct = true;
    }
    Object.assign(imp, { savedId: key, filename: f.name, blob, book, sheet, rows: null });
    try {
      fdSheet();
    } finally {
      paint();
    }
  }
  function managementMenu() {
    return (
      '<div class="rd-manage"><button type="button" class="primary" data-r="manage" aria-expanded="false" aria-controls="rd-actions">Управление рейтингами<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<div id="rd-actions" hidden>' +
      btn('new', 'Создать') +
      (can('delete') ? btn('rd-delete', 'Удалить') : '') +
      (can('edit') ? btn('rd-edit', 'Редактировать') : '') +
      (fileAdmin() ? btn('rf-files', rdIcon('list') + 'Файлы рейтингов') : '') +
      '</div></div>'
    );
  }
  function manageable(action) {
    return db.items.filter(
      (r) => own(r) && (action === 'rd-edit' ? ![3, 5].includes(lifecycle(r)) : can('delete')),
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
      ratings = rdRatings(),
      complete = shown(x).length === x.people.length;
    if (activeSchools().length || db.retired?.length)
      ratings.unshift({ id: overallId, title: overallTitle, status: 1 });
    if (!ratings.some((t) => t.id === x.id)) ratings.push(get());
    const favorites = new Set(fav());
    ratings.sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));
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
      !x._frame &&
        row(
          canSeeWeights() && activeSchools().length && btn('weights', rdIcon('settings') + 'Веса'),
          create() && managementMenu(),
        ),
    );
    const sub = pair(
      row(
        '<span class="rd-only">' + rdIcon('school') + 'Школы</span>',
        active !== 1 && status(x),
        '<div class="rd-selected" title="' + e(x.title) + '">' + e(x.title) + sm(period(x)) + '</div>',
      ),
      writable && !x.status && btn('edit', 'Продолжить', 'primary'),
    );
    const controls = row(
      '<h2>Таблица рейтинга</h2>',
      selectRating,
      schoolPeriodSelect(x),
      ratings.some((t) => favorites.has(t.id)) && btn('rd-favorites', '★ Избранное'),
    );
    const note =
      (x._base ? 'Изменения с ' + pretty(x._base._frame.day) : 'Нет предыдущей фиксации') +
      (filtered ? ' · Места в полном рейтинге сохранены' : '') +
      (!complete ? ' · Только доступные школы' : '');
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
        can('export') && btn('export', rdIcon('download') + 'Excel'),
      ) +
      '</div>';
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
        '<div class="rd-blank">Выберите другой месяц или вернитесь к текущему рейтингу.</div></section></div>'
      );
    }
    const board =
      '<section class="rd-table">' +
      toolbar +
      (filtered ? '<div class="rd-chips">' + chips + btn('rd-reset', 'Сбросить всё', 'bare') + '</div>' : '') +
      (list.length
        ? rankingTable(x, list, page, 'results', ([p]) => rdTableRow(x, p))
        : '<div class="rd-blank">' +
          box(
            '<b>' + (filtered ? 'Школы не найдены' : 'В рейтинге пока нет доступных школ') + '</b>',
            filtered && btn('rd-reset', 'Сбросить фильтры и поиск'),
          ) +
          '</div>') +
      '<div class="rd-foot">' +
      (list.length > 40 ? pagination(list.length, page, 'page') : sm('Показано школ — ' + num(list.length))) +
      row(
        btn('method', 'Методика', 'bare'),
        writable && btn('history', 'История расчётов', 'bare'),
        !x._overall && star(x),
      ) +
      '</div></section>';
    return (
      '<div class="rd-board" data-view="' +
      e(x.id) +
      '">' +
      heading +
      sub +
      (dateBanner(x) || '') +
      (x.reviewRoster && writable
        ? info('Состав реестра изменился. В расчёте сохранён прежний список школ.')
        : '') +
      (active === 4 ? info('Публикация с ' + pretty(x.publishFrom || x.start)) : '') +
      (x._overall && !x.ms.length && !x._frame
        ? info('Сейчас нет рейтингов с положительным весом и результатами. Сохранённые месяцы доступны в таблице.')
        : '') +
      (x.desc ? sm(x.desc) : '') +
      (dataFields(x).some((m) => sourceSummary(x, m).includes('Демонстрационные')) ||
      (x._overall && x.ms.some((m) => db.items.find((t) => t.id === m.id)?.ms.some((a) => a.sampleKey)))
        ? sm('В расчёте используются демонстрационные данные.')
        : '') +
      (leaders.length
        ? '<div class="rd-leaders">' + leaders.map((p, i) => rdLeader(x, p, i)).join('') + '</div>'
        : matched.length
          ? info(
              x._overall
                ? 'Нет школ с результатами по всем включённым рейтингам.'
                : x._frame?.kind === 'no-orders'
                  ? 'На эту дату нет данных об исполнении поручений.'
                  : usesOrders(x)
                    ? 'Пока нет результатов. Проверьте период и исполнителей поручений.'
                    : 'Пока нет данных для распределения мест.',
            )
          : '') +
      '<div class="rd-strip">' +
      rdStrip(x, matched, filtered, note) +
      '</div>' +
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
      ['accrual', 'Начисления'],
      ['history', 'История'],
    ];
    const shift = change(p.score, old?.score);
    const overview = () =>
      '<div class="rd-kpis">' +
      kpi('Балл', num(p.score), shift == null ? 'Нет сравнения' : rdChange(shift) + ' к прошлому результату') +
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
        ? kpi(
            e(s.town),
            townPlace ? '№' + num(townPlace) : '—',
            town.length === 1 ? 'Одна школа в рейтинге' : 'из ' + num(town.length) + ' школ',
          )
        : '') +
      (full || rows.length > 1
        ? kpi(
            full ? 'Средний балл' : 'Среднее по доступным',
            num(mean),
            mean == null || p.score == null ? 'Нет сравнения' : rdChange(p.score - mean) + ' к среднему',
          )
        : kpi(
            'Динамика места',
            rdMove(placeChange(x, p)),
            old?.place && p.place ? 'С ' + pretty(x._base._frame.day) : 'Нет сравнения',
          )) +
      '</div><div class="rd-duo"><section><h3>Динамика места</h3>' +
      rdTrend(x, p) +
      '</section><section><h3>Профиль результатов</h3>' +
      rdProfile(x, p, list) +
      '</section></div>' +
      rdInsights(x, p, list);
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
      sm(x._frame ? 'На ' + pretty(x._frame.day) : period(x)) +
      '</div>' +
      (rdTab !== 'history' ? overallNote(x, p) : '') +
      (rdTab === 'history' ? rdHistory(x, p) : rdTab === 'accrual' ? rdAccrual(x, p) : overview()) +
      '</div></section></div>'
    );
  }

  // Cache only the selected participant's results. A rating, date or actor
  // switch creates a fresh dateView, even when its live object is unchanged.
  const rdHCache = new WeakMap();
  const rdHDiff = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? round(a - b) : null);
  const rdHPlace = (p) => (p?.place ? '№' + num(p.place) : '—');
  const rdHDelta = (n) => (Number.isFinite(n) ? rdChange(n) : '—');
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
      const end = x._frame?.day || (final ? last.day : date());
      const rows = new Map();
      if (x._base) rows.set(rdHKey(x._base._frame), x._base.byId.get(person) || null);
      state = {
        person,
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
        row: state.rows.get(rdHKey(f)),
      })),
      { day: state.end, kind: x._frame?.kind || (state.final ? 'finish' : 'current'), meta: x, row: p },
    ];
  }
  function componentSignature(a) {
    return JSON.stringify(a.ms.map((m) => [m.id, round(m.w)]).sort());
  }
  function comparablePoints(a, b) {
    return (
      !b ||
      !a.meta._overall ||
      (!a.meta._incomparable && componentSignature(a.meta) === componentSignature(b.meta))
    );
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
        const title = rdHLabel(point) + ' · место ' + rdHPlace(point.row) + ' · балл ' + num(point.row?.score);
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
    const delta = rdHDiff(p.score, before?.row?.score);
    const parts = rdHParts(point, before)
      .filter((a) => a.delta != null)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const changes = parts.filter((a) => a.delta !== 0).slice(0, 3);
    const chart =
      !before && p.place
        ? '<div class="rd-single">' +
          rdIcon('medal', 21) +
          '<b>' +
          rdHPlace(p) +
          '</b> ' +
          (x._frame ? 'На ' + pretty(x._frame.day) : 'Сейчас') +
          '</div>'
        : rdHChart(series);
    let note = '';
    if (!before && series.length > 1) note = sm('Состав или веса изменились. Сравнение недоступно.');
    else if (!before) note = sm('График появится, когда будут результаты за две даты.');
    else if (delta == null) note = sm('Для сравнения нужны два результата подряд. Пропуски не считаются нулями.');
    else {
      note =
        '<div class="rd-h-summary">' +
        (before.row.place === p.place
          ? 'Место не изменилось'
          : 'Место ' + rdHPlace(before.row) + ' → ' + rdHPlace(p)) +
        '. Изменение балла ' +
        rdHDelta(delta) +
        '</div>';
      if (changes.length)
        note +=
          '<div class="rd-h-subtitle">Наибольшие изменения вклада с учётом весов</div>' +
          changes
            .map(
              (a) => '<div class="rd-h-line"><span>' + e(a.name) + '</span><b>' + rdHDelta(a.delta) + '</b></div>',
            )
            .join('');
      else
        note += sm(
          parts.length ? 'Вклад сопоставимых показателей не изменился.' : 'Нет общих показателей для сравнения.',
        );
      if (p.place && before.row.place && Math.sign(before.row.place - p.place) !== Math.sign(delta))
        note += sm('Место зависит и от результатов других участников.');
    }
    return (
      '<div class="rd-h-trend">' +
      chart +
      (series.length > 1 ? sm('По датам фиксации. Подробности во вкладке «История».') : '') +
      note +
      '</div>'
    );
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
          '</span><span>Балл ' +
          num(r.score) +
          (delta != null ? '　' + rdHDelta(delta) : '') +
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
              rdHDelta(a.delta) +
              '</span></div>',
          )
          .join('');
        return (
          '<details class="rd-h-entry" ' +
          (i === series.length - 1 ? 'open' : '') +
          '>' +
          heading +
          '<div class="rd-h-content">' +
          sm(period(point.meta)) +
          '<div class="rd-h-item rd-h-titles"><span>Показатель</span><span>Вклад</span><span>Изменение</span></div>' +
          detail +
          '</div></details>'
        );
      })
      .reverse();
    return (
      '<div class="rd-h-list">' +
      sm(
        series.length === 1
          ? 'Более ранних фиксаций пока нет.'
          : 'Изменения рассчитаны относительно предыдущей доступной фиксации. Прочерк означает, что сравнение недоступно.',
      ) +
      entries.join('') +
      '</div>'
    );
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
            num(score) +
            '<small> / ' +
            num(mean) +
            '</small></b></div>' +
            (radar ? '' : rdPBar(score) + rdPBar(mean, true)) +
            '</div>',
        )
        .join('') +
      sm('Баллы по шкале от 0 до 100. Прочерк означает, что значения нет.') +
      '</div>'
    );
  }
  function rdInsights(x, p, list) {
    const metrics = rdPStats(x, p);
    const valid = metrics.filter((m) => Number.isFinite(m.score));
    const best = valid.slice().sort((a, b) => b.score - a.score)[0];
    const opportunity = valid.filter((m) => Number.isFinite(m.reserve)).sort((a, b) => b.reserve - a.reserve)[0];
    let notes = '';
    if (best)
      notes +=
        '<p><b>' +
        (valid.length > 1 ? 'Сильная сторона' : 'Результат') +
        '</b> · ' +
        e(best.name) +
        ' — ' +
        num(best.score) +
        ' из 100.</p>';
    if (opportunity?.reserve > 0) {
      notes +=
        '<p><b>' +
        (valid.length > 1 ? 'Наибольший резерв' : 'Резерв') +
        '</b> · ' +
        (valid.length > 1 ? e(opportunity.name) + '. ' : '') +
        'Вклад в итоговый балл можно увеличить с ' +
        num(opportunity.credit) +
        ' до ' +
        num(opportunity.m.w) +
        ' (' +
        e(rdSigned(opportunity.reserve)) +
        ').</p>';
    } else if (opportunity && valid.length === metrics.length) {
      notes += '<p>По всем показателям получен максимальный вклад.</p>';
    }
    const missing = metrics.filter((m) => !Number.isFinite(m.score));
    if (missing.length) {
      notes +=
        '<p><b>Нет данных</b> · ' +
        e(missing.map((item) => item.name).join(', ')) +
        '. ' +
        (x.miss === 'Ноль за показатель'
          ? 'За пропущенные значения начислено 0 баллов.'
          : 'Для определения места нужны все показатели.') +
        '</p>';
    }
    const insight = notes ? '<div class="rd-p-note">' + notes + '</div>' : '';
    if (x.type !== 0) return insight;
    const school = rdSchool(p);
    if (!school?.schoolType || !(Number(school.size) > 0)) return insight;
    const peers = list.filter((row) => {
      if (row.id === p.id || !Number.isFinite(row.score)) return false;
      const other = rdSchool(row);
      return (
        other?.schoolType === school.schoolType &&
        other.size > 0 &&
        Math.abs(other.size - school.size) <= school.size * 0.25
      );
    });
    const mean = peers.length ? peers.reduce((sum, row) => sum + row.score, 0) / peers.length : null;
    const comparison = !peers.length
      ? 'Нет других доступных школ с похожими параметрами и рассчитанным баллом.'
      : 'Средний балл группы — <b>' +
        num(mean) +
        '</b>' +
        (Number.isFinite(p.score) ? ' · разница ' + rdChange(round(p.score - mean)) : '');
    return (
      '<div class="rd-p-insights">' +
      insight +
      '<div class="rd-p-peers"><h3>Сопоставимая группа</h3><p>' +
      comparison +
      '</p>' +
      sm(
        'Тип организации — ' +
          school.schoolType +
          '. Число учеников отличается не более чем на 25%. Других школ в группе — ' +
          num(peers.length) +
          '.',
      ) +
      '</div></div>'
    );
  }
  function rdAccrual(x, p) {
    const source = (f) => (f.key === 'rating' ? 'Балл рейтинга' : provenance(x, p, f));
    const items = rdPStats(x, p).map(({ m, j, name, score, credit, reserve }) => {
      const v = p.vals?.[j],
        valueText = num(v) + (m.method === 'percent' && Number.isFinite(v) ? ' %' : '');
      const sources = [...new Set(fieldsOf(m).map(source))].join(', ');
      const raw = calculated(m) && p.raw;
      const formula = raw
        ? '<div class="rd-p-formula">' +
          (m.method === 'formula' ? sm('Формула · ' + expressionFor(m)) : '') +
          '<b>' +
          e(equation(m, raw, v).replace(/ {2,}/g, ' ')) +
          '</b></div>'
        : '';
      const pupilField = fieldsOf(m).find((f) => gradeColumn(f.name) === 'students');
      const rosterSize = x.type === 0 ? rdSchool(p).size : null;
      const difference =
        pupilField && raw && rosterSize && raw[pupilField.id] != null && raw[pupilField.id] !== rosterSize
          ? sm(
              'Для расчёта взято учеников — ' +
                num(raw[pupilField.id]) +
                '. В текущем реестре — ' +
                num(rosterSize) +
                '.',
            )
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
      const result = table(['Показатель', 'Значение', 'Балл'], [tr([e(name), valueText, num(score)])]);
      const unscored = !Number.isFinite(score)
        ? sm(
            credit === 0
              ? 'Нет значения. По правилам рейтинга начислено 0 баллов.'
              : 'Нет значения для расчёта балла.',
          )
        : '';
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
        sm(
          sources +
            (x._overall ? ' на ' + pretty(x._dates[j]) + ' · доля ' : ' · вес ') +
            num(m.w) +
            '% · резерв ' +
            num(reserve),
        ) +
        rdPBar(score) +
        sm(
          'Шкала от ' +
            num(m.min) +
            ' до ' +
            num(m.max) +
            ' · ' +
            (m.dir == 1 ? 'Больше — лучше' : 'Меньше — лучше'),
        ) +
        entries +
        difference +
        formula +
        result +
        unscored +
        '</div></details>'
      );
    });
    return (
      '<div class="rd-p-accrual">' +
      sm(
        'Вклад каждого показателя равен его баллу из 100, умноженному на вес в процентах. Итог складывается из этих вкладов.',
      ) +
      items.join('') +
      '<div class="rd-p-note"><b>Общий балл · ' +
      num(p.score) +
      '</b>' +
      (!Number.isFinite(p.score) ? sm('Для расчёта не хватает данных.') : '') +
      '</div></div>'
    );
  }

  function reset() {
    filePreview = '';
    rdInList = false;
    rdReturn = null;
    rdFilters = {};
    rdTab = 'overview';
    clearDay();
    find = '';
    page = 0;
    id = edit = panel = pid = imp = work = null;
    filter = { q: '', type: -1, status: -1 };
  }
  reset();
  function directoryStamp() {
    return native.map((o) => window.AilamPassport?.revision(o) || 0).join('|');
  }
  function schoolOrdersPreset() {
    const owner = D.people.rankadmin;
    const x = {
      ...fresh(0),
      id: schoolOrdersId,
      title: 'Исполнение поручений школами',
      owner: owner.id,
      org: owner.org,
      subject: '',
      people: people(0, owner),
      ms: [orderMetric('done', 60), orderMetric('share', 40)],
      status: 1,
      at: now(),
    };
    refresh(x);
    return x;
  }
  function seed() {
    const owner = D.people.rankadmin;
    let items = [
      ['demo0', 0, 'Образовательные результаты школ', [0, 1]],
      ['demo1', 1, 'Посещаемость классов', [1]],
      ['demo2', 2, 'Успеваемость · 7 А', [2]],
      ['demo3', 3, 'Работа с заданиями', [3]],
      ['demo5', 0, 'Качество знаний', [0]],
    ].map(([id, t, name, idx]) => {
      let x = fresh(t);
      x.subject = '';
      x.people = people(t, owner).filter((p) => t !== 2 || p.classId === '1-class-0');
      x.owner = owner.id;
      x.org = 'ministry';
      x.id = id;
      x.title = name;
      x.status = 1;
      x.at = 'Предыдущий расчёт';
      const examples = [
        ['quality', 'Качество знаний'],
        ['attendance', 'Посещаемость'],
        ['pass', 'Успеваемость'],
        ['tasks', 'Выполнение заданий'],
      ];
      x.ms = idx.map((k, j) => ({
        ...manualMetric(examples[k][1], idx.length > 1 ? [60, 40][j] : 100),
        sampleKey: examples[k][0],
      }));
      let stop = A.plus(date(), -1);
      fillSample(x, stop);
      x.source = 'Пример · демонстрационные данные';
      x.history = [snapshot(x)];
      fillSample(x, date());
      x.source = 'Пример · демонстрационные данные';
      x.at = now();
      x.day = date();
      return x;
    });
    return { items: [schoolOrdersPreset(), ...items], fav: {}, rev: 0 };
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
  async function boot() {
    if (booting || db || loadError) return;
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
          const upgraded = migrateSources(db);
          const initialized = initDates(db, st);
          if (exampleMonths(db, st) || initialized || upgraded || !req.result) st.put(db, 'db');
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
        if (edit) toast('Изменения в другой вкладке. Перед сохранением проверьте актуальность данных.');
        return;
      }
      db = null;
      if (document.querySelector('#rr')) paint();
    };
  function store(next, writes = [], remove = '') {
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
          if (remove) {
            const prefix = framePrefix(remove);
            st.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'));
          }
          st.put(next, 'db');
        } catch {
          tx.abort();
        }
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
    if (x._overall) return rows.filter((p) => x._allowed.has(p.id));
    if (isAuthor(x)) return rows;
    if (isParent() || x.vis === 'Только свой результат' || (!leader() && !student() && x.type !== 0))
      return rows.filter(current);
    if (student()) return rows;
    return rows.filter((p) => scope.includes(p.org));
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
    if (!x || !usesOrders(x) || lifecycle(x) !== 1 || x.reviewRoster || x._frame) return x;
    if (x.day === date() && x.revOrders === orderRevision()) return x;
    const updated = { ...x, values: copy(x.values) };
    fill(updated);
    updated.at = now();
    return updated;
  }
  function migrateSources(data) {
    if (data.orderSources === 1) return false;
    for (const x of data.items) {
      delete x.revJournal;
      const sample = x.source === 'Пример · демонстрационные данные';
      const closed = [3, 5].includes(x.status);
      let frozen = false;
      for (const m of x.ms) {
        if (m.key === 'manual') {
          if (m.source === 'Excel') m.source = sourceNames.excel;
          continue;
        }
        if (m.key === 'orders' && !closed && supportedOrders(x.type)) {
          m.kind ??= 'share';
          m.source = sourceNames.orders;
          if (sample && m.name === 'Исполнение поручений') m.name = orderMeasures[m.kind][0];
        } else {
          m.key = 'manual';
          m.source = sourceNames.manual;
          frozen = true;
        }
      }
      delete x.epoch;
      if (frozen) markData(x);
      if (!sample && frozen) x.carriedValues = true;
      if (!sample || usesOrders(x)) x.source = origin(x);
      if (usesOrders(x) && x.status === 1) {
        fill(x);
        x.at = now();
        x.revOrders = orderRevision();
      }
    }
    // Older databases may predate the built-in school rating. Run only on the source upgrade.
    if (!data.items.some((x) => x.id === schoolOrdersId || (x.type === 0 && usesOrders(x))))
      data.items.unshift(schoolOrdersPreset());
    data.orderSources = 1;
    return true;
  }
  // Only for the original demonstration examples. Once seeded, these are ordinary editable cells.
  function fillSample(x, day) {
    for (const p of x.people) {
      const row = (x.values[p.id] ??= {});
      for (const m of x.ms)
        if (m.sampleKey) row[m.id] = reg.metric(p, x.type, m.sampleKey, x.start, day, x.subject);
    }
    x.day = day;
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
        if (countError(m, v)) throw Error(p.name + ' · ' + inputError(m));
        if (v != null && (!Number.isFinite(v) || (m.key !== 'orders' && !isRaw(m) && (v < m.min || v > m.max))))
          throw Error(p.name + ' · ' + m.name + ' вне диапазона ' + m.min + '…' + m.max);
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
    let old = db.items.find((a) => a.id === x.id);
    if (!own(x) || (old && !own(old))) throw Error('Недостаточно прав');
    if (!x.title.trim()) throw Error('Введите название рейтинга');
    if (record) uniqueTitle(x);
    if (s === 0 && x.ms.some((m) => ![m.min, m.max, m.w].every(Number.isFinite)))
      throw Error('Заполните числовые поля показателей.');
    if (s === 0 && x.ms.some(readyAverage)) fitScales(x);
    if (record && s !== 0) {
      validateSchedule(x, old);
      checkScope(x);
      validate(x);
    }
    if (old && old.status && record) track(x, old);
    const writes = [];
    inheritDates(old, x, writes);
    if (record || s === 1) delete x.epoch;
    x.status = s;
    x.status = lifecycle(x);
    if (s === 3 && old && [1, 2].includes(old.status) && lifecycle(old) !== 3) {
      saveFrame(x, x, date(), writes, 'finish');
      x.at = now();
      x.day = date();
    }
    if (record || s === 1) {
      x.at = now();
      x.day = date();
    }
    compactInput(x);
    let next = { ...db, items: [x, ...db.items.filter((a) => a.id !== x.id)] };
    recordFiles(x, next, writes);
    if (common(x) && x.status === 1 && !coverage([...activeSchools().filter((r) => r.id !== x.id), x])) {
      const values = { ...weightBook(date()), [x.id]: 0 };
      next.schoolWeights = [
        ...(db.schoolWeights || []).filter((rule) => rule.day < date()),
        { day: date(), values },
      ];
    }
    await store(next, writes);
    clearDay();
    id = x.id;
    rdFilters = {};
    rdReturn = null;
    rdInList = false;
    edit = panel = null;
    find = '';
    page = 0;
    toast('Рейтинг сохранён');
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
    if (!db || busy || edit || panel || !document.querySelector('#rr') || changed) return;
    let today = date();
    if (lastViewDay !== today) {
      lastViewDay = today;
      paint();
    }
    const revision = orderRevision();
    let pending = db.items.filter(
      (x) =>
        own(x) &&
        (lifecycle(x) !== x.status ||
          dueDates(x, today).length > 0 ||
          (x.status === 1 &&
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
        await store(next, writes);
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

  function calc(x) {
    if (x._rows) return x._rows;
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
      if (
        edit.people.some(
          (p) => !w.ids.has(p.id) && Object.values(edit.values[p.id] || {}).some((v) => v != null),
        ) &&
        !confirm('Значения исключённых участников будут убраны из текущего расчёта. Продолжить?')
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
    const inputs = template ? dataFields(x) : derivedInputs(x);
    const headers = [
      'ID участника',
      'Участник',
      'Организация',
      'Класс',
      ...inputs.map(inputTitle),
      ...(template ? [] : x.ms.map(metricLabel)),
    ];
    if (!template) headers.push('Балл', 'Место');
    const rows = source.map((p) => [
      String(p.id),
      p.name,
      p.school || '',
      x.type === 1 ? p.name : p.className || '',
      ...inputs.map((m) => (template ? (x.values[p.id]?.[m.id] ?? null) : (p.raw?.[m.id] ?? null))),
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
    // Identify our export by its structure. Never discard normal input columns
    // called "Число учеников" in a school-supplied spreadsheet.
    const schoolExport =
      idcol >= 8 &&
      h.slice(0, 5).join('|') === 'Место|Школа|Населённый пункт|Балл|Динамика места' &&
      h[idcol - 2] === 'Тип организации' &&
      h[idcol - 1] === 'Число учеников' &&
      h.slice(-3).join('|') === 'Рейтинг|Дата|Сравнение с';
    if (schoolExport) {
      key = 1;
      classcol = -1;
    }
    if (key < 0 && idcol < 0) key = edit.type === 1 && classcol >= 0 ? classcol : orgcol >= 0 ? orgcol : 0;
    if (orgcol === key) orgcol = -1;
    if (classcol === key) classcol = -1;
    const skip = [key, idcol, orgcol, classcol];
    if (schoolExport) {
      skip.push(0, 2, 3, 4, idcol - 2, idcol - 1, h.length - 1, h.length - 2, h.length - 3);
      // A new ranking uses final metrics. Updating an existing one can also
      // use the raw columns that follow the participant ID.
      if (imp.auto) for (let j = idcol + 1; j < h.length - 3; j++) skip.push(j);
    }
    let ms = dataFields(edit);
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
        ...([0, 5].includes(edit.type) && averageGrades(h[j]) ? { readyAverage: true } : {}),
        key: 'manual',
        source: sourceNames.excel,
        min: 0,
        max: 100,
        dir: 1,
        w: i ? w : round(100 - w * (idx.length - 1)),
      }));
    }
    imp.averages = null;
    if (
      imp.auto &&
      ms.length === 2 &&
      ms.some(readyAverage) &&
      ms.some((m) => gradeColumn(m.name) === 'students')
    ) {
      imp.averages = ms;
      ms = ms.filter(readyAverage).map((m) => ({ ...m, w: 100 }));
    }
    const map = ms.map((m) => {
      let j = h.findIndex((a, j) => !skip.includes(j) && norm(inputTitle(m)) === norm(a));
      const role = gradeColumn(inputTitle(m));
      if (j === -1 && role) j = h.findIndex((a, k) => !skip.includes(k) && gradeColumn(a) === role);
      return j;
    });
    imp.gradePair = imp.auto && [0, 5].includes(edit.type) && ms.length === 2 ? gradePair(ms) : null;
    imp.gradeMode = !!imp.gradePair;
    if (imp.auto) {
      const schoolPool = people(0);
      imp.gradeSchools =
        (schoolExport || imp.gradeMode || ms.some(readyAverage)) &&
        rows.every(({ r }) =>
          schoolPool.some((p) =>
            idcol >= 0 && norm(r[idcol]) ? norm(p.id) === norm(r[idcol]) : norm(p.name) === norm(r[key]),
          ),
        );
      if (!imp.keepType) edit.type = imp.gradeSchools ? 0 : 5;
      for (const m of ms) if (imp.gradePair) m.aux = true;
    }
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
    if (!mapped.length) fail(0, 'Выберите столбец с данными.');
    if (!imp.auto && edit.ms.length === 1 && gradeInputMode(edit, edit.ms[0])) {
      const mode = gradeInputMode(edit, edit.ms[0]);
      const first = map[0] >= 0 ? gradeColumn(imp.h[map[0]]) : '';
      if (mode === 'totals' && (first === 'average' || (map[0] < 0 && imp.h.some((h) => averageGrades(h)))))
        fail(0, 'В этом столбце уже есть среднее. Вернитесь и выберите «Готовое среднее на ученика».');
      if (
        mode === 'ready' &&
        (first === 'grades' || (map[0] < 0 && imp.h.some((h) => gradeColumn(h) === 'grades')))
      )
        fail(0, 'Похоже, в этом столбце общее число оценок. Для расчёта выберите вариант с числом учеников.');
    }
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
        if (countError(m, v) || (dataError(m, v) && (!imp.auto || !Number.isFinite(v)))) {
          fail(n, p.name + ' · ' + m.name + ' · ' + inputError(m));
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
    const gradeMode = !imp.auto && edit.ms.length === 1 && gradeInputMode(edit, edit.ms[0]);
    const head = [
      gradeMode
        ? sm(
            gradeMode === 'totals'
              ? 'Для каждой школы нужна одна строка с названием школы, общим числом оценок и числом учеников. Можно заполнить готовый шаблон.'
              : 'Для каждой школы укажите её название и среднее число оценок на ученика. Можно заполнить готовый шаблон.',
          )
        : sm(
            'Загрузите XLSX, XLS или CSV (UTF-8). Укажите ID из шаблона либо имя и школу. Повторяющиеся имена уточняются перед применением.',
          ),
      savedSelector(),
      imp.direct &&
        field(
          'Кого сравниваем',
          sel(
            'source-type',
            types.map((t, i) => [i, t]),
            edit.type,
          ),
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
    const mapping = box(
      grid(
        field('ID участника', sel('idcol', opts, imp.idcol)),
        field('Участник', sel('key', opts, imp.key)),
        field('Организация', sel('orgcol', opts, imp.orgcol)),
        field('Класс', sel('classcol', opts, imp.classcol)),
      ),
      imp.averages &&
        box(
          sm('В таблице уже есть среднее на ученика. Айлам возьмёт его без повторного деления.'),
          tick('weight-pupils', 'Учитывать число учеников как отдельный показатель', imp.ms.length === 2),
        ),
      imp.gradePair &&
        box(
          tick('grade-import', 'Рассчитать оценки на ученика', imp.gradeMode),
          sm(
            (edit.type === 0 ? 'Школы из реестра. ' : 'Свой список. ') +
              (imp.gradeMode
                ? 'Количество оценок ÷ количество учеников. Вес результата — 100%.'
                : 'Каждый столбец станет отдельным показателем.'),
          ),
        ),
      '<b>Показатели</b>',
      grid(...imp.ms.map((m, k) => field(imp.auto ? m.name : entryLabel(m), sel('map' + k, opts, imp.map[k])))),
      tick('fileclear', 'Очищать значения для пустых ячеек', imp.clear),
    );
    const compact = gradeMode && !result.errors.length && imp.map.every((k) => k >= 0);
    return box(
      ...head,
      sm(
        imp.savedId
          ? 'После применения выбранные значения будут скопированы в рейтинг. Исходная таблица сохранится без изменений.'
          : 'Оригинал таблицы станет доступен администратору организации после сохранения рейтинга или черновика.',
      ),
      gradeMode === 'totals' &&
        result.empty &&
        !imp.clear &&
        info('Пустые ячейки сохранят прошлые значения. Проверьте число учеников и оценок перед применением.'),
      compact
        ? box(
            sm('Столбцы с данными — ' + imp.map.map((k) => '«' + imp.h[k] + '»').join(', ') + '.'),
            '<details class="simple-options" ' +
              (imp.columnsOpen ? 'open' : '') +
              '><summary>Изменить выбор столбцов</summary>' +
              mapping +
              '</details>',
          )
        : mapping,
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
        result.errors.length ? btn('fix', 'К настройке показателей') : btn('applyfile', 'Применить', 'primary'),
      ),
    );
  }
  function fdManualHeader() {
    const affected = new Set([...work.dirty.values()].map((item) => item.m.id));
    const names = dataFields(edit)
      .filter((m) => affected.has(m.id) && m.key !== 'manual')
      .map((m) => m.name);
    return names.length
      ? info(
          'После применения источник «' +
            e(names.join('», «')) +
            '» сменится на ручной ввод для всех участников. Автообновление этих показателей остановится.',
        )
      : sm(
          edit.ms.length === 1 && gradeInputMode(edit, edit.ms[0]) === 'totals'
            ? 'Введите общее число оценок и число учеников. Среднее появится справа. Если данных нет, оставьте ячейку пустой.'
            : 'Пустая ячейка означает отсутствие данных. Значение 0 учитывается при расчёте.',
        );
  }
  function gradeRowResult(i) {
    const p = edit.people[i],
      m = edit.ms[0];
    const raw = Object.fromEntries(
      work.fields.map((a, j) => [
        a.id,
        fdNumber(work.dirty.get('v' + i + '_' + j)?.raw ?? edit.values[p.id]?.[a.id]),
      ]),
    );
    const divisor = raw[m.args[0].id];
    if (divisor != null && divisor <= 0) return '<small class="bad">Укажите число учеников больше нуля</small>';
    if (Object.values(raw).some((v) => v != null && !Number.isFinite(v)))
      return '<small class="bad">Нужно число</small>';
    const result = metricPlan(m)(raw);
    return result == null ? '—' : '<b>' + num(result) + '</b>';
  }
  function valuesUI() {
    const perPupil = edit.ms.length === 1 && gradeInputMode(edit, edit.ms[0]) === 'totals';
    const found = work.ix,
      offset = work.page * 30,
      idx = found.slice(offset, offset + 30);
    return box(
      pair(
        input(
          'fileSearch',
          work.search,
          perPupil
            ? 'type="search" placeholder="Найти школу"'
            : 'type="search" placeholder="Имя, школа, класс или ID"',
        ),
        row(
          offset > 0 && btn('file-prev', '←'),
          sm(found.length ? offset + 1 + '–' + (offset + idx.length) + ' из ' + found.length : 'Нет совпадений'),
          offset + 30 < found.length && btn('file-next', '→'),
        ),
      ),
      '<div id="filehint">' + fdManualHeader() + '</div>',
      table(
        [
          perPupil ? 'Школа' : 'Участник',
          ...work.fields.map(entryLabel),
          ...(perPupil ? ['Оценок на ученика'] : []),
        ],
        idx.map((i) => {
          const p = edit.people[i];
          return tr([
            '<b>' + e(p.name) + '</b>' + sm([p.sub, p.id].filter(Boolean).join(' · ')),
            ...work.fields.map((m, j) => {
              let k = 'v' + i + '_' + j,
                raw = work.dirty.get(k)?.raw ?? edit.values[p.id]?.[m.id] ?? '';
              return input(
                k,
                raw,
                'class="score" inputmode="decimal" aria-label="' + e(inputTitle(m) + ' · ' + p.name) + '"',
              );
            }),
            ...(perPupil
              ? ['<span aria-live="polite" id="row-average-' + i + '">' + gradeRowResult(i) + '</span>']
              : []),
          ]);
        }),
      ),
      pair(btn('close', 'Отмена'), btn('applyvalues', 'Применить', 'primary')),
    );
  }
  function dataAct(a, v) {
    switch (a) {
      case 'values':
        if (!edit.people.length) throw Error('Сначала выберите участников.');
        fdCheck(edit);
        work = {
          fields: dataFields(edit),
          dirty: new Map(),
          search: '',
          page: 0,
          ix: edit.people.map((p, i) => i),
        };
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
          if (dataError(m, n)) throw Error(p.name + ' · ' + m.name + ' · ' + inputError(m));
        }
        preserveOrigins(edit, new Set([...work.dirty.values()].map((item) => item.m)));
        const manualStamp = { label: sourceNames.manual, at: now(), by: me().id };
        for (const { p, m, raw } of work.dirty.values()) {
          (edit.values[p.id] ??= {})[m.id] = fdNumber(raw);
          rememberSource(edit, p, m, manualStamp);
          m.max = inputMax(m);
          m.key = 'manual';
          delete m.customMax;
          m.source = sourceNames.manual;
          delete m.kind;
          delete m.pendingImport;
          delete m.sampleKey;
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
        if (imp.gradeMode && imp.gradePair?.some((m) => !res.cols.has(m.id)))
          throw Error('Выберите оба столбца с исходными данными.');
        if (!res.cols.size) throw Error('Нет значений для импорта.');
        if (imp.auto && imp.savedId && !edit.status && !Object.keys(edit.values).length) {
          const matched = new Set(res.updates.map((r) => r.id));
          edit.people = edit.people.filter((p) => matched.has(p.id));
          edit.dynamic = false;
          delete edit.selection;
        }
        if (res.adds.length) {
          edit.dynamic = false;
          edit.people.push(...res.adds);
        }
        if (imp.auto) {
          if (!imp.gradeMode) {
            imp.ms = imp.ms.filter((m, j) => imp.map[j] >= 0);
            if (!imp.ms.length) throw Error('Выберите хотя бы один показатель.');
          }
          for (const m of imp.ms) {
            delete m.aux;
            if (!imp.gradeMode)
              for (const { cells } of res.updates) {
                const value = cells.find((c) => c[0] === m.id)?.[1];
                if (value != null) {
                  m.max = Math.max(m.max, value);
                  m.min = Math.min(m.min, value);
                }
              }
          }
          if (imp.gradeMode && imp.gradePair) {
            edit.ms = [gradeRatio(imp.gradePair)];
            edit.title = edit.title || 'Школы · оценки на ученика';
          } else {
            edit.ms = imp.ms;
            equal(edit);
          }
        }
        preserveOrigins(
          edit,
          dataFields(edit).filter((m) => res.cols.has(m.id)),
        );
        const stamp = addOriginal(edit, imp, res);
        for (const { id, cells } of res.updates) {
          for (const [mid, v] of cells) {
            (edit.values[id] ??= {})[mid] = v;
            if (stamp) ((edit.origins ??= {})[id] ??= {})[mid] = stamp;
          }
        }
        for (const m of dataFields(edit))
          if (res.cols.has(m.id)) {
            m.max = inputMax(m);
            m.key = 'manual';
            delete m.customMax;
            m.source = sourceNames.excel;
            delete m.kind;
            delete m.pendingImport;
            delete m.sampleKey;
          }
        if (res.cols.size) {
          edit.source = 'Excel · ' + imp.sheet + ' · ' + now();
          markData(edit);
        }
        toast('Загружено строк — ' + res.updates.length);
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
        m = work.fields[+match[2]],
        val = fdNumber(v);
      if (val === (edit.values[p.id]?.[m.id] ?? null)) work.dirty.delete(k);
      else work.dirty.set(k, { p, m, raw: v });
      el.style.borderColor = dataError(m, val) ? '#c33e37' : '';
      const live = $('#row-average-' + match[1]);
      if (live) live.innerHTML = gradeRowResult(+match[1]);
      const hint = $('#filehint');
      if (hint) hint.innerHTML = fdManualHeader();
      return;
    }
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
    } else if (k.startsWith('map')) imp.map[+k.slice(3)] = +v;
    else if (k === 'weight-pupils' && imp.averages) {
      imp.ms = el.checked ? imp.averages : imp.averages.filter(readyAverage).map((m) => ({ ...m, w: 100 }));
      imp.map = imp.ms.map((m) => imp.h.findIndex((h) => norm(h.slice(0, 70)) === norm(m.name)));
    } else if (k === 'grade-import') imp.gradeMode = el.checked;
    else if (k === 'fileclear') imp.clear = el.checked;
    else if (k.startsWith('resolve')) imp.replacements.set(+k.slice(7), v);
    else return;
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
    try {
      ref.rows = ref.book = ref.savedId = ref.request = null;
      const book = await loadWorkbook(f, f.name);
      if (imp !== ref || panel !== 'import' || ref.request) return;
      imp.blob = f;
      imp.filename = f.name;
      imp.book = book;
      imp.sheet = firstSource(book).sheet;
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
    let list = db.items
      .filter(
        (x) =>
          visible(x) &&
          (!filter.mine || x.people.some(current)) &&
          (!filter.author || isAuthor(x)) &&
          (!filter.fav || fav().includes(x.id)) &&
          (filter.type < 0 || x.type == filter.type) &&
          (filter.status < 0 ? lifecycle(x) !== 5 : lifecycle(x) == filter.status) &&
          norm(x.title).includes(norm(filter.q)),
      )
      .map(liveResults);
    return box(
      pair(
        row(rdFirst() && btn('open', '← Школы', 'bare', rdFirst().id), '<h1>Список рейтингов</h1>'),
        row(
          admin() && btn('directory', 'Участники', '', 0),
          fileAdmin() && btn('rf-files', 'Файлы рейтингов'),
          create()
            ? row(btn('excelnew', 'Импорт Excel'), btn('new', '＋ Создать рейтинг', 'primary'))
            : tag('Просмотр'),
        ),
      ),
      isParent() && info('Рейтинги ребёнка · ' + e(child()?.name) + ' · ' + e(child()?.sub)),
      pair(
        row(
          input('q', filter.q, 'type="search" placeholder="Поиск рейтинга"'),
          sel(
            'rd-kind-list',
            [
              [-1, 'Все объекты'],
              ...types
                .map((t, i) => [i, t])
                .filter(([i]) => (student() ? [1, 2].includes(i) : create() || i !== 5)),
            ],
            filter.type,
          ),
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
    const scope = new Set(reg.scope(me()));
    const counts = types
      .slice(0, 5)
      .map((_, i) => reg.list(i).filter((p) => scope.has(p.org) && (!du || p.uoId === du)).length);
    let pool = people(dt),
      schools = people(0).filter((p) => !du || p.uoId === du),
      arr = dirRows();
    return box(
      sm('Демонстрационная база · идентификаторы используются в шаблонах Excel'),
      '<div class="tabs">' +
        types
          .slice(0, 5)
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
  const orderScope = (x) =>
    x.type === 0
      ? 'Учитываются поручения сотрудников школы и результаты, назначенные учреждению. Одно поручение учитывается один раз на школу.'
      : 'Учитываются личные поручения и назначенные исполнителю этапы.';
  function orderHelp(x) {
    return box(
      sm(orderScope(x)),
      sm(
        'Отбор по дате назначения. Исполненным считается принятый результат. Прочерк означает, что данных для расчёта нет.',
      ),
    );
  }
  function auxiliary(x, m, j) {
    const peers = x.ms.flatMap((other) => (other === m ? [] : argumentsOf(other)));

    const label = j
      ? 'Поле ' + letter(j + 1)
      : m.method === 'percent'
        ? 'Всего'
        : m.method === 'formula'
          ? 'Поле B'
          : x.type === 0
            ? 'Количество учеников'
            : 'Количество участников';
    const same = peers.find((f) => norm(f.name) === norm(label));
    if (same && !j && m.method !== 'formula') return same;
    return { ...manualMetric(same ? label + ' · ' + m.name : label, 0, sourceOf(m) === 'excel'), aux: true };
  }
  function changeMethod(x, m, method) {
    if (!calculationModes.some(([key]) => key === method)) return;
    if (!calculated(m) && method !== 'absolute') m.previousScale = [m.min, m.max];
    if (m.method !== method && m.output?.startsWith('Оценок на '))
      m.output = method === 'per' && gradeColumn(m.name) === 'grades' ? 'Оценок на ученика' : '';
    m.method = method;
    if (method === 'absolute') {
      [m.min, m.max] = m.previousScale || [0, 100];
    } else {
      m.args ??= [];
      if (!m.args.length) m.args.push(auxiliary(x, m, 0));
      m.expr ??= 'A / B';
      m.unit ??= 1;
      if (!m.fixed) {
        m.min = 0;
        m.max = 100;
      }
    }
    x.source = origin(x);
  }
  function exampleLine(x, m) {
    try {
      const read = metricPlan(m, true);
      let filled = 0,
        invalid = 0,
        example = '';
      for (const p of x.people) {
        const raw = x.values[p.id] || {};
        if (!fieldsOf(m).some((f) => raw[f.id] != null)) continue;
        const v = read(raw);
        if (v == null) {
          invalid++;
          continue;
        }
        filled++;
        if (!example) example = p.name + ' · ' + equation(m, raw, v);
      }
      return (
        '<b>' +
        e(example || expressionFor(m)) +
        '</b>' +
        sm(
          filled || invalid
            ? 'Результатов — ' + filled + (invalid ? ' · без результата — ' + invalid : '')
            : 'После ввода данных здесь появится пример расчёта.',
        )
      );
    } catch (error) {
      return '<span class="bad">' + e(error.message) + '</span>';
    }
  }
  function argFields(x, m, i, a, j) {
    const prefix = 'arg' + i + '_' + j + '_';
    const options = [
      ['manual', sourceNames.manual],
      ['excel', sourceNames.excel],
    ];
    if (supportedOrders(x.type)) options.push(['orders', sourceNames.orders]);
    const peers = uniqueFields(x.ms.filter((o) => o !== m).flatMap(argumentsOf));
    const shared = peers.some((b) => a.id === b.id);
    for (const f of peers)
      if (!fieldsOf(m).some((v) => v !== a && v.id === f.id))
        options.push(['share-' + f.id, 'Общее поле · ' + f.name]);
    x.ms.forEach((v, k) => {
      if (v !== m && !calculated(v)) options.push(['move-' + k, 'Перенести из показателей · ' + v.name]);
    });
    const kind =
      m.method === 'per'
        ? 'Название второго столбца'
        : m.method === 'percent'
          ? 'Что принимаем за 100%'
          : letter(j + 1) + ' · Исходное значение';
    return box(
      grid(
        field(
          kind,
          shared
            ? '<span class="rc-shared">' + e(a.name) + '</span>'
            : input(prefix + 'name', a.name, 'maxlength="70"'),
        ),
        field(
          m.method === 'formula' ? 'Источник ' + letter(j + 1) : 'Откуда взять это число',
          sel(prefix + 'source', options, shared ? 'share-' + a.id : sourceOf(a)),
        ),
      ),
      !shared &&
        a.key === 'orders' &&
        field(
          'Показатель поручений',
          sel(
            prefix + 'kind',
            Object.entries(orderMeasures).map(([v, d]) => [v, d[0]]),
            a.kind,
          ),
        ),
      shared && sm('Одно поле используется в нескольких расчётах.'),
    );
  }
  function simpleMethod(x, m, i) {
    const grades = gradeColumn(m.name) === 'grades' || averageGrades(m.name);
    const per = x.type === 0 || grades ? 'В среднем на одного ученика' : 'В среднем на одного участника';
    const opts = [
      ['absolute', grades && !averageGrades(m.name) ? 'Общее число оценок' : 'Значение без пересчёта'],
      ['per', per],
      ['percent', 'Доля в процентах'],
      ['formula', 'Своя формула'],
    ];
    return field('Что сравниваем', sel('m' + i + 'method', opts, m.method || 'absolute'));
  }
  function gradeChoice(mode, i) {
    const choices = [
      ['totals', 'Общее число оценок и число учеников', 'Айлам посчитает среднее'],
      ['ready', 'Готовое среднее на ученика', 'Введу одно число по каждой школе'],
    ];
    return (
      '<div class="simple-choice" role="group" aria-label="Какие данные у вас есть?"><h3>Какие данные у вас есть?</h3>' +
      grid(
        ...choices.map(
          ([value, title, hint]) =>
            '<button type="button" class="simple-card" data-r="grade-mode" data-v="' +
            i +
            ':' +
            value +
            '" aria-pressed="' +
            (value === mode) +
            '"><b>' +
            title +
            '</b>' +
            sm(hint) +
            '</button>',
        ),
      ) +
      '</div>'
    );
  }
  function simpleExample(x, m, mode) {
    try {
      const read = metricPlan(m, true);
      let label = 'Пример',
        raw,
        answer;
      for (const p of x.people) {
        const values = x.values[p.id] || {};
        const value = read(values);
        if (Number.isFinite(value)) {
          label = p.name;
          raw = values;
          answer = value;
          break;
        }
      }
      const a = raw ? raw[m.id] : 1200,
        b = raw ? raw[m.args?.[0]?.id] : 300;
      const grades = (n) =>
        num(n) + ' ' + (!Number.isInteger(n) ? 'оценки' : plural(n, ['оценка', 'оценки', 'оценок']));
      const pupils = (n) =>
        num(n) + ' ' + (!Number.isInteger(n) ? 'ученика' : plural(n, ['ученик', 'ученика', 'учеников']));
      let example = '';
      if (mode === 'totals')
        example = grades(a) + ' ÷ ' + pupils(b) + ' = <b>' + grades(answer ?? 4) + ' на ученика</b>';
      else if (mode === 'ready')
        example = 'Готовый результат — <b>' + grades(answer ?? 4) + ' на ученика</b>. Повторно делить не нужно.';
      else if (m.method === 'per' || m.method === 'percent') {
        const ratio = m.method === 'percent';
        const first = raw ? a : ratio ? 18 : 1200,
          second = raw ? b : ratio ? 20 : 300;
        const line = raw ? answer : (first / second) * multiplier(m);
        if (ratio) example = num(first) + ' из ' + num(second) + ' = <b>' + num(line) + '%</b>';
        else
          example =
            num(first) +
            ' ÷ ' +
            num(second) +
            (multiplier(m) === 1 ? '' : ' × ' + num(multiplier(m))) +
            ' = <b>' +
            num(line) +
            '</b>';
      } else if (m.method === 'formula') return exampleLine(x, m);
      if (!example) return '';
      return '<div class="simple-example"><small>' + e(label) + '</small><div>' + example + '</div></div>';
    } catch (error) {
      return '<span class="bad">' + e(error.message) + '</span>';
    }
  }
  function calculationFields(x, m, i) {
    const mode = gradeInputMode(x, m),
      type = m.method || 'absolute',
      prefix = 'm' + i;
    const details = calculationOpen.has(m.id);
    const direction = field(
      'Как распределить места',
      sel(
        prefix + 'dir',
        [
          [1, 'Больше — лучше'],
          [-1, 'Меньше — лучше'],
        ],
        m.dir,
      ),
    );
    const args = argumentsOf(m).map((a, j) => argFields(x, m, i, a, j));
    const formula =
      type === 'formula' &&
      box(
        sm('A — ' + m.name),
        ...args,
        row(
          m.args.length < 25 && btn('arg-add', '＋ Добавить поле', 'bare', i),
          m.args.length > 0 && btn('arg-remove', 'Убрать ' + letter(m.args.length), 'bare', i),
        ),
        field(
          'Формула',
          input(prefix + 'expr', m.expr, 'maxlength="512" placeholder="Например, A / B × 100" autocomplete="off"'),
        ),
        sm('Используйте буквы полей, числа, скобки и знаки +, −, ×, ÷.'),
      );
    const controls = [
      direction,
      type === 'per' &&
        field(
          'На сколько человек',
          sel(
            prefix + 'unit',
            [
              [1, 'На одного'],
              [100, 'На 100'],
              [1000, 'На 1 000'],
            ],
            m.unit || 1,
          ),
        ),
      calculated(m) &&
        field(
          'Название в рейтинге',
          input(
            prefix + 'output',
            m.output || '',
            'maxlength="90" placeholder="' + e(metricLabel({ ...m, output: '' })) + '"',
          ),
        ),
      (calculated(m) || readyAverage(m)) &&
        field(
          'Шкала баллов',
          sel(
            prefix + 'fixed',
            [
              [0, 'Автоматически'],
              [1, 'Задать границы'],
            ],
            m.fixed ? 1 : 0,
          ),
        ),
    ].filter(Boolean);
    const scale = !automaticScale(m);
    const more = box(
      mode && simpleMethod(x, m, i),
      mode === 'totals' && args.join(''),
      grid(...controls),
      scale &&
        grid(
          field('Минимум', input(prefix + 'min', m.min, 'type="number" step="any"')),
          field('Максимум', input(prefix + 'max', m.max, 'type="number" step="any"')),
        ),
      sm(
        scale
          ? 'Для перевода в баллы используются эти две границы. При выборе «Меньше — лучше» шкала обратная.'
          : 'Айлам рассчитает границы шкалы по результатам участников.',
      ),
    );
    const main = box(
      mode ? gradeChoice(mode, i) : simpleMethod(x, m, i),
      !mode && ['per', 'percent'].includes(type) && args.join(''),
      formula,
      calculated(m) || mode
        ? '<div id="rc-example-' + i + '" aria-live="polite">' + simpleExample(x, m, mode) + '</div>'
        : '',
      !mode &&
        sm(
          (m.dir === 1 ? 'Чем больше значение, тем выше ' : 'Чем меньше значение, тем выше ') +
            (x.ms.length === 1 ? 'место в рейтинге.' : 'балл за этот показатель.'),
        ),
    );
    const options =
      '<details class="simple-options" data-metric="' +
      e(m.id) +
      '" ' +
      (details ? 'open' : '') +
      '><summary>Дополнительные настройки</summary>' +
      more +
      '</details>';
    return { main, options };
  }

  function changeArgument(x, m, j, field, v) {
    let a = m.args[j];
    if (field === 'name') {
      a.name = v;
      return;
    }
    const shared = x.ms.some((n) => n !== m && argumentsOf(n).some((f) => f.id === a.id));
    if (v.startsWith('share-')) {
      const other = dataFields(x).find((f) => f.id === v.slice(6));
      if (other) m.args[j] = other;
    } else if (v.startsWith('move-')) {
      const k = +v.slice(5),
        other = x.ms[k];
      if (!other || other === m || calculated(other)) return;
      if (
        !confirm(
          'Перенести «' +
            other.name +
            '» в исходные данные? Его вес будет добавлен к показателю «' +
            m.name +
            '».',
        )
      )
        return;
      m.args[j] = { ...other, aux: true, w: 0 };
      m.w = round(m.w + other.w);
      x.ms.splice(k, 1);
    } else if (v === 'orders' || field === 'kind') {
      const kind =
        field === 'kind'
          ? v
          : Object.keys(orderMeasures).find((k) => !dataFields(x).some((f) => f.kind === k)) || 'assigned';
      m.args[j] = { ...orderMetric(kind, 0), aux: true };
    } else {
      if (shared) {
        a = { ...manualMetric('Поле ' + letter(j + 1) + ' · ' + m.name, 0), aux: true };
        m.args[j] = a;
      }
      a.key = 'manual';
      a.source = sourceNames[v];
      delete a.kind;
      delete a.pendingImport;
      if (v === 'excel') a.pendingImport = true;
    }
    x.source = origin(x);
  }
  function calculationAction(a, v) {
    if (a === 'grades') {
      const useExcel = edit.ms.length === 1 && edit.ms[0].pendingImport;
      gradePreset(edit);
      if (useExcel && edit.ms.length === 1 && calculated(edit.ms[0])) {
        for (const m of dataFields(edit)) {
          m.pendingImport = true;
          m.source = sourceNames.excel;
        }
        edit.source = origin(edit);
      }
    } else {
      const m = edit.ms[+v];
      if (a === 'arg-add' && m.args.length < 25) m.args.push(auxiliary(edit, m, m.args.length));
      if (a === 'arg-remove' && m.args.length) m.args.pop();
      edit.source = origin(edit);
    }
    paint();
  }
  function refreshExample(i, m) {
    const line = $('#rc-example-' + i);
    if (line) line.innerHTML = simpleExample(edit, m, gradeInputMode(edit, m));
  }

  function sourceFields(x, m, i) {
    const pick = sourceOf(m),
      allowed = supportedOrders(x.type);
    const options = Object.entries(sourceNames)
      .map(
        ([v, title]) =>
          '<option value="' +
          v +
          '"' +
          (pick === v ? ' selected' : '') +
          (!allowed && v === 'orders' ? ' disabled' : '') +
          '>' +
          e(title) +
          '</option>',
      )
      .join('');
    const source = field('Источник', '<select data-f="m' + i + 'key">' + options + '</select>');
    if (pick === 'orders')
      return grid(
        source,
        field(
          'Показатель',
          sel(
            'm' + i + 'kind',
            Object.entries(orderMeasures).map(([k, a]) => [k, a[0]]),
            m.kind,
          ),
        ),
      );
    return source;
  }
  function editSource(x, m, i, key, value) {
    if (key !== 'kind' && value !== 'orders') preserveOrigins(x, [m]);
    if (key === 'kind' || value === 'orders') {
      if (!supportedOrders(x.type)) return;
      const kind =
        key === 'kind'
          ? value
          : Object.keys(orderMeasures).find((k) => !x.ms.some((v) => v.key === 'orders' && v.kind === k)) ||
            'done';
      if (!orderMeasures[kind]) return;
      const next = orderMetric(kind, m.w);
      if (m.key === 'orders' && m.name !== orderMeasures[m.kind][0]) next.name = m.name;
      x.ms[i] = next;
    } else {
      if (!manualConsent(x)) return;
      const blank = m.key === 'orders' && !x.people.some((p) => x.values[p.id]?.[m.id] != null);
      if (blank) {
        const name = m.name === orderMeasures[m.kind][0] ? 'Показатель ' + (i + 1) : m.name;
        x.ms[i] = manualMetric(name, m.w, value === 'excel');
      } else {
        m.max = inputMax(m);
        m.key = 'manual';
        m.source = sourceNames[value];
        delete m.kind;
        delete m.pendingImport;
        if (value === 'excel') m.pendingImport = true;
      }
      markData(x);
    }
    x.source = origin(x);
  }
  function addMetric(x) {
    const kind =
      supportedOrders(x.type) &&
      x.ms.some((m) => m.key === 'orders') &&
      Object.keys(orderMeasures).find((k) => !x.ms.some((m) => m.kind === k));
    let n = x.ms.length + 1;
    const m = kind ? orderMetric(kind, 0) : manualMetric('Показатель ' + n, 0);
    while (x.ms.some((a) => norm(a.name) === norm(m.name))) m.name = 'Показатель ' + ++n;
    x.ms.push(m);
    x.source = origin(x);
  }
  function proposedMetrics(q, t) {
    const excel = /excel|xlsx|csv|таблиц|импорт/.test(q);
    if ((t === 0 || t === 5) && /оцен|отмет/.test(q) && /учен|учащ|обуча/.test(q)) {
      aiNote = 'Количество оценок делится на число учеников. Введите оба значения или импортируйте таблицу.';
      const m = gradeRatio([
        manualMetric('Количество оценок', 100, excel),
        manualMetric('Количество учеников', 0, excel),
      ]);
      if (/на 1000|на 1 000/.test(q)) {
        m.unit = 1000;
        m.output = 'Оценок на 1 000 учеников';
      } else if (/на 100/.test(q)) {
        m.unit = 100;
        m.output = 'Оценок на 100 учеников';
      }
      return [m];
    }
    const manual = excel || /вручную|ручн/.test(q);
    const source = /поручен|просроч|срок|скорост|время исполн|доработ/.test(q);
    if (source && !manual) {
      if (!supportedOrders(t)) {
        aiNote =
          'Поручения можно рассчитать для школ, учителей и директоров. Для этого состава доступны ручной ввод и импорт из таблицы.';
        return [];
      }
      const rules = [
        ['hours', /скорост|врем[яени]+ (?:выполн|исполн)|средн\S* срок|срок(?:и|а)? исполнения/],
        ['share', /(?:дол[яюие]|процент) (?:выполн|исполн)/],
        ['ontime', /в срок|своеврем|соблюдени\S* срок/],
        ['late', /просроч|опоздан/],
        ['returned', /возврат|доработ/],
        ['assigned', /назначен|выдан|всего поручен/],
        ['failed', /не исполнен|невыполн/],
        ['review', /проверк/],
        ['progress', /в работе/],
        ['done', /(?:количеств\S*|число) (?:исполн|выполн)|(?:исполнено|выполнено) поручен/],
      ];
      const chosen = rules
        .map(([k, re]) => [k, q.search(re)])
        .filter((a) => a[1] >= 0)
        .sort((a, b) => a[1] - b[1]);
      return (chosen.length ? chosen : [['done']]).map(([k]) => orderMetric(k));
    }
    const names = [
      ['качеств', 'Качество знаний'],
      ['посещ', 'Посещаемость'],
      ['успева', 'Успеваемость'],
      ['задани', 'Выполнение заданий'],
      ['поручен', 'Исполнение поручений'],
      ['комисси', 'Баллы комиссии'],
    ];
    const picks = names.filter(([k]) => q.includes(k)).sort((a, b) => q.indexOf(a[0]) - q.indexOf(b[0]));
    if (!picks.length && !manual && supportedOrders(t)) return [orderMetric()];
    aiNote = excel
      ? 'Загрузите таблицу после применения настроек.'
      : 'Заполните значения вручную или загрузите таблицу.';
    return (picks.length ? picks : [['', 'Показатель 1']]).map(([, name]) => manualMetric(name, 100, excel));
  }

  const periodOptions = ['Учебный год', 'I четверть', 'II четверть', 'III четверть', 'IV четверть', 'Свой период'];
  function subjects(x) {
    let ids = teacher() ? new Set(reg.assignments(me()).map((a) => a.subjectId)) : null;
    return [
      ...(ids ? [] : [['', 'Все предметы']]),
      ...reg.subjects.filter((s) => !ids || ids.has(s.id)).map((s) => [s.id, s.name]),
    ];
  }
  // A single editable model is shared by the six screens. Only the last one can publish.
  const wizardSteps = [
    ['Основное', 'Основная информация', 'Укажите, кого и за какой период вы хотите сравнить.'],
    ['Участники', 'Участники и данные', 'Выберите участников и источник значений для рейтинга.'],
    [
      'Показатели',
      'Показатели',
      'Если показателей несколько, укажите, как каждый из них влияет на итоговый балл.',
    ],
    ['Расчёт', 'Как считать результат?', 'Выберите, что сравнивать, и проверьте данные участников.'],
    ['Правила', 'Правила и публикация', 'Укажите, как распределять места и когда сохранять результаты.'],
    ['Проверка', 'Проверка рейтинга', 'Проверьте места и баллы. Чтобы что-то изменить, выберите шаг вверху.'],
  ];
  const wExpanded = new Map();
  let wStep = 1,
    wReached = 1;
  function startWizard(step = 1, ready = false) {
    wExpanded.clear();
    gradeAlternates.clear();
    calculationOpen.clear();
    wStep = step;
    wReached = ready ? 6 : step;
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
    const choices = (teacher() ? [1, 2] : [0, 1, 2, 3, 4, 5]).map((t) => [t, types[t]]);
    return box(
      field(
        'Название рейтинга',
        input('title', x.title, 'placeholder="Например, выполнение поручений школами" maxlength="120" required'),
      ),
      field('Описание · необязательно', input('desc', x.desc, 'placeholder="Что показывает этот рейтинг"')),
      grid(
        field('Кого сравниваем', sel('type', choices, x.type)),
        teacher()
          ? field('Предмет', sel('subject', subjects(x), x.subject))
          : field('Период данных', sel('period', periodOptions, x.period)),
      ),
      teacher() && field('Период данных', sel('period', periodOptions, x.period)),
      grid(
        field('Начало периода', input('start', x.start, 'type="date" required')),
        field('Конец периода', input('end', x.end, 'type="date"')),
      ),
    );
  }
  function wizardRoster(x) {
    const size = x.people.length;
    const people = size
      ? x.people
          .slice(0, 3)
          .map((p) => p.name)
          .join(', ') + (size > 3 ? ' и ещё ' + num(size - 3) : '')
      : 'Добавьте участников вручную или загрузите список из таблицы.';
    const current = sourceOf(x.ms[0]);
    const choices = [
      [
        'orders',
        'Автоматический расчёт по поручениям',
        '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1" fill="white"/><path d="m8.5 13 2.5 2.5 4.5-5"/>',
      ],
      [
        'manual',
        'Введите значения для каждого участника',
        '<path d="m15 5 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"/>',
      ],
      [
        'excel',
        'Загрузите файл с участниками и показателями',
        '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 9v11"/>',
      ],
    ].filter(([key]) => key !== 'orders' || supportedOrders(x.type));
    const single = x.ms.length === 1 && !calculated(x.ms[0]);
    const files = dataFields(x).some((m) => sourceOf(m) === 'excel');
    return box(
      '<div class="wz-roster">' +
        pair(
          '<div><b>' + types[x.type] + ' · ' + num(size) + '</b>' + sm(people) + '</div>',
          btn('people', size ? 'Выбрать участников' : 'Добавить участников'),
        ) +
        '</div>',
      x.type === 5
        ? sm('Свой список доступен только автору рейтинга.')
        : x.dynamic && sm('Состав будет обновляться автоматически по выбранным фильтрам.'),
      single ? '<h3>Источник данных</h3>' : '<h3>Источники данных</h3>',
      single
        ? '<div class="wz-options" role="group" aria-label="Источник данных">' +
            choices
              .map(
                ([key, hint, icon]) =>
                  '<button type="button" data-r="w-source" data-v="' +
                  key +
                  '" aria-pressed="' +
                  (current === key) +
                  '">' +
                  '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                  icon +
                  '</svg>' +
                  '<strong>' +
                  sourceNames[key] +
                  '</strong>' +
                  sm(hint) +
                  '</button>',
              )
              .join('') +
            '</div>'
        : box(
            '<b>' + e(origin(x)) + '</b>',
            sm(
              'Источники каждого показателя можно изменить на следующем шаге. Дополнительные поля формулы настраиваются на шаге «Расчёт».',
            ),
          ),
      (files || x.type === 5) &&
        row(
          btn('w-import', fileAdmin() ? 'Выбрать таблицу' : 'Загрузить таблицу'),
          can('export') && btn('template', '↓ Шаблон', 'bare'),
          files && !dataFields(x).some((m) => m.pendingImport) && sm('Данные из таблицы загружены'),
        ),
      single &&
        current === 'manual' &&
        sm('После выбора показателей вы сможете ввести значения на шаге «Расчёт».'),
      single &&
        current === 'orders' &&
        sm('Дальше выберите, что сравнивать, например количество исполненных поручений или время исполнения.'),
      x.carriedValues && sm('Предыдущие значения сохранены для ручного редактирования.'),
      staleManual(x) && info('Период изменился. Для ручных данных потребуется подтвердить перенос значений.'),
    );
  }
  const weightSum = (x) => round(x.ms.reduce((sum, m) => sum + m.w, 0));
  function wizardMetrics(x) {
    const sum = weightSum(x),
      many = x.ms.length > 1;
    const preset =
      (x.type === 0 || x.type === 5) &&
      !x.ms.some((m) => gradeInputMode(x, m) || (calculated(m) && gradeColumn(m.name) === 'grades'));
    return box(
      ...x.ms.map(
        (m, i) =>
          '<div class="wz-metric">' +
          box(
            many && pair('<b>Показатель ' + (i + 1) + '</b>', btn('remove', 'Удалить', 'bare', i)),
            sourceFields(x, m, i),
            '<div class="wz-name">' +
              field(
                calculated(m)
                  ? m.method === 'formula'
                    ? 'A · Исходный показатель'
                    : 'Название исходного столбца'
                  : 'Название в рейтинге',
                input('m' + i + 'name', m.name, 'maxlength="70"'),
              ) +
              (many || m.w !== 100
                ? field('Вес, %', input('m' + i + 'w', m.w, 'type="number" min="0.01" max="100" step="0.01"'))
                : '') +
              '</div>',
            m.key === 'orders' && sm(orderMeasures[m.kind][1]),
            calculated(m) &&
              sm('Результат — ' + metricLabel(m) + '. Способ расчёта можно изменить на следующем шаге.'),
          ) +
          '</div>',
      ),
      (many || x.ms[0].w !== 100) &&
        pair(
          btn('equal', 'Распределить поровну', 'bare'),
          '<b id="rsum" class="' + (sum === 100 ? 'good' : 'bad') + '">Итого ' + num(sum) + '%</b>',
        ),
      pair(
        btn('add', '＋ Добавить показатель'),
        preset && row(sm('Готовый шаблон'), btn('grades', 'Оценки на ученика', 'rc-grade')),
      ),
    );
  }
  function wizardCalculation(x) {
    const fields = dataFields(x),
      local = fields.filter((m) => m.key !== 'orders'),
      many = x.ms.length > 1;
    let singleOptions = '';
    const blocks = x.ms.map((m, i) => {
      const mode = gradeInputMode(x, m),
        settings = calculationFields(x, m, i);
      if (!many) {
        singleOptions = settings.options;
        return mode ? settings.main : box('<h3>' + e(inputTitle(m)) + '</h3>', settings.main);
      }
      const expanded = wExpanded.get(m.id) ?? i === 0;
      return (
        '<details class="wz-calc" data-metric="' +
        e(m.id) +
        '" ' +
        (expanded ? 'open' : '') +
        '><summary><b>' +
        e(metricLabel(m)) +
        '</b>' +
        sm('Вес ' + num(m.w) + '%') +
        '</summary>' +
        settings.main +
        settings.options +
        '</details>'
      );
    });
    const dataButtons = () => {
      const manual = btn('values', 'Ввести вручную', 'simple-action');
      const upload = btn('import', fileAdmin() ? 'Выбрать таблицу' : 'Загрузить Excel', 'simple-action');
      const preferFile = local.some((m) => sourceOf(m) === 'excel');
      return row(
        ...(preferFile ? [upload, manual] : [manual, upload]),
        can('export') && btn('template', '↓ Скачать шаблон Excel', 'bare'),
      );
    };
    const mode = !many && gradeInputMode(x, x.ms[0]);
    const plans = x.ms.filter((m) => fieldsOf(m).every((f) => f.key !== 'orders')).map((m) => metricPlan(m));
    let count = 0,
      zeros = 0,
      partial = 0,
      firstIssue = '';
    for (const p of x.people) {
      const raw = x.values[p.id] || {};
      const usable = local.every((m) => raw[m.id] != null) && plans.every((read) => Number.isFinite(read(raw)));
      if (usable) {
        count++;
        continue;
      }
      if (mode === 'totals') {
        const m = x.ms[0],
          divisor = raw[m.args[0].id];
        if (divisor != null && divisor <= 0) {
          zeros++;
          firstIssue = firstIssue || p.name;
        } else if (raw[m.id] != null || divisor != null) partial++;
      }
    }
    const status = local.length
      ? (usesOrders(x) ? 'Заполнено ' : 'Рассчитано ') + num(count) + ' из ' + num(x.people.length)
      : 'Из модуля «Поручения»';
    const prompt =
      local.length === 1
        ? 'Для каждого участника укажите значение «' + inputTitle(local[0]) + '».'
        : 'Укажите данные для каждого участника. В шаблоне уже есть нужные столбцы.';
    return box(
      ...blocks,
      '<div class="wz-data simple-data">' +
        box(
          pair('<h3>' + (x.type === 0 ? 'Данные школ' : 'Данные участников') + '</h3>', sm(status)),
          !mode && local.length > 0 && count < x.people.length && sm(prompt),
          zeros > 0 &&
            '<div class="simple-note">' +
              e(
                (zeros === 1 ? firstIssue : 'Школ с ошибкой — ' + zeros) +
                  '. Число учеников должно быть больше нуля. Без него среднее не посчитать.',
              ) +
              '</div>',
          partial > 0 && sm('Школы с неполными данными — ' + num(partial) + '. Для расчёта нужны оба числа.'),
          usesOrders(x) &&
            pair(
              sm('Поручения пересчитаются автоматически перед проверкой.'),
              btn('journal', 'Обновить из поручений'),
            ),
          local.length
            ? dataButtons()
            : '<details class="wz-other"><summary>Ввести другие значения</summary>' + dataButtons() + '</details>',
          usesOrders(x) &&
            '<details class="wz-order-help"><summary>Как учитываются поручения</summary>' +
              orderHelp(x) +
              '</details>',
        ) +
        '</div>',
      singleOptions,
    );
  }

  document.addEventListener(
    'toggle',
    (event) => {
      const row = event.target;
      if (row.matches?.('#rr .wz-calc')) wExpanded.set(row.dataset.metric, row.open);
      if (row.matches?.('#rr .simple-options')) {
        if (row.open) calculationOpen.add(row.dataset.metric);
        else calculationOpen.delete(row.dataset.metric);
      }
    },
    true,
  );

  function wizardRules(x) {
    return box(
      grid(
        field('Если нет значения', sel('miss', ['Без места', 'Ноль за показатель'], x.miss)),
        field('При равных баллах', sel('tie', ['Одинаковое место', 'Первый показатель', 'По алфавиту'], x.tie)),
      ),
      x.type !== 5
        ? field('Видимость результатов', sel('vis', ['Все участники', 'Только свой результат'], x.vis))
        : sm('Рейтинг со своим списком доступен только автору.'),
      grid(
        field('Показать с', input('publishFrom', x.publishFrom, 'type="date"')),
        field('Завершить после', input('publishTo', x.publishTo, 'type="date"')),
      ),
      sm('Оставьте даты пустыми, чтобы показывать рейтинг с начала периода до ручного завершения.'),
      scheduleUI(x),
    );
  }
  function wizardReview(x) {
    const schedule = x.schedule || { mode: 'daily' };
    const mode =
      schedule.mode === 'custom'
        ? schedule.dates.map(pretty).join(', ')
        : fixModes.find(([k]) => k === schedule.mode)?.[1];
    return box(
      '<div class="wz-summary">' +
        box(
          pair('<h3>' + e(x.title) + '</h3>', btn('w-step', 'Изменить', 'bare', 1)),
          x.desc && sm(x.desc),
          grid(
            '<div><b>' +
              types[x.type] +
              ' · ' +
              num(x.people.length) +
              '</b>' +
              sm(period(x)) +
              sm('При равенстве — ' + x.tie.toLowerCase()) +
              sm('Пропуски — ' + x.miss.toLowerCase()) +
              '</div>',
            '<div><b>' +
              e(x.type === 5 ? 'Только автор' : x.vis) +
              '</b>' +
              sm(
                'Показ с ' +
                  pretty(x.publishFrom || x.start) +
                  (x.publishTo ? ' по ' + pretty(x.publishTo) : ' до ручного завершения'),
              ) +
              sm('Фиксация · ' + mode) +
              '</div>',
          ),
        ) +
        '</div>',
      previewCoverage(x),
      results(x, true),
    );
  }
  function editor(x) {
    const screens = [wizardBasics, wizardRoster, wizardMetrics, wizardCalculation, wizardRules, wizardReview];
    let [, heading, hint] = wizardSteps[wStep - 1];
    if (wStep === 4 && x.ms.length === 1 && gradeInputMode(x, x.ms[0])) {
      heading = 'Оценки на ученика';
      hint =
        x.ms[0].dir === 1
          ? 'Чем больше оценок на ученика, тем выше место школы.'
          : 'Чем меньше оценок на ученика, тем выше место школы.';
    }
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
      '</h2>' +
      sm(hint) +
      '</header>' +
      '<div id="wz-error" role="alert"></div>' +
      screens[wStep - 1](x) +
      '</section>' +
      '<div class="wz-footer">' +
      (wStep === 1 ? btn('cancel', 'Отмена', 'bare') : btn('w-back', '← Назад', 'bare')) +
      (!id || x.status === 0 ? btn('draft', 'Сохранить черновик') : '') +
      (wStep === 6
        ? btn('save', id && x.status ? 'Сохранить и пересчитать' : 'Опубликовать', 'primary')
        : btn('w-next', wStep === 5 ? 'Проверить рейтинг →' : 'Далее →', 'primary')) +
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
      if (!x.people.length) throw Error('Добавьте хотя бы одного участника или загрузите список из таблицы.');
      checkScope(x);
    }
    if (n === 3) {
      if (x.ms.some((m) => !m.name.trim())) throw Error('Укажите название для каждого показателя.');
      if (new Set(x.ms.map((m) => norm(m.name))).size !== x.ms.length)
        throw Error('Дайте показателям разные названия.');
      if (x.ms.some((m) => !Number.isFinite(m.w) || m.w <= 0) || weightSum(x) !== 100)
        throw Error('Задайте каждому показателю положительный вес. Сумма весов должна быть равна 100%.');
    }
    if (n === 4) {
      if (x.ms.some((m) => ![m.min, m.max].every(Number.isFinite) || m.min >= m.max))
        throw Error('Укажите границы шкалы. Максимум должен быть больше минимума.');
      if (x.ms.length === 1 && gradeInputMode(x, x.ms[0])) {
        const mode = gradeInputMode(x, x.ms[0]);
        const read = metricPlan(x.ms[0]);
        if (!x.people.some((p) => Number.isFinite(read(x.values[p.id] || {})))) {
          throw Error(
            mode === 'totals'
              ? 'Укажите общее число оценок и число учеников хотя бы для одной школы. Учеников должно быть больше нуля.'
              : 'Введите готовое среднее хотя бы для одной школы или загрузите Excel.',
          );
        }
      }
      validate(x, false);
      const inputs = dataFields(x);
      if (!usesOrders(x) && !x.people.some((p) => inputs.some((m) => x.values[p.id]?.[m.id] != null)))
        throw Error('Внесите данные участников вручную или загрузите таблицу Excel.');
      for (const m of inputs.filter((m) => m.key !== 'orders' && !isRaw(m))) {
        const p = x.people.find((p) => dataError(m, x.values[p.id]?.[m.id] ?? null));
        if (p)
          throw Error(
            p.name + ' · ' + m.name + ' вне диапазона ' + m.min + '…' + m.max + '. Проверьте шкалу и данные.',
          );
      }
    }
    if (n === 5) {
      checkPublication(x);
      if (x.publishTo && x.publishTo < (x.publishFrom || x.start))
        throw Error('Дата завершения не может быть раньше начала показа.');
      validateSchedule(x, get());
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
          if (i === 4)
            for (const m of edit.ms) {
              wExpanded.set(m.id, true);
              if (
                !Number.isFinite(m.min) ||
                !Number.isFinite(m.max) ||
                m.min >= m.max ||
                (!isRaw(m) && edit.people.some((p) => dataError(m, edit.values[p.id]?.[m.id])))
              )
                calculationOpen.add(m.id);
            }
          if (wStep !== i || i === 4) revealStep(i);
          throw err;
        }
      }
      if (target === 6) return act('preview');
    }
    revealStep(target);
  }
  function changeSource(x, i, key, v) {
    const m = x.ms[i];
    if (key === 'key' && sourceOf(m) === v) return;
    if (
      key === 'key' &&
      v === 'orders' &&
      x.people.some((p) => x.values[p.id]?.[m.id] != null) &&
      !confirm('Использовать данные из поручений вместо введённых значений этого показателя?')
    )
      return;
    editSource(x, m, i, key, v);
    const next = x.ms[i];
    if (next !== m && m.method)
      for (const prop of ['method', 'args', 'expr', 'unit', 'output', 'fixed', 'previousScale'])
        next[prop] = m[prop];
    x.source = origin(x);
  }
  function uploadRoster(x) {
    if (!manualConsent(x)) return;
    const m = x.ms[0];
    const detect =
      !x.status &&
      x.ms.length === 1 &&
      !calculated(m) &&
      m.key !== 'orders' &&
      m.name === 'Показатель 1' &&
      !x.people.some((p) => x.values[p.id]?.[m.id] != null);
    startFile(detect);
    imp.keepType = true;
    paint();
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
  function rankingOrder(x, rows, scope) {
    const history = scope === 'history';
    const cols = [
      ['place', 'Место', ([p]) => p.place],
      ['name', history ? 'Участник' : types[x.type], ([, name]) => name],
      ...x.ms.map((m, i) => ['metric-' + (m.id ?? i), metricLabel(m), ([p]) => p.vals?.[i]]),
      ['score', 'Балл', ([p]) => p.score],
    ];
    if (!history) cols.push(['change', 'Изменение', ([p]) => placeChange(x, p)]);
    if (scope === 'results' && x.type === 0 && !student()) {
      const [score, delta] = cols.splice(-2);
      cols[1][1] = 'Школа';
      delta[1] = 'Динамика';
      cols.splice(2, 0, score, delta);
    }
    const order = sorts[scope];
    const column = cols.find(([key]) => order?.key === key);
    const active = column ? order : { key: 'score', asc: false };
    if (column && !(active.key === 'score' && !active.asc)) {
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
  function rankingTable(x, rows, offset, scope, draw) {
    const { cols, active, history } = rankingOrder(x, rows, scope);
    const headings = cols.map(([key, title]) => {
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
    return table(headings, rows.slice(offset * 40, offset * 40 + 40).map(draw), true);
  }
  function sortRows(button) {
    const { scope, v: key, asc } = button.dataset;
    const tableBox = button.closest('.tbl');
    const left = tableBox.scrollLeft;
    const drawer = button.closest('.drawer');
    const top = drawer?.scrollTop;
    sorts[scope] = { key, asc: asc === '1' };
    if (scope === 'history') hpage = 0;
    if (scope === 'results') page = 0;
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
    let search = preview ? '' : find,
      offset = preview ? 0 : page;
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
          '<div><h1>' + e(x.title) + '</h1>' + sm(period(x) + (x._frame ? '' : ' · ' + x.at)) + '</div>',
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
      usesOrders(x) &&
        !ranked.length &&
        info('Пока нет данных для распределения мест. Проверьте период, исполнителей и статусы поручений.'),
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
          row(
            input('find', find, 'type="search" placeholder="Найти участника"'),
            x.status && '<span class="rr-period-difference">' + e(comparisonLabel(x)) + '</span>',
          ),
          row(
            btn('method', 'ⓘ Методика', 'bare'),
            writable && btn('history', 'История · ' + x.history.length, 'bare'),
          ),
        ),
      rankingTable(x, rows, offset, preview ? 'preview' : 'results', ([p, n]) =>
        tr(
          [
            p.place && p.place < 4 ? '<span class="ic">' + p.place + '</span>' : p.place || '—',
            '<b>' + e(n) + '</b>' + (!student() && x.type !== 0 ? sm(p.sub) : ''),
            ...p.vals.map((v, j) => num(v) + (v != null && x.ms[j].method === 'percent' ? ' %' : '')),
            '<b>' + num(p.score) + '</b>',
            delta(x, p),
            preview ? '' : '›',
          ],
          preview ? '' : 'person',
          p.id,
          current(p) ? 'hl' : '',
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
      sm(x.source || origin(x)),
    );
  }
  function historyUI(x) {
    if (!x.history.length) return info('Здесь появятся предыдущие расчёты после обновления.');
    let h = x.history[hs],
      rows = h.rows.map((r) => [r, r.name || x.people.find((p) => p.id === r.id)?.name || 'Исключён']);
    return box(
      field(
        'Расчёт',
        sel(
          'hs',
          x.history.map((s, i) => [i, s.at + ' · ' + (s.period || 'Демо')]),
          hs,
        ),
      ),
      sm('Здесь показаны последние 20 пересчётов. Состояние на конец дня можно выбрать кнопкой даты в рейтинге.'),
      h.subject && sm('Предмет · ' + (reg.subjects.find((s) => s.id === h.subject)?.name || 'Все предметы')),
      sm(
        h.ms
          .map(
            (m) =>
              metricLabel(m) + ' · ' + m.w + '% ' + (m.dir == 1 ? '↑' : '↓') + ' [' + m.min + '…' + m.max + ']',
          )
          .join(' / '),
      ),
      sm([h.miss, h.tie, h.source].filter(Boolean).join(' · ')),
      rankingTable(h, rows, hpage, 'history', ([r, name]) =>
        tr([
          r.place || '—',
          '<b>' + e(name) + '</b>' + sm(r.sub),
          ...h.ms.map((m, j) => num(r.vals?.[j])),
          num(r.score),
        ]),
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
    let q = norm(question);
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
    if (
      !teacher() &&
      /оцен|отмет/.test(q) &&
      /учен|учащ|обуча/.test(q) &&
      (/школ(?!ьник)/.test(q) || (/на (?:одного |1 |100 |1000 )?учен/.test(q) && edit.type === 0))
    )
      t = 0;
    let cl = q.match(/(?:^|\s)(1[01]|[1-9])\s*[«"“]?([а-где])[»"”]?(?=\s|$|[.,])/i);
    if (cl && ![1, 2].includes(t)) t = 2;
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
    let quarter = q.match(/(?:^|\s)(iv|iii|ii|i|[1234])(?:-?ю|-?я)?\s*четвер/);
    if (quarter || q.includes('учебный год')) {
      let a = quarter?.[1];
      x.period = a ? (['I', 'II', 'III', 'IV'][+a - 1] || a.toUpperCase()) + ' четверть' : 'Учебный год';
      updatePeriod(x);
    }
    let dates = [...q.matchAll(/(\d\d)\.(\d\d)\.(\d{4})/g)].map((a) => [a[3], a[2], a[1]].join('-'));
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
          ...x.ms.map((m) => pair(e(metricLabel(m)), '<b>' + num(m.w) + '%</b>')),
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
    if (panel === 'weights') {
      if (canSetWeights()) return weightsDialog(weightRows);
      t = 'Веса рейтингов';
      const weights = weightsState(weightRows.map((r) => r.weight));
      v = box(
        table(
          ['Рейтинг', 'Вес', 'Доля'],
          weightRows.map((r, j) => tr([e(r.title), num(r.weight), weightPercent(weights.shares[j])])),
        ),
        sm('Веса общего рейтинга задаёт администратор министерства.'),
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
    if (panel === 'rd-edit' || panel === 'rd-delete') {
      t = panel === 'rd-edit' ? 'Редактировать рейтинг' : 'Удалить рейтинг';
      const choices = manageable(panel);
      v = choices.length
        ? '<div class="rd-names">' +
          choices
            .map((r) =>
              btn(
                'rd-target',
                e(r.title) +
                  (choices.some((y) => y.id !== r.id && norm(y.title) === norm(r.title))
                    ? sm(types[r.type] + ' · ' + period(r) + ' · ' + r.id.slice(-6))
                    : ''),
                '',
                r.id,
              ),
            )
            .join('') +
          '</div>'
        : sm('Нет доступных рейтингов.');
    }
    if (panel === 'delete' || panel === 'rd-confirm') {
      if (panel === 'rd-confirm') x = manageable('rd-delete').find((r) => r.id === pid);
      if (!x) return '';
      t = 'Удалить рейтинг?';
      v = box(
        sm(x.title + ' · ' + types[x.type] + ' · ' + period(x) + ' · ' + x.id.slice(-6)),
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
        sm('Сначала проверьте значения. Изменения вступят в силу после сохранения.'),
      );
    }
    if (panel === 'method') {
      t = 'Методика';
      v = x._overall
        ? overallInfo(x)
        : box(
            info(
              'Балл равен сумме вкладов. Для растущего показателя вклад равен весу × (значение − минимум) / (максимум − минимум). Для обратного направление меняется.',
            ),
            table(
              ['Показатель', 'Диапазон', 'Вес'],
              x.ms.map((m) =>
                tr([
                  e(metricLabel(m)) +
                    sm([...new Set(fieldsOf(m).map((f) => sourceSummary(x, f)))].join(', ')) +
                    (calculated(m) ? sm(methodNote(m)) : ''),
                  num(m.min) + '…' + num(m.max) + (m.dir == 1 ? ' ↑' : ' ↓'),
                  num(m.w) + '%',
                ]),
              ),
            ),
            x.ms.some(automaticScale) &&
              sm('Для автоматической шкалы границы определяются по всему рейтингу на выбранную дату.'),
            usesOrders(x) && orderHelp(x),
            ...dataFields(x)
              .filter((m) => m.key === 'orders' && m.kind)
              .map((m) => sm(m.name + ' · ' + orderMeasures[m.kind][1])),
            usesOrders(x) &&
              sm('Вне диапазона шкалы используется ближайшая граница. В таблице показаны исходные значения.'),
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
      t = 'Импорт данных из таблицы';
      v = importUI();
    }
    if (panel === 'values') {
      wide = true;
      t = 'Данные участников';
      v = valuesUI();
    }
    if (p && (panel === 'person' || panel === 'explain')) {
      let ai = panel === 'explain';
      t = ai ? '✦ Ailam AI' : label(p, list.indexOf(p));
      v = box(
        x._frame && sm('Рейтинг на ' + pretty(x._frame.day)),
        sm(comparisonLabel(x)),
        ai && sm('Локальный разбор по данным рейтинга'),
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
              sm(
                'Расчёт объясняет изменение балла. Причины изменения исходных данных нужно проверять в источнике.',
              ),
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
    if (!edit && !id && !rdInList) id = rdFirst()?.id || (!student() && db.retired?.length ? overallId : null);
    let x = get();
    if (id && !x) {
      id = null;
      clearDay();
      panel = pid = null;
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
      '<div id="rr" class="rr">' +
      (orderWarning ? info(e(orderWarning)) : '') +
      (edit ? editor(edit) : x ? (x.type === 0 && !student() ? rdDashboard(x) : results(x)) : home()) +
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
      const oldBoard = root.querySelector('.rd-board');
      const table = oldBoard?.querySelector('.rd-table .tbl');
      const keep = table && (panel || root.querySelector('.shade'));
      const [top, left] = keep ? [table.scrollTop, table.scrollLeft] : [0, 0];
      root.outerHTML = render();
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
    if (a === 'destroy' && panel === 'rd-confirm') x = manageable('rd-delete').find((r) => r.id === pid);
    if (
      asofDay &&
      ![
        'home',
        'page',
        'fav',
        'asof',
        'asof-live',
        'asof-pick',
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
    if (edit && ['grades', 'arg-add', 'arg-remove'].includes(a)) return calculationAction(a, v);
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
      case 'clear':
        filter = { q: '', type: -1, status: -1 };
        rdInList = true;
        break;
      case 'weights':
        if (!canSeeWeights() || edit || !x) return;
        weightRows = weightedSchools(activeSchools(), date());
        if (!weightRows.length) return;
        panel = 'weights';
        break;
      case 'weights-save':
        return commitWeights();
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
      case 'rd-filters':
        rdPending = { ...rdFilters };
        panel = 'rd-filters';
        break;
      case 'rd-reset':
        rdFilters = {};
        find = '';
        page = 0;
        panel = null;
        paint();
        return;
      case 'rd-unset':
        delete rdFilters[v];
        page = 0;
        paint();
        return;
      case 'rd-apply': {
        const lo = $('[data-f=rd-min]'),
          hi = $('[data-f=rd-max]');
        if (!lo.validity.valid || !hi.validity.valid || +lo.value > +(hi.value || 100))
          throw Error('Введите границы от 0 до 100. Верхняя граница не может быть меньше нижней.');
        rdFilters = { ...rdPending, min: lo.value, max: hi.value };
        panel = null;
        page = 0;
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
      case 'rf-create':
      case 'rf-download':
      case 'rf-preview':
        return fileAction(a, v);
      case 'manage':
        return toggleManagement();
      case 'rd-target': {
        if (!['rd-edit', 'rd-delete'].includes(panel) || !manageable(panel).some((r) => r.id === v)) return;
        if (panel === 'rd-edit') {
          const previous = id;
          rdOpen(v);
          rdReturn = previous;
          return act('edit');
        }
        pid = v;
        panel = 'rd-confirm';
        break;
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
        rdOpen(v);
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
          rdReturn = id;
          id = null;
          edit = fresh(dt);
          startWizard();
          edit.people = pool;
          panel = null;
        }
        break;
      case 'new':
      case 'excelnew':
        if (!create()) return;
        rdReturn = id;
        id = null;
        edit = fresh(a === 'new' || teacher() ? undefined : 5);
        startWizard();
        if (a === 'excelnew') startFile(!teacher());
        break;
      case 'cancel':
        if (confirm('Выйти без сохранения изменений?')) {
          edit = panel = null;
          if (rdReturn) {
            id = rdReturn;
            rdReturn = null;
          }
          scheduleRefresh();
        }
        break;
      case 'close':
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
        delete edit.frames;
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
      case 'destroy': {
        if (!can('delete') || !own(x)) return;
        const kept = { ...x },
          writes = [];
        inheritDates(x, kept, writes);
        const retired = [...(db.retired || [])];
        if (kept.frames.length && x.org === 'ministry' && x.type === 0) {
          const { values, history, origins, ...archive } = kept;
          retired.push({ ...archive, status: 3 });
        }
        await store(
          {
            ...db,
            retired,
            items: db.items.filter((t) => t.id !== x.id),
            fav: Object.fromEntries(Object.entries(db.fav).map(([k, arr]) => [k, arr.filter((i) => i !== x.id)])),
          },
          writes,
          retired.some((r) => r.id === x.id) ? '' : x.id,
        );
        reset();
        break;
      }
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
        question = supportedOrders(edit.type)
          ? 'Количество исполненных поручений 60% и среднее время исполнения 40% за учебный год'
          : edit.type === 5
            ? 'Баллы комиссии за учебный год'
            : 'Посещаемость 60% и успеваемость 40% за II четверть вручную';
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
          !confirm('Будет удалено значений из формы: ' + proposal.lostCount + '. Применить настройки?')
        )
          return;
        delete proposal.lostCount;
        edit = proposal;
        startWizard();
        panel = null;
        break;
      case 'grade-mode': {
        if (edit && wStep === 4) {
          const [i, mode] = v.split(':');
          switchGradeInputs(edit, +i, mode);
        }
        return;
      }
      case 'w-step':
        if (+v <= wReached) return goWizard(+v);
        return;
      case 'w-next':
        return goWizard(wStep + 1);
      case 'w-back':
        return goWizard(wStep - 1);
      case 'w-source':
        if (wStep === 2 && edit.ms.length === 1 && !calculated(edit.ms[0]) && Object.hasOwn(sourceNames, v)) {
          changeSource(edit, 0, 'key', v);
          paint();
        }
        return;
      case 'w-import':
        return uploadRoster(edit);
      case 'add': {
        const auto = autoWeights(edit),
          excel = edit.ms.every((m) => sourceOf(m) === 'excel');
        addMetric(edit);
        if (excel) {
          const last = edit.ms.at(-1);
          last.source = sourceNames.excel;
          last.pendingImport = true;
          edit.source = origin(edit);
        }
        if (auto) equal(edit);
        paint();
        $('[data-f=m' + (edit.ms.length - 1) + 'key]')?.focus();
        return;
      }
      case 'remove':
        if (edit.ms.length === 1) throw Error('Нужен хотя бы один показатель.');
        {
          const auto = autoWeights(edit);
          edit.ms.splice(+v, 1);
          if (auto || edit.ms.length === 1) equal(edit);
          edit.source = origin(edit);
        }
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
        if (a !== 'journal') validateSchedule(y, x);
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
        let el = a === 'preview' ? $('[data-r=w-next]') : $('[data-r=' + a + ']'),
          old = el?.textContent;
        if (el) {
          el.disabled = true;
          el.textContent = 'Расчёт…';
        }
        try {
          await deferred();
          if (!edit || edit.id !== y.id || !own(y)) return;
          refresh(y);
          if (a !== 'journal') {
            try {
              validate(y);
            } catch (err) {
              if (a === 'preview') revealStep(4);
              throw err;
            }
          }
          if (a === 'save') {
            delete y.wizardStep;
            delete y.carriedValues;
            await save(y, y.status || 1);
          } else {
            edit = y;
            if (a === 'preview') {
              panel = null;
              wStep = wReached = 6;
            } else toast('Значения обновлены. Результаты появятся на шаге «Проверка».');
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
    if (ev.target.matches?.('#rr .rd-overlay')) {
      act('close').catch(error);
      return;
    }
    let el = ev.target.closest('#rr [data-r]');
    if (!el) return;
    if (el.dataset.r === 'sort') {
      if (db && !busy) sortRows(el);
      return;
    }
    act(el.dataset.r, el.dataset.v).catch(error);
  });
  document.addEventListener('keydown', (ev) => {
    if (!document.querySelector('#rr')) return;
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
      if (panel === 'rf-files' && k.startsWith('rf-')) return filterFiles();
      if (panel === 'rd-filters' && k.startsWith('rd-')) {
        rdPending[k.slice(3)] = v;
        $('#rerror')?.replaceChildren();
        return;
      }
      if (!panel && !edit && k === 'rd-month') {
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
      if (panel === 'weights' && k === 'weight-value') return weightsRecalc();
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
      const block = el.closest('.wz-calc');
      if (block) wExpanded.set(block.dataset.metric, block.open);
      const extras = el.closest('.simple-options');
      if (extras?.open) calculationOpen.add(extras.dataset.metric);
      const notice = $('#wz-error');
      if (notice?.firstChild) notice.replaceChildren();
      if (k.startsWith('fix-')) return scheduleInput(k, v, el);
      const arg = /^arg(\d+)_(\d+)_(name|source|kind)$/.exec(k);
      if (arg) {
        const m = edit.ms[+arg[1]];
        changeArgument(edit, m, +arg[2], arg[3], v);
        if (arg[3] === 'name') return refreshExample(+arg[1], m);
        return paint();
      }
      let match = k.match(/^m(\d+)(\w+)$/);
      if (match) {
        let m = edit.ms[match[1]],
          key = match[2];
        if (key === 'key' || key === 'kind') {
          changeSource(edit, +match[1], key, v);
          return paint();
        }
        if (key === 'method') {
          return setCalculation(edit, m, +match[1], v);
        }
        if (key === 'dir') {
          m.dir = +v;
          return paint();
        }
        if (key === 'unit') {
          m.unit = +v;
          if (m.output?.startsWith('Оценок на '))
            m.output = +v === 1 ? 'Оценок на ученика' : 'Оценок на ' + num(+v) + ' учеников';
          return paint();
        }
        if (key === 'fixed') {
          m.fixed = v === '1';
          return paint();
        }
        if (key === 'expr' || key === 'output') {
          m[key] = v;
          return refreshExample(+match[1], m);
        }
        if (key === 'max' && m.key === 'orders') m.customMax = true;
        m[key] = key === 'name' ? v : v === '' ? NaN : +v;
        if (key === 'name' && !edit.status && !calculated(m) && [0, 5].includes(edit.type)) {
          if (averageGrades(m.name)) m.readyAverage = true;
          else delete m.readyAverage;
        }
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
          !confirm('При смене типа нужно заново выбрать участников и показатели. Продолжить?')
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
