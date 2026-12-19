/*
 * ДЕРЕВНЯ — ноша: хрупкое в руках и в сумке (06.10, слова Сергея через
 * координатора: «куча банок… не разбить её. Разбил — проиграл всё»; «два
 * способа нести, и это разные задания»).
 *
 *   В РУКАХ (player.ruki) — крупное: банка Верховного, кувшин, ведро. Руки
 *     заняты: не залезть ни на что (src/mir/vysota.js, jump), шаг медленнее
 *     (NOSHA.tempRuki, src/mir/igrok.js). Хрупкое в руках бьётся от удара по
 *     герою (толчок, ожог, ток, купание), падения с высоты ≥ 2, взрыва ближе
 *     NOSHA.vzryvR и своей молнии (выпустил молнию с вещью в руках).
 *     Кнопок новых нет (слово Сергея): с ношей в руках ПУСК — ведро с водой
 *     «вылить» (лужа перед собой, как у бочки, гасит огонь; у колодца, бочки,
 *     реки — снова полное), иначе «бросить» (вещь летит на две клетки:
 *     хрупкое бьётся, ведро ложится на землю). Пустые руки и пустой посох у
 *     лежащей вещи — ПУСК её поднимает.
 *   ПРОЧНОСТЬ (слово Сергея): у хрупкой вещи запас 100. Слабый удар (толчок,
 *     ожог, шаг вниз с высоты 1) снимает 25–40, сильный (падение с 2+,
 *     взрыв рядом, ток, вода/обрыв) — сразу всё. «Цела / треснула / вот-вот»
 *     — в строке ношения (src/glavnoe/hud.js).
 *   В СУМКЕ (player.sumka, до NOSHA.sumka вещей) — мелкое: колба с маной.
 *     Руки свободны, всё можно; страдает, только если ГЕРОЙ получил удар или
 *     упал («круто бегаешь, всех убиваешь — и не сломалась»).
 *   БАНКА ВЕРХОВНОГО — ядро: взял — она в руках. Разбилась — конец игры
 *     (world.state 'dead', deathCause 'banka'): экран «БАНКА РАЗБИТА» с
 *     кнопками «к сохранению» и «заново» (src/glavnoe/etazh.js).
 *   ЗАДАНИЯ (level.nosha: id задания → { vid }): взял задание — житель дал
 *     вещь; разбилась — задание провалено (src/zhiteli/shablony.js,
 *     provaleno: 'razbito'); сделано — вещь отдана (снята с героя).
 *   Прочие банки подвала — стёкла (TILE.GLASS) рядом с ядром: разбил —
 *     событие `banki` и счёт в следе (деревня запоминает).
 *
 * ЗАКОН МЯГКОГО (12.10, третий способ Даши): хрупкое, брошенное на мягкое,
 *   не бьётся. Мягкое — копна сена (HAY), куст (KUST), вода (DEEP). Вещь
 *   ложится, где упала (в воде — всплывает у ближней кромки), и её снова
 *   можно поднять. Вещь задания, легшая в клетки цели задания или у их
 *   кромки (level.nosha[id].cel), — доставлена (world.nosha.uCeli[id] =
 *   'brosok', src/zhiteli/shablony.js засчитывает). На причале копна сена
 *   (src/derevnya/karta.js): кувшин бросают на неё с берега. На камень,
 *   доски, траву — разбит, как прежде.
 *
 * Поломка для проверки: NOSHA.khrupkost = false — ничто не бьётся;
 * NOSHA.myagkoe = false — закон мягкого выключен (всё хрупкое бьётся).
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { razlitMaslo } from '../khimiya-mir.js';
import { questState, STATE } from '../zadaniya.js';
/* Навык «Метание» (src/navyki/): бросок дальше, всплеск шире. */
import { metanieDalnost, metanieVsplesk } from '../navyki/model.js';

const T = TILE_SIZE;

