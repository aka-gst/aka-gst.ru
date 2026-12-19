/*
 * ХИМИЯ МИРА — масло (12.10, разбор Noita п.1 и п.3; v1.1.0 — из
 * technomagic src/khimiya/maslo.js и src/mir/maslo.js, мир приходит
 * интерфейсом, src/mir.js).
 *
 * Масло — шестая жидкость поля (pole.js, GROUND.OIL). Правила — про
 * свойства масла из materialy.js (`maslo`: горит с порога 1, ток не
 * ведёт, не замерзает), а не про клетки:
 *
 *   лежит        30 с — дольше воды (12): разлитое ждёт искры, и за это
 *                время успевают и подвести к нему стражу, и уйти;
 *   ток          не ведёт: по луже масла разряд не бежит (pole.js,
 *                provodnikAt знает только воду и кровь);
 *   скользко     нет. Скользит лёд; масло — история про огонь, и если бы
 *                оно ещё и заносило, разливший терял бы управление у
 *                собственной ловушки — два вопроса в одном пятне;
 *   огонь        любой (и одна стихия, и искра молнии) поджигает клетку,
 *                дальше пожар бежит по СВЯЗНОЙ луже клетка за клеткой
 *                через ZADERZHKA (shagMasla) — без случайности;
 *   горит        10 с против 6 у обычного пожара;
 *   вода         масло легче воды: лужа воды под маслом не гасит его, а
 *                остаётся под ним (флаг VODA) и возвращается, когда масло
 *                сошло или выгорело; масло, вылитое в реку (DEEP), лежит
 *                на воде; горящее масло вода не тушит;
 *   холод        тушит горящее, но не морозит: масло не замерзает
 *                (zamerzaet: false), поэтому остаётся масло — и его можно
 *                поджечь снова;
 *   грязь        засыпает и масло, и горящее масло (земля гасит).
 *
 * Во времени (shagMasla), кадр за кадром:
 *
 *   пожар бежит  клетка масла занимается, если рядом (четыре стороны) огонь
 *                горит уже MASLO.ZADERZHKA — горящее масло или обычный
 *                пожар: вся связная лужа сгорает клетка за клеткой;
 *                несвязная рядом — нет. Без случайности: порядок задают
 *                возраст клетки и её номер, поэтому кольцо отката и бот
 *                видят один и тот же пожар;
 *   жар          горящее масло жарче обычного пожара: занявшаяся клетка
 *                один раз даёт предметам на себе и рядом тепло одного огня
 *                (как пламя рухнувшего горючего). Так горит мост над
 *                рекой, по которой плывёт горящее масло;
 *   вода под     масло сошло или выгорело — лужа под ним снова лужа;
 *   предметы     промасленный предмет сохнет от масла за MASLO_VREMYA и
 *                загорается от горящей клетки рядом (сухой — нет);
 *   тела         «промасленный» (body.maslo, секунды): прошёл по луже или
 *                попал под разлив. Горит от пламени рядом, мокрый — тоже,
 *                горит вдвое дольше; вода не тушит и не смывает (масло
 *                легче воды — на воде оно лежит сверху), грязь тушит.
 */

import { GROUND, GROUND_INFO, burningIndex } from './pole.js';
import { namaslitKletku, sosedi } from './kletki.js';
import { tilesInCircle } from './mir.js';
import { goryuchee } from './pravila-slabosti.js';
import { progret } from './razrushenie.js';

export const MASLO = {
  /* Лужа масла живёт 30 с — GROUND_INFO[GROUND.OIL].life (pole.js). */
  /* Горящее масло, секунды (обычный пожар — 6). */
  GORIT: 10,
  /* Через сколько секунд горящая клетка зажигает соседнюю. Видно глазом
     (огонь бежит), но лужа в десять клеток вспыхивает за полторы секунды. */
  ZADERZHKA: 0.15,
  /* Сколько тело остаётся промасленным, выйдя из лужи или из-под разлива. */
  NA_TELE: 8,
  /* Промасленное тело горит вдвое дольше: BURN_TIME × 2. */
  TELO_DOLSHE: 2,
  /* «Пламя рядом» для промасленного тела: до центра горящей клетки или
     горящего тела не дальше полутора клеток — соседняя клетка, в том
     числе по диагонали. Сухое так близко к огню не загорается. */
  RYADOM: 1.5,
};

/* Флаги клетки в mir.pole.maslo. */
export const VODA = 1;    /* под маслом лужа воды — вернётся, когда масло сойдёт */
export const GORIT = 2;   /* этот пожар — горящее масло: вода не тушит, бежит по луже */
export const POSHLO = 4;  /* горящая клетка уже зажгла соседей (один раз) */

