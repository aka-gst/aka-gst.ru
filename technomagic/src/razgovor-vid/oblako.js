/*
 * РАЗГОВОР НА ЭКРАНЕ — ОБЛАКО И МЕСТО (этап 11, 27.10; разбор —
 * docs/RAZBOR-ARHIVA-SERGEYA-2026-10-27.md §4, гибрид «Г»).
 *
 * Короткая реплика жителя или героя — тёмное облако над головой с хвостом к
 * говорящему, как в Night in the Woods (гифка Сергея «диалоги aka
 * всплывающие окна»). Текст печатается по буквам, облако сразу своего
 * размера (не дрожит). Правила экрана — docs/INTERFEYS-PRAVILA.md:
 *   * длинная строка — в две строки по словам, не за край экрана;
 *   * облако не ложится на героя, кнопки и разговор (izbegat);
 *   * говорящий вне кадра — облако у края, хвост в его сторону;
 *   * несколько говорящих — по очереди: новое облако ждёт, пока его место
 *     не освободится; тот же говорящий — новая строка сменяет старую.
 *
 * Чистый модуль: ни холста, ни DOM. Мера ширины текста приходит снаружи
 * (холст накладки — src/view3d/igra/nakladka.js; лестница разговора —
 * src/razgovor-vid/lestnica.js берёт отсюда же vybratMesto).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (свод 7л):
 *   OBLAKO.polomka = true  — облако не прижимается к краю (замер экрана,
 *                            tools/zamer-ekrana.mjs, обязан поймать «за краем»);
 *   OBLAKO.ochered = false — облака разом, внахлёст (tests/ui-razgovor.mjs
 *                            обязан поймать наложение).
 */

export const OBLAKO = {
  polomka: false,
  ochered: true,
  /* Ширина: на ПК до 340 точек, на узком экране — до 80% ширины: строка
     в 70 знаков (предел строки дерева, razgovory.js lintTree) — в две строки. */
  shirina: 340, dolyaUzkogo: 0.8, uzkiy: 560,
  shrift: 14, shriftUzkiy: 13, mezhdu: 4,
  polyaX: 10, polyaY: 7, hvost: 9, kray: 8,
  /* Печать по буквам: знаков в секунду. */
  pechat: 48,
  /* Сколько облако ждёт своей очереди, прежде чем перестать быть новостью. */
  zhdat: 6,
};

/* Сколько знаков реплики уже напечатано. */
export const napechatano = (text, sek) => Math.max(0, Math.min(text.length, Math.floor(sek * OBLAKO.pechat)));

export const peresechenie = (a, b) => {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 0 && y > 0 ? x * y : 0;
};

/*
 * Строки облака: одна, если влезает; иначе две, поровну по словам; не
 * влезло и в две — по словам жадно, столько строк, сколько нужно.
 */
