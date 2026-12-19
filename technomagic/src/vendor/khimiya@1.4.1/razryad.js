/*
 * ХИМИЯ МИРА — разряд по воде и железу: кого бьёт ток (v1.1.0; правило из
 * technomagic src/mir/razryad.js, discharge — мир приходит интерфейсом,
 * src/mir.js). Оглушение, смерть, вспышка и свечение лужи — у игры: она
 * зовёт kogoBetTok и исполняет ответ.
 *
 * Сначала под током оказывается вся связная лужа, потом ток перескакивает
 * на мокрых рядом и с них дальше.
 *
 * ЦЕПЬ ПО ПРЕДМЕТАМ (v1.2.0, по мельнице Громолесья, утверждено Сергеем
 * 26.10). Ток, попавший в проводник, идёт дальше по проводникам, которые
 * его касаются (соседние клетки по четырём сторонам), — клетками-предметами
 * и вещами физики: железо ведёт всегда, дерево — мокрое или стоящее в луже,
 * во льду — нет. Дошёл до приёмника (щиток — predmety.js, priyomnik) —
 * приёмник получает ток, как от удара напрямую: щиток замыкает, механизм на
 * его цепи получает питание. Высохла балка — цепь разомкнулась. Тела —
 * прежним правилом (перескок CHAIN_HOP), цепь по предметам их не трогает. Своих цепь не разбирает — как и
 * вспышка. Стоять в собственной луже, пуская в неё молнию, — это ровно то
 * решение, за которое игра обязана спросить: иначе «намочи и ударь»
 * превратилось бы в бесплатную кнопку.
 */

import { conductedTiles, conducts, groundIndex, polKletki, CHAIN_HOP_KLETOK } from './pole.js';
import { mokrye, zaryaditKletku } from './kletki.js';
import { kletkaPod, centr } from './mir.js';
import { provodit, zaryadit } from './pravila-sreda.js';
import { shatter } from './razrushenie.js';

/* Касается железа: стоит вплотную — на соседней клетке (по четырём
   сторонам), не дальше. В клетках. */
const KASANIE_KLETOK = 1.1;

/*
 * Ответ: { live — клетки под током (Set), hit — тела под током (Set, в
 * порядке, в котором до них добежал ток) }. Событие tok (клетки под
 * током) и искры на предметах, по которым прошёл ток, — здесь же.
 */
export function kogoBetTok(mir, x, y, substance) {
  const KASANIE = mir.kletka * KASANIE_KLETOK;
  const CHAIN_HOP = mir.kletka * CHAIN_HOP_KLETOK;
  const live = conductedTiles(mir, x, y);
  /* Ток пошёл по воде — событие с клетками: замок «замыкание» деревни v2
     спрашивает, задел ли разряд пол у двери. */
  if (live.size) mir.sobytie({ type: 'tok', kletki: live, x, y });
  const bodies = mir.tela().filter((body) => body.alive);
  const hit = new Set();
  const queue = [{ x, y }];

  for (const body of bodies) {
    if (live.has(groundIndex(mir, body.x, body.y))) { hit.add(body); queue.push(body); }
  }
  /* Река под током (26.10, pol.js): в неё не встают, но мокрый, стоящий у
     самой воды, — в цепи. Сухой — нет. */
  const reka = [...live].filter((i) => polKletki(mir, mir.vidKletki(i)) && polKletki(mir, mir.vidKletki(i)).provodit);
  if (reka.length) {
    for (const body of bodies) {
      if (hit.has(body) || !conducts(mir, body)) continue;
      const u = reka.some((i) => Math.hypot(((i % mir.w) + 0.5) * mir.kletka - body.x, (((i / mir.w) | 0) + 0.5) * mir.kletka - body.y) <= KASANIE);
      if (u) { hit.add(body); queue.push(body); }
    }
  }

  /*
   * Мокрый предмет ведёт ток, как мокрое тело (решение Сергея 06.10:
   * одинаково для всех). До этого намоченная скамья между лужей и
   * стражем рвала цепь, а намоченный житель на том же месте — нет.
   * Предмет — узел цепи: разряд перескакивает на него и с него дальше;
   * сам он от этого не ломается (ломает ток то, что ток рвёт, —
   * pravila-slabosti.js), только искрит.
   */
  const uzly = mokrye(mir);
  const proshel = new Set();
  while (queue.length) {
    const from = queue.shift();
    for (const body of bodies) {
      if (hit.has(body)) continue;
      /* Железо под током бьёт того, кто его касается, и сухого (26.10,
         kletki.js, mokrye: metall). */
      const kasaetsya = from.metall && Math.hypot(body.x - from.x, body.y - from.y) <= KASANIE;
      if (!kasaetsya && !conducts(mir, body)) continue;
      if (Math.hypot(body.x - from.x, body.y - from.y) > CHAIN_HOP) continue;
      hit.add(body);
      queue.push(body);
    }
    for (const uzel of uzly) {
      if (proshel.has(uzel.at)) continue;
      if (Math.hypot(uzel.x - from.x, uzel.y - from.y) > CHAIN_HOP) continue;
      proshel.add(uzel.at);
      queue.push(uzel);
    }
  }
  for (const at of proshel) zaryaditKletku(mir, at, substance.traits);

  /* Цепь по предметам: вещи под током искрят, приёмники получают ток. */
  const cep = CEP_PO_PREDMETAM.on ? cepPoPredmetam(mir, x, y, live) : PUSTO;
  for (const o of cep.veshchi) zaryadit(o.khim, substance.traits);
  /* Приёмник получает ток, как от удара напрямую (та же дверь — shatter):
     щиток, только что взятый ударом (задержка клетки), второй раз не
     щёлкает. Событие — когда ток что-то сделал. */
  for (const at of cep.priyomniki) {
    const c = centr(mir, at);
    if (shatter(mir, at, substance)) mir.sobytie({ type: 'tok-priyomnik', at, ...c });
  }

  return { live, hit, cep };
}

