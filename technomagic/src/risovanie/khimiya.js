/*
 * ТЕХНОМАГИЯ — отрисовка (плоский вид): состояния предметов химии мира
 * поверх самих предметов (шаг 3, docs/KHIMIYA.md). На любом этаже:
 *
 *   обугленность — предмет темнеет степенями (0…3), потушенный так и стоит;
 *   нагрев       — оранжевый отсвет, тем ярче, чем ближе к порогу;
 *   горит        — языки пламени над предметом;
 *   мокрый       — синеватый блеск и темнее;
 *   заряд        — искры.
 *
 * И подписи ячеек «Лаборатории» — крупно, по-русски (src/laboratoriya.js).
 * Числа берутся из world.khim — здесь ничего не считается заново.
 */

import { TILE, TILE_SIZE, predmetKletki } from '../level.js';
import { sostoyanieKletki } from '../laboratoriya.js';

export function drawKhimiya(g, world, range) {
  const k = world.khim;
  if (!k) return;
  const t = world.time || 0;
  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const at = ty * world.w + tx;
      const pr = predmetKletki(world.tiles[at]);
      if (!pr) continue;
      const ob = k.obuglen[at];
      const teplo = k.teplo[at];
      const vlaga = k.vlaga[at];
      const zaryad = k.zaryad[at];
      const gorit = k.gorit[at] === 1;
      if (!(ob > 0) && !(teplo > 0.02) && !(vlaga > 0) && !(zaryad > 0) && !gorit) continue;
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2;

      /* Обугленность: каждая степень — заметно темнее, с сажевыми пятнами. */
      if (ob > 0) {
        g.fillStyle = `rgba(14,8,6,${Math.min(0.82, 0.24 * Math.min(3, ob))})`;
        g.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        if (ob >= 1) {
          g.fillStyle = 'rgba(0,0,0,0.5)';
          for (let i = 0; i < Math.floor(ob) * 3; i += 1) {
            const a = (at * 13 + i * 37) % 360 / 57.3;
            g.beginPath();
            g.arc(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 2.5, 0, 6.29);
            g.fill();
          }
        }
      }

      /* Мокрый: темнее и с синеватым бликом. */
      if (vlaga > 0) {
        const a = Math.min(1, vlaga / 3);
        g.fillStyle = `rgba(20,60,90,${0.22 * a})`;
        g.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        g.strokeStyle = `rgba(150,220,255,${0.55 * a})`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px + 6, py + 7);
        g.lineTo(px + 13, py + 5);
        g.stroke();
      }

      /* Нагрев: отсвет «накала», тем ярче, чем ближе тепло к порогу. */
      const porog = pr.material.vozgoranie || 3;
      if (teplo > 0.02 || gorit) {
        const a = gorit ? 0.55 : Math.min(0.6, (teplo / porog) * 0.6);
        g.save();
        g.globalCompositeOperation = 'lighter';
        const grad = g.createRadialGradient(cx, cy, 2, cx, cy, TILE_SIZE * 0.75);
        grad.addColorStop(0, `rgba(255,120,40,${a})`);
        grad.addColorStop(1, 'rgba(255,60,20,0)');
        g.fillStyle = grad;
        g.fillRect(px - 8, py - 8, TILE_SIZE + 16, TILE_SIZE + 16);
        g.restore();
      }

      /* Горит стоя: три языка пламени, колышутся. */
      if (gorit) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i += 1) {
          const fx = cx + (i - 1) * 8;
          const h = 12 + Math.sin(t * 9 + i * 2.1 + at) * 4;
          g.fillStyle = i === 1 ? 'rgba(255,210,90,0.85)' : 'rgba(255,120,40,0.75)';
          g.beginPath();
          g.moveTo(fx - 5, cy + 4);
          g.quadraticCurveTo(fx - 4, cy - h * 0.5, fx, cy - h);
          g.quadraticCurveTo(fx + 4, cy - h * 0.5, fx + 5, cy + 4);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      /* Заряд: искры-зигзаги. */
      if (zaryad > 0) {
        g.strokeStyle = `rgba(255,240,140,${Math.min(1, zaryad)})`;
        g.lineWidth = 1.5;
        for (let i = 0; i < 3; i += 1) {
          const a = t * 20 + i * 2.1 + at;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
          g.lineTo(cx + Math.cos(a + 0.4) * 11, cy + Math.sin(a + 0.4) * 10);
          g.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
          g.stroke();
        }
      }
    }
  }
}

/* Подписи ячеек «Лаборатории» (плоский вид, мировые координаты): над
   предметом — имя крупно и строка состояния, под манекеном — его строка,
   только если с ним что-то случилось. */
export function drawLabPodpisi(g, world) {
  if (!world.laboratoriya) return;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const plashka = (text, x, y, font, cvet) => {
    g.font = font;
    const w = g.measureText(text).width + 6;
    g.fillStyle = 'rgba(8,6,14,0.78)';
    g.fillRect(x - w / 2, y - 6, w, 12);
    g.fillStyle = cvet;
    g.fillText(text, x, y);
  };
  for (const kl of world.laboratoriya.kletki) {
    const s = sostoyanieKletki(world, kl);
    const cx = (kl.tx + 0.5) * TILE_SIZE;
    plashka(s.imya, cx, (kl.ty - 0.75) * TILE_SIZE, '800 11px system-ui, sans-serif', '#fff3d6');
    plashka(s.predmet, cx, (kl.ty - 0.25) * TILE_SIZE, '700 8px system-ui, sans-serif', '#ffd59a');
    if (s.strazh) plashka(s.strazh, cx, (kl.strazh[1] + 1.05) * TILE_SIZE, '700 7px system-ui, sans-serif', '#bfe3ff');
  }
  g.restore();
}

/* Предметы химии, которых не было до 06.10: бревенчатая стена и бочка
   масла. Ответ — нарисован ли (drawProps тогда идёт к следующей клетке). */
export function drawNovyyPredmet(g, tile, px, py, cx, cy) {
  if (tile === TILE.LOG) {
    /* Бревенчатая стена (химия, 06.10): три бревна торцами — толстое
       дерево, а не доски. Видно, что горит оно иначе: долго и стоя. */
    g.fillStyle = '#3a2412';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    for (let k = 0; k < 3; k += 1) {
      const ly = py + 5 + k * 11;
      g.fillStyle = '#6b4424';
      g.fillRect(px + 1, ly - 4, TILE_SIZE - 2, 9);
      g.fillStyle = '#8a5a30';
      g.fillRect(px + 1, ly - 4, TILE_SIZE - 2, 2);
      g.fillStyle = '#b07a44';
      g.beginPath();
      g.arc(px + 4, ly + 0.5, 3.6, 0, 6.29);
      g.fill();
      g.strokeStyle = '#5a3a1c';
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(px + 4, ly + 0.5, 1.8, 0, 6.29);
      g.stroke();
    }
    return true;
  }

  if (tile === TILE.OIL) {
    /* Бочка масла: та же бочка, но обод тёмный и внутри янтарь — «в ней
       горючее», чтобы её не спутали с бочкой воды. */
    g.fillStyle = '#2c1a08';
    g.beginPath();
    g.arc(cx, cy, 13, 0, 6.29);
    g.fill();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(230,150,40,.5)';
    g.beginPath();
    g.arc(cx, cy, 9, 0, 6.29);
    g.fill();
    g.restore();
    g.strokeStyle = '#ffb347';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(cx, cy, 13, 0, 6.29);
    g.stroke();
    g.fillStyle = '#2c1a08';
    g.font = '700 9px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('М', cx, cy + 0.5);
    return true;
  }
  return false;
}
