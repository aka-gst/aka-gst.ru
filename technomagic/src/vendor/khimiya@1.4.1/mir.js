/*
 * ХИМИЯ МИРА — интерфейс «мир» (v1.1.0, 26.10, граница утверждена Сергеем).
 *
 * Живой мир (лужа, пожар, лёд, грязь, пар, масло; разряд по воде и железу;
 * цепочки разрушения; что сделает удар или толчок с вещью; последствия)
 * живёт в модуле, а сетка уровня, хранение поля, физика, тела, смерть,
 * звук и частицы — в игре. Модуль не импортирует из игры ничего: игра
 * строит объект «мир» у себя (прокладкой) и передаёт его первым параметром
 * каждой функции живого мира. Всё, что модуль знает об игре, — ниже.
 *
 * РАЗМЕРЫ
 *   w, h                     клеток по ширине и высоте
 *   kletka                   сторона клетки в точках
 * КЛЕТКА (вид клетки — номер игры; имена — как в predmety.js и pol.js)
 *   TILE                     имя вида → номер (FLOOR, DEEP, FROZEN, MIRE,
 *                            OBRYV, PIT и все из predmety.js, pol.js)
 *   vidKletki(i)             прочитать вид клетки i
 *   zadatVidKletki(i, v)     записать (что перерисовать — забота игры)
 *   predmet(v)               описание предмета вида v или null — то, что
 *                            выводит pravila-slabosti.js (vyvestiPredmety)
 *   slabosti(v)              черты, которые ломают вид v, или null
 *   neProyti(v)              вид не пускает тело (лужа на нём не лежит)
 * ПОЛЕ (числа по индексу клетки; массивы хранит игра, модуль читает и пишет)
 *   pole.vid                 Uint8Array   вещество на полу (GROUND, pole.js)
 *   pole.zhizn               Float32Array сколько ещё лежит, с
 *   pole.vozrast             Float32Array сколько уже лежит, с
 *   pole.krasnyyLed          Uint8Array   лёд из крови (тает в кровь)
 *   pole.maslo               Uint8Array   флаги масла (maslo.js: VODA, GORIT, POSHLO)
 *   pole.derzhit             Float32Array задержка повторного срабатывания клетки
 *   khim                     состояния предметов на клетках (kletki.js, sozdatKhim)
 *   masloSlovo               память «одно слово на одну вспышку масла»
 *                            (чтение и запись; хранит игра)
 * ВРЕМЯ
 *   chasy()                  часы мира, с
 *   ruk()                    сколькими руками выпущено то, что сейчас меняет
 *                            мир (в событие altered)
 * ТЕЛА (живые существа; поля x, y, alive, wet, burning, maslo)
 *   tela(x, y, r)            тела в постоянном порядке; без r — все
 *   igrok()                  тело игрока
 *   veshchi()                объекты физики (поля x, y, zhiv, opora, predmet,
 *                            slabosti, khim — запись sostoyaniya.js, vid, id)
 *   tolknut(o, nx, ny, j)    импульс вещи (масса × скорость)
 *   tolknutVerh(o, nx, ny, v) толчок верхушки стоящего на ударенном
 *   podbrosit(o, vz)         подбросить вещь (скорость вверх)
 *   ogonyok(o)               у вида вещи свой огонёк (свеча): тепло его
 *                            зажигает, вода гасит
 * НАРУЖУ (вместо прямых вызовов звука, частиц и событий)
 *   sobytie(e)               событие мира ({ type, ... })
 *   iskry(x, y, ugol, razbros, skolko, cvet, skorost)
 *   shum(x, y, r, istochnik) шум, который слышит стража
 *   bryzgi(x, y, r)          брызги разлива
 *   tryaska(n), vspyshka(n), zamiranie(n) — кадр (не меньше n)
 *   oblako(x, y, r, vid)     пар или пыль; oblaka() — список облаков
 *   pozzhe(s, fn)            отложенный шаг: fn через s секунд
 * ХОДЫ ИГРЫ (то, что модуль просит, а исполняет игра)
 *   polozhit(kletki, veshchestvo, tochka, sila) — вещество на клетки той же
 *                            дверью, что у снаряда (у игры — ров, потом пол;
 *                            без рва — pole.js, paint)
 *   razryad(x, y, veshchestvo) — разряд целиком: кого бьёт — razryad.js, а
 *                            оглушение и смерть — игра
 *   naBereg()                тела над водой — на ближайший край
 *   zasluga(imya, x, y)      засчитать последствие (системная комната)
 *   pitanie(m)               щиток замкнули или взломали (m.tochno)
 *   mnozhitel()              во сколько раз крупнее пар и пожар реакций
 *
 * Чего не хватает — громкое падение при сборке мира (proverkaMira), а не
 * тихое «ничего не случилось» на третьей минуте игры (свод п.7р).
 */

