/*
 * Изометрия игры: состояния предметов химии мира живым слоем (шаг 3,
 * docs/KHIMIYA.md) и подписи ячеек «Лаборатории» на накладке.
 *
 * Тот же язык, что в плоском виде (src/risovanie/khimiya.js):
 *   обугленность — предмет темнеет степенями (тёмная оболочка поверх);
 *   нагрев       — оранжевый накал, тем ярче, чем ближе к порогу;
 *   горит        — языки пламени поверх;
 *   мокрый       — синеватая плёнка;
 *   заряд        — искры-шарики.
 * Числа — из world.khim; печь этажа (то, что стоит) их не знает.
 */

import { TILE, TILE_SIZE, predmetKletki } from '../../level.js';
import { Node } from '../engine.js';
import { cellHeight } from '../vvod.js';
import * as M from '../math.js';
import { glow } from './konstanty.js';
import { sostoyanieKletki } from '../../laboratoriya.js';
import { plamya } from '../vfx/ogon.js';
import { SLEDY } from '../../mir/sledy-pozhara.js';

/* Где у вещи верх для пламени, если он не высота клетки: дерево горит
   стоя (26.10, материал «ствол») — пламя в кроне, а не у корней, где его
   прячет листва (кроны — scena/derevnya.js, derevo: ~1,3–2,1). */
const VERH_PLAMENI = new Map([[TILE.DEREVO, 1.7]]);

export function khimiyaSloy(world, root, time, sprites = null) {
  const k = world.khim;
  if (!k) return;
  const add = (geo, material, position, scale) => {
    const n = new Node(geo, material);
    n.position = position;
    n.scale = scale;
    root.add(n);
    return n;
  };
  sledyPozhara(world, add, time);
  nositeli(world, add, time, sprites);
  for (let at = 0; at < k.gorit.length; at += 1) {
    const ob = k.obuglen[at];
    const teplo = k.teplo[at];
    const vlaga = k.vlaga[at];
    const zaryad = k.zaryad[at];
    const gorit = k.gorit[at] === 1;
    if (!(ob > 0) && !(teplo > 0.02) && !(vlaga > 0) && !(zaryad > 0) && !gorit) continue;
    const pr = predmetKletki(world.tiles[at]);
    if (!pr) continue;
    const tx = at % world.w;
    const ty = (at / world.w) | 0;
    const h = Math.max(0.3, cellHeight(world, tx, ty));
    const x = tx + 0.5;
    const z = ty + 0.5;
    const mid = [x, h / 2, z];

    if (ob > 0) {
      add('cube', { color: [0.04, 0.025, 0.02], alpha: Math.min(0.85, 0.26 * Math.min(3, ob)), unlit: 1 },
        mid, [0.9, h + 0.02, 0.9]);
    }
    if (vlaga > 0) {
      add('cube', { color: M.rgb('#2a6f9a'), alpha: 0.22 * Math.min(1, vlaga / 3), unlit: 1 }, mid, [0.92, h + 0.03, 0.92]);
    }
    const porog = pr.material.vozgoranie || 3;
    if (teplo > 0.02 || gorit) {
      /* 08.12: оболочка жара — красный отсвет у основания, а не светящийся куб
         целиком (Сергей: «горящий жёлтый куб — заглушка»; с сильным свечением
         постобработки он и вовсе горел жёлтым). Горит — видно по пламени. */
      const a = gorit ? 0.2 : Math.min(0.3, (teplo / porog) * 0.3);
      add('cube', glow('#ff4a1a', a, 0.9), [x, Math.min(0.25, h / 2) / 2 + 0.01, z], [0.97, Math.min(0.25, h / 2), 0.97]);
    }
    /* Горящий предмет — пламя атласом NovaFX, как пожар на полу (vfx/ogon.js);
       конусы — только пока атлас не загрузился. Пламя ставится на верх предмета. */
    const hp = VERH_PLAMENI.get(world.tiles[at]) ?? h;
    if (gorit && sprites && plamya(sprites, x, hp, z, at + 7919, time, { k: 0.85 })) {
      /* нарисовано атласом */
    } else if (gorit) {
      for (let i = 0; i < 3; i += 1) {
        const dx = (i - 1) * 0.22;
        const s = 0.28 + Math.sin(time * 9 + i * 2.1 + at) * 0.08;
        add('cone', glow(i === 1 ? '#ffd25a' : '#ff7a2a', 0.85, 2.2), [x + dx, hp + s * 0.6, z], [0.14, s, 0.14]);
      }
    }
    if (zaryad > 0) {
      for (let i = 0; i < 4; i += 1) {
        const a = time * 18 + i * 1.6 + at;
        add('sphere', glow('#fff08a', Math.min(1, zaryad), 2.6),
          [x + Math.cos(a) * 0.38, h * (0.3 + 0.6 * ((i * 0.37 + time * 3) % 1)), z + Math.sin(a) * 0.38], [0.04, 0.04, 0.04]);
      }
    }
  }
}

