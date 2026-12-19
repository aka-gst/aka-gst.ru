/*
 * ТЕХНОМАГИЯ — обвязка «Двора алхимика» (`?dvor`, 06.10): подсказки в
 * момент нужды и реплики жителя (src/nuzhda-dvor.js) и экран итога —
 * каким способом прошёл и сколько способов ещё есть (src/dvor-sled.js).
 * На других этажах модуль ничего не делает.
 */

import { createDvorNeeds, nuzhdaDvora } from '../nuzhda-dvor.js';
import { SPOSOBY, sposobDvora, ostalosSposobov } from '../dvor-sled.js';
import { pulse } from '../pulse.js';
import { kartochkaMesta } from './hab.js';
import { KOPILKA, zapomnitSposob, strokaKopilki } from '../komnata/kollekciya.js';
import { vyzovDnya, vypolnen } from '../komnata/vyzov.js';
import { itogKomnaty } from '../komnata/schyot.js';
import { S } from './sostoyanie.js';
import { setToast, showVeil } from './ekran.js';

let needs = null;
let dlyaMira = null;
let proshlo = 0;

function kadr(t) {
  const dt = proshlo ? Math.min(0.1, (t - proshlo) / 1000) : 0;
  proshlo = t;
  if (S.level && S.level.dvor && S.world && S.scene === 'play') {
    if (dlyaMira !== S.world) { dlyaMira = S.world; needs = createDvorNeeds(); }
    const r = nuzhdaDvora(needs, S.world, dt);
    if (r) setToast(r.text, r.key.startsWith('zhitel') ? 3.8 : 3.4, 'podskazka');
  }
  requestAnimationFrame(kadr);
}
if (typeof requestAnimationFrame === 'function') requestAnimationFrame(kadr);

const skolko = (n) => (n === 1 ? 'СПОСОБ' : n >= 2 && n <= 4 ? 'СПОСОБА' : 'СПОСОБОВ');

/* Экран итога двора. Зовёт clearScreen (etazh.js) на этаже с флагом dvor. */
export function itogDvora() {
  const id = sposobDvora(S.world);
  const eshche = ostalosSposobov(S.world).filter((s) => s !== id);
  /* Вызов дня (тот же, что у Сторожки, src/komnata/vyzov.js): одно условие на
     всех в этот день — повод вернуться завтра. Слова — про кристалл. */
  const vyzov = vyzovDnya();
  const vyzovEst = vypolnen(vyzov, itogKomnaty(S.world), S.world);
  const vyzovTekst = vyzov.tekst.replace('БАНКУ', 'КРИСТАЛЛ');
  const kop = zapomnitSposob(typeof localStorage !== 'undefined' ? localStorage : null, 'dvor', id, Object.keys(SPOSOBY));
  /* Только какой способ и сколько секунд — ничего о человеке (свод, п.30). */
  pulse('dvor-proyden', { sposob: id || 'naprolom', sekund: Math.round(S.world.time), popytka: S.attempts, rang: (S.result && S.result.rank) || '', vyzov: vyzovDnya().id });
  showVeil(kartochkaMesta({
    tone: 'clear',
    kicker: 'КРИСТАЛЛ У ТЕБЯ',
    title: id ? SPOSOBY[id] : 'НАПРОЛОМ',
    /* Копилка (stats) уже говорит, сколько не найдено — счёт партии не дублируем. */
    text: KOPILKA.on ? 'Огонь, вода, ток, ветер и сам двор — каждый способ своя цепочка.' : eshche.length
      ? `Есть ещё ${eshche.length} ${skolko(eshche.length)} пройти этот двор. Огонь, вода, ток, ветер и сам двор — каждый способ своя цепочка.`
      : 'Ты испробовал все способы этого двора.',
    stats: `<span>ВЫЗОВ ДНЯ ${vyzovEst ? 'ВЫПОЛНЕН' : 'НЕ ВЫПОЛНЕН'}: ${vyzovTekst}</span>` + (KOPILKA.on ? `<span>${strokaKopilki(kop, Object.keys(SPOSOBY).length)}</span>` : '') + `<span>ВРЕМЯ ${Math.floor(S.world.time / 60)}:${String(Math.floor(S.world.time % 60)).padStart(2, '0')}</span>`
      + `<span>ПОПЫТОК ${S.attempts}</span>`,
    action: 'ЕЩЁ РАЗ',
    second: 'СТАРЫЕ ЭТАЖИ',
  }));
}
