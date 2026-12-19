/*
 * КАРТА — что и как рисуется (чистые функции над миром, без DOM): подложка
 * из клеток, метки героя и цели. Окно и кнопка — src/glavnoe/karta-mira.js.
 * Проверка — tests/ui-karta.mjs.
 */

import { TILE, TILE_SIZE } from './level.js';

export const KARTA = {
  /* Точек холста на клетку (холст 112 × 6 = 672 точки, CSS его вписывает). */
  kletka: 8,
  /* Мини-карта (всегда на экране, деревня v2): точек на клетку и размер
     меток в точках её холста. */
  miniKletka: 2,
  miniMetka: 7,
  /* Поломка для проверки: true — на карте рисуются жители и стража. */
  telaPoKarte: false,
  /* Туман войны (отзыв 22.10, п.30): сколько клеток вокруг героя он
     «видел». 0 — поломка для проверки: ничего не открывается. */
  radius: 8,
  /* Туман вообще (выключатель для старых проверок раскладки). */
  tuman: true,
};
/* Сколько раз рисовалась подложка и метки — проверка «дёшево». */
export const KARTA_SCHET = { fon: 0, metki: 0 };

const T = TILE;
const VID = new Map([
  [T.DEEP, 'voda'], [T.FROZEN, 'voda'], [T.MIRE, 'voda'],
  [T.OBRYV, 'obryv'], [T.PIT, 'obryv'],
  [T.DOROGA, 'doroga'], [T.MOST, 'most'],
  [T.LOG, 'dom'], [T.WALL, 'dom'], [T.ROOF, 'dom'], [T.METAL, 'dom'], [T.FORCE, 'dom'], [T.FORCE_OFF, 'dom'],
  [T.WINDOW, 'dom'], [T.GLASS, 'dom'],
  [T.DOOR, 'dver'], [T.WOOD, 'dver'],
  [T.PLETEN, 'zabor'],
  [T.DEREVO, 'derevo'], [T.KUST, 'derevo'],
  [T.EXIT, 'vyhod'],
]);
/* Что за клетка на карте. Остальное (пол, трава, мебель, бочки) — фон. */
export function vidKletki(tile) {
  return VID.get(tile) || 'pol';
}

/* Цвета — мягкие, в тон ночной деревни (п.30: «карта уродливая»). */
export const CVETA = {
  fon: '#1a2a22',
  voda: '#2d5f84',
  obryv: '#0b1114',
  doroga: '#7c6a4c',
  most: '#a07c4c',
  dom: '#cfae7a',
  dver: '#f0c987',
  zabor: '#6f5d42',
  derevo: '#2c5236',
  vyhod: '#5cf2b8',
  geroy: '#7ffcff',
  cel: '#ffd27f',
  tuman: '#070b0d',
  tumanKray: 'rgba(7, 11, 13, .62)',
};

/* Подложка: клетки этажа. Тела не читаются вовсе (кроме поломки). */
/*
 * ТУМАН ВОЙНЫ (отзыв 22.10, п.30: «где туман войны»). world.razvedano —
 * клетки, которые герой видел (круг KARTA.radius вокруг него). Лежит в
 * мире — значит, в сохранении деревни (src/derevnya/sohranenie.js пишет
 * мир целиком). Ответ — сколько клеток открылось сейчас.
 */
export function razvedat(world, r = KARTA.radius) {
  if (!world || !world.player || !world.tiles) return 0;
  const n = world.w * world.h;
  if (!world.razvedano || world.razvedano.length !== n) world.razvedano = new Uint8Array(n);
  const z = world.razvedano;
  const cx = Math.floor(world.player.x / TILE_SIZE);
  const cy = Math.floor(world.player.y / TILE_SIZE);
  let novyh = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(world.h - 1, cy + r); y += 1) {
    for (let x = Math.max(0, cx - r); x <= Math.min(world.w - 1, cx + r); x += 1) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
      const i = y * world.w + x;
      if (!z[i]) { z[i] = 1; novyh += 1; }
    }
  }
  return novyh;
}
export const vidno = (world, x, y) => !KARTA.tuman || Boolean(world.razvedano && world.razvedano[y * world.w + x]);

