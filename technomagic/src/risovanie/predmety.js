/*
 * ТЕХНОМАГИЯ — отрисовка. Предметы и особые клетки мира: стол, бочка, валун, кристалл, сено,
 * дверь, стекло, ковёр, металл, панель, силовое поле, яма, болото, лёд,
 * сугроб, выход. Одна большая функция drawProps — по ветке на вид клетки.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { art } from '../art.js';
import { HALF, hexToRgba } from './osnova.js';
import { drawNovyyPredmet } from './khimiya.js';
import { drawDerevnyaPredmet } from './derevnya.js';

/* Какому предмету какая картинка. Всё, чего тут нет, рисуется фигурами. */
const PROP_SPRITES = {
  [TILE.TABLE]: 'prop-bench',
  [TILE.BARREL]: 'prop-barrel',
  [TILE.BOULDER]: 'prop-block',
  [TILE.CRYSTAL]: 'prop-neon',
  [TILE.HAY]: 'prop-junk',
};

export function drawProps(g, world, theme, range) {
  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
    const i = ty * world.w + tx;
    const tile = world.tiles[i];
    if (tile === TILE.FLOOR || tile === TILE.WALL || tile === TILE.RUG) continue;
    /* Ров, пропасть и мосты уже нарисованы полом (drawMoatFloor). */
    if (tile === TILE.DEEP || tile === TILE.PIT || tile === TILE.FROZEN
      || tile === TILE.MIRE || tile === TILE.STONE || tile === TILE.OBRYV) continue;
    /* Трава, дорога и мост — пол (risovanie/derevnya.js, drawDerevnyaPol). */
    if (tile === TILE.TRAVA || tile === TILE.DOROGA || tile === TILE.MOST) continue;

    const px = tx * TILE_SIZE;
    const py = ty * TILE_SIZE;
    const cx = px + HALF;
    const cy = py + HALF;

    if (tile === TILE.DRIFT) {
      /* Куча сажи: тёмный холм с серым гребнем. Не камень — края
         рыхлые, и это должно читаться как «сдует», а не «разобьёт». */
      g.fillStyle = '#26232c';
      g.beginPath();
      g.ellipse(cx, cy + 4, 14, 10, 0, 0, 6.29);
      g.fill();
      g.fillStyle = '#4a4652';
      g.beginPath();
      g.ellipse(cx - 2, cy, 9, 6, -0.3, 0, 6.29);
      g.fill();
      g.fillStyle = 'rgba(160,155,170,0.35)';
      g.beginPath();
      g.arc(cx + 6, cy - 3, 2.2, 0, 6.29);
      g.arc(cx - 7, cy + 1, 1.6, 0, 6.29);
      g.fill();
      continue;
    }

    if (tile === TILE.ROOF) {
      /* Крыша (высота, 06.10): полупрозрачная кровля поверх пола, косые
         швы и кромка там, где крыша кончается, — край читается обрывом. */
      g.fillStyle = 'rgba(150,72,48,0.55)';
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = 'rgba(255,190,150,0.22)';
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 8; k < TILE_SIZE * 2; k += 10) {
        g.moveTo(px + Math.max(0, k - TILE_SIZE), py + Math.min(TILE_SIZE, k));
        g.lineTo(px + Math.min(TILE_SIZE, k), py + Math.max(0, k - TILE_SIZE));
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,200,160,0.75)';
      g.lineWidth = 2;
      const roofAt = (x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h && world.tiles[y * world.w + x] === TILE.ROOF;
      g.beginPath();
      if (!roofAt(tx, ty - 1)) { g.moveTo(px, py + 1); g.lineTo(px + TILE_SIZE, py + 1); }
      if (!roofAt(tx, ty + 1)) { g.moveTo(px, py + TILE_SIZE - 1); g.lineTo(px + TILE_SIZE, py + TILE_SIZE - 1); }
      if (!roofAt(tx - 1, ty)) { g.moveTo(px + 1, py); g.lineTo(px + 1, py + TILE_SIZE); }
      if (!roofAt(tx + 1, ty)) { g.moveTo(px + TILE_SIZE - 1, py); g.lineTo(px + TILE_SIZE - 1, py + TILE_SIZE); }
      g.stroke();
      continue;
    }

    if (tile === TILE.WINDOW) {
      /* Окно: кладка с тёплым стеклом и крестом рамы — «пролезть присев». */
      g.fillStyle = '#2a2d33';
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.fillStyle = 'rgba(255,210,122,0.45)';
      g.fillRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 12);
      g.strokeStyle = '#6b4a2c';
      g.lineWidth = 2;
      g.strokeRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 12);
      g.beginPath();
      g.moveTo(cx, py + 6);
      g.lineTo(cx, py + TILE_SIZE - 6);
      g.moveTo(px + 6, cy);
      g.lineTo(px + TILE_SIZE - 6, cy);
      g.stroke();
      continue;
    }

    /*
     * Предмет с картинкой рисуется картинкой и крупнее клетки: бочка,
     * куча хлама и остов машины торчат за её края, и обрезать их по
     * клетке значило бы превратить двор обратно в шахматную доску.
     */
    const sprite = art(PROP_SPRITES[tile]);
    if (sprite) {
      const size = TILE_SIZE * 1.5;
      g.drawImage(sprite, cx - size / 2, cy - size / 2, size, size);
      continue;
    }

    if (tile === TILE.GLASS) {
      g.fillStyle = hexToRgba(theme.glass, 0.16);
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = hexToRgba(theme.glass, 0.7);
      g.lineWidth = 1;
      g.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      continue;
    }

    if (tile === TILE.TABLE) {
      g.fillStyle = theme.bench;
      g.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      g.strokeStyle = theme.benchEdge;
      g.globalAlpha = 0.55;
      g.lineWidth = 1;
      g.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
      g.globalAlpha = 1;
      continue;
    }

    if (tile === TILE.DOOR) {
      /* Створка светом, а не массой: проход должен читаться как проход. */
      g.strokeStyle = theme.gate;
      g.globalAlpha = 0.7;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px + 1, py + 1); g.lineTo(px + TILE_SIZE - 1, py + TILE_SIZE - 1);
      g.moveTo(px + TILE_SIZE - 1, py + 1); g.lineTo(px + 1, py + TILE_SIZE - 1);
      g.stroke();
      g.globalAlpha = 1;
      continue;
    }

    if (tile === TILE.WOOD) {
      g.fillStyle = '#563523';
      g.fillRect(px + 3, py + 1, TILE_SIZE - 6, TILE_SIZE - 2);
      g.strokeStyle = '#d09052';
      g.lineWidth = 2;
      for (let x = px + 8; x < px + TILE_SIZE; x += 8) {
        g.beginPath(); g.moveTo(x, py + 3); g.lineTo(x, py + TILE_SIZE - 3); g.stroke();
      }
      continue;
    }

    if (tile === TILE.EXIT) {
      const pulse = 0.4 + Math.sin(world.time * 3 + i) * 0.18;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = hexToRgba(theme.exit, world.exitOpen ? pulse : 0.08);
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.restore();
      g.strokeStyle = hexToRgba(theme.exit, world.exitOpen ? 0.9 : 0.28);
      g.lineWidth = 1.5;
      g.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
      continue;
    }

    if (tile === TILE.BARREL) {
      /*
       * Бочка с водой. Форма обязана обещать содержимое: тёмный обод и
       * светящаяся вода внутри — «в ней жидкость», а не «ещё одна
       * коробка». Иначе игрок не догадается, зачем в неё бить.
       */
      g.fillStyle = '#0f2c34';
      g.beginPath();
      g.arc(cx, cy, 13, 0, 6.29);
      g.fill();

      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(60,190,235,.45)';
      g.beginPath();
      g.arc(cx, cy, 9, 0, 6.29);
      g.fill();
      g.restore();

      g.strokeStyle = '#8ff0ff';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cx, cy, 13, 0, 6.29);
      g.stroke();
      continue;
    }

    /* Бревенчатая стена и бочка масла (химия, 06.10) — risovanie/khimiya.js. */
    if (drawNovyyPredmet(g, tile, px, py, cx, cy)) continue;
    /* Плетень, дерево, куст (деревня, 06.10). */
    if (drawDerevnyaPredmet(g, world, tile, px, py, cx, cy, tx, ty)) continue;

    if (tile === TILE.HAY) {
      /*
       * Стог. Рисуется во всю клетку и с нахлёстом, чтобы несколько
       * стогов читались одной копной, а не рядом кубиков: за копной
       * прячутся, и её край должен быть неровным.
       */
      g.fillStyle = '#5a4520';
      g.beginPath();
      g.ellipse(cx, cy, 17, 16, 0, 0, 6.29);
      g.fill();
      g.fillStyle = '#8a6a2c';
      g.beginPath();
      g.ellipse(cx - 1, cy - 2, 14, 12, 0, 0, 6.29);
      g.fill();

      g.strokeStyle = '#c69a42';
      g.lineWidth = 1;
      g.globalAlpha = 0.65;
      for (let k = 0; k < 5; k += 1) {
        const a = (i * 7 + k * 13) % 10 / 10 * 6.29;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4);
        g.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 13);
        g.stroke();
      }
      g.globalAlpha = 1;
      continue;
    }

    if (tile === TILE.BOULDER) {
      /* Валун — многоугольник: камень узнаётся силуэтом, а по силуэту
         игрок вспоминает, что берёт его только земля. */
      g.fillStyle = '#3b332a';
      g.beginPath();
      g.moveTo(cx - 14, cy - 4);
      g.lineTo(cx - 6, cy - 14);
      g.lineTo(cx + 7, cy - 13);
      g.lineTo(cx + 14, cy - 1);
      g.lineTo(cx + 6, cy + 13);
      g.lineTo(cx - 8, cy + 12);
      g.closePath();
      g.fill();

      g.fillStyle = '#5d5243';
      g.beginPath();
      g.moveTo(cx - 6, cy - 14);
      g.lineTo(cx + 7, cy - 13);
      g.lineTo(cx + 2, cy - 2);
      g.lineTo(cx - 7, cy - 3);
      g.closePath();
      g.fill();
      continue;
    }

    if (tile === TILE.FORCE) {
      /*
       * Силовая дверь светится и сквозь неё видно: она обещает то, чего
       * не даёт, — вот проход, и вот ты в него не пройдёшь. Гаснет
       * вместе с питанием, и тогда её здесь просто нет.
       */
      const hum = 0.55 + Math.sin(world.time * 6 + i) * 0.3;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(90,200,255,${0.12 + hum * 0.1})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = `rgba(150,230,255,${0.5 + hum * 0.4})`;
      g.lineWidth = 2;
      for (let k = 0; k < 3; k += 1) {
        const oy = py + (k + 0.5) * (TILE_SIZE / 3);
        g.beginPath();
        g.moveTo(px + 2, oy);
        g.lineTo(px + TILE_SIZE - 2, oy);
        g.stroke();
      }
      g.restore();
      continue;
    }

    if (tile === TILE.METAL) {
      /* Металл глухой: ни огня, ни взгляда. Только вмятины. */
      g.fillStyle = '#4a5462';
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = '#69768a';
      g.lineWidth = 1.4;
      g.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
      g.fillStyle = '#8d9aad';
      g.fillRect(px + TILE_SIZE / 2 - 5, py + TILE_SIZE / 2 - 1.5, 10, 3);
      continue;
    }

    if (tile === TILE.PANEL) {
      /*
       * Щиток. Коробка на стене с двумя лампами и рубильником — вещь
       * техническая, а не магическая, и по виду её не спутаешь ни с
       * бочкой, ни с кристаллом. Лампы мигают вразнобой: живое питание
       * должно быть видно издалека, потому что бьют по нему издалека.
       */
      const blink = 0.5 + Math.sin(world.time * 5 + i) * 0.5;

      g.fillStyle = '#2b3340';
      g.fillRect(cx - 11, cy - 9, 22, 18);
      g.strokeStyle = '#5d6b7e';
      g.lineWidth = 1.4;
      g.strokeRect(cx - 11, cy - 9, 22, 18);

      g.fillStyle = `rgba(255,226,77,${0.45 + blink * 0.55})`;
      g.beginPath();
      g.arc(cx - 5, cy - 3, 2.4, 0, 6.29);
      g.fill();

      g.fillStyle = `rgba(110,240,180,${0.9 - blink * 0.5})`;
      g.beginPath();
      g.arc(cx + 5, cy - 3, 2.4, 0, 6.29);
      g.fill();

      /* Рубильник вниз — щиток под напряжением. */
      g.strokeStyle = '#c9d6e2';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 4, cy + 4);
      g.lineTo(cx + 4, cy + 6);
      g.stroke();
      continue;
    }

    if (tile === TILE.CRYSTAL) {
      /* Кристалл светится сам: перепутать его с камнем нельзя, потому
         что бить в него надо ровно противоположным. */
      // eslint-disable-next-line no-unused-vars
      const pulse = 0.55 + Math.sin(world.time * 3 + i) * 0.2;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,226,90,${0.14 * pulse})`;
      g.beginPath();
      g.arc(cx, cy, 22, 0, 6.29);
      g.fill();
      g.restore();

      g.fillStyle = '#6a5a1e';
      g.beginPath();
      g.moveTo(cx, cy - 14);
      g.lineTo(cx + 9, cy + 2);
      g.lineTo(cx, cy + 13);
      g.lineTo(cx - 9, cy + 2);
      g.closePath();
      g.fill();

      g.fillStyle = `rgba(255,242,160,${0.6 + pulse * 0.3})`;
      g.beginPath();
      g.moveTo(cx, cy - 14);
      g.lineTo(cx + 9, cy + 2);
      g.lineTo(cx, cy + 4);
      g.closePath();
      g.fill();
    }
    }
  }
}
