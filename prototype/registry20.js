/* Ratings 1.4: demo read model. The first three schools use the shared
   directory, passport and timetable. Generated schools are local to this
   registry; they do not change unrelated workspaces or official records. */
(function installRegistry(P) {
  'use strict';
  const { D, A } = P;
  const units = [
    { id: 'education', name: 'УО Назрановского района', district: 'Назрановский район' },
    { id: 'education-city', name: 'Городское УО', district: 'г. Магас' },
    { id: 'education-sunzha', name: 'УО Сунженского района', district: 'Сунженский район' },
  ];
  const nativeIds = ['1', '2', '3'];
  const campuses = [
    // UO, settlement, organisation type, optional synthetic title
    [0, 'Центральное', 'Гимназия'],
    [1, 'Магас', 'Лицей'],
    [0, 'Кантышево', 'Школа'],
    [0, 'Экажево', 'Школа', 'Школа № 4 · Экажево'],
    [0, 'Долаково', 'Лицей', 'Лицей № 5 · Долаково'],
    [0, 'Сурхахи', 'Школа', 'Школа № 6 · Сурхахи'],
    [1, 'Магас', 'Гимназия', 'Гимназия № 7 · Магас'],
    [1, 'Магас', 'Школа', 'Школа № 8 · Магас'],
    [1, 'Магас', 'Лицей', 'Лицей № 9 · Магас'],
    [1, 'Магас', 'Школа', 'Школа № 10 · Магас'],
    [2, 'Сунжа', 'Гимназия', 'Гимназия № 11 · Сунжа'],
    [2, 'Троицкая', 'Школа', 'Школа № 12 · Троицкая'],
    [2, 'Нестеровская', 'Лицей', 'Лицей № 13 · Нестеровская'],
    [2, 'Алхасты', 'Школа', 'Школа № 14 · Алхасты'],
    [2, 'Галашки', 'Школа', 'Школа № 15 · Галашки'],
  ];
  // The additional demo schools have aggregate counts, without fictitious individual pupil records.
  const demoSizes = [386, 942, 611, 783, 297, 418, 1052, 861, 703, 634, 735, 484, 452, 259, 569];
  for (let n = 16; n <= 150; n++) {
    const [unit, town] = campuses[(n - 16) % 15];
    campuses.push([unit, town, 'Школа', 'Школа № ' + n + ' · ' + town]);
  }
  const subjects = A.catalog('1').subjects.map(({ id, name }) => ({ id, name }));
  const subjectNames = new Map(subjects.map((s) => [s.id, s.name]));
  const subjectIds = new Map(subjects.map((s) => [s.name.toLowerCase(), s.id]));
  const subjectCode = (raw) => {
    const text = String(raw || '')
      .trim()
      .toLowerCase();
    return subjectIds.get(text) || text;
  };
  const surnames =
    'Алиев Беков Боков Ганиев Дударов Евлоев Зязиков Картоев Костоев Льянов Мальсагов Оздоев Плиев Султыгов Тангиев Хамхоев Цечоев Чахкиев Яндиев Волков Крылов Громов Орлов Андреев Лебедев Миронов Мирзоев Соколов Магомедов Ахриев'.split(
      ' ',
    );
  const names = [
    'Амир Даниил Иван Матвей Али Ибрагим Магомед Муса Ислам Адам Андрей Тимур Давид Султан Александр Мурат Руслан Артём Ахмед Олег'.split(
      ' ',
    ),
    'Малика Диана Мария Амина Залина Дарья Хава Зарема Лейла Алия Анна Мадина София Фатима Инна Марьям Карина Ева Валерия Милана'.split(
      ' ',
    ),
  ];
  const fathers = [
    'Адамович Магомедович Тимурович Алиевич Русланович Ибрагимович Ахмедович Муратович Султанович Маратович'.split(
      ' ',
    ),
    'Адамовна Магомедовна Тимуровна Алиевна Руслановна Ибрагимовна Ахмедовна Муратовна Султановна Маратовна'.split(
      ' ',
    ),
  ];
  function fullName(n) {
    // A permutation of 12,000 combinations, independent of render order.
    const a = (n * 7919 + 71) % 12000,
      sex = a % 2;
    return (
      surnames[Math.floor(a / 2) % 30] +
      (sex ? 'а ' : ' ') +
      names[sex][Math.floor(a / 60) % 20] +
      ' ' +
      fathers[sex][Math.floor(a / 1200)]
    );
  }
  function generatedCatalog(org, n) {
    // 261 additional classes and 6,520 pupils, on top of the original 39/980.
    const classes = Array.from({ length: n <= 12 ? 22 : 21 }, (_, j) => {
      const grade = 1 + Math.floor(j / 2);
      return { id: org + '-class-' + j, grade, name: grade + ' ' + (j % 2 ? 'Б' : 'А') };
    });
    const students = classes.flatMap((c, j) =>
      Array.from({ length: n === 4 && j < 5 ? 24 : 25 }, (_, k) => ({
        id: c.id + '-student-' + (k + 1),
        classId: c.id,
        name: fullName((n - 4) * 550 + 25 * j + k),
      })),
    );
    const teachers = Array.from({ length: 40 }, (_, j) => ({
      id: org + '-teacher-' + j,
      name: fullName(6800 + 40 * (n - 4) + j),
      subjects: [subjects[j % subjects.length].id],
      category: ['Высшая', 'Первая', 'Без категории'][(n + j) % 3],
    }));
    return { classes, students, teachers };
  }

  const byId = new Map(),
    peopleByType = [[], [], [], [], []],
    classesBySchool = new Map(),
    pupilsByClass = new Map();
  const teacherByPerson = new Map(),
    totals = new Map();
  let stamp = '',
    assignmentCache = null;
  function index(t, obj) {
    const p = { grade: '', classId: '', className: '', subject: '', category: '', person: obj.id, ...obj };
    peopleByType[t].push(p);
    byId.set(p.id, p);
    return p;
  }
  function rebuild() {
    byId.clear();
    classesBySchool.clear();
    pupilsByClass.clear();
    teacherByPerson.clear();
    totals.clear();
    assignmentCache = null;
    for (const rows of peopleByType) rows.length = 0;
    campuses.forEach(([unit, town, schoolType, title], i) => {
      const n = i + 1,
        synthetic = i >= nativeIds.length,
        org = synthetic ? 'r14-' + String(n).padStart(2, '0') : nativeIds[i];
      const record = D.orgs[org],
        u = units[unit],
        school = record?.short || title;
      const base = {
        org,
        uoId: u.id,
        uo: u.name,
        district: record?.municipality || u.district,
        town,
        schoolType,
        school,
        synthetic,
      };
      const head = record ? D.people[record.head] : { id: org + '-head', name: fullName(7500 + n) };
      index(0, {
        ...base,
        id: org,
        name: school,
        sub: base.uo + ' · ' + town,
        head: n > 30 ? '' : head?.id || '',
        ...(n > 15 && n <= 30 ? { demoEnrollment: demoSizes[n - 16] } : {}),
        fullName: record?.name || school,
      });
      if (n > 30) return;
      if (head)
        index(4, {
          ...base,
          id: head.id,
          name: head.name,
          sub: school,
          appointmentId: org + '-director-' + head.id,
        });
      if (n > 15) return;
      const c = synthetic ? generatedCatalog(org, n) : A.catalog(org);
      const classes = c.classes.map((k) => {
        pupilsByClass.set(k.id, []);
        return index(1, {
          ...base,
          id: k.id,
          name: k.name,
          sub: school,
          grade: String(k.grade || parseInt(k.name) || ''),
          classId: k.id,
          className: k.name,
        });
      });
      classesBySchool.set(org, classes);
      for (const s of c.students) {
        const cl = byId.get(s.classId);
        if (!cl || cl.org !== org) continue;
        pupilsByClass.get(cl.id).push(
          index(2, {
            ...base,
            id: s.id,
            name: s.name,
            sub: school + ' · ' + cl.name,
            classId: cl.id,
            className: cl.name,
            groupId: s.groupId || '',
            grade: cl.grade,
            enrollmentId: s.id + '@' + cl.id,
          }),
        );
      }
      for (const t of c.teachers) {
        const person = t.personId || t.id;
        const ids = [...new Set(t.subjects || [])],
          names = ids.map((id) => subjectNames.get(id) || id);
        const row = index(3, {
          ...base,
          id: t.id,
          person,
          name: D.people[person]?.name || t.name,
          sub: [school, names.join(', ')].filter(Boolean).join(' · '),
          subject: names.join(', '),
          subjectIds: ids,
          subjects: names,
          category: t.category || 'Без категории',
          appointmentId: t.id,
        });
        teacherByPerson.set(org + '|' + person, row);
      }
    });
  }
  // Passport edits must become visible in the next selection, without making
  // a personal copy of the shared directory for each rating.
  function ensure() {
    const next = nativeIds.map((o) => window.AilamPassport?.revision(o) || 0).join('/');
    if (next !== stamp) {
      rebuild();
      stamp = next;
    }
  }
  function list(type) {
    ensure();
    return peopleByType[type] || [];
  }
  function get(id) {
    ensure();
    return byId.get(String(id));
  }
  function scope(actor) {
    const id = String(actor?.org || '');
    return list(0)
      .filter((o) => id === 'ministry' || o.uoId === id || o.org === id)
      .map((o) => o.org);
  }
  function assignments(actor) {
    ensure();
    const org = String(actor?.org || '');
    const t = teacherByPerson.get(org + '|' + actor?.id);
    if (!t || t.synthetic) return [];
    if (assignmentCache?.teacher === t) return assignmentCache.rows;
    const rows = [],
      known = new Set(),
      today = A.today();
    let templates;
    try {
      templates = A.read(org, A.yearNow()).templates;
    } catch {
      templates = A.defaultTemplates(org);
    }
    for (const l of templates) {
      if (l.teacherId !== t.id || !t.subjectIds.includes(l.subjectId) || !byId.has(l.classId)) continue;
      if ((l.effectiveFrom && l.effectiveFrom > today) || (l.effectiveTo && l.effectiveTo < today)) continue;
      const key = [l.classId, l.subjectId, l.groupId || ''].join('|');
      if (known.has(key)) continue;
      known.add(key);
      rows.push({ classId: l.classId, subjectId: l.subjectId, groupId: l.groupId || '' });
    }
    const cache = { teacher: t, rows };
    assignmentCache = cache;
    queueMicrotask(() => {
      if (assignmentCache === cache) assignmentCache = null;
    });
    return rows;
  }
  function teacherCan(actor, p, subject = '') {
    if (!p || actor?.role !== 'teacher' || String(actor.org) !== p.org || !p.classId) return false;
    const id = subjectCode(subject);
    return assignments(actor).some(
      (a) =>
        a.classId === p.classId &&
        (!id || id === a.subjectId) &&
        (!a.groupId || p.id === p.classId || p.groupId === a.groupId),
    );
  }

  // Deterministic demo source. Percentage values are derived from monthly
  // observations. School and class results aggregate the same pupil records.
  function hash(s) {
    let v = 2166136261;
    for (let i = 0; i < s.length; i++) v = Math.imul(v ^ s.charCodeAt(i), 16777619);
    v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
    return (v ^ (v >>> 16)) >>> 0;
  }
  const round = (n) => Math.round(n * 100) / 100;
  const columns = ['quality', 'attendance', 'pass', 'tasks', 'orders'];
  function period(start, end, subject) {
    const key = [start, end, subject].join('|');
    if (totals.has(key)) return totals.get(key);
    const months = [],
      from = Date.parse(start),
      to = Date.parse(end);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from > to || to - from > 3660 * 86400000) return null;
    let cursor = from;
    while (cursor <= to) {
      const day = new Date(cursor),
        m = day.getUTCMonth();
      const last = Math.min(to, Date.UTC(day.getUTCFullYear(), m + 1, 0));
      months.push({
        date: day.toISOString().slice(0, 7),
        span: 1 + (last - cursor) / 86400000,
        study: m !== 6 && m !== 7,
      });
      cursor = last + 86400000;
    }
    if (totals.size >= 4) totals.delete(totals.keys().next().value);
    const ctx = { months, subject, values: new Map() };
    totals.set(key, ctx);
    return ctx;
  }
  function individual(p, ctx) {
    const focus = p.id + '|' + ctx.subject;
    const skill = hash(focus) % 45,
      school = hash(p.org) % 13;
    let q = 0,
      pass = 0,
      attendance = 0,
      tasks = 0,
      orders = 0,
      days = 0,
      schoolDays = 0;
    for (const m of ctx.months) {
      const r = hash(focus + '|' + m.date),
        k = m.span;
      // The school component produces plausible, visible changes in group
      // aggregates, while preserving the identities across all periods.
      const trend = (hash(p.org + '|' + ctx.subject + '|' + m.date) % 11) - 5;
      orders += k * (70 + ((r >>> 16) % 31));
      days += k;
      if (!m.study) continue;
      const quality = Math.min(100, 32 + school + skill + (r % 13) + trend);
      q += k * quality;
      pass += k * Math.max(quality, Math.min(100, 75 + ((r >>> 6) % 26) + trend));
      attendance += k * Math.min(100, 77 + ((r >>> 12) % 24) + trend);
      tasks += k * Math.min(100, 50 + skill + ((r >>> 17) % 18) + trend);
      schoolDays += k;
    }
    return [q, attendance, pass, tasks, orders].map((n, i) => {
      const count = i === 4 ? days : schoolDays;
      return count ? n / count : null;
    });
  }
  function values(p, t, ctx) {
    if (ctx.values.has(p.id)) return ctx.values.get(p.id);
    let result;
    if (t === 0 || t === 1) {
      const classes = t === 0 ? classesBySchool.get(p.org) : [p];
      const sums = columns.map(() => 0),
        counts = columns.map(() => 0);
      for (const cl of classes || [])
        for (const s of pupilsByClass.get(cl.id) || []) {
          const v = values(s, 2, ctx);
          for (let i = 0; i < v.length; i++)
            if (v[i] != null) {
              sums[i] += v[i];
              counts[i]++;
            }
        }
      result = sums.map((n, i) => (counts[i] ? n / counts[i] : null));
      // Organisational orders count the director's record, not pupil activity.
      const head = byId.get(byId.get(p.org)?.head);
      result[4] = t === 0 && head ? values(head, 4, ctx)[4] : null;
    } else {
      result = individual(p, ctx);
      if (t === 2) result[4] = null;
    }
    ctx.values.set(p.id, result);
    return result;
  }
  let day = '';
  function metric(p, type, key, start, end, subject = '') {
    const i = columns.indexOf(key);
    if (i < 0 || !p?.id) return null;
    if (!day) {
      day = A.today();
      queueMicrotask(() => {
        day = '';
      });
    }
    const stop = !end || end > day ? day : end;
    const code = subjectCode(subject),
      t = Number(type);
    if (
      (code && !subjectNames.has(code)) ||
      (t === 3 && code && !(p.subjectIds || byId.get(p.id)?.subjectIds || []).includes(code))
    )
      return null;
    const ctx = period(start || A.yearNow() + '-09-01', stop, code);
    if (!ctx) return null;
    const value = values(p, t, ctx)[i];
    return value == null ? null : round(value);
  }
  ensure();
  window.Registry14 = { list, byId, get, scope, teacherCan, assignments, metric, units, subjects };
})(window.AilamPortal);