/* Вещество «масло»: разлив бочки. Своих черт, кроме oil, нет: оно не
   мочит, не тушит и не жжёт — только лежит. */
export const MASLO_VESHCHESTVO = {
  id: 'maslo', name: 'МАСЛО', elements: [], pure: false,
  colour: '#2a2230', traits: { reach: 1, speed: 1, oil: 1 },
};

/* Хранение флагов масла на клетках (pole.maslo): size — клеток на карте. */
export function sozdatMaslo(size) {
  return new Uint8Array(size);
}

/* Горит ли на клетке масло (а не обычный пожар). */
export function gorit(mir, at) {
  return mir.pole.vid[at] === GROUND.FIRE && Boolean(mir.pole.maslo && mir.pole.maslo[at] & GORIT);
}

/* Клетка масла занялась: пожар-масло, свежий, ещё не бежал дальше. */
export function zazhech(mir, at) {
  const pole = mir.pole;
  const f = pole.maslo;
  pole.vid[at] = GROUND.FIRE;
  pole.zhizn[at] = MASLO.GORIT;
  pole.vozrast[at] = 0;
  f[at] = (f[at] & VODA) | GORIT;
  /* Одно слово на одну вспышку, а не на каждую клетку лужи. */
  if (mir.masloSlovo !== mir.chasy()) {
    mir.masloSlovo = mir.chasy();
    const w = mir.w;
    mir.sobytie({ type: 'maslo-vspyhnul', x: ((at % w) + 0.5) * mir.kletka, y: (((at / w) | 0) + 0.5) * mir.kletka });
  }
}

/*
 * До встречи: искра молнии поджигает масло (ток по нему не идёт, но
 * искра — это огонь), разлив промасливает предметы под собой. Зовётся
 * до раннего выхода paint, потому что чистая молния своего на пол не
 * кладёт и до таблицы встреч не доходит.
 */
export function doVstrechi(mir, tiles, t) {
  const pole = mir.pole;
  if (!pole.maslo) return;
  for (const idx of tiles) {
    if (idx < 0 || idx >= pole.vid.length) continue;
    if (t.shock && !t.burn && pole.vid[idx] === GROUND.OIL) zazhech(mir, idx);
    if (t.oil && mir.khim) namaslitKletku(mir, idx);
  }
}

/* Масло ложится на реку и держится на ней, хотя ров тело не держит. */
export function poverhVody(mir, idx, laid) {
  if (mir.vidKletki(idx) !== mir.TILE.DEEP) return false;
  return laid === GROUND.OIL || mir.pole.vid[idx] === GROUND.OIL || gorit(mir, idx);
}

/*
 * Встреча на клетке, где замешано масло. null — масла тут нет, решает
 * общая таблица pole.js (meet). Ответ — { ground, steam, life? }.
 */
export function vstrecha(mir, idx, was, laid, t) {
  const pole = mir.pole;
  const f = pole.maslo;
  if (!f) return null;
  const water = t.wet || t.douse;

  if (was === GROUND.OIL) {
    if (t.burn) {
      zazhech(mir, idx);
      return { ground: GROUND.FIRE, steam: false, life: MASLO.GORIT };
    }
    if (laid === GROUND.MUD) { f[idx] = 0; return null; }
    if (t.freeze || water) {
      if (water) f[idx] |= VODA;
      return { ground: GROUND.OIL, steam: false };
    }
    return null;
  }

  if (was === GROUND.FIRE && f[idx] & GORIT) {
    /* Холод тушит, масло остаётся (не замерзает); земля засыпает. */
    if (t.freeze) {
      f[idx] &= VODA;
      return { ground: GROUND.OIL, steam: true, life: GROUND_INFO[GROUND.OIL].life * 0.5 };
    }
    if (t.mire) { f[idx] = 0; return null; }
    /* Вода и пар горящее масло не тушат: масло всплывает и горит дальше. */
    if (water || t.steam) {
      if (water) f[idx] |= VODA;
      return { ground: GROUND.FIRE, steam: false };
    }
    if (laid === GROUND.OIL) pole.zhizn[idx] = Math.max(pole.zhizn[idx], MASLO.GORIT);
    return null;
  }

  /* Масло в огонь — огонь становится горящим маслом и бежит дальше. */
  if (was === GROUND.FIRE && laid === GROUND.OIL) {
    f[idx] = GORIT;
    pole.zhizn[idx] = Math.max(pole.zhizn[idx], MASLO.GORIT);
    return { ground: GROUND.FIRE, steam: false, life: MASLO.GORIT };
  }

  /* Масло на лужу — сверху, вода остаётся под ним. */
  if (laid === GROUND.OIL) {
    f[idx] = was === GROUND.WATER ? VODA : 0;
    return null;
  }
  return null;
}

