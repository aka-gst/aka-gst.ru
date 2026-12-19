/*
 * Эффекты атласами кадров (06.10, отзыв Сергея на ?svecha: «огонь,
 * конечно, слабо выглядит»). Атласы запечены в генераторе NovaFX Workbench
 * 2.4.1 (MIT): учёт и рецепты — assets/ISTOCHNIKI.md, полные JSON
 * генератора лежат рядом с картинками в assets/vfx/ (их игра не грузит —
 * раскладка переписана сюда, сверку держит tests/vfx.mjs).
 *
 * Модуль чистый: ни DOM, ни WebGL. Здесь —
 *   ATLASY         раскладка каждого атласа (столбцы, строки, кадр, время);
 *   kadrAtlasa     номер кадра по времени: петля зацикливается,
 *                  однократный встаёт на последнем;
 *   uvKadra        прямоугольник кадра в долях картинки;
 *   fazaKletki,
 *   masshtabKletki у каждой клетки свой сдвиг и свой рост — пожар из
 *                  двадцати клеток не мигает в такт;
 *   atlas          ленивая загрузка: первый вопрос запускает Image, пока
 *                  картинка не пришла — null, и вызывающий рисует
 *                  по-прежнему (картинка ничего не обязана, как в art.js).
 */

export const VFX_BASE = 'assets/vfx/';
/* Поднять, если атлас перезапечён: ссылка с ?v= минует кэш браузера. */
export const VFX_VERSION = 1;

/*
 * cols × rows кадров по cw × ch точек, w × h — вся картинка; dur —
 * секунды на весь проход; loop — петля; pivot — точка привязки кадра в
 * долях (x слева, y сверху): у пламени — низ огня, у вспышек — середина;
 * blend — 'add' (сложение, светится) или 'alpha' (обычное смешивание:
 * пар прячет то, что за ним, как и в мире).
 */
export const ATLASY = {
  'plamya-petlya': { cols: 8, rows: 4, cw: 128, ch: 176, frames: 32, w: 1024, h: 704, dur: 1, loop: true, pivot: [0.5, 0.94], blend: 'add' },
  'par-oblako': { cols: 6, rows: 4, cw: 160, ch: 160, frames: 24, w: 960, h: 640, dur: 1.2, loop: true, pivot: [0.5, 0.5], blend: 'alpha' },
  arclightning: { cols: 6, rows: 4, cw: 192, ch: 192, frames: 24, w: 1152, h: 768, dur: 0.9, loop: false, pivot: [0.5, 0.5], blend: 'add' },
  frostbloom: { cols: 6, rows: 4, cw: 192, ch: 192, frames: 24, w: 1152, h: 768, dur: 1.5, loop: false, pivot: [0.5, 0.5], blend: 'add' },
  dustimpact: { cols: 6, rows: 4, cw: 192, ch: 192, frames: 24, w: 1152, h: 768, dur: 1.4, loop: false, pivot: [0.5, 0.5], blend: 'add' },
  /* Выбор Сергея 11.12 (docs/vybor/vfx-kodeks.html, tm-vybor-vfx): текстуры
     Кодекса — один кадр на чёрном под сложение; во вспышке растёт и гаснет
     (kodeks: true, vspyshki.js). Петли пламени и пара остаются NovaFX. */
  'kodeks-ogon': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.7, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
  'kodeks-iskra': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.5, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
  'kodeks-molniya': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.35, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
  'kodeks-tok-voda': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.6, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
  'kodeks-vsplesk': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.5, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
  'kodeks-par': { cols: 1, rows: 1, cw: 256, ch: 256, frames: 1, w: 256, h: 256, dur: 0.9, loop: false, pivot: [0.5, 0.5], blend: 'add', kodeks: true },
};

