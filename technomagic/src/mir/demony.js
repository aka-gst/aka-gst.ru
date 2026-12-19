/*
 * ТЕХНОМАГИЯ — мир, часть: demony.
 *
 * Демоны: выпуск набранной очереди и формы заклинаний —
 * снаряд, демон, выдох (конус), луч, вспышка (nova).
 *
 * Перенесено дословно из src/world.js (строки 1538–1878) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE, blocksShot, breakable } from '../level.js';
import { tilesInCircle, tilesInCone, tilesAlongLine } from '../field.js';
import { spellOf } from '../vendor/khimiya@1.4.1/magic.js';
import { BODY, angleDelta } from './konstanty.js';
import { tileAt, tileIndex } from './setka.js';
import { livingBodies, hasSight, hitLivingBody } from './telo.js';
import { emitNoise, spark } from './zvuk-chasticy.js';
import { killPlayer } from './smert.js';
import { land } from './sled.js';
import { shatter } from './cepochka.js';
import { applySignature, discharge } from './razryad.js';
/* Высота (06.10): выпущенное с крыши летит поверх крыши и бочек. */
import { shotOver, levelOf } from './vysota.js';
/* Выдох, луч и вспышка достают и объекты (src/obekty/). */
import { udarPoObektam } from '../obekty/vzaimodeystvie.js';
/* Навыки стихий (src/navyki/): на сотне выпуск бьёт и тянется вдвое. */
import { moshchMnozhitel } from '../navyki/model.js';
/* Точка прицела (отзыв 22.10, п.13 и 19): снаряд ложится туда, куда навели. */
import { vystrelVTochku } from './pricel.js';

/* =========================================================
   ДЕМОНЫ
   =========================================================
   Набор стоит времени, и это единственная его цена: пока идёт
   набор, игрок замедлен и стек видно над головой. Всё, что
   вылетает, убивает одинаково — разной бывает только форма.
   ========================================================= */

function releaseStack(world) {
  const player = world.player;
  const spell = spellOf(player.stack);
  if (!spell) return;

  /* Длина очереди, а не число стихий в веществе: три молнии — это
     тройное заклинание, хотя вещество у него чистое. */
  spell.charges = player.stack.length;
  spell.moshch = moshchMnozhitel(world, player.stack);
  player.stack = [];
  /* Камень в посохе (деревня) — на один выпуск: выпустил — сгорел. */
  if (player.kamenV) { player.kamenV = false; world.events.push({ type: 'kamen', what: 'sgorel' }); }

  /* У луча замах: линию видно заранее, и уйти с неё успевают обе стороны. */
  if (spell.form.kind === 'beam') {
    player.windup = spell.form.windup;
    player.pending = spell;
    world.events.push({ type: 'daemon-windup', form: spell.form.id });
    return;
  }

  castForm(world, spell);
}

/*
 * Заклинание ходит по миру целиком, а не разобранным на форму и список
 * стихий: вещество нужно всем — оно решает цвет, что останется на полу и
 * кого возьмёт попадание. Разбирать его на входе значило бы собирать
 * обратно в каждой из пяти функций ниже.
 */
function castForm(world, spell) {
  const player = world.player;
  const angle = player.angle;
  const { form, substance } = spell;

  player.cooldown = form.cooldown || 0.22;
  emitNoise(world, player.x, player.y, form.noise, 'player');
  world.fx.shake = Math.max(world.fx.shake, form.kind === 'nova' ? 9 : 4.5);
  world.fx.punch = 1;
  world.events.push({
    type: 'daemon',
    form: form.id,
    elements: spell.elements,
    substance: substance.id,
    signature: spell.signature ? spell.signature.id : null,
  });

  world.casting = spell.charges || 0;
  if (form.kind === 'shot') {
    spawnDaemon(world, angle, spell);
  } else if (form.kind === 'fan') {
    for (const shift of [-form.spread, 0, form.spread]) {
      spawnDaemon(world, angle + shift, spell);
    }
  } else if (form.kind === 'cone') {
    castCone(world, spell, angle);
  } else if (form.kind === 'beam') {
    castBeam(world, spell, angle);
  } else if (form.kind === 'nova') {
    castNova(world, spell);
  }
  world.casting = 0;
}

