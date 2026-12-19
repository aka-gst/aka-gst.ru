/*
 * УЧИТЕЛЬ ЗА МОНЕТЫ (27.10, этап 3; разбор — docs/RAZBOR-ULTIMA-ONLINE.md
 * §3.1 «Учитель-NPC» и §4, история №3).
 *
 * UO: дал NPC золото — он учит навыку до трети своего значения, не выше
 * 42, если сам владеет им на 60+. У нас — то же отношение, а цена в наших
 * монетах (их мало: карман 1–3, задание 4–7): УРОК_ОЧКОВ очков за урок,
 * монета за ОЧКОВ_ЗА_МОНЕТУ очка. Монеты наконец есть куда деть — петля
 * «украл → потратил» замыкается на навыке, который тут же работает (шанс
 * кармана, скрытность, сила молнии — src/navyki/model.js).
 *
 *   МАСТЕРА    житель по имени → навык и его уровень (MASTERA). Учит до
 *              min(уровень / 3, ПОТОЛОК). Навык «пока не пригодилось» (Взлом)
 *              не учит никто: урок, после которого ничего не меняется, — баг.
 *   РАЗГОВОР   у мастера в разговоре — выбор «Научишь? (N монет)»: виден,
 *              только если монет хватает и есть чему учить (условие
 *              { urok: навык }, src/razgovory.js). Засчёт — по последствию:
 *              значение навыка выросло, монеты ушли (событие 'urok').
 *   ЗАКРЫТО    убийце (знает кровь) и тому, кого ищут, мастер не говорит
 *              вовсе — отказ разговора (src/zhiteli/razgovor.js), «лавка
 *              закрыта» UO без новой строки кода.
 *
 *   ЗВАНИЕ     (решение Сергея 27.10, вечер, п.1) очки урока копятся в
 *              world.navyki.urok — звание (zvanie.js) берёт из них не больше
 *              половины порога; остальное — своими делами.
 *   ПРИЁМ      (п.3) первый урок навыка даёт приём мастера — фору к отдаче
 *              на малых значениях (model.js, PRIYOM): карманник 10 % → 19 %.
 *              Событие урока несёт «было/стало» действия навыка словами
 *              (DEYSTVIE), экран показывает их тостом (src/glavnoe/navyki.js).
 *
 * Реплики — черновик сессии, в docs/OZVUCHIT-UO.md.
 * Поломка для проверки: UCHITEL.on = false — выбора урока нет ни у кого.
 */

import { vkl, IMYA, NAVYKI, shansKarmana, tishinaMnozhitel, posohOglushenie, terpenie, moshchMnozhitel } from './model.js';
import { nauchit } from './rost.js';

export const UCHITEL = { on: true, urokOchkov: 10, ochkovZaMonetu: 2, potolok: 42 };

/* Мастер → навык, уровень, слово после урока. */
export const MASTERA = {
  'Саня': { navyk: 'karmannik', uroven: 75, slovo: 'Руку мягче. Как будто здороваешься. С кошельком' },
  'Евгений': { navyk: 'bolt', uroven: 90, slovo: 'Фаза, ноль, и не держись за мокрое. Свободен' },
  'Никита': { navyk: 'skrytnost', uroven: 80, slovo: 'Ступай как дух ступает. Он за шаги не платит' },
  'Прохор': { navyk: 'posoh', uroven: 70, slovo: 'Бей от плеча, а не от обиды. Обиду потом' },
  'Валентина Петровна': { navyk: 'ubezhdenie', uroven: 90, slovo: 'Говорите тише, улыбайтесь шире. Справка не нужна' },
};
const POKA = new Set(NAVYKI.filter((n) => n.poka).map((n) => n.id));

/* Что умеет навык сейчас — числом, для «было → стало» после урока. */
const pct = (x) => `${Math.round(x * 100)} %`;
const raz = (x) => `×${x.toFixed(2).replace('.', ',')}`;
export const DEYSTVIE = {
  karmannik: ['шанс кражи', (w) => pct(shansKarmana(w))],
  bolt: ['сила молнии', (w) => raz(moshchMnozhitel(w, ['bolt']))],
  skrytnost: ['шум шага', (w) => pct(tishinaMnozhitel(w))],
  posoh: ['оглушение посохом', (w) => raz(posohOglushenie(w))],
  ubezhdenie: ['терпение стражи', (w) => raz(terpenie(w))],
};
const deystvie = (w, navyk) => (DEYSTVIE[navyk] ? DEYSTVIE[navyk][1](w) : '');

