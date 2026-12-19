/*
 * Первая минута деревни — подведённая цепочка у пристани (разбор Fable 27.11,
 * п.1; сено — слово Сергея 27.11 через Рта).
 *
 * Сено — одна клетка в двух к югу от фонаря (свеча на бочке, 27,62). Первый
 * выстрел после посоха без наводки берёт сено (world.hint с aim, та же
 * дверь, что у комнаты, src/aim.js): сено → пожар → бочка фонаря лопается →
 * свеча падает. Замер до правки: огонь прямо в фонарь бьёт бочку с водой,
 * свеча гаснет в своей луже — пожара нет.
 *
 * Место выбрано замером (27.11): сено в (28,61) — заряд от Фёдора задевал угол
 * причала, (29–30,63) — сгорала лавка, (28,62) — заряд бил бочку с водой,
 * (28,63) — с места, где палец новичка получает посох (25,0; 61,5), бочка на
 * линии огня (проверка дельты Fable 27.11: 0 из 6). (27,64) — сено горит и
 * с этого места, и с (24,62); бочка фонаря лопается от пожара, свеча падает.
 * Причал у старта несгораем (level.nesgoraemye, src/khimiya-mir.js): без этого
 * любой выстрел прицела от Фёдора сжигал его и выход к лодкам становился
 * островом (приёмка Fable 27.11).
 *
 * Поломка для проверки: SENO_U_FONARYA.on = false, PRICHAL.on = false
 * (tests/derevnya-cepochka.mjs).
 */
import { TILE, TILE_SIZE as T } from '../level.js';

export const SENO_U_FONARYA = { on: true, kletki: [[27, 64]] };
/* Сухая трава от сена на запад (11.12, src/mir/perekid.js): по ней огонь
   бежит полосой. Ряд 65 — трава, в стороне от дороги (28,64–66) и избы. */
export const SUHAYA_TRAVA = { on: true, kletki: [[27, 64], [27, 65], [26, 65], [25, 65], [24, 65], [23, 65], [22, 65]] };
/* Причал у старта: прямоугольник [x0, y0, x1, y1], клетки моста в нём. */
export const PRICHAL = { on: true, r: [20, 54, 30, 62] };

/* Клетки моста причала — в level.nesgoraemye (pravilaDerevni2). */
export function zashchititPrichal(st) {
  if (!PRICHAL.on) return;
  const [x0, y0, x1, y1] = PRICHAL.r;
  const kletki = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (st.tiles[y * st.w + x] === TILE.MOST) kletki.push([x, y]);
  if (!kletki.length) throw new Error('причал у старта: в прямоугольнике нет моста — карта поменялась');
  st.nesgoraemye = [...(st.nesgoraemye || []), ...kletki];
}

/* В модель этажа (sobratDerevnyu2): только на траву, иначе — громко. */
export function postavitSenoUFonarya(st) {
  if (!SENO_U_FONARYA.on) return;
  for (const [x, y] of SENO_U_FONARYA.kletki) {
    const at = y * st.w + x;
    if (st.tiles[at] !== TILE.TRAVA) throw new Error(`сено у фонаря: на (${x},${y}) не трава, а ${st.tiles[at]}`);
    st.tiles[at] = TILE.HAY;
  }
}

/* Пока первое дело не сделано и сено цело — прицел ведёт к нему. */
export function vestiKSenu(world, pervoeDelo) {
  const shag = 'nachalo-seno';
  const cel = SENO_U_FONARYA.on && !pervoeDelo
    && SENO_U_FONARYA.kletki.find(([x, y]) => world.tiles[y * world.w + x] === TILE.HAY);
  if (!cel) {
    if (world.hint && world.hint.step === shag) world.hint = null;
    return;
  }
  /* Обзор башни (derevnya-obzor, до ~8 с) уступает: быстрый новичок берёт
     посох раньше, а облёт камеры уже идёт сам (src/view3d/kamera/oblet.js
     держит цель с начала) — приёмка Fable 27.11: подсказки не было вовсе. */
  if (world.hint && world.hint.step !== shag && world.hint.step !== 'derevnya-obzor') return;
  const [x, y] = cel;
  world.hint = { step: shag, text: 'ПОДОЖГИ СЕНО У ФОНАРЯ', cell: [x, y], target: { x: (x + 0.5) * T, y: (y + 0.5) * T }, aim: true, since: world.hint && world.hint.step === shag ? world.hint.since : world.time };
}

