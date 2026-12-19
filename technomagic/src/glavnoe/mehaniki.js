/*
 * ПОДСКАЗКИ ОСНОВНЫХ МЕХАНИК НА ЭКРАНЕ (27.10; список и условия —
 * src/mehaniki.js, правило — docs/INTERFEYS-PRAVILA.md «Основные механики»).
 *
 * Каждый кадр игры: механика, чья подсказка нужна сейчас (nuzhda) и ещё не
 * была показана в этом прохождении, — строкой в нижнюю очередь каналом
 * 'podskazka' (src/glavnoe/kanaly.js): рассказчик, находка и другая
 * подсказка её не перекрывают, она ждёт.
 *
 *   ПОКАЗАНА   засчитывается, когда строка реально вышла на экран, а не
 *              когда встала в очередь: подсказка, ставшая неправдой в
 *              очереди (aktualno), не сгорает — придёт в следующую нужду.
 *   ОДИН РАЗ   за прохождение: флаг 'podskazka:<id>' в мешке прохождения
 *              (src/pamyat/reestr.js; живёт в мире, пишется сохранениями,
 *              новое прохождение — пусто). Мир без жителей — память кадра
 *              (WeakMap по миру).
 *   ПОНЯЛ      игрок сделал это сам (ponyal) — подсказка больше не нужна.
 *   ПОВТОР     POVTOR.provalov неудач подряд (proval) без ponyal — игрок явно
 *              не понял: строка ещё раз, сразу, счёт заново.
 */

import { MEHANIKI, PO_ID_M, POVTOR, nuzhnaPodskazka, aktualnaPodskazka, vyzyvaetSobytie } from '../mehaniki.js';
import { postavitFlag } from '../pamyat/reestr.js';
import { S } from './sostoyanie.js';
import { setToast, byTouch } from './ekran.js';
import { sostoyanieStroki, snyatIzOcheredi } from './kanaly.js';

const SEK = 4;
/* Сперва то, что нужно прямо сейчас и пройдёт (край крыши, молния в руке,
   горящая копна), потом то, что вызвано событием и подождёт (книга, розыск). */
const PORYADOK = [...MEHANIKI.filter((m) => m.nuzhda), ...MEHANIKI.filter((m) => !m.nuzhda)];
const pamyat = new WeakMap();

function sost(world) {
  let s = pamyat.get(world);
  if (!s) { s = { pokazano: new Set(), provaly: {}, zhdyot: new Map(), vyzvano: new Set() }; pamyat.set(world, s); }
  return s;
}

const flag = (id) => `podskazka:${id}`;
export function mehanikaPokazana(world, id) {
  if (!world) return false;
  if (world.zhiteli && world.zhiteli.flags && world.zhiteli.flags[flag(id)]) return true;
  return sost(world).pokazano.has(id);
}
function otmetit(world, id) {
  sost(world).pokazano.add(id);
  if (world.zhiteli) postavitFlag(world, flag(id), true);
}

const tekstM = (m) => (byTouch() ? m.tekst.palec : m.tekst.pc);

function pokazat(world, m, { povtor = false } = {}) {
  const text = tekstM(m);
  const aktualno = !povtor && m.aktualno ? () => S.world === world && aktualnaPodskazka(m, world) : null;
  setToast(text, SEK, 'podskazka', { aktualno });
  sost(world).zhdyot.set(m.id, text);
}

