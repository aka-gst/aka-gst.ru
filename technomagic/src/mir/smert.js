/*
 * ТЕХНОМАГИЯ — мир, часть: smert.
 *
 * Живучесть и смерть: outright, killEnemy, открытие выхода (openExit), killPlayer.
 *
 * Перенесено дословно из src/world.js (строки 1269–1537) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { corpseSeen } from '../vospriyatie/reakcii.js';
import { SLEEP_TIME } from './konstanty.js';
import { TILE, TILE_SIZE } from '../level.js';
import { speak } from '../vospriyatie/tolchok.js';

/* Есть ли обрыв в 2,5 клетки по направлению толчка. */
function kraiPoHodu(world, body, angle) {
  for (let s = 0.5; s <= 2.5; s += 0.5) {
    const x = Math.floor((body.x + Math.cos(angle) * s * TILE_SIZE) / TILE_SIZE);
    const y = Math.floor((body.y + Math.sin(angle) * s * TILE_SIZE) / TILE_SIZE);
    if (x >= 0 && y >= 0 && x < world.w && y < world.h && world.tiles[y * world.w + x] === TILE.OBRYV) return true;
  }
  return false;
}
import { WET_TIME } from '../field.js';
import { raiseOperationAlarm } from './pitanie.js';
import { emitNoise, bleed, pop } from './zvuk-chasticy.js';
import { knockDown, witnessHurt, hazardOf, witnessOf } from './stoikost.js';
import { KROV, OTLET, razbryzgat, silaUdara } from './krov.js';
import { FLING_SPEED } from './setka.js';
/* Тюрьма деревни: удар стражи — арест, а не смерть (src/derevnya/tyurma.js). */
import { arestVmestoSmerti } from '../derevnya/tyurma.js';

/*
 * ЖИВУЧЕСТЬ
 * =========================================================
 * С одного удара умирают слабые. Крепкого — носителя щита — одиночная
 * стихия в лоб не берёт: он её держит и отшатывается. Это не про
 * «бить дважды», а про то, чтобы найти, чем взять; способов четыре, и
 * каждый убивает крепкого сразу.
 *
 * 1. Состояние. Мокрый под разрядом, горящий под чем угодно — по телу
 *    уже идёт то, что его добьёт, и удар только заканчивает начатое.
 * 2. Состав. Две стихии и больше — это вещество, а не искра; за него
 *    заплачено очередью, и оно того стоит.
 * 3. Дорогая форма. Луч, пробой и вспышка стоят долгого набора и бьют
 *    насквозь; требовать от них ещё и второго попадания — обесценить.
 * 4. Добивание. Оглушённый и сбитый с ног не держит ничего.
 *
 * Всё вместе и есть ответ на вопрос, ради которого крепкий и стоит на
 * этаже: можно ли убрать его одним ходом. Можно — если ход выстроен.
 */
function outright(enemy, cause, source) {
  if (cause === 'chain' || cause === 'fire' || cause === 'melee' || cause === 'obryv') return true;

  /* Состояние тела. */
  if (enemy.burning > 0) return true;
  if ((enemy.wet || 0) > 0 && source.traits && source.traits.shock) return true;

  /* Добивание. */
  if (enemy.stagger > 0 || enemy.downed > 0) return true;

  /* Состав и дорогая форма. */
  if (source.elements && source.elements.length >= 2) return true;
  if (source.form === 'beam' || source.form === 'nova') return true;

  return false;
}

