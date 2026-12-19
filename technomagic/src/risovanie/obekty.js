/*
 * ТЕХНОМАГИЯ — отрисовка. Объекты мира (src/obekty/) в плоском виде:
 * кружок или прямоугольник на их настоящих x, y с подписью. Высота z
 * показана сдвигом вверх над тенью — свеча на бочке висит над её кругом,
 * упавшая лежит на полу. Свеча с огнём — жёлтый язычок на фитиле.
 *
 * Вид «запасной» (основной для ?svecha — объём, src/view3d/scena/obekty.js):
 * здесь только чтобы предмет было видно и понятно, что он такое.
 */

import { VIDY, tochkaOgnya } from '../obekty/obekt.js';

const CVET = { bochka: '#7a4f2a', yashchik: '#8a6236', seno: '#c9a54a', svecha: '#e7dcc4', koster: '#4a3a2c' };
/* Сколько экранных точек вверх на точку высоты: не изометрия, а намёк. */
const PODYOM = 0.6;

function ogonyok(g, x, y) {
  g.save();
  g.fillStyle = '#ffb347';
  g.shadowColor = '#ff7a2a';
  g.shadowBlur = 12;
  g.beginPath();
  g.ellipse(x, y - 3, 2.5, 5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawObekty(g, world) {
  if (!world.obekty || !world.obekty.length) return;
  /* Снизу вверх: то, что стоит на другом, рисуется поверх опоры. */
  const order = [...world.obekty].filter((o) => o.zhiv).sort((a, b) => a.z - b.z || a.id - b.id);
  for (const o of order) {
    const lift = o.z * PODYOM;
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath();
    if (o.forma === 'krug') g.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    else g.rect(o.x - o.hw, o.y - o.hh, o.hw * 2, o.hh * 2);
    g.fill();

    const x = o.x, y = o.y - lift;
    g.fillStyle = CVET[o.vid] || '#999';
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = 1;
    if (o.vid === 'svecha' && o.lezhit) {
      /* Лежит по своей оси (физика): от донца до фитиля. */
      const p = tochkaOgnya(o);
      const ex = p.x, ey = p.y - lift;
      g.strokeStyle = CVET.svecha;
      g.lineWidth = o.r * 2;
      g.beginPath(); g.moveTo(2 * x - ex, 2 * y - ey); g.lineTo(ex, ey); g.stroke();
      if (o.ogon) ogonyok(g, ex, ey);
    } else {
      g.beginPath();
      if (o.forma === 'krug') g.arc(x, y, o.r, 0, Math.PI * 2);
      else g.rect(x - o.hw, y - o.hh, o.hw * 2, o.hh * 2);
      g.fill();
      g.stroke();
      if (o.vid === 'bochka') {
        g.fillStyle = '#1d3b52';
        g.beginPath(); g.arc(x, y, o.r * 0.6, 0, Math.PI * 2); g.fill();
      }
      if ((o.vid === 'svecha' || o.vid === 'koster') && o.ogon) ogonyok(g, x, y - (o.vid === 'koster' ? 0 : o.r));
    }

    g.font = '7px monospace';
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,0.8)';
    const podpis = VIDY[o.vid] ? VIDY[o.vid].podpis : o.vid;
    g.fillText(podpis, x, y - (o.forma === 'krug' ? o.r : o.hh) - 3);
  }
}