/* =========================================================
   МАСЛО ВО ВРЕМЕНИ
   ========================================================= */

/* Шаг масла — до шага поля: то, что поле погасит в этом кадре, ещё
   видно горящим маслом, и вода под ним возвращается. */
export function shagMasla(mir, dt) {
  const pole = mir.pole;
  const f = pole.maslo;
  if (!f || dt <= 0) return;
  const ground = pole.vid;

  /* Пожар бежит: клетка масла занимается, если рядом (четыре стороны)
     огонь горит уже ZADERZHKA — горящее масло или обычный пожар. Сначала
     собрать, потом зажечь: занявшаяся в этом кадре бежит дальше не раньше,
     чем через ZADERZHKA. */
  const zanyalis = [];
  const zharyat = [];
  const goritDavno = (n) => ground[n] === GROUND.FIRE && pole.vozrast[n] >= MASLO.ZADERZHKA;
  for (let at = 0; at < f.length; at += 1) {
    const g = ground[at];
    if (g === GROUND.OIL) {
      if (sosedi(mir, at).some(goritDavno)) zanyalis.push(at);
    } else if (f[at] && !(g === GROUND.FIRE && f[at] & GORIT)) {
      /* Метка осталась от клетки, которую переписали мимо масла. */
      f[at] = 0;
      continue;
    } else if (f[at] & GORIT && !(f[at] & POSHLO) && goritDavno(at)) {
      zharyat.push(at);
    }
    /* Масло сходит в этом кадре — под ним была вода: вода остаётся. */
    if (f[at] & VODA && pole.zhizn[at] - dt <= 0) {
      ground[at] = GROUND.WATER;
      pole.zhizn[at] = GROUND_INFO[GROUND.WATER].life * 0.5;
      pole.vozrast[at] = 0;
      f[at] = 0;
    }
  }
  for (const at of zanyalis) if (ground[at] === GROUND.OIL) zazhech(mir, at);
  /* Жар горящего масла — один раз на клетку: предмету на ней и рядом. */
  for (const at of zharyat) {
    f[at] |= POSHLO;
    for (const n of [at, ...sosedi(mir, at)]) {
      if (mir.predmet(mir.vidKletki(n))) progret(mir, n, 1);
    }
  }

  /* Промасленные предметы: масло сходит; горящая клетка рядом — огонь. */
  const m = mir.khim && mir.khim.maslo;
  if (!m) return;
  for (let at = 0; at < m.length; at += 1) {
    if (!(m[at] > 0)) continue;
    m[at] = Math.max(0, m[at] - dt);
    const pr = mir.predmet(mir.vidKletki(at));
    if (mir.khim.gorit[at] || !pr || !goryuchee(pr.material)) continue;
    if (sosedi(mir, at).some((n) => burningIndex(mir, n)) || burningIndex(mir, at)) progret(mir, at, 1);
  }
}

/*
 * Тело и масло — игра зовёт каждый кадр для всех живых (там, где тело
 * горит и гаснет). Ответ — промаслено ли тело сейчас.
 */
export function promaslit(mir, body, ground, dt) {
  if (ground === GROUND.OIL) body.maslo = MASLO.NA_TELE;
  else if (body.maslo > 0) body.maslo = Math.max(0, body.maslo - dt);
  return body.maslo > 0;
}

/* Пламя рядом с телом: горящая клетка или горящее тело ближе RYADOM. */
export function plamyaRyadom(mir, body) {
  const r = MASLO.RYADOM * mir.kletka;
  for (const at of tilesInCircle(mir, body.x, body.y, r)) {
    if (burningIndex(mir, at)) return true;
  }
  const vse = mir.tela();
  return vse.some((o) => o && o !== body && o.alive && o.burning > 0 && Math.hypot(o.x - body.x, o.y - body.y) <= r);
}

/* Во сколько раз дольше горит тело: промасленное — MASLO.TELO_DOLSHE. */
export function dolgoGorit(body) {
  return body.maslo > 0 ? MASLO.TELO_DOLSHE : 1;
}

/*
 * Бочка масла вскрыта без огня (posledstviya.js, maslo): лужа масла кругом
 * держится 30 с (GROUND_INFO), а все, кого накрыло, — промасленные.
 */
export function razlitMaslo(mir, x, y, r) {
  mir.polozhit(tilesInCircle(mir, x, y, r), MASLO_VESHCHESTVO, { x, y, r }, true);
  for (const body of mir.tela(x, y, r)) {
    if (body && body.alive) body.maslo = MASLO.NA_TELE;
  }
}
