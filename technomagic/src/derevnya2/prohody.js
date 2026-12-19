/*
 * ДЕРЕВНЯ v2 — прохождения и память (шлифовка к показу 13.10, п.4: «экран
 * итога и второе прохождение — как в v1, память под своим ключом»).
 *
 * Устройство v1 (src/derevnya/prohody.js) — то же: прохождение N — N рук
 * (камень даёт ещё одну, с 3-го камней нет), память копит главные пути и
 * любимые стихии; стража с начала в снаряжении против любимых стихий
 * (level.gotovy, src/mir/stoikost.js). Хранится под ключами этажа
 * 'derevnya2' (KLYUCHI в src/derevnya/prohody.js) — память v1 не трогается.
 *
 * Главные пути v2 — как вошёл в башню (level.vhodyBashni, src/derevnya/
 * sled.js): тихо — погреб, громко — машинный зал. ЧЕГО ЕЩЁ НЕТ: в v1 память
 * пути закрывает его (ставня, клетка щитка, бочка у моста); в v2 путь
 * только запоминается и называется на экране итога, карта им не меняется —
 * какие закрытия в v2, решает Сергей.
 */

import { STACK_LIMIT } from '../vendor/khimiya@1.4.1/magic.js';
import { vUroven } from '../redaktor/model.js';
import { rukDlya, chitatPamyat, hranilishche } from '../derevnya/prohody.js';
import { DEREVNYA2, sobratDerevnyu2, pravilaDerevni2 } from './uroven.js';
import { primenitProshloe, klyuchProshlogo, SARAY } from './proshloe.js';
import { kvestyEtazha } from '../kvesty/dannye.js';
import { temyProshlogo } from './prizrak-vydumka.js';
import { VOR2 } from './vor.js';
import { primenitMesta, mestaDlya, plombyMest } from './novye-mesta.js';

export const ETAZH2 = 'derevnya2';
export const GLAVNYE2 = ['tiho', 'gromko'];
export const PUTI2 = {
  tiho: 'ТИХО: ЧЕРЕЗ ПОГРЕБ',
  gromko: 'ГРОМКО: ЧЕРЕЗ МАШИННЫЙ ЗАЛ',
};
export const PUT_SLOVAMI2 = {
  tiho: 'ты вошёл в башню тихо, через погреб',
  gromko: 'ты вошёл в башню громко, через машинный зал',
};
export const neizvestnye2 = (pamyat) => GLAVNYE2.filter((p) => !(pamyat && pamyat.puti || []).includes(p));

const urovni = new Map();

/*
 * Уровень v2 для прохождения и памяти. Первое без памяти — ровно DEREVNYA2.
 * Вариант строится один раз и помнится: снимки сохранений ссылаются в
 * уровень (src/derevnya/sohranenie.js, poryadok).
 */
export function derevnya2Dlya(prohod = 1, pamyat = null) {
  const n = Math.max(1, prohod | 0);
  const puti = GLAVNYE2.filter((p) => pamyat && pamyat.puti && pamyat.puti.includes(p));
  const stihii = [...new Set((pamyat && pamyat.stihii) || [])].sort();
  /* Прошлое на карте (src/derevnya2/proshloe.js): события прошлых
     прохождений — настоящих и придуманных. Старая память без истории —
     её пути как записи. */
  const istoriya = (pamyat && Array.isArray(pamyat.istoriya) && pamyat.istoriya.length)
    ? pamyat.istoriya : puti.map((put) => ({ put }));
  const proshloe = klyuchProshlogo(istoriya);
  /* Прошлые «я» (этап 14, src/derevnya2/prizrak.js): призраки прошлых
     прохождений — разобранные записи (src/derevnya2/prizrak-vydumka.js,
     prizrakiDlya); их кладёт тот, у кого есть хранилище (меню, итог,
     загрузка). В ключ — хеш записи и выбор банки. */
  const prizraki = (pamyat && Array.isArray(pamyat.prizraki)) ? pamyat.prizraki.filter((p) => p && p.zapis) : [];
  const pid = prizraki.map((p) => `${p.k}:${p.zapis.hesh}:${p.banka || ''}`).join(',');
  if (n === 1 && !puti.length && !stihii.length && !proshloe && !pid) return DEREVNYA2;
  const id = `${n}|${puti.join(',')}|${stihii.join(',')}|${proshloe}|${pid}`;
  if (urovni.has(id)) return urovni.get(id);
  const st = sobratDerevnyu2();
  const sledy = primenitProshloe(st, istoriya);
  /* Новые места на прохождение (этап 6, ч.2): изба опустела со 2-го,
     запасные банки в выработке на 3-м. */
  primenitMesta(st, n);
  const level = pravilaDerevni2(vUroven(st));
  level.proshloe = sledy;
  /* Пепелище сарая рисуется не срубом, а обгорелыми стойками, углями и
     копотью (src/view3d/scena/khimiya.js, pepelishche). */
  if (sledy.sledy.includes('sgorel-saray')) level.pepelishche = SARAY;
  level.stack = rukDlya(n);
  level.prohod = n;
  level.kvesty = kvestyEtazha(ETAZH2, n);
  level.pamyat = { puti, stihii, istoriya };
  level.prizraki = prizraki;
  level.proshloeTemy = temyProshlogo(n, prizraki);
  level.gotovy = stihii;
  level.mesta2 = mestaDlya(n, sledy.sledy);
  level.plomby = [...VOR2.plomby, ...plombyMest(n)];
  if (n >= STACK_LIMIT) level.kamni = [];
  urovni.set(id, level);
  return level;
}

/* С какого уровня v2 начинается игра в этом браузере. */
export function derevnya2IzPamyati(store = hranilishche()) {
  const p = chitatPamyat(store, ETAZH2);
  return derevnya2Dlya(p.prohod, p);
}
