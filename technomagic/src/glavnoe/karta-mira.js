/*
 * КАРТА (отзыв Сергея 22.10, п.16: «нужна карта»). Клавиша M или кнопка
 * КАРТА (телефон) — поверх поля карта этажа: контуры домов, дороги, мосты,
 * вода и обрыв, деревья и плетни, где герой и куда идти.
 *
 * Чего на карте НЕТ — жителей и стражи: карта рисуется только из клеток
 * этажа, тела она не читает (скрытность остаётся игрой глаз, а не радара).
 * Проверка — tests/ui-karta.mjs (контроль: KARTA.telaPoKarte = true —
 * стража на карте, проверка краснеет).
 *
 * Дёшево: подложка (клетки) рисуется в 2D-холст ОДИН раз при открытии;
 * каждый кадр, пока карта открыта, перерисовывается только верхний холст
 * меток — герой и цель (две фигурки). Игра при открытой карте идёт:
 * карта — окно, а не пауза, и метка героя едет вместе с ним.
 *
 * Только этажи деревни (level.derevnya): там она нужна и там проверена.
 */

import { KARTA, risovatFon, risovatMetki, razvedat, risovatPodpisi } from '../karta-ris.js';
import { S } from './sostoyanie.js';

export { KARTA, KARTA_SCHET, vidKletki, CVETA, risovatFon, risovatMetki, celiKarty } from '../karta-ris.js';

/* =========================================================
   НА ЭКРАНЕ
   =========================================================
   Большая карта — окно по M или кнопке КАРТА. Мини-карта (деревня v2,
   ответ Сергея 22.10: «нужна ещё мини-карта всегда на экране») — в левом
   нижнем углу над СТОП, на месте кнопки КАРТА: она и есть кнопка, тап или
   клик открывает большую. Подложка мини-карты — та же risovatFon, один раз
   на этаж; каждый кадр — только метки (KARTA_SCHET). */

let box = null;
let fon = null;
let metki = null;
let knopka = null;
let mini = null;
let miniFon = null;
let miniMetki = null;
let mirFona = null;
let mirMini = null;
let vremya = 0;
let novoe = 0;
let zhdat = 0;

function najti() {
  if (box) return true;
  box = document.getElementById('karta');
  fon = document.getElementById('kartaFon');
  metki = document.getElementById('kartaMetki');
  knopka = document.getElementById('kartaOpen');
  mini = document.getElementById('miniKarta');
  miniFon = document.getElementById('miniKartaFon');
  miniMetki = document.getElementById('miniKartaMetki');
  return Boolean(box && fon && metki);
}

export function kartaEst() {
  return Boolean(S.level && S.level.derevnya && S.world && S.world.tiles);
}

/* Мини-карта — только во второй деревне (там карта большая и нужна всегда). */
/* В хабе её нет (Сергей 07.12: «миникарта говно, нахера мне сразу видеть всё?»):
   деревню открывают ногами, большая карта по M — с туманом войны. */
export function miniEst() {
  return kartaEst() && Boolean(S.level.derevnya2) && !S.world.hab;
}

export function pokazatKartu() {
  if (!najti() || !kartaEst()) return;
  const w = S.world;
  const k = KARTA.kletka;
  for (const c of [fon, metki]) { c.width = w.w * k; c.height = w.h * k; }
  const ctx = fon.getContext('2d');
  risovatFon(ctx, w, k);
  risovatPodpisi(ctx, w, k);
  mirFona = w;
  box.hidden = false;
  S.kartaVisible = true;
}

export function spryatatKartu() {
  if (!najti()) return;
  box.hidden = true;
  S.kartaVisible = false;
}

export function pereklyuchitKartu() {
  if (S.kartaVisible) spryatatKartu();
  else pokazatKartu();
}

function miniPodlozhka(w) {
  const k = KARTA.miniKletka;
  for (const c of [miniFon, miniMetki]) { c.width = w.w * k; c.height = w.h * k; }
  risovatFon(miniFon.getContext('2d'), w, k);
  mirMini = w;
}

/* Каждый кадр: кнопка/мини-карта видны там, где карта есть; метки. */
export function kartaKadr(dt = 0) {
  if (!najti()) return;
  const est = kartaEst() && (S.scene === 'play' || S.scene === 'pause');
  const estMini = est && miniEst() && Boolean(mini && miniFon && miniMetki);
  if (knopka) { const nado = est && !estMini; if (knopka.hidden === nado) knopka.hidden = !nado; }
  if (mini && mini.hidden === estMini) mini.hidden = !estMini;
  vremya += dt;
  /* Туман войны: герой открывает круг вокруг себя; подложки рисуются
     заново, только когда открылось новое, и не чаще 4 раз в секунду. */
  if (est) {
    novoe += razvedat(S.world);
    zhdat -= dt;
    if (novoe && zhdat <= 0) {
      novoe = 0;
      zhdat = 0.25;
      if (estMini) miniPodlozhka(S.world);
      if (S.kartaVisible) pokazatKartu();
    }
  }
  if (estMini) {
    /* Этаж сменился (заново, следующее прохождение) — подложка заново. */
    if (mirMini !== S.world) miniPodlozhka(S.world);
    risovatMetki(miniMetki.getContext('2d'), S.world, KARTA.miniKletka, vremya, KARTA.miniMetka);
  }
  if (!S.kartaVisible) return;
  if (!est) { spryatatKartu(); return; }
  if (mirFona !== S.world) { pokazatKartu(); }
  risovatMetki(metki.getContext('2d'), S.world, KARTA.kletka, vremya);
}
