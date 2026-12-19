/*
 * Сцена: звери шептуна (крыса, собака) и метка захвата (этап 7, 27.10;
 * мир — src/sheptun/zveri.js, src/sheptun/zahvat.js).
 *
 * МОДЕЛИ ГЛАЗ (этап 24, 27.10 вечер; assets/models/mir/, в метрах, без
 * рига): состояние — подменой модели, движение — кодом. Полкан идёт или
 * тянет — polkan_stoit, стоит на месте — polkan_sidit; крыса бежит —
 * krysa_bezhit, сидит — krysa_sidit. Письмо в зубах (часть «Bumaga» и
 * нитка) видно, только когда крыса несёт письмо (world.pisma, u — её id).
 * Нет модели (не загрузилась, этаж без неё) — прежние фигуры из
 * примитивов: крыса — серый комок с хвостом, собака — рыжее тело на лапах.
 *
 * Метка захвата: под захваченным телом — фиолетовое кольцо (цвет
 * «присел», шептун тих), под стоящим телом героя — тусклое: оно без
 * присмотра.
 */

import { Node } from '../engine.js';
import { T, C } from './obshchee.js';
import { uzlyPropa } from './propy.js';
import { METROV_NA_EDINICU } from '../masshtab.js';

const ME = 1 / METROV_NA_EDINICU;
/* Ниже — стоит (точек/с): шаг мира дрожит, а сидящая собака не ёрзает. */
const STOIT_NIZHE = 5;

/* Модель позы зверя: какое тело сейчас и несёт ли письмо. */
export function pozaZverya(world, z, skorost) {
  const idyot = skorost > STOIT_NIZHE;
  if (z.vid === 'krysa') {
    const pismo = (world.pisma || []).some((p) => p.u === z.id);
    return { id: idyot ? 'mir/krysa_bezhit' : 'mir/krysa_sidit', pismo, idyot };
  }
  /* Собака тянет за штанину или кормится стоя — стоит; иначе по ходу. */
  const stoit = idyot || Boolean(z.tyanet);
  return { id: stoit ? 'mir/polkan_stoit' : 'mir/polkan_sidit', pismo: false, idyot };
}

function part(parent, geo, color, pos, scale, extra = {}) {
  const n = new Node(geo, { color, ...extra });
  n.position = pos;
  n.scale = scale;
  if (extra.rot) n.rotation = extra.rot;
  parent.add(n);
  return n;
}

/* Голова — по +z (поворот как у фигур: [0, π/2 − угол, 0]). */
function sdelat(vid) {
  const root = new Node();
  if (vid === 'krysa') {
    const sh = C('#5d5550');
    part(root, 'sphere', sh, [0, 0.07, 0], [0.09, 0.07, 0.14]);
    part(root, 'sphere', C('#6b625c'), [0, 0.08, 0.13], [0.055, 0.05, 0.07]);
    part(root, 'sphere', C('#d98c8c'), [0, 0.075, 0.2], [0.015, 0.015, 0.015], { emissive: 0.2 });
    part(root, 'cylinder', C('#b98a84'), [0, 0.03, -0.24], [0.012, 0.22, 0.012], { rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) part(root, 'sphere', C('#8a7c75'), [s * 0.04, 0.12, 0.12], [0.025, 0.025, 0.012]);
    return root;
  }
  const sh = C('#8a5a2e');
  const tyomn = C('#5f3c1d');
  part(root, 'sphere', sh, [0, 0.3, 0], [0.13, 0.12, 0.26]);
  part(root, 'sphere', sh, [0, 0.42, 0.27], [0.1, 0.09, 0.11]);
  part(root, 'sphere', tyomn, [0, 0.39, 0.37], [0.05, 0.045, 0.06]);
  for (const s of [-1, 1]) part(root, 'sphere', tyomn, [s * 0.07, 0.5, 0.25], [0.03, 0.05, 0.02]);
  for (const [x, z] of [[-0.07, 0.15], [0.07, 0.15], [-0.07, -0.15], [0.07, -0.15]]) {
    part(root, 'cylinder', tyomn, [x, 0.12, z], [0.03, 0.24, 0.03]);
  }
  part(root, 'cylinder', sh, [0, 0.38, -0.3], [0.02, 0.18, 0.02], { rot: [-0.7, 0, 0] });
  return root;
}

export function createZveriSloy() {
  const uzly = new WeakMap();
  /* Узлы моделей — по зверю и позе (подмена модели — смена узла). */
  const modeli = new WeakMap();
  const proshloe = new WeakMap();
  const uzelModeli = (z, id, lib) => {
    let po = modeli.get(z);
    if (!po) { po = new Map(); modeli.set(z, po); }
    if (!po.has(id)) po.set(id, uzlyPropa(lib, id));
    return po.get(id);
  };
  const metkaTela = new Node('ring', { color: C('#b483ff'), emissive: 0.8, alpha: 0.8, additive: true, unlit: 1 });
  const metkaGeroya = new Node('ring', { color: C('#b483ff'), emissive: 0.3, alpha: 0.35, additive: true, unlit: 1 });
  return function zveriSloy(world, root, time, lib = null) {
    for (const z of world.zveri || []) {
      if (z.alive === false) continue;
      /* Скорость — по ходу между кадрами (захваченную крысу двигает ввод,
         а не z.vx) или по скорости мира, что больше. */
      const pr = proshloe.get(z);
      const dt = pr ? time - pr.t : 0;
      const poHodu = dt > 0 && dt < 0.5 ? Math.hypot(z.x - pr.x, z.y - pr.y) / dt : 0;
      proshloe.set(z, { x: z.x, y: z.y, t: time });
      const skorost = Math.max(poHodu, Math.hypot(z.vx || 0, z.vy || 0));
      const poza = pozaZverya(world, z, skorost);
      let n = lib && lib.has(poza.id) ? uzelModeli(z, poza.id, lib) : null;
      if (n) {
        if (z.vid === 'krysa') for (const c of n.children) if (c.imya === 'Bumaga' || c.imya === 'Nitka') c.visible = poza.pismo;
        n.scale = [ME, ME, ME];
      } else {
        n = uzly.get(z);
        if (!n) { n = sdelat(z.vid); uzly.set(z, n); }
      }
      n.poza = poza.id;
      /* Шаг — лёгкое покачивание на ходу. */
      n.position = [z.x / T, poza.idyot ? Math.abs(Math.sin(time * 14)) * 0.03 : 0, z.y / T];
      n.rotation = [0, Math.PI / 2 - (z.angle || 0), 0];
      root.add(n);
    }
    const zh = world.zahvat;
    if (zh && zh.sosud) {
      const s = 0.45 + 0.05 * Math.sin(time * 5);
      metkaTela.position = [zh.sosud.x / T, 0.04, zh.sosud.y / T];
      metkaTela.scale = [s, 1, s];
      root.add(metkaTela);
      if (world.player && world.player.alive) {
        metkaGeroya.position = [world.player.x / T, 0.035, world.player.y / T];
        metkaGeroya.scale = [0.6, 1, 0.6];
        root.add(metkaGeroya);
      }
    }
  };
}
