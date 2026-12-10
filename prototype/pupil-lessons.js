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
  const commons = 'https://commons.wikimedia.org/wiki/File:';
  // Each image has its own observation task. The image also accompanies the answer form.
  const figures = {
    chronology:{course:'history', topic:'succession', title:'Лента времени: выборы и неурожаи',
      alt:'На шкале отмечены выборы Бориса Годунова в 1598 году и период голода с 1601 по 1603 год.',
      caption:'Сравни метку события с полосой периода. Чтобы узнать, сколько лет прошло до начала голода, нужны две даты начала.',
      credit:'Л. А. Кацва. История Отечества', source:'https://russiahistory.ru/download/library/spravochniki/istoriya-otechestva.-spravochnik-kacva-l.a.-2012-848s.pdf#page=114',
      exercise:input('Сколько лет разделяет события?','Сколько лет прошло от избрания Бориса Годунова до первого года неурожаев на шкале? Введи число.',['3','три']),
      explanation:'Отсчёт начинается в 1598 году. Разность 1601 − 1598 равна трём годам.'},
    'militia-route':{course:'history', topic:'militia', title:'Карта пути в Москву',
      alt:'Стрелки ведут от Нижнего Новгорода через Балахну, Юрьевец, Кострому и Ярославль к Москве. Север сверху.',
      caption:'Проследи путь от Нижнего Новгорода. Ополчение пришло в Ярославль, где собирали людей и средства для дальнейшего движения. На карте отмечены основные остановки.',
      credit:'Институт российской истории РАН', source:'https://iriran.ru/sites/default/files/2022-06/TrudyIRIRAN14.pdf#page=202',
      exercise:input('Прочитай маршрут','Какой из отмеченных городов ополчение прошло между Юрьевцем и Ярославлем? Введи название.',['Кострома','Кострому']),
      explanation:'По стрелкам от Юрьевца путь ведёт к Костроме, затем к Ярославлю.'},
    minin:{course:'history', topic:'militia', title:'Как художник показал сбор ополчения',
      alt:'На площади перед храмом теснится множество горожан. Люди на переднем плане несут и складывают вещи.',
      caption:'Константин Маковский написал «Воззвание Минина» в 1896 году, почти через три столетия после событий. Рассмотри передний план. Какие действия людей можно описать, опираясь на само изображение?',
      credit:'К. Е. Маковский · общественное достояние', source:commons+'Appeal_of_Minin.jpg',
      exercise:quiz('Наблюдение или предположение?','Какой вывод можно сделать по самой репродукции?', ['На площади собрались горожане, видны принесённые вещи.','Известны точные слова выступления Минина.','Можно установить сумму всех пожертвований.'],0),
      explanation:'Фигуры, позы и предметы видны на холсте. Для суммы сборов или текста выступления нужны письменные источники.'},
    sobor:{course:'history', topic:'assembly', title:'Земский собор глазами художника XVII века',
      alt:'В палате люди в длинных одеждах сидят рядами вдоль стен. Центральная фигура стоит лицом к собранию.',
      caption:'Миниатюра из рукописи 1673 года изображает собор 1613 года. Сравни расположение центральной фигуры и слушателей. Отдельно прочитай дату изображения и дату события.',
      credit:'Миниатюра XVII века · общественное достояние', source:commons+'Election_of_Michael_I_of_Russia_05.jpg',
      exercise:quiz('Опиши увиденное на миниатюре','Какой жест или расположение фигур помогает художнику показать публичное объявление?', ['В центре изображена одна фигура перед сидящим собранием.','Все участники стоят вокруг походного костра.','На площади видны только всадники.'],0),
      explanation:'Центральная фигура выделена свободным пространством. Остальные люди размещены вокруг неё, как слушатели.'},
    'school-day':{course:'english', topic:'routine', title:'Amina’s school day',
      alt:'Три карточки понедельника: завтрак в 7:30, автобус в школу в 8:15, шахматный кружок в 15:30.',
      caption:'С описанием распорядка удобно тренировать время. At half past seven — в половине восьмого. A quarter past eight — четверть девятого. Составь фразу по карточке: Amina takes the bus at …',
      exercise:quiz('Tell the time','Look at Amina’s Monday. What time does she take the bus to school?', ['At half past seven.','At a quarter past eight.','At half past three.'],1),
      explanation:'Автобус указан на 8:15. A quarter past eight означает «через пятнадцать минут после восьми».'},
    museum:{course:'english', topic:'questions', title:'Inside the British Museum',
      alt:'Светлый музейный двор. В центре круглое здание, над ним прозрачная крыша с треугольным узором. По сторонам идут лестницы.',
      caption:'Представь, что ты в Большом дворе Британского музея. Roof — крыша, stairs — лестница, in the middle — в центре. Сначала опиши, что видишь, затем задай вопрос о предмете или месте.',
      credit:'M.chohan · общественное достояние', source:commons+'The_Great_Court.jpg',
      exercise:quiz('Ask about the photograph','Выбери вопрос, на который фотография позволяет ответить фразой “It’s in the middle, under the glass roof.”',['When does the museum open?','Where is the round building?','How much is a ticket?'],1),
      explanation:'In the middle и under отвечают на вопрос Where? Время работы и стоимость на снимке не указаны.'},
    'town-map':{course:'english', topic:'plans', title:'Where shall we meet?',
      alt:'Вымышленный район. Школа на юго-западе, парк к северу от неё, библиотека к востоку от парка, остановка к югу от библиотеки. Park Road проходит с запада на восток.',
      caption:'Ориентируйся по стрелке севера. Cross the road — перейди дорогу. Opposite — напротив. North of the school — к северу от школы. Договорись о встрече и дай другу ориентир.',
      exercise:input('Find the meeting place','Start at the school. Cross Park Road and walk north. Where are you now? Введи название места по-английски.',['park','the park','in the park','in the park.']),
      explanation:'Парк расположен прямо к северу от школы, через Park Road. Ответ другу: Let’s meet in the park.'},
    rover:{course:'robotics', topic:'sensor', title:'Колёса и камеры реального робота',
      alt:'Марсоход Perseverance на каменистой поверхности. Видны крупные колёса и мачта с камерами. Вдали слева находится небольшой вертолёт.',
      caption:'Снимок Perseverance сделан 6 апреля 2021 года камерой WATSON на роботизированной руке. Найди колёса и мачту с камерами. Одни детали помогают изменять положение робота, другие позволяют получать данные об окружающем мире.',
      credit:'NASA/JPL-Caltech/MSSS', source:'https://science.nasa.gov/photojournal/perseverances-selfie-with-ingenuity/',
      exercise:quiz('Найди исполнительную часть','Какой из видимых узлов передаёт движение от привода марсохода к поверхности?', ['Колёса','Объектив камеры','Камера на мачте'],0),
      explanation:'Электродвигатели вращают колёса, а через колёса усилие передаётся поверхности. Камеры собирают данные.'},
    'range-log':{course:'robotics', topic:'condition', title:'График показаний дальномера',
      alt:'Расстояния по четырём замерам: 32, 24, 20 и 17 см. Пунктир проведён на высоте 20 см.',
      caption:'Читай столбцы слева направо. При значении ровно на пунктирной линии сравнение «меньше 20» ещё ложно. Посмотри, когда значение впервые опустилось ниже порога.',
      exercise:input('Когда сработает остановка?','На каком по счёту замере программа впервые остановит мотор при условии «расстояние меньше 20 см»? Введи номер.',['4','4-й','четвёртом','четвертом']),
      explanation:'Третий замер равен 20 см, а четвёртый равен 17 см. Только четвёртый меньше порога.'},
    'workshop-seats':{course:'math', topic:'fraction', title:'Свободные места в мастерской',
      alt:'Три ряда по восемь мест. В каждом ряду шесть закрашенных мест с галочками, ещё два места свободны.',
      caption:'Найди целое: сколько всего мест в трёх рядах? Для доли свободных мест возьми число пустых ячеек в числитель, а общее число ячеек — в знаменатель. Затем сократи дробь.',
      exercise:quiz('Какая часть мест свободна?','Посчитай незакрашенные места. Выбери их долю от общего числа в сокращённом виде.', ['1/3','3/4','1/4'],2),
      explanation:'Свободны 6 из 24 мест. Сократи числитель и знаменатель на 6: получится 1/4.'},
    'reading-room':{course:'math', topic:'scale', title:'Масштаб и площадь читального зала',
      alt:'Прямоугольный зал имеет длину 8 см и ширину 5 см на плане. Масштаб равен 1 к 100.',
      caption:'Один сантиметр на плане соответствует одному метру в зале. Чтобы получить площадь, сначала переведи обе длины в метры, а затем перемножь их.',
      exercise:input('Посчитай площадь зала','Найди по плану площадь прямоугольного зала в квадратных метрах. Введи число.',['40']),
      explanation:'8 см и 5 см на плане дают 8 м и 5 м в помещении. Площадь равна 8 × 5 = 40 м².'},
    'message-cards':{course:'digital', topic:'phishing', title:'Два сообщения на экране',
      alt:'А: школьный кружок сообщает о новом уроке в дневнике. Б: неизвестный отправитель торопит и просит сообщить пароль в ответ.',
      caption:'При чтении сообщения обрати внимание, кто пишет, к чему тебя подталкивают и какие сведения просят. Войти в знакомое приложение школы можно самостоятельно.',
      exercise:quiz('Заметь два признака риска','В каком сообщении одновременно просят секретные данные и торопят с ответом?', ['В сообщении А','В сообщении Б','В обоих сообщениях'],1),
      explanation:'В сообщении Б требуют пароль и дают пять минут на ответ. Пароль следует сохранить в тайне.'},
    'account-log':{course:'digital', topic:'factor', title:'Кто пытался войти в аккаунт?',
      alt:'В 08:10 зафиксирован вход со школьного компьютера; в 19:45 с нового телефона запрошено подтверждение. Владелец входил только утром.',
      caption:'Сопоставь время и устройство со своим днём. Запрос подтверждения показывает попытку входа. Одного такого запроса недостаточно, чтобы утверждать, что вход уже состоялся.',
      exercise:quiz('Проверь историю входов','Какую запись владельцу нужно проверить, если он пользовался только школьным компьютером утром?', ['08:10 · школьный компьютер','19:45 · новый телефон'],1),
      explanation:'Вечерний запрос пришёл с другого устройства. Его следует отклонить и самостоятельно проверить активные сеансы.'}
  };
  function addFigures(c,m) {
    if(m.pupilLessonEdition !== 1) return m;
    for(const [key,figure] of Object.entries(figures)) {
      if(figure.course !== c.pupilLessonPack) continue;
      const topicId = `ailam-lesson-${figure.course}-${figure.topic}`;
      if(!m.modules.some(mod => mod.topics.some(t => t.id === topicId))) continue;
      const blockId = `${topicId}-figure-${key}`;
      const photo = {id:blockId,topicId,type:'photo',source:'lesson',figureKey:key,title:figure.title,text:figure.caption};
      const exercise = {...figure.exercise,id:`${blockId}-task`,topicId,type:'task',maxScore:1,visualBlockId:blockId,explanation:figure.explanation};
      const firstTask = m.blocks.findIndex(b => b.topicId === topicId && b.type === 'task');
      m.blocks.splice(firstTask < 0 ? m.blocks.length : firstTask,0,photo);
      m.blocks.push(exercise);
    }
    m.pupilLessonEdition = 2;
    return m;
  }
  function seed(data, directory, academic) {
    if (data.pupilLessonRevision >= 1) return window.AilamHistoryAtlas.updateCards(data);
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
    return window.AilamHistoryAtlas.updateCards(data);
  }
  function withLessons(c, m) {
    const unit = units[c.pupilLessonPack];
    if (!unit) return m;
    if (m.pupilLessonEdition) return window.AilamHistoryAtlas.enrich(c,addFigures(c,m));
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
    return window.AilamHistoryAtlas.enrich(c,addFigures(c,m));
  }
  window.AilamPupilLessons = {seed, withLessons, figure:key => Object.hasOwn(figures,key) ? figures[key] : null};
})();