export function killEnemy(world, enemy, angle, cause, source = {}) {
  if (!enemy.alive) return;

  /*
   * ВОДА МОЧИТ И ВРАГА, КАК ЖИТЕЛЯ (решение Сергея 06.10: одинаково для
   * всех). Одиночная вода по жителю ставит «мокрый» (telo.js, hitNeutral),
   * а по врагу до 06.10 только усыпляла — мокрым он не становился, и
   * «намочи и ударь током» по стражу не работало, хотя по жителю
   * работало. Теперь мокнет и страж; усыпление ниже — как было.
   */
  if (source.traits && source.traits.wet && source.elements && source.elements.length === 1) {
    enemy.wet = WET_TIME;
  }

  const лежал = (enemy.downed || 0) > 0;

  /*
   * БАЗОВЫЙ ВЕТЕР НЕ УБИВАЕТ — ОН ТОЛКАЕТ
   * -------------------------------------------------------
   * Одиночная стихия делает слабое действие плюс свойство, а сила
   * приходит от смешивания. Вода одна — не урон, а «мокрый». Ветер один —
   * не урон, а толчок.
   *
   * И толчок здесь не подарок: летящее тело уже умеет сносить соседей и
   * разбиваться о стену. То есть ветер сам никого не убивает, но
   * убивает то, куда он тебя отправил, — а это ровно тот вопрос «а если
   * смешать», ради которого одиночные стихии и делаются слабыми.
   *
   * Смешанные ветра — СМЕРЧ, БУРЯ — остаются смертельными: за состав
   * заплачено очередью.
   */
  if (source.traits && source.traits.gust
      && source.elements && source.elements.length === 1) {
    enemy.vx = (enemy.vx || 0) + Math.cos(angle) * 460;
    enemy.vy = (enemy.vy || 0) + Math.sin(angle) * 460;
    enemy.stagger = Math.max(enemy.stagger || 0, 0.45);
    enemy.shove = Math.max(enemy.shove || 0, 0.45);
    enemy.hitFlash = 0.25;
    world.fx.shake = Math.max(world.fx.shake, 3);
    world.events.push({ type: 'gust', x: enemy.x, y: enemy.y });
    /* Край по ходу толчка — страж вскрикивает (прогон 15.12: «ветер столкнул в
       ущелье, Убит! Тревога! — без предупреждения» у 3 из 5). */
    if (kraiPoHodu(world, enemy, angle)) speak(world, enemy, 'Край скалы!', 'guard', 'obryv');
    return;
  }

  /* Пар в операции — сперва предупреждение (прогон 15.12: «пар убил стража,
     я не хотел», 3 из 5 без предупреждения): первый пар — шатание и вскрик,
     насмерть — второй. Как вскрик у края от ветра. */
  if (world.operation && source.traits?.steam && cause === 'daemon' && !enemy.oshparen) {
    enemy.oshparen = true;
    enemy.stagger = Math.max(enemy.stagger || 0, 0.7);
    enemy.hitFlash = 0.3;
    speak(world, enemy, 'А-а!', 'guard', 'par');
    world.events.push({ type: 'oshparen', x: enemy.x, y: enemy.y });
    witnessHurt(world, enemy, hazardOf(enemy, cause, source));
    return;
  }

  /* В операции мороз — подготовка, а не ещё один цвет урона. Тело
     падает целым и на короткое время становится хрупким; разбивает его
     уже отдельное последствие — столкновение. Старые этажи сохраняют
     прежнюю смертельность составов. */
  if (world.operation && source.traits?.freeze && cause === 'daemon') {
    enemy.brittle = 3;
    knockDown(world, enemy, angle);
    world.events.push({ type: 'frozen', x: enemy.x, y: enemy.y });
    witnessHurt(world, enemy, hazardOf(enemy, cause, source));
    return;
  }

  /*
   * Крепкий держит удар — но только тот, который нечем было усилить.
   * Событие уходит наружу: игрок обязан понять, что промаха не было, а
   * был неподходящий удар, иначе он решит, что игра его обманула.
   */
  if ((enemy.hp || 1) > 1 && !outright(enemy, cause, source)) {
    enemy.hp -= 1;
    /* Надломленный остаётся помечен: кольцо вокруг него рвётся, и видно,
       что теперь его добьёт что угодно. */
    enemy.wasTough = true;
    enemy.stagger = Math.max(enemy.stagger || 0, 0.3);
    enemy.hitFlash = 0.3;
    enemy.vx += Math.cos(angle) * 90;
    enemy.vy += Math.sin(angle) * 90;
    world.fx.shake = Math.max(world.fx.shake, 4);
    world.events.push({ type: 'held', kind: enemy.kind });
    return;
  }

  /*
   * ОДИНОЧНАЯ СТИХИЯ ВЫРУБАЕТ, А НЕ УБИВАЕТ
   * -------------------------------------------------------
   * Тот же уговор, что и с ветром, только общий: голая стихия делает
   * слабое действие, а смерть покупается составом, формой или
   * состоянием тела. Условие здесь ровно то же `outright`, которым
   * крепкий отличает подготовленный удар от случайного, — и это не
   * совпадение: вопрос один и тот же, «выстроен ли ход».
   *
   * Условие требует РОВНО ОДНОЙ стихии, а не просто «удар не выстроен».
   * Разница не педантичная: у чужой пули и у добивания стихий нет
   * вовсе, и через `!outright` они молча становились несмертельными —
   * враг переставал убивать врага, а игрок не мог добить лежачего.
   * Отсутствие состава это не одиночный состав.
   *
   * Лежачий не бесплатен для игрока. Он просыпается, он виден
   * остальным, и он поднимает тревогу тем же способом, что и труп.
   * Значит выбор между «убить» и «вырубить» — это выбор между шумом
   * сейчас и сроком потом, а не между сложным и лёгким.
   */
  if (source.elements && source.elements.length === 1
      && !outright(enemy, cause, source)) {
    enemy.subdued = true;
    knockDown(world, enemy, angle, SLEEP_TIME);
    enemy.wasTough = true;
    world.events.push({
      type: 'sleep',
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      by: source.by || 'player',
      permanent: Boolean(enemy.unconscious),
    });
    witnessHurt(world, enemy, hazardOf(enemy, cause, source));
    return;
  }

  enemy.alive = false;
  enemy.unconscious = false;
  world.kills += 1;
  witnessHurt(world, enemy, hazardOf(enemy, cause, source));

  /*
   * Тело падает — и это слышно. Шум идёт всегда, даже когда тревоги нет:
   * услышавший пойдёт посмотреть, что упало, и это единственная плата за
   * убийство в стороне.
   */
  emitNoise(world, enemy.x, enemy.y, 140, 'body');

  /* Тревогу поднимает не смерть, а замеченная смерть. На этаже с
     дозором — и во время поиска тоже: новая смерть на глазах продлевает
     ПОИСК (МГС, disturb), а не пропадает, раз тревога уже идёт. */
  const seer = (!world.engaged || world.trevoga) ? witnessOf(world, enemy) : null;
  if (seer) {
    /* «Башня»: видевший смерть своего кричит «Убит! Тревога!» (06.10,
       п.3.10, reakcii.js) — оглушение он так не объявляет. */
    if (world.trevoga) corpseSeen(world, seer, enemy);
    raiseOperationAlarm(world, 'witness', true, enemy.x, enemy.y);
  }

  bleed(world, enemy.x, enemy.y, angle, cause === 'bullet' ? 260 : 190);
  pop(world, enemy.x, enemy.y, 16, KROV.on ? '255,20,80' : '255,230,160');
  razbryzgat(world, enemy.x, enemy.y, angle, silaUdara(cause), enemy);

  /* Отлёт от удара (krov.js): если тело уже летит (брошенное, сбитое) —
     летит как летело, свою скорость не прибавляем. */
  const letel = Math.hypot(enemy.vx || 0, enemy.vy || 0) >= FLING_SPEED;
  const tolchok = letel ? 0 : (OTLET[cause] ?? OTLET.default);

  world.corpses.push({
    x: enemy.x + Math.cos(angle) * 6,
    y: enemy.y + Math.sin(angle) * 6,
    angle: enemy.angle,
    kind: enemy.kind,
    twitch: 0.5,

    /*
     * Падение — отдельное состояние, а не мгновенная подмена фигуры
     * лежащим телом. Без него смерть выглядит как «было / стало»: маг
     * стоял, маг лежит, а что между — игрок не увидел. Из «было / стало»
     * модель правил в голове не собирается, а вся игра на ней и держится.
     *
     * Треть секунды — минимум, при котором видно, что тело валится, и
     * при котором это ещё не мешает темпу.
     */
    fall: 0.34,
    sheet: enemy.kind,
    lean: (Math.random() - 0.5) * 0.6,

    /*
     * Труп уносит с собой скорость. Именно этого просил автор: тело,
     * отлетевшее от взрыва, сносит второго — «у нас же маджика, физика и
     * веселье». Правило одно на всех, поэтому живой, отброшенный
     * ОТБОЕМ, сносит так же.
     */
    vx: (enemy.vx || 0) + Math.cos(angle) * tolchok,
    vy: (enemy.vy || 0) + Math.sin(angle) * tolchok,
    otlet: tolchok > 0,
    shove: 0.6,
    alive: false,
  });

  world.fx.hitstop = Math.max(world.fx.hitstop, 0.045);
  world.fx.flash = Math.max(world.fx.flash, 0.25);

  /*
   * Событие несёт не только факт смерти: счёту нужно знать, чьих это рук
   * дело, чем ударили и добивали ли лежачего. Считать это задним числом
   * по состоянию мира уже нельзя — тела к тому моменту одинаковы.
   */
  world.events.push({
    type: 'kill',
    /* Место смерти нужно снаружи: плату за способ показывают там, где
       способ сработал, а не в углу экрана. */
    x: enemy.x,
    y: enemy.y,
    cause,
    by: source.by || 'player',
    weapon: source.weapon || null,
    /* Добивание — это состояние жертвы, а не свойство оружия. Раньше
       им считался только удар в ближнем бою, и лежачий, добитый
       магией, шёл как обычное убийство. */
    execution: Boolean(source.execution) || лежал,
  });

  openExit(world);
}

