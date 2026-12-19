/*
 * ХИМИЯ МИРА — правила про свойства: чем ломается предмет и что от него
 * остаётся. По одному месту на правило.
 *
 * Это и есть то, ради чего материалы вынесены в данные: здесь ни разу не
 * написано имя клетки или материала. Правило говорит «горючее ломается
 * огнём», и оно ложится на скамью, дверь, копну и бочку сразу — и на любой
 * предмет, который появится завтра, без единой новой строки здесь.
 *
 * Черты вещества (burn, shock, crush, gust, shred) — словарь магии
 * (src/magic.js). Порядок в списке слабостей канонический — тот, в котором
 * их писали руками в старом TILE_WEAKNESS; сам порядок ничего не решает
 * (brokenBy спрашивает «есть ли хоть одна»), но так выведенный объект
 * побуквенно совпадает с прежним, и сверку видно глазом.
 */

import { MATERIALY } from './materialy.js';
import { PREDMETY } from './predmety.js';

export const PORYADOK_CHERT = ['burn', 'shock', 'crush', 'gust', 'shred', 'freeze'];

/* Горит ли материал вообще. Порог (число) — для шага 2; сейчас любой
   огонь его превышает. */
export function goryuchee(material) {
  return material.vozgoranie !== null && material.vozgoranie !== undefined;
}

/*
 * Описание предмета с разрешёнными материалами. Неизвестный материал —
 * ошибка при загрузке, а не тихий предмет «ни из чего»: такой не ломался
 * бы ничем, и опечатку нашёл бы только игрок, когда дверь не горит.
 */
export function opisaniePredmeta(imya, predmety = PREDMETY, materialy = MATERIALY) {
  const zapis = predmety[imya];
  if (!zapis) throw new Error(`химия: предмета ${imya} нет в predmety.js`);
  const material = materialy[zapis.material];
  if (!material) throw new Error(`химия: у предмета ${imya} материал «${zapis.material}», а такого нет в materialy.js`);
  let vnutri = null;
  if (zapis.vnutri) {
    vnutri = materialy[zapis.vnutri];
    if (!vnutri) throw new Error(`химия: у предмета ${imya} внутри «${zapis.vnutri}», а такого нет в materialy.js`);
  }
  return {
    imya,
    materialImya: zapis.material,
    material,
    vnutri,
    zasluga: zapis.zasluga || null,
    /* Что под предметом, когда его не стало (мост — вода или обрыв). */
    pod: zapis.pod || null,
    /* Приёмник тока: ток по цепи проводников доходит до него (v1.2.0). */
    priyomnik: Boolean(zapis.priyomnik),
  };
}

/*
 * Чем ломается предмет — каждая черта из своего свойства.
 *
 *   burn  ← горит.
 *   shock ← бьётся от резкого ИЛИ ведёт ток (сам или то, что налито
 *           внутри) и при этом не массивный. Толстая железная дверь ток
 *           ведёт и стоит; щиток, кристалл и бочка с водой — рвутся.
 *   crush ← не рыхлый и не бесконечно прочный. Рыхлое удар проходит
 *           насквозь, кристалл удару не по зубам.
 *   gust  ← лёгкое.
 *   shred ← бьётся от резкого: песок сечёт стекло, а не дерево.
 *   freeze ← налитое внутри замерзает (26.10): вода в бочке от стужи
 *           становится льдом, расширяется и рвёт клёпку. Пустой сосуд и
 *           бочку масла мороз не берёт.
 */
export function slabostiPredmeta(predmet) {
  const m = predmet.material;
  const vedyotTok = m.provodit || Boolean(predmet.vnutri && predmet.vnutri.provodit);
  const est = {
    burn: goryuchee(m),
    shock: m.lomkoe || (vedyotTok && !m.massivnoe),
    crush: !m.myagkoe && Number.isFinite(m.prochnost),
    gust: m.lyogkoe,
    shred: m.lomkoe,
    freeze: Boolean(predmet.vnutri && predmet.vnutri.zamerzaet),
  };
  return PORYADOK_CHERT.filter((cherta) => est[cherta]);
}

/*
 * Что остаётся от предмета, сломанного веществом с этими чертами.
 * Возвращает вид последствия: 'plamya' или значение `posle` материала.
 *
 *   1. Налитое внутри выливается, чем бы ни вскрыли: бочку, вскрытую
 *      огнём, тушит её же вода, и пламени нет. Вскрыли морозом — налитое
 *      замёрзло и остаётся льдом (posleMoroza).
 *   2. Горючее, взятое огнём, горит. Всё горючее, без исключений по
 *      предметам: стена из досок жила исключением до 06.10 и врала.
 *   3. Иначе — то, что материал оставляет всегда.
 */
export function chtoOstayotsya(predmet, traits) {
  if (predmet.vnutri) {
    /* Замёрзшее налитое рвёт сосуд и остаётся льдом (posleMoroza). */
    if (traits && traits.freeze && predmet.vnutri.zamerzaet && predmet.vnutri.posleMoroza) return predmet.vnutri.posleMoroza;
    return predmet.vnutri.posle;
  }
  if (traits && traits.burn && goryuchee(predmet.material)) {
    return 'plamya';
  }
  return predmet.material.posle;
}

/*
 * Все предметы разом: имя клетки → { описание, слабости }. Слабости только
 * у тех, кого хоть что-то ломает: пустой список значил бы для прицела
 * «цель», а ломать её нечем.
 */
export function vyvestiPredmety(predmety = PREDMETY, materialy = MATERIALY) {
  const out = {};
  for (const imya of Object.keys(predmety)) {
    const opisanie = opisaniePredmeta(imya, predmety, materialy);
    out[imya] = { opisanie, slabosti: slabostiPredmeta(opisanie) };
  }
  return out;
}
