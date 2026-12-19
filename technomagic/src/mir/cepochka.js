/*
 * ТЕХНОМАГИЯ — мир, часть: cepochka.
 *
 * Отложенные шаги цепочки (schedule, runBeats) и разрушение предмета
 * своим веществом (shatter): бочка, ящик, стекло и их последствия.
 *
 * Перенесено дословно из src/world.js (строки 2102–2433) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 *
 * Химия мира, шаг 1 (06.10, docs/KHIMIYA.md): ветки `if (tile === X)`
 * разрушения стали таблицей POSLEDSTVIYA по виду последствия, а вид берётся
 * из материала предмета (src/khimiya/). Поведение то же: сверено
 * детерминированным прогоном по всем этажам — хеш мира и событий совпал.
 *
 * Шаг 2: огонь больше не ломает горючее сразу — он даёт тепло (progret), и
 * предмет загорается, когда тепла хватило. Всё, что раньше горело от одного
 * огня, держит порог 1 и горит, как горело; бревенчатая стена — нет.
 * Обработчики последствий переехали в src/mir/posledstviya.js.
 *
 * 26.10 (khimiya v1.1.0): shatter, progret, razrushit и последствия живут
 * в общем модуле (vendor/khimiya@1.4.1/razrushenie.js, posledstviya.js) и
 * получают мир прокладкой src/khimiya-mir.js. Здесь — очередь отложенных
 * шагов (она живёт в мире игры) и прежние имена с миром игры первым
 * параметром.
 */

import * as RAZR from '../vendor/khimiya@1.4.1/razrushenie.js';
import { naMire } from '../khimiya-mir.js';

/*
 * ОТЛОЖЕННЫЕ ШАГИ
 * =========================================================
 * Цепочка из бочки — главный ход игры: одно нажатие, три следствия.
 * Пока все три случались в одном кадре, игрок видел только результат:
 * все умерли. Причина была не видна, а значит и не читалась как своя
 * заслуга. Поэтому следствия разложены по времени и идут по очереди:
 * бочку вскрыло, вода разошлась, разряд добежал, тела задёргались.
 *
 * Очередь живёт внутри мира и умирает вместе с ним: перезапуск этажа
 * не может донести до нового мира чужой взрыв.
 */
/* Скорость, с которой разряд бежит по воде, и сколько тело дёргается,
   прежде чем упасть. Обе величины про читаемость, а не про баланс: ниже
   них цепочка снова слипается в один кадр. */
const ARC_SPEED = 900;
const STUN_TIME = 0.18;

function schedule(world, delay, run) {
  world.beats.push({ left: delay, run });
}

function runBeats(world, dt) {
  if (!world.beats.length || dt <= 0) return;

  /* Шаг может поставить следующий — он попадёт уже в новый кадр. */
  const due = [];
  world.beats = world.beats.filter((beat) => {
    beat.left -= dt;
    if (beat.left > 0) return true;
    due.push(beat);
    return false;
  });

  for (const beat of due) beat.run();
}

/* Разрушение и нагрев — правила модуля (razrushenie.js), мир — прокладкой. */
const shatter = naMire(RAZR.shatter);
const progret = naMire(RAZR.progret);
const razrushit = naMire(RAZR.razrushit);

/* Поломка для проверки: false — сгоревший мост оставляет тело в воде, как
   было до 22.10 (tests/derevnya2-bochki.mjs обязан покраснеть). */
export { MOST_POD_NOGAMI } from '../vendor/khimiya@1.4.1/razrushenie.js';
export { POSLEDSTVIYA } from '../vendor/khimiya@1.4.1/posledstviya.js';

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { ARC_SPEED, STUN_TIME, schedule, runBeats, shatter, progret, razrushit };
