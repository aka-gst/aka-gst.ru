/*
 * ДЕРЕВНЯ v2 — ЧАСЫ И ВЕТКИ РАСПОРЯДКА (этап 18, 27.10; устройство часов —
 * src/chasy.js, веток — src/rasporyadok.js; разбор —
 * docs/RAZBOR-ZELDA-I-POHOZHIE-2026-10-27.md Z7).
 *
 * Деревня начинается в 6:00. Ветки — данные: условие из языка квестов
 * (src/kvesty/usloviya.js) и шаги распорядка. Кто не попал ни в одну ветку —
 * на своём круге (точки дня, src/derevnya2/zhiteli.js), а без круга — на
 * месте, где стоял на старте.
 *
 *   ИЛЮХА  в 6–9 у колодца (57,36); в 7:30–9 — встреча с Ритой через сруб (узор 19,
 *          квест «ВСТРЕЧА У КОЛОДЦА», src/kvesty/vstrecha-u-kolodca.js);
 *          ночью (22–6) дома — изба к югу от площади (x 51–56, y 44–49).
 *   РИТА   в 6–9 у колодца напротив Илюхи; ночью — в кухне таверны.
 *   ДЕД МАТВЕЙ  амбар сгорел в этом прохождении (треть брёвен и досок стен
 *          амбара x 65–80, y 69–73 уже не те) — идёт к пепелищу и стоит;
 *          сарай Шептунов сгорел в прошлом (src/derevnya2/proshloe.js,
 *          'sgorel-saray') — по утрам ходит к его пепелищу.
 *
 * Реплики встречи — ЧЕРНОВИК сессии 27.10, ждут Сергея.
 *
 * Лимит созданного по договору (Echoes of Wisdom, Z26): одновременно стоит не
 * больше DOGOVOR_SOZDANNOGO льдов, бродов и камней в воде — src/mir/sozdannoe.js.
 */

export const KOLODEC = [57, 36];
export const AMBAR = [65, 69, 80, 73];
/* Где стоят, глядя на пепелище: амбар — у ворот с выгона; сарай — с юго-запада. */
export const U_PEPELISHCHA_AMBARA = [68, 74];
export const U_PEPELISHCHA_SARAYA = [85, 74];
export const ILYUHA = 'zh:59,38';
export const RITA = 'zh:60,38';
export const MATVEY = 'zh:81,35';
export const DOM_ILYUHI = [53, 47];
export const KUKHNYA_RITY = [64, 41];

const NOCH = { chas: 'noch' };
const UTRO_U_KOLODCA = { chas: [6, 9] };
/* Шепчутся в половине восьмого: к этому часу герой успевает дойти от
   пристани (≈ 70 с игры при часе в 45 с), а окно можно выучить. */
export const OKNO_VSTRECHI = [7.5, 9];

/* Встреча: Илюха говорит, Рита отвечает. Черновик сессии. */
const LINII = [
  ['self', 'Рит, код хранилища опять сменили.'],
  ['mate', 'Тише. У колодца эхо до самой конторы.'],
  ['self', 'Валентина диктовала по телефону. Я записал.'],
  ['mate', 'Сожги бумажку. И мне не говори.'],
];

export const VETKI2 = {
  [ILYUHA]: [
    { imya: 'noch-doma', esli: NOCH, shagi: [{ go: DOM_ILYUHI }, { stay: 600, face: 2 }] },
    {
      imya: 'vstrecha', esli: { chas: OKNO_VSTRECHI },
      shagi: [{ go: [56, 36] }, { chat: RITA, stay: 14, lines: LINII, vstrecha: 'kolodec' }, { stay: 600, face: 0 }],
    },
    /* До встречи — у колодца с ведром, лицом к срубу. */
    { imya: 'kolodec', esli: UTRO_U_KOLODCA, shagi: [{ go: [56, 36] }, { stay: 600, face: 0 }] },
  ],
  [RITA]: [
    { imya: 'noch-doma', esli: NOCH, shagi: [{ go: KUKHNYA_RITY }, { stay: 600, face: 6 }] },
    { imya: 'kolodec', esli: UTRO_U_KOLODCA, shagi: [{ go: [58, 36] }, { stay: 600, face: 4 }] },
  ],
  [MATVEY]: [
    {
      imya: 'pepelishche-ambara', esli: { sgorelo: AMBAR, dolya: '>=0.33' },
      shagi: [{ go: U_PEPELISHCHA_AMBARA }, { stay: 600, face: 6 }],
    },
    {
      imya: 'pepelishche-saraya', esli: { all: [{ proshloe: 'sgorel-saray' }, { chas: [6, 8] }] },
      shagi: [{ go: U_PEPELISHCHA_SARAYA }, { stay: 600, face: 0 }],
    },
  ],
};

/* Сколько созданного стоит разом (лёд, брод, камень в воде). */
export const DOGOVOR_SOZDANNOGO = 3;

/* Правила этажа (src/derevnya2/uroven.js, pravilaDerevni2). */
export function postavitChasy(level) {
  level.chasy = { start: 6 };
  level.vetkiRasporyadka = VETKI2;
  level.dogovorSozdannogo = DOGOVOR_SOZDANNOGO;
  return level;
}