const imyaZhitelya = (civ) => String((civ && civ.resident && civ.resident.name) || '').split(' ·')[0].trim();
export const masterOf = (civ) => (UCHITEL.on ? MASTERA[imyaZhitelya(civ)] || null : null);

/* До скольки учит мастер. */
export const potolokUroka = (m) => Math.min(m.uroven / 3, UCHITEL.potolok);

/* Сколько очков даст урок сейчас и почём. */
export function urokSeychas(world, civ) {
  const m = masterOf(civ);
  if (!m || !vkl(world) || POKA.has(m.navyk)) return null;
  const bylo = world.navyki.zn[m.navyk] || 0;
  const ochki = Math.max(0, Math.min(UCHITEL.urokOchkov, potolokUroka(m) - bylo));
  if (ochki < 1e-6) return { m, ochki: 0, cena: 0 };
  return { m, ochki, cena: Math.ceil(ochki / UCHITEL.ochkovZaMonetu) };
}

/* Для условия разговора: { navyk: можно ли учиться сейчас (монет хватает) }. */
export function urokCtx(world, civ) {
  const u = urokSeychas(world, civ);
  if (!u || u.ochki <= 0) return {};
  return { [u.m.navyk]: (world.coinsLeft || 0) >= u.cena };
}

/* Вставить выбор урока в дерево мастера: в каждый узел, где есть «Бывай». */
export function dobavitUrok(civ) {
  const m = masterOf(civ);
  const tree = civ && civ.resident && civ.resident.tree;
  if (!m || !tree || !tree.nodes || POKA.has(m.navyk) || tree.nodes.urok) return false;
  const cena = Math.ceil(UCHITEL.urokOchkov / UCHITEL.ochkovZaMonetu);
  for (const node of Object.values(tree.nodes)) {
    const choices = node.choices || [];
    const i = choices.findIndex((c) => c.id === 'poka');
    if (i < 0) continue;
    choices.splice(i, 0, {
      id: 'urok',
      text: `Научишь? ${IMYA[m.navyk].toLowerCase()} (до ${cena} мон.)`,
      if: { urok: m.navyk },
      do: [{ act: 'urok', navyk: m.navyk }],
      next: 'urok',
    });
  }
  tree.nodes.urok = { say: m.slovo, choices: [{ id: 'ok', text: 'Спасибо.', next: null }] };
  return true;
}

/* Действие урока (ACTS.urok, src/zhiteli/mir.js). Последствие — в мире. */
export function urok(world, civ, navyk) {
  const u = urokSeychas(world, civ);
  if (!u || u.m.navyk !== navyk || u.ochki <= 0 || (world.coinsLeft || 0) < u.cena) {
    world.events.push({ type: 'urok', ok: false, navyk, id: civ && civ.resident ? civ.resident.id : null });
    return false;
  }
  const bylo = world.navyki.zn[navyk] || 0;
  const delBylo = deystvie(world, navyk);
  world.coinsLeft -= u.cena;
  const v = world.navyki.zn[navyk] || 0;
  nauchit(world, navyk, u.ochki);
  /* Сколько очков урок на самом деле дал (сотня — потолок): их звание
     считает отдельно от своих. */
  const n = world.navyki;
  n.urok = n.urok || {};
  n.urok[navyk] = (n.urok[navyk] || 0) + ((n.zn[navyk] || 0) - v);
  world.events.push({
    type: 'urok', ok: true, navyk, bylo, stalo: world.navyki.zn[navyk], monety: u.cena,
    id: civ.resident.id, delImya: DEYSTVIE[navyk] ? DEYSTVIE[navyk][0] : '', delBylo, delStalo: deystvie(world, navyk),
  });
  world.events.push({ type: 'coins', delta: -u.cena, left: world.coinsLeft });
  return true;
}

export const vseSlovaUchiteley = () => Object.values(MASTERA).map((m) => m.slovo);
