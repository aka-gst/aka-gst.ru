#!/usr/bin/env node
// Арт автомата для макета /preview/arkada/: PNG от Глаз (896×1152, прозрачная дыра экрана + json с ekran_ugly)
// → assets/avtomaty/av-<имя>-<ширина>.avif|webp, маска дыры av-<имя>-maska.png и запись в data/arkada-art.json.
// Запуск: node tools/arkada-art.mjs <id-игры> <путь к AV-….png> [--vyv <y центра вывески в px исходника>] [--ugly '[[x,y],…]'] [--ramka x,y,w,h]
//   [--vyveska-ugly '[[x,y]×4]'] — зона вывески, если её нет в json оператора
//   без --vyv вывеска — посередине между верхом корпуса и верхом экрана (шапка корпуса); --vyv-nad N — на N px выше
//   верхней точки силуэта (формы без шапки). Проверять глазами.
//   углы по умолчанию — ekran_ugly из json рядом с png; --ugly перекрывает (например, со страницы пилота).
// Что делает: обрезает пустые поля до общего соотношения 5:8 (все автоматы ряда одной высоты), находит дыру
// экрана (прозрачное, не связанное с внешним фоном), делает маску дыры (петля видна только в дыре — не выползает
// за корпус) и считает растяжку четырёхугольника: насколько раздуть углы, чтобы петля закрыла дыру без щелей.
// Нужны ffmpeg, cwebp, avifenc. Падает громко, если чего-то нет.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { inflateSync, deflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = (m) => { console.error(`[arkada-art] ${m}`); process.exit(1); };
const [id, png, ...rest] = process.argv.slice(2);
if (!id || !png || !existsSync(png)) fail('нужно: <id> <png> --vyv N [--ugly JSON]');
const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
const meta = existsSync(png.replace(/\.png$/, '.json')) ? JSON.parse(readFileSync(png.replace(/\.png$/, '.json'), 'utf8')) : {};
const ugly0 = opt('ugly') ? JSON.parse(opt('ugly')) : meta.ekran_ugly;
let vyv0 = Number(opt('vyv') ?? meta.vyv);
if (!Array.isArray(ugly0) || ugly0.length !== 4) fail('нет 4 углов экрана (ekran_ugly в json или --ugly)');

// ── PNG: RGBA 8 бит без чересстрочности (так отдаёт конвейер Глаз) ──
const readPng = (file) => {
  const b = readFileSync(file); let o = 8; let w; let h; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o); const type = b.toString('ascii', o + 4, o + 8); const d = b.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== 6 || d[12]) fail(`${file}: нужен RGBA 8 бит без чересстрочности`); }
    if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)); const px = Buffer.alloc(w * h * 4); const st = w * 4;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)]; const src = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1));
    for (let x = 0; x < st; x++) {
      const a = x >= 4 ? px[y * st + x - 4] : 0; const up = y ? px[(y - 1) * st + x] : 0; const c = x >= 4 && y ? px[(y - 1) * st + x - 4] : 0;
      const p = a + up - c; const pa = Math.abs(p - a); const pb = Math.abs(p - up); const pc = Math.abs(p - c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      if (pred === undefined) fail(`${file}: фильтр ${f}`);
      px[y * st + x] = (src[x] + pred) & 255;
    }
  }
  return { w, h, px };
};
const writePngGA = (file, w, h, alpha) => { // серый+альфа: маска по альфе
  const crc = (buf) => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 4;
  const raw = Buffer.alloc(h * (w * 2 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 2 + 1) + 1 + x * 2; raw[o] = 255; raw[o + 1] = alpha[y * w + x]; }
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
};

