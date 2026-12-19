/*
 * «Комната»: квитанция картинкой — «что ты устроил» (разбор Fable 27.11,
 * «Добавить»): кадры дела, способ, магия, сгоревшее, свидетели, адрес игры.
 *
 * Кадры — тем же механизмом, что у деревни (src/final/kvitanciya.js,
 * snyatKadr): в миг, когда в следе двора (src/dvor-sled.js) появился новый
 * способ, и когда взята банка. Живут только в памяти вкладки (свод п.30).
 * Картинка — PNG 900×1240; кнопка на квитанции: поделиться (телефон, где
 * браузер умеет файлы) или скачать. Номер квитанции — дата, номер партии и
 * магия: ничего о человеке.
 */

import { snyatKadr, kadryProhoda, narisovat, vPng, zabytKadry } from '../final/kvitanciya.js';
import { KVITANCIYA } from '../final/stroki.js';

/* Адрес — той страницы, с которой играют (preview, бой — решает Сергей);
   вне сайта (локально) — будущий боевой. */
export const ADRES_IGRY = typeof location !== 'undefined' && /(^|\.)aka-gst\.ru$/.test(location.hostname)
  ? `${location.host}${location.pathname}` : 'aka-gst.ru/technomagic/komnata.html';

let dlyaMira = null;
let bylo = new Set();

/* Каждый кадр партии: снять кадр нового способа и взятой банки. */
export function kadryKomnaty(world) {
  if (!world || !world.level || !world.level.komnata) return;
  if (world !== dlyaMira) { dlyaMira = world; bylo = new Set(); zabytKadry(); }
  const sled = world.dvorSled;
  if (sled) for (const id of Object.keys(sled.bylo)) if (!bylo.has(id)) { bylo.add(id); snyatKadr(`k-${id}`); }
  if (world.operation && world.operation.coreTaken && !bylo.has('banka')) { bylo.add('banka'); snyatKadr('banka-vzyata'); }
}

export function nomerKvitancii(it, nomer, d = new Date()) {
  const dd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `КМ-${dd}-${nomer}-${Math.round(it.kvtch * 10)}`;
}

/* PNG-байты квитанции партии. */
export async function kartinka(it, nomer, slova) {
  const n = nomerKvitancii(it, nomer);
  const holst = await narisovat({
    nomer: n,
    podshapka: 'КВИТАНЦИЯ · ДВОР ПОДСТАНЦИИ',
    tarif: `Тариф «Неплательщик». Повторить: ${ADRES_IGRY}`,
    kadry: kadryProhoda(),
    vedomost: [
      it.ishod === 'proshel' ? `Банка вынесена. Способ: ${slova}` : 'Отключён от сети. Банка у начальника.',
      `Магии сожжено: ${it.kvtch.toFixed(1).replace('.', ',')} кВт·ч · заклинаний ${it.vypuskov} · время ${Math.floor(it.sek / 60)}:${String(it.sek % 60).padStart(2, '0')}`,
      `Сгорело: ${it.sgorelo} · заметили: ${it.zamecheno} раз`,
      ...(it.vyzov ? [`Вызов дня ${it.vyzov.est ? 'выполнен' : 'не выполнен'}: ${it.vyzov.tekst.toLowerCase()}`] : []),
    ],
  });
  return { png: await vPng(holst, n), nomer: n };
}

/* Отдать картинку человеку: поделиться файлом, где можно, иначе скачать. */
export async function otdat(png, nomer, doc = document, nav = navigator) {
  const imya = `kvitanciya-${nomer}.png`;
  const fail = typeof File !== 'undefined' ? new File([png], imya, { type: 'image/png' }) : null;
  if (fail && nav.canShare && nav.canShare({ files: [fail] })) {
    try { await nav.share({ files: [fail], text: `Облмагсбыт выставил счёт. Попробуй сам: https://${ADRES_IGRY}` }); return 'podelilsya'; } catch (error) { /* отказался — скачаем */ }
  }
  const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = imya || KVITANCIYA.imyaFayla;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'skachal';
}
