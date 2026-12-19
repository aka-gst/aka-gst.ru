/*
 * Сцена: что сделало заклинание — ядро снаряда фигурой вещества
 * (spellCore), снаряды, конус, луч, вспышка, ток по воде, оглушённые,
 * кольца попаданий, искры, пар и пыль (spellLayer).
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import * as M from '../math.js';
import { Builder, Geo, Node } from '../engine.js';
import { spellLook, lookByColour, trailParticles, burstParticles, VID_K } from '../vid-zaklinaniy.js';
import { T, levelOf } from './obshchee.js';
/* Пар кадрами атласа (06.10, src/view3d/vfx/ogon.js). */
import { parOblako } from '../vfx/ogon.js';

/* ---------------------------------------------------------
   ЧТО СДЕЛАЛО ЗАКЛИНАНИЕ
   ---------------------------------------------------------
   Всё ниже читается из настоящего состояния мира — того же, что рисует
   плоский вид (render.js: drawBullets, drawBlasts, drawPops, drawClouds):
   снаряды, вспышки форм (конус, луч, круг), кольца попаданий, искры, пар
   и пыль. Ничего не придумывается сверх мира: если мир не родил вспышку,
   её нет и здесь. Ничего и не пишется в мир.
   --------------------------------------------------------- */

const rgbOf = (c, fallback = '#ffffff') => M.rgb(c || fallback);

/* Клин конуса — кольцо от нуля с нужной дугой, кешируется по дуге. */
const wedgeCache = new Map();
function wedgeKey(renderer, arc) {
  const key = `wedge${arc.toFixed(3)}`;
  if (!wedgeCache.has(key)) {
    wedgeCache.set(key, true);
    renderer.register(key, new Builder().add(Geo.ring(0, 1, arc, 18), M.identity()).data);
  }
  return key;
}

let spellRenderer = null;
/* createLiveScene ставит рендерер слоя заклинаний (импорт не переписать). */
export function setSpellRenderer(r) { spellRenderer = r; }

/*
 * Ядро снаряда — фигурой своего вещества (vid-zaklinaniy.js, отзыв 04.10,
 * п.17): угли — вытянутое пламя, вода — капля, ветер — крутящиеся
 * кольца, земля — кувыркающийся ком, молния — трескучий крест, стужа —
 * льдинка, пар — клуб, грязь — шлепок, песок — сечка, магнит — кольцо.
 * holder смотрит по полёту: локальный x — вперёд (как у луча ниже).
 */
