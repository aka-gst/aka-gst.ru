/*
 * Камера: ЗАСТАВКА ЗА МЕНЮ (слова Сергея 22.10: «заставка для меню — да,
 * нужна»). Пока на экране первое меню деревни v2 (src/glavnoe/menyu.js,
 * world.zastavka), камера не держит героя, а медленно плывёт по деревне
 * замкнутым маршрутом через её места — от причала к площади, к мосту и
 * воротам башни, на восток к камню Никиты и капищу и обратно — и чуть
 * поворачивается. Мир при этом стоит (сцена 'menu'), движется только кадр.
 *
 * Без DOM: маршрут и шаг — здесь, кадр строит createCamera
 * (kamera/sozdat.js, bounds.zastavka), включает изометрия игры
 * (igra/kadr.js). Часы — часы отрисовки, не мира: мир в меню стоит.
 *
 *   ВКЛЮЧАЕТ  world.zastavka (ставит меню, снимает выбор прохождения).
 *   СКОРОСТЬ  ZASTAVKA.skorost клеток в секунду по маршруту — медленно,
 *             чтобы печь кадра (куски пола) успевала и кадр не стоил
 *             больше игрового; план — общий (ZASTAVKA.zoom), не дальше.
 *   ПОСЛЕ     выбор прохождения даёт новый мир без флага — кадр сразу на
 *             герое (snapNext на новый мир, igra/sozdat.js).
 *
 * Проверка — tests/zastavka.mjs; поломка ZASTAVKA.on = false — камера
 * за меню стоит на герое, проверка «кадр движется» краснеет.
 */

export const ZASTAVKA = { on: true, skorost: 1.6, povorot: 0.035, zoom: 0 };

/* Места маршрута по именам level.put (деревня v2, src/derevnya2/karta.js). */
const MESTA = ['start', 'ploshchad', 'most', 'vorota', 'kamenNikity', 'kapishche', 'ploshchad'];

/* Маршрут в клетках: места этажа, а без них — круг около середины карты. */
export function marshrut(world) {
  const put = world.level && world.level.put;
  const pts = [];
  if (put) {
    for (const imya of MESTA) {
      const m = put[imya];
      if (Array.isArray(m) && m.length >= 2 && Number.isFinite(m[0])) pts.push([m[0] + 0.5, m[1] + 0.5]);
    }
  }
  if (pts.length >= 3) return pts;
  const cx = world.w / 2, cz = world.h / 2, r = Math.min(world.w, world.h) / 4;
  return Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i * Math.PI / 4) * r, cz + Math.sin(i * Math.PI / 4) * r]);
}

/* Catmull–Rom по замкнутому списку: гладко, без углов на местах. */
function tochka(pts, i, u) {
  const n = pts.length;
  const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
  const u2 = u * u, u3 = u2 * u;
  return [0, 1].map((a) => 0.5 * ((2 * p1[a]) + (-p0[a] + p2[a]) * u + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * u2
    + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * u3));
}

/* Кривая разбита на мелкие куски равной длины: скорость по ней ровная. */
function razmetka(pts) {
  const sample = [];
  for (let i = 0; i < pts.length; i += 1) for (let k = 0; k < 24; k += 1) sample.push(tochka(pts, i, k / 24));
  const dlina = [0];
  for (let i = 1; i <= sample.length; i += 1) {
    const a = sample[i - 1], b = sample[i % sample.length];
    dlina.push(dlina[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { sample, dlina, vsego: dlina[dlina.length - 1] };
}

export function sozdatZastavku() {
  return { world: null, t: 0, put: null, yaw: 0 };
}

/* Где на маршруте камера через s клеток пути. */
export function naPuti(r, s) {
  const d = ((s % r.vsego) + r.vsego) % r.vsego;
  let lo = 0, hi = r.dlina.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.dlina[mid] <= d) lo = mid; else hi = mid; }
  const a = r.sample[lo], b = r.sample[(lo + 1) % r.sample.length];
  const k = (d - r.dlina[lo]) / Math.max(1e-9, r.dlina[lo + 1] - r.dlina[lo]);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/*
 * Шаг заставки: dt — секунды отрисовки. Ответ: { focus (клетки), zoom,
 * povorot (рад/с) } или null — заставки нет.
 */
export function zastavkaShag(z, world, dt) {
  if (!ZASTAVKA.on || !world || !world.zastavka) return null;
  if (world !== z.world) Object.assign(z, sozdatZastavku(), { world, put: razmetka(marshrut(world)) });
  z.t += Math.max(0, Math.min(0.1, dt || 0));
  return { focus: naPuti(z.put, z.t * ZASTAVKA.skorost), zoom: ZASTAVKA.zoom, povorot: ZASTAVKA.povorot };
}
