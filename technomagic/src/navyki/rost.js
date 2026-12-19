/*
 * ТЕХНОМАГИЯ — навыки: рост (06.10). Модель — model.js.
 *
 *   ПРАВИЛО  навык растёт только от действия с ПОСЛЕДСТВИЕМ: попал, поджёг,
 *            потушил, залез, спрыгнул целым, стража прошла и не увидела.
 *            Нажатие впустую не растит ничего, и не чаще раза в ОКНО секунд
 *            на один навык: накликать нельзя.
 *   ЧИСЛА    приращение за действие убывает с уровнем (как в UO):
 *            0,09·(1−v/100)^1,2 + 0,003. Модель в tests/navyki.mjs: ~30
 *            очков — около 400 действий (≈ час активной игры именно этим
 *            навыком: за одно прохождение деревни — 15–30 в любимом, почти 0
 *            в остальных), 90 — около 3000 действий (несколько часов).
 *   ЗАДАНИЕ  при сдаче задания жителя каждый навык, что рос между «взял» и
 *            «сдал», получает +2…+5 сверх обычного роста.
 *   ТОСТ     «ОГОНЬ +1 (37)» — при пересечении целого, не чаще раза в 5 с;
 *            очередь в world.navyki.tost, показывает экран (vzyatTost).
 *
 * Шаг зовётся из src/mir/shag.js в конце кадра (events этого кадра уже в
 * мире) и только на этаже с флагом `navyki`.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { tileAt } from '../mir/setka.js';
import { hasSight } from '../mir/telo.js';
import { vkl, IDS, STIHII, NAVYKI } from './model.js';
import { popytkaKarmana } from './karmannik.js';

export const ROST = { okno: 2, a: 0.09, p: 1.2, pol: 0.003, tostPauza: 5, nagrada: [2, 5], okoloCast: 3, opytZadanie: 4, opytZaNazhatie: false };
/* ПОЛОМКА ДЛЯ ПРОВЕРКИ: ROST.opytZaNazhatie = true — опыт за каждый выпуск,
   с последствием или без; tests/nachalo.mjs, «шкала не растёт от пустого»,
   обязан покраснеть. */
/* «Пока не пригодилось» (Взлом): механики нет — рост закрыт, а не молчит. */
const POKA = new Set(NAVYKI.filter((x) => x.poka).map((x) => x.id));
const SKR_RADIUS = 6 * TILE_SIZE;
const UKR_RADIUS = 3 * TILE_SIZE;

/* Приращение за одно действие при значении v. */
export const priros = (v) => ROST.a * (1 - Math.max(0, Math.min(100, v)) / 100) ** ROST.p + ROST.pol;

/*
 * Одно действие навыка. ves — во сколько обычных действий оно считается.
 * Возвращает true, если очко начислено (окно прошло).
 */
export function dobavit(world, id, ves = 1) {
  if (!vkl(world) || !IDS.includes(id) || POKA.has(id)) return false;
  const n = world.navyki;
  const now = world.clock || 0;
  if (id in n.t && now - n.t[id] < ROST.okno) return false;
  n.t[id] = now;
  const was = n.zn[id] || 0;
  const add = Math.min(100 - was, priros(was) * ves);
  if (add <= 0) return false;
  nachislit(world, id, add);
  /* Опыт — одна шкала на экране (деревня v2, src/derevnya2/nachalo.js):
     действие с последствием в «действиях», повтор того же — по весу
     новизны. Второго счёта нет: шкала читает только это поле. */
  n.opyt = (n.opyt || 0) + ves;
  return true;
}

/* Урок у мастера (src/navyki/uchitel.js): прибавка без окна. */
export function nauchit(world, id, add) {
  if (!vkl(world) || !IDS.includes(id) || POKA.has(id) || !(add > 0)) return false;
  nachislit(world, id, add);
  return true;
}

