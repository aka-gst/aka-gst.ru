/*
 * АВТОЖУРНАЛ ПАРТИИ (07.12): партия Сергея 07.12 не оставила журнала — он писался
 * только при уходе «НА САЙТ». Теперь игра на локальном адресе сама шлёт срезы
 * раз в 2 с (пакетом раз в 10 с и при уходе со страницы) в serve.py, а тот
 * пишет ~/Downloads/technomagic-zhurnal-*.jsonl и _SUMMARY.txt (образец —
 * NOXI, noxi_logger_server.py). Срез: место, сцена, клетка, сколько стихий и
 * рук, какие события мира были. Ничего о человеке. На сайте молчит (не
 * локальный адрес), сбой сети глохнет молча — кадр не роняет.
 */
import { S } from './sostoyanie.js';

const LOKALNO = typeof location !== 'undefined' && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const SESSIYA = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const SHAG = 2;
const PAKET = 10;
let ochered = [];
let schet = {};
let posled = 0;
let otpravleno = 0;

/* События мира кадра (до drainEvents): сколько раз что было. */
export function zhurnalSobytiya(events) {
  if (!LOKALNO || !events) return;
  for (const e of events) if (e && e.type) schet[e.type] = (schet[e.type] || 0) + 1;
}

/* Каждый кадр: срез раз в SHAG секунд, пакет — раз в PAKET. */
export function zhurnalKadr() {
  if (!LOKALNO || !S.world || !S.level) return;
  const t = performance.now() / 1000;
  if (t - posled < SHAG) return;
  const dt = posled ? +(t - posled).toFixed(1) : SHAG;
  posled = t;
  const p = S.world.player || {};
  ochered.push({
    t: Math.round(t),
    dt,
    adres: location.pathname.replace(/^.*\//, '') + location.search,
    mesto: S.level.title || '?',
    scena: S.scene,
    x: Math.floor((p.x || 0) / 32),
    y: Math.floor((p.y || 0) / 32),
    stihii: (S.world.elements || []).length,
    v_ruke: (p.stack || []).length,
    zhiv: p.alive !== false,
    sobytiya: schet,
  });
  schet = {};
  if (t - otpravleno >= PAKET) otpravit(false);
}

function otpravit(uhod) {
  if (!ochered.length) return;
  otpravleno = performance.now() / 1000;
  const body = JSON.stringify({ sessiya: SESSIYA, srezy: ochered });
  ochered = [];
  try {
    if (uhod && navigator.sendBeacon) navigator.sendBeacon('/__zhurnal', new Blob([body], { type: 'application/json' }));
    else fetch('/__zhurnal', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  } catch { /* журнал не мешает игре */ }
}

if (LOKALNO && typeof addEventListener !== 'undefined') addEventListener('pagehide', () => otpravit(true));
