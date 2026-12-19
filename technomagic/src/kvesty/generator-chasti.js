/*
 * ГЕНЕРАТОР КВЕСТОВ — ЧАСТИ (этап 19, 27.10; идея Сергея: «даритель ×
 * проблема × условие, по зерну прохождения»). Только данные; сборка и
 * проверка проходимости — src/kvesty/generator.js, проверка —
 * tests/kvesty-generator.mjs.
 *
 * ПРОБЛЕМА — состояние вещи или жителя деревни v2. У каждой части:
 *   at       клетка вещи (вещь ищется в level.objects — нет на этом
 *            прохождении, части нет);
 *   zh       житель-цель (вместо вещи): его дом должен быть достижим;
 *   otkuda   клетки, откуда до вещи достаёт выпуск (путь к любой из них —
 *            проверка достижимости, и с неё же ходит бот);
 *   ishody   исходы: условие по миру (как в файле квеста) и puti — какими
 *            выпусками этот исход получается (зонд 27.10, trash/gen-zond.mjs):
 *            [] — руками (отмычка), ['fire','water'] — парой (пар), её дают
 *            только две руки (rukDlya, src/derevnya/prohody.js);
 *   provaly  провалы самой вещи (кроме общих: заказчик погиб);
 *   navsegda исход необратим (вещи больше нет, пломба снята, житель лёг
 *            навсегда): контракт, заказавший другой исход, проваливается им.
 * Вещь выбрана так, что ни один квест, написанный руками, её не решает
 * (генератор сверяет это сам: клетки и пломбы из условий файлов).
 *
 * ЗАКАЗЧИК — житель, который повесил объявление на доску «Облмагсбыта» на
 * площади. Даритель в смысле журнала у такого квеста не нужен: разговор
 * каждого жителя уже занят его квестом (движок держит один квест на
 * разговор), поэтому квест берут, прочитав объявление (src/kvesty/dvizhok.js,
 * doska).
 *
 * УСЛОВИЕ — то, что делает квест не «принеси», а задачей: без крови, тихо,
 * без огня, одной стихией, без стихий, за N секунд. Провал — по миру.
 *
 * Строки — ключами kv.gen.* (src/kvesty/stroki.js), черновик сессии; список —
 * docs/OZVUCHIT-KONTRAKTY.md.
 */

export const STIHII = ['fire', 'water', 'wind', 'earth', 'bolt'];

/* Где стоять, чтобы читать доску (src/derevnya2/novye-mesta.js, DOSKA). */
export const U_DOSKI = [54, 34];

const bochka = (at) => ({ obekt: 'bochka', iz: at });
const svecha = (at) => ({ obekt: 'svecha', iz: at });

