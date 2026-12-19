/*
 * ХИМИЯ МИРА — адаптер «предмет на клетке» (v1.1.0; из technomagic
 * src/khimiya/kletki.js — мир приходит интерфейсом, src/mir.js).
 *
 * Единственное место, которое знает, что предметы живут клетками.
 * Правила (pravila-ogon.js, pravila-sreda.js) работают с записью предмета
 * (sostoyaniya.js); здесь запись собирается из массивов рядом с полем и
 * кладётся обратно. У свободной вещи (объект физики) своя запись — и те же
 * правила ложатся на неё без переписывания (obekty.js).
 *
 * Хранение — массивы на клетку в mir.khim (sozdatKhim собирает, держит
 * игра). Топливо и целость хранятся как ПОТРАЧЕННОЕ (sgorelo, uron), а не
 * как остаток: тогда клетка, на которую предмет поставили позже (подкатили
 * бочку, витрина положила бочку руками), сразу полна, и никто не обязан
 * её «заводить».
 *
 * Влага сохнет в шаге поля (pole.js, shagPolya → sushit).
 */

import { novyPredmet, CHISLA } from './sostoyaniya.js';
import { smochit, sohnut, ohladit, zaryadit, zamorozit, tayat } from './pravila-sreda.js';
import { centr, sosedi, vKruge } from './mir.js';
/* Кольцо kletki.js ↔ pole.js безопасно: GROUND читается только в функциях. */
import { GROUND } from './pole.js';

export { centr, sosedi, vKruge };

/* Хранение состояний предметов на клетках: size — клеток на карте. */
export function sozdatKhim(size) {
  return {
    teplo: new Float32Array(size),
    vlaga: new Float32Array(size),
    zaryad: new Float32Array(size),
    obuglen: new Float32Array(size),
    sgorelo: new Float32Array(size),
    uron: new Float32Array(size),
    gorit: new Uint8Array(size),
    /* Лёд на предмете, секунды (sostoyaniya.js, led). */
    led: new Float32Array(size),
    /* Промасленность предмета, секунды (sostoyaniya.js, maslo). */
    maslo: new Float32Array(size),
    /* Часы мира в момент последнего удара жаром по клетке: один снаряд
       задевает клетку на каждом шаге полёта, потом ещё раз, упав, — а
       тепло он даёт одно. Иначе один огонь грел бы бревно втрое. */
    udar: new Float64Array(size).fill(-1),
  };
}

/* Первый ли это удар жаром по клетке в этом кадре. Повторный — тот же
   снаряд (шаг полёта, падение) — тепла не прибавляет. */
export function pervyyUdar(mir, at) {
  const k = mir.khim;
  const sejchas = mir.chasy() || 0;
  if (k.udar[at] === sejchas) return false;
  k.udar[at] = sejchas;
  return true;
}

/* Материал клетки или null: стена, пол, ров — не предметы. */
export function materialKletki(mir, at) {
  const p = mir.predmet(mir.vidKletki(at));
  return p ? p.material : null;
}

/* Запись предмета на клетке. У не-предмета материал null, но влага есть:
   вода мочит и пол под скамьёй, как мочила до переноса. */
export function zapis(mir, at) {
  const k = mir.khim;
  const material = materialKletki(mir, at);
  const p = novyPredmet(material);
  p.teplo = k.teplo[at];
  p.vlaga = k.vlaga[at];
  p.zaryad = k.zaryad[at];
  p.obuglen = k.obuglen[at];
  p.toplivo = material ? Math.max(0, material.toplivo - k.sgorelo[at]) : 0;
  p.celost = material ? material.prochnost - k.uron[at] : 0;
  p.gorit = k.gorit[at] === 1;
  p.led = k.led ? k.led[at] : 0;
  p.maslo = k.maslo ? k.maslo[at] : 0;
  return p;
}

export function sohranit(mir, at, p) {
  const k = mir.khim;
  k.teplo[at] = p.teplo;
  k.vlaga[at] = p.vlaga;
  k.zaryad[at] = p.zaryad;
  k.obuglen[at] = p.obuglen;
  if (p.material) {
    /* Без нуля снизу: масло прибавляет топлива сверх материала
       (MASLO_TOPLIVO), и «потрачено» тогда меньше нуля. */
    k.sgorelo[at] = p.material.toplivo - p.toplivo;
    k.uron[at] = Number.isFinite(p.material.prochnost) ? p.material.prochnost - p.celost : 0;
  }
  k.gorit[at] = p.gorit ? 1 : 0;
  if (k.led) k.led[at] = p.led || 0;
  if (k.maslo) k.maslo[at] = p.maslo || 0;
}

/* Предмета на клетке больше нет: всё, кроме влаги, обнуляется. Влага
   остаётся — мокрым был пол под ним, как и до переноса. */
