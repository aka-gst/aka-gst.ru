/*
 * ТЕХНОМАГИЯ — поза героя по костям и посох в меше (27.10, герой в облике
 * Сергея, docs/TZ-GEROY-SERGEY.md). Слово Сергея: присед был сжатием
 * модели по высоте, «герой просто уменьшается». Теперь присед, шаг присев,
 * планирование и руки с ношей — поворотами костей поверх клипа; прыжок и
 * падение — клипами, без двойного подъёма (тело поднимает мир, p.arc).
 *
 * Скелет набора Quaternius: ступни (Foot.L/R) — дети корня, а не голени
 * (запечённая IK). Согнул колено — ступня сама за голенью не пойдёт: слой
 * «ступни за голенью» ставит её на конец голени, как она стояла в клипе,
 * а корень опускается так, чтобы нижняя ступня осталась на полу.
 *
 * Оси сняты замером (оба файла, geroy.glb и mag.glb, — одинаково): поворот
 * вокруг локальной x — бедро вперёд «−», голень назад «+», корпус и шея
 * вперёд «+». Модель смотрит в +z.
 *
 * ГОДНОСТЬ КЛИПА (klipGoden): клип Crouch_Idle и Fall в файле 27.10
 * перенесены с Mixamo так, что таз ушёл от ног (Hips сдвинут, Body — нет:
 * разрыв 1,22 ед. против 0,21 в покое) и ступни отстали от голеней (0,5
 * ед.). Такой клип не играется — вместо него поза по костям; починят
 * клип — игра возьмёт его сама, без правки кода (проверка — tests/geroy.mjs).
 *
 * Ничего не пишет в мир и ничего из него не решает.
 */

import { createPose, resetPose, sampleClip, finishPose, skinPoint, mul } from './gltf.js';

/* Присед: углы при полной глубине (радианы, локальная x). Глубина
   подобрана замером: голова ниже на ~32 % (цель 25–40 %, tests/geroy.mjs). */
export const PRISED = {
  on: true,
  pereh: 0.18,          /* переход стоя ↔ присел, с (цель 0,15–0,2) */
  bedro: -1.15,         /* UpperLeg — бедро вперёд-вверх */
  golen: 1.9,           /* LowerLeg — колено согнуто */
  taz: 0.25,            /* Hips — корпус вперёд (кадр 27.10: при 0,5+0,2+0,15
                           герой кланялся — спина почти горизонтально) */
  zhivot: 0.1,          /* Abdomen */
  grud: 0.05,           /* Torso */
  sheya: -0.2,          /* Neck — голова поднята, смотрит вперёд */
  shag: 0.8,            /* амплитуда «Walk» присев (доля записанной) */
  glubinaShag: 0.8,     /* на ходу сгиб мельче: согнутая нога шагает короче
                           (замер: полный сгиб и 0,55 — ступня ходит на 16 %
                           от шага стоя, видно скольжение) */
};
/*
 * Планирование: руки в стороны, корпус вперёд, ноги вместе. Посох в
 * Т-позе лежит вдоль руки (навершием к плечу) — чтобы он встал торчком,
 * правое предплечье опущено в локте (lokot), кисть прямая: сгиб кисти на
 * 90° читался бы как вывернутая кисть.
 */
export const PLAN_POZA = { pereh: 0.2, ruki: 0.85, naklon: 0.55, nogi: 0.15, lokot: -Math.PI / 2 };
/* Клипы, которые играются, даже если klipGoden их не пропускает, — только
   для кадра «как выглядит сломанный клип» (tools/kadr-geroya.mjs). */
export const KLIP_SILOY = new Set();
/* Ноша: руки из клипа «Carry» поверх шага; ноги — от шага («Carry» —
   стоячий клип; до третьего круга Глаз 27.10 его ступни ещё и отставали от
   голеней на 0,83 ед., теперь 0,02 — как в «Idle», tests/zhiteli-modeli.mjs). */
export const NOSHA_POZA = { pereh: 0.2 };

const RUKI = ['Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Fist.L', 'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Fist.R'];

/* ---------- матрицы ---------- */
function inv(m, o = new Float32Array(16)) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-9;
  o[0] = A / det; o[1] = -(b * i - c * h) / det; o[2] = (b * f - c * e) / det; o[3] = 0;
  o[4] = B / det; o[5] = (a * i - c * g) / det; o[6] = -(a * f - c * d) / det; o[7] = 0;
  o[8] = C / det; o[9] = -(a * h - b * g) / det; o[10] = (a * e - b * d) / det; o[11] = 0;
  o[12] = -(o[0] * m[12] + o[4] * m[13] + o[8] * m[14]);
  o[13] = -(o[1] * m[12] + o[5] * m[13] + o[9] * m[14]);
  o[14] = -(o[2] * m[12] + o[6] * m[13] + o[10] * m[14]); o[15] = 1;
  return o;
}
const tp = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const smooth = (x) => x * x * (3 - 2 * x);
const idx = (skel, name) => {
  /* Имя «Body» носят и кость, и сетка: берём кость (та, что в skel.joints). */
  for (const j of skel.joints) if (skel.nodes[j].name === name) return j;
  const i = skel.byName.get(name);
  return i === undefined ? -1 : i;
};