export const VESHCHI = [
  {
    id: 'fonar-razvilki', imya: 'фонарь у развилки', vid: 'bochka', at: [49, 44],
    otkuda: [[46, 41], [47, 41], [46, 42]], zona: [45, 40, 52, 47],
    stroka: 'kv.gen.fonar-razvilki',
    ishody: [
      /* Пар гасит свечу и не бьёт бочку — только две руки. */
      { id: 'pogashen', puti: [['fire', 'water']],
        esli: { all: [{ ...bochka([49, 44]), zhiv: true, at: [49, 44] }, { ...svecha([49, 44]), zhiv: true, gorit: false }] } },
      { id: 'razbit', navsegda: true, puti: [['earth'], ['bolt'], ['fire'], ['wind']], esli: { ...bochka([49, 44]), zhiv: false } },
    ],
  },
  {
    id: 'svecha-ploshchadi', imya: 'свеча на площади', vid: 'svecha', at: [56, 43],
    otkuda: [[54, 40], [55, 40], [53, 41]], zona: [52, 39, 60, 47],
    stroka: 'kv.gen.svecha-ploshchadi',
    ishody: [
      { id: 'pogashena', puti: [['water'], ['fire', 'water'], ['water', 'wind']],
        esli: { ...svecha([56, 43]), zhiv: true, gorit: false, at: [56, 43] } },
      /* Сбита ветром или землёй — падает в сено, и площадь горит. */
      { id: 'sbita', navsegda: true, puti: [['wind'], ['earth']], esli: { not: { ...svecha([56, 43]), at: [56, 43] } },
        replika: 'kv.gen.svecha.sbita' },
    ],
  },
  {
    id: 'seno-u-sklada', imya: 'сено у склада масла', vid: 'seno', at: [38, 47],
    otkuda: [[37, 44], [38, 44], [39, 44]], zona: [34, 41, 42, 51],
    stroka: 'kv.gen.seno-u-sklada',
    ishody: [
      { id: 'razveyano', navsegda: true, puti: [['wind']], esli: { all: [{ obekt: 'seno', iz: [38, 47], zhiv: false }, { bylo: 'hay-scatter', gde: [34, 41, 42, 51] }] } },
      /* Огонь берёт и дверь склада (37,48) — это видно и это цена. */
      { id: 'sozhzheno', navsegda: true, puti: [['fire']], esli: { all: [{ obekt: 'seno', iz: [38, 47], zhiv: false }, { bylo: 'obekt-zagorelsya', gde: [34, 41, 42, 51] }] } },
      /* Ветер не всегда рвёт копну — бывает, просто отгоняет от двери (зонд 27.10, зерно 3): тоже «убрал». */
      { id: 'otodvinuto', puti: [['wind']], esli: { all: [{ obekt: 'seno', iz: [38, 47], zhiv: true }, { not: { obekt: 'seno', iz: [38, 47], at: [38, 47] } }] } },
    ],
    podskazki: [{ esli: { zastryal: 20, ryadom: [38, 47, 5] }, kto: 'rasskazchik', stroka: 'kv.r.gen.seno' }],
  },
  /* Пломба: снята отмычкой без спешки — чисто; сорвана огнём, молнией или
     спешкой — видно; огонь берёт и дверь целиком (клетка двери ушла). */
  {
    id: 'plomba-dom-a', imya: 'пломба на доме у счётчика', plomba: 'dom-a', at: [98, 63],
    otkuda: [[97, 63]], zona: [94, 60, 100, 66],
    stroka: 'kv.gen.plomba-dom-a',
    ishody: [
      { id: 'chisto', navsegda: true, puti: [[]], esli: { sobytie: 'plomba', polya: { id: 'dom-a', chisto: true } } },
      { id: 'sorvana', navsegda: true, puti: [['fire'], ['bolt']], esli: { any: [{ sobytie: 'plomba', polya: { id: 'dom-a', chisto: false } }, { kletka: [98, 63], izmenilas: true }] } },
    ],
  },
  {
    id: 'plomba-dom-c', imya: 'пломба на святилище', plomba: 'dom-c', at: [98, 67],
    otkuda: [[97, 67]], zona: [94, 64, 100, 70],
    stroka: 'kv.gen.plomba-dom-c',
    ishody: [
      { id: 'chisto', navsegda: true, puti: [[]], esli: { sobytie: 'plomba', polya: { id: 'dom-c', chisto: true } } },
      { id: 'sorvana', navsegda: true, puti: [['fire'], ['bolt']], esli: { any: [{ sobytie: 'plomba', polya: { id: 'dom-c', chisto: false } }, { kletka: [98, 67], izmenilas: true }] } },
    ],
  },
  /* Жители-цели: уложить живым. Огонь и пар убивают (зонд 27.10) — провал. */
  {
    id: 'lyokha', imya: 'Лёха', zh: 'zh:7,42', at: [7, 42], zona: [2, 36, 14, 48],
    stroka: 'kv.gen.lyokha',
    ishody: [
      { id: 'zamorozhen', navsegda: true, puti: [['water', 'wind']], esli: { all: [{ zhitel: 'zh:7,42', lezhit: true }, { any: [{ bylo: 'frozen' }, { bylo: 'zaledenel' }] }] } },
      { id: 'usnul', navsegda: true, puti: [['earth'], ['bolt']], esli: { zhitel: 'zh:7,42', lezhit: true } },
    ],
    provaly: [{ esli: { zhitel: 'zh:7,42', zhiv: false }, pochemu: 'cel' }],
  },
  {
    id: 'nyura', imya: 'Баба Нюра', zh: 'zh:97,36', at: [97, 36], zona: [92, 31, 102, 41],
    stroka: 'kv.gen.nyura',
    ishody: [
      { id: 'zamorozhena', navsegda: true, puti: [['water', 'wind']], esli: { all: [{ zhitel: 'zh:97,36', lezhit: true }, { any: [{ bylo: 'frozen' }, { bylo: 'zaledenel' }] }] } },
      { id: 'usnula', navsegda: true, puti: [['earth'], ['bolt']], esli: { zhitel: 'zh:97,36', lezhit: true } },
    ],
    provaly: [{ esli: { zhitel: 'zh:97,36', zhiv: false }, pochemu: 'cel' }],
  },
];

