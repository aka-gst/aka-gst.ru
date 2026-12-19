/*
 * ПАМЯТЬ МИРА — РЕЕСТР ФЛАГОВ В ТРЁХ МЕШКАХ (27.10, этап 18 п.1 плана
 * docs/PLAN-STROYKI-2026-10-27.md; разбор — docs/RAZBOR-ZELDA-I-POHOZHIE-
 * 2026-10-27.md, Z8). Устройство как в Majora's Mask (zeldaret/mm,
 * include/z64save.h): у каждого факта мира — понятное имя и мешок, а не
 * «каждый новый факт сам решает, куда ему».
 *
 *   navsegda      переживает прохождения: память деревни (номер, пути,
 *                 стихии, история), записная книжка (знания и улики),
 *                 придуманное прошлое меню v2, события прошлого на карте.
 *                 Стирает только «НОВАЯ ИГРА С НУЛЯ». Хранится одним
 *                 ключом этажа technomagic.<этаж>.navsegda.v1
 *                 (src/pamyat/navsegda.js).
 *   prohozhdenie  живёт до конца прохождения: исходы и провалы квестов,
 *                 награды, просьбы, флаги разговоров. Лежит в мире
 *                 (world.zhiteli.flags — там же, где было: его читают
 *                 разговоры и условия квестов, его пишут сохранения),
 *                 кольцо откатывает его вместе с миром. Новое прохождение —
 *                 новый мир, мешок пуст.
 *   mesto         память места на этом прохождении: сколько раз здесь
 *                 умирали (прощение, src/pamyat/proshchenie.js). Лежит в
 *                 мире (world.mesta), откат кольца её НЕ отнимает (иначе
 *                 смерть стирала бы сама себя); уходит, когда место
 *                 пройдено, и с новым прохождением.
 *
 * Имя — слово, а не число. Семья (semya: true) — имя-приставка, хвост —
 * id из данных (квест/исход, знание, улика, клетка задания, место).
 * Флаг без мешка не пропускается: postavitFlag и zapisatNavsegda его не
 * пишут и говорят об этом громко (наша ошибка данных, свод 7р);
 * tests/pamyat-reestr.mjs собирает все имена из данных и требует мешок.
 *
 * Модуль чистый: ни DOM, ни хранилища, ни импортов игры — его грузят и
 * книжка, и память деревни, и квесты (кольцо импортов исключено).
 */

export const MESHKI = Object.freeze({
  navsegda: 'переживает прохождения; стирает только «НОВАЯ ИГРА С НУЛЯ»',
  prohozhdenie: 'до конца прохождения; в мире, с сохранениями; кольцо откатывает',
  mesto: 'память места на прохождении; кольцо не откатывает; уходит, когда место пройдено',
});

/* События прошлого на карте v2 (src/derevnya2/proshloe.js, SOBYTIYA_SLEDY;
   придуманные — src/derevnya2/menyu.js, SOBYTIYA). Живут в записи истории
   прохождения (derevnya.istoriya, поле sobytie) — здесь их имена. */
export const SOBYTIYA_PROSHLOGO = Object.freeze([
  'sgorel-saray', 'vybito-okno-mashinnogo', 'banka-ushla-rekoy', 'pobit-strazh-u-mosta',
  'razobran-yashchik', 'podzhog-pogreba', 'zamknut-shchitok', 'pogasheno-kapishche',
  'zapomnil-pogreb', 'zapomnil-okno',
]);

