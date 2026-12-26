// ВСЕ тексты вкладки «Сергей Гостов» — только в этом блоке: позже Сергей заменит их на окончательные.
// Факты — из ~/.claude/fakty-sergeya.json и data/site.json (profile, experience, education).
// В «Что умею» подпись ссылки (s) — название проекта: на низких экранах видно только её и заголовок.
// Услуги: каждая — то, что уже сделано и лежит рядом кейсом. cena — только со слов Сергея:
// пока null, карточка показывает «от …» с пометкой, а deploy.sh такую главную не выпускает.
const OBO={
  vkladka:'Сергей Гостов',
  kto:{t:'AI-инженер', tk:'Кто я', c:'#b47cff', g:'Делаю ИИ-помощников, сайты под ключ и игры. А ещё нахожу, где твой бот врёт, раньше клиентов', kn:'ОБСУДИТЬ ПРОЕКТ',
    tiho:[{s:'41 час с командой ИИ', u:'/41-chas/'}, {s:'Истории про ИИ: суди сам', u:'/ii/'}],
    karty:[
      {t:'ИИ-администратор на сайт', g:'Голосовой: отвечает на сайте психологического центра «Орион-С»', s:'Открыть сайт клиента', u:'https://orion-center.ru/', c:'#ff7ad9', img:'/assets/shots/orion-center.jpg'},
      {t:'Свой шлюз к локальной модели', g:'75 автотестов, покрытие 98.75%, код открыт', s:'Смотреть на GitHub', u:'https://github.com/aka-gst/local-agent-gateway', c:'#3cebff', img:'/assets/shots/kejs-local-agent-gateway.webp'},
      {t:'Игры прямо в браузере', g:'«Громолесье»: школа магии, открывается по ссылке', s:'Играть', u:'/gromolesye/', c:'#ff9a3c', img:'/assets/shots/petlya-gromolesye.jpg', v:'/assets/clips/petlya-gromolesye.mp4'},
    ]},
  umeyu:{t:'Что умею', tk:'Что умею', c:'#c6ff3d', g:'Четыре умения, и под каждым работа, которую можно открыть', kn:'ЧТО МОЖНО ЗАКАЗАТЬ',
    karty:[
      {t:'ИИ-администратор на сайт', g:'Отвечает посетителям голосом и текстом', s:'«Орион-С»', u:'https://orion-center.ru/', c:'#ff7ad9', img:'/assets/shots/orion-center.jpg'},
      {t:'Агенты и локальные модели', g:'Шлюз к модели на своём компьютере', s:'Local Agent Gateway', u:'https://github.com/aka-gst/local-agent-gateway', c:'#3cebff', img:'/assets/shots/petlya-local-agent-gateway.jpg'},
      {t:'Проверка ИИ', g:'Показываю, что проверка умеет сказать «нет»', s:'Negative Control', u:'https://github.com/aka-gst/eval-negative-control', c:'#b47cff', kr:1, img:'/assets/shots/kejs-eval-negative-control.webp'},
      {t:'Игры', g:'Бей грушу, она даёт сдачи', s:'Fight Body', u:'/fight-body/', c:'#ff4fa8', img:'/assets/shots/petlya-fight-body.jpg', v:'/assets/clips/petlya-fight-body.mp4'},
    ]},
  opyt:{t:'Опыт', tk:'Опыт', c:'#ffb020', g:'От рецензии на игру в журнале до агентных систем', kn:'ОБСУДИТЬ ПРОЕКТ',
    lenta:[
      {kogda:'2026', gde:'Local Agent Gateway', chto:'Свой шлюз к локальной модели: автор и архитектор'},
      {kogda:'2025 — сейчас', gde:'Dharma AI', chto:'Агентные системы и их проверка'},
      {kogda:'2020 — сейчас', gde:'Yoga Studies Institute', chto:'Видео, субтитры, презентации и ИИ-инструменты'},
      {kogda:'2018 — 2020', gde:'Инди-студия обучающих игр', chto:'Геймдизайнер и ПМ: команда 9–10, 100+ квестов'},
      {kogda:'2010 — 2017', gde:'НГТУ, АВТФ', chto:'Прикладная математика и информатика, программист'},
      {kogda:'2008', gde:'PlayStation Magazine', chto:'Первая публикация: рецензия на Resistance: Fall of Man в рубрике читателей'},
    ],
    skan:{img:'/assets/shots/psm-2008.jpg', u:'/assets/shots/psm-2008-polnyy.jpg', alt:'Полоса PlayStation Magazine за январь 2008 с рецензией на Resistance: Fall of Man в рубрике читателей'}},
  zakaz:{t:'Что можно заказать', tk:'Заказать', c:'#7fe9ff', g:'Выбери карточку и опиши задачу — отвечу сам', kn:'ОБСУДИТЬ ПРОЕКТ',
    shagi:['Выбери, что нужно, или придумай своё','Нажми «Обсудить проект» и пришли: что нужно, для кого, к\u00a0какому сроку','Отвечу сам в\u00a0течение суток'],
    primer:'Пример', obsudit:'Обсудить',
    uslugi:[
      {t:'ИИ-администратор на сайт', c:'#ff7ad9', g:'Голосом и текстом, с записью на приём', img:'/assets/shots/orion-center.jpg', u:'https://orion-center.ru/', cena:'от 200 000 ₽'},
      {t:'Сайт под ключ', c:'#8fd6b4', g:'С админкой: правишь сам, без программиста', img:'/orion-sait/kadry/glavnaya.webp', u:'/orion-sait/', cena:'Цена после разговора'},
      {t:'Проверка ИИ', c:'#b47cff', g:'Найду, где твой бот врёт, раньше клиентов', kr:1, img:'/assets/shots/kejs-eval-negative-control.webp', u:'https://github.com/aka-gst/eval-negative-control', cena:'Цена после разговора'},
      {t:'Игра в браузере', c:'#ff9a3c', g:'Открывается по ссылке, без установки', img:'/assets/clips/clip-arena-muh.jpg', v:'/assets/clips/clip-arena-muh.mp4', u:'/muha/', cena:'Цена после разговора'},
    ]},
  napisat:{t:'Написать мне', tk:'Написать', c:'#3dffb0', g:'Пришли, что нужно, для кого и к какому сроку. Отвечу сам в течение суток', kn:'НАПИСАТЬ',
    forma:'Открыть форму', polya:'Имя · как ответить · что нужно', pryamo:'Или напрямую:'},
};