/*
 * Последствия пожара (src/mir/sledy-pozhara.js, world.pepel): копоть — серое
 * пятно на полу, зола — тёмная клетка с комьями; первые SLEDY.tleyut с в золе
 * тлеют угли. Плоско, у самого пола: под героем и стражей, сквозь не мешает.
 */
const hesh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
function sledyPozhara(world, add, time) {
  const p = world.pepel;
  if (!p) return;
  for (let at = 0; at < p.length; at += 1) {
    const v = p[at];
    if (!(v > 0)) continue;
    const tx = at % world.w, ty = (at / world.w) | 0;
    const x = tx + 0.5, z = ty + 0.5;
    if (v < 1) {
      add('cube', { color: [0.06, 0.055, 0.05], alpha: 0.55, unlit: 1 }, [x, 0.012, z], [0.96, 0.01, 0.96]);
      continue;
    }
    add('cube', { color: [0.11, 0.1, 0.095], alpha: 0.92, unlit: 1 }, [x, 0.014, z], [1, 0.012, 1]);
    const tleet = world.time - (world.pepelT ? world.pepelT[at] : 0) < SLEDY.tleyut;
    for (let i = 0; i < 3; i += 1) {
      const ux = tx + 0.2 + 0.6 * hesh(tx * 3 + i, ty), uz = ty + 0.2 + 0.6 * hesh(ty * 3 + i, tx);
      if (tleet && hesh(tx + i, ty * 7) > 0.45) add('sphere', glow('#ff5a14', 0.7 + 0.3 * Math.sin(time * 3 + at + i), 1.6), [ux, 0.04, uz], [0.06, 0.035, 0.05]);
      else add('sphere', { color: [0.05, 0.04, 0.035], unlit: 1 }, [ux, 0.035, uz], [0.07, 0.04, 0.06]);
    }
  }
}

/*
 * Вещь со стихией (khimiya, nositeli.js) — видно без текста (Fable 29.11):
 *   огонь  — пламя на вещи и оранжевый накал;
 *   вода   — синий блеск и капли, падающие с вещи;
 *   заряд  — жёлтые искры, бегущие вокруг, и вспышка-кольцо.
 */
