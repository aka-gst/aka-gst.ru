/*
 * ВОР И ЗВАНИЕ НА ЭКРАНЕ (этап 7, 27.10). Мир решает (src/vor/, src/navyki/
 * zvanie.js), экран только говорит — по местам docs/INTERFEYS-PRAVILA.md:
 *
 *   ЗВАНИЕ     сцена одной строкой: житель говорит над головой (реплика), в
 *              нижней строке — «ДЕРЕВНЯ ЗОВЁТ ТЕБЯ ВОРОМ» и, у вора, как
 *              пользоваться глаголом. Знак звания — в знаке статуса у шкалы
 *              («ЧИСТ · ВОР», src/glavnoe/status-geroya.js), окна статов нет.
 *   КАРМАН     строка в блоке слева сверху, где «В РУКАХ» (hud.js), первой:
 *              «КАРМАН: ОГОНЬ 14 С · ПРОХОЖДЕНИЕ 1 …» (строка обрезается справа).
 *              Ответы на нажатие — нижней строкой, каналом otvet.
 *   ПУСК       подпись под ногами героя (там же, где «ГОВОРИТЬ (F)»): что
 *              сделает ПУСК сейчас — «ПУСК — ВТЯНУТЬ ОГОНЬ», «ПУСК — ОТДАТЬ
 *              ТОК», «ПУСК — ОТМЫЧКА, НЕ СПЕША». Только когда очередь пуста и
 *              рядом с героем не с кем говорить (разговор важнее).
 */

import { S } from './sostoyanie.js';
import { setToast } from './ekran.js';
import { speak } from '../vospriyatie/tolchok.js';
import { ZVANIYA, zvanieGeroya } from '../navyki/zvanie.js';
import { IMYA_SOSTOYANIYA, chtoSdelaetPusk, parametry } from '../vor/karman.js';
import { slovo } from '../vor/slova.js';
import { slovoSh } from '../sheptun/slova.js';
import { slovoVoina } from '../voin/slova.js';
import { veshchPodRukoy } from '../voin/brosok.js';

const imya = (st) => IMYA_SOSTOYANIYA[st] || String(st || '').toUpperCase();
/* После глагола — винительный: «ВТЯНУТЬ ВОДУ» (приёмка 04.12: было «ВОДА»). */
const imyaV = (st) => (st === 'voda' ? 'ВОДУ' : imya(st));

/* Начало строки блока слева сверху: «КАРМАН: ОГОНЬ 14 С · » или ''. Что
   сделает ПУСК, говорит подпись под ногами — здесь не повторяется. */
export function karmanStroka(world) {
  const k = world && world.player && world.player.vorKarman;
  if (!k) return '';
  return `${slovo('ekran.karman')}: ${imya(k.st)} ${Math.max(0, Math.ceil(k.t))} С · `;
}

/* Хвост знака статуса: « · ВОР» или ''. */
export function znakZvaniya(world) {
  const z = zvanieGeroya(world);
  return z ? ` · ${ZVANIYA[z].slovo}` : '';
}

/* Подпись под ногами: что сделает ПУСК (или null). */
export function podpisVora(world) {
  /* Лёгкая вещь под рукой — ПУСК её поднимет (src/mir/igrok.js): подпись о том
     же, а не «ВТЯНУТЬ ОГОНЬ» у горящего ящика (Fable 29.11). */
  const c = chtoSdelaetPusk(world);
  const v = !(world.player && (world.player.ruki || (world.player.stack && world.player.stack.length))) && veshchPodRukoy(world, Boolean(c));
  if (v) return { id: null, vor: true, text: `${slovoVoina('ekran.podnyat')} ${v.imya}` };
  if (!c) return null;
  if (c.chto === 'otdat') return { id: null, vor: true, text: `${slovo('ekran.pusk.otdat')} ${imyaV(c.st)}` };
  if (c.chto === 'otmychka') return { id: null, vor: true, text: slovo('ekran.pusk.otmychka') };
  return { id: null, vor: true, text: `${slovo('ekran.pusk.vtyanut')} ${imyaV(c.st)}` };
}

/* Кадр деревни (src/glavnoe/derevnya.js): события вора и звания → слова. */
export function vorKadr() {
  const w = S.world;
  if (!w) return;
  for (const e of w.events) {
    if (e.type === 'zvanie') {
      const z = ZVANIYA[e.zvanie];
      const civ = e.kto ? (w.civilians || []).find((c) => c.resident && c.resident.id === e.kto) : null;
      if (civ) speak(w, civ, slovo(`zvanie.${e.zvanie}`), 'resident', 'zvanie');
      const hvost = e.zvanie === 'vor' ? `. ${slovo('ekran.glagol.vor')}` : e.zvanie === 'shepot' ? `. ${slovoSh('ekran.glagol.shepot')}` : '';
      setToast(`${slovo('ekran.zovyot')} ${z.zovyot}${hvost}`, 5, 'zapiska');
    } else if (e.type === 'vor-vtyanul') {
      const P = parametry(e.sila);
      setToast(`${slovo('ekran.vtyanul')} ${imya(e.st)} · ${slovo('ekran.derzhitsya')} ${P ? P.derzhit : '?'} С · ${slovo('ekran.pusk.otdat')}`, 2.4, 'otvet');
    } else if (e.type === 'vor-otdal') {
      setToast(`${slovo('ekran.otdal')} ${imya(e.st)}`, 1.4, 'otvet');
    } else if (e.type === 'vor-pogaslo') {
      setToast(`${imya(e.st)} ${slovo('ekran.pogaslo')}`, 2, 'sobytie');
    } else if (e.type === 'otmychka' && e.speshka) {
      setToast(slovo('ekran.otmychka.speshka'), 1.2, 'otvet');
    } else if (e.type === 'otmychka') {
      setToast(`${e.progress}/${e.iz}`, 0.8, 'otvet');
    } else if (e.type === 'plomba') {
      setToast(slovo(e.chisto ? 'ekran.plomba.chisto' : 'ekran.plomba.sorvana'), 2.4, 'otvet');
    } else if (e.type === 'plomba-hrupkaya') {
      setToast(slovo('ekran.plomba.hrupkaya'), 2.4, 'sobytie');
    } else if (e.type === 'plomba-zamechena') {
      setToast(slovo('ekran.plomba.zamechena'), 2.4, 'sobytie');
    } else if (e.type === 'fonar' && e.kak !== 'zazhzhen') {
      setToast(slovo('ekran.fonar.temno'), 2, 'sobytie');
    }
  }
}
