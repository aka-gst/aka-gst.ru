/*
 * Подсказка во дворе и внутри башни (19.12, альфа Д13; бот-новичок tests/alfa-novichok.mjs
 * после Д10: ворота проходят 4 зерна из 5, но внутри двора шапка «ВЫНЕСТИ БАНКУ ИЗ
 * ХРАНИЛИЩА БАШНИ» без стрелки — до титров 0/5).
 *
 * Подсказка в момент нужды (PASPORT §3: подписей «что случится» нет, надписи только
 * когда застрял): ОДНА подсказка с именем ближайшей вещи-шага к банке и светом/стрелкой
 * на ней — не список способов и не исход. Шаги по месту игрока:
 *   dvor     во дворе, в башню не вошёл stoit с — вход: ОКНО БАШНИ / ДВЕРЬ ПОГРЕБА / СИЛОВАЯ ДВЕРЬ;
 *   koridor  в машинном зале или погребе — ДВЕРЬ В КОРИДОР (двери 54,13 и 61,13);
 *   hran     в коридоре, дверь хранилища закрыта — ДВЕРЬ ХРАНИЛИЩА (бочку и намёк на связку даёт лесенка
 *            по неудачам, ниже: что разгадывать — не объяснять);
 *   banka    дверь хранилища открыта или игрок в хранилище — банка берётся вплотную;
 *   vyhod    банка взята — выход на севере (57,2).
 * Подсказка стоит, пока игрок в шаге (у вещи не гаснет); не помогла за pokaz с — следующая вещь шага. Только в хабе.
 * Выключатель: BASHNYA_SPOSOBY.on = false — как было.
 *
 * Тексты — системные, КАПСОМ в стиле подсказок; ТЕКСТЫ ЖДУТ СЕРГЕЯ. Клетки — из
 * DEREVNYA2_PUT (src/derevnya2/karta.js). Слова на экран выводит src/glavnoe/hab.js
 * (podskazkaMomenta) поверх тоста.
 */
import { TILE_SIZE, TILE } from '../level.js';
import { DEREVNYA2_PUT as P } from '../derevnya2/karta.js';

const T = TILE_SIZE;

export const BASHNYA_SPOSOBY = {
  on: true,
  pauza: 8,
  /* с в шаге без продвижения до подсказки */
  stoit: { dvor: 12, koridor: 4, hran: 6, banka: 2, vyhod: 0 },
  pokaz: 30, /* с на одну вещь, потом следующая */
  veshchi: {
    dvor: [
      { id: 'okno', at: P.okno, text: 'ОКНО БАШНИ' },                       /* текст ждёт Сергея */
      { id: 'pogreb', at: P.dverPogreba, text: 'ДВЕРЬ ПОГРЕБА' },           /* текст ждёт Сергея */
      { id: 'silovaya', at: P.silovaya, text: 'СИЛОВАЯ ДВЕРЬ БАШНИ' },      /* текст ждёт Сергея */
    ],
    koridor: [
      { id: 'dver-zal', at: [54, 13], text: 'ДВЕРЬ В КОРИДОР' },            /* текст ждёт Сергея */
      { id: 'dver-pogreb', at: [61, 13], text: 'ДВЕРЬ В КОРИДОР' },         /* текст ждёт Сергея */
    ],
    hran: [
      { id: 'dver-hran', at: P.dverHranilishcha, text: 'ДВЕРЬ ХРАНИЛИЩА' }, /* текст ждёт Сергея */
    ],
    banka: [{ id: 'banka', at: P.yadro, text: 'БАНКА НА ПОСТАМЕНТЕ — ПОДОЙДИ ВПЛОТНУЮ' }], /* текст ждёт Сергея */
    vyhod: [{ id: 'vyhod', at: P.vyhod, text: 'С БАНКОЙ — К ВЫХОДУ НА СЕВЕРЕ' }],          /* текст ждёт Сергея */
  },
};

