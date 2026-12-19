/*
 * ТЕХНОМАГИЯ — помощь прицеливанию.
 *
 * Играть можно тремя разными телами: мышью, клавишами и пальцем. Точность
 * у них разная на порядок, а правила боя одни, поэтому прицел приходится
 * дотягивать — иначе клавиатура честно проигрывает мыши на ровном месте.
 *
 * Модуль ничего не знает про ввод и про экран: ему дают мир и угол, он
 * возвращает угол. Поэтому его проверяет прогон, а не глаз.
 */

import { hasSight, angleDelta, TILE_SIZE } from './world.js';
import { weakTo } from './level.js';
import { nesgoraemaya } from './nesgoraemye.js';
import { lightOn } from './vendor/stels-ii@1.0.0/light.js';
import { GROUND } from './field.js';

/*
 * Помощь прицеливанию. Ширина сектора зависит от того, чем целятся:
 * мышь наводится точно и почти не нуждается в помощи, стрелки дают
 * всего восемь направлений, а бег — одно, и между ними зияют дыры,
 * в которые проваливается всё, что не строго по курсу.
 */
export const AIM_CONE = {
  mouse: 0.06,
  stick: 0.45,
  run: 0.7,
};

export function assistAim(world, angle, cone) {
  const player = world.player;
  let best = angle;
  let bestScore = Infinity;

  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 360) continue;

    const toEnemy = Math.atan2(dy, dx);
    const diff = Math.abs(angleDelta(angle, toEnemy));
    if (diff > cone) continue;
    if (!hasSight(world, player.x, player.y, enemy.x, enemy.y)) continue;

    /* Ближний важнее идеально соосного: бьют того, кто уже дышит в лицо. */
    const score = diff + dist / 1400;
    if (score >= bestScore) continue;
    bestScore = score;
    best = toEnemy;
  }

  return best;
}

/*
 * Стоя без единой нажатой клавиши, повернуться было нечем: прицел брался
 * только из движения. Поэтому вплотную подошедший враг сам притягивает
 * взгляд — иначе игра требует отбежать, чтобы ударить стоящего рядом.
 */
export function closeThreat(world, radius = 130) {
  const player = world.player;
  let angle = null;
  let best = radius;

  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > best) continue;
    if (!hasSight(world, player.x, player.y, enemy.x, enemy.y)) continue;
    best = dist;
    angle = Math.atan2(dy, dx);
  }

  return angle;
}

/*
 * Есть ли цель под прицелом — для пальца: на телефоне наведённый стик
 * выпускает набранное сам, потому что целиться и жать одним и тем же
 * большим пальцем невозможно.
 */
export function hasTargetUnderAim(world, angle) {
  const player = world.player;

  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    if (Math.hypot(dx, dy) > 360) continue;
    if (Math.abs(angleDelta(angle, Math.atan2(dy, dx))) > 0.2) continue;
    if (!hasSight(world, player.x, player.y, enemy.x, enemy.y)) continue;
    return true;
  }

  return false;
}


/*
 * Захват цели.
 *
 * Доводка прицела помогает, только когда игрок уже смотрит примерно туда.
 * С клавиатуры «примерно туда» не получается: направление берётся из бега,
 * а бежать приходится в сторону. Поэтому при живой цели в комнате взгляд
 * держится за неё сам — как ствол за плечом, а не как курсор за мышью.
 *
 * Прежняя цель не бросается, пока жива и видна: иначе прицел прыгает
 * между двумя одинаково удобными врагами и промахивается по обоим.
 */
const LOCK_RANGE = 470;
const LOCK_KEEP = 520;

/*
 * Целью может быть не только живой. Бочку, валун и кристалл ломают тем же
 * заклинанием, что и врага, — а попасть по ним с клавиатуры было нельзя
 * вовсе: прицел держался за тела и на неподвижное не наводился никогда.
 * Обучалка при этом просила разбить бочку, и сделать это можно было только
 * мышью. Теперь предметы стоят в том же списке целей.
 *
 * Но стоят позади: пока в комнате есть живой, взгляд держится за живого —
 * иначе в бою прицел уезжал бы на скамейку. Переключает Tab.
 */