export function sbrosit(mir, at) {
  const k = mir.khim;
  k.teplo[at] = 0;
  k.zaryad[at] = 0;
  k.obuglen[at] = 0;
  k.sgorelo[at] = 0;
  k.uron[at] = 0;
  k.gorit[at] = 0;
  if (k.led) k.led[at] = 0;
  if (k.maslo) k.maslo[at] = 0;
}

/* Предмет переехал (бочку подкатили): состояние едет с ним. */
export function peremestit(mir, from, to) {
  for (const arr of Object.values(mir.khim)) {
    arr[to] = arr[from];
    arr[from] = 0;
  }
}

/* Вода легла на клетку (pole.js, paint). Горевшее гаснет — со словом. */
export function smochitKletku(mir, at, skolko) {
  const p = zapis(mir, at);
  const potushen = smochit(p, skolko);
  sohranit(mir, at, p);
  if (potushen) mir.sobytie({ type: 'potushen', ...centr(mir, at), stepen: Math.floor(p.obuglen + 1e-6) });
}

/* Холод лёг на клетку предмета: тепло ушло, огонь погас, мокрое
   заледенело (событие zaledenel — для вида и звука). */
export function ohladitKletku(mir, at) {
  const k = mir.khim;
  const mokroe = k.vlaga[at] > 0 || (materialKletki(mir, at) && materialKletki(mir, at).zamerzaet);
  if (!(k.teplo[at] > 0) && !k.gorit[at] && !mokroe) return;
  const p = zapis(mir, at);
  const potushen = ohladit(p);
  const bylLed = p.led > 0;
  if (zamorozit(p) && !bylLed) mir.sobytie({ type: 'zaledenel', ...centr(mir, at) });
  sohranit(mir, at, p);
  if (potushen) mir.sobytie({ type: 'potushen', ...centr(mir, at), stepen: Math.floor(p.obuglen + 1e-6) });
}

/* Мокрое сохнет — каждый кадр, в шаге поля. */
export function sushit(mir, dt) {
  const vlaga = mir.khim.vlaga;
  const led = mir.khim.led;
  for (let i = 0; i < vlaga.length; i += 1) {
    /* Подо льдом не сохнут: лёд тает, потом вода сохнет как обычно. */
    if (led && led[i] > 0) {
      const p = { led: led[i] };
      tayat(p, dt);
      led[i] = p.led;
      continue;
    }
    if (vlaga[i] > 0) {
      const p = { vlaga: vlaga[i] };
      sohnut(p, dt);
      vlaga[i] = p.vlaga;
    }
  }
}

/* Разлив масла лёг на клетку: предмет на ней промаслен (вода под маслом
   не мешает — сохнуть ей это не мешает тоже). */
export function namaslitKletku(mir, at) {
  if (!mir.khim.maslo || !materialKletki(mir, at)) return;
  mir.khim.maslo[at] = Math.max(mir.khim.maslo[at], CHISLA.MASLO_VREMYA);
}

/* Узлы цепи разряда (razryad.js): мокрые предметы — и с 26.10 те, что
   ведут ток своим материалом (железо, щиток, кристалл): «молния по железу
   идёт цепью». metall — ведёт сам: того, кто его касается, бьёт и сухим
   (razryad.js). Поломка: PROVODIT_MATERIAL.on = false.
   С v1.2.0 — то же правило, что pravila-sreda.js, provodit: мокрое во льду
   ток не ведёт (поломка: LED_NE_VEDYOT.on = false), а стоящее в луже ведёт
   и высохнув — пока лужа не ушла, «под водой» (поломка: POD_VODOY.on = false). */
export const PROVODIT_MATERIAL = { on: true };
export const LED_NE_VEDYOT = { on: true };
export const POD_VODOY = { on: true };
export function mokrye(mir) {
  const out = [];
  if (!mir.khim) return out;
  const { vlaga, led } = mir.khim;
  const pol = mir.pole.vid;
  for (let at = 0; at < vlaga.length; at += 1) {
    const m = materialKletki(mir, at);
    if (!m) continue;
    const metall = PROVODIT_MATERIAL.on && Boolean(m.provodit);
    const voda = vlaga[at] > 0 || (POD_VODOY.on && pol[at] === GROUND.WATER);
    const vedyot = voda && !(LED_NE_VEDYOT.on && led && led[at] > 0);
    if (vedyot || metall) out.push({ at, ...centr(mir, at), metall });
  }
  return out;
}

/* Разряд прошёл по предмету: искры, если ведёт ток (по материалу или
   мокрый). */
export function zaryaditKletku(mir, at, traits) {
  const p = zapis(mir, at);
  if (zaryadit(p, traits)) sohranit(mir, at, p);
}

/* Влага клетки (секунды). */
export function vlagaKletki(mir, at) {
  return mir.khim ? mir.khim.vlaga[at] : 0;
}
