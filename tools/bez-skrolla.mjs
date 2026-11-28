// Игры без вертикального скролла (свод п.7ф, слово Сергея 27.11 23:15:
// «никогда не было вертикальных скролов и чтоб всё в экран помещалось»).
// Для каждой игры с витрины: открыть на 1512×860 и 390×844, подождать,
// сравнить scrollHeight страницы с высотой окна. Больше хоть на 2 px — FAIL.
//
//   node tools/bez-skrolla.mjs [адрес] [--kontrol]
//
// Список игр — из data/projects.json (kind: game, своя ссылка на сайте) плюс /muha/.
// --kontrol добавляет главную: она листается по природе, обязана быть красной —
// так видно, что измеритель вообще умеет видеть скролл.
// Без звука: только headless с --mute-audio. Ошибка запуска — код 2, не тишина.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const BASE = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'https://aka-gst.ru').replace(/\/$/, '');
const KONTROL = process.argv.includes('--kontrol');
const here = new URL('..', import.meta.url).pathname;

let chromium;
try {
  const req = createRequire(import.meta.url);
  const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
  ({ chromium } = req(req.resolve('playwright', { paths: [root] })));
} catch (e) {
  console.error('  FAIL  bez-skrolla: нет playwright (npm root -g) — проверка не выполнена'); process.exit(2);
}

const data = JSON.parse(readFileSync(here + 'data/projects.json', 'utf8'));
const adresa = new Set(['/muha/', '/quequest/']);
for (const p of data.projects) {
  if (p.kind !== 'game') continue;
  const u = (p.links || []).find((l) => l.type === 'site' || l.url?.startsWith('/'))?.url || '';
  if (u.startsWith('/')) adresa.add(u);
}
// Игры, добавленные на витрину отдельным списком (VOIDWING, «Ночная смена», Kinetic и др., 28.11):
// всё готовое (не pending) со своей ссылкой на сайте.
for (const p of JSON.parse(readFileSync(here + 'design-preview/site/catalog-additions.json', 'utf8'))) {
  if (p.pending) continue;
  const u = (p.links || []).find((l) => l.url?.startsWith('/'))?.url || '';
  if (u.startsWith('/')) adresa.add(u);
}
if (KONTROL) adresa.add('/');

const RAZMERY = [[1512, 860], [390, 844]];
let ok = 0; let bad = 0; const krasnye = [];
const b = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
try {
  for (const a of adresa) {
    for (const [w, h] of RAZMERY) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900 });
      const p = await ctx.newPage();
      let izm;
      try {
        await p.goto(`${BASE}${a}${a.includes('?') ? '&' : '?'}quiet=1&test=1`, { waitUntil: 'load', timeout: 60000 });
        await p.waitForTimeout(2500);
        izm = await p.evaluate((h) => {
          const s = document.scrollingElement || document.documentElement;
          return { sh: Math.max(s.scrollHeight, document.body ? document.body.scrollHeight : 0), ih: innerHeight };
        }, h);
        // Сравниваем с заданной высотой экрана, а не с innerHeight: страница без
        // правильного viewport раздувает его (ПЕРЕЛОМ на 390: innerHeight 2121) — это тоже скролл/зум.
      } catch (e) {
        izm = { oshibka: e.message.split('\n')[0].slice(0, 120) };
      }
      await ctx.close();
      const imya = `${a} ${w}×${h}`;
      if (izm.oshibka) { bad++; krasnye.push(imya); console.log(`  FAIL  ${imya}: не открылась — ${izm.oshibka}`); continue; }
      if (izm.sh <= h + 2 && izm.ih <= h + 2) { ok++; console.log(`  ok    ${imya}: ${izm.sh} ≤ ${h}`); }
      else { bad++; krasnye.push(imya); console.log(`  FAIL  ${imya}: вертикальный скролл ${izm.sh} > ${h} (+${izm.sh - h} px)${izm.ih > h + 2 ? `, окно раздуто до ${izm.ih}` : ''}`); }
    }
  }
} finally { await b.close(); }
console.log(`без скролла: ${ok} ok, ${bad} FAIL${krasnye.length ? ' — ' + krasnye.join(', ') : ''}`);
process.exit(bad ? 1 : 0);