/*
 * ЛЕСЕНКА У ДВЕРИ ХРАНИЛИЩА ПО НЕУДАЧАМ (19.12, Д14). Дверь открывается связкой стихий — это загадка,
 * ядро игры: ответ словами не выдаётся и обхода нет. Считаются неудачные пробы: одиночная стихия,
 * выпущенная в сторону двери/бочки с расстояния до HRAN_LESTNICA.radius клеток, после которой за
 * `zaderzhka` с ни бочка, ни дверь не изменились (земля, превратившая бочку, — ход вперёд, не неудача).
 *   2 неудачи (nam)  — строка «СТИХИИ МОЖНО СОЧЕТАТЬ» (не называя каких и в каком порядке), pokaz с;
 *   4 неудачи (svet) — свет на бочке (там будет лужа), без слов; стоит, пока игрок у двери.
 * Тексты — системные, КАПСОМ; ТЕКСТ ЖДЁТ СЕРГЕЯ. Выключатель: HRAN_LESTNICA.on = false — как было.
 */
export const HRAN_LESTNICA = {
  on: true, nam: 2, svet: 4, radius: 12, zaderzhka: 2.5, pokaz: 10, pricel: 1.2,
  tekstNam: 'СТИХИИ МОЖНО СОЧЕТАТЬ', /* текст ждёт Сергея */
};

const BEDA = new Set(['spot', 'upor', 'arest', 'proseka-post', 'prachechnaya']);
const SHAG = 'hab-bashnya';
const ZHIVAYA = new Set([SHAG, 'hab-sposob', 'hab-dver']);

/* Шаг по клетке игрока (px, py — в клетках, дробные). */
export function etapBashni(world, px, py) {
  if (world.operation && world.operation.coreTaken) return 'vyhod';
  const kor = px >= 55 && px < 61;
  if (kor && py >= 7 && py < 11) return 'banka';
  if (kor && py >= 12 && py < 15) return world.tiles[P.dverHranilishcha[1] * world.w + P.dverHranilishcha[0]] === TILE.FORCE ? 'hran' : 'banka';
  if (px >= 46 && px < 70 && py >= 6 && py < 15.5) return 'koridor';
  if (px >= 34 && px < 88 && py >= 3.5 && py < 20) return 'dvor';
  return null;
}

const kletka = (world, [x, y]) => world.tiles[y * world.w + x];
/* Луч игрока (угол выпуска) проходит не дальше `pricel` клетки от центра клетки c. */
function celitVKletku(p, angle, c) {
  const dx = (c[0] + 0.5) - p.x / T, dy = (c[1] + 0.5) - p.y / T;
  const t = dx * Math.cos(angle) + dy * Math.sin(angle);
  return t > 0 && Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle)) <= HRAN_LESTNICA.pricel;
}

const dverZakryta = (world) => kletka(world, P.dverHranilishcha) === TILE.FORCE && !(world.operation && world.operation.coreTaken);
const uDveri = (world, p) => Math.hypot(p.x / T - (P.dverHranilishcha[0] + 0.5), p.y / T - (P.dverHranilishcha[1] + 0.5)) <= HRAN_LESTNICA.radius;
const sostoyanie = (world) => world.hranLestnitsa || (world.hranLestnitsa = { n: 0, zhdut: [], pokazN: 0, do: 0 });

/* Счёт неудач: зовётся КАЖДЫЙ шаг мира (src/mir/shag.js) — события выпусков живут один шаг и
   вызовы деревни (раз в кадр, у бота раз в 6) их пропускали бы. */
export function zametitHranilishche(world) {
  const L = HRAN_LESTNICA;
  const p = world.player;
  if (!L.on || !world.hab || !p || !p.alive) return;
  const s = sostoyanie(world);
  if (!dverZakryta(world)) { s.zhdut.length = 0; return; }
  const blizko = uDveri(world, p);
  for (const e of world.events || []) {
    if (e.type !== 'daemon' || !blizko || new Set(e.elements || []).size !== 1) continue;
    if (!celitVKletku(p, p.angle, P.dverHranilishcha) && !celitVKletku(p, p.angle, P.bochkaVody)) continue;
    s.zhdut.push({ t: world.time, bochka: kletka(world, P.bochkaVody) });
  }
  for (let i = s.zhdut.length - 1; i >= 0; i -= 1) {
    const z = s.zhdut[i];
    if (world.time - z.t < L.zaderzhka) continue;
    s.zhdut.splice(i, 1);
    if (kletka(world, P.bochkaVody) === z.bochka) s.n += 1;
  }
}

