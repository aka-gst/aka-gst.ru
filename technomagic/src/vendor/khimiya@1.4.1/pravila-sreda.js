/*
 * ХИМИЯ МИРА — правила воды, пара, холода и тока на предмете (шаг 2,
 * docs/KHIMIYA.md). Как и правила огня, видят только запись предмета
 * (sostoyaniya.js) — ни клетки, ни мира.
 *
 * Пар — правило про облако, а не про предмет: «мочит и греет всё внутри,
 * гасит огонь». Поэтому оно одно на все предметы, и новый предмет под
 * облаком получает его без единой строки здесь. Обзор облако закрывает
 * само (field.js, cloudsBlock) — это правило его не трогает.
 */

import { CHISLA } from './sostoyaniya.js';
import { potushit } from './pravila-ogon.js';

/* Вода легла на предмет: мокрый на `skolko` секунд (столько же, сколько
   тело после лужи). Горящий гаснет. Ответ — потушен ли. */
export function smochit(predmet, skolko) {
  predmet.vlaga = skolko;
  return potushit(predmet);
}

/* Мокрое сохнет секунду в секунду, как мокрое тело. */
export function sohnut(predmet, dt) {
  if (predmet.vlaga > 0) predmet.vlaga = Math.max(0, predmet.vlaga - dt);
}

/* Холод: тепло уходит, огонь гаснет. Ответ — потушен ли. */
export function ohladit(predmet) {
  predmet.teplo = 0;
  return potushit(predmet);
}

/*
 * Мокрое на холоде леденеет — правило про влагу, а не про предмет (из
 * разбора Noita: состояние само ложится на всё, что им обладает). Любой
 * мокрый предмет, и тот, у кого вода внутри (бочка), — во льду на
 * CHISLA.LED_VREMYA секунд. Сухое не леденеет. Ответ — заледенел ли.
 */
export function zamorozit(predmet) {
  if (!predmet.material) return false;
  if (!(predmet.vlaga > 0) && !predmet.material.zamerzaet) return false;
  predmet.led = CHISLA.LED_VREMYA;
  return true;
}

/* Во льду ли предмет. */
export const voLdu = (predmet) => predmet.led > 0;

/* Лёд тает сам; пока он есть, вода подо льдом не сохнет. */
export function tayat(predmet, dt) {
  if (predmet.led > 0) predmet.led = Math.max(0, predmet.led - dt);
}

/* Лёд колется от удара и тока — даже у того, что удар обычно не берёт
   (рыхлое: замёрзшая копна раскалывается). Бесконечно прочное — нет. */
export function kolyotsya(predmet, traits) {
  return Boolean(voLdu(predmet) && traits && (traits.crush || traits.shock)
    && predmet.material && Number.isFinite(predmet.material.prochnost));
}

/*
 * Предмет внутри плотного облака пара: мокнет (пока облако не поредеет,
 * влага держится), чуть греется и гаснет, если горел. Ответ — потушен ли.
 */
export function parom(predmet, dt) {
  if (!predmet.material) return false;
  predmet.vlaga = Math.max(predmet.vlaga, CHISLA.PAR_VLAGA);
  predmet.teplo += CHISLA.PAR_TEPLO * dt;
  return potushit(predmet);
}

/* Ведёт ли предмет ток: по материалу (железо — всегда) — или мокрый, как
   мокрое тело (решение Сергея 06.10: одинаково для всех). Лёд — нет
   (v1.2.0, утверждено Сергеем 26.10): замёрзшая вода ток не ведёт, мокрое
   подо льдом цепь рвёт, пока не оттает. */
export function provodit(predmet) {
  return Boolean(predmet.material && (predmet.material.provodit || (predmet.vlaga > 0 && !(predmet.led > 0))));
}

/* Разряд коснулся предмета: если ведёт ток — на нём искры (заряд 1). */
export function zaryadit(predmet, traits) {
  if (!traits || !traits.shock || !provodit(predmet)) return false;
  predmet.zaryad = 1;
  return true;
}

/* Заряд гаснет сам. */
export function razryadit(predmet, dt) {
  if (predmet.zaryad > 0) predmet.zaryad = Math.max(0, predmet.zaryad - CHISLA.ZARYAD_GASNET * dt);
}
