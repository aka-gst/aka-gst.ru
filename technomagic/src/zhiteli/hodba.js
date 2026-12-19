/*
 * Жители: хождение (walkCivilian), причина ухода стража и поручения жителей;
 * updateResidents — шаг всех жителей за кадр.
 */

import { questState, STATE } from '../zadaniya.js';
import { blocksMove, TILE_SIZE } from '../level.js';
import { GROUND } from '../field.js';
import { setCircuit } from '../world.js';
import { knowsBlood } from '../karma.js';
import { NEIGHBOURS, centre, dist, cellOf, questStep, residentOf, sawCrime, guardAtPost, callGuard } from './mir.js';
import { WALK_SPEED, AWAY, TALK_LEAVE, WITNESS_PATIENCE } from './konstanty.js';
import { ROUTE_KIND, QUESTS } from './zadaniya.js';
import { closeTalk, startTalk, sayInTalk } from './razgovor.js';
import { stepShablony } from './shablony.js';
import { stepKvesty } from '../kvesty/dvizhok.js';
import { pogasitObekt } from '../obekty/vzaimodeystvie.js';
import { shagProsby } from './prosby.js';
import { zanyato, zanyatyeKletki } from '../obekty/prepyatstviya.js';
import { postavitFlag } from '../pamyat/reestr.js';

/*
 * Шаг жителя к клетке: поиск в ширину от цели, шаг на соседнюю клетку,
 * которая к ней ближе (как бег свидетеля в svideteli.js). Огонь — стена.
 * Вещь на полу (бочка, ящик) для пути — тоже стена (src/obekty/prepyatstviya.js,
 * отзыв 22.10 п.21): житель её обходит, а обойти нельзя — стоит и ждёт.
 * Для шага (passable при движении) — нет: в тело вещи его не пустит физика,
 * а клетку, на которую вещь закатили, пока он стоял, он должен суметь
 * покинуть. Возвращает true, когда дошёл.
 */
function passable(world, at) {
  return !blocksMove(world.tiles[at]) && world.ground[at] !== GROUND.FIRE;
}
/*
 * Поле расстояний — поиск в ширину по всей карте (деревня v2: 8960 клеток).
 * Его считал каждый идущий житель каждый кадр: 25% времени мира по профилю
 * (22.10, «подтормаживает»; trash/zamer-bez-pozhara.mjs). Теперь поле к
 * одной клетке живёт POLE.zhivyot секунд времени мира и общее у всех, кто
 * идёт туда же. Устаревшее поле не заводит в огонь и в стену: сам шаг
 * (walkCivilian, ниже) проверяет клетку точно.
 */
/* zhivyot — секунды жизни поля; poschitano — счётчик обходов (tests/skorost-mira.mjs). */
export const POLE = { zhivyot: 0.5, poschitano: 0 };
/* Кэш снаружи мира (WeakMap): иначе снимок кольца (kolco/snimok.js)
   копировал бы все поля каждый раз, и в сохранение они бы попадали. */
