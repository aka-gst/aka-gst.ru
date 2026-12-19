/*
 * ТЕХНОМАГИЯ — отрисовка: очередь указаний тактической паузы (плоский вид;
 * данные — world.ochered из src/vvod/ochered.js, объёмный вид рисует то же
 * в src/view3d/igra/). Линия пути от героя через пункты и пронумерованные
 * метки: игрок должен видеть, куда его поведут, прежде чем снять паузу.
 */

export const OCHERED_CVET = {
  idti: '#7fe8ff', zaklinanie: '#ff9a3c', govorit: '#9dff8a', brosit: '#cfd8dc',
};
export const OCHERED_ZNAK = { idti: '', zaklinanie: '✦', govorit: '…', brosit: '↯' };

export function drawOchered(g, world) {
  const o = world.ochered;
  if (!o || !o.punkty.length) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const p of o.punkty) {
    const cvet = OCHERED_CVET[p.tip] || '#fff';
    g.strokeStyle = cvet;
    g.globalAlpha = 0.75;
    g.lineWidth = 2.2;
    if (p.tip === 'zaklinanie' || p.tip === 'brosit') {
      g.setLineDash([4, 5]);
      g.beginPath();
      g.moveTo(p.ot.x, p.ot.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      g.setLineDash([]);
    } else {
      g.beginPath();
      g.moveTo(p.ot.x, p.ot.y);
      for (const q of p.put) g.lineTo(q.x, q.y);
      if (!p.put.length) g.lineTo(p.x, p.y);
      g.stroke();
    }
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const p of o.punkty) {
    const cvet = OCHERED_CVET[p.tip] || '#fff';
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(8,14,20,0.82)';
    g.strokeStyle = cvet;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(p.x, p.y, 10, 0, 6.29);
    g.fill();
    g.stroke();
    g.fillStyle = cvet;
    g.font = '800 12px ui-monospace, Menlo, monospace';
    g.fillText(`${p.n}${OCHERED_ZNAK[p.tip] || ''}`, p.x, p.y + 0.5);
  }
  g.restore();
}