/*
 * Выход считает ОБЕЗВРЕЖЕННЫХ, а не убитых. Иначе несмертельный проход
 * невозможен физически: вырубил всех — и заперт навсегда, потому что
 * счётчик ждёт трупов. Снаружи это выглядит не как строгость, а как
 * поломка, и человек уходит.
 *
 * Открывшийся выход больше не закрывается: проснувшийся гонится за
 * тобой к выходу, и этого напряжения достаточно. Захлопывать дверь
 * перед добежавшим — наказывать за то, что он выбрал милосердие.
 *
 * И считается ПОЛОЖЕННЫЙ ХОТЬ РАЗ, а не лежащий прямо сейчас. Разница
 * оказалась решающей, и нашлась замером: чтобы выход открылся по
 * одновременно лежащим, восьмерых надо уложить внутри одного сна, то
 * есть примерно за девять секунд. Обход восьмерых стоит около двух
 * секунд на каждого — шестнадцать. Несмертельный проход был не трудным,
 * а невозможным, и снаружи это читается как поломка, а не как строгость.
 *
 * Теперь срок сна назначает не проходимость, а опасность: выход
 * откроется, но проснувшиеся пойдут за тобой. Оба исхода остаются в
 * ходу, и цена милосердия — не запертая дверь, а погоня.
 */