const POLYA = new WeakMap();
function fieldFrom(world, cell) {
  const key = cell[1] * world.w + cell[0];
  let kesh = POLYA.get(world);
  if (!kesh) { kesh = new Map(); POLYA.set(world, kesh); }
  const est = kesh.get(key);
  if (est && world.time - est.t < POLE.zhivyot && world.time >= est.t) return est.field;
  const field = schitatPole(world, cell);
  kesh.set(key, { field, t: world.time });
  return field;
}
function schitatPole(world, cell) {
  POLE.poschitano += 1;
  const field = new Int32Array(world.w * world.h).fill(-1);
  const queue = new Int32Array(world.w * world.h);
  let head = 0;
  let tail = 0;
  const start = cell[1] * world.w + cell[0];
  const zan = zanyatyeKletki(world);
  field[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++];
    const ax = at % world.w;
    const ay = (at / world.w) | 0;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const idx = ny * world.w + nx;
      if (field[idx] !== -1 || !passable(world, idx) || (zan && zan.has(idx))) continue;
      field[idx] = field[at] + 1;
      queue[tail++] = idx;
    }
  }
  return field;
}
export function walkCivilian(world, civ, cell, dt, speed = WALK_SPEED) {
  const goal = centre(cell);
  if (dist(civ, goal) < 4) { civ.vx = 0; civ.vy = 0; return true; }
  /* На саму клетку цели закатили вещь — дошёл до соседней и встал: дальше
     только таранить (п.21). */
  if (zanyato(world, cell[1] * world.w + cell[0]) && dist(civ, goal) < TILE_SIZE * 1.25) {
    civ.vx = 0; civ.vy = 0; return true;
  }
  const field = fieldFrom(world, cell);
  const [hx, hy] = cellOf(civ);
  const here = hy * world.w + hx;
  let best = field[here] < 0 ? Infinity : field[here];
  let to = null;
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = hx + dx;
    const ny = hy + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    const v = field[ny * world.w + nx];
    if (v < 0 || v >= best) continue;
    best = v;
    to = [nx, ny];
  }
  if (field[here] < 0 && !to) { civ.vx = 0; civ.vy = 0; return false; }
  /* Сначала в центр своей клетки по поперечной оси — иначе угол двери. */
  const target = to ? centre(to) : goal;
  const c = centre([hx, hy]);
  let tx = target.x;
  let ty = target.y;
  if (to) {
    if (to[0] === hx && Math.abs(civ.x - c.x) > 2) { tx = c.x; ty = civ.y; }
    if (to[1] === hy && Math.abs(civ.y - c.y) > 2) { ty = c.y; tx = civ.x; }
  }
  const dx = tx - civ.x;
  const dy = ty - civ.y;
  const len = Math.hypot(dx, dy) || 1;
  const step = Math.min(speed * dt, len);
  const nx = civ.x + (dx / len) * step;
  const ny = civ.y + (dy / len) * step;
  const at = (x, y) => Math.floor(y / TILE_SIZE) * world.w + Math.floor(x / TILE_SIZE);
  if (passable(world, at(nx, civ.y))) civ.x = nx;
  if (passable(world, at(civ.x, ny))) civ.y = ny;
  civ.vx = (dx / len) * speed;
  civ.vy = (dy / len) * speed;
  civ.angle = Math.atan2(dy, dx);
  return false;
}

/*
 * Почему страж у ворот не на посту — это и есть вид решения «Молота».
 * null — он на посту, или ушёл не из-за игрока (обыск, погоня): тогда
 * кузнец не идёт.
 */
export function awayCause(guard) {
  if (!guard) return null;
  if (!guard.alive || guard.downed > 0) return 'boi';
  if (guard.state !== 'alert' || !guard.post) return null;
  if (Math.hypot(guard.x - guard.post.x, guard.y - guard.post.y) < AWAY) return null;
  const source = guard.heard && guard.heard.origin ? guard.heard.origin.source : null;
  if (!source) return null;
  if (source === 'coin') return 'skrytnost';
  if (source === 'call') return 'razgovor';
  if (source === 'step') return null;
  return 'hitrost';
}

