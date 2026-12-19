/*
 * Несгораемые клетки этажа (level.nesgoraemye, [[x, y]]). Для правил химии
 * (src/khimiya-mir.js) такая клетка — дорога: огонь по ней идёт, но не ломает;
 * прицел (src/aim.js) её не предлагает — заряд о неё гаснет, человек видел бы
 * «стреляю — ничего». Причал у старта деревни v2: первый выстрел новичка
 * сжигал его, выход к лодкам становился островом (приёмка Fable 27.11,
 * src/derevnya2/pristan.js).
 */
const NABOR = new WeakMap();

export function naborNesgoraemyh(world) {
  let nes = NABOR.get(world);
  if (!nes) {
    nes = new Set(((world.level && world.level.nesgoraemye) || []).map(([x, y]) => y * world.w + x));
    NABOR.set(world, nes);
  }
  return nes;
}

export const nesgoraemaya = (world, i) => naborNesgoraemyh(world).has(i);