/*
 * Откуда вылетает снаряд. Обычно — на шаг впереди, чтобы он не рождался
 * внутри собственного тела. Но если этот шаг попадает в мебель, снаряд
 * гибнет в стволе: каждый выстрел уходит в ничто, а игрок видит, что
 * стреляет, и не понимает, почему не попадает.
 *
 * Поймано прогоном: бот, встав углом к скамье, выпустил полторы тысячи
 * зарядов подряд и не убил стоящего в трёх шагах. У живого это выглядело
 * бы поломкой игры, а не мебелью.
 */
function muzzle(world, x, y, angle, z = 0) {
  const ahead = { x: x + Math.cos(angle) * 14, y: y + Math.sin(angle) * 14 };
  const tile = tileAt(world, ahead.x, ahead.y);
  if (blocksShot(tile) && !shotOver(world, tile, z)) return { x, y };
  return ahead;
}

function spawnDaemon(world, angle, spell) {
  const player = world.player;
  const { form, substance } = spell;
  const from = muzzle(world, player.x, player.y, angle, levelOf(player));
  /* Точка прицела (src/mir/pricel.js): снаряд ложится в неё и летит к ней
     и по высоте. Веер — тем же сроком: три снаряда ложатся дугой. */
  const speed = form.speed * (spell.moshch || 1);
  const v = vystrelVTochku(player.pricel, player, from, levelOf(player), speed, form.life);

  world.bullets.push({
    ...(v ? { z0: v.z0, z1: v.z1, d: v.d } : {}),
    x: from.x,
    y: from.y,
    vx: Math.cos(angle) * form.speed * (spell.moshch || 1),
    vy: Math.sin(angle) * form.speed * (spell.moshch || 1),
    from: 'player',
    weapon: 'daemon',
    ox: player.x,
    oy: player.y,
    elements: spell.elements,
    substance,
    /* Снаряд несёт форму с собой: живучесть крепкого решается в месте
       попадания, а там от заклинания остаётся только снаряд. */
    form: form.kind,
    trail: Boolean(spell.signature && spell.signature.trail),
    pierce: form.pierce || 0,
    breaks: Boolean(form.breaks),
    colour: substance.colour,
    life: v ? v.life : form.life,
    charges: spell.charges || 0,
    z: levelOf(player),
  });
}

function castCone(world, spell, angle) {
  const player = world.player;
  const { form, substance } = spell;
  const elements = spell.elements;
  const reach = form.reach * (spell.moshch || 1);

  for (const body of livingBodies(world)) {
    const dx = body.x - player.x;
    const dy = body.y - player.y;
    if (Math.hypot(dx, dy) > reach + BODY) continue;
    const toBody = Math.atan2(dy, dx);
    if (Math.abs(angleDelta(angle, toBody)) > form.arc / 2) continue;
    if (!hasSight(world, player.x, player.y, body.x, body.y)) continue;
    hitLivingBody(world, body, toBody, 'daemon',
      { by: 'player', weapon: 'daemon', elements, form: form.kind, traits: substance.traits });
  }

  world.blasts.push({
    kind: 'cone', x: player.x, y: player.y, angle,
    reach: reach, arc: form.arc,
    life: 0.2, span: 0.2, colour: substance.colour,
  });

  land(world, tilesInCone(world, player.x, player.y, angle, reach, form.arc), substance, {
    x: player.x + Math.cos(angle) * reach * 0.6,
    y: player.y + Math.sin(angle) * reach * 0.6,
    r: reach * 0.55,
  });
  udarPoObektam(world, substance, { forma: 'konus', x: player.x, y: player.y, angle, reach: reach, arc: form.arc });

  applySignature(world, spell, { x: player.x, y: player.y });
}