/* Прибавка без окна (награда за задание). */
function nachislit(world, id, add) {
  const n = world.navyki;
  const was = n.zn[id] || 0;
  const now = Math.min(100, was + add);
  n.zn[id] = now;
  n.sum[id] = (n.sum[id] || 0) + (now - was);
  n.gryaz = true;
  if (Math.floor(now) > Math.floor(was)) {
    n.tost.push({ id, znach: Math.floor(now), delta: Math.floor(now) - Math.floor(was) });
    if (n.tost.length > 16) n.tost.shift();
  }
}

/* Текст тоста или null: не чаще раза в ROST.tostPauza секунд. Очередь сбрасывается. */
export function vzyatTost(world, imya) {
  if (!vkl(world)) return null;
  const n = world.navyki;
  const now = world.clock || 0;
  if (!n.tost.length || now - n.tostAt < ROST.tostPauza) return null;
  const last = n.tost[n.tost.length - 1];
  const delta = n.tost.filter((t) => t.id === last.id).reduce((s, t) => s + t.delta, 0);
  n.tost.length = 0;
  n.tostAt = now;
  return `${imya[last.id]} +${delta} (${last.znach})`;
}

/* Новизна: первое такое событие — полное действие, повтор — пятая часть. */
function novizna(n, kluch) {
  n.vid[kluch] = (n.vid[kluch] || 0) + 1;
  return n.vid[kluch] === 1 ? 1 : 0.2;
}

/* Чем выпущенное «попадает» (кроме общих последствий). */
const SLEDSTVIE = {
  fire: ['ignite'], water: ['soaked', 'doused'], wind: ['gust'], earth: ['boulder', 'crystal'], bolt: ['chain'],
};
const OBSHCHEE = new Set(['kill', 'sleep', 'held', 'frozen']);
const REAKCII = new Set(['moat', 'doused', 'maslo', 'hay', 'chain', 'crystal', 'boulder', 'frozen', 'vspyhnul', 'ugli', 'tresk', 'altered', 'consequence']);
const MATERIALY = new Set(['ignite', 'soaked', 'doused', 'glass', 'window-smash', 'barrel', 'hay', 'maslo', 'boulder', 'crystal', 'candle-lit', 'frozen', 'moat']);

const spokoen = (g) => g.alive && !(g.downed > 0) && !['chase', 'alert', 'search'].includes(g.state) && !((g.suspicion || 0) >= 0.5);
const tikhoVsem = (world) => !world.trevoga || world.trevoga.state === 'calm';

function sledstviyaZaklinaniya(world, ev, t) {
  const n = world.navyki;
  const staff = ev.some((e) => e.type === 'staff');
  for (const e of ev) {
    if (e.type === 'daemon' && Array.isArray(e.elements)) n.posl = { el: [...e.elements], t };
    if (!n.posl || t - n.posl.t > ROST.okoloCast) continue;
    const chuzhoy = e.type === 'ignite' && e.player !== false;
    if (chuzhoy) continue;
    const obshchee = OBSHCHEE.has(e.type) || (e.type === 'knock' && !staff);
    for (const el of n.posl.el) {
      if (!STIHII.includes(el)) continue;
      if (obshchee || (SLEDSTVIE[el] || []).includes(e.type)) dobavit(world, el);
    }
    if (REAKCII.has(e.type)) dobavit(world, 'alhimiya', novizna(n, `alh:${e.type}:${e.kind || ''}`));
  }
}

function zadaniya(world, ev) {
  const n = world.navyki;
  for (const e of ev) {
    if (e.type !== 'quest' || !e.id) continue;
    /* Сдача задания — сразу ROST.opytZadanie действий на шкалу опыта,
       даже если взято не было («вперёд паровоза» засчитывается). */
    if (e.state === 'sdelano') n.opyt = (n.opyt || 0) + ROST.opytZadanie;
    if (e.state === 'vzyato') n.zadan[e.id] = { ...n.sum };
    else if (e.state === 'sdelano' && n.zadan[e.id]) {
      const base = n.zadan[e.id];
      delete n.zadan[e.id];
      for (const id of IDS) {
        if ((n.sum[id] || 0) - (base[id] || 0) <= 1e-9) continue;
        const [lo, hi] = ROST.nagrada;
        nachislit(world, id, lo + Math.floor(Math.random() * (hi - lo + 1)));
        world.events.push({ type: 'navyk-nagrada', id, quest: e.id });
      }
    }
  }
}

