/*
 * ВОИН: ОТБИТЬ ДАЛЬНЮЮ АТАКУ (27.10, этап 7; разбор —
 * docs/RAZBOR-SVOIH-IGR-2026-10-27.md В.4 и поправка «2.5 + В.4 — один
 * глагол»: точный блок SUPA а60, `src/arena-shards.js` contact).
 *
 * Что летит в героя в деревне v2: порча двух заклинателей на мосту заставы
 * (56,21 и 59,21; `hex`, src/mir/oruzhie.js, fireGun) — стреляют, когда
 * героя заметили. Брошенного в героя нет: стража не бросает, вещь от
 * броска героя в героя не летит. Камней из толпы («Стенка на стенку»,
 * KVESTY-KAK-DELAT §5б.2) в мире ещё нет — записано в отчёте этапа.
 *
 *   НАЖАТИЕ   V (удар посохом) — в любой миг, и в откате тоже: миг нажатия
 *             запоминается (otbivNazhatie, зовёт staffStep в udar.js).
 *   ОКНО      снаряд дошёл до тела не позже VOIN.SILA[sila].otbivOkno после
 *             нажатия: у воина 0,12 с (7 кадров а60 — 0,117 с), до звания
 *             0,06 с. Раньше нажал — окно прошло, позже — уже попало.
 *   СПЕРЕДИ   только спереди: снаряд перед лицом героя (cos > OTBIV.speredi,
 *             dot > 0,10 у а60). В спину посох не помогает.
 *   ОБРАТНО   скорость ×otbivV (воин 0,95, до звания 0,62) прямо назад — в
 *             того, кто стрелял. Снаряд «свой» VOIN.SILA[sila].svoyo с
 *             (воин 1,33 с — 80 кадров а60): бьёт стражу и жителей как
 *             выстрел героя (своя стихия заклинателя не берёт — он
 *             оглушён, src/mir/stoikost.js, resisted), толкает вещи на пути
 *             (puliaVObekt) и бьёт лампы, потом снова чужой. Окно — время,
 *             а не штука: два снаряда в одном окне отбиты оба (блок а60
 *             держит 7 кадров, всё, что в них пришло).
 *   НЕ ЛОМАЕТ клетки по пути, как чужой снаряд и до отбива: замер 27.10 —
 *             порча земли, отбитая веществом, ломала мост под ногами героя
 *             (MOST — дерево, земля его рушит) и герой падал в ущелье.
 *             Вещество снаряду не даётся; цепь — от того, во что попал.
 *   РОСТ      удачный отбив растит «Посох» (действие с последствием).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/voin-otbiv.mjs обязан покраснеть):
 *   OTBIV.on = false      — не отбить ничего;
 *   OTBIV.speredi = -2    — отбивает и в спину (проверка «сзади» краснеет).
 */

import { angleDelta } from '../mir/konstanty.js';
import { spark, pop } from '../mir/zvuk-chasticy.js';
import { dobavit } from '../navyki/rost.js';
import { silaVoina, parametryVoina } from './sila.js';

export const OTBIV = { on: true, speredi: 0.10 };

/* Нажатие V этого кадра — запомнить миг (край нажатия, не удержание). */
export function otbivNazhatie(world, p, intent) {
  const nazhal = Boolean(intent && intent.strike) && !p.otbivBylo;
  p.otbivBylo = Boolean(intent && intent.strike);
  if (nazhal) p.otbivT = world.time;
}

/* Сколько секунд назад нажат V (Infinity — не нажимали). */
export const sNazhatiya = (world) => {
  const t = world.player.otbivT;
  return t === undefined || t === null ? Infinity : world.time - t;
};

/*
 * Снаряд врага дошёл до тела героя (src/mir/snaryady.js, ветка чужого
 * снаряда). true — отбит: летит обратно «своим», героя не задел.
 */
export function otbit(world, bullet) {
  const sila = silaVoina(world);
  if (!OTBIV.on || !sila) return false;
  const p = world.player;
  const par = parametryVoina(sila);
  const s = sNazhatiya(world);
  if (!(s >= 0 && s <= par.otbivOkno + 1e-9)) return false;
  const to = Math.atan2(bullet.y - p.y, bullet.x - p.x);
  if (Math.cos(angleDelta(p.angle || 0, to)) <= OTBIV.speredi) return false;
  const v = Math.hypot(bullet.vx, bullet.vy) * par.otbivV;
  const nazad = Math.atan2(-bullet.vy, -bullet.vx);
  bullet.vx = Math.cos(nazad) * v;
  bullet.vy = Math.sin(nazad) * v;
  bullet.from = 'player';
  bullet.otbit = par.svoyo;
  bullet.life = Math.max(bullet.life, par.svoyo + 0.3);
  bullet.ox = bullet.x;
  bullet.oy = bullet.y;
  p.angle = to;
  p.swingHit = 0.2;
  world.fx.hitstop = Math.max(world.fx.hitstop || 0, 0.055);
  world.fx.shake = Math.max(world.fx.shake || 0, 4);
  spark(world, bullet.x, bullet.y, nazad, 1.4, 10, '#fff2c0', 180);
  pop(world, bullet.x, bullet.y, 10, '255,242,192');
  world.events.push({ type: 'voin-otbil', sila, s: Math.round(s * 1000) / 1000, v: Math.round(v), x: bullet.x, y: bullet.y, angle: nazad, elements: bullet.elements || [] });
  dobavit(world, 'posoh');
  return true;
}

/* Шаг: отбитое «своё» только svoyo секунд, потом снова чужое. */
export function shagOtbitogo(world, dt) {
  for (const b of world.bullets || []) {
    if (!(b.otbit > 0)) continue;
    b.otbit -= dt;
    if (b.otbit <= 0) b.from = 'enemy';
  }
}