const PAMYAT = 'итог прохождения (src/glavnoe/derevnya.js, itogDerevni → zapisatPamyat)';
export const FLAGI = Object.freeze([
  /* НАВСЕГДА */
  { imya: 'derevnya.prohod', meshok: 'navsegda', pishet: PAMYAT, chitaet: 'меню, уровень по памяти (derevnya2Dlya)' },
  { imya: 'derevnya.puti', meshok: 'navsegda', pishet: PAMYAT, chitaet: 'экран итога, закрытия путей v1' },
  { imya: 'derevnya.stihii', meshok: 'navsegda', pishet: PAMYAT, chitaet: 'снаряжение стражи (level.gotovy)' },
  { imya: 'derevnya.istoriya', meshok: 'navsegda', pishet: PAMYAT, chitaet: 'прошлое на карте, меню v2' },
  { imya: 'proshloe.vydumka', meshok: 'navsegda', pishet: 'меню v2 (src/derevnya2/menyu.js, pamyatDlyaProhoda)', chitaet: 'меню v2' },
  /* Прошлые «я» (этап 14): запись прохождения n (путь и дела — призрак
     следующих двух) и кому в его конце отдана банка. */
  { imya: 'proshloe.zapis:', semya: true, meshok: 'navsegda', pishet: 'итог прохождения v2 (src/glavnoe/derevnya.js, szhatZapis)', chitaet: 'призраки (src/derevnya2/prizrak-vydumka.js, prizrakiDlya)' },
  { imya: 'proshloe.banka:', semya: true, meshok: 'navsegda', pishet: 'выбор на экране итога v2 (src/glavnoe/banka.js)', chitaet: 'реплики жителей (src/derevnya2/legenda.js)' },
  /* Финал (этапы 12 и 17): ведомость сбыта по прохождениям (sbyt.prohod:0 —
     перенос по ключу-договору) и концы «Мемории» — src/final/. */
  { imya: 'sbyt.prohod:', semya: true, meshok: 'navsegda', pishet: 'итог прохождения v2 (src/final/vedomost.js, zapisatSchet)', chitaet: 'сила Хозяйки (silaBossa), ключ-договор' },
  { imya: 'final.konec', meshok: 'navsegda', pishet: '«Мемория» (src/final/memoriya.js)', chitaet: 'меню v2, ключ-договор' },
  { imya: 'final.koncy', meshok: 'navsegda', pishet: '«Мемория»: все концы, что выбирал', chitaet: 'ключ-договор, квитанция' },
  { imya: 'final.seansov', meshok: 'navsegda', pishet: '«Мемория», конец «Ещё сеанс»', chitaet: 'меню v2, рассказчик' },
  { imya: 'final.smena', meshok: 'navsegda', pishet: '«Мемория», конец «Смена»', chitaet: 'рассказчик-герой (src/rasskazchik/stroki-smena.js)' },
  { imya: 'final.otklyucheno', meshok: 'navsegda', pishet: '«Мемория», конец «Отключить»', chitaet: 'меню v2' },
  { imya: 'final.otdal', meshok: 'navsegda', pishet: '«Мемория», конец «Отдать»', chitaet: 'меню v2, ключ-договор' },
  ...SOBYTIYA_PROSHLOGO.map((id) => ({ imya: `proshloe:${id}`, meshok: 'navsegda', pishet: 'запись истории (поле sobytie)', chitaet: 'src/derevnya2/proshloe.js' })),
  { imya: 'znanie:', semya: true, meshok: 'navsegda', pishet: 'записная книжка (zapisatZnanie: замки, исходы квестов)', chitaet: 'условие { znanie }' },
  { imya: 'ulika:', semya: true, meshok: 'navsegda', pishet: 'записная книжка (zapisatUliku: исходы и провалы)', chitaet: 'дневник мыслей (этап 10)' },
  /* НА ПРОХОЖДЕНИЕ */
  { imya: 'kv:', semya: true, meshok: 'prohozhdenie', pishet: 'движок квестов: kv:<квест>/<исход>, kv:<квест>/proval, kv:<квест>:nagrada', chitaet: 'условие { flag }, разговор дарителя' },
  { imya: 'zad:', semya: true, meshok: 'prohozhdenie', pishet: 'задание жителя: zad:<x,y>:nagrada', chitaet: 'разговор, провал квеста' },
  { imya: 'prosba:', semya: true, meshok: 'prohozhdenie', pishet: 'просьба жителя (src/zhiteli/shablony.js)', chitaet: 'разговор' },
  { imya: 'mefodiy-navral', meshok: 'prohozhdenie', pishet: 'разговор Мефодия (src/zhiteli/slova.js)', chitaet: 'разговор' },
  { imya: 'znaet-dolg', meshok: 'prohozhdenie', pishet: 'разговор кузнеца', chitaet: 'разговор Мефодия' },
  { imya: 'denis-dal', meshok: 'prohozhdenie', pishet: 'разговор Дениса', chitaet: 'разговор Дениса' },
  { imya: 'denis-svoboden', meshok: 'prohozhdenie', pishet: 'src/zhiteli/hodba.js (Денис вышел)', chitaet: 'разговор Дениса' },
  { imya: 'podskazka:', semya: true, meshok: 'prohozhdenie', pishet: 'подсказка основной механики показана или понята (src/glavnoe/mehaniki.js)', chitaet: 'она же: один раз за прохождение' },
  { imya: 'zvanie', meshok: 'prohozhdenie', pishet: 'звание из навыков (src/navyki/zvanie.js, shagZvaniya)', chitaet: 'условие { zvanie }, значок у шкалы, глагол вора (src/vor/karman.js)' },
  /* НА МЕСТО */
  { imya: 'mesto:', semya: true, meshok: 'mesto', pishet: 'смерть героя (src/pamyat/proshchenie.js, zapisatSmert)', chitaet: 'стража, кольцо, подсказки квестов' },
]);

