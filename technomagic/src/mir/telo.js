/*
 * ТЕХНОМАГИЯ — мир, часть: telo.
 *
 * Удар тела о стену и о другое тело (slam, resolveBodyImpact), нейтральные
 * тела (жители), попадание по живому, линии взгляда и выстрела (hasSight, hasShot).
 *
 * Перенесено дословно из src/world.js (строки 431–597) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE, blocksSight, blocksShot } from '../level.js';
import { cloudsBlock, BURN_TIME, WET_TIME } from '../field.js';
import { IMPACT_LETHAL } from './konstanty.js';
/* Навык «Укрытие» (src/navyki/): на сотне куст прячет вдвое ближе. */
import { ukrytieMnozhitel } from '../navyki/model.js';
import { FLING_SPEED, tileAt } from './setka.js';
import { knockDown, resisted } from './stoikost.js';
import { killPlayer, killEnemy } from './smert.js';
import { OTLET, razbryzgat } from './krov.js';
/* Высота (06.10): взгляд на крышу и с крыши — src/mir/vysota-vzglyad.js. */
import { sightWithHeight } from './vysota-vzglyad.js';
import { dolgoGorit } from '../khimiya-mir.js';

function slam(world, body, speed) {
  if (!body.alive) return;

  const angle = Math.atan2(body.vy || 0, body.vx || 0);
  world.fx.shake = Math.max(world.fx.shake, 5);
  world.events.push({ type: 'slam', speed: Math.round(speed) });

  resolveBodyImpact(world, body, speed, angle);
}

export function resolveBodyImpact(world, body, speed, angle = 0) {
  if (!body.alive || speed < FLING_SPEED) return false;

  if (body === world.player) {
    killPlayer(world, angle, 'wall');
    return true;
  }

  const lethalAt = body.brittle > 0 ? 180 : IMPACT_LETHAL;
  if (speed < lethalAt && world.enemies.includes(body)) {
    /* Сильный удар без смерти — несколько капель (krov.js). */
    razbryzgat(world, body.x, body.y, angle, 150, body);
    knockDown(world, body, angle);
    return true;
  }

  if (world.enemies.includes(body)) {
    killEnemy(world, body, angle, 'slam',
      { by: 'player', weapon: 'wall', elements: [] });
    return true;
  }

  if (world.civilians.includes(body) || body === world.hostage) {
    if (speed < lethalAt) {
      body.downed = Number.POSITIVE_INFINITY;
      body.state = 'down';
      world.events.push({ type: 'neutral-knock', kind: body.kind, x: body.x, y: body.y });
    } else {
      killNeutral(world, body, angle, 'slam');
    }
    return true;
  }

  return false;
}

function killNeutral(world, body, angle, cause) {
  if (!body.alive) return;
  body.alive = false;
  body.downed = 0;
  body.unconscious = false;
  /* Отлёт от удара, как у стража (smert.js); кровь — по направлению удара. */
  const letel = Math.hypot(body.vx || 0, body.vy || 0) >= FLING_SPEED;
  const tolchok = letel ? 0 : (OTLET[cause] ?? OTLET.default);
  razbryzgat(world, body.x, body.y, angle, cause === 'slam' ? 240 : 190, body);
  world.corpses.push({
    x: body.x, y: body.y, angle: body.angle || angle, kind: body.kind,
    twitch: 0, fall: 0.34, sheet: body.kind, lean: 0,
    vx: (body.vx || 0) + Math.cos(angle) * tolchok, vy: (body.vy || 0) + Math.sin(angle) * tolchok,
    otlet: tolchok > 0, shove: 0, alive: false,
  });
  world.events.push({
    type: 'neutral-death', kind: body.kind, cause, x: body.x, y: body.y,
    /* Кто именно — для кармы (src/karma.js): у жителя «Башни» есть имя. */
    id: body.resident ? body.resident.id : null,
  });
}

function neutralBodies(world) {
  return [...world.civilians, ...(world.hostage ? [world.hostage] : [])];
}

function livingBodies(world) {
  return [...world.enemies, ...neutralBodies(world)].filter((body) => body.alive);
}

