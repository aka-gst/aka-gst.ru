/*
 * ДЕРЕВНЯ-ХАБ (07.12, слово Сергея: «всё объединить в одну песочницу… с общей
 * деревней и входом в некоторые загружаемые отдельные локации… чтоб не всё
 * сразу… ты видел возможности — и метроидвании что ли часть тут»; замысел —
 * docs/ZAMYSEL-HAB.md).
 *
 * Мир без DOM: что такое место, где его дверь, чем оно заперто, что даёт
 * пройденное место. Хранилище и переходы — src/glavnoe/hab.js.
 *
 *   МЕСТО    дверь в деревне v2 (клетка at). Шагнул в круг двери — грузится
 *            отдельная локация (url). Пройдена — её банка учит стихию (uchit),
 *            выход — обратно в деревню к той же двери.
 *   ЗАМОК    видимое препятствие на подходе к двери (zamok.kletki), которое
 *            снимает только стихия, которой ещё нет (сажа — ветер). Игрок видит
 *            дверь со старта и понимает «сюда я вернусь» (Prey: «навык — ещё
 *            одна дверь в ту же комнату», ___biblio/_razbory/2026-11-29-immersiv/1-prey-2017.md).
 *   СТИХИИ   в хабе — только из банок: на старте огонь, остальное — пройденные
 *            места (уровни шкалы стихий не дают, src/derevnya2/nachalo.js, izBanok).
 * Поломка для проверки: HAB.zamki = false — сажи нет, Двор открыт со старта
 * (tests/hab.mjs краснеет).
 */
import { shagov } from './shagi.js';
import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { raiseStack } from '../mir/shag.js';
import { nachatMolvu, zharVDerevne } from './molva.js';
import { postavitProlog, sleduyushchiyStolb, otkrytMost } from './prolog.js';
import { vestiKSposobu } from './vorota-sposoby.js';
import { vestiKBashne } from './bashnya-sposoby.js';

const T = TILE_SIZE;

/* bankaR — радиус взятия банки в месте хаба, клеток; uOgnya — во сколько медленнее
   тикает осмотр огня у стражи (0,4 — в 2,5 раза дольше). Только в хабе (world.hab). */
export const HAB = { zamki: true, krug: 0.6, bankaR: 1.4, uOgnya: 0.4 };

export const MESTA = {
  komnata: {
    imya: 'СТОРОЖКА',
    /* Двери — в ряду старта, выше героя на экране: у нижнего края их закрывали
       крыши и панель (приёмка 07.12). */
    /* Пролог 15.12 (план сюжетки, сцена 6): сторожка — ворота у среднего моста.
       Экзамен всем, что дал берег; пройдена — пропуск, поле с моста снято
       (src/hab/prolog.js, otkrytMost). Ветер теперь даёт столб у сеновала. */
    at: [40, 62],
    url: 'komnata.html?srazu&hab',
    propusk: true,
    /* Прогон новичков 15.12: n3 вошёл в Сторожку без ветра — дверь стоит
       раньше сеновала. Закрыта, пока на берегу есть неподключённый столб. */
    poStolbam: 'ЗАКРЫТО · СНАЧАЛА ТАРИФЫ У СТОЛБОВ',
  },
  dvor: {
    imya: 'ДВОР АЛХИМИКА',
    /* Земля — в деревне (Сергей 18.12: «Да, перенести»; план сюжетки — землю
       даёт кузнец): дверь у стены кузницы Монтёров, северный берег. Осыпь
       «Свечи» и жернов мельницы на южном берегу — замки, которые пролог
       показывает раньше ключа. Было 38,61 у моста — земля внутри пролога. */
    at: [26, 38],
    url: 'igra.html?dvor&srazu&hab',
    uchit: 'earth',
    /* Нанос сажи перед дверью (TILE.DRIFT): не горит, держит шаг, взгляд и
       выстрел; сдувает его ветер (khimiya, sazha). */
    zamok: { tile: 'DRIFT', chem: 'wind', zavalom: 'ЗАВАЛ САЖИ', zavaleno: 'ЗАВАЛЕНО САЖЕЙ', kletki: [[25, 38], [27, 38], [25, 39], [26, 39], [27, 39]] },
  },
  /* Третья дверь (11.12; у земли из Двора не было ни одной двери — «зачем
     мне земля?»): «Свеча» за осыпью валунов. Камень не горит, ток не ведёт,
     ветру не по весу — его дробит только земля (khimiya, crush). Внутри —
     испытание ветром (бочка из-под свечи), ветер к этому времени есть. */
  svecha: {
    imya: 'СВЕЧА',
    at: [44, 61],
    url: 'igra.html?svecha&srazu&hab',
    uchit: 'water',
    /* Выход — когда свечу сбили с бочки (свеча упала), а не сразу: банку
       дают за сделанное, а не за прогулку к двери. Не «сено загорелось»:
       сожги сено огнём заранее — свече нечего поджигать, и выход не открылся
       бы никогда (тупик, tests/hab-svecha.mjs). */
    vyhod: { type: 'obekt-upal', vid: 'svecha' },
    zamok: { tile: 'BOULDER', chem: 'earth', zavalom: 'ОСЫПЬ КАМНЕЙ', zavaleno: 'ЗАВАЛЕНО КАМНЯМИ', kletki: [[43, 61], [45, 61], [43, 62], [44, 62], [45, 62]] },
  },
};