export const NOSHA = {
  sumka: 6, tempRuki: 0.8, vzryvR: 2.5 * T, brosok: 2 * T, khrupkost: true,
  zapas: 100, slabyy: [25, 40], myagkoe: true,
  /* Радиус лужи из разбитой бутыли масла, клеток. */
  luzhaMasla: 1.7,
};

/* Мягкое: на него хрупкое падает целым. */
const MYAGKOE = new Map([[TILE.HAY, 'seno'], [TILE.KUST, 'kust'], [TILE.DEEP, 'voda']]);
const kletkaTochki = (world, x, y) => world.tiles[Math.floor(y / T) * world.w + Math.floor(x / T)];
export function myagkoeV(world, x, y) {
  return NOSHA.myagkoe ? MYAGKOE.get(kletkaTochki(world, x, y)) || null : null;
}

/* Упало в воду — всплывает у ближней кромки (середина между клеткой воды
   и соседней сухой проходимой); сухой рядом нет — плавает, где упало. */
function uKromki(world, x, y) {
  const cx = Math.floor(x / T);
  const cy = Math.floor(y / T);
  let best = null;
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const t = world.tiles[(cy + dy) * world.w + cx + dx];
    if (t === undefined || t === TILE.DEEP || blocksMove(t)) continue;
    const kx = (cx + 0.5 + dx * 0.5) * T;
    const ky = (cy + 0.5 + dy * 0.5) * T;
    const d = Math.hypot(kx - x, ky - y);
    if (!best || d < best.d) best = { x: kx, y: ky, d };
  }
  return best ? { x: best.x, y: best.y } : { x, y };
}

/* Лежащая вещь задания — в клетках цели или у их кромки (полклетки). */
function vCeli(level, v) {
  const n = v.zadanie && level.nosha && level.nosha[v.zadanie];
  if (!n || !n.cel) return false;
  return n.cel.some(([x, y]) => v.x >= (x - 0.5) * T && v.x <= (x + 1.5) * T && v.y >= (y - 0.5) * T && v.y <= (y + 1.5) * T);
}

/* Состояние словом — для строки ношения. */
export function sostoyanieVeshchi(v) {
  if (!v || !v.khrupkoe) return '';
  const z = v.zapas ?? NOSHA.zapas;
  return z > 66 ? 'ЦЕЛА' : z > 33 ? 'ТРЕСНУЛА' : 'ВОТ-ВОТ';
}

export const VESHCHI = {
  banka: { imya: 'БАНКА ВЕРХОВНОГО', gde: 'ruki', khrupkoe: true },
  kuvshin: { imya: 'КУВШИН', gde: 'ruki', khrupkoe: true },
  /* Бутыль масла (29.11, «кинуть масло», DOS2/BG3): бросил — разбилась, где упала,
     лужа масла (khimiya, razlitMaslo); огонь бежит по ней. src/derevnya2/pristan.js. */
  /* brosok — дальность, клеток (04.12, приёмка: с 2 клеток кидающий стоял в
     конусе стража, засада становилась погоней; лёгкую бутыль кидают на 4). */
  'butyl-masla': { imya: 'БУТЫЛЬ МАСЛА', gde: 'ruki', khrupkoe: true, razliv: 'maslo', brosok: 4 },
  vedro: { imya: 'ВЕДРО', gde: 'ruki', khrupkoe: false },
  kolba: { imya: 'КОЛБА С МАНОЙ', gde: 'sumka', khrupkoe: true },
  /* Пустая банка, уплывшая рекой (деревня v2, src/derevnya2/mesta.js). */
  'banka-pustaya': { imya: 'ПУСТАЯ БАНКА', gde: 'ruki', khrupkoe: true },
};

/* Урон герою — те же события, что считает кольцо (src/kolco/konstanty.js,
   hurtBy); своя копия — чтобы шаг мира не тянул кольцо в кольцо импортов. */
