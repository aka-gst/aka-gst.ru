/*
 * ПОДПИСЬ НАД СТРАЖЕМ — ОДНА КОРОТКАЯ СТРОКА И ТОЛЬКО ПОД ПРИЦЕЛОМ (второй
 * круг 27.10; правило — docs/INTERFEYS-PRAVILA.md).
 *
 * До этого над каждым стражем висели сами: поручение («ТУШИТ · К ВОДЕ»,
 * src/podgotovka.js), щитки защит («ЗМ», «ВД», src/zashchity.js) и у цели —
 * «НЕ БЕРЁТ: ЗЕМЛЯ». Две строки ложились друг на друга, на ПК — ещё и на
 * кнопки стихий (кадр полёта, 3-ushchelye-planiruet.png). Это не отладка:
 * так игрок узнаёт, чем стража не взять, — но подсказки о вещах не висят
 * сами (отзыв 22.10, п.8: подпись — у курсора, при наведении).
 *
 * Теперь:
 *   * у стража под прицелом или под курсором (player.pricel ближе
 *     navedenieR) — ОДНА строка: чем не взять («НЕ БЕРЁТ: ЗЕМЛЯ»), а если
 *     защит нет — что он делает («ТУШИТ · К ВОДЕ»). Под прицелом — выбран
 *     рукой (Tab, касание: world.lockedVybran), а наведённый клавиатурой
 *     сам (world.locked) — только пока в руке набрано: без этого над
 *     ближним стражем строка висела бы всегда;
 *   * щитки над головой — только вспышкой, когда защита сработала (блок
 *     удара, e.blocked): ответ на действие, а не надпись;
 *   * у остальных — ничего (кольцо защиты на полу, «?»/«!» тревоги — как
 *     были).
 *
 * Модуль чистый (без холста): его зовёт отрисовка
 * (src/view3d/igra/nakladka.js) и проверка tests/ui-nad-strazhem.mjs.
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: NAD_STRAZHEM.tolkoPodPricelom = false — подписи и
 * щитки у всех и всегда, как до второго круга; проверка обязана покраснеть.
 */

import { ELEMENTS } from './vendor/khimiya@1.4.1/magic.js';
import { resistList, resistWords } from './zashchity.js';
import { taskLabel } from './podgotovka.js';
import { TILE_SIZE } from './level.js';

export const NAD_STRAZHEM = { tolkoPodPricelom: true, navedenieR: 0.8 * TILE_SIZE };

/* Под прицелом или под курсором ли страж. */
export function podPricelom(world, e) {
  if (!world || !e) return false;
  const p = world.player;
  if (world.locked === e) return Boolean(world.lockedVybran) || Boolean(p && (p.stack.length > 0 || p.chargeLeft > 0));
  const t = p && p.pricel;
  return Boolean(t) && Math.hypot(t.x - e.x, t.y - e.y) <= NAD_STRAZHEM.navedenieR;
}

/*
 * Что рисовать над стражем: { tekst, colour, shchitki } — tekst одна строка
 * или null, shchitki — id стихий для щитков (пусто — не рисовать).
 */
export function podpisStrazha(world, e) {
  const net = { tekst: null, colour: '#ffffff', shchitki: [] };
  if (!e || !e.alive || (e.downed || 0) > 0) return net;
  const ids = resistList(e, ELEMENTS);
  const zadacha = taskLabel(e);
  if (!NAD_STRAZHEM.tolkoPodPricelom) {
    /* Как до второго круга: всё сразу, две строки. */
    return {
      tekst: [zadacha && zadacha.text, world.locked === e ? resistWords(ids, ELEMENTS) : null].filter(Boolean).join('\n') || null,
      colour: zadacha ? zadacha.colour : '#ffffff',
      shchitki: ids,
    };
  }
  const blok = (e.blocked || 0) > 0;
  if (!podPricelom(world, e)) return { ...net, shchitki: blok ? ids : [] };
  if (ids.length) return { tekst: resistWords(ids, ELEMENTS), colour: '#ffffff', shchitki: blok ? ids : [] };
  if (zadacha) return { tekst: zadacha.text, colour: zadacha.colour, shchitki: [] };
  return net;
}