export const CHLENY_MIRA = [
  'w', 'h', 'kletka',
  'TILE', 'vidKletki', 'zadatVidKletki', 'predmet', 'slabosti', 'neProyti',
  'pole', 'khim', 'chasy', 'ruk',
  'tela', 'igrok', 'veshchi', 'tolknut', 'tolknutVerh', 'podbrosit', 'ogonyok',
  'sobytie', 'iskry', 'shum', 'bryzgi', 'tryaska', 'vspyshka', 'zamiranie', 'oblako', 'oblaka', 'pozzhe',
  'polozhit', 'razryad', 'naBereg', 'zasluga', 'pitanie', 'mnozhitel',
];
const POLE = ['vid', 'zhizn', 'vozrast', 'krasnyyLed', 'maslo', 'derzhit'];

/* Проверка прокладки: всех ли членов дала игра. Бросает со списком. */
export function proverkaMira(mir) {
  const net = CHLENY_MIRA.filter((k) => !(k in mir));
  if (mir.pole && typeof mir.pole === 'object') for (const k of POLE) if (!(k in mir.pole)) net.push(`pole.${k}`);
  if (net.length) throw new Error(`khimiya: у мира нет ${net.join(', ')} (src/mir.js — что модуль ждёт от игры)`);
  return mir;
}

/* =========================================================
   ГЕОМЕТРИЯ КЛЕТОК
   ========================================================= */

/* Центр клетки в мире — для событий и облаков. */
export function centr(mir, at) {
  return { x: ((at % mir.w) + 0.5) * mir.kletka, y: (((at / mir.w) | 0) + 0.5) * mir.kletka };
}

/* Соседи по четырём сторонам — «касаются боком». */
export function sosedi(mir, at) {
  const tx = at % mir.w;
  const ty = (at / mir.w) | 0;
  const out = [];
  if (tx + 1 < mir.w) out.push(at + 1);
  if (tx > 0) out.push(at - 1);
  if (ty + 1 < mir.h) out.push(at + mir.w);
  if (ty > 0) out.push(at - mir.w);
  return out;
}

/* Клетки предметов в круге — то, что накрыло облако или пожар. */
export function vKruge(mir, cx, cy, r) {
  const T = mir.kletka;
  const out = [];
  const rr = Math.ceil(r / T);
  const tx = Math.floor(cx / T);
  const ty = Math.floor(cy / T);
  for (let y = ty - rr; y <= ty + rr; y += 1) {
    for (let x = tx - rr; x <= tx + rr; x += 1) {
      if (x < 0 || y < 0 || x >= mir.w || y >= mir.h) continue;
      if (Math.hypot((x + 0.5) * T - cx, (y + 0.5) * T - cy) > r) continue;
      out.push(y * mir.w + x);
    }
  }
  return out;
}

/* Индекс клетки под точкой, -1 — вне карты. */
export function groundIndex(mir, x, y) {
  const tx = Math.floor(x / mir.kletka);
  const ty = Math.floor(y / mir.kletka);
  if (tx < 0 || ty < 0 || tx >= mir.w || ty >= mir.h) return -1;
  return ty * mir.w + tx;
}

/* Клетка под точкой, прижатая к краю карты (вещь, вылетевшая за край,
   разбивается на крайней клетке). */
const prizhat = (v, a, b) => (v < a ? a : v > b ? b : v);
export function kletkaPod(mir, x, y) {
  const tx = prizhat(Math.floor(x / mir.kletka), 0, mir.w - 1);
  const ty = prizhat(Math.floor(y / mir.kletka), 0, mir.h - 1);
  return ty * mir.w + tx;
}

/* Наборы клеток под формы заклинаний (круг, конус, линия). */
export function tilesInCircle(mir, cx, cy, radius) {
  const T = mir.kletka;
  const out = [];
  const r = Math.ceil(radius / T);
  const tx = Math.floor(cx / T);
  const ty = Math.floor(cy / T);

  for (let y = ty - r; y <= ty + r; y += 1) {
    for (let x = tx - r; x <= tx + r; x += 1) {
      if (x < 0 || y < 0 || x >= mir.w || y >= mir.h) continue;
      const px = x * T + T / 2;
      const py = y * T + T / 2;
      if (Math.hypot(px - cx, py - cy) > radius) continue;
      out.push(y * mir.w + x);
    }
  }

  return out;
}

export function tilesInCone(mir, cx, cy, angle, reach, arc) {
  const T = mir.kletka;
  const out = [];
  for (const idx of tilesInCircle(mir, cx, cy, reach)) {
    const x = (idx % mir.w) * T + T / 2;
    const y = ((idx / mir.w) | 0) * T + T / 2;
    let d = Math.atan2(y - cy, x - cx) - angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) <= arc / 2) out.push(idx);
  }
  return out;
}

export function tilesAlongLine(mir, x1, y1, x2, y2, width = mir.kletka * 0.7) {
  const T = mir.kletka;
  const seen = new Set();
  const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (T / 2)));

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    for (const idx of tilesInCircle(mir, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width)) {
      seen.add(idx);
    }
  }

  return [...seen];
}

/* Возьмёт ли это вещество этот вид клетки: одна дверь на все места. */
export function brokenBy(mir, tile, traits) {
  const need = mir.slabosti(tile);
  if (!need || !traits) return false;
  return need.some((trait) => traits[trait]);
}
