/*
 * ХИМИЯ МИРА — правила огня (шаг 2, docs/KHIMIYA.md). По одному месту на
 * правило, и каждое — про свойство материала, а не про предмет:
 *
 *   огонь даёт тепло;
 *   тепло ≥ порога (vozgoranie), топливо есть, сухо → горит;
 *   мокрое от огня не горит, а шипит паром и сохнет;
 *   тонкое (не massivnoe) от первой искры рушится и догорает на полу;
 *   массивное горит стоя: тратит топливо, обугливается степенями
 *   (целый → закопчённый → обугленный → рушится), греет соседей;
 *   потушили — степень остаётся, предмет стоит тёмным;
 *   не горит — остывает.
 *
 * Правила видят только запись предмета (sostoyaniya.js): ни TILE, ни
 * номера клетки, ни мира. Что из их ответа следует в мире — пламя на полу,
 * грохот, событие, — решает тот, кто их зовёт (src/mir/himiya.js).
 */

import { CHISLA } from './sostoyaniya.js';
import { goryuchee } from './pravila-slabosti.js';

/* Сколько тепла даёт попадание вещества с этими чертами. Жжёт — одна
   единица, иначе ничего: сила огня в составе не копится, как не копится
   и до шага 2 (один огонь — одна вспышка). */
export function teploUdara(traits) {
  return traits && traits.burn ? CHISLA.TEPLO_UDARA : 0;
}

/*
 * Мокрое шипит. Чистый жар по мокрому предмету не греет его, а выпаривает
 * воду: секунда влаги уходит паром. Удар и разряд мокрому не помеха —
 * вода тушит, а не укрепляет (так было и до шага 2, cepochka.js).
 * Возвращает true, если зашипело: тогда больше ничего не происходит.
 */
export function shipit(predmet, traits) {
  if (!traits || !traits.burn || traits.crush || traits.shock) return false;
  /* Лёд жар сперва топит: шипит, предмет остаётся мокрым и не горит. */
  if (predmet.led > 0) {
    predmet.led = 0;
    predmet.vlaga = Math.max(predmet.vlaga, 1);
    return true;
  }
  /* Промасленное не шипит: масло побеждает воду (src/khimiya/maslo.js). */
  if (predmet.maslo > 0) return false;
  if (!(predmet.vlaga > 0)) return false;
  predmet.vlaga = Math.max(0, predmet.vlaga - 1);
  return true;
}

/*
 * Сколько тепла пламя рухнувшего горючего даёт соседу — по его топливу
 * (секунды горения): полное тепло одного огня от TOPLIVO_POLNOGO_ZHARA и
 * дольше, короче — пропорционально. Вспыхнувшее на миг соседей не жжёт.
 */
export function teploPerekida(toplivo) {
  return CHISLA.TEPLO_UDARA * Math.min(1, Math.max(0, toplivo || 0) / CHISLA.TOPLIVO_POLNOGO_ZHARA);
}

/* Горит ли материал стоя: массивное — да, тонкое рушится от первой искры. */
export function stoitGorya(material) {
  return Boolean(material && material.massivnoe);
}

/*
 * Нагреть предмет. Ответ — что вышло:
 *   'vspyhnul'   дошёл до порога и загорелся;
 *   'nagrelsya'  тепло прибыло, но порога нет (или гореть нечему);
 *   'par'        мокрый: тепло ушло в пар, влаги убыло;
 *   null         уже горит — греть горящее незачем.
 *
 * `mokroeNePomeha` — попадание с ударом или разрядом: мокрому оно не
 * помеха (см. shipit). Тепло соседа и пар всегда идут через влагу.
 */