/* Показ лесенки; true — подсказка занята ею, время-подсказки башни молчат. */
function lestnitsaHranilishcha(world) {
  const L = HRAN_LESTNICA;
  const p = world.player;
  if (!L.on || !world.hab || !p || !p.alive) return false;
  const s = sostoyanie(world);
  const h = world.hint;
  const moya = Boolean(h && h.lestnica);
  if (!dverZakryta(world)) { if (moya) world.hint = null; return false; }
  const blizko = uDveri(world, p);
  if (h && !moya && !ZHIVAYA.has(h.step)) return false;
  if (!blizko || s.n < L.nam) { if (moya) world.hint = null; return false; }
  const cel = (id, text, at) => ({
    step: SHAG, id: `bashnya:${id}`, text, lestnica: true, cell: at ? [at[0], at[1]] : null,
    target: at ? { x: (at[0] + 0.5) * T, y: (at[1] + 0.5) * T } : null, aim: false, since: world.time,
  });
  if (s.n >= L.svet) {
    if (!(moya && h.id === 'bashnya:svet')) world.hint = cel('svet', '', P.bochkaVody);
    return true;
  }
  if (s.pokazN !== s.n) { s.pokazN = s.n; s.do = world.time + L.pokaz; world.hint = cel('sochetaj', L.tekstNam, null); return true; }
  if (moya && world.time < s.do) return true;
  if (moya) world.hint = null;
  return false;
}

/* Зовётся каждый кадр деревни из vestiKDveri. */
export function vestiKBashne(world) {
  const V = BASHNYA_SPOSOBY;
  const p = world.player;
  if (lestnitsaHranilishcha(world)) return;
  if (!V.on || !world.hab || !p || !p.alive) return;
  const s = world.bashnyaPodskazka || (world.bashnyaPodskazka = { etap: null, tU: 0, tPr: world.time, pokazano: {}, cur: null, konec: -99 });
  const dt = Math.max(0, Math.min(1, world.time - s.tPr));
  s.tPr = world.time;
  const px = p.x / T, py = p.y / T;
  const etap = etapBashni(world, px, py);
  const h = world.hint;
  const moya = h && h.step === SHAG;
  if (etap !== s.etap) { s.etap = etap; s.tU = 0; s.cur = null; if (moya) world.hint = null; return; }
  if (!etap) return;
  /* Идущая подсказка стоит, пока игрок в этом шаге: у вещи она не гаснет (игрок пробует — слово и стрелка
     при нём; бот-новичок решает куда идти только в точках выбора, а гаснущая подсказка в них не попадала).
     Прошло pokaz с — следующая вещь шага сразу, без пустого промежутка. */
  let smena = false;
  if (s.cur) {
    if (!moya) { s.cur = null; s.konec = world.time; return; }
    if (world.time - s.cur.t0 <= V.pokaz) return;
    s.cur = null;
    smena = true;
  }
  s.tU += dt;
  const beda = etap === 'dvor' && (world.events || []).some((e) => BEDA.has(e.type));
  if (!smena && s.tU < V.stoit[etap] && !beda) return;
  if (!smena && world.time - s.konec < V.pauza) return;
  if (h && !ZHIVAYA.has(h.step)) return;
  const spisok = V.veshchi[etap];
  const uzhe = s.pokazano[etap] || (s.pokazano[etap] = []);
  let ostalos = spisok.filter((v) => !uzhe.includes(v.id));
  if (!ostalos.length) { uzhe.length = 0; ostalos = spisok; } /* круг пройден, всё ещё здесь — по новой */
  const d = (v) => Math.hypot(px - (v.at[0] + 0.5), py - (v.at[1] + 0.5));
  ostalos.sort((a, b) => d(a) - d(b));
  const v = ostalos[0];
  uzhe.push(v.id);
  s.cur = { id: v.id, at: v.at, t0: world.time };
  world.hint = {
    step: SHAG, id: `bashnya:${v.id}`, text: v.text, cell: [v.at[0], v.at[1]],
    target: { x: (v.at[0] + 0.5) * T, y: (v.at[1] + 0.5) * T }, aim: false, since: world.time,
  };
}
