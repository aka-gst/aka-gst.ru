/*
 * ВОИН: СИЛА ГЛАГОЛА (27.10, этап 7; решения Сергея —
 * docs/RESHENIYA-KLASSY-2026-10-27.md, числа — docs/RAZBOR-SVOIH-IGR-2026-10-27.md
 * В.4, В.5, 2.5 и docs/RAZBOR-NOXI-KLASSY-2026-10-27.md «Ритм клинка»).
 *
 * «Одна химия, разные руки»: маг создаёт стихию, вор её крадёт, воин
 * ДВИГАЕТ ТЕЛА В ХИМИЮ — швыряет горящую бочку в сено, стража в лужу под
 * ток, отбивает дальнее. Три глагола, все на старых кнопках:
 *   комбо посоха   V три раза в ритм — третий отбрасывает (src/voin/kombo.js);
 *   отбив          V в окно перед попаданием снаряда спереди (src/voin/otbiv.js);
 *   поднять/бросить  ПУСК с пустой очередью у вещи или лежачего стража
 *                  (src/voin/brosok.js).
 *
 * Посох и руки есть у всех, поэтому глагол есть у каждого в слабом виде,
 * звание «воин» (src/navyki/zvanie.js: ядро посох и метание) его усиливает —
 * так же, как у вора (VOR.bezZvaniya, src/vor/karman.js):
 *   до звания   'slabo': третий удар отбрасывает на ~1,5 клетки, окно отбива
 *               0,06 с и отбитое летит ×0,62, «своё» 0,6 с;
 *   воин        'voin':  отброс ~3 клетки, окно 0,12 с (7 кадров а60), ×0,95,
 *               «своё» 1,33 с (80 кадров а60).
 *   VOIN.bezZvaniya = 'net' — без звания глагола нет совсем: один удар, как
 *               до этапа 7, без отбива, не поднять ничего (ведро деревни —
 *               не глагол воина, src/derevnya/nosha.js, остаётся у всех).
 *
 * СИЛА РУК — одна шкала, честно числом: поднять можно вещь с массой ≤ силы.
 *   сила = 15 + 4 × (посох + метание) + 45 за звание «воин», не больше 120.
 *   Массы — src/obekty/obekt.js (свеча 1, сено 12, ящик 30, бочка 40,
 *   сундук 90, костёр 400), тело стража — VOIN.massaTela (60, как герой).
 *   Новичок (15) поднимет свечу и сено, бочку — нет. Бочка (40) без звания
 *   — при посохе и метании в сумме ≥ 6,25; это почти всегда и есть звание.
 *   Страж (60) — со званием (≥ 60 при любом пути к нему). Порог 15/45 —
 *   предложение разбора, не код Сергея (В.5).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/voin-*.mjs обязаны покраснеть):
 *   VOIN.on = false           — глагола нет ни у кого;
 *   VOIN.bezZvaniya = 'net'   — без звания глагола нет (контроль, не поломка).
 */

import { vkl, znach } from '../navyki/model.js';
import { zvanieGeroya } from '../navyki/zvanie.js';

export const VOIN = {
  on: true,
  bezZvaniya: 'slabo',             /* 'slabo' — слабый глагол до звания; 'net' — без звания нет */
  SILA: {
    /* otbros — скорость отброса третьим ударом, точек/с (тело тормозит
       0,93 за кадр: ~0,24 с·v — путь); otbrosJ — импульс вещи третьим. */
    slabo: { otbros: 220, otbrosJ: 6000, otbivOkno: 0.06, otbivV: 0.62, svoyo: 0.6 },
    voin: { otbros: 420, otbrosJ: 14000, otbivOkno: 0.12, otbivV: 0.95, svoyo: 1.33 },
  },
  sila: { baza: 15, naNavyk: 4, zvanie: 45, potolok: 120 },
  massaTela: 60,
};

/* Сила глагола сейчас: 'voin', 'slabo' или null — глагола нет. */
export function silaVoina(world) {
  if (!VOIN.on || !vkl(world)) return null;
  if (zvanieGeroya(world) === 'voin') return 'voin';
  return VOIN.bezZvaniya === 'net' ? null : 'slabo';
}
export const parametryVoina = (sila) => VOIN.SILA[sila] || null;

/* Сила рук героя — число (см. шапку). Без глагола — 0: поднять нечего. */
export function silaRuk(world) {
  if (!silaVoina(world)) return 0;
  const s = VOIN.sila;
  const navyk = znach(world, 'posoh') + znach(world, 'metanie');
  const zv = zvanieGeroya(world) === 'voin' ? s.zvanie : 0;
  return Math.min(s.potolok, s.baza + s.naNavyk * navyk + zv);
}
