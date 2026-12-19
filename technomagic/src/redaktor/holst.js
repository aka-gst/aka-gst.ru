/*
 * РЕДАКТОР УРОВНЕЙ — карта на холсте: камера, отрисовка, указатель.
 *
 * Свой простой холст, а не плоский вид игры (src/render.js): тому нужен
 * мир (createWorld), а редактору — карта, которая меняется под пальцем.
 * Клетка — цветной квадрат с меткой (различимо и без цвета), существо —
 * круг с буквой и чёрточкой взгляда, объект — квадратик поменьше,
 * маршрут — ломаная с номерами точек.
 *
 * Перемещение карты: инструмент «Рука», средняя или правая кнопка мыши,
 * пробел с левой, два пальца. Масштаб: колесо, щипок, кнопки ＋/－.
 */

import { TILE } from '../level.js';
import { paletteKletok, sushchnostPoTipu, obektPoVidu } from './palitra.js';
import { klyuchStrazha } from './model.js';

const KLETKI = new Map(paletteKletok().map((p) => [p.tile, p]));
const MIN_MASHTAB = 4;
const MAX_MASHTAB = 64;

export function createHolst(box, { getSt, getVid, onStroke }) {
  const canvas = document.createElement('canvas');
  box.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, s: 24 };     /* левый верх карты на экране (CSS-точки) и точек на клетку */
  let dpr = 1;
  let W = 0;
  let H = 0;
  let svobodno = false;                  /* пробел зажат — левая кнопка двигает карту */
  const pointers = new Map();
  let pan = null;
  let pinch = null;
  let stroke = null;
  let hover = null;
  let zhdu = false;

  function razmer() {
    const r = box.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    pozhalovat();
  }

  function vpisat() {
    const st = getSt();
    const s = Math.max(MIN_MASHTAB, Math.min(MAX_MASHTAB, Math.floor(Math.min((W - 16) / st.w, (H - 16) / st.h))));
    cam.s = s;
    cam.x = (W - st.w * s) / 2;
    cam.y = (H - st.h * s) / 2;
    pozhalovat();
  }

  function mashtab(f, cx = W / 2, cy = H / 2) {
    const s = Math.max(MIN_MASHTAB, Math.min(MAX_MASHTAB, cam.s * f));
    const k = s / cam.s;
    cam.x = cx - (cx - cam.x) * k;
    cam.y = cy - (cy - cam.y) * k;
    cam.s = s;
    pozhalovat();
  }

  function kletkaPod(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor((clientX - r.left - cam.x) / cam.s);
    const y = Math.floor((clientY - r.top - cam.y) / cam.s);
    return { x, y };
  }

  /* Перерисовка — не чаще кадра, сколько бы правок ни пришло. */
  function pozhalovat() {
    if (zhdu) return;
    zhdu = true;
    requestAnimationFrame(() => { zhdu = false; risovat(); });
  }

  function krug(x, y, r, fill, text, angle) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#000';
    ctx.stroke();
    if (angle !== undefined) {
      const a = (angle * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
      ctx.lineTo(x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6);
      ctx.strokeStyle = fill;
      ctx.lineWidth = Math.max(2, r * 0.3);
      ctx.stroke();
    }
    if (text && r >= 6) {
      ctx.fillStyle = '#000';
      ctx.font = `700 ${Math.round(r * 1.1)}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
    }
  }

  function risovat() {
    const st = getSt();
    const vid = getVid();
    const s = cam.s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#020405';
    ctx.fillRect(0, 0, W, H);

    const x0 = Math.max(0, Math.floor(-cam.x / s));
    const y0 = Math.max(0, Math.floor(-cam.y / s));
    const x1 = Math.min(st.w - 1, Math.floor((W - cam.x) / s));
    const y1 = Math.min(st.h - 1, Math.floor((H - cam.y) / s));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(s * 0.55)}px ui-monospace, Menlo, monospace`;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const t = st.tiles[y * st.w + x];
        const p = KLETKI.get(t);
        const px = cam.x + x * s;
        const py = cam.y + y * s;
        ctx.fillStyle = p ? p.tsvet : '#ff00ff';
        ctx.fillRect(px, py, s, s);
        if (p && p.metka && s >= 14) {
          ctx.fillStyle = t === TILE.PIT || t === TILE.DEEP || t === TILE.OIL ? '#ffffff66' : '#00000088';
          ctx.fillText(p.metka, px + s / 2, py + s / 2 + 1);
        }
      }
    }
    if (s >= 8) {
      ctx.strokeStyle = '#ffffff14';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = x0; x <= x1 + 1; x += 1) { ctx.moveTo(cam.x + x * s + 0.5, cam.y + y0 * s); ctx.lineTo(cam.x + x * s + 0.5, cam.y + (y1 + 1) * s); }
      for (let y = y0; y <= y1 + 1; y += 1) { ctx.moveTo(cam.x + x0 * s, cam.y + y * s + 0.5); ctx.lineTo(cam.x + (x1 + 1) * s, cam.y + y * s + 0.5); }
      ctx.stroke();
    }
    ctx.strokeStyle = '#3dffb4';
    ctx.lineWidth = 2;
    ctx.strokeRect(cam.x - 1, cam.y - 1, st.w * s + 2, st.h * s + 2);

    /* Маршруты — под фигурами, чтобы фигура читалась поверх линии. */
    for (const [key, tochki] of Object.entries(st.schedules || {})) {
      const vybran = vid.strazh && key === klyuchStrazha(vid.strazh.x, vid.strazh.y);
      ctx.strokeStyle = vybran ? '#ffc95a' : '#ffc95a88';
      ctx.lineWidth = vybran ? 3 : 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      tochki.forEach((p, i) => {
        const cx = cam.x + (p.at[0] + 0.5) * s;
        const cy = cam.y + (p.at[1] + 0.5) * s;
        if (i) ctx.lineTo(cx, cy); else ctx.moveTo(cx, cy);
      });
      if (tochki.length > 2) ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      tochki.forEach((p, i) => {
        if (!i) return;
        krug(cam.x + (p.at[0] + 0.5) * s, cam.y + (p.at[1] + 0.5) * s, Math.max(5, s * 0.22), vybran ? '#ffc95a' : '#b08a3a', String(i));
      });
    }

    /* Жители (06.10): точки дня — голубой пунктир «у д в», цель задания —
       зелёная рамка «!», вещь — «?», дверь для ключа — «к». Выбранный ярче. */
    for (const [key, z] of Object.entries(st.zhiteli || {})) {
      const [zx, zy] = key.split(',').map(Number);
      const vybran = vid.zhitel && vid.zhitel.x === zx && vid.zhitel.y === zy;
      const c = (x, y) => [cam.x + (x + 0.5) * s, cam.y + (y + 0.5) * s];
      const pts = (z.rasporyadok || []).map((p) => [p.x, p.y]);
      if (pts.length) {
        ctx.strokeStyle = vybran ? '#7df3ff' : '#7df3ff66';
        ctx.lineWidth = vybran ? 3 : 2;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        [[zx, zy], ...pts].forEach(([x, y], i) => { const [px, py] = c(x, y); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
        ctx.stroke();
        ctx.setLineDash([]);
        pts.forEach(([x, y], i) => krug(...c(x, y), Math.max(5, s * 0.22), vybran ? '#7df3ff' : '#3a8a92', 'удв'[i]));
      }
      const zad = z.zadanie;
      const metka = (p, text, cvet) => {
        if (!p) return;
        ctx.strokeStyle = cvet;
        ctx.lineWidth = vybran ? 3 : 2;
        ctx.strokeRect(cam.x + p[0] * s + 3, cam.y + p[1] * s + 3, s - 6, s - 6);
        if (s >= 12) { ctx.fillStyle = cvet; ctx.fillText(text, ...c(p[0], p[1] - 0.55)); }
      };
      if (zad) {
        metka(zad.cel, '!', vybran ? '#3dffb4' : '#3dffb488');
        metka(zad.predmet, '?', vybran ? '#ffe39a' : '#ffe39a88');
        if (zad.nagrada && zad.nagrada.vid === 'klyuch') metka(zad.nagrada.dver, 'к', vybran ? '#ffc95a' : '#ffc95a88');
      }
    }

    for (const o of st.objects) {
      const p = obektPoVidu(o.vid);
      const stoit = o.na ? 0.18 : 0;
      const cx = cam.x + o.x * s;
      const cy = cam.y + (o.y - stoit) * s;
      const r = s * (o.vid === 'svecha' ? 0.16 : 0.3);
      ctx.fillStyle = p ? p.tsvet : '#fff';
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      if (o.vid === 'svecha') {
        ctx.fillStyle = '#ff7a2a';
        ctx.beginPath();
        ctx.arc(cx, cy - r * 1.6, Math.max(2, r * 0.7), 0, Math.PI * 2);
        ctx.fill();
      } else if (s >= 16 && p) {
        ctx.fillStyle = '#000';
        ctx.font = `700 ${Math.round(r * 1.2)}px ui-monospace, Menlo, monospace`;
        ctx.fillText(p.metka, cx, cy + 1);
      }
    }

    for (const e of st.entities) {
      const p = sushchnostPoTipu(e.type);
      const cx = cam.x + (e.x + 0.5) * s;
      const cy = cam.y + (e.y + 0.5) * s;
      if ((vid.strazh && vid.strazh.x === e.x && vid.strazh.y === e.y) || (vid.zhitel && vid.zhitel.x === e.x && vid.zhitel.y === e.y)) {
        ctx.strokeStyle = '#ffc95a';
        ctx.lineWidth = 3;
        ctx.strokeRect(cam.x + e.x * s + 1, cam.y + e.y * s + 1, s - 2, s - 2);
      }
      krug(cx, cy, Math.max(4, s * 0.36), p ? p.tsvet : '#fff', p ? p.metka : '?', p && p.type === undefined ? undefined : e.angle || 0);
    }
    if (st.spawn) {
      krug(cam.x + (st.spawn.x + 0.5) * s, cam.y + (st.spawn.y + 0.5) * s, Math.max(4, s * 0.38), '#ffffff', '@', st.spawn.angle || 0);
    }

    for (const w of vid.preduprezhdeniya || []) {
      if (w.x === undefined) continue;
      ctx.strokeStyle = '#ff5d8f';
      ctx.lineWidth = 3;
      ctx.strokeRect(cam.x + w.x * s - 2, cam.y + w.y * s - 2, s + 4, s + 4);
    }

    if (vid.pryam) {
      const { x0: a, y0: b, x1: c, y1: d } = vid.pryam;
      ctx.strokeStyle = '#7df3ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(cam.x + Math.min(a, c) * s, cam.y + Math.min(b, d) * s, (Math.abs(c - a) + 1) * s, (Math.abs(d - b) + 1) * s);
      ctx.setLineDash([]);
    }
    if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < st.w && hover.y < st.h) {
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 2;
      ctx.strokeRect(cam.x + hover.x * s + 1, cam.y + hover.y * s + 1, s - 2, s - 2);
    }
  }

  /* --- Указатель --- */
  function dvigaet(event) {
    return getVid().instrument === 'ruka' || svobodno || event.button === 1 || event.button === 2;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      /* Второй палец — щипок: начатый мазок отменяется, а не дорисовывается. */
      if (stroke) { onStroke('otmena', stroke.last, event); stroke = null; }
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      pan = null;
      return;
    }
    if (dvigaet(event)) { pan = { x: event.clientX, y: event.clientY }; return; }
    if (event.button !== 0) return;
    const c = kletkaPod(event.clientX, event.clientY);
    stroke = { last: c };
    onStroke('nachalo', c, event);
  });

  canvas.addEventListener('pointermove', (event) => {
    const r = canvas.getBoundingClientRect();
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      cam.x += cx - pinch.cx;
      cam.y += cy - pinch.cy;
      if (pinch.d > 0) mashtab(d / pinch.d, cx - r.left, cy - r.top);
      pinch = { d, cx, cy };
      pozhalovat();
      return;
    }
    if (pan) {
      cam.x += event.clientX - pan.x;
      cam.y += event.clientY - pan.y;
      pan = { x: event.clientX, y: event.clientY };
      pozhalovat();
      return;
    }
    const c = kletkaPod(event.clientX, event.clientY);
    if (!hover || hover.x !== c.x || hover.y !== c.y) {
      hover = c;
      onStroke('navedenie', c, event);
      pozhalovat();
    }
    if (stroke && (c.x !== stroke.last.x || c.y !== stroke.last.y)) {
      stroke.last = c;
      onStroke('dvizhenie', c, event);
    }
  });

  function otpustit(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pan && !pointers.size) pan = null;
    if (stroke) {
      onStroke('konec', stroke.last, event);
      stroke = null;
    }
  }
  canvas.addEventListener('pointerup', otpustit);
  canvas.addEventListener('pointercancel', (event) => {
    if (stroke) { onStroke('otmena', stroke.last, event); stroke = null; }
    pointers.delete(event.pointerId);
    pinch = null;
    pan = null;
  });
  canvas.addEventListener('pointerleave', () => { hover = null; pozhalovat(); });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const r = canvas.getBoundingClientRect();
    const f = Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.01 : 0.004));
    mashtab(f, event.clientX - r.left, event.clientY - r.top);
  }, { passive: false });

  window.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { svobodno = true; e.preventDefault(); } });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') svobodno = false; });
  new ResizeObserver(razmer).observe(box);

  razmer();
  return { pozhalovat, vpisat, mashtab, cam, canvas };
}