/*
 * Тон эффектов — числа в одном месте (как FIRE_TONE у света пожара).
 * plamya.h — высота кадра пламени в клетках (сам огонь в кадре — нижние
 * ~95%); alpha — прозрачность сложения у края пожара, crowd — насколько
 * тускнеет язык внутри пожара на каждого горящего соседа (сложение
 * двадцати клеток иначе выжигает середину добела, отзыв 04.10, п.14);
 * tint — тёплый множитель: белое ядро атласа на полу читалось бы
 * лампой, а не огнём. Атлас — картинка поверх; свет пожара остаётся
 * точечным (FIRE_TONE, zhivaya.js), этим числом не трогается.
 */
export const VFX_TONE = {
  plamya: { h: 2.1, alpha: 0.7, crowd: 0.12, tint: [1, 0.82, 0.62], spread: 0.26 }, /* 06.10: глазами на ?svecha — при h 1.2 пожар читался рядами свечек */
  svecha: { h: 0.34, alpha: 0.9, tint: [1, 0.9, 0.75] },
  par: { alpha: 0.5, size: 2.6, tint: [0.88, 0.92, 0.96] },
  vspyshka: { alpha: 0.85 },
};

/*
 * Номер кадра на секунде t от начала эффекта. Петля: t по модулю
 * длительности (и отрицательное — тоже в петлю). Однократный: до начала —
 * первый кадр, после конца — последний (стоит, а не прыгает в начало);
 * погас он или нет, решает zhivoyAtlas — кадр не обязан это знать.
 */
export function kadrAtlasa(a, t) {
  const n = a.frames;
  if (a.loop) {
    const u = ((t % a.dur) + a.dur) % a.dur;
    return Math.min(n - 1, Math.floor((u / a.dur) * n));
  }
  if (!(t > 0)) return 0;
  return Math.min(n - 1, Math.floor((t / a.dur) * n));
}

/* Однократный эффект ещё идёт: петля — всегда. */
export function zhivoyAtlas(a, t) {
  return a.loop || (t >= 0 && t < a.dur);
}

/*
 * [u0, v0, u1, v1] кадра i: v от верха картинки (текстура грузится без
 * переворота). Край втянут на полточки: линейная выборка иначе тянула бы
 * соседний кадр по кромке.
 */
export function uvKadra(a, i) {
  const c = i % a.cols, r = Math.floor(i / a.cols);
  const hu = 0.5 / a.w, hv = 0.5 / a.h;
  return [(c * a.cw) / a.w + hu, (r * a.ch) / a.h + hv, ((c + 1) * a.cw) / a.w - hu, ((r + 1) * a.ch) / a.h - hv];
}

/* Своё на клетку: сдвиг фазы в долях прохода и рост 0.88–1.12. Хеш тот же,
   что M.hash2 (view3d/math.js), — переписан, чтобы модуль ни от чего не
   зависел и читался плоским видом. */
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const fazaKletki = (i) => hash2(i, 911);
export const masshtabKletki = (i) => 0.88 + 0.24 * hash2(917, i);

/* ---------------------------------------------------------
   ЛЕНИВАЯ ЗАГРУЗКА
   --------------------------------------------------------- */

const images = new Map();

/*
 * Картинка атласа или null. Первый вопрос о имени запускает загрузку;
 * ответ null, пока она не пришла, и навсегда null, если не пришла вовсе
 * (нет файла, нет Image в node). Кадр не ждёт: вызывающий рисует
 * прежнее.
 */
export function atlas(name) {
  if (!ATLASY[name]) {
    /* Наша ошибка вызова — громко, а не тихий null (свод, п.7р). */
    console.warn(`vfx: нет атласа «${name}»`);
    return null;
  }
  let rec = images.get(name);
  if (!rec) {
    rec = { image: null, ready: false };
    images.set(name, rec);
    if (typeof Image !== 'undefined') {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => { rec.ready = true; };
      image.src = `${VFX_BASE}${name}.png?v=${VFX_VERSION}`;
      rec.image = image;
    }
  }
  return rec.ready ? rec.image : null;
}

/* Только для проверок в node: «картинка пришла» без браузера. */
export function podstavitAtlas(name, image) {
  images.set(name, { image, ready: Boolean(image) });
}