const PROP_PENALTY = 900;

/*
 * ОПАСНОСТЬ ЦЕЛИ (отзыв 06.10, п.3.6: «почему я на второй двери
 * зафиксировался, а не на враге? Надо на более опасном враге
 * автофиксирование делать… бегу — на двери фиксируется, и я ничего не
 * могу сделать»).
 *
 * Было: живой и предмет различались только штрафом в 900 px, а
 * взятая цель держалась, пока видна. Дверь, взятая, когда врагов в
 * кадре не было, оставалась целью и тогда, когда из-за угла выходил
 * страж, — и на бегу тоже: прицел смотрел назад, на дверь.
 *
 * Стало — ступени, по порядку (ниже ступень — раньше в списке):
 *   3  гонится: видит игрока и идёт убивать (chase) или замахнулся;
 *   2  настороже: идёт на шум, обыскивает, предупредил игрока
 *      (лестница стражи, src/vospriyatie/tolchok.js);
 *   1  спокойный на ногах;
 *   0  лежит (оглушён, спит) — цель, но последняя из живых;
 *  −1  предмет: дверь, бочка, свеча.
 * Внутри ступени — прежняя мера: ближе и по взгляду.
 *
 * Прежняя цель держится, только пока в списке нет ступени выше: дверь
 * отдаёт прицел любому живому, спокойный — тому, кто гонится.
 *
 * На бегу (есть направление движения) взятое за спиной не держится:
 * всё, что дальше 100° от направления бега, из списка выпадает, и
 * прицел ищет впереди. Остановился — список снова полный.
 *
 * Поломка для проверки (п.6): `LOCK_RULES.threat = false` — ступеней
 * нет (прежний штраф), `LOCK_RULES.run = false` — на бегу держится за
 * спиной. Проверки tests/pricel.mjs обязаны от каждой покраснеть.
 */
export const LOCK_RULES = { threat: true, run: true };
const RUN_BEHIND = (100 * Math.PI) / 180;

export function threatTier(target) {
  if (!target || target.prop !== undefined || target.worldProp || target.hint) return -1;
  /* Вещь со стихией (модуль khimiya, nositeli.js) — цель наравне со
     спокойным живым: на ней строится цепочка «вода → ток → ветер». */
  if (target.obekt) return 1;
  if (!target.alive) return -1;
  if ((target.downed || 0) > 0) return 0;
  if (target.state === 'chase' || (target.windup || 0) > 0) return 3;
  if (target.state === 'alert' || target.state === 'search' || (target.grudge || 0) > 0) return 2;
  return 1;
}

function targetAt(world, index) {
  return {
    prop: index,
    x: ((index % world.w) + 0.5) * TILE_SIZE,
    y: (((index / world.w) | 0) + 0.5) * TILE_SIZE,
  };
}

function sameTarget(a, b) {
  if (!a || !b) return false;
  if (a.worldProp || b.worldProp) return a.worldProp === b.worldProp;
  if (a.prop !== undefined || b.prop !== undefined) return a.prop === b.prop;
  return a === b;
}

/* Живой ли ещё захват. Предмет «жив», пока цел: разбитый перестаёт быть
   целью в тот же кадр, и прицел уходит дальше сам. */
function alive(world, target) {
  if (!target) return false;
  /* Новую зажжённую свечу больше не предлагаем в списке, но уже
     выбранную сохраняем: игрок должен успеть прочитать смену состояния. */
  if (target.worldProp) return target.worldProp.kind === 'candle';
  if (target.tapObekt) return target.tapObekt.zhiv;
  if (target.obekt) return target.obekt.zhiv && Boolean(target.obekt.stihiya && target.obekt.stihiya.t > 0);
  if (target.prop !== undefined) return weakTo(world.tiles[target.prop]) !== null && !nesgoraemaya(world, target.prop);
  return Boolean(target.alive);
}