export function nagret(predmet, kolichestvo, { mokroeNePomeha = false } = {}) {
  const m = predmet.material;
  if (!m || !(kolichestvo > 0)) return null;
  if (predmet.gorit) return null;
  /* Лёд жар сперва топит — и тепло соседа тоже (см. shipit). */
  if (predmet.led > 0) {
    predmet.led = 0;
    predmet.vlaga = Math.max(predmet.vlaga, 1);
    return 'par';
  }
  if (!goryuchee(m)) {
    predmet.teplo += kolichestvo;
    return 'nagrelsya';
  }
  /* Промасленное: мокрое не помеха, порог — любое пламя (MASLO_POROG),
     занявшись, горит дольше на MASLO_TOPLIVO. */
  const maslo = predmet.maslo > 0;
  if (predmet.vlaga > 0 && !mokroeNePomeha && !maslo) {
    predmet.vlaga = Math.max(0, predmet.vlaga - kolichestvo);
    return 'par';
  }
  predmet.teplo += kolichestvo;
  const porog = maslo ? Math.min(m.vozgoranie, CHISLA.MASLO_POROG) : m.vozgoranie;
  /* Сравнение с допуском: тепло копится долями кадра, и 2.9999 при
     пороге 3 — это «дошёл», а не «не хватило одной миллионной». */
  if (predmet.teplo >= porog - 1e-6 && predmet.toplivo > 0) {
    predmet.gorit = true;
    predmet.teplo = Math.max(predmet.teplo, porog);
    if (maslo) predmet.toplivo += CHISLA.MASLO_TOPLIVO;
    return 'vspyhnul';
  }
  return 'nagrelsya';
}

/*
 * Тонкое загорелось — и сразу рухнуло. Возвращает, сколько секунд оно
 * догорит на полу: всё его топливо. Степень — «рухнул», целости нет.
 */
export function sgoretSrazu(predmet) {
  const naPolu = predmet.toplivo;
  predmet.toplivo = 0;
  predmet.obuglen = 3;
  predmet.celost = 0;
  predmet.gorit = false;
  return naPolu;
}

/*
 * Массивное горит стоя. Каждый кадр: мокрое гаснет; иначе топливо
 * тратится, степень растёт с долей сгоревшего, соседям уходит жар.
 * Ответ — { chto, zhar }:
 *   chto  null | 'potushen' | 'stepen' (перешёл на следующую) | 'ruhnul';
 *   zhar  сколько тепла отдать каждому соседу за этот кадр.
 */
export function goret(predmet, dt) {
  if (!predmet.gorit) return { chto: null, zhar: 0 };
  const m = predmet.material;
  /* Горящее масло вода не тушит (src/khimiya/maslo.js). */
  if (predmet.vlaga > 0 && !(predmet.maslo > 0)) {
    potushit(predmet);
    return { chto: 'potushen', zhar: 0 };
  }
  const bylo = Math.floor(predmet.obuglen + 1e-6);
  predmet.toplivo = Math.max(0, predmet.toplivo - dt);
  /* Сверх материала (масло) — ещё не обугливается. */
  predmet.obuglen = 3 * Math.max(0, 1 - predmet.toplivo / m.toplivo);
  const zhar = (m.zhar || 0) * dt;
  if (predmet.toplivo <= 0) {
    predmet.obuglen = 3;
    predmet.celost = 0;
    predmet.gorit = false;
    return { chto: 'ruhnul', zhar };
  }
  const stalo = Math.floor(predmet.obuglen + 1e-6);
  return { chto: stalo > bylo ? 'stepen' : null, zhar };
}

/* Потушили: огня нет, тепла нет, степень обугливания остаётся — предмет
   стоит тёмным, и это видно. Ответ — горел ли он. */
export function potushit(predmet) {
  if (!predmet.gorit) return false;
  predmet.gorit = false;
  predmet.teplo = 0;
  return true;
}

/* Не горит — остывает. Горящее держит тепло своим огнём. */
export function ostyt(predmet, dt) {
  if (predmet.gorit || !(predmet.teplo > 0)) return;
  predmet.teplo = Math.max(0, predmet.teplo - CHISLA.OSTYVANIE * dt);
}
