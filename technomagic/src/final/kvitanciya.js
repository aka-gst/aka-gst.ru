/*
 * КВИТАНЦИЯ «ВАШИ СНЫ ЗА ПЕРИОД» (этап 17, 27.10; идея Сергея: в финале
 * каждому — своя картинка из его решений, в ней открытым текстом ключ).
 *
 * КАДРЫ — дёшево: игра просит кадр в момент дела (snyatKadr(id)), и в
 * следующем кадре, сразу после отрисовки (src/glavnoe/kadr.js), экран
 * ужимается в 240×135 JPEG (≈ 6–10 КБ). Буфер WebGL после отрисовки ещё
 * цел — preserveDrawingBuffer не нужен. Кадры живут только в памяти
 * вкладки: ни в хранилище, ни в сеть, ни в счётчик (свод п.30). Один кадр
 * на дело, не больше шести; не снялось (нет холста, node) — в квитанции
 * вместо картинки подпись дела.
 *
 * КВИТАНЦИЯ — PNG 900×1240: шапка сбыта, кадры 2×3, ведомость, концы,
 * НОМЕР ДОГОВОРА крупно; тот же номер — в комментарии файла (чанк iTXt
 * «Comment», UTF-8). Скачать — кнопкой (src/glavnoe/final.js).
 * GIF не делаем: кодировщика в проекте нет, ставить нельзя (бриф) — PNG.
 */

import { KVITANCIYA, KADRY } from './stroki.js';

export const KADROV_MAKS = 6;
const SHIR = 240;
const VYS = 135;

const kadry = [];
let zhdyot = null;

/* Попросить кадр дела id (снимется после ближайшей отрисовки). */
export function snyatKadr(id) {
  if (!KADRY[id] || kadry.some((k) => k.id === id) || kadry.length >= KADROV_MAKS) return false;
  zhdyot = id;
  return true;
}

/* Сразу после отрисовки кадра: снять, если просили. holsty — снизу вверх
   (объёмный вид — свой холст WebGL #screen3d под плоским слоем подписей). */
export function poslOtrisovki(holsty, doc = typeof document !== 'undefined' ? document : null) {
  if (!zhdyot) return;
  const id = zhdyot;
  zhdyot = null;
  let url = null;
  try {
    const c = doc.createElement('canvas');
    c.width = SHIR;
    c.height = VYS;
    const g = c.getContext('2d');
    let est = false;
    for (const holst of [].concat(holsty || [])) {
      const w = (holst && holst.width) || 0;
      const h = (holst && holst.height) || 0;
      if (!w || !h || !g || !g.drawImage) continue;
      /* Середина экрана в 16:9. */
      const k = Math.min(w / SHIR, h / VYS);
      const sw = SHIR * k;
      const sh = VYS * k;
      g.drawImage(holst, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, SHIR, VYS);
      est = true;
    }
    if (est) url = c.toDataURL ? c.toDataURL('image/jpeg', 0.72) : null;
  } catch (error) {
    url = null;
  }
  kadry.push({ id, podpis: KADRY[id], url: typeof url === 'string' && url.startsWith('data:image') ? url : null });
}

export const kadryProhoda = () => kadry.slice();
export function zabytKadry() { kadry.length = 0; zhdyot = null; }

function zagruzit(url, doc) {
  return new Promise((ok) => {
    if (!url || typeof Image === 'undefined') { ok(null); return; }
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = url;
    void doc;
  });
}

function stroka(g, t, x, y, shrift, cvet, max = 0) {
  g.font = shrift;
  g.fillStyle = cvet;
  if (max) {
    let s = String(t);
    while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -1);
    g.fillText(s === String(t) ? s : `${s.slice(0, -1)}…`, x, y);
  } else g.fillText(String(t), x, y);
}

/*
 * Нарисовать квитанцию. dannye = { nomer, sila (silaBossa), konec (подпись),
 * kadry, а для своего этажа — podshapka, tarif, vedomost: [строки] } → холст (Promise).
 */
