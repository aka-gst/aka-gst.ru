/*
 * ХИМИЯ МИРА — цепочки разрушения (v1.1.0; из technomagic
 * src/mir/cepochka.js: shatter, progret, razrushit — мир приходит
 * интерфейсом, src/mir.js; отложенные шаги цепочки — mir.pozzhe, их
 * очередь живёт в игре).
 *
 * Предмет ломается только своим веществом — и ломается насовсем, оставляя
 * после себя не пустоту, а последствие. В этом весь смысл: бочка не
 * «препятствие, которое убрали», а способ налить воды туда, куда сам не
 * дотянешься.
 *
 * Проверяется черта, а не стихия. Лаву и жар роднит огонь, и оба
 * вскрывают бочку; перечислять составы поимённо значило бы править этот
 * список при каждой новой смеси.
 *
 * Огонь не ломает горючее сразу — он даёт тепло (progret), и предмет
 * загорается, когда тепла хватило. Всё, что горело от одного огня, держит
 * порог 1 и горит, как горело; бревенчатая стена — нет. Что остаётся от
 * рухнувшего — posledstviya.js.
 */

import { chtoOstayotsya } from './pravila-slabosti.js';
import { FLARE } from './pole.js';
import { zapis, sohranit, sbrosit, pervyyUdar } from './kletki.js';
import {
  shipit, nagret, teploUdara, stoitGorya, sgoretSrazu,
} from './pravila-ogon.js';
import { zaryadit, kolyotsya } from './pravila-sreda.js';
import { brokenBy } from './mir.js';
import { POSLEDSTVIYA } from './posledstviya.js';

/*
 * Вещество попало в клетку: сломать, поджечь теплом, зашипеть мокрым,
 * расколоть лёд. Ответ: true — предмет рухнул (снаряд летит дальше).
 */
export function shatter(mir, at, substance) {
  if (at < 0 || at >= mir.pole.vid.length) return false;

  const tile = mir.vidKletki(at);
  const T = mir.kletka;
  /* Разряд оставляет на проводящем предмете искры — и на том, который
     от него не ломается (железная дверь): видно, что ток прошёл. */
  if (substance && substance.traits.shock && mir.khim && mir.predmet(tile)) {
    const z = zapis(mir, at);
    if (zaryadit(z, substance.traits)) sohranit(mir, at, z);
  }
  /* Лёд колется ударом и током — даже то, что удар обычно не берёт
     (pravila-sreda.js, kolyotsya; разбор Noita). */
  const ledyanoe = Boolean(substance && mir.khim && mir.predmet(tile)
    && mir.khim.led[at] > 0 && !(mir.pole.derzhit && mir.pole.derzhit[at] > 0)
    && kolyotsya(zapis(mir, at), substance.traits));
  if (ledyanoe) {
    mir.sobytie({ type: 'raskololsya', x: ((at % mir.w) + 0.5) * T, y: (((at / mir.w) | 0) + 0.5) * T });
    return razrushit(mir, at, substance, null, 0);
  }
  if (!substance || !brokenBy(mir, tile, substance.traits)) return false;

  const x = ((at % mir.w) + 0.5) * T;
  const y = (((at / mir.w) | 0) + 0.5) * T;

  /*
   * Мокрое дерево не занимается — и проверить это надо до того, как
   * клетка обнулится: первая попытка стояла ниже и возвращала на место
   * уже стёртое, то есть чинила следствие.
   *
   * Это единственное, что вода умеет делать с предметами, и ради него её
   * и льют заранее: намочил копну — и чужой огонь по ней не пойдёт.
   * Удар и разряд мокрому дереву по-прежнему не помеха: вода тушит, а не
   * укрепляет.
   */
  /*
   * Задержка на повторное срабатывание — и проверять её надо здесь, до
   * того как клетка обнулится. Нужна она тому, что переживает удар: целый
   * щиток снаряд задевает на каждом шаге полёта, и питание щёлкало восемь
   * раз туда-обратно за один выстрел. Чётное число щелчков возвращало всё
   * на место, и взлом выглядел неработающим.
   */
  if (mir.pole.derzhit && mir.pole.derzhit[at] > 0) return false;

  /* Мокрое шипит и не занимается (pravila-ogon.js, shipit). */
  const zap = zapis(mir, at);
  if (shipit(zap, substance.traits)) {
    sohranit(mir, at, zap);
    mir.oblako(x, y, T * 0.8, 'steam');
    mir.sobytie({ type: 'doused', x, y });
    return false;
  }

  /*
   * Если этот предмет берёт из всего состава ТОЛЬКО жар — решает тепло, а
   * не удар: предмет нагревается и загорается, когда тепла хватило.
   * Всё, что горело от одного огня, держит порог 1 и загорается так же
   * сразу; бревенчатой стене одного огня мало.
   * Если берёт и чем-то ещё (удар, ток, ветер) — ломается, как ломался.
   */
  const t = substance.traits;
  if (t.burn && mir.slabosti(tile).every((cherta) => cherta === 'burn' || !t[cherta])) {
    if (!pervyyUdar(mir, at)) return false;
    return progret(mir, at, teploUdara(t), substance, { mokroeNePomeha: Boolean(t.shock || t.crush) });
  }

  return razrushit(mir, at, substance, null, zap.toplivo);
}

/*
 * Нагреть предмет на клетке — огнём, пламенем соседа, жаром горящего рядом.
 * Ответ как у shatter: true — предмет рухнул (снаряд летит дальше).
 *
 * Тонкое, загоревшись, рушится сразу и догорает на полу столько, сколько в
 * нём было топлива; массивное загорается стоя — дальше его ведёт шаг химии
 * (zhizn.js).
 */
