/*
 * Подсказка у ворот двора башни (19.12, альфа Д10а; бот-новичок
 * tests/alfa-novichok.mjs: стрелка довела до ворот (57,20), а как войти —
 * ничего не сказало, бил стражу, 0/5 до титров).
 *
 * Подсказка в момент нужды (PASPORT §3: подписей «что случится» нет, надписи
 * только когда застрял): игрок у ворот (≤ r клеток, снаружи) и не прошёл
 * внутрь stoit секунд, или замечен/упёрся там — ОДНА подсказка с названием
 * ближайшей вещи-способа и стрелкой на неё. Не список и не исход: имя вещи.
 * Каждая вещь — один раз; не пошёл — следующая через pauza секунд.
 * Только в хабе (world.hab). Выключатель: VOROTA_SPOSOBY.on = false — как было.
 *
 * Тексты вещей — системные, КАПСОМ в стиле подсказок; текст ждёт Сергея.
 * Клетки — из DEREVNYA2_PUT (src/derevnya2/karta.js): масло у поста (otvlech),
 * ящик-ступень к крыше пристроек (krysha), заслонка пруда (stok), стол конторы
 * (propusk).
 */
import { TILE_SIZE } from '../level.js';
import { DEREVNYA2_PUT as P } from '../derevnya2/karta.js';

const T = TILE_SIZE;

export const VOROTA_SPOSOBY = {
  on: true,
  r: 7,      /* клеток от ворот — «у ворот» */
  stoit: 8,  /* с у ворот без прохода внутрь */
  vid: 14,   /* клеток — что игрок видит на экране без ходьбы */
  pokaz: 25, /* с — сколько горит подсказка, если не подошёл */
  dohel: 3.5,
  pauza: 12, /* с до следующей вещи */
  veshchi: [
    { id: 'maslo', at: P.maslo, text: 'МАСЛО У ПОСТА' },                 /* текст ждёт Сергея */
    { id: 'zaslonka', at: P.zaslonka[0], text: 'ЗАСЛОНКА ПРУДА' },         /* текст ждёт Сергея */
    { id: 'yashchik', at: P.kryshaStupen, text: 'ЯЩИК У ПРИСТРОЕК' },      /* текст ждёт Сергея */
    { id: 'kontora', at: P.propusk[0], text: 'КОНТОРА: СТОЛ' },            /* текст ждёт Сергея */
  ],
};

const BEDA = new Set(['spot', 'upor', 'arest', 'proseka-post', 'prachechnaya']);
const SHAG = 'hab-sposob';

/* Зовётся каждый кадр деревни из vestiKDveri (мест не осталось / цель — банка). */
export function vestiKSposobu(world) {
  const V = VOROTA_SPOSOBY;
  const p = world.player;
  if (!V.on || !world.hab || !p || !p.alive) return;
  const s = world.sposobPodskazka || (world.sposobPodskazka = { tU: 0, tPr: world.time, pokazano: [], cur: null, konec: -99 });
  const dt = Math.max(0, Math.min(1, world.time - s.tPr));
  s.tPr = world.time;
  const [gx, gy] = P.vorota;
  const px = p.x / T, py = p.y / T;
  const u = Math.hypot(px - (gx + 0.5), py - (gy + 0.5)) <= V.r && py >= gy + 0.5; /* снаружи, не внутри */
  const h = world.hint;
  /* Идущая подсказка: погасла по времени или игрок дошёл до вещи. */
  if (s.cur) {
    const [vx, vy] = s.cur.at;
    const dohel = Math.hypot(px - (vx + 0.5), py - (vy + 0.5)) <= V.dohel;
    if (!h || h.step !== SHAG) { s.cur = null; s.konec = world.time; }
    else if (dohel || world.time - s.cur.t0 > V.pokaz) { world.hint = null; s.cur = null; s.konec = world.time; }
    return;
  }
  if (!u) { s.tU = 0; return; }
  s.tU += dt;
  const beda = (world.events || []).some((e) => BEDA.has(e.type));
  if (s.tU < V.stoit && !beda) return;
  if (world.time - s.konec < V.pauza) return;
  if (h && h.step !== SHAG && h.step !== 'hab-dver') return;
  const ostalos = V.veshchi.filter((v) => !s.pokazano.includes(v.id));
  if (!ostalos.length) return;
  const d = (v) => Math.hypot(px - (v.at[0] + 0.5), py - (v.at[1] + 0.5));
  ostalos.sort((a, b) => d(a) - d(b));
  const v = ostalos.find((q) => d(q) <= V.vid) || ostalos[0];
  s.pokazano.push(v.id);
  s.cur = { id: v.id, at: v.at, t0: world.time };
  world.hint = {
    step: SHAG, id: `sposob:${v.id}`, text: v.text, cell: [v.at[0], v.at[1]],
    target: { x: (v.at[0] + 0.5) * T, y: (v.at[1] + 0.5) * T }, aim: false, since: world.time,
  };
}
