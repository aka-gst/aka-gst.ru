/*
 * ТЕХНОМАГИЯ — книга заклинаний: что игрок уже знает.
 *
 * Составов двадцать пять, именных заклинаний десять, и до этого модуля
 * всё это было скрытым содержимым: игра их считала, а игрок о них не
 * знал. Разница между «в игре есть двадцать пять веществ» и «игрок нашёл
 * девять из двадцати пяти» — вся, какая есть: первое никого не держит,
 * второе показывает пустые строки, и их хочется закрыть.
 *
 * Книга ничего не открывает и ничего не запрещает. Набрать можно что
 * угодно с первой секунды — записывается только то, что уже выпускал.
 * Это не дерево умений: незнание тут не стена, а незаполненная строка.
 *
 * Хранится в браузере рядом с рекордами. Приватный режим её потеряет — и
 * это допустимо: книга не пропуск, а память.
 */

import { ELEMENT_ORDER, ELEMENTS, FORMS, SIGNATURES, allSubstances, substanceOf } from './vendor/khimiya@1.4.1/magic.js';
import { WORLD_OBSERVATIONS } from './observations.js';

const KEY = 'technomagic.book.v1';

export function loadBook() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      substances: new Set(Array.isArray(raw.substances) ? raw.substances : []),
      signatures: new Set(Array.isArray(raw.signatures) ? raw.signatures : []),
      observations: new Set(Array.isArray(raw.observations) ? raw.observations : []),
      /* Журнал открытий мира (src/zhurnal-mira.js, 27.10). */
      otkrytiya: new Set(Array.isArray(raw.otkrytiya) ? raw.otkrytiya : []),
    };
  } catch (error) {
    return { substances: new Set(), signatures: new Set(), observations: new Set(), otkrytiya: new Set() };
  }
}

export function saveBook(book) {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      substances: [...book.substances],
      signatures: [...book.signatures],
      observations: [...book.observations],
      otkrytiya: [...(book.otkrytiya || [])],
    }));
  } catch (error) {
    /* приватный режим: книга не переживёт вкладку, но игре это не мешает */
  }
}

export function noteObservation(book, event) {
  if (event?.type !== 'world-observation') return null;
  const observation = WORLD_OBSERVATIONS.find((entry) => entry.id === event.id);
  if (!observation || book.observations.has(observation.id)) return null;
  book.observations.add(observation.id);
  saveBook(book);
  return observation;
}

/*
 * Записать выпущенное. Возвращает только новое — на нём и держится
 * сообщение «НАЙДЕНО»: сказать про находку надо один раз, а не каждый
 * раз, когда игрок повторяет привычную очередь.
 */
export function noteSpell(book, event) {
  const found = { substance: null, signature: null };

  if (event.substance && !book.substances.has(event.substance)) {
    book.substances.add(event.substance);
    found.substance = substanceOf(event.substance.split('+'));
  }

  if (event.signature && !book.signatures.has(event.signature)) {
    book.signatures.add(event.signature);
    found.signature = Object.values(SIGNATURES).find((sign) => sign.id === event.signature) || null;
  }

  if (found.substance || found.signature) saveBook(book);
  return found;
}

export function bookCount(book) {
  return {
    substances: book.substances.size,
    substancesTotal: allSubstances().length,
    signatures: book.signatures.size,
    signaturesTotal: Object.keys(SIGNATURES).length,
    observations: book.observations.size,
    observationsTotal: WORLD_OBSERVATIONS.length,
  };
}

/*
 * Страницы книги. Неоткрытая запись показывает не пустоту, а форму
 * пустоты: сколько стихий в составе. Пустая клетка не зовёт, а «состав из
 * трёх, а у тебя таких пять» — зовёт.
 */
export function bookPages(book) {
  const substances = allSubstances().map((substance) => ({
    id: substance.id,
    known: book.substances.has(substance.id),
    name: substance.name,
    note: substance.note,
    colour: substance.colour,
    elements: substance.elements,
    size: substance.elements.length,
  }));

  /*
   * Именное заклинание показывается, как только известно его вещество:
   * игрок должен видеть, что в ЛАВЕ что-то есть, и искать порядок, а не
   * гадать, существует ли вообще то, что он ищет.
   */
  const signatures = Object.entries(SIGNATURES).map(([key, sign]) => {
    const [substanceId, formId] = key.split('|');
    const substance = substanceOf(substanceId.split('+'));
    const hinted = book.substances.has(substanceId);

    return {
      id: sign.id,
      known: book.signatures.has(sign.id),
      hinted,
      name: sign.name,
      note: sign.note,
      substance: substance.name,
      colour: substance.colour,
      elements: substance.elements,
      form: FORMS[formId] ? FORMS[formId].name : formId,
      formHint: FORMS[formId] ? FORMS[formId].hint : '',
    };
  });

  const observations = WORLD_OBSERVATIONS.map((entry) => ({
    ...entry,
    known: book.observations.has(entry.id),
  }));

  return { substances, signatures, observations };
}

/*
 * Какие клетки состава показать (отзыв Сергея 22.10, п.5: «книга с первого
 * раза показывает связки из двух и трёх стихий — непонятно зачем»).
 * Пустые «?????» зовут, только когда игрок уже знает, что такое бывает:
 *   пять стихий — всегда;
 *   связки двух — когда открыта хоть одна связка (любая, из двух или трёх);
 *   неоткрытые из трёх — когда открыта хоть одна из трёх;
 *   открытое — всегда.
 * KNIGA_VID.vseSrazu — поломка для проверки (как до 22.10: все 25 сразу);
 * tests/ui-kniga.mjs обязан покраснеть.
 */
export const KNIGA_VID = { vseSrazu: false };
/*
 * Отзыв 22.10, п.41: «всё ещё сразу открыты заклинания» — книга браузера
 * помнит связки прошлых партий, а начато «первое прохождение» (1 рука).
 * Где число рук известно (деревня: прохождение N — N рук), книга
 * показывает только доступное в нём: 1 — пять стихий, 2 — и пары, 3 — и
 * тройки (открытые и нет — это и есть что искать). ruk = null — прежнее
 * правило «по открытому».
 */
export function vidimyeVeshchestva(substances, ruk = null) {
  if (KNIGA_VID.vseSrazu) return substances;
  if (Number.isFinite(ruk)) return substances.filter((e) => e.size <= ruk);
  const svyazka = substances.some((e) => e.known && e.size >= 2);
  const troynaya = substances.some((e) => e.known && e.size >= 3);
  return substances.filter((e) => e.size === 1 || e.known
    || (e.size === 2 && svyazka) || (e.size >= 3 && troynaya));
}

/* Подпись стихий составом — одними значками, чтобы влезало в клетку. */
export function elementMarks(elements) {
  return ELEMENT_ORDER
    .filter((id) => elements.includes(id))
    .map((id) => ELEMENTS[id]);
}