export function progret(mir, at, kolichestvo, substance = FLARE, opts = {}) {
  if (at < 0 || at >= mir.pole.vid.length) return false;
  if (!mir.predmet(mir.vidKletki(at))) return false;
  const T = mir.kletka;
  const p = zapis(mir, at);
  const chto = nagret(p, kolichestvo, opts);
  const x = ((at % mir.w) + 0.5) * T;
  const y = (((at / mir.w) | 0) + 0.5) * T;
  if (chto === 'par') {
    /* Мокрое от жара соседа шипит — как от огня (shipit): видно и слышно,
       почему намоченная копна не занялась. Горящий пол (zhizn.js,
       pozharGreet) сушит тихо — иначе облако на каждый кадр. */
    sohranit(mir, at, p);
    if (opts.tiho) return false;
    mir.oblako(x, y, T * 0.8, 'steam');
    mir.sobytie({ type: 'doused', x, y });
    return false;
  }
  if (chto !== 'vspyhnul') {
    sohranit(mir, at, p);
    return false;
  }
  if (stoitGorya(p.material)) {
    sohranit(mir, at, p);
    mir.iskry(x, y, 0, 3.2, 10, '#ffb347', 150);
    mir.shum(x, y, 160, 'vspyhnul');
    mir.sobytie({ type: 'vspyhnul', x, y });
    return false;
  }
  const naPolu = sgoretSrazu(p);
  return razrushit(mir, at, substance.traits.burn ? substance : FLARE, null, naPolu);
}

/*
 * Разрушить предмет на клетке: клетка в пол, последствие по виду.
 * `vid` — вид последствия, если его решили заранее (рухнувшее от огня
 * массивное оставляет то, что оставляет его материал); иначе — по составу.
 * `toplivo` — сколько секунд догорит пламя на полу, если вид — пламя.
 */
export function razrushit(mir, at, substance, vid = null, toplivo = null) {
  const tile = mir.vidKletki(at);
  const T = mir.kletka;
  const x = ((at % mir.w) + 0.5) * T;
  const y = (((at / mir.w) | 0) + 0.5) * T;
  /*
   * Что останется — решает материал, и решается это до того, как клетка
   * обнулится: потом спросить будет не у кого. Раньше здесь стояла
   * лестница `if (tile === X)` на каждый предмет, и новый предмет означал
   * новую ступень; теперь предмет говорит, из чего он, а вид последствия —
   * его свойство.
   */
  const predmet = mir.predmet(tile);
  if (!vid) vid = chtoOstayotsya(predmet, substance.traits);
  const posledstvie = POSLEDSTVIYA[vid];
  /* Вид, которому нет обработчика, — наша ошибка в данных, а не тихий
     пустой пол: предмет исчез бы без звука, и никто бы не узнал почему. */
  if (!posledstvie) throw new Error(`химия: у предмета ${predmet.imya} последствие «${vid}», а обработчика нет`);

  mir.zadatVidKletki(at, podPredmetom(mir, at, predmet));
  mir.tryaska(5);
  /* Предмета больше нет — его тепло, заряд и степень уходят с ним. */
  sbrosit(mir, at);

  /* Мир изменился — и известно, сколькими руками. Счётчику «Лестницы»
     это нужно, чтобы отличить «двойное изменило мир» от «двойное
     выпущено»: второе бывает и в стену. */
  mir.sobytie({
    type: 'altered', kind: vid === 'pitanie' ? 'panel' : 'tile', tile,
    charges: mir.ruk(),
    /* Место — для свидетелей «Башни»: сожжённое на глазах доносится. */
    x, y,
  });

  posledstvie({
    mir, at, x, y, tile, substance, predmet,
    toplivo: toplivo === null ? predmet.material.toplivo : toplivo,
  });
  /* Мост над водой сгорел под стоявшим — его выносит на берег мокрым, как
     с растаявшего льда. Без этого тело оставалось стоять в клетке глубокой
     воды, которая держит тело, и не могло сделать ни шагу (отзыв 22.10
     п.22: «всё сломалось»). Над обрывом — падает (у игры). */
  if (MOST_POD_NOGAMI.vynosit && predmet.pod && mir.vidKletki(at) === mir.TILE.DEEP) mir.naBereg();
  return true;
}

/* Поломка для проверки: false — сгоревший мост оставляет тело в воде, как
   было до 22.10. */
export const MOST_POD_NOGAMI = { vynosit: true };

/*
 * Что открылось на месте предмета. Почти всегда пол. Мост (поле `pod`,
 * predmety.js) висел над водой или обрывом — сгорел, и под ним снова то,
 * что было: обрыв, если он рядом (стоявший на мосту падает), иначе вода.
 * Мост поперёк реки — по бокам вода, вдоль — сам мост; поэтому смотрим
 * всех четырёх соседей.
 */
function podPredmetom(mir, at, predmet) {
  const TILE = mir.TILE;
  if (!predmet || predmet.pod !== 'pod-mostom') return TILE.FLOOR;
  const x = at % mir.w;
  const y = (at / mir.w) | 0;
  let voda = false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= mir.w || ny >= mir.h) continue;
    const n = mir.vidKletki(ny * mir.w + nx);
    /* Обрыв, а не пропасть: падает с края только обрыв. */
    if (n === TILE.OBRYV || n === TILE.PIT) return TILE.OBRYV;
    if (n === TILE.DEEP || n === TILE.FROZEN || n === TILE.MIRE) voda = true;
  }
  return voda ? TILE.DEEP : TILE.FLOOR;
}
