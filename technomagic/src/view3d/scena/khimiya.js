/*
 * Печь этажа (объём): предметы химии мира, которых не было до 06.10 —
 * бревенчатая стена и бочка масла (docs/KHIMIYA.md, шаг 2–3). Состояния
 * (обугленность, нагрев, пламя, влага, искры) рисуются не здесь, а живым
 * слоем каждый кадр (src/view3d/igra/khimiya.js): печь — то, что стоит.
 */

import { Geo, SURF } from '../engine.js';
import { WALL_H } from '../camera.js';
import { at, tileAt, TORUS, CYL, SPHERE } from './obshchee.js';
import { TILE } from '../../level.js';
import { STENA_DVERI } from '../../level/dveri.js';
import { PROPORCII } from '../masshtab.js';
import { blob } from './predmety.js';

export const BREVNO = Geo.cylinder(1, 1, 1, 10, false);
export const TOREC = Geo.ring(0, 1, Math.PI * 2, 12);

/*
 * БРЕВЕНЧАТАЯ СТЕНА КАК СРУБ (22.10, отзыв Сергея п.33 «стены соединены
 * криво»; до этого каждая клетка клала свои брёвна вдоль одной оси с
 * торцами на обеих границах клетки: шов-торец на каждом метре стены, в углу
 * перпендикулярная стена обрывалась у границы, в Т-стыке оставалась щель,
 * а торцы стояли под 45°).
 *
 * Теперь:
 *   венцы по x лежат на «чётной» высоте, венцы по z — на полбревна выше
 *   (как в настоящем срубе), поэтому в углу брёвна двух стен перекрещиваются
 *   (с 27.10 — «в лапу», вровень с гранью поперечной стены; «в чашу» с
 *   выпуском SRUB.vypusk — под флагом ?chasha, см. ниже);
 *   вдоль стены бревно идёт от границы до границы клетки без торца — шва
 *   между клетками нет; торец только на свободном конце и на выпуске угла;
 *   в Т-стыке примыкающая стена доходит до сквозной и не проходит её
 *   насквозь;
 *   стыком считается соседняя стена любого материала, дверь, окно, плетень
 *   (src/level/dveri.js, STENA_DVERI) — у двери бревно упирается в косяк.
 *
 * planSruba(tileAt, tx, ty) — чистые данные (проверка tests/derevnya2-
 * sruby.mjs), brevna() — их же в печь.
 */
/*
 * УГЛЫ «В ЛАПУ» (27.10, отзыв Сергея: «ты не можешь сделать просто
 * квадратные деревянные дома? или это фишка?»). По умолчанию угол ровный:
 * венцы обеих стен кончаются вровень с наружной гранью поперечной стены
 * (рубка «в лапу» — без остатка, угол дома квадратный), ничего не торчит.
 * Прежний угол «в чашу» с выпуском брёвен крест-накрест — под флагом
 * ?chasha (вдруг это фишка: решать Сергею). Кадр обоих — trash/kryshi/.
 */
