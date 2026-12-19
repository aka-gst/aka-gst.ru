/*
 * Лестница: ступени подсказки (STEPS), рецепты рва, проверка дорожки через ров,
 * какая ступень у какого события выдачи.
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { GROUND } from '../field.js';
import { ELEMENTS, ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { COIN_KEY } from '../hints.js';
import { lampToDouse, blockingPost } from '../nuzhda.js';
import { SPOTS } from './karta.js';

/* =========================================================
   ПОДСКАЗКА, КОТОРАЯ ОТВЕЧАЕТ
   =========================================================
   Ступень выдана — подсказка называет, что с ней делать здесь. Дальше
   она не висит, а идёт за руками (п.9 и п.11): набрал первую стихию
   рецепта — она называет вторую; выпустил мимо — возвращается к
   задаче; мир изменился — одна строка успеха, и подсказки больше нет.

   Модуль чистый: ни DOM, ни таймеров. main.js показывает строку, прогон
   в Node проверяет ту же строку.
   ========================================================= */

const key = (id) => ELEMENTS[id].key;

/*
 * Что делать на каждой ступени. `done` — событие мира, после которого
 * ступень пройдена; `success` — строка, которой это отмечается.
 */
/* Клетки вечного огня в проходе к мастерской: ступень воды пройдена,
   когда залит весь проход, а не одна клетка из трёх. */
const PASSAGE_FIRE = [[33, 40], [34, 40], [35, 40]];
function passageClear(world) {
  return PASSAGE_FIRE.every(([x, y]) => world.ground[y * world.w + x] !== GROUND.FIRE);
}

/*
 * РЕЦЕПТЫ РВА — из того, что игрок держит СЕЙЧАС (отзыв 04.10, п.4:
 * «непонятно, что с чем скрещивать, чтобы проделать дорожку —
 * подсказать»). Ров берут только смеси (level.js, moatAfter): СТУЖА —
 * лёд, ГРЯЗЬ — брод, ЛАВА — камень. На новой лестнице у рва в руке
 * огонь, вода и ветер, значит дорожку кладёт одна СТУЖА; список
 * строится от world.elements, а не выписан: выдай землю раньше — и
 * подсказка сама назовёт ГРЯЗЬ и ЛАВУ.
 */
const BRIDGES = [
  { name: 'СТУЖА', pair: ['water', 'wind'] },
  { name: 'ГРЯЗЬ', pair: ['water', 'earth'] },
  { name: 'ЛАВА', pair: ['fire', 'earth'] },
];
const bridgesFor = (elements) => BRIDGES.filter((b) => b.pair.every((id) => (elements || []).includes(id)));
const recipe = (b) => `${b.name} ${b.pair.map(key).join('')}`;

/* Дорожка через ров готова: с южного берега до северного ногами. */
export function moatCrossable(world) {
  const { w } = world;
  const seen = new Set();
  const queue = [];
  for (let x = 41; x <= 58; x += 1) {
    const i = 31 * w + x;
    if (!blocksMove(world.tiles[i])) { seen.add(i); queue.push(i); }
  }
  while (queue.length) {
    const i = queue.shift();
    const x = i % w;
    const y = (i / w) | 0;
    if (y <= 27) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 41 || nx > 58 || ny < 27 || ny > 31) continue;
      const n = ny * w + nx;
      if (seen.has(n) || blocksMove(world.tiles[n])) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return false;
}