function spellCore(look, x, y, z, dx, dz, time, seed, root) {
  const c = look ? look.colour : [1, 1, 1];
  const holder = new Node();
  holder.position = [x, y, z];
  holder.rotation = [0, -Math.atan2(dz, dx), 0];
  /* Ядро заклинания героя крупнее (10.12, VID_K в vid-zaklinaniy.js): при
     ближней камере оно было точкой. Чужие пули — как были. */
  if (look) { const k = 0.8 * VID_K.razmer; holder.scale = [k, k, k]; }
  root.add(holder);
  const add = (geo, mat, pos, scale, rot) => {
    const n = holder.add(new Node(geo, mat));
    n.position = pos; n.scale = scale;
    if (rot) n.rotation = rot;
    return n;
  };
  const glowMat = (col, e = 2.2, a = 0.9) => ({ color: col, emissive: e, alpha: a, additive: true });
  const spin = time * 9 + seed;
  switch (look ? look.primary : 'spark') {
    case 'ember':
      add('sphere', glowMat(c), [-0.06, 0, 0], [0.22, 0.13, 0.13]);
      add('sphere', glowMat([1, 0.95, 0.7], 1.6, 0.85), [0.02, 0, 0], [0.07, 0.07, 0.07]);
      break;
    case 'magma':
      add('sphere', { color: c, emissive: 1.6, alpha: 1 }, [0, -0.02, 0], [0.15, 0.12, 0.15]);
      add('sphere', { color: [0.22, 0.07, 0.03], emissive: 0, alpha: 1 }, [-0.05, 0.05, 0], [0.1, 0.06, 0.1]);
      break;
    case 'drop':
      add('sphere', { color: mixRgb(c, [0.2, 0.5, 1], 0.4), emissive: 0.9, alpha: 0.85 }, [0, 0, 0], [0.18, 0.1, 0.1]);
      add('sphere', glowMat([1, 1, 1], 1.4, 0.7), [0.05, 0.04, 0], [0.03, 0.03, 0.03]);
      break;
    case 'swirl':
      add('torus', glowMat(c, 1.5, 0.9), [0, 0, 0], [0.16, 0.6, 0.16], [spin, 0, Math.PI / 2]);
      add('torus', glowMat(c, 1.5, 0.7), [-0.08, 0, 0], [0.11, 0.6, 0.11], [-spin * 1.3, 0, Math.PI / 2]);
      break;
    case 'rock':
      add('shard', { color: mixRgb(c, [0.35, 0.27, 0.2], 0.6), emissive: 0.15, alpha: 1 }, [0, 0, 0], [0.16, 0.16, 0.16], [spin * 0.8, spin * 0.6, 0]);
      break;
    case 'zigzag':
      add('sphere', glowMat([1, 1, 0.85], 2.6, 0.95), [0, 0, 0], [0.08, 0.08, 0.08]);
      for (const k of [0, 1]) add('cylinder', glowMat(c, 2.2, 0.9), [0, 0, 0], [0.015, 0.36, 0.015], [Math.floor(time * 30 + seed) * 1.7 + k * 1.3, 0, 0.8 + k * 1.4]);
      break;
    case 'flake':
      add('shard', { color: [0.86, 0.96, 1], emissive: 0.9, alpha: 0.95 }, [0, 0, 0], [0.11, 0.15, 0.11], [0, spin * 0.5, 0.4]);
      add('sphere', glowMat(c, 1.2, 0.35), [0, 0, 0], [0.16, 0.16, 0.16]);
      break;
    case 'puff':
      add('sphere', { color: [0.86, 0.89, 0.93], emissive: 0.35, alpha: 0.55 }, [0, 0, 0], [0.17, 0.15, 0.17]);
      break;
    case 'blob':
      add('sphere', { color: mixRgb(c, [0.25, 0.18, 0.1], 0.5), emissive: 0.1, alpha: 1 }, [0, -0.02, 0], [0.16 + 0.02 * Math.sin(time * 18), 0.1, 0.15]);
      break;
    case 'grain':
      add('sphere', glowMat(c, 1.4, 0.8), [0, 0, 0], [0.08, 0.08, 0.08]);
      break;
    case 'ring':
      add('torus', glowMat(c, 1.8, 0.9), [0, 0, 0], [0.12 + 0.05 * Math.sin(time * 12), 0.6, 0.12 + 0.05 * Math.sin(time * 12)], [0, 0, Math.PI / 2]);
      add('sphere', glowMat(c, 2, 0.9), [0, 0, 0], [0.06, 0.06, 0.06]);
      break;
    default:
      /* Прежний вид (чужие снаряды, неизвестное вещество): шар и белая сердцевина. */
      add('sphere', glowMat(c), [0, 0, 0], [0.14, 0.14, 0.14]);
      add('sphere', { color: [1, 1, 1], emissive: 1.5, alpha: 0.8, additive: true, unlit: 1 }, [0, 0, 0], [0.06, 0.06, 0.06]);
  }
}

const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DARK_SHAPES = new Set(['rock', 'blob', 'puff']);
const pushAll = (dst, src) => { for (let i = 0; i < src.length; i += 1) dst.push(src[i]); };

export const SOSTOYANIE_NA_TELE = { on: true };

