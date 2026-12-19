// Рентген механизма в три ступени — из QueQuest (aka-gst/QueQuest@6ebbc84):
// ступень по прогрессу — src/game/locks/rewards.js xrayTier, что видно на каждой
// ступени — src/game/locks/overlay.js drawSvg. Перенесено на сессии семейств этого
// модуля (lock-core.js). Механизм выдуманный, не инструкция к настоящим замкам.
//
//   0 ЗВУК    — только звук и дрожь инструмента: устройство не показано;
//   1 КОНТУР  — посаженные детали, ход «k из N», ошибки, деталь на ложном пазу;
//   2 ГЛУБИНА — всё из контура и ещё полоса натяжения, в которой садится
//               следующая деталь (у семейств без натяжения полосы нет — null).
//
// Пороги ступеней — прокладка игры (у QueQuest: первый открытый замок → контур,
// четвёртый → глубина), поэтому передаются явно; без них — громкая ошибка, а не
// тихий ноль (свод п.7р).
import { LEVELS } from './lock-core.js';
import { FALSE_SET_WORKING_BAND_V84 } from './false-set-v84.js';

const freeze = Object.freeze;

export const XRAY_TIERS = freeze([
  freeze({ tier: 0, name: 'ЗВУК', label: 'РЕНТГЕН НЕДОСТУПЕН · ТОЛЬКО ЗВУК И ДРОЖЬ' }),
  freeze({ tier: 1, name: 'КОНТУР', label: 'РЕНТГЕН · КОНТУР' }),
  freeze({ tier: 2, name: 'ГЛУБИНА', label: 'РЕНТГЕН · ГЛУБИНА' }),
]);

// Ступень по прогрессу. contourTool / depthTool — инструмент игры, сразу дающий
// ступень (у QueQuest: AR-шлем → контур, телефон и выше → глубина); opened — сколько
// замков игрок уже открыл; thresholds = { contour, depth } — сколько открыть для ступени.
export function xrayTier({ contourTool = false, depthTool = false, opened = 0 } = {}, thresholds) {
  const { contour, depth } = thresholds ?? {};
  if (!Number.isFinite(contour) || !Number.isFinite(depth) || contour < 0 || depth < contour)
    throw new TypeError('xrayTier: нужны пороги игры { contour, depth }, depth ≥ contour ≥ 0');
  const n = Number(opened) || 0;
  if (depthTool || n >= depth) return 2;
  if (contourTool || n >= contour) return 1;
  return 0;
}

const total = (level) => (level.code || level.order || level.pins || level.wafers || level.nodes || level.gears || level.tiles || level.beats || []).length;

function tensionBand(s, level) {
  if (s.family === 'pin' && Array.isArray(level.tension)) return freeze({ min: level.tension[0], max: level.tension[1] });
  if (s.family === 'falsepin') return freeze({ min: FALSE_SET_WORKING_BAND_V84[0], max: FALSE_SET_WORKING_BAND_V84[1] });
  return null;
}

// Что показать на ступени tier для сессии s (из makeSession/begin). Чистая функция:
// игра рисует по ответу, сама сессия не меняется.
export function xrayView(s, tier) {
  if (!XRAY_TIERS[tier] || !Number.isInteger(tier)) throw new RangeError(`xrayView: ступень ${tier} — бывает 0, 1 или 2`);
  const level = LEVELS[s?.levelIndex];
  if (!level || s.family !== level.family) throw new TypeError('xrayView: это не сессия модуля zamki (makeSession)');
  const { name, label } = XRAY_TIERS[tier];
  const view = { tier, name, label, contour: null, depth: null };
  if (tier >= 1) {
    const n = total(level);
    view.contour = freeze({
      fixed: freeze([...(s.fixed || [])]),
      progress: s.progress,
      total: n,
      next: s.finished ? null : Math.min(s.progress + 1, n),
      misses: s.misses,
      jammed: Number.isInteger(s.jammedIndex) && s.jammedIndex >= 0 ? s.jammedIndex : null,
    });
  }
  if (tier >= 2) view.depth = freeze({ band: s.finished ? null : tensionBand(s, level) });
  return freeze(view);
}
