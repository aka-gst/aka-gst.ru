/*
 * ТЕХНОМАГИЯ — мир, часть: stoikost.
 *
 * Стойкость и свидетели: кто заметил падение, защиты врага (resistList,
 * resists, resisted), страх видевших (witnessHurt) и сбитие с ног (knockDown).
 *
 * Перенесено дословно из src/world.js (строки 1110–1268) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { colourOf } from '../vendor/khimiya@1.4.1/magic.js';
/* Зрение и тревога МГС — общий модуль stels-ii (src/vendor/). Работают только на
   этажах с флагом `watchful`; остальные этажи их не видят вовсе. */
import { sightMul } from '../vendor/stels-ii@1.0.0/alarm.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
/* Свет МГС (light.js дословно) и наши источники — только на этаже, который
   назвал свои лампы («Башня»); остальные этажи света не получают вовсе. */
import { seen as litTarget } from '../vospriyatie/svet.js';
import { learnFear, cloakContact } from '../podgotovka.js';
import { DOWN_TIME } from './konstanty.js';
import { hasSight } from './telo.js';
import { pop, spark } from './zvuk-chasticy.js';
import { openExit } from './smert.js';

/*
 * Стойкость. Не здоровье и не щит с зарядами: враг просто не берётся
 * своей же стихией. Огнём по огненному — он её отобьёт, хоть одной, хоть
 * тремя подряд; нужен любой другой цвет, и в смешанной очереди хватает
 * одного чужого.
 *
 * Через эту дверь проходят все смертельные пути — удар, чужая порча,
 * форма демона, — иначе правило однажды забыли бы в одном из них.
 */
/*
 * Кто заметил смерть.
 *
 * Видел — если живой смотрит в ту сторону и между ними нет стены. Слышал —
 * если он ближе, чем падает тело. Второе намеренно куда короче первого:
 * иначе «тихо» не существовало бы, а на маленьком этаже слышно было бы
 * всё и всегда.
 */
const WITNESS_SIGHT = 300;
const WITNESS_HEAR = 130;

/* Один страж и одно тело: заметил ли он, что тело упало. Вынесено из
   witnessed() 04.10, чтобы тот же ответ брал и страх (witnessHurt ниже):
   «увидел, как своего свалили огнём» и «заметил смерть» — один вопрос. */
function sawFall(world, enemy, victim) {
  if (!enemy.alive || enemy === victim) return false;

  const dist = Math.hypot(enemy.x - victim.x, enemy.y - victim.y);
  if (dist < WITNESS_HEAR) return true;
  if (world.trevoga) {
    /* На этаже с дозором «видел» значит то же, что для игрока: конус
       МГС, а не круг в триста пикселей. Прежняя проверка смотрела во
       все стороны сразу — страж спиной к убийству «видел» его. Лежачий
       и оглушённый не видит ничего. */
    return !(enemy.downed > 0)
      && canSee(world, enemy, litTarget(world, victim), sightMul(world.trevoga));
  }
  return dist < WITNESS_SIGHT && hasSight(world, enemy.x, enemy.y, victim.x, victim.y);
}

function witnessed(world, victim) {
  return Boolean(witnessOf(world, victim));
}

/* Кто из стражей видел падение (первый). */
function witnessOf(world, victim) {
  for (const enemy of world.enemies) {
    if (sawFall(world, enemy, victim)) return enemy;
  }

  return null;
}

/*
 * ЗАЩИТЫ ВРАГА (отзыв Сергея 04.10, п.18: «непонятно, какие заклинания
 * против каких противников: показывать защиты»).
 *
 * До 05.10 здесь была выучка: свалил своего огнём у них на глазах —
 * через секунду огонь их больше не брал. Сергей, 05.10: «как он через
 * секунду не боится огня? Так могут только спец-маги, или если он
 * сбегает за спец-защитой». Выучку убрали. Защита теперь бывает двух
 * видов, и обе — вещь, а не знание:
 *   resist   своя стихия с рождения (щит носителя, цвет заклинателя) —
 *            «спец-маги», как было, строкой;
 *   gear     снаряжение: мокрый плащ со склада (src/podgotovka.js),
 *            ['fire'], пока плащ мокрый. Высох — защиты нет.
 * Что видевшие поняли — не защита, а поведение: обходят огонь, тушат,
 * бегут за плащом (enemy.fearOf, enemy.task — podgotovka.js).
 * Полный список для экрана — resistList(enemy); src/zashchity.js читает
 * те же поля, кольцо и щиток над головой появляются без правки отрисовки.
 *
 * Правило одно: удар не проходит, если ВСЕ стихии удара в защите.
 * Огнеупорного берёт ПАР (огонь+вода): вода не в защите.
 */