export const vHabe = (search = '') => /[?&]hab([=&]|$)/.test(search);
export const izMesta = (search = '') => { const m = /[?&]iz=([a-z]+)/.exec(search); return m && MESTA[m[1]] ? m[1] : null; };
export const vDerevnyu = (id) => `derevnya.html?srazu&hab${id ? `&iz=${id}` : ''}`;

export function novyyProgress() {
  return { stihii: ['fire'], sdelano: [], posoh: false, ruki: 1 };
}

/* Прочитать сохранённое: битое — новое (прогресс не роняет игру). */
export function razobrat(tekst) {
  try {
    const p = JSON.parse(tekst);
    if (!p || !Array.isArray(p.stihii) || !Array.isArray(p.sdelano)) return novyyProgress();
    const stihii = p.stihii.filter((s) => ['fire', 'water', 'wind', 'earth', 'bolt'].includes(s));
    const pr = { stihii: stihii.includes('fire') ? stihii : ['fire', ...stihii], sdelano: p.sdelano.filter((s) => MESTA[s]), posoh: Boolean(p.posoh), ruki: Math.max(1, Math.min(3, Number(p.ruki) || 1)) };
    /* Молва (src/hab/molva.js): последнее место и способ — только id. */
    if (p.molva && MESTA[p.molva.mesto] && /^[a-z]{1,12}$/.test(String(p.molva.sposob))) pr.molva = { mesto: p.molva.mesto, sposob: p.molva.sposob };
    return pr;
  } catch {
    return novyyProgress();
  }
}

/* Место пройдено: его стихия выучена. Возвращает выученную или null (уже была). */
export function projdeno(pr, id) {
  const m = MESTA[id];
  if (!m) return null;
  if (!pr.sdelano.includes(id)) pr.sdelano.push(id);
  if (m.uchit && !pr.stihii.includes(m.uchit)) { pr.stihii.push(m.uchit); return m.uchit; }
  return null;
}

/* Деревня в хабе: замки на подходах к дверям (клетки травы/дороги — в сажу). */
export function postavitZamki(world, pr = null) {
  if (!HAB.zamki) return 0;
  let n = 0;
  for (const [id, m] of Object.entries(MESTA)) {
    /* Пройденное место больше не заперто: вернулся из него — стоишь у двери. */
    if (!m.zamok || (pr && pr.sdelano.includes(id))) continue;
    for (const [x, y] of m.zamok.kletki) {
      const i = y * world.w + x;
      if (blocksMove(world.tiles[i])) continue;
      world.tiles[i] = TILE[m.zamok.tile];
      n += 1;
    }
  }
  if (n) world.rebake = true;
  return n;
}

/* Заперто ли место сейчас: завал цел целиком. Пробил ветром хоть одну клетку —
   проход есть, дверь работает (иначе крайние клетки, до которых не дотянуться,
   держали бы дверь закрытой при открытом пути). */
export function zaperto(world, id) {
  if (MESTA[id] && MESTA[id].poStolbam && sleduyushchiyStolb(world)) return true;
  const z = MESTA[id] && MESTA[id].zamok;
  if (!z) return false;
  return z.kletki.every(([x, y]) => world.tiles[y * world.w + x] === TILE[z.tile]);
}

/* Дверь под ногами: id места, если герой в круге двери. */
export function dverPodNogami(world) {
  const p = world.player;
  if (!p || !p.alive) return null;
  for (const [id, m] of Object.entries(MESTA)) {
    const d = Math.hypot(p.x - (m.at[0] + 0.5) * T, p.y - (m.at[1] + 0.5) * T) / T;
    if (d <= HAB.krug && !zaperto(world, id)) return id;
  }
  return null;
}

/* Цель хаба для шапки: ближайшее непройденное незапертое место — «ВОЙДИ: СТОРОЖКА · 6 КЛ.»
   (приёмка 07.12: шапка и стрелка звали к воротам башни, двери хаба никто не называл). */