// Слои кнопки оператора (knopka_sloi): основной арт — с нарисованной кнопкой и пустой табличкой (osnova)
const sloi = meta.knopka_sloi;
const ist = sloi?.osnova ? path.join(path.dirname(png), sloi.osnova) : png;
if (!existsSync(ist)) fail(`нет ${ist}`);
const { w: W, h: H, px } = readPng(ist);
const A = (x, y) => px[(y * W + x) * 4 + 3];
// Внешний фон: прозрачное, связанное с краем кадра. Дыра экрана: прозрачное внутри корпуса.
const out = new Uint8Array(W * H); const stack = [];
for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
while (stack.length) {
  const k = stack.pop(); if (out[k] || px[k * 4 + 3] >= 128) continue; out[k] = 1;
  const x = k % W; const y = (k / W) | 0;
  if (x) stack.push(k - 1); if (x < W - 1) stack.push(k + 1); if (y) stack.push(k - W); if (y < H - 1) stack.push(k + W);
}
// Рамка корпуса: столбцы и строки, где ≥ 4 заметных пикселя (одиночные точки вырезки не в счёт)
const col = new Uint32Array(W); const row = new Uint32Array(H); let dyra = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (A(x, y) >= 64) { col[x]++; row[y]++; }
  if (A(x, y) < 128 && !out[y * W + x]) dyra++;
}
const bx0 = col.findIndex((n) => n >= 4); const bx1 = W - 1 - [...col].reverse().findIndex((n) => n >= 4);
const by0 = row.findIndex((n) => n >= 4); const by1 = H - 1 - [...row].reverse().findIndex((n) => n >= 4);
const vyvAvto = !Number.isFinite(vyv0);
if (vyvAvto) vyv0 = opt('vyv-nad') ? by0 - Number(opt('vyv-nad')) : Math.round((by0 + Math.min(...ugly0.map((p) => p[1]))) / 2);
if (dyra < W * H * 0.01) fail(`дыра экрана не найдена (${dyra} px): фон не вырезан или экран залит`);

// Обрез. --ramka-pol w,h — общий размер рамки, корпус по центру низом на полу (набор с разной высотой низа).
// --ramka x,y,w,h — общая рамка набора в px исходника (корпуса разной высоты и ширины, нарисованные
// в одном масштабе и на одном полу, остаются в масштабе и на полу; корпус за рамку не выходит — иначе отказ).
// Без --ramka — по корпусу: 5:8 с полями 8 px, по центру корпуса, низ корпуса у низа (не режет, а дописывает поля).
const POLE = 8; const AR = 5 / 8;
let cw; let ch; let cx; let cy;
if (opt('ramka-pol')) {
  // общий размер рамки набора, корпус — по центру и низом на полу (поля 8 px): один масштаб, один пол
  [cw, ch] = opt('ramka-pol').split(',').map(Number);
  if (bx1 - bx0 + 1 + 2 * POLE > cw || by1 - by0 + 1 + 2 * POLE > ch) fail(`корпус ${bx1 - bx0 + 1}×${by1 - by0 + 1} не влезает в рамку ${cw}×${ch} — расширить рамку`);
  cx = Math.round((bx0 + bx1) / 2 - cw / 2); cy = by1 + POLE + 1 - ch;
} else if (opt('ramka')) {
  [cx, cy, cw, ch] = opt('ramka').split(',').map(Number);
  if (![cx, cy, cw, ch].every(Number.isFinite)) fail('--ramka x,y,w,h');
  if (bx0 < cx || by0 < cy || bx1 >= cx + cw || by1 >= cy + ch) fail(`корпус ${bx0},${by0}–${bx1},${by1} не влезает в рамку ${opt('ramka')}`);
} else {
  cw = bx1 - bx0 + 1 + 2 * POLE; ch = by1 - by0 + 1 + 2 * POLE;
  if (cw / ch < AR) cw = Math.round(ch * AR); else ch = Math.round(cw / AR);
  cx = Math.round((bx0 + bx1) / 2 - cw / 2); cy = by1 + POLE + 1 - ch; // может уйти за край — ffmpeg допишет прозрачным
}