export function openExit(world) {
  if (world.exitOpen) return;
  let обезврежено = 0;
  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.subdued) обезврежено += 1;
  }
  if (обезврежено < world.total) return;
  world.exitOpen = true;
  world.events.push({ type: 'cleared' });
}

/*
 * Причина смерти едет в событии. Не для экрана — для счётчика «Лестницы»:
 * «умер» без причины не отличает «не понял, что огонь жжёт» от «не успел
 * увернуться», а чинить их приходится в разных местах.
 */
/* Кто убил (прогон pD 16.12: «убили, не понял чем»): для выстрела, удара и
   тела — живой страж, откуда пришёл удар (против angle), ближе 14 клеток. */
const OTKUDA = { shot: 1, melee: 1, body: 1 };
function ktoUbil(world, angle, cause) {
  if (!OTKUDA[cause] || !Number.isFinite(angle)) return null;
  const p = world.player, ux = -Math.cos(angle), uy = -Math.sin(angle);
  let best = null, bs = -Infinity;
  for (const e of world.enemies || []) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > 14 * TILE_SIZE || d < 1) continue;
    const s = (dx * ux + dy * uy) / d - d / (14 * TILE_SIZE);
    if (s > bs) { bs = s; best = e; }
  }
  return best ? { x: best.x, y: best.y } : null;
}

export function killPlayer(world, angle, cause = 'unknown') {
  const player = world.player;
  if (!player.alive || world.state !== 'play') return;
  if (arestVmestoSmerti(world, angle, cause)) return;
  player.alive = false;
  world.state = 'dead';
  world.deathCause = cause;
  world.ubiyca = ktoUbil(world, angle, cause);
  bleed(world, player.x, player.y, angle, 240);
  razbryzgat(world, player.x, player.y, angle, 240, player);
  world.fx.hitstop = Math.max(world.fx.hitstop, 0.16);
  world.fx.shake = 11;
  world.events.push({ type: 'death', cause });
}