function visible(world, target, limit) {
  if (!alive(world, target)) return false;

  const player = world.player;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > limit) return false;
  if (!dist) return true;

  /*
   * До предмета луч ведётся не до середины клетки, а до её лицевой
   * стороны. Иначе стог загораживает сам себя: проверка упирается в ту
   * самую клетку, в которую целятся, и объявляет её невидимой.
   *
   * Из-за этого нельзя было выбрать ни стог, ни валун, ни ящик — то есть
   * ровно те вещи, ради которых прицел по предметам и делался. Видно их
   * при этом было прекрасно.
   */
  const back = target.prop !== undefined || target.worldProp
    ? Math.min(dist - 1, TILE_SIZE * 0.7) : 0;
  const face = { x: target.x - (dx / dist) * back, y: target.y - (dy / dist) * back };

  return hasSight(world, player.x, player.y, face.x, face.y);
}

/* Все цели по порядку удобства: сначала опасные живые, потом прочие
   живые, потом предметы (ступени — threatTier выше). `run` — угол бега:
   всё за спиной бегущего не цель (LOCK_RULES.run). */
export function lockCandidates(world, facing, limit = LOCK_RANGE, run = null) {
  const player = world.player;
  const out = [];

  const add = (target, penalty) => {
    if (!visible(world, target, limit)) return;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const toward = Math.atan2(dy, dx);
    if (run !== null && LOCK_RULES.run && Math.abs(angleDelta(run, toward)) > RUN_BEHIND) return;
    const off = Math.abs(angleDelta(facing, toward));
    /* Ближе — важнее, но и разворачиваться на 180° ради лишнего метра глупо. */
    const tier = LOCK_RULES.threat ? threatTier(target) : 0;
    out.push({ target, tier, score: Math.hypot(dx, dy) + off * 140 + (LOCK_RULES.threat ? 0 : penalty) });
  };

  for (const enemy of world.enemies) add(enemy, 0);
  /* Предмет — не цель, пока рядом опасность: видимый настороженный или
     гонящийся в пределах захвата — даже если его заслонила дверь или он
     за спиной бегущего и сам из списка выпал. Иначе, убегая от громилы
     или потеряв его за створкой, прицел цеплял бы дверь. */
  const danger = LOCK_RULES.threat && world.enemies.some((enemy) => {
    const tier = threatTier(enemy);
    if (tier === 3) return Math.hypot(enemy.x - player.x, enemy.y - player.y) <= limit;
    return tier === 2 && visible(world, enemy, limit);
  });
  /* С ношей в руках предметы — не цель (бросают в живых или по ходу). */
  if (!danger && !(player.ruki)) {
    for (let i = 0; i < world.tiles.length; i += 1) {
      if (weakTo(world.tiles[i]) && !nesgoraemaya(world, i)) add(targetAt(world, i), PROP_PENALTY);
    }
    for (const prop of world.props || []) {
      if (prop.kind === 'candle' && !prop.lit) add({ worldProp: prop, x: prop.x, y: prop.y }, PROP_PENALTY);
    }
    for (const o of world.obekty || []) {
      if (o.zhiv && o.stihiya && o.stihiya.t > 0) add({ obekt: o, get x() { return o.x; }, get y() { return o.y; } }, 0);
    }
  }

  return out.sort((a, b) => (b.tier - a.tier) || (a.score - b.score)).map((entry) => entry.target);
}

/*
 * Обновить выбранную руками цель. Она либо остаётся собой, либо исчезает —
 * подменять её на ближайшую нельзя: игрок целился в бочку, а удар ушёл бы
 * в того, кто рядом, и виноват был бы он.
 */
export function keepPicked(world, picked) {
  if (!picked) return null;
  const limit = Math.max(LOCK_KEEP, (world.viewRadius || 0) + 160);
  if (!visible(world, picked, limit)) return null;
  return picked.prop !== undefined ? targetAt(world, picked.prop) : picked;
}

