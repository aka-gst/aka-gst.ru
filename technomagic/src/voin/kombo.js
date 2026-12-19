/*
 * ВОИН: КОМБО ПОСОХА (27.10, этап 7; ритм клинка NOXI —
 * docs/RAZBOR-NOXI-KLASSY-2026-10-27.md, `work/world180/blade183.js`).
 *
 * Удар посохом V (src/mir/udar.js) был одиночным: замах 0,12 с, откат
 * 0,55 с. Теперь — ритм из трёх ударов на одну кнопку:
 *   РИТМ     откат после 1-го и 2-го — 0,30 с, после 3-го — 0,42 с (NOXI);
 *   ЦЕПЬ     следующее нажатие не позже KOMBO.okno (0,9 с) после прошлого
 *            удара продолжает цепь; позже — цепь сначала, это снова 1-й;
 *   БУФЕР    нажатие за KOMBO.bufer (0,13 с) до конца отката запоминается
 *            один раз и бьёт, как только откат кончился;
 *   1-й, 2-й сбивают, как прежний удар (стражник лежит, житель падает).
 *            Сбитый этим же ритмом — исключение из «лежачего не бьют»: он
 *            ещё падает, и по летящему зона щедрее (JUGGLE.md п.4,
 *            разбор 2.5): дальность ×KOMBO.dalshe, вся дуга перед героем.
 *            2-й по своей жертве почти не толкает — иначе к 3-му её не
 *            достать;
 *   3-й      узкий (cos ≥ KOMBO.uzko, ~±40°) и дальний — ОТБРАСЫВАЕТ:
 *            тело летит со скоростью VOIN.SILA[sila].otbros и считается
 *            брошенным (shove): стена — удар тела о камень (slam, telo.js:
 *            сбит или убит по скорости, правило одно на всех), вода и
 *            обрыв — upal (obryv.js), лужа — мокрый (под ток). Вещь —
 *            импульс VOIN.SILA[sila].otbrosJ вдоль удара: сбить бочку в
 *            сено третьим ударом (узор 8 «Голдберг»).
 *   ДО ЗВАНИЯ отброс слабее (220 против 420 точек/с); флаг «без звания
 *            нельзя» (VOIN.bezZvaniya = 'net') — ритма нет, удар одиночный
 *            с откатом 0,55 с, как до этапа 7.
 *
 * События: staff (как было) получает поле kombo — номер удара в ритме;
 * отброс — { type: 'voin-otbros', kto, v, x, y }.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: KOMBO.on = false — ритма нет; tests/voin-kombo.mjs,
 * «третий отбрасывает», обязан покраснеть.
 */

import { BODY, angleDelta } from '../mir/konstanty.js';
import { hasSight } from '../mir/telo.js';
import { impuls } from '../obekty/fizika.js';
import { silaVoina, parametryVoina } from './sila.js';
import { zapomnitPolyot } from './shag.js';

export const KOMBO = {
  on: true,
  ritm: [0.30, 0.30, 0.42],
  okno: 0.9,
  bufer: 0.13,
  dalshe: 1.8,
  uzko: 0.76,
  /* Скорость, которую 2-й удар оставляет своей жертве (вместо 260 сбива). */
  tolchok2: 90,
  /* Сколько отброшенный летит «брошенным», с (тормоз 0,93 за кадр). */
  letit: 0.9,
};

const vkl = (world) => KOMBO.on && Boolean(silaVoina(world));

/*
 * Нажатие V в этом кадре (зовёт staffStep в udar.js). Ответ — номер удара в
 * ритме (1–3), если удар начинается сейчас, иначе 0. Откат ставит udar.js
 * по komboOtkat(world, n); без глагола воина — прежнее: V при пустом откате.
 */
export function komboNazhatie(world, p, intent) {
  const nazhal = Boolean(intent.strike) && !p.vBylo;
  p.vBylo = Boolean(intent.strike);
  if (!vkl(world)) return intent.strike && p.staffCool <= 0 ? 1 : 0;
  const k = p.kombo || (p.kombo = { n: 0, t: -Infinity, cel: null, bufer: false });
  if (p.staffCool > 0) {
    if (nazhal && p.staffCool <= KOMBO.bufer) k.bufer = true;
    return 0;
  }
  if (!intent.strike && !k.bufer) return 0;
  k.bufer = false;
  const vCepi = world.time - k.t <= KOMBO.okno && k.n > 0 && k.n < 3;
  k.n = vCepi ? k.n + 1 : 1;
  k.t = world.time;
  if (k.n === 1) k.cel = null;
  return k.n;
}