// Экран — только тот кусок дыры, что связан с центром четырёхугольника углов: прочие прозрачные островки
// корпуса (щели, монетоприёмник) в маску не идут, иначе петля проступит и там
const ekran = new Uint8Array(W * H);
{
  const cx0 = Math.round(ugly0.reduce((s, p) => s + p[0], 0) / 4); const cy0 = Math.round(ugly0.reduce((s, p) => s + p[1], 0) / 4);
  const st = [cy0 * W + cx0];
  while (st.length) {
    const k = st.pop(); if (ekran[k] || px[k * 4 + 3] >= 128 || out[k]) continue; ekran[k] = 1;
    const x = k % W; const y = (k / W) | 0;
    if (x) st.push(k - 1); if (x < W - 1) st.push(k + 1); if (y) st.push(k - W); if (y < H - 1) st.push(k + W);
  }
}
let ekranPx = 0; for (const v of ekran) ekranPx += v;
if (ekranPx < dyra * 0.5) fail(`центр углов не в дыре экрана или дыра рваная (связно ${ekranPx} из ${dyra} px) — углы на проверку`);
// Маска дыры в координатах обреза: экран + 3 px (под артом не видно), но не во внешний фон
const mask = new Uint8Array(cw * ch);
const R = 3;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!ekran[y * W + x]) continue;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const X = x + dx; const Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || out[Y * W + X]) continue;
    const mx = X - cx; const my = Y - cy; if (mx >= 0 && my >= 0 && mx < cw && my < ch) mask[my * cw + mx] = 255;
  }
}
// Растяжка: петля натягивается на углы, раздутые от центра в s раз; s — наименьшее, при котором
// непокрытых пикселей дыры ≤ 0,3 % (рваные края дыры от вырезки фона)
const inQuad = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = q[i]; const [bx, by] = q[(i + 1) % 4]; const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (c) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
const mx0 = ugly0.reduce((s, p) => s + p[0], 0) / 4; const my0 = ugly0.reduce((s, p) => s + p[1], 0) / 4;
const holePts = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (ekran[y * W + x]) holePts.push([x, y]);
let rast = 1;
for (; rast < 1.3; rast += 0.01) {
  const q = ugly0.map(([x, y]) => [mx0 + (x - mx0) * rast, my0 + (y - my0) * rast]);
  if (holePts.filter(([x, y]) => !inQuad(q, x, y)).length <= holePts.length * 0.003) break;
}
rast = Math.round(rast * 100) / 100;

const dir = path.join(root, 'assets', 'avtomaty');
const name = `av-${path.basename(png, '.png').replace(/^AV-/, '')}`;
const tmp = mkdtempSync(path.join(tmpdir(), 'arkada-art-'));
const run = (cmd, args) => { try { execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { fail(`${cmd}: ${e.stderr || e.message}`); } };
const SHIRINY = [Math.round(cw / 2), cw];
const crop = `pad=${W + 2 * cw}:${H + 2 * ch}:${cw}:${ch}:color=0x00000000,crop=${cw}:${ch}:${cx + cw}:${cy + ch}`;
for (const sw of SHIRINY) {
  const t = path.join(tmp, `${sw}.png`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', ist, '-vf', `format=rgba,${crop},scale=${sw}:-1:flags=lanczos`, '-frames:v', '1', t]);
  run('cwebp', ['-quiet', '-q', '78', '-alpha_q', '85', '-m', '6', t, '-o', path.join(dir, `${name}-${sw}.webp`)]);
  run('avifenc', ['-q', '42', '--qalpha', '64', '-s', '4', t, path.join(dir, `${name}-${sw}.avif`)]);
}
const mfull = path.join(tmp, 'maska.png'); writePngGA(mfull, cw, ch, mask);
const mw = SHIRINY[0];
run('ffmpeg', ['-v', 'error', '-y', '-i', mfull, '-vf', `scale=${mw}:-1:flags=area`, '-frames:v', '1', path.join(dir, `${name}-maska.png`)]);
// Кнопка: квадрат вокруг колпачка (c ± 1,3 r) из слоёв «обычная», «нажатая» и маски — маленькими файлами
let knopka = null;
if (sloi && meta.knopka) {
  const { c, r } = meta.knopka; const R = Math.round(r * 1.3); const kx = Math.round(c[0] - R); const ky = Math.round(c[1] - R); const ks = 2 * R;
  const kc = `crop=${ks}:${ks}:${kx}:${ky}`;
  for (const [pole, suf] of [['obychnaya', 'knopka'], ['nazhataya', 'knopka-nazh']]) {
    const f = path.join(path.dirname(png), sloi[pole]); if (!existsSync(f)) fail(`нет слоя ${f}`);
    const t = path.join(tmp, `${suf}.png`);
    run('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', `format=rgba,${kc},scale=120:-1:flags=lanczos`, '-frames:v', '1', t]);
    run('cwebp', ['-quiet', '-q', '82', '-alpha_q', '90', '-m', '6', t, '-o', path.join(dir, `${name}-${suf}.webp`)]);
  }
  const mf = path.join(path.dirname(png), sloi.maska); if (!existsSync(mf)) fail(`нет маски ${mf}`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', mf, '-vf', `format=gray,${kc},scale=60:-1:flags=area`, '-frames:v', '1', path.join(dir, `${name}-knopka-maska.png`)]);
  // средний цвет лица колпачка (квадрат 0,8 r по центру, слой «обычная») и его относительная яркость (WCAG)
  const sr = Math.round(r * 0.4);
  const rgb = [...execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(path.dirname(png), sloi.obychnaya), '-vf', `crop=${2 * sr}:${2 * sr}:${Math.round(c[0] - sr)}:${Math.round(c[1] - sr)},scale=1:1:flags=area,format=rgb24`, '-f', 'rawvideo', '-'])];
  const lin = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const yark = +(0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])).toFixed(3);
  knopka = {
    box: [kx - cx, ky - cy, ks], c: [c[0] - cx, c[1] - cy], r, cvet: rgb, yarkost: yark,
    sloi: `assets/avtomaty/${name}-knopka.webp`, nazhato: `assets/avtomaty/${name}-knopka-nazh.webp`,
    maska: `assets/avtomaty/${name}-knopka-maska.png`,
    ...(meta.tablichka_ugly ? { tablichka_ugly: meta.tablichka_ugly.map(([x, y]) => [x - cx, y - cy]) } : {}),
  };
}
rmSync(tmp, { recursive: true });