export async function narisovat(dannye, doc = document) {
  const c = doc.createElement('canvas');
  c.width = 900;
  c.height = 1240;
  const g = c.getContext('2d');
  const BUM = '#f3eee2';
  const CHER = '#1b1720';
  const SER = '#6d6672';
  const KRAS = '#a3322a';
  g.fillStyle = BUM;
  g.fillRect(0, 0, 900, 1240);
  g.strokeStyle = CHER;
  g.lineWidth = 3;
  g.strokeRect(24, 24, 852, 1192);
  g.textBaseline = 'alphabetic';
  stroka(g, KVITANCIYA.shapka, 56, 96, '900 54px Georgia, serif', CHER);
  stroka(g, dannye.podshapka || KVITANCIYA.podshapka, 56, 134, '700 22px ui-monospace, Menlo, monospace', KRAS);
  stroka(g, dannye.tarif || KVITANCIYA.tarif, 56, 168, '18px Georgia, serif', SER, 790);
  /* Кадры 2×3. */
  const spisok = (dannye.kadry || []).slice(0, KADROV_MAKS);
  const kart = await Promise.all(spisok.map((k) => zagruzit(k.url, doc)));
  for (let i = 0; i < KADROV_MAKS; i += 1) {
    const x = 56 + (i % 2) * 404;
    const y = 196 + Math.floor(i / 2) * 250;
    g.fillStyle = '#d9d2c2';
    g.fillRect(x, y, 384, 216);
    const k = spisok[i];
    if (k && kart[i]) g.drawImage(kart[i], x, y, 384, 216);
    else if (k) stroka(g, k.podpis.toUpperCase(), x + 18, y + 116, '700 20px ui-monospace, Menlo, monospace', SER, 350);
    if (k) stroka(g, `${i + 1}. ${k.podpis}`, x, y + 238, '18px Georgia, serif', CHER, 384);
  }
  /* Ведомость. */
  let y = 976;
  const s = dannye.sila;
  if (s) {
    stroka(g, `СИЛА СБЫТА ${s.ochki}: опор ${s.opor} · контролёров ${s.kontrolyorov} · перерасчёт ${s.otkat ? `${s.otkat} с` : 'нет'}`, 56, y, '700 17px Georgia, serif', CHER, 790);
    y += 26;
    const KRATKO = { vystrely: 'выстрелов', banki: 'банок сбыту', zadaniya: 'заданий сбыту', otkaty: 'откатов в долг' };
    const strokiV = s.stroki.filter((r) => KRATKO[r.id]).map((r) => `${KRATKO[r.id]} ${r.skolko}`);
    stroka(g, `Продано: ${strokiV.join(' · ')}`, 56, y, '17px Georgia, serif', SER, 790);
    y += 30;
  }
  if (dannye.konec) { stroka(g, dannye.konec, 56, y, '17px Georgia, serif', SER, 790); y += 30; }
  /* Строки ведомости своего этажа («Комната»: способ, магия, сгоревшее, свидетели). */
  for (const t of dannye.vedomost || []) { stroka(g, t, 56, y, '700 17px Georgia, serif', CHER, 790); y += 26; }
  stroka(g, KVITANCIYA.nomer, 56, 1080, '700 20px ui-monospace, Menlo, monospace', KRAS);
  stroka(g, dannye.nomer, 56, 1130, '900 32px ui-monospace, Menlo, monospace', CHER, 790);
  stroka(g, KVITANCIYA.podpis, 56, 1180, 'italic 18px Georgia, serif', SER, 790);
  return c;
}

/* CRC-32 для чанка PNG. */
let TAB = null;
function crc32(b) {
  if (!TAB) {
    TAB = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TAB[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i += 1) c = TAB[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* PNG-байты + чанк iTXt «Comment» с текстом (перед IEND). */
export function sKommentariem(png, tekst) {
  const kl = new TextEncoder().encode('Comment');
  const tx = new TextEncoder().encode(tekst);
  const dannye = new Uint8Array(kl.length + 5 + tx.length);
  dannye.set(kl, 0);
  /* \0, без сжатия (0, 0), язык '' \0, перевод ключа '' \0. */
  dannye.set([0, 0, 0, 0, 0], kl.length);
  dannye.set(tx, kl.length + 5);
  const tip = new TextEncoder().encode('iTXt');
  const chank = new Uint8Array(12 + dannye.length);
  const dv = new DataView(chank.buffer);
  dv.setUint32(0, dannye.length);
  chank.set(tip, 4);
  chank.set(dannye, 8);
  const sCrc = new Uint8Array(4 + dannye.length);
  sCrc.set(tip, 0);
  sCrc.set(dannye, 4);
  dv.setUint32(8 + dannye.length, crc32(sCrc));
  const iend = png.length - 12;
  const out = new Uint8Array(png.length + chank.length);
  out.set(png.subarray(0, iend), 0);
  out.set(chank, iend);
  out.set(png.subarray(iend), iend + chank.length);
  return out;
}

/* Прочитать комментарий обратно (проверка и тот, кто откроет файл). */
export function chitatKommentariy(png) {
  let at = 8;
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  while (at + 12 <= png.length) {
    const n = dv.getUint32(at);
    const tip = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (tip === 'iTXt') {
      const d = png.subarray(at + 8, at + 8 + n);
      const nol = d.indexOf(0);
      if (new TextDecoder().decode(d.subarray(0, nol)) === 'Comment') {
        let p = nol + 3;
        p = d.indexOf(0, p) + 1;
        p = d.indexOf(0, p) + 1;
        return new TextDecoder().decode(d.subarray(p));
      }
    }
    at += 12 + n;
  }
  return null;
}

/* Холст → PNG-байты с номером в комментарии (Promise<Uint8Array|null>). */
export function vPng(holst, nomer) {
  return new Promise((ok) => {
    try {
      if (!holst.toBlob) { ok(null); return; }
      holst.toBlob(async (blob) => {
        if (!blob) { ok(null); return; }
        const b = new Uint8Array(await blob.arrayBuffer());
        ok(sKommentariem(b, `Облмагсбыт. Номер договора: ${nomer}`));
      }, 'image/png');
    } catch (error) {
      ok(null);
    }
  });
}
