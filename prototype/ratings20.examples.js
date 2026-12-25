// Educational examples, deliberately synthetic. This file is loaded only for
// the isolated regional demonstration. No scores or school data are fetched.
(() => {
  'use strict';
  const dates = ['2026-09-30', '2026-10-31', '2026-11-30', '2026-12-23'];
  const measure = (key, name, unit, w = 100, dir = 1) => ({ key, name, unit, w, dir });
  const catalog = [
    {
      id: 'attendance', title: 'Посещаемость занятий', weight: 25, cuts: [90, 94], threshold: 94,
      ms: [measure('attendance', 'Доля посещённых уроков', 'percent')],
      source: 'Электронный журнал', usage: 'Посещённые ученико-уроки делятся на запланированные за месяц. Уточните причины пропусков и проверьте заполнение журнала перед разговором с директором.',
      example: 'У школ № 4 и № 5 посещаемость 94% и 93,99%. Посмотрите, как один порог меняет общий результат при прочих равных.',
    },
    {
      id: 'progress', title: 'Прогресс в диагностике', weight: 35, cuts: [0, 5],
      ms: [measure('progress', 'Изменение доли освоивших тему, п. п.', 'number')],
      source: 'Сопоставимые диагностические работы', usage: 'Вычтите из текущей доли освоивших тему долю на входной работе. Сравнивайте одних и тех же учеников, задания одинаковой сложности и одинаковые критерии.',
      example: 'У школы № 6 прирост 12 п. п., у № 7 снижение на 3 п. п. Сопоставьте эту динамику с их средними оценками.',
    },
    {
      id: 'support', title: 'Поддержка учеников', weight: 25, cuts: [30, 100], threshold: 70,
      ms: [measure('coverage', 'Охват консультациями', 'percent', 40), measure('recovery', 'Устранили пробелы', 'percent', 60)],
      source: 'Журнал консультаций и повторная работа', usage: 'Обе доли берутся от всех учеников с выявленными пробелами. Охват показывает доступность помощи, повторная работа — её результат. Проверьте обе доли отдельно.',
      example: 'У школы № 13 есть охват, но отсутствует результат повторной работы. Откройте расчёт места. У школы № 15 охват высокий, а пробелы остаются.',
    },
    {
      id: 'delay', title: 'Задержка проверки работ', weight: 15, cuts: [10, 15], threshold: 10,
      ms: [measure('delay', 'Доля работ с нарушением срока', 'percent', 100, -1)],
      source: 'Сроки и фактические даты проверки', usage: 'Доля просроченных работ среди всех работ со сроком проверки в этом месяце. Включайте и просроченные работы без отметки. Уточните нагрузку педагогов.',
      example: 'Школы № 8 и № 9 делят первое место с нулевой долей просрочек. У школы № 10 третье место. Для школы № 14 перенесены ноябрьские данные.',
    },
    {
      id: 'grade', title: 'Средняя оценка', weight: 0, cuts: [3.5, 4.2],
      ms: [measure('grade', 'Средняя оценка по математике, 7-е классы', 'grade')],
      source: 'Журнал оценок', usage: 'Сначала вычислите среднюю оценку каждого ученика за период, затем среднее по ученикам. Сопоставьте с независимой диагностикой. Требования педагогов могут различаться.',
      example: 'У школы № 7 средняя оценка выше, чем у школы № 6. При этом по приросту в диагностике лидирует школа № 6.',
    },
    {
      id: 'frequency', title: 'Частота оценивания', weight: 0, cuts: [2, 4],
      ms: [measure('frequency', 'Оценок на ученика за 20 учебных дней', 'number')],
      source: 'Журнал оценок и контингент', usage: 'Число выставленных оценок по математике разделите на число учеников параллели за сопоставимый период. Проверьте учеников без обратной связи, прежде чем требовать больше отметок.',
      example: 'У школы № 15 отметок много. Сопоставьте их частоту с долей учеников, устранивших пробелы.',
    },
    {
      id: 'equipment', title: 'Компьютеры на 100 учеников', weight: 0, cuts: [6, 12],
      ms: [measure('equipment', 'Исправных учебных компьютеров на 100 учеников', 'number')],
      source: 'Инвентаризация и контингент на одну дату', usage: 'Умножьте число исправных учебных компьютеров на 100 и разделите на число учеников. Используйте для планирования закупок с учётом сменности и доступности кабинетов.',
      example: 'Сравните школы № 31 и № 32. Различия в оснащении не влияют на место в общем рейтинге при исходных настройках.',
    },
    {
      id: 'olympiad', title: 'Участники олимпиад', weight: 0, cuts: [40, 100],
      ms: [measure('olympiad', 'Уникальные участники за учебный год', 'count')],
      source: 'Протоколы олимпиад', usage: 'Считайте уникальных учеников с начала учебного года. Абсолютное число нужно для планирования мест, транспорта и работы организаторов. Крупные школы получают преимущество.',
      example: 'В школе № 31 участвуют 180 учеников, в школе № 32 — 75. Переключитесь на охват и сравните порядок.',
    },
    {
      id: 'reach', title: 'Охват олимпиадами', weight: 0, cuts: [10, 20],
      ms: [measure('reach', 'Доля учеников, участвовавших в олимпиадах', 'percent')],
      source: 'Протоколы олимпиад и контингент', usage: 'Число уникальных участников за учебный год разделите на численность школы. Здесь все классы допущены к участию. При ограничении по возрасту учитывайте только допущенные классы.',
      example: 'Школа № 31 — 180 из 1 200 (15%). Школа № 32 — 75 из 300 (25%). Проверьте, где охват выше.',
    },
  ];
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const two = (v) => Math.round(v * 100) / 100;
  const schoolNo = (p) => Number(p.id.replace(/^r14-/, ''));
  const enrollment = (n) => n === 31 ? 1200 : n === 32 ? 300 : 180 + (n * 263 + 47) % 1151;
  // Stable starting level, school-specific trend, and small non-monotone monthly changes.
  function values(n, t) {
    const size = enrollment(n);
    const f = (k, period = 0) => {
      const n0 = Math.sin(n * 61.737 + k * 53.73 + period * 7.69) * 31791.867;
      return n0 - Math.floor(n0);
    };
    const effect = f(1) - 0.5;
    const gain = f(2) - 0.31;
    const jitter = (k) => f(k, t) - 0.5;
    const coverage = two(clamp(78 + effect * 18 + 34 * jitter(5) + t * 1.8, 41, 100));
    const participants = n === 31 ? 180 : n === 32 ? 75 : Math.round(size * (0.03 + 0.32 * f(10)));
    const olympiad = Math.round(participants * [0.27, 0.56, 0.86, 1][t]);
    const computers = n === 31 ? 66 : n === 32 ? 60 : Math.round(size * (0.025 + f(9) * 0.145)) + (n % 6 === 0 && t >= 2 ? 3 : 0);
    const r = {
      attendance: two(clamp(94.6 + effect * 6 + 4 * jitter(3) + t * gain, 86, 99.8)),
      progress: two(gain * (4 + 3.6 * t) + jitter(4) * 4 + effect * 2),
      coverage, recovery: two(clamp(coverage * (0.5 + f(6) * 0.42) + t * 0.5 + 3 * jitter(6), 0, coverage)),
      delay: two(clamp(8 - effect * 7 + 11 * jitter(7) - 0.55 * t, 0.5, 25)),
      grade: two(clamp(3.78 + 0.6 * effect + 0.64 * (f(8) - 0.5) + 0.22 * jitter(8) + gain * t * 0.09, 2.8, 4.85)),
      frequency: two(clamp(3.8 + 4.2 * (f(11) - 0.5) + jitter(11), 0, 9)),
      equipment: two(computers * 100 / size), olympiad, reach: two(olympiad * 100 / size),
    };
    if (n === 6) { r.progress = [1.5, 4, 8, 12][t]; r.grade = [3.18, 3.26, 3.33, 3.42][t]; }
    if (n === 7) { r.progress = [1, 0, -1.5, -3][t]; r.grade = [4.42, 4.5, 4.55, 4.6][t]; }
    if (n === 14 && t === 2) r.delay = 6.25;
    if (t === dates.length - 1) {
      if (n === 4 || n === 5) Object.assign(r, { attendance: n === 4 ? 94 : 93.99, progress: 5.5, coverage: 84, recovery: 61, delay: 4.75 });
      if (n === 8 || n === 9) r.delay = 0;
      if (n === 10) r.delay = 0.1;
      if (n === 11) r.attendance = r.progress = r.coverage = r.recovery = r.delay = null;
      if (n === 12) r.progress = null;
      if (n === 13) { r.coverage = 80; r.recovery = null; }
      if (n === 14) r.delay = 6.25;
      if (n === 15) Object.assign(r, { frequency: 8.5, coverage: 98, recovery: 23 });
    }
    return r;
  }
  window.AilamRatingExamples = { catalog, dates, schoolNo, enrollment, values };
})();