export function lockTarget(world, previous, facing, run = null) {
  const list = lockCandidates(world, facing, LOCK_RANGE, run);
  const best = list[0] || null;
  const behind = run !== null && LOCK_RULES.run && previous
    && Math.abs(angleDelta(run, Math.atan2(previous.y - world.player.y, previous.x - world.player.x))) > RUN_BEHIND;
  /* Прежняя цель держится, пока видна, не за спиной бегущего и пока в
     списке нет цели опаснее (ступень выше). */
  if (!behind && visible(world, previous, LOCK_KEEP)
    && !(LOCK_RULES.threat && best && threatTier(best) > threatTier(previous))) {
    /* Предмет пересобирается каждый кадр, поэтому возвращаем свежий
       объект с теми же координатами, а не устаревший. */
    return previous.prop !== undefined ? targetAt(world, previous.prop) : previous;
  }
  return best;
}

/*
 * Цель под пальцем. Тап по полю выбирает то, что ближе всего к точке
 * касания, — живого или предмет, без разницы: половина игры в том, чтобы
 * ударить в бочку, а не в того, кто рядом с ней.
 *
 * Радиус щедрый намеренно. Палец толще курсора, и требовать от него
 * пиксельной точности значит требовать промахов.
 */
export function targetNear(world, x, y, reach = 90) {
  let best = null;
  let bestDist = reach;

  /*
   * Ткнуть можно во всё, что видно на экране. Автонаведение держится
   * ближнего круга нарочно — оно выбирает за игрока, и хватать цель через
   * полкарты ему не положено. Но когда игрок показал пальцем сам, ограничивать
   * его тем же кругом незачем: он именно этого и хотел — ударить дальнюю
   * бочку, стоя далеко.
   */
  const reachAll = Math.max(LOCK_RANGE, (world.viewRadius || 0) + 120);

  for (const target of lockCandidates(world, 0, reachAll)) {
    const dist = Math.hypot(target.x - x, target.y - y);
    if (dist >= bestDist) continue;
    bestDist = dist;
    best = target;
  }

  /* Предметы физики (бочка, ящик, копна) — тоже то, во что ткнули (18.12,
     Рот: на телефоне тап по пустой бочке у амбара выбирал клетку травы рядом,
     и огонь ложился мимо). Только для тапа: автонаведение предметы не
     хватает. Ближе к точке тапа, чем найденное, — берём предмет. Поломка
     для проверки: TAP_OBEKTY.on = false. */
  if (TAP_OBEKTY.on) {
    for (const o of world.obekty || []) {
      if (!o.zhiv || !(o.slabosti && o.slabosti.length)) continue;
      const dist = Math.hypot(o.x - x, o.y - y);
      if (dist > TAP_OBEKTY.r || (best && dist >= bestDist)) continue;
      bestDist = dist;
      best = { tapObekt: o, get x() { return o.x; }, get y() { return o.y; } };
    }
  }

  return best;
}

export const TAP_OBEKTY = { on: true, r: 24 };

/*
 * ЦЕЛЬ ПОДСКАЗКИ ВМЕСТО БЛИЖНЕГО КРУГА
 * =========================================================
 * Приёмка 03.10, пункт 4. Щиток поля ядра — в 26 клетках от края зала, а
 * автонаводка держит ближний круг (LOCK_RANGE, 470 px ≈ 15 клеток): с
 * клавиатуры и без стика тройное с края зала уходило по взгляду, то есть
 * куда угодно, только не в щиток. Найти его глазами на телефоне, где
 * кадр берёт одиннадцать клеток, тоже нельзя.
 *
 * Поэтому, пока жива подсказка ступени с флагом `aim` (сейчас — только
 * тройная, src/lestnica.js) и игрок не целится сам, автонаводка смотрит на
 * её цель. «Сам» — это мышь, стик или выбранная тапом цель: те ветки в
 * main.js стоят раньше и сюда не доходят. Подсказка снята — правило
 * молчит, и наводка снова держит ближний круг.
 *
 * Одно исключение, и оно в пользу игрока: если на него уже идёт видимый
 * враг ближе 300 px, ближний круг важнее щитка — иначе прицел смотрит на
 * пропасть, пока громила бьёт в спину.
 *
 * Видимость — та же, что у предмета (visible выше): луч до лицевой
 * стороны щитка. Над пропастью взгляд и снаряд летят (blocksSight и
 * blocksShot её не держат), из-за стены — нет.
 */