/* Поворот в собственной системе кости: r ← r · q(ось x, угол). */
function krutitX(pose, i, ang) {
  if (i < 0 || !ang) return;
  const o = i * 4, s = Math.sin(ang / 2), c = Math.cos(ang / 2);
  const x = pose.r[o], y = pose.r[o + 1], z = pose.r[o + 2], w = pose.r[o + 3];
  pose.r[o] = w * s + x * c; pose.r[o + 1] = y * c + z * s; pose.r[o + 2] = z * c - y * s; pose.r[o + 3] = w * c - x * s;
}
/* К позе привязки (руки в стороны у набора — Т-поза) с весом k. */
function kPokoyu(skel, pose, i, k) {
  if (i < 0 || k <= 0) return;
  const r0 = skel.nodes[i].r, o = i * 4;
  let d = 0;
  for (let c = 0; c < 4; c += 1) d += pose.r[o + c] * r0[c];
  const sg = d < 0 ? -1 : 1;
  let len = 0;
  for (let c = 0; c < 4; c += 1) { pose.r[o + c] = pose.r[o + c] * (1 - k) + r0[c] * k * sg; len += pose.r[o + c] ** 2; }
  len = Math.sqrt(len) || 1;
  for (let c = 0; c < 4; c += 1) pose.r[o + c] /= len;
}

/* ---------- годность клипа ---------- */
/* Разрыв таза (Hips от середины бёдер) и щель щиколотки (конец голени от
   ступни) по клипу; годен — если разрыв не больше покоя на 3 % роста, а
   щель — не больше 6 % роста. */
export function klipGoden(k, name) {
  k.godnost = k.godnost || new Map();
  if (k.godnost.has(name)) return k.godnost.get(name);
  const clip = k.clips.get(name);
  let ok = Boolean(clip);
  const mery = { razryv: 0, shchel: 0 };
  if (clip) {
    const s = k.skel, pose = createPose(s);
    const I = { hips: idx(s, 'Hips'), ul: idx(s, 'UpperLeg.L'), ur: idx(s, 'UpperLeg.R'), ll: idx(s, 'LowerLeg.L'), lr: idx(s, 'LowerLeg.R'), fl: idx(s, 'Foot.L'), fr: idx(s, 'Foot.R') };
    const G = (i) => pose.global.subarray(i * 16, i * 16 + 16);
    const pt = (i) => [pose.global[i * 16 + 12], pose.global[i * 16 + 13], pose.global[i * 16 + 14]];
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const razryv = () => { const l = pt(I.ul), r = pt(I.ur); return d(pt(I.hips), [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2]); };
    finishPose(s, pose);
    const r0 = razryv();
    const eL = tp(inv(G(I.ll)), pt(I.fl)), eR = tp(inv(G(I.lr)), pt(I.fr));
    for (let f = 0; f <= 16; f += 1) {
      resetPose(s, pose); sampleClip(clip, clip.duration * f / 16, pose, 1, false); finishPose(s, pose);
      mery.razryv = Math.max(mery.razryv, razryv() - r0);
      mery.shchel = Math.max(mery.shchel, d(tp(G(I.ll), eL), pt(I.fl)), d(tp(G(I.lr), eR), pt(I.fr)));
    }
    const rost = k.restMax[1] - k.restMin[1];
    ok = mery.razryv <= 0.03 * rost && mery.shchel <= 0.06 * rost;
  }
  const out = { ok, ...mery };
  k.godnost.set(name, out);
  return out;
}

/* ---------- посох в меше ---------- */
/*
 * Посох героя — часть единого меша на кости Fist.R (ТЗ п.6): вершины не
 * кожи (Belt — древко, Gold — навершие, Pants — кольца), весом на Fist.R
 * больше половины. Треугольников, где посох смешан с телом, нет (замер
 * 27.10: 200 треугольников посоха, смешанных 0) — поэтому «без посоха» —
 * те же вершины, но индексы без треугольников посоха: второй буфер.
 * Навершие — середина вершин Gold в позе привязки.
 */