function castBeam(world, spell, angle) {
  const player = world.player;
  const { form, substance } = spell;
  const elements = spell.elements;
  const step = 6;
  const range = form.range * (spell.moshch || 1);
  let distance = 0;

  /* Луч идёт по шагам: так он честно останавливается о стену и по дороге
     выносит витрины, а не телепортируется в конец комнаты. */
  while (distance < range) {
    const x = player.x + Math.cos(angle) * distance;
    const y = player.y + Math.sin(angle) * distance;
    const tile = tileAt(world, x, y);

    if (breakable(tile)) {
      world.tiles[tileIndex(world, x, y)] = TILE.FLOOR;
      world.rebake = true;
      spark(world, x, y, angle, 2.2, 10, '#9be7ff', 200);
    } else if (blocksShot(tile) && !shotOver(world, tile, levelOf(player))) {
      /* Луч проходит сквозь предмет, который ему по силам, и идёт дальше. */
      if (!shatter(world, tileIndex(world, x, y), substance)) break;
    }

    for (const body of livingBodies(world)) {
      if (Math.hypot(body.x - x, body.y - y) > BODY + 2) continue;
      hitLivingBody(world, body, angle, 'daemon',
        { by: 'player', weapon: 'daemon', elements, form: form.kind, traits: substance.traits });
    }

    distance += step;
  }

  world.blasts.push({
    kind: 'beam',
    x: player.x, y: player.y,
    x2: player.x + Math.cos(angle) * distance,
    y2: player.y + Math.sin(angle) * distance,
    life: 0.26, span: 0.26, colour: substance.colour,
  });
  udarPoObektam(world, substance, { forma: 'luch', x: player.x, y: player.y, angle, dlina: distance });

  /* Полоса начинается на шаг вперёд: луч огня, кладущий пожар себе под
     ноги, наказывал бы за самую очевидную очередь из трёх одинаковых. */
  const from = 26;
  const sign = spell.signature;

  if (distance > from) {
    land(world,
      tilesAlongLine(world,
        player.x + Math.cos(angle) * from, player.y + Math.sin(angle) * from,
        player.x + Math.cos(angle) * distance, player.y + Math.sin(angle) * distance),
      substance,
      { x: player.x + Math.cos(angle) * distance, y: player.y + Math.sin(angle) * distance },
      Boolean(sign && sign.paintBeam));
  }

  /* РАЗРЯДНИК бьёт не в конце линии, а с каждого её шага: луч, идущий
     над лужей, поднимает всю лужу разом. */
  if (sign && sign.chainAlong) {
    for (let along = from; along < distance; along += TILE_SIZE) {
      discharge(world, player.x + Math.cos(angle) * along, player.y + Math.sin(angle) * along,
        substance);
    }
  }

  applySignature(world, spell, { x: player.x, y: player.y });
}

/*
 * Вспышка бьёт по кругу и не разбирает своих. В тесноте она отражается от
 * стен и достаёт того, кто её выпустил, — это не наказание, а плата за
 * кнопку паники, и в игре, где смерть стоит полсекунды, такая смерть
 * скорее смешная, чем обидная.
 */
/*
 * Вспышка. Без ветра в составе она рвёт там, где стоишь, — и в тесноте
 * достаёт своего же.
 *
 * С ветром её уносит вперёд, и это не поблажка, а следствие правила
 * «состав решает вещество». Тройной состав всегда даёт вспышку — узор
 * «три разные» другой формы не знает, — и без этого десять самых
 * интересных веществ оказывались одной и той же кнопкой паники: ГРОЗУ и
 * БУРЮ нельзя было бросить, только подорвать под ногами. Носителем стал
 * ветер, потому что он и так отвечает за дальность: чему быть унесённым,
 * видно прямо по составу, а не по заученному списку.
 */