/* Кто вешает объявления: жители этажа (клетка дома). Хозяйка Лавки прошлого
   с 27.10 (вечер) — на Улице Вечности, zh:88,62 (src/derevnya2/lavka.js). */
export const ZAKAZCHIKI = ['zh:12,38', 'zh:21,38', 'zh:60,43', 'zh:60,38', 'zh:55,40', 'zh:88,62', 'zh:31,63', 'zh:24,60', 'zh:47,35', 'zh:59,38', 'zh:7,42', 'zh:97,36'];

/*
 * Условия. proval(chast, N) — провал квеста; mozhno(puti) — есть ли путь,
 * при котором условие выполнимо (puti — выпуски достижимых исходов);
 * za — по времени (N считает генератор от пути «доска → вещь»).
 */
const drugie = (s) => STIHII.filter((x) => x !== s);
export const USLOVIYA = [
  { id: 'bez-krovi', stroka: 'kv.gen.u.bez-krovi', mozhno: () => true,
    proval: () => ({ esli: { any: [{ bylo: 'kill', kto: 'igrok' }, { bylo: 'krov' }] }, pochemu: 'krov' }) },
  { id: 'tiho', stroka: 'kv.gen.u.tiho', mozhno: () => true,
    proval: (ch) => ({ esli: ch.zh ? { bylo: 'spot' } : { bylo: 'spot', gde: ch.zona }, pochemu: 'videli' }) },
  { id: 'bez-ognya', stroka: 'kv.gen.u.bez-ognya', mozhno: (puti) => puti.some((p) => !p.includes('fire')),
    proval: () => ({ esli: { vypustil: 'fire' }, pochemu: 'ogon' }) },
  ...STIHII.map((s) => ({
    id: `tolko-${s}`, stroka: `kv.gen.u.tolko.${s}`, stihiya: s,
    mozhno: (puti) => puti.some((p) => p.length > 0 && p.every((x) => x === s)),
    proval: () => ({ esli: { vypustil: drugie(s) }, pochemu: 'stihiya' }),
  })),
  { id: 'bez-stihiy', stroka: 'kv.gen.u.bez-stihiy', mozhno: (puti) => puti.some((p) => p.length === 0),
    proval: () => ({ esli: { vypustil: STIHII }, pochemu: 'stihiya' }) },
  { id: 'za', za: true, mozhno: () => true,
    proval: (ch, n) => ({ esli: { proshlo: `>${n}` }, pochemu: 'vremya' }) },
];

/* Сроки «за N с» и их слова: N — первое не меньше нужного. */
export const SROKI = [60, 90, 120, 180, 240];
export const strokaSroka = (n) => `kv.gen.u.za.${n}`;