const file = path.join(root, 'data', 'arkada-art.json');
const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
data.avtomaty = data.avtomaty || {};
// Разметка корпуса из json оператора (пиксели исходника), если есть: vyveska_ugly — зона вывески (4 угла),
// panel_ugly — панель управления, knopki_art — центры нарисованных джойстиков и кнопок (для бликов),
// knopka_mesto {c, rx, ry} — эллипс под большую кнопку «ИГРАТЬ» на передней стенке. Нет в json — можно
// задать вывеску флагом --vyveska-ugly (тогда пометка vyveska_ugly_ruchnye).
const vyvUgly = opt('vyveska-ugly') ? JSON.parse(opt('vyveska-ugly')) : meta.vyveska_ugly;
if (vyvUgly && vyvUgly.length !== 4) fail('vyveska_ugly — нужно 4 угла');
const sdv = ([x, y]) => [x - cx, y - cy];
data.avtomaty[id] = {
  istochnik: path.basename(png), fayl: `assets/avtomaty/${name}`, shiriny: SHIRINY, razmer: [cw, ch],
  ugly: ugly0.map(sdv), vyv: vyv0 - cy, rastyazhka: rast,
  maska: `assets/avtomaty/${name}-maska.png`, obrez: [cx, cy],
  ...(vyvUgly ? { vyveska_ugly: vyvUgly.map(sdv), ...(opt('vyveska-ugly') ? { vyveska_ugly_ruchnye: true } : {}) } : {}),
  ...(meta.panel_ugly ? { panel_ugly: meta.panel_ugly.map(sdv) } : {}),
  ...(meta.knopki_art ? { knopki_art: meta.knopki_art.map(sdv) } : {}),
  ...(knopka ? { knopka } : {}),
  ...(meta.knopka_mesto ? { knopka_mesto: { c: sdv(meta.knopka_mesto.c), rx: meta.knopka_mesto.rx, ry: meta.knopka_mesto.ry, gde: meta.knopka_mesto.gde || 'perednyaya_stenka' } } : {}),
};
writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
console.log(`${id}: ${name} ${cw}×${ch} (обрез от ${cx},${cy}), дыра ${dyra} px, растяжка ${rast}, вывеска y=${vyv0}${vyvAvto ? ' (авто)' : ''}, ширины ${SHIRINY.join('/')}`);