/* Откат после удара n. null — прежний (одиночный удар). */
export const komboOtkat = (world, n) => (vkl(world) ? KOMBO.ritm[Math.max(0, Math.min(2, n - 1))] : null);

/*
 * Своя жертва ритма для 2-го и 3-го: сбитая этим ритмом, ещё не встала,
 * ближе reach×dalshe, в дуге (у 3-го — узкой), на виду. { body, kind, angle } или null.
 */
export function celKombo(world, p, n, reach) {
  if (!vkl(world) || n < 2 || !p.kombo || !p.kombo.cel) return null;
  const body = p.kombo.cel;
  if (!body.alive || !((body.downed || 0) > 0)) return null;
  const d = Math.hypot(body.x - p.x, body.y - p.y);
  if (d > reach * KOMBO.dalshe + BODY) return null;
  const to = Math.atan2(body.y - p.y, body.x - p.x);
  const dug = n === 3 ? Math.acos(KOMBO.uzko) : Math.PI / 2;
  if (d > BODY && Math.abs(angleDelta(p.angle || 0, to)) > dug) return null;
  if (!hasSight(world, p.x, p.y, body.x, body.y)) return null;
  const kind = world.enemies.includes(body) ? 'guard' : 'civil';
  return { body, kind, angle: to, kombo: true };
}

/* Узкий третий: тело в узкой дуге перед героем (или вплотную). */
function vUzkoy(p, body) {
  const to = Math.atan2(body.y - p.y, body.x - p.x);
  return Math.hypot(body.x - p.x, body.y - p.y) <= BODY || Math.cos(angleDelta(p.angle || 0, to)) >= KOMBO.uzko;
}

/* Бросить тело со скоростью v вдоль angle: «брошенное» (shove) летит,
   тормозит 0,93 за кадр, о стену — slam, в воду и обрыв — upal. Общая
   дверь третьего удара и броска (src/voin/brosok.js). */
export function otbrositTelo(world, body, angle, v, letit = KOMBO.letit, kak = 'udar') {
  body.vx = Math.cos(angle) * v;
  body.vy = Math.sin(angle) * v;
  body.stagger = Math.max(body.stagger || 0, letit);
  body.shove = Math.max(body.shove || 0, letit);
  zapomnitPolyot(world, body, kak, v);
}

/*
 * После удара n по цели hit (зовёт strike в udar.js, когда сбивание уже
 * сделано). Запомнить жертву; 2-й — почти без толчка; 3-й — отброс.
 */
export function komboPosle(world, p, hit, n) {
  if (!vkl(world) || !hit) return;
  const sila = parametryVoina(silaVoina(world));
  if (hit.kind === 'obekt') {
    if (n === 3) {
      const nx = Math.cos(hit.angle), ny = Math.sin(hit.angle);
      for (const { o } of hit.obekty) if (o.zhiv && o.telo && o.opora !== null) impuls(o, nx, ny, sila.otbrosJ);
      world.events.push({ type: 'voin-otbros', kto: 'obekt', v: sila.otbrosJ, x: p.x, y: p.y });
    }
    return;
  }
  if (!hit.body) return;
  const body = hit.body;
  p.kombo.cel = body;
  if (n === 2 && hit.kombo) {
    body.vx = Math.cos(hit.angle) * KOMBO.tolchok2;
    body.vy = Math.sin(hit.angle) * KOMBO.tolchok2;
  }
  if (n === 3 && vUzkoy(p, body)) {
    otbrositTelo(world, body, hit.angle, sila.otbros);
    world.fx.hitstop = Math.max(world.fx.hitstop || 0, 0.09);
    world.fx.shake = Math.max(world.fx.shake || 0, 8);
    world.events.push({ type: 'voin-otbros', kto: hit.kind, v: sila.otbros, x: body.x, y: body.y, angle: hit.angle });
  }
}