function uronGeroyu(e) {
  if (e.type === 'ignite' || e.type === 'plunge') return Boolean(e.player);
  return e.type === 'shoved' || e.type === 'shocked-self' || e.type === 'death' || e.type === 'backfire';
}

export function nachatNoshu(world, level) {
  const p = world.player;
  p.ruki = null;
  p.sumka = [];
  world.nosha = { vydano: {}, razbito: {}, lezhit: (level.vedra || []).map(([x, y]) => ({ vid: 'vedro', voda: true, x: (x + 0.5) * T, y: (y + 0.5) * T })) };
  /* Прочие вещи, лежащие с начала (level.lezhit: { vid, at }) — бутыль масла у старта. */
  for (const l of level.lezhit || []) world.nosha.lezhit.push({ vid: l.vid, voda: false, x: (l.at[0] + 0.5) * T, y: (l.at[1] + 0.5) * T });
}

export function vzyatVRuki(world, vid, extra = {}) {
  const p = world.player;
  if (p.ruki) return false;
  p.ruki = { vid, ...VESHCHI[vid], zapas: NOSHA.zapas, ...extra };
  world.events.push({ type: 'nosha', what: 'v-ruki', vid });
  return true;
}

export function vSumku(world, vid, extra = {}) {
  const p = world.player;
  if ((p.sumka || []).length >= NOSHA.sumka) return false;
  p.sumka.push({ vid, ...VESHCHI[vid], zapas: NOSHA.zapas, ...extra });
  world.events.push({ type: 'nosha', what: 'v-sumku', vid });
  return true;
}

/* Вещь задания цела и при герое. */
export function estVesch(world, zadanie) {
  const p = world.player;
  return Boolean((p.ruki && p.ruki.zadanie === zadanie) || (p.sumka || []).some((v) => v.zadanie === zadanie));
}

/* Задание сделано — вещь отдана. */
export function otdat(world, zadanie) {
  const p = world.player;
  if (p.ruki && p.ruki.zadanie === zadanie) p.ruki = null;
  p.sumka = (p.sumka || []).filter((v) => v.zadanie !== zadanie);
}

function razbit(world, vesch, why) {
  const p = world.player;
  if (p.ruki === vesch) p.ruki = null;
  else p.sumka = p.sumka.filter((v) => v !== vesch);
  if (vesch.zadanie) world.nosha.razbito[vesch.zadanie] = why;
  world.events.push({ type: 'razbito', vid: vesch.vid, why, x: p.x, y: p.y });
  if (vesch.vid === 'banka' && world.state === 'play') {
    world.state = 'dead';
    world.deathCause = 'banka';
  }
}

function blizko(world, r) {
  const p = world.player;
  return world.blasts.some((b) => (b.life || 0) > 0 && Math.hypot(b.x - p.x, b.y - p.y) <= r + (b.radius || 0));
}

function uVody(world) {
  const p = world.player;
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const t = world.tiles[(cy + dy) * world.w + cx + dx];
      if (t === TILE.BARREL || t === TILE.DEEP) return true;
    }
  }
  return false;
}

/*
 * Шаг ноши — из шага мира (src/derevnya/sled.js) после заданий: события
 * этого кадра уже в world.events. splashWater передаётся снаружи (нет
 * кольца импортов с world.js).
 */