function celHabaMesto(world, pr) {
  const p = world.player;
  /* Пролог (src/hab/prolog.js): пока на берегу есть неподключённый столб —
     цель он, двери мест после. */
  const st = sleduyushchiyStolb(world);
  if (st) return { id: `stolb:${st.id}`, at: st.at, imya: `СТОЛБ СБЫТА · ${st.gde}`, d: st.d, zap: false, stolb: true };
  let best = null;
  for (const [id, m] of Object.entries(MESTA)) {
    if (pr.sdelano.includes(id)) continue;
    /* Запертое — в цель, только когда ключ-стихия уже есть: «куда идти» после
       Сторожки (Сергей 07.12 не нашёл завал). Чем снять — сказала банка. */
    const zap = zaperto(world, id);
    if (zap && !(m.zamok && pr.stihii.includes(m.zamok.chem))) continue;
    const d = Math.hypot(p.x - (m.at[0] + 0.5) * T, p.y - (m.at[1] + 0.5) * T) / T;
    if (!best || (!zap && best.zap) || (zap === best.zap && d < best.d)) best = { id, at: m.at, imya: m.imya, d, zap, zaval: m.zamok && m.zamok.zavalom };
  }
  return best;
}
export function celHaba(world, pr) {
  const best = celHabaMesto(world, pr);
  if (best && best.stolb) return `${best.imya} · ЕЩЁ ${shagov(best.d)}`;
  return best && (best.zap ? `${best.imya}: ${best.zaval || 'ЗАВАЛ'} · ЕЩЁ ${shagov(best.d)}` : `ВОЙДИ: ${best.imya} · ЕЩЁ ${shagov(best.d)}`);
}

/*
 * Стрелка к двери цели (11.12, свежий игрок без автора: шапка «ВОЙДИ:
 * СТОРОЖКА · 9 КЛ.» без направления — «9» росло и падало, дважды ушёл не
 * туда; стрелка у края вела к сену урока огня, а не к двери). Вне хаба
 * после первого дела ведёт к воротам башни (pristan.js, vestiKVorotam) — в
 * хабе этот шаг выключен, замены не было. Теперь: пока новичок у сена
 * (≤ uSena клеток) — урок огня; отошёл или сено сгорело — подсказка и
 * стрелка у края — к той двери, что в шапке. Другие подсказки (Фёдор,
 * разговор) главнее. Образец Hitman — цель миссии всегда с указателем;
 * навык skrytnost/igry — подсказка в момент нужды.
 */
/* glavnoe: шапка зовёт главную цель («ВЫНЕСТИ БАНКУ», фаза nachalo.faza === 'glavnoe',
   src/glavnoe/nachalo.js, nachaloCel) — стрелка ведёт туда же, к воротам, а не к
   необязательной двери места (19.12, Д11). glavnoe: false — как было. */
export const DVER_HABA = { on: true, uSena: 6, vorota: [57, 20], dohel: 4, glavnoe: true };
export function vestiKDveri(world, pr) {
  const shag = 'hab-dver';
  if (!DVER_HABA.on || !world.hab || !world.player || world.player.bezPosoha) return;
  const glavnaya = DVER_HABA.glavnoe && world.nachalo && world.nachalo.faza === 'glavnoe';
  const c = glavnaya ? null : celHabaMesto(world, pr);
  /* Подсказка у ворот двора башни: застрял там — назвать вещь-способ (Д10а). */
  vestiKSposobu(world);
  vestiKBashne(world);
  const h = world.hint;
  /* Мест не осталось (19.12, альфа Д9; бот-новичок tests/alfa-novichok.mjs:
     шапка «ВЫНЕСТИ БАНКУ», стрелка гасла — 5 зёрен из 5 не нашли путь к
     башне) — стрелка к воротам двора башни, как вне хаба (pristan.js,
     K_VOROTAM); дошёл — гаснет. DVER_HABA.vorota = null — как было. */
  if (!c) {
    const v = DVER_HABA.vorota;
    const p = world.player;
    const dohel = v && Math.hypot(p.x - (v[0] + 0.5) * T, p.y - (v[1] + 0.5) * T) <= DVER_HABA.dohel * T;
    if (!v || dohel || world.vorotaDoshel) {
      if (dohel) world.vorotaDoshel = true;
      if (h && h.step === shag) world.hint = null;
      return;
    }
    if (h && h.step !== shag) return;
    if (h && h.id === 'vorota') return;
    world.hint = {
      step: shag, id: 'vorota', text: 'ВОРОТА ДВОРА БАШНИ',
      cell: [v[0], v[1]], target: { x: (v[0] + 0.5) * T, y: (v[1] + 0.5) * T }, aim: false, since: world.time,
    };
    return;
  }
  if (h && h.step !== shag) {
    if (h.step !== 'nachalo-seno' || !h.target) return;
    if (Math.hypot(world.player.x - h.target.x, world.player.y - h.target.y) / T <= DVER_HABA.uSena) return;
  }
  if (h && h.step === shag && h.id === c.id) return;
  const [x, y] = c.at;
  world.hint = {
    step: shag, id: c.id, text: c.stolb ? c.imya : c.zap ? `${c.imya}: ${c.zaval || 'ЗАВАЛ'}` : `${c.imya}: СВЕТЯЩИЙСЯ КРУГ`,
    cell: [x, y], target: { x: (x + 0.5) * T, y: (y + 0.5) * T }, aim: false, since: world.time,
  };
}

