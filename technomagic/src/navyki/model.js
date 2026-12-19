/*
 * ТЕХНОМАГИЯ — навыки (06.10, решение владельца): прокачка как в Ultima
 * Online — растёт то, чем пользуешься; общего уровня нет. Навыки не
 * привязаны к классу: сегодня играет маг, завтра подключатся вор и воин —
 * те же строки таблицы, у каждого класса свои стартовые значения и свой
 * предел (здесь пока один набор для всех).
 *
 *   ТАБЛИЦА    NAVYKI: id, имя, группа (магия / ловкость / сила и знания),
 *              что делает на сотне, чем растёт. Рост — src/navyki/rost.js,
 *              хранение — hranenie.js, вид — src/glavnoe/navyki.js.
 *   ЭФФЕКТ     кривая, а не линия: до 50 — умеренно, 80–100 — резко
 *              (КРИВАЯ). Сотня должна быть «прям пиздец» — слова владельца
 *              06.10; ниже — что на ней.
 *   ЭТАЖ       навыки действуют и растут только на этаже с флагом
 *              `navyki` (деревня). Кампания, «Башня», испытательные —
 *              как были: world.navyki там null, множители равны 1.
 *
 * Модуль без импортов: его зовут posoh.js, demony.js, vysota.js, udar.js,
 * telo.js, tolchok.js — кольца быть не должно.
 */

export const GRUPPY = {
  magiya: 'МАГИЯ',
  lovkost: 'ЛОВКОСТЬ',
  sila: 'СИЛА И ЗНАНИЯ',
};

/* poka — механики ещё нет: навык в списке, рост 0, строка «пока не пригодилось». */
export const NAVYKI = [
  { id: 'fire', imya: 'ОГОНЬ', gruppa: 'magiya', chem: 'выпуск огнём: поджёг' },
  { id: 'water', imya: 'ВОДА', gruppa: 'magiya', chem: 'выпуск водой: намочил, потушил' },
  { id: 'wind', imya: 'ВЕТЕР', gruppa: 'magiya', chem: 'выпуск ветром: сдул, сбил' },
  { id: 'earth', imya: 'ЗЕМЛЯ', gruppa: 'magiya', chem: 'выпуск землёй: камень, кристалл' },
  { id: 'bolt', imya: 'МОЛНИЯ', gruppa: 'magiya', chem: 'выпуск молнией: разряд, цепь' },
  { id: 'alhimiya', imya: 'АЛХИМИЯ', gruppa: 'magiya', chem: 'разные реакции химии от своего заклинания' },
  { id: 'skrytnost', imya: 'СКРЫТНОСТЬ', gruppa: 'lovkost', chem: 'шаги присев рядом со стражей, не замеченный' },
  { id: 'ukrytie', imya: 'УКРЫТИЕ', gruppa: 'lovkost', chem: 'замер в кусте, стража прошла рядом и не увидела' },
  { id: 'lazanie', imya: 'ЛАЗАНИЕ', gruppa: 'lovkost', chem: 'залез на ступень или крышу' },
  { id: 'akrobatika', imya: 'АКРОБАТИКА', gruppa: 'lovkost', chem: 'спрыгнул с высоты без вреда' },
  { id: 'metanie', imya: 'МЕТАНИЕ', gruppa: 'lovkost', chem: 'бросил ведро или монету — и попал' },
  { id: 'karmannik', imya: 'КАРМАННИК', gruppa: 'lovkost', chem: 'сзади к жителю и стащить; втянуть посохом чужой огонь, ток, воду, холод' },
  /* До этапа 7 (27.10) стоял poka: механики не было. Пломбы «Облмагсбыта» —
     src/vor/plomby.js на общем модуле zamki. */
  { id: 'vzlom', imya: 'ВЗЛОМ', gruppa: 'lovkost', chem: 'отмычкой у пломбы: штифт встал на линию, пломба снята' },
  { id: 'posoh', imya: 'ПОСОХ', gruppa: 'sila', chem: 'удар посохом, сбивший стражу' },
  { id: 'ubezhdenie', imya: 'УБЕЖДЕНИЕ', gruppa: 'sila', chem: 'разговор с жителем; предупреждение стражи без тревоги' },
  { id: 'znanie', imya: 'ЗНАНИЕ МАТЕРИАЛОВ', gruppa: 'sila', chem: 'поджигал, мочил, ломал разные материалы' },
  /* Этап 15 (27.10, попаданец — docs/MIR.md): растёт от узнанной чужой
     фразы (src/pamyat/znakomye.js), не от действия — без окна. */
  { id: 'nachitannost', imya: 'НАЧИТАННОСТЬ', gruppa: 'sila', chem: 'узнал в мире чужую фразу — «знаю, но не помню откуда»' },
];
export const IDS = NAVYKI.map((n) => n.id);
export const IMYA = Object.fromEntries(NAVYKI.map((n) => [n.id, n.imya]));
export const STIHII = ['fire', 'water', 'wind', 'earth', 'bolt'];

