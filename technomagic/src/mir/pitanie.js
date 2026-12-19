/*
 * ТЕХНОМАГИЯ — мир, часть: pitanie.
 *
 * Питание этажа, отдельные цепи щитков и тревога объекта:
 * setPower, setCircuit, noteAlarm и внутренние raiseOperationAlarm/creditConsequence.
 *
 * Перенесено дословно из src/world.js (строки 285–430) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE } from '../level.js';
/* Зрение и тревога МГС — общий модуль stels-ii (src/vendor/). Работают только на
   этажах с флагом `watchful`; остальные этажи их не видят вовсе. */
import { spotted, disturb, CALM } from '../vendor/stels-ii@1.0.0/alarm.js';

/*
 * Переключить питание этажа. Силовые двери меняются самой плиткой, а не
 * флагом: клетка, которая меняется, говорит правду всем сразу — и поиску
 * пути, и конусу зрения, и полёту снаряда, — без единой новой проверки.
 */
export function setPower(world, on) {
  if (world.powered === on) return;
  world.powered = on;

  const from = on ? TILE.FORCE_OFF : TILE.FORCE;
  const to = on ? TILE.FORCE : TILE.FORCE_OFF;
  let changed = 0;
  const own = world.circuitDoors;

  for (let i = 0; i < world.tiles.length; i += 1) {
    if (world.tiles[i] !== from) continue;
    /* Силовая на своей цепи общему питанию не подчиняется. */
    if (own && own.has(i)) continue;
    world.tiles[i] = to;
    changed += 1;
  }

  if (changed) {
    world.rebake = true;
    creditConsequence(world, 'power');
    world.events.push({ type: 'power', on, doors: changed });
  }
}

/*
 * ОТДЕЛЬНЫЕ ЦЕПИ
 * =========================================================
 * Одно питание на этаж годилось, пока на этаже был один щиток. В «Башне»
 * их два, и они обязаны быть разными: тихий взлом боковой двери не имеет
 * права заодно снять поле с ядра — иначе тройное заклинание, ради
 * которого поле и стоит, становится не нужно, а проверить это можно
 * было бы только случайно.
 *
 * Цепь — щиток и прямоугольник, в котором её силовые. Этаж без цепей
 * живёт по-старому: одно питание на всё (setPower выше).
 */
function buildCircuits(world, level) {
  world.circuits = [];
  world.circuitDoors = new Set();
  for (const spec of level.circuits || []) {
    /* `alarm: false` — щиток этой цепи не заведён на тревогу объекта:
       замыкание гремит (шум остаётся), но тревоги не поднимает. Нужно
       «Башне»: щиток ворот к рву стоит в учебном дворе и берётся одной
       искрой, когда второй руки ещё нет, — и без этого флага каждый
       прогон приходил к башне, уже поднятой по тревоге. */
    const circuit = { id: spec.id, powered: true, panels: new Set(), doors: new Set(), alarm: spec.alarm !== false };
    for (const [x, y] of spec.panels || []) circuit.panels.add(y * world.w + x);
    const [x0, y0, x1, y1] = spec.area;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const at = y * world.w + x;
        if (world.tiles[at] !== TILE.FORCE && world.tiles[at] !== TILE.FORCE_OFF) continue;
        circuit.doors.add(at);
        world.circuitDoors.add(at);
      }
    }
    world.circuits.push(circuit);
  }
}

function circuitOfPanel(world, at) {
  for (const circuit of world.circuits || []) {
    if (circuit.panels.has(at)) return circuit;
  }
  return null;
}

export function setCircuit(world, circuit, on) {
  if (circuit.powered === on) return;
  circuit.powered = on;
  let changed = 0;
  for (const at of circuit.doors) {
    const next = on ? TILE.FORCE : TILE.FORCE_OFF;
    if (world.tiles[at] === next) continue;
    world.tiles[at] = next;
    changed += 1;
  }
  if (changed) {
    world.rebake = true;
    creditConsequence(world, 'power');
    world.events.push({ type: 'power', on, doors: changed, circuit: circuit.id });
  }
}

/*
 * Системная комната считает не нажимания, а изменения мира. Обычным этажам
 * этот счётчик не нужен: для них он остаётся null и не меняет их HUD.
 */
function creditConsequence(world, kind, x = null, y = null) {
  if (!world.systemic) return;
  world.systemic.actions += 1;
  world.systemic.last = kind;
  world.events.push({ type: 'consequence', kind, actions: world.systemic.actions, x, y });
}

function raiseOperationAlarm(world, cause, engage = false, x = null, y = null) {
  /* В «Лаборатории» стражи — манекены: тревоги нет (src/laboratoriya.js). */
  if (world.laboratoriya) return false;
  if (world.trevoga) return noteAlarm(world, cause, x, y, engage);
  if (engage) {
    if (world.engaged) return false;
    world.engaged = true;
  }
  if (world.operation) world.operation.alerts += 1;
  world.events.push({ type: engage ? 'engaged' : 'alarm', cause });
  return true;
}

/*
 * ТРЕВОГА МГС НА ЭТАЖЕ С ДОЗОРОМ
 * =========================================================
 * На обычных этажах тревога — один флаг `engaged`: поднялся и не
 * опускается. На этаже с флагом `watchful` («Башня») вместо него живёт
 * машина состояний МГС (src/vendor/stels-ii@1.0.0/alarm.js, дословно):
 * ТРЕВОГА → ПОИСК 20 с → НАСТОРОЖЕ 45 с → тихо. `engaged` здесь не
 * хранится, а выводится каждый кадр: «не тихо» — значит этаж настороже,
 * и всё, что раньше спрашивало флаг (шаги слышны, тела ищут), спрашивает
 * его же и получает ответ машины. Так остальной мир не пришлось учить
 * второму понятию тревоги.
 *
 * Разница «увидели» и «нашли» — из МГС и принципиальна. Видели самого —
 * spotted: знают, где он, ТРЕВОГА. Нашли тело, услышали падение,
 * замкнули щиток — disturb: знают, что чужой есть, но не знают где,
 * ПОИСК. Знать место можно только увидев.
 *
 * `operation.alerts` здесь считает не вызовы, а ЭПИЗОДЫ: переход из
 * «тихо» в «не тихо». Пока тревога не спала, второй крик — не вторая
 * тревога; спала и поднялась снова — вторая.
 */
export function noteAlarm(world, cause, x = null, y = null, engage = true) {
  const alarm = world.trevoga;
  const was = alarm.state;
  const px = x ?? world.player.x;
  const py = y ?? world.player.y;
  if (cause === 'spot') spotted(alarm, px, py);
  else disturb(alarm, px, py);
  world.engaged = alarm.state !== CALM;
  if (was !== CALM || alarm.state === CALM) return false;
  if (world.operation) world.operation.alerts += 1;
  world.events.push({ type: engage ? 'engaged' : 'alarm', cause });
  return true;
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { buildCircuits, circuitOfPanel, creditConsequence, raiseOperationAlarm };