export function shagNavykov(world, dt, intent = null) {
  if (!vkl(world)) return;
  const n = world.navyki;
  const p = world.player;
  const ev = world.events;
  const t = world.clock || 0;

  sledstviyaZaklinaniya(world, ev, t);
  if (ROST.opytZaNazhatie) for (const e of ev) if (e.type === 'daemon') n.opyt = (n.opyt || 0) + 1;

  for (const e of ev) {
    if (e.type === 'climb') dobavit(world, 'lazanie');
    if ((e.type === 'fall' || e.type === 'step-down') && e.from - e.to >= 2 && p.alive
        && !ev.some((x) => x.type === 'razbito' || x.type === 'death')) dobavit(world, 'akrobatika');
    if (e.type === 'staff' && e.hit === 'guard') dobavit(world, 'posoh');
    if (e.type === 'talk-say') dobavit(world, 'ubezhdenie');
    if (e.type === 'warn') n.pred = t;
    if (e.type === 'spot') n.pred = null;
    if (e.type === 'nosha' && e.what === 'vylil') n.brosok = t;
    if (e.type === 'doused' && n.brosok !== null && t - n.brosok <= 2.5) { dobavit(world, 'metanie'); n.brosok = null; }
    if (e.type === 'coin-thrown') n.moneta = t;
    if (MATERIALY.has(e.type) && !(e.type === 'ignite' && e.player !== false)) {
      dobavit(world, 'znanie', novizna(n, `mat:${e.type}:${e.kind || ''}`));
    }
  }
  if (n.pred !== null && n.pred !== undefined && t - n.pred >= 4) { dobavit(world, 'ubezhdenie'); n.pred = null; }
  if (n.brosok !== null && n.brosok !== undefined && t - n.brosok > 2.5) n.brosok = null;
  if (n.moneta !== null && n.moneta !== undefined) {
    if (t - n.moneta > 4) n.moneta = null;
    else if (world.enemies.some((g) => g.alive && g.heard && g.heard.origin && g.heard.origin.source === 'coin')) {
      dobavit(world, 'metanie');
      n.moneta = null;
    }
  }

  if (p.alive && p.crouch && !p.climb) {
    const speed = Math.hypot(p.vx || 0, p.vy || 0);
    const guard = (r, seen) => world.enemies.find((g) => spokoen(g)
      && Math.hypot(g.x - p.x, g.y - p.y) <= r && hasSight(world, g.x, g.y, p.x, p.y) === seen);
    /* Скрытность: идёт присев рядом со стражей, его видно ей — и не замечен. */
    if (speed > 8 && tikhoVsem(world) && guard(SKR_RADIUS, true)) {
      n.sled += speed * dt;
      if (n.sled >= TILE_SIZE) { n.sled = 0; dobavit(world, 'skrytnost'); }
    }
    /* Укрытие: замер в кусте, стража рядом, а его не видно. */
    if (speed <= 8 && tileAt(world, p.x, p.y) === TILE.KUST && tikhoVsem(world) && guard(UKR_RADIUS, false)) {
      n.ukr += dt;
      if (n.ukr >= 1) { n.ukr = 0; dobavit(world, 'ukrytie'); }
    } else n.ukr = 0;
  } else n.ukr = 0;

  zadaniya(world, ev);
}

/*
 * Карман — до свидетелей (src/mir/shag.js зовёт сразу после монет): событие
 * karmannik этого кадра должны увидеть свидетели этого же кадра (закон UO,
 * src/zakon/rozysk.js). До 27.10 попытка шла в конце кадра, в shagNavykov,
 * и событие пропадало раньше, чем его могли увидеть.
 */
export function karmanKadra(world, intent) {
  if (!vkl(world) || !intent || !intent.stash) return;
  popytkaKarmana(world, dobavit);
}