/* Что на сотне — одной строкой для вкладки книги. */
export const NA_SOTNE = {
  fire: 'заряд −70%, бьёт и тянется ×2',
  water: 'заряд −70%, бьёт и тянется ×2',
  wind: 'заряд −70%, бьёт и тянется ×2',
  earth: 'заряд −70%, бьёт и тянется ×2',
  bolt: 'заряд −70%, бьёт и тянется ×2',
  alhimiya: 'пар и пожар крупнее на 60%',
  skrytnost: 'шаг почти бесшумен (−85%)',
  ukrytie: 'в кусте невидим вдвое ближе к страже',
  lazanie: 'лезешь на 60% быстрее',
  akrobatika: 'прыжок с 3 без вреда',
  metanie: 'бросок вдвое дальше, всплеск шире',
  karmannik: 'шанс стащить 70% вместо 10%',
  vzlom: 'отмычке хватает 0,3 с между движениями (было 0,6)',
  posoh: 'оглушение ×3',
  ubezhdenie: 'стража терпит втрое дольше',
  znanie: 'видишь нагрев и прочность предметов числом',
  nachitannost: 'с 20 понимаешь, что чужие фразы — книги, прочитанные до банки',
};

/*
 * Кривая отдачи: x = значение / 100. До 50 — около 0,19, на 80 — 0,53,
 * на 100 — 1. Линия сделала бы 50 и 100 соседями; кривая делает сотню
 * иной вещью, чем «хорошо».
 */
export const KRIVAYA = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return 0.3 * t + 0.7 * t ** 4;
};

/* Нулевые значения — стартовый набор (потом свой у каждого класса). */
export const sozdatNavyki = () => ({
  zn: Object.fromEntries(IDS.map((id) => [id, 0])),
  t: {}, sum: {}, zadan: {}, vid: {}, tost: [], tostAt: -Infinity, gryaz: false,
  opyt: 0, posl: null, grubo: 0, tikhii: 0, sled: 0, ukr: 0, pred: null, brosok: null, moneta: null, popytka: 0,
  /* Очки, выученные у мастеров (src/navyki/uchitel.js): звание считает их
     отдельно от своих (src/navyki/zvanie.js), приём мастера — от них же. */
  urok: {},
});

/* Действует ли система на этом этаже. */
export const vkl = (world) => Boolean(world && world.navyki && world.level && world.level.navyki);
export const znach = (world, id) => (vkl(world) ? world.navyki.zn[id] || 0 : 0);
/*
 * ПРИЁМ МАСТЕРА (решение Сергея 27.10, вечер, п.3: «урок сделать
 * заметнее»). Кривая отдачи у нуля почти плоская: урок +10 карманника давал
 * шанс кражи 10 % → 11,8 % — не заметить. Кто взял хоть один урок навыка,
 * получает приём: +PRIYOM.otdacha к отдаче на нуле, тающий к PRIYOM.taet
 * очкам навыка (линейно). Фора новичку, а не новый потолок: на 50 и выше
 * приёма нет, сотня даёт то же, что без урока. Кривая с приёмом не убывает
 * (наклон кривой у нуля 0,003 на очко — ровно столько приём и тает).
 * Карманник после урока у Сани: шанс 10 % → 19 %. Звания приём не даёт —
 * звание считает очки (zvanie.js), а не отдачу.
 * Поломка для проверки: PRIYOM.on = false — урок снова почти не заметен
 * (tests/uo-uchitel.mjs, «урок заметен», обязан покраснеть).
 */
