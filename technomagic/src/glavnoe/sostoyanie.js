/*
 * ТЕХНОМАГИЯ — изменяемое состояние партии (часть бывшего src/main.js).
 *
 * Всё, что раньше было верхнеуровневым `let` в main.js и нужно больше
 * чем одному файлу src/glavnoe/: импортированную привязку ES снаружи не
 * переприсвоить, поэтому живёт полем одного объекта — S.world, S.scene…
 * Порядок и начальные значения — те же, что были в main.js.
 */

import { CAMPAIGN } from '../levels.js';
import { createTrace } from '../vendor/khimiya@1.4.1/trace.js';
import { createGuide, createLadderMeter } from '../lestnica.js';
import { createNeeds } from '../nuzhda.js';
import { byTouch } from './ekran.js';
import { createTaktika } from '../vvod/taktika.js';
import { createProshe } from '../vvod/proshe.js';
import { createKrov } from '../vvod/krov.js';

function hranilishche() {
  try { return localStorage; } catch { return null; }
}

/* v2 (22.10): по умолчанию свёрнуто; прежний ключ хранил «развёрнуто» как
   вкус по умолчанию — его не читаем, чтобы не открыть всем навсегда. */
export const TREKER_KEY = 'technomagic.treker.v2';

export const S = {
  levelIndex: 0,
  custom: false,
  challenge: null,   /* чужой результат, если этаж открыт по ссылке */
  locked: null,      /* цель, за которую держится прицел на клавиатуре */
  picked: null,      /* цель, выбранная руками: тап, клик или Tab */
  pickedAt: 0,       /* когда выбрана: мышь, сдвинутая после, снимает выбор (vvod/pricel-mysh.js) */
  level: CAMPAIGN[0],
  world: null,
  score: null,
  levelCode: '',
  result: null,
  scene: 'call',          /* call → play → dead | clear, плюс pause */
  view: { x: 0, y: 0 },
  lastView: { zoom: 1, camX: 0, camY: 0 },
  toastTimer: 0,
  tomeVisible: false,
  foundTimer: 0,
  deathHold: 0,
  /* Кольцо возрождения «Башни» (src/kolco.js): запись точек и откат. На
     старых этажах null — смерть как раньше. */
  ring: null,
  attempts: 0,

  /* «Лестница»: подсказка, которая идёт за руками, и что уже ушло в
     счётчик за эту попытку. Живут попытку, пересоздаются в startLevel. */
  guide: createGuide({ touch: byTouch }),
  meter: createLadderMeter(),
  /* Советы слоя «б» в момент нужды (src/nuzhda.js): какие уже показаны. */
  needs: createNeeds(),

  /*
   * МОНЕТА (слой «б», src/vospriyatie/moneta.js). Кнопка МОНЕТА взводит
   * бросок: дальше «куда» говорит тап или клик по полю, отпущенный правый
   * стик (направление и насколько отклонён) или второе нажатие кнопки —
   * тогда туда, куда показывает пунктир. E бросает сразу: под мышь, если
   * ей целятся, иначе по прицелу на всю дальность. Живут попытку.
   */
  coinArmed: false,
  coinPoint: null,       /* куда полетит, пока взведено (точка мира) */
  coinStickUsed: false,  /* правый стик вели, пока взведено */
  coinClickHold: false,  /* клик, бросивший монету, — не удар */
  /* До какой секунды этажа строка успеха ступени не перебивается «сухим»
     выпуском (drainEvents, 'dry'). */
  successUntil: 0,

  /*
   * РАЗГОВОР И ЖУРНАЛ (слой «г», src/zhiteli.js; экранное — zhiteli-vid.js).
   * Кнопки полосы — DOM: нажатие кладёт выбор сюда, а в мир он уходит
   * намерением в следующем же кадре (buildIntent), той же дверью, что F и
   * цифры. `tracked` — какое задание ведёт стрелка у края (null — никакое);
   * взятое задание начинает вести само, сделанное перестаёт.
   */
  pendingSay: null,
  pendingLeave: false,
  /* Кнопка тюрьмы (src/glavnoe/tyurma.js) — намерением `tyurma` в кадре. */
  pendingTyurma: null,
  talkShown: '',
  golosReplika: '',
  logVisible: false,
  /* Карта открыта (src/glavnoe/karta-mira.js) — окно, игра идёт. */
  kartaVisible: false,
  /* Первое меню v2 уже пройдено в этой загрузке (src/glavnoe/menyu.js). */
  menyuProydeno: false,
  pervoeMenyu: null,
  tracked: null,
  trekerDrawn: null,
  /* Задания слева (отзыв 22.10, п.4): свёрнуты в одну строку — название
     текущего. Развёрнуты: на время после получения/смены задания
     (trekerDo, секунды) или пока игрок сам раскрыл шапкой (trekerOpen,
     помнит браузер). razgovor.js, syncTracker. */
  trekerSled: null,
  trekerDo: 0,
  trekerOpen: (() => {
    try { return localStorage.getItem(TREKER_KEY) === '1'; } catch { return false; }
  })(),

  /* Чем игрок навредил себе последний раз и когда. Экран смерти
     спрашивает об этом, чтобы не говорить «тебя убили» тому, кто убил
     себя сам: это разные события и разного тона. */
  selfHarm: null,

  /* Чем прошли эту попытку. Живёт от начала этажа до его конца. */
  trace: createTrace(),

  /* Сколько стихий было в очереди на прошлом кадре: по разнице видно, что
     одна только что легла, и её ячейку надо зажечь. */
  landed: 0,

  /* Идёт съёмка витрины. Пока не null — игра стоит, а кадр рисует сцена. */
  shooting: null,
  journalIntent: null,

  /* Тактическая пауза (src/vvod/taktika.js): время стоит, набор и прицел
     работают. Живёт попытку — startLevel и откат кольцом её снимают. */
  taktika: createTaktika(),
  /* Режим «Проще» (src/vvod/proshe.js): помнит браузер. */
  proshe: createProshe(hranilishche()),
  /* Кровь вкл/выкл (src/vvod/krov.js): помнит браузер; в «Проще» по умолчанию выкл. */
  krov: createKrov(hranilishche()),
  /* Какой ответ в разговоре выбран крестовиной геймпада. */
  talkKursor: 0,
};