export function shagNoshi(world, intent, splashWater) {
  if (!world.nosha) return;
  const p = world.player;
  const level = world.level;

  /* Взятое ядро — банка в руках. */
  if (world.core && world.core.taken && !world.nosha.banka) {
    world.nosha.banka = true;
    /* Что было в руках — на землю: банку берут обеими. */
    if (p.ruki) {
      if (p.ruki.khrupkoe) razbit(world, p.ruki, 'brosil');
      else world.nosha.lezhit.push({ vid: p.ruki.vid, voda: false, x: p.x, y: p.y });
      p.ruki = null;
    }
    vzyatVRuki(world, 'banka');
  }

  /* Вещи заданий: взял задание — житель дал. */
  const log = world.zhiteli && world.zhiteli.log;
  for (const [id, n] of Object.entries(level.nosha || {})) {
    if (world.nosha.vydano[id] || !log) continue;
    if (questState(log, id) !== STATE.taken) continue;
    const ok = VESHCHI[n.vid].gde === 'ruki' ? vzyatVRuki(world, n.vid, { zadanie: id }) : vSumku(world, n.vid, { zadanie: id });
    if (ok) world.nosha.vydano[id] = true;
  }

  /* ПУСК — по нажатию, не по удержанию. */
  /* Кадр, в который ПУСК съел воин (поднял или швырнул, src/voin/brosok.js), — не наш. */
  const pusk = Boolean(intent && intent.attack) && !p.puskBylo && p.voinPuskKadr !== world.time;
  p.puskBylo = Boolean(intent && intent.attack);

  /* Лежащее (ведро): пустые руки, пустой посох — ПУСК рядом поднимает. */
  if (pusk && !p.ruki && p.alive && !(p.stack || []).length) {
    /* 1.2 клетки — тот же радиус, с которого видна подсказка «ПУСК У ВЕЩИ —
       ПОДНЯТЬ» (src/mehaniki.js, NUZHDA_M.veshchR); было 0.9 — подсказка
       горела, а ПУСК не поднимал (приёмка 04.12). */
    const v = world.nosha.lezhit.find((x) => !x.dostavlen && Math.hypot(x.x - p.x, x.y - p.y) <= 1.2 * T);
    if (v) {
      world.nosha.lezhit = world.nosha.lezhit.filter((x) => x !== v);
      const extra = { voda: v.voda };
      if (v.zadanie) extra.zadanie = v.zadanie;
      if (v.zapas !== undefined) extra.zapas = v.zapas;
      vzyatVRuki(world, v.vid, extra);
      return;
    }
  }

  /* С ношей ПУСК: ведро с водой — вылить, иначе — бросить. */
  const r = p.ruki;
  const vpered = (k) => ({ x: p.x + Math.cos(p.angle) * k, y: p.y + Math.sin(p.angle) * k });
  if (r && r.vid === 'vedro' && !r.voda && uVody(world)) {
    r.voda = true;
    world.events.push({ type: 'nosha', what: 'nabral', vid: 'vedro' });
  }
  if (pusk && r && p.alive && !r.voin) {
    if (r.vid === 'vedro' && r.voda) {
      const c = vpered(1.2 * T * metanieDalnost(world));
      splashWater(world, c.x, c.y, 1.3 * T * metanieVsplesk(world));
      r.voda = false;
      world.events.push({ type: 'nosha', what: 'vylil', x: c.x, y: c.y });
    } else if (r.vid === 'banka') {
      /* Банку Верховного ПУСКом не бросают: кнопка под большим пальцем, а
         бросок — конец игры (Сергей: «разбил — проиграл»; бросок случайный
         — нечестный проигрыш). Только подсказка; разбить можно падением. */
      world.events.push({ type: 'nosha', what: 'ne-brosayu', vid: r.vid });
    } else {
      /* Своя дальность у вещи (VESHCHI.brosok, клетки); до первой стены —
         бутыль не перелетает сарай. */
      const dal = (VESHCHI[r.vid] && VESHCHI[r.vid].brosok ? VESHCHI[r.vid].brosok * T : NOSHA.brosok) * metanieDalnost(world);
      let c = vpered(0);
      for (let k = T / 4; k <= dal; k += T / 4) {
        const n = vpered(k);
        if (blocksMove(world.tiles[Math.floor(n.y / T) * world.w + Math.floor(n.x / T)])) break;
        c = n;
      }
      const myagko = r.khrupkoe ? myagkoeV(world, c.x, c.y) : null;
      if (r.khrupkoe && NOSHA.khrupkost && !myagko) {
        /* Бутыль масла — лужа там, куда упала (не у ног). */
        if (VESHCHI[r.vid] && VESHCHI[r.vid].razliv === 'maslo') { razlitMaslo(world, c.x, c.y, NOSHA.luzhaMasla * T); world.events.push({ type: 'nosha', what: 'razlil', vid: r.vid, x: c.x, y: c.y }); }
        razbit(world, r, 'brosil');
      }
      else {
        p.ruki = null;
        if (myagko === 'voda') c = uKromki(world, c.x, c.y);
        const v = { vid: r.vid, voda: false, x: c.x, y: c.y };
        if (r.zadanie) { v.zadanie = r.zadanie; v.zapas = r.zapas; }
        world.nosha.lezhit.push(v);
        world.events.push({ type: 'nosha', what: 'brosil', vid: r.vid, x: c.x, y: c.y, myagko });
        if (v.zadanie && vCeli(level, v)) {
          v.dostavlen = true;
          world.nosha.uCeli = world.nosha.uCeli || {};
          world.nosha.uCeli[v.zadanie] = 'brosok';
          world.events.push({ type: 'nosha', what: 'dostavleno', vid: v.vid, zadanie: v.zadanie, x: c.x, y: c.y });
        }
      }
    }
  }

  /* Что бьёт хрупкое: сильное — всё сразу, слабое — часть запаса. */
  if (!NOSHA.khrupkost) return;
  let silno = null;
  let slabo = 0;
  for (const e of world.events) {
    if (e.type === 'plunge' && e.player) silno = 'voda';
    else if (e.type === 'death' || e.type === 'shocked-self') silno = 'udar';
    else if (uronGeroyu(e)) slabo += 1;
    if (e.type === 'fall' && (e.from - e.to) >= 2) silno = 'padenie';
    else if (e.type === 'fall' || e.type === 'step-down') slabo += 1;
  }
  const rukam = blizko(world, NOSHA.vzryvR) ? 'vzryv' : null;
  const bit = (v, sila, why) => {
    if (!v.khrupkoe) return;
    v.zapas = sila === Infinity ? 0 : (v.zapas ?? NOSHA.zapas) - sila;
    if (v.zapas <= 0) razbit(world, v, why);
    else world.events.push({ type: 'nosha', what: 'tresnula', vid: v.vid, zapas: Math.round(v.zapas) });
  };
  const udar = () => NOSHA.slabyy[0] + Math.random() * (NOSHA.slabyy[1] - NOSHA.slabyy[0]);
  if (p.ruki) {
    if (silno || rukam) bit(p.ruki, Infinity, silno || rukam);
    else for (let i = 0; i < slabo && p.ruki; i += 1) bit(p.ruki, udar(), 'udar');
  }
  for (const v of [...(p.sumka || [])]) {
    if (silno) bit(v, Infinity, silno);
    else for (let i = 0; i < slabo && p.sumka.includes(v); i += 1) bit(v, udar(), 'udar');
  }
}

/* Прочие банки подвала: стекло рядом с ядром разбито — сколько. */
export function schitatBanki(world, sled) {
  if (!world.core) return;
  const was = sled.banki || 0;
  let n = 0;
  for (const at of sled.steklo || (sled.steklo = steklaPodvala(world))) if (world.tiles[at] !== TILE.GLASS) n += 1;
  if (n > was) {
    sled.banki = n;
    world.events.push({ type: 'banki', razbito: n, novyh: n - was });
  }
}

function steklaPodvala(world) {
  const out = [];
  const cx = Math.floor(world.core.x / T);
  const cy = Math.floor(world.core.y / T);
  for (let y = cy - 3; y <= cy + 3; y += 1) {
    for (let x = cx - 6; x <= cx + 6; x += 1) {
      const at = y * world.w + x;
      if (world.level.tiles[at] === TILE.GLASS) out.push(at);
    }
  }
  return out;
}
