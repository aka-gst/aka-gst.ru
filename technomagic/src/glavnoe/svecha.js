/*
 * Итог «Свечи» (11.12): каким способом уронил свечу и сколько способов
 * собрано (src/svecha-sled.js, копилка src/komnata/kollekciya.js). Была
 * безымянная карточка «ЭТАЖ СДАН · ТИХО» — третья дверь хаба ничем не
 * звала назад. Образец Hitman — исход места назван, остальные ждут.
 */
import { SPOSOBY_SVECHI, sposobSvechi, dostupnyeSvechi } from '../svecha-sled.js';
import { KOPILKA, zapomnitSposob, strokaKopilki } from '../komnata/kollekciya.js';
import { pulse } from '../pulse.js';
import { kartochkaMesta } from './hab.js';
import { S } from './sostoyanie.js';
import { showVeil } from './ekran.js';

export function itogSvechi() {
  const id = sposobSvechi(S.world);
  const vse = dostupnyeSvechi(S.world.elements);
  const kop = zapomnitSposob(typeof localStorage !== 'undefined' ? localStorage : null, 'svecha', id, vse);
  /* Только способ и секунды — ничего о человеке (свод, п.30). */
  pulse('svecha-proydena', { sposob: id || 'naprolom', sekund: Math.round(S.world.time), popytka: S.attempts, rang: (S.result && S.result.rank) || '' });
  showVeil(kartochkaMesta({
    tone: 'clear',
    kicker: 'СВЕЧА УПАЛА',
    title: id ? SPOSOBY_SVECHI[id] : 'САМА УПАЛА',
    text: 'Ветер, огонь, земля и сами бочки — у свечи не одна опора.',
    stats: (KOPILKA.on ? `<span>${strokaKopilki(kop, vse.length)}</span>` : '')
      + `<span>ВРЕМЯ ${Math.floor(S.world.time / 60)}:${String(Math.floor(S.world.time % 60)).padStart(2, '0')}</span>`
      + `<span>ПОПЫТОК ${S.attempts}</span>`,
    action: 'ЕЩЁ РАЗ',
    second: 'СТАРЫЕ ЭТАЖИ',
  }));
}