export const STEPS = {
  fire: {
    target: () => SPOTS.fireGate,
    say: () => `ОГОНЬ ${key('fire')} — СОЖГИ ДЕРЕВЯННЫЕ ВОРОТА`,
    done: (event) => event.type === 'altered' && event.tile === TILE.WOOD,
    success: 'ВОРОТА СГОРЕЛИ',
  },
  water: {
    target: () => SPOTS.fireCorner,
    say: () => `ВОДА ${key('water')} — ЗАЛЕЙ ОГОНЬ В ПРОХОДЕ`,
    done: (event, world) => event.type === 'doused' && event.fire > 0 && (!world || passageClear(world)),
    /* Залил одну клетку из трёх — сказать, что ещё горит. */
    react: (event, world) => (event.type === 'doused' && event.fire > 0 && world && !passageClear(world)
      ? `ЕЩЁ ГОРИТ — ЕЩЁ ${key('water')}` : null),
    success: 'ОГОНЬ ЗАЛИТ',
  },
  wind: {
    target: () => SPOTS.drift,
    say: () => `ВЕТЕР ${key('wind')} — СДУЙ САЖУ`,
    done: (event) => event.type === 'drift',
    success: 'НАНОС СДУЛО',
  },
  stack2: {
    /* Ров тянется во всю ширину кармана — показывать надо не «ров
       вообще», а клетку рва прямо перед игроком, средний ряд: туда и
       ляжет смесь. */
    target: (world) => [
      Math.max(41, Math.min(58, Math.floor(world.player.x / TILE_SIZE))), 29,
    ],
    say: (ctx = {}) => {
      const list = bridgesFor(ctx.elements);
      if (!list.length) return 'ДВЕ РУКИ. ОДНА СТИХИЯ РОВ НЕ БЕРЁТ — СМЕШАЙ ДВЕ';
      return `ДВЕ РУКИ. РОВ ЛОЖИТСЯ ПОД ${list.map(recipe).join(' · ')}`;
    },
    /* Дорожка готова — с берега на берег ногами, а не «лёд где-то лёг». */
    done: (event, world) => event.type === 'moat' && event.kind !== 'thaw' && (!world || moatCrossable(world)),
    react: (event, world) => (event.type === 'moat' && event.kind !== 'thaw' && world && !moatCrossable(world)
      ? 'ЛЕГЛО — ВСТАНЬ НА НЕГО И КЛАДИ ДАЛЬШЕ' : null),
    success: 'РОВ ДЕРЖИТ — ПЕРЕХОДИ',
    /* Что сказать, когда в руке уже одна стихия: вторую из рецептов,
       которые с ней складываются, — или почему эта не годится. */
    next: (stack, world) => {
      const [first] = stack;
      if (!first) return null;
      const list = bridgesFor(world ? world.elements : ELEMENT_ORDER);
      const with1 = list.filter((b) => b.pair.includes(first));
      if (with1.length) {
        return with1.map((b) => `+${key(b.pair.find((id) => id !== first))} = ${b.name}`).join(' · ');
      }
      const starts = [...new Set(list.flatMap((b) => b.pair))].map(key).join(' ИЛИ ');
      return `${ELEMENTS[first].name} РОВ НЕ БЕРЁТ — НАЧНИ С ${starts}`;
    },
  },
  bolt: {
    target: () => SPOTS.gatePanel,
    say: () => `МОЛНИЯ ${key('bolt')} — ЗАМКНИ ЩИТОК ПОЛЯ`,
    done: (event) => event.type === 'power' && event.circuit === 'gate' && !event.on,
    success: 'ПОЛЕ СНЯТО',
  },
  earth: {
    target: () => SPOTS.boulder,
    say: () => `ЗЕМЛЯ ${key('earth')} — РАЗБЕЙ ВАЛУН`,
    done: (event) => event.type === 'altered' && event.tile === TILE.BOULDER,
    /* Дальше не новая стихия, а новые пары: все со всеми (п.13). */
    success: 'ВАЛУН РАЗБИТ. ТЕПЕРЬ СМЕШИВАЙ ЛЮБЫЕ ДВЕ',
  },
  /*
   * СОВЕТЫ В МОМЕНТ НУЖДЫ (слой «б», 03.10). Не ступени лестницы — их
   * ничто не выдаёт; КОГДА их показать, решает src/nuzhda.js (needNow), и
   * только пока лестница молчит. Но говорят они той же подсказкой: цель
   * в мире (кольцо или стрелка), ответ на действие, успех одной строкой.
   * `moment` — признак совета: «застрял» по нему не шлётся (это не
   * ступень), и через MOMENT_LIFE секунд без ответа он уходит сам.
   * Слово — с клавишей на компьютере и без неё на пальце (ctx.touch).
   */
  svet: {
    moment: true,
    target: (world) => {
      const lamp = lampToDouse(world);
      const at = lamp || world.player;
      return [Math.floor(at.x / TILE_SIZE), Math.floor(at.y / TILE_SIZE)];
    },
    say: (ctx = {}) => (ctx.touch
      ? 'НА СВЕТУ ТЕБЯ ВИДНО — ВОДА ГАСИТ ЛАМПУ'
      : `НА СВЕТУ ТЕБЯ ВИДНО — ${key('water')} ВОДА ГАСИТ ЛАМПУ`),
    done: (event) => event.type === 'lamp' && (event.how === 'doused' || event.how === 'broken'),
    success: 'ЛАМПА ПОГАСЛА — ВО ТЬМЕ ВИДЯТ ТОЛЬКО ВПЛОТНУЮ',
  },
  moneta: {
    moment: true,
    target: (world) => {
      const guard = blockingPost(world);
      const at = guard || world.player;
      return [Math.floor(at.x / TILE_SIZE), Math.floor(at.y / TILE_SIZE)];
    },
    say: (ctx = {}) => (ctx.touch
      ? 'МОНЕТА: ОТВЛЕКИ ЗВОНОМ (КНОПКА МОНЕТА)'
      : `МОНЕТА: ОТВЛЕКИ ЗВОНОМ (${COIN_KEY})`),
    done: (event) => event.type === 'coin' && event.heard > 0,
    success: 'УСЛЫШАЛ — ИДЁТ НА ЗВОН. ИДИ, ПОКА СМОТРИТ ТУДА',
    /* Бросил, а никто не услышал — совет остаётся и говорит почему. */
    react: (event) => (event.type === 'coin' && !event.heard
      ? 'НИКТО НЕ УСЛЫШАЛ — ЗВОН СЛЫШНО НА 5 КЛЕТОК, БРОСЬ БЛИЖЕ К ПОСТУ' : null),
  },
  stack3: {
    /* Щиток в 23 клетках от края зала — на телефоне экран берёт 11. Он
       и цель стрелки у края, и цель автонаводки, пока подсказка жива
       (aim.js, hintAimTarget): иначе тройное летит в пустоту. */
    target: () => SPOTS.corePanel,
    aim: true,
    say: () => `ТРИ РУКИ. ЩИТОК ПОЛЯ ЗА ПРОПАСТЬЮ — ДОСТАНЕТ ${key('bolt')}${key('bolt')}${key('bolt')} ИЛИ ${key('bolt')}${key('water')}${key('bolt')}`,
    done: (event) => event.type === 'power' && event.circuit === 'core' && !event.on,
    success: 'ПОЛЕ СНЯТО — ЗАБЕРИ ЯДРО',
    next: (stack) => {
      const b = key('bolt');
      if (stack[0] !== 'bolt') return `ЩИТОК БЕРЁТ ТОЛЬКО ${b}${b}${b} ИЛИ ${b}${key('water')}${b}`;
      if (stack.length === 1) return `ЕЩЁ ${b}${b} — ЛУЧ, ГРОМКО · ${key('water')}${b} — ПРОБОЙ, ТИХО`;
      if (stack[1] === 'bolt') return `ЕЩЁ ${b} — ЛУЧ. ЦЕЛЬСЯ ВДОЛЬ ПРОПАСТИ`;
      if (stack[1] === 'water') return `ЕЩЁ ${b} — ПРОБОЙ. ЦЕЛЬСЯ ВДОЛЬ ПРОПАСТИ`;
      return `ЩИТОК БЕРЁТ ТОЛЬКО ${b}${b}${b} ИЛИ ${b}${key('water')}${b}`;
    },
  },
};

/* Какая ступень у какого события выдачи. */
export function stepOfUnlock(event) {
  if (event.type !== 'unlock') return null;
  if (event.kind === 'element') return event.element;
  if (event.kind === 'stack') return event.size === 2 ? 'stack2' : event.size === 3 ? 'stack3' : null;
  return null;
}
