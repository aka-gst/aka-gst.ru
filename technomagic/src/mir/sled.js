/*
 * ТЕХНОМАГИЯ — мир, часть: sled.
 *
 * След вещества: лужи, пожар, лёд, ров, падение в воду и берег,
 * попадание по свече (hitWorldProp).
 *
 * Перенесено дословно из src/world.js (строки 1879–2101) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE, blocksMove, moatAfter } from '../level.js';
import { GROUND, FIXED_GROUND, paint, tilesInCircle, addCloud, SPILL, WET_TIME } from '../field.js';
/* Свет МГС (light.js дословно) и наши источники — только на этаже, который
   назвал свои лампы («Башня»); остальные этажи света не получают вовсе. */
import { lampsTouched } from '../vospriyatie/svet.js';
import { tileIndex, tileAt } from './setka.js';
import { creditConsequence } from './pitanie.js';
/* Лимит созданного по договору (этап 18): N+1-й мост — старый тает. */
import { zapisatSozdannoe } from './sozdannoe.js';
import { emitNoise, spark } from './zvuk-chasticy.js';
import { shatter, progret } from './cepochka.js';
import { razdutPozhar } from './veter.js';
import { discharge } from './razryad.js';
/* Навык «Алхимия» (src/navyki/): пар от реакций крупнее. */
import { alhimiyaMnozhitel } from '../navyki/model.js';
/* Пломбы «Облмагсбыта» (вор, src/vor/plomby.js): огонь плавит, мороз — хрупкая, ток — сорвана. */
import { plombyTouched } from '../vor/plomby.js';
/* Прошлые «я» (этап 14): что легло от героя — в запись прохождения. */
import { zapisatPadenie } from '../derevnya2/prizrak-zapis.js';
/* Жила пустого дома (деревня v2, этап 6 ч.2): разряд по ней — счётчик встаёт. */
import { mestaTouched } from '../derevnya2/mesta.js';

/* =========================================================
   СЛЕД ВЕЩЕСТВА
   =========================================================
   Заклинание не заканчивается попаданием. Всё, что вещество
   умеет после — лужа, пожар, лёд, пар, разряд по воде, —
   собрано здесь, а сами правила встречи живут в field.js.
   ========================================================= */

/*
 * Вещество ложится на пол там, где форма закончилась. Точку даёт форма,
 * потому что только она знает, где закончилась: снаряд — где упал, выдох —
 * по всему конусу, луч — вдоль линии.
 */
function land(world, tiles, substance, at, force = false) {
  zapisatPadenie(world, tiles, substance, at);
  const touched = new Set(tiles);
  if (substance.traits.burn) {
    for (const prop of world.props) {
      if (prop.kind !== 'candle' || prop.lit) continue;
      if (!touched.has(tileIndex(world, prop.x, prop.y))) continue;
      prop.lit = true;
      if (world.operation) world.operation.candleLesson = true;
      world.events.push({ type: 'candle-lit', x: prop.x, y: prop.y });
      creditConsequence(world, 'candle', prop.x, prop.y);
    }
  }

  /* Сперва предметы: бочка обязана вскрыться до того, как на её клетку
     ляжет вещество, иначе вода разольётся под целой бочкой. */
  for (const idx of tiles) shatter(world, idx, substance);

  /* Лампа на стене отвечает веществу так же, как свеча: вода гасит,
     огонь зажигает, молния бьёт (src/vospriyatie/svet.js). */
  lampsTouched(world, touched, substance, emitNoise);
  plombyTouched(world, touched, substance);
  mestaTouched(world, touched, substance);

  layDown(world, tiles, substance, at, force);
  if (substance.traits.shock && at) discharge(world, at.x, at.y, substance);
  /* Ветер раздувает пожар по ветру (src/mir/veter.js). Дует герой. */
  if (world.player) {
    razdutPozhar(world, tiles, substance.traits, world.player.x, world.player.y, {
      polozhit: (w, kletki, sub) => layDown(w, kletki, sub, null, true),
      progret,
    });
  }
}

/*
 * Вещество ложится на клетки: сперва отвечает ров, потом пол. Одна дверь
 * для всего, что кладёт вещество, — плевка, выдоха, луча, горящей копны и
 * следа сигнатуры, — иначе лёд на рву таял бы от пожара соломы, но не от
 * пожара скамьи, и игрок справедливо решил бы, что мир врёт.
 */
/* Ведро воды из рук стража (src/podgotovka.js): то же вещество, что
   разливает бочка (SPILL), и та же дверь, что у заклинания, — огонь
   гаснет по таблице встреч (field.js, meet), событие `doused` уходит
   так же. Своего правила тушения у стражи нет. */
export function splashWater(world, x, y, r) {
  layDown(world, tilesInCircle(world, x, y, r), SPILL, { x, y, r });
}