function nositeli(world, add, time, sprites) {
  for (const o of world.obekty || []) {
    const st = o.stihiya;
    if (!o.zhiv || !st || !(st.t > 0)) continue;
    const x = o.x / TILE_SIZE, z = o.y / TILE_SIZE;
    const y0 = (o.z || 0) / TILE_SIZE;
    const h = (o.h || 20) / TILE_SIZE;
    const mid = [x, y0 + h / 2, z];
    const w = ((o.forma === 'krug' ? o.r : o.hw) || 10) * 2.2 / TILE_SIZE;
    if (st.el === 'fire') {
      add('cube', glow('#ff6a2a', 0.45, 1.6), mid, [w, h + 0.04, w]);
      if (!(sprites && plamya(sprites, x, y0 + h, z, (o.id || 1) * 7919, time, { k: 0.7 }))) {
        for (let i = 0; i < 3; i += 1) add('cone', glow(i === 1 ? '#ffd25a' : '#ff7a2a', 0.85, 2.2), [x + (i - 1) * 0.12, y0 + h + 0.18, z], [0.1, 0.24 + Math.sin(time * 9 + i) * 0.06, 0.1]);
      }
    } else if (st.el === 'water') {
      add('cube', { color: M.rgb('#4de1ff'), alpha: 0.3 + 0.1 * Math.sin(time * 4), unlit: 1 }, mid, [w * 1.04, h + 0.03, w * 1.04]);
      for (let i = 0; i < 3; i += 1) {
        const f = (time * 1.6 + i / 3) % 1;
        add('sphere', glow('#8ff0ff', 0.8, 1.4), [x + (i - 1) * w * 0.3, y0 + h * (1 - f), z + 0.1], [0.035, 0.05, 0.035]);
      }
    } else if (st.el === 'bolt') {
      add('cube', glow('#fff08a', 0.25 + 0.2 * Math.abs(Math.sin(time * 23)), 2.4), mid, [w * 1.06, h + 0.05, w * 1.06]);
      for (let i = 0; i < 6; i += 1) {
        const a = time * 14 + i * 1.05;
        add('sphere', glow('#fff08a', 1, 2.8), [x + Math.cos(a) * w * 0.7, y0 + h * ((i * 0.37 + time * 4) % 1), z + Math.sin(a) * w * 0.7], [0.04, 0.04, 0.04]);
      }
    }
  }
}

/*
 * Подписи ячеек «Лаборатории» на плоской накладке. Над предметом — имя
 * материала крупно и под ним строка состояния предмета; под манекеном —
 * короткая строка, только если с ним что-то случилось. Плашка под текстом
 * — чтобы строки читались поверх огня и пара.
 */
/* Подписи стендов этажа (level.podpisi: клетка и текст) — «Полигон»
   метрик героя (src/poligon/uroven.js). Тем же видом, что подписи ячеек. */
export function podpisiEtazha(world, g, at) {
  const spisok = world.level && world.level.podpisi;
  if (!spisok) return;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 12px system-ui, sans-serif';
  for (const p of spisok) {
    const t = at(p.x * TILE_SIZE, (p.y + 0.5) * TILE_SIZE, 0.4);
    const w = g.measureText(p.tekst).width + 10;
    g.fillStyle = 'rgba(8,6,14,0.78)';
    g.fillRect(t.x - w / 2, t.y - 9, w, 18);
    g.fillStyle = '#fff3d6';
    g.fillText(p.tekst, t.x, t.y);
  }
  g.restore();
}

export function labPodpisi(world, g, at) {
  if (!world.laboratoriya) return;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const plashka = (text, x, y, font, cvet) => {
    g.font = font;
    const w = g.measureText(text).width + 10;
    g.fillStyle = 'rgba(8,6,14,0.78)';
    g.fillRect(x - w / 2, y - 9, w, 18);
    g.fillStyle = cvet;
    g.fillText(text, x, y);
  };
  for (const kl of world.laboratoriya.kletki) {
    const s = sostoyanieKletki(world, kl);
    const cx = (kl.tx + 0.5) * TILE_SIZE;
    const h = Math.max(0.6, cellHeight(world, kl.tx, kl.ty)) + 0.35;
    const verh = at(cx, (kl.ty + 0.5) * TILE_SIZE, h);
    plashka(s.imya, verh.x, verh.y - 20, '800 16px system-ui, sans-serif', '#fff3d6');
    plashka(s.predmet, verh.x, verh.y, '700 12px system-ui, sans-serif', '#ffd59a');
    if (s.strazh) {
      const niz = at(cx, (kl.strazh[1] + 0.5) * TILE_SIZE, 0);
      plashka(s.strazh, niz.x, niz.y + 16, '700 11px system-ui, sans-serif', '#bfe3ff');
    }
  }
  g.restore();
}