/*
 * ЛАМПА — ТОЖЕ ЦЕЛЬ ПОДСКАЗКИ (приёмка слоя «б», 03.10). Совет «НА СВЕТУ
 * ТЕБЯ ВИДНО — ВОДА ГАСИТ ЛАМПУ» ставит цель на лампу (lestnica.js,
 * STEPS.svet), но флага `aim` у него нет — и наводка держала ближних
 * стражей: лампу «prohod» между двумя стражами пальцем было не погасить
 * вовсе (стик прилипал к стражу в 9° от лампы и бил его водой). Теперь
 * правило то же, что у щитка поля: пока жива подсказка, чья клетка —
 * горящая лампа, наводка смотрит на неё. Флаг ступени не нужен: лампа в
 * клетке цели и есть признак. Погасла — подсказка снята, правило молчит.
 *
 * Поломка для проверки (п.6): `HINT_AIM.lamps = false` — лампа снова не
 * цель, `HINT_AIM.stick = false` — стик снова не знает подсказки.
 * Проверки «стик берёт лампу» обязаны от этого покраснеть
 * (tests/sloy-g-vid.mjs).
 */
export const HINT_AIM = { lamps: true, stick: true };

function lampHinted(world, hint) {
  if (!HINT_AIM.lamps || !world.lights || !hint.cell) return false;
  const at = hint.cell[1] * world.w + hint.cell[0];
  return world.lights.some((lamp) => lamp.cell === at && lightOn(lamp));
}

export function hintAimTarget(world) {
  const hint = world.hint;
  /* С ношей в руках подсказка прицел не держит: она про выстрел, а бросок
     бутыли тянуло в сено у ног (Fable 29.11, «кинуть масло»). */
  if (world.player && world.player.ruki) return null;
  if (!hint || !hint.target || !(hint.aim || lampHinted(world, hint))) return null;
  const target = { hint: hint.step, x: hint.target.x, y: hint.target.y };
  const player = world.player;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (!dist) return target;
  const back = Math.min(dist - 1, TILE_SIZE * 0.7);
  if (!hasSight(world, player.x, player.y, target.x - (dx / dist) * back, target.y - (dy / dist) * back)) return null;
  return target;
}

/* Гонится ли кто-то видимый. С 06.10 (п.3.6) — в пределах захвата, а
   не только ближе 300 px: гонящийся опаснее любой цели подсказки. */
function threatClose(world, radius = 300) {
  const player = world.player;
  const reach = LOCK_RULES.threat ? Math.max(radius, LOCK_RANGE) : radius;
  return world.enemies.some((enemy) => enemy.alive && !(enemy.downed > 0) && threatTier(enemy) === 3
    && Math.hypot(enemy.x - player.x, enemy.y - player.y) < reach
    && hasSight(world, player.x, player.y, enemy.x, enemy.y));
}

/*
 * Наводка, когда игрок не целится сам: клавиатура без мыши, палец без
 * стика. Вынесена из main.js сюда, чтобы прогон в Node звал её той же
 * дверью, что игра, — иначе проверка «наводка берёт щиток» проверяла бы
 * свою копию правила.
 *
 * Возвращает { locked, angle }: что держит прицел и куда смотреть. Без
 * подсказки — ровно прежнее поведение (захват, бег, ближняя угроза).
 */
/*
 * Масло перед героем с огнём в руке (04.12, Рот: «приоритет — поверхность
 * под прицелом»). Подсказка «сено у фонаря» тянула клавиатурную наводку к
 * себе, и засаду маслом нельзя было поджечь, пока не сожжено сено. Ближайшая
 * клетка масла в конусе взгляда (AIM_CONE.run), не дальше MASLO_DALNOST
 * клеток и на виду — главнее подсказки. Мышь целится сама и сюда не ходит.
 * Поломка для проверки: MASLO_PRICEL.on = false (tests/zasada-maslo.mjs, п.3).
 */
