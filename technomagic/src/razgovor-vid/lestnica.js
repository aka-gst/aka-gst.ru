/*
 * РАЗГОВОР С ВЫБОРОМ — ЛЕСТНИЦА ПЛАШЕК РЯДОМ С ЖИТЕЛЕМ (этап 11, 27.10;
 * гифки Сергея «диалоги 2.5» и «диалоги 3»: реплики плашками стопкой над
 * парой, у каждого говорящего свой цвет; ответы — цветными плашками).
 *
 * Два блока DOM, оба без окна поверх игры:
 *   #talkLenta  над головой жителя: прошлые 2 реплики тусклее, нынешняя —
 *               ярче, с хвостом к нему; цвет — гильдия (temy.js, CVETA);
 *   #talk       ответы столбцом рядом с парой (не полосой через экран):
 *               каждая плашка не ниже 44 точек, 1–4 с клавиатуры, F — уйти.
 * Место ищется каждый кадр по точкам из накладки (oblako.js, YAKOR):
 * в экране, не на герое, не на кнопках, не на строке рассказчика и тосте.
 * Нет точек (плоский вид) — пара считается посреди кадра.
 *
 * Поломка для проверки: LESTNICA.polomka = true — лестница не ищет места и
 * встаёт прямо на героя (tests/ui-razgovor.mjs обязан покраснеть).
 */

import { YAKOR, vybratMesto } from './oblako.js';

export const LESTNICA = { polomka: false, otstup: 8 };

/* Что лестница не закрывает: кнопки и блоки экрана (кроме самого разговора). */
const BLOKI = '#levyVerh, #miniKarta, .rasskazchik, #toast, #found, #daemons, #pad, .game-home-menu, #operationHud, #taktikaBar';
let kesh = { at: -1, ramki: [] };