export function razbit(text, mera, maxW) {
  const t = String(text || '').trim();
  if (!t || mera(t) <= maxW) return [t];
  const slova = t.split(/\s+/);
  let best = null;
  for (let i = 1; i < slova.length; i += 1) {
    const a = slova.slice(0, i).join(' ');
    const b = slova.slice(i).join(' ');
    const w = Math.max(mera(a), mera(b));
    if (!best || w < best.w) best = { w, stroki: [a, b] };
  }
  if (!best) return [t];
  if (best.w <= maxW) return best.stroki;
  const out = [];
  let cur = '';
  for (const s of slova) {
    const next = cur ? `${cur} ${s}` : s;
    if (cur && mera(next) > maxW) { out.push(cur); cur = s; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/* Размер облака под строки. */
export function razmerOblaka(stroki, mera, shrift) {
  const w = Math.max(...stroki.map((s) => mera(s))) + OBLAKO.polyaX * 2;
  const h = stroki.length * shrift + (stroki.length - 1) * OBLAKO.mezhdu + OBLAKO.polyaY * 2;
  return { w: Math.ceil(w), h: Math.ceil(h) };
}

const zazhat = (v, a, b) => (b < a ? a : Math.max(a, Math.min(b, v)));

/*
 * Место для прямоугольника w×h: первый из кандидатов (в порядке
 * предпочтения), который в границах ничего не задевает; не нашлось — с
 * наименьшим задетым (вес у каждого препятствия свой: герой дороже кнопки).
 * gran — { x0, y0, x1, y1 }; izbegat — [{ x, y, w, h, ves }]. Кандидат
 * прижимается к границам (если не polomka).
 */
export function vybratMesto({ w, h, kandidaty, gran, izbegat = [], prizhat = !OBLAKO.polomka, lyubimyy = null }) {
  let luchshiy = null;
  kandidaty.forEach((k, n) => {
    const r = { x: k.x, y: k.y, w, h };
    if (prizhat) {
      r.x = zazhat(r.x, gran.x0, gran.x1 - w);
      r.y = zazhat(r.y, gran.y0, gran.y1 - h);
    }
    let shtraf = 0;
    for (const o of izbegat) shtraf += peresechenie(r, o) * (o.ves || 1);
    /* Сдвиг от желанного места — копеечный штраф: при равных выигрывает ближний. */
    const sdvig = Math.hypot(r.x - k.x, r.y - k.y) * 0.5 + n * 0.25;
    /* Прежнее место держится, пока оно не хуже заметно: лестница не прыгает
       туда-сюда от сдвига камеры на точку. */
    const ocenka = shtraf * 10 + sdvig - (lyubimyy && k.kak === lyubimyy ? 30 : 0);
    if (!luchshiy || ocenka < luchshiy.ocenka) luchshiy = { ...r, ocenka, chistoe: shtraf === 0, kak: k.kak || null };
  });
  return luchshiy;
}

/*
 * Облако над точкой головы (yakor, в точках холста). Возвращает рамку и
 * хвост: { x, y, w, h, hvost: { x, y, osnova, storona } }.
 */
export function polozhitOblako({ w, h, yakor, gran, izbegat = [] }) {
  const ya = OBLAKO.polomka ? yakor : { x: zazhat(yakor.x, gran.x0, gran.x1), y: zazhat(yakor.y, gran.y0, gran.y1) };
  const hv = OBLAKO.hvost;
  const kandidaty = [
    { x: ya.x - w / 2, y: ya.y - hv - h },
    { x: ya.x - w / 2, y: ya.y - hv - h - (h + 6) },
    { x: ya.x - w + 18, y: ya.y - hv - h },
    { x: ya.x - 18, y: ya.y - hv - h },
    { x: ya.x - w / 2, y: ya.y - hv - h - 2 * (h + 6) },
    /* Сбоку от головы — когда над ней тесно (лестница разговора сверху). */
    { x: ya.x + hv + 14, y: ya.y - h / 2 },
    { x: ya.x - hv - 14 - w, y: ya.y - h / 2 },
    { x: ya.x - w / 2, y: ya.y + hv + 34 },
  ];
  const m = vybratMesto({ w, h, kandidaty, gran, izbegat });
  const nad = m.y + m.h <= ya.y;
  const pod = m.y >= ya.y;
  /* Сбоку — хвост от нижнего края к голове, коротким клином. */
  const tipY = nad ? ya.y - 2 : pod ? ya.y + 2 : Math.max(m.y + m.h + 4, ya.y);
  const osnovaX = zazhat(ya.x, m.x + 12, m.x + m.w - 12);
  return { x: m.x, y: m.y, w: m.w, h: m.h, chistoe: m.chistoe,
    hvost: { x: zazhat(ya.x, m.x - 24, m.x + m.w + 24), y: tipY, osnova: osnovaX, storona: pod ? 'verh' : 'niz' } };
}

/*
 * ОЧЕРЕДЬ ОБЛАКОВ. Реплика мира (world.marks: speech — житель или страж,
 * geroy — ответ героя) живёт своей жизнью в мире; облако — своей: начинает,
 * когда до него дошла очередь, и держится столько, сколько реплика
 * задумана (max). Тот же говорящий (то же место в мире) — новое сменяет
 * старое сразу: голос не ждёт.
 *
 *   o = sozdatOchered();
 *   vidny = shagOcheredi(o, world, t, mesto)   // mesto(zapis, drugie) → рамка
 *
 * mesto вернул null — говорящий далеко за кадром: облака не видно, его
 * часы идут (ждущее — ждёт, пока он не войдёт в кадр или не устареет).
 */
export function sozdatOchered() {
  return { mir: null, zapisi: [], uzhe: new WeakSet() };
}

const totZhe = (a, b) => (a.kto && b.kto ? a.kto === b.kto : Math.abs(a.x - b.x) < 6 && Math.abs(a.y - b.y) < 6);

export function shagOcheredi(o, world, t, mesto) {
  if (o.mir !== world) { o.mir = world; o.zapisi = []; o.uzhe = new WeakSet(); }
  for (const m of world.marks || []) {
    if (!(m.speech || m.geroy) || o.uzhe.has(m)) continue;
    o.uzhe.add(m);
    const z = { mark: m, text: String(m.text || ''), x: m.x, y: m.y, geroy: Boolean(m.geroy && !m.speech), start: null, prishla: t, dlit: m.max || 3,
      kto: m.kto || null, dy: m.kto ? m.y - m.kto.y : 0 };
    /* Тот же говорящий: прежняя его строка кончается сейчас. */
    for (const s of o.zapisi) if (s.geroy === z.geroy && totZhe(s, z)) s.dlit = s.start === null ? 0 : Math.min(s.dlit, t - s.start);
    o.zapisi.push(z);
  }
  /* Откат кольца отматывает часы мира назад — облако не уходит в минус. */
  for (const z of o.zapisi) { if (z.start !== null && t < z.start) z.start = t; if (t < z.prishla) z.prishla = t; }
  o.zapisi = o.zapisi.filter((z) => (z.start !== null ? t - z.start < z.dlit : t - z.prishla < OBLAKO.zhdat && z.dlit > 0));
  /* Облако идёт за говорящим (Сергей 07.12: «со мной разговаривала бочка?»,
     «разговаривает стол»): реплика ждала очереди в точке, где житель стоял,
     а он уходил по распорядку — облако оставалось над бочкой или столом.
     Проверка — tests/oblako-za-govoryashchim.mjs. */
  for (const z of o.zapisi) if (z.kto && Number.isFinite(z.kto.x)) { z.x = z.kto.x; z.y = z.kto.y + z.dy; }
  const vidny = [];
  for (const z of o.zapisi) {
    if (z.start === null) continue;
    z.ramka = mesto(z, vidny.map((v) => v.ramka));
    /* Места не осталось (разговор занял полэкрана, облака сжало в угол) —
       младшее облако этот кадр не видно, часы его идут: внахлёст не бывает
       никогда (замер 27.10: «Касса…» и окрик стража у Валентины). */
    if (!z.ramka || (OBLAKO.ochered && vidny.some((v) => peresechenie(v.ramka, z.ramka) > 0))) continue;
    vidny.push(z);
  }
  for (const z of o.zapisi) {
    if (z.start !== null) continue;
    /* Своё место — без оглядки на соседние облака: если оно занято, ждём. */
    const svoyo = mesto(z, []);
    if (!svoyo) continue;
    if (OBLAKO.ochered && vidny.some((v) => peresechenie(v.ramka, svoyo) > 0)) continue;
    z.start = t;
    z.ramka = OBLAKO.ochered ? mesto(z, vidny.map((v) => v.ramka)) : svoyo;
    vidny.push(z);
  }
  return vidny;
}

/* Прозрачность облака: вход 0,15 с, уход последние 0,4 с. */
export function prozrachnost(z, t) {
  const age = t - z.start;
  return Math.max(0, Math.min(1, age / 0.15, (z.dlit - age) / 0.4));
}

/*
 * ГДЕ ГОВОРЯЩИЙ И ГЕРОЙ НА ЭКРАНЕ — накладка изометрии пишет сюда каждый
 * кадр (точки холста), лестница разговора читает. Нет изометрии (плоский
 * вид) — пусто, лестница стоит на своём месте по умолчанию.
 */
export const YAKOR = { zhitel: null, nogi: null, geroy: null, vragi: [], lestnica: [], W: 0, H: 0 };

/* Говорящий далеко за кадром (дальше трети экрана от края) — облака нет:
   строку дальнего жителя у края не связать ни с кем (замер 27.10: «Касса…»
   из конторы у кнопок телефона, пока герой говорит у Монтёров). */
export const daleko = (t, W, H) => t.x < -W * 0.35 || t.x > W * 1.35 || t.y < -H * 0.35 || t.y > H * 1.35;