export function resistList(enemy) {
  const out = [];
  if (enemy.resist) out.push(enemy.resist);
  for (const element of enemy.gear || []) if (!out.includes(element)) out.push(element);
  return out;
}

export function resists(enemy, elements) {
  if (!enemy.resist && !(enemy.gear && enemy.gear.length)) return false;
  if (!elements || !elements.length) return false; /* железо стойкость не разбирает */
  const list = resistList(enemy);
  return elements.every((element) => list.includes(element));
}

export function resisted(world, enemy, angle, source = {}) {
  if (!resists(enemy, source.elements)) return false;

  enemy.hitFlash = 0.12;
  enemy.blocked = 0.3;
  pop(world, enemy.x, enemy.y, 15, '255,255,255');
  /* Стихия в событии — та, что ударила и не прошла. Держал плащ, а не
     своя стихия, — событие говорит это (`gear`), и удар плащ сушит. */
  const element = source.elements[0];
  const byGear = !(enemy.resist && source.elements.every((e) => e === enemy.resist));
  spark(world, enemy.x, enemy.y, angle + Math.PI, 1.4, 8, colourOf(element), 160);
  if (byGear) cloakContact(world, enemy);
  world.events.push({ type: 'resist', element, gear: byGear, kind: enemy.kind });
  return true;
}

/*
 * ВИДЕЛИ, ЧТО ТВОРИТСЯ СО СВОИМИ (05.10). Стража стихией жгут, валят
 * или бьют током в луже — и это ВИДЕЛИ другие (sawFall: тот же конус
 * МГС со светом, что у «заметил смерть», или вплотную слышал). Видевшие
 * не получают защиты — они понимают: огонь обходят на клетку, при тишине
 * тушат, а за плащом бегут на склад (podgotovka.js). Любой свой, не
 * только того же рода: горящий товарищ страшен всем.
 *
 * Флаг этажа `adaptive`, как раньше: «Башня» учит, кампания — как была.
 */
/* Сколько видевший смотрит на горящего своего, прежде чем что-то делать
   по поручению (podgotovka.js, assign): горит товарищ 0.7 с, падает —
   и только потом «за плащом» или «тушить». */
const SHOCK_TIME = 1.5;
function witnessHurt(world, victim, element) {
  if (!world.level || !world.level.adaptive || !element) return;
  let learners = 0;
  for (const other of world.enemies) {
    if (other === victim || !other.alive || other.downed > 0) continue;
    if (!sawFall(world, other, victim)) continue;
    if (learnFear(world, other, element, 'kollega', false)) learners += 1;
    if (element === 'fire') {
      other.douser = true;
      /* Поручения — не сразу: сперва досмотреть, что с товарищем (его
         падение слышно, и шум иначе сбивал бы поручение в тот же миг). */
      other.shockUntil = world.time + SHOCK_TIME;
      if (!other.cloak) other.wantsCloak = true;
    }
  }
  if (learners) world.events.push({ type: 'fear', element, learners, x: victim.x, y: victim.y });
}

/* Какой стихией этот удар страшен видевшему: огонь — огонь; ток по
   мокрому или цепь по луже — «вода под током». */
function hazardOf(enemy, cause, source = {}) {
  const elements = source.elements || [];
  if (cause === 'fire' || elements.includes('fire') || enemy.burning > 0) return 'fire';
  if (cause === 'chain' || ((enemy.wet || 0) > 0 && source.traits && source.traits.shock)) return 'bolt';
  return null;
}

export function knockDown(world, enemy, angle, срок = DOWN_TIME) {
  enemy.unconscious = Boolean(world.operation);
  enemy.downed = enemy.unconscious ? Number.POSITIVE_INFINITY : срок;
  enemy.state = 'down';
  enemy.vx += Math.cos(angle) * 260;
  enemy.vy += Math.sin(angle) * 260;
  enemy.hitFlash = 0.16;
  spark(world, enemy.x, enemy.y, angle, 1.2, 9, '#ffffff', 150);
  pop(world, enemy.x, enemy.y, 14, '255,255,255');
  world.events.push({ type: 'knock' });
  /* Вырубленный считается обезвреженным — значит последний из них
     открывает выход так же, как последний убитый. */
  openExit(world);
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { WITNESS_SIGHT, witnessOf, witnessHurt, hazardOf };
