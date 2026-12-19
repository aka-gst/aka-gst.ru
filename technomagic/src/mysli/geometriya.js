/*
 * МЫСЛИ — ГЕОМЕТРИЯ КАРТЫ для проверки (этап 10, 27.10): пузыри не налегают
 * друг на друга и подписи, линия связи не режет чужой пузырь. Зовёт
 * tests/mysli.mjs; в игре не нужна.
 */

import { MESTA, NITI_KARTY, PODVAL, R, HOLST } from './raskladka.js';

const ZAZOR = 6;

/* Все круги карты: улики, вопросы нитей, подвал. Подпись под кругом — часть его места. */
export function krugi() {
  const out = Object.entries(MESTA).map(([id, m]) => ({ id, x: m.x, y: m.y, r: R.ulika, niz: 22 }));
  for (const [nit, n] of Object.entries(NITI_KARTY)) out.push({ id: `nit:${nit}`, x: n.x, y: n.y, r: R.nit, niz: 42 });
  out.push({ id: 'podval', x: PODVAL.x, y: PODVAL.y, r: R.podval, niz: 24 });
  return out;
}

function doOtrezka(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/* Беды раскладки списком строк: пусто — всё в порядке. svyazi — пары id. */
export function bedyRaskladki(svyazi, kr = krugi()) {
  const bedy = [];
  for (let i = 0; i < kr.length; i += 1) {
    const a = kr[i];
    if (a.x - a.r < 0 || a.x + a.r > HOLST.w || a.y - a.r < 0 || a.y + a.r + a.niz > HOLST.h) bedy.push(`${a.id}: за краем холста`);
    for (let j = i + 1; j < kr.length; j += 1) {
      const b = kr[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + ZAZOR + Math.min(a.niz, b.niz)) bedy.push(`${a.id} и ${b.id}: налегают`);
    }
  }
  const po = Object.fromEntries(kr.map((k) => [k.id, k]));
  const linii = [...svyazi.map(([a, b]) => [po[a], po[b]]),
    ...Object.keys(NITI_KARTY).map((n) => [po[`nit:${n}`], po.podval])];
  for (const [a, b] of linii) {
    if (!a || !b) continue;
    for (const k of kr) {
      if (k === a || k === b) continue;
      if (doOtrezka(k.x, k.y, a.x, a.y, b.x, b.y) < k.r + ZAZOR) bedy.push(`линия ${a.id}–${b.id} режет ${k.id}`);
    }
  }
  return bedy;
}
