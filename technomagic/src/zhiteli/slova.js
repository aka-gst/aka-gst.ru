/*
 * Жители: слова — деревья реплик кузнеца, Мефодия, Дениса, подмастерья и свидетеля,
 * имена и отказы.
 */

/* =========================================================
   СЛОВА
   =========================================================
   Строки — не длиннее 70 знаков (lintTree), выборы — 40: на телефоне
   они идут над кнопками стихий. Голос — бытовой, с усмешкой, как в
   «Близоруком торопыге»; цитат из рассказа нет, взяты имена, формула
   заклинания и то, что Мефодий бросает курить.
   ========================================================= */

const KUZNEC = {
  name: 'КУЗНЕЦ',
  start: [
    { if: { quest: 'molot', is: 'sdelano' }, node: 'drug' },
    { if: { quest: 'molot', is: 'vzyato' }, node: 'zhdu' },
    { node: 'privet' },
  ],
  nodes: {
    privet: {
      say: ['Ночь, а ты шатаешься. Чего надо?', 'Опять ты. Ну?'],
      choices: [
        { id: 'hmuryy', text: 'Чего такой хмурый?', if: { quest: 'molot', is: 'ne-vzyato' }, next: 'molot' },
        { id: 'bashnya', text: 'Что за башня?', next: 'bashnya' },
        { id: 'poka', text: 'Ничего. Бывай.', next: null },
      ],
    },
    molot: {
      say: 'Страж у сторожки отобрал мой молот. Стоит над ним, как над кладом.',
      choices: [
        { id: 'vzyat', text: 'Уведу его — заберёшь?', do: [{ quest: 'molot', to: 'vzyato' }], next: 'vzyal' },
        { id: 'net', text: 'Сам разбирайся.', next: null },
      ],
    },
    vzyal: {
      say: 'Уведёшь хоть на три шага — я мигом. Только без крови, ладно?',
      choices: [{ id: 'ok', text: 'Договорились.', next: null }],
    },
    zhdu: {
      say: ['Молот всё там же. Уведи стража от ворот.', 'Ну? Стоит же, гад.'],
      choices: [
        { id: 'kak', text: 'Как его увести?', next: 'kak' },
        { id: 'poka', text: 'Работаю.', next: null },
      ],
    },
    kak: {
      say: 'Монету кинь — они на звон идут. Или Мефодия у рва попроси.',
      choices: [{ id: 'ok', text: 'Понял.', next: null }],
    },
    drug: {
      say: ['Молот при мне. Должен буду.', 'Чего ещё?'],
      choices: [
        { id: 'kletka', text: 'Открой клетку Дениса.', if: { quest: 'kletka', is: ['ne-vzyato', 'vzyato'] },
          do: [{ act: 'open-cell' }], next: 'otkroyu' },
        { id: 'bashnya', text: 'Что за башня?', next: 'bashnya' },
        { id: 'poka', text: 'Бывай.', next: null },
      ],
    },
    otkroyu: {
      say: 'Клетку я ковал, ключ у меня. Пошли, выпущу дурня.',
      choices: [{ id: 'ok', text: 'Спасибо.', next: null }],
    },
    bashnya: {
      say: 'Ядро там. Щитоносцы кругом, поле. Тебе туда не надо.',
      choices: [
        { id: 'ok', text: 'Посмотрим.', next: null },
        /* Слух про склад (05.10, src/podgotovka.js): где плащи и что
           будет, если их не станет. */
        { id: 'plashchi', text: 'А от огня они чем спасаются?', next: 'plashchi' },
      ],
    },
    plashchi: {
      say: 'Мокрые плащи, в сундуке у сторожки. Сгорит сундук — побегают зря.',
      choices: [{ id: 'ok', text: 'Учту.', next: null }],
    },
  },
};

const MEFODIY = {
  name: 'МЕФОДИЙ',
  start: [
    { if: { flag: 'mefodiy-navral' }, node: 'posle' },
    { node: 'privet' },
  ],
  nodes: {
    privet: {
      say: ['Огоньку не будет? А, нет. Бросаю я.', 'Опять ты. Курить не дам.'],
      choices: [
        { id: 'strazh', text: 'Помоги со стражем у сторожки.', if: { quest: 'molot', is: 'vzyato' }, next: 'strazh' },
        { id: 'kto', text: 'Ты кто?', next: 'kto' },
        { id: 'poka', text: 'Бывай.', next: null },
      ],
    },
    kto: {
      say: 'Мефодий. Ангел в отставке. Желания исполнял — теперь вот курю.',
      choices: [
        { id: 'zhelanie', text: 'А моё исполнишь?', next: 'zhelanie' },
        { id: 'poka', text: 'Ясно.', next: null },
      ],
    },
    zhelanie: {
      say: 'Только истинные. И требует времени. Ты ж не дождёшься.',
      choices: [{ id: 'ok', text: 'Посмотрим.', next: null }],
    },
    strazh: {
      say: 'Наврать служивому? Это можно. Не за так.',
      choices: [
        { id: 'moneta', text: 'Держи монету.', if: { coins: 1 },
          do: [{ coins: -1 }, { act: 'lie-guard' }, { flag: 'mefodiy-navral' }], next: 'vru' },
        { id: 'dolg', text: 'Ты кузнецу три бутылки должен.', if: { flag: 'znaet-dolg' },
          do: [{ act: 'lie-guard' }, { flag: 'mefodiy-navral' }], next: 'vru' },
        { id: 'net', text: 'Обойдусь.', next: null },
      ],
    },
    vru: {
      say: 'Отойди в тень. Сейчас крикну ему, что у амбара шарятся.',
      choices: [{ id: 'ok', text: 'Спасибо.', next: null }],
    },
    posle: {
      say: ['Наврал как смог. Дальше сам.', 'Всё, я на пенсии.'],
      choices: [{ id: 'poka', text: 'Бывай.', next: null }],
    },
  },
};

