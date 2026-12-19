/*
 * ДЕРЕВНЯ v2 — СЛЕДЫ ПРОШЛОГО НА КАРТЕ (ответ Сергея 22.10: «сгоревший сарай
 * на карте и закрытые пути на придуманное прошлое — да, делать»).
 *
 * Прошлые прохождения — настоящие (память, istoriya) и придуманные
 * (src/derevnya2/menyu.js) — одним механизмом меняют деревню при старте
 * прохождения. Здесь ничего не объясняется: только обстановка, стража и
 * закрытые пути. Слова о прошлом (решение Сергея 27.10, SYUZHET §10 п.3) —
 * со 2-го прохождения, отдельно: src/derevnya2/legenda.js; на 1-м жители
 * по-прежнему молчат. Призрак прошлого «я» — src/derevnya2/prizrak.js.
 *
 * У каждого события прошлого:
 *   sled    видимый след (пепелище, лишний страж, нет бочки, нет свечи);
 *   zakryt  какой способ какого слоя деревня теперь стережёт (тот, которым
 *           «прошли в прошлый раз»).
 * Настоящая запись без события (путь «тихо» / «громко») — свой вход в
 * башню: деревня помнит, как ты входил (zapomnil-*).
 *
 * У КАЖДОГО СЛОЯ ОСТАЁТСЯ ≥ 2 СПОСОБОВ. Способов у двора 5 (крыша, пропуск,
 * отвлечь, сток, карниз), у башни 3 (погреб, окно, щиток), у хранилища 4
 * (код, ритуал, замыкание, тонкая стена); закрыть можно не больше
 * «способов − 2». Событие,
 * которому закрывать уже нечего, оставляет только след. Порядок — порядок
 * прохождений (одно прошлое — одна карта).
 * Проверка — tests/ui-proshloe.mjs (измеритель пути tests/lib/derevnya2-put.mjs).
 */

import { TILE, ENTITY } from '../level.js';
import { postavitSushchnost, sushchnostNa } from '../redaktor/model.js';
import { DEREVNYA2_PUT as P } from './karta.js';

/* Этап 6 (27.10): двору — карниз Монтёров (karniz), хранилищу — тонкая
   стена из погреба (stena). Событий, которые их закрывают, пока нет: они
   только поднимают предел закрытий, а ≥ 2 остаются и так. */
export const SPOSOBY = {
  dvor: ['krysha', 'propusk', 'otvlech', 'stok', 'karniz'],
  bashnya: ['pogreb', 'okno', 'shchitok'],
  hran: ['kod', 'ritual', 'zamykanie', 'stena'],
};
export const MOZHNO_ZAKRYT = Object.fromEntries(Object.entries(SPOSOBY).map(([s, v]) => [s, v.length - 2]));

/* Сарай у Шептунов (клетки стен и двери), который «сгорел». */
export const SARAY = { x0: 87, y0: 70, x1: 91, y1: 73 };
/* Ящик-ступенька к крыше пристроек Шептунов (способ двора «крыша»). */
export const YASHCHIK_KRYSHI = [77, 32];
/* Решётка перед дверью погреба и решётка в щитовой за дверью. */
export const RESHETKA_POGREBA = P.uPogreba;
export const RESHETKA_SHCHITOVOY = [19, 11];
export const STRAZH_PRICHALA = [24, 61];
export const STRAZH_MOSTA = [57, 22];
export const SVECHA_KAPISHCHA = P.ritualSvechi[2];

const kl = (st, x, y) => y * st.w + x;
function strazh(st, [x, y], angle) {
  postavitSushchnost(st, x, y, ENTITY.THUG);
  const e = sushchnostNa(st, x, y);
  if (e) e.angle = angle;
}

/* Пепелище: стены сарая — нанос сажи, по углам — обгорелые брёвна, внутри — пусто. */
function pepelishche(st) {
  const { x0, y0, x1, y1 } = SARAY;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const kray = x === x0 || x === x1 || y === y0 || y === y1;
      const ugol = (x === x0 || x === x1) && (y === y0 || y === y1);
      st.tiles[kl(st, x, y)] = !kray ? TILE.FLOOR : ugol ? TILE.LOG : TILE.DRIFT;
    }
  }
}