function stepErrands(world, dt) {
  const zh = world.zhiteli;
  const sb = world.level.sandbox || {};
  for (const civ of world.civilians) {
    const errand = civ.errand;
    /* Просьба с вещью или с огнём (prosby.js): свой шаг, и упавший с
       вещью в руках её роняет — поэтому раньше проверки «на ногах». */
    if (errand && errand.what === 'prosba') { shagProsby(world, civ, errand, dt, { walk: walkCivilian, pole: fieldFrom }); continue; }
    if (!errand || !civ.alive || civ.downed > 0) continue;
    /* Наблюдатель поручения шептуна (src/sheptun/nablyudatel.js) идёт и стоит
       сам; сюда — только дорога назад. */
    if (errand.what === 'smotret' && errand.phase !== 'back') continue;
    if (errand.phase === 'back') {
      if (walkCivilian(world, civ, errand.back, dt)) {
        civ.errand = null;
        if (civ.resident && civ.resident.angle !== undefined) civ.angle = civ.resident.angle;
      }
      continue;
    }
    if (!walkCivilian(world, civ, errand.to, dt)) continue;
    /* Дошёл. */
    if (errand.what === 'hammer' && zh.hammer && !zh.hammer.taken) {
      zh.hammer.taken = true;
      world.events.push({ type: 'item-taken', what: 'molot', x: zh.hammer.x, y: zh.hammer.y });
      questStep(world, { type: 'done', id: 'molot', solution: errand.solution });
    }
    if (errand.what === 'open-cell' && sb.cell) {
      const circuit = (world.circuits || []).find((c) => c.id === sb.cell.circuit);
      if (circuit && circuit.powered) {
        if (!zh.cellCause) zh.cellCause = 'razgovor';
        setCircuit(world, circuit, false);
        world.events.push({ type: 'cell-opened', by: 'kuznec' });
      }
    }
    if (errand.what === 'svecha') delatSvechu(world, errand, civ);
    errand.phase = 'back';
  }
}

/*
 * Поручение «свеча» (просьба героя, ACTS.prosba в mir.js): житель дошёл до
 * соседней клетки и зажигает неподвижную свечу или задувает свечу-объект,
 * если она там и ещё в нужном виде. Помета — для вида решения (shablony.js,
 * sdelano: 'razgovor'). Поломка для проверки: PROSBY.on = false — дошёл и
 * ничего не сделал (tests/derevnya-sposoby.mjs обязан покраснеть).
 */
export const PROSBY = { on: true };
const DOTYANUTSYA = 1.6 * TILE_SIZE;
function delatSvechu(world, errand, civ) {
  if (!PROSBY.on) return;
  const [cx, cy] = errand.cel;
  const c = { x: (cx + 0.5) * TILE_SIZE, y: (cy + 0.5) * TILE_SIZE };
  if (errand.delo === 'zazhech') {
    const prop = (world.props || []).find((p) => p.kind === 'candle' && !p.lit && Math.hypot(p.x - c.x, p.y - c.y) < TILE_SIZE);
    if (!prop) return;
    prop.lit = true;
    prop.otZhitelya = true;
    world.events.push({ type: 'candle-lit', x: prop.x, y: prop.y, zhitel: true, id: civ.resident ? civ.resident.id : null });
  }
  if (errand.delo === 'zadut') {
    const o = (world.obekty || []).find((q) => q.zhiv && q.ogon && Math.hypot(q.x - c.x, q.y - c.y) < DOTYANUTSYA);
    if (!o) return;
    o.pogasil = 'zhitel';
    pogasitObekt(world, o);
  }
}

/*
 * Шаг мира для жителей. Зовётся из update() после свидетелей: события
 * кадра (донос, выход, щиток) уже на месте.
 */