export function najtiPosoh(k) {
  const fist = k.skel.joints.findIndex((j) => k.skel.nodes[j].name === 'Fist.R');
  if (fist < 0) return null;
  const v = new Uint8Array(k.vertices);
  let n = 0;
  for (const part of k.parts) {
    if (part.material === 'Skin') continue;
    for (let i = part.start; i < part.start + part.count; i += 1) {
      let w = 0;
      for (let c = 0; c < 4; c += 1) if (k.joints[i * 4 + c] === fist) w += k.weights[i * 4 + c];
      if (w > 0.5) { v[i] = 1; n += 1; }
    }
  }
  const gold = k.parts.find((p) => p.material === 'Gold');
  if (!n || !gold) return null;
  const pose = createPose(k.skel);
  finishPose(k.skel, pose);
  const golova = [0, 0, 0];
  let g = 0;
  for (let i = gold.start; i < gold.start + gold.count; i += 1) {
    if (!v[i]) continue;
    const p = skinPoint(pose.joints, k.joints, k.weights, i, k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]);
    golova[0] += p[0]; golova[1] += p[1]; golova[2] += p[2]; g += 1;
  }
  if (!g) return null;
  const keep = [];
  let ubrano = 0;
  for (let t = 0; t < k.index.length; t += 3) {
    const a = k.index[t], b = k.index[t + 1], c = k.index[t + 2];
    if (v[a] && v[b] && v[c]) { ubrano += 1; continue; }
    keep.push(a, b, c);
  }
  const index = k.index instanceof Uint32Array ? Uint32Array.from(keep) : Uint16Array.from(keep);
  return { joint: fist, golova: golova.map((x) => x / g), vershin: n, treugolnikov: ubrano, index };
}

/* Мировая точка навершия: привязка → кость Fist.R в позе → узел (w). */
export function tochkaPosoha(posoh, pose, w) {
  if (!posoh) return null;
  const p = tp(pose.joints.subarray(posoh.joint * 16, posoh.joint * 16 + 16), posoh.golova);
  return tp(w, p);
}

/* ---------- слои позы ---------- */
export function sozdatSloi(k) {
  const s = k.skel;
  const I = {};
  for (const n of ['Hips', 'Abdomen', 'Torso', 'Neck', 'UpperLeg.L', 'UpperLeg.R', 'LowerLeg.L', 'LowerLeg.R', 'Foot.L', 'Foot.R', ...RUKI]) I[n] = idx(s, n);
  const root = s.byName.get('CharacterArmature') ?? s.order[0];
  const ruki = new Set(RUKI.map((n) => I[n]).filter((i) => i >= 0));
  const carry = k.clips.get('Carry');
  const rukiNoshi = carry ? { name: 'Carry:ruki', duration: carry.duration, channels: carry.channels.filter((ch) => ruki.has(ch.node)) } : null;
  /* Высота таза в покое (Idle, начало) — прыжок клипом не поднимает тело второй раз. */
  const pose = createPose(s);
  sampleClip(k.clips.get('Idle'), 0, pose);
  finishPose(s, pose);
  const tazY = I.Hips >= 0 ? pose.global[I.Hips * 16 + 13] : 0;
  const footJ = { L: s.joints.indexOf(I['Foot.L']), R: s.joints.indexOf(I['Foot.R']) };
  return { I, root, rukiNoshi, tazY, footJ, c: 0, g: 0, n: 0, m: 0, sink: 0, tmp: { a: new Float32Array(16), b: new Float32Array(16) } };
}

/*
 * Наложить слои на позу, в которой уже лежат клипы, и закончить её
 * (finishPose). st = { prised, plan, nosha, vzlet } — что делает тело;
 * vzlet — играет клип прыжка/падения (его подъём снимается: высоту даёт мир).
 * Без слоёв — один finishPose, как было: принятые клипы не тронуты.
 */