export const PAR = { on: true };
export const DUGI = { on: true };
export function spellLayer(world, root, lights, particles, soft, time, sprites = null) {
  /*
   * Снаряд: ядро фигурой вещества, хвост его формой и движением
   * (vid-zaklinaniy.js), свет его цвета. Чужие снаряды (стрелки) и
   * снаряды без вещества — прежним шаром с шестью искрами.
   */
  for (const bullet of world.bullets || []) {
    const c = rgbOf(bullet.colour);
    const x = bullet.x / T, z = bullet.y / T;
    const look = bullet.from === 'player' && bullet.substance ? spellLook(bullet.substance) : null;
    const v = Math.hypot(bullet.vx || 0, bullet.vy || 0) || 1;
    const dx = (bullet.vx || 0) / v, dz = (bullet.vy || 0) / v;
    const seed = ((bullet.ox || 0) * 0.13 + (bullet.oy || 0) * 0.07) % 97;
    spellCore(look, x, 0.7, z, dx, dz, time, seed, root);
    if (look) {
      const tp = trailParticles(look, x, 0.7, z, dx, dz, time, seed);
      pushAll(particles, tp.glow);
      pushAll(soft, tp.soft);
    } else {
      const vx = (bullet.vx || 0) / T, vz = (bullet.vy || 0) / T;
      for (let k = 1; k <= 6; k += 1) {
        const back = k * 0.014;
        particles.push(x - vx * back, 0.7, z - vz * back, c[0], c[1], c[2], 0.75 * (1 - k / 7), 0.11 * (1 - k / 9));
      }
    }
    lights.push({ pos: [x, 0.8, z], color: c, power: look && DARK_SHAPES.has(look.primary) ? 0.7 : 1.5, range: 3.8 });
  }

  for (const blast of world.blasts || []) {
    const t = M.clamp(1 - blast.life / (blast.span || 0.3), 0, 1);
    const fade = 1 - t;
    const c = rgbOf(blast.colour);
    if (blast.kind === 'cone' && spellRenderer) {
      /* Конус: клин на полу и такой же над ним, расходится и гаснет. */
      const arc = blast.arc || 1;
      const reach = (blast.reach || 124) / T * (0.6 + t * 0.4);
      const holder = new Node();
      holder.position = [blast.x / T, 0, blast.y / T];
      holder.rotation = [0, Math.PI / 2 - (blast.angle || 0) - arc / 2, 0];
      const key = wedgeKey(spellRenderer, arc);
      /* Клин был 0.5 / 0.28 сложением — ЖАР по коридору выжигал кадр
         добела (дым v9); 0.34 / 0.18 — клин виден, пол под ним тоже. */
      for (const [y, a] of [[0.05, 0.34], [0.55, 0.18]]) {
        const w = holder.add(new Node(key, { color: c, emissive: 1.2, alpha: a * fade, additive: true, unlit: 1 }));
        w.position = [0, y, 0]; w.scale = [reach, 1, reach];
      }
      root.add(holder);
      /* Внутри клина — разлёт формой вещества (угли вверх, капли вниз…),
         три очага вдоль конуса; вещество не узнано — прежние искры. */
      const look = lookByColour(blast.colour);
      if (look) {
        for (let i = 0; i < 3; i += 1) {
          const a = (blast.angle || 0) + (i - 1) * arc * 0.3;
          const r = reach * (0.35 + 0.25 * i);
          const b = burstParticles(look, blast.x / T + Math.cos(a) * r, 0.35, blast.y / T + Math.sin(a) * r, t, i * 5.1, reach * 0.22);
          pushAll(particles, b.glow); pushAll(soft, b.soft);
        }
      } else {
        for (let i = 0; i < 10; i += 1) {
          const a = (blast.angle || 0) + (M.hash2(i, 7) - 0.5) * arc;
          const r = reach * (0.3 + 0.7 * M.hash2(i, 3));
          particles.push(blast.x / T + Math.cos(a) * r, 0.25 + 0.6 * M.hash2(3, i), blast.y / T + Math.sin(a) * r, c[0], c[1], c[2], 0.8 * fade, 0.12);
        }
      }
      lights.push({ pos: [blast.x / T + Math.cos(blast.angle || 0) * reach * 0.5, 0.6, blast.y / T + Math.sin(blast.angle || 0) * reach * 0.5], color: c, power: 2.2 * fade, range: 4.5 });
    } else if (blast.kind === 'beam') {
      /* Луч: светящийся цилиндр от посоха до конца линии, белая сердцевина. */
      const x1 = blast.x / T, z1 = blast.y / T, x2 = blast.x2 / T, z2 = blast.y2 / T;
      const len = Math.hypot(x2 - x1, z2 - z1);
      const a = Math.atan2(z2 - z1, x2 - x1);
      const holder = new Node();
      holder.position = [(x1 + x2) / 2, 0.75, (z1 + z2) / 2];
      holder.rotation = [0, -a, 0];
      for (const [r, col, alpha] of [[0.16 * fade + 0.04, c, 0.55], [0.05 * fade + 0.02, [1, 1, 1], 0.9]]) {
        const n = holder.add(new Node('cylinder', { color: col, emissive: 1.6, alpha: alpha * fade, additive: true, unlit: 1 }));
        n.rotation = [0, 0, Math.PI / 2];
        n.scale = [r, len, r];
      }
      root.add(holder);
      for (let s = 0; s <= len; s += 1.5) {
        lights.push({ pos: [x1 + Math.cos(a) * s, 0.8, z1 + Math.sin(a) * s], color: c, power: 1.6 * fade, range: 3 });
      }
      for (let i = 0; i < 14; i += 1) {
        const s = M.hash2(i, 11) * len;
        particles.push(x1 + Math.cos(a) * s, 0.75 + (M.hash2(i, 5) - 0.5) * 0.3, z1 + Math.sin(a) * s, c[0], c[1], c[2], fade, 0.09);
      }
      /* Вдоль луча — его вещество: огонь сыплет углями, вода каплет. */
      const look = lookByColour(blast.colour);
      if (look) {
        for (let s = 1; s <= len; s += 2) {
          const b = burstParticles(look, x1 + Math.cos(a) * s, 0.7, z1 + Math.sin(a) * s, t, s * 1.7, 0.45);
          pushAll(particles, b.glow); pushAll(soft, b.soft);
        }
      }
    } else if (blast.kind === 'nova') {
      /* Вспышка: кольцо по полу расходится до радиуса, шар света гаснет. */
      const tint = rgbOf(blast.tint || blast.colour);
      const R = (blast.radius || 104) / T;
      const ringN = new Node('ring', { color: tint, emissive: 1.5, alpha: 0.9 * fade, additive: true, unlit: 1 });
      ringN.position = [blast.x / T, 0.06, blast.y / T];
      const r = R * (0.3 + t * 0.8);
      ringN.scale = [r, 1, r];
      root.add(ringN);
      const flash = new Node('sphere', { color: tint, emissive: 1.2, alpha: 0.32 * fade, additive: true, unlit: 1 });
      flash.position = [blast.x / T, 0.5, blast.y / T];
      flash.scale = [r * 0.8, r * 0.55, r * 0.8];
      root.add(flash);
      lights.push({ pos: [blast.x / T, 0.9, blast.y / T], color: tint, power: 3 * fade, range: R + 2.5 });
      const look = lookByColour(blast.tint || blast.colour);
      if (look) {
        const b = burstParticles(look, blast.x / T, 0.4, blast.y / T, t, 3.3, r);
        pushAll(particles, b.glow); pushAll(soft, b.soft);
      }
    }
  }

  /*
   * Ток по воде: world.charged — лужа под разрядом прямо сейчас (полсекунды),
   * world.residual — остаточный ток (2,6 с, по нему ещё бьёт). Это то же,
   * что рисует плоский вид (render.js): без этого молния в лужу на кадре
   * была видна только упавшим стражем — вода, через которую ударило,
   * оставалась синей и немой.
   */
  for (const [field, strong] of [[world.charged, true], [world.residual, false]]) {
    if (!field || !field.tiles) continue;
    const k = M.clamp(field.life / (field.max || 0.5), 0, 1);
    for (const i of field.tiles) {
      const x = (i % world.w) + 0.5, z = Math.floor(i / world.w) + 0.5;
      const n = M.hash2(i, Math.floor(time * 24));
      if (strong) {
        const f = new Node('frame', { color: [1, 0.92, 0.45], emissive: 1.6, alpha: 0.7 * k, additive: true, unlit: 1 });
        f.position = [x, levelOf(world.tiles[i]) + 0.04, z]; f.scale = [0.9, 1, 0.9];
        root.add(f);
      }
      if (n < (strong ? 0.9 : 0.25)) {
        particles.push(x + (M.hash2(i, 3 + Math.floor(time * 30)) - 0.5) * 0.8, 0.06 + 0.1 * n, z + (M.hash2(5, i + Math.floor(time * 30)) - 0.5) * 0.8,
          1, 0.95, 0.55, (strong ? 1 : 0.5) * k, strong ? 0.16 : 0.08);
      }
    }
    if (strong) lights.push({ pos: [field.x / T, 0.6, field.y / T], color: [1, 0.9, 0.5], power: 2.4 * k, range: 5 });
  }
  /*
   * Состояние — на самом теле (10.12, Рот: «враг реагирует на каждую стихию
   * по-своему — горит, мокнет, искрит, и это видно»; образец — Divinity:
   * Original Sin 2, где горящий, мокрый и замёрзший читаются по фигуре).
   * До 10.12 горение и мокрость были только пятном на полу (metki.js,
   * stateMark): с ближней камерой пятно закрывала сама фигура. Теперь:
   * горит — языки пламени вверх по фигуре и свет; мокрый — капли вниз;
   * хрупкий (лёд) — иней искрами. Пятна на полу остаются.
   * SOSTOYANIE_NA_TELE.on = false — как до 10.12.
   */
  if (SOSTOYANIE_NA_TELE.on) {
    const tik = Math.floor(time * 20);
    for (const body of [world.player, ...(world.enemies || [])]) {
      if (!body || body.alive === false) continue;
      const bx = body.x / T, bz = body.y / T, sd = (body.x * 0.13 + body.y * 0.07) % 53;
      if (body.burning > 0) {
        for (let j = 0; j < 14; j += 1) {
          const ph = (time * 1.6 + j / 14) % 1;
          const a = M.hash2(j, sd) * Math.PI * 2, r = 0.26 * (1 - ph) + 0.06;
          soft.push(bx + Math.cos(a) * r, 0.25 + ph * 1.5, bz + Math.sin(a) * r, 1, 0.35 + 0.45 * (1 - ph), 0.05, 0.95 * (1 - ph), 0.32 * (1 - 0.5 * ph));
        }
        lights.push({ pos: [bx, 1.1, bz], color: [1, 0.55, 0.2], power: 2.6, range: 3.4 });
      } else if ((body.wet || 0) > 0) {
        for (let j = 0; j < 9; j += 1) {
          const ph = (time * 1.3 + j / 9) % 1;
          const a = M.hash2(j, sd + 7) * Math.PI * 2;
          soft.push(bx + Math.cos(a) * 0.22, 1.3 - ph * 1.25, bz + Math.sin(a) * 0.22, 0.15, 0.45, 0.95, 0.95 * (1 - ph * 0.5), 0.13);
        }
      }
      if ((body.brittle || 0) > 0) {
        for (let j = 0; j < 6; j += 1) {
          const n = M.hash2(j + tik, sd);
          particles.push(bx + (n - 0.5) * 0.5, 0.3 + M.hash2(j, tik) * 1.3, bz + (M.hash2(tik, j) - 0.5) * 0.5, 0.75, 0.95, 1, 0.6 + 0.4 * n, 0.12);
        }
      }
    }
  }
  /*
   * Пар, где вода погасила огонь (11.12, Рот, волна 13: «реакция стихий
   * бедно»; образец — Divinity: Original Sin 2, вода по огню = облако пара).
   * До 11.12 огонь просто пропадал, был только звук. Теперь 1,8 с белое
   * облако клубится вверх и расползается, со вспышкой тёплого света в первый
   * миг. world.fxPar кладёт src/mir/sled.js; PAR.on = false — как было.
   */
  /*
   * Сухая трава и искра перекида (src/mir/perekid.js): дорожка видна до
   * огня — соломенные былинки по клеткам; горящая перекидывает огонь искрой,
   * которая летит дугой ровно столько, сколько ждёт сосед (0,5 с).
   */
  if (world.goryuchee) {
    for (const i of world.goryuchee) {
      const x = i % world.w, z = Math.floor(i / world.w);
      for (let j = 0; j < 7; j += 1) {
        particles.push(x + M.hash2(i, j), 0.05 + 0.05 * M.hash2(j, i), z + M.hash2(j + 9, i), 0.85, 0.66, 0.3, 0.55, 0.07);
      }
    }
  }
  if (world.fxIskry && world.fxIskry.length) {
    const now = world.time || 0;
    world.fxIskry = world.fxIskry.filter((f) => now - f.t0 < f.dur);
    for (const f of world.fxIskry) {
      const s = (now - f.t0) / f.dur;
      for (let k = 0; k < 6; k += 1) {
        const q = Math.max(0, s - k * 0.07);
        particles.push(f.a[0] + (f.b[0] - f.a[0]) * q, 0.3 + 1.1 * Math.sin(Math.PI * q), f.a[1] + (f.b[1] - f.a[1]) * q, 1, 0.55 + 0.07 * k, 0.15, 1 - k * 0.14, k === 0 ? 0.3 : 0.13);
      }
      lights.push({ pos: [f.a[0] + (f.b[0] - f.a[0]) * s, 0.3 + 1.1 * Math.sin(Math.PI * s), f.a[1] + (f.b[1] - f.a[1]) * s], color: [1, 0.55, 0.2], power: 2.4, range: 3 });
    }
  }
  if (PAR.on && world.fxPar && world.fxPar.length) {
    const now = world.time || 0;
    world.fxPar = world.fxPar.filter((p) => now - p.t0 < 2.6);
    for (const p of world.fxPar) {
      const t = (now - p.t0) / 2.6, px = p.x / T, pz = p.y / T, n = Math.round(34 * p.sila);
      for (let j = 0; j < n; j += 1) {
        const a = M.hash2(j, Math.floor(p.t0 * 10)) * Math.PI * 2, r = (0.35 + 1.4 * t) * (0.4 + 0.6 * M.hash2(Math.floor(p.t0 * 10), j)) * Math.sqrt(p.sila);
        soft.push(px + Math.cos(a) * r, 0.25 + t * (1.8 + 2 * M.hash2(j, 7)), pz + Math.sin(a) * r, 0.94, 0.96, 1, 0.9 * (1 - t * t), 0.45 + 0.75 * t);
      }
      if (t < 0.25) lights.push({ pos: [px, 0.6, pz], color: [1, 0.85, 0.7], power: 2 * (1 - t / 0.25), range: 3.5 });
    }
  }
  /*
   * Дуги тока (11.12, Рот, волна 16: «видно, кто получил разряд»; образец —
   * Divinity: Original Sin 2, электрифицированная лужа: ломаная молния по
   * поверхности прыгает к каждому, кто в ней стоит). До 11.12 лужа вспыхивала
   * плоской сеткой клеток, а кого ударило — читалось только по падению.
   * Теперь от точки удара к каждому ударенному — ломаная дуга 0,45 с, белая
   * сердцевина в голубом ореоле, дрожит 20 раз в секунду, у тела — сноп искр.
   * world.fxDugi кладёт src/mir/razryad.js; DUGI.on = false — как было.
   */
  if (DUGI.on && world.fxDugi && world.fxDugi.length) {
    const now = world.time || 0;
    world.fxDugi = world.fxDugi.filter((d) => now - d.t0 < (d.span || 0.45));
    for (const [di, d] of world.fxDugi.entries()) {
      const fade = M.clamp(((d.span || 0.45) - (now - d.t0)) / 0.3, 0, 1), tik = Math.floor(now * 20);
      const x1 = d.x1 / T, z1 = d.y1 / T, x2 = d.x2 / T, z2 = d.y2 / T;
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(3, Math.ceil(len / 0.45));
      const nx = -(z2 - z1) / (len || 1), nz = (x2 - x1) / (len || 1);
      const pts = [];
      for (let i = 0; i <= n; i += 1) {
        const s = i / n, off = (i === 0 || i === n) ? 0 : (M.hash2(i + di * 31, tik) - 0.5) * 0.7;
        pts.push([x1 + (x2 - x1) * s + nx * off, 0.12 + 0.75 * s * s, z1 + (z2 - z1) * s + nz * off]);
      }
      for (let i = 0; i < n; i += 1) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1];
        const l = Math.hypot(bx - ax, bz - az) || 0.01;
        const holder = new Node();
        holder.position = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2];
        holder.rotation = [0, -Math.atan2(bz - az, bx - ax), 0];
        for (const [r, col, alpha] of [[0.13, [0.35, 0.7, 1], 0.32], [0.045, [1, 1, 1], 0.9]]) {
          const c = holder.add(new Node('cylinder', { color: col, emissive: 1.3, alpha: alpha * fade, additive: true, unlit: 1 }));
          c.rotation = [0, 0, Math.PI / 2]; c.scale = [r, l, r];
        }
        root.add(holder);
      }
      for (let j = 0; j < 10; j += 1) {
        const a = M.hash2(j, tik + di) * Math.PI * 2, r = 0.2 + 0.5 * M.hash2(tik, j);
        particles.push(x2 + Math.cos(a) * r, 0.3 + 1.1 * M.hash2(j, 3 + tik), z2 + Math.sin(a) * r, 0.8, 0.95, 1, fade, 0.1);
      }
      lights.push({ pos: [x2, 0.9, z2], color: [0.6, 0.85, 1], power: 1.4 * fade, range: 3 });
    }
  }
  /* Оглушённый разрядом трещит искрами (body.zap — таймер мира). */
  for (const body of [world.player, ...(world.enemies || []), ...(world.corpses || [])]) {
    if (!body || !(body.zap > 0)) continue;
    for (let j = 0; j < 5; j += 1) {
      const a = M.hash2(j, Math.floor(time * 20)) * Math.PI * 2;
      particles.push(body.x / T + Math.cos(a) * 0.3, 0.3 + 0.9 * M.hash2(Math.floor(time * 20), j), body.y / T + Math.sin(a) * 0.3,
        1, 0.92, 0.5, 0.9, 0.07);
    }
  }

  /* Кольцо попадания: там, где удар что-то нашёл, и только тогда. */
  for (const ring of world.pops || []) {
    const t = M.clamp(1 - ring.life / (ring.span || 0.22), 0, 1);
    const c = rgbOf(ring.colour);
    const n = new Node('ring', { color: c, emissive: 1.4, alpha: 0.95 * (1 - t), additive: true, unlit: 1 });
    const r = (ring.r + (ring.max - ring.r) * t) / T;
    n.position = [ring.x / T, 0.5, ring.y / T]; n.scale = [r, 1, r];
    root.add(n);
    /* Попадание — разлётом формы вещества: что прилетело, видно и по удару. */
    const look = lookByColour(ring.colour);
    if (look) {
      /* Попадание заклинания заметно (10.12, Рот: «заметные эффекты попаданий»):
         было — кольцо 0,22 с и разлёт 0,7 клетки, на экране не читалось.
         Стало — вспышка света цветом вещества по стенам и полу, разлёт вдвое
         шире и волна по земле. Чужие удары (без вещества) — как были. */
      const b = burstParticles(look, ring.x / T, 0.5, ring.y / T, t, (ring.x * 0.3 + ring.y * 0.7) % 31, 1.4);
      pushAll(particles, b.glow); pushAll(soft, b.soft);
      lights.push({ pos: [ring.x / T, 0.7, ring.y / T], color: c, power: 3.4 * (1 - t), range: 4.5 });
      const g = new Node('ring', { color: c, emissive: 1.1, alpha: 0.6 * (1 - t), additive: true, unlit: 1 });
      const rg = r * 1.9; g.position = [ring.x / T, 0.06, ring.y / T]; g.scale = [rg, 1, rg];
      root.add(g);
    }
  }

  /* Искры мира (удары, брызги) — точками на высоте пояса. */
  for (const sp of world.particles || []) {
    const c = rgbOf(sp.color);
    const life = Math.max(0, Math.min(1, sp.life / (sp.max || 0.5)));
    particles.push(sp.x / T, 0.25 + 0.35 * life, sp.y / T, c[0], c[1], c[2], life, 0.05 * (sp.size || 1.5));
  }

  /*
   * Пар и пыль — объёмом, а не пятном: несколько мягких клубов на высоте
   * тела, обычным смешиванием, а не сложением — облако прячет то, что за
   * ним, как и в мире (cloudsBlock закрывает взгляд).
   */
  for (const cl of world.clouds || []) {
    /* Пар — клубами атласа par-oblako, когда он пришёл (пыль — точками
       и однократной вспышкой, vfx/vspyshki.js). */
    if (cl.kind !== 'dust' && sprites && parOblako(sprites, cl, time)) continue;
    const life = Math.max(0, Math.min(1, cl.life / (cl.span || 4)));
    const tone = cl.kind === 'dust' ? [0.58, 0.48, 0.34] : [0.8, 0.86, 0.92];
    const R = (cl.r || 40) / T * (1 + (1 - life) * 0.5);
    for (let i = 0; i < 7; i += 1) {
      const a = i * 2.4 + M.hash2(i, Math.round(cl.x)) * 2 + time * 0.15;
      const rr = i === 0 ? 0 : R * (0.35 + 0.35 * M.hash2(i, 9));
      const y = 0.35 + 0.9 * M.hash2(i, 4) + 0.06 * Math.sin(time * 0.8 + i);
      soft.push(cl.x / T + Math.cos(a) * rr, y, cl.y / T + Math.sin(a) * rr, tone[0], tone[1], tone[2], 0.42 * life, R * 1.25);
    }
  }
}