/* Ближняя дверь (для строки «СТОРОЖКА · ШАГНИ В КРУГ»): { id, d, zaperto } или null. */
export function blizhnyayaDver(world, r = 3) {
  const p = world.player;
  let best = null;
  for (const [id, m] of Object.entries(MESTA)) {
    const d = Math.hypot(p.x - (m.at[0] + 0.5) * T, p.y - (m.at[1] + 0.5) * T) / T;
    if (d <= r && (!best || d < best.d)) best = { id, d, zaperto: zaperto(world, id) };
  }
  return best;
}

/*
 * Начало деревни в хабе: стихии — из прогресса, уровни их не дают; вернулся
 * из места или уже брал посох — без обучения и у той двери, откуда пришёл.
 */
export function primenit(world, pr, iz = null, vernulsya = false) {
  world.hab = true;
  /* Пролог на южном берегу — только в деревне (там, где есть начало). */
  if (world.nachalo && (vernulsya ? Boolean(world.prolog) : postavitProlog(world)) && pr.sdelano.some((id) => MESTA[id] && MESTA[id].propusk)) otkrytMost(world);
  /* Вернулся из места — деревня об этом говорит (src/hab/molva.js). */
  if (iz && pr.molva && pr.molva.mesto === iz) { nachatMolvu(world, pr.molva); zharVDerevne(world, pr.molva); }
  /* Без облёта к башне на входе (src/derevnya/zamki.js, derevnya-obzor): в хабе
     цель — двери мест, а облёт уводил камеру от героя и дверей (приёмка 07.12). */
  if (world.hint && world.hint.step === 'derevnya-obzor') world.hint = null;
  if (world.zamki) world.zamki.obzorDo = 0;
  const n = world.nachalo;
  if (n) {
    n.izBanok = true;
    for (const el of pr.stihii) {
      if (!n.otkryto.includes(el)) n.otkryto.push(el);
      /* Без «ТЫ УЗНАЛ НОВЫЙ НАВЫК»: его сказали в месте, где банку взяли. */
      if (!world.elements.includes(el)) world.elements.push(el);
    }
    if (pr.posoh || iz) {
      n.faza = 'svoboda';
      n.pervoeDelo = true;
      world.player.bezPosoha = false;
      if (world.hint && String(world.hint.step || '').startsWith('nachalo')) world.hint = null;
    }
  } else {
    world.elements = [...pr.stihii];
  }
  /*
   * Руки — по числу стихий, не больше двух (10.12, Рот: «в первые 5 минут игрок
   * что-то открывает — сочетание стихий»). До 10.12 в хабе руки были 1 навсегда:
   * шкала уровней выключена (izBanok), а руки росли только от неё — смешать огонь
   * с ветром было нельзя. Вторая стихия → крупная плашка «ДВЕ РУКИ — СМЕШИВАЙ»
   * один раз (pr.ruki помнит), дальше — молча. Проверка — tests/hab.mjs п.7.
   */
  const ruki = Math.min(2, pr.stihii.length);
  if (ruki > (world.stackLimit || 1)) {
    if (ruki > (pr.ruki || 1)) { raiseStack(world, ruki, 'hab-banka'); pr.ruki = ruki; }
    else world.stackLimit = ruki;
  }
  if (iz && MESTA[iz]) {
    const [x, y] = vozleDveri(world, MESTA[iz].at);
    world.player.x = (x + 0.5) * T;
    world.player.y = (y + 0.5) * T;
  }
}

/*
 * Куда встать, вернувшись из места: суша рядом с дверью, не сама дверь (иначе
 * сразу обратно). Раньше — клетка севернее, а это река: Сергей 07.12 «я появился
 * на реке и застрял» (журнал: 44 с на (34,60), DEEP). Проверка — tests/hab.mjs п.6.
 */
export function vozleDveri(world, [x, y]) {
  const suho = (cx, cy) => {
    const t = world.tiles[cy * world.w + cx];
    return t !== undefined && !blocksMove(t) && t !== TILE.DEEP;
  };
  for (const [dx, dy] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 2]]) {
    if (suho(x + dx, y + dy)) return [x + dx, y + dy];
  }
  return [x, y + 1];
}