/* Поломка для проверки: CEP_PO_PREDMETAM.on = false — ток по предметам до
   приёмника не доходит (как до v1.2.0). */
export const CEP_PO_PREDMETAM = { on: true };
const PUSTO = { kletki: [], veshchi: [], priyomniki: [] };

/*
 * Куда дойдёт ток по предметам от удара в точку (x, y): чистая функция,
 * ничего не меняет (её же зовёт подпись у курсора). live — клетки лужи под
 * током (conductedTiles). Ток входит в проводник, стоящий в клетке удара,
 * и в проводники, касающиеся лужи под током; дальше — по касающимся.
 * Ответ: { kletki — клетки-проводники под током, veshchi — вещи под током,
 * priyomniki — клетки приёмников, до которых дошёл ток }.
 */
export function cepPoPredmetam(mir, x, y, live = conductedTiles(mir, x, y)) {
  const uzly = [];
  for (const u of mokrye(mir)) uzly.push({ kletka: u.at, at: u.at });
  for (const o of mir.veshchi() || []) {
    if (o.zhiv && o.khim && o.predmet && provodit(o.khim)) uzly.push({ kletka: kletkaPod(mir, o.x, o.y), o });
  }
  const front = new Set(live);
  const udar = groundIndex(mir, x, y);
  const pod = new Set();
  const ochered = [];
  const vzyat = (u) => { pod.add(u); ochered.push(u.kletka); front.add(u.kletka); };
  for (const u of uzly) if (u.kletka === udar) vzyat(u);
  const kasaetsya = (k) => {
    if (front.has(k)) return true;
    const kx = k % mir.w;
    return (kx + 1 < mir.w && front.has(k + 1)) || (kx > 0 && front.has(k - 1))
      || front.has(k + mir.w) || front.has(k - mir.w);
  };
  /* Обход в ширину: каждый новый проводник под током расширяет фронт. */
  let ros = true;
  while (ros) {
    ros = false;
    for (const u of uzly) {
      if (pod.has(u) || !kasaetsya(u.kletka)) continue;
      vzyat(u);
      ros = true;
    }
  }
  const kletki = uzly.filter((u) => pod.has(u) && u.at !== undefined).map((u) => u.at);
  return {
    kletki,
    veshchi: uzly.filter((u) => pod.has(u) && u.o).map((u) => u.o),
    priyomniki: kletki.filter((at) => {
      const p = mir.predmet(mir.vidKletki(at));
      return Boolean(p && p.priyomnik);
    }),
  };
}

/* Замкнута ли цепь между двумя клетками: ток, поданный в проводник клетки
   ot, доходит по касающимся проводникам до клетки do_ (вода в лужах — тоже
   проводник). Пока замкнута — приёмник на do_ под питанием; высохло —
   разомкнулась. */
export function zamknuta(mir, ot, do_) {
  const c = centr(mir, ot);
  const cep = cepPoPredmetam(mir, c.x, c.y);
  return cep.kletki.includes(do_) || cep.veshchi.some((o) => kletkaPod(mir, o.x, o.y) === do_);
}
