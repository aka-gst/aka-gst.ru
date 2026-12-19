/*
 * ТЕХНОМАГИЯ — мир, часть: заряд посоха (06.10).
 *
 * docs/VERTIKAL-KRYUK-RAZRUSHENIE.md, раздел 8 «Энергия посоха», и мир
 * docs/MIR.md: магию продаёт «Облмагсбыт» по счётчику, заряд посоха —
 * лимит по договору, пустой посох — «отключили за неуплату».
 *
 *   ЗАПАС      POSOH.zapas единиц.
 *   ЦЕНА       по длине очереди, растёт быстрее размера: одиночное
 *              POSOH.cena[1], пара [2], тройка [3] — почти весь запас.
 *              Списывается в миг выпуска (igrok.js), не при наборе.
 *   ВОССТАНОВЛЕНИЕ  POSOH.vosst ед/с, пока колдуешь (выпускал меньше
 *              POSOH.pokoy секунд назад или набираешь); POSOH.vosstPokoy —
 *              когда не колдуешь. После тройки — долгая перезарядка.
 *   ПУСТОЙ     заряда не хватает на то, что в руке (или на одиночное, если
 *              рука пуста): выпуск не выходит — посох щёлкает (событие
 *              posoh-pust: цена, сколько есть, сколько ждать), очередь
 *              остаётся в руке. Удар посохом (udar.js) открыт везде, где
 *              посох пуст: маг без магии не беспомощен, но слаб.
 *
 * Первое прохождение — одиночные: 10 из 100, а восстанавливается за
 * секунду покоя больше, чем стоит плевок, — заряд почти не кончается.
 *
 * Этаж может выключить счётчик: `posoh: false` в уровне (витрины петель,
 * «Лаборатория» — там стихии нажимают на манекенах, а не на бой).
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: POSOH.on = false — счётчика нет, тройки бесплатны;
 * tests/posoh.mjs, «тройки упираются в пустой посох», обязан покраснеть.
 */

import { cenaMnozhitel } from '../navyki/model.js';
import { dogovorRazreshaet, dogovorVypusk } from '../derevnya2/nachalo.js';

export const POSOH = {
  on: true,
  zapas: 100,
  /* Цена по длине очереди: [—, одиночное, пара, тройка]. */
  cena: [0, 10, 30, 80],
  vosst: 5,          /* ед/с, пока колдуешь */
  vosstPokoy: 16,    /* ед/с, когда не колдуешь */
  pokoy: 1.2,        /* с без выпуска и набора — «не колдуешь» */
  shchelchok: 0.35,  /* с между двумя щелчками пустого посоха */
};

export const cenaOcheredi = (n) => POSOH.cena[Math.max(1, Math.min(POSOH.cena.length - 1, n))];

export function sozdatPosoh(level) {
  if (level && level.posoh === false) return null;
  return { zaryad: POSOH.zapas, zapas: POSOH.zapas, tishina: POSOH.pokoy, shch: 0 };
}

/* Идёт ли счётчик на этом этаже. */
export function posohVkl(world) {
  return Boolean(POSOH.on && world.player && world.player.posoh && !world.laboratoriya);
}

/* Цена того, что в руке сейчас (одиночное — если рука пуста). */
export function cenaVRuke(world) {
  /* Навыки стихий (src/navyki/): на этаже с флагом — скидка до −70%; иначе ×1. */
  return cenaOcheredi(world.player.stack.length || 1) * cenaMnozhitel(world, world.player.stack);
}

/* Заряда не хватает на то, что в руке. */
export function posohPust(world) {
  if (!posohVkl(world)) return false;
  return world.player.posoh.zaryad < cenaVRuke(world);
}

/* Доля заряда 0..1 — для шкалы; null, если счётчика нет. */
export function dolyaZaryada(world) {
  if (!posohVkl(world)) return null;
  const p = world.player.posoh;
  return Math.max(0, Math.min(1, p.zaryad / p.zapas));
}

/* Шаг: восстановление и остывание щелчка. Зовётся из igrok.js. */
export function posohShag(world, dt) {
  if (!posohVkl(world)) return;
  const player = world.player;
  const p = player.posoh;
  p.shch = Math.max(0, p.shch - dt);
  if (player.chargeLeft > 0) p.tishina = 0;
  else p.tishina += dt;
  const rate = p.tishina >= POSOH.pokoy ? POSOH.vosstPokoy : POSOH.vosst;
  p.zaryad = Math.min(p.zapas, p.zaryad + rate * dt);
}

/*
 * Выпуск: true — заряда хватило и он списан; false — посох щёлкнул
 * (событие posoh-pust), выпуска нет. Без счётчика — всегда true.
 */
export function oplatitVypusk(world, cenaZadana = null) {
  /* Начало деревни v2: лимит по договору — выстрел раз в N секунд
     (src/derevnya2/nachalo.js). Рано — событие dogovor, очередь в руке. */
  if (!dogovorRazreshaet(world)) return false;
  if (!posohVkl(world)) { dogovorVypusk(world); return true; }
  const player = world.player;
  const p = player.posoh;
  /* Своя цена — у рывка-молнии (src/mir/ryvok.js): не по длине очереди. */
  const cena = cenaZadana ?? cenaVRuke(world);
  if (p.zaryad >= cena) {
    p.zaryad -= cena;
    p.tishina = 0;
    world.events.push({ type: 'posoh-spisano', cena, ostalos: p.zaryad, size: player.stack.length });
    dogovorVypusk(world);
    return true;
  }
  player.cooldown = Math.max(player.cooldown || 0, 0.18);
  if (p.shch <= 0) {
    p.shch = POSOH.shchelchok;
    /* Сколько ждать до выпуска — по скорости покоя: ждёшь, не колдуя. */
    const zhdat = (cena - p.zaryad) / POSOH.vosstPokoy + Math.max(0, POSOH.pokoy - p.tishina);
    world.events.push({ type: 'posoh-pust', cena, zaryad: p.zaryad, zhdat, x: player.x, y: player.y });
  }
  return false;
}