/*
 * Вода гасит очаг целиком (11.12, Рот, волна 15: «вода гасит только часть
 * огня — 2 клетки из 9, читается как промах»). Залп, задевший огонь, гасит и
 * весь связный с ним пожар по соседству — до OCHAG.max клеток за залп: костёр
 * у фонаря гаснет с одного залпа, большой лесной пожар — за 2–3. Гаснет
 * только огонь на полу; мокрым клетка не становится (лужи не прибавляется).
 * OCHAG.on = false — как было: гасло лишь то, куда легла вода.
 */
export const OCHAG = { on: true, max: 12 };
function zalitOchag(world, tiles) {
  const { w, h } = world;
  const g = world.ground;
  const ochered = [];
  const byl = new Set();
  for (const idx of tiles) {
    for (const d of [0, 1, -1, w, -w]) {
      const j = idx + d;
      if (j >= 0 && j < g.length && !byl.has(j)) { byl.add(j); ochered.push(j); }
    }
  }
  let pogaslo = 0;
  while (ochered.length && pogaslo < OCHAG.max) {
    const i = ochered.shift();
    if (g[i] !== GROUND.FIRE) continue;
    g[i] = GROUND.NONE; world.groundLife[i] = 0; world.groundAge[i] = 0;
    pogaslo += 1;
    const x = i % w, y = Math.floor(i / w);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!byl.has(j)) { byl.add(j); ochered.push(j); }
    }
  }
  return pogaslo;
}

function layDown(world, tiles, substance, at, force = false) {
  const moat = reshapeMoat(world, tiles, substance);
  const rastayalo = zapisatSozdannoe(world, moat.changed);
  /* Клетка, которую вещество только что превратило из рва в мост, своего
     поверх не получает: лава в воде застывает, а не горит дальше на
     камне, который сама же и сделала. Лёд и брод получили свой пол уже. */
  const rest = moat.changed.size ? tiles.filter((idx) => !moat.changed.has(idx)) : tiles;
  const result = paint(world, rest, substance, at, force);
  /* Тела над растаявшим льдом — уже после того, как легло вещество:
     иначе «ближайший несгоревший край» выбирался бы до пожара, который
     через миг ляжет ровно туда. */
  if (moat.thawed || rastayalo) plunge(world);
  if (result && result.doused && OCHAG.on && substance.traits.douse) result.doused += zalitOchag(world, tiles);
  if (result && result.doused) {
    /* Пар — только для вида (11.12, волна 13): src/view3d/scena/zaklinaniya.js. */
    if (at) (world.fxPar || (world.fxPar = [])).push({ x: at.x, y: at.y, t0: world.time || 0, sila: Math.min(3, 1 + (Number(result.doused) || 1) / 4) });
    world.events.push({
      type: 'doused', x: at ? at.x : null, y: at ? at.y : null, fire: result.doused,
    });
    world.events.push({ type: 'altered', kind: 'doused', charges: world.casting || 0 });
  }
}

/*
 * РОВ
 * =========================================================
 * Что делает вещество с самим рвом — таблица в level.js (moatAfter).
 * Здесь последствия: шум, пар и тела, оказавшиеся над водой.
 *
 * Лава в воде — самое громкое, что умеет двойное: камень встаёт сразу и
 * навсегда, но пар бьёт столбом на весь двор, и шипение слышат все, кто
 * рядом. Лёд и грязь тихие — за то лёд и тает, а грязь вязнет.
 */
const STONE_HISS = 420;

