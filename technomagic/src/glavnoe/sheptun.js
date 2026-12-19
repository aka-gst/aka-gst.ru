/*
 * ШЕПТУН НА ЭКРАНЕ (этап 7, 27.10). Мир решает (src/sheptun/), экран только
 * говорит — по местам docs/INTERFEYS-PRAVILA.md, как у вора (src/glavnoe/vor.js):
 *
 *   ПУСК       подпись под ногами героя (там же, где «ГОВОРИТЬ (F)» и
 *              подпись вора): что сделает ПУСК сейчас — «ПУСК — ЗАХВАТИТЬ
 *              СТРАЖА», «ПУСК — ПРИКОРМИТЬ СОБАКУ». В чужом теле — «В ЧУЖОМ
 *              ТЕЛЕ · 12 С · Q — ОТПУСТИТЬ» или «ПУСК — ОТКРЫТЬ ВОРОТА».
 *   СТРОКА     в блоке слева сверху, первой: «В ЧУЖОМ ТЕЛЕ: СТРАЖ 12 С · »
 *              (как карман вора: счёт секунд важнее).
 *   ОТВЕТЫ     на нажатие и события — нижней строкой, каналы otvet и
 *              sobytie (захватил, далеко, воля сильнее, связь порвалась,
 *              кормишь, собака твоя, письмо у тебя).
 */

import { S } from './sostoyanie.js';
import { setToast, byTouch } from './ekran.js';
import { chtoSdelaetSheptun } from '../sheptun/zahvat.js';
import { slovoSh } from '../sheptun/slova.js';
import { SOBAKA } from '../sheptun/zveri.js';

const KOGO = { strazh: 'СТРАЖА', zhitel: 'ЖИТЕЛЯ', krysa: 'КРЫСУ' };
const KTO = { strazh: 'СТРАЖ', zhitel: 'ЖИТЕЛЬ', krysa: 'КРЫСА' };
/* «Q» на телефоне не нажать — там кнопка СБРОС. */
const otpustit = () => slovoSh(byTouch() ? 'ekran.otpustit.palec' : 'ekran.otpustit');

/* Начало строки блока слева сверху: «В ЧУЖОМ ТЕЛЕ: СТРАЖ 12 С · » или ''. */
export function zahvatStroka(world) {
  const z = world && world.zahvat;
  if (!z) return '';
  return `${slovoSh('ekran.vtele')}: ${KTO[z.vid] || ''} ${Math.max(0, Math.ceil(z.t))} С · `;
}

/* Подпись под ногами: что сделает ПУСК шептуна (или null). */
export function podpisSheptuna(world) {
  /* В хабе ПУСК шептуна не перехватывает (src/mir/igrok.js) — и подписи нет. */
  if (!world || world.hab || !world.player || !world.player.alive) return null;
  const p = world.player;
  const c = chtoSdelaetSheptun(world, p.pricel ? { aimPoint: p.pricel } : { aimAngle: p.angle || 0 });
  if (!c) return null;
  if (c.chto === 'vorota') return { id: null, vor: true, text: slovoSh('ekran.pusk.vorota') };
  /* Подпись короткая: на телефоне шире экрана не встаёт (кадр 27.10, 390 точек);
     как отпустить — говорит нижняя строка в миг захвата. */
  if (c.chto === 'skazat') return { id: null, vor: true, text: `${slovoSh('ekran.pusk.skazat')} · ${Math.max(0, Math.ceil(c.t))} С` };
  if (c.chto === 'telo') return { id: null, vor: true, text: `${slovoSh('ekran.vtele')} · ${Math.max(0, Math.ceil(c.t))} С` };
  if (c.chto === 'kormit') return { id: null, vor: true, text: slovoSh('ekran.pusk.kormit') };
  return { id: null, vor: true, text: `${slovoSh('ekran.pusk.zahvat')} ${KOGO[c.vid] || ''}`.trim() };
}

/* Кадр деревни (src/glavnoe/derevnya.js): события шептуна → слова. */
export function sheptunKadr() {
  const w = S.world;
  if (!w) return;
  for (const e of w.events) {
    if (e.type === 'zahvat') {
      setToast(`${slovoSh('ekran.zahvatil')} ${KOGO[e.vid] || ''} · ${e.dlit} С · ${otpustit()}`, 2.4, 'otvet');
    } else if (e.type === 'zahvat-otkaz') {
      setToast(slovoSh(e.pochemu === 'silnee' ? 'ekran.silnee' : 'ekran.daleko'), 1.6, 'otvet');
    } else if (e.type === 'zahvat-konec') {
      const k = e.pochemu === 'telo-geroya' || e.pochemu === 'geroy' ? 'ekran.telo' : e.pochemu === 'povodok' ? 'ekran.povodok' : 'ekran.otpustil';
      setToast(slovoSh(k), 1.8, e.pochemu === 'sam' || e.pochemu === 'srok' ? 'otvet' : 'sobytie');
    } else if (e.type === 'sobaka' && e.chto === 'kormit') {
      setToast(`${slovoSh('ekran.kormish')} · ${SOBAKA.priruchit} С`, 2.4, 'otvet');
    } else if (e.type === 'sobaka' && e.chto === 'priruchena') {
      setToast(slovoSh('ekran.sobaka.tvoya'), 2.4, 'sobytie');
    } else if (e.type === 'sobaka' && e.chto === 'ushla') {
      setToast(slovoSh('ekran.sobaka.ushla'), 2.4, 'sobytie');
    } else if (e.type === 'pismo' && e.chto === 'u-geroya') {
      setToast(slovoSh('ekran.pismo'), 2.4, 'sobytie');
    }
  }
}