export function nalozhit(L, k, pose, dt, st) {
  const s = k.skel, I = L.I;
  const step = (cur, want, pereh) => Math.min(1, Math.max(0, cur + Math.sign(want - cur) * Math.min(Math.abs(want - cur), dt / pereh)));
  L.c = step(L.c, PRISED.on && st.prised ? 1 : 0, PRISED.pereh);
  L.g = step(L.g, st.plan ? 1 : 0, PLAN_POZA.pereh);
  L.n = step(L.n, st.nosha && L.rukiNoshi ? 1 : 0, NOSHA_POZA.pereh);
  L.m = step(L.m, st.idet ? 1 : 0, PRISED.pereh);
  const g = smooth(L.g), n = smooth(L.n);
  const c = smooth(L.c) * (1 - (1 - PRISED.glubinaShag) * smooth(L.m));
  /* Ноша — руки клипа «Carry» поверх (веса по рукам; ноги — от шага). */
  if (n > 0) sampleClip(L.rukiNoshi, st.t || 0, pose, n, true);
  /* Шаг присев: «Walk» мельче — тянем к началу «Idle» на долю (1 − shag). */
  if (c > 0 && st.idet) sampleClip(k.clips.get('Idle'), 0, pose, (1 - PRISED.shag) * c, false);
  L.sink = 0;
  if (c <= 0 && g <= 0 && !st.vzlet) { finishPose(s, pose); return 0; }

  /* Проход 0 — поза клипа: где ступни и голени. */
  finishPose(s, pose);
  const G = (i) => pose.global.subarray(i * 16, i * 16 + 16);
  const pt = (i) => [pose.global[i * 16 + 12], pose.global[i * 16 + 13], pose.global[i * 16 + 14]];
  let lift = 0;
  if (st.vzlet && I.Hips >= 0) lift = Math.max(0, pt(I.Hips)[1] - L.tazY);
  const nogi = c > 0 || g > 0;
  const rel = {};
  if (nogi) for (const side of ['L', 'R']) {
    const li = I[`LowerLeg.${side}`], fi = I[`Foot.${side}`];
    if (li < 0 || fi < 0) continue;
    const ig = inv(G(li));
    rel[side] = { li, fi, foot: Float32Array.from(G(fi)), F: mul(ig, G(fi), new Float32Array(16)) };
  }
  /* Повороты. */
  if (c > 0) {
    for (const side of ['L', 'R']) { krutitX(pose, I[`UpperLeg.${side}`], PRISED.bedro * c); krutitX(pose, I[`LowerLeg.${side}`], PRISED.golen * c); }
    krutitX(pose, I.Hips, PRISED.taz * c); krutitX(pose, I.Abdomen, PRISED.zhivot * c);
    krutitX(pose, I.Torso, PRISED.grud * c); krutitX(pose, I.Neck, PRISED.sheya * c);
  }
  if (g > 0) {
    for (const n2 of RUKI) kPokoyu(s, pose, I[n2], n2.startsWith('Fist') ? g : PLAN_POZA.ruki * g);
    krutitX(pose, I['LowerArm.R'], PLAN_POZA.lokot * g);
    for (const side of ['L', 'R']) {
      kPokoyu(s, pose, I[`UpperLeg.${side}`], g); kPokoyu(s, pose, I[`LowerLeg.${side}`], g);
      krutitX(pose, I[`UpperLeg.${side}`], PLAN_POZA.naklon * g);
      krutitX(pose, I[`LowerLeg.${side}`], PLAN_POZA.nogi * g);
    }
    krutitX(pose, I.Hips, PLAN_POZA.naklon * g);
    krutitX(pose, I.Neck, -0.4 * g);
  }
  /* Проход 1 — где теперь концы голеней; насколько опустить корень. */
  finishPose(s, pose);
  const nov = {};
  let minDo = Infinity, minPosle = Infinity;
  for (const side of Object.keys(rel)) {
    const r = rel[side];
    nov[side] = mul(G(r.li), r.F, new Float32Array(16));
    minDo = Math.min(minDo, r.foot[13]);
    minPosle = Math.min(minPosle, nov[side][13]);
  }
  /* Присел — нижняя ступня на полу; в полёте корень не трогаем. */
  const sink = c > 0 && Number.isFinite(minPosle) ? (minPosle - minDo) * (1 - g) : 0;
  const sdvig = sink + lift;
  if (sdvig) {
    pose.t[L.root * 3 + 1] -= sdvig;
    finishPose(s, pose);
  }
  /* Ступни за голенями: присел — плоско (поворот ступни из клипа), в
     полёте — вместе с голенью. Доля — по глубине слоя. */
  const kNog = Math.min(1, (c + g) * 4);
  for (const side of Object.keys(rel)) {
    const r = rel[side];
    const target = L.tmp.a;
    if (g > 0) mul(G(r.li), r.F, target);
    else {
      target.set(r.foot);
      const e = mul(G(r.li), r.F, L.tmp.b);
      target[12] = e[12]; target[13] = e[13]; target[14] = e[14];
    }
    const o = r.fi * 16;
    for (let q = 0; q < 16; q += 1) pose.global[o + q] = (r.foot[q] + (q === 13 ? -sdvig : 0)) * (1 - kNog) + target[q] * kNog;
    const j = L.footJ[side];
    if (j >= 0) mul(pose.global, s.inverseBind, pose.joints, o, j * 16, j * 16);
  }
  L.sink = sdvig;
  return sdvig;
}