function castNova(world, spell) {
  const player = world.player;

  if (spell.substance.traits.gust) {
    const angle = player.angle;
    world.bullets.push({
      x: muzzle(world, player.x, player.y, angle).x,
      y: muzzle(world, player.x, player.y, angle).y,
      vx: Math.cos(angle) * 430,
      vy: Math.sin(angle) * 430,
      from: 'player',
      weapon: 'daemon',
      ox: player.x,
      oy: player.y,
      elements: spell.elements,
      substance: spell.substance,
      nova: spell,
      pierce: 0,
      breaks: Boolean(spell.form.breaks),
      colour: spell.substance.colour,
      life: 0.55,
      charges: spell.charges || 0,
    });
    world.events.push({ type: 'nova-thrown' });
    return;
  }

  novaAt(world, spell, player.x, player.y, true);
}

function novaAt(world, spell, x, y, atFeet) {
  const player = world.player;
  const { form, substance } = spell;
  const elements = spell.elements;
  const radius = form.radius * (spell.moshch || 1);

  for (const body of livingBodies(world)) {
    const dx = body.x - x;
    const dy = body.y - y;
    if (Math.hypot(dx, dy) > radius) continue;
    if (!hasSight(world, x, y, body.x, body.y)) continue;
    const toBody = Math.atan2(dy, dx);
    hitLivingBody(world, body, toBody, 'daemon',
      { by: 'player', weapon: 'daemon', elements, form: form.kind, traits: substance.traits });
  }

  /*
   * Кого достало — решается до того, как вещество ляжет на пол. Иначе
   * вспышка ставит облако пара и им же закрывает себе проверку попадания:
   * брошенный в упор ТУМАН оставлял бросившего живым, потому что тот
   * оказывался за собственным паром. Свой дым не защищает от своего удара.
   */
  const caughtSelf = !atFeet && player.alive
    && Math.hypot(player.x - x, player.y - y) <= radius
    && hasSight(world, x, y, player.x, player.y);

  world.blasts.push({
    kind: 'nova', x, y,
    radius: radius, life: 0.3, span: 0.3, colour: '#ffffff', tint: substance.colour,
  });

  udarPoObektam(world, substance, { forma: 'krug', x, y, r: radius });
  land(world, tilesInCircle(world, x, y, radius), substance,
    { x, y, r: radius * 0.8 });

  applySignature(world, spell, { x, y });

  /*
   * Брошенная вспышка своих не разбирает так же, как и та, что рвётся под
   * ногами: подошёл слишком близко к месту разрыва — сам виноват. Без
   * этого «унести ветром» превращалось бы в способ обойти единственную
   * цену, которая у вспышки есть.
   */
  if (!atFeet) {
    if (caughtSelf) {
      world.events.push({ type: 'backfire' });
      killPlayer(world, Math.atan2(player.y - y, player.x - x), 'backfire');
    }
    return;
  }

  /*
   * Отражение считается по соседним клеткам, а не лучами: восемь соседей
   * вокруг той клетки, где стоишь. Четыре стены и больше — теснота, волну
   * возвращает. Коридор и дверной проём набирают четыре и шесть, угол
   * комнаты — три, и поэтому в углу вспышка безопасна.
   *
   * Считаются только стены: мебель низкая, волна идёт поверх, и смерть от
   * стола выглядела бы случайной, а не заслуженной.
   */
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  let walls = 0;

  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      const tile = (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h)
        ? TILE.WALL
        : world.tiles[ny * world.w + nx];
      if (tile === TILE.WALL) walls += 1;
    }
  }

  if (walls >= 4) {
    world.events.push({ type: 'backfire' });
    killPlayer(world, Math.random() * Math.PI * 2, 'backfire');
  }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { releaseStack, castForm, muzzle, novaAt };