export function updateResidents(world, dt, intent) {
  const zh = world.zhiteli;
  if (!zh) return;
  const sb = world.level.sandbox || {};

  /* 1. События кадра. Копия: квесты дописывают свои события в тот же
        список, и бежать по растущему списку незачем. */
  for (const event of [...world.events]) {
    if (event.type === 'report') zh.wanted = true;
    if (event.type === 'panel' && sb.cell && event.circuit === sb.cell.circuit && !zh.cellCause) zh.cellCause = 'hitrost';
    if (event.type === 'exit' && world.operation && world.operation.coreTaken) {
      questStep(world, { type: 'done', id: 'yadro', solution: ROUTE_KIND[world.route] || 'boi' });
    }
    /* Смерть, которую кольцо отмотает (src/kolco.js: есть точка не моложе
       трёх секунд), — не провал: мир вернётся в миг, где задание взято. */
    if (event.type === 'death' && !(world.kolco && world.kolco.ready)) {
      questStep(world, { type: 'fail', id: 'yadro', why: 'death' });
    }
  }

  /* 2. Провалы: дающий умер, уснул навсегда или видел твоё преступление. */
  for (const def of zh.defs || QUESTS) {
    if (!def.giver) continue;
    const state = questState(zh.log, def.id);
    if (state !== STATE.taken) continue;
    const giver = residentOf(world, def.giver);
    if (!giver || !giver.alive) questStep(world, { type: 'fail', id: def.id, why: 'dead' });
    else if (giver.downed > 0) questStep(world, { type: 'fail', id: def.id, why: 'down' });
    else if (sawCrime(giver)) questStep(world, { type: 'fail', id: def.id, why: 'saw' });
    /* Карма: дающий знает, что на тебе кровь хорошего, — дела с тобой нет. */
    else if (knowsBlood(world, giver)) questStep(world, { type: 'fail', id: def.id, why: 'karma' });
  }
  const denis = residentOf(world, 'denis');
  if (denis && !denis.alive) questStep(world, { type: 'fail', id: 'kletka', why: 'dead' });

  /* 3. Мефодий кричит стражу. */
  if (zh.lie && world.time >= zh.lie.at) {
    zh.lie = null;
    const guard = guardAtPost(world, sb.hammerGuard);
    if (guard && sb.lie) callGuard(world, guard, centre(sb.lie), 'call');
  }

  /* 4. «Молот»: страж ушёл — кузнец идёт за молотом. */
  if (questState(zh.log, 'molot') === STATE.taken && zh.hammer && !zh.hammer.taken) {
    const smith = residentOf(world, 'kuznec');
    const cause = awayCause(guardAtPost(world, sb.hammerGuard));
    if (smith && cause && !smith.errand && smith.alive && !(smith.downed > 0)
      && (!smith.witness || smith.witness.state === 'calm')) {
      smith.errand = { what: 'hammer', to: zh.hammer.cell, back: smith.resident.home, solution: cause };
      world.events.push({ type: 'errand', id: 'kuznec', what: 'hammer', cause });
    }
  }

  /* 5. «Клетка»: поле снято — Денис выходит. */
  if (sb.cell && denis && denis.alive && !(denis.downed > 0) && !zh.flags['denis-svoboden']) {
    const circuit = (world.circuits || []).find((c) => c.id === sb.cell.circuit);
    if (circuit && !circuit.powered) {
      if (walkCivilian(world, denis, sb.cell.out, dt)) {
        postavitFlag(world, 'denis-svoboden');
        denis.resident.home = sb.cell.out;
        world.events.push({ type: 'released', id: 'denis' });
        /* Не взятая «Клетка» тоже засчитывается (blind): Денис вышел — дело
           сделано, спрашивал ты его или нет. */
        questStep(world, { type: 'done', id: 'kletka', solution: zh.cellCause || 'hitrost' });
      }
    }
  }

  stepErrands(world, dt);
  /* Задания жителей из редактора: сделано в мире — засчитать. */
  stepShablony(world, questStep);
  /* Квесты из файлов данных (src/kvesty/): исходы, провалы, подсказки. */
  stepKvesty(world, dt, questStep);

  /* 6. Разговор: намерения и обрыв. */
  if (zh.talk) {
    const civ = residentOf(world, zh.talk.with);
    if (!civ || !civ.alive || civ.downed > 0) closeTalk(world, 'gone');
    else if (!world.player.alive || world.state !== 'play') closeTalk(world, 'gone');
    else if (dist(civ, world.player) > TALK_LEAVE) closeTalk(world, 'left');
    else if (civ.witness && civ.witness.state === 'talk' && world.time - zh.talkSince > WITNESS_PATIENCE) closeTalk(world, 'ran-off');
    else if (world.trevoga && world.trevoga.state === 'alert' && !(civ.witness && civ.witness.state === 'talk')) closeTalk(world, 'alarm');
  }
  if (intent) {
    if (intent.talkEnd) closeTalk(world, 'player');
    if (intent.talk) startTalk(world, intent.talk);
    if (intent.say) sayInTalk(world, intent.say);
  }
  if (zh.refusal && world.time > zh.refusal.until) zh.refusal = null;
}