const TOCHNYE = new Map(FLAGI.filter((f) => !f.semya).map((f) => [f.imya, f]));
const SEMYI = FLAGI.filter((f) => f.semya);

/* Запись реестра по имени флага или null. */
export function zapisFlaga(imya) {
  if (typeof imya !== 'string' || !imya) return null;
  if (TOCHNYE.has(imya)) return TOCHNYE.get(imya);
  return SEMYI.find((f) => imya.startsWith(f.imya) && imya.length > f.imya.length) || null;
}

export const meshokFlaga = (imya) => (zapisFlaga(imya) || {}).meshok || null;

const skazano = new Set();
/* Громко, но один раз на имя: кадр не засыпает консоль (свод 7р). */
export function bezMeshka(imya, gde) {
  const k = `${gde}:${imya}`;
  if (skazano.has(k)) return;
  skazano.add(k);
  console.warn(`память мира: флага «${imya}» нет в реестре (src/pamyat/reestr.js) — не записан (${gde})`);
}

/*
 * Поднять флаг в мире. Мешок «на прохождение» — world.zhiteli.flags, «на
 * место» — world.mesta. «Навсегда» из мира не пишется: у него хранилище
 * (src/pamyat/navsegda.js). Ответ — записан ли.
 */
export function postavitFlag(world, imya, znachenie = true) {
  const meshok = meshokFlaga(imya);
  if (meshok === 'prohozhdenie') {
    if (!world.zhiteli) return false;
    world.zhiteli.flags[imya] = znachenie;
    return true;
  }
  if (meshok === 'mesto') {
    if (!world.mesta) world.mesta = {};
    world.mesta[imya] = znachenie;
    return true;
  }
  bezMeshka(imya, meshok === 'navsegda' ? 'навсегда пишется через хранилище' : 'postavitFlag');
  return false;
}

/* Флаги мешка в мире — копией (для ключа-договора и проверок). */
export function flagiMeshka(world, meshok) {
  if (meshok === 'prohozhdenie') return { ...((world && world.zhiteli && world.zhiteli.flags) || {}) };
  if (meshok === 'mesto') return JSON.parse(JSON.stringify((world && world.mesta) || {}));
  throw new Error(`память мира: мешка «${meshok}» в мире нет (есть prohozhdenie, mesto)`);
}
