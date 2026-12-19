/*
 * Грохот по расписанию уровня (11.12, Рот: «в Сторожке 7 минут ничего не
 * происходит — событие, угроза или находка в первые 2 минуты»; навык
 * design-game-encounters: «встреча — решение, а не число врагов; одно
 * давление за раз, с предупреждением»; образец — Hitman: звук уводит одного
 * охранника с поста, у игрока окно).
 *
 * level.grohot = { t, x, y, radius, slovo } — на t-й секунде в (x, y) что-то
 * падает с грохотом. Слышит только ближний к месту страж (второй остаётся на
 * посту — пост не пустеет целиком, окно, а не подарок): идёт смотреть по
 * обычному слуху стражи (emitNoise), над ним — его слово, на экране —
 * строка и звук. Потом он возвращается сам, как после любого шума.
 * GROHOT.on = false — как было: никто не уходит.
 */
import { emitNoise } from './zvuk-chasticy.js';

export const GROHOT = { on: true };

export function grohotShag(world) {
  const g = world.level && world.level.grohot;
  if (!GROHOT.on || !g || world.grohotBylo || (world.time || 0) < g.t) return;
  world.grohotBylo = true;
  const T = 32, x = g.x * T, y = g.y * T;
  const zhivye = world.enemies.filter((e) => e.alive && !(e.downed > 0) && e.state !== 'chase');
  if (!zhivye.length) return;
  zhivye.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  const idyot = zhivye[0];
  const ostayutsya = new Set(zhivye.slice(1));
  /* emitNoise исключает одного; второго и дальше — уводим из радиуса временно нельзя,
     поэтому шумим по одному слушателю: радиус — ровно до идущего. */
  const r = Math.hypot(idyot.x - x, idyot.y - y) + 4;
  const krome = zhivye.find((e) => ostayutsya.has(e) && Math.hypot(e.x - x, e.y - y) <= r) || null;
  emitNoise(world, x, y, r, 'grohot', krome);
  if (g.zaderzhka) idyot.zaderzhka = g.zaderzhka;
  /* Зов жителя (Двор): ближний к точке житель говорит своё. */
  if (g.zhitel && world.marks && world.civilians) {
    const civ = world.civilians.filter((c) => c.alive).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (civ) world.marks.push({ x: civ.x, y: civ.y - 22, text: g.zhitel, big: false, life: 3.5, max: 3.5, speech: true, kto: civ });
  }
  if (world.marks && g.slovo) world.marks.push({ x: idyot.x, y: idyot.y - 20, text: g.slovo, big: false, life: 3, max: 3, speech: true, kto: idyot });
  world.events.push({ type: 'grohot', x, y, toast: g.toast || null, zvuk: g.zvuk ?? 'earth' });
}
