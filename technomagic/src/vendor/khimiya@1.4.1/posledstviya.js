/*
 * ХИМИЯ МИРА — что остаётся от разрушенного предмета, по виду последствия
 * (v1.1.0; из technomagic src/mir/posledstviya.js — мир приходит
 * интерфейсом, src/mir.js; щиток, заслуги и разряд исполняет игра).
 *
 * Обработчик получает m = { mir, at, x, y, tile, substance, predmet,
 * toplivo }: at — клетка (у объекта — клетка под ним), tile — вид клетки
 * (у объекта null), toplivo — сколько секунд догорит пламя на полу.
 */

import { SPILL, JOLT, FLARE, WET_TIME, GROUND, groundAt, paint } from './pole.js';
import { tilesInCircle, vKruge, sosedi } from './mir.js';
import { goryuchee } from './pravila-slabosti.js';
import { teploPerekida } from './pravila-ogon.js';
import { progret } from './razrushenie.js';
import { razlitMaslo } from './maslo.js';

/* Лёд из разорванной бочки: вещество без автора, как разлив (SPILL). */
const MOROZ = {
  id: 'moroz', name: 'ЛЁД', elements: ['water', 'wind'], pure: false,
  colour: '#9fe8ff', traits: { reach: 1, speed: 1, freeze: 1 },
};

/* Пламя горящего предмета на полу: то же ПЛАМЯ, но живёт `toplivo` секунд
   (pole.js, lifeOf). Без топлива — как раньше, по правилу «держится». */
function plamyaNaPolu(toplivo) {
  return toplivo > 0 ? { ...FLARE, zhizn: toplivo } : FLARE;
}

/*
 * Вода и лёд из бочки ложатся прямо на пол (pole.js, paint) — ров они не
 * трогают; пламя и масло — дверью игры (mir.polozhit: сперва ров, потом
 * пол), как снаряд. Так было до переноса, и так остаётся.
 */

/*
 * ЧТО ОСТАЁТСЯ ОТ ПРЕДМЕТА — по виду последствия, а не по имени клетки.
 * =========================================================
 * Каждый обработчик — бывшая ветка разрушения, перенесённая дословно; имя
 * клетки из них ушло, числа, где они разные у разных материалов (круг
 * пламени, шум), — в материал. Вид выбирает chtoOstayotsya
 * (pravila-slabosti.js): содержимое → пламя горючего → `posle`.
 *
 * Засчитывается ли предмет системной комнате — тоже свойство предмета
 * (`zasluga` в predmety.js), а не строчка `if (tile === DOOR)` здесь.
 */
function zaschitat(m, vid) {
  const imya = m.predmet.zasluga && m.predmet.zasluga[vid];
  if (imya) m.mir.zasluga(imya, m.x, m.y);
}