export const MASLO_PRICEL = { on: true, dalnost: 7 };
export function masloPodPricelom(world, facing) {
  const p = world.player;
  if (!MASLO_PRICEL.on || !p || !(p.stack || []).includes('fire') || !world.ground) return null;
  const r = MASLO_PRICEL.dalnost;
  const cx = Math.floor(p.x / TILE_SIZE), cy = Math.floor(p.y / TILE_SIZE);
  let best = null;
  for (let y = Math.max(0, cy - r); y <= Math.min(world.h - 1, cy + r); y += 1) {
    for (let x = Math.max(0, cx - r); x <= Math.min(world.w - 1, cx + r); x += 1) {
      if (world.ground[y * world.w + x] !== GROUND.OIL) continue;
      const tx = (x + 0.5) * TILE_SIZE, ty = (y + 0.5) * TILE_SIZE;
      const d = Math.hypot(tx - p.x, ty - p.y);
      if (d < TILE_SIZE || d > r * TILE_SIZE || (best && d >= best.d)) continue;
      if (Math.abs(angleDelta(facing, Math.atan2(ty - p.y, tx - p.x))) > AIM_CONE.run) continue;
      if (!hasSight(world, p.x, p.y, tx, ty)) continue;
      best = { maslo: true, x: tx, y: ty, d };
    }
  }
  return best;
}

export function keyboardAim(world, previous, facing, moveX = 0, moveY = 0) {
  const player = world.player;
  const run = moveX || moveY ? Math.atan2(moveY, moveX) : null;
  const maslo = masloPodPricelom(world, run ?? facing);
  if (maslo && !threatClose(world)) return { locked: null, angle: Math.atan2(maslo.y - player.y, maslo.x - player.x) };
  const hinted = hintAimTarget(world);
  const locked = hinted && !threatClose(world) ? hinted : lockTarget(world, previous, facing, run);
  if (locked) return { locked, angle: Math.atan2(locked.y - player.y, locked.x - player.x) };
  if (moveX || moveY) return { locked: null, angle: assistAim(world, Math.atan2(moveY, moveX), AIM_CONE.run) };
  return { locked: null, angle: closeThreat(world, player.stack.length ? 300 : 130) };
}

/*
 * Стик (палец): цель подсказки внутри конуса стика главнее стражей.
 * Палец целится сам, поэтому, в отличие от клавиатуры, цель подсказки
 * берётся, только когда стик и так смотрит в её сторону (AIM_CONE.stick):
 * отвёл в сторону — наводка прежняя, по живым. Угроза вплотную (как у
 * keyboardAim) — снова живые: прицел не смотрит на лампу, пока бьют.
 *
 * Возвращает { angle, hint }: hint — взятая цель подсказки или null.
 * main.js по ней же выпускает набранное сам, как по врагу под стиком
 * (hasTargetUnderAim): целиться и жать одним большим пальцем нельзя.
 */
export function stickAim(world, angle) {
  const player = world.player;
  const hinted = HINT_AIM.stick ? hintAimTarget(world) : null;
  if (hinted && !threatClose(world)) {
    const toHint = Math.atan2(hinted.y - player.y, hinted.x - player.x);
    if (Math.abs(angleDelta(angle, toHint)) <= AIM_CONE.stick) return { angle: toHint, hint: hinted };
  }
  return { angle: assistAim(world, angle, AIM_CONE.stick), hint: null };
}

/* Следующая цель по кругу. Один и тот же список, тот же порядок — значит
   Tab всегда идёт в одну сторону, а не прыгает случайно. */
export function cycleTarget(world, previous, facing) {
  const list = lockCandidates(world, facing);
  if (!list.length) return null;
  const at = list.findIndex((target) => sameTarget(target, previous));
  return list[(at + 1) % list.length];
}