export const PRIYOM = { on: true, otdacha: 0.15, taet: 50 };
const priyom = (world, id, v) => {
  if (!PRIYOM.on || !world.navyki.urok || !(world.navyki.urok[id] > 0)) return 0;
  return PRIYOM.otdacha * Math.max(0, 1 - v / PRIYOM.taet);
};
/* Отдача навыка 0..1 по кривой (+ приём мастера); 0, если системы на этаже нет. */
export const otdacha = (world, id) => {
  if (!vkl(world)) return 0;
  const v = world.navyki.zn[id] || 0;
  return Math.min(1, KRIVAYA(v / 100) + priyom(world, id, v));
};

const srednyaya = (world, ids) => {
  if (!ids.length) return 0;
  let s = 0;
  for (const id of ids) s += otdacha(world, id);
  return s / ids.length;
};

/* Цена заряда по очереди: на сотне ×0,3. Пустая рука — без скидки. */
export const cenaMnozhitel = (world, stack) => 1 - 0.7 * srednyaya(world, stack || []);
/* Сила и дальность выпуска: на сотне ×2. */
export const moshchMnozhitel = (world, stack) => 1 + 1.0 * srednyaya(world, stack || []);
/* Радиус шага героя: на сотне ×0,15. */
export const tishinaMnozhitel = (world) => 1 - 0.85 * otdacha(world, 'skrytnost');
/* Дальше этого от куста присевший в нём виден: на сотне ×2. */
export const ukrytieMnozhitel = (world) => 1 + 1.0 * otdacha(world, 'ukrytie');
/* Время подъёма: на сотне ×0,4. */
export const lazanieMnozhitel = (world) => 1 - 0.6 * otdacha(world, 'lazanie');
/* С какой высоты падение уже «падение»: 2 → 3 с половины отдачи, 4 на сотне. */
export const bezopasnayaVysota = (world, bazovaya) => bazovaya + Math.floor(2 * otdacha(world, 'akrobatika') + 1e-9);
/* Бросок: дальность ×2, всплеск ×1,6 на сотне. */
export const metanieDalnost = (world) => 1 + 1.0 * otdacha(world, 'metanie');
export const metanieVsplesk = (world) => 1 + 0.6 * otdacha(world, 'metanie');
/* Оглушение посохом: на сотне ×3. */
export const posohOglushenie = (world) => 1 + 2.0 * otdacha(world, 'posoh');
/* Терпение стражи до тревоги: на сотне ×3. */
export const terpenie = (world) => 1 + 2.0 * otdacha(world, 'ubezhdenie');
/* Пар и пожар: на сотне ×1,6. */
export const alhimiyaMnozhitel = (world) => 1 + 0.6 * otdacha(world, 'alhimiya');
/* Шанс стащить: 10% у мага без навыка, 70% на сотне. */
export const shansKarmana = (world) => 0.1 + 0.6 * otdacha(world, 'karmannik');

/*
 * Знание материалов: что показать в подсказке о предмете. Числа берутся из
 * таблицы материалов (src/khimiya/materialy.js), её передаёт вызывающий —
 * модуль без импортов. До 20 — ничего; с 20 — нагрев; с 50 — ещё прочность.
 */
export function opisanieMateriala(world, material) {
  const v = znach(world, 'znanie');
  if (!material || v < 20) return '';
  const nagrev = material.vozgoranie === null || material.vozgoranie === undefined ? 'НЕ ГОРИТ' : `ЗАНИМАЕТСЯ С ${material.vozgoranie}`;
  const strong = v < 50 ? '' : ` · ПРОЧНОСТЬ ${material.prochnost === Infinity ? '∞' : material.prochnost}`;
  return `НАГРЕВ: ${nagrev}${strong}`;
}