export const POSLEDSTVIYA = {
  pyl({ mir, x, y }) {
    /* Сажу сдуло: облако пыли на миг прячет проход и тут же оседает.
       Шум негромкий — ветер не гремит, — но не нулевой. */
    mir.oblako(x, y, mir.kletka * 1.1, 'dust');
    mir.iskry(x, y, 0, 3.2, 12, '#5a5560', 140);
    mir.shum(x, y, 120, 'drift');
    mir.sobytie({ type: 'drift', x, y });
  },

  voda({ mir, x, y, substance }) {
    /* Сначала — только грохот и осколки. Воды ещё нет. */
    mir.iskry(x, y, 0, 3.2, 14, '#7fe6ff', 150);
    mir.shum(x, y, 260, 'barrel');
    mir.sobytie({ type: 'barrel', x, y });
    mir.zamiranie(0.05);

    /*
     * Вода расходится двумя кольцами, а не появляется готовой лужей:
     * игрок должен успеть увидеть, что она течёт под ноги врагу. Льётся
     * она на соседние клетки, а не только на свою — лужа в одну клетку
     * никого не поймает, и бочка была бы просто мусором.
     */
    for (let ring = 0; ring < 4; ring += 1) {
      const radius = mir.kletka * (0.65 + ring * 0.6);
      mir.pozzhe(0.09 + ring * 0.09, () => {
        paint(mir, tilesInCircle(mir, x, y, radius), SPILL, { x, y }, true);
        const igrok = mir.igrok();
        for (const body of [igrok, ...mir.tela().filter((b) => b && b !== igrok && b.alive)]) {
          if (groundAt(mir, body.x, body.y) === GROUND.WATER) body.wet = WET_TIME;
        }
        mir.bryzgi(x, y, radius);
        if (ring === 3) mir.sobytie({ type: 'spill', x, y });
      });
    }

    /*
     * Разряд, вскрывший бочку, идёт по той воде, которую сам и вылил, —
     * но идёт последним, когда воде уже есть где стоять. Это тот самый
     * ход, ради которого бочка в игре и стоит: одно нажатие, три
     * следствия, и все три видно по очереди.
     */
    /*
     * Разряд ждёт, пока вода дотечёт. Кольца ложатся до 0.36 секунды, и
     * удар раньше этого бил по недоразлитой луже: крайние оставались
     * сухими и выживали. Порядок здесь не украшение — он и есть правило.
     */
    if (substance.traits.shock) {
      mir.pozzhe(0.4, () => mir.razryad(x, y, substance));
    }
  },

  /*
   * Вода в бочке замёрзла (26.10, матрица взаимодействий: «стужа
   * замораживает воду в бочке — бочка трескается»). Лёд шире воды — клёпку
   * рвёт с хрустом, и вместо разлива кругом ложится лёд: по нему несёт
   * стражу, а тает он в лужу (pole.js) — и следующая молния об этом
   * помнит. Тем же правилом, что мороз по полу (paint с чертой freeze),
   * кольцами, как разлив.
   */
  led({ mir, x, y }) {
    mir.iskry(x, y, 0, 3.2, 14, '#cfefff', 150);
    mir.shum(x, y, 200, 'led');
    mir.sobytie({ type: 'led-razorval', x, y });
    mir.zamiranie(0.04);
    for (let ring = 0; ring < 3; ring += 1) {
      const radius = mir.kletka * (0.65 + ring * 0.6);
      mir.pozzhe(0.06 + ring * 0.08, () => {
        paint(mir, tilesInCircle(mir, x, y, radius), MOROZ, { x, y }, true);
      });
    }
  },

  kloch({ mir, x, y }) {
    /*
     * ВЕТЕР СОЛОМУ РАЗНОСИТ, А НЕ ПОДЖИГАЕТ (отзыв Сергея 04.10, п.14:
     * «баг: ветер в сено поджигает его»). Огня в ветре нет, значит и
     * пожару взяться неоткуда: клетка разлетается клочьями — облачко пыли
     * на миг, шорох, — и всё. Соседняя солома не занимается: цепь «солома
     * поджигает солому» — свойство огня, а не ветра.
     *
     * Черта проверяется, а не стихия: ЖАР (огонь+ветер) жжёт — он идёт в
     * пожар, как и шёл; ПЕСОК и ГРОМ без огня — разносят. С 06.10 это
     * решает не ветка, а правило «горючее, взятое огнём, горит»
     * (chtoOstayotsya): без огня у соломы остаётся её `posle` — клочья.
     */
    mir.oblako(x, y, mir.kletka * 0.9, 'dust');
    mir.iskry(x, y, 0, 3.2, 10, '#d9c27a', 150);
    mir.shum(x, y, 110, 'hay-scatter');
    mir.sobytie({ type: 'hay-scatter', x, y });
  },

  plamya(m) {
    const { mir, at, x, y, predmet } = m;
    const p = predmet.material.plamya;
    /*
     * Горючее не просто исчезает — оно загорается, и вместе с ним всё
     * вокруг. Солома стоит там, где за ней прячутся, и укрытие
     * превращается в костёр вместе со стоящими рядом. Дерево горит так
     * же, как солома: огонь не спрашивает, копна перед ним или скамья.
     * Круг у каждого материала свой (копна больше скамьи), правило одно.
     */
    /* Пламя на полу держится столько, сколько в предмете было топлива:
       стол и копна — двенадцать секунд, доски — миг. */
    mir.polozhit(tilesInCircle(mir, x, y, mir.kletka * p.krug), plamyaNaPolu(m.toplivo), { x, y }, true);
    mir.iskry(x, y, 0, 3.2, p.iskry, '#ffb347', p.svet);
    mir.shum(x, y, p.shum, 'hay');
    mir.sobytie({ type: 'hay', x, y });
    zaschitat(m, 'plamya');

    /*
     * Огонь идёт дальше — но не в тот же кадр. Раньше копна из девяти
     * клеток исчезала целиком за одно мгновение, и правило, которое
     * стоило показать, не было видно вовсе: игрок наблюдал не пожар, а
     * подмену картинки.
     *
     * Теперь огонь идёт клетка за клеткой. Восьмая доля секунды на шаг —
     * этого хватает, чтобы увидеть направление, и мало, чтобы успеть уйти
     * из уже занявшегося: копна остаётся ловушкой, но ловушкой понятной.
     *
     * Перекидывается одинаково для всех (решение Сергея 06.10): пламя
     * даёт соседу тепло, и любое горючее рядом занимается, если тепла
     * хватило до его порога. Бревенчатой стене одной вспышки мало — она
     * только греется.
     *
     * Сколько тепла — от топлива горевшего (решение Сергея 06.10, «да» на
     * вариант Б): тонкие доски вспыхивают на миг и соседей не поджигают,
     * стол и копна (12 с) — поджигают, как раньше (teploPerekida).
     *
     * Рекурсия конечна: клетка гасится в пол сразу, и отложенный вызов на
     * уже сгоревшую просто ничего не находит.
     */
    const teplo = teploPerekida(m.toplivo === undefined || m.toplivo === null ? predmet.material.toplivo : m.toplivo);
    for (const sosed of sosedi(mir, at)) {
      const pr = mir.predmet(mir.vidKletki(sosed));
      if (!pr || !goryuchee(pr.material)) continue;
      mir.pozzhe(0.12, () => progret(mir, sosed, teplo, FLARE));
    }
  },

  /*
   * Бочка масла вскрыта. Огнём — масло вспыхивает кругом: пожар на полу
   * держится столько, сколько горит масло, и жар (zharKrugom) достаётся
   * каждому предмету рядом. Этого жара хватает и бревенчатой стене —
   * ради этого бочка и стоит у дома. Без огня — разлив: брызги, шум и
   * лужа масла кругом на 30 с (maslo.js, razlitMaslo): ждёт искры, кого
   * накрыло — промаслен.
   */
  maslo(m) {
    const { mir, at, x, y, substance, predmet } = m;
    const maslo = predmet.vnutri;
    const p = maslo.plamya;
    if (!substance.traits.burn) {
      mir.iskry(x, y, 0, 3.2, 14, '#8a6a2a', 150);
      mir.shum(x, y, 220, 'barrel');
      mir.sobytie({ type: 'maslo', x, y, ogon: false });
      razlitMaslo(mir, x, y, mir.kletka * p.krug);
      return;
    }
    const krug = mir.kletka * p.krug * mir.mnozhitel();
    mir.polozhit(tilesInCircle(mir, x, y, krug), plamyaNaPolu(maslo.toplivo), { x, y, r: krug }, true);
    mir.iskry(x, y, 0, 3.2, p.iskry, '#ffb347', p.svet);
    mir.shum(x, y, p.shum, 'hay');
    mir.sobytie({ type: 'hay', x, y });
    mir.sobytie({ type: 'maslo', x, y, ogon: true });
    mir.vspyshka(0.25);
    for (const sosed of vKruge(mir, x, y, krug + mir.kletka * 0.6)) {
      if (sosed === at) continue;
      mir.pozzhe(0.12, () => progret(mir, sosed, p.zharKrugom));
    }
  },

  razryad(m) {
    const { mir, x, y } = m;
    /* Кристалл берёт молния — и сам отдаёт её обратно: разряд идёт по
       всему, что рядом мокрое. Это ловушка, работающая на обе стороны. */
    mir.iskry(x, y, 0, 3.2, 16, '#fff2a8', 220);
    mir.shum(x, y, 320, 'crystal');
    mir.sobytie({ type: 'crystal', x, y });
    zaschitat(m, 'razryad');
    mir.razryad(x, y, JOLT);
  },

  /*
   * Щиток замкнули или взломали. Он не убивает и не открывает дорогу — он
   * **шумит не там, где игрок**. Взлом или замыкание — решает состав:
   * одиночная искра замыкает (щиток гаснет, гремит на весь этаж и больше
   * не работает), состав с разрядом из двух и больше стихий делает то же
   * тихо и не ломая — за состав заплачено очередью, и он даёт точность, а
   * не силу. Цепи питания, тревога и вид — у игры (mir.pitanie).
   */
  pitanie(m) {
    const { mir, at, substance } = m;
    const tochno = substance.traits.shock && substance.elements.length >= 2;
    if (mir.pole.derzhit) mir.pole.derzhit[at] = 0.5;
    mir.pitanie({ ...m, tochno });
  },

  /*
   * Прогоревшее стоя (брёвна) оседает углями. Не грохот удара (240), а
   * треск на три-четыре клетки: задняя стена сарая прогорела, а стража у
   * двери в семи клетках этого не слышит. Выбитое ударом гремит, как
   * гремело (oblomki).
   */
  ugli({ mir, x, y }) {
    mir.iskry(x, y, -Math.PI / 2, 2.4, 14, '#ff9a3a', 120);
    mir.shum(x, y, 120, 'ugli');
    mir.sobytie({ type: 'ugli', x, y });
  },

  oskolki({ mir, x, y }) {
    /* Стекло слышно дальше, чем видно: звон собирает этаж. */
    mir.iskry(x, y, 0, 3.2, 18, '#cfe9ff', 240);
    mir.shum(x, y, 300, 'glass');
    mir.sobytie({ type: 'glass', x, y });
  },

  /* Всё, что ломается ударом и не оставляет ничего своего: валун,
     железо, дерево, выбитое камнем. Грохот и щепа. */
  oblomki(m) {
    const { mir, x, y } = m;
    zaschitat(m, 'oblomki');
    mir.iskry(x, y, 0, 3.2, 12, '#c9a27a', 170);
    mir.shum(x, y, 240, 'boulder');
    mir.sobytie({ type: 'boulder', x, y });
  },
};