/*
 * После первого дела — куда дальше (приёмка Fable 27.11: после цепочки 27 с
 * тишины, «ДЕЛАЙ ДЕЛА» и ни стрелки; решение Рта 27.11 — стрелка к воротам
 * двора башни). Подсказка в момент нужды: ставится, когда место подсказки
 * свободно, снимается, когда дошёл (K_VOROTAM.dohel клеток) или через
 * K_VOROTAM.sek секунд показа. Прицел не ведёт (aim: false).
 * Поломка для проверки: K_VOROTAM.on = false (tests/derevnya-cepochka.mjs).
 */
export const K_VOROTAM = { on: true, cel: [57, 20], dohel: 4, sek: 45 };

export function vestiKVorotam(world, n) {
  /* В хабе зовут двери мест (src/hab/hab.js, celHaba), а не ворота башни. */
  if (!K_VOROTAM.on || !n.pervoeDelo || n.kVorotam === 'gotovo' || n.izBanok) return;
  const shag = 'nachalo-vorota';
  const [x, y] = K_VOROTAM.cel;
  const p = world.player;
  const dohel = Math.hypot(p.x - (x + 0.5) * T, p.y - (y + 0.5) * T) <= K_VOROTAM.dohel * T;
  if (n.kVorotam === 'idet' && (dohel || world.time - n.kVorotamV > K_VOROTAM.sek)) {
    n.kVorotam = 'gotovo';
    if (world.hint && world.hint.step === shag) world.hint = null;
    return;
  }
  if (world.hint && world.hint.step !== shag) return;
  if (!n.kVorotam) {
    n.kVorotam = 'idet';
    n.kVorotamV = world.time;
    world.events.push({ type: 'nachalo', what: 'k-vorotam' });
  }
  if (!world.hint) world.hint = { step: shag, text: 'ДВОР БАШНИ — ВОРОТА НА СЕВЕРЕ', cell: [x, y], target: { x: (x + 0.5) * T, y: (y + 0.5) * T }, aim: false, since: world.time };
}

/*
 * Лёгкие ящики у старта (Рот 29.11, вариант А; слово Сергея «бросить можно всё,
 * как в BG3, но слабый не поднимет тяжёлое» — сила рук новичка 15, обычный ящик
 * 30): то, что новичок сам поднимет и кинет в первые минуты. Стихию вещь несёт
 * по таблице модуля (khimiya, nositeli.js): горящий ящик, брошенный в сено, —
 * пожар там, куда упал. Проверка — tests/brosok-nositelya.mjs.
 */
/* Бутыль масла (29.11, «кинуть масло», DOS2/BG3; ноша — src/derevnya/nosha.js):
   ПУСК пустыми руками — поднять, ещё ПУСК — бросить: разбилась — лужа масла, огонь
   бежит по ней. level.lezhit (pravilaDerevni2).
   Лежит на дороге от старта к воротам, в 7 клетках до стража (59,32), что стоит
   на той же дороге: у старта её не в кого было кинуть — до ближнего стража 45
   клеток с ношей (Fable 29.11). Стража не двигали (Рот). Держит
   tests/butyl-masla.mjs, п.0. */
export const LEZHIT = [
  { vid: 'butyl-masla', at: [55, 38] },
  /* Ещё две — у других предсказуемых патрулей (04.12; Dishonored: обход
     предсказуем — засаду планируют): сторож склада ходит петлёй y 41/44,
     x 17–37 (квест «Сторож в луже» — «искупать живым»: сжечь его — провал
     «без крови», src/kvesty/storozh-v-luzhe.js; засада тут — выбор с ценой), и страж
     у дороги — петлёй x 64–70, y 42–47. Засада на каждом — tests/zasada-maslo.mjs. */
  { vid: 'butyl-masla', at: [26, 48] },
  { vid: 'butyl-masla', at: [62, 50] },
];

export const LYOGKIE = [
  /* К югу от старта, не на проходе: (23,63) стоял на пути к складу и ломал
     историю «сторож в луже» (tests/voin-brosok.mjs). */
  { vid: 'yashchik', at: [25, 65], massa: 12 },
  /* Не вплотную: поджёг один — второй сгорал следом через ~2,3 с (Fable 29.11). */
  { vid: 'yashchik', at: [22, 65], massa: 12 },
];