const DENIS = {
  name: 'ДЕНИС',
  start: [
    { if: { flag: 'denis-svoboden' }, node: 'svoboden' },
    { if: { quest: 'kletka', is: 'vzyato' }, node: 'zhdu' },
    { node: 'privet' },
  ],
  nodes: {
    privet: {
      say: ['О, могучий Эсперар, позволь этому миру… А, это ты. Вытащи меня.', 'Ну что, вытащишь?'],
      choices: [
        { id: 'za-chto', text: 'За что сидишь?', next: 'za-chto' },
        { id: 'vzyat', text: 'Вытащу.', do: [{ quest: 'kletka', to: 'vzyato' }], next: 'kak' },
        { id: 'poka', text: 'Сиди пока.', next: null },
      ],
    },
    'za-chto': {
      say: 'Колдовал без спросу. Пятихатку наколдовал. Теперь вот.',
      choices: [
        { id: 'vzyat', text: 'Вытащу.', do: [{ quest: 'kletka', to: 'vzyato' }], next: 'kak' },
        { id: 'poka', text: 'Сиди.', next: null },
      ],
    },
    kak: {
      say: 'Поле от щитка на стене. Тихо — вода с разрядом. Или проси кузнеца.',
      choices: [{ id: 'ok', text: 'Жди.', next: null }],
    },
    zhdu: {
      say: ['Жду. Ключ у кузнеца, щиток на стене.', 'Ну?'],
      choices: [{ id: 'poka', text: 'Скоро.', next: null }],
    },
    svoboden: {
      say: ['Свободен! Слушай: в подвале двое, пар их слепит.', 'Пар, говорю. Снизу.'],
      choices: [
        { id: 'nagrada', text: 'А спасибо?', if: { not: { flag: 'denis-dal' } },
          do: [{ coins: 2 }, { flag: 'denis-dal' }], next: 'nagrada' },
        { id: 'poka', text: 'Бывай.', next: null },
      ],
    },
    nagrada: {
      say: 'Держи две. Последние, наколдованные.',
      choices: [{ id: 'ok', text: 'Бывай.', next: null }],
    },
  },
};

const PODMASTER = {
  name: 'ПОДМАСТЕРЬЕ',
  start: [{ node: 'privet' }],
  nodes: {
    privet: {
      say: ['Тсс. Страж спит — не буди, а то мне влетит.', 'Опять ты? Тише.'],
      choices: [
        { id: 'kto', text: 'Кто живёт за рвом?', next: 'zhiteli' },
        { id: 'poka', text: 'Бывай.', next: null },
      ],
    },
    zhiteli: {
      say: 'Кузнец у сторожки. И Мефодий у воды — курит вечно.',
      choices: [
        { id: 'mefodiy', text: 'Что за Мефодий?', do: [{ flag: 'znaet-dolg' }], next: 'dolg' },
        { id: 'poka', text: 'Ясно.', next: null },
      ],
    },
    dolg: {
      say: 'Ангел, говорит, в отставке. Кузнецу три бутылки должен.',
      choices: [{ id: 'ok', text: 'Запомню.', next: null }],
    },
  },
};

/*
 * Бегущий свидетель (слой «в»): догнал — уговаривай. Одно дерево на всех
 * жителей: что бы он ни видел, говорит он одно и то же. «Показалось»
 * работает только на порчу (поджог, щиток) — нападение и убийство
 * «показаться» не могут.
 */
const SVIDETEL = {
  name: 'СВИДЕТЕЛЬ',
  start: [{ node: 'stoi' }],
  nodes: {
    stoi: {
      say: 'Не подходи! Я всё видел — к страже бегу!',
      choices: [
        { id: 'moneta', text: 'Монета. Ты ничего не видел.', if: { coins: 1 },
          do: [{ coins: -1 }, { act: 'hush' }], next: 'kupil' },
        { id: 'pokazalos', text: 'Тебе показалось.', if: { crime: ['arson', 'hack'] },
          do: [{ act: 'hush' }], next: 'poveril' },
        { id: 'pokazalos', text: 'Тебе показалось.', if: { not: { crime: ['arson', 'hack'] } },
          next: 'ne-veryu' },
      ],
    },
    kupil: {
      say: 'Монета? …Ничего не видел. Ночь, темно.',
      choices: [{ id: 'ok', text: 'Вот и славно.', next: null }],
    },
    poveril: {
      say: 'Показалось? …Может, и показалось. Темно же.',
      choices: [{ id: 'ok', text: 'Иди спать.', next: null }],
    },
    'ne-veryu': {
      say: 'Показалось?! Я видел, как ты его!',
      choices: [{ id: 'ok', text: '…', next: null }],
    },
  },
};

export const TREES = { kuznec: KUZNEC, mefodiy: MEFODIY, denis: DENIS, podmaster: PODMASTER, svidetel: SVIDETEL };
export const NAMES = { kuznec: 'КУЗНЕЦ', mefodiy: 'МЕФОДИЙ', denis: 'ДЕНИС', podmaster: 'ПОДМАСТЕРЬЕ' };

/* Отказы — не узлы дерева: с тем, кто отказал, разговора нет. */
export const REFUSALS = {
  saw: 'Не подходи! Стража!',
  wanted: 'Тебя ищут. Иди отсюда.',
  alarm: 'Не сейчас — тревога!',
  hushed: 'Я ничего не видел. Иди.',
  /* Карма (src/karma.js): видел или слышал, что ты убил своего. */
  karma: 'Ты убил своего. Не подходи ко мне.',
};