const flag = (re) => typeof location !== 'undefined' && re.test(`${location.search || ''}${location.hash || ''}`);
export const SRUB = { r: 0.14, vypusk: 0.18, ugol: flag(/(?:^|[?&#])chasha(?:=1)?(?:[&#]|$)/) ? 'chasha' : 'lapa' };
const LOGOVO = (t) => t === TILE.LOG || STENA_DVERI.has(t);
/* Слабые соседи: стык вдоль оси, но не своя ось (см. planSruba). */
const SLABYE = new Set([TILE.PLETEN, TILE.ROOF, TILE.PANEL]);

/* Верх стопки венцов, начатой с высоты y0 (шаг — бревно). */
function verhStopki(y0) {
  const { r } = SRUB;
  let v = 0;
  for (let y = y0; y + r <= WALL_H + 0.09; y += 2 * r) v = y + r;
  return v;
}

export function planSruba(kl, tx, ty) {
  const { r, vypusk } = SRUB;
  const L = LOGOVO(kl(tx - 1, ty)), R = LOGOVO(kl(tx + 1, ty));
  const U = LOGOVO(kl(tx, ty - 1)), D = LOGOVO(kl(tx, ty + 1));
  /* Ось стены задают только настоящие стены (27.10, отзыв Сергея «из дома
     вбок торчат брёвна — зачем?»): плетень, навес и щиток вплотную к срубу
     — стык, до которого бревно доходит вдоль своей оси, но не повод класть
     поперечные венцы. У Лавки прошлого плетень за задней стеной давал
     над ней два «Т-стыка», и брёвна торчали из стены к плетню на 0,36.
     Нет ни одного настоящего соседа — ось по слабым, как раньше. */
  const OS = (dx, dy) => { const t = kl(tx + dx, ty + dy); return LOGOVO(t) && !SLABYE.has(t); };
  const sL = OS(-1, 0), sR = OS(1, 0), sU = OS(0, -1), sD = OS(0, 1);
  const silnye = sL || sR || sU || sD;
  const poZ = silnye ? sU || sD : U || D;
  const poX = silnye ? sL || sR || !poZ : L || R || !(U || D);
  const ugol = poX && poZ;
  const cx = tx + 0.5, cz = ty + 0.5;
  const out = [];
  /* Отрезок по оси: от a до b (в долях клетки от левого/верхнего края). */
  const kraya = (minus, plus, poperek) => {
    /* Есть сосед — до границы клетки, без торца. Нет соседа: в углу —
       выпуск за грань поперечной стены (r + vypusk от оси угла); там, где эта ось примыкает к сквозной стене (Т-стык),
       — до дальней грани сквозной стены; иначе — свободный конец у
       границы, с торцом. */
    const konec = (est, znak) => {
      if (est) return { k: znak * 0.5, torec: false };
      if (poperek === 'ugol') return { k: znak * (SRUB.ugol === 'chasha' ? r + vypusk : r), torec: true };
      if (poperek === 'primykanie') return { k: znak * r, torec: false };
      return { k: znak * 0.5, torec: true };
    };
    return [konec(minus, -1), konec(plus, 1)];
  };
  const venec = (os, y, minus, plus, rezhim) => {
    const [a, b] = kraya(minus, plus, rezhim);
    out.push({ os, y, a: (os === 'x' ? cx : cz) + a.k, b: (os === 'x' ? cx : cz) + b.k, torecA: a.torec, torecB: b.torec,
      c: os === 'x' ? cz : cx });
  };
  /* Т-стык: сквозная ось — та, у которой сосед с обеих сторон. */
  const skvozX = L && R, skvozZ = U && D;
  const rezhimX = !ugol ? 'svoboda' : (skvozZ && !skvozX ? 'primykanie' : 'ugol');
  const rezhimZ = !ugol ? 'svoboda' : (skvozX && !skvozZ ? 'primykanie' : 'ugol');
  if (poX) for (let y = r; y + r <= WALL_H + 0.09; y += 2 * r) venec('x', y, L, R, rezhimX);
  if (poZ) for (let y = 2 * r; y + r <= WALL_H + 0.09; y += 2 * r) venec('z', y, U, D, rezhimZ);
  /* Верх ровный (27.10, отзыв Сергея «из дома вбок торчат брёвна — зачем?»):
     венцы по x лежат на полбревна ниже венцов по z, и верхний венец x
     вставал над стенами по z на 0,14 — там, где к длинной стене примыкает
     поперечная, над ней торчал круглый конец. Теперь верхний венец x —
     полубревно (сплющен по высоте) до верха стопки z: у всех стен одна
     высота. ry — вертикальный радиус бревна. Под ?chasha — как было. */
  const verhZ = verhStopki(2 * r);
  for (const v of out) {
    v.ry = r;
    if (SRUB.ugol === 'chasha' || v.os !== 'x' || v.y + r <= verhZ + 0.001) continue;
    const niz = v.y - r;
    v.ry = (verhZ - niz) / 2;
    v.y = niz + v.ry;
  }
  return out;
}

/*
 * ПЕПЕЛИЩЕ (level.pepelishche — прямоугольник сгоревшего сарая, событие
 * прошлого «сгорел сарай», src/derevnya2/proshloe.js). Угол-бревно здесь не
 * сруб, а обгорелая чёрная стойка с огрызками нижних венцов; пол внутри —
 * зола с тлеющими углями, вокруг — копоть. Пол рисует вызов из левого
 * верхнего угла, один раз на пепелище.
 */
const UGOL = [0.06, 0.05, 0.045];
const ZOLA = [0.13, 0.12, 0.115];
const KOPOT = [0.05, 0.045, 0.045];
const vPepelishche = (world, x, y) => {
  const p = world.level && world.level.pepelishche;
  return Boolean(p && x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1);
};
const hesh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

export function stoyka(b, world, tx, ty, anchor) {
  const p = world.level.pepelishche;
  const { r } = SRUB;
  const cx = tx + 0.5, cz = ty + 0.5;
  const h = 0.85 + 0.5 * hesh(tx, ty);
  /* Стойка: чёрный столб, сверху — обломанный конец потоньше и набок. */
  b.add(BREVNO, at(cx, h / 2, cz, 0, r * 1.05, h, r * 1.05), { color: UGOL, surf: SURF.WOOD, cut: 1, anchor });
  b.add(BREVNO, at(cx + 0.04, h + 0.1, cz, 0, r * 0.6, 0.22, r * 0.6, 0, 0.35), { color: UGOL, surf: SURF.WOOD, cut: 1, anchor });
  /* Огрызки нижних венцов — к соседним углам, обгорелые, короче клетки. */
  const kX = tx === p.x0 ? 1 : -1, kZ = ty === p.y0 ? 1 : -1;
  for (const [os, y, d] of [['x', r, 0.55 + 0.3 * hesh(ty, tx)], ['z', 2 * r, 0.4 + 0.3 * hesh(tx + 1, ty)], ['x', 3 * r, 0.3]]) {
    const m = os === 'x' ? at(cx + kX * d / 2, y, cz, 0, r * 0.9, d, r * 0.9, 0, Math.PI / 2)
      : at(cx, y, cz + kZ * d / 2, 0, r * 0.9, d, r * 0.9, Math.PI / 2, 0);
    b.add(BREVNO, m, { color: UGOL, surf: SURF.WOOD, cut: 1, anchor });
    /* Тлеющий торец огрызка. */
    const ex = os === 'x' ? cx + kX * d : cx, ez = os === 'z' ? cz + kZ * d : cz;
    b.add(SPHERE, at(ex, y, ez, 0, r * 0.7, r * 0.7, r * 0.7), { color: [1, 0.42, 0.12], emissive: 1.6, surf: SURF.PLAIN });
  }
  if (tx === p.x0 && ty === p.y0) pepelPol(b, world);
}

function pepelPol(b, world) {
  const p = world.level.pepelishche;
  for (let y = p.y0 - 1; y <= p.y1 + 1; y += 1) {
    for (let x = p.x0 - 1; x <= p.x1 + 1; x += 1) {
      const vnutri = x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1;
      const v = vPepelishche(world, x, y);
      if (!v) {
        /* Копоть на траве вокруг — пятнами, не сплошь. */
        if (hesh(x, y) < 0.35) continue;
        b.floorQuad(x, y, 0.014, [KOPOT, KOPOT, KOPOT, KOPOT], { surf: SURF.SOOT, alpha: 0.75 });
        continue;
      }
      b.floorQuad(x, y, 0.016, [ZOLA, ZOLA.map((c) => c * 0.8), ZOLA, ZOLA.map((c) => c * 1.15)], { surf: SURF.SOOT });
      if (!vnutri) continue;
      /* Угли в золе: тёмные комья и тлеющие точки. */
      for (let i = 0; i < 3; i += 1) {
        const ux = x + 0.2 + 0.6 * hesh(x * 3 + i, y), uz = y + 0.2 + 0.6 * hesh(y * 3 + i, x);
        const tleet = hesh(x + i, y * 7) > 0.45;
        b.add(SPHERE, at(ux, 0.03, uz, 0, 0.07, 0.04, 0.06), tleet
          ? { color: [1, 0.36, 0.08], emissive: 1.4, surf: SURF.PLAIN }
          : { color: UGOL, surf: SURF.SOOT });
      }
    }
  }
}

export function brevna(b, world, tx, ty, anchor) {
  if (vPepelishche(world, tx, ty)) { stoyka(b, world, tx, ty, anchor); return; }
  const kl = (x, y) => tileAt(world, x, y);
  const { r } = SRUB;
  for (const v of planSruba(kl, tx, ty)) {
    const i = Math.round(v.y / r);
    const ton = 0.9 + ((tx * 7 + ty * 3 + i) % 3) * 0.06;
    const color = [0.42 * ton, 0.26 * ton, 0.13 * ton];
    const dlina = v.b - v.a, mid = (v.a + v.b) / 2;
    /* Цилиндр стоит по оси y; кладём его набок: вдоль x — поворот по z,
       вдоль z — по x. */
    const ry = v.ry || r;
    const m = v.os === 'x' ? at(mid, v.y, v.c, 0, ry, dlina, r, 0, Math.PI / 2) : at(v.c, v.y, mid, 0, r, dlina, ry, Math.PI / 2, 0);
    b.add(BREVNO, m, { color, surf: SURF.WOOD, cut: 1, anchor });
    for (const [est, kraj, znak] of [[v.torecA, v.a, -1], [v.torecB, v.b, 1]]) {
      if (!est) continue;
      const tm = v.os === 'x' ? at(kraj + znak * 0.002, v.y, v.c, 0, ry * 0.95, 1, r * 0.95, 0, -znak * Math.PI / 2)
        : at(v.c, v.y, kraj + znak * 0.002, 0, r * 0.95, 1, ry * 0.95, znak * Math.PI / 2, 0);
      b.add(TOREC, tm, { color: [0.66, 0.48, 0.28], surf: SURF.WOOD, cut: 1, anchor });
    }
  }
}

/* Бочка масла: клёпка темнее, сверху янтарь вместо воды — «горючее». */
export function maslo(b, shadows, x, z, h) {
  const wood = [0.24 + h * 0.04, 0.14, 0.07];
  /* Высота — как у бочки воды, 0,9 м (src/view3d/masshtab.js). */
  const H = PROPORCII.bochka;
  b.add(Geo.cylinder(0.27, 0.27, H, 14, false), at(x, H / 2, z, h * 3), { color: wood, surf: SURF.WOOD });
  b.add(CYL, at(x, H / 2, z, 0, 0.3, H * 0.64, 0.3), { color: wood, surf: SURF.WOOD });
  for (const f of [0.13, 0.5, 0.87]) b.add(TORUS, at(x, H * f, z, 0, 0.29, 0.5, 0.29), { color: [0.55, 0.36, 0.1], surf: SURF.METAL });
  b.add(TOREC, at(x, H - 0.005, z, 0, 0.25, 1, 0.25), { color: [0.55, 0.32, 0.06], surf: SURF.WATER, emissive: 0.35 });
  blob(shadows, x, z, 0.52);
}
