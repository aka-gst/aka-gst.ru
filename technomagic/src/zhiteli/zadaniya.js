/*
 * Жители: задания этажа (QUESTS), путь «Башни» → вид решения, задание «Чьё кольцо?».
 */

import { quest, approach, STATE } from '../zadaniya.js';

/* =========================================================
   ЗАДАНИЯ ЭТАЖА
   ========================================================= */

export const QUESTS = [
  quest({
    id: 'yadro', title: 'ЯДРО ИЗ БАШНИ', must: true, blind: true,
    brief: 'Вынести ядро к выходу у старта.',
    approaches: [
      approach('boi', 'Через сторожку, в лоб'),
      approach('skrytnost', 'Через подвал, в паре'),
      approach('hitrost', 'Пожар амбара — приманка, щиток боковой двери'),
    ],
  }),
  quest({
    id: 'molot', title: 'МОЛОТ КУЗНЕЦА', giver: 'kuznec',
    brief: 'Увести стража от ворот сторожки — кузнец заберёт молот сам.',
    approaches: [
      approach('skrytnost', 'Монета на звон'),
      approach('razgovor', 'Мефодий наврёт стражу'),
      approach('boi', 'Усыпить стража там, где кузнец не видит'),
    ],
  }),
  quest({
    id: 'kletka', title: 'КЛЕТКА ДЕНИСА', giver: 'denis', blind: true,
    brief: 'Снять поле с клетки у западной стены.',
    approaches: [
      approach('hitrost', 'Щиток на стене: вода с разрядом'),
      approach('razgovor', 'Кузнец откроет своим ключом'),
    ],
  }),
];

/* Путь «Башни» → вид решения обязательного задания. */
export const ROUTE_KIND = { boi: 'boi', tiho: 'skrytnost', hitrost: 'hitrost' };

/*
 * «ЧЬЁ КОЛЬЦО?» (05.10, src/kolco.js). Обязательное и пока бесконечное:
 * Сергей хочет длинный квест-загадку («как личинка в BG3»), и развязки у
 * него нет нарочно — это крючок для сюжетного слоя. Взято с той секунды,
 * как кольцо нашло героя (takeRingQuest); сдать его пока нечем. Не в
 * QUESTS: три задания жителей — своё число (tests/sloy-g.mjs), а это
 * задание не жителя, а этажа с кольцом.
 * Крючок к «Близорукому торопыге» (~/.claude/mir-rasskazov.md): на той
 * стороне — исполнитель с ограниченным запасом (Мефодий I), а «откаты»
 * герой там себе выдумал. Здесь откат настоящий — и кто-то за него платит.
 */
export const KOLCO_QUEST = quest({
  id: 'kolco', title: 'ЧЬЁ КОЛЬЦО?', must: true,
  brief: 'Кольцо нашло тебя само. Умрёшь — отмотает на несколько секунд. Кто платит за откат — неизвестно.',
  approaches: [
    approach('razgovor', 'Расспросить тех, кто старше башни'),
    approach('hitrost', 'Понять, чем кольцо платит за откат'),
  ],
});

/* Кольцо нашло героя — задание «Чьё кольцо?» взято (событие → счётчик). */
export function takeRingQuest(world) {
  const zh = world.zhiteli;
  if (!zh || zh.log.entries.kolco) return false;
  zh.log = { entries: { ...zh.log.entries, kolco: { state: STATE.taken, solution: null, at: world.time, why: null } } };
  world.events.push({ type: 'quest', id: 'kolco', state: STATE.taken, solution: null });
  return true;
}

export const questDefs = (zh) => {
  const defs = zh.defs || QUESTS;
  return zh.log.entries.kolco ? [...defs, KOLCO_QUEST] : defs;
};
