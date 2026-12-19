/*
 * ТЕХНОМАГИЯ — прицел мышью в объёме (отзыв Сергея 22.10, п.13 и 19).
 *
 * «Огонь, навёл на плитку на земле — стреляет вперёд, а не в неё»; «стою
 * на бочке, целюсь в другую бочку, подсветка показывает, что попадёт,
 * стреляю — улетает в другую сторону». Подсветка под курсором — это
 * pickWorld (src/view3d/vvod.js): фигура, объект, высокая клетка, пол. До
 * 22.10 выстрел брал у неё только угол, и ещё дважды отходил от неё:
 *
 *   1. клик выбирал цель «ближайшую к точке клика» в радиусе 90 точек
 *      (aim.js, targetNear — это правило для пальца) и держал её, чем бы
 *      ни водили дальше: подсветка шла за курсором, а выстрелы — в ту
 *      цель (стог, дверь, страж в трёх клетках от бочки);
 *   2. автонаводка мыши (assistAim) докручивала угол на стража в 3,4° от
 *      курсора;
 *   3. снаряд летел до конца дальности на высоте героя (src/mir/pricel.js).
 *
 * Теперь в объёме мышь целит ровно в то, что подсвечено: угол на точку,
 * сама точка с высотой — в намерение (aimPoint), клик ничего «рядом» не
 * выбирает. Выбор Tab держится, пока мышь не сдвинулась после него.
 * Плоский вид не трогается: там подсветки под курсором нет, и принятое в
 * 2D правило остаётся (свод, п.15).
 *
 * Без DOM: зовёт src/glavnoe/namerenie.js, проверяет tests/lico-i-pricel.mjs.
 * MYSH.tochno = false — поломка для проверки: прежние угол с автонаводкой
 * и выбор «ближайшего» кликом.
 */

import { assistAim, targetNear } from '../aim.js';

export const MYSH = { tochno: true };

/* at — точка под курсором (renderer.toWorld): { x, y, kind, h }. */
export function myshPricel(world, at, { iso, cone }) {
  const p = world.player;
  const angle = Math.atan2(at.y - p.y, at.x - p.x);
  if (!iso || !MYSH.tochno || !at.kind || at.kind === 'none') {
    return { aimAngle: assistAim(world, angle, cone), aimPoint: null };
  }
  return { aimAngle: angle, aimPoint: { x: at.x, y: at.y, h: Number.isFinite(at.h) ? at.h : 0, kind: at.kind } };
}

/*
 * Клик или тап по полю: что выбрать целью. Палец (и плоский вид) — как
 * было: ближайшее к точке в щедром радиусе. Мышь в объёме — ничего: она
 * целит курсором, и выбранная рядом цель увела бы выстрел мимо подсветки.
 */
export function vyborKlikom(world, at, { iso, palec }) {
  if (iso && !palec && MYSH.tochno) return null;
  const voda = palec && tochkaVody(world, at, world.player && world.player.stack);
  if (voda) return voda;
  return targetNear(world, at.x, at.y);
}

/*
 * Ток пальцем в воду (11.12, слово Сергея «б»): в руке вещество с током и
 * тап лёг на воду, не на тело — выбор не ближайший страж, а сама точка: ток
 * пойдёт по луже, а с неё на всех, кто в ней стоит. Тап прямо по стражу
 * (ближе 0,6 клетки к телу) — по-прежнему удар в стража. До 11.12 тап по
 * луже у стражи всегда выбирал стражу: «намочи и ударь в лужу» на телефоне
 * не делался нарочно. Только ток и только вода. TOK_V_VODU.on = false — как было.
 * Две двери тапа: на ходу — здесь (vyborKlikom), в тактической паузе (герой
 * стоит) — очередь src/vvod/ochered.js: там тап мимо тела давал точку без
 * высоты, и молния летела дальше точки — в стража за лужей.
 */
export const TOK_V_VODU = { on: true, telo: 19 };
const VODA = 1;
export function tochkaVody(world, at, stack) {
  if (!TOK_V_VODU.on || !world.ground || !world.player) return null;
  if (!(stack || []).includes('bolt')) return null;
  const T = 32, kx = Math.floor(at.x / T), ky = Math.floor(at.y / T);
  if (kx < 0 || ky < 0 || kx >= world.w || ky >= world.h || world.ground[ky * world.w + kx] !== VODA) return null;
  const tela = [...(world.enemies || []), ...(world.zhiteli || [])];
  if (tela.some((b) => b && b.alive !== false && Math.hypot(b.x - at.x, b.y - at.y) < TOK_V_VODU.telo)) return null;
  return { x: at.x, y: at.y, tochkaVody: true };
}

/* Выбор Tab или пальцем держится, пока мышь не сдвинулась после него. */
export function myshSnyalaVybor({ iso, palec, mouseMovedAt, pickedAt }) {
  return Boolean(iso && !palec && MYSH.tochno && mouseMovedAt > pickedAt);
}
