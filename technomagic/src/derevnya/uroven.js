/*
 * ДЕРЕВНЯ «ПОСЛЕДНЯЯ ЛИНИЯ» — сборка этажа `?derevnya` (06.10).
 *
 * Собирается ТЕМИ ЖЕ правками, что делает редактор (src/redaktor/model.js,
 * src/redaktor/zhiteli.js): клетки рисунком (karta.js), существа, маршруты,
 * жители с заданиями, объекты. Из этого состояния выходят две вещи:
 *
 *   sobratDerevnyu()  состояние редактора — его же пишет
 *                     assets/urovni/derevnya.json (tools/derevnya-json.mjs):
 *                     «ОТКРЫТЬ ФАЙЛ» в ?redaktor открывает деревню, и любой
 *                     может её поправить;
 *   DEREVNYA          этаж игры = vUroven(состояние) + правила, которых
 *                     формат редактора пока не несёт (шаг 3 редактора):
 *                     закрытые места, застава на мосту, тушение, одна рука.
 *
 * Главное — вынести банку Верховного (ядро) из подвала башни и уйти тропой
 * за башней (X). Три пути, каждый своей дверью (бот —
 * tests/lib/derevnya-bot.mjs, проверка — tests/derevnya-etazh.mjs):
 *   tiho     ключ от погреба (задание Никиты) + крыша галереи + окно
 *            погреба присев: мимо моста вовсе;
 *   gromko   ключ от щитовой (задание Евгения) → молния в щиток: силовая
 *            дверь машинного зала гаснет, щиток гремит на всю округу —
 *            по служебному мостику в башню;
 *   otvlech  огонь в бочку масла у моста: стража моста бежит к колодцу за
 *            водой тушить, мост пуст — через ворота к банке.
 * Напролом через мост днём — застава: «Стой! Мост закрыт», потом бой.
 */

import { vUroven } from '../redaktor/model.js';
import { sobratEtazh, oblikZhiteley, prosbyZhiteley } from './sborka.js';
import { DEREVNYA_ROWS, DEREVNYA_PUT } from './karta.js';
import { ZHITELI, STRAZHA, OBEKTY, SVECHI } from './zhiteli.js';

export { DEREVNYA_PUT };

export const IMYA = 'Последняя Линия';
export const ZADANIE = 'Вынеси банку Верховного из подвала башни и уйди тропой за башней. '
  + 'Путей три: тихо, громко и отвлечь. Жители подскажут.';

/* Сборка — общая с деревней v2 (src/derevnya/sborka.js). */
export function sobratDerevnyu() {
  return sobratEtazh({
    rows: DEREVNYA_ROWS, put: DEREVNYA_PUT, zhiteli: ZHITELI, strazha: STRAZHA, obekty: OBEKTY, svechi: SVECHI, imya: IMYA, zadanie: ZADANIE,
  });
}

/*
 * Правила этажа сверх формата редактора. Клетки — [x0, y0, x1, y1]
 * включительно.
 *   closed   скала башни целиком (подвал, залы, уступы, мостики, плато):
 *            увидели там — вор, бой (src/vospriyatie/tolchok.js);
 *   guarded  мост и его голова: «Стой! Мост закрыт» → бой через секунду;
 *   tushat   стража видит огонь в своём углу — несёт воду от колодца;
 *   stack    одна рука на первом прохождении (поправка Сергея 06.10,
 *            ФИНИШ.md); второе и дальше — src/derevnya/prohody.js;
 *   kamni    одноразовые камни посоха: на один выпуск — рукой больше.
 */
export function pravilaDerevni(level) {
  level.title = 'ПОСЛЕДНЯЯ ЛИНИЯ';
  /* Облик жителей по клетке дома — только вид (рост, сложение, пол модели). */
  level.oblik = oblikZhiteley(ZHITELI);
  /* Скала башни — без блока тюрьмы (x 11–17, ряды 7–11): сидящего в
     камере и вышедшего в караулку вором не считают (src/derevnya/tyurma.js).
     Служебный мостик (x 10) — закрытый, как был. */
  level.closed = [
    [10, 1, 40, 6],
    [10, 7, 10, 9],
    [18, 7, 40, 9],
    [10, 10, 10, 11],
    [39, 10, 40, 11],
  ];
  level.guarded = [[27, 10, 28, 12]];
  level.adaptive = true;
  level.tushat = true;
  level.stack = 1;
  level.derevnya = true;
  /* Кольцо возрождения (src/kolco.js) — как в «Башне»: смерть откатывает
     на несколько секунд, точка — только в нормальном месте (ФИНИШ v3
     п.4б «кольцо работает везде в районе»). С сохранениями не спорит:
     кольцо — секунды в памяти, сохранения — минуты в хранилище
     (src/derevnya/sohranenie.js), проверка — tests/derevnya-kolco.mjs. */
  level.kolco = true;
  /* Шаг прогона деревни ~1 мс (tests/derevnya-kolco.mjs): 3 шага за кадр
     вместо 6 «Башни» — точка раз в 1–2 с, кадр не встаёт. */
  level.kolcoBudget = 3;
  /* Навыки (src/navyki/): растут и действуют только здесь. */
  level.navyki = true;
  /* Тюрьма «Облмагсбыта» (src/derevnya/tyurma.js, docs/TYURMA.md): стража
     берёт живым, пока герой не убил стражника. */
  level.tyurma = true;
  /* Камни посоха (src/derevnya/sled.js): у реки (смесь СТУЖА морозит воду),
     у склада под крышей галереи, во дворе алхимика. Прохождения —
     src/derevnya/prohody.js. */
  level.kamni = [[5, 31], [36, 17], [49, 8]];
  /* Ноша (src/derevnya/nosha.js): Даша даёт кувшин в руки — донести до
     причала; Евгений — колбу с маной в сумку, цела до конца задания.
     Ведро у колодца. */
  /* cel кувшина — клетки причала: брошенный на копну (или в воду у
     кромки) кувшин доставлен (закон мягкого, nosha.js). */
  level.nosha = { 'zad:26,22': { vid: 'kuvshin', cel: DEREVNYA_PUT.prichal }, 'zad:6,21': { vid: 'kolba' } };
  level.vedra = [[30, 25]];
  /* Просьбы к жителям (zhiteli.js, поле prosba): клетка дома → дело. */
  level.prosby = prosbyZhiteley(ZHITELI);
  return level;
}

export const DEREVNYA = pravilaDerevni(vUroven(sobratDerevnyu()));
