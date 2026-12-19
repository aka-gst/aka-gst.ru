/*
 * Формат кода: версии, порядок битов стихий (заморожен навсегда), ширина типа клетки, маска стихий.
 */

export const FORMAT_VERSION = 7;
export const LEGACY_VERSION = 5;
/* Шестая — этажи с рвом и пропастью (клетки от 16). */
export const WIDE_VERSION = 6;
/* Седьмая (06.10) — этажи из редактора (?redaktor): объекты на физике,
   маршруты стражей, флаги этажа, название и задание. Пишется только для
   уровня с полем `redaktor` — коды всех прежних этажей не меняются. */
export const REDAKTOR_VERSION = 7;

/*
 * Порядок битов маски стихий заморожен навсегда — как номера тайлов.
 * Он намеренно свой, а не взятый из magic.js: там порядок может меняться
 * ради книги и подсказок, а здесь его изменение сломало бы чужие коды.
 *
 * Версия 1 маски не знала: её коды писались, когда стихий было три, и
 * читаются как «огонь, вода, ветер».
 */
export const ELEMENT_BITS = ['fire', 'water', 'wind', 'earth', 'bolt'];

/* Ширина типа клетки в потоке. Версии 1 и 2 писали три бита и читаются
   как есть: там предметов ещё не было. Шестая пишет пять. */
export const TILE_BITS = 4;
export const WIDE_TILE_BITS = 5;
/* Седьмая пишет шесть: соседние ветки докладывают клетки в конец TILE,
   и редакторный код не должен упереться в 32 номера через неделю. */
export const V7_TILE_BITS = 6;
export const V7_ENTITY_BITS = 5;
export const V1_ELEMENTS = ['fire', 'water', 'wind'];

export function elementMask(elements) {
  let mask = 0;
  for (let i = 0; i < ELEMENT_BITS.length; i += 1) {
    if (elements.includes(ELEMENT_BITS[i])) mask |= 1 << i;
  }
  return mask;
}

export function elementsFromMask(mask) {
  const out = ELEMENT_BITS.filter((id, i) => mask & (1 << i));
  /* Этаж без единой стихии пройти нельзя — считаем такой код старым. */
  return out.length ? out : V1_ELEMENTS;
}