/* Каждый кадр игры (src/glavnoe/kadr.js, сцена 'play'). */
export function mehanikiKadr() {
  const world = S.world;
  if (!world || !world.player || S.level.laboratoriya) return;
  const s = sost(world);
  /* Что ждало в очереди: вышло на экран — показано; выпало — снова можно. */
  if (s.zhdyot.size) {
    const st = sostoyanieStroki();
    for (const [id, text] of s.zhdyot) {
      if (st.tek && st.tek.text === text) { otmetit(world, id); s.zhdyot.delete(id); } else if (!st.zhdut.podskazki.includes(text)) s.zhdyot.delete(id);
    }
  }
  /* Ждёт подсказка по событию (книга, розыск), а нужда пришла сейчас (край
     крыши, горящая копна): та подождёт — снимаем её из очереди, не бывшую на
     экране; вызов остаётся, она придёт следом. */
  for (const [id, text] of s.zhdyot) {
    if (!PO_ID_M[id].sobytie) continue;
    if (PORYADOK.some((m) => m.nuzhda && !mehanikaPokazana(world, m.id) && !(m.needs && S.needs && S.needs.shown.has(m.needs)) && nuzhnaPodskazka(m, world)) && snyatIzOcheredi(text)) s.zhdyot.delete(id);
  }
  /* По одной: подсказка равной важности перебивает видимую (kanaly.js), и
     восемь в одном кадре стёрли бы друг друга. Чужую подсказку на экране
     тоже не перебиваем — ждём, пока строка не занята подсказкой. */
  if (s.zhdyot.size) return;
  /* И только когда строка пуста и подсказок не ждёт: видимое событие
     («СОЛОМА ЗАНЯЛАСЬ · ЗАПИСАНО В КНИГУ») — прямой ответ миру на действие,
     его не перебиваем; подсказка момента нужды подождёт пару секунд (её
     aktualno держит правду). Пока говорит рассказчик, строка пуста —
     подсказка встаёт в очередь и выходит сразу после него. */
  const st = sostoyanieStroki();
  /* Ждёт событие или видна находка — мир только что ответил на действие:
     сперва его слова («СОЛОМА ЗАНЯЛАСЬ · ЗАПИСАНО В КНИГУ»), потом совет. */
  if (st.tek || st.zhdut.podskazki.length || st.zhdut.sobytiya.length || st.nahodka) return;
  for (const m of PORYADOK) {
    if (!m.tekst || mehanikaPokazana(world, m.id)) continue;
    if (m.needs && S.needs && S.needs.shown.has(m.needs)) { otmetit(world, m.id); continue; }
    const nado = m.sobytie ? s.vyzvano.has(m.id) : nuzhnaPodskazka(m, world);
    if (nado) { pokazat(world, m); return; }
  }
}

/* Событие мира (src/glavnoe/sobytiya.js, drainEvents): понял, неудача, вызов. */
export function mehanikiSobytie(event) {
  const world = S.world;
  if (!world || !event) return;
  const s = sost(world);
  for (const m of MEHANIKI) {
    if (!m.tekst) continue;
    if (m.ponyal && m.ponyal(event)) {
      s.provaly[m.id] = 0;
      if (!mehanikaPokazana(world, m.id)) otmetit(world, m.id);
      continue;
    }
    if (m.proval && m.proval(event)) {
      s.provaly[m.id] = (s.provaly[m.id] || 0) + 1;
      if (s.provaly[m.id] >= POVTOR.provalov) {
        s.provaly[m.id] = 0;
        pokazat(world, m, { povtor: true });
      }
    }
    if (vyzyvaetSobytie(m, event)) s.vyzvano.add(m.id);
  }
}

/* Вызов не событием мира: 'zapisano-v-knigu' (первая запись в книгу). */
export function mehanikaVyzvana(imya) {
  if (!S.world) return;
  for (const m of MEHANIKI) if (m.sobytie === imya) sost(S.world).vyzvano.add(m.id);
}

/* Игрок сделал сам не событием мира (открыл книгу). */
export function mehanikaPonyata(id) {
  if (S.world && PO_ID_M[id] && !mehanikaPokazana(S.world, id)) otmetit(S.world, id);
}

/* Для проверок: что показано, что ждёт, счёт неудач. */
export function sostoyanieMehanik(world = S.world) {
  if (!world) return null;
  const s = sost(world);
  return { pokazano: MEHANIKI.filter((m) => mehanikaPokazana(world, m.id)).map((m) => m.id), zhdyot: [...s.zhdyot.keys()], provaly: { ...s.provaly } };
}
