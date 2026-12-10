(() => {
  'use strict';
  // Topic IDs are stable because submitted work is attached to individual tasks.
  const quiz = (title, text, answers, correct) => ({
    title, text, questionType:'test', multiple:false, shuffle:true,
    options:answers.map((text, i) => ({id:'option-'+i, text, correct:i===correct}))
  });
  const input = (title, text, accepted) => ({title, text, questionType:'open', checkMode:'exact', ignoreCase:true, accepted});
  const match = (title, text, pairs) => ({title, text, questionType:'match', shuffle:true, partial:true,
    pairs:pairs.map(([left,right],i) => ({id:'pair-'+i, left:{text:left}, right:{text:right}}))});
  const units = {
    history:{title:'Россия в Смутное время', topics:[
      ['succession','Почему началась Смута', 'В 1598 году умер царь Фёдор Иванович. У него не осталось детей, и вопрос о том, кто унаследует престол, остался открытым. Земский собор избрал царём Бориса Годунова. Для современников это было необычно: право на престол новый царь получил через избрание.\n\nВ 1601–1603 годах неурожаи привели к тяжёлому голоду. Часть населения теряла средства к жизни, доверие к власти слабело. Так соединились две разные причины кризиса: спор о законности власти и ухудшение положения людей.',
        quiz('Причина династического кризиса','Какое обстоятельство непосредственно вызвало вопрос о том, кому должен перейти престол в 1598 году?', ['Гибель урожая в нескольких областях','Смерть Фёдора Ивановича без прямого наследника','Создание нижегородского ополчения'],1)],
      ['militia','Как действовало народное ополчение','В 1611 году в Нижнем Новгороде началось формирование Второго ополчения. Кузьма Минин убеждал жителей жертвовать средства, организовывал сбор денег и снабжение. Князю Дмитрию Пожарскому поручили военное руководство.\n\nДеньги превращались в продовольствие, снаряжение и жалованье. Благодаря этому люди из разных городов могли действовать как одно войско. Осенью 1612 года ополчение вместе с другими русскими силами освободило Москву от польско-литовского гарнизона.',
        match('Кто за что отвечал','Соедини участника событий с его ролью.',[['Кузьма Минин','Сбор средств и снабжение ополчения'],['Дмитрий Пожарский','Военное руководство Вторым ополчением'],['Нижегородские посадские люди','Пожертвования на содержание войска']])],
      ['assembly','Как восстановили царскую власть','Освобождение Москвы решило военную задачу. Оставалась политическая: стране требовался правитель, власть которого признают в разных землях. Для выбора царя созвали Земский собор с представителями сословий и городов.\n\nВ 1613 году собор избрал Михаила Фёдоровича Романова. Это положило начало новой династии. Борьба на границах и восстановление разорённых хозяйств продолжались и после избрания царя.',
        input('Восстанови хронологию','Москва освобождена в 1612 году. В каком году Земский собор избрал первого царя династии Романовых? Введи четыре цифры.',['1613'])]
    ]},
    english:{title:'A day at school', topics:[
      ['routine','Как рассказать о привычках','Present Simple помогает описать то, что повторяется. I walk to school every day — «Я каждый день хожу в школу пешком». С I, you, we, they используется начальная форма глагола. С he, she, it к глаголу обычно добавляется -s: My sister walks to school. После -ch и -sh добавляется -es: She watches a film on Fridays.\n\nСлово usually обычно стоит перед смысловым глаголом: We usually start at nine. В отрицании окончание переходит на вспомогательный глагол: She doesn’t walk to school.',
        input('Заполни пропуск','Amina usually ___ (watch) a short video after school. Введи глагол в нужной форме.',['watches'])],
      ['questions','Как задать вопрос собеседнику','Для вопроса о привычном действии поставь Do или Does перед подлежащим. После них смысловой глагол остаётся в начальной форме: Do you play chess? Does your friend play chess?\n\nЕсли нужен конкретный факт, начни с вопросительного слова. What time does the lesson start? — «Во сколько начинается урок?» Where do you meet? — «Где вы встречаетесь?» В ответе повторять вопрос целиком необязательно: At half past three.',
        quiz('Спроси о начале занятия','Твой друг посещает кружок по пятницам. Выбери вопрос, который поможет узнать время начала занятия.', ['What time does the club start?','What time does the club starts?','Where does the club meet?'],0)],
      ['plans','Как договориться о встрече','Чтобы предложить совместное действие, используй Let’s + глагол: Let’s meet after school. На приглашение можно ответить That sounds good. Если время неудобно, предложи другое: I can’t at three. How about four?\n\nПредлоги уточняют детали: at four — в четыре часа, on Friday — в пятницу, in December — в декабре. Например: Let’s meet at four on Friday. — Great! See you then.',
        match('Собери приглашение','Подбери к каждому началу фразы подходящее продолжение. Ориентируйся на предлог.',[['Let’s meet at','half past four.'],['The club meets on','Friday.'],['Our winter course starts in','December.']])]
    ]},
    robotics:{title:'Как робот принимает решения', topics:[
      ['sensor','Датчик и исполнитель','Датчик измеряет величину и передаёт программе число. Дальномер, например, сообщает расстояние в сантиметрах. Исполнитель выполняет команду: мотор вращает колесо, светодиод загорается. В простом роботе данные идут от датчика к программе, а затем команда поступает исполнителю.',quiz('Выбери датчик','Какой элемент поможет программе определить, что впереди препятствие?',['Мотор колеса','Дальномер','Светодиод'],1)],
      ['condition','Условие остановки','Чтобы робот реагировал на препятствие, он должен повторно измерять расстояние во время движения. Пусть правило такое: если расстояние меньше 20 см, остановить мотор, иначе продолжить движение. При 20 см условие ещё ложно, при 19 см уже истинно.',input('Проверь границу','Каково наибольшее целое расстояние в сантиметрах, при котором это правило остановит мотор? Введи число.',['19'])]
    ]},
    math:{title:'Доли и пропорции', topics:[
      ['fraction','Доля от целого','Знаменатель показывает, на сколько равных частей разделено целое. Числитель показывает, сколько таких частей взяли. Чтобы найти три четверти от 20, делим 20 на 4 и умножаем 5 на 3. Получаем 15.',input('Места в кружке','В кружке 28 мест. Три четверти уже заняты. Сколько мест занято?',['21'])],
      ['scale','Масштаб плана','Масштаб 1 : 100 означает, что одна единица длины на плане соответствует ста таким же единицам в действительности. Например, 5 см на плане — это 500 см, или 5 м, в кабинете. Переводи единицы только после умножения на масштаб.',input('Прочитай план','На плане масштаба 1 : 200 длина коридора — 6 см. Найди длину коридора в метрах. Введи число.',['12'])]
    ]},
    digital:{title:'Защита личного аккаунта', topics:[
      ['phishing','Как проверить сообщение','Фишинговое сообщение выдаёт себя за знакомый сервис и торопит адресата. Имя отправителя и логотип легко скопировать. Если письмо требует срочного входа, открой сервис через привычное приложение или сохранённую закладку и проверь уведомления там.',quiz('Уведомление о блокировке','Пришло письмо «Через 10 минут ваш школьный аккаунт будет удалён». Как проверить его безопасно?',['Ввести пароль по ссылке из письма','Открыть знакомое приложение школы и проверить уведомления','Переслать письмо всему классу'],1)],
      ['factor','Второй фактор входа','Пароль — то, что пользователь знает. Код из приложения на личном устройстве добавляет подтверждение владения этим устройством. Одноразовый код нужен для конкретной попытки входа. Передавать его другому человеку нельзя: он может завершить вход вместо тебя.',quiz('Неожиданный код','Ты не входил в аккаунт, но знакомый просит назвать присланный код. Что делать?',['Назвать код, ведь он одноразовый','Отправить снимок экрана','Сохранить код в тайне и проверить активные сеансы аккаунта'],2)]
    ]}
  };
  function seed(data, directory, academic) {
    if (data.pupilLessonRevision >= 1) return data;
    for (const person of Object.values(directory.people)) {
      if (person.role !== 'student' || !person.studentId || directory.orgs[person.org]?.type !== 'ОО') continue;
      const courses = data.courses.filter(c => c.org === person.org && c.status === 'Опубликован' && c.students.includes(person.studentId));
      if (!courses.some(c => c.subject === 'history')) {
        const catalog = academic.catalog(person.org);
        const student = catalog.students.find(s => s.id === person.studentId);
        const id = 'pupil-history-' + person.org;
        if (student && !data.courses.some(c => c.id === id)) {
          data.courses.push({id, org:person.org, title:'История России: Смутное время', description:'Как кризис престолонаследия привёл к созыву ополчения и выбору нового царя.', subject:'history', format:'online', fixed:false, date:academic.today(), start:'', end:'', repeat:1, room:'', students:catalog.students.filter(s => s.classId === student.classId).map(s => s.id), teacher:catalog.teachers.find(t => t.subjects.includes('history'))?.name || '', status:'Опубликован', equipment:[], materials:[], history:[], pupilLessonPack:'history'});
        }
      }
      for (const c of courses) {
        const other = {['robot-'+c.org]:'robotics', ['course-self-'+c.org]:'digital', ['course-content-'+c.org+'-0']:'math'};
        c.pupilLessonPack = ['history','english'].includes(c.subject) ? c.subject : other[c.id];
        if (c.description === 'Разговорная практика и работа с текстами. Встречаемся в онлайн-кабинете.') c.description = 'Рассказываем о своём дне, задаём вопросы и договариваемся о встрече на английском.';
      }
    }
    data.pupilLessonRevision = 1;
    return data;
  }
  function withLessons(c, m) {
    const unit = units[c.pupilLessonPack];
    if (!unit || m.pupilLessonEdition) return m;
    const id = 'ailam-lesson-' + c.pupilLessonPack;
    const topics = unit.topics.map(([key,title]) => ({id:id+'-'+key,title}));
    const onlyLibrary = !c.curriculum && m.blocks.every(b => b.source === 'library');
    if (onlyLibrary) {
      m.modules = [];
      for (const b of m.blocks) b.topicId = topics.at(-1).id;
      m.grading.attempts = null;
      m.grading.type = 'points';
    }
    m.modules.push({id,title:unit.title,topics});
    unit.topics.forEach(([,title,text,task],index) => {
      const topicId = topics[index].id;
      m.blocks.push({id:topicId+'-text',topicId,type:'theory',title,text},
        {...task,id:topicId+'-task',topicId,type:'task',maxScore:task.pairs?.length || 1});
    });
    m.pupilLessonEdition = 1;
    return m;
  }
  window.AilamPupilLessons = {seed, withLessons};
})();