function hitNeutral(world, body, angle, cause, source = {}) {
  const traits = source.traits || {};
  const single = source.elements?.length === 1;
  if (traits.gust && single) {
    body.vx = (body.vx || 0) + Math.cos(angle) * 460;
    body.vy = (body.vy || 0) + Math.sin(angle) * 460;
    body.shove = Math.max(body.shove || 0, 0.45);
    world.events.push({ type: 'gust', x: body.x, y: body.y });
    return;
  }
  if (traits.freeze) {
    body.brittle = 3;
    body.downed = Number.POSITIVE_INFINITY;
    body.state = 'down';
    world.events.push({ type: 'frozen', x: body.x, y: body.y });
    return;
  }
  if (traits.wet && single) {
    body.wet = WET_TIME;
    world.events.push({ type: 'soaked', kind: body.kind });
    return;
  }
  if (traits.burn && single) {
    body.burning = BURN_TIME * dolgoGorit(body);
    world.events.push({ type: 'ignite', player: false });
    return;
  }
  /* На этаже с дозором житель от одиночной стихии засыпает, как страж
     (killEnemy: «одиночная стихия вырубает, а не убивает»), — иначе
     свидетеля нельзя было бы остановить, не убив. Старые этажи — как
     были: там одиночная молния жителя убивает. */
  if (world.trevoga && single) {
    body.downed = Number.POSITIVE_INFINITY;
    body.state = 'down';
    body.asleep = true;
    world.events.push({ type: 'neutral-sleep', kind: body.kind, x: body.x, y: body.y });
    return;
  }
  killNeutral(world, body, angle, cause);
}

function hitLivingBody(world, body, angle, cause, source = {}) {
  if (world.enemies.includes(body)) {
    if (!resisted(world, body, angle, { elements: source.elements })) {
      killEnemy(world, body, angle, cause, source);
    }
  } else {
    hitNeutral(world, body, angle, cause, source);
  }
}

/*
 * Прямая видимость по клеткам (DDA). Стекло намеренно не мешает: сквозь
 * витрину враг вас увидит, и это единственная подсказка, что она там есть.
 */
/*
 * КУСТ (деревня, 06.10). Присевший в кусте спрятан: увидеть его можно
 * только вплотную, с соседней клетки. Стоящий торчит из куста и виден, как
 * на открытом месте. Правило на точке героя — та же уловка, что у высоты
 * (vysota-vzglyad.js, eyeAt): зрение МГС передаёт числа, а не тело, и
 * взгляд на героя идёт в его же x, y. Из куста герой видит наружу (aim.js
 * смотрит от героя — точка `a`): прятаться значит смотреть и не быть
 * видимым. Поломка для проверки: KUST_PRYACHET.on = false — присевший в
 * кусте виден, tests/derevnya.mjs обязан покраснеть.
 */
export const KUST_PRYACHET = { on: true, vplotnuyu: 1.5 * TILE_SIZE };
function spryatanVKuste(world, ax, ay, bx, by) {
  const p = world.player;
  if (!KUST_PRYACHET.on || !p || !p.crouch || bx !== p.x || by !== p.y) return false;
  if (tileAt(world, bx, by) !== TILE.KUST) return false;
  return Math.hypot(bx - ax, by - ay) > KUST_PRYACHET.vplotnuyu / ukrytieMnozhitel(world);
}

export function hasSight(world, ax, ay, bx, by) {
  if (spryatanVKuste(world, ax, ay, bx, by)) return false;
  /* Кто-то из двоих выше пола (этаж с высотой) — отрезок в пространстве;
     оба на полу — прежний обход клеток, без единой перемены. */
  const high = sightWithHeight(world, ax, ay, bx, by);
  if (high === false) return false;
  if (high === null) {
    const dx = bx - ax;
    const dy = by - ay;
    const steps = Math.ceil(Math.hypot(dx, dy) / (TILE_SIZE * 0.4));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (blocksSight(tileAt(world, ax + dx * t, ay + dy * t))) return false;
    }
  }

  /*
   * Пар и пыль прячут всех одинаково — и врагов от игрока тоже. Одна
   * дверь на всё зрение: конус врага, наводка, выдох и вспышка ходят
   * через неё же, поэтому «за паром не видно» не приходится помнить в
   * пяти местах, и своим же паром можно ослепить себя.
   */
  return !cloudsBlock(world, ax, ay, bx, by);
}

/*
 * Видно — не значит попадёшь. Мебель низкая: взгляд идёт поверх, снаряд
 * вязнет. Без отдельной проверки колдун за столом всю попытку целится в
 * игрока и расстреливает стол, потому что «видит» его прекрасно, — и это
 * не хитрость, а тупик, из которого он сам не выходит.
 */
export function hasShot(world, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;

  /*
   * Шаг тот же, что у снаряда, и это не мелочь. Проверка шагала вдвое
   * крупнее полёта и потому не замечала углов, которые снаряд задевал:
   * «выстрел свободен» — а он гибнет о скамью. Бот на этом выпустил
   * полторы тысячи зарядов в один и тот же угол, стоя в трёх шагах от
   * цели, и не понял почему. Живой бы решил, что игра сломана.
   */
  const steps = Math.ceil(Math.hypot(dx, dy) / 6);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (blocksShot(tileAt(world, ax + dx * t, ay + dy * t))) return false;
  }
  return true;
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { slam, killNeutral, livingBodies, hitLivingBody };