function ramkiEkrana(doc, win, sejchas) {
  if (sejchas - kesh.at < 250) return kesh.ramki;
  const ramki = [];
  const vidim = (el) => !el.closest('[hidden]') && !el.closest('#talk, #talkLenta')
    && (!win.getComputedStyle || win.getComputedStyle(el).visibility !== 'hidden');
  for (const el of doc.querySelectorAll(`button, ${BLOKI}`)) {
    if (!vidim(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    ramki.push({ x: r.left, y: r.top, w: r.width, h: r.height, ves: 2 });
  }
  kesh = { at: sejchas, ramki };
  return ramki;
}

let bylo = { lenta: null, otvety: null };

/*
 * Поставить обе части. Возвращает рамки (для проверок) или null.
 *   lenta, otvety — элементы; screen — холст (#screen).
 */
export function polozhitLestnicu({ lenta, otvety, screen, doc = document, win = window, sejchas = Date.now() }) {
  const W = win.innerWidth;
  const H = win.innerHeight;
  const b = screen ? screen.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
  const o = LESTNICA.otstup;
  /* Поле — холст: на телефоне он кончается над полкой кнопок. */
  const gran = { x0: o, y0: b.top + 4, x1: W - o, y1: Math.min(H, b.top + b.height) - 4 };
  const sdvig = (r) => (r ? { ...r, x: r.x + b.left, y: r.y + b.top } : null);
  const golova = YAKOR.zhitel ? { x: b.left + YAKOR.zhitel.x, y: b.top + YAKOR.zhitel.y } : { x: b.left + b.width / 2, y: b.top + b.height * 0.42 };
  const nogi = YAKOR.nogi ? { x: b.left + YAKOR.nogi.x, y: b.top + YAKOR.nogi.y } : { x: golova.x, y: golova.y + 50 };
  const geroy = sdvig(YAKOR.geroy);
  const izb = ramkiEkrana(doc, win, sejchas);
  /* Герой и стража в кадре — не закрывать. Облака реплик лестница не
     обходит: разговор главнее, облака сами уходят с его места (накладка,
     avoidRects) — иначе чужой окрик над головой собеседника уводил реплики
     под ноги, а ответы — на героя (замер 27.10, Валентина). */
  /* Герой дороже любой кнопки и плашки: на нём лестница не встаёт никогда,
     если есть хоть какое-то другое место. */
  const ger = [...(geroy ? [{ ...geroy, ves: 50 }] : []), ...(YAKOR.vragi || []).map((r) => ({ ...sdvig(r), ves: 2 }))];

  if (LESTNICA.polomka) {
    const g = geroy || { x: golova.x, y: golova.y, w: 1, h: 1 };
    const L = { x: g.x, y: g.y, w: lenta.offsetWidth, h: lenta.offsetHeight };
    const O = { x: g.x, y: g.y + 10, w: otvety.offsetWidth, h: otvety.offsetHeight };
    postavit(lenta, L, golova, 'niz');
    postavit(otvety, O);
    return { lenta: L, otvety: O, geroy, golova };
  }

  /* Реплики: над головой; не влезли — сбоку от неё; ниже ног — последним. */
  const lw = lenta.offsetWidth;
  const lh = lenta.offsetHeight;
  const hv = 12;
  const kandidatyLenty = [
    { kak: 'nad', x: golova.x - lw / 2, y: golova.y - hv - lh },
    { kak: 'nad-l', x: golova.x - lw + 28, y: golova.y - hv - lh },
    { kak: 'nad-p', x: golova.x - 28, y: golova.y - hv - lh },
    { kak: 'sprava', x: golova.x + hv + 14, y: golova.y - lh / 2 },
    { kak: 'sleva', x: golova.x - hv - 14 - lw, y: golova.y - lh / 2 },
    { kak: 'pod', x: golova.x - lw / 2, y: Math.max(nogi.y, geroy ? geroy.y + geroy.h : 0) + hv + 8 },
    /* Запасные — края поля: лучше далеко от головы, чем на герое. */
    { kak: 'verh-polya', x: golova.x - lw / 2, y: gran.y0 },
  ];

  /* Ответы: рядом с парой — сбоку от героя дальше от жителя, затем ниже пары. */
  const ow = otvety.offsetWidth;
  const oh = otvety.offsetHeight;
  const gx = geroy ? geroy.x + geroy.w / 2 : golova.x;
  const gy = geroy ? geroy.y + geroy.h / 2 : nogi.y;
  const niz = Math.max(nogi.y, geroy ? geroy.y + geroy.h : nogi.y);
  const zhitelSprava = golova.x >= gx;
  const ryadom = (sleva) => (sleva ? { kak: 'sleva', x: Math.min(gx, golova.x) - 34 - ow, y: gy - oh / 2 } : { kak: 'sprava', x: Math.max(gx, golova.x) + 34, y: gy - oh / 2 });
  const otvetyPri = (L) => vybratMesto({
    w: ow, h: oh, gran, izbegat: [...izb, ...ger, { x: L.x - 6, y: L.y - 6, w: L.w + 12, h: L.h + 12, ves: 4 }], lyubimyy: bylo.otvety,
    kandidaty: [
      ryadom(zhitelSprava),
      ryadom(!zhitelSprava),
      { kak: 'pod', x: (gx + golova.x) / 2 - ow / 2, y: niz + 18 },
      { kak: 'pod-l', x: Math.min(gx, golova.x) - ow + 20, y: niz + 18 },
      { kak: 'pod-p', x: Math.max(gx, golova.x) - 20, y: niz + 18 },
      { kak: 'nad', x: (gx + golova.x) / 2 - ow / 2, y: L.y - oh - 10 },
      { kak: 'niz-polya', x: (gx + golova.x) / 2 - ow / 2, y: gran.y1 - oh },
      { kak: 'verh-polya', x: (gx + golova.x) / 2 - ow / 2, y: gran.y0 },
    ],
  });

  /* Обе части — вместе: место реплик выбирается с оглядкой на то, найдётся
     ли после него место ответам (телефон боком: реплики, ушедшие под ноги,
     не оставляли ответам ничего, кроме шапки). */
  let luchshee = null;
  kandidatyLenty.forEach((k, n) => {
    const L = vybratMesto({ w: lw, h: lh, gran, izbegat: [...izb, ...ger], lyubimyy: bylo.lenta, kandidaty: [k] });
    const O = otvetyPri(L);
    /* n — порядок предпочтения мест реплик (над головой — первое). */
    const ocenka = L.ocenka + O.ocenka + n * 0.5;
    if (!luchshee || ocenka < luchshee.ocenka) luchshee = { L, O, ocenka };
  });
  const { L, O } = luchshee;
  bylo.lenta = YAKOR.zhitel ? L.kak : null;
  const storona = L.y + L.h <= golova.y + 2 ? 'niz' : L.y >= golova.y - 2 ? 'verh' : L.x >= golova.x ? 'levo' : 'pravo';
  postavit(lenta, L, golova, storona);
  /* Плашки жителя — к его краю ленты, героя — к своему (как в «диалоги 3»). */
  const sprava = !geroy || golova.x >= geroy.x + geroy.w / 2 ? 'sprava' : 'sleva';
  if (lenta.dataset.zhitel !== sprava) lenta.dataset.zhitel = sprava;
  bylo.otvety = YAKOR.zhitel ? O.kak : null;
  postavit(otvety, O);
  /* Облака реплик обходят лестницу по свежему месту (точки холста). */
  YAKOR.lestnica = [L, O].map((r) => ({ x: r.x - b.left, y: r.y - b.top, w: r.w, h: r.h }));
  return { lenta: L, otvety: O, geroy, golova };
}

/* Новая реплика или конец разговора — место ищется заново, без привычки. */
export function zabytMesto() { bylo = { lenta: null, otvety: null }; YAKOR.lestnica = []; }

function postavit(el, r, golova = null, storona = null) {
  const left = `${Math.round(r.x)}px`;
  const top = `${Math.round(r.y)}px`;
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
  if (!golova) return;
  if (el.dataset.hvost !== storona) el.dataset.hvost = storona;
  /* Хвост — к голове: вдоль нижнего/верхнего края по x, вдоль бокового — по y. */
  const vdol = storona === 'niz' || storona === 'verh'
    ? Math.max(14, Math.min(r.w - 14, golova.x - r.x))
    : Math.max(14, Math.min(r.h - 14, golova.y - r.y));
  const v = `${Math.round(vdol)}px`;
  if (el.style.getPropertyValue('--hvost') !== v) el.style.setProperty('--hvost', v);
}