export function risovatFon(ctx, world, k = KARTA.kletka) {
  KARTA_SCHET.fon += 1;
  ctx.fillStyle = CVETA.fon;
  ctx.fillRect(0, 0, world.w * k, world.h * k);
  for (let y = 0; y < world.h; y += 1) {
    for (let x = 0; x < world.w; x += 1) {
      const vid = vidKletki(world.tiles[y * world.w + x]);
      if (vid === 'pol') continue;
      ctx.fillStyle = CVETA[vid];
      if (vid === 'derevo') ctx.fillRect(x * k + 1, y * k + 1, k - 2, k - 2);
      else if (vid === 'zabor') ctx.fillRect(x * k + k / 3, y * k + k / 3, k / 3, k / 3);
      else ctx.fillRect(x * k, y * k, k, k);
    }
  }
  /* Туман: невиданное — темно. В браузере — маской 1 точка на клетку,
     растянутой со сглаживанием: кромка мягкая, без лесенки клеток. Без
     холста (проверка) — по клетке, край виденного — полутенью. */
  if (KARTA.tuman && ctx.canvas && typeof document !== 'undefined' && typeof ctx.drawImage === 'function') {
    const z = world.razvedano;
    const m = document.createElement('canvas');
    m.width = world.w;
    m.height = world.h;
    const mc = m.getContext('2d');
    const img = mc && mc.createImageData ? mc.createImageData(world.w, world.h) : null;
    if (img && img.data) {
      for (let i = 0; i < world.w * world.h; i += 1) {
        const o = i * 4;
        img.data[o] = 7; img.data[o + 1] = 11; img.data[o + 2] = 13;
        img.data[o + 3] = z && z[i] ? 0 : 255;
      }
      mc.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(m, 0, 0, world.w * k, world.h * k);
    }
  } else if (KARTA.tuman) {
    const z = world.razvedano;
    for (let y = 0; y < world.h; y += 1) {
      for (let x = 0; x < world.w; x += 1) {
        if (z && z[y * world.w + x]) continue;
        let kray = false;
        if (z) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx; const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < world.w && ny < world.h && z[ny * world.w + nx]) { kray = true; break; }
          }
        }
        ctx.fillStyle = kray ? CVETA.tumanKray : CVETA.tuman;
        ctx.fillRect(x * k, y * k, k, k);
      }
    }
  }
  if (KARTA.telaPoKarte) {
    ctx.fillStyle = '#ff2d95';
    for (const b of [...(world.enemies || []), ...(world.civilians || [])]) {
      if (b.alive) ctx.fillRect((b.x / TILE_SIZE) * k - 2, (b.y / TILE_SIZE) * k - 2, 4, 4);
    }
  }
}

/* Куда идти: ведомое задание (стрелка у края, world.questPin), иначе цель
   этажа — банка, пока не взята, потом выходы (клетки EXIT). */
export function celiKarty(world) {
  if (!world) return [];
  if (world.questPin && Number.isFinite(world.questPin.x)) return [{ x: world.questPin.x, y: world.questPin.y, label: world.questPin.label || '' }];
  const op = world.operation;
  if (op && !op.coreTaken && world.core) return [{ x: world.core.x, y: world.core.y, label: 'БАНКА' }];
  const out = [];
  for (let i = 0; i < world.tiles.length; i += 1) {
    if (world.tiles[i] === T.EXIT) out.push({ x: ((i % world.w) + 0.5) * TILE_SIZE, y: (((i / world.w) | 0) + 0.5) * TILE_SIZE, label: 'ВЫХОД' });
  }
  return out;
}

/* Метки: цель (ромб) и герой (треугольник по взгляду). */
export function risovatMetki(ctx, world, k = KARTA.kletka, t = 0, r = k * 1.6) {
  KARTA_SCHET.metki += 1;
  ctx.clearRect(0, 0, world.w * k, world.h * k);
  for (const c of celiKarty(world)) {
    const x = (c.x / TILE_SIZE) * k;
    const y = (c.y / TILE_SIZE) * k;
    const puls = 1 + 0.25 * Math.sin(t * 5);
    ctx.fillStyle = CVETA.cel;
    ctx.beginPath();
    ctx.moveTo(x, y - r * puls);
    ctx.lineTo(x + r * puls, y);
    ctx.lineTo(x, y + r * puls);
    ctx.lineTo(x - r * puls, y);
    ctx.closePath();
    ctx.fill();
  }
  const p = world.player;
  const x = (p.x / TILE_SIZE) * k;
  const y = (p.y / TILE_SIZE) * k;
  const a = p.angle || 0;
  ctx.fillStyle = CVETA.geroy;
  ctx.strokeStyle = '#03181a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4);
  ctx.lineTo(x + Math.cos(a + 2.5) * r, y + Math.sin(a + 2.5) * r);
  ctx.lineTo(x + Math.cos(a - 2.5) * r, y + Math.sin(a - 2.5) * r);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  return { x, y };
}

/* Подписи мест (level.zony) — на большой карте, только где герой бывал. */
export function risovatPodpisi(ctx, world, k = KARTA.kletka) {
  const zony = (world.level && world.level.zony) || [];
  const out = [];
  ctx.font = `700 ${Math.max(10, Math.round(k * 1.7))}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const z of zony) {
    const [x0, y0, x1, y1] = z.r;
    const cx = Math.round((x0 + x1) / 2);
    const cy = Math.round((y0 + y1) / 2);
    if (!vidno(world, cx, cy)) continue;
    if (x1 - x0 > world.w * 0.8) continue;
    const tx = (cx + 0.5) * k;
    const ty = (cy + 0.5) * k;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#05090bcc';
    ctx.strokeText(z.imya, tx, ty);
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(z.imya, tx, ty);
    out.push(z.imya);
  }
  return out;
}