function reshapeMoat(world, tiles, substance) {
  const changed = [];

  for (const idx of tiles) {
    if (idx < 0 || idx >= world.tiles.length) continue;
    const next = moatAfter(world.tiles[idx], substance);
    if (next === null) continue;

    world.tiles[idx] = next;
    const fixed = FIXED_GROUND[next];
    world.ground[idx] = fixed === undefined ? GROUND.NONE : fixed;
    world.groundLife[idx] = fixed === undefined ? 0 : Number.POSITIVE_INFINITY;
    world.groundAge[idx] = 0;
    changed.push(idx);
  }

  if (!changed.length) return { changed: new Set(), thawed: false };
  world.rebake = true;

  let sx = 0;
  let sy = 0;
  for (const idx of changed) {
    sx += ((idx % world.w) + 0.5) * TILE_SIZE;
    sy += (((idx / world.w) | 0) + 0.5) * TILE_SIZE;
  }
  const x = sx / changed.length;
  const y = sy / changed.length;
  const to = world.tiles[changed[0]];
  const kind = to === TILE.FROZEN ? 'ice' : to === TILE.MIRE ? 'mud'
    : to === TILE.STONE ? 'stone' : 'thaw';
  /* Лёд, расколотый ударом (без огня, 26.10): для всех, кто читает событие,
     это тот же «ров вернулся» (thaw), только без пара — треск. */
  const raskol = kind === 'thaw' && !substance.traits.burn;

  world.events.push({
    type: 'moat', kind, raskol, x, y, tiles: changed.length,
    elements: substance.elements ? substance.elements.length : 0,
    charges: world.casting || 0,
  });
  world.events.push({ type: 'altered', kind: 'moat', charges: world.casting || 0 });
  creditConsequence(world, 'moat', x, y);

  if (kind === 'stone') {
    addCloud(world, x, y, TILE_SIZE * 2.6 * alhimiyaMnozhitel(world), 'steam');
    emitNoise(world, x, y, STONE_HISS, 'steam');
    world.fx.shake = Math.max(world.fx.shake, 6);
    spark(world, x, y, -Math.PI / 2, 1.4, 18, '#ff6a2a', 220);
  } else if (raskol) {
    spark(world, x, y, 0, 3.2, 14, '#cfefff', 150);
    emitNoise(world, x, y, 200, 'led');
  } else if (kind === 'thaw') {
    addCloud(world, x, y, TILE_SIZE * 1.2 * alhimiyaMnozhitel(world), 'steam');
  }
  return {
    changed: new Set(changed),
    thawed: changed.some((idx) => world.tiles[idx] === TILE.DEEP),
  };
}

/*
 * ЛЁД РАСТАЯЛ ПОД НОГАМИ
 * ---------------------------------------------------------
 * Тело, стоявшее на льду, оказывается в воде. Утопить его было бы
 * честно по букве «умирают с одного касания» — но это не касание, а
 * купание, и смерть от растаявшего моста ощущалась бы ловушкой без
 * предупреждения: лёд не трещит заранее. Поэтому тело выносит на
 * ближайший твёрдый край, мокрым насквозь.
 *
 * Мокрый — не косметика. Мокрый не горит и проводит разряд: растопить
 * лёд под стражей и ударить молнией — связка, которой никто не
 * задумывал, а она получается сама из двух старых правил.
 */
export function plunge(world) {
  const bodies = [world.player, ...world.enemies, ...world.civilians,
    ...(world.hostage ? [world.hostage] : [])];

  for (const body of bodies) {
    if (!body.alive) continue;
    if (tileAt(world, body.x, body.y) !== TILE.DEEP) continue;

    const shore = nearestFooting(world, body.x, body.y);
    if (!shore) continue;
    body.x = shore.x;
    body.y = shore.y;
    body.vx = 0;
    body.vy = 0;
    body.wet = WET_TIME;
    if (body.burning) body.burning = 0;
    world.events.push({ type: 'plunge', player: body === world.player, x: body.x, y: body.y });
  }
}

/*
 * Ближайший твёрдый край — и не горящий, если такой есть рядом. Лёд чаще
 * всего тает от пожара, и «вынесло на берег» прямо в огонь, который этот
 * лёд и растопил, было бы ловушкой второго порядка: мокрый не горит три
 * секунды, а пожар соломы держится двенадцать. Горящий край берётся,
 * только если другого нет в пределах трёх клеток.
 */
function nearestFooting(world, x, y) {
  const start = tileIndex(world, x, y);
  const seen = new Uint8Array(world.w * world.h);
  const queue = [start];
  const depth = new Map([[start, 0]]);
  seen[start] = 1;
  let fallback = null;

  while (queue.length) {
    const at = queue.shift();
    if (!blocksMove(world.tiles[at])) {
      const spot = { x: ((at % world.w) + 0.5) * TILE_SIZE, y: (((at / world.w) | 0) + 0.5) * TILE_SIZE };
      if (world.ground[at] !== GROUND.FIRE) return spot;
      if (!fallback) fallback = spot;
    }
    if (fallback && depth.get(at) >= 3) return fallback;
    const ax = at % world.w;
    const ay = (at / world.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const next = ny * world.w + nx;
      if (seen[next]) continue;
      seen[next] = 1;
      depth.set(next, depth.get(at) + 1);
      queue.push(next);
    }
  }
  return fallback;
}

function hitWorldProp(world, bullet) {
  for (const prop of world.props) {
    if (prop.kind !== 'candle' || prop.lit) continue;
    if (Math.hypot(prop.x - bullet.x, prop.y - bullet.y) > prop.radius + 3) continue;
    if (bullet.substance?.traits?.burn) {
      prop.lit = true;
      if (world.operation) world.operation.candleLesson = true;
      world.events.push({ type: 'candle-lit', x: prop.x, y: prop.y });
      creditConsequence(world, 'candle', prop.x, prop.y);
    }
    return true;
  }
  return false;
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { land, layDown, hitWorldProp };