export const SOBYTIYA_SLEDY = {
  'sgorel-saray': {
    sled: pepelishche,
    zakryt: ['dvor', 'otvlech', (st) => { st.tiles[kl(st, ...P.maslo)] = TILE.TRAVA; }],
  },
  'vybito-okno-mashinnogo': {
    sled: null,
    zakryt: ['bashnya', 'okno', (st) => { st.tiles[kl(st, ...P.okno)] = TILE.METAL; }],
  },
  'banka-ushla-rekoy': { sled: (st) => strazh(st, STRAZH_PRICHALA, 2), zakryt: null },
  'pobit-strazh-u-mosta': { sled: (st) => strazh(st, STRAZH_MOSTA, 2), zakryt: null },
  'razobran-yashchik': {
    sled: null,
    zakryt: ['dvor', 'krysha', (st) => { st.tiles[kl(st, ...YASHCHIK_KRYSHI)] = TILE.TRAVA; }],
  },
  'podzhog-pogreba': {
    sled: (st) => { st.tiles[kl(st, P.uPogreba[0] + 1, P.uPogreba[1])] = TILE.DRIFT; },
    zakryt: ['bashnya', 'pogreb', (st) => { st.tiles[kl(st, ...RESHETKA_POGREBA)] = TILE.METAL; }],
  },
  'zamknut-shchitok': {
    sled: null,
    zakryt: ['bashnya', 'shchitok', (st) => { st.tiles[kl(st, ...RESHETKA_SHCHITOVOY)] = TILE.METAL; }],
  },
  'pogasheno-kapishche': {
    sled: null,
    zakryt: ['hran', 'ritual', (st) => { st.entities = st.entities.filter((e) => !(e.type === ENTITY.CANDLE && e.x === SVECHA_KAPISHCHA[0] && e.y === SVECHA_KAPISHCHA[1])); }],
  },
  /* Настоящая память без события: как ты входил в башню. */
  'zapomnil-pogreb': { sled: null, zakryt: ['bashnya', 'pogreb', (st) => { st.tiles[kl(st, ...RESHETKA_POGREBA)] = TILE.METAL; }] },
  'zapomnil-okno': { sled: null, zakryt: ['bashnya', 'okno', (st) => { st.tiles[kl(st, ...P.okno)] = TILE.METAL; }] },
};

/* Событие записи прошлого: придуманное — своё, настоящее — по пути. */
export function sobytieZapisi(z) {
  if (z && z.sobytie && SOBYTIYA_SLEDY[z.sobytie]) return z.sobytie;
  if (z && z.put === 'tiho') return 'zapomnil-pogreb';
  if (z && z.put === 'gromko') return 'zapomnil-okno';
  return null;
}

/* Ключ варианта карты: какие события, по порядку. */
export function klyuchProshlogo(istoriya = []) {
  return istoriya.map(sobytieZapisi).filter(Boolean).join('+');
}

/*
 * Применить прошлое к собранному этажу (модель редактора, до vUroven).
 * Ответ: что сделано — { sledy: [id], zakryto: ['слой:способ'] }.
 */
export function primenitProshloe(st, istoriya = []) {
  const zakryto = { dvor: [], bashnya: [], hran: [] };
  const sledy = [];
  for (const z of istoriya) {
    const id = sobytieZapisi(z);
    const s = id && SOBYTIYA_SLEDY[id];
    if (!s) continue;
    if (s.sled) { s.sled(st); sledy.push(id); }
    if (s.zakryt) {
      const [sloy, sposob, fn] = s.zakryt;
      if (zakryto[sloy].includes(sposob) || zakryto[sloy].length >= MOZHNO_ZAKRYT[sloy]) continue;
      fn(st);
      zakryto[sloy].push(sposob);
    }
  }
  return { sledy, zakryto: Object.entries(zakryto).flatMap(([s, v]) => v.map((x) => `${s}:${x}`)) };
}
