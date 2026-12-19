/*
 * Огонь перекидывается по помеченному горючему (11.12, Рот, большой заход 2:
 * «огонь перекидывается только по заранее помеченным горючим клеткам с
 * задержкой 0,5 с и видимой искрой»; образец — Far Cry 2: огонь бежит по
 * сухой траве полосой, и видно, куда он пойдёт). Две прошлые попытки
 * рисовали искру поверх случайного распространения химии — на кадре его
 * почти не было: по траве огонь не ползёт, занималась одна солома за деревом.
 *
 * Теперь путь огня задан уровнем: level.goryuchee — [[x, y]], сухая трава
 * (видна заранее, src/view3d/scena/zaklinaniya.js). Горит клетка дорожки —
 * через PEREKID.zaderzhka её соседи по дорожке (4 стороны) занимаются; всё
 * это время от неё к ним летит искра (world.fxIskry, только вид). Залитая
 * водой клетка не занимается — дорожку можно перерезать. Сгоревшая клетка
 * выбывает из дорожки: огонь идёт один раз.
 *
 * PEREKID.on = false — как было: дорожка лежит, огонь по ней не бежит.
 */
import { GROUND } from '../field.js';

export const PEREKID = { on: true, zaderzhka: 0.5, zhizn: 7 };

function dorozhka(world) {
  if (world.goryuchee !== undefined) return world.goryuchee;
  const kl = (world.level && world.level.goryuchee) || [];
  world.goryuchee = kl.length ? new Set(kl.map(([x, y]) => y * world.w + x)) : null;
  world.perekidZhdut = new Map();
  return world.goryuchee;
}

export function perekidShag(world) {
  const d = dorozhka(world);
  if (!d || !PEREKID.on) return;
  const g = world.ground, W = world.w, now = world.time || 0;
  for (const i of [...d]) {
    if (g[i] !== GROUND.FIRE) continue;
    d.delete(i);
    const x = i % W;
    for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) {
      if (j < 0 || !d.has(j) || world.perekidZhdut.has(j) || g[j] === GROUND.FIRE) continue;
      world.perekidZhdut.set(j, now + PEREKID.zaderzhka);
      (world.fxIskry || (world.fxIskry = [])).push({ a: [(i % W) + 0.5, Math.floor(i / W) + 0.5], b: [(j % W) + 0.5, Math.floor(j / W) + 0.5], t0: now, dur: PEREKID.zaderzhka });
    }
  }
  for (const [j, t] of world.perekidZhdut) {
    if (now < t) continue;
    world.perekidZhdut.delete(j);
    if (g[j] === GROUND.WATER || !d.has(j)) continue;
    g[j] = GROUND.FIRE; world.groundLife[j] = PEREKID.zhizn; world.groundAge[j] = 0;
  }
}
